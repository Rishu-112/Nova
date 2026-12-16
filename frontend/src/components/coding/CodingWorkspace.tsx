import Editor from '@monaco-editor/react'
import { CheckCircle2, Database, Loader2, Play, RotateCcw, TestTube2, XCircle } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/primitives'
import { bootRuntime, evaluateProblem, runPython, runSql, type PyTestResult, type SqlResult } from '@/lib/runner'
import type { CodingProblem } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useUI } from '@/store/ui'

export type CodingOutcome = Awaited<ReturnType<typeof evaluateProblem>>

export function ProblemStatement({ p, compact }: { p: CodingProblem; compact?: boolean }) {
  return (
    <div className={cn('space-y-3 text-sm', compact && 'text-[13px]')}>
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-base font-semibold">{p.title}</h3>
        <Badge tone={p.language === 'sql' ? 'cyan' : 'primary'}>{p.language.toUpperCase()}</Badge>
        <Badge className="capitalize">{p.difficulty}</Badge>
      </div>
      <p className="whitespace-pre-line leading-relaxed text-fg-2">{p.prompt}</p>
      {p.constraints && <p className="text-xs text-fg-3"><span className="font-medium text-fg-2">Constraints: </span>{p.constraints}</p>}
      {p.language === 'python' && p.tests && p.tests.length > 0 && (
        <div>
          <div className="mb-1 text-xs font-medium text-fg-2">Examples</div>
          <div className="space-y-1">
            {p.tests.slice(0, 3).map((t, i) => (
              <pre key={i} className="overflow-x-auto rounded-lg border border-line bg-bg-2 px-3 py-2 font-mono text-xs">{p.entry}({t.args.map((a) => JSON.stringify(a)).join(', ')}) → {JSON.stringify(t.expected)}</pre>
            ))}
          </div>
        </div>
      )}
      {p.language === 'sql' && (
        <div>
          <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-fg-2"><Database className="size-3.5" />Schema</div>
          <pre className="max-h-48 overflow-auto rounded-lg border border-line bg-bg-2 px-3 py-2 font-mono text-[11px] leading-relaxed">{p.schema?.trim()}</pre>
          {p.relationships && p.relationships.length > 0 && <p className="mt-1 text-xs text-fg-3">{p.relationships.join(' · ')}</p>}
        </div>
      )}
    </div>
  )
}

export function CodingWorkspace({ problem, onOutcome, onCodeChange, height = 340, initialCode }: {
  problem: CodingProblem; onOutcome?: (o: CodingOutcome, code: string) => void; onCodeChange?: (c: string) => void; height?: number | string; initialCode?: string
}) {
  const theme = useUI((s) => s.theme)
  const [code, setCode] = useState(initialCode ?? problem.starter)
  const [busy, setBusy] = useState<'run' | 'test' | null>(null)
  const [booting, setBooting] = useState(true)
  const [bootErr, setBootErr] = useState<string | null>(null)
  const [out, setOut] = useState<{ stdout?: string; error?: string; sql?: SqlResult; tests?: PyTestResult | null; hidden?: PyTestResult | null; summary?: string } | null>(null)

  useEffect(() => { setCode(initialCode ?? problem.starter); setOut(null) }, [problem.id, problem.starter, initialCode])
  useEffect(() => {
    let alive = true
    setBooting(true)
    bootRuntime(problem.language).then((r) => { if (alive) { setBooting(false); setBootErr(r.ok ? null : r.error ?? 'Runtime failed to load') } })
      .catch((e: Error) => { if (alive) { setBooting(false); setBootErr(e.message) } })
    return () => { alive = false }
  }, [problem.language])

  const change = (v?: string) => { setCode(v ?? ''); onCodeChange?.(v ?? '') }

  const run = async () => {
    setBusy('run'); setOut(null)
    try {
      if (problem.language === 'python') {
        const r = await runPython(code)
        setOut({ stdout: r.stdout || (r.ok ? '(no output: call your function or print something to see output)' : ''), error: r.error })
      } else {
        setOut({ sql: await runSql(problem, code) })
      }
    } catch (e) { setOut({ error: (e as Error).message }) }
    setBusy(null)
  }

  const test = async () => {
    setBusy('test'); setOut(null)
    try {
      const o = await evaluateProblem(problem, code)
      setOut({ tests: 'visible' in o ? o.visible : undefined, hidden: 'hidden' in o ? o.hidden : undefined, sql: 'sql' in o ? o.sql : undefined, summary: o.summary })
      onOutcome?.(o, code)
    } catch (e) { setOut({ error: (e as Error).message }) }
    setBusy(null)
  }

  return (
    <div className="flex min-h-0 flex-col overflow-hidden rounded-2xl border border-line bg-card">
      <div className="flex items-center gap-2 border-b border-line px-3 py-2">
        <span className="font-mono text-xs text-fg-3">{problem.language === 'python' ? 'solution.py' : 'query.sql'}</span>
        {booting && <span className="flex items-center gap-1.5 text-xs text-fg-3"><Loader2 className="size-3 animate-spin" />Loading {problem.language === 'python' ? 'Python' : 'SQLite'} runtime…</span>}
        {bootErr && <span className="text-xs text-danger">{bootErr}</span>}
        <div className="ml-auto flex gap-1.5">
          <Button size="sm" variant="ghost" onClick={() => change(problem.starter)} aria-label="Reset code"><RotateCcw />Reset</Button>
          <Button size="sm" variant="secondary" onClick={run} loading={busy === 'run'} disabled={!!busy || booting}><Play />Run</Button>
          <Button size="sm" onClick={test} loading={busy === 'test'} disabled={!!busy || booting}><TestTube2 />{problem.language === 'python' ? 'Run tests' : 'Check answer'}</Button>
        </div>
      </div>
      <div style={{ height }} className="min-h-0">
        <Editor value={code} onChange={change} language={problem.language} theme={theme === 'dark' ? 'vs-dark' : 'light'}
          loading={<div className="grid h-full place-items-center text-xs text-fg-3">Loading editor…</div>}
          options={{ fontSize: 13, fontFamily: 'JetBrains Mono Variable, monospace', minimap: { enabled: false }, scrollBeyondLastLine: false, tabSize: 4, automaticLayout: true, padding: { top: 10 }, wordWrap: 'on' }} />
      </div>
      <div className="max-h-64 min-h-[88px] overflow-auto border-t border-line bg-bg-2/60 p-3 font-mono text-xs" aria-live="polite">
        {!out && !busy && <span className="text-fg-3">Output appears here. Run to execute; {problem.language === 'python' ? 'Run tests checks visible and hidden test cases.' : 'Check answer compares against sample and hidden data.'}</span>}
        {busy && <span className="flex items-center gap-2 text-fg-3"><Loader2 className="size-3 animate-spin" />Running…</span>}
        {out?.error && <pre className="whitespace-pre-wrap text-danger">{out.error}</pre>}
        {out?.stdout && <pre className="whitespace-pre-wrap text-fg">{out.stdout}</pre>}
        {out?.summary && <div className="mb-2 font-sans text-[13px] font-medium">{out.summary}</div>}
        {out?.tests?.results?.map((r, i) => (
          <div key={i} className="flex items-start gap-2 py-0.5">
            {r.pass ? <CheckCircle2 className="mt-0.5 size-3.5 shrink-0 text-success" /> : <XCircle className="mt-0.5 size-3.5 shrink-0 text-danger" />}
            <span>Test {i + 1}: {r.pass ? 'passed' : <>expected <b>{r.expected}</b>, got <b>{r.got}</b></>}</span>
          </div>
        ))}
        {out?.hidden?.results && <div className="pt-1 text-fg-2">Hidden tests: {out.hidden.results.filter((r) => r.pass).length}/{out.hidden.results.length} passed</div>}
        {out?.sql && (out.sql.ok ? (
          <div className="space-y-2">
            {out.sql.checks?.map((c) => <div key={c.name} className="flex items-center gap-2">{c.pass ? <CheckCircle2 className="size-3.5 text-success" /> : <XCircle className="size-3.5 text-danger" />}{c.name}: {c.pass ? 'matches expected result' : c.detail}</div>)}
            {out.sql.result && out.sql.result.columns.length > 0 && (
              <div className="overflow-x-auto">
                <table className="min-w-full border-collapse text-left">
                  <thead><tr>{out.sql.result.columns.map((c) => <th key={c} className="border-b border-line px-2 py-1 font-semibold">{c}</th>)}</tr></thead>
                  <tbody>{out.sql.result.rows.slice(0, 50).map((r, i) => <tr key={i}>{r.map((v, j) => <td key={j} className="border-b border-line/50 px-2 py-1">{v === null ? <i className="text-fg-3">NULL</i> : String(v)}</td>)}</tr>)}</tbody>
                </table>
                <div className="pt-1 text-fg-3">{out.sql.total} row(s) · {out.sql.ms?.toFixed(1)} ms</div>
              </div>
            )}
          </div>
        ) : <pre className="whitespace-pre-wrap text-danger">{out.sql.error}</pre>)}
      </div>
    </div>
  )
}
