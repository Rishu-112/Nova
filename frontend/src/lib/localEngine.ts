/**
 * In-browser demo engine. Used only when the API is unreachable (offline, or a free-tier
 * backend cold start), so an interview never dead-ends. It mirrors the backend's demo
 * evaluator: rubric-based scoring by key-concept coverage. Results are labelled demo.
 */
import { loadBank, loadCoding } from './bank'
import { ROLE_CATEGORIES } from './config'
import type { AskedQuestion, BankQuestion, Evaluation, InterviewConfig, Question, ReportResponse, StudyDay, Turn, TurnResponse } from './types'

const ORDER = ['beginner', 'intermediate', 'advanced', 'expert'] as const
const STOP = new Set('the a an and or of to in for on with is are be by as it that this its at from can'.split(' '))
const MODE_CATS: Record<string, string[]> = {
  hr: ['HR & Behavioral'], sql: ['SQL'], python: ['Python'], ml: ['Machine Learning', 'Deep Learning'],
  case: ['Case Studies & Puzzles'], guesstimate: ['Case Studies & Puzzles'],
}
const PRESSURE = [0, 90, 60, 30]
const ACKS: Record<string, string[]> = {
  mentor: ['Thanks, that’s helpful.', 'Good, let’s build on that.', 'Nice, thank you.'],
  professional: ['Thank you.', 'Understood.', 'Okay, noted.'],
  senior: ['Okay.', 'Noted.', 'Alright, let’s go deeper.'],
  strict: ['Noted.', 'Next.'],
  pressure: ['Noted. Keep pace.', 'Okay, moving on.'],
}

const tokens = (t: string) => (t.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((w) => !STOP.has(w))
const stem = (w: string) => (w.length > 5 ? w.slice(0, 5) : w)

export function demoEvaluate(qid: string, answer: string, concepts: string[], expected: string, skipped: boolean, timedOut: boolean): Evaluation {
  const base = { question_id: qid, incorrect_statements: [], ideal_answer: expected, recommended_topics: [], source: 'demo' as const }
  if (skipped || !answer.trim()) {
    return { ...base, score: 0, correct_points: [], missing_points: concepts.slice(0, 6), confidence: 0.9, rubric: {},
      suggestions: ['Even a partial answer earns credit: describe your approach or the parts you know.'] }
  }
  const stems = new Set(tokens(answer).map(stem))
  const hit = (c: string) => { const ws = tokens(c).map(stem); return ws.length > 0 && ws.filter((w) => stems.has(w)).length / ws.length >= 0.6 }
  const covered = concepts.filter(hit)
  const missing = concepts.filter((c) => !covered.includes(c))
  const coverage = covered.length / Math.max(1, concepts.length)
  const words = answer.split(/\s+/).length
  const substance = Math.min(1, words / 60)
  const structure = /\b(first|second|because|for example|e\.g\.|therefore|however|trade-?off)\b/i.test(answer) ? 1 : 0.5
  const score = Math.round(Math.max(0, Math.min(10, 1.5 + 6 * coverage + 1.5 * substance + structure - (timedOut ? 0.5 : 0))) * 10) / 10
  const suggestions: string[] = []
  if (missing.length) suggestions.push(`Cover these concepts explicitly: ${missing.slice(0, 3).join(', ')}.`)
  if (words < 35) suggestions.push('Develop the answer further: define the idea, explain why it matters, give an example.')
  return { ...base, score, correct_points: covered.map((c) => `Covered: ${c}`), missing_points: missing, confidence: 0.5,
    suggestions: suggestions.length ? suggestions : ['Strong coverage. Add a concrete real-world example to stand out.'],
    rubric: { 'Technical correctness': 2 + 8 * coverage, 'Conceptual understanding': 2 + 8 * coverage, 'Communication clarity': 2 + 8 * ((substance + structure) / 2) } }
}

function toQuestion(cfg: InterviewConfig, q: BankQuestion, kind: 'main' | 'followup' = 'main'): Question {
  return { question_id: q.id, text: q.question, spoken: q.question, topic: q.topic, difficulty: q.difficulty, kind,
    is_coding: false, expected_answer: q.expected_answer, time_limit: cfg.pressure_level ? PRESSURE[cfg.pressure_level] * (q.category.includes('Case') ? 3 : 1) : null }
}

export async function localTurn(cfg: InterviewConfig, history: Turn[], current: AskedQuestion | null, answer: string, skipped: boolean, timedOut: boolean, elapsed: number): Promise<TurnResponse> {
  const bank = await loadBank()
  let evaluation: Evaluation | null = null
  let follow: string | null = null
  const all = [...history]
  if (current) {
    const root = bank.find((q) => q.id === (current.parent_id || current.question_id))
    evaluation = demoEvaluate(current.question_id, answer, root?.key_concepts ?? [], root?.expected_answer ?? '', skipped, timedOut)
    const depth = history.filter((t) => t.kind === 'followup' && t.parent_id === (current.parent_id || current.question_id)).length + (current.kind === 'followup' ? 1 : 0)
    const maxF = [1, 1, 2, 3][cfg.pressure_level] ?? 1
    if (!skipped && root && depth < maxF && cfg.mode !== 'rapid' && evaluation.score >= 3 && evaluation.score <= 8.5) {
      follow = root.follow_ups[Math.min(depth, root.follow_ups.length - 1)] ?? null
    }
    all.push({ ...current, answer, skipped, timed_out: timedOut, response_seconds: 0, score: evaluation.score })
  }
  const ack = skipped ? 'No problem, let’s move on.' : (ACKS[cfg.personality] ?? ACKS.professional)[all.length % 2]
  const cap = Math.max(4, Math.floor(cfg.duration_min * (cfg.pressure_level >= 2 ? 2.2 : 1.2)))
  if (current && (cfg.duration_min * 60 - elapsed < 40 || all.length >= cap)) {
    return { evaluation, done: true, closing: `That brings us to the end of the interview, ${cfg.candidate_name}. Thank you. I’m preparing your report now.`, provider: 'local', demo: true }
  }
  if (follow && current) {
    const root = current.parent_id || current.question_id
    const n = all.filter((t) => t.parent_id === root).length + 1
    return { evaluation, done: false, closing: '', provider: 'local', demo: true,
      next: { question_id: `${root}-f${n}`, text: follow, spoken: `${ack} ${follow}`, topic: current.topic, difficulty: current.difficulty,
        kind: 'followup', parent_id: root, is_coding: false, time_limit: cfg.pressure_level ? PRESSURE[cfg.pressure_level] : null } }
  }
  const asked = new Set(all.map((t) => t.question_id))
  for (const id of cfg.question_ids) {
    const q = bank.find((b) => b.id === id)
    if (q && !asked.has(id)) return { evaluation, done: false, closing: '', provider: 'local', demo: true, next: { ...toQuestion(cfg, q), spoken: `${current ? ack : 'Let’s begin.'} ${q.question}` } }
  }
  const cats = cfg.topics.length ? null : (MODE_CATS[cfg.mode] ?? ROLE_CATEGORIES[cfg.role] ?? ROLE_CATEGORIES['Data Scientist'])
  const tl = new Set(cfg.topics.map((t) => t.toLowerCase()))
  let pool = bank.filter((q) => !asked.has(q.id) && (cats ? cats.includes(q.category) : tl.has(q.topic.toLowerCase()) || tl.has(q.category.toLowerCase())))
  if (!pool.length) pool = bank.filter((q) => !asked.has(q.id))
  const target = cfg.difficulty === 'adaptive' ? adaptiveTarget(all) : cfg.difficulty
  const pref = pool.filter((q) => q.difficulty === target)
  const counts: Record<string, number> = {}
  all.forEach((t) => (counts[t.topic] = (counts[t.topic] ?? 0) + 1))
  const cand = (pref.length ? pref : pool)
  const low = Math.min(...cand.map((q) => counts[q.topic] ?? 0))
  const pick = cand.filter((q) => (counts[q.topic] ?? 0) === low)
  const q = pick[Math.floor(Math.random() * pick.length)]
  return { evaluation, done: false, closing: '', provider: 'local', demo: true, next: { ...toQuestion(cfg, q), spoken: `${current ? ack : 'Let’s begin.'} ${q.question}` } }
}

function adaptiveTarget(hist: Turn[]) {
  const recent = hist.slice(-4).map((t) => t.score ?? 5)
  let level = hist.length ? Math.max(0, ORDER.indexOf(hist[hist.length - 1].difficulty)) : 1
  if (recent.length) {
    const a = recent.reduce((x, y) => x + y, 0) / recent.length
    if (a >= 7.5) level = Math.min(3, level + 1)
    else if (a < 4.5) level = Math.max(0, level - 1)
  }
  return ORDER[level]
}

export async function localReport(cfg: InterviewConfig, history: Turn[], evals: Evaluation[]): Promise<ReportResponse> {
  const byTopic: Record<string, number[]> = {}
  history.forEach((t) => (byTopic[t.topic] ??= []).push(t.score ?? 0))
  const avgs = Object.entries(byTopic).map(([k, v]) => [k, v.reduce((a, b) => a + b, 0) / v.length] as const).sort((a, b) => b[1] - a[1])
  const strong = avgs.filter(([, v]) => v >= 6.5).map(([k]) => k).slice(0, 4)
  const weak = avgs.filter(([, v]) => v < 6).map(([k]) => k).reverse().slice(0, 4)
  const overall = (history.reduce((a, t) => a + (t.score ?? 0), 0) / Math.max(1, history.length)) * 10
  const coding = await loadCoding()
  const plan: StudyDay[] = Array.from({ length: 7 }, (_, d) => {
    const topic = (weak.length ? weak : ROLE_CATEGORIES[cfg.role] ?? ['SQL'])[d % Math.max(1, weak.length || 3)]
    return { day: d + 1, focus: d % 4 === 3 ? 'Review & mixed mock' : `${topic} deep dive`, revision_topics: [topic], conceptual_questions: [],
      coding_problems: [coding.filter((c) => c.language === 'python')[d % 12]?.title ?? ''].filter(Boolean),
      sql_practice: [coding.filter((c) => c.language === 'sql')[d % 12]?.title ?? ''].filter(Boolean),
      project_prep: d % 3 === 0 ? ['Rehearse a 2-minute walkthrough of your strongest project.'] : [], mock_interview: d === 6 ? `15-minute ${topic} mock interview` : '' }
  })
  return {
    overall_feedback: `You answered ${history.filter((t) => !t.skipped).length} of ${history.length} questions with an overall score of ${overall.toFixed(0)}/100. ${strong[0] ? `Your strongest area was ${strong[0]}. ` : ''}${weak.length ? `Focus next on ${weak.slice(0, 2).join(', ')}. ` : ''}Generated offline by the rule-based demo evaluator.`,
    strengths: strong.map((k) => `${k}: averaged ${byTopic[k] && (byTopic[k].reduce((a, b) => a + b, 0) / byTopic[k].length).toFixed(1)}/10`),
    weaknesses: weak.map((k) => `${k}: averaged ${(byTopic[k].reduce((a, b) => a + b, 0) / byTopic[k].length).toFixed(1)}/10`),
    critical_mistakes: evals.filter((e) => e.score < 4 && e.missing_points.length).map((e) => `Missed core concept: ${e.missing_points[0]}`).slice(0, 5),
    improvements: [...new Set(evals.flatMap((e) => e.suggestions.slice(0, 1)))].slice(0, 6),
    study_plan: plan,
    next_interview: weak[0] ? `A ${weak[0]} focused interview at the same difficulty` : 'A harder adaptive interview or Pressure Mode level 1',
    demo: true,
  }
}
