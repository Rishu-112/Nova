"""Compile, validate and de-duplicate the InterviewX question bank.

Source files live in scripts/questions/*.py and each defines:
    CATEGORY = "Python"            # display category
    PREFIX = "PY"                  # id prefix
    ROLES = [...]                  # default roles
    QUESTIONS = [q(...), ...]

Run:  python scripts/build_questions.py
Writes backend/app/data/question_bank.json and frontend/public/data/question_bank.json
Exits non-zero if validation fails.
"""
from __future__ import annotations

import importlib.util
import json
import re
import sys
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "scripts" / "questions"
OUTS = [ROOT / "backend" / "app" / "data" / "question_bank.json", ROOT / "frontend" / "public" / "data" / "question_bank.json"]

DIFF = {"b": "beginner", "i": "intermediate", "a": "advanced", "e": "expert"}
TIME = {"beginner": 90, "intermediate": 120, "advanced": 180, "expert": 240}
ALL_ROLES = ["Data Analyst", "Business Analyst", "Product Analyst", "Data Scientist", "Machine Learning Engineer",
             "AI Engineer", "Generative AI Engineer", "Data Engineer"]

RUBRIC_TEMPLATES = {
    "default": [("Technical correctness", 35), ("Conceptual understanding", 20), ("Problem solving", 20),
                ("Communication clarity", 15), ("Practical application", 10)],
    "hr": [("Relevance", 25), ("STAR structure", 25), ("Self-awareness", 20), ("Communication", 20), ("Specificity", 10)],
    "case": [("Structure", 30), ("Business reasoning", 25), ("Quantitative rigor", 20), ("Insight", 15), ("Communication", 10)],
}


def slug(s: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", s.lower()).strip("-")[:24]


def norm(s: str) -> str:
    return re.sub(r"[^a-z0-9 ]", "", s.lower()).strip()


def load(path: Path):
    spec = importlib.util.spec_from_file_location(path.stem, path)
    mod = importlib.util.module_from_spec(spec)
    sys.path.insert(0, str(SRC))
    spec.loader.exec_module(mod)
    return mod


def main() -> int:
    errors: list[str] = []
    bank: list[dict] = []
    for path in sorted(SRC.glob("*.py")):
        if path.name.startswith("_"):
            continue
        mod = load(path)
        counters: dict[str, int] = {}
        for raw in mod.QUESTIONS:
            topic = raw["topic"]
            key = f"{mod.PREFIX}-{slug(topic)}"
            counters[key] = counters.get(key, 0) + 1
            diff = DIFF.get(raw["d"], raw["d"])
            kind = getattr(mod, "RUBRIC", "default")
            concepts = [c.strip() for c in raw["concepts"].split(";") if c.strip()]
            item = {
                "id": f"{key}-{counters[key]:02d}",
                "category": mod.CATEGORY,
                "topic": topic,
                "difficulty": diff,
                "roles": raw.get("roles") or mod.ROLES,
                "question": raw["q"].strip(),
                "expected_answer": raw["a"].strip(),
                "key_concepts": concepts,
                "common_mistakes": [m.strip() for m in raw["mistakes"].split(";") if m.strip()],
                "follow_ups": [f.strip() for f in raw["follow"].split("|") if f.strip()],
                "rubric": [
                    {"criterion": c, "weight": w,
                     "look_for": ", ".join(concepts[:4]) if i < 2 else ""}
                    for i, (c, w) in enumerate(RUBRIC_TEMPLATES[kind])
                ],
                "time_sec": raw.get("t") or getattr(mod, "TIME", None) or TIME[diff],
            }
            # Validation
            if diff not in TIME:
                errors.append(f"{item['id']}: bad difficulty {diff}")
            if len(item["question"]) < 12 or not item["question"].endswith(("?", ".")):
                errors.append(f"{item['id']}: question too short or unterminated")
            if len(item["expected_answer"]) < 40:
                errors.append(f"{item['id']}: expected answer too short")
            if len(concepts) < 2:
                errors.append(f"{item['id']}: needs >= 2 key concepts")
            if not item["follow_ups"]:
                errors.append(f"{item['id']}: needs a follow-up")
            bad_roles = set(item["roles"]) - set(ALL_ROLES)
            if bad_roles:
                errors.append(f"{item['id']}: unknown roles {bad_roles}")
            bank.append(item)

    # Duplicate detection: exact normalized match, then fuzzy within topic.
    seen: dict[str, str] = {}
    for item in bank:
        n = norm(item["question"])
        if n in seen:
            errors.append(f"duplicate: {item['id']} == {seen[n]}")
        seen[n] = item["id"]
    by_topic: dict[str, list[dict]] = {}
    for item in bank:
        by_topic.setdefault(item["category"] + item["topic"], []).append(item)
    for items in by_topic.values():
        for i in range(len(items)):
            for j in range(i + 1, len(items)):
                r = SequenceMatcher(None, norm(items[i]["question"]), norm(items[j]["question"])).ratio()
                if r > 0.9:
                    errors.append(f"near-duplicate ({r:.2f}): {items[i]['id']} ~ {items[j]['id']}")

    ids = [b["id"] for b in bank]
    if len(ids) != len(set(ids)):
        errors.append("non-unique ids")

    if errors:
        print("\n".join(errors))
        print(f"\nFAILED with {len(errors)} problem(s)")
        return 1

    for out in OUTS:
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(json.dumps(bank, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    cats: dict[str, int] = {}
    for b in bank:
        cats[b["category"]] = cats.get(b["category"], 0) + 1
    print(f"OK: {len(bank)} questions")
    for c, n in sorted(cats.items()):
        print(f"  {c:28s} {n}")
    sys.path.insert(0, str(ROOT / "scripts"))
    import coding_problems

    coding_problems.write()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
