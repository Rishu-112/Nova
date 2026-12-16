export type QDifficulty = 'beginner' | 'intermediate' | 'advanced' | 'expert'
export type Difficulty = QDifficulty | 'adaptive'
export type Personality = 'mentor' | 'professional' | 'senior' | 'strict' | 'pressure'
export type Interaction = 'camera' | 'voice' | 'text'

export interface InterviewConfig {
  candidate_name: string
  role: string
  experience: string
  mode: string
  topics: string[]
  difficulty: Difficulty
  duration_min: number
  personality: Personality
  pressure_level: number
  company?: string | null
  language: string
  resume_context?: string | null
  jd_context?: string | null
  question_ids: string[]
}

export interface SessionPrefs {
  interaction: Interaction
  voiceURI?: string
  rate: number
  silenceMs: number
  autoSubmit: boolean
  countdownSounds: boolean
  extraTimePct: number // accessibility accommodation for Pressure Mode
}

export interface AskedQuestion {
  question_id: string
  text: string
  topic: string
  difficulty: QDifficulty
  kind: 'main' | 'followup' | 'coding'
  parent_id?: string | null
  time_limit?: number | null
}

export interface Question extends AskedQuestion {
  spoken: string
  is_coding: boolean
  coding_language?: 'python' | 'sql' | null
  expected_answer?: string | null
}

export interface Turn extends AskedQuestion {
  answer: string
  skipped: boolean
  timed_out: boolean
  response_seconds: number
  score?: number | null
  asked_at?: number // ms offset from interview start
}

export interface Evaluation {
  question_id: string
  score: number
  correct_points: string[]
  missing_points: string[]
  incorrect_statements: string[]
  ideal_answer: string
  suggestions: string[]
  confidence: number
  recommended_topics: string[]
  rubric: Record<string, number>
  source: 'ai' | 'demo'
  flagged?: boolean
}

export interface TurnResponse {
  evaluation?: Evaluation | null
  next?: Question | null
  done: boolean
  closing: string
  provider: string
  demo: boolean
}

export interface StudyDay {
  day: number
  focus: string
  revision_topics: string[]
  conceptual_questions: string[]
  coding_problems: string[]
  sql_practice: string[]
  project_prep: string[]
  mock_interview: string
  done?: boolean
}

export interface ReportResponse {
  overall_feedback: string
  strengths: string[]
  weaknesses: string[]
  critical_mistakes: string[]
  improvements: string[]
  study_plan: StudyDay[]
  next_interview: string
  demo: boolean
}

export interface EnvEvent {
  type: string
  at: number
  duration_ms?: number
}

export interface InterviewRecord {
  id: string
  created_at: string
  completed_at?: string
  config: InterviewConfig
  prefs: Pick<SessionPrefs, 'interaction'>
  history: Turn[]
  evaluations: Evaluation[]
  report?: ReportResponse | null
  duration_s: number
  overall: number // 0-100
  scores: { technical: number; problem_solving: number; communication: number; practical: number }
  env_summary?: Record<string, number>
  demo: boolean
  bookmarks?: string[]
  shared_token?: string | null
}

export interface BankQuestion {
  id: string
  category: string
  topic: string
  difficulty: QDifficulty
  roles: string[]
  question: string
  expected_answer: string
  key_concepts: string[]
  common_mistakes: string[]
  follow_ups: string[]
  rubric: { criterion: string; weight: number; look_for: string }[]
  time_sec: number
}

export interface TestCase { args: unknown[]; expected: unknown }

export interface CodingProblem {
  id: string
  language: 'python' | 'sql'
  title: string
  difficulty: QDifficulty
  topic: string
  prompt: string
  starter: string
  solution_notes: string
  // python
  entry?: string
  tests?: TestCase[]
  hidden_tests?: TestCase[]
  constraints?: string
  // sql
  schema?: string
  seed?: string
  hidden_seed?: string
  tables?: string[]
  relationships?: string[]
  reference?: string
  ordered?: boolean
  hints?: string
}

export interface Profile {
  id: string
  full_name: string
  avatar_url?: string | null
  organization?: string
  degree?: string
  graduation_year?: number | null
  target_role?: string
  experience_level?: string
  skills: string[]
  preferred_language?: string
  goals?: string
  weekly_goal?: number
}

export interface ResumeData {
  name: string
  education: string[]
  skills: string[]
  projects: string[]
  internships: string[]
  experience: string[]
  certifications: string[]
  technologies: string[]
  suggested_questions: string[]
}

export interface StoredResume {
  id: string
  file_name: string
  created_at: string
  data: ResumeData
  storage_path?: string | null
}

export interface StudyPlanRecord {
  id: string
  created_at: string
  role: string
  days: StudyDay[]
  demo: boolean
}
