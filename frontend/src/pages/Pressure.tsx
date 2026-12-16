import { ArrowRight, Clock, Flame, Gauge, ShieldCheck, Timer, Zap } from 'lucide-react'
import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, CardHeader } from '@/components/ui/primitives'
import { useInterviews } from '@/hooks/useData'
import { PRESSURE_LEVELS, ROLES } from '@/lib/config'
import { avg, cn, relTime, scoreTone } from '@/lib/utils'
import { useAuth } from '@/store/auth'

const ICONS = [<Gauge key="1" />, <Zap key="2" />, <Flame key="3" />]

export default function Pressure() {
  const { data: records = [] } = useInterviews()
  const target = useAuth((s) => s.profile?.target_role)
  const role = target && (ROLES as readonly string[]).includes(target) ? target : undefined
  const sessions = useMemo(() => records.filter((r) => r.completed_at && r.config.pressure_level > 0), [records])

  const stats = useMemo(() => {
    const timed = sessions.flatMap((r) => r.history.filter((t) => t.time_limit))
    const onTime = timed.filter((t) => !t.timed_out && !t.skipped).length
    return {
      onTimePct: timed.length ? Math.round((onTime / timed.length) * 100) : null,
      avgResp: timed.length ? avg(timed.filter((t) => !t.skipped).map((t) => t.response_seconds)) : null,
      best: PRESSURE_LEVELS.map((p) => { const s = sessions.filter((r) => r.config.pressure_level === p.level); return s.length ? Math.round(Math.max(...s.map((r) => r.overall))) : null }),
      highest: Math.max(0, ...sessions.map((r) => r.config.pressure_level)),
    }
  }, [sessions])

  return (
    <Page>
      <PageHeader eyebrow={<Badge tone="danger"><Flame />Signature mode</Badge>} title="Pressure Mode" description="Timed answers, deeper counter-questions and rising difficulty. Built to make real interviews feel calm by comparison." />

      <div className="grid gap-4 md:grid-cols-3">
        {PRESSURE_LEVELS.map((p, i) => {
          return (
            <Card key={p.level} className={cn('relative overflow-hidden p-6', p.level === 3 && 'border-danger/30')}>
              <div className={cn('absolute -right-10 -top-10 size-36 rounded-full blur-3xl', p.level === 1 ? 'bg-warning/20' : p.level === 2 ? 'bg-danger/20' : 'bg-danger/35')} />
              <div className="relative">
                <div className="flex items-center justify-between">
                  <div className={cn('grid size-10 place-items-center rounded-xl [&_svg]:size-5', p.level === 1 ? 'bg-warning/10 text-warning' : 'bg-danger/10 text-danger')}>{ICONS[i]}</div>
                  {stats.best[i] != null && <Badge tone="success">Best {stats.best[i]}</Badge>}
                </div>
                <div className="mt-4 text-xs font-semibold uppercase tracking-wider text-fg-3">Level {p.level}</div>
                <div className="text-xl font-semibold">{p.name}</div>
                <div className="mt-3 flex items-baseline gap-1"><span className="font-display text-4xl font-semibold">{p.seconds}</span><span className="text-sm text-fg-3">seconds per answer</span></div>
                <p className="mt-3 min-h-[40px] text-sm text-fg-2">{p.desc}</p>
                <Button className="mt-5 w-full" variant={p.level === 3 ? 'danger' : 'primary'} asChild>
                  <Link to={`/app/new?mode=pressure&level=${p.level}&skip=1${role ? `&role=${encodeURIComponent(role)}` : ''}`}>Start level {p.level}<ArrowRight /></Link>
                </Button>
              </div>
            </Card>
          )
        })}
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader title="Your pressure sessions" icon={<Timer />} subtitle={sessions.length ? `${sessions.length} completed` : 'None yet'} />
          {sessions.length === 0 ? (
            <p className="p-5 text-sm text-fg-3">Finish a Pressure Mode interview to see on-time rate, response speed and scores here. Start at level 1: it’s a big step up from a normal interview.</p>
          ) : (
            <div className="divide-y divide-line p-2">
              {sessions.slice(0, 8).map((r) => {
                const timed = r.history.filter((t) => t.time_limit)
                const out = timed.filter((t) => t.timed_out).length
                return (
                  <Link key={r.id} to={`/app/report/${r.id}`} className="flex items-center gap-4 rounded-xl px-3 py-3 transition hover:bg-card-2">
                    <div className={cn('w-10 text-right font-display text-lg font-semibold tabular-nums', scoreTone(r.overall))}>{Math.round(r.overall)}</div>
                    <div className="min-w-0 flex-1"><div className="truncate text-sm font-medium">Level {r.config.pressure_level} · {r.config.role}</div><div className="text-xs text-fg-3">{relTime(r.created_at)} · {timed.length - out}/{timed.length} on time</div></div>
                    <ArrowRight className="size-4 text-fg-3" />
                  </Link>
                )
              })}
            </div>
          )}
        </Card>
        <div className="space-y-5">
          <Card className="grid grid-cols-2 gap-4 p-5">
            <div><div className="text-xs text-fg-3">On-time answers</div><div className="mt-1 font-display text-2xl font-semibold">{stats.onTimePct != null ? `${stats.onTimePct}%` : '–'}</div></div>
            <div><div className="text-xs text-fg-3">Avg response</div><div className="mt-1 font-display text-2xl font-semibold">{stats.avgResp != null ? `${Math.round(stats.avgResp)}s` : '–'}</div></div>
            <div className="col-span-2"><div className="text-xs text-fg-3">Highest level finished</div><div className="mt-1 font-display text-2xl font-semibold">{stats.highest ? `Level ${stats.highest}` : '–'}</div></div>
          </Card>
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2 text-sm font-semibold"><ShieldCheck className="size-4 text-success" />You stay in control</div>
            <ul className="space-y-2 text-sm text-fg-2">
              <li className="flex gap-2"><Clock className="mt-0.5 size-4 shrink-0 text-fg-3" />Add up to 100% extra answer time in setup (accessibility).</li>
              <li className="flex gap-2"><Clock className="mt-0.5 size-4 shrink-0 text-fg-3" />Pause anytime: the timer stops with it.</li>
              <li className="flex gap-2"><Clock className="mt-0.5 size-4 shrink-0 text-fg-3" />End early and still get a full report.</li>
            </ul>
          </Card>
        </div>
      </div>
    </Page>
  )
}
