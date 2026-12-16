import { AnimatePresence, motion } from 'framer-motion'
import {
  AlertTriangle, Camera, CameraOff, Check, Clock, Flame, HelpCircle, Keyboard, Loader2, Mic, MicOff, Pause, Play, Repeat, Send, SkipForward, Square, X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { LogoMark } from '@/components/brand/Logo'
import { CodingWorkspace, ProblemStatement } from '@/components/coding/CodingWorkspace'
import { NovaOrb, type NovaState } from '@/components/nova/NovaOrb'
import { VoiceWave } from '@/components/nova/VoiceWave'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Textarea, Tip } from '@/components/ui/primitives'
import { useEnvironment } from '@/hooks/useEnvironment'
import { useSaveInterview } from '@/hooks/useData'
import { ACHIEVEMENTS, activityDays, scoreRecord, streak } from '@/lib/analytics'
import { api } from '@/lib/api'
import { MicMonitor, stopStream, tone } from '@/lib/audio'
import { codingById } from '@/lib/bank'
import { MODES } from '@/lib/config'
import { isReadyReply, novaOpening } from '@/lib/nova'
import { repo } from '@/lib/repo'
import { cancelSpeech, Recognizer, speak, sttSupported } from '@/lib/speech'
import type { AskedQuestion, CodingProblem, Evaluation, Interaction, InterviewRecord, Question, Turn } from '@/lib/types'
import { cn, fmtDuration, uid } from '@/lib/utils'
import { ISSUE_COPY } from '@/lib/vision'
import { useSetup } from '@/store/interview'
import { useSession } from '@/store/session'

const asked = (q: Question): AskedQuestion => ({
  question_id: q.question_id, text: q.text, topic: q.topic, difficulty: q.difficulty, kind: q.kind, parent_id: q.parent_id ?? null, time_limit: q.time_limit ?? null,
})

export default function InterviewRoom() {
  // Read once on mount: the hand-off state is cleared when the interview ends, and that must
  // not bounce the still-mounted room back to setup while navigation to the report is pending.
  const [first] = useState(() => useSession.getState().firstQuestion)
  if (!first) return <Navigate to="/app/new" replace />
  return <Room first={first} />
}

function Room({ first }: { first: Question }) {
  const nav = useNavigate()
  const { config, prefs } = useSetup()
  const session = useSession()
  const save = useSaveInterview()
  const modeLabel = MODES.find((m) => m.id === config.mode)?.label ?? 'Interview'

  const [interaction, setInteraction] = useState<Interaction>(prefs.interaction === 'text' || !sttSupported() ? 'text' : prefs.interaction)
  const voice = interaction !== 'text'
  const [current, setCurrent] = useState<Question>(first)
  const [history, setHistory] = useState<Turn[]>([])
  const [evals, setEvals] = useState<Evaluation[]>([])
  const [answer, setAnswer] = useState('')
  const [interim, setInterim] = useState('')
  const [phase, setPhase] = useState<NovaState>('connecting')
  const [caption, setCaption] = useState('')
  const [intro, setIntro] = useState(true) // NOVA's opening, before the first question
  const opening = useMemo(() => novaOpening(config), [config])
  const [busy, setBusy] = useState(false)
  const [paused, setPaused] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [remaining, setRemaining] = useState<number | null>(null)
  const [problem, setProblem] = useState<CodingProblem | null>(null)
  const [code, setCode] = useState('')
  const [promptSubmit, setPromptSubmit] = useState(false)
  const [confirmEnd, setConfirmEnd] = useState(false)
  const [finishing, setFinishing] = useState<null | 'closing' | 'report' | 'saving'>(null)
  const [isDemo, setIsDemo] = useState(!!session.demo)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [mic, setMic] = useState<MicMonitor | null>(null)
  const [camOn, setCamOn] = useState(true)
  const [micOn, setMicOn] = useState(true)
  const [clarifying, setClarifying] = useState(false)

  const video = useRef<HTMLVideoElement>(null)
  const novaLevel = useRef(0)
  const userLevel = useRef(0)
  const rec = useRef<Recognizer | null>(null)
  const startedAt = useRef(Date.now())
  const qStart = useRef(performance.now())
  const askedAt = useRef(0)
  const outcome = useRef<string>('')
  const stateRef = useRef({ answer, interim, history, evals, current, busy, paused, phase, finishing, code, intro })
  stateRef.current = { answer, interim, history, evals, current, busy, paused, phase, finishing, code, intro }
  const beginRef = useRef<() => void>(() => undefined)

  /* ---------------------------------------------------------------- media */
  useEffect(() => {
    if (!voice) return
    let cancelled = false
    let s: MediaStream | null = null
    let m: MicMonitor | null = null
    navigator.mediaDevices?.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: interaction === 'camera' ? { width: 640, height: 480, facingMode: 'user' } : false })
      .then((st) => {
        if (cancelled) { stopStream(st); return }
        s = st
        m = new MicMonitor(st)
        if (session.envBaseline.noiseFloorDb != null) m.noiseFloorDb = session.envBaseline.noiseFloorDb
        void m.resume()
        setStream(st)
        setMic(m)
      })
      .catch(() => {
        if (cancelled) return
        toast.error('Microphone or camera unavailable. Switched to text answers.')
        setInteraction('text')
      })
    return () => { cancelled = true; stopStream(s); m?.close(); setStream(null); setMic(null) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interaction])

  useEffect(() => { if (video.current && stream) video.current.srcObject = stream }, [stream, camOn])

  // User level for the waveform.
  useEffect(() => {
    if (!mic) return
    let raf = 0
    const loop = () => { userLevel.current = mic.level; raf = requestAnimationFrame(loop) }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [mic])

  // Speech recognition (paused while NOVA speaks).
  useEffect(() => {
    if (!voice) return
    const r = new Recognizer(config.language, {
      onFinal: (t) => {
        if (stateRef.current.intro) { if (isReadyReply(t)) beginRef.current(); return }
        if (t) { setAnswer((a) => (a ? `${a} ${t}` : t)); setInterim(''); setPromptSubmit(false) } },
      onInterim: (t) => { setInterim(t); if (t) setPromptSubmit(false) },
      onError: (err) => {
        if (err === 'not-allowed' || err === 'service-not-allowed' || err === 'unsupported') {
          toast.error('Speech recognition is unavailable in this browser. Switched to typing.')
          setInteraction('text')
        } else if (err === 'network') toast.warning('Speech recognition lost its connection. You can keep typing your answer.')
      },
    })
    rec.current = r
    r.start()
    r.pause()
    return () => { r.stop(); rec.current = null }
  }, [voice, config.language])

  const env = useEnvironment({ video, stream, mic, cameraEnabled: interaction === 'camera' && camOn, enabled: voice && !paused && !finishing, sounds: prefs.countdownSounds })

  /* ---------------------------------------------------------------- asking */
  const startListening = useCallback((q: Question) => {
    qStart.current = performance.now()
    askedAt.current = Date.now() - startedAt.current
    setRemaining(q.time_limit ? Math.round(q.time_limit * (1 + prefs.extraTimePct / 100)) : null)
    setPhase('listening')
    mic?.markVoice()
    if (voice && micOn && !q.is_coding) rec.current?.resume()
  }, [prefs.extraTimePct, voice, micOn, mic])

  const ask = useCallback(async (q: Question) => {
    setCurrent(q)
    setAnswer(''); setInterim(''); setPromptSubmit(false)
    setCaption(q.text)
    outcome.current = ''
    if (q.is_coding) {
      const p = await codingById(q.question_id)
      setProblem(p)
      setCode(p?.starter ?? '')
    } else setProblem(null)
    rec.current?.pause()
    if (voice) {
      setPhase('speaking')
      const spoken = q.is_coding ? `${q.spoken.split('.')[0]}. The full problem is on screen. Write your solution in the editor and run the tests when you're ready.` : q.spoken
      await speak(spoken, { voiceURI: prefs.voiceURI, rate: prefs.rate, lang: config.language }, novaLevel)
      if (stateRef.current.current.question_id !== q.question_id || stateRef.current.finishing) return
    }
    startListening(q)
  }, [voice, prefs.voiceURI, prefs.rate, config.language, startListening])

  // Opening: NOVA greets the candidate and waits for a go-ahead (re-runs safely under StrictMode).
  useEffect(() => {
    let alive = true
    const t = setTimeout(async () => {
      if (voice) {
        setPhase('speaking')
        await speak(opening.join(' '), { voiceURI: prefs.voiceURI, rate: prefs.rate, lang: config.language }, novaLevel)
        if (!alive || !stateRef.current.intro) return
        if (micOn) rec.current?.resume() // listen for "ready"
      }
      setPhase('idle')
    }, 350)
    return () => { alive = false; clearTimeout(t); cancelSpeech() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const begin = useCallback(() => {
    if (!stateRef.current.intro) return
    setIntro(false)
    cancelSpeech()
    rec.current?.pause()
    setAnswer(''); setInterim('')
    startedAt.current = Date.now() // the interview clock starts with the first question
    void ask(first)
  }, [ask, first])
  beginRef.current = begin

  /* ---------------------------------------------------------------- finishing */
  // Navigate first, then clear the hand-off state: clearing it while this room is still
  // mounted would trigger the "no first question" redirect to setup.
  const leave = (to: string, state?: unknown) => {
    nav(to, { replace: true, state })
    setTimeout(() => useSession.getState().clear(), 0)
  }

  const finish = useCallback(async (hist: Turn[], evs: Evaluation[], closing?: string) => {
    setFinishing('closing')
    setPhase('completed')
    rec.current?.stop()
    setRemaining(null)
    if (closing) { setCaption(closing); if (voice) void speak(closing, { voiceURI: prefs.voiceURI, rate: prefs.rate, lang: config.language }, novaLevel) }
    if (!hist.length) { toast('Interview ended before any answers. Nothing was saved.'); leave('/app'); return }

    setFinishing('report')
    let report = null
    try { report = await api.report(config, hist, evs) } catch (e) { toast.error(`Report generation failed: ${(e as Error).message}. Scores are still saved.`) }
    const scored = scoreRecord(hist, evs)
    const record: InterviewRecord = {
      id: uid(), created_at: new Date(startedAt.current).toISOString(), completed_at: new Date().toISOString(),
      // Resume and JD text are session-only: never persisted with the record.
      config: { ...config, resume_context: null, jd_context: null },
      prefs: { interaction }, history: hist, evaluations: evs, report,
      duration_s: (Date.now() - startedAt.current) / 1000, overall: scored.overall, scores: scored.scores,
      env_summary: { ...env.counts }, demo: isDemo || !!report?.demo || evs.some((e) => e.source === 'demo'),
    }
    setFinishing('saving')
    try {
      await save.mutateAsync(record)
      await unlockAchievements()
    } catch (e) {
      toast.error(`Could not save the interview: ${(e as Error).message}`)
    }
    cancelSpeech()
    leave(`/app/report/${record.id}`, { record })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [config, interaction, isDemo, voice, prefs.voiceURI, prefs.rate])

  /* ---------------------------------------------------------------- submitting */
  const submit = useCallback(async (opts: { skipped?: boolean; timedOut?: boolean } = {}) => {
    const s = stateRef.current
    if (s.intro || s.busy || s.finishing || s.phase === 'speaking' || s.phase === 'connecting') return
    const q = s.current
    let text = (q.is_coding ? s.code : `${s.answer} ${s.interim}`).trim()
    if (q.is_coding && text && outcome.current) text += `\n\n[Test results] ${outcome.current}`
    if (!opts.skipped && !opts.timedOut && !text) { toast('Give an answer, or press Skip to move on.'); return }
    setBusy(true)
    setPromptSubmit(false)
    rec.current?.pause()
    cancelSpeech()
    setPhase('thinking')
    setRemaining(null)
    const responseSeconds = Math.round((performance.now() - qStart.current) / 100) / 10
    const elapsedS = (Date.now() - startedAt.current) / 1000
    try {
      const res = await api.turn(config, s.history, asked(q), opts.skipped ? '' : text, { skipped: opts.skipped, timedOut: opts.timedOut, responseSeconds, elapsed: elapsedS })
      if (res.demo) setIsDemo(true)
      const turn: Turn = { ...asked(q), answer: opts.skipped ? '' : text, skipped: !!opts.skipped, timed_out: !!opts.timedOut, response_seconds: responseSeconds, score: res.evaluation?.score ?? null, asked_at: askedAt.current }
      const hist = [...s.history, turn]
      const evs = res.evaluation ? [...s.evals, res.evaluation] : s.evals
      setHistory(hist)
      setEvals(evs)
      setBusy(false)
      if (opts.timedOut) toast.warning('Time’s up. Your answer so far was submitted.')
      if (res.done || !res.next) await finish(hist, evs, res.closing)
      else await ask(res.next)
    } catch (e) {
      setBusy(false)
      toast.error((e as Error).message)
      startListening(q)
    }
  }, [config, ask, finish, startListening])

  const submitRef = useRef(submit)
  submitRef.current = submit

  /* ---------------------------------------------------------------- timers */
  useEffect(() => {
    if (paused || finishing || intro) return
    const t = setInterval(() => {
      setElapsed((Date.now() - startedAt.current) / 1000)
      if (stateRef.current.phase !== 'listening' || stateRef.current.busy) return
      setRemaining((r) => {
        if (r == null) return r
        const n = r - 1
        if (n <= 5 && n > 0 && prefs.countdownSounds) tone(n === 1 ? 880 : 660, 90, 0.04)
        if (n <= 0) { void submitRef.current({ timedOut: true }); return 0 }
        return n
      })
    }, 1000)
    return () => clearInterval(t)
  }, [paused, finishing, intro, prefs.countdownSounds])

  // Pausing shifts the start time so pauses don't count toward the interview length.
  const pausedAt = useRef<number | null>(null)
  const togglePause = () => {
    if (!paused) {
      pausedAt.current = Date.now()
      rec.current?.pause()
      cancelSpeech()
      setPaused(true)
    } else {
      if (pausedAt.current) { const d = Date.now() - pausedAt.current; startedAt.current += d; qStart.current += d }
      pausedAt.current = null
      setPaused(false)
      if (phase === 'speaking') startListening(current)
      else if (phase === 'listening' && voice && micOn && !current.is_coding) rec.current?.resume()
    }
  }

  // Silence detection → "ready to submit?" or auto-submit.
  useEffect(() => {
    if (!voice || !mic || current.is_coding) return
    const t = setInterval(() => {
      const s = stateRef.current
      if (s.phase !== 'listening' || s.busy || s.paused || !micOn) return
      if (mic.voiceActive) return
      if ((s.answer || s.interim).trim() && mic.silenceMs > prefs.silenceMs) {
        if (prefs.autoSubmit) void submitRef.current()
        else setPromptSubmit(true)
      }
    }, 300)
    return () => clearInterval(t)
  }, [voice, mic, micOn, current.is_coding, prefs.silenceMs, prefs.autoSubmit])

  // Leave-page guard + full cleanup.
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => { if (!stateRef.current.finishing) { e.preventDefault(); e.returnValue = '' } }
    window.addEventListener('beforeunload', h)
    return () => { window.removeEventListener('beforeunload', h); cancelSpeech() }
  }, [])

  /* ---------------------------------------------------------------- actions */
  const repeat = async () => {
    rec.current?.pause()
    setPhase('speaking')
    await speak(current.text, { voiceURI: prefs.voiceURI, rate: prefs.rate, lang: config.language }, novaLevel)
    if (!stateRef.current.busy) { setPhase('listening'); if (voice && micOn && !current.is_coding) rec.current?.resume() }
  }

  const clarify = async () => {
    setClarifying(true)
    try {
      const r = await api.clarify(config, asked(current))
      setCaption(`${current.text}\n\n${r.text}`)
      if (voice) {
        rec.current?.pause()
        setPhase('speaking')
        await speak(r.text, { voiceURI: prefs.voiceURI, rate: prefs.rate, lang: config.language }, novaLevel)
        setPhase('listening')
        if (micOn && !current.is_coding) rec.current?.resume()
      }
    } catch { toast.error('NOVA could not clarify right now. Try rephrasing the question in your own words.') }
    setClarifying(false)
  }

  const toggleMic = () => {
    const next = !micOn
    setMicOn(next)
    stream?.getAudioTracks().forEach((t) => (t.enabled = next))
    if (!next) rec.current?.pause()
    else if (phase === 'listening' && !current.is_coding) rec.current?.resume()
  }

  const toggleCam = () => {
    const next = !camOn
    setCamOn(next)
    stream?.getVideoTracks().forEach((t) => (t.enabled = next))
  }

  const switchToText = () => { rec.current?.stop(); setInteraction('text'); setPhase((p) => (p === 'speaking' ? 'listening' : p)); cancelSpeech() }

  const endNow = () => {
    setConfirmEnd(false)
    void finish(stateRef.current.history, stateRef.current.evals, `Thanks, ${config.candidate_name.split(' ')[0]}. We’ll stop here. I’m preparing your report.`)
  }

  const answeredCount = history.length
  const total = config.duration_min * 60
  const limit = current.time_limit ? Math.round(current.time_limit * (1 + prefs.extraTimePct / 100)) : null
  const transcript = `${answer}${interim ? `${answer ? ' ' : ''}${interim}` : ''}`
  const statusText = useMemo(() => ({
    idle: intro ? 'Waiting for you' : 'Ready', connecting: 'Connecting…', speaking: 'NOVA is speaking', listening: voice && micOn && !current.is_coding ? 'Listening…' : 'Your turn',
    thinking: 'NOVA is evaluating…', completed: 'Interview complete', error: 'Connection issue',
  }[phase]), [phase, voice, micOn, current.is_coding, intro])

  /* ---------------------------------------------------------------- render */
  if (finishing && finishing !== 'closing') {
    return (
      <div className="grid min-h-screen place-items-center bg-bg px-4">
        <div className="flex flex-col items-center text-center">
          <NovaOrb state="thinking" size="lg" />
          <h1 className="mt-6 text-xl font-semibold">{finishing === 'report' ? 'Writing your report' : 'Saving your interview'}</h1>
          <p className="mt-1 text-sm text-fg-2">{answeredCount} answers · {fmtDuration(elapsed)}. This usually takes a few seconds.</p>
          <Loader2 className="mt-5 size-5 animate-spin text-fg-3" />
        </div>
      </div>
    )
  }

  return (
    <div className="flex min-h-screen flex-col bg-bg">
      {/* Top bar */}
      <header className="glass sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line px-3 md:px-5">
        <LogoMark className="size-7" />
        <div className="hidden min-w-0 sm:block">
          <div className="truncate text-sm font-medium">{modeLabel}</div>
          <div className="truncate text-xs text-fg-3">{config.role}</div>
        </div>
        <div className="ml-2 flex items-center gap-1.5">
          {config.pressure_level > 0 && <Badge tone="danger"><Flame />L{config.pressure_level}</Badge>}
          {isDemo && <Tip content="Scored by the rule-based demo evaluator"><span><Badge tone="cyan">Demo</Badge></span></Tip>}
        </div>
        <div className="ml-auto flex items-center gap-2 text-sm">
          <span className="hidden text-fg-3 md:inline">{intro ? 'Intro' : `Q${answeredCount + 1}`}</span>
          <span className="flex items-center gap-1.5 rounded-lg border border-line bg-card-2 px-2.5 py-1 font-mono text-xs tabular-nums" aria-label="Elapsed time">
            <Clock className="size-3.5 text-fg-3" />{fmtDuration(elapsed)}<span className="text-fg-3">/ {fmtDuration(total)}</span>
          </span>
          <Tip content={paused ? 'Resume' : 'Pause'}><Button size="icon-sm" variant="secondary" onClick={togglePause} disabled={intro} aria-label={paused ? 'Resume' : 'Pause'}>{paused ? <Play /> : <Pause />}</Button></Tip>
          <Button size="sm" variant="danger" onClick={() => setConfirmEnd(true)} disabled={!!finishing}><Square className="!size-3" />End</Button>
        </div>
      </header>
      <div className="h-0.5 bg-card-2"><div className="h-full bg-primary transition-[width] duration-1000" style={{ width: `${Math.min(100, (elapsed / total) * 100)}%` }} /></div>

      <main className={cn('mx-auto grid w-full flex-1 gap-5 p-3 md:p-5', problem ? 'max-w-[1500px] lg:grid-cols-[minmax(320px,0.8fr)_1.2fr]' : 'max-w-6xl lg:grid-cols-[1fr_1fr]')}>
        {/* NOVA side */}
        <section className="flex min-w-0 flex-col gap-4">
          <div className="card-surface relative flex flex-col items-center overflow-hidden rounded-2xl px-5 pb-6 pt-8">
            <div className="aurora pointer-events-none absolute inset-0 opacity-40" />
            <NovaOrb state={paused ? 'idle' : phase} levelRef={novaLevel} size={problem ? 'md' : 'lg'} />
            <div className="relative mt-3 flex items-center gap-2 text-xs font-medium text-fg-2" aria-live="polite">
              <span className={cn('size-1.5 rounded-full', phase === 'listening' ? 'bg-success animate-pulse-soft' : phase === 'speaking' ? 'bg-cyan animate-pulse-soft' : phase === 'thinking' ? 'bg-warning animate-pulse-soft' : 'bg-fg-3')} />
              {paused ? 'Paused' : statusText}
            </div>
            {limit != null && remaining != null && phase === 'listening' && <TimerRing remaining={remaining} limit={limit} />}
          </div>

          {intro ? (
            <div className="card-surface rounded-2xl p-5">
              <Badge tone="primary" className="mb-3">NOVA · Introduction</Badge>
              <div className="space-y-3">
                {opening.map((line, k) => (
                  <motion.p key={k} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + k * 0.35 }} className="text-[17px] leading-relaxed">{line}</motion.p>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <Button variant="gradient" onClick={begin} disabled={phase === 'connecting'}><Play />I’m ready, let’s begin</Button>
                {voice && micOn && phase === 'idle' && <span className="text-xs text-fg-3">or just say “ready”</span>}
                {phase === 'speaking' && <button className="text-xs text-fg-3 underline hover:text-fg" onClick={begin}>Skip intro</button>}
              </div>
            </div>
          ) : (
          <div className="card-surface rounded-2xl p-5">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <Badge tone={current.kind === 'followup' ? 'cyan' : current.kind === 'coding' ? 'warning' : 'primary'}>{current.kind === 'followup' ? 'Follow-up' : current.kind === 'coding' ? 'Coding' : 'Question'}</Badge>
              <Badge>{current.topic}</Badge>
              <Badge className="capitalize">{current.difficulty}</Badge>
            </div>
            {problem ? <ProblemStatement p={problem} compact /> : (
              <AnimatePresence mode="wait">
                <motion.p key={caption} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="whitespace-pre-line text-lg leading-relaxed">{caption || '…'}</motion.p>
              </AnimatePresence>
            )}
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" variant="ghost" onClick={repeat} disabled={busy || phase === 'speaking' || !!finishing}><Repeat />Repeat</Button>
              <Button size="sm" variant="ghost" onClick={clarify} loading={clarifying} disabled={busy || phase === 'speaking' || !!finishing}><HelpCircle />Clarify</Button>
            </div>
          </div>
          )}
        </section>

        {/* Candidate side */}
        <section className="flex min-w-0 flex-col gap-4">
          {interaction === 'camera' && !problem && (
            <div className="relative aspect-video overflow-hidden rounded-2xl border border-line bg-black">
              {camOn ? <video ref={video} autoPlay playsInline muted className="size-full -scale-x-100 object-cover" /> : <div className="grid size-full place-items-center text-sm text-fg-3"><CameraOff className="mb-2 size-6" />Camera off</div>}
              <div className="absolute bottom-3 left-3 rounded-lg bg-black/55 px-2 py-1 text-xs text-white backdrop-blur">{config.candidate_name}</div>
            </div>
          )}

          <AnimatePresence>
            {env.active.length > 0 && (
              <motion.div initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="space-y-2" role="status">
                {env.active.map((i) => (
                  <div key={i} className={cn('flex items-center gap-2 rounded-xl border px-3 py-2 text-sm', ISSUE_COPY[i].severity === 'danger' ? 'border-danger/30 bg-danger/10 text-danger' : 'border-warning/30 bg-warning/10 text-warning')}>
                    <AlertTriangle className="size-4 shrink-0" /><span className="flex-1">{ISSUE_COPY[i].text} <span className="opacity-70">(doesn’t affect your score)</span></span>
                    <button onClick={() => env.dismiss(i)} aria-label="Dismiss" className="rounded p-0.5 hover:bg-black/10"><X className="size-3.5" /></button>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>

          {problem ? (
            <CodingWorkspace problem={problem} height="min(52vh, 520px)" onCodeChange={setCode} onOutcome={(o) => { outcome.current = o.summary }} />
          ) : (
            <div className="card-surface flex flex-1 flex-col rounded-2xl p-4">
              <div className="mb-2 flex items-center justify-between text-xs text-fg-3">
                <span>{voice ? (micOn ? 'Your answer (live transcript, editable)' : 'Microphone muted: type instead') : 'Your answer'}</span>
                {!voice && <span className="hidden sm:inline">Ctrl + Enter to submit</span>}
              </div>
              {voice && <VoiceWave levelRef={userLevel} active={phase === 'listening' && micOn && !paused} color="var(--success)" className="mb-2 h-8" />}
              <Textarea
                value={transcript}
                onChange={(e) => { setAnswer(e.target.value); setInterim('') }}
                onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit() } }}
                placeholder={intro ? 'NOVA will ask the first question once you’re ready.' : phase === 'speaking' ? 'Listen to the question…' : voice ? 'Start speaking. Your words appear here.' : 'Type your answer…'}
                disabled={busy || !!finishing || phase === 'connecting' || intro}
                className="min-h-[160px] flex-1 resize-none text-[15px]"
                aria-label="Your answer"
              />
              <AnimatePresence>
                {promptSubmit && (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="mt-3 flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary-soft px-3 py-2 text-sm">
                    <span>Ready to submit this answer?</span>
                    <div className="flex gap-2">
                      <Button size="sm" variant="ghost" onClick={() => { setPromptSubmit(false); mic?.markVoice() }}>Keep talking</Button>
                      <Button size="sm" onClick={() => void submit()}><Check />Submit</Button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {voice && (
              <>
                <Tip content={micOn ? 'Mute microphone' : 'Unmute microphone'}><Button size="icon" variant="secondary" onClick={toggleMic} aria-label="Toggle microphone">{micOn ? <Mic /> : <MicOff className="text-danger" />}</Button></Tip>
                {interaction === 'camera' && <Tip content={camOn ? 'Turn camera off' : 'Turn camera on'}><Button size="icon" variant="secondary" onClick={toggleCam} aria-label="Toggle camera">{camOn ? <Camera /> : <CameraOff className="text-danger" />}</Button></Tip>}
                <Button variant="ghost" size="sm" onClick={switchToText}><Keyboard />Switch to text</Button>
              </>
            )}
            <div className="ml-auto flex gap-2">
              <Button variant="secondary" onClick={() => void submit({ skipped: true })} disabled={intro || busy || !!finishing || phase === 'speaking' || phase === 'connecting'}><SkipForward />Skip</Button>
              <Button onClick={() => void submit()} loading={busy} disabled={intro || !!finishing || phase === 'speaking' || phase === 'connecting' || paused}><Send />Submit answer</Button>
            </div>
          </div>
        </section>
      </main>

      {paused && (
        <div className="fixed inset-0 z-40 grid place-items-center bg-bg/80 backdrop-blur-md">
          <div className="text-center">
            <Pause className="mx-auto size-10 text-primary" />
            <h2 className="mt-3 text-xl font-semibold">Interview paused</h2>
            <p className="mt-1 text-sm text-fg-2">The clock and any answer timer are stopped.</p>
            <div className="mt-5 flex justify-center gap-2"><Button onClick={togglePause}><Play />Resume</Button><Button variant="secondary" onClick={() => setConfirmEnd(true)}>End interview</Button></div>
          </div>
        </div>
      )}

      <Dialog open={confirmEnd} onOpenChange={setConfirmEnd} title="End the interview now?"
        description={answeredCount ? `You’ll get a report for the ${answeredCount} question${answeredCount === 1 ? '' : 's'} you answered. The current question won’t be scored.` : 'You haven’t answered any questions yet, so nothing will be saved.'}
        footer={<><Button variant="ghost" onClick={() => setConfirmEnd(false)}>Keep going</Button><Button variant="danger" onClick={endNow}>End interview</Button></>} />
    </div>
  )
}

function TimerRing({ remaining, limit }: { remaining: number; limit: number }) {
  const pct = Math.max(0, remaining / limit)
  const r = 26, c = 2 * Math.PI * r
  const tone = pct > 0.5 ? 'var(--success)' : pct > 0.2 ? 'var(--warning)' : 'var(--danger)'
  return (
    <div className="relative mt-4 grid size-16 place-items-center" role="timer" aria-label={`${remaining} seconds remaining`}>
      <svg viewBox="0 0 64 64" className="absolute inset-0 -rotate-90">
        <circle cx="32" cy="32" r={r} fill="none" stroke="var(--border-strong)" strokeWidth="4" />
        <circle cx="32" cy="32" r={r} fill="none" stroke={tone} strokeWidth="4" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - pct)} style={{ transition: 'stroke-dashoffset 1s linear, stroke .3s' }} />
      </svg>
      <span className="font-mono text-sm font-semibold tabular-nums" style={{ color: tone }}>{remaining}s</span>
    </div>
  )
}

async function unlockAchievements() {
  const [records, unlocked, practice] = await Promise.all([repo().listInterviews(), repo().getAchievements(), repo().getPracticeLogs()])
  const s = streak(activityDays(records, practice))
  for (const a of ACHIEVEMENTS) {
    if (!unlocked[a.code] && a.test(records, s)) {
      await repo().unlockAchievement(a.code)
      toast.success(`Achievement unlocked: ${a.title}`)
    }
  }
}
