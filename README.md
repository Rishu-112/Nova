# InterviewX · AI mock interviews with NOVA

**Live app: https://interviewx-nova-ai.netlify.app**

InterviewX is an AI mock interview platform for data, ML and AI roles. The AI interviewer, NOVA, asks you one question at a time, listens to your answer and follows up on what you actually said. Each answer gets a rubric score, and the report shows what you missed and how to improve.

No sign-up is needed: open the link and start an interview as a guest.

> The backend runs on Render's free plan, which sleeps when nobody is using it. If the first interview is slow to start, wait about a minute while the server wakes up.

## Features

- **Real-time AI interviews**: NOVA speaks, listens and follows up, with live captions and transcript correction.
- **Pressure Mode**: timed answers, counter-questions and follow-up chains at three levels.
- **Interview Twin**: compare your score, topics and answers with your earlier sessions.
- **Resume-based interviews**: upload a PDF or DOCX, and NOVA asks about your real projects.
- **Live coding**: Python (Pyodide) and SQL (sql.js) run sandboxed in the browser, with hidden test cases.
- **Environment checks**: on-device checks for face visibility, lighting and noise. They never use facial recognition and never count toward your score.
- **Performance reports**: a score for each answer, missing concepts, ideal answers, a seven-day study plan and a readiness trend. Reports can be exported to PDF or shared by link.
- **Adaptive questioning**: questions get harder when you do well and easier when you struggle, drawn from 500+ reviewed questions with no repeats in a session.
- Also included: a question bank, a coding playground, analytics, history and replay, achievements and an arena.

## Tech stack

| Part | Built with |
|---|---|
| Frontend | React 19, TypeScript, Vite, Tailwind CSS 4, Zustand, TanStack Query, Radix UI, Framer Motion, Monaco Editor, MediaPipe |
| Backend | FastAPI (Python), Pydantic, httpx; AI through Gemini or OpenAI, with an offline demo evaluator as a fallback |
| Accounts | Supabase auth and Postgres (optional; guest mode keeps data in the browser) |
| Hosting | Netlify (frontend) and Render (backend) |

```
Browser ──► Netlify (React app) ──► Render (FastAPI /api) ──► Gemini or OpenAI
                    └──────────────► Supabase (auth + database, optional)
```

## Project structure

```
backend/    FastAPI app (app/), question data, AI providers, tests
frontend/   React app (src/pages, src/components, src/lib, src/store)
supabase/   Database migrations
scripts/    Helper scripts
start-interviewx.bat   One-click local launcher for Windows
```

## Run it locally

**Requirements:** Python 3.11+ and Node.js 22.

```bash
# Backend (http://localhost:8000)
cd backend
python -m venv .venv
.venv/Scripts/pip install -r requirements.txt      # macOS/Linux: .venv/bin/pip
cp .env.example .env                               # add GEMINI_API_KEY or OPENAI_API_KEY (optional)
.venv/Scripts/python -m uvicorn app.main:app --port 8000 --reload

# Frontend (http://localhost:5173), in a second terminal
cd frontend
npm install
npm run dev
```

On Windows, once both are installed, you can double-click `start-interviewx.bat` to start both servers and open the browser.

If no AI key is set, the backend uses the built-in demo evaluator, so the app still works end to end.

### Tests

```bash
cd backend && .venv/Scripts/python -m pytest
```

## Deployment

See [DEPLOY.md](DEPLOY.md) for step-by-step instructions for Netlify, Render and Supabase.

## Privacy

Camera and microphone checks run on your device. Appearance, accent and camera conditions are never scored.

---

Built by **Rishu Gupta**.
