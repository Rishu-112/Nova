"""Question bank access (curated, validated JSON compiled by scripts/build_questions.py)."""
from __future__ import annotations

import json
import random
from functools import lru_cache
from pathlib import Path
from typing import Any

DATA = Path(__file__).resolve().parent.parent / "data"
ORDER = ["beginner", "intermediate", "advanced", "expert"]

# Interview mode -> categories it draws from.
MODE_CATEGORIES: dict[str, list[str]] = {
    "technical": [],  # derived from role
    "hr": ["HR & Behavioral"],
    "sql": ["SQL"],
    "python": ["Python"],
    "ml": ["Machine Learning", "Deep Learning"],
    "case": ["Case Studies & Puzzles"],
    "guesstimate": ["Case Studies & Puzzles"],
    "rapid": [],
}

ROLE_CATEGORIES: dict[str, list[str]] = {
    "Data Analyst": ["SQL", "Data Analytics", "Statistics & Probability", "Python"],
    "Business Analyst": ["Data Analytics", "SQL", "Case Studies & Puzzles", "Statistics & Probability"],
    "Product Analyst": ["Data Analytics", "SQL", "Statistics & Probability", "Case Studies & Puzzles"],
    "Data Scientist": ["Machine Learning", "Statistics & Probability", "Python", "SQL", "Deep Learning"],
    "Machine Learning Engineer": ["Machine Learning", "Deep Learning", "Python", "Data Engineering & MLOps"],
    "AI Engineer": ["Deep Learning", "Generative AI", "NLP", "Machine Learning", "Python"],
    "Generative AI Engineer": ["Generative AI", "NLP", "Deep Learning", "Python"],
    "Data Engineer": ["Data Engineering & MLOps", "SQL", "Python"],
}


@lru_cache
def load_bank() -> list[dict[str, Any]]:
    path = DATA / "question_bank.json"
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf-8"))


@lru_cache
def load_coding() -> list[dict[str, Any]]:
    path = DATA / "coding_problems.json"
    if not path.exists():
        return []
    return json.loads(path.read_text(encoding="utf-8"))


def by_id(qid: str) -> dict[str, Any] | None:
    for q in load_bank():
        if q["id"] == qid:
            return q
    for q in load_coding():
        if q["id"] == qid:
            return q
    return None


def categories_for(mode: str, role: str) -> list[str]:
    cats = MODE_CATEGORIES.get(mode) or []
    if not cats:
        cats = ROLE_CATEGORIES.get(role, ROLE_CATEGORIES["Data Scientist"])
    if mode == "complete":
        cats = ROLE_CATEGORIES.get(role, []) + ["HR & Behavioral"]
    return cats


def pick_question(
    *,
    role: str,
    mode: str,
    topics: list[str],
    target: str,
    exclude: set[str],
    topic_counts: dict[str, int],
    rng: random.Random,
) -> dict[str, Any] | None:
    bank = load_bank()
    cats = categories_for(mode, role)
    tl = {t.lower() for t in topics}

    def in_scope(q: dict) -> bool:
        if q["id"] in exclude:
            return False
        if tl:
            return q["topic"].lower() in tl or q["category"].lower() in tl
        return q["category"] in cats

    pool = [q for q in bank if in_scope(q)]
    if not pool:
        pool = [q for q in bank if q["id"] not in exclude and q["category"] in cats]
    if not pool:
        return None
    role_pool = [q for q in pool if role in q["roles"]] or pool

    # Prefer the target difficulty, then neighbours.
    ti = ORDER.index(target) if target in ORDER else 1
    for delta in (0, -1, 1, -2, 2):
        idx = ti + delta
        if 0 <= idx < 4:
            cand = [q for q in role_pool if q["difficulty"] == ORDER[idx]]
            if cand:
                # Balanced coverage: least-asked topic first.
                low = min(topic_counts.get(q["topic"], 0) for q in cand)
                cand = [q for q in cand if topic_counts.get(q["topic"], 0) == low]
                return rng.choice(cand)
    return rng.choice(role_pool)


def pick_coding(language: str, target: str, exclude: set[str], rng: random.Random) -> dict[str, Any] | None:
    pool = [p for p in load_coding() if p["language"] == language and p["id"] not in exclude]
    if not pool:
        return None
    pref = [p for p in pool if p["difficulty"] == target] or pool
    return rng.choice(pref)
