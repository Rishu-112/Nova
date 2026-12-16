import { ArrowRight, Award, BookOpen, CalendarCheck, Clock, Flame, GitCompareArrows, Mic, Plus, Sparkles, Target, TrendingUp, Trophy } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Page } from '@/components/layout/AppShell'
import { ScoreRing } from '@/components/report/ReportView'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader, Counter, EmptyState, Progress, Skeleton } from '@/components/ui/primitives'
import { useAchievements, useInterviews, usePlans, usePracticeLogs } from '@/hooks/useData'
import { ACHIEVEMENTS, activityDays, practiceHours, readiness, streak, topicScores, weeklySeries } from '@/lib/analytics'
import { MODES } from '@/lib/config'
import { cn, dayKey, firstName, relTime, scoreTone } from '@/lib/utils'
import { useAuth } from '@/store/auth'

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

export function ChartTip({ active, payload, label, unit = '' }: { active?: boolean; payload?: { value: number; name?: string }[]; label?: string; unit?: string }) {
  if (!active || !payload?.length || payload[0].value == null) return null
  return <div className="rounded-lg border border-line bg-card px-2.5 py-1.5 text-xs shadow-card"><div className="text-fg-3">{label}</div><div className="font-semibold">{payload[0].value}{unit}</div></div>
}

export default function Overview() {
  const profile = useAuth((s) => s.profile)
  const { data: records = [], isLoading } = useInterviews()
  const { data: practice = [] } = usePracticeLogs()
  const { data: plans = [] } = usePlans()
  const { data: ach = {} } = useAchievements()

  const done = useMemo(() => records.filter((r) => r.completed_at), [records])
  const days = useMemo(() => activityDays(records, practice), [records, practice])
  const st = streak(days)
  const ready = useMemo(() => readiness(records, profile?.target_role || undefined), [records, profile?.target_role])
  const readyAny = ready.sufficient ? ready : readiness(records)
  const series = useMemo(() => weeklySeries(records), [records])
  const topics = useMemo(() => topicScores(done.slice(0, 15)), [done])
  const weak = topics.filter((t) => t.n >= 2).slice(-3).reverse()
  const avgScore = done.length ? Math.round(done.reduce((a, r) => a + r.overall, 0) / done.length) : 0
  const thisWeek = records.filter((r) => Date.now() - new Date(r.created_at).getTime() < 7 * 864e5).length
  const goal = profile?.weekly_goal ?? 3
  const plan = plans[0]
  const today = plan?.days.find((d) => !d.done)
  const unlocked = Object.keys(ach).length

  const last14 = Array.from({ length: 14 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - (13 - i)); return { k: dayKey(d), n: days[dayKey(d)] ?? 0, label: d.toLocaleDateString(undefined, { weekday: 'narrow' }) } })

  if (isLoading) return <Page><Skeleton className="h-9 w-72" /><div className="mt-6 grid gap-4 md:grid-cols-4">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28 rounded-2xl" />)}</div><Skeleton className="mt-6 h-72 rounded-2xl" /></Page>

  return (
    <Page>
      <div className="mb-8 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-sm text-fg-3">{greeting()},</p>
          <h1 className="text-2xl font-semibold tracking-tight md:text-[28px]">{firstName(profile?.full_name)} <span className="text-fg-3">· let’s get interview-ready</span></h1>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" asChild><Link to="/app/arena"><Target />Quick practice</Link></Button>
          <Button variant="gradient" magnetic asChild><Link to="/app/new"><Mic />Start interview</Link></Button>
        </div>
      </div>

      {done.length === 0 ? (
        <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
          <EmptyState className="py-16" icon={<Sparkles />} title="Your first mock interview takes 10 minutes"
            description="NOVA asks role-specific questions, follows up on your answers and gives you a detailed report with an ideal answer for every question."
            action={<div className="flex flex-wrap justify-center gap-2"><Button asChild><Link to="/app/new"><Plus />Set up an interview</Link></Button><Button asChild variant="secondary"><Link to="/app/questions">Browse questions</Link></Button></div>} />
          <Card className="p-6">
            <h3 className="font-semibold">How it works</h3>
            <ol className="mt-4 space-y-4 text-sm">
              {[['Pick a role and format', 'Technical, HR, SQL, Python, case study, pressure mode and more.'], ['Talk to NOVA', 'Answer by voice or text. NOVA adapts difficulty and asks follow-ups.'], ['Get your report', 'Scores, what you missed, ideal answers and a study plan.'], ['Track readiness', 'After two interviews you get a readiness score built from your results.']].map(([t, d], i) => (
                <li key={t} className="flex gap-3"><span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary">{i + 1}</span><div><div className="font-medium">{t}</div><div className="text-fg-2">{d}</div></div></li>
              ))}
            </ol>
          </Card>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <Kpi icon={<Mic />} label="Interviews" value={done.length} sub={`${thisWeek}/${goal} this week`} progress={(thisWeek / goal) * 100} />
            <Kpi icon={<TrendingUp />} label="Average score" value={avgScore} sub={`Best ${Math.round(Math.max(...done.map((r) => r.overall)))}`} valueClass={scoreTone(avgScore)} />
            <Kpi icon={<Flame />} label="Day streak" value={st} sub={st ? 'Keep it going' : 'Practise today to start one'} />
            <Kpi icon={<Clock />} label="Hours practised" value={practiceHours(records)} decimals={1} sub={`${practice.reduce((a, p) => a + p.count, 0)} drill questions`} />
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Score trend" subtitle="Average interview score per week" icon={<TrendingUp />} action={<Button size="sm" variant="ghost" asChild><Link to="/app/analytics">Analytics<ArrowRight /></Link></Button>} />
              <div className="h-64 px-2 pb-4 pt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={series} margin={{ left: -18, right: 12, top: 6 }}>
                    <defs><linearGradient id="ov" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--primary)" stopOpacity={0.35} /><stop offset="1" stopColor="var(--primary)" stopOpacity={0} /></linearGradient></defs>
                    <CartesianGrid stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="week" tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 100]} tick={{ fill: 'var(--text-3)', fontSize: 11 }} axisLine={false} tickLine={false} />
                    <Tooltip content={<ChartTip unit="/100" />} />
                    <Area type="monotone" dataKey="score" stroke="var(--primary)" strokeWidth={2.5} fill="url(#ov)" connectNulls dot={{ r: 3, fill: 'var(--primary)' }} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="flex flex-col">
              <CardHeader title="Interview readiness" subtitle={readyAny.sufficient ? `Based on your last ${readyAny.based_on} interviews` : 'Needs at least 2 interviews'} icon={<Trophy />} />
              <div className="flex flex-1 flex-col items-center justify-center p-5">
                {readyAny.sufficient ? (
                  <>
                    <ScoreRing value={readyAny.score} label="Readiness" />
                    <Badge tone="primary" className="mt-4">{readyAny.level}</Badge>
                    <Button size="sm" variant="ghost" className="mt-3" asChild><Link to="/app/analytics">See breakdown<ArrowRight /></Link></Button>
                  </>
                ) : (
                  <div className="text-center">
                    <div className="font-display text-4xl font-semibold text-fg-3">–</div>
                    <p className="mt-2 text-sm text-fg-2">Complete {readyAny.needed} more interview{readyAny.needed > 1 ? 's' : ''} to unlock your readiness score.</p>
                    <Button size="sm" className="mt-4" asChild><Link to="/app/new">Start one</Link></Button>
                  </div>
                )}
              </div>
            </Card>
          </div>

          <div className="mt-5 grid gap-5 lg:grid-cols-3">
            <Card className="lg:col-span-2">
              <CardHeader title="Recent interviews" icon={<Mic />} action={<Button size="sm" variant="ghost" asChild><Link to="/app/history">View all<ArrowRight /></Link></Button>} />
              <div className="divide-y divide-line p-2">
                {done.slice(0, 5).map((r) => (
                  <Link key={r.id} to={`/app/report/${r.id}`} className="flex items-center gap-4 rounded-xl px-3 py-3 transition hover:bg-card-2">
                    <div className={cn('w-10 text-right font-display text-lg font-semibold tabular-nums', scoreTone(r.overall))}>{Math.round(r.overall)}</div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-sm font-medium">{r.config.role} · {MODES.find((m) => m.id === r.config.mode)?.label ?? r.config.mode}</div>
                      <div className="text-xs text-fg-3">{relTime(r.created_at)} · {r.history.length} questions{r.config.pressure_level ? ` · Pressure L${r.config.pressure_level}` : ''}</div>
                    </div>
                    {r.demo && <Badge tone="cyan">Demo</Badge>}
                    <ArrowRight className="size-4 text-fg-3" />
                  </Link>
                ))}
              </div>
            </Card>

            <div className="space-y-5">
              <Card className="p-5">
                <div className="mb-3 flex items-center justify-between"><span className="text-sm font-semibold">Last 14 days</span><span className="text-xs text-fg-3">{st}-day streak</span></div>
                <div className="flex items-end justify-between gap-1">
                  {last14.map((d) => (
                    <div key={d.k} className="flex flex-1 flex-col items-center gap-1.5" title={`${d.k}: ${d.n} session${d.n === 1 ? '' : 's'}`}>
                      <div className={cn('aspect-square w-full rounded-md', d.n === 0 ? 'bg-card-2' : d.n === 1 ? 'bg-primary/40' : d.n === 2 ? 'bg-primary/70' : 'bg-primary')} />
                      <span className="text-[10px] text-fg-3">{d.label}</span>
                    </div>
                  ))}
                </div>
              </Card>

              <Card className="p-5">
                <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><Target className="size-4 text-warning" />Focus areas</div>
                {weak.length ? (
                  <div className="space-y-3">
                    {weak.map((t) => <div key={t.topic}><div className="mb-1 flex justify-between text-sm"><span className="truncate text-fg-2">{t.topic}</span><span className="font-medium tabular-nums">{t.score}</span></div><Progress value={t.score} tone={t.score >= 75 ? 'success' : t.score >= 50 ? 'warning' : 'danger'} className="h-1.5" /></div>)}
                    <Button size="sm" variant="secondary" className="mt-1 w-full" asChild><Link to="/app/arena"><BookOpen />Drill these topics</Link></Button>
                  </div>
                ) : <p className="text-sm text-fg-3">Answer a few more questions per topic to see where to focus.</p>}
              </Card>
            </div>
          </div>

          <div className="mt-5 grid gap-5 md:grid-cols-3">
            <QuickLink to="/app/plan" icon={<CalendarCheck />} title={today ? `Today: ${today.focus}` : 'AI study plan'} body={today ? `Day ${today.day} of ${plan!.days.length}` : 'Generate a day-by-day plan from your weak topics.'} />
            <QuickLink to="/app/twin" icon={<GitCompareArrows />} title="Interview Twin" body={done.length >= 2 ? 'Compare your latest interview with a past one.' : 'Unlocks after two interviews.'} />
            <QuickLink to="/app/achievements" icon={<Award />} title={`${unlocked}/${ACHIEVEMENTS.length} achievements`} body="Milestones earned from your real results." />
          </div>
        </>
      )}
    </Page>
  )
}

function Kpi({ icon, label, value, sub, decimals = 0, progress, valueClass }: { icon: React.ReactNode; label: string; value: number; sub: string; decimals?: number; progress?: number; valueClass?: string }) {
  return (
    <Card className="p-5">
      <div className="flex items-center justify-between text-sm text-fg-2"><span>{label}</span><span className="text-fg-3 [&_svg]:size-4">{icon}</span></div>
      <Counter value={value} decimals={decimals} className={cn('mt-2 block font-display text-3xl font-semibold', valueClass)} />
      <div className="mt-1 text-xs text-fg-3">{sub}</div>
      {progress != null && <Progress value={progress} className="mt-3 h-1.5" />}
    </Card>
  )
}

function QuickLink({ to, icon, title, body }: { to: string; icon: React.ReactNode; title: string; body: string }) {
  return (
    <Link to={to}>
      <Card interactive className="flex h-full items-start gap-3 p-5">
        <div className="grid size-9 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary [&_svg]:size-4">{icon}</div>
        <div className="min-w-0"><div className="truncate font-medium">{title}</div><div className="mt-0.5 text-sm text-fg-2">{body}</div></div>
      </Card>
    </Link>
  )
}
