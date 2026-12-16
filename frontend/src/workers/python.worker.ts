/// <reference lib="webworker" />
// Sandboxed Python execution with Pyodide (WebAssembly). Runs off the main thread; the host
// terminates this worker on timeout, so infinite loops cannot freeze the UI.
const PYODIDE_VERSION = '0.29.3'
type Pyodide = { runPythonAsync: (code: string) => Promise<unknown>; globals: { set: (k: string, v: unknown) => void } ; setStdout: (o: { batched: (s: string) => void }) => void; setStderr: (o: { batched: (s: string) => void }) => void }
let py: Pyodide | null = null

async function boot() {
  if (py) return py
  const mod = await import(/* @vite-ignore */ `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/pyodide.mjs`)
  py = (await mod.loadPyodide({ indexURL: `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/` })) as Pyodide
  return py
}

const HARNESS = `
import json, math, traceback, io, contextlib
def __ix_eq(a, b):
    if isinstance(a, float) or isinstance(b, float):
        try: return math.isclose(float(a), float(b), rel_tol=1e-6, abs_tol=1e-9)
        except Exception: return False
    if isinstance(a, (list, tuple)) and isinstance(b, (list, tuple)):
        return len(a) == len(b) and all(__ix_eq(x, y) for x, y in zip(a, b))
    if isinstance(a, dict) and isinstance(b, dict):
        return a.keys() == b.keys() and all(__ix_eq(a[k], b[k]) for k in a)
    return a == b
def __ix_run(src, entry, tests_json):
    out = io.StringIO()
    ns = {}
    try:
        with contextlib.redirect_stdout(out):
            exec(compile(src, "solution.py", "exec"), ns)
    except Exception:
        return json.dumps({"error": traceback.format_exc(limit=3), "stdout": out.getvalue(), "results": []})
    fn = ns.get(entry)
    if entry and not callable(fn):
        return json.dumps({"error": f"Function '{entry}' is not defined.", "stdout": out.getvalue(), "results": []})
    results = []
    for t in json.loads(tests_json):
        try:
            with contextlib.redirect_stdout(out):
                got = fn(*t["args"])
            if isinstance(got, tuple): got = list(got)
            results.append({"pass": __ix_eq(got, t["expected"]), "got": repr(got)[:300], "expected": repr(t["expected"])[:300]})
        except Exception as e:
            results.append({"pass": False, "got": f"{type(e).__name__}: {e}"[:300], "expected": repr(t["expected"])[:300]})
    return json.dumps({"error": None, "stdout": out.getvalue()[-4000:], "results": results})
`

self.onmessage = async (e: MessageEvent<{ id: number; kind: 'boot' | 'run' | 'test'; code?: string; entry?: string; tests?: unknown[] }>) => {
  const { id, kind } = e.data
  try {
    const p = await boot()
    if (kind === 'boot') return self.postMessage({ id, ok: true })
    await p.runPythonAsync(HARNESS)
    if (kind === 'run') {
      let out = ''
      p.setStdout({ batched: (s) => { out += s + '\n' } })
      p.setStderr({ batched: (s) => { out += s + '\n' } })
      try {
        await p.runPythonAsync(e.data.code ?? '')
        self.postMessage({ id, ok: true, stdout: out.slice(-6000) })
      } catch (err) {
        self.postMessage({ id, ok: false, stdout: out.slice(-6000), error: String((err as Error).message ?? err).split('\n').slice(-6).join('\n') })
      }
      return
    }
    p.globals.set('__ix_src', e.data.code ?? '')
    p.globals.set('__ix_entry', e.data.entry ?? '')
    p.globals.set('__ix_tests', JSON.stringify(e.data.tests ?? []))
    const res = (await p.runPythonAsync('__ix_run(__ix_src, __ix_entry, __ix_tests)')) as string
    self.postMessage({ id, ok: true, ...JSON.parse(res) })
  } catch (err) {
    self.postMessage({ id, ok: false, error: kind === 'boot' ? 'Could not load the Python runtime. Check your connection.' : String((err as Error).message ?? err) })
  }
}
