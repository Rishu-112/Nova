import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AnimatePresence, motion } from 'framer-motion'
import { ArrowRight, Brain, CheckCircle2, Eye, Layers, RotateCcw, Sparkles, Swords, Target, Trophy, XCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, Kbd, Progress, Segmented, Skeleton, Textarea } from '@/components/ui/primitives'
import { useBank, useInterviews } from '@/hooks/useData'
import { topicScores } from '@/lib/analytics'
import { CATEGORIES, ROLE_CATEGORIES } from '@/lib/config'
import { demoEvaluate } from '@/lib/localEngine'
import { repo, type CardState } from '@/lib/repo'
import type { BankQuestion } from '@/lib/types'
import { cn, dayKey } from '@/lib/utils'
import { useAuth } from '@/store/auth'

type Grade = 0 | 1 | 2 | 3
const GRADES: { g: Grade; label: string; key: string; cls: string }[] = [
  { g: 0, label: 'Again', key: '1', cls: 'border-danger/40 text-danger hover:bg-danger/10' },
  { g: 1, label: 'Hard', key: '2', cls: 'border-warning/40 text-warning hover:bg-warning/10' },
  { g: 2, label: 'Good', key: '3', cls: 'border-success/40 text-success hover:bg-success/10' },
  { g: 3, label: 'Easy', key: '4', cls: 'border-cyan/40 text-cyan hover:bg-cyan/10' },
]

/** SM-2 style scheduling. */
function schedule(c: CardState | undefined, id: string, g: Grade): CardState {
  const cur = c ?? { id, ease: 2.5, interval: 0, due: new Date().toISOString(), reps: 0, lapses: 0 }
  let { ease, interval, reps, lapses } = cur
  const now = Date.now()
  if (g === 0) { reps = 0; lapses += 1; interval = 0; ease = Math.max(1.3, ease - 0.2) }
  else {
    const base = reps === 0 ? 1 : reps === 1 ? 3 : Math.round(interval * ease)
    interval = g === 1 ? Math.max(1, Math.round(Math.max(interval, 1) * 1.2)) : g === 2 ? base : Math.round(base * 1.3)
    ease = Math.max(1.3, ease + (g === 1 ? -0.15 : g === 3 ? 0.15 : 0))
    reps += 1
  }
  const due = new Date(now + (interval === 0 ? 10 * 60_000 : interval * 864e5)).toISOString()
  return { id, ease, interval, reps, lapses, due }
}

const fmtInterval = (c: CardState) => (c.interval === 0 ? '10 min' : c.interval === 1 ? '1 day' : `${c.interval} days`)

export default function Arena() {
  const qc = useQueryClient()
  const profile = useAuth((s) => s.profile)
  const scope = useAuth((s) => s.user?.id ?? 'guest')
  const { data: bank = [], isLoading } = useBank()
  const { data: records = [] } = useInterviews()
  const { data: cards = {} } = useQuery({ queryKey: ['cards', scope], queryFn: () => repo().getCards() })

  const roleCats = ROLE_CATEGORIES[profile?.target_role ?? ''] ?? ROLE_CATEGORIES['Data Scientist']
  const weakTopics = useMemo(() => topicScores(records.slice(0, 15)).filter((t) => t.score < 60 && t.n >= 1).map((t) => t.topic), [records])
  const [cats, setCats] = useState<string[]>(roleCats.slice(0, 3))
  const [size, setSize] = useState<'10' | '20'>('10')
  const [source, setSource] = useState<'mixed' | 'due' | 'weak'>('mixed')

  const [deck, setDeck] = useState<BankQuestion[] | null>(null)
  const [i, setI] = useState(0)
  const [revealed, setRevealed] = useState(false)
  const [typed, setTyped] = useState('')
  const [results, setResults] = useState<{ id: string; g: Grade; next: CardState }[]>([])

  const now = new Date().toISOString()
  const dueIds = useMemo(() => new Set(Object.values(cards).filter((c) => c.due <= now).map((c) => c.id)), [cards, now])
  const learned = Object.values(cards).filter((c) => c.reps > 0).length

  const build = () => {
    const inCats = bank.filter((b) => cats.includes(b.category))
    const shuffle = <T,>(xs: T[]) => xs.map((x) => [Math.random(), x] as const).sort((a, b) => a[0] - b[0]).map(([, x]) => x)
    const due = shuffle(inCats.filter((b) => dueIds.has(b.id)))
    const weak = shuffle(bank.filter((b) => weakTopics.includes(b.topic) && !dueIds.has(b.id)))
    const fresh = shuffle(inCats.filter((b) => !cards[b.id]))
    const pool = source === 'due' ? due : source === 'weak' ? [...weak, ...due] : [...due, ...weak.slice(0, 4), ...fresh]
    const unique = [...new Map(pool.map((b) => [b.id, b])).values()].slice(0, Number(size))
    setDeck(unique); setI(0); setRevealed(false); setTyped(''); setResults([])
  }

  const grade = async (g: Grade) => {
    if (!deck) return
    const q = deck[i]
    const next = schedule(cards[q.id], q.id, g)
    setResults((r) => [...r, { id: q.id, g, next }])
    qc.setQueryData<Record<string, CardState>>(['cards', scope], (old = {}) => ({ ...old, [q.id]: next }))
    void repo().saveCard(next)
    if (i + 1 >= deck.length) {
      const all = [...results, { id: q.id, g, next }]
      await repo().logPractice({ date: dayKey(new Date()), kind: 'flashcards', count: all.length, correct: all.filter((r) => r.g >= 2).length })
      void qc.invalidateQueries({ queryKey: ['practice'] })
    }
    setI(i + 1); setRevealed(false); setTyped('')
  }

  const toggleCat = (c: string) => setCats((cs) => (cs.includes(c) ? cs.filter((x) => x !== c) : [...cs, c]))

  /* ---------------------------------------------------------------- session */
  if (deck && i < deck.length) {
    const q = deck[i]
    const ev = revealed && typed.trim() ? demoEvaluate(q.id, typed, q.key_concepts, q.expected_answer, false, false) : null
    return (
      <Page className="max-w-3xl" >
        <div className="mb-4 flex items-center justify-between text-sm">
          <button onClick={() => setDeck(null)} className="text-fg-2 hover:text-fg">← End session</button>
          <span className="text-fg-3">Card {i + 1} of {deck.length}</span>
        </div>
        <Progress value={(i / deck.length) * 100} className="mb-6 h-1.5" />
        <AnimatePresence mode="wait">
          <motion.div key={q.id} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }}>
            <Card className="p-6 md:p-8"
              onKeyDown={(e) => { if (revealed && ['1', '2', '3', '4'].includes(e.key) && (e.target as HTMLElement).tagName !== 'TEXTAREA') void grade((Number(e.key) - 1) as Grade) }} tabIndex={-1}>
              <div className="flex flex-wrap items-center gap-2"><Badge>{q.category}</Badge><Badge className="capitalize">{q.difficulty}</Badge>{dueIds.has(q.id) && <Badge tone="warning">Due</Badge>}{!cards[q.id] && <Badge tone="cyan">New</Badge>}</div>
              <h2 className="mt-4 text-xl font-semibold leading-snug">{q.question}</h2>
              {!revealed ? (
                <>
                  <Textarea className="mt-5 min-h-[120px]" value={typed} onChange={(e) => setTyped(e.target.value)} placeholder="Optional: jot down your answer first. You’ll see which key concepts you covered." aria-label="Your answer" />
                  <Button className="mt-4 w-full" size="lg" onClick={() => setRevealed(true)}><Eye />Reveal answer</Button>
                </>
              ) : (
                <div className="mt-5 space-y-4">
                  {ev && (
                    <div className="rounded-xl border border-line bg-card-2 p-4">
                      <div className="mb-2 text-sm font-medium">Concept coverage: {ev.correct_points.length}/{q.key_concepts.length}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {q.key_concepts.map((k) => { const hit = !ev.missing_points.includes(k); return <span key={k} className={cn('flex items-center gap-1 rounded-full px-2 py-0.5 text-xs', hit ? 'bg-success/10 text-success' : 'bg-danger/10 text-danger')}>{hit ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}{k}</span> })}
                      </div>
                    </div>
                  )}
                  <div className="rounded-xl border border-primary/20 bg-primary-soft p-4"><div className="mb-1 text-xs font-semibold text-primary">Ideal answer</div><p className="text-sm leading-relaxed">{q.expected_answer}</p></div>
                  {!ev && <div><div className="mb-1 text-xs font-semibold text-fg-3">Key concepts</div><div className="flex flex-wrap gap-1.5">{q.key_concepts.map((k) => <Badge key={k}>{k}</Badge>)}</div></div>}
                  <div>
                    <div className="mb-2 text-center text-xs text-fg-3">How well did you know it?</div>
                    <div className="grid grid-cols-4 gap-2">
                      {GRADES.map((g) => (
                        <button key={g.g} onClick={() => void grade(g.g)} className={cn('rounded-xl border bg-card py-2.5 text-sm font-medium transition', g.cls)}>
                          {g.label}<span className="block text-[10px] font-normal opacity-70">{fmtInterval(schedule(cards[q.id], q.id, g.g))} · <Kbd>{g.key}</Kbd></span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </Card>
          </motion.div>
        </AnimatePresence>
      </Page>
    )
  }

  /* ---------------------------------------------------------------- summary */
  if (deck && i >= deck.length && deck.length > 0) {
    const good = results.filter((r) => r.g >= 2).length
    return (
      <Page className="max-w-2xl">
        <Card className="p-8 text-center">
          <Trophy className="mx-auto size-10 text-warning" />
          <h1 className="mt-4 text-2xl font-semibold">Session complete</h1>
          <p className="mt-1 text-fg-2">You knew {good} of {results.length} cards well. +{results.length * 5} XP</p>
          <div className="mx-auto mt-6 grid max-w-sm grid-cols-4 gap-2">
            {GRADES.map((g) => <div key={g.g} className="rounded-xl bg-card-2 p-3"><div className="font-display text-xl font-semibold">{results.filter((r) => r.g === g.g).length}</div><div className="text-xs text-fg-3">{g.label}</div></div>)}
          </div>
          <div className="mt-6 flex justify-center gap-2">
            <Button onClick={build}><RotateCcw />Another round</Button>
            <Button variant="secondary" asChild><Link to={`/app/new?ids=${results.filter((r) => r.g <= 1).map((r) => r.id).slice(0, 8).join(',')}&skip=1`}>Interview on the hard ones<ArrowRight /></Link></Button>
          </div>
        </Card>
      </Page>
    )
  }

  /* ---------------------------------------------------------------- setup */
  return (
    <Page>
      <PageHeader title="Practice arena" description="Quick spaced-repetition drills from the question bank. Cards you struggle with come back sooner." />
      <div className="mb-6 grid grid-cols-3 gap-4">
        <Stat icon={<Layers />} label="Due for review" value={dueIds.size} />
        <Stat icon={<Brain />} label="Cards learned" value={learned} />
        <Stat icon={<Target />} label="Weak topics" value={weakTopics.length} />
      </div>

      {isLoading ? <Skeleton className="h-64 rounded-2xl" /> : (
        <Card className="p-6">
          <div className="mb-2 text-sm font-medium">Categories</div>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((c) => <button key={c} onClick={() => toggleCat(c)} className={cn('rounded-full border px-3 py-1.5 text-sm transition', cats.includes(c) ? 'border-primary/50 bg-primary-soft text-primary' : 'border-line hover:bg-card-2')}>{c}</button>)}
          </div>
          <div className="mt-6 flex flex-wrap items-center gap-6">
            <div><div className="mb-2 text-sm font-medium">Cards</div><Segmented value={size} onChange={setSize} options={[{ value: '10', label: '10' }, { value: '20', label: '20' }]} /></div>
            <div><div className="mb-2 text-sm font-medium">Focus</div><Segmented value={source} onChange={setSource} options={[{ value: 'mixed', label: 'Mixed' }, { value: 'due', label: `Due (${dueIds.size})` }, { value: 'weak', label: 'Weak topics' }]} /></div>
          </div>
          {source === 'weak' && weakTopics.length === 0 && <p className="mt-4 text-sm text-fg-3">No weak topics yet. Complete an interview and topics scoring under 60 will show up here.</p>}
          {weakTopics.length > 0 && <p className="mt-4 text-sm text-fg-2"><Sparkles className="mr-1 inline size-3.5 text-primary" />From your interviews: {weakTopics.slice(0, 6).join(', ')}</p>}
          <Button size="lg" className="mt-6" onClick={build} disabled={!cats.length && source !== 'weak'}><Swords />Start drill</Button>
          {deck && deck.length === 0 && <p className="mt-3 text-sm text-warning">No cards match. Try “Mixed” or add categories.</p>}
        </Card>
      )}
    </Page>
  )
}

function Stat({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return <Card className="p-5"><div className="flex items-center justify-between text-sm text-fg-2">{label}<span className="text-fg-3 [&_svg]:size-4">{icon}</span></div><div className="mt-2 font-display text-3xl font-semibold tabular-nums">{value}</div></Card>
}
