import type { BankQuestion, CodingProblem } from './types'

let bankPromise: Promise<BankQuestion[]> | null = null
let codingPromise: Promise<CodingProblem[]> | null = null

export function loadBank(): Promise<BankQuestion[]> {
  bankPromise ??= fetch('/data/question_bank.json').then((r) => {
    if (!r.ok) throw new Error('Question bank unavailable')
    return r.json()
  })
  return bankPromise
}

export function loadCoding(): Promise<CodingProblem[]> {
  codingPromise ??= fetch('/data/coding_problems.json').then((r) => {
    if (!r.ok) throw new Error('Coding problems unavailable')
    return r.json()
  })
  return codingPromise
}

/** Root bank question for an id (follow-up ids look like `<root>-f1`). */
export async function bankById(id: string): Promise<BankQuestion | null> {
  const root = id.replace(/-f\d+$/, '')
  const bank = await loadBank()
  return bank.find((q) => q.id === root) ?? null
}

export async function codingById(id: string): Promise<CodingProblem | null> {
  const coding = await loadCoding()
  return coding.find((c) => c.id === id) ?? null
}
