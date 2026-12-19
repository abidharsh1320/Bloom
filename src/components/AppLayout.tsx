import { useEffect, useMemo, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import {
  Bell,
  ChevronRight,
  Menu,
  Moon,
  Plus,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { Brand, BloomMark } from './Brand'
import { isNavItemVisible, MOBILE_PRIMARY, NAV_GROUPS } from './navigation'
import { QuickAdd } from './QuickAdd'
import { ToastViewport } from './ToastViewport'
import { formatFriendlyDate, greetingForHour } from '../utils/dates'
import { APP_TAGLINE } from '../utils/constants'

function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const { settings } = useApp()
  if (!settings) return null
  return (
    <div className="flex h-full flex-col">
      <div className="px-5 pb-5 pt-6">
        <Brand />
      </div>
      <nav className="no-scrollbar min-h-0 flex-1 overflow-y-auto px-3 pb-4" aria-label="Main navigation">
        {NAV_GROUPS.map((group) => {
          const items = group.items.filter((item) =>
            isNavItemVisible(item, settings.modules, settings.sensitiveHidden),
          )
          if (items.length === 0) return null
          return (
            <div key={group.label} className="mb-5">
              <p className="mb-1.5 px-3 text-[10px] font-bold uppercase tracking-[0.16em] text-muted">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {items.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      `nav-link ${isActive ? 'nav-link-active' : ''}`
                    }
                  >
                    <item.icon size={18} strokeWidth={1.9} />
                    <span className="truncate">{item.label}</span>
                    {item.sensitive && (
                      <span className="ml-auto h-1.5 w-1.5 rounded-full bg-blush-300" title="Private module" />
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          )
        })}
      </nav>
      <div className="border-t border-app p-3">
        <div className="rounded-2xl bg-surface-2 p-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sage-100 text-sage-700 dark:bg-sage-900/40 dark:text-sage-200">
              <ShieldCheck size={14} />
            </span>
            <p className="text-[11px] font-semibold text-app">Private by design</p>
          </div>
          <p className="mt-2 text-[11px] leading-relaxed text-muted">
            Your wellness records stay in this browser. Create a backup when it suits you.
          </p>
          <Link
            to="/privacy"
            onClick={onNavigate}
            className="mt-2 inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary-app"
          >
            Manage data <ChevronRight size={12} />
          </Link>
        </div>
      </div>
    </div>
  )
}

function ScrollToTop() {
  const location = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [location.pathname])
  return null
}

export function AppLayout() {
  const { settings, updateSettings } = useApp()
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const location = useLocation()

  const currentLabel = useMemo(() => {
    for (const group of NAV_GROUPS) {
      const item = group.items.find((entry) =>
        entry.end ? entry.to === location.pathname : location.pathname.startsWith(entry.to),
      )
      if (item) return item.label
    }
    return 'Bloom'
  }, [location.pathname])

  if (!settings) return null

  const mobilePrimary = MOBILE_PRIMARY.filter((item) =>
    isNavItemVisible(item, settings.modules, settings.sensitiveHidden),
  )

  const toggleTheme = () => {
    const next = settings.theme === 'dark' ? 'light' : 'dark'
    void updateSettings({ theme: next })
  }

  return (
    <div className="min-h-svh">
      <ScrollToTop />
      <a
        href="#main-content"
        className="fixed left-3 top-3 z-[120] -translate-y-24 rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-white focus:translate-y-0"
      >
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-[268px] border-r border-app bg-surface/80 backdrop-blur-xl lg:block">
        <SidebarContent />
      </aside>

      {/* Mobile drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-[70] lg:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-ink-950/40 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
            aria-label="Close menu"
          />
          <div className="absolute inset-y-0 left-0 w-[82%] max-w-[310px] animate-fade-in border-r border-app bg-surface shadow-lift">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="btn-icon absolute right-3 top-3 z-10"
              aria-label="Close menu"
            >
              <X size={19} />
            </button>
            <SidebarContent onNavigate={() => setMobileMenuOpen(false)} />
          </div>
        </div>
      )}

      <div className="lg:pl-[268px]">
        {/* Mobile header */}
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-app bg-surface/85 px-4 py-3 backdrop-blur-xl lg:hidden">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="btn-icon -ml-1"
              aria-label="Open menu"
            >
              <Menu size={20} />
            </button>
            <Link to="/" className="flex items-center gap-2">
              <BloomMark size={30} />
              <span className="font-display text-xl font-semibold tracking-tight">Bloom</span>
            </Link>
          </div>
          <div className="flex items-center gap-0.5">
            <button type="button" onClick={toggleTheme} className="btn-icon" aria-label="Toggle theme">
              {settings.theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <Link to="/settings" className="focus-ring ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-gradient-lavender text-xs font-bold text-white">
              {settings.displayName ? settings.displayName.charAt(0).toUpperCase() : 'B'}
            </Link>
          </div>
        </header>

        {/* Desktop top bar */}
        <header className="sticky top-0 z-30 hidden border-b border-app bg-surface/70 px-8 py-3 backdrop-blur-xl lg:flex lg:items-center lg:justify-between xl:px-10">
          <div>
            <div className="flex items-center gap-2 text-xs text-muted">
              <span>{formatFriendlyDate()}</span>
              <span className="h-1 w-1 rounded-full bg-current opacity-40" />
              <span>{currentLabel}</span>
            </div>
            <p className="mt-0.5 text-[13px] font-medium text-soft">
              {greetingForHour()}
              {settings.displayName ? `, ${settings.displayName}` : ''}. {APP_TAGLINE}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to="/settings"
              className="btn-icon border border-app bg-surface"
              aria-label="Reminders"
              title="Reminders"
            >
              <Bell size={17} />
            </Link>
            <button type="button" onClick={toggleTheme} className="btn-icon border border-app bg-surface" aria-label="Toggle theme">
              {settings.theme === 'dark' ? <Sun size={17} /> : <Moon size={17} />}
            </button>
            <button type="button" onClick={() => setQuickAddOpen(true)} className="btn btn-primary ml-1">
              <Plus size={16} />
              Quick log
            </button>
            <Link
              to="/settings"
              className="focus-ring ml-1 flex h-9 w-9 items-center justify-center rounded-full bg-gradient-lavender text-xs font-bold text-white ring-2 ring-white dark:ring-ink-800"
              aria-label="Profile and settings"
            >
              {settings.displayName ? settings.displayName.charAt(0).toUpperCase() : 'B'}
            </Link>
          </div>
        </header>

        <main id="main-content" className="mx-auto w-full max-w-[1480px] px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:px-8 lg:pb-12 xl:px-10">
          <div key={location.pathname} className="animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav
        className="fixed inset-x-0 bottom-0 z-40 border-t border-app bg-surface/95 pb-safe backdrop-blur-xl lg:hidden"
        aria-label="Mobile navigation"
      >
        <div className="mx-auto flex max-w-lg items-stretch justify-around px-2">
          {mobilePrimary.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `focus-ring flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-[10px] font-semibold transition-colors ${
                  isActive ? 'text-primary-app' : 'text-muted'
                }`
              }
            >
              <item.icon size={20} strokeWidth={1.9} />
              <span className="truncate">{item.label}</span>
            </NavLink>
          ))}
          <button
            type="button"
            onClick={() => setQuickAddOpen(true)}
            className="focus-ring mx-0.5 my-1 flex h-11 w-11 shrink-0 items-center justify-center self-center rounded-full bg-gradient-lavender text-white shadow-glow"
            aria-label="Quick log"
          >
            <Plus size={21} />
          </button>
          <NavLink
            to="/more"
            className={({ isActive }) =>
              `focus-ring flex min-w-0 flex-1 flex-col items-center gap-0.5 rounded-xl px-1 py-2 text-[10px] font-semibold transition-colors ${
                isActive ? 'text-primary-app' : 'text-muted'
              }`
            }
          >
            <Menu size={20} strokeWidth={1.9} />
            <span>More</span>
          </NavLink>
        </div>
      </nav>

      <QuickAdd open={quickAddOpen} onClose={() => setQuickAddOpen(false)} />
      <ToastViewport />
    </div>
  )
}
