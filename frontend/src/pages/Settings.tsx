import { useQueryClient } from '@tanstack/react-query'
import { Download, KeyRound, LogOut, Mic, Moon, Palette, Save, ShieldAlert, Sun, User, Volume2, X } from 'lucide-react'
import { useEffect, useState, type KeyboardEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Card, CardHeader, Input, Label, NativeSelect, LabeledSlider, Segmented, Switch, Textarea } from '@/components/ui/primitives'
import { EXPERIENCE, ROLES, SUPABASE_ENABLED } from '@/lib/config'
import { repo } from '@/lib/repo'
import { loadVoices, speak } from '@/lib/speech'
import type { Interaction, Profile } from '@/lib/types'
import { useAuth } from '@/store/auth'
import { useSetup } from '@/store/interview'
import { useUI } from '@/store/ui'

export default function Settings() {
  const nav = useNavigate()
  const qc = useQueryClient()
  const { profile, user, guest, saveProfile, updatePassword, signOut, deleteAccount } = useAuth()
  const { prefs, setPrefs, config, setConfig } = useSetup()
  const { theme, setTheme, reduceEffects, setReduceEffects } = useUI()
  const [form, setForm] = useState<Profile | null>(profile)
  const [skill, setSkill] = useState('')
  const [saving, setSaving] = useState(false)
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([])
  const [pw, setPw] = useState('')
  const [pwBusy, setPwBusy] = useState(false)
  const [delOpen, setDelOpen] = useState(false)
  const [delText, setDelText] = useState('')
  const [delBusy, setDelBusy] = useState(false)

  useEffect(() => { setForm(profile) }, [profile])
  useEffect(() => { void loadVoices().then(setVoices) }, [])

  if (!form) return null
  const set = (p: Partial<Profile>) => setForm({ ...form, ...p })
  const dirty = JSON.stringify(form) !== JSON.stringify(profile)

  const addSkill = (e?: KeyboardEvent) => {
    if (e && e.key !== 'Enter' && e.key !== ',') return
    e?.preventDefault()
    const s = skill.trim().replace(/,$/, '')
    if (s && !form.skills.includes(s) && form.skills.length < 40) set({ skills: [...form.skills, s] })
    setSkill('')
  }

  const save = async () => {
    setSaving(true)
    try {
      await saveProfile(form)
      if (form.full_name) setConfig({ candidate_name: form.full_name })
      toast.success('Profile saved.')
    } catch (e) { toast.error((e as Error).message) }
    setSaving(false)
  }

  const exportData = async () => {
    const r = repo()
    const [interviews, resumes, plans, bookmarks, achievements, practice, settings] = await Promise.all([
      r.listInterviews(), r.listResumes(), r.listPlans(), r.getBookmarks(), r.getAchievements(), r.getPracticeLogs(), r.getSettings(),
    ])
    const blob = new Blob([JSON.stringify({ exported_at: new Date().toISOString(), profile, interviews, resumes, plans, bookmarks, achievements, practice, settings }, null, 2)], { type: 'application/json' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `interviewx-export-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const changePw = async () => {
    if (pw.length < 8) return toast.error('Password must be at least 8 characters.')
    setPwBusy(true)
    try { await updatePassword(pw); setPw(''); toast.success('Password updated.') } catch (e) { toast.error((e as Error).message) }
    setPwBusy(false)
  }

  const destroy = async () => {
    setDelBusy(true)
    try {
      await deleteAccount()
      qc.clear()
      toast.success(guest ? 'All guest data deleted from this browser.' : 'Your account and data were deleted.')
      nav('/', { replace: true })
    } catch (e) { toast.error((e as Error).message); setDelBusy(false) }
  }

  const langVoices = voices.filter((v) => v.lang.toLowerCase().startsWith(config.language.slice(0, 2).toLowerCase()))

  return (
    <Page className="max-w-4xl">
      <PageHeader title="Settings" description="Your profile, interview defaults and data." />

      <div className="space-y-6">
        <Card>
          <CardHeader title="Profile" subtitle="Used to tailor interviews and your readiness score." icon={<User />} action={guest ? <Badge tone="cyan">Guest · this device</Badge> : <Badge>{user?.email}</Badge>} />
          <div className="grid gap-4 p-5 md:grid-cols-2">
            <div><Label htmlFor="fn">Full name</Label><Input id="fn" value={form.full_name} onChange={(e) => set({ full_name: e.target.value })} /></div>
            <div><Label htmlFor="org">College or company</Label><Input id="org" value={form.organization ?? ''} onChange={(e) => set({ organization: e.target.value })} /></div>
            <div><Label htmlFor="role">Target role</Label><NativeSelect id="role" value={form.target_role ?? ''} onChange={(v) => set({ target_role: v })} options={[{ value: '', label: 'Not set' }, ...ROLES.map((r) => ({ value: r, label: r }))]} /></div>
            <div><Label htmlFor="exp">Experience</Label><NativeSelect id="exp" value={form.experience_level ?? ''} onChange={(v) => set({ experience_level: v })} options={[{ value: '', label: 'Not set' }, ...EXPERIENCE.map((r) => ({ value: r, label: r }))]} /></div>
            <div><Label htmlFor="deg">Degree</Label><Input id="deg" value={form.degree ?? ''} onChange={(e) => set({ degree: e.target.value })} placeholder="e.g. B.Tech Computer Science" /></div>
            <div><Label htmlFor="gy">Graduation year</Label><Input id="gy" type="number" min={1980} max={2040} value={form.graduation_year ?? ''} onChange={(e) => set({ graduation_year: e.target.value ? Number(e.target.value) : null })} /></div>
            <div className="md:col-span-2">
              <Label htmlFor="sk" hint="Enter to add">Skills</Label>
              <div className="flex flex-wrap gap-1.5 rounded-xl border border-line bg-card-2 p-2">
                {form.skills.map((s) => <span key={s} className="flex items-center gap-1 rounded-lg bg-card px-2 py-1 text-xs">{s}<button onClick={() => set({ skills: form.skills.filter((x) => x !== s) })} aria-label={`Remove ${s}`}><X className="size-3 text-fg-3 hover:text-fg" /></button></span>)}
                <input id="sk" value={skill} onChange={(e) => setSkill(e.target.value)} onKeyDown={addSkill} onBlur={() => addSkill()} placeholder={form.skills.length ? '' : 'Python, SQL, Tableau…'} className="min-w-32 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-fg-3" />
              </div>
            </div>
            <div className="md:col-span-2"><Label htmlFor="goals">Goals</Label><Textarea id="goals" rows={2} value={form.goals ?? ''} onChange={(e) => set({ goals: e.target.value.slice(0, 500) })} placeholder="e.g. Land a data analyst role by March" /></div>
            <div className="md:col-span-2"><LabeledSlider label={`Weekly interview goal: ${form.weekly_goal ?? 3}`} value={form.weekly_goal ?? 3} onValueChange={(v) => set({ weekly_goal: v })} min={1} max={14} /></div>
          </div>
          <div className="flex justify-end border-t border-line px-5 py-3"><Button onClick={save} loading={saving} disabled={!dirty}><Save />Save profile</Button></div>
        </Card>

        <Card>
          <CardHeader title="Interview defaults" subtitle="Applied to new interviews. You can change them in setup too." icon={<Mic />} />
          <div className="space-y-5 p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-sm">Default interaction</span>
              <Segmented<Interaction> value={prefs.interaction} onChange={(v) => setPrefs({ interaction: v })} options={[{ value: 'camera', label: 'Camera + voice' }, { value: 'voice', label: 'Voice' }, { value: 'text', label: 'Text' }]} />
            </div>
            <div className="grid gap-5 md:grid-cols-2">
              <div><Label htmlFor="voice">NOVA’s voice</Label><NativeSelect id="voice" value={prefs.voiceURI ?? ''} onChange={(v) => setPrefs({ voiceURI: v || undefined })} options={[{ value: '', label: 'Best available' }, ...langVoices.map((v) => ({ value: v.voiceURI, label: v.name }))]} /></div>
              <div className="flex items-end"><Button variant="secondary" onClick={() => void speak('Hi, I’m NOVA. Ready when you are.', { voiceURI: prefs.voiceURI, rate: prefs.rate, lang: config.language })}><Volume2 />Preview</Button></div>
              <LabeledSlider label={`Speaking speed: ${prefs.rate.toFixed(2)}×`} value={prefs.rate} onValueChange={(v) => setPrefs({ rate: v })} min={0.75} max={1.35} step={0.05} />
              <LabeledSlider label={`Silence before submit prompt: ${(prefs.silenceMs / 1000).toFixed(1)}s`} value={prefs.silenceMs} onValueChange={(v) => setPrefs({ silenceMs: v })} min={1500} max={6000} step={250} />
            </div>
            <Row label="Auto-submit after silence" desc="Off means you confirm each spoken answer (recommended)."><Switch checked={prefs.autoSubmit} onCheckedChange={(v) => setPrefs({ autoSubmit: v })} label="Auto-submit after silence" /></Row>
            <Row label="Countdown & warning sounds" desc="Quiet tones for the last 5 seconds and environment warnings."><Switch checked={prefs.countdownSounds} onCheckedChange={(v) => setPrefs({ countdownSounds: v })} label="Countdown sounds" /></Row>
            <LabeledSlider label={`Extra answer time in Pressure Mode (accessibility): +${prefs.extraTimePct}%`} value={prefs.extraTimePct} onValueChange={(v) => setPrefs({ extraTimePct: v })} min={0} max={100} step={25} />
          </div>
        </Card>

        <Card>
          <CardHeader title="Appearance" icon={<Palette />} />
          <div className="space-y-4 p-5">
            <Row label="Theme"><Segmented value={theme} onChange={setTheme} options={[{ value: 'dark', label: <span className="flex items-center gap-1.5"><Moon className="size-3.5" />Dark</span> }, { value: 'light', label: <span className="flex items-center gap-1.5"><Sun className="size-3.5" />Light</span> }]} /></Row>
            <Row label="Reduce visual effects" desc="Simplifies animated backgrounds and the 3D orb. Also follows your system’s reduced-motion setting."><Switch checked={reduceEffects} onCheckedChange={setReduceEffects} label="Reduce visual effects" /></Row>
          </div>
        </Card>

        {SUPABASE_ENABLED && user && (
          <Card>
            <CardHeader title="Password" icon={<KeyRound />} />
            <div className="flex flex-col gap-3 p-5 sm:flex-row">
              <Input type="password" autoComplete="new-password" value={pw} onChange={(e) => setPw(e.target.value)} placeholder="New password (min 8 characters)" aria-label="New password" />
              <Button variant="secondary" onClick={changePw} loading={pwBusy} disabled={!pw}>Update password</Button>
            </div>
          </Card>
        )}

        <Card>
          <CardHeader title="Your data" subtitle={guest ? 'Guest data lives only in this browser.' : 'Stored in your account with row-level security.'} icon={<ShieldAlert />} />
          <div className="space-y-4 p-5">
            <Row label="Export everything" desc="Interviews, reports, resumes (parsed), plans and progress as JSON."><Button variant="secondary" onClick={exportData}><Download />Export</Button></Row>
            {guest && SUPABASE_ENABLED && <Row label="Keep your progress" desc="Create a free account to sync across devices. Guest data stays on this device."><Button asChild><Link to="/signup">Create account</Link></Button></Row>}
            <Row label="Sign out"><Button variant="ghost" onClick={async () => { await signOut(); nav('/') }}><LogOut />Sign out</Button></Row>
            <div className="rounded-xl border border-danger/25 bg-danger/5 p-4">
              <Row label={<span className="text-danger">{guest ? 'Delete all guest data' : 'Delete account'}</span>} desc="Permanently removes your interviews, reports, resumes, plans and progress. This can’t be undone.">
                <Button variant="danger" onClick={() => setDelOpen(true)}>Delete</Button>
              </Row>
            </div>
            <p className="text-xs text-fg-3">See the <Link to="/privacy" className="underline">privacy notice</Link> for what InterviewX stores and why.</p>
          </div>
        </Card>
      </div>

      <Dialog open={delOpen} onOpenChange={(v) => { setDelOpen(v); setDelText('') }} title={guest ? 'Delete all guest data?' : 'Delete your account?'}
        description="Everything will be permanently deleted. Type DELETE to confirm."
        footer={<><Button variant="ghost" onClick={() => setDelOpen(false)}>Cancel</Button><Button variant="danger" onClick={destroy} disabled={delText !== 'DELETE'} loading={delBusy}>Delete permanently</Button></>}>
        <Input value={delText} onChange={(e) => setDelText(e.target.value)} placeholder="DELETE" aria-label="Type DELETE to confirm" />
      </Dialog>
    </Page>
  )
}

function Row({ label, desc, children }: { label: React.ReactNode; desc?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <div><div className="text-sm font-medium">{label}</div>{desc && <div className="text-xs text-fg-3">{desc}</div>}</div>
      <div className="shrink-0">{children}</div>
    </div>
  )
}
