"""Report, rewrite, resume, job-description, code-review and study-plan services.

Every function tries the live provider first and falls back to a transparent
rule-based implementation (flagged demo=True) when AI is unavailable.
"""
from __future__ import annotations

import io
import logging
import re
from collections import defaultdict
from typing import Any

from app.ai import prompts
from app.ai.providers import AIError, Provider
from app.engine import bank
from app.schemas import (
    CodeReviewRequest, CodeReviewResponse, JDRequest, JDResponse, ReportRequest, ReportResponse, ResumeData,
    RewriteRequest, RewriteResponse, StudyDay, StudyPlanRequest, StudyPlanResponse,
)

log = logging.getLogger("interviewx.services")

SYSTEM = ("You are NOVA, the AI interview coach of InterviewX. Be specific, evidence-based and encouraging without "
          "exaggeration.\n" + prompts.GUARDRAILS)

SKILL_LEXICON = [
    "Python", "SQL", "R", "Excel", "Power BI", "Tableau", "Looker", "DAX", "Power Query", "Pandas", "NumPy",
    "Scikit-learn", "TensorFlow", "PyTorch", "Keras", "XGBoost", "LightGBM", "Statistics", "A/B Testing",
    "Machine Learning", "Deep Learning", "NLP", "Computer Vision", "LLM", "RAG", "LangChain", "LlamaIndex",
    "Vector Database", "Prompt Engineering", "Fine-tuning", "Hugging Face", "Transformers", "Spark", "PySpark",
    "Hadoop", "Airflow", "dbt", "Kafka", "Snowflake", "BigQuery", "Redshift", "Databricks", "AWS", "Azure", "GCP",
    "Docker", "Kubernetes", "Git", "CI/CD", "FastAPI", "Flask", "MLflow", "ETL", "Data Warehousing",
    "Data Modeling", "PostgreSQL", "MySQL", "MongoDB", "Time Series", "Forecasting", "EDA", "Data Visualization",
    "Matplotlib", "Seaborn", "Plotly", "Streamlit", "Agile", "Jira", "Stakeholder Management", "Communication",
]


def _strs(v: Any, n: int = 10) -> list[str]:
    return [re.sub(r"\s+", " ", str(x)).strip()[:300] for x in (v or [])[:n] if str(x).strip()] if isinstance(v, list) else []


def _days(raw: Any, n: int) -> list[StudyDay]:
    out = []
    for i, d in enumerate((raw or [])[:n]):
        if not isinstance(d, dict):
            continue
        out.append(StudyDay(day=i + 1, focus=str(d.get("focus", ""))[:120],
                            revision_topics=_strs(d.get("revision_topics"), 6),
                            conceptual_questions=_strs(d.get("conceptual_questions"), 6),
                            coding_problems=_strs(d.get("coding_problems"), 4), sql_practice=_strs(d.get("sql_practice"), 4),
                            project_prep=_strs(d.get("project_prep"), 3), mock_interview=str(d.get("mock_interview", ""))[:200]))
    return out


# ---------------------------------------------------------------- study plan
def rule_study_plan(role: str, days: int, weak: list[str], strong: list[str], hours: float) -> list[StudyDay]:
    weak = weak or bank.categories_for("technical", role)[:3]
    qb = bank.load_bank()
    coding = bank.load_coding()
    plan: list[StudyDay] = []
    for d in range(days):
        topic = weak[d % len(weak)]
        qs = [q["question"] for q in qb if topic.lower() in (q["topic"].lower(), q["category"].lower())]
        start = (d // max(1, len(weak))) * 3
        sql = [p["title"] for p in coding if p["language"] == "sql"]
        py = [p["title"] for p in coding if p["language"] == "python"]
        review = d % 4 == 3
        plan.append(StudyDay(
            day=d + 1,
            focus=("Review & mixed mock" if review else f"{topic} deep dive") + f" ({hours:g}h)",
            revision_topics=[topic] + ([strong[d % len(strong)]] if strong and review else []),
            conceptual_questions=qs[start:start + 3],
            coding_problems=[py[d % len(py)]] if py else [],
            sql_practice=[sql[d % len(sql)]] if sql else [],
            project_prep=["Rehearse a 2-minute walkthrough of your strongest project (problem, approach, impact)."]
            if d % 3 == 0 else [],
            mock_interview=f"15-minute {topic} mock interview" if review or d == days - 1 else "",
        ))
    return plan


async def study_plan(req: StudyPlanRequest, provider: Provider | None) -> StudyPlanResponse:
    if provider:
        user = (f"Create a {req.days}-day interview study plan for a {req.role} candidate with {req.hours_per_day}h/day. "
                f"Weak topics: {req.weak_topics}. Strong topics: {req.strong_topics}. Interview date: {req.interview_date}. "
                'Return JSON {"days":[{"focus","revision_topics":[],"conceptual_questions":[],"coding_problems":[],'
                '"sql_practice":[],"project_prep":[],"mock_interview"}]} with exactly ' + str(req.days) + " days.")
        try:
            raw = await provider.generate_json(SYSTEM, user, 3500 if req.days > 7 else 1800)
            days = _days(raw.get("days"), req.days)
            if len(days) >= min(req.days, 3):
                return StudyPlanResponse(days=days, demo=False)
        except AIError as e:
            log.warning("study plan AI failed: %s", e)
    return StudyPlanResponse(days=rule_study_plan(req.role, req.days, req.weak_topics, req.strong_topics,
                                                  req.hours_per_day), demo=True)


# ---------------------------------------------------------------- report
async def report(req: ReportRequest, provider: Provider | None) -> ReportResponse:
    topic_scores: dict[str, list[float]] = defaultdict(list)
    for t in req.history:
        if t.score is not None:
            topic_scores[t.topic].append(t.score)
    avg = {k: sum(v) / len(v) for k, v in topic_scores.items()}
    ranked = sorted(avg.items(), key=lambda kv: kv[1], reverse=True)
    strong = [k for k, v in ranked if v >= 6.5][:4]
    weak = [k for k, v in reversed(ranked) if v < 6][:4]

    if provider and req.history:
        lines = []
        for t in req.history[:30]:
            ev = next((e for e in req.evaluations if e.question_id == t.question_id), None)
            lines.append({"q": t.text[:240], "topic": t.topic, "score": t.score, "skipped": t.skipped,
                          "missing": (ev.missing_points[:3] if ev else []),
                          "incorrect": (ev.incorrect_statements[:2] if ev else [])})
        user = (f"Candidate {req.config.candidate_name}, role {req.config.role}, mode {req.config.mode}. "
                f"Per-question results (scores are 0-10): {lines}\nTopic averages: {avg}\n"
                "Write the report. Return JSON {\"overall_feedback\": string (4-6 sentences, second person, evidence-"
                "based), \"strengths\":[], \"weaknesses\":[], \"critical_mistakes\":[], \"improvements\":[], "
                "\"study_plan\":[7 day objects {focus, revision_topics, conceptual_questions, coding_problems, "
                "sql_practice, project_prep, mock_interview}], \"next_interview\": string}")
        try:
            raw = await provider.generate_json(SYSTEM, user, 3000)
            return ReportResponse(
                overall_feedback=str(raw.get("overall_feedback", ""))[:2000],
                strengths=_strs(raw.get("strengths"), 6), weaknesses=_strs(raw.get("weaknesses"), 6),
                critical_mistakes=_strs(raw.get("critical_mistakes"), 6), improvements=_strs(raw.get("improvements"), 8),
                study_plan=_days(raw.get("study_plan"), 7) or rule_study_plan(req.config.role, 7, weak, strong, 2),
                next_interview=str(raw.get("next_interview", ""))[:300], demo=False)
        except AIError as e:
            log.warning("report AI failed: %s", e)

    answered = [t for t in req.history if not t.skipped]
    overall = sum(t.score or 0 for t in req.history) / max(1, len(req.history)) * 10
    mistakes: list[str] = []
    for e in req.evaluations:
        mistakes.extend(e.incorrect_statements[:1])
        if e.score < 4 and e.missing_points:
            mistakes.append(f"Missed core concept: {e.missing_points[0]}")
    level = ("solid" if overall >= 70 else "developing" if overall >= 45 else "early-stage")
    feedback = (
        f"You answered {len(answered)} of {len(req.history)} questions with an overall score of {overall:.0f}/100, "
        f"which reflects {level} preparation for a {req.config.role} interview. "
        + (f"Your strongest area was {strong[0]}. " if strong else "")
        + (f"Focus next on {', '.join(weak[:2])}, where key concepts were missing. " if weak else "")
        + "This summary was generated by the rule-based demo evaluator from your rubric scores."
    )
    improvements = []
    for e in req.evaluations:
        improvements.extend(e.suggestions[:1])
    return ReportResponse(
        overall_feedback=feedback,
        strengths=[f"{k}: averaged {avg[k]:.1f}/10" for k in strong] or ["Keep practising to establish strengths."],
        weaknesses=[f"{k}: averaged {avg[k]:.1f}/10" for k in weak],
        critical_mistakes=list(dict.fromkeys(mistakes))[:5],
        improvements=list(dict.fromkeys(improvements))[:6],
        study_plan=rule_study_plan(req.config.role, 7, weak, strong, 2),
        next_interview=(f"A {weak[0]} focused interview at the same difficulty" if weak
                        else "A harder adaptive interview or Pressure Mode level 1"),
        demo=True,
    )


# ---------------------------------------------------------------- rewrite
async def rewrite(req: RewriteRequest, provider: Provider | None) -> RewriteResponse:
    if provider:
        user = (f"Question: {req.question}\n{prompts.untrusted('candidate_answer', req.answer)}\n"
                + (prompts.untrusted("resume", req.resume_context, 2500) + "\n" if req.resume_context else "")
                + "Rewrite the candidate's answer four ways while preserving their real experience. Do NOT invent "
                "projects, metrics, employers or qualifications; if the answer lacks details, use neutral placeholders "
                "like [your metric]. Return JSON {\"concise\", \"detailed\", \"beginner\", \"interview_ready\"}.")
        try:
            raw = await provider.generate_json(SYSTEM, user, 1600)
            if all(raw.get(k) for k in ("concise", "detailed", "beginner", "interview_ready")):
                return RewriteResponse(**{k: str(raw[k])[:3000] for k in ("concise", "detailed", "beginner",
                                                                           "interview_ready")}, demo=False)
        except AIError:
            pass
    ref = next((q for q in bank.load_bank() if q["question"] == req.question), None)
    ideal = ref["expected_answer"] if ref else ""
    base = req.answer.strip() or "[Your answer]"
    sentences = re.split(r"(?<=[.!?])\s+", ideal) if ideal else []
    return RewriteResponse(
        concise=(sentences[0] if sentences else base[:240]),
        detailed=(ideal or base) + (" Key concepts to mention: " + ", ".join(ref["key_concepts"]) + "." if ref else ""),
        beginner=("In simple terms: " + (sentences[0] if sentences else base[:240]) + " Think of it like this: "
                  "start with the definition, then a small everyday example."),
        interview_ready=("Situation/definition: " + (sentences[0] if sentences else base[:200]) + " Approach: " +
                         (" ".join(sentences[1:3]) if len(sentences) > 1 else "explain your reasoning step by step.") +
                         " Example: [a concrete example from your own work]. Trade-off: [one limitation and when you'd choose differently]."),
        demo=True,
    )


# ---------------------------------------------------------------- resume
def extract_text(filename: str, content: bytes) -> str:
    name = filename.lower()
    if name.endswith(".pdf"):
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(content))
        return "\n".join((p.extract_text() or "") for p in reader.pages[:10])
    if name.endswith(".docx"):
        import docx

        d = docx.Document(io.BytesIO(content))
        return "\n".join(p.text for p in d.paragraphs)
    if name.endswith(".txt"):
        return content.decode("utf-8", errors="ignore")
    raise ValueError("Unsupported file type. Upload a PDF or DOCX file.")


SECTION_RE = {
    "education": r"education|academic",
    "skills": r"skills|technical skills|core competencies",
    "projects": r"projects?|academic projects|personal projects",
    "internships": r"internships?",
    "experience": r"experience|employment|work history",
    "certifications": r"certifications?|licenses|courses",
}


def heuristic_resume(text: str) -> ResumeData:
    lines = [ln.strip(" •-*\t") for ln in text.splitlines()]
    lines = [ln for ln in lines if ln]
    sections: dict[str, list[str]] = defaultdict(list)
    current = None
    for ln in lines:
        low = ln.lower().strip(": ")
        hit = next((k for k, rx in SECTION_RE.items() if re.fullmatch(rx, low)), None)
        if hit and len(ln) < 40:
            current = hit
            continue
        if current:
            sections[current].append(ln[:200])
    found = [s for s in SKILL_LEXICON if re.search(r"(?<![A-Za-z])" + re.escape(s) + r"(?![A-Za-z])", text, re.I)]
    skills = list(dict.fromkeys(found + [s.strip() for ln in sections["skills"] for s in re.split(r"[,|;]", ln)
                                         if 1 < len(s.strip()) < 30]))[:40]
    projects = sections["projects"][:8]
    qs = []
    for p in projects[:3]:
        title = p.split(":")[0][:80]
        qs += [f"In your project '{title}', why did you choose this problem and what was the target outcome?",
               f"What was the hardest technical decision in '{title}' and what alternatives did you consider?"]
    for s in skills[:3]:
        qs.append(f"You list {s}. Describe a specific situation where you applied it and what you'd do differently.")
    return ResumeData(name=lines[0][:80] if lines else "", education=sections["education"][:6], skills=skills,
                      projects=projects, internships=sections["internships"][:6],
                      experience=sections["experience"][:8], certifications=sections["certifications"][:6],
                      technologies=found[:30], suggested_questions=qs[:9])


async def parse_resume(text: str, provider: Provider | None) -> tuple[ResumeData, bool]:
    if provider:
        user = (prompts.untrusted("resume", text, 7000) + "\nExtract ONLY facts present in the resume. Return JSON "
                "{name, education:[], skills:[], projects:[one line each: title - what/how/result], internships:[], "
                "experience:[], certifications:[], technologies:[], suggested_questions:[9 personalised interview "
                "questions about their projects, decisions, metrics, leakage, deployment, business value]}")
        try:
            raw = await provider.generate_json(SYSTEM, user, 1800)
            return ResumeData(name=str(raw.get("name", ""))[:80], education=_strs(raw.get("education")),
                              skills=_strs(raw.get("skills"), 40), projects=_strs(raw.get("projects")),
                              internships=_strs(raw.get("internships")), experience=_strs(raw.get("experience")),
                              certifications=_strs(raw.get("certifications")),
                              technologies=_strs(raw.get("technologies"), 30),
                              suggested_questions=_strs(raw.get("suggested_questions"), 12)), False
        except AIError:
            pass
    return heuristic_resume(text), True


# ---------------------------------------------------------------- job description
async def analyze_jd(req: JDRequest, provider: Provider | None) -> JDResponse:
    have = {s.lower() for s in req.candidate_skills}
    if provider:
        user = (prompts.untrusted("job_description", req.text) + f"\nCandidate skills: {req.candidate_skills}\n"
                "Return JSON {title, required_skills:[], nice_to_have:[], missing_skills:[required skills the candidate "
                "lacks], topic_priorities:[ordered], questions:[10 role-specific interview questions], "
                "recommendations:[5 preparation steps]}")
        try:
            raw = await provider.generate_json(SYSTEM, user, 1800)
            return JDResponse(title=str(raw.get("title", req.role or "Role"))[:100],
                              required_skills=_strs(raw.get("required_skills"), 25),
                              nice_to_have=_strs(raw.get("nice_to_have"), 15),
                              missing_skills=_strs(raw.get("missing_skills"), 15),
                              topic_priorities=_strs(raw.get("topic_priorities"), 10),
                              questions=_strs(raw.get("questions"), 12),
                              recommendations=_strs(raw.get("recommendations"), 8), demo=False)
        except AIError:
            pass
    text = req.text
    found = [s for s in SKILL_LEXICON if re.search(r"(?<![A-Za-z])" + re.escape(s) + r"(?![A-Za-z])", text, re.I)]
    nice_block = re.split(r"nice to have|preferred|bonus|good to have", text, flags=re.I)
    nice = []
    if len(nice_block) > 1:
        nice = [s for s in found if re.search(re.escape(s), nice_block[1], re.I)]
    required = [s for s in found if s not in nice]
    missing = [s for s in required if s.lower() not in have]
    title_m = re.search(r"(data analyst|business analyst|product analyst|data scientist|machine learning engineer|"
                        r"ml engineer|ai engineer|generative ai engineer|data engineer)", text, re.I)
    title = title_m.group(1).title() if title_m else (req.role or "Target role")
    qb = bank.load_bank()
    qs = []
    for s in required[:6]:
        m = next((q["question"] for q in qb if s.lower() in (q["topic"] + " " + q["question"]).lower()), None)
        if m:
            qs.append(m)
    return JDResponse(
        title=title, required_skills=required, nice_to_have=nice, missing_skills=missing,
        topic_priorities=(missing + [s for s in required if s not in missing])[:8], questions=qs[:10],
        recommendations=[f"Build a small hands-on exercise using {s} and prepare to explain it." for s in missing[:3]]
        + ["Map each required skill to one concrete example from your experience.",
           "Run a Job Description Interview in InterviewX to rehearse these topics."],
        demo=True)


# ---------------------------------------------------------------- code review
async def code_review(req: CodeReviewRequest, provider: Provider | None) -> CodeReviewResponse:
    if provider:
        user = (f"Language: {req.language}\nProblem: {req.problem}\nTest results: {req.test_summary}\n"
                + prompts.untrusted("candidate_code", req.code, 10000)
                + "\nReview the code. Return JSON {summary, correctness, time_complexity, space_complexity, "
                "edge_cases:[], improvements:[], followup_question}")
        try:
            raw = await provider.generate_json(SYSTEM, user, 1200)
            return CodeReviewResponse(summary=str(raw.get("summary", ""))[:1200],
                                      correctness=str(raw.get("correctness", ""))[:600],
                                      time_complexity=str(raw.get("time_complexity", ""))[:120],
                                      space_complexity=str(raw.get("space_complexity", ""))[:120],
                                      edge_cases=_strs(raw.get("edge_cases"), 6),
                                      improvements=_strs(raw.get("improvements"), 6),
                                      followup_question=str(raw.get("followup_question", ""))[:400], demo=False)
        except AIError:
            pass
    code = req.code
    loops = len(re.findall(r"^\s*for |^\s*while ", code, re.M))
    nested = bool(re.search(r"^\s+for .*\n(\s+.*\n)*?\s{8,}for ", code, re.M))
    tc = "O(n^2) (nested loops detected)" if nested else ("O(n)" if loops else "O(1) / library-dependent")
    imps = []
    if req.language == "python":
        if "def " not in code:
            imps.append("Wrap logic in a function with a clear signature.")
        if re.search(r"\bexcept\s*:", code):
            imps.append("Avoid bare except; catch specific exceptions.")
        if nested:
            imps.append("Consider a hash map / set to remove the inner loop.")
    else:
        if re.search(r"select\s+\*", code, re.I):
            imps.append("Select only the columns you need instead of SELECT *.")
        if re.search(r"\bnot in\s*\(\s*select", code, re.I):
            imps.append("NOT IN with a subquery misbehaves with NULLs; prefer NOT EXISTS or a LEFT JOIN anti-join.")
        tc = "Depends on indexes; joins are typically O(n log n) with sorting/hashing"
    return CodeReviewResponse(
        summary="Static heuristic review (demo mode: configure an AI key for a full review).",
        correctness=req.test_summary or "Run the tests to verify correctness.", time_complexity=tc,
        space_complexity="O(n) if you build auxiliary collections, otherwise O(1)",
        edge_cases=["Empty input", "Duplicates", "NULL / None values", "Very large input"],
        improvements=imps or ["Add comments for non-obvious steps and test edge cases explicitly."],
        followup_question="How would your solution change if the input were 100x larger?", demo=True)
