import { useQueryClient } from '@tanstack/react-query'
import { CalendarDays, Check, Code2, Database, FolderGit2, Lightbulb, Mic, Sparkles, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { toast } from 'sonner'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Card, CardHeader, EmptyState, Input, Label, NativeSelect, Progress, Segmented, LabeledSlider } from '@/components/ui/primitives'
import { useInterviews, usePlans } from '@/hooks/useData'
import { topicScores } from '@/lib/analytics'
import { api } from '@/lib/api'
import { ROLES } from '@/lib/config'
import { repo } from '@/lib/repo'
import type { StudyPlanRecord } from '@/lib/types'
import { cn, fmtDate, uid } from '@/lib/utils'
import { useAuth } from '@/store/auth'

export default function StudyPlan() {
  const qc = useQueryClient()
  const profile = useAuth((s) => s.profile)
  const { data: plans = [] } = usePlans()
  const { data: records = [] } = useInterviews()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [role, setRole] = useState(profile?.target_role && (ROLES as readonly string[]).includes(profile.target_role) ? profile.target_role : 'Data Scientist')
  const [days, setDays] = useState<'3' | '7' | '14' | '30'>('7')
  const [hours, setHours] = useState(2)
  const [date, setDate] = useState('')
  const [busy, setBusy] = useState(false)
  const [toDelete, setToDelete] = useState<string | null>(null)

  const scores = useMemo(() => topicScores(records.filter((r) => r.completed_at && r.config.role === role).slice(0, 12)), [records, role])
  const [weak, setWeak] = useState<string[]>([])
  useEffect(() => { setWeak(scores.filter((s) => s.score < 60).map((s) => s.topic).slice(0, 6)) }, [scores])
  const strong = scores.filter((s) => s.score >= 75).map((s) => s.topic).slice(0, 6)

  const plan = plans.find((p) => p.id === activeId) ?? plans[0] ?? null

  const generate = async () => {
    setBusy(true)
    try {
      const r = await api.studyPlan({ role, days: Number(days) as 3 | 7 | 14 | 30, hours_per_day: hours, weak_topics: weak, strong_topics: strong, interview_date: date || undefined })
      const rec: StudyPlanRecord = { id: uid(), created_at: new Date().toISOString(), role, days: r.days, demo: r.demo }
      await repo().savePlan(rec)
      await qc.invalidateQueries({ queryKey: ['plans'] })
      setActiveId(rec.id)
      toast.success(r.demo ? 'Plan created with the offline planner.' : 'Your study plan is ready.')
    } catch (e) { toast.error((e as Error).message) }
    setBusy(false)
  }

  const toggleDay = async (p: StudyPlanRecord, day: number) => {
    const next = { ...p, days: p.days.map((d) => (d.day === day ? { ...d, done: !d.done } : d)) }
    qc.setQueryData<StudyPlanRecord[]>(['plans', useAuth.getState().user?.id ?? 'guest'], (old = []) => old.map((x) => (x.id === p.id ? next : x)))
    try { await repo().savePlan(next) } catch (e) { toast.error((e as Error).message) }
    void qc.invalidateQueries({ queryKey: ['plans'] })
  }

  const remove = async () => {
    if (!toDelete) return
    await repo().deletePlan(toDelete)
    if (activeId === toDelete) setActiveId(null)
    setToDelete(null)
    void qc.invalidateQueries({ queryKey: ['plans'] })
  }

  const doneCount = plan?.days.filter((d) => d.done).length ?? 0

  return (
    <Page>
      <PageHeader title="AI study plan" description="A day-by-day plan built from your weak topics, available hours and interview date." />
      <div className="grid gap-5 lg:grid-cols-[360px_1fr]">
        <div className="space-y-5">
          <Card>
            <CardHeader title="Create a plan" icon={<Sparkles />} />
            <div className="space-y-4 p-5">
              <div><Label htmlFor="r">Role</Label><NativeSelect id="r" value={role} onChange={setRole} options={ROLES.map((r) => ({ value: r, label: r }))} /></div>
              <div><Label>Length</Label><Segmented value={days} onChange={setDays} options={[{ value: '3', label: '3 days' }, { value: '7', label: '7' }, { value: '14', label: '14' }, { value: '30', label: '30' }]} /></div>
              <LabeledSlider label={`${hours} hour${hours > 1 ? 's' : ''} per day`} value={hours} onValueChange={setHours} min={1} max={8} />
              <div><Label htmlFor="d" hint="optional">Interview date</Label><Input id="d" type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} /></div>
              <div>
                <Label>Focus topics</Label>
                {weak.length === 0 && <p className="text-xs text-fg-3">{scores.length ? 'No topics under 60 for this role. Nice. The plan will balance core topics.' : 'No interviews for this role yet. The plan will cover the role’s core topics.'}</p>}
                <div className="flex flex-wrap gap-1.5">
                  {weak.map((w) => <span key={w} className="flex items-center gap-1 rounded-full bg-warning/10 px-2.5 py-1 text-xs text-warning">{w}<button onClick={() => setWeak(weak.filter((x) => x !== w))} aria-label={`Remove ${w}`}><X className="size-3" /></button></span>)}
                </div>
                {scores.filter((s) => !weak.includes(s.topic)).length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {scores.filter((s) => !weak.includes(s.topic)).slice(0, 8).map((s) => <button key={s.topic} onClick={() => setWeak([...weak, s.topic])} className="rounded-full border border-dashed border-line-strong px-2.5 py-1 text-xs text-fg-3 hover:text-fg">+ {s.topic}</button>)}
                  </div>
                )}
              </div>
              <Button className="w-full" onClick={generate} loading={busy}><Sparkles />Generate plan</Button>
            </div>
          </Card>

          {plans.length > 0 && (
            <Card>
              <CardHeader title="Your plans" icon={<CalendarDays />} />
              <div className="p-2">
                {plans.map((p) => {
                  const d = p.days.filter((x) => x.done).length
                  return (
                    <div key={p.id} className={cn('group flex items-center gap-3 rounded-xl px-3 py-2.5 transition', plan?.id === p.id ? 'bg-card-2' : 'hover:bg-card-2/60')}>
                      <button className="min-w-0 flex-1 text-left" onClick={() => setActiveId(p.id)}>
                        <div className="truncate text-sm font-medium">{p.role} · {p.days.length} days</div>
                        <div className="text-xs text-fg-3">{fmtDate(p.created_at)} · {d}/{p.days.length} done</div>
                      </button>
                      <Button size="icon-sm" variant="ghost" className="opacity-0 group-hover:opacity-100 focus:opacity-100" onClick={() => setToDelete(p.id)} aria-label="Delete plan"><Trash2 /></Button>
                    </div>
                  )
                })}
              </div>
            </Card>
          )}
        </div>

        <div>
          {!plan ? (
            <EmptyState className="h-full min-h-[400px]" icon={<CalendarDays />} title="No plan yet" description="Generate a plan on the left. It uses your interview results to decide what to study first." />
          ) : (
            <>
              <Card className="mb-5 flex flex-wrap items-center gap-5 p-5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2"><h2 className="text-lg font-semibold">{plan.role} · {plan.days.length}-day plan</h2>{plan.demo && <Badge tone="cyan">Offline planner</Badge>}</div>
                  <div className="mt-1 text-sm text-fg-3">Created {fmtDate(plan.created_at, { month: 'long', day: 'numeric' })} · {doneCount} of {plan.days.length} days complete</div>
                  <Progress value={(doneCount / plan.days.length) * 100} className="mt-3 max-w-md" tone="success" />
                </div>
                <Button variant="secondary" asChild><Link to={`/app/new?role=${encodeURIComponent(plan.role)}`}><Mic />Mock interview</Link></Button>
              </Card>
              <div className="space-y-3">
                {plan.days.map((d) => (
                  <Card key={d.day} className={cn('p-5 transition', d.done && 'opacity-70')}>
                    <div className="flex items-start gap-4">
                      <button onClick={() => void toggleDay(plan, d.day)} aria-label={d.done ? `Mark day ${d.day} not done` : `Mark day ${d.day} done`} aria-pressed={!!d.done}
                        className={cn('grid size-9 shrink-0 place-items-center rounded-xl border text-sm font-semibold transition', d.done ? 'border-success bg-success text-white' : 'border-line-strong hover:border-primary')}>
                        {d.done ? <Check className="size-4" /> : d.day}
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className={cn('font-medium', d.done && 'line-through')}>Day {d.day}: {d.focus}</div>
                        <div className="mt-3 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                          <Row icon={<Lightbulb />} label="Revise" items={[...d.revision_topics, ...d.conceptual_questions]} />
                          <Row icon={<Code2 />} label="Python" items={d.coding_problems} link="/app/playground" />
                          <Row icon={<Database />} label="SQL" items={d.sql_practice} link="/app/playground" />
                          <Row icon={<FolderGit2 />} label="Projects" items={d.project_prep} />
                          {d.mock_interview && <Row icon={<Mic />} label="Mock" items={[d.mock_interview]} link="/app/new" />}
                        </div>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <Dialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)} title="Delete this plan?" footer={<><Button variant="ghost" onClick={() => setToDelete(null)}>Cancel</Button><Button variant="danger" onClick={remove}>Delete</Button></>} />
    </Page>
  )
}

function Row({ icon, label, items, link }: { icon: React.ReactNode; label: string; items: string[]; link?: string }) {
  if (!items.length) return null
  return (
    <div className="flex gap-2">
      <span className="mt-0.5 text-fg-3 [&_svg]:size-3.5">{icon}</span>
      <div className="min-w-0"><span className="text-fg-3">{label}: </span>{link ? <Link to={link} className="text-fg-2 hover:text-primary">{items.join(' · ')}</Link> : <span className="text-fg-2">{items.join(' · ')}</span>}</div>
    </div>
  )
}
