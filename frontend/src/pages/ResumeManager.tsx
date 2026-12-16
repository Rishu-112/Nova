import { useQueryClient } from '@tanstack/react-query'
import { Briefcase, CheckCircle2, FileSearch, FileText, Loader2, Mic, Pencil, Save, Trash2, Upload, X, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Badge, Card, CardHeader, EmptyState, Tabs, TabsContent, TabsList, TabsTrigger, Textarea } from '@/components/ui/primitives'
import { useResumes } from '@/hooks/useData'
import { api } from '@/lib/api'
import { JD_PREFILL_KEY } from '@/lib/config'
import { repo } from '@/lib/repo'
import type { ResumeData, StoredResume } from '@/lib/types'
import { cn, fmtDate, uid } from '@/lib/utils'
import { useAuth } from '@/store/auth'

type JD = Awaited<ReturnType<typeof api.jd>>

const FIELDS: { key: keyof Omit<ResumeData, 'name'>; label: string }[] = [
  { key: 'skills', label: 'Skills' }, { key: 'technologies', label: 'Technologies' }, { key: 'projects', label: 'Projects' },
  { key: 'experience', label: 'Experience' }, { key: 'internships', label: 'Internships' }, { key: 'education', label: 'Education' },
  { key: 'certifications', label: 'Certifications' }, { key: 'suggested_questions', label: 'Questions NOVA may ask' },
]

export default function ResumeManager() {
  const qc = useQueryClient()
  const nav = useNavigate()
  const profile = useAuth((s) => s.profile)
  const { data: resumes = [], isLoading } = useResumes()
  const [activeId, setActiveId] = useState<string | null>(null)
  const [uploading, setUploading] = useState(false)
  const [drag, setDrag] = useState(false)
  const [edit, setEdit] = useState<ResumeData | null>(null)
  const [toDelete, setToDelete] = useState<string | null>(null)
  const [jdText, setJdText] = useState('')
  const [jd, setJd] = useState<JD | null>(null)
  const [jdBusy, setJdBusy] = useState(false)

  const active = resumes.find((r) => r.id === activeId) ?? resumes[0] ?? null
  useEffect(() => { setEdit(null) }, [active?.id])

  const refresh = () => qc.invalidateQueries({ queryKey: ['resumes'] })

  const upload = async (f: File) => {
    if (!/\.(pdf|docx)$/i.test(f.name)) return toast.error('Upload a PDF or DOCX file.')
    if (f.size > 5 * 1024 * 1024) return toast.error('File is larger than 5 MB.')
    setUploading(true)
    try {
      const r = await api.parseResume(f)
      const stored: StoredResume = { id: uid(), file_name: f.name, created_at: new Date().toISOString(), data: r.data }
      await repo().saveResume(stored, f)
      await refresh()
      setActiveId(stored.id)
      toast.success(r.demo ? 'Parsed with heuristic extraction. Review and correct the fields below.' : 'Resume analysed.')
    } catch (e) { toast.error((e as Error).message) }
    setUploading(false)
  }

  const saveEdit = async () => {
    if (!active || !edit) return
    try { await repo().saveResume({ ...active, data: edit }); await refresh(); setEdit(null); toast.success('Resume details saved.') } catch (e) { toast.error((e as Error).message) }
  }

  const remove = async () => {
    if (!toDelete) return
    try { await repo().deleteResume(toDelete); await refresh(); if (activeId === toDelete) setActiveId(null); toast.success('Resume deleted.') } catch (e) { toast.error((e as Error).message) }
    setToDelete(null)
  }

  const analyzeJd = async () => {
    setJdBusy(true); setJd(null)
    try {
      const skills = [...new Set([...(active?.data.skills ?? []), ...(active?.data.technologies ?? []), ...(profile?.skills ?? [])])]
      setJd(await api.jd(jdText, skills, profile?.target_role))
    } catch (e) { toast.error((e as Error).message) }
    setJdBusy(false)
  }

  const interviewFromJd = () => { sessionStorage.setItem(JD_PREFILL_KEY, jdText.slice(0, 8000)); nav('/app/new?mode=jd') }

  return (
    <Page>
      <PageHeader title="Resume manager" description="Upload your resume so NOVA can ask about your real projects, and check how well you match a job description." />

      <Tabs defaultValue="resumes">
        <TabsList><TabsTrigger value="resumes">Resumes ({resumes.length})</TabsTrigger><TabsTrigger value="jd">Job description match</TabsTrigger></TabsList>

        <TabsContent value="resumes" className="mt-5">
          <div className="grid gap-5 lg:grid-cols-[320px_1fr]">
            <div className="space-y-4">
              <label onDragOver={(e) => { e.preventDefault(); setDrag(true) }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files[0]; if (f) void upload(f) }}
                className={cn('flex cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed p-8 text-center transition', drag ? 'border-primary bg-primary-soft' : 'border-line-strong hover:bg-card-2', uploading && 'pointer-events-none opacity-60')}>
                {uploading ? <Loader2 className="size-6 animate-spin text-primary" /> : <Upload className="size-6 text-primary" />}
                <div className="mt-3 text-sm font-medium">{uploading ? 'Analysing your resume…' : 'Drop a resume or click to upload'}</div>
                <div className="mt-1 text-xs text-fg-3">PDF or DOCX, up to 5 MB</div>
                <input type="file" accept=".pdf,.docx" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f) }} />
              </label>
              {resumes.map((r) => (
                <div key={r.id} className={cn('group flex items-center gap-3 rounded-xl border px-3 py-2.5 transition', active?.id === r.id ? 'border-primary/40 bg-primary-soft' : 'border-line bg-card hover:bg-card-2')}>
                  <FileText className="size-4 shrink-0 text-fg-3" />
                  <button className="min-w-0 flex-1 text-left" onClick={() => setActiveId(r.id)}><div className="truncate text-sm font-medium">{r.file_name}</div><div className="text-xs text-fg-3">{fmtDate(r.created_at)}</div></button>
                  <Button size="icon-sm" variant="ghost" onClick={() => setToDelete(r.id)} aria-label={`Delete ${r.file_name}`}><Trash2 /></Button>
                </div>
              ))}
              <p className="text-xs text-fg-3">{useAuth.getState().guest ? 'Guest resumes are stored only in this browser (parsed text, not the file).' : 'Files are stored privately in your account.'}</p>
            </div>

            {isLoading ? null : !active ? (
              <EmptyState icon={<FileText />} title="No resume yet" description="Upload a resume to unlock Resume-based and Project-based interviews. NOVA only asks about what’s actually in it." />
            ) : (
              <Card>
                <CardHeader title={edit ? 'Edit details' : active.data.name || active.file_name} subtitle={edit ? 'One item per line.' : 'Extracted details: correct anything that looks off.'} icon={<FileText />}
                  action={edit
                    ? <div className="flex gap-2"><Button size="sm" variant="ghost" onClick={() => setEdit(null)}>Cancel</Button><Button size="sm" onClick={saveEdit}><Save />Save</Button></div>
                    : <div className="flex gap-2"><Button size="sm" variant="secondary" onClick={() => setEdit(structuredClone(active.data))}><Pencil />Edit</Button><Button size="sm" asChild><Link to={`/app/new?mode=resume&resume=${active.id}`}><Mic />Interview me</Link></Button></div>} />
                <div className="grid gap-5 p-5 md:grid-cols-2">
                  {FIELDS.map((f) => (
                    <div key={f.key} className={cn(f.key === 'suggested_questions' && 'md:col-span-2')}>
                      <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-fg-3">{f.label}</div>
                      {edit ? (
                        <Textarea rows={Math.min(8, Math.max(3, edit[f.key].length + 1))} value={edit[f.key].join('\n')} onChange={(e) => setEdit({ ...edit, [f.key]: e.target.value.split('\n').map((s) => s.trimStart()).filter((s, i, a) => s || i === a.length - 1) })} aria-label={f.label} />
                      ) : active.data[f.key].length === 0 ? <p className="text-sm text-fg-3">None found</p>
                        : f.key === 'skills' || f.key === 'technologies' ? <div className="flex flex-wrap gap-1.5">{active.data[f.key].map((s) => <Badge key={s}>{s}</Badge>)}</div>
                        : <ul className="space-y-1 text-sm text-fg-2">{active.data[f.key].map((s, i) => <li key={i}>· {s}</li>)}</ul>}
                    </div>
                  ))}
                </div>
              </Card>
            )}
          </div>
        </TabsContent>

        <TabsContent value="jd" className="mt-5">
          <div className="grid gap-5 lg:grid-cols-2">
            <Card className="p-5">
              <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><Briefcase className="size-4 text-primary" />Paste a job description</div>
              <Textarea rows={14} value={jdText} onChange={(e) => setJdText(e.target.value.slice(0, 8000))} placeholder="Paste the full job description…" aria-label="Job description" />
              <div className="mt-1 flex justify-between text-xs text-fg-3"><span>Compared against {active ? active.file_name : 'your profile skills'}. Not saved.</span><span>{jdText.length}/8000</span></div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={analyzeJd} loading={jdBusy} disabled={jdText.trim().length < 80}><FileSearch />Analyse match</Button>
                <Button variant="secondary" onClick={interviewFromJd} disabled={jdText.trim().length < 80}><Mic />Interview from this JD</Button>
              </div>
            </Card>
            {!jd ? (
              <EmptyState icon={<FileSearch />} title="See how you match" description="Get required skills, the ones you’re missing, topic priorities and likely interview questions." />
            ) : (
              <Card className="p-5">
                <div className="flex items-center gap-2"><h3 className="text-lg font-semibold">{jd.title || 'Role analysis'}</h3>{jd.demo && <Badge tone="cyan">Heuristic</Badge>}</div>
                {jd.required_skills.length > 0 && (
                  <div className="mt-4">
                    <div className="mb-1.5 text-xs font-semibold text-fg-3">Required skills · {jd.required_skills.length - jd.missing_skills.filter((m) => jd.required_skills.includes(m)).length}/{jd.required_skills.length} matched</div>
                    <div className="flex flex-wrap gap-1.5">{jd.required_skills.map((s) => { const miss = jd.missing_skills.includes(s); return <span key={s} className={cn('flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs', miss ? 'bg-danger/10 text-danger' : 'bg-success/10 text-success')}>{miss ? <XCircle className="size-3" /> : <CheckCircle2 className="size-3" />}{s}</span> })}</div>
                  </div>
                )}
                {jd.missing_skills.filter((m) => !jd.required_skills.includes(m)).length > 0 && <div className="mt-4"><div className="mb-1.5 text-xs font-semibold text-warning">Other gaps</div><div className="flex flex-wrap gap-1.5">{jd.missing_skills.filter((m) => !jd.required_skills.includes(m)).map((s) => <Badge key={s} tone="warning">{s}</Badge>)}</div></div>}
                {jd.nice_to_have.length > 0 && <div className="mt-4"><div className="mb-1.5 text-xs font-semibold text-fg-3">Nice to have</div><div className="flex flex-wrap gap-1.5">{jd.nice_to_have.map((s) => <Badge key={s}>{s}</Badge>)}</div></div>}
                {jd.topic_priorities.length > 0 && <div className="mt-4"><div className="mb-1.5 text-xs font-semibold text-fg-3">Prepare in this order</div><ol className="list-inside list-decimal space-y-0.5 text-sm text-fg-2">{jd.topic_priorities.map((t) => <li key={t}>{t}</li>)}</ol></div>}
                {jd.questions.length > 0 && <div className="mt-4"><div className="mb-1.5 text-xs font-semibold text-fg-3">Likely questions</div><ul className="space-y-1 text-sm text-fg-2">{jd.questions.map((q) => <li key={q}>· {q}</li>)}</ul></div>}
                {jd.recommendations.length > 0 && <div className="mt-4 rounded-xl bg-primary-soft p-3"><div className="mb-1 text-xs font-semibold text-primary">Recommendations</div><ul className="space-y-1 text-sm">{jd.recommendations.map((q) => <li key={q}>· {q}</li>)}</ul></div>}
              </Card>
            )}
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!toDelete} onOpenChange={(v) => !v && setToDelete(null)} title="Delete this resume?" description="The parsed details and the stored file will be removed."
        footer={<><Button variant="ghost" onClick={() => setToDelete(null)}><X />Cancel</Button><Button variant="danger" onClick={remove}>Delete</Button></>} />
    </Page>
  )
}
