from __future__ import annotations

import time

import httpx
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile

from app.ai.providers import QuotaExceeded, get_provider
from app.config import Settings, get_settings
from app.engine import bank, interview, services
from app.schemas import (
    ClarifyRequest, ClarifyResponse, CodeReviewRequest, CodeReviewResponse, JDRequest, JDResponse, ReportRequest,
    ReportResponse, ResumeParseResponse, RewriteRequest, RewriteResponse, StudyPlanRequest, StudyPlanResponse,
    TurnRequest, TurnResponse,
)
from app.security import Caller, ai_quota, get_caller, limiter

router = APIRouter(prefix="/api")
STARTED = time.time()


def _provider():
    return get_provider()


async def _guard(coro):
    try:
        return await coro
    except QuotaExceeded:
        raise HTTPException(429, "The AI provider quota is exhausted. Please try again later.")


@router.get("/status")
async def status(caller: Caller = Depends(get_caller), s: Settings = Depends(get_settings)):
    p = s.resolved_provider
    return {
        "ok": True,
        "provider": p,
        "model": s.gemini_model if p == "gemini" else s.openai_model if p == "openai" else None,
        "demo": p == "demo",
        "questions": len(bank.load_bank()),
        "coding_problems": len(bank.load_coding()),
        "auth": bool(s.supabase_url),
        "guest": caller.is_guest,
        "usage": limiter.usage(caller, s),
        "uptime_s": int(time.time() - STARTED),
    }


@router.get("/status/ai")
async def ai_check(s: Settings = Depends(get_settings)):
    """Lightweight reachability check used by the system-check screen (does not spend tokens)."""
    p = s.resolved_provider
    if p == "demo":
        return {"ok": True, "provider": "demo", "detail": "Demo mode: rule-based evaluation, no AI key configured."}
    url = ("https://generativelanguage.googleapis.com/v1beta/models" if p == "gemini"
           else "https://api.openai.com/v1/models")
    headers = ({"x-goog-api-key": s.gemini_api_key} if p == "gemini"
               else {"Authorization": f"Bearer {s.openai_api_key}"})
    try:
        async with httpx.AsyncClient(timeout=6) as c:
            r = await c.get(url, headers=headers)
        return {"ok": r.status_code == 200, "provider": p,
                "detail": "Reachable" if r.status_code == 200 else f"HTTP {r.status_code}"}
    except httpx.HTTPError as e:
        return {"ok": False, "provider": p, "detail": type(e).__name__}


@router.post("/interview/turn", response_model=TurnResponse)
async def turn(req: TurnRequest, _: Caller = Depends(ai_quota)):
    return await _guard(interview.run_turn(req, _provider()))


@router.post("/interview/clarify", response_model=ClarifyResponse)
async def clarify(req: ClarifyRequest, _: Caller = Depends(ai_quota)):
    return await _guard(interview.clarify(req.config, req.question, req.request, _provider()))


@router.post("/interview/report", response_model=ReportResponse)
async def report(req: ReportRequest, _: Caller = Depends(ai_quota)):
    return await _guard(services.report(req, _provider()))


@router.post("/rewrite", response_model=RewriteResponse)
async def rewrite(req: RewriteRequest, _: Caller = Depends(ai_quota)):
    return await _guard(services.rewrite(req, _provider()))


@router.post("/study-plan", response_model=StudyPlanResponse)
async def study_plan(req: StudyPlanRequest, _: Caller = Depends(ai_quota)):
    return await _guard(services.study_plan(req, _provider()))


@router.post("/jd/analyze", response_model=JDResponse)
async def jd(req: JDRequest, _: Caller = Depends(ai_quota)):
    return await _guard(services.analyze_jd(req, _provider()))


@router.post("/code/review", response_model=CodeReviewResponse)
async def code_review(req: CodeReviewRequest, _: Caller = Depends(ai_quota)):
    return await _guard(services.code_review(req, _provider()))


ALLOWED = {".pdf": b"%PDF", ".docx": b"PK\x03\x04", ".txt": b""}


@router.post("/resume/parse", response_model=ResumeParseResponse)
async def resume_parse(file: UploadFile = File(...), _: Caller = Depends(ai_quota),
                       s: Settings = Depends(get_settings)):
    name = (file.filename or "").lower()
    ext = next((e for e in ALLOWED if name.endswith(e)), None)
    if not ext:
        raise HTTPException(415, "Upload a PDF or DOCX file.")
    content = await file.read(s.max_upload_mb * 1024 * 1024 + 1)
    if len(content) > s.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, f"File is larger than {s.max_upload_mb} MB.")
    if not content.startswith(ALLOWED[ext]):
        raise HTTPException(415, "File content does not match its extension.")
    try:
        text = services.extract_text(name, content)
    except Exception:
        raise HTTPException(422, "Could not read this file. Try exporting it as a text-based PDF.")
    if len(text.strip()) < 50:
        raise HTTPException(422, "No readable text found (scanned PDFs are not supported).")
    data, demo = await _guard(services.parse_resume(text, _provider()))
    # The file itself is not stored server-side; only the extracted fields are returned.
    return ResumeParseResponse(text_chars=len(text), data=data, demo=demo)


@router.get("/questions")
async def questions(category: str | None = None, limit: int = 1000):
    qs = bank.load_bank()
    if category:
        qs = [q for q in qs if q["category"].lower() == category.lower()]
    return qs[: max(1, min(limit, 1000))]
