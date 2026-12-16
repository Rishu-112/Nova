"""Pydantic models shared by the API and the interview engine.

Everything the candidate sends is validated and length-limited here before it
reaches any prompt.
"""
from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field, field_validator

Difficulty = Literal["beginner", "intermediate", "advanced", "expert", "adaptive"]
QDifficulty = Literal["beginner", "intermediate", "advanced", "expert"]
Personality = Literal["mentor", "professional", "senior", "strict", "pressure"]

MAX_ANSWER = 6000
MAX_CONTEXT = 8000


class InterviewConfig(BaseModel):
    candidate_name: str = Field("Candidate", max_length=80)
    role: str = Field("Data Scientist", max_length=80)
    experience: str = Field("Fresher", max_length=60)
    mode: str = Field("technical", max_length=40)
    topics: list[str] = Field(default_factory=list, max_length=20)
    difficulty: Difficulty = "intermediate"
    duration_min: int = Field(30, ge=3, le=120)
    personality: Personality = "professional"
    pressure_level: int = Field(0, ge=0, le=3)
    company: Optional[str] = Field(None, max_length=60)
    language: str = Field("en-US", max_length=12)
    resume_context: Optional[str] = Field(None, max_length=MAX_CONTEXT)
    jd_context: Optional[str] = Field(None, max_length=MAX_CONTEXT)
    question_ids: list[str] = Field(default_factory=list, max_length=60)  # e.g. "Challenge my twin"

    @field_validator("topics")
    @classmethod
    def _trim_topics(cls, v: list[str]) -> list[str]:
        return [t.strip()[:60] for t in v if t.strip()]


class AskedQuestion(BaseModel):
    question_id: str = Field(..., max_length=80)
    text: str = Field(..., max_length=2000)
    topic: str = Field("General", max_length=80)
    difficulty: QDifficulty = "intermediate"
    kind: Literal["main", "followup", "coding"] = "main"
    parent_id: Optional[str] = Field(None, max_length=80)
    time_limit: Optional[int] = None


class Turn(AskedQuestion):
    answer: str = Field("", max_length=MAX_ANSWER)
    skipped: bool = False
    timed_out: bool = False
    response_seconds: float = 0
    score: Optional[float] = None


class Question(AskedQuestion):
    spoken: str = Field("", max_length=2400)  # what NOVA says (may include an acknowledgement)
    is_coding: bool = False
    coding_language: Optional[Literal["python", "sql"]] = None
    expected_answer: Optional[str] = None  # never shown during interview; used by demo evaluator


class Evaluation(BaseModel):
    question_id: str
    score: float = Field(..., ge=0, le=10)
    correct_points: list[str] = Field(default_factory=list)
    missing_points: list[str] = Field(default_factory=list)
    incorrect_statements: list[str] = Field(default_factory=list)
    ideal_answer: str = ""
    suggestions: list[str] = Field(default_factory=list)
    confidence: float = Field(0.7, ge=0, le=1)
    recommended_topics: list[str] = Field(default_factory=list)
    rubric: dict[str, float] = Field(default_factory=dict)  # criterion -> 0..10
    source: Literal["ai", "demo"] = "ai"


class TurnRequest(BaseModel):
    config: InterviewConfig
    history: list[Turn] = Field(default_factory=list, max_length=80)
    current: Optional[AskedQuestion] = None
    answer: Optional[str] = Field(None, max_length=MAX_ANSWER)
    skipped: bool = False
    timed_out: bool = False
    response_seconds: float = 0
    elapsed_seconds: float = 0


class TurnResponse(BaseModel):
    evaluation: Optional[Evaluation] = None
    next: Optional[Question] = None
    done: bool = False
    closing: str = ""
    provider: str = "demo"
    demo: bool = True


class ClarifyRequest(BaseModel):
    config: InterviewConfig
    question: AskedQuestion
    request: str = Field("", max_length=500)


class ClarifyResponse(BaseModel):
    text: str
    demo: bool


class ReportRequest(BaseModel):
    config: InterviewConfig
    history: list[Turn] = Field(..., max_length=80)
    evaluations: list[Evaluation] = Field(default_factory=list, max_length=80)


class StudyDay(BaseModel):
    day: int
    focus: str
    revision_topics: list[str] = Field(default_factory=list)
    conceptual_questions: list[str] = Field(default_factory=list)
    coding_problems: list[str] = Field(default_factory=list)
    sql_practice: list[str] = Field(default_factory=list)
    project_prep: list[str] = Field(default_factory=list)
    mock_interview: str = ""


class ReportResponse(BaseModel):
    overall_feedback: str
    strengths: list[str]
    weaknesses: list[str]
    critical_mistakes: list[str]
    improvements: list[str]
    study_plan: list[StudyDay]
    next_interview: str
    demo: bool


class RewriteRequest(BaseModel):
    question: str = Field(..., max_length=2000)
    answer: str = Field(..., max_length=MAX_ANSWER)
    resume_context: Optional[str] = Field(None, max_length=MAX_CONTEXT)


class RewriteResponse(BaseModel):
    concise: str
    detailed: str
    beginner: str
    interview_ready: str
    demo: bool


class ResumeData(BaseModel):
    name: str = ""
    education: list[str] = Field(default_factory=list)
    skills: list[str] = Field(default_factory=list)
    projects: list[str] = Field(default_factory=list)
    internships: list[str] = Field(default_factory=list)
    experience: list[str] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    technologies: list[str] = Field(default_factory=list)
    suggested_questions: list[str] = Field(default_factory=list)


class ResumeParseResponse(BaseModel):
    text_chars: int
    data: ResumeData
    demo: bool


class JDRequest(BaseModel):
    text: str = Field(..., min_length=40, max_length=MAX_CONTEXT)
    candidate_skills: list[str] = Field(default_factory=list, max_length=100)
    role: Optional[str] = Field(None, max_length=80)


class JDResponse(BaseModel):
    title: str
    required_skills: list[str]
    nice_to_have: list[str]
    missing_skills: list[str]
    topic_priorities: list[str]
    questions: list[str]
    recommendations: list[str]
    demo: bool


class CodeReviewRequest(BaseModel):
    language: Literal["python", "sql"]
    problem: str = Field(..., max_length=4000)
    code: str = Field(..., max_length=12000)
    test_summary: str = Field("", max_length=2000)


class CodeReviewResponse(BaseModel):
    summary: str
    correctness: str
    time_complexity: str
    space_complexity: str
    edge_cases: list[str]
    improvements: list[str]
    followup_question: str
    demo: bool


class StudyPlanRequest(BaseModel):
    role: str = Field(..., max_length=80)
    days: Literal[3, 7, 14, 30] = 7
    hours_per_day: float = Field(2, ge=0.5, le=12)
    weak_topics: list[str] = Field(default_factory=list, max_length=30)
    strong_topics: list[str] = Field(default_factory=list, max_length=30)
    interview_date: Optional[str] = Field(None, max_length=20)


class StudyPlanResponse(BaseModel):
    days: list[StudyDay]
    demo: bool
