"""Adaptive interview engine.

One call per candidate answer:
  1. Evaluate the answer (private; returned to the client but hidden until the report).
  2. Decide: follow-up, next bank question, generated question, or finish.

State is sent by the client each turn (stateless server) and fully validated.
"""
from __future__ import annotations

import hashlib
import json
import logging
import random
import re
from typing import Any

from pydantic import ValidationError

from app.ai import prompts
from app.ai.providers import AIError, Provider
from app.engine import bank, demo
from app.schemas import (
    AskedQuestion, ClarifyResponse, Evaluation, InterviewConfig, Question, Turn, TurnRequest, TurnResponse,
)

log = logging.getLogger("interviewx.engine")

ORDER = bank.ORDER
PRESSURE_LIMITS = {1: 90, 2: 60, 3: 30}
MAX_FOLLOWUPS = {0: 1, 1: 1, 2: 2, 3: 3}
GENERATED_MODES = {"resume", "project", "jd", "custom", "company"}


def _rng(cfg: InterviewConfig, n: int) -> random.Random:
    seed = hashlib.sha256(f"{cfg.candidate_name}{cfg.role}{cfg.mode}{n}".encode()).hexdigest()
    return random.Random(int(seed[:12], 16) ^ random.getrandbits(16))


def time_limit_for(cfg: InterviewConfig, q: dict[str, Any] | None, kind: str, is_coding: bool) -> int | None:
    if not cfg.pressure_level:
        return None
    base = PRESSURE_LIMITS[cfg.pressure_level]
    if is_coding:
        return max(base * 6, 300)
    cat = (q or {}).get("category", "")
    if "Case" in cat or (q or {}).get("difficulty") == "expert":
        return base * 3
    if kind == "followup":
        return base
    return base


def target_difficulty(cfg: InterviewConfig, history: list[Turn]) -> str:
    if cfg.difficulty != "adaptive":
        base = cfg.difficulty
        if cfg.pressure_level >= 2 and len(history) >= 4:  # increasing difficulty under pressure
            i = min(3, ORDER.index(base) + len(history) // 4)
            return ORDER[i]
        return base
    scored = [t.score for t in history[-4:] if t.score is not None]
    level = 1
    if history:
        level = ORDER.index(history[-1].difficulty) if history[-1].difficulty in ORDER else 1
    if scored:
        avg = sum(scored) / len(scored)
        if avg >= 7.5:
            level = min(3, level + 1)
        elif avg < 4.5:
            level = max(0, level - 1)
    return ORDER[level]


def _followup_depth(history: list[Turn], current: AskedQuestion) -> int:
    root = current.parent_id or current.question_id
    return sum(1 for t in history if t.kind == "followup" and t.parent_id == root) + (1 if current.kind == "followup" else 0)


def _bank_question(cfg: InterviewConfig, history: list[Turn], current: AskedQuestion | None) -> Question | None:
    asked = {t.question_id for t in history}
    if current:
        asked.add(current.question_id)
    n = len(asked)
    rng = _rng(cfg, n)
    target = target_difficulty(cfg, history)

    # Explicit list (e.g. "Challenge my Twin") first.
    for qid in cfg.question_ids:
        if qid not in asked and (q := bank.by_id(qid)):
            return _to_question(cfg, q, "main")

    # Coding problems in coding modes.
    coding_lang = {"python": "python", "sql": "sql"}.get(cfg.mode)
    main_count = sum(1 for t in history if t.kind != "followup")
    if coding_lang and main_count % 2 == 1:
        p = bank.pick_coding(coding_lang, target, asked, rng)
        if p:
            return _to_question(cfg, p, "coding")
    if cfg.mode == "complete" and main_count == 3:
        p = bank.pick_coding("sql" if "Analyst" in cfg.role else "python", target, asked, rng)
        if p:
            return _to_question(cfg, p, "coding")

    counts: dict[str, int] = {}
    for t in history:
        counts[t.topic] = counts.get(t.topic, 0) + 1
    # Rapid fire / pressure level 3: prefer short conceptual questions
    q = bank.pick_question(role=cfg.role, mode=cfg.mode, topics=cfg.topics, target=target, exclude=asked,
                           topic_counts=counts, rng=rng)
    if not q:
        return None
    # Unexpected topic switching in pressure level >= 2
    return _to_question(cfg, q, "main")


def _to_question(cfg: InterviewConfig, q: dict[str, Any], kind: str) -> Question:
    is_coding = kind == "coding"
    text = q["question"] if not is_coding else f"{q['title']}. {q['prompt']}"
    return Question(
        question_id=q["id"], text=text, spoken=text if not is_coding else
        f"Let's do a coding exercise: {q['title']}. The full problem is in the editor. Talk me through your approach as you go.",
        topic=q.get("topic", "Coding"), difficulty=q.get("difficulty", "intermediate"), kind=kind,
        time_limit=time_limit_for(cfg, q, kind, is_coding), is_coding=is_coding,
        coding_language=q.get("language") if is_coding else None,
        expected_answer=q.get("expected_answer") or q.get("solution_notes"),
    )


def _opening(cfg: InterviewConfig, q: Question) -> Question:
    first = "Let's begin." if cfg.personality not in ("strict", "pressure") else "First question."
    q.spoken = f"{first} {q.spoken}"
    return q


def _done(history: list[Turn], req: TurnRequest) -> bool:
    remaining = req.config.duration_min * 60 - req.elapsed_seconds
    if remaining < 40:
        return True
    cap = max(4, int(req.config.duration_min * (2.2 if req.config.pressure_level >= 2 else 1.2)))
    return len(history) >= cap


def _closing(cfg: InterviewConfig) -> str:
    return (f"That brings us to the end of the interview, {cfg.candidate_name}. Thank you for your time. "
            "I'm preparing your detailed performance report now.")


def _context_for(q: AskedQuestion) -> dict[str, Any]:
    src = bank.by_id(q.parent_id or q.question_id) or {}
    return {
        "expected_answer": src.get("expected_answer") or src.get("solution_notes") or "",
        "key_concepts": src.get("key_concepts", []),
        "follow_ups": src.get("follow_ups", []),
        "category": src.get("category", ""),
    }


async def run_turn(req: TurnRequest, provider: Provider | None) -> TurnResponse:
    cfg = req.config
    history = list(req.history)
    evaluation: Evaluation | None = None
    follow_text: str | None = None
    generated: dict[str, Any] | None = None
    ack = ""
    used_ai = False

    if req.current is not None:
        cur = req.current
        ctx = _context_for(cur)
        rubric = prompts.rubric_for(cfg.mode, ctx["category"] or cur.topic, cfg.pressure_level)
        answer = (req.answer or "").strip()
        depth = _followup_depth(history, cur)
        can_follow = (not req.skipped and depth < MAX_FOLLOWUPS[cfg.pressure_level]
                      and cur.kind != "coding" and cfg.mode != "rapid")
        if provider and (answer or req.skipped):
            try:
                data = await _ai_turn(provider, cfg, history, cur, answer, req, ctx, rubric, can_follow)
                evaluation = data["evaluation"]
                ack = data.get("ack", "")
                follow_text = data.get("follow_up") if can_follow else None
                generated = data.get("generated")
                used_ai = True
            except AIError as e:
                log.warning("AI turn failed, using rubric fallback: %s", e)
        if evaluation is None:
            evaluation = demo.evaluate(cur.question_id, answer, ctx["key_concepts"], ctx["expected_answer"],
                                       rubric, req.skipped, req.timed_out)
            ack = random.choice(demo.ACKS.get(cfg.personality, demo.ACKS["professional"]))
            if req.skipped:
                ack = "No problem, let's move on."
            elif can_follow and ctx["follow_ups"] and 3 <= evaluation.score <= 8.5:
                asked = {t.text for t in history}
                options = [f for f in ctx["follow_ups"] if f not in asked and f != cur.text]
                if options:
                    follow_text = options[min(depth, len(options) - 1)]
        history.append(Turn(**cur.model_dump(), answer=answer, skipped=req.skipped, timed_out=req.timed_out,
                            response_seconds=req.response_seconds, score=evaluation.score))

    if req.current is not None and _done(history, req):
        return TurnResponse(evaluation=evaluation, done=True, closing=_closing(cfg),
                            provider=provider.name if (provider and used_ai) else "demo",
                            demo=not used_ai)

    nxt: Question | None = None
    if follow_text and req.current is not None:
        cur = req.current
        root = cur.parent_id or cur.question_id
        nxt = Question(
            question_id=f"{root}-f{_followup_depth(history[:-1], cur) + 1}", text=follow_text,
            spoken=f"{ack} {follow_text}".strip(), topic=cur.topic, difficulty=cur.difficulty, kind="followup",
            parent_id=root, time_limit=time_limit_for(cfg, None, "followup", False),
        )
    elif generated and cfg.mode in GENERATED_MODES:
        gid = "gen-" + hashlib.sha1(generated["text"].encode()).hexdigest()[:10]
        diff = generated.get("difficulty") if generated.get("difficulty") in ORDER else "intermediate"
        nxt = Question(question_id=gid, text=generated["text"], spoken=f"{ack} {generated['text']}".strip(),
                       topic=generated.get("topic") or cfg.mode.title(), difficulty=diff, kind="main",
                       time_limit=time_limit_for(cfg, None, "main", False))
    else:
        if req.current is None and cfg.mode in GENERATED_MODES and (cfg.resume_context or cfg.jd_context):
            nxt = await first_generated_question(cfg, provider)
        if nxt is None:
            nxt = _bank_question(cfg, history, None)
        if nxt is not None and req.current is not None:
            nxt.spoken = f"{ack} {nxt.spoken}".strip()

    if nxt is None:
        return TurnResponse(evaluation=evaluation, done=True, closing=_closing(cfg),
                            provider=provider.name if provider else "demo", demo=not used_ai)
    if req.current is None:
        nxt = _opening(cfg, nxt)
    return TurnResponse(evaluation=evaluation, next=nxt, provider=provider.name if provider else "demo",
                        demo=provider is None or (req.current is not None and not used_ai))


async def _ai_turn(provider: Provider, cfg: InterviewConfig, history: list[Turn], cur: AskedQuestion, answer: str,
                   req: TurnRequest, ctx: dict[str, Any], rubric: dict[str, int], can_follow: bool) -> dict[str, Any]:
    remaining = int(cfg.duration_min * 60 - req.elapsed_seconds)
    recent = [{"q": t.text[:300], "topic": t.topic, "score": t.score} for t in history[-6:]]
    want_generated = cfg.mode in GENERATED_MODES
    user = "\n".join([
        f"Rubric (criterion: weight%): {json.dumps(rubric)}",
        f"Question topic: {cur.topic}; difficulty: {cur.difficulty}; kind: {cur.kind}",
        f"Question asked: {cur.text}",
        f"Reference answer (for grading only, never reveal verbatim mid-interview): {ctx['expected_answer'][:1500]}",
        f"Key concepts: {', '.join(ctx['key_concepts'])}",
        f"Candidate skipped: {req.skipped}. Timed out: {req.timed_out}. Response time: {int(req.response_seconds)}s.",
        f"Recent questions: {json.dumps(recent)}",
        f"Remaining interview time: {remaining}s.",
        f"Follow-up allowed: {can_follow}. If allowed and the answer has a gap, an incorrect assumption, or invites "
        "a deeper trade-off, return one concise follow-up that builds on what the candidate actually said. "
        "Otherwise null.",
        ("Also return generated_question: the next main question, grounded only in the resume/job description "
         "below, not repeating earlier questions." if want_generated else "generated_question must be null."),
        prompts.untrusted("resume", cfg.resume_context, 3000) if want_generated and cfg.resume_context else "",
        prompts.untrusted("job_description", cfg.jd_context, 3000) if want_generated and cfg.jd_context else "",
        prompts.untrusted("candidate_answer", answer or "(no answer)"),
        f"Score 0-10 (0 if skipped/empty). Return JSON exactly matching:\n{prompts.TURN_SCHEMA}",
    ])
    raw = await provider.generate_json(prompts.interviewer_system(cfg), user)
    try:
        ev = raw.get("evaluation") or {}
        evaluation = Evaluation(
            question_id=cur.question_id,
            score=float(max(0, min(10, ev.get("score", 0)))) if not req.skipped else 0,
            correct_points=_strs(ev.get("correct_points")), missing_points=_strs(ev.get("missing_points")),
            incorrect_statements=_strs(ev.get("incorrect_statements")),
            ideal_answer=str(ev.get("ideal_answer", ""))[:3000] or ctx["expected_answer"],
            suggestions=_strs(ev.get("suggestions")), confidence=float(max(0, min(1, ev.get("confidence", 0.7)))),
            recommended_topics=_strs(ev.get("recommended_topics")),
            rubric={str(k)[:40]: float(max(0, min(10, v))) for k, v in (ev.get("rubric") or {}).items()
                    if isinstance(v, (int, float))},
            source="ai",
        )
    except (ValidationError, TypeError, ValueError) as e:
        raise AIError(f"invalid evaluation: {e}")
    fu = raw.get("follow_up")
    gen = raw.get("generated_question")
    return {
        "evaluation": evaluation,
        "ack": _clean(str(raw.get("acknowledgement", "")))[:120],
        "follow_up": _clean(fu["text"])[:600] if isinstance(fu, dict) and fu.get("text") else None,
        "generated": ({"text": _clean(gen["text"])[:600], "topic": str(gen.get("topic", ""))[:60],
                       "difficulty": gen.get("difficulty")} if isinstance(gen, dict) and gen.get("text") else None),
    }


async def first_generated_question(cfg: InterviewConfig, provider: Provider | None) -> Question | None:
    if provider:
        user = "\n".join([
            "Write the FIRST interview question for this session, grounded only in the material below. "
            "Prefer asking the candidate to walk through a specific project or a key requirement.",
            prompts.untrusted("resume", cfg.resume_context, 3000) if cfg.resume_context else "",
            prompts.untrusted("job_description", cfg.jd_context, 3000) if cfg.jd_context else "",
            'Return JSON: {"text": string, "topic": string, "difficulty": "beginner|intermediate|advanced|expert"}',
        ])
        try:
            raw = await provider.generate_json(prompts.interviewer_system(cfg), user, 300)
            if raw.get("text"):
                diff = raw.get("difficulty") if raw.get("difficulty") in ORDER else "intermediate"
                text = _clean(raw["text"])[:600]
                return Question(question_id="gen-" + hashlib.sha1(text.encode()).hexdigest()[:10], text=text,
                                spoken=text, topic=str(raw.get("topic") or "Projects")[:60], difficulty=diff)
        except AIError as e:
            log.warning("first question generation failed: %s", e)
    # Demo: template from the first project-like line of the resume.
    src = cfg.resume_context or cfg.jd_context or ""
    lines = [ln.strip(" -•\t") for ln in src.splitlines() if len(ln.strip()) > 15]
    proj = next((ln for ln in lines if re.search(r"project|built|developed|predict|analy", ln, re.I)), None)
    if proj:
        text = f"I see on your resume: \"{proj[:140]}\". Walk me through this project: the problem, your approach and the result."
        return Question(question_id="gen-" + hashlib.sha1(text.encode()).hexdigest()[:10], text=text, spoken=text,
                        topic="Projects", difficulty="intermediate")
    return None


async def clarify(cfg: InterviewConfig, q: AskedQuestion, request: str, provider: Provider | None) -> ClarifyResponse:
    if provider:
        user = (f"The candidate asked for clarification on the question: {q.text}\n"
                f"{prompts.untrusted('candidate_request', request, 500)}\n"
                "Rephrase the question more simply and add one hint about scope (not the answer). "
                'Return JSON: {"text": string}')
        try:
            raw = await provider.generate_json(prompts.interviewer_system(cfg), user, 250)
            if raw.get("text"):
                return ClarifyResponse(text=_clean(raw["text"])[:800], demo=False)
        except AIError:
            pass
    ctx = _context_for(q)
    hint = ctx["key_concepts"][0] if ctx["key_concepts"] else "the core idea and one example"
    return ClarifyResponse(
        text=f"Sure. Put simply: {q.text} You might start by thinking about {hint.lower()}. "
             "There's no single phrasing I'm looking for; explain it the way you understand it.",
        demo=True,
    )


def _strs(v: Any, limit: int = 8) -> list[str]:
    if not isinstance(v, list):
        return []
    return [_clean(str(x))[:400] for x in v[:limit] if str(x).strip()]


def _clean(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()
