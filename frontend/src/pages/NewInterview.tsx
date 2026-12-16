import { AnimatePresence, motion } from 'framer-motion'
import { ArrowLeft, ArrowRight, BarChart3, Brain, Briefcase, Camera, Check, Code2, Database, FileText, Flame, GraduationCap, Keyboard, LineChart, Mic, Sparkles, Upload, Workflow } from 'lucide-react'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { ConsentCard, SystemCheck } from '@/components/interview/SystemCheck'
import { Page } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Badge, Card, LabeledSlider, Label, NativeSelect, Textarea } from '@/components/ui/primitives'
import { useInterviews, useResumes } from '@/hooks/useData'
import { api } from '@/lib/api'
import { CATEGORIES, COMPANIES, COMPANY_FOCUS, DURATIONS, EXPERIENCE, GUEST_INTERVIEW_LIMIT, JD_PREFILL_KEY, MODES, PERSONALITIES, PRESSURE_LEVELS, ROLE_CATEGORIES, ROLES, SUPABASE_ENABLED } from '@/lib/config'
import { repo } from '@/lib/repo'
import { cancelSpeech, loadVoices, speak } from '@/lib/speech'
import type { Difficulty, Interaction, Personality, ResumeData } from '@/lib/types'
import { cn, uid } from '@/lib/utils'
import { useAuth } from '@/store/auth'
import { useSetup } from '@/store/interview'
import { useSession } from '@/store/session'

const STEPS = ['Role', 'Experience', 'Interview type', 'Difficulty & time', 'Interaction', 'NOVA', 'System check']
const ROLE_ICONS: Record<string, ReactNode> = {
  'Data Analyst': <BarChart3 />, 'Business Analyst': <Briefcase />, 'Product Analyst': <LineChart />, 'Data Scientist': <Brain />,
  'Machine Learning Engineer': <Workflow />, 'AI Engineer': <Sparkles />, 'Generative AI Engineer': <Sparkles />, 'Data Engineer': <Database />,
}
const LANGS = [{ value: 'en-US', label: 'English (US)' }, { value: 'en-GB', label: 'English (UK)' }, { value: 'en-IN', label: 'English (India)' }, { value: 'en-AU', label: 'English (Australia)' }]

export function resumeToContext(d: ResumeData) {
  const part = (k: string, v: string[]) => (v.length ? `${k}: ${v.join('; ')}` : '')
  return [part('Skills', d.skills), part('Technologies', d.technologies), part('Projects', d.projects), part('Experience', d.experience), part('Internships', d.internships), part('Education', d.education), part('Certifications', d.certifications)].filter(Boolean).join('\n').slice(0, 7500)
}

function Choice({ active, onClick, children, className }: { active: boolean; onClick: () => void; children: ReactNode; className?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={active}
      className={cn('relative rounded-2xl border p-4 text-left transition', active ? 'border-primary/50 bg-primary-soft shadow-[0_0_0_1px_var(--primary)_inset]' : 'border-line bg-card hover:border-line-strong hover:bg-card-2', className)}>
      {active && <span className="absolute right-3 top-3 grid size-5 place-items-center rounded-full bg-primary text-white"><Check className="size-3" /></span>}
      {children}
    </button>
  )
}

export default function NewInterview() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { config, prefs, setConfig, setPrefs, reset, resumeLabel, setResumeLabel } = useSetup()
  const profile = useAuth((s) => s.profile)
  const guest = useAuth((s) => s.guest)
  const consent = useSession((s) => s.consent)
  const setSession = useSession((s) => s.set)
  const { data: interviews = [] } = useInterviews()
  const { data: resumes = [], refetch: refetchResumes } = useResumes()
  const [step, setStep] = useState(0)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [uploading, setUploading] = useState(false)

  // Initialise from URL presets (Pressure Mode, Interview Twin challenge, retry question).
  useEffect(() => {
    reset(profile?.full_name || 'Candidate')
    useSession.getState().clear()
    const mode = params.get('mode')
    const level = Number(params.get('level') || 0)
    const ids = params.get('ids')?.split(',').filter(Boolean) ?? []
    const role = params.get('role')
    const patch: Partial<typeof config> = { candidate_name: profile?.full_name || 'Candidate' }
    if (profile?.target_role && (ROLES as readonly string[]).includes(profile.target_role)) patch.role = profile.target_role
    if (role && (ROLES as readonly string[]).includes(role)) patch.role = role
    if (mode) patch.mode = mode
    if (mode === 'pressure') { patch.pressure_level = level || 1; patch.personality = 'pressure'; patch.difficulty = 'adaptive' }
    if (ids.length) { patch.question_ids = ids; patch.mode = patch.mode ?? 'custom' }
    const jd = mode === 'jd' ? sessionStorage.getItem(JD_PREFILL_KEY) : null
    if (jd) { patch.jd_context = jd; sessionStorage.removeItem(JD_PREFILL_KEY) }
    setConfig(patch)
    const resumeId = params.get('resume')
    if (resumeId) {
      void repo().listResumes().then((rs) => {
        const r = rs.find((x) => x.id === resumeId)
        if (r) { setConfig({ resume_context: resumeToContext(r.data) }); setResumeLabel(r.file_name) }
      })
    }
    if (mode || ids.length) setStep(params.get('skip') === '1' ? 3 : (mode === 'resume' || mode === 'jd') && (resumeId || jd) ? 2 : 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => { void loadVoices().then(setVoices) }, [])
  useEffect(() => () => cancelSpeech(), [])

  const atLimit = SUPABASE_ENABLED && guest && interviews.length >= GUEST_INTERVIEW_LIMIT
  const langVoices = useMemo(() => voices.filter((v) => v.lang.toLowerCase().startsWith(config.language.slice(0, 2).toLowerCase())), [voices, config.language])

  const modeDef = MODES.find((m) => m.id === config.mode)
  const contextMissing =
    (config.mode === 'resume' || config.mode === 'project') && !config.resume_context ? 'Select or upload a resume to continue.' :
    config.mode === 'jd' && (config.jd_context ?? '').trim().length < 80 ? 'Paste a job description (at least a few lines).' :
    config.mode === 'company' && !config.company ? 'Choose a company style.' :
    config.mode === 'custom' && config.topics.length === 0 && config.question_ids.length === 0 ? 'Pick at least one topic.' : null

  const canNext = step !== 2 || !contextMissing
  const next = () => { if (canNext) setStep((s) => Math.min(STEPS.length - 1, s + 1)) }
  const back = () => setStep((s) => Math.max(0, s - 1))

  const upload = async (f: File) => {
    if (f.size > 5 * 1024 * 1024) return toast.error('File is larger than 5 MB.')
    setUploading(true)
    try {
      const r = await api.parseResume(f)
      const stored = { id: uid(), file_name: f.name, created_at: new Date().toISOString(), data: r.data }
      await repo().saveResume(stored, f)
      setConfig({ resume_context: resumeToContext(r.data) })
      setResumeLabel(f.name)
      void refetchResumes()
      toast.success(r.demo ? 'Resume parsed (heuristic extraction: review it in Resume Manager).' : 'Resume analysed.')
    } catch (e) { toast.error((e as Error).message) }
    setUploading(false)
  }

  const previewVoice = () => {
    void speak(`Hi ${config.candidate_name.split(' ')[0]}, I'm NOVA. This is how I'll sound in your interview.`, { voiceURI: prefs.voiceURI, rate: prefs.rate, lang: config.language })
  }

  const toggleTopic = (t: string) => setConfig({ topics: config.topics.includes(t) ? config.topics.filter((x) => x !== t) : [...config.topics, t] })

  if (atLimit) {
    return (
      <Page className="max-w-2xl">
        <Card className="p-8 text-center">
          <h1 className="text-xl font-semibold">You’ve used your {GUEST_INTERVIEW_LIMIT} guest interviews</h1>
          <p className="mt-2 text-sm text-fg-2">Create a free account to keep practising, save your history across devices and unlock Interview Twin.</p>
          <div className="mt-6 flex justify-center gap-2"><Button asChild><Link to="/signup">Create free account</Link></Button><Button asChild variant="secondary"><Link to="/app/history">View my reports</Link></Button></div>
        </Card>
      </Page>
    )
  }

  return (
    <Page className="max-w-5xl">
      <div className="mb-6">
        <div className="mb-2 flex items-center justify-between text-xs text-fg-3"><span>Step {step + 1} of {STEPS.length}</span><span>{STEPS[step]}</span></div>
        <div className="flex gap-1.5" role="progressbar" aria-valuenow={step + 1} aria-valuemin={1} aria-valuemax={STEPS.length}>
          {STEPS.map((s, i) => <button key={s} aria-label={`Go to ${s}`} onClick={() => i < step && setStep(i)} className={cn('h-1.5 flex-1 rounded-full transition', i <= step ? 'bg-primary' : 'bg-card-2', i < step && 'cursor-pointer')} />)}
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.div key={step} initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.22 }}>
          {step === 0 && (
            <Section title="Which role are you preparing for?" desc="NOVA tailors topics and depth to the role.">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {ROLES.map((r) => (
                  <Choice key={r} active={config.role === r} onClick={() => setConfig({ role: r })}>
                    <div className="mb-3 grid size-9 place-items-center rounded-xl border border-line bg-card-2 text-primary [&_svg]:size-4">{ROLE_ICONS[r]}</div>
                    <div className="font-medium">{r}</div>
                    <div className="mt-1 text-xs text-fg-3">{ROLE_CATEGORIES[r].slice(0, 3).join(' · ')}</div>
                  </Choice>
                ))}
              </div>
            </Section>
          )}

          {step === 1 && (
            <Section title="What’s your experience level?" desc="Sets expectations for depth and real-world examples.">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {EXPERIENCE.map((x) => <Choice key={x} active={config.experience === x} onClick={() => setConfig({ experience: x })}><GraduationCap className="mb-3 size-5 text-primary" /><div className="font-medium">{x}</div></Choice>)}
              </div>
            </Section>
          )}

          {step === 2 && (
            <Section title="Choose an interview type" desc={config.question_ids.length ? `${config.question_ids.length} specific questions preselected (Interview Twin / retry).` : 'Each mode uses a different question mix and rubric.'}>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {MODES.map((m) => (
                  <Choice key={m.id} active={config.mode === m.id} onClick={() => setConfig({ mode: m.id, pressure_level: m.id === 'pressure' ? Math.max(1, config.pressure_level) : 0, personality: m.id === 'pressure' ? 'pressure' : config.personality === 'pressure' ? 'professional' : config.personality })}>
                    <div className="flex items-center gap-2 font-medium">{m.id === 'pressure' && <Flame className="size-4 text-danger" />}{m.label}</div>
                    <div className="mt-1 text-xs text-fg-3">{m.desc}</div>
                  </Choice>
                ))}
              </div>
              <div className="mt-5 space-y-4">
                {(config.mode === 'resume' || config.mode === 'project') && (
                  <Card className="p-5">
                    <div className="mb-3 flex items-center gap-2 font-medium"><FileText className="size-4 text-primary" />Resume</div>
                    {resumes.length > 0 && (
                      <div className="mb-3 flex flex-wrap gap-2">
                        {resumes.map((r) => <Button key={r.id} size="sm" variant={resumeLabel === r.file_name ? 'primary' : 'secondary'} onClick={() => { setConfig({ resume_context: resumeToContext(r.data) }); setResumeLabel(r.file_name) }}>{r.file_name}</Button>)}
                      </div>
                    )}
                    <label className={cn('flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-line-strong p-5 text-sm text-fg-2 transition hover:bg-card-2', uploading && 'pointer-events-none opacity-60')}>
                      <Upload className="size-4" />{uploading ? 'Analysing…' : 'Upload PDF or DOCX (max 5 MB)'}
                      <input type="file" accept=".pdf,.docx" className="sr-only" onChange={(e) => e.target.files?.[0] && void upload(e.target.files[0])} />
                    </label>
                    {resumeLabel && config.resume_context && <p className="mt-2 text-xs text-success">Using {resumeLabel}. NOVA will only ask about what’s in it.</p>}
                  </Card>
                )}
                {config.mode === 'jd' && (
                  <Card className="p-5"><Label htmlFor="jd">Job description</Label><Textarea id="jd" rows={7} value={config.jd_context ?? ''} onChange={(e) => setConfig({ jd_context: e.target.value.slice(0, 8000) })} placeholder="Paste the full job description…" /><p className="mt-1 text-xs text-fg-3">Not saved after this session. {(config.jd_context ?? '').length}/8000</p></Card>
                )}
                {config.mode === 'company' && (
                  <Card className="p-5">
                    <Label htmlFor="co">Company style</Label>
                    <NativeSelect id="co" value={config.company ?? ''} onChange={(v) => setConfig({ company: v || null, topics: COMPANY_FOCUS[v] ?? [] })} options={[{ value: '', label: 'Select a company…' }, ...COMPANIES.map((c) => ({ value: c, label: c }))]} />
                    {config.company && <p className="mt-2 text-xs text-fg-3">Focus areas: {COMPANY_FOCUS[config.company]?.join(', ')}.</p>}
                    <p className="mt-2 rounded-lg bg-warning/10 px-3 py-2 text-xs text-warning">Unofficial simulation inspired by publicly known interview styles. Not affiliated with or endorsed by the company, and not real past questions.</p>
                  </Card>
                )}
                {(config.mode === 'custom' || config.mode === 'technical' || config.mode === 'complete') && config.question_ids.length === 0 && (
                  <Card className="p-5">
                    <div className="mb-2 text-sm font-medium">Topics {config.mode !== 'custom' && <span className="font-normal text-fg-3">(optional: defaults to the role’s core topics)</span>}</div>
                    <div className="flex flex-wrap gap-2">
                      {CATEGORIES.map((c) => <button key={c} onClick={() => toggleTopic(c)} className={cn('rounded-full border px-3 py-1.5 text-sm transition', config.topics.includes(c) ? 'border-primary/50 bg-primary-soft text-primary' : 'border-line hover:bg-card-2')}>{c}</button>)}
                    </div>
                  </Card>
                )}
                {contextMissing && <p className="text-sm text-warning">{contextMissing}</p>}
              </div>
            </Section>
          )}

          {step === 3 && (
            <Section title="Difficulty & duration" desc="Adaptive raises difficulty after strong answers and eases off after weak ones.">
              {config.mode === 'pressure' ? (
                <div className="mb-6 grid gap-3 md:grid-cols-3">
                  {PRESSURE_LEVELS.map((p) => (
                    <Choice key={p.level} active={config.pressure_level === p.level} onClick={() => setConfig({ pressure_level: p.level })}>
                      <div className="flex items-baseline justify-between"><span className="font-medium">Level {p.level} · {p.name}</span><span className="font-display text-xl font-semibold">{p.seconds}s</span></div>
                      <div className="mt-1 text-xs text-fg-3">{p.desc}</div>
                    </Choice>
                  ))}
                </div>
              ) : (
                <div className="mb-6 grid gap-3 sm:grid-cols-5">
                  {(['beginner', 'intermediate', 'advanced', 'expert', 'adaptive'] as Difficulty[]).map((d) => <Choice key={d} active={config.difficulty === d} onClick={() => setConfig({ difficulty: d })}><div className="font-medium capitalize">{d}</div>{d === 'adaptive' && <div className="mt-1 text-xs text-fg-3">Recommended</div>}</Choice>)}
                </div>
              )}
              <div className="mb-2 text-sm font-medium">Duration</div>
              <div className="grid grid-cols-5 gap-3">
                {DURATIONS.map((d) => <Choice key={d} active={config.duration_min === d} onClick={() => setConfig({ duration_min: d })} className="text-center"><div className="font-display text-2xl font-semibold">{d}</div><div className="text-xs text-fg-3">minutes</div></Choice>)}
              </div>
              {config.mode === 'pressure' && (
                <Card className="mt-6 p-5">
                  <LabeledSlider label={`Extra answer time (accessibility): +${prefs.extraTimePct}%`} value={prefs.extraTimePct} onValueChange={(v) => setPrefs({ extraTimePct: v })} min={0} max={100} step={25} />
                  <p className="mt-2 text-xs text-fg-3">Extends every answer timer. You can also pause, lower the level or exit at any time.</p>
                </Card>
              )}
            </Section>
          )}

          {step === 4 && (
            <Section title="How do you want to interact?" desc="You can switch to text at any point during the interview.">
              <div className="grid gap-3 md:grid-cols-3">
                {([['camera', 'Camera + Voice', 'Most realistic. Local camera checks for framing and lighting.', <Camera key="c" />], ['voice', 'Voice only', 'Speak your answers; camera stays off.', <Mic key="m" />], ['text', 'Text only', 'Type your answers. Works in every browser.', <Keyboard key="k" />]] as [Interaction, string, string, ReactNode][]).map(([id, label, desc, icon]) => (
                  <Choice key={id} active={prefs.interaction === id} onClick={() => { setPrefs({ interaction: id }); setSession({ checked: false }) }}>
                    <div className="mb-3 grid size-10 place-items-center rounded-xl border border-line bg-card-2 text-primary [&_svg]:size-5">{icon}</div>
                    <div className="font-medium">{label}</div><div className="mt-1 text-xs text-fg-3">{desc}</div>
                  </Choice>
                ))}
              </div>
              {prefs.interaction !== 'text' && (
                <Card className="mt-5 grid gap-5 p-5 md:grid-cols-2">
                  <LabeledSlider label={`Silence before “ready to submit?” prompt: ${(prefs.silenceMs / 1000).toFixed(1)}s`} value={prefs.silenceMs} onValueChange={(v) => setPrefs({ silenceMs: v })} min={1500} max={6000} step={250} />
                  <label className="flex items-center justify-between gap-3 text-sm"><span>Auto-submit after silence<span className="block text-xs text-fg-3">Off: you confirm each answer (recommended)</span></span>
                    <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={prefs.autoSubmit} onChange={(e) => setPrefs({ autoSubmit: e.target.checked })} /></label>
                </Card>
              )}
            </Section>
          )}

          {step === 5 && (
            <Section title="Customise NOVA" desc="Personality changes tone and follow-up style, never the scoring rubric.">
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                {PERSONALITIES.map((p) => <Choice key={p.id} active={config.personality === p.id} onClick={() => setConfig({ personality: p.id as Personality })}><div className="font-medium">{p.label}</div><div className="mt-1 text-xs text-fg-3">{p.desc}</div></Choice>)}
              </div>
              <Card className="mt-5 grid gap-5 p-5 md:grid-cols-3">
                <div><Label htmlFor="lang">Language & accent</Label><NativeSelect id="lang" value={config.language} onChange={(v) => setConfig({ language: v })} options={LANGS} /></div>
                <div><Label htmlFor="voice">Voice</Label><NativeSelect id="voice" value={prefs.voiceURI ?? ''} onChange={(v) => setPrefs({ voiceURI: v || undefined })} options={[{ value: '', label: 'Best available' }, ...langVoices.map((v) => ({ value: v.voiceURI, label: v.name }))]} /></div>
                <div><LabeledSlider label={`Speaking speed: ${prefs.rate.toFixed(2)}×`} value={prefs.rate} onValueChange={(v) => setPrefs({ rate: v })} min={0.75} max={1.35} step={0.05} /></div>
              </Card>
              <div className="mt-3"><Button variant="secondary" size="sm" onClick={previewVoice}><Mic />Preview voice</Button></div>
              <Card className="mt-6 p-5">
                <div className="mb-3 text-sm font-medium">Summary</div>
                <div className="flex flex-wrap gap-2 text-sm">
                  {[config.role, config.experience, modeDef?.label, config.company, config.mode === 'pressure' ? `Pressure L${config.pressure_level}` : config.difficulty, `${config.duration_min} min`, prefs.interaction, PERSONALITIES.find((p) => p.id === config.personality)?.label].filter(Boolean).map((x) => <Badge key={x as string} className="capitalize">{x}</Badge>)}
                </div>
              </Card>
            </Section>
          )}

          {step === 6 && (
            <Section title="System check" desc="Takes about 15 seconds. Everything is analysed on your device.">
              {prefs.interaction !== 'text' && !consent
                ? <ConsentCard interaction={prefs.interaction} onAccept={() => setSession({ consent: true })} />
                : <SystemCheck interaction={prefs.interaction} onSwitchMode={(m) => setPrefs({ interaction: m })} onReady={() => nav('/briefing')} />}
            </Section>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="mt-8 flex items-center justify-between border-t border-line pt-5">
        <Button variant="ghost" onClick={back} disabled={step === 0}><ArrowLeft />Back</Button>
        {step < STEPS.length - 1 && <Button onClick={next} disabled={!canNext}>Continue<ArrowRight /></Button>}
        {step === STEPS.length - 1 && <span className="flex items-center gap-1.5 text-xs text-fg-3"><Code2 className="size-3.5" />Next: NOVA’s briefing</span>}
      </div>
    </Page>
  )
}

function Section({ title, desc, children }: { title: string; desc?: string; children: ReactNode }) {
  return (
    <div>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      {desc && <p className="mt-1.5 text-sm text-fg-2">{desc}</p>}
      <div className="mt-6">{children}</div>
    </div>
  )
}
