import { getDay, isAfter, startOfDay, subDays } from 'date-fns'
import type { DateKey, Habit, HabitLog } from '../types/models'
import { fromDateKey, toDateKey, todayKey } from './dates'

export function isHabitScheduledOn(habit: Habit, date: Date): boolean {
  if (habit.frequency === 'daily') return true
  if (habit.frequency === 'custom') return habit.daysOfWeek.includes(getDay(date))
  return true
}

export function habitStatusOn(habitId: string, date: DateKey, logs: HabitLog[]): 'done' | 'rest' | null {
  const log = logs.find((entry) => entry.habitId === habitId && entry.date === date)
  return log?.status ?? null
}

export function habitsScheduledForDate(habits: Habit[], date: Date): Habit[] {
  return habits.filter((habit) => isHabitScheduledOn(habit, date))
}

export function dailyHabitCompletion(
  habits: Habit[],
  logs: HabitLog[],
  date: DateKey,
): { done: number; total: number; percent: number } {
  const scheduled = habitsScheduledForDate(habits, fromDateKey(date))
  const done = scheduled.filter((habit) => habitStatusOn(habit.id, date, logs) === 'done').length
  const rest = scheduled.filter((habit) => habitStatusOn(habit.id, date, logs) === 'rest').length
  const total = Math.max(0, scheduled.length - rest)
  return { done, total, percent: total > 0 ? Math.round((done / total) * 100) : 0 }
}

export function habitStreak(habit: Habit, logs: HabitLog[], today: Date = new Date()): number {
  if (habit.frequency === 'weekly') {
    return weeklyHabitStreak(habit, logs, today)
  }
  const logMap = new Map(logs.filter((log) => log.habitId === habit.id).map((log) => [log.date, log.status]))
  let streak = 0
  let cursor = startOfDay(today)
  let guard = 0
  while (guard < 730) {
    guard += 1
    const key = toDateKey(cursor)
    const scheduled = isHabitScheduledOn(habit, cursor)
    const status = logMap.get(key)
    if (!scheduled) {
      cursor = subDays(cursor, 1)
      continue
    }
    if (status === 'rest') {
      cursor = subDays(cursor, 1)
      continue
    }
    if (status === 'done') {
      streak += 1
      cursor = subDays(cursor, 1)
      continue
    }
    // Today not yet logged does not break a streak.
    if (key === todayKey()) {
      cursor = subDays(cursor, 1)
      continue
    }
    break
  }
  return streak
}

function weeklyHabitStreak(habit: Habit, logs: HabitLog[], today: Date): number {
  const target = habit.targetPerWeek ?? 1
  const doneByWeek = new Map<string, number>()
  for (const log of logs) {
    if (log.habitId !== habit.id || log.status !== 'done') continue
    const date = fromDateKey(log.date)
    const weekStart = subDays(startOfDay(date), getDay(date))
    const key = toDateKey(weekStart)
    doneByWeek.set(key, (doneByWeek.get(key) ?? 0) + 1)
  }
  let streak = 0
  let cursor = startOfDay(today)
  let guard = 0
  while (guard < 104) {
    guard += 1
    const weekStart = subDays(cursor, getDay(cursor))
    const key = toDateKey(weekStart)
    const done = doneByWeek.get(key) ?? 0
    if (done >= target) {
      streak += 1
    } else if (!(key === toDateKey(subDays(startOfDay(today), getDay(today))))) {
      break
    }
    cursor = subDays(weekStart, 7)
    if (isAfter(cursor, new Date())) break
  }
  return streak
}

export function longestHabitStreak(habit: Habit, logs: HabitLog[]): number {
  const relevant = logs
    .filter((log) => log.habitId === habit.id && log.status === 'done')
    .map((log) => log.date)
    .sort()
  if (relevant.length === 0) return 0
  let longest = 1
  let current = 1
  for (let index = 1; index < relevant.length; index += 1) {
    const prev = fromDateKey(relevant[index - 1])
    const next = fromDateKey(relevant[index])
    const diffDays = Math.round((next.getTime() - prev.getTime()) / 86400000)
    if (diffDays === 1 || (habit.frequency === 'custom' && diffDays <= 3)) {
      current += 1
      longest = Math.max(longest, current)
    } else {
      current = 1
    }
  }
  return longest
}

export function weeklyCompletion(
  habits: Habit[],
  logs: HabitLog[],
  start: Date,
  end: Date,
): number | null {
  const days = Array.from({ length: 7 }, (_, i) => subDays(end, 6 - i))
  let expected = 0
  let done = 0
  for (const habit of habits) {
    if (habit.frequency === 'weekly') {
      expected += habit.targetPerWeek ?? 1
      done += logs.filter(
        (log) =>
          log.habitId === habit.id &&
          log.status === 'done' &&
          log.date >= toDateKey(start) &&
          log.date <= toDateKey(end),
      ).length
    } else {
      for (const day of days) {
        if (isHabitScheduledOn(habit, day)) {
          expected += 1
          if (habitStatusOn(habit.id, toDateKey(day), logs) === 'done') done += 1
        }
      }
    }
  }
  if (expected === 0) return null
  return Math.min(100, Math.round((done / expected) * 100))
}

export function nextScheduledLabel(habit: Habit): string {
  if (habit.frequency === 'daily') return 'Every day'
  if (habit.frequency === 'weekly') return `${habit.targetPerWeek ?? 1}× per week`
  const labels = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  return habit.daysOfWeek.map((day) => labels[day]).join(' · ')
}
