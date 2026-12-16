/** Text-based PDF export of an interview report (no screenshots: crisp, small, searchable). */
import type { InterviewRecord } from './types'
import { readinessLevel } from './analytics'
import { AUTHOR } from './config'
import { fmtDuration } from './utils'

export async function exportReportPdf(r: InterviewRecord) {
  const { jsPDF } = await import('jspdf')
  const doc = new jsPDF({ unit: 'pt', format: 'a4' })
  const W = doc.internal.pageSize.getWidth()
  const H = doc.internal.pageSize.getHeight()
  const M = 48
  let y = M

  const ensure = (h: number) => { if (y + h > H - M) { doc.addPage(); y = M } }
  const text = (s: string, size = 10, opts: { bold?: boolean; color?: [number, number, number]; indent?: number; gap?: number } = {}) => {
    doc.setFont('helvetica', opts.bold ? 'bold' : 'normal')
    doc.setFontSize(size)
    doc.setTextColor(...(opts.color ?? [30, 34, 48]))
    const lines = doc.splitTextToSize(s, W - M * 2 - (opts.indent ?? 0)) as string[]
    for (const line of lines) { ensure(size * 1.4); doc.text(line, M + (opts.indent ?? 0), y); y += size * 1.4 }
    y += opts.gap ?? 2
  }
  const heading = (s: string) => { y += 10; ensure(30); text(s, 13, { bold: true, color: [109, 40, 217], gap: 4 }) }
  const bullets = (xs: string[]) => xs.forEach((x) => text(`•  ${x}`, 10, { indent: 6 }))

  text('InterviewX · Interview Report', 9, { color: [120, 128, 150] })
  text(`${r.config.role} · ${r.config.mode} interview`, 20, { bold: true, gap: 4 })
  text(`${new Date(r.created_at).toLocaleString()} · ${fmtDuration(r.duration_s)} · ${r.history.length} questions · ${r.config.difficulty}${r.config.pressure_level ? ` · Pressure L${r.config.pressure_level}` : ''}`, 10, { color: [90, 98, 120] })
  if (r.demo) text('Scored by the rule-based demo evaluator (AI provider unavailable).', 9, { color: [8, 145, 178] })

  heading(`Overall score: ${Math.round(r.overall)}/100 (${readinessLevel(r.overall)})`)
  text(`Technical ${r.scores.technical} · Problem solving ${r.scores.problem_solving} · Communication ${r.scores.communication} · Practical ${r.scores.practical}`)

  const rep = r.report
  if (rep) {
    heading('Summary'); text(rep.overall_feedback)
    if (rep.strengths.length) { heading('Strengths'); bullets(rep.strengths) }
    if (rep.weaknesses.length) { heading('Areas to improve'); bullets(rep.weaknesses) }
    if (rep.critical_mistakes.length) { heading('Critical mistakes'); bullets(rep.critical_mistakes) }
    if (rep.improvements.length) { heading('Recommendations'); bullets(rep.improvements) }
    if (rep.next_interview) { heading('Suggested next interview'); text(rep.next_interview) }
  }

  heading('Question breakdown')
  r.history.forEach((t, i) => {
    const e = r.evaluations.find((x) => x.question_id === t.question_id)
    y += 4
    text(`Q${i + 1}. ${t.text}`, 10.5, { bold: true })
    text(`${t.topic} · ${t.difficulty} · ${t.skipped ? 'skipped' : `${t.score ?? '–'}/10`} · ${Math.round(t.response_seconds)}s${t.timed_out ? ' · timed out' : ''}`, 9, { color: [110, 118, 140] })
    text(`Your answer: ${t.skipped ? '(skipped)' : t.answer.slice(0, 1200) || '(empty)'}`, 9.5, { indent: 6 })
    if (e?.missing_points.length) text(`Missing: ${e.missing_points.join('; ')}`, 9.5, { indent: 6, color: [180, 83, 9] })
    if (e?.incorrect_statements.length) text(`Incorrect: ${e.incorrect_statements.join('; ')}`, 9.5, { indent: 6, color: [185, 28, 28] })
    if (e?.ideal_answer) text(`Ideal answer: ${e.ideal_answer.slice(0, 1500)}`, 9.5, { indent: 6, color: [60, 68, 90] })
  })

  if (rep?.study_plan?.length) {
    heading('Study plan')
    rep.study_plan.forEach((d) => text(`Day ${d.day}: ${d.focus}${d.revision_topics.length ? ` (${d.revision_topics.join(', ')})` : ''}`))
  }

  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    doc.setFontSize(8); doc.setTextColor(140, 146, 165)
    doc.text(`InterviewX by ${AUTHOR} · page ${p} of ${pages}`, W - M, H - 24, { align: 'right' })
  }
  doc.save(`InterviewX-${r.config.role.replace(/\s+/g, '-')}-${r.created_at.slice(0, 10)}.pdf`)
}
