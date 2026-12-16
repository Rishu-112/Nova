import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { InterviewConfig, SessionPrefs } from '@/lib/types'

export const defaultConfig = (name = 'Candidate'): InterviewConfig => ({
  candidate_name: name,
  role: 'Data Scientist',
  experience: 'Fresher',
  mode: 'technical',
  topics: [],
  difficulty: 'intermediate',
  duration_min: 15,
  personality: 'professional',
  pressure_level: 0,
  company: null,
  language: 'en-US',
  resume_context: null,
  jd_context: null,
  question_ids: [],
})

export const defaultPrefs: SessionPrefs = {
  interaction: 'voice',
  rate: 1,
  silenceMs: 2600,
  autoSubmit: false,
  countdownSounds: true,
  extraTimePct: 0,
}

interface SetupState {
  config: InterviewConfig
  prefs: SessionPrefs
  resumeLabel: string | null
  setConfig: (c: Partial<InterviewConfig>) => void
  setPrefs: (p: Partial<SessionPrefs>) => void
  setResumeLabel: (l: string | null) => void
  reset: (name?: string) => void
}

export const useSetup = create<SetupState>()(
  persist(
    (set, get) => ({
      config: defaultConfig(),
      prefs: defaultPrefs,
      resumeLabel: null,
      setConfig: (c) => set({ config: { ...get().config, ...c } }),
      setPrefs: (p) => set({ prefs: { ...get().prefs, ...p } }),
      setResumeLabel: (resumeLabel) => set({ resumeLabel }),
      reset: (name) => set({ config: { ...defaultConfig(name), role: get().config.role, experience: get().config.experience }, resumeLabel: null }),
    }),
    // Resume and JD text stay in sessionStorage-equivalent memory: not persisted across sessions.
    { name: 'ix:setup', partialize: (s) => ({ config: { ...s.config, resume_context: null, jd_context: null, question_ids: [] }, prefs: s.prefs }) },
  ),
)
