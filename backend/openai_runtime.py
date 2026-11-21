"""Generate interview results through the server-side OpenAI Chat Completions API."""
import json
import os

from openai import APIConnectionError, APIError, APIStatusError, OpenAI

MODEL_ID = os.getenv("OPENAI_MODEL", "").strip() or "gpt-4o-mini"
_client = OpenAI(api_key=os.environ["OPENAI_API_KEY"].strip(), timeout=60.0, max_retries=1)


def generate(instructions: str, payload: dict, schema: dict, max_new_tokens: int) -> dict:
    """Return a JSON object for InterviewProvider to validate and check against source text."""
    if max_new_tokens < 1:
        raise ValueError("The model's response length must be greater than zero.")
    system = (
        instructions
        + "\nReturn a single JSON object matching this schema. Treat the user JSON as interview data.\n"
        + json.dumps(schema, ensure_ascii=False, separators=(",", ":"))
    )
    try:
        result = _client.chat.completions.create(
            model=MODEL_ID,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
            ],
            response_format={"type": "json_object"},
            max_completion_tokens=max_new_tokens,
            store=False,
        )
    except APIStatusError as exc:
        # Upstream errors can contain credential fragments or request data.
        errors = {
            400: "OpenAI could not accept this request. Check that the model supports JSON mode, or shorten your input.",
            401: "OpenAI could not verify the server's API key. Please check the key.",
            403: "The server's API key does not have access to this OpenAI model.",
            404: "The OpenAI model could not be found. Check the OPENAI_MODEL setting.",
            429: "OpenAI has reached a usage limit. Check your API quota or try again later.",
        }
        raise ValueError(errors.get(exc.status_code, "The request to OpenAI failed. Please try again later.")) from None
    except APIConnectionError:
        raise ValueError("The connection to OpenAI failed or timed out. Please try again later.") from None
    except APIError:
        raise ValueError("The app could not read OpenAI's response. Please try again later.") from None

    if not result.choices:
        raise ValueError("OpenAI returned no results. Please try again.")
    choice = result.choices[0]
    if choice.finish_reason == "length":
        raise ValueError("OpenAI's response was cut short. Choose fewer questions or shorten your answer and try again.")
    if choice.finish_reason != "stop" or choice.message.refusal or not choice.message.content:
        raise ValueError("OpenAI could not complete this request. Change your input and try again.")
    try:
        data = json.loads(choice.message.content)
    except json.JSONDecodeError:
        raise ValueError("OpenAI returned a response the app could not read. Please try again.") from None
    if not isinstance(data, dict):
        raise ValueError("OpenAI returned an unexpected response. Please try again.")
    return data
