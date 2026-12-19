import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Activity as ActivityIcon,
  Bell,
  BellRing,
  Blocks,
  Check,
  Clock,
  Database,
  Droplets,
  EyeOff,
  HeartHandshake,
  LayoutGrid,
  Lightbulb,
  Monitor,
  Moon,
  Palette,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Sun,
  Target,
  Trash2,
  UserRound,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { requestNotificationPermission } from '../context/AppContext'
import { createId } from '../database/repositories'
import type { DashboardWidget, ModuleSettings, Reminder, ThemeMode } from '../types/models'
import {
  DASHBOARD_WIDGET_LABELS,
  MODULE_LABELS,
  NOTIFICATION_LIMITATIONS,
} from '../utils/constants'
import { formatDate } from '../utils/dates'
import {
  Button,
  ConfirmDialog,
  Field,
  InfoNote,
  Modal,
  PageHeader,
  SectionTitle,
  SegmentedControl,
  Toggle,
} from '../components/ui'

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const REMINDER_TYPES: { value: Reminder['type']; label: string }[] = [
  { value: 'water', label: 'Hydration' },
  { value: 'meal', label: 'Meal' },
  { value: 'activity', label: 'Movement' },
  { value: 'sleep', label: 'Wind down / sleep' },
  { value: 'habit', label: 'Habit' },
  { value: 'personal', label: 'Personal' },
]
const ALL_MODULES = Object.keys(MODULE_LABELS) as (keyof ModuleSettings)[]
const ALL_WIDGETS = Object.keys(DASHBOARD_WIDGET_LABELS) as DashboardWidget[]

interface ReminderFormState {
  title: string
  time: string
  type: Reminder['type']
  enabled: boolean
  days: number[]
}

const emptyReminder: ReminderFormState = {
  title: '',
  time: '09:00',
  type: 'personal',
  enabled: true,
  days: [0, 1, 2, 3, 4, 5, 6],
}

function widgetRelevant(widget: DashboardWidget, modules: ModuleSettings): boolean {
  switch (widget) {
    case 'nutrition':
      return modules.nutrition
    case 'hydration':
      return modules.hydration
    case 'activity':
      return modules.activity
    case 'sleep':
      return modules.sleep
    case 'mood':
      return modules.mood
    case 'habits':
      return modules.habits
    case 'journal':
      return modules.journal
    case 'insights':
      return modules.insights
    case 'observations':
      return modules.wellness
    default:
      return true
  }
}

export function SettingsPage() {
  const { settings, updateSettings, addToast } = useApp()

  // Profile draft
  const [nameDraft, setNameDraft] = useState(settings?.displayName ?? '')
  const [savingProfile, setSavingProfile] = useState(false)

  // Goals draft
  const [goalDraft, setGoalDraft] = useState({
    waterMl: String(settings?.goals.waterMl ?? 2000),
    proteinG: String(settings?.goals.proteinG ?? 60),
    fibreG: String(settings?.goals.fibreG ?? 25),
    activityMin: String(settings?.goals.activityMin ?? 30),
    sleepHours: String(settings?.goals.sleepHours ?? 8),
    habitsPerDay: String(settings?.goals.habitsPerDay ?? 3),
    glassSizeMl: String(settings?.glassSizeMl ?? 250),
    bottleSizeMl: String(settings?.bottleSizeMl ?? 750),
  })
  const [goalError, setGoalError] = useState<string | null>(null)
  const [savingGoals, setSavingGoals] = useState(false)

  // Reminders
  const [reminderOpen, setReminderOpen] = useState(false)
  const [editingReminder, setEditingReminder] = useState<Reminder | null>(null)
  const [reminderForm, setReminderForm] = useState<ReminderFormState>(emptyReminder)
  const [reminderError, setReminderError] = useState<string | null>(null)
  const [deleteReminder, setDeleteReminder] = useState<Reminder | null>(null)

  // Notifications
  const [permission, setPermission] = useState<NotificationPermission | 'unsupported'>(() =>
    typeof window !== 'undefined' && 'Notification' in window ? Notification.permission : 'unsupported',
  )
  const [requestingPermission, setRequestingPermission] = useState(false)

  // Sync drafts when settings first load (App gates routes, but keep it resilient).
  const settingsReady = Boolean(settings)
  useEffect(() => {
    if (!settings) return
    setNameDraft(settings.displayName)
    setGoalDraft({
      waterMl: String(settings.goals.waterMl),
      proteinG: String(settings.goals.proteinG),
      fibreG: String(settings.goals.fibreG),
      activityMin: String(settings.goals.activityMin),
      sleepHours: String(settings.goals.sleepHours),
      habitsPerDay: String(settings.goals.habitsPerDay),
      glassSizeMl: String(settings.glassSizeMl),
      bottleSizeMl: String(settings.bottleSizeMl),
    })
    // Only re-sync when the settings record is first loaded (not on every toggle).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsReady])

  useEffect(() => {
    if (typeof window === 'undefined' || !('Notification' in window)) return
    setPermission(Notification.permission)
  }, [settings?.notificationsEnabled])

  const reminders = useMemo(
    () => [...(settings?.reminders ?? [])].sort((a, b) => a.time.localeCompare(b.time)),
    [settings?.reminders],
  )

  if (!settings) return null

  /* --------------------------------- Profile -------------------------------- */

  const saveProfile = async () => {
    setSavingProfile(true)
    try {
      await updateSettings({ displayName: nameDraft.trim().slice(0, 40) })
      addToast({ title: 'Profile saved', message: 'Your name is used only for greetings and reports.', tone: 'success' })
    } finally {
      setSavingProfile(false)
    }
  }

  const setTheme = async (theme: ThemeMode) => {
    await updateSettings({ theme })
  }

  /* ---------------------------------- Goals --------------------------------- */

  const saveGoals = async () => {
    const waterMl = Number(goalDraft.waterMl)
    const proteinG = Number(goalDraft.proteinG)
    const fibreG = Number(goalDraft.fibreG)
    const activityMin = Number(goalDraft.activityMin)
    const sleepHours = Number(goalDraft.sleepHours)
    const habitsPerDay = Number(goalDraft.habitsPerDay)
    const glassSizeMl = Number(goalDraft.glassSizeMl)
    const bottleSizeMl = Number(goalDraft.bottleSizeMl)

    if (!Number.isFinite(waterMl) || waterMl < 250 || waterMl > 10000) return setGoalError('Hydration goal should be between 250 and 10,000 ml.')
    if (!Number.isFinite(proteinG) || proteinG < 0 || proteinG > 400) return setGoalError('Protein goal should be between 0 and 400 g.')
    if (!Number.isFinite(fibreG) || fibreG < 0 || fibreG > 150) return setGoalError('Fibre goal should be between 0 and 150 g.')
    if (!Number.isFinite(activityMin) || activityMin < 0 || activityMin > 600) return setGoalError('Movement goal should be between 0 and 600 minutes.')
    if (!Number.isFinite(sleepHours) || sleepHours < 3 || sleepHours > 16) return setGoalError('Sleep reference should be between 3 and 16 hours.')
    if (!Number.isFinite(habitsPerDay) || habitsPerDay < 0 || habitsPerDay > 30) return setGoalError('Habits per day should be between 0 and 30.')
    if (!Number.isFinite(glassSizeMl) || glassSizeMl < 50 || glassSizeMl > 2000) return setGoalError('Glass size should be between 50 and 2,000 ml.')
    if (!Number.isFinite(bottleSizeMl) || bottleSizeMl < 100 || bottleSizeMl > 4000) return setGoalError('Bottle size should be between 100 and 4,000 ml.')

    setGoalError(null)
    setSavingGoals(true)
    try {
      await updateSettings({
        goals: {
          waterMl: Math.round(waterMl),
          proteinG: Math.round(proteinG),
          fibreG: Math.round(fibreG),
          activityMin: Math.round(activityMin),
          sleepHours: Math.round(sleepHours * 2) / 2,
          habitsPerDay: Math.round(habitsPerDay),
        },
        glassSizeMl: Math.round(glassSizeMl),
        bottleSizeMl: Math.round(bottleSizeMl),
      })
      addToast({ title: 'Goals & quick-add sizes saved', message: 'These are personal references, not medical targets.', tone: 'success' })
    } finally {
      setSavingGoals(false)
    }
  }

  /* --------------------------------- Modules -------------------------------- */

  const toggleModule = async (key: keyof ModuleSettings, value: boolean) => {
    await updateSettings({ modules: { ...settings.modules, [key]: value } })
    addToast({
      title: `${MODULE_LABELS[key].title} ${value ? 'shown' : 'hidden'}`,
      message: value
        ? 'It is now available in navigation and quick log.'
        : 'Its records are kept safely — turn it back on anytime to see them again.',
      tone: 'info',
    })
  }

  const toggleWidget = async (widget: DashboardWidget, value: boolean) => {
    const current = new Set(settings.dashboardWidgets)
    if (value) current.add(widget)
    else current.delete(widget)
    const ordered = ALL_WIDGETS.filter((item) => current.has(item))
    await updateSettings({ dashboardWidgets: ordered })
  }

  /* -------------------------------- Reminders ------------------------------- */

  const openAddReminder = () => {
    setEditingReminder(null)
    setReminderForm(emptyReminder)
    setReminderError(null)
    setReminderOpen(true)
  }

  const openEditReminder = (reminder: Reminder) => {
    setEditingReminder(reminder)
    setReminderForm({
      title: reminder.title,
      time: reminder.time,
      type: reminder.type,
      enabled: reminder.enabled,
      days: reminder.days.length > 0 ? reminder.days : [0, 1, 2, 3, 4, 5, 6],
    })
    setReminderError(null)
    setReminderOpen(true)
  }

  const toggleReminderDay = (day: number) => {
    setReminderForm((current) => ({
      ...current,
      days: current.days.includes(day)
        ? current.days.filter((item) => item !== day)
        : [...current.days, day].sort((a, b) => a - b),
    }))
    setReminderError(null)
  }

  const saveReminder = async () => {
    const title = reminderForm.title.trim()
    if (!title) {
      setReminderError('Give this reminder a short title, e.g. “Refill my water bottle”.')
      return
    }
    if (!/^\d{2}:\d{2}$/.test(reminderForm.time)) {
      setReminderError('Choose a time for this reminder.')
      return
    }
    if (reminderForm.days.length === 0) {
      setReminderError('Choose at least one day of the week.')
      return
    }
    const record: Reminder = {
      id: editingReminder?.id ?? createId(),
      title: title.slice(0, 90),
      time: reminderForm.time,
      type: reminderForm.type,
      enabled: reminderForm.enabled,
      days: [...reminderForm.days].sort((a, b) => a - b),
    }
    const next = editingReminder
      ? settings.reminders.map((item) => (item.id === record.id ? record : item))
      : [...settings.reminders, record]
    await updateSettings({ reminders: next })
    addToast({
      title: editingReminder ? 'Reminder updated' : 'Reminder added',
      message: 'Bloom will show it in-app while open at that time.',
      tone: 'success',
    })
    setReminderOpen(false)
  }

  const toggleReminderEnabled = async (reminder: Reminder) => {
    const next = settings.reminders.map((item) =>
      item.id === reminder.id ? { ...item, enabled: !item.enabled } : item,
    )
    await updateSettings({ reminders: next })
  }

  const removeReminder = async (reminder: Reminder) => {
    await updateSettings({ reminders: settings.reminders.filter((item) => item.id !== reminder.id) })
    addToast({ title: `“${reminder.title}” removed`, tone: 'success' })
    setDeleteReminder(null)
  }

  /* ------------------------------ Notifications ----------------------------- */

  const enableBrowserNotifications = async () => {
    if (permission === 'unsupported') {
      addToast({
        title: 'Browser notifications are not supported here',
        message: 'In-app reminders will still appear whenever Bloom is open.',
        tone: 'warning',
      })
      return
    }
    setRequestingPermission(true)
    try {
      const result = await requestNotificationPermission()
      setPermission(result)
      if (result === 'granted') {
        await updateSettings({ notificationsEnabled: true })
        addToast({
          title: 'Browser notifications enabled',
          message: 'Bloom may now show reminders as system notifications when your browser allows it.',
          tone: 'success',
        })
      } else if (result === 'denied') {
        await updateSettings({ notificationsEnabled: false })
        addToast({
          title: 'Notifications were blocked',
          message: 'You can change this in your browser’s site settings. In-app reminders will keep working while Bloom is open.',
          tone: 'warning',
        })
      } else {
        addToast({ title: 'Permission not granted yet', message: 'In-app reminders remain active while Bloom is open.', tone: 'info' })
      }
    } finally {
      setRequestingPermission(false)
    }
  }

  const toggleNotifications = async (checked: boolean) => {
    if (!checked) {
      await updateSettings({ notificationsEnabled: false })
      addToast({ title: 'Browser notifications turned off', message: 'In-app reminders still appear while Bloom is open.', tone: 'info' })
      return
    }
    if (permission === 'granted') {
      await updateSettings({ notificationsEnabled: true })
      return
    }
    await enableBrowserNotifications()
  }

  /* ---------------------------------- Render -------------------------------- */

  const themeOptions: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
    { value: 'light', label: 'Light', icon: Sun },
    { value: 'dark', label: 'Dark', icon: Moon },
    { value: 'system', label: 'System', icon: Monitor },
  ]

  const permissionLabel =
    permission === 'unsupported'
      ? 'Not supported in this browser'
      : permission === 'granted'
        ? 'Permission granted'
        : permission === 'denied'
          ? 'Blocked in browser settings'
          : 'Not requested yet'

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Settings"
        icon={Target}
        title="Make Bloom feel like yours"
        subtitle="Choose how the app looks, which modules you use, what you are aiming for, and how gently Bloom should nudge you. Everything is stored on this device."
      />

      {/* Profile & appearance */}
      <section className="grid gap-4 xl:grid-cols-2">
        <div className="card p-4 sm:p-5">
          <SectionTitle
            title="Profile & appearance"
            subtitle="Simple preferences — no account needed"
            icon={UserRound}
          />
          <div className="space-y-4">
            <Field label="What should Bloom call you?" optional hint="Used for greetings and the title of your yearly review. Leave blank if you prefer.">
              <div className="flex gap-2">
                <input
                  className="input"
                  placeholder="Your name or nickname"
                  maxLength={40}
                  value={nameDraft}
                  onChange={(event) => setNameDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') void saveProfile()
                  }}
                />
                <Button
                  variant="secondary"
                  loading={savingProfile}
                  disabled={nameDraft.trim() === settings.displayName}
                  onClick={() => void saveProfile()}
                >
                  Save
                </Button>
              </div>
            </Field>

            <div>
              <p className="label flex items-center gap-1.5"><Palette size={13} /> Theme</p>
              <div className="grid grid-cols-3 gap-2">
                {themeOptions.map((option) => {
                  const active = settings.theme === option.value
                  const Icon = option.icon
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => void setTheme(option.value)}
                      aria-pressed={active}
                      className={`focus-ring flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-all ${
                        active
                          ? 'border-lavender-400 bg-primary-soft text-primary-app shadow-soft'
                          : 'border-app bg-surface text-soft hover:bg-surface-2'
                      }`}
                    >
                      <Icon size={16} />
                      {option.label}
                    </button>
                  )
                })}
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                System follows your device’s light or dark appearance and updates automatically.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="label">Week starts on</p>
                <SegmentedControl
                  ariaLabel="Week start day"
                  value={String(settings.weekStartsOn) as '0' | '1'}
                  onChange={(value) => void updateSettings({ weekStartsOn: value === '0' ? 0 : 1 })}
                  options={[
                    { value: '1', label: 'Monday' },
                    { value: '0', label: 'Sunday' },
                  ]}
                />
                <p className="mt-1.5 text-[11px] text-muted">Affects weekly charts, the habit week grid and calendar layout.</p>
              </div>
              <div>
                <p className="label">Units</p>
                <SegmentedControl
                  ariaLabel="Measurement units"
                  value={settings.units}
                  onChange={(value) => void updateSettings({ units: value })}
                  options={[
                    { value: 'metric', label: 'Metric' },
                    { value: 'imperial', label: 'Imperial' },
                  ]}
                />
                <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
                  Your preference is saved with your profile. Hydration and nutrition entries in Bloom use ml and grams.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Goals */}
        <div className="card p-4 sm:p-5">
          <SectionTitle
            title="Personal reference goals"
            subtitle="Gentle guideposts you choose — not medical targets"
            icon={Target}
          />
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Daily water (ml)">
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={250}
                max={10000}
                step={50}
                value={goalDraft.waterMl}
                onChange={(event) => {
                  setGoalDraft((current) => ({ ...current, waterMl: event.target.value }))
                  setGoalError(null)
                }}
              />
            </Field>
            <Field label="Daily protein (g, estimate)">
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={0}
                max={400}
                value={goalDraft.proteinG}
                onChange={(event) => {
                  setGoalDraft((current) => ({ ...current, proteinG: event.target.value }))
                  setGoalError(null)
                }}
              />
            </Field>
            <Field label="Daily fibre (g, estimate)">
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={0}
                max={150}
                value={goalDraft.fibreG}
                onChange={(event) => {
                  setGoalDraft((current) => ({ ...current, fibreG: event.target.value }))
                  setGoalError(null)
                }}
              />
            </Field>
            <Field label="Daily movement (minutes)">
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={0}
                max={600}
                step={5}
                value={goalDraft.activityMin}
                onChange={(event) => {
                  setGoalDraft((current) => ({ ...current, activityMin: event.target.value }))
                  setGoalError(null)
                }}
              />
            </Field>
            <Field label="Sleep reference (hours)">
              <input
                className="input"
                type="number"
                inputMode="decimal"
                min={3}
                max={16}
                step={0.5}
                value={goalDraft.sleepHours}
                onChange={(event) => {
                  setGoalDraft((current) => ({ ...current, sleepHours: event.target.value }))
                  setGoalError(null)
                }}
              />
            </Field>
            <Field label="Habits per day (reference)">
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={0}
                max={30}
                value={goalDraft.habitsPerDay}
                onChange={(event) => {
                  setGoalDraft((current) => ({ ...current, habitsPerDay: event.target.value }))
                  setGoalError(null)
                }}
              />
            </Field>
            <Field label="Quick glass size (ml)" hint="Used for the one-tap glass button on Hydration.">
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={50}
                max={2000}
                step={25}
                value={goalDraft.glassSizeMl}
                onChange={(event) => {
                  setGoalDraft((current) => ({ ...current, glassSizeMl: event.target.value }))
                  setGoalError(null)
                }}
              />
            </Field>
            <Field label="Quick bottle size (ml)" hint="Used for the one-tap bottle button on Hydration.">
              <input
                className="input"
                type="number"
                inputMode="numeric"
                min={100}
                max={4000}
                step={50}
                value={goalDraft.bottleSizeMl}
                onChange={(event) => {
                  setGoalDraft((current) => ({ ...current, bottleSizeMl: event.target.value }))
                  setGoalError(null)
                }}
              />
            </Field>
          </div>
          {goalError && (
            <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">
              {goalError}
            </p>
          )}
          <div className="mt-4 flex justify-end">
            <Button icon={Check} loading={savingGoals} onClick={() => void saveGoals()}>
              Save goals & sizes
            </Button>
          </div>
        </div>
      </section>

      {/* Modules & dashboard widgets */}
      <section className="grid gap-4 xl:grid-cols-2">
        <div className="card p-4 sm:p-5">
          <SectionTitle
            title="Modules"
            subtitle="Show only what is useful to you. Hidden modules keep their records safely."
            icon={Blocks}
          />
          <div className="space-y-1">
            {ALL_MODULES.map((key) => {
              const info = MODULE_LABELS[key]
              return (
                <div key={key} className="rounded-2xl px-3 py-2.5 transition-colors hover:bg-surface-2">
                  <Toggle
                    checked={settings.modules[key]}
                    onChange={(checked) => void toggleModule(key, checked)}
                    label={info.title}
                    description={info.description}
                  />
                </div>
              )
            })}
          </div>
          <InfoNote tone="neutral" className="mt-4">
            The personal calendar is optional and off by default. Turning off a module only hides it from navigation, quick log and the dashboard — nothing is deleted.
          </InfoNote>
        </div>

        <div className="card p-4 sm:p-5">
          <SectionTitle
            title="Dashboard widgets"
            subtitle="Choose what appears on your Today page"
            icon={LayoutGrid}
          />
          <div className="space-y-1">
            {ALL_WIDGETS.map((widget) => {
              const info = DASHBOARD_WIDGET_LABELS[widget]
              const relevant = widgetRelevant(widget, settings.modules)
              const enabled = settings.dashboardWidgets.includes(widget)
              return (
                <div key={widget} className="rounded-2xl px-3 py-2.5 transition-colors hover:bg-surface-2">
                  <Toggle
                    checked={enabled && relevant}
                    onChange={(checked) => void toggleWidget(widget, checked)}
                    disabled={!relevant}
                    label={info.title}
                    description={
                      relevant
                        ? info.description
                        : `${info.description} · needs its module turned on above`
                    }
                  />
                </div>
              )
            })}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-muted">
            You can also rearrange the dashboard anytime with the “Customise” button on the Today page.
          </p>
        </div>
      </section>

      {/* Reminders */}
      <section className="card p-4 sm:p-5" id="reminders">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <SectionTitle
            title="Gentle reminders"
            subtitle="In-app nudges appear while Bloom is open. Browser notifications are optional and best-effort."
            icon={BellRing}
          />
          <Button icon={Plus} size="sm" onClick={openAddReminder}>
            New reminder
          </Button>
        </div>

        <div className="mb-5 grid gap-3 lg:grid-cols-[1.1fr_.9fr]">
          <div className="rounded-2xl border border-app bg-surface-2 p-4">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-semibold text-app">Browser notifications</p>
                <p className="mt-0.5 text-xs leading-relaxed text-muted">
                  Status: <span className="font-semibold text-soft">{permissionLabel}</span>
                  {settings.notificationsEnabled && permission === 'granted' ? ' · enabled' : ''}
                </p>
              </div>
              {permission === 'granted' ? (
                <Toggle
                  checked={settings.notificationsEnabled}
                  onChange={(checked) => void toggleNotifications(checked)}
                  label="Use system notifications"
                />
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  icon={Bell}
                  loading={requestingPermission}
                  disabled={permission === 'unsupported' || permission === 'denied'}
                  onClick={() => void enableBrowserNotifications()}
                >
                  {permission === 'denied' ? 'Blocked in browser' : 'Enable notifications'}
                </Button>
              )}
            </div>
            {permission === 'denied' && (
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                Notifications are blocked for this site in your browser settings. In-app reminders still work while Bloom is open.
              </p>
            )}
          </div>
          <InfoNote tone="neutral" icon={Bell}>
            {NOTIFICATION_LIMITATIONS}
          </InfoNote>
        </div>

        {reminders.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-app bg-surface-2/50 px-5 py-8 text-center">
            <Bell size={22} className="mx-auto mb-2.5 text-muted" />
            <p className="text-sm font-semibold">No reminders yet</p>
            <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
              Add a gentle nudge for a water refill, a pause to eat, winding down or a personal check-in. Reminders are private and stay on this device.
            </p>
            <Button className="mt-4" icon={Plus} size="sm" onClick={openAddReminder}>
              Add your first reminder
            </Button>
          </div>
        ) : (
          <div className="space-y-2">
            {reminders.map((reminder) => (
              <div
                key={reminder.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-app bg-surface-2/60 px-3.5 py-3"
              >
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-app">
                    <Clock size={17} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-app">{reminder.title}</p>
                    <p className="mt-0.5 text-[11px] text-muted">
                      {reminder.time} · {REMINDER_TYPES.find((type) => type.value === reminder.type)?.label ?? 'Personal'} ·{' '}
                      {reminder.days.length === 7
                        ? 'Every day'
                        : reminder.days.length === 5 && [1, 2, 3, 4, 5].every((day) => reminder.days.includes(day))
                          ? 'Weekdays'
                          : reminder.days.map((day) => DAY_LABELS[day]).join(', ')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={reminder.enabled}
                    aria-label={`${reminder.enabled ? 'Pause' : 'Resume'} reminder ${reminder.title}`}
                    onClick={() => void toggleReminderEnabled(reminder)}
                    className={`focus-ring relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                      reminder.enabled ? 'bg-lavender-500' : 'border border-app bg-surface-3'
                    }`}
                  >
                    <span
                      className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform ${
                        reminder.enabled ? 'translate-x-[23px]' : 'translate-x-[3px]'
                      }`}
                    />
                  </button>
                  <button type="button" onClick={() => openEditReminder(reminder)} className="btn-icon h-8 w-8" aria-label={`Edit reminder ${reminder.title}`} title="Edit">
                    <Pencil size={14} />
                  </button>
                  <button type="button" onClick={() => setDeleteReminder(reminder)} className="btn-icon h-8 w-8 hover:text-red-600" aria-label={`Delete reminder ${reminder.title}`} title="Delete">
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Privacy & experience */}
      <section className="grid gap-4 xl:grid-cols-2">
        <div className="card p-4 sm:p-5">
          <SectionTitle
            title="Discretion & reflection"
            subtitle="A little extra privacy when you need it"
            icon={ShieldCheck}
          />
          <div className="space-y-4">
            <Toggle
              checked={settings.sensitiveHidden}
              onChange={async (checked) => {
                await updateSettings({ sensitiveHidden: checked })
                addToast({
                  title: checked ? 'Sensitive modules hidden' : 'Sensitive modules shown again',
                  message: checked
                    ? 'Observations, personal calendar and appointment notes are hidden from navigation. Your records are unchanged.'
                    : 'Observations, calendar and appointment notes are visible in navigation again.',
                  tone: 'info',
                })
              }}
              label="Hide sensitive modules in navigation"
              description="Hides Observations, Personal calendar and Appointment notes from the sidebar and menu. You can still reach them directly by URL, so use device lock for stronger privacy."
            />
            <div className="divider" />
            <Toggle
              checked={settings.insightsEnabled}
              onChange={async (checked) => {
                await updateSettings({ insightsEnabled: checked })
                addToast({
                  title: checked ? 'Gentle insights turned on' : 'Gentle insights turned off',
                  tone: 'info',
                })
              }}
              label="Gentle insights"
              description="Show local, rule-based reflections on the dashboard and Insights page. No external AI service is used."
            />
            <div className="divider" />
            <div className="flex items-center gap-2 text-xs text-muted">
              <EyeOff size={14} className="shrink-0" />
              <span>The personal calendar also has its own discreet view button inside the module.</span>
            </div>
          </div>
        </div>

        <div className="card p-4 sm:p-5">
          <SectionTitle
            title="Your data & backups"
            subtitle="Private, local and in your hands"
            icon={Database}
          />
          <div className="rounded-2xl border border-app bg-surface-2 p-4">
            <p className="text-sm font-semibold text-app">Backup status</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              {settings.lastBackupAt
                ? `Last JSON backup downloaded on ${formatDate(new Date(settings.lastBackupAt), 'd MMM yyyy, HH:mm')}.`
                : 'No backup has been downloaded yet. Creating one regularly is the best way to keep your records safe if browser storage is cleared.'}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Link to="/privacy" className="btn btn-primary px-3.5 py-2 text-xs">
                <ShieldCheck size={15} /> Privacy & data
              </Link>
              <Link to="/reports" className="btn btn-secondary px-3.5 py-2 text-xs">
                Download yearly report
              </Link>
            </div>
          </div>
          <InfoNote tone="sage" className="mt-4" icon={Droplets}>
            <strong>Private by design:</strong> there is no account, no cloud sync and no analytics tracking. Your entries never leave this browser unless you choose to export them.
          </InfoNote>
        </div>
      </section>

      <InfoNote tone="blush" icon={Sparkles}>
        Bloom is a personal lifestyle journal, not a medical device. Goals and reminders are gentle personal references you set for yourself — you can change or remove them whenever your needs change.
      </InfoNote>

      {/* Reminder editor modal */}
      <Modal
        open={reminderOpen}
        onClose={() => setReminderOpen(false)}
        title={editingReminder ? 'Edit reminder' : 'New gentle reminder'}
        description="Bloom shows this reminder in-app while open at the chosen time. Times use your device’s local clock."
        size="md"
        footer={
          <>
            <Button variant="ghost" onClick={() => setReminderOpen(false)}>Cancel</Button>
            <Button icon={Check} onClick={() => void saveReminder()}>
              {editingReminder ? 'Save reminder' : 'Add reminder'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Reminder title">
            <input
              className="input"
              placeholder="e.g. Pause and refill your water bottle"
              maxLength={90}
              value={reminderForm.title}
              onChange={(event) => {
                setReminderForm((current) => ({ ...current, title: event.target.value }))
                setReminderError(null)
              }}
              autoFocus
            />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Time">
              <input
                className="input"
                type="time"
                value={reminderForm.time}
                onChange={(event) => {
                  setReminderForm((current) => ({ ...current, time: event.target.value || '09:00' }))
                  setReminderError(null)
                }}
              />
            </Field>
            <Field label="Category">
              <select
                className="select"
                value={reminderForm.type}
                onChange={(event) =>
                  setReminderForm((current) => ({ ...current, type: event.target.value as Reminder['type'] }))
                }
              >
                {REMINDER_TYPES.map((type) => (
                  <option key={type.value} value={type.value}>{type.label}</option>
                ))}
              </select>
            </Field>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="label mb-0">Repeat on</span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  className="text-[11px] font-semibold text-primary-app"
                  onClick={() => setReminderForm((current) => ({ ...current, days: [0, 1, 2, 3, 4, 5, 6] }))}
                >
                  Every day
                </button>
                <span className="text-[11px] text-muted">·</span>
                <button
                  type="button"
                  className="text-[11px] font-semibold text-primary-app"
                  onClick={() => setReminderForm((current) => ({ ...current, days: [1, 2, 3, 4, 5] }))}
                >
                  Weekdays
                </button>
                <span className="text-[11px] text-muted">·</span>
                <button
                  type="button"
                  className="text-[11px] font-semibold text-primary-app"
                  onClick={() => setReminderForm((current) => ({ ...current, days: [0, 6] }))}
                >
                  Weekends
                </button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1.5">
              {DAY_LABELS.map((label, index) => {
                const active = reminderForm.days.includes(index)
                return (
                  <button
                    key={label}
                    type="button"
                    onClick={() => toggleReminderDay(index)}
                    aria-pressed={active}
                    className={`focus-ring rounded-xl border py-2 text-[11px] font-semibold transition-all ${
                      active
                        ? 'border-transparent bg-lavender-500 text-white shadow-soft'
                        : 'border-app bg-surface text-muted hover:bg-surface-2'
                    }`}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="rounded-2xl border border-app bg-surface-2 p-4">
            <Toggle
              checked={reminderForm.enabled}
              onChange={(checked) => setReminderForm((current) => ({ ...current, enabled: checked }))}
              label="Reminder is active"
              description="You can pause any reminder without deleting it."
            />
          </div>

          {reminderError && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">
              {reminderError}
            </p>
          )}

          <InfoNote tone="neutral" icon={Bell}>
            {NOTIFICATION_LIMITATIONS}
          </InfoNote>
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteReminder)}
        title={`Delete “${deleteReminder?.title ?? 'this reminder'}”?`}
        description="This reminder will stop appearing. You can always add a new one later."
        confirmLabel="Delete reminder"
        onCancel={() => setDeleteReminder(null)}
        onConfirm={async () => {
          if (deleteReminder) await removeReminder(deleteReminder)
        }}
      />
    </div>
  )
}

// Icon references kept tidy for module accents.
void HeartHandshake
void Lightbulb
void ActivityIcon
