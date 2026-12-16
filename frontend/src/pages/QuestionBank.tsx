import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, BookOpen, Bookmark, BookmarkCheck, ChevronDown, Clock, ListChecks, MessageCircleQuestion, Play, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, EmptyState, Input, NativeSelect, Skeleton } from '@/components/ui/primitives'
import { useBank, useBookmarks } from '@/hooks/useData'
import { CATEGORIES, ROLES } from '@/lib/config'
import type { BankQuestion } from '@/lib/types'
import { cn } from '@/lib/utils'

const PAGE = 30
const DIFF_TONE = { beginner: 'success', intermediate: 'primary', advanced: 'warning', expert: 'danger' } as const

export default function QuestionBank() {
  const [params, setParams] = useSearchParams()
  const { data: bank = [], isLoading, error } = useBank()
  const { bookmarks, toggle } = useBookmarks()
  const [q, setQ] = useState(params.get('q') ?? '')
  const [cat, setCat] = useState(params.get('category') ?? '')
  const [diff, setDiff] = useState('')
  const [role, setRole] = useState('')
  const [saved, setSaved] = useState(params.get('saved') === '1')
  const [limit, setLimit] = useState(PAGE)
  const [selected, setSelected] = useState<string[]>([])

  const list = useMemo(() => {
    const s = q.trim().toLowerCase()
    return bank.filter((b) =>
      (!cat || b.category === cat) && (!diff || b.difficulty === diff) && (!role || b.roles.includes(role)) && (!saved || bookmarks.includes(b.id)) &&
      (!s || b.question.toLowerCase().includes(s) || b.topic.toLowerCase().includes(s) || b.key_concepts.some((k) => k.toLowerCase().includes(s))))
  }, [bank, q, cat, diff, role, saved, bookmarks])

  const counts = useMemo(() => Object.fromEntries(CATEGORIES.map((c) => [c, bank.filter((b) => b.category === c).length])), [bank])
  const reset = () => { setLimit(PAGE); if (params.toString()) setParams({}, { replace: true }) }
  const pick = (id: string) => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= 12 ? s : [...s, id]))

  return (
    <Page>
      <PageHeader title="Question bank" description={`${bank.length || 500}+ curated questions with ideal answers, key concepts, common mistakes and follow-ups.`}
        actions={selected.length > 0 && <Button asChild><Link to={`/app/new?ids=${selected.join(',')}&skip=1`}><Play />Interview me on {selected.length} selected</Link></Button>} />

      <div className="mb-4 flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => { setCat(''); reset() }} className={cn('shrink-0 rounded-full border px-3 py-1.5 text-sm transition', !cat ? 'border-primary/50 bg-primary-soft text-primary' : 'border-line hover:bg-card-2')}>All</button>
        {CATEGORIES.map((c) => (
          <button key={c} onClick={() => { setCat(c === cat ? '' : c); reset() }} className={cn('shrink-0 rounded-full border px-3 py-1.5 text-sm transition', cat === c ? 'border-primary/50 bg-primary-soft text-primary' : 'border-line hover:bg-card-2')}>
            {c} <span className="text-fg-3">{counts[c] || ''}</span>
          </button>
        ))}
      </div>

      <Card className="mb-4 grid gap-3 p-3 md:grid-cols-[1fr_170px_220px_auto]">
        <div className="relative"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-fg-3" /><Input value={q} onChange={(e) => { setQ(e.target.value); reset() }} placeholder="Search questions, topics or concepts…" className="pl-9" aria-label="Search questions" /></div>
        <NativeSelect ariaLabel="Difficulty" value={diff} onChange={(v) => { setDiff(v); reset() }} options={[{ value: '', label: 'Any difficulty' }, 'beginner', 'intermediate', 'advanced', 'expert'].map((o) => typeof o === 'string' ? { value: o, label: o[0].toUpperCase() + o.slice(1) } : o)} />
        <NativeSelect ariaLabel="Role" value={role} onChange={(v) => { setRole(v); reset() }} options={[{ value: '', label: 'Any role' }, ...ROLES.map((r) => ({ value: r, label: r }))]} />
        <Button variant={saved ? 'primary' : 'secondary'} onClick={() => { setSaved(!saved); reset() }}>{saved ? <BookmarkCheck /> : <Bookmark />}Saved ({bookmarks.length})</Button>
      </Card>

      {error ? <EmptyState icon={<AlertTriangle />} title="Couldn’t load the question bank" description={(error as Error).message} /> :
        isLoading ? <div className="space-y-2.5">{Array.from({ length: 6 }, (_, i) => <Skeleton key={i} className="h-20 rounded-2xl" />)}</div> :
        list.length === 0 ? <EmptyState icon={<BookOpen />} title={saved ? 'No saved questions match' : 'No questions match'} description={saved ? 'Bookmark questions here or from your reports to build a revision list.' : 'Try a broader search or clear a filter.'} /> : (
          <>
            <div className="mb-3 flex items-center justify-between text-sm text-fg-3"><span>{list.length} question{list.length === 1 ? '' : 's'}</span>{selected.length > 0 && <button className="hover:text-fg" onClick={() => setSelected([])}>Clear selection ({selected.length})</button>}</div>
            <div className="space-y-2.5">
              {list.slice(0, limit).map((b) => <Item key={b.id} b={b} saved={bookmarks.includes(b.id)} onSave={() => toggle(b.id)} picked={selected.includes(b.id)} onPick={() => pick(b.id)} defaultOpen={list.length === 1} />)}
            </div>
            {limit < list.length && <div className="mt-6 text-center"><Button variant="secondary" onClick={() => setLimit(limit + PAGE)}>Show more ({list.length - limit} left)</Button></div>}
          </>
        )}
    </Page>
  )
}

function Item({ b, saved, onSave, picked, onPick, defaultOpen }: { b: BankQuestion; saved: boolean; onSave: () => void; picked: boolean; onPick: () => void; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen)
  return (
    <Card className={cn('overflow-hidden', picked && 'border-primary/50')}>
      <div className="flex items-start gap-3 p-4">
        <button className="min-w-0 flex-1 text-left" onClick={() => setOpen(!open)} aria-expanded={open}>
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={DIFF_TONE[b.difficulty]} className="capitalize">{b.difficulty}</Badge>
            <Badge>{b.category}</Badge>
            <span className="text-xs text-fg-3">{b.topic}</span>
          </div>
          <div className="mt-2 font-medium leading-snug">{b.question}</div>
        </button>
        <div className="flex shrink-0 items-center gap-1">
          <Button size="icon-sm" variant="ghost" onClick={onSave} aria-label={saved ? 'Remove bookmark' : 'Bookmark'} aria-pressed={saved}>{saved ? <BookmarkCheck className="text-primary" /> : <Bookmark />}</Button>
          <Button size="icon-sm" variant="ghost" onClick={() => setOpen(!open)} aria-label={open ? 'Collapse' : 'Expand'}><ChevronDown className={cn('transition', open && 'rotate-180')} /></Button>
        </div>
      </div>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
            <div className="space-y-4 border-t border-line p-4">
              <div className="rounded-xl border border-primary/20 bg-primary-soft p-4"><div className="mb-1 text-xs font-semibold text-primary">Ideal answer</div><p className="text-sm leading-relaxed">{b.expected_answer}</p></div>
              <div className="grid gap-4 md:grid-cols-3">
                <Section icon={<ListChecks />} title="Key concepts" items={b.key_concepts} tone="text-success" />
                <Section icon={<AlertTriangle />} title="Common mistakes" items={b.common_mistakes} tone="text-warning" />
                <Section icon={<MessageCircleQuestion />} title="Likely follow-ups" items={b.follow_ups} tone="text-cyan" />
              </div>
              {b.rubric.length > 0 && (
                <div>
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-fg-3">Scoring rubric</div>
                  <div className="grid gap-2 md:grid-cols-2">{b.rubric.map((r) => <div key={r.criterion} className="rounded-lg bg-card-2 px-3 py-2 text-sm"><span className="font-medium">{r.criterion}</span> <span className="text-fg-3">({Math.round(r.weight * 100)}%)</span><div className="text-xs text-fg-2">{r.look_for}</div></div>)}</div>
                </div>
              )}
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" asChild><Link to={`/app/new?ids=${b.id}&skip=1`}><Play />Practise with NOVA</Link></Button>
                <Button size="sm" variant={picked ? 'primary' : 'secondary'} onClick={onPick}>{picked ? 'Selected' : 'Add to custom interview'}</Button>
                <span className="ml-auto flex items-center gap-1 text-xs text-fg-3"><Clock className="size-3" />~{Math.round(b.time_sec / 60) || 1} min answer · {b.roles.slice(0, 3).join(', ')}</span>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </Card>
  )
}

function Section({ icon, title, items, tone }: { icon: React.ReactNode; title: string; items: string[]; tone: string }) {
  return (
    <div>
      <div className={cn('mb-1.5 flex items-center gap-1.5 text-xs font-semibold [&_svg]:size-3.5', tone)}>{icon}{title}</div>
      <ul className="space-y-1 text-sm text-fg-2">{items.map((x) => <li key={x}>· {x}</li>)}</ul>
    </div>
  )
}
