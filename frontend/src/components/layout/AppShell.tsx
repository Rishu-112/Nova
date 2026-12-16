import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as Popover from '@radix-ui/react-popover'
import { Command } from 'cmdk'
import { AnimatePresence, motion } from 'framer-motion'
import { Bell, ChevronsLeft, LogOut, Menu, Moon, Search, Sun, User, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Logo, LogoMark } from '@/components/brand/Logo'
import { Button } from '@/components/ui/button'
import { Badge, Kbd, Tip } from '@/components/ui/primitives'
import { useAchievements, useBank, useInterviews, usePlans } from '@/hooks/useData'
import { ACHIEVEMENTS } from '@/lib/analytics'
import { AUTHOR } from '@/lib/config'
import { cn, firstName } from '@/lib/utils'
import { useAuth } from '@/store/auth'
import { useUI } from '@/store/ui'
import { NAV, type NavItem } from './nav'

const GROUPS: { id: NavItem['group']; label: string }[] = [
  { id: 'main', label: '' }, { id: 'practice', label: 'Practice' }, { id: 'insights', label: 'Insights' }, { id: 'account', label: '' },
]

function Sidebar({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  return (
    <nav className="flex h-full flex-col" aria-label="Main">
      <div className={cn('flex h-16 shrink-0 items-center px-4', collapsed && 'justify-center px-0')}>
        <Link to="/app" onClick={onNavigate} aria-label="InterviewX home">{collapsed ? <LogoMark /> : <Logo />}</Link>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-3 pb-4 pt-2">
        {GROUPS.map((g) => (
          <div key={g.id}>
            {g.label && !collapsed && <div className="mb-1.5 px-3 text-[11px] font-semibold uppercase tracking-wider text-fg-3">{g.label}</div>}
            <div className="space-y-0.5">
              {NAV.filter((n) => n.group === g.id).map((n) => {
                const link = (
                  <NavLink key={n.to} to={n.to} end={n.to === '/app'} onClick={onNavigate}
                    className={({ isActive }) => cn(
                      'group relative flex h-9 items-center gap-3 rounded-xl px-3 text-sm font-medium text-fg-2 transition hover:bg-card-2 hover:text-fg',
                      isActive && 'bg-card-2 text-fg shadow-[inset_0_0_0_1px_var(--border)]', collapsed && 'justify-center px-0')}>
                    {({ isActive }) => (
                      <>
                        {isActive && <motion.span layoutId="nav-pill" className="absolute left-0 top-2 h-5 w-[3px] rounded-r-full bg-primary" />}
                        <n.icon className={cn('size-[18px] shrink-0', isActive ? 'text-primary' : 'text-fg-3 group-hover:text-fg-2')} />
                        {!collapsed && <span className="truncate">{n.label}</span>}
                      </>
                    )}
                  </NavLink>
                )
                return collapsed ? <Tip key={n.to} content={n.label} side="right">{link}</Tip> : link
              })}
            </div>
          </div>
        ))}
      </div>
      {!collapsed && <div className="shrink-0 border-t border-line px-5 py-3 text-[11px] text-fg-3">Built by <span className="font-medium text-fg-2">{AUTHOR}</span></div>}
    </nav>
  )
}

function CommandPalette() {
  const open = useUI((s) => s.commandOpen)
  const setOpen = useUI((s) => s.setCommandOpen)
  const toggleTheme = useUI((s) => s.toggleTheme)
  const nav = useNavigate()
  const { data: bank } = useBank()
  const [q, setQ] = useState('')
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen(!open) }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [open, setOpen])
  const go = (to: string) => { setOpen(false); setQ(''); nav(to) }
  const matches = useMemo(() => (q.length < 3 || !bank) ? [] : bank.filter((b) => b.question.toLowerCase().includes(q.toLowerCase())).slice(0, 6), [q, bank])
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[95] grid place-items-start bg-black/50 px-4 pt-[12vh] backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)}>
          <motion.div initial={{ y: -8, scale: 0.98 }} animate={{ y: 0, scale: 1 }} exit={{ y: -8, scale: 0.98 }} className="mx-auto w-full max-w-xl" onClick={(e) => e.stopPropagation()}>
            <Command label="Command palette" className="overflow-hidden rounded-2xl border border-line bg-card shadow-2xl" shouldFilter={!matches.length || q.length < 3}>
              <div className="flex items-center gap-3 border-b border-line px-4">
                <Search className="size-4 text-fg-3" />
                <Command.Input autoFocus value={q} onValueChange={setQ} placeholder="Search pages, actions or questions…" className="h-12 flex-1 bg-transparent text-sm outline-none placeholder:text-fg-3" />
                <Kbd>Esc</Kbd>
              </div>
              <Command.List className="max-h-[50vh] overflow-y-auto p-2 [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-fg-3">
                <Command.Empty className="px-3 py-6 text-center text-sm text-fg-3">No results.</Command.Empty>
                {matches.length > 0 && (
                  <Command.Group heading="Questions">
                    {matches.map((m) => (
                      <Command.Item key={m.id} value={`q-${m.id}`} onSelect={() => go(`/app/questions?q=${encodeURIComponent(m.question.slice(0, 40))}`)} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm aria-selected:bg-card-2">
                        <span className="truncate">{m.question}</span><Badge>{m.category}</Badge>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
                <Command.Group heading="Actions">
                  <Command.Item onSelect={() => go('/app/new')} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm aria-selected:bg-card-2">Start a new interview</Command.Item>
                  <Command.Item onSelect={() => go('/app/pressure')} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm aria-selected:bg-card-2">Start Pressure Mode</Command.Item>
                  <Command.Item onSelect={() => { toggleTheme(); setOpen(false) }} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm aria-selected:bg-card-2">Toggle theme</Command.Item>
                </Command.Group>
                <Command.Group heading="Go to">
                  {NAV.map((n) => (
                    <Command.Item key={n.to} onSelect={() => go(n.to)} className="flex cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm aria-selected:bg-card-2">
                      <n.icon className="size-4 text-fg-3" />{n.label}
                    </Command.Item>
                  ))}
                </Command.Group>
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Notifications() {
  const { data: interviews = [] } = useInterviews()
  const { data: plans = [] } = usePlans()
  const { data: ach = {} } = useAchievements()
  const items = useMemo(() => {
    const out: { title: string; body: string; to: string }[] = []
    const today = new Date().toDateString()
    if (!interviews.some((r) => new Date(r.created_at).toDateString() === today)) out.push({ title: 'Daily practice', body: 'You haven’t practised today. A 10-minute session keeps your streak alive.', to: '/app/arena' })
    const plan = plans[0]
    const pending = plan?.days.find((d) => !d.done)
    if (pending) out.push({ title: `Study plan · Day ${pending.day}`, body: pending.focus, to: '/app/plan' })
    const recent = Object.entries(ach).sort((a, b) => b[1].localeCompare(a[1]))[0]
    if (recent && Date.now() - new Date(recent[1]).getTime() < 3 * 864e5) {
      const def = ACHIEVEMENTS.find((a) => a.code === recent[0])
      if (def) out.push({ title: 'Achievement unlocked', body: def.title, to: '/app/achievements' })
    }
    const last = interviews.find((r) => r.completed_at)
    if (last) out.push({ title: 'Latest report ready', body: `${last.config.role} · ${Math.round(last.overall)}/100`, to: `/app/report/${last.id}` })
    return out
  }, [interviews, plans, ach])
  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <Button variant="ghost" size="icon" aria-label="Notifications" className="relative">
          <Bell />
          {items.length > 0 && <span className="absolute right-2.5 top-2.5 size-2 rounded-full bg-primary ring-2 ring-bg" />}
        </Button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} className="z-[70] w-80 rounded-2xl border border-line bg-card p-2 shadow-2xl">
          <div className="px-3 py-2 text-sm font-semibold">Notifications</div>
          {items.length === 0 ? <p className="px-3 pb-3 text-sm text-fg-3">You’re all caught up.</p> : items.map((n, i) => (
            <Popover.Close asChild key={i}>
              <Link to={n.to} className="block rounded-xl px-3 py-2.5 transition hover:bg-card-2">
                <div className="text-sm font-medium">{n.title}</div>
                <div className="mt-0.5 line-clamp-2 text-xs text-fg-2">{n.body}</div>
              </Link>
            </Popover.Close>
          ))}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}

function UserMenu() {
  const { profile, user, guest, signOut } = useAuth()
  const nav = useNavigate()
  const name = profile?.full_name || user?.email || 'Guest'
  const initials = name.split(/\s+/).map((p) => p[0]).join('').slice(0, 2).toUpperCase()
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button className="flex items-center gap-2 rounded-xl p-1 pr-2 transition hover:bg-card-2" aria-label="Account menu">
          {profile?.avatar_url ? <img src={profile.avatar_url} alt="" className="size-8 rounded-lg object-cover" /> :
            <span className="grid size-8 place-items-center rounded-lg bg-[linear-gradient(135deg,var(--primary),var(--cyan))] text-xs font-semibold text-white">{initials || 'G'}</span>}
          <span className="hidden max-w-28 truncate text-sm font-medium md:block">{firstName(name)}</span>
        </button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="end" sideOffset={8} className="z-[70] min-w-56 rounded-2xl border border-line bg-card p-1.5 shadow-2xl">
          <div className="px-3 py-2">
            <div className="truncate text-sm font-medium">{name}</div>
            <div className="truncate text-xs text-fg-3">{guest ? 'Guest session · stored on this device' : user?.email}</div>
          </div>
          <DropdownMenu.Separator className="my-1 h-px bg-line" />
          <DropdownMenu.Item onSelect={() => nav('/app/settings')} className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm outline-none data-[highlighted]:bg-card-2"><User className="size-4" />Profile & settings</DropdownMenu.Item>
          {guest && <DropdownMenu.Item onSelect={() => nav('/signup')} className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-primary outline-none data-[highlighted]:bg-card-2">Create a free account</DropdownMenu.Item>}
          <DropdownMenu.Item onSelect={async () => { await signOut(); nav('/') }} className="flex cursor-pointer items-center gap-2 rounded-lg px-3 py-2 text-sm text-danger outline-none data-[highlighted]:bg-card-2"><LogOut className="size-4" />Sign out</DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}

export function AppShell() {
  const collapsed = useUI((s) => s.sidebarCollapsed)
  const toggle = useUI((s) => s.toggleSidebar)
  const theme = useUI((s) => s.theme)
  const toggleTheme = useUI((s) => s.toggleTheme)
  const setCmd = useUI((s) => s.setCommandOpen)
  const [mobile, setMobile] = useState(false)
  const loc = useLocation()
  useEffect(() => setMobile(false), [loc.pathname])

  return (
    <div className="flex min-h-screen bg-bg">
      <aside className={cn('sticky top-0 hidden h-screen shrink-0 border-r border-line bg-bg-2/60 transition-[width] duration-300 lg:block', collapsed ? 'w-[72px]' : 'w-[248px]')}>
        <Sidebar collapsed={collapsed} />
        <button onClick={toggle} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute -right-3 top-20 grid size-6 place-items-center rounded-full border border-line bg-card text-fg-3 shadow-card transition hover:text-fg">
          <ChevronsLeft className={cn('size-3.5 transition', collapsed && 'rotate-180')} />
        </button>
      </aside>
      <AnimatePresence>
        {mobile && (
          <>
            <motion.div className="fixed inset-0 z-50 bg-black/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setMobile(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-50 w-[272px] border-r border-line bg-bg-2 lg:hidden" initial={{ x: -280 }} animate={{ x: 0 }} exit={{ x: -280 }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}>
              <button className="absolute right-3 top-4 rounded-lg p-1.5 text-fg-3 hover:bg-card-2" onClick={() => setMobile(false)} aria-label="Close menu"><X className="size-4" /></button>
              <Sidebar collapsed={false} onNavigate={() => setMobile(false)} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glass sticky top-0 z-40 flex h-16 items-center gap-3 border-b border-line px-4 md:px-6">
          <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setMobile(true)} aria-label="Open menu"><Menu /></Button>
          <button onClick={() => setCmd(true)} className="flex h-9 w-full max-w-md items-center gap-2.5 rounded-xl border border-line bg-card-2 px-3 text-sm text-fg-3 transition hover:border-line-strong" aria-label="Search">
            <Search className="size-4" /><span className="flex-1 truncate text-left">Search questions, pages, actions…</span><span className="hidden sm:flex gap-1"><Kbd>Ctrl</Kbd><Kbd>K</Kbd></span>
          </button>
          <div className="ml-auto flex items-center gap-1">
            <Tip content={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
              <Button variant="ghost" size="icon" onClick={toggleTheme} aria-label="Toggle theme">{theme === 'dark' ? <Sun /> : <Moon />}</Button>
            </Tip>
            <Notifications />
            <UserMenu />
          </div>
        </header>
        <main className="min-w-0 flex-1">
          <AnimatePresence mode="wait">
            <motion.div key={loc.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22, ease: 'easeOut' }}>
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <CommandPalette />
    </div>
  )
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: string; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
      <div>
        {eyebrow && <div className="mb-2">{eyebrow}</div>}
        <h1 className="text-2xl font-semibold tracking-tight md:text-[28px]">{title}</h1>
        {description && <p className="mt-1.5 max-w-2xl text-sm text-fg-2">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Page({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn('mx-auto w-full max-w-[1320px] px-4 py-6 md:px-8 md:py-8', className)}>{children}</div>
}
