import { ArrowRight, GitCompareArrows, History as HistoryIcon, PlayCircle, Search, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Card, Checkbox, EmptyState, Input, NativeSelect, Skeleton } from '@/components/ui/primitives'
import { useDeleteInterview, useInterviews } from '@/hooks/useData'
import { MODES, ROLES } from '@/lib/config'
import { cn, fmtDate, fmtDuration, scoreTone } from '@/lib/utils'

type Sort = 'newest' | 'oldest' | 'best' | 'worst'

export default function History() {
  const nav = useNavigate()
  const { data: records = [], isLoading } = useInterviews()
  const del = useDeleteInterview()
  const [q, setQ] = useState('')
  const [role, setRole] = useState('')
  const [mode, setMode] = useState('')
  const [sort, setSort] = useState<Sort>('newest')
  const [selected, setSelected] = useState<string[]>([])
  const [toDelete, setToDelete] = useState<string | null>(null)

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    const xs = records.filter((r) =>
      (!role || r.config.role === role) && (!mode || r.config.mode === mode) &&
      (!s || r.config.role.toLowerCase().includes(s) || r.history.some((t) => t.topic.toLowerCase().includes(s) || t.text.toLowerCase().includes(s))))
    return [...xs].sort((a, b) => sort === 'newest' ? b.created_at.localeCompare(a.created_at) : sort === 'oldest' ? a.created_at.localeCompare(b.created_at) : sort === 'best' ? b.overall - a.overall : a.overall - b.overall)
  }, [records, q, role, mode, sort])

  const toggle = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 2 ? [s[1], id] : [...s, id]))

  const remove = async () => {
    if (!toDelete) return
    await del.mutateAsync(toDelete)
    setSelected((s) => s.filter((x) => x !== toDelete))
    setToDelete(null)
    toast.success('Interview deleted.')
  }

  return (
    <Page>
      <PageHeader title="Interview history" description="Every interview you’ve completed, with its full report and replay."
        actions={selected.length === 2
          ? <Button onClick={() => nav(`/app/twin?a=${selected[0]}&b=${selected[1]}`)}><GitCompareArrows />Compare selected</Button>
          : <span className="text-sm text-fg-3">{records.length > 1 ? 'Select two to compare' : ''}</span>} />

      {isLoading ? <div className="space-y-3">{[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div> : records.length === 0 ? (
        <EmptyState icon={<HistoryIcon />} title="No interviews yet" description="Your completed interviews, reports and replays will appear here." action={<Button asChild><Link to="/app/new">Start your first interview</Link></Button>} />
      ) : (
        <>
          <Card className="mb-4 grid gap-3 p-3 md:grid-cols-[1fr_200px_200px_150px]">
            <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" /><Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search role, topic or question…" className="pl-9" aria-label="Search interviews" /></div>
            <NativeSelect ariaLabel="Filter by role" value={role} onChange={setRole} options={[{ value: '', label: 'All roles' }, ...ROLES.map((r) => ({ value: r, label: r }))]} />
            <NativeSelect ariaLabel="Filter by type" value={mode} onChange={setMode} options={[{ value: '', label: 'All types' }, ...MODES.map((m) => ({ value: m.id, label: m.label }))]} />
            <NativeSelect ariaLabel="Sort" value={sort} onChange={(v) => setSort(v as Sort)} options={[{ value: 'newest', label: 'Newest' }, { value: 'oldest', label: 'Oldest' }, { value: 'best', label: 'Highest score' }, { value: 'worst', label: 'Lowest score' }]} />
          </Card>

          {list.length === 0 ? <p className="py-10 text-center text-sm text-fg-3">No interviews match these filters.</p> : (
            <div className="space-y-2.5">
              {list.map((r) => {
                const answered = r.history.filter((t) => !t.skipped).length
                return (
                  <Card key={r.id} className={cn('flex items-center gap-4 p-4 transition', selected.includes(r.id) && 'border-primary/50')}>
                    <Checkbox checked={selected.includes(r.id)} onCheckedChange={() => toggle(r.id)} label={`Select ${r.config.role} interview for comparison`} />
                    <Link to={`/app/report/${r.id}`} className="flex min-w-0 flex-1 items-center gap-4">
                      <div className={cn('w-12 text-center font-display text-2xl font-semibold tabular-nums', scoreTone(r.overall))}>{Math.round(r.overall)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate font-medium">{r.config.role}</span>
                          <Badge>{MODES.find((m) => m.id === r.config.mode)?.label ?? r.config.mode}</Badge>
                          {r.config.pressure_level > 0 && <Badge tone="danger">Pressure L{r.config.pressure_level}</Badge>}
                          {r.config.company && <Badge tone="warning">{r.config.company}</Badge>}
                          {r.demo && <Badge tone="cyan">Demo</Badge>}
                        </div>
                        <div className="mt-1 text-xs text-fg-3">
                          {fmtDate(r.created_at, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })} · {fmtDuration(r.duration_s)} · {answered}/{r.history.length} answered · <span className="capitalize">{r.config.difficulty}</span>
                        </div>
                      </div>
                    </Link>
                    <div className="hidden gap-1 sm:flex">
                      <Button size="icon-sm" variant="ghost" asChild aria-label="Replay"><Link to={`/app/replay/${r.id}`}><PlayCircle /></Link></Button>
                      <Button size="icon-sm" variant="ghost" onClick={() => setToDelete(r.id)} aria-label="Delete"><Trash2 /></Button>
                    </div>
                    <Link to={`/app/report/${r.id}`} aria-label="Open report"><ArrowRight className="size-4 text-fg-3" /></Link>
                  </Card>
                )
              })}
            </div>
          )}
        </>
      )}

      <Dialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)} title="Delete this interview?" description="Its report, answers and scores will be permanently removed."
        footer={<><Button variant="ghost" onClick={() => setToDelete(null)}>Cancel</Button><Button variant="danger" onClick={remove} loading={del.isPending}>Delete</Button></>} />
    </Page>
  )
}
