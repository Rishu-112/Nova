import { useQueryClient } from '@tanstack/react-query'
import { CheckCircle2, Code2, Database, Lightbulb, Loader2, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CodingWorkspace, ProblemStatement, type CodingOutcome } from '@/components/coding/CodingWorkspace'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, Segmented, Skeleton } from '@/components/ui/primitives'
import { useCoding } from '@/hooks/useData'
import { api } from '@/lib/api'
import { repo } from '@/lib/repo'
import { cn, dayKey } from '@/lib/utils'
import { useAuth } from '@/store/auth'

type Review = Awaited<ReturnType<typeof api.codeReview>>

export default function Playground() {
  const qc = useQueryClient()
  const [params, setParams] = useSearchParams()
  const { data: problems = [], isLoading } = useCoding()
  const SOLVED_KEY = `ix:${useAuth((s) => s.user?.id ?? 'guest')}:solved`
  const [lang, setLang] = useState<'all' | 'python' | 'sql'>('all')
  const [code, setCode] = useState('')
  const [last, setLast] = useState<CodingOutcome | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [reviewing, setReviewing] = useState(false)
  const [reviewErr, setReviewErr] = useState<string | null>(null)
  const [showHint, setShowHint] = useState(false)
  const [showNotes, setShowNotes] = useState(false)
  const [solved, setSolved] = useState<string[]>(() => { try { return JSON.parse(localStorage.getItem(SOLVED_KEY) ?? '[]') } catch { return [] } })

  const list = useMemo(() => problems.filter((p) => lang === 'all' || p.language === lang), [problems, lang])
  const id = params.get('p') ?? list[0]?.id
  const problem = problems.find((p) => p.id === id) ?? list[0]

  useEffect(() => { setLast(null); setReview(null); setReviewErr(null); setShowHint(false); setShowNotes(false); setCode(problem?.starter ?? '') }, [problem?.id, problem?.starter])

  const onOutcome = (o: CodingOutcome, c: string) => {
    setLast(o); setCode(c); setReview(null)
    const pass = o.total > 0 && o.passed === o.total
    void repo().logPractice({ date: dayKey(new Date()), kind: `coding-${problem!.language}`, count: 1, correct: pass ? 1 : 0 })
    void qc.invalidateQueries({ queryKey: ['practice'] })
    if (pass && !solved.includes(problem!.id)) {
      const next = [...solved, problem!.id]
      setSolved(next)
      localStorage.setItem(SOLVED_KEY, JSON.stringify(next))
    }
  }

  const askReview = async () => {
    if (!problem) return
    setReviewing(true); setReviewErr(null)
    try { setReview(await api.codeReview(problem.language, `${problem.title}\n${problem.prompt}`, code, last?.summary ?? 'Not run yet')) }
    catch (e) { setReviewErr((e as Error).message) }
    setReviewing(false)
  }

  return (
    <Page className="max-w-[1500px]">
      <PageHeader title="Coding playground" description="Python and SQL problems that run entirely in your browser, with visible and hidden tests plus AI code review." />

      {isLoading || !problem ? <Skeleton className="h-[600px] rounded-2xl" /> : (
        <div className="grid gap-5 xl:grid-cols-[280px_minmax(0,0.9fr)_minmax(0,1.1fr)]">
          <Card className="h-fit p-3 xl:sticky xl:top-20">
            <Segmented className="mb-3 w-full" value={lang} onChange={setLang} options={[{ value: 'all', label: 'All' }, { value: 'python', label: 'Python' }, { value: 'sql', label: 'SQL' }]} />
            <div className="mb-2 px-1 text-xs text-fg-3">{solved.filter((s) => problems.some((p) => p.id === s)).length}/{problems.length} solved</div>
            <div className="max-h-[60vh] space-y-0.5 overflow-y-auto">
              {list.map((p) => (
                <button key={p.id} onClick={() => setParams({ p: p.id }, { replace: true })}
                  className={cn('flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left text-sm transition', p.id === problem.id ? 'bg-card-2 text-fg' : 'text-fg-2 hover:bg-card-2/60')}>
                  {solved.includes(p.id) ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : p.language === 'python' ? <Code2 className="size-4 shrink-0 text-fg-3" /> : <Database className="size-4 shrink-0 text-fg-3" />}
                  <span className="min-w-0 flex-1 truncate">{p.title}</span>
                  <span className={cn('size-1.5 shrink-0 rounded-full', p.difficulty === 'beginner' ? 'bg-success' : p.difficulty === 'intermediate' ? 'bg-warning' : 'bg-danger')} title={p.difficulty} />
                </button>
              ))}
            </div>
          </Card>

          <div className="min-w-0 space-y-4">
            <Card className="p-5">
              <div className="mb-3 flex flex-wrap gap-2"><Badge tone={problem.language === 'python' ? 'primary' : 'cyan'}>{problem.language === 'python' ? 'Python' : 'SQL'}</Badge><Badge className="capitalize">{problem.difficulty}</Badge><Badge>{problem.topic}</Badge></div>
              <ProblemStatement p={problem} />
            </Card>
            <div className="flex flex-wrap gap-2">
              {problem.hints && <Button size="sm" variant="secondary" onClick={() => setShowHint(!showHint)}><Lightbulb />{showHint ? 'Hide hint' : 'Show hint'}</Button>}
              <Button size="sm" variant="ghost" onClick={() => setShowNotes(!showNotes)}>{showNotes ? 'Hide solution notes' : 'Reveal solution notes'}</Button>
            </div>
            {showHint && problem.hints && <Card className="border-warning/30 bg-warning/5 p-4 text-sm">{problem.hints}</Card>}
            {showNotes && <Card className="p-4"><pre className="whitespace-pre-wrap font-mono text-xs text-fg-2">{problem.solution_notes}</pre></Card>}
          </div>

          <div className="min-w-0 space-y-4">
            <CodingWorkspace problem={problem} height="min(56vh, 560px)" onOutcome={onOutcome} onCodeChange={setCode} />
            <Card className="p-5">
              <div className="flex items-center justify-between gap-3">
                <div><div className="flex items-center gap-2 text-sm font-semibold"><Sparkles className="size-4 text-primary" />AI code review</div><div className="text-xs text-fg-3">Correctness, complexity, edge cases and an interviewer-style follow-up.</div></div>
                <Button size="sm" onClick={askReview} loading={reviewing} disabled={!code.trim() || code.trim() === problem.starter.trim()}>Review my code</Button>
              </div>
              {reviewing && <div className="mt-4 flex items-center gap-2 text-sm text-fg-3"><Loader2 className="size-4 animate-spin" />Reviewing…</div>}
              {reviewErr && <p className="mt-4 text-sm text-danger">{reviewErr}</p>}
              {review && (
                <div className="mt-4 space-y-3 text-sm">
                  {review.demo && <Badge tone="cyan">Demo review</Badge>}
                  <p className="text-fg-2">{review.summary}</p>
                  <div className="grid gap-3 sm:grid-cols-3">
                    <div className="rounded-xl bg-card-2 p-3"><div className="text-xs text-fg-3">Correctness</div><div className="mt-0.5 font-medium">{review.correctness}</div></div>
                    <div className="rounded-xl bg-card-2 p-3"><div className="text-xs text-fg-3">Time</div><div className="mt-0.5 font-mono text-xs font-medium">{review.time_complexity}</div></div>
                    <div className="rounded-xl bg-card-2 p-3"><div className="text-xs text-fg-3">Space</div><div className="mt-0.5 font-mono text-xs font-medium">{review.space_complexity}</div></div>
                  </div>
                  {review.edge_cases.length > 0 && <div><div className="mb-1 text-xs font-semibold text-warning">Edge cases</div><ul className="space-y-1 text-fg-2">{review.edge_cases.map((x) => <li key={x}>· {x}</li>)}</ul></div>}
                  {review.improvements.length > 0 && <div><div className="mb-1 text-xs font-semibold text-primary">Improvements</div><ul className="space-y-1 text-fg-2">{review.improvements.map((x) => <li key={x}>· {x}</li>)}</ul></div>}
                  {review.followup_question && <div className="rounded-xl border border-cyan/25 bg-cyan/5 p-3"><div className="text-xs font-semibold text-cyan">Interviewer follow-up</div><div className="mt-0.5">{review.followup_question}</div></div>}
                </div>
              )}
            </Card>
          </div>
        </div>
      )}
    </Page>
  )
}
