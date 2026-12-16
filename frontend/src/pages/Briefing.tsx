import { motion } from 'framer-motion'
import { ArrowLeft, Clock, Flame, Keyboard, Mic, Pause, Play, ShieldCheck, SkipForward, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { LogoMark } from '@/components/brand/Logo'
import { NovaOrb, type NovaState } from '@/components/nova/NovaOrb'
import { Button } from '@/components/ui/button'
import { Badge, Card } from '@/components/ui/primitives'
import { api } from '@/lib/api'
import { MODES, PERSONALITIES, PRESSURE_LEVELS } from '@/lib/config'
import { cancelSpeech, speak } from '@/lib/speech'
import { firstName } from '@/lib/utils'
import { useSetup } from '@/store/interview'
import { useSession } from '@/store/session'

export default function Briefing() {
  const nav = useNavigate()
  const { config, prefs } = useSetup()
  const { checked, demo, set } = useSession()
  const [state, setState] = useState<NovaState>('connecting')
  const [error, setError] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const level = useRef(0)
  const mode = MODES.find((m) => m.id === config.mode)
  const pressure = PRESSURE_LEVELS.find((p) => p.level === config.pressure_level)
  const personality = PERSONALITIES.find((p) => p.id === config.personality)

  // Fetch the first question while the candidate reads the briefing.
  useEffect(() => {
    let alive = true
    api.turn(config, [], null, '', { elapsed: 0 })
      .then((r) => {
        if (!alive) return
        if (!r.next) throw new Error('NOVA could not prepare a question for this setup.')
        set({ firstQuestion: r.next, demo: r.demo || !!demo, provider: r.provider })
        setReady(true)
        setState('idle')
      })
      .catch((e: Error) => { if (alive) { setError(e.message); setState('error') } })
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // NOVA introduces itself once (voice modes only).
  useEffect(() => {
    if (prefs.interaction === 'text') return
    const intro = `Hi ${firstName(config.candidate_name)}, I'm NOVA. This is a ${mode?.label ?? 'mock interview'} for the ${config.role} role, about ${config.duration_min} minutes long. ` +
      (config.pressure_level ? `Pressure mode is on, so each answer has a timer. ` : '') +
      `Take a moment to think before you answer. When you're ready, press start.`
    const t = setTimeout(() => {
      void speak(intro, { voiceURI: prefs.voiceURI, rate: prefs.rate, lang: config.language, onStart: () => setState('speaking'), onEnd: () => setState((s) => (s === 'speaking' ? 'idle' : s)) }, level)
    }, 500)
    return () => { clearTimeout(t); cancelSpeech() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!checked) return <Navigate to="/app/new" replace />

  const start = () => { cancelSpeech(); nav('/interview', { replace: true }) }

  const rules = [
    { icon: <Mic />, title: prefs.interaction === 'text' ? 'Type your answers' : 'Speak naturally', body: prefs.interaction === 'text' ? 'Press Ctrl+Enter to submit an answer.' : 'NOVA listens after each question. You can always switch to typing.' },
    { icon: <Clock />, title: pressure ? `${pressure.seconds}s per answer` : 'Take your time', body: pressure ? `Answers auto-submit when the timer runs out${prefs.extraTimePct ? ` (+${prefs.extraTimePct}% extra time)` : ''}.` : 'There is no per-question timer. The interview wraps up near the time limit.' },
    { icon: <SkipForward />, title: 'Skip or ask to repeat', body: 'Skipping is fine. You can ask NOVA to repeat or clarify a question.' },
    { icon: <Pause />, title: 'Pause or end anytime', body: 'Ending early still gives you a report for the questions you answered.' },
    { icon: <ShieldCheck />, title: 'Nothing is recorded', body: 'Camera and audio are analysed on your device and released when you finish.' },
  ]

  return (
    <div className="relative min-h-screen overflow-hidden bg-bg">
      <div className="aurora pointer-events-none absolute inset-0 opacity-70" />
      <header className="relative z-10 flex h-16 items-center justify-between px-4 md:px-8">
        <Link to="/app/new" className="flex items-center gap-2 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" />Back to setup</Link>
        <LogoMark className="size-8" />
      </header>
      <main className="relative z-10 mx-auto grid max-w-6xl items-center gap-10 px-4 pb-12 pt-4 md:px-8 lg:grid-cols-[1fr_1.1fr]">
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center text-center">
          <NovaOrb state={state} levelRef={level} size="xl" />
          <div className="mt-4 text-sm text-fg-3" aria-live="polite">
            {error ? 'NOVA could not connect' : !ready ? 'NOVA is preparing your first question…' : state === 'speaking' ? 'NOVA is speaking…' : 'NOVA is ready when you are'}
          </div>
        </motion.div>

        <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
          <Badge tone="primary" className="mb-3"><Sparkles />Interview briefing</Badge>
          <h1 className="text-3xl font-semibold tracking-tight">{mode?.label ?? 'Mock interview'}</h1>
          <p className="mt-2 text-fg-2">{config.role} · {config.experience} · {config.duration_min} minutes · {personality?.label}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {config.pressure_level > 0 && <Badge tone="danger"><Flame />Pressure L{config.pressure_level}</Badge>}
            {config.company && <Badge tone="warning">{config.company}-style (unofficial)</Badge>}
            <Badge className="capitalize">{config.difficulty}</Badge>
            <Badge>{prefs.interaction === 'camera' ? 'Camera + voice' : prefs.interaction === 'voice' ? 'Voice' : <><Keyboard />Text</>}</Badge>
            {demo && <Badge tone="cyan">Demo evaluator</Badge>}
          </div>

          <Card className="mt-6 divide-y divide-line">
            {rules.map((r) => (
              <div key={r.title} className="flex gap-3 p-4">
                <div className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary [&_svg]:size-4">{r.icon}</div>
                <div><div className="text-sm font-medium">{r.title}</div><div className="text-sm text-fg-2">{r.body}</div></div>
              </div>
            ))}
          </Card>

          {demo && <p className="mt-4 rounded-xl bg-cyan/10 px-4 py-3 text-xs text-cyan">The AI provider is unavailable, so answers are scored by the rule-based demo evaluator (concept coverage). Your report will be labelled as demo.</p>}
          {error && (
            <div className="mt-4 rounded-xl bg-danger/10 px-4 py-3 text-sm text-danger">
              {error} <button className="underline" onClick={() => window.location.reload()}>Try again</button>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <Button size="lg" variant="gradient" magnetic onClick={start} disabled={!ready} loading={!ready && !error}><Play />Start interview</Button>
            <Button size="lg" variant="ghost" asChild><Link to="/app/new">Change setup</Link></Button>
          </div>
        </motion.div>
      </main>
    </div>
  )
}
