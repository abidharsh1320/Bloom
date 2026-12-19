import {
  addDays,
  addMonths,
  addQuarters,
  addYears,
  differenceInCalendarDays,
  endOfDay,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  endOfYear,
  format,
  isAfter,
  isBefore,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  startOfYear,
  subDays,
  subMonths,
} from 'date-fns'
import type { DateKey, RangeKey } from '../types/models'

export const toDateKey = (date: Date): DateKey => format(date, 'yyyy-MM-dd')

export const todayKey = (): DateKey => toDateKey(new Date())

export const fromDateKey = (key: DateKey): Date => parseISO(key)

export const isValidDateKey = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = parseISO(value)
  return !Number.isNaN(date.getTime()) && format(date, 'yyyy-MM-dd') === value
}

export const formatDate = (date: Date | DateKey, pattern = 'd MMM yyyy') =>
  typeof date === 'string' ? format(parseISO(date), pattern) : format(date, pattern)

export const formatFriendlyDate = (date: Date = new Date()) => format(date, 'EEEE, d MMMM')

export const formatMonth = (date: Date) => format(date, 'MMMM yyyy')

export const formatWeekday = (date: Date) => format(date, 'EEE')

export const relativeDayLabel = (dateKey: DateKey): string => {
  const today = new Date()
  const date = fromDateKey(dateKey)
  if (isSameDay(date, today)) return 'Today'
  if (isSameDay(date, subDays(today, 1))) return 'Yesterday'
  if (isSameDay(date, addDays(today, 1))) return 'Tomorrow'
  return formatDate(date, 'EEE, d MMM')
}

export interface DateRange {
  start: Date
  end: Date
  label: string
}

export function getRange(
  key: RangeKey,
  anchor: Date = new Date(),
  weekStartsOn: 0 | 1 = 1,
  custom?: { start: DateKey; end: DateKey },
): DateRange {
  switch (key) {
    case 'day':
      return { start: startOfDay(anchor), end: endOfDay(anchor), label: format(anchor, 'd MMM yyyy') }
    case 'week': {
      const start = startOfWeek(anchor, { weekStartsOn })
      return {
        start,
        end: endOfWeek(anchor, { weekStartsOn }),
        label: `${format(start, 'd MMM')} – ${format(endOfWeek(anchor, { weekStartsOn }), 'd MMM yyyy')}`,
      }
    }
    case 'month': {
      const start = startOfMonth(anchor)
      const end = endOfMonth(anchor)
      return { start, end, label: format(anchor, 'MMMM yyyy') }
    }
    case 'quarter': {
      const start = startOfQuarter(anchor)
      const end = endOfQuarter(anchor)
      return { start, end, label: `${format(start, 'MMM')} – ${format(end, 'MMM yyyy')}` }
    }
    case 'year': {
      const start = startOfYear(anchor)
      const end = endOfYear(anchor)
      return { start, end, label: format(anchor, 'yyyy') }
    }
    case 'custom': {
      if (!custom) return getRange('week', anchor, weekStartsOn)
      const start = startOfDay(fromDateKey(custom.start))
      const end = endOfDay(fromDateKey(custom.end))
      return {
        start,
        end,
        label: `${format(start, 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`,
      }
    }
  }
}

export function eachDayInRange(start: Date, end: Date): Date[] {
  const days: Date[] = []
  let cursor = startOfDay(start)
  const last = startOfDay(end)
  while (!isAfter(cursor, last) && days.length < 3700) {
    days.push(cursor)
    cursor = addDays(cursor, 1)
  }
  return days
}

export function getDateKeysInRange(start: Date, end: Date): DateKey[] {
  return eachDayInRange(start, end).map(toDateKey)
}

export function getLastNDays(n: number, end: Date = new Date()): DateKey[] {
  return Array.from({ length: n }, (_, i) => toDateKey(subDays(end, n - 1 - i)))
}

export function getWeekDays(anchor: Date = new Date(), weekStartsOn: 0 | 1 = 1): Date[] {
  const start = startOfWeek(anchor, { weekStartsOn })
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

export function monthCalendarDays(anchor: Date, weekStartsOn: 0 | 1 = 1): Date[] {
  const start = startOfWeek(startOfMonth(anchor), { weekStartsOn })
  const end = endOfWeek(endOfMonth(anchor), { weekStartsOn })
  return eachDayInRange(start, end)
}

export function isToday(key: DateKey): boolean {
  return isSameDay(fromDateKey(key), new Date())
}

export function isFuture(key: DateKey): boolean {
  return isAfter(fromDateKey(key), endOfDay(new Date()))
}

export function isPast(key: DateKey): boolean {
  return isBefore(fromDateKey(key), startOfDay(new Date()))
}

export function formatMinutes(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes))
  const hours = Math.floor(mins / 60)
  const minutes = mins % 60
  if (hours === 0) return `${minutes}m`
  if (minutes === 0) return `${hours}h`
  return `${hours}h ${minutes}m`
}

export function formatSleepDuration(totalMinutes: number): string {
  const mins = Math.max(0, Math.round(totalMinutes))
  const hours = Math.floor(mins / 60)
  const minutes = mins % 60
  return `${hours}h ${String(minutes).padStart(2, '0')}m`
}

export function timeToMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export function minutesToTime(minutes: number): string {
  const normalized = ((minutes % 1440) + 1440) % 1440
  return `${String(Math.floor(normalized / 60)).padStart(2, '0')}:${String(normalized % 60).padStart(2, '0')}`
}

export function combineDateAndTime(dateKey: DateKey, time: string): string {
  return new Date(`${dateKey}T${time}:00`).toISOString()
}

export function calculateSleep(
  dateKey: DateKey,
  bedtime: string,
  wakeTime: string,
): { bedtimeISO: string; wakeTimeISO: string; durationMin: number } {
  const wake = new Date(`${dateKey}T${wakeTime}:00`)
  let bed = new Date(`${dateKey}T${bedtime}:00`)
  // If bedtime is later in the day than wake time, it belongs to the previous evening.
  if (bed.getTime() >= wake.getTime()) {
    bed = subDays(bed, 1)
  }
  const durationMin = Math.max(0, Math.round((wake.getTime() - bed.getTime()) / 60000))
  return {
    bedtimeISO: bed.toISOString(),
    wakeTimeISO: wake.toISOString(),
    durationMin,
  }
}

export function isoToTime(iso: string): string {
  return format(new Date(iso), 'HH:mm')
}

export function isoToDateKey(iso: string): DateKey {
  return format(new Date(iso), 'yyyy-MM-dd')
}

export function daysBetween(start: DateKey, end: DateKey): number {
  return differenceInCalendarDays(fromDateKey(end), fromDateKey(start))
}

export function greetingForHour(hour = new Date().getHours()): string {
  if (hour < 5) return 'A quiet moment'
  if (hour < 12) return 'Good morning'
  if (hour < 17) return 'Good afternoon'
  if (hour < 21) return 'Good evening'
  return 'Winding down'
}

export function getPreviousPeriodRange(range: DateRange): DateRange {
  const days = differenceInCalendarDays(range.end, range.start) + 1
  return {
    start: subDays(range.start, days),
    end: subDays(range.end, days),
    label: 'Previous period',
  }
}

export function shiftMonth(date: Date, amount: number): Date {
  return addMonths(date, amount)
}

export function shiftYear(date: Date, amount: number): Date {
  return addYears(date, amount)
}

export function shiftQuarter(date: Date, amount: number): Date {
  return addQuarters(date, amount)
}

export function isSameMonthKey(key: DateKey, date: Date): boolean {
  return isSameMonth(fromDateKey(key), date)
}

export function previousMonth(date: Date): Date {
  return subMonths(date, 1)
}

export function yearOptions(count = 8): number[] {
  const current = new Date().getFullYear()
  return Array.from({ length: count }, (_, i) => current - i)
}

export function weekRangeForYear(year: number): { start: Date; end: Date } {
  return { start: startOfYear(new Date(year, 0, 1)), end: endOfYear(new Date(year, 0, 1)) }
}

export const DATE_INPUT_MAX = format(addYears(new Date(), 2), 'yyyy-MM-dd')
export const DATE_INPUT_MIN = '2000-01-01'
