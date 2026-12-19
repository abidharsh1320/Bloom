import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { addDays, format, isAfter, startOfDay, subDays } from 'date-fns'
import {
  Archive,
  CalendarCheck,
  Check,
  CheckCircle2,
  ChevronDown,
  Flame,
  HeartHandshake,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  Trophy,
} from 'lucide-react'
import { db } from '../database/db'
import {
  addHabit,
  deleteHabit,
  setHabitLogStatus,
  updateHabit,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import type { DateKey, Habit, HabitFrequency } from '../types/models'
import { HABIT_COLORS, HABIT_EMOJIS } from '../utils/constants'
import {
  formatDate,
  fromDateKey,
  getWeekDays,
  relativeDayLabel,
  toDateKey,
  todayKey,
} from '../utils/dates'
import {
  habitStatusOn,
  habitStreak,
  isHabitScheduledOn,
  longestHabitStreak,
  nextScheduledLabel,
} from '../utils/habits'
import {
  Button,
  ConfirmDialog,
  DateNavigator,
  EmptyState,
  Field,
  InfoNote,
  Modal,
  PageHeader,
  ProgressRing,
  SectionTitle,
  SegmentedControl,
  Toggle,
} from '../components/ui'

const DAY_LABELS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DAY_LABELS_MIN = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

interface HabitFormState {
  name: string
  description: string
  emoji: string
  color: string
  frequency: HabitFrequency
  daysOfWeek: number[]
  targetPerWeek: string
  reminderEnabled: boolean
  reminderTime: string
}

const emptyForm: HabitFormState = {
  name: '',
  description: '',
  emoji: '🌿',
  color: HABIT_COLORS[0],
  frequency: 'daily',
  daysOfWeek: [1, 2, 3, 4, 5],
  targetPerWeek: '3',
  reminderEnabled: false,
  reminderTime: '09:00',
}

const HABIT_SUGGESTIONS = [
  { name: 'Drink a glass of water on waking', emoji: '💧', color: HABIT_COLORS[5] },
  { name: 'Morning stretch', emoji: '🧘‍♀️', color: HABIT_COLORS[0] },
  { name: '10-minute walk', emoji: '🚶‍♀️', color: HABIT_COLORS[1] },
  { name: 'Eat a fruit', emoji: '🥗', color: HABIT_COLORS[3] },
  { name: 'Wind down without screens', emoji: '😴', color: HABIT_COLORS[6] },
  { name: 'Evening journal line', emoji: '✍️', color: HABIT_COLORS[2] },
]

function habitToForm(habit: Habit): HabitFormState {
  return {
    name: habit.name,
    description: habit.description ?? '',
    emoji: habit.emoji,
    color: habit.color,
    frequency: habit.frequency,
    daysOfWeek: habit.daysOfWeek.length ? habit.daysOfWeek : [1, 2, 3, 4, 5],
    targetPerWeek: String(habit.targetPerWeek ?? 3),
    reminderEnabled: Boolean(habit.reminderTime),
    reminderTime: habit.reminderTime ?? '09:00',
  }
}

export function HabitsPage() {
  const { settings, addToast } = useApp()
  const today = todayKey()
  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedDate, setSelectedDate] = useState<DateKey>(today)
  const [view, setView] = useState<'list' | 'week'>('list')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Habit | null>(null)
  const [form, setForm] = useState<HabitFormState>(emptyForm)
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Habit | null>(null)
  const [archiveTarget, setArchiveTarget] = useState<Habit | null>(null)
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [restPickerFor, setRestPickerFor] = useState<string | null>(null)

  const weekStartsOn = settings?.weekStartsOn ?? 1
  const habits = useLiveQuery(() => db.habits.filter((habit) => !habit.archived).toArray(), [], [])
  const allHabits = useLiveQuery(() => db.habits.toArray(), [], [])
  const logs = useLiveQuery(() => db.habitLogs.toArray(), [], [])
  const archived = allHabits.filter((habit) => habit.archived)

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setEditing(null)
      setForm(emptyForm)
      setFormError(null)
      setFormOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const selected = fromDateKey(selectedDate)
  const scheduled = useMemo(
    () => habits.filter((habit) => isHabitScheduledOn(habit, selected)),
    [habits, selected],
  )
  const notScheduled = habits.filter((habit) => !isHabitScheduledOn(habit, selected))
  const doneCount = scheduled.filter((habit) => habitStatusOn(habit.id, selectedDate, logs) === 'done').length
  const restCount = scheduled.filter((habit) => habitStatusOn(habit.id, selectedDate, logs) === 'rest').length
  const activeTotal = Math.max(0, scheduled.length - restCount)
  const completionPercent = activeTotal > 0 ? (doneCount / activeTotal) * 100 : 0

  const weekDays = getWeekDays(selected, weekStartsOn)
  const weekKeys = weekDays.map(toDateKey)
  const weekDone = weekKeys.reduce(
    (sum, key) =>
      sum + habits.filter((habit) => habitStatusOn(habit.id, key, logs) === 'done' && isHabitScheduledOn(habit, fromDateKey(key))).length,
    0,
  )
  const bestStreak = habits.reduce(
    (best, habit) => {
      const streak = habitStreak(habit, logs)
      return streak > best.streak ? { name: habit.name, emoji: habit.emoji, streak } : best
    },
    { name: '', emoji: '', streak: 0 },
  )

  if (!settings) return null

  const openAdd = () => {
    setEditing(null)
    setForm(emptyForm)
    setFormError(null)
    setFormOpen(true)
  }

  const openEdit = (habit: Habit) => {
    setEditing(habit)
    setForm(habitToForm(habit))
    setFormError(null)
    setFormOpen(true)
  }

  const toggleDay = (day: number) => {
    setForm((current) => ({
      ...current,
      daysOfWeek: current.daysOfWeek.includes(day)
        ? current.daysOfWeek.filter((item) => item !== day)
        : [...current.daysOfWeek, day].sort(),
    }))
  }

  const saveHabit = async () => {
    const name = form.name.trim()
    if (!name) {
      setFormError('Give this habit a short, clear name.')
      return
    }
    if (form.frequency === 'custom' && form.daysOfWeek.length === 0) {
      setFormError('Choose at least one day of the week.')
      return
    }
    const target = Number(form.targetPerWeek)
    if (form.frequency === 'weekly' && (!Number.isFinite(target) || target < 1 || target > 7)) {
      setFormError('Choose a weekly target between 1 and 7 days.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name,
        description: form.description.trim() || undefined,
        emoji: form.emoji,
        color: form.color,
        frequency: form.frequency,
        daysOfWeek:
          form.frequency === 'custom'
            ? form.daysOfWeek
            : form.frequency === 'daily'
              ? [0, 1, 2, 3, 4, 5, 6]
              : [],
        targetPerWeek: form.frequency === 'weekly' ? Math.round(target) : undefined,
        reminderTime: form.reminderEnabled ? form.reminderTime : undefined,
      }
      if (editing) {
        await updateHabit(editing.id, payload)
        addToast({ title: `${name} updated`, tone: 'success' })
      } else {
        await addHabit(payload)
        addToast({ title: `${name} added`, message: 'It’s ready on your routine list.', tone: 'success' })
      }
      setFormOpen(false)
    } finally {
      setSaving(false)
    }
  }

  const applySuggestion = (suggestion: (typeof HABIT_SUGGESTIONS)[number]) => {
    setForm((current) => ({
      ...current,
      name: suggestion.name,
      emoji: suggestion.emoji,
      color: suggestion.color,
    }))
    setFormError(null)
  }

  const toggleDone = async (habit: Habit, date: DateKey) => {
    const current = habitStatusOn(habit.id, date, logs)
    const next = current === 'done' ? null : 'done'
    await setHabitLogStatus(habit.id, date, next)
    if (next === 'done') {
      const streak = habitStreak(habit, [...logs.filter((log) => !(log.habitId === habit.id && log.date === date)), { id: 'temp', habitId: habit.id, date, status: 'done', createdAt: '' }])
      addToast({
        title: `${habit.emoji} ${habit.name} done`,
        message: streak >= 2 ? `A ${streak}-day rhythm and counting.` : 'A small step, gently kept.',
        tone: 'success',
      })
    }
  }

  const setRest = async (habit: Habit, date: DateKey) => {
    const current = habitStatusOn(habit.id, date, logs)
    await setHabitLogStatus(habit.id, date, current === 'rest' ? null : 'rest')
    setRestPickerFor(null)
    addToast({
      title: current === 'rest' ? 'Rest day removed' : 'Rest day noted',
      message: current === 'rest' ? 'This day is active again.' : 'Rest days pause your streak instead of breaking it.',
      tone: 'info',
    })
  }

  const habitCard = (habit: Habit, compact = false) => {
    const status = habitStatusOn(habit.id, selectedDate, logs)
    const streak = habitStreak(habit, logs)
    const longest = longestHabitStreak(habit, logs)
    const expanded = expandedId === habit.id
    const heatmapDays = Array.from({ length: 84 }, (_, index) => subDays(startOfDay(new Date()), 83 - index))
    const doneLast30 = heatmapDays
      .slice(-30)
      .filter((day) => habitStatusOn(habit.id, toDateKey(day), logs) === 'done').length
    const future = selectedDate > today

    return (
      <article
        key={habit.id}
        className={`card overflow-hidden transition-shadow ${compact ? '' : 'card-hover'}`}
      >
        <div className="flex items-start gap-3 p-4">
          <span
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-xl"
            style={{ background: `color-mix(in srgb, ${habit.color} 18%, transparent)` }}
            aria-hidden="true"
          >
            {habit.emoji}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate font-semibold text-app">{habit.name}</h3>
                <p className="mt-0.5 text-[11px] text-muted">
                  {nextScheduledLabel(habit)}
                  {habit.reminderTime ? ` · reminder ${habit.reminderTime}` : ''}
                </p>
                {habit.description && !compact && (
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-soft">{habit.description}</p>
                )}
              </div>
              <div className="flex shrink-0 items-center gap-0.5">
                <button type="button" onClick={() => openEdit(habit)} className="btn-icon h-8 w-8" aria-label={`Edit ${habit.name}`} title="Edit habit">
                  <Pencil size={14} />
                </button>
                <button
                  type="button"
                  onClick={() => setExpandedId(expanded ? null : habit.id)}
                  className="btn-icon h-8 w-8"
                  aria-label={expanded ? `Hide details for ${habit.name}` : `Show details for ${habit.name}`}
                  aria-expanded={expanded}
                  title="Insights & history"
                >
                  <ChevronDown size={16} className={`transition-transform ${expanded ? 'rotate-180' : ''}`} />
                </button>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap items-center gap-2">
              {future ? (
                <span className="chip text-[11px]">Future date</span>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => void toggleDone(habit, selectedDate)}
                    aria-pressed={status === 'done'}
                    className={`focus-ring inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                      status === 'done'
                        ? 'bg-sage-500 text-white shadow-soft'
                        : status === 'rest'
                          ? 'border border-app bg-surface-2 text-muted'
                          : 'border border-app bg-surface text-soft hover:border-sage-300 hover:text-sage-700 dark:hover:text-sage-200'
                    }`}
                  >
                    {status === 'done' ? <CheckCircle2 size={14} /> : <Check size={14} />}
                    {status === 'done' ? 'Done' : 'Mark done'}
                  </button>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setRestPickerFor(restPickerFor === habit.id ? null : habit.id)}
                      className={`focus-ring inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                        status === 'rest'
                          ? 'bg-primary-soft text-primary-app'
                          : 'border border-app bg-surface text-muted hover:text-app'
                      }`}
                    >
                      <Sparkles size={13} /> Rest day
                    </button>
                    {restPickerFor === habit.id && (
                      <div className="absolute left-0 top-full z-20 mt-1.5 w-60 rounded-2xl border border-app bg-surface p-2 shadow-lift">
                        <p className="px-1.5 pb-1.5 text-[11px] text-muted">
                          {status === 'rest'
                            ? 'This day is marked as a planned rest. Tap to remove it.'
                            : 'Rest days pause the streak rather than breaking it. Use them for days you intentionally choose to rest.'}
                        </p>
                        <button
                          type="button"
                          onClick={() => void setRest(habit, selectedDate)}
                          className="btn btn-soft w-full py-2 text-xs"
                        >
                          {status === 'rest' ? 'Remove rest day' : 'Mark as rest day'}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}
              <span className="ml-auto inline-flex items-center gap-1 text-[11px] text-muted">
                <span className="h-2 w-2 rounded-full" style={{ background: habit.color }} />
                {habit.frequency === 'weekly' ? 'Weekly habit' : habit.frequency === 'custom' ? 'Specific days' : 'Daily habit'}
              </span>
            </div>
          </div>
        </div>

        {expanded && (
          <div className="border-t border-app bg-surface-2/60 p-4">
            <div className="grid grid-cols-3 gap-2">
              <div className="rounded-xl bg-surface p-3 text-center">
                <Flame size={15} className="mx-auto text-peach-500" />
                <p className="stat-number mt-1 text-xl font-semibold leading-none">{streak}</p>
                <p className="mt-1 text-[10px] text-muted">{habit.frequency === 'weekly' ? 'week streak' : 'day streak'}</p>
              </div>
              <div className="rounded-xl bg-surface p-3 text-center">
                <Trophy size={15} className="mx-auto text-amber-500" />
                <p className="stat-number mt-1 text-xl font-semibold leading-none">{longest}</p>
                <p className="mt-1 text-[10px] text-muted">longest streak</p>
              </div>
              <div className="rounded-xl bg-surface p-3 text-center">
                <CalendarCheck size={15} className="mx-auto text-sage-600 dark:text-sage-300" />
                <p className="stat-number mt-1 text-xl font-semibold leading-none">{doneLast30}</p>
                <p className="mt-1 text-[10px] text-muted">days in last 30</p>
              </div>
            </div>

            <p className="eyebrow mb-2 mt-4">Last 12 weeks</p>
            <div className="grid grid-flow-col grid-rows-7 gap-1" role="img" aria-label={`${habit.name} completion over the last 12 weeks`}>
              {heatmapDays.map((day) => {
                const key = toDateKey(day)
                const dayStatus = habitStatusOn(habit.id, key, logs)
                const scheduledDay = isHabitScheduledOn(habit, day)
                const isFutureDay = isAfter(startOfDay(day), startOfDay(new Date()))
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={isFutureDay || key > today}
                    onClick={() => {
                      setSelectedDate(key)
                      setView('list')
                    }}
                    title={`${format(day, 'd MMM yyyy')}: ${dayStatus === 'done' ? 'done' : dayStatus === 'rest' ? 'rest day' : scheduledDay ? 'not logged' : 'not scheduled'}`}
                    className="focus-ring aspect-square w-full rounded-[4px] transition-transform hover:scale-110 disabled:cursor-default"
                    style={{
                      background:
                        dayStatus === 'done'
                          ? habit.color
                          : dayStatus === 'rest'
                            ? 'var(--primary-soft)'
                            : scheduledDay
                              ? 'var(--surface-3)'
                              : 'transparent',
                      border: scheduledDay || dayStatus ? 'none' : '1px dashed var(--border)',
                      opacity: dayStatus === 'rest' ? 0.85 : scheduledDay || dayStatus ? 1 : 0.55,
                    }}
                  />
                )
              })}
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-muted">
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: habit.color }} /> Done</span>
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-primary-soft" /> Rest</span>
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm bg-surface-3" /> Not logged</span>
              <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-sm border border-dashed border-app" /> Not scheduled</span>
            </div>

            <div className="mt-4 flex flex-wrap justify-end gap-2">
              <Button variant="ghost" size="sm" icon={Archive} onClick={() => setArchiveTarget(habit)}>
                Archive habit
              </Button>
              <Button
                variant="ghost"
                size="sm"
                icon={Trash2}
                className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-300 dark:hover:bg-red-900/20"
                onClick={() => setDeleteTarget(habit)}
              >
                Delete permanently
              </Button>
            </div>
          </div>
        )}
      </article>
    )
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Habits & routines"
        icon={HeartHandshake}
        title="Small steps, gently repeated"
        subtitle="Build routines that support you — with rest days that pause your streak instead of breaking it. Missed days are part of life, and you can always begin again."
        actions={
          <>
            <SegmentedControl
              ariaLabel="Habits view"
              value={view}
              onChange={setView}
              options={[
                { value: 'list', label: 'Daily list' },
                { value: 'week', label: 'Week grid' },
              ]}
            />
            <Button icon={Plus} onClick={openAdd}>New habit</Button>
          </>
        }
      />

      {habits.length === 0 ? (
        <div className="space-y-5">
          <EmptyState
            icon={HeartHandshake}
            title="Your routine, your way"
            description="Start with one tiny habit you can picture yourself doing on an ordinary day. You can add rest days, choose specific weekdays, or aim for a few times a week."
            action={<Button icon={Plus} onClick={openAdd}>Create your first habit</Button>}
          />
          <div className="card p-4 sm:p-5">
            <p className="eyebrow mb-3">Need a little inspiration?</p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {HABIT_SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion.name}
                  type="button"
                  onClick={() => {
                    setEditing(null)
                    setForm({
                      ...emptyForm,
                      name: suggestion.name,
                      emoji: suggestion.emoji,
                      color: suggestion.color,
                    })
                    setFormError(null)
                    setFormOpen(true)
                  }}
                  className="focus-ring flex items-center gap-3 rounded-2xl border border-app bg-surface-2/60 px-3.5 py-3 text-left text-sm font-medium text-soft transition-colors hover:border-lavender-300 hover:text-app"
                >
                  <span className="text-lg" aria-hidden="true">{suggestion.emoji}</span>
                  <span className="min-w-0 flex-1 truncate">{suggestion.name}</span>
                  <Plus size={14} className="shrink-0 text-muted" />
                </button>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Today summary */}
          <section className="grid gap-4 lg:grid-cols-[1.15fr_.85fr]">
            <div className="card p-4 sm:p-5">
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <DateNavigator
                  label={selectedDate === today ? `Today · ${format(selected, 'd MMM')}` : format(selected, 'EEE, d MMM')}
                  onPrev={() => setSelectedDate(toDateKey(addDays(selected, -1)))}
                  onNext={() => setSelectedDate(toDateKey(addDays(selected, 1)))}
                  onToday={() => setSelectedDate(today)}
                  nextDisabled={selectedDate >= today}
                />
                <span className="chip">{restCount > 0 ? `${restCount} rest ${restCount === 1 ? 'day' : 'days'}` : 'Gentle consistency'}</span>
              </div>
              <div className="flex flex-col items-center gap-5 sm:flex-row">
                <ProgressRing value={activeTotal > 0 ? completionPercent : null} size={120} stroke={10} color="#9671c2">
                  <span className="stat-number text-2xl font-semibold leading-none">{doneCount}<span className="text-base font-medium text-muted">/{activeTotal}</span></span>
                  <span className="mt-1 text-[10px] text-muted">habits done</span>
                </ProgressRing>
                <div className="min-w-0 flex-1 text-center sm:text-left">
                  <p className="font-display text-xl font-semibold leading-snug">
                    {activeTotal === 0
                      ? restCount > 0
                        ? 'A planned rest day. Enjoy it.'
                        : 'Nothing scheduled for this day.'
                      : doneCount === activeTotal
                        ? 'Everything for today is done. Beautifully gentle.'
                        : doneCount === 0
                          ? 'A fresh start — pick just one.'
                          : 'You’re partway there. No rush.'}
                  </p>
                  <p className="mt-1.5 text-xs leading-relaxed text-muted">
                    {scheduled.length} {scheduled.length === 1 ? 'habit is' : 'habits are'} scheduled for {relativeDayLabel(selectedDate).toLowerCase()}.
                    {restCount > 0 ? ' Rest days are excluded from today’s total.' : ''}
                  </p>
                  <div className="mt-3 flex flex-wrap justify-center gap-2 sm:justify-start">
                    <span className="chip"><Flame size={12} className="text-peach-500" /> Best current streak: {bestStreak.streak || 0} {bestStreak.streak === 1 ? 'day' : 'days'}</span>
                    <span className="chip"><CalendarCheck size={12} className="text-sage-600 dark:text-sage-300" /> {weekDone} completions this week</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="card bg-gradient-hero p-4 sm:p-5">
              <p className="eyebrow mb-1.5">A gentle reminder</p>
              <p className="font-display text-xl font-medium leading-snug">
                Habits are meant to serve your life — not the other way around.
              </p>
              <p className="mt-2 text-xs leading-relaxed text-soft">
                A streak is a nice thing to notice, never a score. If a routine stops fitting, you can change it, pause it or archive it without guilt.
              </p>
              <div className="mt-3 flex items-center gap-2 text-[11px] font-semibold text-primary-app">
                <Sparkles size={13} /> Rest days keep your rhythm intact
              </div>
            </div>
          </section>

          {view === 'list' ? (
            <section>
              <SectionTitle
                title={`Routine for ${selectedDate === today ? 'today' : formatDate(selectedDate, 'EEEE, d MMM')}`}
                subtitle={scheduled.length > 0 ? 'Tap “Mark done” or choose a rest day. Open the arrow for history and streaks.' : 'No habits are scheduled for this day.'}
                icon={CheckCircle2}
              />
              {scheduled.length === 0 ? (
                <div className="rounded-3xl border border-dashed border-app bg-surface-2/50 px-5 py-8 text-center">
                  <p className="text-sm font-semibold">A free day</p>
                  <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
                    None of your habits are scheduled for this weekday. You can still log a habit from the week grid, or add another habit.
                  </p>
                </div>
              ) : (
                <div className="grid gap-3.5 xl:grid-cols-2">
                  {scheduled.map((habit) => habitCard(habit))}
                </div>
              )}

              {notScheduled.length > 0 && (
                <div className="mt-6">
                  <SectionTitle
                    title="Not scheduled today"
                    subtitle="These habits have their own days or weekly targets"
                  />
                  <div className="grid gap-3.5 xl:grid-cols-2">
                    {notScheduled.map((habit) => habitCard(habit, true))}
                  </div>
                </div>
              )}
            </section>
          ) : (
            <section className="card overflow-hidden">
              <div className="border-b border-app px-4 py-4 sm:px-5">
                <SectionTitle
                  title="Week grid"
                  subtitle={`${format(weekDays[0], 'd MMM')} – ${format(weekDays[6], 'd MMM yyyy')} · tap any past or present cell to mark it done`}
                  icon={CalendarCheck}
                />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] border-collapse text-sm">
                  <thead>
                    <tr>
                      <th className="w-[42%] px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wide text-muted">Habit</th>
                      {weekDays.map((day) => {
                        const key = toDateKey(day)
                        const isTodayCell = key === today
                        return (
                          <th key={key} className="px-1.5 py-3 text-center">
                            <span className={`block text-[10px] font-bold uppercase tracking-wide ${isTodayCell ? 'text-primary-app' : 'text-muted'}`}>
                              {format(day, 'EEE')}
                            </span>
                            <span className={`mt-0.5 inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${isTodayCell ? 'bg-lavender-500 text-white' : 'text-soft'}`}>
                              {format(day, 'd')}
                            </span>
                          </th>
                        )
                      })}
                      <th className="px-3 py-3 text-right text-[10px] font-bold uppercase tracking-wide text-muted">Streak</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border)]">
                    {habits.map((habit) => {
                      const streak = habitStreak(habit, logs)
                      return (
                        <tr key={habit.id} className={selectedDate && weekKeys.includes(selectedDate) ? '' : ''}>
                          <td className="px-4 py-3">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedDate(today)
                                setExpandedId(expandedId === habit.id ? null : habit.id)
                                setView('list')
                              }}
                              className="flex items-center gap-2.5 text-left"
                            >
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base" style={{ background: `color-mix(in srgb, ${habit.color} 18%, transparent)` }}>
                                {habit.emoji}
                              </span>
                              <span className="min-w-0">
                                <span className="block truncate text-sm font-semibold text-app">{habit.name}</span>
                                <span className="block text-[10px] text-muted">{nextScheduledLabel(habit)}</span>
                              </span>
                            </button>
                          </td>
                          {weekDays.map((day) => {
                            const key = toDateKey(day)
                            const status = habitStatusOn(habit.id, key, logs)
                            const scheduledDay = isHabitScheduledOn(habit, day)
                            const futureDay = key > today
                            const isSelected = key === selectedDate
                            return (
                              <td key={key} className="px-1.5 py-2 text-center">
                                <button
                                  type="button"
                                  disabled={futureDay}
                                  onClick={() => {
                                    setSelectedDate(key)
                                    void setHabitLogStatus(habit.id, key, status === 'done' ? null : 'done')
                                  }}
                                  onContextMenu={(event) => {
                                    event.preventDefault()
                                    if (!futureDay) void setHabitLogStatus(habit.id, key, status === 'rest' ? null : 'rest')
                                  }}
                                  title={
                                    futureDay
                                      ? 'Future day'
                                      : `${habit.name} · ${format(day, 'EEE d MMM')}: ${status === 'done' ? 'Done (tap to undo)' : status === 'rest' ? 'Rest day (tap to mark done)' : scheduledDay ? 'Tap to mark done · right-click for rest day' : 'Not scheduled (tap to log anyway)'}`
                                  }
                                  className={`focus-ring mx-auto flex h-9 w-9 items-center justify-center rounded-xl text-xs font-semibold transition-all disabled:cursor-default disabled:opacity-30 ${
                                    isSelected ? 'ring-2 ring-lavender-400 ring-offset-1 ring-offset-[var(--surface)]' : ''
                                  }`}
                                  style={{
                                    background:
                                      status === 'done'
                                        ? habit.color
                                        : status === 'rest'
                                          ? 'var(--primary-soft)'
                                          : scheduledDay
                                            ? 'var(--surface-2)'
                                            : 'transparent',
                                    color: status === 'done' ? '#fff' : 'var(--muted)',
                                    border: scheduledDay || status ? 'none' : '1px dashed var(--border)',
                                  }}
                                >
                                  {status === 'done' ? (
                                    <Check size={15} strokeWidth={3} />
                                  ) : status === 'rest' ? (
                                    <Sparkles size={13} />
                                  ) : futureDay ? (
                                    ''
                                  ) : scheduledDay ? (
                                    <span className="h-1.5 w-1.5 rounded-full bg-current opacity-40" />
                                  ) : (
                                    ''
                                  )}
                                </button>
                              </td>
                            )
                          })}
                          <td className="px-3 py-2 text-right">
                            <span className="inline-flex items-center gap-1 text-xs font-semibold tabular-nums text-soft">
                              <Flame size={12} className="text-peach-500" /> {streak}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-app px-4 py-3 text-[11px] text-muted sm:px-5">
                <span className="flex items-center gap-1.5"><Check size={12} /> Tap a cell to mark done</span>
                <span className="flex items-center gap-1.5"><Sparkles size={12} /> Right-click (or use the list view) for a rest day</span>
                <span className="ml-auto text-[10px]">Tip: open a habit from the list view for the full 12-week history.</span>
              </div>
            </section>
          )}

          {archived.length > 0 && (
            <section className="card p-4 sm:p-5">
              <SectionTitle
                title="Archived habits"
                subtitle="Archived habits are kept for your records but no longer scheduled"
                icon={Archive}
              />
              <div className="space-y-2">
                {archived.map((habit) => (
                  <div key={habit.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-surface-2 px-3.5 py-3">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="text-lg" aria-hidden="true">{habit.emoji}</span>
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-app">{habit.name}</span>
                        <span className="block text-[11px] text-muted">
                          {longestHabitStreak(habit, logs)} best streak · {nextScheduledLabel(habit)}
                        </span>
                      </span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <Button
                        variant="soft"
                        size="sm"
                        icon={RotateCcw}
                        onClick={async () => {
                          await updateHabit(habit.id, { archived: false })
                          addToast({ title: `${habit.name} restored`, tone: 'success' })
                        }}
                      >
                        Restore
                      </Button>
                      <button type="button" onClick={() => setDeleteTarget(habit)} className="btn-icon h-8 w-8 hover:text-red-600" aria-label={`Delete ${habit.name} permanently`}>
                        <Trash2 size={14} />
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <InfoNote tone="neutral">
        Streaks follow the schedule you choose. For daily and specific-day habits, a rest day pauses the streak instead of resetting it; weekly habits build a streak for each week you reach your chosen number of days. Consistency is offered as encouragement, never as a measure of your worth.
      </InfoNote>

      {/* Habit editor */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit habit' : 'New habit'}
        description="Choose something small enough to feel doable on an ordinary day."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button icon={Check} loading={saving} onClick={() => void saveHabit()}>
              {editing ? 'Save changes' : 'Create habit'}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {!editing && (
            <div>
              <p className="label">Need inspiration?</p>
              <div className="flex flex-wrap gap-1.5">
                {HABIT_SUGGESTIONS.map((suggestion) => (
                  <button
                    key={suggestion.name}
                    type="button"
                    onClick={() => applySuggestion(suggestion)}
                    className="chip text-[11px]"
                  >
                    {suggestion.emoji} {suggestion.name}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
            <Field label="Habit name">
              <input
                className="input"
                placeholder="e.g. Morning stretch"
                value={form.name}
                maxLength={60}
                onChange={(event) => {
                  setForm((current) => ({ ...current, name: event.target.value }))
                  setFormError(null)
                }}
                autoFocus
              />
            </Field>
            <div>
              <p className="label">Icon</p>
              <div className="flex max-w-[230px] flex-wrap gap-1 rounded-xl border border-app bg-surface p-1.5">
                {HABIT_EMOJIS.map((emoji) => (
                  <button
                    key={emoji}
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, emoji }))}
                    aria-label={`Choose icon ${emoji}`}
                    aria-pressed={form.emoji === emoji}
                    className={`flex h-8 w-8 items-center justify-center rounded-lg text-base transition-colors ${
                      form.emoji === emoji ? 'bg-primary-soft ring-1 ring-lavender-400' : 'hover:bg-surface-2'
                    }`}
                  >
                    {emoji}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <Field label="A short note to yourself" optional>
            <input
              className="input"
              placeholder="Why does this habit matter to you?"
              value={form.description}
              maxLength={120}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            />
          </Field>

          <div>
            <p className="label">Colour</p>
            <div className="flex flex-wrap gap-2">
              {HABIT_COLORS.map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={() => setForm((current) => ({ ...current, color }))}
                  aria-label={`Choose colour ${color}`}
                  aria-pressed={form.color === color}
                  className={`focus-ring h-8 w-8 rounded-full transition-transform ${form.color === color ? 'scale-110 ring-2 ring-offset-2 ring-offset-[var(--surface)]' : ''}`}
                  style={{ background: color, boxShadow: form.color === color ? `0 0 0 2px ${color}` : undefined }}
                />
              ))}
            </div>
          </div>

          <div>
            <p className="label">How often?</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {[
                { value: 'daily' as HabitFrequency, title: 'Every day', note: 'A simple daily rhythm' },
                { value: 'custom' as HabitFrequency, title: 'Specific days', note: 'Choose weekdays that suit you' },
                { value: 'weekly' as HabitFrequency, title: 'Times per week', note: 'Flexible weekly target' },
              ].map((option) => {
                const active = form.frequency === option.value
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => {
                      setForm((current) => ({ ...current, frequency: option.value }))
                      setFormError(null)
                    }}
                    className={`focus-ring rounded-2xl border px-3.5 py-3 text-left transition-all ${
                      active ? 'border-lavender-400 bg-primary-soft shadow-soft' : 'border-app bg-surface hover:bg-surface-2'
                    }`}
                  >
                    <span className={`block text-sm font-semibold ${active ? 'text-primary-app' : 'text-app'}`}>{option.title}</span>
                    <span className="mt-0.5 block text-[11px] leading-snug text-muted">{option.note}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {form.frequency === 'custom' && (
            <div>
              <p className="label">Which days?</p>
              <div className="grid grid-cols-7 gap-1.5">
                {DAY_LABELS_SHORT.map((label, index) => {
                  const active = form.daysOfWeek.includes(index)
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => toggleDay(index)}
                      aria-pressed={active}
                      className={`focus-ring rounded-xl border py-2 text-center text-xs font-semibold transition-all ${
                        active
                          ? 'border-transparent bg-lavender-500 text-white shadow-soft'
                          : 'border-app bg-surface text-muted hover:bg-surface-2'
                      }`}
                    >
                      {DAY_LABELS_MIN[index]}
                      <span className="sr-only">{label}</span>
                    </button>
                  )
                })}
              </div>
              <p className="mt-1.5 text-[11px] text-muted">
                Selected: {form.daysOfWeek.length > 0 ? form.daysOfWeek.map((day) => DAY_LABELS_SHORT[day]).join(', ') : 'none yet'}
              </p>
            </div>
          )}

          {form.frequency === 'weekly' && (
            <Field label="Target per week" hint="You can log this habit on any day. A week counts toward your streak once you reach this target.">
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5, 6, 7].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, targetPerWeek: String(count) }))}
                    aria-pressed={form.targetPerWeek === String(count)}
                    className={`focus-ring h-10 flex-1 rounded-xl border text-sm font-semibold transition-all ${
                      form.targetPerWeek === String(count)
                        ? 'border-transparent bg-lavender-500 text-white shadow-soft'
                        : 'border-app bg-surface text-muted hover:bg-surface-2'
                    }`}
                  >
                    {count}
                  </button>
                ))}
              </div>
            </Field>
          )}

          <div className="rounded-2xl border border-app bg-surface-2 p-4">
            <Toggle
              checked={form.reminderEnabled}
              onChange={(checked) => setForm((current) => ({ ...current, reminderEnabled: checked }))}
              label="Gentle daily reminder"
              description="Shows a reminder while Bloom is open in your browser at this time. Notifications outside the app depend on your browser and device settings."
            />
            {form.reminderEnabled && (
              <div className="mt-3 max-w-[180px]">
                <Field label="Reminder time">
                  <input
                    className="input"
                    type="time"
                    value={form.reminderTime}
                    onChange={(event) => setForm((current) => ({ ...current, reminderTime: event.target.value }))}
                  />
                </Field>
              </div>
            )}
          </div>

          {formError && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">
              {formError}
            </p>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(archiveTarget)}
        title={`Archive “${archiveTarget?.name}”?`}
        description="It will stop appearing in your daily routine and week grid. Its history is kept, and you can restore it anytime from the archived list."
        confirmLabel="Archive habit"
        danger={false}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={async () => {
          if (archiveTarget) {
            await updateHabit(archiveTarget.id, { archived: true })
            addToast({ title: `${archiveTarget.name} archived`, message: 'You can restore it anytime.', tone: 'success' })
          }
          setArchiveTarget(null)
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete “${deleteTarget?.name}” permanently?`}
        description="This removes the habit and every check-in recorded for it. This cannot be undone. Archiving keeps the history instead."
        confirmLabel="Delete permanently"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteHabit(deleteTarget.id)
            addToast({ title: `${deleteTarget.name} deleted`, tone: 'success' })
          }
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}
