import { ChevronLeft, ChevronRight, Pause, Play, PlayCircle, SkipBack, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { NovaOrb } from '@/components/nova/NovaOrb'
import { Button } from '@/components/ui/button'
import { Badge, Card, EmptyState, NativeSelect, Segmented, Skeleton } from '@/components/ui/primitives'
import { useInterview, useInterviews } from '@/hooks/useData'
import { MODES } from '@/lib/config'
import { cancelSpeech, speak } from '@/lib/speech'
import type { InterviewRecord } from '@/lib/types'
import { cn, fmtDate, fmtDuration } from '@/lib/utils'
import { useSetup } from '@/store/interview'

type Phase = 'question' | 'answer' | 'feedback'

export default function Replay() {
  const { id } = useParams()
  const nav = useNavigate()
  const { data: list = [], isLoading: listLoading } = useInterviews()
  const done = list.filter((r) => r.completed_at)
  const targetId = id ?? done[0]?.id
  const { data: record, isLoading } = useInterview(targetId)

  if (listLoading || (targetId && isLoading)) return <Page><Skeleton className="h-[480px] rounded-2xl" /></Page>
  if (!done.length) return <Page><PageHeader title="Interview replay" /><EmptyState icon={<PlayCircle />} title="Nothing to replay yet" description="Replays let you watch an interview back question by question, with NOVA’s feedback alongside your answers." action={<Button asChild><Link to="/app/new">Start an interview</Link></Button>} /></Page>
  if (!record) return <Page><EmptyState icon={<PlayCircle />} title="Interview not found" description="It may have been deleted." action={<Button asChild><Link to="/app/replay">Latest replay</Link></Button>} /></Page>

  return (
    <Page className="max-w-6xl">
      <PageHeader title="Interview replay" description="Watch an interview back, question by question."
        actions={<NativeSelect className="w-80" ariaLabel="Choose interview" value={record.id} onChange={(v) => nav(`/app/replay/${v}`)}
          options={done.map((r) => ({ value: r.id, label: `${fmtDate(r.created_at, { month: 'short', day: 'numeric' })} · ${r.config.role} · ${Math.round(r.overall)}` }))} />} />
      <Player key={record.id} r={record} />
    </Page>
  )
}

function Player({ r }: { r: InterviewRecord }) {
  const { prefs, config } = useSetup()
  const [i, setI] = useState(0)
  const [phase, setPhase] = useState<Phase>('feedback')
  const [playing, setPlaying] = useState(false)
  const [audio, setAudio] = useState(true)
  const [speed, setSpeed] = useState<'1' | '2' | '4'>('2')
  const [typed, setTyped] = useState(0)
  const level = useRef(0)
  const t = r.history[i]
  const e = r.evaluations.find((x) => x.question_id === t?.question_id)
  const answer = t?.skipped ? '(skipped)' : t?.answer || '(empty)'

  // Drive the playback state machine.
  useEffect(() => {
    if (!playing || !t) return
    let cancelled = false
    let timer: ReturnType<typeof setTimeout>
    const sp = Number(speed)
    if (phase === 'question') {
      if (audio) void speak(t.text, { voiceURI: prefs.voiceURI, rate: Math.min(1.6, prefs.rate * (sp > 1 ? 1.25 : 1)), lang: config.language }, level).then(() => { if (!cancelled) { setTyped(0); setPhase('answer') } })
      else timer = setTimeout(() => { setTyped(0); setPhase('answer') }, 1800 / sp)
    } else if (phase === 'answer') {
      if (typed < answer.length) timer = setTimeout(() => setTyped((n) => Math.min(answer.length, n + Math.max(1, Math.round(sp * 2)))), 30)
      else timer = setTimeout(() => setPhase('feedback'), 600 / sp)
    } else {
      timer = setTimeout(() => {
        if (i + 1 < r.history.length) { setI(i + 1); setPhase('question') } else setPlaying(false)
      }, 4000 / sp)
    }
    return () => { cancelled = true; clearTimeout(timer) }
  }, [playing, phase, typed, i, t, audio, speed, answer.length, r.history.length, prefs.voiceURI, prefs.rate, config.language])

  useEffect(() => () => cancelSpeech(), [])
  useEffect(() => { if (!playing) cancelSpeech() }, [playing])

  const jump = (n: number) => { cancelSpeech(); setI(Math.max(0, Math.min(r.history.length - 1, n))); setPhase(playing ? 'question' : 'feedback'); setTyped(playing ? 0 : Number.MAX_SAFE_INTEGER) }
  const shown = phase === 'question' ? '' : phase === 'answer' ? answer.slice(0, typed) : answer
  const total = r.duration_s
  const marks = useMemo(() => r.history.map((h, k) => ({ k, at: h.asked_at != null ? h.asked_at / 1000 : (k / r.history.length) * total, s: h.skipped ? null : h.score ?? 0 })), [r.history, total])

  if (!t) return null

  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
      <div className="space-y-4">
        <Card className="relative overflow-hidden p-6">
          <div className="aurora pointer-events-none absolute inset-0 opacity-25" />
          <div className="relative flex flex-col items-center gap-4 md:flex-row md:items-start">
            <NovaOrb state={playing && phase === 'question' ? 'speaking' : playing && phase === 'answer' ? 'listening' : 'idle'} levelRef={level} size="sm" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-fg-3">
                <span>Question {i + 1} of {r.history.length}</span>
                {t.kind === 'followup' && <Badge tone="cyan">Follow-up</Badge>}
                <Badge>{t.topic}</Badge>
                {t.asked_at != null && <span>· at {fmtDuration(t.asked_at / 1000)}</span>}
              </div>
              <p className="mt-2 text-lg font-medium leading-relaxed">{t.text}</p>
            </div>
          </div>
        </Card>

        <Card className="min-h-[160px] p-5">
          <div className="mb-2 flex items-center justify-between text-xs text-fg-3"><span>{r.config.candidate_name || 'You'} · {Math.round(t.response_seconds)}s</span>{t.timed_out && <Badge tone="danger">Timed out</Badge>}</div>
          <p className={cn('whitespace-pre-wrap text-[15px] leading-relaxed', t.kind === 'coding' && 'font-mono text-xs', t.skipped && 'text-fg-3')}>
            {shown}{phase === 'answer' && <span className="ml-0.5 inline-block h-4 w-0.5 animate-pulse bg-primary align-middle" />}
          </p>
        </Card>

        {phase === 'feedback' && e && (
          <Card className="p-5">
            <div className="mb-3 flex items-center gap-2"><span className="text-sm font-semibold">NOVA’s evaluation</span><Badge tone={e.score >= 7.5 ? 'success' : e.score >= 5 ? 'warning' : 'danger'}>{e.score}/10</Badge></div>
            <div className="grid gap-4 text-sm md:grid-cols-2">
              {e.correct_points.length > 0 && <div><div className="mb-1 text-xs font-semibold text-success">Got right</div><ul className="space-y-0.5 text-fg-2">{e.correct_points.slice(0, 4).map((x) => <li key={x}>· {x}</li>)}</ul></div>}
              {e.missing_points.length > 0 && <div><div className="mb-1 text-xs font-semibold text-warning">Missing</div><ul className="space-y-0.5 text-fg-2">{e.missing_points.slice(0, 4).map((x) => <li key={x}>· {x}</li>)}</ul></div>}
            </div>
            {e.ideal_answer && <p className="mt-3 rounded-lg bg-primary-soft p-3 text-sm">{e.ideal_answer}</p>}
          </Card>
        )}

        <Card className="p-4">
          <div className="relative mb-4 h-2 rounded-full bg-card-2">
            {marks.map((m) => (
              <button key={m.k} onClick={() => jump(m.k)} aria-label={`Jump to question ${m.k + 1}`} style={{ left: `${Math.min(98, (m.at / Math.max(1, total)) * 100)}%` }}
                className={cn('absolute top-1/2 size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-card transition hover:scale-125', m.s == null ? 'bg-fg-3' : m.s >= 7.5 ? 'bg-success' : m.s >= 5 ? 'bg-warning' : 'bg-danger', m.k === i && 'ring-2 ring-primary ring-offset-2 ring-offset-card')} />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="icon-sm" variant="ghost" onClick={() => jump(0)} aria-label="Restart"><SkipBack /></Button>
            <Button size="icon-sm" variant="ghost" onClick={() => jump(i - 1)} disabled={i === 0} aria-label="Previous question"><ChevronLeft /></Button>
            <Button size="sm" onClick={() => { if (!playing && phase === 'feedback' && i === r.history.length - 1) jump(0); setPlaying(!playing); if (!playing) setPhase((p) => (p === 'feedback' ? 'question' : p)) }}>{playing ? <><Pause />Pause</> : <><Play />Play</>}</Button>
            <Button size="icon-sm" variant="ghost" onClick={() => jump(i + 1)} disabled={i === r.history.length - 1} aria-label="Next question"><ChevronRight /></Button>
            <Button size="icon-sm" variant="ghost" onClick={() => setAudio(!audio)} aria-label={audio ? 'Mute NOVA' : 'Unmute NOVA'}>{audio ? <Volume2 /> : <VolumeX />}</Button>
            <Segmented className="ml-auto" value={speed} onChange={setSpeed} options={[{ value: '1', label: '1×' }, { value: '2', label: '2×' }, { value: '4', label: '4×' }]} />
          </div>
        </Card>
      </div>

      <Card className="h-fit lg:sticky lg:top-20">
        <div className="border-b border-line px-4 py-3">
          <div className="text-sm font-semibold">{r.config.role}</div>
          <div className="text-xs text-fg-3">{MODES.find((m) => m.id === r.config.mode)?.label} · {fmtDuration(r.duration_s)} · {Math.round(r.overall)}/100</div>
        </div>
        <div className="max-h-[60vh] overflow-y-auto p-2">
          {r.history.map((h, k) => (
            <button key={k} onClick={() => jump(k)} className={cn('flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm transition', k === i ? 'bg-card-2' : 'hover:bg-card-2/60')}>
              <span className={cn('mt-0.5 w-7 shrink-0 text-right text-xs font-semibold tabular-nums', h.skipped ? 'text-fg-3' : (h.score ?? 0) >= 7.5 ? 'text-success' : (h.score ?? 0) >= 5 ? 'text-warning' : 'text-danger')}>{h.skipped ? '–' : h.score}</span>
              <span className={cn('line-clamp-2', h.kind === 'followup' && 'pl-2 text-fg-2')}>{h.text}</span>
            </button>
          ))}
        </div>
        <div className="border-t border-line p-3"><Button size="sm" variant="secondary" className="w-full" asChild><Link to={`/app/report/${r.id}`}>Open full report</Link></Button></div>
      </Card>
    </div>
  )
}
