/** Analytics computed exclusively from the user's real interview records. */
import type { Evaluation, InterviewRecord, Turn } from './types'
import { avg, clamp, dayKey } from './utils'

const DIFF = ['beginner', 'intermediate', 'advanced', 'expert']

export function scoreRecord(history: Turn[], evals: Evaluation[]) {
  const scores = history.map((t) => t.score ?? 0)
  const overall = Math.round(avg(scores) * 100) / 10
  const pick = (re: RegExp) => {
    const vals: number[] = []
    history.forEach((t) => {
      const e = evals.find((x) => x.question_id === t.question_id)
      if (!e) return vals.push(t.score ?? 0)
      const hits = Object.entries(e.rubric ?? {}).filter(([k]) => re.test(k.toLowerCase())).map(([, v]) => v)
      vals.push(hits.length ? avg(hits) : e.score)
    })
    return Math.round(avg(vals) * 10)
  }
  return {
    overall,
    scores: {
      technical: pick(/correct|technical|concept|accuracy/),
      problem_solving: pick(/problem|reason|structure|decision|design/),
      communication: pick(/communic|clarity|explanation/),
      practical: pick(/practical|application|impact|example|edge|specific/),
    },
  }
}

export function topicScores(records: InterviewRecord[]) {
  const m: Record<string, number[]> = {}
  records.forEach((r) => r.history.forEach((t) => { if (t.score != null) (m[t.topic] ??= []).push(t.score) }))
  return Object.entries(m).map(([topic, s]) => ({ topic, score: Math.round(avg(s) * 10), n: s.length })).sort((a, b) => b.score - a.score)
}

export function difficultyScores(records: InterviewRecord[]) {
  const m: Record<string, number[]> = {}
  records.forEach((r) => r.history.forEach((t) => (m[t.difficulty] ??= []).push(t.score ?? 0)))
  return DIFF.filter((d) => m[d]).map((d) => ({ difficulty: d, score: Math.round(avg(m[d]) * 10), n: m[d].length }))
}

export function timeManagement(r: InterviewRecord) {
  const answered = r.history.filter((t) => !t.skipped)
  if (!r.history.length) return 0
  const ok = r.history.filter((t) => !t.skipped && !t.timed_out && (!t.time_limit || t.response_seconds <= t.time_limit)).length
  return Math.round((ok / r.history.length) * 100 * (answered.length ? 1 : 0))
}

export const READINESS_WEIGHTS = [
  { key: 'technical', label: 'Technical performance', weight: 35 },
  { key: 'problem_solving', label: 'Problem-solving performance', weight: 20 },
  { key: 'coverage', label: 'Topic coverage', weight: 15 },
  { key: 'communication', label: 'Communication clarity', weight: 10 },
  { key: 'consistency', label: 'Performance consistency', weight: 10 },
  { key: 'time', label: 'Time management', weight: 10 },
] as const

export function readinessLevel(score: number) {
  if (score >= 90) return 'Advanced Preparation'
  if (score >= 75) return 'Strong Preparation'
  if (score >= 60) return 'Progressing'
  if (score >= 40) return 'Developing'
  return 'Foundation Building'
}

export function readiness(records: InterviewRecord[], role?: string) {
  const rs = records.filter((r) => r.completed_at && (!role || r.config.role === role)).slice(0, 8)
  if (rs.length < 2) return { sufficient: false as const, needed: 2 - rs.length }
  // Recent interviews count more.
  const w = rs.map((_, i) => 1 / (1 + i * 0.35))
  const wavg = (vals: number[]) => vals.reduce((a, v, i) => a + v * w[i], 0) / w.slice(0, vals.length).reduce((a, b) => a + b, 0)
  const technical = wavg(rs.map((r) => r.scores.technical))
  const problem = wavg(rs.map((r) => r.scores.problem_solving))
  const communication = wavg(rs.map((r) => r.scores.communication))
  const topics = new Set(rs.flatMap((r) => r.history.filter((t) => (t.score ?? 0) >= 5).map((t) => t.topic)))
  const coverage = clamp((topics.size / 12) * 100, 0, 100)
  const overalls = rs.slice(0, 5).map((r) => r.overall)
  const mean = avg(overalls)
  const sd = Math.sqrt(avg(overalls.map((o) => (o - mean) ** 2)))
  const consistency = clamp(100 - sd * 2.5, 0, 100)
  const time = wavg(rs.map(timeManagement))
  const parts = { technical, problem_solving: problem, coverage, communication, consistency, time }
  const score = Math.round(READINESS_WEIGHTS.reduce((a, c) => a + (parts[c.key] * c.weight) / 100, 0))
  return { sufficient: true as const, score, level: readinessLevel(score), parts, based_on: rs.length }
}

export function readinessHistory(records: InterviewRecord[]) {
  const done = records.filter((r) => r.completed_at).slice().reverse()
  const out: { date: string; score: number }[] = []
  for (let i = 2; i <= done.length; i++) {
    const r = readiness(done.slice(0, i).reverse())
    if (r.sufficient) out.push({ date: done[i - 1].created_at, score: r.score })
  }
  return out
}

export function activityDays(records: InterviewRecord[], practice: { date: string; count: number }[] = []) {
  const m: Record<string, number> = {}
  records.forEach((r) => { const k = dayKey(r.created_at); m[k] = (m[k] ?? 0) + 1 })
  practice.forEach((p) => { m[p.date] = (m[p.date] ?? 0) + Math.max(1, Math.round(p.count / 5)) })
  return m
}

export function streak(days: Record<string, number>) {
  let s = 0
  const d = new Date()
  if (!days[dayKey(d)]) d.setDate(d.getDate() - 1) // today not yet practised: count from yesterday
  while (days[dayKey(d)]) { s++; d.setDate(d.getDate() - 1) }
  return s
}

export function practiceHours(records: InterviewRecord[]) {
  return records.reduce((a, r) => a + r.duration_s, 0) / 3600
}

export function weeklySeries(records: InterviewRecord[], weeks = 8) {
  const out: { week: string; score: number | null; count: number }[] = []
  const now = new Date()
  for (let i = weeks - 1; i >= 0; i--) {
    const end = new Date(now); end.setDate(now.getDate() - i * 7)
    const start = new Date(end); start.setDate(end.getDate() - 7)
    const rs = records.filter((r) => { const t = new Date(r.created_at); return t > start && t <= end && r.completed_at })
    out.push({ week: end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), score: rs.length ? Math.round(avg(rs.map((r) => r.overall))) : null, count: rs.length })
  }
  return out
}

/* ---------------------------------------------------------------- Interview Twin */
export interface TwinMetrics {
  score: number; technical: number; communication: number; problem_solving: number; practical: number
  avgResponse: number; accuracy: number; skipped: number; difficulty: number; time: number; topics: Record<string, number>
}

export function twinMetrics(r: InterviewRecord): TwinMetrics {
  const answered = r.history.filter((t) => !t.skipped)
  const topics: Record<string, number[]> = {}
  r.history.forEach((t) => (topics[t.topic] ??= []).push(t.score ?? 0))
  const diffReached = Math.max(0, ...r.history.filter((t) => (t.score ?? 0) >= 6).map((t) => DIFF.indexOf(t.difficulty) + 1))
  return {
    score: r.overall, technical: r.scores.technical, communication: r.scores.communication, problem_solving: r.scores.problem_solving,
    practical: r.scores.practical, avgResponse: avg(answered.map((t) => t.response_seconds)),
    accuracy: r.history.length ? Math.round((r.history.filter((t) => (t.score ?? 0) >= 6).length / r.history.length) * 100) : 0,
    skipped: r.history.filter((t) => t.skipped).length, difficulty: diffReached, time: timeManagement(r),
    topics: Object.fromEntries(Object.entries(topics).map(([k, v]) => [k, Math.round(avg(v) * 10)])),
  }
}

export function comparability(a: InterviewRecord, b: InterviewRecord) {
  const notes: string[] = []
  if (a.config.role !== b.config.role) notes.push('different roles')
  if (a.config.mode !== b.config.mode) notes.push('different interview types')
  if (a.config.difficulty !== b.config.difficulty) notes.push('different difficulty')
  if ((a.config.pressure_level > 0) !== (b.config.pressure_level > 0)) notes.push('Pressure Mode vs normal')
  const ta = new Set(a.history.map((t) => t.topic)), tb = new Set(b.history.map((t) => t.topic))
  const overlap = [...ta].filter((t) => tb.has(t)).length / Math.max(1, Math.min(ta.size, tb.size))
  if (overlap < 0.34) notes.push('little topic overlap')
  return { comparable: notes.length === 0, notes, overlap }
}

/** Most comparable previous interview for `current` (same role/mode/difficulty preferred). */
export function bestComparable(records: InterviewRecord[], current: InterviewRecord) {
  const prev = records.filter((r) => r.id !== current.id && r.completed_at && r.created_at < current.created_at)
  return prev.map((r) => {
    const c = comparability(r, current)
    return { r, rank: (r.config.role === current.config.role ? 4 : 0) + (r.config.mode === current.config.mode ? 3 : 0) + (r.config.difficulty === current.config.difficulty ? 2 : 0) + c.overlap }
  }).sort((x, y) => y.rank - x.rank || y.r.created_at.localeCompare(x.r.created_at))[0]?.r ?? null
}

/** Same bank question answered in two interviews. */
export function sharedQuestions(a: InterviewRecord, b: InterviewRecord) {
  const root = (id: string) => id.replace(/-f\d+$/, '')
  return a.history.filter((t) => t.kind !== 'followup').flatMap((ta) => {
    const tb = b.history.find((x) => root(x.question_id) === root(ta.question_id) && x.kind !== 'followup')
    return tb ? [{ question: ta.text, id: root(ta.question_id), prev: ta, cur: tb,
      prevEval: a.evaluations.find((e) => e.question_id === ta.question_id), curEval: b.evaluations.find((e) => e.question_id === tb.question_id) }] : []
  })
}

/** Question ids for "Challenge My Twin": weakest, skipped and incomplete answers first. */
export function twinChallengeIds(records: InterviewRecord[], limit = 8) {
  const seen = new Map<string, number>()
  records.slice(0, 10).forEach((r) => r.history.forEach((t) => {
    if (t.kind === 'coding' || t.question_id.startsWith('gen-')) return
    const id = t.question_id.replace(/-f\d+$/, '')
    const s = t.skipped ? -1 : t.score ?? 0
    if (!seen.has(id) || s < (seen.get(id) ?? 10)) seen.set(id, s)
  }))
  return [...seen.entries()].filter(([, s]) => s < 7).sort((a, b) => a[1] - b[1]).slice(0, limit).map(([id]) => id)
}

/* ---------------------------------------------------------------- achievements */
export interface AchievementDef { code: string; title: string; desc: string; test: (rs: InterviewRecord[], streakDays: number) => boolean }
export const ACHIEVEMENTS: AchievementDef[] = [
  { code: 'first_interview', title: 'First Interview', desc: 'Complete your first mock interview', test: (rs) => rs.some((r) => r.completed_at) },
  { code: 'sql_specialist', title: 'SQL Specialist', desc: 'Average 75+ across 8 SQL answers', test: (rs) => topicAvg(rs, /sql|join|window|cte|aggregat|subquer|index|query/i, 8) >= 75 },
  { code: 'python_pro', title: 'Python Pro', desc: 'Average 75+ across 8 Python answers', test: (rs) => topicAvg(rs, /python|pandas|numpy|decorator|generator|oop|algorithm/i, 8) >= 75 },
  { code: 'ml_explorer', title: 'ML Explorer', desc: 'Answer 15 machine learning questions', test: (rs) => countTopics(rs, /regress|classif|forest|boost|cluster|pca|regulari|feature|metric|leakage|deploy|monitor|bias|svm|knn|bayes|tree/i) >= 15 },
  { code: 'consistency', title: 'Consistency Champion', desc: 'Complete 3 interviews in one week', test: (rs) => rs.filter((r) => Date.now() - new Date(r.created_at).getTime() < 7 * 864e5).length >= 3 },
  { code: 'pressure', title: 'Pressure Challenger', desc: 'Finish a Pressure Mode interview', test: (rs) => rs.some((r) => r.completed_at && r.config.pressure_level > 0) },
  { code: 'streak7', title: 'Seven-Day Streak', desc: 'Practise seven days in a row', test: (_, s) => s >= 7 },
  { code: 'personal_best', title: 'Personal Best', desc: 'Beat your previous best score', test: (rs) => { const d = rs.filter((r) => r.completed_at); if (d.length < 2) return false; const [latest, ...rest] = d; return latest.overall > Math.max(...rest.map((r) => r.overall)) } },
  { code: 'eighty', title: 'High Performer', desc: 'Score 80+ in any interview', test: (rs) => rs.some((r) => r.overall >= 80) },
  { code: 'ten', title: 'Dedicated', desc: 'Complete 10 interviews', test: (rs) => rs.filter((r) => r.completed_at).length >= 10 },
]
function topicAvg(rs: InterviewRecord[], re: RegExp, min: number) {
  const s = rs.flatMap((r) => r.history.filter((t) => re.test(t.topic)).map((t) => t.score ?? 0))
  return s.length >= min ? avg(s) * 10 : 0
}
function countTopics(rs: InterviewRecord[], re: RegExp) { return rs.flatMap((r) => r.history.filter((t) => re.test(t.topic))).length }

export function xp(records: InterviewRecord[], practiceCount: number) {
  return Math.round(records.reduce((a, r) => a + 50 + r.overall, 0) + practiceCount * 5)
}
