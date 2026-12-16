import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Bookmark, BookmarkCheck, CheckCircle2, ChevronDown, Clock, Lightbulb, Minus, Sparkles, Target, Wand2, XCircle } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from 'recharts'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, Counter, Progress, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/primitives'
import { readinessLevel, timeManagement } from '@/lib/analytics'
import { api } from '@/lib/api'
import { MODES } from '@/lib/config'
import type { Evaluation, InterviewRecord, Turn } from '@/lib/types'
import { cn, fmtDate, fmtDuration } from '@/lib/utils'
import { ISSUE_COPY, type EnvIssue } from '@/lib/vision'

export function ScoreRing({ value, size = 132, label = 'Overall' }: { value: number; size?: number; label?: string }) {
  const r = size / 2 - 10, c = 2 * Math.PI * r
  const color = value >= 75 ? 'var(--success)' : value >= 50 ? 'var(--warning)' : 'var(--danger)'
  return (
    <div className="relative grid place-items-center" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="absolute inset-0 -rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--border-strong)" strokeWidth="9" />
        <motion.circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="9" strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - value / 100) }} transition={{ duration: 1.2, ease: [0.16, 1, 0.3, 1] }} />
      </svg>
      <div className="text-center">
        <Counter value={value} className="font-display text-3xl font-semibold" />
        <div className="text-[11px] uppercase tracking-wider text-fg-3">{label}</div>
      </div>
    </div>
  )
}

function Delta({ cur, prev }: { cur: number; prev?: number }) {
  if (prev == null) return null
  const d = Math.round(cur - prev)
  const Icon = d > 0 ? ArrowUpRight : d < 0 ? ArrowDownRight : Minus
  return <span className={cn('inline-flex items-center text-xs font-medium', d > 0 ? 'text-success' : d < 0 ? 'text-danger' : 'text-fg-3')}><Icon className="size-3.5" />{d > 0 ? '+' : ''}{d}</span>
}

function List({ items, icon, tone }: { items: string[]; icon: ReactNode; tone: string }) {
  if (!items.length) return <p className="text-sm text-fg-3">Nothing to note.</p>
  return (
    <ul className="space-y-2">
      {items.map((s, i) => <li key={i} className="flex gap-2.5 text-sm"><span className={cn('mt-0.5 shrink-0 [&_svg]:size-4', tone)}>{icon}</span><span className="text-fg-2">{s}</span></li>)}
    </ul>
  )
}

export function ReportView({ record: r, previous, owner = false, bookmarks = [], onBookmark }: {
  record: InterviewRecord; previous?: InterviewRecord | null; owner?: boolean; bookmarks?: string[]; onBookmark?: (id: string) => void
}) {
  const rep = r.report
  const mode = MODES.find((m) => m.id === r.config.mode)?.label ?? r.config.mode
  const subs = [
    { key: 'technical', label: 'Technical', v: r.scores.technical },
    { key: 'problem_solving', label: 'Problem solving', v: r.scores.problem_solving },
    { key: 'communication', label: 'Communication', v: r.scores.communication },
    { key: 'practical', label: 'Practical', v: r.scores.practical },
    { key: 'time', label: 'Time mgmt', v: timeManagement(r) },
  ] as const
  const env = Object.entries(r.env_summary ?? {}).filter(([, n]) => n > 0)
  const answered = r.history.filter((t) => !t.skipped).length

  return (
    <div className="space-y-6">
      {/* Hero */}
      <Card className="relative overflow-hidden p-6 md:p-8">
        <div className="aurora pointer-events-none absolute inset-0 opacity-30" />
        <div className="relative flex flex-col gap-8 md:flex-row md:items-center">
          <ScoreRing value={Math.round(r.overall)} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="primary">{readinessLevel(r.overall)}</Badge>
              {r.config.pressure_level > 0 && <Badge tone="danger">Pressure L{r.config.pressure_level}</Badge>}
              {r.demo && <Badge tone="cyan">Demo evaluator</Badge>}
              {previous && <span className="text-xs text-fg-3">vs previous comparable: <Delta cur={r.overall} prev={previous.overall} /></span>}
            </div>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight">{r.config.role} · {mode}</h2>
            <p className="mt-1 text-sm text-fg-2">
              {fmtDate(r.created_at, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · {fmtDuration(r.duration_s)} · {answered}/{r.history.length} answered · <span className="capitalize">{r.config.difficulty}</span>
            </p>
            <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
              {subs.map((s) => (
                <div key={s.key}>
                  <div className="flex items-baseline justify-between text-xs text-fg-3"><span>{s.label}</span><Delta cur={s.v} prev={previous ? (s.key === 'time' ? timeManagement(previous) : previous.scores[s.key]) : undefined} /></div>
                  <div className="mt-1 font-display text-lg font-semibold tabular-nums">{s.v}</div>
                  <Progress value={s.v} className="mt-1 h-1.5" tone={s.v >= 75 ? 'success' : s.v >= 50 ? 'warning' : 'danger'} />
                </div>
              ))}
            </div>
          </div>
          <div className="hidden h-44 w-52 shrink-0 lg:block">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={subs.map((s) => ({ k: s.label, v: s.v }))} outerRadius="72%">
                <PolarGrid stroke="var(--border-strong)" />
                <PolarAngleAxis dataKey="k" tick={{ fill: 'var(--text-3)', fontSize: 10 }} />
                <Radar dataKey="v" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.25} isAnimationActive={false} />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </Card>

      <Tabs defaultValue="summary">
        <TabsList className="overflow-x-auto">
          <TabsTrigger value="summary">Summary</TabsTrigger>
          <TabsTrigger value="questions">Questions ({r.history.length})</TabsTrigger>
          {rep?.study_plan?.length ? <TabsTrigger value="plan">Study plan</TabsTrigger> : null}
        </TabsList>

        <TabsContent value="summary" className="mt-5 space-y-5">
          {rep ? (
            <>
              <Card className="p-5"><div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-primary" />NOVA’s feedback</div><p className="text-[15px] leading-relaxed text-fg-2">{rep.overall_feedback}</p></Card>
              <div className="grid gap-5 md:grid-cols-2">
                <Card><CardHeader title="Strengths" icon={<CheckCircle2 />} /><div className="p-5 pt-4"><List items={rep.strengths} icon={<CheckCircle2 />} tone="text-success" /></div></Card>
                <Card><CardHeader title="Areas to improve" icon={<Target />} /><div className="p-5 pt-4"><List items={rep.weaknesses} icon={<Target />} tone="text-warning" /></div></Card>
                <Card><CardHeader title="Critical mistakes" icon={<AlertTriangle />} /><div className="p-5 pt-4"><List items={rep.critical_mistakes} icon={<XCircle />} tone="text-danger" /></div></Card>
                <Card><CardHeader title="Recommendations" icon={<Lightbulb />} /><div className="p-5 pt-4"><List items={rep.improvements} icon={<Lightbulb />} tone="text-primary" /></div></Card>
              </div>
              {rep.next_interview && <Card className="flex items-center gap-3 p-5"><div className="grid size-9 place-items-center rounded-xl bg-primary-soft text-primary"><ArrowUpRight className="size-4" /></div><div><div className="text-xs text-fg-3">Suggested next interview</div><div className="text-sm font-medium">{rep.next_interview}</div></div></Card>}
            </>
          ) : <Card className="p-5 text-sm text-fg-2">The written report could not be generated for this interview. Scores and per-question feedback are below.</Card>}

          <TopicBars history={r.history} />

          {env.length > 0 && (
            <Card className="p-5">
              <div className="mb-1 text-sm font-semibold">Environment notes</div>
              <p className="mb-3 text-xs text-fg-3">Shown for your awareness only. These never affect your score.</p>
              <div className="flex flex-wrap gap-2">{env.map(([k, n]) => <Badge key={k} tone="warning">{ISSUE_COPY[k as EnvIssue]?.text.replace(/\.$/, '') ?? k} ×{n}</Badge>)}</div>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="questions" className="mt-5 space-y-3">
          {r.history.map((t, i) => (
            <QuestionItem key={`${t.question_id}-${i}`} i={i} t={t} e={r.evaluations.find((x) => x.question_id === t.question_id)} owner={owner}
              bookmarked={bookmarks.includes(t.question_id.replace(/-f\d+$/, ''))} onBookmark={onBookmark} />
          ))}
        </TabsContent>

        {rep?.study_plan?.length ? (
          <TabsContent value="plan" className="mt-5 grid gap-3 md:grid-cols-2">
            {rep.study_plan.map((d) => (
              <Card key={d.day} className="p-5">
                <div className="flex items-center gap-2"><Badge tone="primary">Day {d.day}</Badge><span className="font-medium">{d.focus}</span></div>
                <div className="mt-3 space-y-1.5 text-sm text-fg-2">
                  {d.revision_topics.length > 0 && <div><span className="text-fg-3">Revise:</span> {d.revision_topics.join(', ')}</div>}
                  {d.conceptual_questions.length > 0 && <div><span className="text-fg-3">Concepts:</span> {d.conceptual_questions.join(' · ')}</div>}
                  {d.coding_problems.length > 0 && <div><span className="text-fg-3">Python:</span> {d.coding_problems.join(', ')}</div>}
                  {d.sql_practice.length > 0 && <div><span className="text-fg-3">SQL:</span> {d.sql_practice.join(', ')}</div>}
                  {d.project_prep.length > 0 && <div><span className="text-fg-3">Projects:</span> {d.project_prep.join(' ')}</div>}
                  {d.mock_interview && <div><span className="text-fg-3">Mock:</span> {d.mock_interview}</div>}
                </div>
              </Card>
            ))}
          </TabsContent>
        ) : null}
      </Tabs>
    </div>
  )
}

function TopicBars({ history }: { history: Turn[] }) {
  const m: Record<string, number[]> = {}
  history.forEach((t) => (m[t.topic] ??= []).push(t.score ?? 0))
  const rows = Object.entries(m).map(([k, v]) => ({ k, s: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10), n: v.length })).sort((a, b) => b.s - a.s)
  if (rows.length < 2) return null
  return (
    <Card className="p-5">
      <div className="mb-4 text-sm font-semibold">Score by topic</div>
      <div className="space-y-3">
        {rows.map((r) => (
          <div key={r.k} className="grid grid-cols-[minmax(0,180px)_1fr_48px] items-center gap-3 text-sm">
            <span className="truncate text-fg-2" title={r.k}>{r.k}</span>
            <Progress value={r.s} tone={r.s >= 75 ? 'success' : r.s >= 50 ? 'warning' : 'danger'} />
            <span className="text-right font-medium tabular-nums">{r.s}</span>
          </div>
        ))}
      </div>
    </Card>
  )
}

function QuestionItem({ i, t, e, owner, bookmarked, onBookmark }: { i: number; t: Turn; e?: Evaluation; owner: boolean; bookmarked: boolean; onBookmark?: (id: string) => void }) {
  const [open, setOpen] = useState(false)
  const [rw, setRw] = useState<null | Record<'concise' | 'detailed' | 'beginner' | 'interview_ready', string>>(null)
  const [rwBusy, setRwBusy] = useState(false)
  const [rwErr, setRwErr] = useState<string | null>(null)
  const score = t.score ?? 0
  const rewrite = async () => {
    setRwBusy(true); setRwErr(null)
    try { const r = await api.rewrite(t.text, t.answer); setRw(r) } catch (err) { setRwErr((err as Error).message) }
    setRwBusy(false)
  }
  return (
    <Card className="overflow-hidden">
      <button className="flex w-full items-start gap-4 p-4 text-left transition hover:bg-card-2/60" onClick={() => setOpen(!open)} aria-expanded={open}>
        <div className={cn('grid size-10 shrink-0 place-items-center rounded-xl font-display text-sm font-semibold tabular-nums', t.skipped ? 'bg-card-2 text-fg-3' : score >= 7.5 ? 'bg-success/10 text-success' : score >= 5 ? 'bg-warning/10 text-warning' : 'bg-danger/10 text-danger')}>
          {t.skipped ? '–' : score.toFixed(score % 1 ? 1 : 0)}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-fg-3">
            <span>Q{i + 1}</span>{t.kind === 'followup' && <Badge tone="cyan">Follow-up</Badge>}{t.kind === 'coding' && <Badge tone="warning">Coding</Badge>}
            <span>· {t.topic}</span><span className="capitalize">· {t.difficulty}</span>
            <span className="flex items-center gap-1">· <Clock className="size-3" />{Math.round(t.response_seconds)}s</span>
            {t.timed_out && <Badge tone="danger">Timed out</Badge>}{t.skipped && <Badge>Skipped</Badge>}
          </div>
          <div className="mt-1 font-medium">{t.text}</div>
        </div>
        <ChevronDown className={cn('mt-1 size-4 shrink-0 text-fg-3 transition', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-4 border-t border-line p-4 md:pl-[72px]">
              <div>
                <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-fg-3">Your answer</div>
                <pre className={cn('whitespace-pre-wrap font-sans text-sm text-fg-2', t.kind === 'coding' && 'rounded-xl bg-bg-2 p-3 font-mono text-xs')}>{t.skipped ? 'Skipped' : t.answer || '(empty)'}</pre>
              </div>
              {e && (
                <>
                  <div className="grid gap-4 md:grid-cols-3">
                    <div><div className="mb-1.5 text-xs font-semibold text-success">What you got right</div><List items={e.correct_points} icon={<CheckCircle2 />} tone="text-success" /></div>
                    <div><div className="mb-1.5 text-xs font-semibold text-warning">Missing</div><List items={e.missing_points} icon={<Target />} tone="text-warning" /></div>
                    <div><div className="mb-1.5 text-xs font-semibold text-danger">Incorrect</div><List items={e.incorrect_statements} icon={<XCircle />} tone="text-danger" /></div>
                  </div>
                  {Object.keys(e.rubric ?? {}).length > 0 && (
                    <div className="flex flex-wrap gap-2">{Object.entries(e.rubric).map(([k, v]) => <Badge key={k}>{k}: {Number(v).toFixed(1)}</Badge>)}</div>
                  )}
                  {e.ideal_answer && <div className="rounded-xl border border-primary/20 bg-primary-soft p-4"><div className="mb-1 text-xs font-semibold text-primary">Ideal answer</div><p className="whitespace-pre-wrap text-sm leading-relaxed">{e.ideal_answer}</p></div>}
                  {e.suggestions.length > 0 && <div><div className="mb-1.5 text-xs font-semibold text-fg-3">How to improve</div><List items={e.suggestions} icon={<Lightbulb />} tone="text-primary" /></div>}
                </>
              )}
              {owner && (
                <div className="flex flex-wrap gap-2">
                  {!t.skipped && t.kind !== 'coding' && t.answer && <Button size="sm" variant="secondary" onClick={rewrite} loading={rwBusy}><Wand2 />Rewrite my answer</Button>}
                  {onBookmark && !t.question_id.startsWith('gen-') && t.kind !== 'coding' && (
                    <Button size="sm" variant="ghost" onClick={() => onBookmark(t.question_id.replace(/-f\d+$/, ''))}>{bookmarked ? <BookmarkCheck className="text-primary" /> : <Bookmark />}{bookmarked ? 'Bookmarked' : 'Bookmark'}</Button>
                  )}
                </div>
              )}
              {rwErr && <p className="text-sm text-danger">{rwErr}</p>}
              {rw && (
                <Tabs defaultValue="interview_ready">
                  <TabsList><TabsTrigger value="interview_ready">Interview-ready</TabsTrigger><TabsTrigger value="concise">Concise</TabsTrigger><TabsTrigger value="detailed">Detailed</TabsTrigger><TabsTrigger value="beginner">Simple</TabsTrigger></TabsList>
                  {(['interview_ready', 'concise', 'detailed', 'beginner'] as const).map((k) => <TabsContent key={k} value={k} className="mt-3 whitespace-pre-wrap rounded-xl bg-card-2 p-4 text-sm leading-relaxed">{rw[k]}</TabsContent>)}
                </Tabs>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}
