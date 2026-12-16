/** Host side of the code-execution workers, with hard timeouts (worker is terminated and respawned). */
import type { CodingProblem } from './types'

type Kind = 'python' | 'sql'
const workers: Partial<Record<Kind, Worker>> = {}
let seq = 0

function spawn(kind: Kind) {
  workers[kind] = kind === 'python'
    ? new Worker(new URL('../workers/python.worker.ts', import.meta.url), { type: 'module' })
    : new Worker(new URL('../workers/sql.worker.ts', import.meta.url), { type: 'module' })
  return workers[kind]!
}

function call<T>(kind: Kind, msg: Record<string, unknown>, timeoutMs: number): Promise<T> {
  const w = workers[kind] ?? spawn(kind)
  const id = ++seq
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      w.terminate()
      delete workers[kind]
      reject(new Error(`Execution stopped after ${Math.round(timeoutMs / 1000)}s. Check for infinite loops or very slow code.`))
    }, timeoutMs)
    const onMsg = (e: MessageEvent) => {
      if (e.data?.id !== id) return
      clearTimeout(timer)
      w.removeEventListener('message', onMsg)
      resolve(e.data as T)
    }
    w.addEventListener('message', onMsg)
    w.postMessage({ id, ...msg })
  })
}

export const bootRuntime = (kind: Kind) => call<{ ok: boolean; error?: string }>(kind, { kind: 'boot' }, kind === 'python' ? 90000 : 30000)

export interface PyTestResult { ok: boolean; error?: string | null; stdout?: string; results?: { pass: boolean; got: string; expected: string }[] }
export const runPython = (code: string) => call<{ ok: boolean; stdout?: string; error?: string }>('python', { kind: 'run', code }, 10000)
export const testPython = (code: string, entry: string, tests: unknown[]) => call<PyTestResult>('python', { kind: 'test', code, entry, tests }, 12000)

export interface SqlResult { ok: boolean; error?: string; result?: { columns: string[]; rows: unknown[][] }; total?: number; ms?: number; checks?: { name: string; pass: boolean; detail?: string }[] }
export const runSql = (p: Pick<CodingProblem, 'schema' | 'seed'>, query: string) => call<SqlResult>('sql', { kind: 'run', schema: p.schema, seed: p.seed, query }, 8000)
export const checkSql = (p: CodingProblem, query: string) => call<SqlResult>('sql', { kind: 'check', schema: p.schema, seed: p.seed, hidden_seed: p.hidden_seed, reference: p.reference, ordered: p.ordered, query }, 8000)

/** Run visible + hidden tests and summarise (used by interview room and playground). */
export async function evaluateProblem(p: CodingProblem, code: string) {
  if (p.language === 'python') {
    const vis = await testPython(code, p.entry ?? '', p.tests ?? [])
    if (!vis.ok || vis.error) return { passed: 0, total: (p.tests?.length ?? 0) + (p.hidden_tests?.length ?? 0), visible: vis, hidden: null as PyTestResult | null, summary: `Error: ${vis.error ?? 'execution failed'}` }
    const hid = await testPython(code, p.entry ?? '', p.hidden_tests ?? [])
    const vp = vis.results?.filter((r) => r.pass).length ?? 0
    const hp = hid.results?.filter((r) => r.pass).length ?? 0
    const total = (p.tests?.length ?? 0) + (p.hidden_tests?.length ?? 0)
    return { passed: vp + hp, total, visible: vis, hidden: hid, summary: `Visible tests ${vp}/${p.tests?.length ?? 0}, hidden tests ${hp}/${p.hidden_tests?.length ?? 0}.` }
  }
  const r = await checkSql(p, code)
  const checks = r.checks ?? []
  const passed = checks.filter((c) => c.pass).length
  return { passed, total: Math.max(1, checks.length), sql: r, summary: r.ok ? checks.map((c) => `${c.name}: ${c.pass ? 'pass' : 'fail'}`).join(', ') : `Error: ${r.error}` }
}
