import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { format } from 'date-fns'
import {
  Activity as ActivityIcon,
  ArrowRight,
  BarChart3,
  BookOpen,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  Droplets,
  Flame,
  HeartHandshake,
  Lightbulb,
  MoonStar,
  NotebookPen,
  Plus,
  Salad,
  Settings2,
  Smile,
  Sparkles,
  Sun,
  UtensilsCrossed,
  Waves,
} from 'lucide-react'
import { db } from '../database/db'
import {
  addWater,
  getFoodEntriesByDate,
  getHabitLogsForDate,
  getWaterByDate,
  saveReflection,
  toggleHabitLog,
  upsertMoodForDate,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import {
  getPeriodSummary,
  sumNutrition,
  type PeriodSummary,
} from '../services/analytics'
import { generateInsights } from '../services/insights'
import type { DateKey, DashboardWidget, MoodKey, RangeKey } from '../types/models'
import { DASHBOARD_WIDGET_LABELS, MOODS, MOOD_MAP, PROMPTS } from '../utils/constants'
import {
  formatFriendlyDate,
  formatMinutes,
  formatSleepDuration,
  fromDateKey,
  getLastNDays,
  getRange,
  greetingForHour,
  relativeDayLabel,
  todayKey,
} from '../utils/dates'
import {
  dailyHabitCompletion,
  habitStatusOn,
  habitStreak,
  habitsScheduledForDate,
} from '../utils/habits'
import {
  Button,
  ChartTooltip,
  EmptyState,
  Modal,
  ProgressRing,
  SectionTitle,
  SegmentedControl,
  StatCard,
  Toggle,
} from '../components/ui'
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis } from 'recharts'

const RANGE_OPTIONS: { value: RangeKey; label: string }[] = [
  { value: 'day', label: 'Today' },
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'year', label: 'Year' },
]

const ALL_WIDGETS = Object.keys(DASHBOARD_WIDGET_LABELS) as DashboardWidget[]

function widgetRelevant(widget: DashboardWidget, modules: NonNullable<ReturnType<typeof useApp>['settings']>['modules']): boolean {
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

export function DashboardPage() {
  const { settings, updateSettings, addToast } = useApp()
  const today = todayKey()
  const [rangeKey, setRangeKey] = useState<RangeKey>('day')
  const [customizeOpen, setCustomizeOpen] = useState(false)
  const [widgetDraft, setWidgetDraft] = useState<DashboardWidget[]>([])
  const [reflectionText, setReflectionText] = useState('')
  const [savingReflection, setSavingReflection] = useState(false)
  const [moodSaving, setMoodSaving] = useState(false)

  const weekStartsOn = settings?.weekStartsOn ?? 1
  const range = useMemo(() => getRange(rangeKey, new Date(), weekStartsOn), [rangeKey, weekStartsOn])

  const summary = useLiveQuery(() => getPeriodSummary(range), [range.start.getTime(), range.end.getTime()])
  const todaySnapshot = useLiveQuery(async () => {
    const [foodEntries, waterEntries, activities, sleep, mood, habitLogs, habits, allLogs, latestSleep, reflection, journal] =
      await Promise.all([
        getFoodEntriesByDate(today),
        getWaterByDate(today),
        db.activities.where('date').equals(today).toArray(),
        db.sleepEntries.where('date').equals(today).first(),
        db.moodEntries.where('date').equals(today).first(),
        getHabitLogsForDate(today),
        db.habits.filter((habit) => !habit.archived).toArray(),
        db.habitLogs.toArray(),
        db.sleepEntries.orderBy('date').last(),
        db.reflections.where('date').equals(today).first(),
        db.journalEntries.orderBy('date').reverse().first(),
      ])
    const categories = await db.observationCategories.toArray()
    const monthStart = format(new Date(new Date().getFullYear(), new Date().getMonth(), 1), 'yyyy-MM-dd')
    const observations = await db.observations.where('date').between(monthStart, today, true, true).toArray()
    return {
      foodEntries,
      nutrition: sumNutrition(foodEntries),
      waterMl: waterEntries.reduce((sum, entry) => sum + entry.amountMl, 0),
      waterEntries,
      activities,
      activityMinutes: activities.reduce((sum, entry) => sum + entry.durationMin, 0),
      sleep,
      latestSleep,
      mood,
      habitLogs,
      habits,
      allLogs,
      reflection,
      latestJournal: journal,
      categories,
      observations,
    }
  }, [today])

  const insights = useLiveQuery(
    () => (settings && settings.insightsEnabled ? generateInsights(settings, 'day') : Promise.resolve([])),
    [today, settings?.updatedAt, settings?.insightsEnabled],
  )

  const weekly = useLiveQuery(async () => {
    const keys = getLastNDays(7)
    const start = keys[0]
    const end = keys[6]
    const [food, water, activity, sleep, mood, logs] = await Promise.all([
      db.foodEntries.where('date').between(start, end, true, true).toArray(),
      db.waterEntries.where('date').between(start, end, true, true).toArray(),
      db.activities.where('date').between(start, end, true, true).toArray(),
      db.sleepEntries.where('date').between(start, end, true, true).toArray(),
      db.moodEntries.where('date').between(start, end, true, true).toArray(),
      db.habitLogs.where('date').between(start, end, true, true).toArray(),
    ])
    return keys.map((key) => {
      const foodMinutes = food.filter((entry) => entry.date === key).length
      const waterMl = water.filter((entry) => entry.date === key).reduce((sum, entry) => sum + entry.amountMl, 0)
      const activityMinutes = activity.filter((entry) => entry.date === key).reduce((sum, entry) => sum + entry.durationMin, 0)
      const sleepRecorded = sleep.some((entry) => entry.date === key)
      const moodRecorded = mood.some((entry) => entry.date === key)
      const habitDone = logs.some((entry) => entry.date === key)
      const tracked =
        Number(foodMinutes > 0) +
        Number(waterMl > 0) +
        Number(activityMinutes > 0) +
        Number(sleepRecorded) +
        Number(moodRecorded) +
        Number(habitDone)
      return {
        date: key,
        day: format(fromDateKey(key), 'EE'),
        dayNumber: format(fromDateKey(key), 'd'),
        tracked,
        food: foodMinutes > 0,
        water: waterMl > 0,
        activity: activityMinutes > 0,
        sleep: sleepRecorded,
        mood: moodRecorded,
        habits: habitDone,
        isToday: key === today,
      }
    })
  }, [today])

  // Hydrate the reflection textarea only when the stored reflection or date changes.
  useEffect(() => {
    if (todaySnapshot?.reflection) setReflectionText(todaySnapshot.reflection.content)
  }, [todaySnapshot?.reflection?.id, todaySnapshot?.reflection?.updatedAt])

  if (!settings) return null

  const reflectionPromptIndex = new Date().getDate() % PROMPTS.length
  const prompt = todaySnapshot?.reflection?.prompt ?? PROMPTS[reflectionPromptIndex]
  const activeWidgets = settings.dashboardWidgets.filter(
    (widget) =>
      widgetRelevant(widget, settings.modules) &&
      !(settings.sensitiveHidden && widget === 'observations') &&
      !(widget === 'insights' && !settings.insightsEnabled),
  )

  const saveReflectionNow = async () => {
    if (!reflectionText.trim()) {
      addToast({ title: 'Write a few words first', tone: 'info' })
      return
    }
    setSavingReflection(true)
    try {
      await saveReflection(today, prompt, reflectionText.trim())
      addToast({ title: 'Reflection saved', message: 'A quiet moment kept for you.', tone: 'success' })
    } finally {
      setSavingReflection(false)
    }
  }

  const quickWater = async () => {
    await addWater({ date: today, time: format(new Date(), 'HH:mm'), amountMl: settings.glassSizeMl })
    addToast({ title: `${settings.glassSizeMl} ml logged`, message: 'Hydration updated.', tone: 'success' })
  }

  const quickMood = async (mood: MoodKey) => {
    setMoodSaving(true)
    try {
      const base: Record<MoodKey, { happiness: number; stress: number; energy: number }> = {
        radiant: { happiness: 5, stress: 1, energy: 5 },
        content: { happiness: 4, stress: 2, energy: 4 },
        steady: { happiness: 3, stress: 3, energy: 3 },
        tender: { happiness: 2, stress: 3, energy: 2 },
        low: { happiness: 2, stress: 4, energy: 2 },
        overwhelmed: { happiness: 2, stress: 5, energy: 2 },
      }
      await upsertMoodForDate(today, { mood, ...base[mood], emotions: [], notes: undefined })
      addToast({ title: 'Mood noted', message: 'You can add more detail on the Mood page.', tone: 'success' })
    } finally {
      setMoodSaving(false)
    }
  }

  const openCustomize = () => {
    setWidgetDraft(settings.dashboardWidgets)
    setCustomizeOpen(true)
  }

  const saveWidgets = async () => {
    await updateSettings({ dashboardWidgets: widgetDraft })
    setCustomizeOpen(false)
    addToast({ title: 'Dashboard updated', tone: 'success' })
  }

  const toggleDraft = (widget: DashboardWidget) => {
    setWidgetDraft((current) =>
      current.includes(widget) ? current.filter((item) => item !== widget) : [...current, widget],
    )
  }

  const name = settings.displayName.trim()

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Hero */}
      <section className="gradient-hero card relative overflow-hidden border-0 p-5 sm:p-7 lg:p-8">
        <div className="pointer-events-none absolute -right-10 -top-16 h-56 w-56 rounded-full border border-white/50 dark:border-white/10" aria-hidden="true" />
        <div className="pointer-events-none absolute -right-2 -top-6 h-36 w-36 rounded-full border border-white/50 dark:border-white/10" aria-hidden="true" />
        <div className="pointer-events-none absolute bottom-0 right-8 hidden h-44 w-44 opacity-70 lg:block" aria-hidden="true">
          <div className="absolute bottom-6 right-4 h-28 w-28 rotate-12 rounded-[2rem] bg-lavender-300/40 blur-2xl" />
          <div className="absolute bottom-0 right-24 h-24 w-24 -rotate-12 rounded-full bg-blush-200/50 blur-2xl" />
          <Sun size={96} strokeWidth={0.8} className="absolute right-6 top-3 text-white/70 dark:text-white/15" />
        </div>
        <div className="relative grid gap-6 lg:grid-cols-[1.1fr_.9fr] lg:gap-10">
          <div>
            <p className="eyebrow mb-2 flex items-center gap-2">
              <CalendarDays size={13} /> {formatFriendlyDate()}
            </p>
            <h1 className="font-display text-[2rem] font-semibold leading-[1.08] tracking-tight sm:text-[2.6rem]">
              {greetingForHour()}
              {name ? `, ${name}` : ''}.
            </h1>
            <p className="mt-3 max-w-lg text-sm leading-relaxed text-soft sm:text-[15px]">
              {todaySnapshot && todaySnapshot.habitLogs.length + todaySnapshot.foodEntries.length + todaySnapshot.waterEntries.length + todaySnapshot.activities.length === 0
                ? 'Your page is a blank canvas today. One small check-in is enough to begin — there is nothing to catch up on.'
                : 'Here is your day so far, exactly as you have recorded it. Notice what is there, without judgement.'}
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              <Link to="/nutrition?add=1" className="btn btn-primary">
                <UtensilsCrossed size={16} /> Log a meal
              </Link>
              <button type="button" onClick={() => void quickWater()} className="btn btn-secondary">
                <Droplets size={16} /> Add {settings.glassSizeMl} ml
              </button>
              <Link to="/mood?add=1" className="btn btn-secondary">
                <Smile size={16} /> Mood check-in
              </Link>
              <Link to="/journal?add=1" className="btn btn-secondary">
                <NotebookPen size={16} /> Write
              </Link>
            </div>
          </div>

          <div className="rounded-3xl border border-white/60 bg-white/55 p-4 shadow-soft backdrop-blur-md dark:border-white/10 dark:bg-white/[0.06] sm:p-5">
            <div className="mb-2 flex items-center justify-between gap-2">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-lavender-700 dark:text-lavender-200">
                <Sparkles size={14} /> Today’s reflection
              </p>
              {todaySnapshot?.reflection && (
                <span className="chip chip-active border-0 bg-white/70 text-[10px] dark:bg-white/10">
                  <Check size={11} /> Saved
                </span>
              )}
            </div>
            <p className="font-display text-[1.05rem] font-medium leading-snug text-app sm:text-lg">{prompt}</p>
            <textarea
              className="textarea mt-3 min-h-[82px] border-white/70 bg-white/75 text-sm dark:border-white/10 dark:bg-white/[0.06]"
              placeholder="A sentence is plenty…"
              value={reflectionText}
              maxLength={600}
              onChange={(event) => setReflectionText(event.target.value)}
              aria-label="Daily reflection"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="text-[10px] text-muted">{reflectionText.length}/600</span>
              <Button size="sm" onClick={() => void saveReflectionNow()} loading={savingReflection} icon={Check}>
                Save reflection
              </Button>
            </div>
          </div>
        </div>
      </section>

      {/* Overview */}
      <section>
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="eyebrow mb-1">Wellness overview</p>
            <h2 className="font-display text-2xl font-semibold tracking-tight">
              {rangeKey === 'day' ? 'Today at a glance' : `Your ${rangeKey}`}
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <SegmentedControl
              ariaLabel="Overview time period"
              options={RANGE_OPTIONS}
              value={rangeKey}
              onChange={setRangeKey}
            />
            <button type="button" onClick={openCustomize} className="btn-icon border border-app bg-surface" aria-label="Customize dashboard" title="Customize dashboard">
              <Settings2 size={17} />
            </button>
          </div>
        </div>
        <OverviewCards summary={summary} rangeKey={rangeKey} goals={settings.goals} />
      </section>

      {/* Widgets */}
      {activeWidgets.length === 0 ? (
        <EmptyState
          icon={Settings2}
          title="Your dashboard is ready for your touch"
          description="Choose which widgets you would like to see. You can change them whenever you like."
          action={<Button onClick={openCustomize}>Customize dashboard</Button>}
        />
      ) : (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {activeWidgets.map((widget) => (
            <div key={widget} className={widget === 'weekly' ? 'md:col-span-2' : ''}>
              {widget === 'habits' && todaySnapshot && (
                <HabitsWidget
                  habits={todaySnapshot.habits}
                  logs={todaySnapshot.allLogs}
                  todayLogs={todaySnapshot.habitLogs}
                  today={today}
                  onToggle={(habitId) => void toggleHabitLog(habitId, today)}
                />
              )}
              {widget === 'nutrition' && todaySnapshot && (
                <NutritionWidget todaySnapshot={todaySnapshot} goals={settings.goals} />
              )}
              {widget === 'hydration' && todaySnapshot && (
                <HydrationWidget
                  waterMl={todaySnapshot.waterMl}
                  goal={settings.goals.waterMl}
                  glass={settings.glassSizeMl}
                  bottle={settings.bottleSizeMl}
                  onAdd={(amount) => void addWater({ date: today, time: format(new Date(), 'HH:mm'), amountMl: amount }).then(() => addToast({ title: `${amount} ml logged`, tone: 'success' }))}
                />
              )}
              {widget === 'activity' && todaySnapshot && (
                <ActivityWidget snapshot={todaySnapshot} goal={settings.goals.activityMin} />
              )}
              {widget === 'sleep' && todaySnapshot && (
                <SleepWidget sleep={todaySnapshot.sleep} latestSleep={todaySnapshot.latestSleep} goalHours={settings.goals.sleepHours} />
              )}
              {widget === 'mood' && todaySnapshot && (
                <MoodWidget
                  mood={todaySnapshot.mood}
                  onPick={(mood) => void quickMood(mood)}
                  saving={moodSaving}
                />
              )}
              {widget === 'weekly' && weekly && <WeeklyWidget data={weekly} />}
              {widget === 'insights' && insights && <InsightsWidget insights={insights} />}
              {widget === 'journal' && todaySnapshot && <JournalWidget latest={todaySnapshot.latestJournal} hasReflection={Boolean(todaySnapshot.reflection?.content)} />}
              {widget === 'observations' && todaySnapshot && (
                <ObservationsWidget snapshot={todaySnapshot} />
              )}
            </div>
          ))}
        </section>
      )}

      <p className="pb-1 text-center text-[11px] leading-relaxed text-muted">
        All values come from your own records. Nutrition figures and cycle dates are estimates. Missing
        days stay missing — never zero.
      </p>

      {/* Customize modal */}
      <Modal
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        title="Customize your dashboard"
        description="Pick the widgets that feel useful right now. You can change this anytime."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCustomizeOpen(false)}>Cancel</Button>
            <Button onClick={() => void saveWidgets()}>Save layout</Button>
          </>
        }
      >
        <div className="space-y-1">
          {ALL_WIDGETS.map((widget) => {
            const relevant = widgetRelevant(widget, settings.modules) && !(settings.sensitiveHidden && widget === 'observations')
            return (
              <div key={widget} className={`rounded-2xl px-2 py-3 ${relevant ? '' : 'opacity-45'}`}>
                <Toggle
                  checked={widgetDraft.includes(widget) && relevant}
                  disabled={!relevant}
                  onChange={() => toggleDraft(widget)}
                  label={DASHBOARD_WIDGET_LABELS[widget].title}
                  description={
                    relevant
                      ? DASHBOARD_WIDGET_LABELS[widget].description
                      : 'This module is currently turned off or hidden in Settings.'
                  }
                />
              </div>
            )
          })}
        </div>
      </Modal>

    </div>
  )
}

/* ------------------------------- Overview cards ------------------------------ */

function OverviewCards({
  summary,
  rangeKey,
  goals,
}: {
  summary: PeriodSummary | undefined
  rangeKey: RangeKey
  goals: { waterMl: number; activityMin: number; sleepHours: number }
}) {
  const s = summary
  const periodLabel = rangeKey === 'day' ? 'today' : `this ${rangeKey}`
  const expectedDays = s?.daysInRange ?? 1
  const movementProgress =
    s && goals.activityMin > 0
      ? (s.activityMinutes / (goals.activityMin * Math.max(1, expectedDays))) * 100
      : undefined

  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
      <StatCard
        icon={CheckCircle2}
        label="Active days"
        value={s ? s.activeDays : '—'}
        unit={s ? `of ${s.daysInRange}` : undefined}
        hint={
          s
            ? s.activeDays === 0
              ? `No check-ins recorded ${periodLabel} yet.`
              : `Days with at least one record ${periodLabel}.`
            : 'Loading…'
        }
        tone="lavender"
        progress={s && s.daysInRange > 0 ? (s.activeDays / s.daysInRange) * 100 : 0}
      />
      <StatCard
        icon={Waves}
        label={s && s.waterDays > 0 ? 'Avg hydration' : 'Hydration'}
        value={s && s.waterDays > 0 && s.waterAverageMl !== null ? Math.round(s.waterAverageMl) : '—'}
        unit={s && s.waterDays > 0 ? 'ml / recorded day' : undefined}
        hint={
          s
            ? s.waterDays > 0
              ? `Logged on ${s.waterDays} ${s.waterDays === 1 ? 'day' : 'days'} ${periodLabel} · goal ${goals.waterMl} ml`
              : `No water logged ${periodLabel} yet.`
            : 'Loading…'
        }
        tone="sage"
        progress={s && goals.waterMl > 0 && s.waterAverageMl !== null ? (s.waterAverageMl / goals.waterMl) * 100 : 0}
      />
      <StatCard
        icon={ActivityIcon}
        label="Movement"
        value={s ? (s.activityDays > 0 ? Math.round(s.activityMinutes) : '—') : '—'}
        unit={s && s.activityDays > 0 ? 'min' : undefined}
        hint={
          s
            ? s.activityDays > 0
              ? `Recorded on ${s.activityDays} ${s.activityDays === 1 ? 'day' : 'days'} ${periodLabel}.`
              : `No movement recorded ${periodLabel} yet.`
            : 'Loading…'
        }
        tone="peach"
        progress={movementProgress}
      />
      <StatCard
        icon={MoonStar}
        label={s && s.sleepDays > 0 ? 'Avg sleep' : 'Sleep'}
        value={s && s.sleepAverageMin !== null ? (s.sleepAverageMin / 60).toFixed(1) : '—'}
        unit={s && s.sleepDays > 0 ? 'hrs / recorded night' : undefined}
        hint={
          s
            ? s.sleepDays > 0
              ? `Across ${s.sleepDays} recorded ${s.sleepDays === 1 ? 'night' : 'nights'} · reference ${goals.sleepHours}h`
              : `No sleep logged ${periodLabel} yet.`
            : 'Loading…'
        }
        tone="slate"
        progress={s && s.sleepAverageMin !== null && goals.sleepHours > 0 ? (s.sleepAverageMin / 60 / goals.sleepHours) * 100 : 0}
      />
    </div>
  )
}

/* --------------------------------- Widgets ---------------------------------- */

function WidgetShell({
  title,
  subtitle,
  icon: Icon,
  action,
  children,
  className = '',
}: {
  title: string
  subtitle?: string
  icon: typeof CheckCircle2
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <article className={`card flex h-full flex-col p-4 sm:p-5 ${className}`}>
      <SectionTitle
        icon={Icon}
        title={title}
        subtitle={subtitle}
        action={action}
      />
      <div className="flex min-h-0 flex-1 flex-col">{children}</div>
    </article>
  )
}

function WidgetEmpty({
  icon,
  text,
  cta,
}: {
  icon: typeof CheckCircle2
  text: string
  cta?: ReactNode
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-app bg-surface-2/50 px-4 py-7 text-center">
      <span className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-full bg-surface text-primary-app shadow-soft">
        {(() => {
          const Icon = icon
          return <Icon size={18} />
        })()}
      </span>
      <p className="max-w-[230px] text-xs leading-relaxed text-muted">{text}</p>
      {cta && <div className="mt-3">{cta}</div>}
    </div>
  )
}

function HabitsWidget({
  habits,
  logs,
  todayLogs,
  today,
  onToggle,
}: {
  habits: { id: string; name: string; emoji: string; color: string; frequency: 'daily' | 'weekly' | 'custom'; daysOfWeek: number[]; targetPerWeek?: number; archived: boolean; createdAt: string }[]
  logs: { id: string; habitId: string; date: string; status: 'done' | 'rest'; createdAt: string }[]
  todayLogs: { id: string; habitId: string; date: string; status: 'done' | 'rest'; createdAt: string }[]
  today: DateKey
  onToggle: (habitId: string) => void
}) {
  const scheduled = habitsScheduledForDate(habits, new Date())
  const completion = dailyHabitCompletion(habits, todayLogs, today)

  return (
    <WidgetShell
      icon={HeartHandshake}
      title="Daily habits"
      subtitle={scheduled.length > 0 ? `${completion.done} of ${completion.total} complete today` : 'Your routine, at your pace'}
      action={
        <Link to="/habits" className="btn btn-ghost px-2 py-1.5 text-xs">
          View all <ArrowRight size={13} />
        </Link>
      }
    >
      {scheduled.length === 0 ? (
        <WidgetEmpty
          icon={Plus}
          text="No habits yet. Add one small routine you would like to return to."
          cta={
            <Link to="/habits?add=1" className="btn btn-soft px-3 py-2 text-xs">
              <Plus size={14} /> Create a habit
            </Link>
          }
        />
      ) : (
        <>
          <div className="mb-3 flex items-center gap-3 rounded-2xl bg-surface-2 p-3">
            <ProgressRing value={completion.percent} size={58} stroke={6} color="#9671c2">
              <span className="stat-number text-sm font-semibold">{completion.done}/{completion.total}</span>
            </ProgressRing>
            <div className="min-w-0">
              <p className="text-sm font-semibold">{completion.total === 0 ? 'A rest day' : completion.percent === 100 ? 'All done — beautifully gentle' : 'Small steps add up'}</p>
              <p className="mt-0.5 text-xs text-muted">
                {completion.total === 0 ? 'Nothing scheduled today.' : 'Tap a circle to check in. Rest days are allowed.'}
              </p>
            </div>
          </div>
          <div className="space-y-1">
            {scheduled.slice(0, 5).map((habit) => {
              const status = habitStatusOn(habit.id, today, logs)
              const streak = habitStreak(habit, logs)
              const done = status === 'done'
              return (
                <button
                  key={habit.id}
                  type="button"
                  onClick={() => onToggle(habit.id)}
                  className="group flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-surface-2"
                  aria-pressed={done}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 transition-all ${
                      done ? 'border-transparent text-white' : 'border-app bg-surface text-transparent group-hover:border-lavender-300'
                    }`}
                    style={done ? { background: habit.color } : undefined}
                  >
                    {done ? <Check size={13} strokeWidth={3} /> : <Circle size={16} />}
                  </span>
                  <span className="text-base" aria-hidden="true">{habit.emoji}</span>
                  <span className={`min-w-0 flex-1 truncate text-sm font-medium ${done ? 'text-muted line-through decoration-1' : 'text-app'}`}>
                    {habit.name}
                  </span>
                  {streak > 0 && (
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-700 dark:bg-amber-900/30 dark:text-amber-200">
                      <Flame size={10} /> {streak}
                    </span>
                  )}
                </button>
              )
            })}
            {scheduled.length > 5 && (
              <p className="px-2 pt-1 text-[11px] text-muted">+{scheduled.length - 5} more in Habits</p>
            )}
          </div>
        </>
      )}
    </WidgetShell>
  )
}

function NutritionWidget({
  todaySnapshot,
  goals,
}: {
  todaySnapshot: {
    nutrition: { calories: number; protein: number; carbs: number; fat: number; fibre: number }
    foodEntries: { id: string; name: string; mealType: string; calories: number }[]
  }
  goals: { proteinG: number; fibreG: number }
}) {
  const { nutrition, foodEntries } = todaySnapshot
  const hasFood = foodEntries.length > 0
  return (
    <WidgetShell
      icon={Salad}
      title="Nourishment"
      subtitle="Today’s food diary · estimates"
      action={
        <Link to="/nutrition" className="btn btn-ghost px-2 py-1.5 text-xs">
          Diary <ArrowRight size={13} />
        </Link>
      }
    >
      {!hasFood ? (
        <WidgetEmpty
          icon={UtensilsCrossed}
          text="Nothing logged yet today. Whenever you eat, you can add it here — no pressure to be exact."
          cta={
            <Link to="/nutrition?add=1" className="btn btn-soft px-3 py-2 text-xs">
              <Plus size={14} /> Add a meal
            </Link>
          }
        />
      ) : (
        <>
          <div className="flex items-end justify-between gap-3">
            <div>
              <p className="stat-number text-4xl font-semibold leading-none">{Math.round(nutrition.calories)}</p>
              <p className="mt-1 text-xs text-muted">estimated kcal from {foodEntries.length} {foodEntries.length === 1 ? 'item' : 'items'}</p>
            </div>
            <div className="text-right">
              <p className="text-xs font-semibold text-sage-600 dark:text-sage-300">{Math.round(nutrition.protein)} g protein</p>
              <p className="mt-0.5 text-[11px] text-muted">of {goals.proteinG} g reference</p>
            </div>
          </div>
          <div className="mt-4 space-y-2.5">
            <MacroBar label="Protein" value={nutrition.protein} goal={goals.proteinG} color="#5c8d66" />
            <MacroBar label="Fibre" value={nutrition.fibre} goal={goals.fibreG} color="#9671c2" />
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div className="rounded-xl bg-surface-2 px-3 py-2">
                <p className="text-[10px] uppercase tracking-wide text-muted">Carbs</p>
                <p className="text-sm font-semibold tabular-nums">{Math.round(nutrition.carbs)} g</p>
              </div>
              <div className="rounded-xl bg-surface-2 px-3 py-2">
                <p className="text-[10px] uppercase tracking-wide text-muted">Fat</p>
                <p className="text-sm font-semibold tabular-nums">{Math.round(nutrition.fat)} g</p>
              </div>
            </div>
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-muted">
            Last: {foodEntries.slice(-2).map((entry) => entry.name).join(', ')}. Values are estimates.
          </p>
        </>
      )}
    </WidgetShell>
  )
}

function MacroBar({ label, value, goal, color }: { label: string; value: number; goal: number; color: string }) {
  const percent = goal > 0 ? Math.min(100, (value / goal) * 100) : 0
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-xs">
        <span className="font-medium text-soft">{label}</span>
        <span className="tabular-nums text-muted">
          <span className="font-semibold text-app">{value.toFixed(1)} g</span> / {goal} g
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-3">
        <div className="h-full rounded-full transition-all duration-700" style={{ width: `${percent}%`, background: color }} />
      </div>
    </div>
  )
}

function HydrationWidget({
  waterMl,
  goal,
  glass,
  bottle,
  onAdd,
}: {
  waterMl: number
  goal: number
  glass: number
  bottle: number
  onAdd: (amount: number) => void
}) {
  const percent = goal > 0 ? (waterMl / goal) * 100 : 0
  return (
    <WidgetShell
      icon={Droplets}
      title="Hydration"
      subtitle={waterMl > 0 ? `${waterMl} ml of ${goal} ml personal goal` : `No water logged yet · ${goal} ml personal goal`}
      action={
        <Link to="/hydration" className="btn btn-ghost px-2 py-1.5 text-xs">
          History <ArrowRight size={13} />
        </Link>
      }
    >
      <div className="flex flex-1 flex-col items-center justify-center">
        <div className="relative flex h-36 w-36 items-center justify-center">
          <svg viewBox="0 0 120 140" className="absolute inset-0 h-full w-full" aria-hidden="true">
            <defs>
              <clipPath id="glass-shape">
                <path d="M24 14 H96 L88 124 Q87 132 78 132 H42 Q33 132 32 124 Z" />
              </clipPath>
            </defs>
            <path d="M24 14 H96 L88 124 Q87 132 78 132 H42 Q33 132 32 124 Z" fill="var(--surface-2)" stroke="var(--border-strong)" strokeWidth="2.5" />
            <g clipPath="url(#glass-shape)">
              <rect x="20" y={132 - Math.min(1, percent / 100) * 112} width="80" height="120" fill="#9ccbe8" opacity="0.85" style={{ transition: 'y .6s ease' }} />
              <rect x="20" y={132 - Math.min(1, percent / 100) * 112} width="80" height="5" fill="#c6e3f5" />
            </g>
          </svg>
          <div className="relative z-10 mt-2 text-center">
            <p className="stat-number text-2xl font-semibold leading-none text-app">{waterMl > 0 ? `${Math.round(percent)}%` : '—'}</p>
            <p className="mt-0.5 text-[10px] font-medium text-soft">{waterMl > 0 ? 'of your goal' : 'nothing logged yet'}</p>
          </div>
        </div>
        <div className="mt-4 grid w-full grid-cols-2 gap-2">
          <button type="button" onClick={() => onAdd(glass)} className="btn btn-soft px-3 py-2.5 text-xs">
            <Plus size={14} /> Glass · {glass} ml
          </button>
          <button type="button" onClick={() => onAdd(bottle)} className="btn btn-secondary px-3 py-2.5 text-xs">
            <Plus size={14} /> Bottle · {bottle} ml
          </button>
        </div>
      </div>
    </WidgetShell>
  )
}

function ActivityWidget({
  snapshot,
  goal,
}: {
  snapshot: {
    activityMinutes: number
    activities: { id: string; name: string; durationMin: number; category: string; createdAt: string }[]
  }
  goal: number
}) {
  const { activityMinutes, activities } = snapshot
  const percent = goal > 0 ? Math.min(100, (activityMinutes / goal) * 100) : 0
  return (
    <WidgetShell
      icon={ActivityIcon}
      title="Movement"
      subtitle={activities.length > 0 ? `${formatMinutes(activityMinutes)} today · ${goal} min personal goal` : `No sessions logged today · ${goal} min personal goal`}
      action={
        <Link to="/activity" className="btn btn-ghost px-2 py-1.5 text-xs">
          Log <ArrowRight size={13} />
        </Link>
      }
    >
      {activities.length === 0 ? (
        <WidgetEmpty
          icon={ActivityIcon}
          text="No movement recorded yet today. A gentle stretch or a short walk both count."
          cta={
            <Link to="/activity?add=1" className="btn btn-soft px-3 py-2 text-xs">
              <Plus size={14} /> Log movement
            </Link>
          }
        />
      ) : (
        <>
          <div className="flex items-center gap-3">
            <ProgressRing value={percent} size={72} stroke={7} color="#eb7c4d">
              <span className="stat-number text-sm font-semibold">{Math.round(activityMinutes)}m</span>
            </ProgressRing>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold">{percent >= 100 ? 'Goal met, gently' : 'Every minute counts'}</p>
              <p className="mt-0.5 text-xs text-muted">
                {percent >= 100 ? 'Listen to your body — more is not always better.' : `${Math.max(0, Math.round(goal - activityMinutes))} min to your personal reference.`}
              </p>
            </div>
          </div>
          <div className="mt-3 space-y-1.5">
            {activities.slice(0, 3).map((activity) => (
              <div key={activity.id} className="flex items-center justify-between rounded-xl bg-surface-2 px-3 py-2">
                <span className="truncate text-xs font-medium text-app">{activity.name}</span>
                <span className="ml-2 shrink-0 text-[11px] font-semibold tabular-nums text-muted">{formatMinutes(activity.durationMin)}</span>
              </div>
            ))}
          </div>
        </>
      )}
    </WidgetShell>
  )
}

function SleepWidget({
  sleep,
  latestSleep,
  goalHours,
}: {
  sleep: { durationMin: number; quality: number; energy: number; bedtime: string; wakeTime: string } | undefined
  latestSleep: { date: string; durationMin: number; quality: number } | undefined
  goalHours: number
}) {
  const record = sleep ?? latestSleep
  const isToday = Boolean(sleep)
  return (
    <WidgetShell
      icon={MoonStar}
      title="Sleep & recovery"
      subtitle={sleep ? 'Last night’s rest' : latestSleep ? `Most recent log · ${relativeDayLabel(latestSleep.date)}` : 'Rest is part of the work'}
      action={
        <Link to="/sleep" className="btn btn-ghost px-2 py-1.5 text-xs">
          Sleep log <ArrowRight size={13} />
        </Link>
      }
    >
      {!record ? (
        <WidgetEmpty
          icon={MoonStar}
          text="No sleep log yet. When you wake, note your bedtime and wake time to begin seeing your own rhythm."
          cta={
            <Link to="/sleep?add=1" className="btn btn-soft px-3 py-2 text-xs">
              <Plus size={14} /> Log sleep
            </Link>
          }
        />
      ) : (
        <>
          <div className="flex items-center gap-4">
            <ProgressRing value={goalHours > 0 ? ((record.durationMin / 60) / goalHours) * 100 : null} size={82} stroke={7} color="#7389a8">
              <span className="stat-number text-base font-semibold leading-none">{formatSleepDuration(record.durationMin)}</span>
              <span className="mt-0.5 text-[9px] text-muted">{isToday ? 'last night' : 'last log'}</span>
            </ProgressRing>
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted">Quality</span>
                <span className="flex gap-0.5">
                  {[1, 2, 3, 4, 5].map((dot) => (
                    <span key={dot} className={`h-1.5 w-4 rounded-full ${dot <= record.quality ? 'bg-lavender-500' : 'bg-surface-3'}`} />
                  ))}
                </span>
              </div>
              {sleep && (
                <>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted">Morning energy</span>
                    <span className="flex gap-0.5">
                      {[1, 2, 3, 4, 5].map((dot) => (
                        <span key={dot} className={`h-1.5 w-4 rounded-full ${dot <= sleep.energy ? 'bg-sage-500' : 'bg-surface-3'}`} />
                      ))}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted">
                    {format(new Date(sleep.bedtime), 'HH:mm')} → {format(new Date(sleep.wakeTime), 'HH:mm')}
                  </p>
                </>
              )}
            </div>
          </div>
          {isToday && (
            <Link to="/sleep" className="btn btn-ghost mt-3 w-full justify-center text-xs">
              View weekly rhythm <ArrowRight size={13} />
            </Link>
          )}
        </>
      )}
    </WidgetShell>
  )
}

function MoodWidget({
  mood,
  onPick,
  saving,
}: {
  mood: { mood: MoodKey; happiness: number; stress: number; energy: number; notes?: string } | undefined
  onPick: (mood: MoodKey) => void
  saving: boolean
}) {
  return (
    <WidgetShell
      icon={Smile}
      title="Mood & emotions"
      subtitle={mood ? 'Today’s check-in' : 'How are you, right now?'}
      action={
        <Link to="/mood" className="btn btn-ghost px-2 py-1.5 text-xs">
          Details <ArrowRight size={13} />
        </Link>
      }
    >
      {mood ? (
        <>
          <div className="flex items-center gap-4 rounded-2xl bg-surface-2 p-4">
            <span
              className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-xl font-bold"
              style={{ background: MOOD_MAP[mood.mood].soft, color: MOOD_MAP[mood.mood].color }}
            >
              {MOOD_MAP[mood.mood].label.charAt(0)}
            </span>
            <div className="min-w-0">
              <p className="font-display text-xl font-semibold">{MOOD_MAP[mood.mood].label}</p>
              <p className="text-xs text-muted">{MOOD_MAP[mood.mood].description}</p>
              <div className="mt-2 flex flex-wrap gap-1.5 text-[10px] font-semibold">
                <span className="chip px-2 py-0.5">Happiness {mood.happiness}/5</span>
                <span className="chip px-2 py-0.5">Stress {mood.stress}/5</span>
                <span className="chip px-2 py-0.5">Energy {mood.energy}/5</span>
              </div>
            </div>
          </div>
          {mood.notes && <p className="mt-3 line-clamp-3 rounded-xl bg-surface-2 px-3 py-2 text-xs italic leading-relaxed text-soft">“{mood.notes}”</p>}
          <Link to="/mood?add=1" className="btn btn-ghost mt-2 w-full justify-center text-xs">
            Update today’s check-in
          </Link>
        </>
      ) : (
        <>
          <p className="text-xs leading-relaxed text-muted">
            There is no right answer. Choose the word that feels closest, and Bloom will keep it as a private note.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-2">
            {MOODS.map((item) => (
              <button
                key={item.key}
                type="button"
                disabled={saving}
                onClick={() => onPick(item.key)}
                className="focus-ring rounded-2xl border border-app bg-surface px-2 py-2.5 text-center transition-all hover:-translate-y-0.5 hover:border-lavender-300 hover:shadow-soft disabled:opacity-50"
              >
                <span className="mx-auto mb-1 flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold" style={{ background: item.soft, color: item.color }}>
                  {item.label.charAt(0)}
                </span>
                <span className="block text-[11px] font-semibold text-soft">{item.label}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </WidgetShell>
  )
}

function WeeklyWidget({
  data,
}: {
  data: { date: string; day: string; dayNumber: string; tracked: number; food: boolean; water: boolean; activity: boolean; sleep: boolean; mood: boolean; habits: boolean; isToday: boolean }[]
}) {
  const daysWithData = data.filter((day) => day.tracked > 0).length
  return (
    <WidgetShell
      icon={BarChart3}
      title="Weekly rhythm"
      subtitle={`You recorded something on ${daysWithData} of the last 7 days`}
      action={
        <Link to="/analytics" className="btn btn-ghost px-2 py-1.5 text-xs">
          Analytics <ArrowRight size={13} />
        </Link>
      }
    >
      <div className="grid flex-1 gap-4 sm:grid-cols-[1fr_190px]">
        <div className="min-w-0">
          <div className="h-[168px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 8, right: 4, left: -22, bottom: 0 }} barCategoryGap="28%">
                <CartesianGrid vertical={false} strokeDasharray="3 6" />
                <XAxis dataKey="day" axisLine={false} tickLine={false} />
                <Tooltip
                  cursor={{ fill: 'var(--surface-2)', radius: 8 }}
                  content={
                    <ChartTooltip
                      formatter={(value) => `${value} of 6 areas`}
                    />
                  }
                />
                <Bar dataKey="tracked" name="Areas tracked" radius={[8, 8, 8, 8]} minPointSize={0}>
                  {data.map((entry) => (
                    <Cell key={entry.date} fill={entry.isToday ? '#9671c2' : '#cdb8e6'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-1 text-center text-[10px] text-muted">Tracking areas per day (meals, water, movement, sleep, mood, habits)</p>
        </div>
        <div className="grid grid-cols-1 gap-1">
          {data.map((day) => (
            <div
              key={day.date}
              className={`flex items-center justify-between gap-1.5 rounded-xl px-2 py-1.5 ${day.isToday ? 'bg-primary-soft' : 'bg-surface-2'}`}
            >
              <span className="flex items-baseline gap-1 text-[10px] font-semibold text-soft">
                {day.day} <span className="text-[9px] font-normal text-muted">{day.dayNumber}</span>
              </span>
              <span className="flex gap-1">
                {[
                  ['food', day.food, '#5c8d66'],
                  ['water', day.water, '#6aaed6'],
                  ['move', day.activity, '#eb7c4d'],
                  ['sleep', day.sleep, '#7389a8'],
                  ['mood', day.mood, '#d66a80'],
                  ['habits', day.habits, '#9671c2'],
                ].map(([label, active, color]) => (
                  <span
                    key={String(label)}
                    title={`${label}${active ? ' recorded' : ' not recorded'}`}
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ background: active ? String(color) : 'var(--surface-3)' }}
                  />
                ))}
              </span>
            </div>
          ))}
        </div>
      </div>
    </WidgetShell>
  )
}

function InsightsWidget({ insights }: { insights: { id: string; title: string; body: string; category: string }[] }) {
  return (
    <WidgetShell
      icon={Lightbulb}
      title="Gentle insights"
      subtitle="Patterns from your own records"
      action={
        <Link to="/insights" className="btn btn-ghost px-2 py-1.5 text-xs">
          All insights <ArrowRight size={13} />
        </Link>
      }
    >
      {insights.length === 0 ? (
        <WidgetEmpty icon={Sparkles} text="Insights will appear here as you record a few days. They are local observations, never diagnoses." />
      ) : (
        <div className="space-y-2.5">
          {insights.slice(0, 2).map((insight) => (
            <div key={insight.id} className="rounded-2xl border border-app bg-surface-2/70 p-3.5">
              <p className="flex items-start gap-2 text-sm font-semibold leading-snug text-app">
                <Sparkles size={14} className="mt-0.5 shrink-0 text-lavender-500" />
                {insight.title}
              </p>
              <p className="mt-1.5 line-clamp-3 pl-6 text-xs leading-relaxed text-soft">{insight.body}</p>
            </div>
          ))}
        </div>
      )}
    </WidgetShell>
  )
}

function JournalWidget({
  latest,
  hasReflection,
}: {
  latest: { id: string; title: string; content: string; date: string } | undefined
  hasReflection: boolean
}) {
  return (
    <WidgetShell
      icon={NotebookPen}
      title="Journal"
      subtitle="A private page for your thoughts"
      action={
        <Link to="/journal" className="btn btn-ghost px-2 py-1.5 text-xs">
          Open <ArrowRight size={13} />
        </Link>
      }
    >
      {latest ? (
        <>
          <div className="rounded-2xl bg-surface-2 p-4">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">{relativeDayLabel(latest.date)}</p>
            <p className="mt-1 font-display text-lg font-semibold leading-snug">{latest.title || 'Untitled reflection'}</p>
            <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-soft">{latest.content}</p>
          </div>
          <Link to="/journal?add=1" className="btn btn-soft mt-3 w-full justify-center text-xs">
            <Plus size={14} /> New entry
          </Link>
        </>
      ) : (
        <WidgetEmpty
          icon={BookOpen}
          text={hasReflection ? 'Your daily reflection is saved. Add a longer journal entry whenever you feel like it.' : 'Nothing written yet. A single line can be a meaningful check-in.'}
          cta={
            <Link to="/journal?add=1" className="btn btn-soft px-3 py-2 text-xs">
              <Plus size={14} /> Write an entry
            </Link>
          }
        />
      )}
    </WidgetShell>
  )
}

function ObservationsWidget({
  snapshot,
}: {
  snapshot: {
    observations: { id: string; categoryId: string; intensity: number; date: string }[]
    categories: { id: string; name: string; color: string }[]
  }
}) {
  const totals = snapshot.categories
    .map((category) => {
      const related = snapshot.observations.filter((entry) => entry.categoryId === category.id)
      return {
        category,
        count: related.length,
        avg: related.length ? related.reduce((sum, entry) => sum + entry.intensity, 0) / related.length : 0,
      }
    })
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 3)

  return (
    <WidgetShell
      icon={Sparkles}
      title="Personal observations"
      subtitle="Noticed this month"
      action={
        <Link to="/observations" className="btn btn-ghost px-2 py-1.5 text-xs">
          View <ArrowRight size={13} />
        </Link>
      }
    >
      {totals.length === 0 ? (
        <WidgetEmpty
          icon={Sparkles}
          text="No observations recorded this month. You can privately note skin, energy, bloating or anything you want to notice."
          cta={
            <Link to="/observations?add=1" className="btn btn-soft px-3 py-2 text-xs">
              <Plus size={14} /> Add observation
            </Link>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {totals.map(({ category, count, avg }) => (
            <div key={category.id}>
              <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                <span className="flex min-w-0 items-center gap-1.5 font-medium text-app">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: category.color }} />
                  <span className="truncate">{category.name}</span>
                </span>
                <span className="shrink-0 tabular-nums text-muted">{count}× · avg {avg.toFixed(1)}/10</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                <div className="h-full rounded-full" style={{ width: `${(avg / 10) * 100}%`, background: category.color }} />
              </div>
            </div>
          ))}
          <p className="pt-1 text-[10px] leading-relaxed text-muted">
            These are your notes, not a diagnosis. Share anything that concerns you with a qualified professional.
          </p>
        </div>
      )}
    </WidgetShell>
  )
}
