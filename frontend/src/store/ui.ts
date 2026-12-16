import { create } from 'zustand'
import { persist } from 'zustand/middleware'

type Theme = 'dark' | 'light'

interface UIState {
  theme: Theme
  sidebarCollapsed: boolean
  reduceEffects: boolean
  commandOpen: boolean
  setTheme: (t: Theme) => void
  toggleTheme: () => void
  toggleSidebar: () => void
  setReduceEffects: (v: boolean) => void
  setCommandOpen: (v: boolean) => void
}

export const useUI = create<UIState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      sidebarCollapsed: false,
      reduceEffects: false,
      commandOpen: false,
      setTheme: (theme) => { applyTheme(theme); set({ theme }) },
      toggleTheme: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
      toggleSidebar: () => set({ sidebarCollapsed: !get().sidebarCollapsed }),
      setReduceEffects: (reduceEffects) => set({ reduceEffects }),
      setCommandOpen: (commandOpen) => set({ commandOpen }),
    }),
    { name: 'ix:ui', partialize: (s) => ({ theme: s.theme, sidebarCollapsed: s.sidebarCollapsed, reduceEffects: s.reduceEffects }) },
  ),
)

export function applyTheme(t: Theme) {
  document.documentElement.classList.toggle('dark', t === 'dark')
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', t === 'dark' ? '#080B14' : '#F6F7FB')
}
