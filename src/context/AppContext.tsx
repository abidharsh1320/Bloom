import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, initializeDatabase } from '../database/db'
import { updateSettings as persistSettings } from '../database/repositories'
import type { Settings } from '../types/models'
import { NOTIFICATION_LIMITATIONS } from '../utils/constants'
import { toDateKey } from '../utils/dates'

export interface Toast {
  id: string
  title: string
  message?: string
  tone?: 'success' | 'info' | 'warning' | 'error'
}

interface AppContextValue {
  settings: Settings | null
  ready: boolean
  error: string | null
  updateSettings: (patch: Partial<Settings>) => Promise<void>
  toasts: Toast[]
  addToast: (toast: Omit<Toast, 'id'>) => void
  dismissToast: (id: string) => void
  refreshKey: number
}

const AppContext = createContext<AppContextValue | null>(null)

function applyTheme(theme: Settings['theme']) {
  const root = document.documentElement
  const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches
  const dark = theme === 'dark' || (theme === 'system' && prefersDark)
  root.classList.toggle('dark', dark)
  const meta = document.querySelector('meta[name="theme-color"]')
  if (meta) meta.setAttribute('content', dark ? '#17141d' : '#7d58a7')
}

export function AppProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [refreshKey, setRefreshKey] = useState(0)
  const settings = useLiveQuery(() => db.settings.get('app'), [], undefined)
  const firedRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    let mounted = true
    initializeDatabase()
      .then(() => {
        if (mounted) setReady(true)
      })
      .catch((err: unknown) => {
        if (mounted) {
          setError(err instanceof Error ? err.message : 'Bloom could not open local storage.')
          setReady(true)
        }
      })
    return () => {
      mounted = false
    }
  }, [])

  useEffect(() => {
    if (!settings) return
    applyTheme(settings.theme)
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const listener = () => {
      if (settings.theme === 'system') applyTheme('system')
    }
    media.addEventListener('change', listener)
    return () => media.removeEventListener('change', listener)
  }, [settings])

  const addToast = useCallback((toast: Omit<Toast, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`
    setToasts((current) => [...current.slice(-3), { ...toast, id }])
    window.setTimeout(() => {
      setToasts((current) => current.filter((item) => item.id !== id))
    }, 5200)
  }, [])

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((item) => item.id !== id))
  }, [])

  const updateSettings = useCallback(async (patch: Partial<Settings>) => {
    await persistSettings(patch)
    setRefreshKey((value) => value + 1)
  }, [])

  // In-app reminder fallback. Browser notifications are optional and best-effort.
  useEffect(() => {
    if (!settings?.onboarded || settings.reminders.length === 0) return
    const check = () => {
      const now = new Date()
      const day = now.getDay()
      const time = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      const dateKey = toDateKey(now)
      for (const reminder of settings.reminders) {
        if (!reminder.enabled || reminder.time !== time || !reminder.days.includes(day)) continue
        const key = `${dateKey}-${reminder.id}-${time}`
        if (firedRef.current.has(key)) continue
        firedRef.current.add(key)
        addToast({
          title: reminder.title,
          message: 'A gentle reminder from Bloom. You can adjust reminders in Settings.',
          tone: 'info',
        })
        if (
          settings.notificationsEnabled &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification('Bloom', {
              body: reminder.title,
              icon: './pwa-192x192.png',
              tag: key,
            })
          } catch {
            // In-app toast already provided the fallback.
          }
        }
      }
    }
    check()
    const timer = window.setInterval(check, 30_000)
    return () => window.clearInterval(timer)
  }, [settings, addToast])

  const value = useMemo<AppContextValue>(
    () => ({
      settings: settings ?? null,
      ready,
      error,
      updateSettings,
      toasts,
      addToast,
      dismissToast,
      refreshKey,
    }),
    [settings, ready, error, updateSettings, toasts, addToast, dismissToast, refreshKey],
  )

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>
}

export function useApp() {
  const context = useContext(AppContext)
  if (!context) throw new Error('useApp must be used inside AppProvider')
  return context
}

export function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!('Notification' in window)) return Promise.resolve('denied')
  return Notification.requestPermission()
}

export const notificationLimitations = NOTIFICATION_LIMITATIONS
