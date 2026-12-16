import { useQueryClient } from '@tanstack/react-query'
import { motion } from 'framer-motion'
import { Award, BarChart3, Brain, CalendarDays, Code2, Database, Flame, Lock, Medal, Rocket, Star, Trophy, Zap } from 'lucide-react'
import { useEffect, useMemo, type ReactNode } from 'react'
import { Page, PageHeader } from '@/components/layout/AppShell'
import { Badge, Card, Counter, Progress } from '@/components/ui/primitives'
import { useAchievements, useInterviews, usePracticeLogs } from '@/hooks/useData'
import { ACHIEVEMENTS, activityDays, streak, xp } from '@/lib/analytics'
import { repo } from '@/lib/repo'
import { cn, fmtDate } from '@/lib/utils'

const ICON: Record<string, ReactNode> = {
  first_interview: <Rocket />, sql_specialist: <Database />, python_pro: <Code2 />, ml_explorer: <Brain />, consistency: <CalendarDays />,
  pressure: <Flame />, streak7: <Zap />, personal_best: <Star />, eighty: <Medal />, ten: <Trophy />,
}

const LEVELS = [0, 250, 600, 1100, 1800, 2700, 3800, 5200, 7000, 9500]
const TITLES = ['Newcomer', 'Practitioner', 'Contender', 'Prepared', 'Confident', 'Sharp', 'Polished', 'Expert', 'Elite', 'Legend']

export default function Achievements() {
  const qc = useQueryClient()
  const { data: records = [] } = useInterviews()
  const { data: practice = [] } = usePracticeLogs()
  const { data: unlocked = {} } = useAchievements()
  const st = useMemo(() => streak(activityDays(records, practice)), [records, practice])
  const points = xp(records.filter((r) => r.completed_at), practice.reduce((a, p) => a + p.count, 0))
  const level = LEVELS.filter((l) => points >= l).length - 1
  const nextAt = LEVELS[level + 1]
  const pct = nextAt ? ((points - LEVELS[level]) / (nextAt - LEVELS[level])) * 100 : 100

  // Catch up on anything earned but not yet recorded (e.g. practice streaks).
  useEffect(() => {
    if (!records.length) return
    const missing = ACHIEVEMENTS.filter((a) => !unlocked[a.code] && a.test(records, st))
    if (!missing.length) return
    void Promise.all(missing.map((a) => repo().unlockAchievement(a.code))).then(() => qc.invalidateQueries({ queryKey: ['achievements'] }))
  }, [records, st, unlocked, qc])

  const earned = ACHIEVEMENTS.filter((a) => unlocked[a.code]).length

  return (
    <Page>
      <PageHeader title="Achievements" description="Milestones earned from your real interview results and practice. No points for just showing up." />

      <Card className="relative mb-6 overflow-hidden p-6">
        <div className="aurora pointer-events-none absolute inset-0 opacity-30" />
        <div className="relative grid items-center gap-6 md:grid-cols-[auto_1fr_auto]">
          <div className="grid size-20 place-items-center rounded-2xl bg-[linear-gradient(135deg,var(--primary),var(--cyan))] text-white shadow-[0_10px_40px_-12px_var(--primary)]">
            <div className="text-center"><div className="text-[10px] uppercase tracking-wider opacity-80">Level</div><div className="font-display text-3xl font-semibold leading-none">{level + 1}</div></div>
          </div>
          <div>
            <div className="text-xl font-semibold">{TITLES[level]}</div>
            <div className="mt-1 text-sm text-fg-2"><Counter value={points} /> XP{nextAt ? ` · ${nextAt - points} XP to level ${level + 2}` : ' · max level'}</div>
            <Progress value={pct} className="mt-3 max-w-md" />
            <p className="mt-2 text-xs text-fg-3">XP: 50 per completed interview + its score, 5 per drill question.</p>
          </div>
          <div className="flex gap-6 text-center">
            <div><div className="font-display text-2xl font-semibold">{earned}/{ACHIEVEMENTS.length}</div><div className="text-xs text-fg-3">Earned</div></div>
            <div><div className="font-display text-2xl font-semibold">{st}</div><div className="text-xs text-fg-3">Day streak</div></div>
          </div>
        </div>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {ACHIEVEMENTS.map((a, i) => {
          const at = unlocked[a.code]
          return (
            <motion.div key={a.code} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}>
              <Card className={cn('h-full p-5', !at && 'opacity-70')}>
                <div className={cn('grid size-12 place-items-center rounded-2xl [&_svg]:size-6', at ? 'bg-[linear-gradient(135deg,var(--primary),var(--cyan))] text-white' : 'border border-line bg-card-2 text-fg-3')}>
                  {at ? ICON[a.code] ?? <Award /> : <Lock />}
                </div>
                <div className="mt-4 font-semibold">{a.title}</div>
                <p className="mt-1 text-sm text-fg-2">{a.desc}</p>
                <div className="mt-3">{at ? <Badge tone="success">Earned {fmtDate(at, { month: 'short', day: 'numeric', year: 'numeric' })}</Badge> : <Badge>Locked</Badge>}</div>
              </Card>
            </motion.div>
          )
        })}
      </div>

      <p className="mt-6 flex items-center gap-2 text-xs text-fg-3"><BarChart3 className="size-3.5" />Topic-based achievements count answers whose topic matches the subject (e.g. joins, window functions and CTEs count toward SQL).</p>
    </Page>
  )
}
