import { API_URL } from './config'
import { localReport, localTurn } from './localEngine'
import { accessToken } from './supabase'
import type { AskedQuestion, Evaluation, InterviewConfig, ReportResponse, ResumeData, StudyDay, Turn, TurnResponse } from './types'

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

/** True when the failure is network-level (backend asleep/offline), not a validation or quota answer. */
export const isNetworkError = (e: unknown) => !(e instanceof ApiError) || e.status === 0 || e.status >= 502

async function request<T>(path: string, init: RequestInit & { timeoutMs?: number } = {}): Promise<T> {
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), init.timeoutMs ?? 45000)
  const headers = new Headers(init.headers)
  const token = await accessToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  try {
    const r = await fetch(`${API_URL}${path}`, { ...init, headers, signal: ctrl.signal })
    if (!r.ok) {
      let msg = `Request failed (${r.status})`
      try { msg = (await r.json()).detail ?? msg } catch { /* not json */ }
      throw new ApiError(r.status, msg)
    }
    return (await r.json()) as T
  } catch (e) {
    if (e instanceof ApiError) throw e
    throw new ApiError(0, (e as Error).name === 'AbortError' ? 'The server took too long to respond.' : 'Cannot reach the InterviewX server.')
  } finally {
    clearTimeout(timer)
  }
}

const post = <T>(path: string, body: unknown, timeoutMs?: number) => request<T>(path, { method: 'POST', body: JSON.stringify(body), timeoutMs })

export interface ApiStatus {
  ok: boolean; provider: string; model: string | null; demo: boolean; questions: number; coding_problems: number
  auth: boolean; guest: boolean; usage: { used: number; limit: number; remaining: number }
}

export const api = {
  health: () => request<{ status: string; provider: string }>('/health', { timeoutMs: 8000 }),
  status: () => request<ApiStatus>('/api/status', { timeoutMs: 60000 }),
  aiCheck: () => request<{ ok: boolean; provider: string; detail: string }>('/api/status/ai', { timeoutMs: 15000 }),

  async turn(cfg: InterviewConfig, history: Turn[], current: AskedQuestion | null, answer: string, opts: { skipped?: boolean; timedOut?: boolean; responseSeconds?: number; elapsed: number }): Promise<TurnResponse> {
    const strip = (t: Turn) => ({ ...t, asked_at: undefined })
    try {
      return await post<TurnResponse>('/api/interview/turn', {
        config: cfg, history: history.map(strip), current, answer, skipped: !!opts.skipped, timed_out: !!opts.timedOut,
        response_seconds: opts.responseSeconds ?? 0, elapsed_seconds: opts.elapsed,
      }, 40000)
    } catch (e) {
      if (isNetworkError(e)) return localTurn(cfg, history, current, answer, !!opts.skipped, !!opts.timedOut, opts.elapsed)
      throw e
    }
  },

  clarify: (cfg: InterviewConfig, question: AskedQuestion, req = '') =>
    post<{ text: string; demo: boolean }>('/api/interview/clarify', { config: cfg, question, request: req }, 20000),

  async report(cfg: InterviewConfig, history: Turn[], evaluations: Evaluation[]): Promise<ReportResponse> {
    try {
      return await post<ReportResponse>('/api/interview/report', { config: cfg, history: history.map((t) => ({ ...t, asked_at: undefined })), evaluations }, 60000)
    } catch (e) {
      if (isNetworkError(e)) return localReport(cfg, history, evaluations)
      throw e
    }
  },

  rewrite: (question: string, answer: string, resume_context?: string) =>
    post<{ concise: string; detailed: string; beginner: string; interview_ready: string; demo: boolean }>('/api/rewrite', { question, answer, resume_context }),

  studyPlan: (body: { role: string; days: 3 | 7 | 14 | 30; hours_per_day: number; weak_topics: string[]; strong_topics: string[]; interview_date?: string }) =>
    post<{ days: StudyDay[]; demo: boolean }>('/api/study-plan', body, 60000),

  jd: (text: string, candidate_skills: string[], role?: string) =>
    post<{ title: string; required_skills: string[]; nice_to_have: string[]; missing_skills: string[]; topic_priorities: string[]; questions: string[]; recommendations: string[]; demo: boolean }>('/api/jd/analyze', { text, candidate_skills, role }),

  codeReview: (language: 'python' | 'sql', problem: string, code: string, test_summary: string) =>
    post<{ summary: string; correctness: string; time_complexity: string; space_complexity: string; edge_cases: string[]; improvements: string[]; followup_question: string; demo: boolean }>('/api/code/review', { language, problem, code, test_summary }),

  parseResume(file: File) {
    const fd = new FormData()
    fd.append('file', file)
    return request<{ text_chars: number; data: ResumeData; demo: boolean }>('/api/resume/parse', { method: 'POST', body: fd, timeoutMs: 60000 })
  },
}
