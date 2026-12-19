import {
  eachDayOfInterval,
  endOfMonth,
  endOfYear,
  format,
  getDay,
  isAfter,
  isBefore,
  isSameDay,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfYear,
  subDays,
} from 'date-fns'
import { db } from '../database/db'
import {
  getDateKeysInRange,
  getRange,
  toDateKey,
  type DateRange,
} from '../utils/dates'
import type {
  Activity,
  DateKey,
  FoodEntry,
  Habit,
  HabitLog,
  MoodEntry,
  MoodKey,
  ObservationCategory,
  RangeKey,
  Settings,
  SleepEntry,
  WaterEntry,
} from '../types/models'
import { MOODS } from '../utils/constants'

export interface NutritionTotals {
  calories: number
  protein: number
  carbs: number
  fat: number
  fibre: number
}

export interface DailyNutritionPoint {
  date: DateKey
  label: string
  recorded: boolean
  calories: number | null
  protein: number | null
  carbs: number | null
  fat: number | null
  fibre: number | null
}

export interface PeriodSummary {
  range: DateRange
  activeDays: number
  daysInRange: number
  nutrition: NutritionTotals
  nutritionDays: number
  foodEntries: number
  waterMl: number
  waterDays: number
  activityMinutes: number
  activityDays: number
  activitySessions: number
  sleepAverageMin: number | null
  sleepDays: number
  sleepAverageQuality: number | null
  sleepConsistency: number | null
  moodAverage: number | null
  moodDays: number
  moodDistribution: { mood: MoodKey; count: number }[]
  habitCompletion: number | null
  habitCompletions: number
  habitOpportunities: number
  observationCount: number
  journalCount: number
  reflectionsCount: number
  waterAverageMl: number | null
  activityAverageMin: number | null
}

const emptyNutrition = (): NutritionTotals => ({
  calories: 0,
  protein: 0,
  carbs: 0,
  fat: 0,
  fibre: 0,
})

export function sumNutrition(entries: Pick<FoodEntry, 'calories' | 'protein' | 'carbs' | 'fat' | 'fibre'>[]): NutritionTotals {
  return entries.reduce(
    (totals, entry) => ({
      calories: totals.calories + entry.calories,
      protein: totals.protein + entry.protein,
      carbs: totals.carbs + entry.carbs,
      fat: totals.fat + entry.fat,
      fibre: totals.fibre + entry.fibre,
    }),
    emptyNutrition(),
  )
}

export function averageNutrition(totals: NutritionTotals, days: number): NutritionTotals {
  if (days <= 0) return emptyNutrition()
  return {
    calories: totals.calories / days,
    protein: totals.protein / days,
    carbs: totals.carbs / days,
    fat: totals.fat / days,
    fibre: totals.fibre / days,
  }
}

export function round(value: number, digits = 0): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

export const groupFoodEntriesByDate = (entries: FoodEntry[]): Map<DateKey, FoodEntry[]> => {
  const map = new Map<DateKey, FoodEntry[]>()
  for (const entry of entries) {
    const list = map.get(entry.date) ?? []
    list.push(entry)
    map.set(entry.date, list)
  }
  return map
}

export const groupWaterByDate = (entries: WaterEntry[]): Map<DateKey, number> => {
  const map = new Map<DateKey, number>()
  for (const entry of entries) {
    map.set(entry.date, (map.get(entry.date) ?? 0) + entry.amountMl)
  }
  return map
}

export const groupActivitiesByDate = (entries: Activity[]): Map<DateKey, number> => {
  const map = new Map<DateKey, number>()
  for (const entry of entries) {
    map.set(entry.date, (map.get(entry.date) ?? 0) + entry.durationMin)
  }
  return map
}

export function nutritionSeries(
  entries: FoodEntry[],
  start: Date,
  end: Date,
): DailyNutritionPoint[] {
  const grouped = groupFoodEntriesByDate(entries)
  const days = getDateKeysInRange(start, end)
  return days.map((date) => {
    const dayEntries = grouped.get(date) ?? []
    const totals = sumNutrition(dayEntries)
    const recorded = dayEntries.length > 0
    return {
      date,
      label: format(parseISO(date), days.length > 45 ? 'MMM' : 'd MMM'),
      recorded,
      calories: recorded ? round(totals.calories) : null,
      protein: recorded ? round(totals.protein, 1) : null,
      carbs: recorded ? round(totals.carbs, 1) : null,
      fat: recorded ? round(totals.fat, 1) : null,
      fibre: recorded ? round(totals.fibre, 1) : null,
    }
  })
}

export function waterSeries(
  entries: WaterEntry[],
  start: Date,
  end: Date,
): { date: DateKey; label: string; value: number | null }[] {
  const grouped = groupWaterByDate(entries)
  const days = getDateKeysInRange(start, end)
  return days.map((date) => ({
    date,
    label: format(parseISO(date), days.length > 45 ? 'MMM' : 'd MMM'),
    value: grouped.has(date) ? grouped.get(date)! : null,
  }))
}

export function activitySeries(
  entries: Activity[],
  start: Date,
  end: Date,
): { date: DateKey; label: string; value: number | null; sessions: number }[] {
  const grouped = groupActivitiesByDate(entries)
  const counts = new Map<DateKey, number>()
  for (const entry of entries) counts.set(entry.date, (counts.get(entry.date) ?? 0) + 1)
  const days = getDateKeysInRange(start, end)
  return days.map((date) => ({
    date,
    label: format(parseISO(date), days.length > 45 ? 'MMM' : 'd MMM'),
    value: grouped.has(date) ? grouped.get(date)! : null,
    sessions: counts.get(date) ?? 0,
  }))
}

export function sleepSeries(
  entries: SleepEntry[],
  start: Date,
  end: Date,
): {
  date: DateKey
  label: string
  hours: number | null
  quality: number | null
  bedtimeMinutes: number | null
}[] {
  const byDate = new Map(entries.map((entry) => [entry.date, entry]))
  const days = getDateKeysInRange(start, end)
  return days.map((date) => {
    const entry = byDate.get(date)
    const bedtime = entry ? new Date(entry.bedtime) : null
    const minutes = bedtime ? bedtime.getHours() * 60 + bedtime.getMinutes() : null
    const normalized = minutes === null ? null : minutes < 12 * 60 ? minutes + 1440 : minutes
    return {
      date,
      label: format(parseISO(date), days.length > 45 ? 'MMM' : 'd MMM'),
      hours: entry ? round(entry.durationMin / 60, 1) : null,
      quality: entry ? entry.quality : null,
      bedtimeMinutes: normalized,
    }
  })
}

export function moodSeries(
  entries: MoodEntry[],
  start: Date,
  end: Date,
): { date: DateKey; label: string; happiness: number | null; stress: number | null; energy: number | null }[] {
  const byDate = new Map(entries.map((entry) => [entry.date, entry]))
  const days = getDateKeysInRange(start, end)
  return days.map((date) => {
    const entry = byDate.get(date)
    return {
      date,
      label: format(parseISO(date), days.length > 45 ? 'MMM' : 'd MMM'),
      happiness: entry ? entry.happiness : null,
      stress: entry ? entry.stress : null,
      energy: entry ? entry.energy : null,
    }
  })
}

export function moodDistribution(entries: MoodEntry[]): { mood: MoodKey; count: number }[] {
  return MOODS.map((mood) => ({
    mood: mood.key,
    count: entries.filter((entry) => entry.mood === mood.key).length,
  }))
}

export function isHabitScheduled(habit: Habit, date: Date): boolean {
  if (habit.frequency === 'daily') return true
  if (habit.frequency === 'custom') return habit.daysOfWeek.includes(getDay(date))
  return true
}

export function habitOpportunities(
  habits: Habit[],
  start: Date,
  end: Date,
): { expected: number; done: number; logs: HabitLog[] } {
  const days = eachDayOfInterval({ start, end }).filter((day) => !isAfter(startOfDay(day), startOfDay(new Date())))
  let expected = 0
  for (const habit of habits) {
    if (habit.frequency === 'weekly') {
      const target = habit.targetPerWeek ?? 1
      expected += (target / 7) * days.length
    } else {
      expected += days.filter((day) => isHabitScheduled(habit, day)).length
    }
  }
  return { expected, done: 0, logs: [] }
}

export function calculateHabitCompletion(
  habits: Habit[],
  logs: HabitLog[],
  start: Date,
  end: Date,
): { completion: number | null; done: number; expected: number } {
  const days = eachDayOfInterval({ start, end }).filter((day) => !isAfter(startOfDay(day), startOfDay(new Date())))
  if (days.length === 0 || habits.length === 0) {
    return { completion: null, done: 0, expected: 0 }
  }
  let expected = 0
  for (const habit of habits) {
    const created = startOfDay(new Date(habit.createdAt))
    const eligibleDays = days.filter((day) => !isBefore(startOfDay(day), created))
    if (habit.frequency === 'weekly') {
      expected += ((habit.targetPerWeek ?? 1) / 7) * eligibleDays.length
    } else {
      expected += eligibleDays.filter((day) => isHabitScheduled(habit, day)).length
    }
  }
  const startKey = toDateKey(start)
  const endKey = toDateKey(end)
  const done = logs.filter(
    (log) =>
      log.status === 'done' &&
      log.date >= startKey &&
      log.date <= endKey &&
      habits.some((habit) => habit.id === log.habitId),
  ).length
  const completion = expected > 0 ? Math.min(100, (done / expected) * 100) : null
  return { completion, done, expected }
}

export function computeSleepConsistency(entries: SleepEntry[]): number | null {
  if (entries.length < 3) return null
  const minutes = entries.map((entry) => {
    const bedtime = new Date(entry.bedtime)
    const value = bedtime.getHours() * 60 + bedtime.getMinutes()
    return value < 12 * 60 ? value + 1440 : value
  })
  const mean = minutes.reduce((sum, value) => sum + value, 0) / minutes.length
  const variance = minutes.reduce((sum, value) => sum + (value - mean) ** 2, 0) / minutes.length
  const deviation = Math.sqrt(variance)
  // 0 min deviation = 100, 90+ min = 0.
  return Math.max(0, Math.min(100, Math.round(100 - (deviation / 90) * 100)))
}

export async function getPeriodSummary(range: DateRange): Promise<PeriodSummary> {
  const startKey = toDateKey(range.start)
  const endKey = toDateKey(range.end)

  const [foodEntries, waterEntries, activities, sleepEntries, moodEntries, habits, habitLogs, observations, journalEntries, reflections] =
    await Promise.all([
      db.foodEntries.where('date').between(startKey, endKey, true, true).toArray(),
      db.waterEntries.where('date').between(startKey, endKey, true, true).toArray(),
      db.activities.where('date').between(startKey, endKey, true, true).toArray(),
      db.sleepEntries.where('date').between(startKey, endKey, true, true).toArray(),
      db.moodEntries.where('date').between(startKey, endKey, true, true).toArray(),
      db.habits.filter((habit) => !habit.archived).toArray(),
      db.habitLogs.where('date').between(startKey, endKey, true, true).toArray(),
      db.observations.where('date').between(startKey, endKey, true, true).toArray(),
      db.journalEntries.where('date').between(startKey, endKey, true, true).toArray(),
      db.reflections.where('date').between(startKey, endKey, true, true).toArray(),
    ])

  const nutrition = sumNutrition(foodEntries)
  const nutritionDays = new Set(foodEntries.map((entry) => entry.date)).size
  const waterMl = waterEntries.reduce((sum, entry) => sum + entry.amountMl, 0)
  const waterDays = new Set(waterEntries.map((entry) => entry.date)).size
  const activityMinutes = activities.reduce((sum, entry) => sum + entry.durationMin, 0)
  const activityDays = new Set(activities.map((entry) => entry.date)).size
  const sleepAverageMin =
    sleepEntries.length > 0
      ? sleepEntries.reduce((sum, entry) => sum + entry.durationMin, 0) / sleepEntries.length
      : null
  const sleepAverageQuality =
    sleepEntries.length > 0
      ? sleepEntries.reduce((sum, entry) => sum + entry.quality, 0) / sleepEntries.length
      : null
  const moodAverage =
    moodEntries.length > 0
      ? moodEntries.reduce((sum, entry) => sum + entry.happiness, 0) / moodEntries.length
      : null
  const habitResult = calculateHabitCompletion(habits, habitLogs, range.start, range.end)

  const activeDates = new Set<string>([
    ...foodEntries.map((entry) => entry.date),
    ...waterEntries.map((entry) => entry.date),
    ...activities.map((entry) => entry.date),
    ...sleepEntries.map((entry) => entry.date),
    ...moodEntries.map((entry) => entry.date),
    ...habitLogs.map((entry) => entry.date),
    ...observations.map((entry) => entry.date),
    ...journalEntries.map((entry) => entry.date),
    ...reflections.map((entry) => entry.date),
  ])

  const daysInRange = getDateKeysInRange(range.start, range.end).length

  return {
    range,
    activeDays: activeDates.size,
    daysInRange,
    nutrition,
    nutritionDays,
    foodEntries: foodEntries.length,
    waterMl,
    waterDays,
    activityMinutes,
    activityDays,
    activitySessions: activities.length,
    sleepAverageMin,
    sleepDays: sleepEntries.length,
    sleepAverageQuality,
    sleepConsistency: computeSleepConsistency(sleepEntries),
    moodAverage,
    moodDays: moodEntries.length,
    moodDistribution: moodDistribution(moodEntries),
    habitCompletion: habitResult.completion,
    habitCompletions: habitResult.done,
    habitOpportunities: habitResult.expected,
    observationCount: observations.length,
    journalCount: journalEntries.length,
    reflectionsCount: reflections.length,
    waterAverageMl: waterDays > 0 ? waterMl / waterDays : null,
    activityAverageMin: activityDays > 0 ? activityMinutes / activityDays : null,
  }
}

export interface MonthSummary {
  month: number
  label: string
  activeDays: number
  nutritionDays: number
  activityMinutes: number
  waterMl: number
  sleepAverageMin: number | null
  moodAverage: number | null
  habitCompletion: number | null
  calories: number
  protein: number
}

export async function getMonthlyBreakdown(year: number): Promise<MonthSummary[]> {
  const start = startOfYear(new Date(year, 0, 1))
  const end = endOfYear(new Date(year, 0, 1))
  const startKey = toDateKey(start)
  const endKey = toDateKey(end)

  const [foodEntries, waterEntries, activities, sleepEntries, moodEntries, habits, habitLogs] =
    await Promise.all([
      db.foodEntries.where('date').between(startKey, endKey, true, true).toArray(),
      db.waterEntries.where('date').between(startKey, endKey, true, true).toArray(),
      db.activities.where('date').between(startKey, endKey, true, true).toArray(),
      db.sleepEntries.where('date').between(startKey, endKey, true, true).toArray(),
      db.moodEntries.where('date').between(startKey, endKey, true, true).toArray(),
      db.habits.filter((habit) => !habit.archived).toArray(),
      db.habitLogs.where('date').between(startKey, endKey, true, true).toArray(),
    ])

  return Array.from({ length: 12 }, (_, month) => {
    const monthStart = startOfMonth(new Date(year, month, 1))
    const monthEnd = endOfMonth(monthStart)
    const mStartKey = toDateKey(monthStart)
    const mEndKey = toDateKey(monthEnd)
    const inMonth = <T extends { date: string }>(items: T[]) =>
      items.filter((item) => item.date >= mStartKey && item.date <= mEndKey)

    const monthFood = inMonth(foodEntries)
    const monthWater = inMonth(waterEntries)
    const monthActivity = inMonth(activities)
    const monthSleep = inMonth(sleepEntries)
    const monthMood = inMonth(moodEntries)
    const monthLogs = inMonth(habitLogs)
    const nutrition = sumNutrition(monthFood)
    const habitResult = calculateHabitCompletion(habits, monthLogs, monthStart, monthEnd)
    const activeDates = new Set<string>([
      ...monthFood.map((entry) => entry.date),
      ...monthWater.map((entry) => entry.date),
      ...monthActivity.map((entry) => entry.date),
      ...monthSleep.map((entry) => entry.date),
      ...monthMood.map((entry) => entry.date),
      ...monthLogs.map((entry) => entry.date),
    ])

    return {
      month,
      label: format(monthStart, 'MMM'),
      activeDays: activeDates.size,
      nutritionDays: new Set(monthFood.map((entry) => entry.date)).size,
      activityMinutes: monthActivity.reduce((sum, entry) => sum + entry.durationMin, 0),
      waterMl: monthWater.reduce((sum, entry) => sum + entry.amountMl, 0),
      sleepAverageMin:
        monthSleep.length > 0
          ? monthSleep.reduce((sum, entry) => sum + entry.durationMin, 0) / monthSleep.length
          : null,
      moodAverage:
        monthMood.length > 0
          ? monthMood.reduce((sum, entry) => sum + entry.happiness, 0) / monthMood.length
          : null,
      habitCompletion: habitResult.completion,
      calories: nutrition.calories,
      protein: nutrition.protein,
    }
  })
}

export interface ObservationTrend {
  category: ObservationCategory
  count: number
  averageIntensity: number | null
  lastDate: DateKey | null
}

export async function getObservationTrends(
  start: DateKey,
  end: DateKey,
): Promise<ObservationTrend[]> {
  const [categories, observations] = await Promise.all([
    db.observationCategories.toArray(),
    db.observations.where('date').between(start, end, true, true).toArray(),
  ])
  return categories
    .map((category) => {
      const related = observations.filter((entry) => entry.categoryId === category.id)
      return {
        category,
        count: related.length,
        averageIntensity:
          related.length > 0
            ? related.reduce((sum, entry) => sum + entry.intensity, 0) / related.length
            : null,
        lastDate: related.length > 0 ? related.map((entry) => entry.date).sort().at(-1) ?? null : null,
      }
    })
    .filter((trend) => trend.count > 0)
    .sort((a, b) => b.count - a.count)
}

export async function getDashboardData(settings: Settings, rangeKey: RangeKey) {
  const range = getRange(rangeKey, new Date(), settings.weekStartsOn)
  const summary = await getPeriodSummary(range)
  return { range, summary }
}

export async function getRecentTrackingDays(count = 7): Promise<{
  dates: DateKey[]
  food: Set<DateKey>
  water: Set<DateKey>
  activity: Set<DateKey>
  sleep: Set<DateKey>
  mood: Set<DateKey>
  habits: Set<DateKey>
}> {
  const start = toDateKey(subDays(new Date(), count - 1))
  const end = toDateKey(new Date())
  const [food, water, activity, sleep, mood, habits] = await Promise.all([
    db.foodEntries.where('date').between(start, end, true, true).toArray(),
    db.waterEntries.where('date').between(start, end, true, true).toArray(),
    db.activities.where('date').between(start, end, true, true).toArray(),
    db.sleepEntries.where('date').between(start, end, true, true).toArray(),
    db.moodEntries.where('date').between(start, end, true, true).toArray(),
    db.habitLogs.where('date').between(start, end, true, true).toArray(),
  ])
  return {
    dates: getDateKeysInRange(subDays(new Date(), count - 1), new Date()),
    food: new Set(food.map((entry) => entry.date)),
    water: new Set(water.map((entry) => entry.date)),
    activity: new Set(activity.map((entry) => entry.date)),
    sleep: new Set(sleep.map((entry) => entry.date)),
    mood: new Set(mood.map((entry) => entry.date)),
    habits: new Set(habits.map((entry) => entry.date)),
  }
}

export async function getDailySnapshot(date: DateKey) {
  const [foodEntries, waterEntries, activities, sleep, mood, habitLogs, habits, reflection] =
    await Promise.all([
      db.foodEntries.where('date').equals(date).toArray(),
      db.waterEntries.where('date').equals(date).toArray(),
      db.activities.where('date').equals(date).toArray(),
      db.sleepEntries.where('date').equals(date).first(),
      db.moodEntries.where('date').equals(date).first(),
      db.habitLogs.where('date').equals(date).toArray(),
      db.habits.filter((habit) => !habit.archived).toArray(),
      db.reflections.where('date').equals(date).first(),
    ])
  return {
    nutrition: sumNutrition(foodEntries),
    waterMl: waterEntries.reduce((sum, entry) => sum + entry.amountMl, 0),
    activityMinutes: activities.reduce((sum, entry) => sum + entry.durationMin, 0),
    activities,
    sleep,
    mood,
    habits,
    habitLogs,
    reflection,
    foodEntries,
  }
}

export function activeDaysInYear(year: number): { start: Date; end: Date } {
  return { start: startOfYear(new Date(year, 0, 1)), end: endOfYear(new Date(year, 0, 1)) }
}

export function isDateInRange(date: DateKey, start: Date, end: Date): boolean {
  return date >= toDateKey(start) && date <= toDateKey(end)
}

export function buildHeatmap(
  entries: { date: DateKey; value: number }[],
  start: Date,
  end: Date,
): { date: DateKey; value: number | null; day: Date }[] {
  const grouped = new Map<DateKey, number>()
  for (const entry of entries) {
    grouped.set(entry.date, (grouped.get(entry.date) ?? 0) + entry.value)
  }
  return getDateKeysInRange(start, end).map((date) => ({
    date,
    value: grouped.has(date) ? grouped.get(date)! : null,
    day: parseISO(date),
  }))
}

export function getMoodAverageForEntries(entries: MoodEntry[]): number | null {
  if (entries.length === 0) return null
  return entries.reduce((sum, entry) => sum + entry.happiness, 0) / entries.length
}

export function todayIsInRange(range: DateRange): boolean {
  return isSameDay(range.start, new Date()) || (range.start <= new Date() && range.end >= new Date())
}
