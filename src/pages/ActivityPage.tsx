import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { addDays, endOfYear, format, startOfYear, subMonths } from 'date-fns'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity as ActivityIcon,
  Bike,
  Check,
  Clock,
  Dumbbell,
  Flame,
  Flower2,
  Footprints,
  Pencil,
  PersonStanding,
  Plus,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  Weight,
  Wind,
} from 'lucide-react'
import { db } from '../database/db'
import {
  addActivity,
  deleteActivity,
  getActivitiesByDate,
  getActivitiesInRange,
  updateActivity,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import { getPeriodSummary } from '../services/analytics'
import type { Activity, ActivityCategory, DateKey } from '../types/models'
import { ACTIVITY_CATEGORIES, CHART_PALETTE } from '../utils/constants'
import {
  formatDate,
  formatMinutes,
  fromDateKey,
  getRange,
  getWeekDays,
  relativeDayLabel,
  toDateKey,
  todayKey,
} from '../utils/dates'
import {
  Button,
  ChartTooltip,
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
  StatCard,
} from '../components/ui'

type ChartTab = 'week' | 'month' | 'year'

const CATEGORY_MAP = Object.fromEntries(ACTIVITY_CATEGORIES.map((category) => [category.value, category])) as Record<
  ActivityCategory,
  (typeof ACTIVITY_CATEGORIES)[number]
>

function ActivityGlyph({ category, size = 16 }: { category: ActivityCategory; size?: number }) {
  const props = { size, strokeWidth: 1.9 }
  switch (category) {
    case 'walking':
      return <Footprints {...props} />
    case 'running':
      return <Wind {...props} />
    case 'cycling':
      return <Bike {...props} />
    case 'yoga':
      return <Flower2 {...props} />
    case 'gym':
      return <Dumbbell {...props} />
    case 'strength':
      return <Weight {...props} />
    case 'stretching':
      return <PersonStanding {...props} />
    case 'meditation':
      return <Sparkles {...props} />
    default:
      return <ActivityIcon {...props} />
  }
}

interface ActivityFormState {
  name: string
  category: ActivityCategory
  date: DateKey
  startTime: string
  duration: string
  intensity: 'gentle' | 'moderate' | 'energetic'
  notes: string
}

const blankForm = (date: DateKey): ActivityFormState => ({
  name: '',
  category: 'walking',
  date,
  startTime: format(new Date(), 'HH:mm'),
  duration: '20',
  intensity: 'gentle',
  notes: '',
})

export function ActivityPage() {
  const { settings, updateSettings, addToast } = useApp()
  const today = todayKey()
  const [selectedDate, setSelectedDate] = useState<DateKey>(today)
  const [searchParams, setSearchParams] = useSearchParams()
  const [chartTab, setChartTab] = useState<ChartTab>('week')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Activity | null>(null)
  const [form, setForm] = useState<ActivityFormState>(blankForm(today))
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null)
  const [goalOpen, setGoalOpen] = useState(false)
  const [goalInput, setGoalInput] = useState('30')

  const weekStartsOn = settings?.weekStartsOn ?? 1
  const dayEntries = useLiveQuery(() => getActivitiesByDate(selectedDate), [selectedDate], [])
  const dayTotal = dayEntries.reduce((sum, entry) => sum + entry.durationMin, 0)
  const dailyGoal = settings?.goals.activityMin ?? 30

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setEditing(null)
      setForm(blankForm(selectedDate))
      setFormOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams, selectedDate])

  const stats = useLiveQuery(async () => {
    const now = new Date()
    const [week, month, previousMonth, year] = await Promise.all([
      getPeriodSummary(getRange('week', now, weekStartsOn)),
      getPeriodSummary(getRange('month', now, weekStartsOn)),
      getPeriodSummary(getRange('month', subMonths(now, 1), weekStartsOn)),
      getPeriodSummary(getRange('year', now, weekStartsOn)),
    ])
    return { week, month, previousMonth, year }
  }, [today, weekStartsOn])

  const charts = useLiveQuery(async () => {
    const now = new Date()
    // Week
    const weekRange = getRange('week', now, weekStartsOn)
    const weekEntries = await getActivitiesInRange(toDateKey(weekRange.start), toDateKey(weekRange.end))
    const weekDays = getWeekDays(now, weekStartsOn).map((day) => {
      const key = toDateKey(day)
      const dayList = weekEntries.filter((entry) => entry.date === key)
      return {
        label: format(day, 'EEE'),
        date: key,
        value: dayList.length > 0 ? dayList.reduce((sum, entry) => sum + entry.durationMin, 0) : null,
        isToday: key === today,
      }
    })

    // Month category distribution
    const monthRange = getRange('month', now, weekStartsOn)
    const monthEntries = await getActivitiesInRange(toDateKey(monthRange.start), toDateKey(monthRange.end))
    const categoryMap = new Map<ActivityCategory, number>()
    for (const entry of monthEntries) {
      categoryMap.set(entry.category, (categoryMap.get(entry.category) ?? 0) + entry.durationMin)
    }
    const monthCategories = [...categoryMap.entries()]
      .map(([category, minutes]) => ({
        key: category,
        name: CATEGORY_MAP[category].label,
        value: minutes,
        color: CATEGORY_MAP[category].color,
      }))
      .sort((a, b) => b.value - a.value)

    // Year
    const year = now.getFullYear()
    const yearEntries = await getActivitiesInRange(toDateKey(startOfYear(now)), toDateKey(endOfYear(now)))
    const yearMonths = Array.from({ length: 12 }, (_, month) => {
      const monthEntriesForYear = yearEntries.filter((entry) => Number(entry.date.slice(5, 7)) === month + 1)
      return {
        label: format(new Date(year, month, 1), 'MMM'),
        value: monthEntriesForYear.length > 0 ? monthEntriesForYear.reduce((sum, entry) => sum + entry.durationMin, 0) : null,
      }
    })

    return { weekDays, monthCategories, yearMonths, weekHasData: weekEntries.length > 0, yearHasData: yearEntries.length > 0 }
  }, [today, weekStartsOn])

  const recent = useLiveQuery(() => db.activities.orderBy('date').reverse().limit(10).toArray(), [today], [])

  if (!settings) return null

  const openAdd = () => {
    setEditing(null)
    setForm(blankForm(selectedDate))
    setFormError(null)
    setFormOpen(true)
  }

  const openEdit = (activity: Activity) => {
    setEditing(activity)
    setForm({
      name: activity.name,
      category: activity.category,
      date: activity.date,
      startTime: activity.startTime,
      duration: String(activity.durationMin),
      intensity: activity.intensity,
      notes: activity.notes ?? '',
    })
    setFormError(null)
    setFormOpen(true)
  }

  const save = async () => {
    const minutes = Number(form.duration)
    const name = form.name.trim() || CATEGORY_MAP[form.category].label
    if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 600) {
      setFormError('Duration should be between 1 and 600 minutes.')
      return
    }
    if (form.date > today) {
      setFormError('Choose today or an earlier date.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        name,
        category: form.category,
        date: form.date,
        startTime: form.startTime,
        durationMin: Math.round(minutes),
        intensity: form.intensity,
        notes: form.notes.trim() || undefined,
      }
      if (editing) {
        await updateActivity(editing.id, payload)
        addToast({ title: 'Activity updated', tone: 'success' })
      } else {
        await addActivity(payload)
        addToast({ title: `${name} logged`, message: `${formatMinutes(minutes)} of movement recorded.`, tone: 'success' })
      }
      setFormOpen(false)
      setSelectedDate(form.date)
    } finally {
      setSaving(false)
    }
  }

  const saveGoal = async () => {
    const value = Number(goalInput)
    if (!Number.isFinite(value) || value < 0 || value > 600) {
      addToast({ title: 'Enter a goal between 0 and 600 minutes', tone: 'warning' })
      return
    }
    await updateSettings({ goals: { ...settings.goals, activityMin: Math.round(value) } })
    addToast({ title: 'Movement goal updated', tone: 'success' })
    setGoalOpen(false)
  }

  const dayPercent = dailyGoal > 0 ? (dayTotal / dailyGoal) * 100 : null
  const monthChange =
    stats && stats.month.activityMinutes >= 0 && stats.previousMonth.activityMinutes > 0
      ? ((stats.month.activityMinutes - stats.previousMonth.activityMinutes) / stats.previousMonth.activityMinutes) * 100
      : null

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Physical activity"
        icon={ActivityIcon}
        title="Movement, in your own rhythm"
        subtitle="Walking, stretching, dancing, resting — all of it belongs. Move in ways that feel kind to your body, and remember that more is not always better."
        actions={
          <>
            <Button variant="secondary" icon={Target} onClick={() => { setGoalInput(String(dailyGoal)); setGoalOpen(true) }}>
              Goal · {dailyGoal} min
            </Button>
            <Button icon={Plus} onClick={openAdd}>Log activity</Button>
          </>
        }
      />

      <section className="grid gap-4 lg:grid-cols-[.95fr_1.05fr]">
        {/* Selected day */}
        <div className="card p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <DateNavigator
              label={format(fromDateKey(selectedDate), 'EEE, d MMM')}
              onPrev={() => setSelectedDate(toDateKey(addDays(fromDateKey(selectedDate), -1)))}
              onNext={() => setSelectedDate(toDateKey(addDays(fromDateKey(selectedDate), 1)))}
              onToday={() => setSelectedDate(today)}
              nextDisabled={selectedDate >= today}
            />
            <Button size="sm" variant="soft" icon={Plus} onClick={openAdd}>Add</Button>
          </div>

          <div className="flex flex-col items-center gap-5 sm:flex-row">
            <ProgressRing value={dayPercent} size={128} stroke={10} color="#eb7c4d">
              <span className="stat-number text-2xl font-semibold leading-none">{dayEntries.length > 0 ? formatMinutes(dayTotal) : '—'}</span>
              <span className="mt-1 text-[10px] text-muted">{dayEntries.length > 0 ? `of ${dailyGoal} min` : 'nothing logged'}</span>
            </ProgressRing>
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <p className="font-display text-xl font-semibold leading-snug">
                {dayEntries.length === 0
                  ? 'A day of rest, or a day still unfolding.'
                  : dayPercent !== null && dayPercent >= 100
                    ? 'You moved in a way that felt right.'
                    : 'A little movement is a lovely thing.'}
              </p>
              <p className="mt-1.5 text-xs leading-relaxed text-muted">
                {dayEntries.length === 0
                  ? 'No sessions logged for this day. Rest is allowed, and you can add something whenever you like.'
                  : `${dayEntries.length} ${dayEntries.length === 1 ? 'session' : 'sessions'} totaling ${formatMinutes(dayTotal)}. Your personal reference is ${dailyGoal} minutes.`}
              </p>
              {dayPercent !== null && dayPercent >= 100 && (
                <p className="mt-2 text-[11px] font-medium text-sage-600 dark:text-sage-300">
                  Goal reached — no need to push further. Gentle movement still counts.
                </p>
              )}
            </div>
          </div>

          <div className="mt-5">
            <p className="eyebrow mb-2">Sessions on this day</p>
            {dayEntries.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-app bg-surface-2/50 px-4 py-5 text-center text-xs text-muted">
                Nothing logged yet.
              </div>
            ) : (
              <div className="space-y-1.5">
                {dayEntries.map((entry) => (
                  <div key={entry.id} className="group flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2.5">
                    <span
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
                      style={{ background: CATEGORY_MAP[entry.category].color }}
                    >
                      <ActivityGlyph category={entry.category} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-app">{entry.name}</p>
                      <p className="text-[11px] text-muted">
                        {entry.startTime} · {formatMinutes(entry.durationMin)} · {entry.intensity}
                      </p>
                      {entry.notes && <p className="mt-0.5 truncate text-[11px] italic text-muted">“{entry.notes}”</p>}
                    </div>
                    <button type="button" onClick={() => openEdit(entry)} className="btn-icon h-7 w-7" aria-label={`Edit ${entry.name}`}>
                      <Pencil size={13} />
                    </button>
                    <button type="button" onClick={() => setDeleteTarget(entry)} className="btn-icon h-7 w-7 hover:text-red-600" aria-label={`Delete ${entry.name}`}>
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Charts */}
        <div className="card flex flex-col p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow mb-1">Movement patterns</p>
              <h2 className="font-display text-xl font-semibold tracking-tight">
                {chartTab === 'week'
                  ? 'This week'
                  : chartTab === 'month'
                    ? 'This month by activity'
                    : `${new Date().getFullYear()} by month`}
              </h2>
            </div>
            <SegmentedControl
              size="sm"
              ariaLabel="Movement chart period"
              value={chartTab}
              onChange={setChartTab}
              options={[
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month' },
                { value: 'year', label: 'Year' },
              ]}
            />
          </div>

          {chartTab === 'week' && (
            charts?.weekHasData ? (
              <>
                <div className="h-[230px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.weekDays} margin={{ top: 8, right: 6, left: -18, bottom: 0 }} barCategoryGap="26%">
                      <CartesianGrid vertical={false} strokeDasharray="3 6" />
                      <XAxis dataKey="label" axisLine={false} tickLine={false} />
                      <YAxis axisLine={false} tickLine={false} width={36} />
                      <Tooltip
                        cursor={{ fill: 'var(--surface-2)', radius: 8 }}
                        content={<ChartTooltip formatter={(value) => `${value} min`} />}
                      />
                      <Bar dataKey="value" name="Movement" radius={[8, 8, 3, 3]}>
                        {charts.weekDays.map((day) => (
                          <Cell key={day.date} fill={day.isToday ? '#eb7c4d' : '#fcc2a3'} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-[11px] text-muted">Minutes of recorded movement per day. Empty days mean no session was logged.</p>
              </>
            ) : (
              <ChartEmpty text="No movement recorded this week yet. Log a walk, stretch or workout to see your week take shape." />
            )
          )}

          {chartTab === 'month' && (
            charts && charts.monthCategories.length > 0 ? (
              <>
                <div className="grid flex-1 items-center gap-4 sm:grid-cols-[180px_1fr]">
                  <div className="h-[190px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={charts.monthCategories}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={46}
                          outerRadius={78}
                          paddingAngle={3}
                          stroke="none"
                        >
                          {charts.monthCategories.map((entry, index) => (
                            <Cell key={entry.key} fill={entry.color || CHART_PALETTE[index % CHART_PALETTE.length]} />
                          ))}
                        </Pie>
                        <Tooltip content={<ChartTooltip formatter={(value) => `${value} min`} />} />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="space-y-2">
                    {charts.monthCategories.map((category) => (
                      <div key={category.key} className="flex items-center justify-between gap-3 text-xs">
                        <span className="flex min-w-0 items-center gap-2 text-soft">
                          <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: category.color }} />
                          <span className="truncate">{category.name}</span>
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums text-app">{formatMinutes(category.value)}</span>
                      </div>
                    ))}
                  </div>
                </div>
                <p className="mt-2 text-[11px] text-muted">Share of recorded minutes by activity this month.</p>
              </>
            ) : (
              <ChartEmpty text="No sessions recorded this month yet. Your activity mix will appear here once you log something." />
            )
          )}

          {chartTab === 'year' && (
            charts?.yearHasData ? (
              <>
                <div className="h-[230px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={charts.yearMonths} margin={{ top: 8, right: 6, left: -18, bottom: 0 }} barCategoryGap="24%">
                      <CartesianGrid vertical={false} strokeDasharray="3 6" />
                      <XAxis dataKey="label" axisLine={false} tickLine={false} />
                      <YAxis axisLine={false} tickLine={false} width={36} />
                      <Tooltip
                        cursor={{ fill: 'var(--surface-2)', radius: 8 }}
                        content={<ChartTooltip formatter={(value) => `${value} min`} />}
                      />
                      <Bar dataKey="value" name="Movement" fill="#b293d6" radius={[8, 8, 3, 3]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <p className="mt-2 text-[11px] text-muted">Total recorded movement minutes per month. Months without records stay empty.</p>
              </>
            ) : (
              <ChartEmpty text="No movement recorded this year yet. Every session you log will gather here, month by month." />
            )
          )}
        </div>
      </section>

      {/* Stats */}
      <section>
        <SectionTitle title="Movement overview" subtitle="Real totals from your records — never estimated or filled in" icon={TrendingUp} />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
          <StatCard
            icon={Clock}
            label="This week"
            value={stats ? (stats.week.activityDays > 0 ? formatMinutes(stats.week.activityMinutes) : '—') : '—'}
            hint={stats ? (stats.week.activityDays > 0 ? `On ${stats.week.activityDays} ${stats.week.activityDays === 1 ? 'day' : 'days'} this week` : 'No sessions logged this week yet.') : 'Loading…'}
            tone="peach"
          />
          <StatCard
            icon={Flame}
            label="This month"
            value={stats ? (stats.month.activityDays > 0 ? formatMinutes(stats.month.activityMinutes) : '—') : '—'}
            hint={stats ? (stats.month.activityDays > 0 ? `${stats.month.activitySessions} ${stats.month.activitySessions === 1 ? 'session' : 'sessions'} across ${stats.month.activityDays} ${stats.month.activityDays === 1 ? 'day' : 'days'}` : 'No sessions logged this month yet.') : 'Loading…'}
            tone="lavender"
          />
          <StatCard
            icon={TrendingUp}
            label="Vs last month"
            value={monthChange === null ? '—' : `${monthChange > 0 ? '+' : ''}${Math.round(monthChange)}%`}
            hint={
              monthChange === null
                ? 'Needs movement records in both this month and last month.'
                : `Last month: ${formatMinutes(stats?.previousMonth.activityMinutes ?? 0)} across ${stats?.previousMonth.activityDays ?? 0} ${stats?.previousMonth.activityDays === 1 ? 'day' : 'days'}.`
            }
            tone={monthChange !== null && monthChange < 0 ? 'slate' : 'sage'}
          />
          <StatCard
            icon={ActivityIcon}
            label={`${new Date().getFullYear()} so far`}
            value={stats ? (stats.year.activityDays > 0 ? formatMinutes(stats.year.activityMinutes) : '—') : '—'}
            hint={stats ? (stats.year.activityDays > 0 ? `Recorded on ${stats.year.activityDays} ${stats.year.activityDays === 1 ? 'day' : 'days'} this year.` : 'No movement recorded this year yet.') : 'Loading…'}
            tone="blush"
          />
        </div>
        {stats && stats.month.activityDays > 0 && stats.previousMonth.activityDays > 0 && (
          <p className="mt-3 text-xs leading-relaxed text-muted">
            This month you recorded movement on {stats.month.activityDays} days, compared with {stats.previousMonth.activityDays} days last month. A lower number is not a failure — it is simply information about your month.
          </p>
        )}
      </section>

      {/* History */}
      <section className="card p-4 sm:p-5">
        <SectionTitle title="Recent activity history" subtitle="Your latest ten recorded sessions" icon={Clock} />
        {recent && recent.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-app text-[10px] font-bold uppercase tracking-wide text-muted">
                  <th className="pb-2 pr-3 font-bold">Activity</th>
                  <th className="pb-2 pr-3 font-bold">Date</th>
                  <th className="pb-2 pr-3 font-bold">Time</th>
                  <th className="pb-2 pr-3 font-bold">Duration</th>
                  <th className="pb-2 pr-3 font-bold">Intensity</th>
                  <th className="pb-2 text-right font-bold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {recent.map((entry) => (
                  <tr key={entry.id}>
                    <td className="py-2.5 pr-3">
                      <span className="flex items-center gap-2 font-medium text-app">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white" style={{ background: CATEGORY_MAP[entry.category].color }}>
                          <ActivityGlyph category={entry.category} size={13} />
                        </span>
                        {entry.name}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-xs text-soft">{relativeDayLabel(entry.date)} · {formatDate(entry.date, 'd MMM')}</td>
                    <td className="py-2.5 pr-3 text-xs tabular-nums text-soft">{entry.startTime}</td>
                    <td className="py-2.5 pr-3 text-xs font-semibold tabular-nums text-app">{formatMinutes(entry.durationMin)}</td>
                    <td className="py-2.5 pr-3 text-xs capitalize text-soft">{entry.intensity}</td>
                    <td className="py-2.5 text-right">
                      <button type="button" onClick={() => openEdit(entry)} className="btn-icon h-7 w-7" aria-label={`Edit ${entry.name}`}>
                        <Pencil size={13} />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(entry)} className="btn-icon h-7 w-7 hover:text-red-600" aria-label={`Delete ${entry.name}`}>
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState
            icon={ActivityIcon}
            title="No movement logged yet"
            description="Start with something small — a ten-minute walk, a few gentle stretches, or a dance to your favourite song."
            action={<Button icon={Plus} onClick={openAdd}>Log your first activity</Button>}
          />
        )}
      </section>

      <InfoNote tone="sage">
        Sustainable movement looks different every day. Bloom is here to help you notice what you enjoy and how it fits into your life — not to push you toward exhaustion. If movement causes pain or you have health concerns, speak with a qualified professional.
      </InfoNote>

      {/* Activity form modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit activity' : 'Log movement'}
        description="Record what you did, for how long, and how it felt."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button icon={Check} loading={saving} onClick={() => void save()}>
              {editing ? 'Save changes' : 'Log activity'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <p className="label">Activity type</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {ACTIVITY_CATEGORIES.map((category) => {
                const active = form.category === category.value
                return (
                  <button
                    key={category.value}
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, category: category.value }))}
                    className={`focus-ring flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-xs font-semibold transition-all ${
                      active ? 'border-lavender-400 bg-primary-soft text-primary-app shadow-soft' : 'border-app bg-surface text-soft hover:bg-surface-2'
                    }`}
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-xl text-white" style={{ background: category.color }}>
                      <ActivityGlyph category={category.value} size={15} />
                    </span>
                    {category.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Activity name" optional hint={`Leave blank to use “${CATEGORY_MAP[form.category].label}”.`}>
              <input
                className="input"
                placeholder={CATEGORY_MAP[form.category].label}
                value={form.name}
                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                maxLength={60}
              />
            </Field>
            <Field label="Date">
              <input
                className="input"
                type="date"
                max={today}
                value={form.date}
                onChange={(event) => setForm((current) => ({ ...current, date: event.target.value || today }))}
              />
            </Field>
            <Field label="Duration (minutes)">
              <input
                className="input"
                type="number"
                min={1}
                max={600}
                value={form.duration}
                onChange={(event) => {
                  setForm((current) => ({ ...current, duration: event.target.value }))
                  setFormError(null)
                }}
              />
            </Field>
            <Field label="Start time">
              <input className="input" type="time" value={form.startTime} onChange={(event) => setForm((current) => ({ ...current, startTime: event.target.value }))} />
            </Field>
            <Field label="How did it feel?">
              <select className="select" value={form.intensity} onChange={(event) => setForm((current) => ({ ...current, intensity: event.target.value as ActivityFormState['intensity'] }))}>
                <option value="gentle">Gentle — easy and restorative</option>
                <option value="moderate">Moderate — comfortably challenged</option>
                <option value="energetic">Energetic — strong effort</option>
              </select>
            </Field>
            <Field label="Notes" optional className="sm:col-span-2">
              <textarea
                className="textarea"
                rows={2}
                placeholder="How did it feel? Anything you'd like to remember?"
                value={form.notes}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
              />
            </Field>
          </div>
          {formError && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">{formError}</p>}
        </div>
      </Modal>

      {/* Goal modal */}
      <Modal
        open={goalOpen}
        onClose={() => setGoalOpen(false)}
        title="Your movement reference"
        description="A gentle personal goal, not a prescription. Set 0 to track without a daily target."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setGoalOpen(false)}>Cancel</Button>
            <Button icon={Check} onClick={() => void saveGoal()}>Save goal</Button>
          </>
        }
      >
        <Field label="Movement per day (minutes)" hint="Choose something realistic and kind to your body.">
          <input className="input" type="number" min={0} max={600} step={5} value={goalInput} onChange={(event) => setGoalInput(event.target.value)} autoFocus />
        </Field>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name ?? 'this activity'}?`}
        description="This session will be removed from your activity history and reports."
        confirmLabel="Delete session"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteActivity(deleteTarget.id)
            addToast({ title: 'Activity deleted', tone: 'success' })
          }
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}

function ChartEmpty({ text }: { text: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-app px-6 py-10 text-center">
      <BarChart3Icon />
      <p className="mt-3 max-w-xs text-xs leading-relaxed text-muted">{text}</p>
    </div>
  )
}

function BarChart3Icon() {
  return (
    <span className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-2 text-muted">
      <ActivityIcon size={21} />
    </span>
  )
}


