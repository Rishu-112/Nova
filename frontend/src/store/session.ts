import { create } from 'zustand'
import type { Question } from '@/lib/types'

/** Ephemeral (non-persisted) state handed from setup → briefing → interview room. */
interface SessionState {
  consent: boolean
  checked: boolean
  firstQuestion: Question | null
  demo: boolean | null
  provider: string | null
  envBaseline: { noiseFloorDb?: number }
  set: (p: Partial<Omit<SessionState, 'set' | 'clear'>>) => void
  clear: () => void
}

export const useSession = create<SessionState>((set) => ({
  consent: false,
  checked: false,
  firstQuestion: null,
  demo: null,
  provider: null,
  envBaseline: {},
  set: (p) => set(p),
  clear: () => set({ checked: false, firstQuestion: null, demo: null, provider: null, envBaseline: {} }),
}))
