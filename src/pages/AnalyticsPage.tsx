import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  addDays,
  addMonths,
  addQuarters,
  addWeeks,
  addYears,
  differenceInCalendarDays,
  format,
  isAfter,
  startOfDay,
  subDays,
} from 'date-fns'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity as ActivityIcon,
  BarChart3,
  CalendarRange,
  Droplets,
  Flame,
  HeartHandshake,
  Lightbulb,
  MoonStar,
  Smile,
  Sparkles,
  TrendingUp,
  UtensilsCrossed,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import { db } from '../database/db'
import {
  calculateHabitCompletion,
  getObservationTrends,
  getPeriodSummary,
  moodSeries,
  nutritionSeries,
  sleepSeries,
  sumNutrition,
  waterSeries,
  activitySeries,
  type PeriodSummary,
} from '../services/analytics'
import { useApp } from '../context/AppContext'
import type { DateKey, Habit, RangeKey } from '../types/models'
import { CHART_COLORS, MOOD_MAP } from '../utils/constants'
import {
  formatDate,
  formatMinutes,
  fromDateKey,
  getDateKeysInRange,
  getPreviousPeriodRange,
  getRange,
  toDateKey,
  todayKey,
} from '../utils/dates'
import {
  ChartTooltip,
  DateNavigator,
  EmptyState,
  InfoNote,
  PageHeader,
  SectionTitle,
  SegmentedControl,
  StatCard,
} from '../components/ui'

type PeriodKey = 'week' | 'month' | 'quarter' | 'year' | 'custom'
type ChartMetric = 'nutrition' | 'hydration' | 'activity' | 'sleep' | 'mood'
type NutritionKey = 'calories' | 'protein' | 'fibre'

const PERIOD_OPTIONS: { value: PeriodKey; label: string }[] = [
  { value: 'week', label: 'Week' },
  { value: 'month', label: 'Month' },
  { value: 'quarter', label: 'Quarter' },
  { value: 'year', label: 'Year' },
  { value: 'custom', label: 'Custom' },
]

const METRIC_OPTIONS: { value: ChartMetric; label: string; icon: typeof UtensilsCrossed }[] = [
  { value: 'nutrition', label: 'Nutrition', icon: UtensilsCrossed },
  { value: 'hydration', label: 'Hydration', icon: Droplets },
  { value: 'activity', label: 'Movement', icon: ActivityIcon },
  { value: 'sleep', label: 'Sleep', icon: MoonStar },
  { value: 'mood', label: 'Mood', icon: Smile },
]

const NUTRITION_META: Record<NutritionKey, { label: string; unit: string; color: string }> = {
  calories: { label: 'Calories', unit: 'kcal', color: CHART_COLORS.lavender },
  protein: { label: 'Protein', unit: 'g', color: CHART_COLORS.sage },
  fibre: { label: 'Fibre', unit: 'g', color: CHART_COLORS.peach },
}

interface HabitRow {
  habit: Habit
  completion: number | null
  done: number
  expected: number
  streakLabel: string
}

interface AnalyticsData {
  rangeStart: DateKey
  rangeEnd: DateKey
  current: PeriodSummary
  previous: PeriodSummary
  daily: {
    date: DateKey
    label: string
    calories: number | null
    protein: number | null
    fibre: number | null
    water: number | null
    activity: number | null
    sleepHours: number | null
    happiness: number | null
    stress: number | null
    energy: number | null
  }[]
  habitRows: HabitRow[]
  moodMix: { mood: string; count: number; color: string; label: string }[]
  observations: { name: string; count: number; average: number | null; color: string; lastDate: DateKey | null }[]
  hasAnyData: boolean
}

function percentChange(current: number | null, previous: number | null): number | null {
  if (current === null || previous === null || previous <= 0) return null
  return ((current - previous) / previous) * 100
}

function DeltaBadge({ value, suffix = '%' }: { value: number | null; suffix?: string }) {
  if (value === null) return null
  const positive = value >= 0
  return (
    <span
      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
        positive
          ? 'bg-sage-100 text-sage-700 dark:bg-sage-900/40 dark:text-sage-200'
          : 'bg-blush-100 text-blush-700 dark:bg-blush-900/40 dark:text-blush-200'
      }`}
    >
      {positive ? '+' : ''}
      {Math.round(value)}
      {suffix} vs previous
    </span>
  )
}

export function AnalyticsPage() {
  const { settings } = useApp()
  const today = todayKey()
  const weekStartsOn = settings?.weekStartsOn ?? 1
  const [period, setPeriod] = useState<PeriodKey>('month')
  const [anchor, setAnchor] = useState<Date>(new Date())
  const [customStart, setCustomStart] = useState<DateKey>(toDateKey(subDays(new Date(), 29)))
  const [customEnd, setCustomEnd] = useState<DateKey>(today)
  const [customError, setCustomError] = useState<string | null>(null)
  const [chartMetric, setChartMetric] = useState<ChartMetric>('nutrition')
  const [nutritionKey, setNutritionKey] = useState<NutritionKey>('calories')
  const [heatmapWindow, setHeatmapWindow] = useState<28 | 84>(84)

  const range = useMemo(() => {
    if (period === 'custom') {
      const start = fromDateKey(customStart)
      const end = fromDateKey(customEnd)
      const safeEnd = isAfter(start, end) ? start : end
      return getRange('custom', anchor, weekStartsOn, { start: customStart, end: toDateKey(safeEnd) })
    }
    return getRange(period as RangeKey, anchor, weekStartsOn)
  }, [period, anchor, customStart, customEnd, weekStartsOn])

  const startKey = toDateKey(range.start)
  const endKey = toDateKey(range.end)
  const previousRange = getPreviousPeriodRange(range)
  const daysInRange = differenceInCalendarDays(range.end, range.start) + 1

  const data = useLiveQuery(async (): Promise<AnalyticsData | null> => {
    const [current, previous, foodEntries, waterEntries, activities, sleepEntries, moodEntries, habits, habitLogs, observations] =
      await Promise.all([
        getPeriodSummary(range),
        getPeriodSummary(previousRange),
        db.foodEntries.where('date').between(startKey, endKey, true, true).toArray(),
        db.waterEntries.where('date').between(startKey, endKey, true, true).toArray(),
        db.activities.where('date').between(startKey, endKey, true, true).toArray(),
        db.sleepEntries.where('date').between(startKey, endKey, true, true).toArray(),
        db.moodEntries.where('date').between(startKey, endKey, true, true).toArray(),
        db.habits.filter((habit) => !habit.archived).toArray(),
        db.habitLogs.where('date').between(startKey, endKey, true, true).toArray(),
        getObservationTrends(startKey, endKey),
      ])

    const foodSeries = nutritionSeries(foodEntries, range.start, range.end)
    const water = waterSeries(waterEntries, range.start, range.end)
    const activity = activitySeries(activities, range.start, range.end)
    const sleep = sleepSeries(sleepEntries, range.start, range.end)
    const mood = moodSeries(moodEntries, range.start, range.end)

    const daily = foodSeries.map((point, index) => ({
      date: point.date,
      label: point.label,
      calories: point.calories,
      protein: point.protein,
      fibre: point.fibre,
      water: water[index]?.value ?? null,
      activity: activity[index]?.value ?? null,
      sleepHours: sleep[index]?.hours ?? null,
      happiness: mood[index]?.happiness ?? null,
      stress: mood[index]?.stress ?? null,
      energy: mood[index]?.energy ?? null,
    }))

    const habitRows: HabitRow[] = habits
      .map((habit) => {
        const result = calculateHabitCompletion([habit], habitLogs, range.start, range.end)
        // For weekly habits, show progress toward target instead of a percentage of days.
        if (habit.frequency === 'weekly') {
          const done = habitLogs.filter((log) => log.habitId === habit.id && log.status === 'done').length
          const weeks = Math.max(1, daysInRange / 7)
          const expected = (habit.targetPerWeek ?? 1) * weeks
          return {
            habit,
            completion: expected > 0 ? Math.min(100, (done / expected) * 100) : null,
            done,
            expected,
            streakLabel: `${done} of about ${Math.round(expected)} planned`,
          }
        }
        return {
          habit,
          completion: result.completion,
          done: result.done,
          expected: result.expected,
          streakLabel: `${result.done} of ${Math.round(result.expected)} scheduled days`,
        }
      })
      .sort((a, b) => (b.completion ?? -1) - (a.completion ?? -1))

    const moodMix = current.moodDistribution
      .filter((item) => item.count > 0)
      .map((item) => ({
        mood: item.mood,
        count: item.count,
        label: MOOD_MAP[item.mood].label,
        color: MOOD_MAP[item.mood].color,
      }))

    return {
      rangeStart: startKey,
      rangeEnd: endKey,
      current,
      previous,
      daily,
      habitRows,
      moodMix,
      observations: observations.map((trend) => ({
        name: trend.category.name,
        count: trend.count,
        average: trend.averageIntensity,
        color: trend.category.color,
        lastDate: trend.lastDate,
      })),
      hasAnyData: current.activeDays > 0,
    }
  }, [startKey, endKey, previousRange.start.getTime(), previousRange.end.getTime(), weekStartsOn])

  // Tracking heatmap (last 12 or 4 weeks, independent of the selected period).
  const heatStart = subDays(startOfDay(new Date()), heatmapWindow - 1)
  const heatStartKey = toDateKey(heatStart)
  const heatmap = useLiveQuery(async () => {
    const [food, water, activity, sleep, mood, habitLogs, journal, observations] = await Promise.all([
      db.foodEntries.where('date').between(heatStartKey, today, true, true).toArray(),
      db.waterEntries.where('date').between(heatStartKey, today, true, true).toArray(),
      db.activities.where('date').between(heatStartKey, today, true, true).toArray(),
      db.sleepEntries.where('date').between(heatStartKey, today, true, true).toArray(),
      db.moodEntries.where('date').between(heatStartKey, today, true, true).toArray(),
      db.habitLogs.where('date').between(heatStartKey, today, true, true).toArray(),
      db.journalEntries.where('date').between(heatStartKey, today, true, true).toArray(),
      db.observations.where('date').between(heatStartKey, today, true, true).toArray(),
    ])
    const sets = [food, water, activity, sleep, mood, habitLogs, journal, observations].map(
      (items) => new Set(items.map((item) => item.date)),
    )
    return getDateKeysInRange(heatStart, startOfDay(new Date())).map((date) => {
      const modules = sets.filter((set) => set.has(date)).length
      return { date, modules }
    })
  }, [heatStartKey, today])

  const monthlyYear = (period === 'year' ? fromDateKey(startKey) : anchor).getFullYear()
  const monthly = useLiveQuery(async () => {
    const [foodEntries, waterEntries, activities, sleepEntries, moodEntries, habitLogs, habits] = await Promise.all([
      db.foodEntries.where('date').between(`${monthlyYear}-01-01`, `${monthlyYear}-12-31`, true, true).toArray(),
      db.waterEntries.where('date').between(`${monthlyYear}-01-01`, `${monthlyYear}-12-31`, true, true).toArray(),
      db.activities.where('date').between(`${monthlyYear}-01-01`, `${monthlyYear}-12-31`, true, true).toArray(),
      db.sleepEntries.where('date').between(`${monthlyYear}-01-01`, `${monthlyYear}-12-31`, true, true).toArray(),
      db.moodEntries.where('date').between(`${monthlyYear}-01-01`, `${monthlyYear}-12-31`, true, true).toArray(),
      db.habitLogs.where('date').between(`${monthlyYear}-01-01`, `${monthlyYear}-12-31`, true, true).toArray(),
      db.habits.filter((habit) => !habit.archived).toArray(),
    ])
    const groupByMonth = <T extends { date: DateKey }>(items: T[], month: number) =>
      items.filter((item) => Number(item.date.slice(5, 7)) === month + 1)
    return Array.from({ length: 12 }, (_, month) => {
      const monthFood = groupByMonth(foodEntries, month)
      const monthWater = groupByMonth(waterEntries, month)
      const monthActivity = groupByMonth(activities, month)
      const monthSleep = groupByMonth(sleepEntries, month)
      const monthMood = groupByMonth(moodEntries, month)
      const monthLogs = groupByMonth(habitLogs, month)
      const foodDays = new Set(monthFood.map((entry) => entry.date))
      const waterDays = new Set(monthWater.map((entry) => entry.date))
      const activeDays = new Set<string>([
        ...foodDays,
        ...waterDays,
        ...monthActivity.map((entry) => entry.date),
        ...monthSleep.map((entry) => entry.date),
        ...monthMood.map((entry) => entry.date),
        ...monthLogs.map((entry) => entry.date),
      ])
      const habitResult = calculateHabitCompletion(
        habits,
        monthLogs,
        new Date(monthlyYear, month, 1),
        new Date(monthlyYear, month + 1, 0),
      )
      const nutrition = sumNutrition(monthFood)
      return {
        month,
        label: format(new Date(monthlyYear, month, 1), 'MMM'),
        activeDays: activeDays.size,
        foodDays: foodDays.size,
        caloriesAvg: foodDays.size > 0 ? Math.round(nutrition.calories / foodDays.size) : null,
        proteinAvg: foodDays.size > 0 ? Number((nutrition.protein / foodDays.size).toFixed(1)) : null,
        waterAvg: waterDays.size > 0 ? Math.round(monthWater.reduce((sum, entry) => sum + entry.amountMl, 0) / waterDays.size) : null,
        activityMin: monthActivity.reduce((sum, entry) => sum + entry.durationMin, 0),
        activityDays: new Set(monthActivity.map((entry) => entry.date)).size,
        sleepAvgHours:
          monthSleep.length > 0
            ? Number((monthSleep.reduce((sum, entry) => sum + entry.durationMin, 0) / monthSleep.length / 60).toFixed(1))
            : null,
        moodAvg:
          monthMood.length > 0
            ? Number((monthMood.reduce((sum, entry) => sum + entry.happiness, 0) / monthMood.length).toFixed(1))
            : null,
        habitCompletion: habitResult.completion,
      }
    })
  }, [monthlyYear, today])

  const heatmapWeeks = Math.ceil((heatmap?.length ?? 0) / 7)
  const heatmapMonthLabels = useMemo(() => {
    const labels: { index: number; label: string }[] = []
    let lastMonth = -1
    ;(heatmap ?? []).forEach((day, index) => {
      const month = fromDateKey(day.date).getMonth()
      if (month !== lastMonth && index % 7 === 0) {
        labels.push({ index: index / 7, label: format(fromDateKey(day.date), 'MMM') })
        lastMonth = month
      }
    })
    return labels
  }, [heatmap])

  if (!settings) return null

  const shiftAnchor = (direction: -1 | 1) => {
    if (period === 'custom') {
      const length = differenceInCalendarDays(fromDateKey(customEnd), fromDateKey(customStart)) + 1
      const step = length * direction
      setCustomStart(toDateKey(addDays(fromDateKey(customStart), step)))
      setCustomEnd(toDateKey(addDays(fromDateKey(customEnd), step)))
      return
    }
    setAnchor((current) => {
      if (period === 'week') return addWeeks(current, direction)
      if (period === 'month') return addMonths(current, direction)
      if (period === 'quarter') return addQuarters(current, direction)
      return addYears(current, direction)
    })
  }

  const nextDisabled = isAfter(range.start, new Date())
  const isCurrentPeriod = range.start <= new Date() && range.end >= startOfDay(new Date())

  const updateCustom = (nextStart: DateKey, nextEnd: DateKey) => {
    if (!nextStart || !nextEnd) {
      setCustomError('Choose both a start and end date.')
      return
    }
    if (nextStart > nextEnd) {
      setCustomError('The start date needs to be on or before the end date.')
      return
    }
    if (nextEnd > today) {
      setCustomError('Custom ranges can’t go beyond today.')
      return
    }
    const length = differenceInCalendarDays(fromDateKey(nextEnd), fromDateKey(nextStart)) + 1
    if (length > 370) {
      setCustomError('Please choose a range of 370 days or less. Use the Year view for a full year.')
      return
    }
    setCustomError(null)
    setCustomStart(nextStart)
    setCustomEnd(nextEnd)
  }

  const current = data?.current
  const previous = data?.previous
  const hasAnyData = data?.hasAnyData ?? false

  const activeDaysDelta = percentChange(
    current ? (current.activeDays / current.daysInRange) * 100 : null,
    previous ? (previous.activeDays / previous.daysInRange) * 100 : null,
  )
  const waterDelta = percentChange(current?.waterAverageMl ?? null, previous?.waterAverageMl ?? null)
  const activityDelta = percentChange(current?.activityMinutes ?? null, previous?.activityMinutes ?? null)
  const sleepDelta = percentChange(current?.sleepAverageMin ?? null, previous?.sleepAverageMin ?? null)
  const moodDelta = percentChange(current?.moodAverage ?? null, previous?.moodAverage ?? null)
  const proteinAvg = current && current.nutritionDays > 0 ? current.nutrition.protein / current.nutritionDays : null
  const fibreAvg = current && current.nutritionDays > 0 ? current.nutrition.fibre / current.nutritionDays : null
  const caloriesAvg = current && current.nutritionDays > 0 ? current.nutrition.calories / current.nutritionDays : null
  const prevProteinAvg = previous && previous.nutritionDays > 0 ? previous.nutrition.protein / previous.nutritionDays : null

  const nutritionMeta = NUTRITION_META[nutritionKey]
  const maxHeat = 8 // eight tracked modules

  const chartHasData = (() => {
    if (!data) return false
    if (chartMetric === 'nutrition') return data.current.nutritionDays > 0
    if (chartMetric === 'hydration') return data.current.waterDays > 0
    if (chartMetric === 'activity') return data.current.activityDays > 0
    if (chartMetric === 'sleep') return data.current.sleepDays > 0
    return data.current.moodDays > 0
  })()

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Analytics"
        icon={BarChart3}
        title="Patterns, gently uncovered"
        subtitle="Compare periods and see how your routines ebb and flow. Every figure comes from your real records — missing days stay missing rather than being treated as zero."
      />

      {/* Range picker */}
      <section className="card p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between xl:justify-start xl:gap-5">
            <SegmentedControl
              ariaLabel="Analytics period"
              value={period}
              onChange={(value) => {
                setPeriod(value)
                setCustomError(null)
              }}
              options={PERIOD_OPTIONS}
            />
            <DateNavigator
              label={range.label}
              onPrev={() => shiftAnchor(-1)}
              onNext={() => shiftAnchor(1)}
              onToday={() => {
                setAnchor(new Date())
                setCustomStart(toDateKey(subDays(new Date(), 29)))
                setCustomEnd(today)
                setCustomError(null)
              }}
              nextDisabled={nextDisabled}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            {isCurrentPeriod && <span className="chip chip-active">Current period</span>}
            <span className="chip">{daysInRange} {daysInRange === 1 ? 'day' : 'days'}</span>
            <span className="chip">Compared with previous {daysInRange} days</span>
          </div>
        </div>

        {period === 'custom' && (
          <div className="mt-4 border-t border-app pt-4">
            <div className="flex flex-wrap items-end gap-3">
              <label className="block">
                <span className="label">Start date</span>
                <input
                  className="input w-auto"
                  type="date"
                  value={customStart}
                  max={today}
                  onChange={(event) => updateCustom(event.target.value, customEnd)}
                />
              </label>
              <label className="block">
                <span className="label">End date</span>
                <input
                  className="input w-auto"
                  type="date"
                  value={customEnd}
                  max={today}
                  onChange={(event) => updateCustom(customStart, event.target.value)}
                />
              </label>
              {[
                { label: 'Last 7 days', days: 7 },
                { label: 'Last 30 days', days: 30 },
                { label: 'Last 90 days', days: 90 },
              ].map((preset) => (
                <button
                  key={preset.days}
                  type="button"
                  onClick={() => updateCustom(toDateKey(subDays(new Date(), preset.days - 1)), today)}
                  className="btn btn-ghost px-2.5 py-2 text-xs"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            {customError && <p role="alert" className="mt-2 text-xs font-medium text-red-600 dark:text-red-300">{customError}</p>}
          </div>
        )}
      </section>

      {!data || !current ? (
        <div className="skeleton h-40" />
      ) : (
        <>
          {/* Overview stats */}
          <section>
            <SectionTitle title="Period overview" subtitle="Totals and averages from recorded days only" icon={TrendingUp} />
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
              <StatCard
                icon={CalendarRange}
                label="Days with a record"
                value={current.activeDays}
                unit={`of ${current.daysInRange}`}
                hint={
                  current.activeDays > 0
                    ? `${Math.round((current.activeDays / current.daysInRange) * 100)}% of days had at least one entry.`
                    : 'No records in this period yet.'
                }
                progress={(current.activeDays / current.daysInRange) * 100}
                tone="lavender"
              />
              <StatCard
                icon={UtensilsCrossed}
                label="Avg protein on food days"
                value={proteinAvg !== null ? proteinAvg.toFixed(1) : '—'}
                unit={proteinAvg !== null ? 'g' : undefined}
                hint={
                  current.nutritionDays > 0
                    ? `Across ${current.nutritionDays} recorded ${current.nutritionDays === 1 ? 'day' : 'days'} · fibre ${fibreAvg?.toFixed(1)} g · est. calories ${caloriesAvg ? Math.round(caloriesAvg) : 0} kcal.`
                    : 'No meals recorded in this period.'
                }
                tone="sage"
              />
              <StatCard
                icon={Droplets}
                label="Avg water on recorded days"
                value={current.waterAverageMl !== null ? Math.round(current.waterAverageMl) : '—'}
                unit={current.waterAverageMl !== null ? 'ml' : undefined}
                hint={
                  current.waterDays > 0
                    ? `${current.waterDays} recorded ${current.waterDays === 1 ? 'day' : 'days'} · ${(current.waterMl / 1000).toFixed(1)} L in total.`
                    : 'No water logged in this period.'
                }
                tone="slate"
              />
              <StatCard
                icon={ActivityIcon}
                label="Movement recorded"
                value={current.activityDays > 0 ? formatMinutes(current.activityMinutes) : '—'}
                hint={
                  current.activityDays > 0
                    ? `${current.activitySessions} ${current.activitySessions === 1 ? 'session' : 'sessions'} across ${current.activityDays} ${current.activityDays === 1 ? 'day' : 'days'}.`
                    : 'No movement logged in this period.'
                }
                tone="peach"
              />
              <StatCard
                icon={MoonStar}
                label="Avg sleep"
                value={current.sleepDays > 0 && current.sleepAverageMin !== null ? (current.sleepAverageMin / 60).toFixed(1) : '—'}
                unit={current.sleepDays > 0 ? 'hrs / recorded night' : undefined}
                hint={
                  current.sleepDays > 0
                    ? `${current.sleepDays} recorded ${current.sleepDays === 1 ? 'night' : 'nights'} · avg quality ${current.sleepAverageQuality?.toFixed(1) ?? '—'}/5${current.sleepConsistency !== null ? ` · consistency ${current.sleepConsistency}/100` : ''}.`
                    : 'No sleep logged in this period.'
                }
                tone="lavender"
              />
              <StatCard
                icon={Smile}
                label="Avg happiness"
                value={current.moodDays > 0 && current.moodAverage !== null ? current.moodAverage.toFixed(1) : '—'}
                unit={current.moodDays > 0 ? '/ 5' : undefined}
                hint={
                  current.moodDays > 0
                    ? `From ${current.moodDays} mood ${current.moodDays === 1 ? 'check-in' : 'check-ins'}. Your own reflections, not a clinical score.`
                    : 'No mood check-ins in this period.'
                }
                tone="gold"
              />
              <StatCard
                icon={HeartHandshake}
                label="Habit completion"
                value={current.habitCompletion !== null ? Math.round(current.habitCompletion) : '—'}
                unit={current.habitCompletion !== null ? '%' : undefined}
                hint={
                  current.habitCompletion !== null
                    ? `${current.habitCompletions} ${current.habitCompletions === 1 ? 'completion' : 'completions'} out of about ${Math.round(current.habitOpportunities)} scheduled ${Math.round(current.habitOpportunities) === 1 ? 'opportunity' : 'opportunities'}. Rest days excluded.`
                    : 'Add a habit and log a few days to see completion here.'
                }
                progress={current.habitCompletion ?? undefined}
                tone="blush"
              />
              <StatCard
                icon={Sparkles}
                label="Reflections & notes"
                value={current.journalCount + current.reflectionsCount}
                unit="written"
                hint={`${current.journalCount} journal ${current.journalCount === 1 ? 'entry' : 'entries'} · ${current.reflectionsCount} daily ${current.reflectionsCount === 1 ? 'reflection' : 'reflections'} · ${current.observationCount} ${current.observationCount === 1 ? 'observation' : 'observations'}.`}
                tone="sage"
              />
            </div>

            {hasAnyData && (
              <div className="mt-4 flex flex-wrap gap-2">
                {activeDaysDelta !== null && (
                  <span className="chip"><DeltaBadge value={activeDaysDelta} /> of days with a record</span>
                )}
                {waterDelta !== null && <span className="chip"><DeltaBadge value={waterDelta} /> avg water on recorded days</span>}
                {activityDelta !== null && <span className="chip"><DeltaBadge value={activityDelta} /> total movement</span>}
                {sleepDelta !== null && <span className="chip"><DeltaBadge value={sleepDelta} /> avg sleep</span>}
                {moodDelta !== null && <span className="chip"><DeltaBadge value={moodDelta} /> avg happiness</span>}
                {proteinAvg !== null && prevProteinAvg !== null && prevProteinAvg > 0 && (
                  <span className="chip"><DeltaBadge value={percentChange(proteinAvg, prevProteinAvg)} /> avg protein on food days</span>
                )}
              </div>
            )}
          </section>

          {!hasAnyData && (
            <EmptyState
              icon={BarChart3}
              title="Nothing recorded in this period"
              description="Analytics only appear when there is real data to show. Try another period, or log a meal, some water or a mood check-in — even one entry is a place to begin."
            />
          )}

          {hasAnyData && (
            <>
              {/* Daily pattern chart */}
              <section className="grid gap-4 xl:grid-cols-[1.35fr_.65fr]">
                <div className="card flex flex-col p-4 sm:p-5">
                  <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <p className="eyebrow mb-1">Daily pattern</p>
                      <h2 className="font-display text-xl font-semibold tracking-tight">
                        {chartMetric === 'nutrition'
                          ? `${nutritionMeta.label} per recorded day`
                          : chartMetric === 'hydration'
                            ? 'Water intake per day'
                            : chartMetric === 'activity'
                              ? 'Movement minutes per day'
                              : chartMetric === 'sleep'
                                ? 'Hours slept per night'
                                : 'Mood, stress and energy'}
                      </h2>
                      <p className="mt-0.5 text-xs text-muted">
                        {range.label} · gaps are days with no record, never zero
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <select
                        className="select w-auto py-1.5 text-xs"
                        value={chartMetric}
                        onChange={(event) => setChartMetric(event.target.value as ChartMetric)}
                        aria-label="Metric to chart"
                      >
                        {METRIC_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </select>
                      {chartMetric === 'nutrition' && (
                        <select
                          className="select w-auto py-1.5 text-xs"
                          value={nutritionKey}
                          onChange={(event) => setNutritionKey(event.target.value as NutritionKey)}
                          aria-label="Nutrition measure"
                        >
                          {(Object.keys(NUTRITION_META) as NutritionKey[]).map((key) => (
                            <option key={key} value={key}>{NUTRITION_META[key].label}</option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>

                  {chartHasData ? (
                    <>
                      <div className="h-[290px] w-full">
                        <ResponsiveContainer width="100%" height="100%">
                          {chartMetric === 'nutrition' ? (
                            <AreaChart data={data.daily} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                              <defs>
                                <linearGradient id="analytics-nutrition" x1="0" y1="0" x2="0" y2="1">
                                  <stop offset="0%" stopColor={nutritionMeta.color} stopOpacity={0.34} />
                                  <stop offset="100%" stopColor={nutritionMeta.color} stopOpacity={0.02} />
                                </linearGradient>
                              </defs>
                              <CartesianGrid vertical={false} strokeDasharray="3 6" />
                              <XAxis dataKey="label" axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                              <YAxis axisLine={false} tickLine={false} width={44} />
                              <Tooltip content={<ChartTooltip formatter={(value) => (value === null || value === undefined ? 'No record' : `${value} ${nutritionMeta.unit}`)} />} />
                              <Area
                                type="monotone"
                                dataKey={nutritionKey}
                                name={nutritionMeta.label}
                                stroke={nutritionMeta.color}
                                strokeWidth={2.5}
                                fill="url(#analytics-nutrition)"
                                connectNulls={false}
                                dot={daysInRange <= 45 ? { r: 2.5, strokeWidth: 0, fill: nutritionMeta.color } : false}
                                activeDot={{ r: 4 }}
                              />
                            </AreaChart>
                          ) : chartMetric === 'hydration' ? (
                            <BarChart data={data.daily} margin={{ top: 8, right: 8, left: -10, bottom: 0 }} barCategoryGap={daysInRange > 45 ? '10%' : '24%'}>
                              <CartesianGrid vertical={false} strokeDasharray="3 6" />
                              <XAxis dataKey="label" axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                              <YAxis axisLine={false} tickLine={false} width={44} />
                              <Tooltip cursor={{ fill: 'var(--surface-2)', radius: 8 }} content={<ChartTooltip formatter={(value) => (value === null || value === undefined ? 'No record' : `${value} ml`)} />} />
                              <Bar dataKey="water" name="Water" radius={[5, 5, 2, 2]}>
                                {data.daily.map((point) => (
                                  <Cell
                                    key={point.date}
                                    fill={
                                      point.water !== null && settings.goals.waterMl > 0 && point.water >= settings.goals.waterMl
                                        ? CHART_COLORS.sage
                                        : '#7cc0e8'
                                    }
                                  />
                                ))}
                              </Bar>
                            </BarChart>
                          ) : chartMetric === 'activity' ? (
                            <BarChart data={data.daily} margin={{ top: 8, right: 8, left: -14, bottom: 0 }} barCategoryGap={daysInRange > 45 ? '10%' : '24%'}>
                              <CartesianGrid vertical={false} strokeDasharray="3 6" />
                              <XAxis dataKey="label" axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                              <YAxis axisLine={false} tickLine={false} width={40} />
                              <Tooltip cursor={{ fill: 'var(--surface-2)', radius: 8 }} content={<ChartTooltip formatter={(value) => (value === null || value === undefined ? 'No record' : `${value} min`)} />} />
                              <Bar dataKey="activity" name="Movement" fill={CHART_COLORS.peach} radius={[5, 5, 2, 2]} />
                            </BarChart>
                          ) : chartMetric === 'sleep' ? (
                            <BarChart data={data.daily} margin={{ top: 8, right: 8, left: -14, bottom: 0 }} barCategoryGap={daysInRange > 45 ? '10%' : '24%'}>
                              <CartesianGrid vertical={false} strokeDasharray="3 6" />
                              <XAxis dataKey="label" axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                              <YAxis axisLine={false} tickLine={false} width={36} />
                              <Tooltip cursor={{ fill: 'var(--surface-2)', radius: 8 }} content={<ChartTooltip formatter={(value) => (value === null || value === undefined ? 'No record' : `${value} hours`)} />} />
                              <Bar dataKey="sleepHours" name="Sleep" fill={CHART_COLORS.slate} radius={[5, 5, 2, 2]} />
                            </BarChart>
                          ) : (
                            <LineChart data={data.daily} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                              <CartesianGrid vertical={false} strokeDasharray="3 6" />
                              <XAxis dataKey="label" axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={24} />
                              <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} axisLine={false} tickLine={false} width={32} />
                              <Tooltip content={<ChartTooltip formatter={(value) => (value === null || value === undefined ? 'No record' : `${value} / 5`)} />} />
                              <Line type="monotone" dataKey="happiness" name="Happiness" stroke={CHART_COLORS.gold} strokeWidth={2.5} connectNulls={false} dot={daysInRange <= 45 ? { r: 2.5, strokeWidth: 0, fill: CHART_COLORS.gold } : false} />
                              <Line type="monotone" dataKey="energy" name="Energy" stroke={CHART_COLORS.sage} strokeWidth={2.5} connectNulls={false} dot={daysInRange <= 45 ? { r: 2.5, strokeWidth: 0, fill: CHART_COLORS.sage } : false} />
                              <Line type="monotone" dataKey="stress" name="Stress" stroke={CHART_COLORS.blush} strokeWidth={2.5} connectNulls={false} dot={daysInRange <= 45 ? { r: 2.5, strokeWidth: 0, fill: CHART_COLORS.blush } : false} />
                            </LineChart>
                          )}
                        </ResponsiveContainer>
                      </div>
                      {chartMetric === 'mood' && (
                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.gold }} /> Happiness</span>
                          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.sage }} /> Energy</span>
                          <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: CHART_COLORS.blush }} /> Stress</span>
                        </div>
                      )}
                      <p className="mt-3 text-[11px] leading-relaxed text-muted">
                        {chartMetric === 'nutrition'
                          ? 'Nutrition values are estimates. Averages on the overview card are calculated only over days with food records.'
                          : chartMetric === 'hydration'
                            ? settings.goals.waterMl > 0
                              ? `Green bars reached your personal reference of ${settings.goals.waterMl} ml.`
                              : 'No hydration goal is set, so all bars use the same colour.'
                            : chartMetric === 'sleep'
                              ? 'Hours are calculated from the bedtime and wake time you enter for each night.'
                              : chartMetric === 'activity'
                                ? 'Total minutes of movement recorded on each day. No sessions means no bar.'
                                : 'Ratings are your own reflections on a 1–5 scale and are not a clinical measure.'}
                      </p>
                    </>
                  ) : (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-app px-6 py-12 text-center">
                      <BarChart3 size={24} className="mb-3 text-muted" />
                      <p className="max-w-sm text-sm leading-relaxed text-muted">
                        No {chartMetric === 'mood' ? 'mood check-ins' : chartMetric === 'sleep' ? 'sleep records' : chartMetric === 'activity' ? 'movement sessions' : chartMetric === 'hydration' ? 'water entries' : 'meals'} in this period yet. Nothing is estimated or filled in — this chart will appear when you record something.
                      </p>
                    </div>
                  )}
                </div>

                {/* Secondary: mood mix + observations */}
                <div className="space-y-4">
                  <div className="card p-4 sm:p-5">
                    <SectionTitle title="Mood mix" subtitle="Your check-ins in this period" icon={Smile} />
                    {data.moodMix.length > 0 ? (
                      <div className="space-y-2.5">
                        {data.moodMix
                          .sort((a, b) => b.count - a.count)
                          .map((item) => (
                            <div key={item.mood}>
                              <div className="mb-1 flex items-center justify-between text-xs">
                                <span className="flex items-center gap-1.5 font-medium text-soft">
                                  <span className="h-2 w-2 rounded-full" style={{ background: item.color }} />
                                  {item.label}
                                </span>
                                <span className="font-semibold tabular-nums text-app">{item.count}</span>
                              </div>
                              <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                                <div
                                  className="h-full rounded-full"
                                  style={{ width: `${(item.count / data.moodMix[0].count) * 100}%`, background: item.color }}
                                />
                              </div>
                            </div>
                          ))}
                      </div>
                    ) : (
                      <p className="rounded-2xl border border-dashed border-app px-4 py-6 text-center text-xs leading-relaxed text-muted">
                        No mood check-ins in this period.
                      </p>
                    )}
                  </div>

                  <div className="card p-4 sm:p-5">
                    <SectionTitle title="Observation patterns" subtitle="Frequency from your own logs" icon={Sparkles} />
                    {data.observations.length > 0 ? (
                      <div className="space-y-3">
                        {data.observations.slice(0, 6).map((observation) => (
                          <div key={observation.name}>
                            <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                              <span className="flex min-w-0 items-center gap-1.5 font-medium text-soft">
                                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: observation.color }} />
                                <span className="truncate">{observation.name}</span>
                              </span>
                              <span className="shrink-0 tabular-nums text-muted">
                                {observation.count}×{observation.average !== null ? ` · avg ${observation.average.toFixed(1)}/10` : ''}
                              </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                              <div
                                className="h-full rounded-full"
                                style={{
                                  width: `${(observation.count / data.observations[0].count) * 100}%`,
                                  background: observation.color,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="rounded-2xl border border-dashed border-app px-4 py-6 text-center text-xs leading-relaxed text-muted">
                        No personal observations logged in this period.
                      </p>
                    )}
                  </div>
                </div>
              </section>

              {/* Habit consistency */}
              {data.habitRows.length > 0 && (
                <section className="card p-4 sm:p-5">
                  <SectionTitle
                    title="Habit consistency in this period"
                    subtitle="Completions compared with scheduled opportunities from when each habit was created. Rest days are excluded."
                    icon={HeartHandshake}
                  />
                  <div className="grid gap-4 lg:grid-cols-2">
                    {data.habitRows.map((row) => (
                      <div key={row.habit.id} className="rounded-2xl border border-app bg-surface-2/60 p-3.5">
                        <div className="mb-2 flex items-center justify-between gap-3">
                          <span className="flex min-w-0 items-center gap-2">
                            <span
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-base"
                              style={{ background: `color-mix(in srgb, ${row.habit.color} 18%, transparent)` }}
                            >
                              {row.habit.emoji}
                            </span>
                            <span className="min-w-0">
                              <span className="block truncate text-sm font-semibold text-app">{row.habit.name}</span>
                              <span className="block text-[11px] text-muted">{row.streakLabel}</span>
                            </span>
                          </span>
                          <span className="stat-number shrink-0 text-lg font-semibold text-app">
                            {row.completion !== null ? `${Math.round(row.completion)}%` : '—'}
                          </span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                          <div
                            className="h-full rounded-full transition-all duration-700"
                            style={{ width: `${Math.min(100, row.completion ?? 0)}%`, background: row.habit.color }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Tracking heatmap */}
              <section className="card p-4 sm:p-5">
                <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <SectionTitle
                    title="Tracking consistency"
                    subtitle={`How many areas of your wellbeing you logged each day in the last ${heatmapWindow} days`}
                    icon={Flame}
                  />
                  <SegmentedControl
                    size="sm"
                    ariaLabel="Heatmap window"
                    value={String(heatmapWindow) as '28' | '84'}
                    onChange={(value) => setHeatmapWindow(value === '28' ? 28 : 84)}
                    options={[
                      { value: '28', label: '4 weeks' },
                      { value: '84', label: '12 weeks' },
                    ]}
                  />
                </div>
                <div className="overflow-x-auto pb-1">
                  <div className="min-w-[620px]">
                    <div className="mb-1.5 grid gap-1 text-[10px] font-semibold text-muted" style={{ gridTemplateColumns: `repeat(${heatmapWeeks}, minmax(0, 1fr))` }}>
                      {Array.from({ length: heatmapWeeks }, (_, week) => {
                        const match = heatmapMonthLabels.find((item) => item.index === week)
                        return <span key={week} className="truncate">{match?.label ?? ''}</span>
                      })}
                    </div>
                    <div
                      className="grid grid-flow-col gap-1"
                      style={{ gridTemplateRows: 'repeat(7, minmax(0, 1fr))', gridTemplateColumns: `repeat(${heatmapWeeks}, minmax(0, 1fr))` }}
                      role="img"
                      aria-label="Tracking heatmap for recent weeks"
                    >
                      {(heatmap ?? []).map((day) => {
                        const intensity = day.modules / maxHeat
                        return (
                          <div
                            key={day.date}
                            title={`${formatDate(day.date, 'EEE, d MMM yyyy')}: ${day.modules === 0 ? 'no entries' : `${day.modules} ${day.modules === 1 ? 'area' : 'areas'} logged`}`}
                            className="aspect-square rounded-[5px]"
                            style={{
                              background:
                                day.modules === 0
                                  ? 'var(--surface-3)'
                                  : `color-mix(in srgb, ${CHART_COLORS.lavender} ${Math.round(22 + intensity * 78)}%, var(--surface-2))`,
                            }}
                          />
                        )
                      })}
                    </div>
                  </div>
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted">
                  <span>Counts food, water, movement, sleep, mood, habits, journal and observations.</span>
                  <span className="flex items-center gap-1.5">
                    Less
                    {[0, 2, 4, 6, 8].map((count) => (
                      <span
                        key={count}
                        className="h-3 w-3 rounded-[3px]"
                        style={{
                          background:
                            count === 0
                              ? 'var(--surface-3)'
                              : `color-mix(in srgb, ${CHART_COLORS.lavender} ${Math.round(22 + (count / maxHeat) * 78)}%, var(--surface-2))`,
                        }}
                      />
                    ))}
                    More
                  </span>
                </div>
              </section>
            </>
          )}

          {/* Monthly breakdown */}
          <section className="card overflow-hidden">
            <div className="border-b border-app px-4 py-4 sm:px-5">
              <SectionTitle
                title={`${monthlyYear} month by month`}
                subtitle="Averages use recorded days only. Dashes mean nothing was recorded that month."
                icon={CalendarRange}
              />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-left text-sm">
                <thead>
                  <tr className="border-b border-app bg-surface-2 text-[10px] font-bold uppercase tracking-wide text-muted">
                    <th className="px-4 py-2.5">Month</th>
                    <th className="px-3 py-2.5 text-right">Active days</th>
                    <th className="px-3 py-2.5 text-right">Avg kcal / food day</th>
                    <th className="px-3 py-2.5 text-right">Avg protein</th>
                    <th className="px-3 py-2.5 text-right">Avg water</th>
                    <th className="px-3 py-2.5 text-right">Movement</th>
                    <th className="px-3 py-2.5 text-right">Avg sleep</th>
                    <th className="px-3 py-2.5 text-right">Avg happiness</th>
                    <th className="px-3 py-2.5 text-right">Habits</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)]">
                  {(monthly ?? []).map((month) => {
                    const empty = month.activeDays === 0
                    return (
                      <tr key={month.month} className={empty ? 'opacity-55' : ''}>
                        <td className="px-4 py-2.5 text-xs font-semibold text-app">{month.label}</td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.activeDays > 0 ? month.activeDays : '—'}</td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.caloriesAvg !== null ? month.caloriesAvg : '—'}</td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.proteinAvg !== null ? `${month.proteinAvg} g` : '—'}</td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.waterAvg !== null ? `${month.waterAvg} ml` : '—'}</td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.activityDays > 0 ? formatMinutes(month.activityMin) : '—'}</td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.sleepAvgHours !== null ? `${month.sleepAvgHours} h` : '—'}</td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.moodAvg !== null ? `${month.moodAvg} / 5` : '—'}</td>
                        <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.habitCompletion !== null ? `${Math.round(month.habitCompletion)}%` : '—'}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
            <div className="border-t border-app px-4 py-3 text-[11px] leading-relaxed text-muted sm:px-5">
              Tracking days count any month day with a food, water, movement, sleep, mood or habit entry. Journal entries, reflections and observations are not included in this count.
            </div>
          </section>

          <InfoNote tone="neutral">
            <strong>Reading these numbers gently:</strong> comparisons show change, not progress or failure. A lower month can reflect a full, busy life or simply less logging. Nutrition values are estimates, and cycle or mood figures are never clinical measurements.
            {settings.modules.insights && (
              <>
                {' '}
                <Link to="/insights" className="inline-flex items-center gap-1 font-semibold text-primary-app">
                  <Lightbulb size={12} /> See gentle insights
                </Link>
              </>
            )}
          </InfoNote>
        </>
      )}
    </div>
  )
}
