import { AnimatePresence, motion } from 'framer-motion'
import {
  ArrowRight, BarChart3, Brain, Camera, Check, ChevronDown, Code2, FileText, Flame, GitCompareArrows, Mic, Play,
  Shield, Sparkles, Timer, Volume2, Wand2,
} from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PolarAngleAxis, PolarGrid, Radar, RadarChart, ResponsiveContainer } from 'recharts'
import { Logo } from '@/components/brand/Logo'
import { NovaOrb, type NovaState } from '@/components/nova/NovaOrb'
import { VoiceWave } from '@/components/nova/VoiceWave'
import { Button } from '@/components/ui/button'
import { Badge, Card } from '@/components/ui/primitives'
import { ROLES, AUTHOR } from '@/lib/config'
import { cancelSpeech, speak } from '@/lib/speech'
import { cn } from '@/lib/utils'
import { useAuth } from '@/store/auth'

const fadeUp = { initial: { opacity: 0, y: 18 }, whileInView: { opacity: 1, y: 0 }, viewport: { once: true, margin: '-80px' }, transition: { duration: 0.6, ease: [0.16, 1, 0.3, 1] as const } }

function Nav() {
  const [scrolled, setScrolled] = useState(false)
  const authed = useAuth((s) => !!s.user || s.guest)
  useEffect(() => {
    const h = () => setScrolled(window.scrollY > 12)
    window.addEventListener('scroll', h, { passive: true })
    return () => window.removeEventListener('scroll', h)
  }, [])
  return (
    <header className={cn('fixed inset-x-0 top-0 z-50 transition-all', scrolled ? 'glass border-b border-line' : 'border-b border-transparent')}>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-8 px-5 md:px-8">
        <Link to="/" aria-label="InterviewX home"><Logo /></Link>
        <nav className="hidden items-center gap-7 text-sm text-fg-2 md:flex" aria-label="Sections">
          {[['Features', '#features'], ['Interview Modes', '#modes'], ['How It Works', '#how'], ['FAQ', '#faq']].map(([l, h]) => (
            <a key={h} href={h} className="transition hover:text-fg">{l}</a>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {authed ? <Button asChild size="sm"><Link to="/app">Open dashboard</Link></Button> : (
            <>
              <Button asChild variant="ghost" size="sm"><Link to="/signin">Sign In</Link></Button>
              <Button asChild size="sm" magnetic><Link to="/signup">Get Started</Link></Button>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

const DEMO = [
  { who: 'nova', text: 'What is overfitting?' },
  { who: 'you', text: 'When a model performs well on training data but poorly on unseen data.' },
  { who: 'nova', text: 'Training accuracy is 99% and validation is 72%. What would you investigate first?' },
  { who: 'you', text: 'I’d check for leakage and then apply regularization.' },
  { who: 'nova', text: 'Good. How do L1 and L2 regularization differ, and which helps with feature selection?' },
] as const

function DemoConversation() {
  const [n, setN] = useState(1)
  const [playing, setPlaying] = useState(true)
  useEffect(() => {
    if (!playing) return
    const t = setTimeout(() => setN((x) => (x >= DEMO.length ? 1 : x + 1)), n >= DEMO.length ? 3800 : 2200)
    return () => clearTimeout(t)
  }, [n, playing])
  return (
    <div className="space-y-2.5" onMouseEnter={() => setPlaying(false)} onMouseLeave={() => setPlaying(true)}>
      <AnimatePresence initial={false}>
        {DEMO.slice(0, n).map((m, i) => (
          <motion.div key={`${i}-${m.text}`} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn('flex', m.who === 'you' && 'justify-end')}>
            <div className={cn('max-w-[85%] rounded-2xl px-3.5 py-2 text-[13px] leading-relaxed', m.who === 'nova' ? 'rounded-tl-md border border-line bg-card-2 text-fg' : 'rounded-tr-md bg-primary text-white')}>
              {m.who === 'nova' && <span className="mb-0.5 block text-[10px] font-semibold uppercase tracking-wider text-primary">NOVA</span>}
              {m.text}
            </div>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  )
}

function Hero() {
  const nav = useNavigate()
  const continueAsGuest = useAuth((s) => s.continueAsGuest)
  const authed = useAuth((s) => !!s.user || s.guest)
  const [state, setState] = useState<NovaState>('idle')
  const level = useRef(0)
  const experience = async () => {
    if (state === 'speaking') { cancelSpeech(); setState('idle'); return }
    setState('connecting')
    await new Promise((r) => setTimeout(r, 500))
    await speak('Hello, I’m NOVA, your AI interviewer at InterviewX. I ask one question at a time, follow up on what you actually say, and give you an honest, detailed report at the end. Whenever you’re ready, let’s practise.', {
      onStart: () => setState('speaking'), onEnd: () => setState('completed'),
    }, level)
    setTimeout(() => setState('idle'), 1600)
  }
  useEffect(() => () => cancelSpeech(), [])
  const start = async () => {
    if (!authed) await continueAsGuest()
    nav('/app/new')
  }
  return (
    <section className="relative overflow-hidden pt-28 md:pt-32">
      <div className="aurora" />
      <div className="grid-fade pointer-events-none absolute inset-0 opacity-50" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-16 md:px-8 lg:grid-cols-[1.05fr_1fr] lg:pb-24">
        <div>
          <motion.div {...fadeUp}><Badge tone="primary" className="mb-6 py-1"><Sparkles />AI-Powered Interview Preparation</Badge></motion.div>
          <motion.h1 {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.05 }} className="text-[44px] font-semibold leading-[1.02] tracking-[-0.035em] md:text-[68px]">
            Your next interview<br /><span className="text-gradient">starts here.</span>
          </motion.h1>
          <motion.p {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.1 }} className="mt-6 max-w-xl text-[17px] leading-relaxed text-fg-2">
            Meet NOVA, your personal AI interviewer. Practice real technical interviews, master difficult questions and walk into your next interview with confidence.
          </motion.p>
          <motion.div {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.15 }} className="mt-8 flex flex-wrap gap-3">
            <Button size="lg" variant="gradient" magnetic onClick={start}>Start Free Interview <ArrowRight /></Button>
            <Button size="lg" variant="secondary" onClick={experience}>{state === 'speaking' ? <><Volume2 />Stop NOVA</> : <><Play />Experience NOVA</>}</Button>
          </motion.div>
          <motion.ul {...fadeUp} transition={{ ...fadeUp.transition, delay: 0.2 }} className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm text-fg-3">
            {['No credit card', 'Works in your browser', 'Camera checks stay on your device'].map((t) => <li key={t} className="flex items-center gap-1.5"><Check className="size-4 text-success" />{t}</li>)}
          </motion.ul>
        </div>
        <motion.div initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.9, ease: [0.16, 1, 0.3, 1] }} className="relative">
          <Card className="glass relative overflow-hidden rounded-[22px] p-0">
            <div className="flex items-center justify-between border-b border-line px-4 py-3 text-xs text-fg-3">
              <div className="flex items-center gap-2"><span className="size-2 animate-pulse-soft rounded-full bg-danger" />LIVE · Data Scientist · Technical</div>
              <div className="flex items-center gap-1.5 font-mono"><Timer className="size-3.5" />24:18</div>
            </div>
            <div className="grid gap-0 md:grid-cols-[1.25fr_1fr]">
              <div className="flex flex-col items-center border-b border-line p-5 md:border-b-0 md:border-r">
                <NovaOrb state={state} levelRef={level} size="md" />
                <div className="mt-1 text-sm font-semibold">NOVA</div>
                <div className="text-xs capitalize text-fg-3">{state === 'idle' ? 'Ready' : state}</div>
                <VoiceWave levelRef={level} active={state === 'speaking'} className="mt-3 h-8" bars={28} />
              </div>
              <div className="p-4"><DemoConversation /><p className="mt-3 text-[11px] text-fg-3">Scripted preview of a typical exchange</p></div>
            </div>
          </Card>
        </motion.div>
      </div>
    </section>
  )
}

function Bento({ className, icon, title, desc, children, accent }: { className?: string; icon: ReactNode; title: string; desc: string; children?: ReactNode; accent?: string }) {
  return (
    <motion.div {...fadeUp} className={cn('group relative overflow-hidden rounded-[20px] border border-line bg-card p-6 transition hover:border-line-strong', className)}>
      <div className="pointer-events-none absolute -right-20 -top-20 size-56 rounded-full opacity-0 blur-3xl transition group-hover:opacity-100" style={{ background: accent ?? 'var(--primary-soft)' }} />
      <div className="relative">
        <div className="mb-4 grid size-10 place-items-center rounded-xl border border-line bg-card-2 text-primary [&_svg]:size-5">{icon}</div>
        <h3 className="text-lg font-semibold">{title}</h3>
        <p className="mt-1.5 text-sm leading-relaxed text-fg-2">{desc}</p>
        {children}
      </div>
    </motion.div>
  )
}

function Features() {
  return (
    <section id="features" className="relative mx-auto max-w-7xl px-5 py-20 md:px-8 md:py-28">
      <SectionTitle eyebrow="Features" title="Everything a real interview throws at you" desc="Built around how interviewers actually evaluate candidates: depth, reasoning and clarity under time pressure." />
      <div className="grid gap-4 md:grid-cols-6">
        <Bento className="md:col-span-4" icon={<Mic />} title="Real-time AI interviews" desc="NOVA speaks, listens and follows up on what you actually said, one question at a time, with live captions and transcript correction.">
          <div className="mt-5 flex flex-wrap gap-2">{['Voice + camera', 'Voice only', 'Text only', 'Live captions', 'Clarify & repeat'].map((t) => <Badge key={t}>{t}</Badge>)}</div>
        </Bento>
        <Bento className="md:col-span-2" icon={<Flame />} title="Pressure Mode" desc="Timed answers, counter-questions and follow-up chains across three levels." accent="rgba(239,68,68,.18)">
          <div className="mt-5 flex items-center gap-3">
            {[90, 60, 30].map((s, i) => <div key={s} className="flex-1 rounded-xl border border-line bg-card-2 py-2 text-center"><div className="font-display text-lg font-semibold">{s}s</div><div className="text-[10px] uppercase tracking-wider text-fg-3">L{i + 1}</div></div>)}
          </div>
        </Bento>
        <Bento className="md:col-span-2" icon={<GitCompareArrows />} title="Interview Twin" desc="Compete with your previous self: score, topics and answer-by-answer improvement from real history." accent="rgba(34,211,238,.16)" />
        <Bento className="md:col-span-2" icon={<FileText />} title="Resume-based interviews" desc="Upload a PDF or DOCX. NOVA asks about your real projects, never invented ones." />
        <Bento className="md:col-span-2" icon={<Code2 />} title="Live coding environment" desc="Python (Pyodide) and SQL (sql.js) run sandboxed in your browser with hidden test cases." />
        <Bento className="md:col-span-3" icon={<Camera />} title="Intelligent environment checks" desc="On-device face visibility, lighting and noise checks. Never facial recognition, never emotion inference, never part of your score." accent="rgba(16,185,129,.14)" />
        <Bento className="md:col-span-3" icon={<BarChart3 />} title="Personalised performance reports" desc="Rubric-based scores per answer, missing concepts, ideal answers, a seven-day study plan and your readiness trend." />
        <Bento className="md:col-span-6" icon={<Brain />} title="Adaptive questioning" desc="Difficulty rises when you’re strong and eases when you struggle, with balanced topic coverage across 500+ reviewed questions and no repeats within a session." />
      </div>
    </section>
  )
}

function SectionTitle({ eyebrow, title, desc }: { eyebrow: string; title: string; desc?: string }) {
  return (
    <motion.div {...fadeUp} className="mx-auto mb-12 max-w-2xl text-center">
      <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">{eyebrow}</div>
      <h2 className="text-3xl font-semibold tracking-tight md:text-[42px] md:leading-[1.1]">{title}</h2>
      {desc && <p className="mt-4 text-[16px] leading-relaxed text-fg-2">{desc}</p>}
    </motion.div>
  )
}

const MODE_CARDS = [
  ['Technical', 'Role-specific concepts with adaptive follow-ups'], ['HR & Behavioural', 'STAR-structured answers, scored on substance'],
  ['SQL & Python', 'Concepts plus live, sandboxed coding'], ['Case & Guesstimate', 'Structured business reasoning'],
  ['Resume & Project', 'Grounded in your actual experience'], ['Company-style', 'Unofficial simulations of top employers’ styles'],
  ['Job Description', 'Paste a JD; NOVA builds the interview'], ['Rapid Fire', 'Short, sharp, no follow-ups'],
]

function Modes() {
  return (
    <section id="modes" className="border-y border-line bg-bg-2/50 py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <SectionTitle eyebrow="Interview modes" title="Fifteen ways to practise" desc="From fundamentals to full mock loops, for the roles data and AI teams hire for." />
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {MODE_CARDS.map(([t, d], i) => (
            <motion.div key={t} {...fadeUp} transition={{ ...fadeUp.transition, delay: i * 0.03 }} className="rounded-2xl border border-line bg-card p-5">
              <div className="font-medium">{t}</div><div className="mt-1 text-sm text-fg-2">{d}</div>
            </motion.div>
          ))}
        </div>
        <motion.div {...fadeUp} className="mt-12">
          <div className="mb-4 text-center text-sm text-fg-3">Supported roles</div>
          <div className="flex flex-wrap justify-center gap-2">{ROLES.map((r) => <span key={r} className="rounded-full border border-line bg-card px-4 py-2 text-sm">{r}</span>)}</div>
        </motion.div>
      </div>
    </section>
  )
}

const STEPS = [
  { t: 'Configure', d: 'Pick a role, interview type, topics, difficulty and NOVA’s personality. Add your resume or a job description.', icon: Wand2 },
  { t: 'Check your setup', d: 'Camera, microphone, speakers, lighting, noise and connectivity, all analysed locally with clear fixes.', icon: Shield },
  { t: 'Interview with NOVA', d: 'A personalised briefing, a 3-2-1 countdown, then a live adaptive conversation with follow-ups.', icon: Mic },
  { t: 'Review & improve', d: 'An evidence-based report, answer rewrites, Interview Twin comparisons and a study plan.', icon: BarChart3 },
]

function HowItWorks() {
  const [active, setActive] = useState(0)
  return (
    <section id="how" className="mx-auto max-w-7xl px-5 py-20 md:px-8 md:py-28">
      <SectionTitle eyebrow="How it works" title="From setup to report in minutes" />
      <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-2">
          {STEPS.map((s, i) => (
            <button key={s.t} onClick={() => setActive(i)} className={cn('flex w-full items-start gap-4 rounded-2xl border p-5 text-left transition', active === i ? 'border-primary/40 bg-card shadow-card' : 'border-transparent hover:bg-card/60')}>
              <div className={cn('grid size-10 shrink-0 place-items-center rounded-xl border', active === i ? 'border-primary/30 bg-primary-soft text-primary' : 'border-line text-fg-3')}><s.icon className="size-5" /></div>
              <div><div className="flex items-center gap-2 font-medium"><span className="font-mono text-xs text-fg-3">0{i + 1}</span>{s.t}</div><p className="mt-1 text-sm text-fg-2">{s.d}</p></div>
            </button>
          ))}
        </div>
        <Card className="relative grid min-h-[340px] place-items-center overflow-hidden p-8">
          <div className="aurora opacity-60" />
          <AnimatePresence mode="wait">
            <motion.div key={active} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} className="relative w-full max-w-sm">
              {active === 0 && <div className="space-y-2">{['Data Scientist', 'Technical Interview', 'Adaptive · 30 min', 'Senior Technical Interviewer'].map((x, i) => <div key={x} className="flex items-center justify-between rounded-xl border border-line bg-card px-4 py-3 text-sm"><span>{x}</span>{i === 0 && <Check className="size-4 text-success" />}</div>)}</div>}
              {active === 1 && <div className="space-y-2">{['Camera ready', 'Face visible', 'Lighting good', 'Background noise low', 'AI service reachable'].map((x) => <div key={x} className="flex items-center gap-3 rounded-xl border border-line bg-card px-4 py-3 text-sm"><span className="size-2 rounded-full bg-success" />{x}</div>)}</div>}
              {active === 2 && <div className="flex flex-col items-center"><NovaOrb state="listening" size="sm" /><div className="mt-2 rounded-xl border border-line bg-card px-4 py-3 text-center text-sm">“Explain how L1 and L2 regularization differ.”</div></div>}
              {active === 3 && <div className="rounded-2xl border border-line bg-card p-5"><div className="text-xs text-fg-3">Overall</div><div className="font-display text-4xl font-semibold">78<span className="text-lg text-fg-3">/100</span></div><div className="mt-3 space-y-2">{[['Technical', 82], ['Problem solving', 74], ['Communication', 80]].map(([k, v]) => <div key={k as string}><div className="flex justify-between text-xs"><span>{k}</span><span>{v}</span></div><div className="mt-1 h-1.5 rounded-full bg-card-2"><div className="h-full rounded-full bg-primary" style={{ width: `${v}%` }} /></div></div>)}</div><p className="mt-3 text-[11px] text-fg-3">Illustrative example</p></div>}
            </motion.div>
          </AnimatePresence>
        </Card>
      </div>
    </section>
  )
}

function SampleReport() {
  const data = [{ k: 'Python', v: 78 }, { k: 'SQL', v: 85 }, { k: 'Statistics', v: 62 }, { k: 'ML', v: 74 }, { k: 'Communication', v: 81 }, { k: 'Projects', v: 69 }]
  return (
    <section className="border-y border-line bg-bg-2/50 py-20 md:py-28">
      <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 md:px-8 lg:grid-cols-2">
        <motion.div {...fadeUp}>
          <div className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-primary">Sample report</div>
          <h2 className="text-3xl font-semibold tracking-tight md:text-[42px] md:leading-[1.1]">Feedback tied to what you actually said</h2>
          <p className="mt-4 text-fg-2">Every answer is scored against a transparent rubric. You see what you covered, what you missed, the ideal answer and a better structure. Appearance, accent and camera conditions are never scored.</p>
          <ul className="mt-6 space-y-3 text-sm">
            {['Technical correctness 35% · Concepts 20% · Problem solving 20% · Clarity 15% · Practical 10%', 'Question-by-question review with retry', 'Seven-day personalised study plan', 'Readiness score with a clear explanation, never a hiring prediction'].map((t) => <li key={t} className="flex gap-2.5"><Check className="mt-0.5 size-4 shrink-0 text-success" />{t}</li>)}
          </ul>
        </motion.div>
        <motion.div {...fadeUp}>
          <Card className="p-6">
            <div className="flex items-start justify-between">
              <div><div className="text-sm text-fg-3">Data Scientist · Technical · 30 min</div><div className="mt-1 font-display text-5xl font-semibold">76<span className="text-xl text-fg-3">/100</span></div></div>
              <Badge tone="cyan">Example data</Badge>
            </div>
            <div className="h-64"><ResponsiveContainer><RadarChart data={data} outerRadius="72%"><PolarGrid stroke="var(--border-strong)" /><PolarAngleAxis dataKey="k" tick={{ fill: 'var(--text-2)', fontSize: 12 }} /><Radar dataKey="v" stroke="var(--primary)" fill="var(--primary)" fillOpacity={0.25} /></RadarChart></ResponsiveContainer></div>
            <div className="rounded-xl border border-line bg-card-2 p-4 text-sm">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-primary">NOVA’s feedback</div>
              Your explanation of Random Forest covered bootstrap sampling and variance reduction. Next, discuss feature importance limitations and when a single interpretable tree is preferable.
            </div>
          </Card>
        </motion.div>
      </div>
    </section>
  )
}

const FAQS = [
  ['Is InterviewX free?', 'Yes. Guests can try limited interviews without an account; a free account unlocks history, analytics and Interview Twin. AI usage has fair daily limits.'],
  ['Does NOVA use real AI?', 'With an AI key configured on the server, NOVA uses Google Gemini (or optionally OpenAI) for follow-ups and evaluation. Without one, a clearly labelled demo mode uses rule-based scoring and scripted follow-ups. Results are never presented as AI when they are not.'],
  ['Is my camera recorded?', 'No. Face visibility and lighting checks run entirely in your browser. Frames are never stored or uploaded, and camera conditions never affect your score.'],
  ['What happens to my voice?', 'Speech-to-text uses your browser’s built-in recognition, which in some browsers (such as Chrome) is processed by the browser vendor. Audio is not recorded by InterviewX. You can always switch to text-only mode.'],
  ['Which browsers are supported?', 'The latest Chrome and Edge give the full voice experience. Firefox and Safari work in text mode, with voice where the browser supports it.'],
  ['Are company-style interviews official?', 'No. They are unofficial practice simulations inspired by publicly known interview styles, with no affiliation or claim of real past questions.'],
  ['Does the readiness score predict hiring?', 'No. It is a transparent summary of your own practice performance, not a hiring probability or validated assessment.'],
]

function FAQ() {
  const [open, setOpen] = useState<number | null>(0)
  return (
    <section id="faq" className="mx-auto max-w-3xl px-5 py-20 md:px-8 md:py-28">
      <SectionTitle eyebrow="FAQ" title="Questions, answered" />
      <div className="divide-y divide-line rounded-2xl border border-line bg-card">
        {FAQS.map(([q, a], i) => (
          <div key={q}>
            <button className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left font-medium" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
              {q}<ChevronDown className={cn('size-4 shrink-0 text-fg-3 transition', open === i && 'rotate-180')} />
            </button>
            <AnimatePresence initial={false}>
              {open === i && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden"><p className="px-5 pb-5 text-sm leading-relaxed text-fg-2">{a}</p></motion.div>}
            </AnimatePresence>
          </div>
        ))}
      </div>
    </section>
  )
}

function FinalCTA() {
  return (
    <section className="px-5 pb-20 md:px-8">
      <motion.div {...fadeUp} className="relative mx-auto max-w-6xl overflow-hidden rounded-[28px] border border-line bg-card px-6 py-16 text-center md:py-20">
        <div className="aurora" />
        <div className="relative">
          <h2 className="mx-auto max-w-2xl text-3xl font-semibold tracking-tight md:text-5xl">Practice under pressure.<br /><span className="text-gradient">Perform with confidence.</span></h2>
          <p className="mx-auto mt-4 max-w-lg text-fg-2">Your first interview takes less than a minute to set up.</p>
          <div className="mt-8 flex justify-center gap-3">
            <Button asChild size="lg" variant="gradient" magnetic><Link to="/signup">Get Started Free <ArrowRight /></Link></Button>
            <Button asChild size="lg" variant="secondary"><Link to="/signin">Sign In</Link></Button>
          </div>
        </div>
      </motion.div>
    </section>
  )
}

export function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-8 px-5 py-12 md:flex-row md:items-start md:justify-between md:px-8">
        <div className="max-w-xs"><Logo /><p className="mt-3 text-sm text-fg-3">AI mock interviews for data, ML and AI roles, with NOVA.</p></div>
        <div className="grid grid-cols-2 gap-10 text-sm sm:grid-cols-3">
          <div className="space-y-2"><div className="font-medium">Product</div><a href="/#features" className="block text-fg-2 hover:text-fg">Features</a><a href="/#modes" className="block text-fg-2 hover:text-fg">Interview modes</a><a href="/#faq" className="block text-fg-2 hover:text-fg">FAQ</a></div>
          <div className="space-y-2"><div className="font-medium">Account</div><Link to="/signin" className="block text-fg-2 hover:text-fg">Sign in</Link><Link to="/signup" className="block text-fg-2 hover:text-fg">Create account</Link></div>
          <div className="space-y-2"><div className="font-medium">Legal</div><Link to="/privacy" className="block text-fg-2 hover:text-fg">Privacy policy</Link><Link to="/terms" className="block text-fg-2 hover:text-fg">Terms of use</Link></div>
        </div>
      </div>
      <div className="border-t border-line py-5 text-center text-xs text-fg-3">© {new Date().getFullYear()} InterviewX · Built by <span className="font-medium text-fg-2">{AUTHOR}</span>. Company-style simulations are unofficial practice and imply no affiliation.</div>
    </footer>
  )
}

export default function Landing() {
  return (
    <div className="min-h-screen">
      <Nav />
      <Hero />
      <Features />
      <Modes />
      <HowItWorks />
      <SampleReport />
      <FAQ />
      <FinalCTA />
      <Footer />
    </div>
  )
}
