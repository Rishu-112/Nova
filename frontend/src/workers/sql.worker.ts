/// <reference lib="webworker" />
// Sandboxed SQLite (sql.js / WebAssembly). Every run uses a fresh in-memory database.
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js'

let SQL: SqlJsStatic | null = null
const boot = async () => (SQL ??= await initSqlJs({ locateFile: () => '/sqljs/sql-wasm.wasm' }))

interface Result { columns: string[]; rows: unknown[][] }

function exec(db: Database, sql: string): Result {
  const res = db.exec(sql)
  const last = res[res.length - 1]
  return last ? { columns: last.columns, rows: last.values } : { columns: [], rows: [] }
}

const norm = (v: unknown) => (typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : v === null ? null : String(v))
function same(a: Result, b: Result, ordered: boolean) {
  if (a.columns.length !== b.columns.length || a.rows.length !== b.rows.length) return false
  const key = (r: unknown[]) => JSON.stringify(r.map(norm))
  const ra = a.rows.map(key), rb = b.rows.map(key)
  if (!ordered) { ra.sort(); rb.sort() }
  return ra.every((x, i) => x === rb[i])
}

function fresh(schema: string, seed: string) {
  const db = new SQL!.Database()
  db.run(schema)
  if (seed) db.run(seed)
  return db
}

self.onmessage = async (e: MessageEvent<{ id: number; kind: 'boot' | 'run' | 'check'; schema?: string; seed?: string; hidden_seed?: string; query?: string; reference?: string; ordered?: boolean }>) => {
  const { id, kind } = e.data
  try {
    await boot()
    if (kind === 'boot') return self.postMessage({ id, ok: true })
    const query = (e.data.query ?? '').trim()
    if (!query) return self.postMessage({ id, ok: false, error: 'Write a query first.' })
    const t0 = performance.now()
    const db = fresh(e.data.schema ?? '', e.data.seed ?? '')
    let user: Result
    try { user = exec(db, query) } catch (err) { db.close(); return self.postMessage({ id, ok: false, error: (err as Error).message }) }
    const ms = performance.now() - t0
    db.close()
    if (kind === 'run' || !e.data.reference) return self.postMessage({ id, ok: true, result: { ...user, rows: user.rows.slice(0, 200) }, total: user.rows.length, ms })
    const checks: { name: string; pass: boolean; detail?: string }[] = []
    const ordered = !!e.data.ordered
    for (const [name, seed] of [['Sample data', e.data.seed ?? ''], ['Hidden data', e.data.hidden_seed ?? '']] as const) {
      if (!seed && name === 'Hidden data') continue
      const d1 = fresh(e.data.schema ?? '', seed), d2 = fresh(e.data.schema ?? '', seed)
      try {
        const got = exec(d1, query), want = exec(d2, e.data.reference)
        const pass = same(got, want, ordered)
        checks.push({ name, pass, detail: pass ? undefined : got.columns.length !== want.columns.length ? `Expected ${want.columns.length} column(s), got ${got.columns.length}.` : `Expected ${want.rows.length} row(s), got ${got.rows.length}${got.rows.length === want.rows.length ? ' (values or order differ)' : ''}.` })
      } catch (err) { checks.push({ name, pass: false, detail: (err as Error).message }) }
      d1.close(); d2.close()
    }
    self.postMessage({ id, ok: true, result: { ...user, rows: user.rows.slice(0, 200) }, total: user.rows.length, ms, checks })
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err as Error).message ?? err) })
  }
}
