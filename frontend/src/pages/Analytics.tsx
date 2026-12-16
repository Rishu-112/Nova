import { BarChart3, Clock, Gauge, Info, Layers, Target, TrendingUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Bar, BarChart, CartesianGrid, Cell, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { ScoreRing } from '@/components/report/ReportView'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, EmptyState, NativeSelect, Progress, Tip } from '@/components/ui/primitives'
import { useInterviews, usePracticeLogs } from '@/hooks/useData'
import { difficultyScores, READINESS_WEIGHTS, readiness, readinessHistory, timeManagement, topicScores, weeklySeries } from '@/lib/analytics'
import { MODES, ROLES } from '@/lib/config'
import { avg, fmtDate } from '@/lib/utils'
import { ChartTip } from './Overview'

const axis = { tick: { fill: 'var(--text-3)', fontSize: 11 }, axisLine: false, tickLine: false } as const
const toneFor = (v: number) => (v >= 75 ? 'var(--success)' : v >= 50 ? 'var(--warning)' : 'var(--danger)')

export default function Analytics() {
  const { data: all = [] } = useInterviews()
  const { data: practice = [] } = usePracticeLogs()
  const [role, setRole] = useState('')
  const records = useMemo(() => all.filter((r) => r.completed_at && (!role || r.config.role === role)), [all, role])

  const ready = useMemo(() => readiness(records), [records])
  const rHist = useMemo(() => readinessHistory(records).map((p) => ({ ...p, label: fmtDate(p.date) })), [records])
  const topics = useMemo(() => topicScores(records), [records])
  const diffs = useMemo(() => difficultyScores(records), [records])
  const weekly = useMemo(() => weeklySeries(records, 10), [records])
  const modes = useMemo(() => {
    const m: Record<string, number[]> = {}
    records.forEach((r) => (m[r.config.mode] ??= []).push(r.overall))
    return Object.entries(m).map(([k, v]) => ({ mode: MODES.find((x) => x.id === k)?.label ?? k, n: v.length, score: Math.round(avg(v)) })).sort((a, b) => b.n - a.n)
  }, [records])
  const turns = records.flatMap((r) => r.history)
  const answered = turns.filter((t) => !t.skipped)
  const avgResp = avg(answered.map((t) => t.response_seconds))
  const skipRate = turns.length ? Math.round(((turns.length - answered.length) / turns.length) * 100) : 0
  const followups = turns.filter((t) => t.kind === 'followup')
  const fuScore = Math.round(avg(followups.map((t) => t.score ?? 0)) * 10)
  const tm = Math.round(avg(records.map(timeManagement)))
  const drills = practice.reduce((a, p) => a + p.count, 0)

  if (!all.some((r) => r.completed_at)) {
    return <Page><PageHeader title="Analytics" /><EmptyState icon={<BarChart3 />} title="No data yet" description="Analytics are calculated only from your own completed interviews. Finish one to see your first insights." action={<Button asChild><Link to="/app/new">Start an interview</Link></Button>} /></Page>
  }

  return (
    <Page>
      <PageHeader title="Analytics" description="Calculated only from your completed interviews. No synthetic benchmarks."
        actions={<NativeSelect className="w-56" ariaLabel="Filter by role" value={role} onChange={setRole} options={[{ value: '', label: 'All roles' }, ...ROLES.map((r) => ({ value: r, label: r }))]} />} />

      {records.length === 0 ? <EmptyState icon={<Info />} title="No interviews for this role" description="Pick another role or All roles." /> : (
        <>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
            <Card>
              <CardHeader title="Interview readiness" icon={<Gauge />} subtitle={ready.sufficient ? `Weighted toward your ${ready.based_on} most recent interviews` : `Needs ${ready.needed} more interview${ready.needed > 1 ? 's' : ''}`} />
              {ready.sufficient ? (
                <div className="p-5">
                  <div className="flex items-center gap-5"><ScoreRing value={ready.score} label="Readiness" size={120} /><div><Badge tone="primary">{ready.level}</Badge><p className="mt-2 text-sm text-fg-2">A practice indicator, not a hiring prediction.</p></div></div>
                  <div className="mt-6 space-y-3">
                    {READINESS_WEIGHTS.map((w) => {
                      const v = Math.round(ready.parts[w.key])
                      return (
                        <div key={w.key}>
                          <div className="mb-1 flex items-center justify-between text-sm"><span className="text-fg-2">{w.label} <span className="text-xs text-fg-3">· {w.weight}%</span></span><span className="font-medium tabular-nums">{v}</span></div>
                          <Progress value={v} className="h-1.5" tone={v >= 75 ? 'success' : v >= 50 ? 'warning' : 'danger'} />
                        </div>
                      )
                    })}
                  </div>
                </div>
              ) : <p className="p-5 text-sm text-fg-3">Readiness combines technical and problem-solving scores, topic coverage, communication, consistency and time management. It appears after two completed interviews.</p>}
            </Card>

            <Card>
              <CardHeader title="Readiness over time" icon={<TrendingUp />} />
              <div className="h-72 px-2 pb-4 pt-4">
                {rHist.length < 2 ? <p className="px-4 text-sm text-fg-3">Shows once you have three or more interviews.</p> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={rHist} margin={{ left: -18, right: 12, top: 6 }}>
                      <CartesianGrid stroke="var(--border)" vertical={false} />
                      <XAxis dataKey="label" {...axis} />
                      <YAxis domain={[0, 100]} {...axis} />
                      <Tooltip content={<ChartTip unit="/100" />} />
                      <Line type="monotone" dataKey="score" stroke="var(--cyan)" strokeWidth={2.5} dot={{ r: 3, fill: 'var(--cyan)' }} />
                    </LineChart>
                  </ResponsiveContainer>
                )}
              </div>
            </Card>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Mini label="Interviews" value={String(records.length)} />
            <Mini label="Avg response" value={`${Math.round(avgResp)}s`} tip="Average time from question to submitted answer" />
            <Mini label="Skip rate" value={`${skipRate}%`} />
            <Mini label="Follow-up score" value={followups.length ? String(fuScore) : '–'} tip="How you handle NOVA’s follow-up questions" />
            <Mini label="Time management" value={`${tm}`} tip="Share of questions answered within time limits and not skipped" />
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-2">
            <Card>
              <CardHeader title="Score by topic" subtitle="Weakest at the bottom" icon={<Target />} />
              <div className="max-h-[420px] space-y-2.5 overflow-y-auto p-5">
                {topics.map((t) => (
                  <div key={t.topic} className="grid grid-cols-[minmax(0,1fr)_120px_64px] items-center gap-3 text-sm sm:grid-cols-[minmax(0,1fr)_180px_72px]">
                    <span className="truncate text-fg-2" title={t.topic}>{t.topic}</span>
                    <Progress value={t.score} className="h-1.5" tone={t.score >= 75 ? 'success' : t.score >= 50 ? 'warning' : 'danger'} />
                    <span className="text-right tabular-nums"><span className="font-medium">{t.score}</span> <span className="text-xs text-fg-3">×{t.n}</span></span>
                  </div>
                ))}
              </div>
            </Card>

            <div className="space-y-5">
              <Card>
                <CardHeader title="Interviews per week" icon={<Layers />} />
                <div className="h-48 px-2 pb-4 pt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={weekly} margin={{ left: -24, right: 12 }}>
                      <CartesianGrid stroke="var(--border)" vertical={false} />
                      <XAxis dataKey="week" {...axis} />
                      <YAxis allowDecimals={false} {...axis} />
                      <Tooltip content={<ChartTip />} cursor={{ fill: 'var(--card-2)' }} />
                      <Bar dataKey="count" fill="var(--primary)" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
              <Card>
                <CardHeader title="Score by difficulty" icon={<BarChart3 />} />
                <div className="h-48 px-2 pb-4 pt-4">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={diffs} margin={{ left: -24, right: 12 }}>
                      <CartesianGrid stroke="var(--border)" vertical={false} />
                      <XAxis dataKey="difficulty" {...axis} tickFormatter={(v: string) => v[0].toUpperCase() + v.slice(1)} />
                      <YAxis domain={[0, 100]} {...axis} />
                      <Tooltip content={<ChartTip unit="/100" />} cursor={{ fill: 'var(--card-2)' }} />
                      <Bar dataKey="score" radius={[6, 6, 0, 0]}>{diffs.map((d) => <Cell key={d.difficulty} fill={toneFor(d.score)} />)}</Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </div>
          </div>

          <Card className="mt-5">
            <CardHeader title="By interview type" icon={<Clock />} subtitle={`${drills} practice-arena and coding questions also completed`} />
            <div className="grid gap-3 p-5 sm:grid-cols-2 lg:grid-cols-4">
              {modes.map((m) => (
                <div key={m.mode} className="rounded-xl border border-line bg-card-2 p-4">
                  <div className="truncate text-sm font-medium">{m.mode}</div>
                  <div className="mt-2 flex items-baseline justify-between"><span className="font-display text-2xl font-semibold" style={{ color: toneFor(m.score) }}>{m.score}</span><span className="text-xs text-fg-3">{m.n} interview{m.n > 1 ? 's' : ''}</span></div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </Page>
  )
}

function Mini({ label, value, tip }: { label: string; value: string; tip?: string }) {
  const body = <Card className="p-4"><div className="flex items-center gap-1 text-xs text-fg-3">{label}{tip && <Info className="size-3" />}</div><div className="mt-1 font-display text-2xl font-semibold tabular-nums">{value}</div></Card>
  return tip ? <Tip content={tip}><div>{body}</div></Tip> : body
}
