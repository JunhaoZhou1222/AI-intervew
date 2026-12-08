"""Gradio Space entry point. The original browser UI calls four queued model events."""
import os
from pathlib import Path
from urllib.parse import unquote
from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name(".env"), override=False, interpolate=False)

ON_ZEROGPU = os.getenv("SPACES_ZERO_GPU", "").lower() in {"true", "1", "yes"}
if os.getenv("OPENAI_API_KEY", "").strip():
    from backend.openai_runtime import generate, MODEL_ID
    AI_PROVIDER = "openai"
elif ON_ZEROGPU:
    # Activate ZeroGPU before importing the CUDA model runtime.
    import spaces
    from backend.model_runtime import generate, MODEL_ID
    AI_PROVIDER = "qwen"
else:
    generate = None
    MODEL_ID = None
    AI_PROVIDER = "rules"

import gradio as gr
from fastapi import HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, JSONResponse, Response
from pydantic import ValidationError

from backend.cv import MAX_CV_BYTES, read_cv
from backend.provider import InterviewProvider
from backend.schemas import AnswerRequest, CoachRequest, QuestionRequest


FRONTEND = Path(__file__).resolve().parent / "frontend"
app = gr.Server(title="NextStep Interview Practice")
provider = InterviewProvider(generate)


@app.get("/")
def home():
    return FileResponse(FRONTEND / "index.html")


@app.get("/favicon.ico", include_in_schema=False)
def favicon():
    return Response(status_code=204)


async def static_asset(request: Request):
    # Only exact routes for the shipped assets are registered below.
    return FileResponse(FRONTEND / request.url.path.rsplit("/", 1)[-1])


for asset in FRONTEND.iterdir():
    if asset.is_file() and asset.suffix in {".js", ".mjs", ".css"}:
        app.add_route("/" + asset.name, static_asset, methods=["GET"])


@app.get("/api/config")
def configuration():
    return {"aiAvailable": provider.generate is not None, "aiModel": MODEL_ID, "aiProvider": AI_PROVIDER,
            "storage": "browser", "defaultMode": "ai"}


@app.post("/api/cv")
async def upload_cv(request: Request):
    if request.headers.get("content-type", "").split(";")[0].strip().lower() != "application/pdf":
        raise HTTPException(415, "Please upload your CV as a PDF.")
    content = bytearray()
    async for chunk in request.stream():
        if len(content) + len(chunk) > MAX_CV_BYTES:
            raise HTTPException(413, "Your CV must be 5 MB or smaller.")
        content.extend(chunk)
    filename = unquote(request.headers.get("x-filename", ""))
    result = await run_in_threadpool(read_cv, bytes(content), filename)
    return JSONResponse(result, headers={"Cache-Control": "no-store"})


def run_task(schema, task, payload, field=None):
    try:
        request = schema.model_validate(payload)
    except ValidationError:
        return {"detail": "Check the job title, number of questions and answer length, then try again."}
    try:
        result = task(request)
    except ValueError as exc:
        return {"detail": str(exc)}
    return {field: result} if field else result


def questions(payload: dict) -> dict:
    return run_task(QuestionRequest, provider.questions, payload, "questions")


def follow_up(payload: dict) -> dict:
    return run_task(AnswerRequest, provider.follow_up, payload, "followUp")


def feedback(payload: dict) -> dict:
    return run_task(AnswerRequest, provider.feedback, payload)


def coach(payload: dict) -> dict:
    return run_task(CoachRequest, provider.coach, payload, "reply")


def question_duration(payload):
    count = payload.get("count", 1) if isinstance(payload, dict) else 1
    return {1: 45, 2: 62, 3: 82}.get(count, 45) if isinstance(count, int) else 45


# Bind the GPU-decorated functions themselves so the Spaces startup scan and
# Gradio's per-visitor queue see the same handlers. All four share one model.
for handler, duration in ((questions, question_duration), (follow_up, 30),
                          (feedback, 80), (coach, 35)):
    callback = spaces.GPU(duration=duration)(handler) if AI_PROVIDER == "qwen" else handler
    app.api(callback, name=handler.__name__, concurrency_limit=1, concurrency_id="interview-model")


if __name__ == "__main__":
    host = "0.0.0.0" if os.getenv("SPACE_ID") or ON_ZEROGPU else "127.0.0.1"
    app.launch(server_name=os.getenv("GRADIO_SERVER_NAME", host),
               server_port=int(os.getenv("GRADIO_SERVER_PORT", "7860")),
               run_history=False, footer_links=[])
