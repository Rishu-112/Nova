import {
  Award, BarChart3, BookOpen, Code2, FileText, Flame, GitCompareArrows, History, LayoutDashboard, PlayCircle,
  Plus, Settings, Sparkles, Swords, type LucideIcon,
} from 'lucide-react'

export interface NavItem { to: string; label: string; icon: LucideIcon; group: 'main' | 'practice' | 'insights' | 'account' }

export const NAV: NavItem[] = [
  { to: '/app', label: 'Overview', icon: LayoutDashboard, group: 'main' },
  { to: '/app/new', label: 'New Interview', icon: Plus, group: 'main' },
  { to: '/app/arena', label: 'Practice Arena', icon: Swords, group: 'practice' },
  { to: '/app/pressure', label: 'Pressure Mode', icon: Flame, group: 'practice' },
  { to: '/app/twin', label: 'Interview Twin', icon: GitCompareArrows, group: 'practice' },
  { to: '/app/questions', label: 'Question Bank', icon: BookOpen, group: 'practice' },
  { to: '/app/playground', label: 'Coding Playground', icon: Code2, group: 'practice' },
  { to: '/app/resume', label: 'Resume Manager', icon: FileText, group: 'practice' },
  { to: '/app/history', label: 'Interview History', icon: History, group: 'insights' },
  { to: '/app/replay', label: 'Interview Replay', icon: PlayCircle, group: 'insights' },
  { to: '/app/analytics', label: 'Analytics', icon: BarChart3, group: 'insights' },
  { to: '/app/plan', label: 'AI Study Plan', icon: Sparkles, group: 'insights' },
  { to: '/app/achievements', label: 'Achievements', icon: Award, group: 'insights' },
  { to: '/app/settings', label: 'Settings', icon: Settings, group: 'account' },
]
