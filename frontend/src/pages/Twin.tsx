import { AlertTriangle, ArrowDownRight, ArrowRight, ArrowUpRight, GitCompareArrows, Minus, Swords } from 'lucide-react'
import { useMemo } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Legend, PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from 'recharts'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, EmptyState, NativeSelect } from '@/components/ui/primitives'
import { useInterviews } from '@/hooks/useData'
import { bestComparable, comparability, sharedQuestions, twinChallengeIds, twinMetrics, type TwinMetrics } from '@/lib/analytics'
import { MODES } from '@/lib/config'
import type { InterviewRecord } from '@/lib/types'
import { cn, fmtDate } from '@/lib/utils'

const label = (r: InterviewRecord) => `${fmtDate(r.created_at, { month: 'short', day: 'numeric' })} · ${r.config.role} · ${MODES.find((m) => m.id === r.config.mode)?.label ?? r.config.mode} · ${Math.round(r.overall)}`

const ROWS: { key: keyof TwinMetrics; label: string; fmt?: (v: number) => string; lowerBetter?: boolean }[] = [
  { key: 'score', label: 'Overall score', fmt: (v) => String(Math.round(v)) },
  { key: 'technical', label: 'Technical' },
  { key: 'problem_solving', label: 'Problem solving' },
  { key: 'communication', label: 'Communication' },
  { key: 'practical', label: 'Practical application' },
  { key: 'accuracy', label: 'Answers scoring 6+', fmt: (v) => `${v}%` },
  { key: 'time', label: 'Time management' },
  { key: 'avgResponse', label: 'Avg response time', fmt: (v) => `${Math.round(v)}s`, lowerBetter: true },
  { key: 'skipped', label: 'Questions skipped', lowerBetter: true },
  { key: 'difficulty', label: 'Highest difficulty handled', fmt: (v) => ['–', 'Beginner', 'Intermediate', 'Advanced', 'Expert'][v] ?? '–' },
]

function Change({ a, b, lowerBetter, fmt }: { a: number; b: number; lowerBetter?: boolean; fmt?: (v: number) => string }) {
  const d = b - a
  if (Math.abs(d) < 0.5) return <span className="inline-flex items-center gap-0.5 text-xs text-fg-3"><Minus className="size-3.5" />same</span>
  const better = lowerBetter ? d < 0 : d > 0
  const Icon = d > 0 ? ArrowUpRight : ArrowDownRight
  return <span className={cn('inline-flex items-center gap-0.5 text-xs font-medium', better ? 'text-success' : 'text-danger')}><Icon className="size-3.5" />{d > 0 ? '+' : ''}{fmt ? fmt(Math.abs(d)).replace(/^/, d < 0 ? '-' : '') : Math.round(d)}</span>
}

export default function Twin() {
  const [params, setParams] = useSearchParams()
  const { data: all = [] } = useInterviews()
  const done = useMemo(() => all.filter((r) => r.completed_at), [all])

  const b = done.find((r) => r.id === params.get('b')) ?? done[0]
  const a = done.find((r) => r.id === params.get('a')) ?? (b ? bestComparable(done, b) : null)
  // Keep "a" as the earlier interview.
  const [past, cur] = a && b && a.created_at > b.created_at ? [b, a] : [a, b]
  const challenge = useMemo(() => twinChallengeIds(done), [done])

  if (done.length < 2 || !past || !cur) {
    return (
      <Page>
        <PageHeader title="Interview Twin" description="Your past self is your fairest benchmark." />
        <EmptyState icon={<GitCompareArrows />} title="Unlocks after two interviews" description={`Interview Twin compares your latest interview with your most comparable past one: same role, type and difficulty where possible. ${done.length === 1 ? 'One more to go.' : ''}`} action={<Button asChild><Link to="/app/new">Start an interview</Link></Button>} />
      </Page>
    )
  }

  const ma = twinMetrics(past), mb = twinMetrics(cur)
  const comp = comparability(past, cur)
  const shared = sharedQuestions(past, cur)
  const topics = [...new Set([...Object.keys(ma.topics), ...Object.keys(mb.topics)])]
  const radar = [
    { k: 'Technical', a: ma.technical, b: mb.technical }, { k: 'Problem solving', a: ma.problem_solving, b: mb.problem_solving },
    { k: 'Communication', a: ma.communication, b: mb.communication }, { k: 'Practical', a: ma.practical, b: mb.practical }, { k: 'Time', a: ma.time, b: mb.time },
  ]
  const pickOpts = done.map((r) => ({ value: r.id, label: label(r) }))

  return (
    <Page>
      <PageHeader title="Interview Twin" description="Compare two of your interviews side by side, down to the same question answered twice."
        actions={challenge.length > 0 && <Button asChild><Link to={`/app/new?ids=${challenge.join(',')}&skip=1`}><Swords />Challenge my twin ({challenge.length})</Link></Button>} />

      <Card className="mb-5 grid gap-3 p-4 md:grid-cols-2">
        <div><div className="mb-1.5 text-xs font-medium text-fg-3">Past interview</div><NativeSelect ariaLabel="Past interview" value={past.id} onChange={(v) => setParams({ a: v, b: cur.id }, { replace: true })} options={pickOpts} /></div>
        <div><div className="mb-1.5 text-xs font-medium text-fg-3">Recent interview</div><NativeSelect ariaLabel="Recent interview" value={cur.id} onChange={(v) => setParams({ a: past.id, b: v }, { replace: true })} options={pickOpts} /></div>
      </Card>

      {past.id === cur.id ? <p className="text-sm text-warning">Choose two different interviews.</p> : (
        <>
          {!comp.comparable && (
            <div className="mb-5 flex items-start gap-2 rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-sm text-warning">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />These interviews aren’t directly comparable ({comp.notes.join(', ')}). Treat differences as a rough guide.
            </div>
          )}

          <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
            <Card className="overflow-hidden">
              <div className="grid grid-cols-[1fr_90px_90px_80px] gap-2 border-b border-line bg-card-2/50 px-5 py-3 text-xs font-semibold text-fg-3">
                <span>Metric</span><span className="text-right">Past</span><span className="text-right">Recent</span><span className="text-right">Change</span>
              </div>
              {ROWS.map((row) => (
                <div key={row.key} className="grid grid-cols-[1fr_90px_90px_80px] items-center gap-2 border-b border-line/60 px-5 py-2.5 text-sm last:border-0">
                  <span className="text-fg-2">{row.label}</span>
                  <span className="text-right tabular-nums text-fg-3">{row.fmt ? row.fmt(ma[row.key] as number) : ma[row.key] as number}</span>
                  <span className="text-right font-medium tabular-nums">{row.fmt ? row.fmt(mb[row.key] as number) : mb[row.key] as number}</span>
                  <span className="text-right">{row.key === 'difficulty' ? <Change a={ma.difficulty} b={mb.difficulty} /> : <Change a={ma[row.key] as number} b={mb[row.key] as number} lowerBetter={row.lowerBetter} fmt={row.key === 'avgResponse' ? (v) => `${Math.round(v)}s` : row.key === 'accuracy' ? (v) => `${Math.round(v)}%` : undefined} />}</span>
                </div>
              ))}
            </Card>
            <Card>
              <CardHeader title="Skill shape" subtitle="Past vs recent" />
              <div className="h-80 p-2">
                <ResponsiveContainer width="100%" height="100%">
                  <RadarChart data={radar} outerRadius="70%">
                    <PolarGrid stroke="var(--border-strong)" />
                    <PolarAngleAxis dataKey="k" tick={{ fill: 'var(--text-3)', fontSize: 11 }} />
                    <Radar name="Past" dataKey="a" stroke="var(--text-3)" fill="var(--text-3)" fillOpacity={0.12} />
                    <Radar name="Recent" dataKey="b" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.28} />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {topics.length > 0 && (
            <Card className="mt-5">
              <CardHeader title="Topics" subtitle="Scores for topics covered in either interview" />
              <div className="grid gap-x-8 gap-y-2 p-5 md:grid-cols-2">
                {topics.map((t) => (
                  <div key={t} className="flex items-center justify-between gap-3 border-b border-line/50 py-1.5 text-sm">
                    <span className="truncate text-fg-2">{t}</span>
                    <span className="flex shrink-0 items-center gap-3 tabular-nums">
                      <span className="text-fg-3">{ma.topics[t] ?? '–'}</span><ArrowRight className="size-3 text-fg-3" /><span className="font-medium">{mb.topics[t] ?? '–'}</span>
                      {ma.topics[t] != null && mb.topics[t] != null && <Change a={ma.topics[t]} b={mb.topics[t]} />}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          )}

          <Card className="mt-5">
            <CardHeader title="Same question, twice" subtitle={shared.length ? `${shared.length} question${shared.length > 1 ? 's' : ''} appeared in both interviews` : 'No overlapping questions. Use “Challenge my twin” to re-answer your weakest ones.'} />
            {shared.length > 0 && (
              <div className="space-y-4 p-5">
                {shared.map((s) => (
                  <div key={s.id} className="rounded-xl border border-line p-4">
                    <div className="font-medium">{s.question}</div>
                    <div className="mt-3 grid gap-3 md:grid-cols-2">
                      {([['Past', s.prev, s.prevEval], ['Recent', s.cur, s.curEval]] as const).map(([l, t, e]) => (
                        <div key={l} className="rounded-lg bg-card-2 p-3">
                          <div className="mb-1 flex items-center justify-between text-xs"><span className="font-semibold text-fg-3">{l}</span><Badge tone={(t.score ?? 0) >= 7 ? 'success' : (t.score ?? 0) >= 5 ? 'warning' : 'danger'}>{t.skipped ? 'Skipped' : `${t.score ?? 0}/10`}</Badge></div>
                          <p className="line-clamp-5 text-sm text-fg-2">{t.skipped ? '—' : t.answer}</p>
                          {e?.missing_points.length ? <p className="mt-2 text-xs text-warning">Missing: {e.missing_points.slice(0, 3).join(', ')}</p> : null}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>

          <div className="mt-5 flex flex-wrap gap-2">
            <Button variant="secondary" asChild><Link to={`/app/report/${past.id}`}>Past report</Link></Button>
            <Button variant="secondary" asChild><Link to={`/app/report/${cur.id}`}>Recent report</Link></Button>
          </div>
        </>
      )}
    </Page>
  )
}
