"""Deterministic rubric-based evaluation used when no AI provider is configured.

This is clearly labelled `source="demo"` and never presented as AI output. It
scores the answer by key-concept coverage, answer substance and structure.
"""
from __future__ import annotations

import re

from app.schemas import Evaluation

STOP = set("the a an and or of to in for on with is are be by as it that this its at from can".split())


def _tokens(text: str) -> list[str]:
    return [w for w in re.findall(r"[a-z0-9]+", text.lower()) if w not in STOP]


def _stem(w: str) -> str:
    return w[:5] if len(w) > 5 else w


def concept_hit(concept: str, answer_stems: set[str]) -> bool:
    words = [_stem(w) for w in _tokens(concept)]
    if not words:
        return False
    hits = sum(1 for w in words if w in answer_stems)
    return hits / len(words) >= 0.6


def evaluate(
    question_id: str,
    answer: str,
    concepts: list[str],
    expected: str,
    rubric: dict[str, int],
    skipped: bool = False,
    timed_out: bool = False,
) -> Evaluation:
    if skipped or not answer.strip():
        return Evaluation(
            question_id=question_id, score=0, missing_points=concepts[:6], ideal_answer=expected,
            suggestions=["Even a partial answer earns credit: describe your approach or the parts you know."],
            confidence=0.9, recommended_topics=[], rubric={k: 0 for k in rubric}, source="demo",
        )
    stems = {_stem(w) for w in _tokens(answer)}
    if not concepts:
        concepts = [c for c in re.split(r"[.;]", expected) if len(c.split()) > 2][:5]
    covered = [c for c in concepts if concept_hit(c, stems)]
    missing = [c for c in concepts if c not in covered]
    coverage = len(covered) / max(1, len(concepts))
    words = len(answer.split())
    substance = min(1.0, words / 60)
    structure = 1.0 if re.search(r"\b(first|second|because|for example|e\.g\.|therefore|however|trade-?off)\b", answer, re.I) else 0.5
    raw = 1.5 + 6.0 * coverage + 1.5 * substance + 1.0 * structure
    if timed_out:
        raw -= 0.5
    score = round(max(0.0, min(10.0, raw)), 1)
    crit = {}
    for i, k in enumerate(rubric):
        base = [coverage, coverage, (coverage + structure) / 2, (substance + structure) / 2, coverage][i % 5]
        crit[k] = round(min(10, 2 + 8 * base), 1)
    suggestions = []
    if missing:
        suggestions.append("Cover these concepts explicitly: " + ", ".join(missing[:3]) + ".")
    if words < 35:
        suggestions.append("Develop the answer further: define the idea, explain why it matters, give an example.")
    if structure < 1:
        suggestions.append("Signpost your reasoning (first, because, for example) to make the structure clear.")
    return Evaluation(
        question_id=question_id,
        score=score,
        correct_points=[f"Covered: {c}" for c in covered],
        missing_points=missing,
        ideal_answer=expected,
        suggestions=suggestions or ["Strong coverage. Add a concrete real-world example to stand out."],
        confidence=0.5,
        recommended_topics=[],
        rubric=crit,
        source="demo",
    )


ACKS = {
    "mentor": ["Thanks, that's helpful.", "Good, let's build on that.", "Nice, thank you.", "Okay, appreciated."],
    "professional": ["Thank you.", "Understood.", "Okay, noted.", "Thanks for that."],
    "senior": ["Okay.", "Noted.", "Understood, let's go deeper.", "Alright."],
    "strict": ["Noted.", "Next.", "Okay."],
    "pressure": ["Noted. Keep pace.", "Okay, moving on.", "Next one, quickly."],
}
