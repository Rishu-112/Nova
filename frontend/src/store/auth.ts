import type { Session, User } from '@supabase/supabase-js'
import { create } from 'zustand'
import { SITE_URL } from '@/lib/config'
import { configureRepo, repo } from '@/lib/repo'
import { supabase } from '@/lib/supabase'
import type { Profile } from '@/lib/types'

interface AuthState {
  ready: boolean
  session: Session | null
  user: User | null
  guest: boolean
  profile: Profile | null
  init: () => Promise<void>
  continueAsGuest: (name?: string) => Promise<void>
  signUp: (email: string, password: string, fullName: string) => Promise<{ needsVerification: boolean }>
  signIn: (email: string, password: string) => Promise<void>
  signInWithGoogle: () => Promise<void>
  resetPassword: (email: string) => Promise<void>
  updatePassword: (password: string) => Promise<void>
  signOut: () => Promise<void>
  saveProfile: (p: Partial<Profile>) => Promise<void>
  deleteAccount: () => Promise<void>
}

const GUEST_KEY = 'ix:guest-active'

function emptyProfile(id: string, name = ''): Profile {
  return { id, full_name: name, skills: [], weekly_goal: 3, preferred_language: 'en-US' }
}

export const useAuth = create<AuthState>((set, get) => ({
  ready: false,
  session: null,
  user: null,
  guest: false,
  profile: null,

  async init() {
    if (supabase) {
      const { data } = await supabase.auth.getSession()
      await applySession(data.session)
      supabase.auth.onAuthStateChange((_e, session) => { void applySession(session) })
    } else if (localStorage.getItem(GUEST_KEY)) {
      configureRepo(null)
      set({ guest: true, profile: (await repo().getProfile()) ?? emptyProfile('guest') })
    }
    set({ ready: true })

    async function applySession(session: Session | null) {
      if (session?.user) {
        configureRepo(session.user.id)
        let profile: Profile | null = null
        try { profile = await repo().getProfile() } catch { /* table may not exist yet */ }
        const meta = session.user.user_metadata ?? {}
        set({ session, user: session.user, guest: false,
          profile: profile ?? emptyProfile(session.user.id, meta.full_name || meta.name || '') })
      } else {
        const wasGuest = !!localStorage.getItem(GUEST_KEY)
        configureRepo(null)
        set({ session: null, user: null, guest: wasGuest, profile: wasGuest ? (await repo().getProfile()) ?? emptyProfile('guest') : null })
      }
    }
  },

  async continueAsGuest(name) {
    localStorage.setItem(GUEST_KEY, '1')
    configureRepo(null)
    const existing = await repo().getProfile()
    const profile = existing ?? emptyProfile('guest', name ?? '')
    if (!existing) await repo().saveProfile(profile)
    set({ guest: true, profile })
  },

  async signUp(email, password, fullName) {
    if (!supabase) throw new Error('Accounts are not configured on this deployment yet. Continue as a guest.')
    const { data, error } = await supabase.auth.signUp({
      email, password, options: { data: { full_name: fullName }, emailRedirectTo: `${SITE_URL}/auth/callback` },
    })
    if (error) throw error
    return { needsVerification: !data.session }
  },

  async signIn(email, password) {
    if (!supabase) throw new Error('Accounts are not configured on this deployment yet. Continue as a guest.')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) throw error
    localStorage.removeItem(GUEST_KEY)
  },

  async signInWithGoogle() {
    if (!supabase) throw new Error('Google sign-in is not configured on this deployment yet.')
    const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${SITE_URL}/auth/callback` } })
    if (error) throw error
  },

  async resetPassword(email) {
    if (!supabase) throw new Error('Accounts are not configured on this deployment yet.')
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${SITE_URL}/auth/reset` })
    if (error) throw error
  },

  async updatePassword(password) {
    if (!supabase) throw new Error('Accounts are not configured.')
    const { error } = await supabase.auth.updateUser({ password })
    if (error) throw error
  },

  async signOut() {
    localStorage.removeItem(GUEST_KEY)
    if (supabase) await supabase.auth.signOut()
    configureRepo(null)
    set({ session: null, user: null, guest: false, profile: null })
  },

  async saveProfile(p) {
    const cur = get().profile ?? emptyProfile(get().user?.id ?? 'guest')
    const next = { ...cur, ...p }
    await repo().saveProfile(next)
    set({ profile: next })
  },

  async deleteAccount() {
    await repo().deleteAllData()
    localStorage.removeItem(GUEST_KEY)
    if (supabase && get().user) await supabase.auth.signOut()
    configureRepo(null)
    set({ session: null, user: null, guest: false, profile: null })
  },
}))

export const useIsAuthed = () => useAuth((s) => !!s.user || s.guest)
