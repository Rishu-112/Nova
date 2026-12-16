import { useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, CalendarPlus, Copy, Download, FileQuestion, Link2, Link2Off, PlayCircle, RotateCcw, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Page } from '@/components/layout/AppShell'
import { ReportView } from '@/components/report/ReportView'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, Skeleton } from '@/components/ui/primitives'
import { useBookmarks, useDeleteInterview, useInterview, useInterviews } from '@/hooks/useData'
import { bestComparable } from '@/lib/analytics'
import { SITE_URL } from '@/lib/config'
import { exportReportPdf } from '@/lib/pdf'
import { repo } from '@/lib/repo'
import type { InterviewRecord } from '@/lib/types'
import { uid } from '@/lib/utils'

export default function Report() {
  const { id } = useParams()
  const loc = useLocation()
  const nav = useNavigate()
  const qc = useQueryClient()
  const { data, isLoading } = useInterview(id)
  const { data: all = [] } = useInterviews()
  const { bookmarks, toggle } = useBookmarks()
  const del = useDeleteInterview()
  const [shareOpen, setShareOpen] = useState(false)
  // undefined = use the stored token; null = revoked in this session
  const [token, setToken] = useState<string | null | undefined>(undefined)
  const [busy, setBusy] = useState<string | null>(null)
  const [confirmDel, setConfirmDel] = useState(false)

  // Fall back to the record passed from the interview room if saving failed.
  const record: InterviewRecord | null = data ?? (loc.state as { record?: InterviewRecord } | null)?.record ?? null
  const previous = useMemo(() => (record ? bestComparable(all, record) : null), [all, record])
  const weakIds = useMemo(() => record ? [...new Set(record.history.filter((t) => (t.skipped || (t.score ?? 0) < 6) && t.kind !== 'coding' && !t.question_id.startsWith('gen-')).map((t) => t.question_id.replace(/-f\d+$/, '')))] : [], [record])

  if (isLoading && !record) {
    return <Page><Skeleton className="mb-4 h-8 w-64" /><Skeleton className="h-56 w-full rounded-2xl" /><Skeleton className="mt-6 h-40 w-full rounded-2xl" /></Page>
  }
  if (!record) {
    return <Page><EmptyState icon={<FileQuestion />} title="Report not found" description="It may have been deleted, or it belongs to a different account." action={<Button asChild><Link to="/app/history">Interview history</Link></Button>} /></Page>
  }

  const shareUrl = (t: string) => `${SITE_URL}/share/${t}`
  const currentToken = token === undefined ? record.shared_token ?? null : token

  const share = async () => {
    setBusy('share')
    try {
      const t = await repo().shareReport(record.id)
      setToken(t)
      setShareOpen(true)
      void qc.invalidateQueries({ queryKey: ['interview'] })
    } catch (e) { toast.error((e as Error).message) }
    setBusy(null)
  }
  const revoke = async () => {
    setBusy('revoke')
    try { await repo().revokeShare(record.id); setToken(null); setShareOpen(false); void qc.invalidateQueries({ queryKey: ['interview'] }); toast.success('Share link revoked.') } catch (e) { toast.error((e as Error).message) }
    setBusy(null)
  }
  const pdf = async () => {
    setBusy('pdf')
    try { await exportReportPdf(record) } catch (e) { toast.error(`PDF export failed: ${(e as Error).message}`) }
    setBusy(null)
  }
  const savePlan = async () => {
    if (!record.report?.study_plan?.length) return
    setBusy('plan')
    try {
      await repo().savePlan({ id: uid(), created_at: new Date().toISOString(), role: record.config.role, days: record.report.study_plan, demo: record.report.demo })
      void qc.invalidateQueries({ queryKey: ['plans'] })
      toast.success('Study plan saved.', { action: { label: 'Open', onClick: () => nav('/app/plan') } })
    } catch (e) { toast.error((e as Error).message) }
    setBusy(null)
  }
  const remove = async () => {
    await del.mutateAsync(record.id)
    toast.success('Interview deleted.')
    nav('/app/history', { replace: true })
  }

  return (
    <Page className="max-w-6xl">
      <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <Link to="/app/history" className="flex items-center gap-1.5 text-sm text-fg-2 hover:text-fg"><ArrowLeft className="size-4" />All interviews</Link>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={pdf} loading={busy === 'pdf'}><Download />PDF</Button>
          {currentToken
            ? <Button size="sm" variant="secondary" onClick={() => setShareOpen(true)}><Link2 />Shared</Button>
            : <Button size="sm" variant="secondary" onClick={share} loading={busy === 'share'}><Link2 />Share</Button>}
          {record.report?.study_plan?.length ? <Button size="sm" variant="secondary" onClick={savePlan} loading={busy === 'plan'}><CalendarPlus />Save study plan</Button> : null}
          <Button size="sm" variant="secondary" asChild><Link to={`/app/replay/${record.id}`}><PlayCircle />Replay</Link></Button>
          {weakIds.length > 0 && <Button size="sm" asChild><Link to={`/app/new?ids=${weakIds.slice(0, 10).join(',')}&role=${encodeURIComponent(record.config.role)}&skip=1`}><RotateCcw />Retry weak questions ({Math.min(10, weakIds.length)})</Link></Button>}
          <Button size="icon-sm" variant="ghost" onClick={() => setConfirmDel(true)} aria-label="Delete interview"><Trash2 /></Button>
        </div>
      </div>

      <ReportView record={record} previous={previous} owner bookmarks={bookmarks} onBookmark={toggle} />

      <Dialog open={shareOpen} onOpenChange={setShareOpen} title="Share this report"
        description="Anyone with the link can view a read-only copy of this report. Resume and job-description text are never included. You can revoke it at any time.">
        {currentToken && (
          <div className="flex gap-2">
            <input readOnly value={shareUrl(currentToken)} className="h-10 flex-1 rounded-xl border border-line bg-card-2 px-3 font-mono text-xs" onFocus={(e) => e.target.select()} aria-label="Share link" />
            <Button onClick={() => { void navigator.clipboard.writeText(shareUrl(currentToken)); toast.success('Link copied.') }}><Copy />Copy</Button>
          </div>
        )}
        <div className="mt-5 flex justify-end"><Button variant="ghost" onClick={revoke} loading={busy === 'revoke'} className="text-danger"><Link2Off />Revoke link</Button></div>
      </Dialog>

      <Dialog open={confirmDel} onOpenChange={setConfirmDel} title="Delete this interview?" description="The report, answers and scores will be permanently removed. This can’t be undone."
        footer={<><Button variant="ghost" onClick={() => setConfirmDel(false)}>Cancel</Button><Button variant="danger" onClick={remove} loading={del.isPending}>Delete</Button></>} />
    </Page>
  )
}
