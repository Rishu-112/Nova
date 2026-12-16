# Deploying InterviewX

Frontend → **Netlify** (static site) · Backend → **Render** (FastAPI) · Accounts → **Supabase** (optional).
All three have free tiers. Total time: about 20 minutes.

```
Browser ──► Netlify (React app) ──► Render (FastAPI /api) ──► Gemini or OpenAI
                    └──────────────► Supabase (auth + database, optional)
```

## 1. Push the code to GitHub

1. Create an empty repository on GitHub (e.g. `interviewx`). Don’t add a README.
2. From the project folder:
   ```bash
   git remote add origin https://github.com/<you>/interviewx.git
   git push -u origin main
   ```

## 2. Backend on Render

1. render.com → **New → Blueprint** → pick the GitHub repo. Render reads `render.yaml`.
2. When it asks for the secret values:
   | Variable | Value |
   |---|---|
   | `CORS_ORIGINS` | your Netlify URL from step 3, e.g. `https://interviewx.netlify.app` (put a placeholder now, update after step 3) |
   | `GEMINI_API_KEY` **or** `OPENAI_API_KEY` | your key. Leave both empty to run the demo evaluator |
   | `SUPABASE_URL`, `SUPABASE_ANON_KEY` | only if you do step 4 |
3. Deploy, then open `https://<service>.onrender.com/health`. You should see `"status":"ok"`.

> The free plan sleeps after 15 minutes idle; the first request then takes ~50 s. The app shows its system
> check while it wakes, and interviews fall back to the in-browser demo evaluator if the API is unreachable.

## 3. Frontend on Netlify

1. app.netlify.com → **Add new site → Import an existing project** → pick the repo. `netlify.toml` sets the
   build (base `frontend`, command `npm ci && npm run build`, publish `dist`, Node 22).
2. **Site configuration → Environment variables**:
   | Variable | Value |
   |---|---|
   | `VITE_API_URL` | `https://<service>.onrender.com` (no trailing slash) |
   | `VITE_SITE_URL` | `https://<your-site>.netlify.app` |
   | `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | only if you do step 4 |
3. Name the site so it starts with `interviewx` (e.g. `interviewx-yourname`). The API already allows
   `https://interviewx*.netlify.app` and its deploy previews; for any other domain add it to `CORS_ORIGINS`.
4. Deploy (and **re-deploy after changing any `VITE_` variable**: they’re baked in at build time).

## 4. Accounts with Supabase (optional)

Without this the app runs in guest mode: data is kept in each visitor’s browser.

1. supabase.com → new project.
2. **SQL editor** → paste and run `supabase/migrations/20261217000000_init.sql`.
3. **Authentication → URL configuration**: Site URL = your Netlify URL; add
   `https://<your-site>.netlify.app/auth/callback` and `.../auth/reset` to redirect URLs.
4. Optional Google sign-in: **Authentication → Providers → Google**.
5. Copy **Project URL** and **anon public key** into Netlify (`VITE_SUPABASE_*`) and Render (`SUPABASE_*`),
   then redeploy both.

## Checklist after deploying

- [ ] `/health` on Render returns ok, and `provider` is `gemini`/`openai` (not `demo`) if you set a key
- [ ] Opening `https://<site>/app/history` directly loads (SPA redirect works)
- [ ] Guest interview runs end to end and shows a report
- [ ] Mic/camera prompts appear (they need HTTPS, which Netlify provides)
- [ ] If accounts are on: sign-up email arrives and the link signs you in

## Local development

```bash
cp backend/.env.example backend/.env          # add an AI key if you have one
cd backend && python -m venv .venv && .venv/Scripts/pip install -r requirements.txt
.venv/Scripts/python -m uvicorn app.main:app --reload --port 8000

cp frontend/.env.example frontend/.env.local
cd frontend && npm install && npm run dev       # http://localhost:5173
```
