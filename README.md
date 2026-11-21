---
title: NextStep Interview Practice
emoji: 🎙️
colorFrom: green
colorTo: blue
sdk: gradio
sdk_version: 6.32.0
python_version: "3.12.12"
app_file: app.py
startup_duration_timeout: 1h
models:
  - Qwen/Qwen2.5-7B-Instruct
short_description: English interview practice with CV-based questions
---

# NextStep Interview Practice

Enter the job title you want to practise for. You can also upload a PDF copy of your CV. NextStep asks interview questions and follow-up questions in English, then gives you feedback in plain English. You can revise an answer, compare it with the original and save the session in your browser.

## Run on Windows

Install Python 3.12. Open a terminal in the project folder that contains `app.py`. Use the commands for your terminal.

**PowerShell**

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-local.txt
if (-not (Test-Path -LiteralPath '.env')) { New-Item -ItemType File -Path '.env' | Out-Null }
notepad .env
```

**Command Prompt (CMD)**

```bat
py -3.12 -m venv .venv
.venv\Scripts\python.exe -m pip install -r requirements-local.txt
if not exist .env type nul > .env
notepad .env
```

To use OpenAI, add the line below to `.env` in Notepad. Replace the example value with your own OpenAI API key, then save and close the file. The default model is `gpt-4o-mini`. Set `OPENAI_MODEL` if you want to use a different model. For the local demo, you can leave `.env` empty.

```dotenv
OPENAI_API_KEY=your_api_key_here
```

Start the app from the same terminal. You can use this command whenever you want to run it again.

```text
.\.venv\Scripts\python.exe app.py
```

Open [NextStep on your computer](http://127.0.0.1:7860). Enter a job title, choose how many questions to practise and select **Start AI interview**. To practise without an AI service, select **Try the demo**.

By default, only your computer can connect to the local app. If you change `.env`, press Ctrl+C in the terminal and run the start command again. The API key stays on the server. The project's `.gitignore` excludes your local `.env` file.

## Practice modes

At startup, NextStep chooses a service using the first matching row below.

| Setup | Practice mode | Where it runs |
| --- | --- | --- |
| An `OPENAI_API_KEY` is set | OpenAI API | Your computer or Space sends requests to OpenAI. |
| No API key is set and the Space has ZeroGPU | Qwen2.5-7B-Instruct | The model runs in the Space. It downloads the model files the first time it starts. |
| No API key is set and ZeroGPU is unavailable | Local demo | The demo uses built-in questions and rules in your browser. |

**Try the demo** works in all three setups. In OpenAI mode, questions, follow-ups, feedback and coaching use the API account linked to the key. Costs depend on the model and usage. If you share a public Space, visitors' AI sessions also count towards that API project's usage. [OpenAI API pricing](https://developers.openai.com/api/docs/pricing)

## Deploy to Hugging Face Spaces

1. Create a **Gradio Space**. Choose CPU hardware for OpenAI or **ZeroGPU** hardware to run Qwen in the Space. [Create a Space](https://huggingface.co/new-space) · [ZeroGPU documentation](https://huggingface.co/docs/hub/spaces-zerogpu)
2. Put `app.py`, `backend/`, `frontend/`, the requirements files and this README in the root of the Space repository. Keep your local `.env` file and `.venv/` folder on your computer.
3. For OpenAI, open **Settings → Variables and secrets** and add `OPENAI_API_KEY` as a **Secret**. To choose another model, add `OPENAI_MODEL` as a variable. For Qwen, leave `OPENAI_API_KEY` unset. [Space settings and secrets](https://huggingface.co/docs/hub/spaces-overview#managing-secrets-and-environment-variables)
4. Open the **App** tab. When the status changes to **Running**, you can start practising. A CPU Space using OpenAI can start without downloading Qwen. On ZeroGPU, model loading, wait times and GPU limits depend on the Space.

## How the app uses your data

- **CV uploads.** The server reads your PDF in memory. Use a PDF with selectable text, between 1 and 10 pages long and no larger than 5 MB.
- **AI practice.** When you select **Start AI interview**, the server sends your target job title and any text from your CV to the selected model. For follow-up questions, feedback and coaching, it uses the interview question, your answer and any CV excerpt linked to that question. In OpenAI mode, OpenAI processes this text. In ZeroGPU mode, Qwen processes it in the Space.
- **API endpoints.** Gradio queues requests to `/questions`, `/follow_up`, `/feedback` and `/coach`. Both AI services use the prompts in `backend/provider.py`. This shared code checks the fields the model returns and verifies quotes against the source text.
- **Saved practice.** Drafts and saved sessions stay in the browser you use for practice. They include your answers and any CV excerpts linked to questions. You can export one session as Markdown or all saved sessions as JSON.
