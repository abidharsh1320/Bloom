import {
  Activity,
  BarChart3,
  CalendarHeart,
  ClipboardList,
  Droplets,
  FileText,
  HeartHandshake,
  LayoutDashboard,
  Lightbulb,
  MoonStar,
  NotebookPen,
  Settings,
  ShieldCheck,
  Smile,
  Sparkles,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react'
import type { ModuleSettings } from '../types/models'

export interface NavItem {
  to: string
  label: string
  icon: LucideIcon
  module?: keyof ModuleSettings
  sensitive?: boolean
  end?: boolean
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Daily care',
    items: [
      { to: '/', label: 'Today', icon: LayoutDashboard, end: true },
      { to: '/nutrition', label: 'Food & nutrition', icon: UtensilsCrossed, module: 'nutrition' },
      { to: '/activity', label: 'Movement', icon: Activity, module: 'activity' },
      { to: '/hydration', label: 'Hydration', icon: Droplets, module: 'hydration' },
      { to: '/sleep', label: 'Sleep & recovery', icon: MoonStar, module: 'sleep' },
      { to: '/mood', label: 'Mood & emotions', icon: Smile, module: 'mood' },
      { to: '/habits', label: 'Habits & routines', icon: HeartHandshake, module: 'habits' },
      { to: '/journal', label: 'Personal journal', icon: NotebookPen, module: 'journal' },
      { to: '/observations', label: 'Observations', icon: Sparkles, module: 'wellness', sensitive: true },
      { to: '/calendar', label: 'Personal calendar', icon: CalendarHeart, module: 'calendar', sensitive: true },
    ],
  },
  {
    label: 'Understand',
    items: [
      { to: '/analytics', label: 'Analytics', icon: BarChart3, module: 'analytics' },
      { to: '/insights', label: 'Insights', icon: Lightbulb, module: 'insights' },
      { to: '/reports', label: 'Yearly report', icon: FileText, module: 'reports' },
      { to: '/appointments', label: 'Appointment notes', icon: ClipboardList, module: 'appointments', sensitive: true },
    ],
  },
  {
    label: 'You',
    items: [
      { to: '/settings', label: 'Settings', icon: Settings },
      { to: '/privacy', label: 'Privacy & data', icon: ShieldCheck },
    ],
  },
]

export function isNavItemVisible(
  item: NavItem,
  modules: ModuleSettings,
  sensitiveHidden: boolean,
): boolean {
  if (item.module && !modules[item.module]) return false
  if (item.sensitive && sensitiveHidden) return false
  return true
}

export const MOBILE_PRIMARY: NavItem[] = [
  { to: '/', label: 'Today', icon: LayoutDashboard, end: true },
  { to: '/nutrition', label: 'Food', icon: UtensilsCrossed, module: 'nutrition' },
  { to: '/activity', label: 'Move', icon: Activity, module: 'activity' },
  { to: '/habits', label: 'Habits', icon: HeartHandshake, module: 'habits' },
]
