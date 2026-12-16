/**
 * Persistence layer. Signed-in users (Supabase configured) persist to Postgres with RLS;
 * guests and demo mode persist to this browser's localStorage. Both implement `Repo`.
 */
import { supabase } from './supabase'
import type { InterviewRecord, Profile, StoredResume, StudyPlanRecord, Turn } from './types'
import { uid } from './utils'

export interface CardState { id: string; ease: number; interval: number; due: string; reps: number; lapses: number }
export interface PracticeLog { date: string; kind: string; count: number; correct?: number }

export interface Repo {
  kind: 'local' | 'cloud'
  listInterviews(): Promise<InterviewRecord[]>
  getInterview(id: string): Promise<InterviewRecord | null>
  saveInterview(r: InterviewRecord): Promise<void>
  deleteInterview(id: string): Promise<void>
  getProfile(): Promise<Profile | null>
  saveProfile(p: Profile): Promise<void>
  listResumes(): Promise<StoredResume[]>
  saveResume(r: StoredResume, file?: File): Promise<void>
  deleteResume(id: string): Promise<void>
  listPlans(): Promise<StudyPlanRecord[]>
  savePlan(p: StudyPlanRecord): Promise<void>
  deletePlan(id: string): Promise<void>
  getBookmarks(): Promise<string[]>
  setBookmark(questionId: string, on: boolean): Promise<void>
  getCards(): Promise<Record<string, CardState>>
  saveCard(c: CardState): Promise<void>
  logPractice(l: PracticeLog): Promise<void>
  getPracticeLogs(): Promise<PracticeLog[]>
  getSettings<T>(): Promise<T | null>
  saveSettings<T>(s: T): Promise<void>
  shareReport(interviewId: string): Promise<string>
  revokeShare(interviewId: string): Promise<void>
  getAchievements(): Promise<Record<string, string>>
  unlockAchievement(code: string): Promise<void>
  deleteAllData(): Promise<void>
}

/* ------------------------------------------------------------------ local */
class LocalRepo implements Repo {
  kind = 'local' as const
  constructor(private ns: string) {}
  private k(name: string) { return `ix:${this.ns}:${name}` }
  private read<T>(name: string, fallback: T): T {
    try { const v = localStorage.getItem(this.k(name)); return v ? (JSON.parse(v) as T) : fallback } catch { return fallback }
  }
  private write(name: string, v: unknown) {
    try { localStorage.setItem(this.k(name), JSON.stringify(v)) } catch { throw new Error('Browser storage is full. Delete old interviews to free space.') }
  }
  async listInterviews() { return this.read<InterviewRecord[]>('interviews', []).sort((a, b) => b.created_at.localeCompare(a.created_at)) }
  async getInterview(id: string) { return (await this.listInterviews()).find((r) => r.id === id) ?? null }
  async saveInterview(r: InterviewRecord) { const all = this.read<InterviewRecord[]>('interviews', []).filter((x) => x.id !== r.id); this.write('interviews', [r, ...all]) }
  async deleteInterview(id: string) { this.write('interviews', this.read<InterviewRecord[]>('interviews', []).filter((x) => x.id !== id)) }
  async getProfile() { return this.read<Profile | null>('profile', null) }
  async saveProfile(p: Profile) { this.write('profile', p) }
  async listResumes() { return this.read<StoredResume[]>('resumes', []) }
  async saveResume(r: StoredResume) { this.write('resumes', [r, ...this.read<StoredResume[]>('resumes', []).filter((x) => x.id !== r.id)]) }
  async deleteResume(id: string) { this.write('resumes', this.read<StoredResume[]>('resumes', []).filter((x) => x.id !== id)) }
  async listPlans() { return this.read<StudyPlanRecord[]>('plans', []) }
  async savePlan(p: StudyPlanRecord) { this.write('plans', [p, ...this.read<StudyPlanRecord[]>('plans', []).filter((x) => x.id !== p.id)]) }
  async deletePlan(id: string) { this.write('plans', this.read<StudyPlanRecord[]>('plans', []).filter((x) => x.id !== id)) }
  async getBookmarks() { return this.read<string[]>('bookmarks', []) }
  async setBookmark(q: string, on: boolean) { const s = new Set(await this.getBookmarks()); if (on) s.add(q); else s.delete(q); this.write('bookmarks', [...s]) }
  async getCards() { return this.read<Record<string, CardState>>('cards', {}) }
  async saveCard(c: CardState) { this.write('cards', { ...(await this.getCards()), [c.id]: c }) }
  async logPractice(l: PracticeLog) { this.write('practice', [...this.read<PracticeLog[]>('practice', []), l].slice(-2000)) }
  async getPracticeLogs() { return this.read<PracticeLog[]>('practice', []) }
  async getSettings<T>() { return this.read<T | null>('settings', null) }
  async saveSettings<T>(s: T) { this.write('settings', s) }
  async shareReport(): Promise<string> { throw new Error('Sign in to create shareable report links.') }
  async revokeShare() { /* nothing to revoke locally */ }
  async getAchievements() { return this.read<Record<string, string>>('achievements', {}) }
  async unlockAchievement(code: string) { const a = await this.getAchievements(); if (!a[code]) this.write('achievements', { ...a, [code]: new Date().toISOString() }) }
  async deleteAllData() { Object.keys(localStorage).filter((k) => k.startsWith(`ix:${this.ns}:`)).forEach((k) => localStorage.removeItem(k)) }
}

/* ------------------------------------------------------------------ cloud */
function must<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

class CloudRepo implements Repo {
  kind = 'cloud' as const
  constructor(private userId: string) {}
  private get db() { return supabase! }

  private toRecord(row: Record<string, unknown>): InterviewRecord {
    return {
      id: row.id as string, created_at: row.created_at as string, completed_at: (row.completed_at as string) ?? undefined,
      config: row.config as InterviewRecord['config'], prefs: (row.prefs as InterviewRecord['prefs']) ?? { interaction: 'text' },
      history: (row.history as Turn[]) ?? [], evaluations: (row.evaluations as InterviewRecord['evaluations']) ?? [],
      report: (row.report as InterviewRecord['report']) ?? null, duration_s: row.duration_s as number, overall: Number(row.overall),
      scores: row.scores as InterviewRecord['scores'], env_summary: (row.env_summary as Record<string, number>) ?? {},
      demo: row.demo as boolean, bookmarks: (row.bookmarks as string[]) ?? [], shared_token: (row.shared_token as string) ?? null,
    }
  }

  async listInterviews() {
    const rows = must(await this.db.from('interviews').select('*').order('created_at', { ascending: false }).limit(500))
    return (rows as Record<string, unknown>[]).map((r) => this.toRecord(r))
  }
  async getInterview(id: string) {
    const row = must(await this.db.from('interviews').select('*').eq('id', id).maybeSingle())
    return row ? this.toRecord(row as Record<string, unknown>) : null
  }
  async saveInterview(r: InterviewRecord) {
    must(await this.db.from('interviews').upsert({
      id: r.id, user_id: this.userId, created_at: r.created_at, completed_at: r.completed_at ?? null,
      role: r.config.role, mode: r.config.mode, difficulty: r.config.difficulty, pressure_level: r.config.pressure_level,
      duration_s: Math.round(r.duration_s), overall: r.overall, scores: r.scores, config: r.config, prefs: r.prefs,
      history: r.history, evaluations: r.evaluations, report: r.report ?? null, env_summary: r.env_summary ?? {},
      demo: r.demo, bookmarks: r.bookmarks ?? [],
    }))
    // Normalised rows for analytics (idempotent: replace this interview's rows).
    must(await this.db.from('interview_questions').delete().eq('interview_id', r.id))
    if (r.history.length) {
      const qs = r.history.map((t, i) => ({
        id: uid(), interview_id: r.id, user_id: this.userId, position: i, question_id: t.question_id, text: t.text,
        topic: t.topic, difficulty: t.difficulty, kind: t.kind, parent_id: t.parent_id ?? null, asked_at_ms: t.asked_at ?? null,
      }))
      must(await this.db.from('interview_questions').insert(qs))
      must(await this.db.from('candidate_answers').insert(qs.map((q, i) => ({
        interview_question_id: q.id, user_id: this.userId, answer: r.history[i].answer, skipped: r.history[i].skipped,
        timed_out: r.history[i].timed_out, response_seconds: r.history[i].response_seconds,
      }))))
      const evals = qs.map((q, i) => {
        const e = r.evaluations.find((x) => x.question_id === r.history[i].question_id)
        return e ? { interview_question_id: q.id, user_id: this.userId, score: e.score, payload: e, source: e.source, flagged: !!e.flagged } : null
      }).filter((x): x is NonNullable<typeof x> => x !== null)
      if (evals.length) must(await this.db.from('evaluations').insert(evals))
    }
    if (r.config.pressure_level) {
      const timed = r.history.filter((t) => t.time_limit)
      must(await this.db.from('pressure_sessions').upsert({
        interview_id: r.id, user_id: this.userId, level: r.config.pressure_level,
        on_time: timed.filter((t) => !t.timed_out).length, timed_out: timed.filter((t) => t.timed_out).length,
        avg_response_s: timed.length ? timed.reduce((a, t) => a + t.response_seconds, 0) / timed.length : 0,
      }, { onConflict: 'interview_id' }))
    }
    if (r.env_summary && Object.keys(r.env_summary).length) {
      must(await this.db.from('environment_events').delete().eq('interview_id', r.id))
      must(await this.db.from('environment_events').insert(Object.entries(r.env_summary).map(([type, count]) => ({ interview_id: r.id, user_id: this.userId, type, count }))))
    }
  }
  async deleteInterview(id: string) { must(await this.db.from('interviews').delete().eq('id', id)) }
  async getProfile() {
    const row = must(await this.db.from('profiles').select('*').eq('id', this.userId).maybeSingle()) as Record<string, unknown> | null
    return row ? ({ ...row, skills: (row.skills as string[]) ?? [] } as unknown as Profile) : null
  }
  async saveProfile(p: Profile) { must(await this.db.from('profiles').upsert({ ...p, id: this.userId, updated_at: new Date().toISOString() })) }
  async listResumes() {
    const rows = must(await this.db.from('resumes').select('*').order('created_at', { ascending: false })) as Record<string, unknown>[]
    return rows.map((r) => ({ id: r.id, file_name: r.file_name, created_at: r.created_at, data: r.data, storage_path: r.storage_path }) as StoredResume)
  }
  async saveResume(r: StoredResume, file?: File) {
    let storage_path = r.storage_path ?? null
    if (file) {
      storage_path = `${this.userId}/${r.id}-${file.name.replace(/[^\w.-]/g, '_')}`
      must(await this.db.storage.from('resumes').upload(storage_path, file, { upsert: true, contentType: file.type }))
    }
    must(await this.db.from('resumes').upsert({ id: r.id, user_id: this.userId, file_name: r.file_name, data: r.data, storage_path, created_at: r.created_at }))
  }
  async deleteResume(id: string) {
    const row = must(await this.db.from('resumes').select('storage_path').eq('id', id).maybeSingle()) as { storage_path?: string } | null
    if (row?.storage_path) await this.db.storage.from('resumes').remove([row.storage_path])
    must(await this.db.from('resumes').delete().eq('id', id))
  }
  async listPlans() {
    const rows = must(await this.db.from('study_plans').select('*').order('created_at', { ascending: false })) as Record<string, unknown>[]
    return rows.map((r) => ({ id: r.id, created_at: r.created_at, role: r.role, days: r.days, demo: r.demo }) as StudyPlanRecord)
  }
  async savePlan(p: StudyPlanRecord) { must(await this.db.from('study_plans').upsert({ ...p, user_id: this.userId })) }
  async deletePlan(id: string) { must(await this.db.from('study_plans').delete().eq('id', id)) }
  async getBookmarks() { return (must(await this.db.from('bookmarks').select('question_id')) as { question_id: string }[]).map((b) => b.question_id) }
  async setBookmark(q: string, on: boolean) {
    if (on) must(await this.db.from('bookmarks').upsert({ user_id: this.userId, question_id: q }, { onConflict: 'user_id,question_id' }))
    else must(await this.db.from('bookmarks').delete().eq('question_id', q))
  }
  async getCards() {
    const rows = must(await this.db.from('user_progress').select('question_id,state')) as { question_id: string; state: CardState }[]
    return Object.fromEntries(rows.map((r) => [r.question_id, r.state]))
  }
  async saveCard(c: CardState) { must(await this.db.from('user_progress').upsert({ user_id: this.userId, question_id: c.id, state: c, due_at: c.due }, { onConflict: 'user_id,question_id' })) }
  async logPractice(l: PracticeLog) { must(await this.db.from('practice_sessions').insert({ user_id: this.userId, kind: l.kind, count: l.count, correct: l.correct ?? null, practiced_on: l.date })) }
  async getPracticeLogs() {
    const rows = must(await this.db.from('practice_sessions').select('kind,count,correct,practiced_on').limit(2000)) as { kind: string; count: number; correct: number | null; practiced_on: string }[]
    return rows.map((r) => ({ date: r.practiced_on, kind: r.kind, count: r.count, correct: r.correct ?? undefined }))
  }
  async getSettings<T>() { const row = must(await this.db.from('user_settings').select('prefs').eq('user_id', this.userId).maybeSingle()) as { prefs: T } | null; return row?.prefs ?? null }
  async saveSettings<T>(s: T) { must(await this.db.from('user_settings').upsert({ user_id: this.userId, prefs: s, updated_at: new Date().toISOString() })) }
  async shareReport(interviewId: string) {
    const token = uid().replace(/-/g, '')
    must(await this.db.from('shared_reports').insert({ token, interview_id: interviewId, user_id: this.userId }))
    must(await this.db.from('interviews').update({ shared_token: token }).eq('id', interviewId))
    return token
  }
  async revokeShare(interviewId: string) {
    must(await this.db.from('shared_reports').update({ revoked: true }).eq('interview_id', interviewId))
    must(await this.db.from('interviews').update({ shared_token: null }).eq('id', interviewId))
  }
  async getAchievements() {
    const rows = must(await this.db.from('achievements').select('code,unlocked_at')) as { code: string; unlocked_at: string }[]
    return Object.fromEntries(rows.map((r) => [r.code, r.unlocked_at]))
  }
  async unlockAchievement(code: string) { must(await this.db.from('achievements').upsert({ user_id: this.userId, code }, { onConflict: 'user_id,code', ignoreDuplicates: true })) }
  async deleteAllData() {
    const files = must(await this.db.storage.from('resumes').list(this.userId)) as { name: string }[] | null
    if (files?.length) await this.db.storage.from('resumes').remove(files.map((f) => `${this.userId}/${f.name}`))
    must(await this.db.rpc('delete_my_account'))
  }
}

let current: Repo = new LocalRepo('guest')
export function configureRepo(userId: string | null) {
  current = userId && supabase ? new CloudRepo(userId) : new LocalRepo('guest')
}
export const repo = () => current

/** Shared report lookup (public, by unguessable token; revocable). */
export async function fetchSharedReport(token: string): Promise<InterviewRecord | null> {
  if (!supabase) return null
  const { data, error } = await supabase.rpc('get_shared_report', { p_token: token })
  if (error || !data) return null
  return data as InterviewRecord
}
