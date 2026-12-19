import { jsPDF } from 'jspdf'
import { endOfMonth, endOfYear, format, startOfMonth, startOfYear } from 'date-fns'
import { db } from '../database/db'
import {
  calculateHabitCompletion,
  getObservationTrends,
  getPeriodSummary,
  sumNutrition,
  type PeriodSummary,
} from './analytics'
import { downloadCsvFile, timestampSlug } from './download'
import { csvEscape } from './export'
import type { DateKey, Habit, HabitLog, Settings } from '../types/models'
import { MEDICAL_DISCLAIMER, MOOD_MAP } from '../utils/constants'
import { toDateKey } from '../utils/dates'
import { longestHabitStreak } from '../utils/habits'

const countOf = (count: number, singular: string, pluralForm = `${singular}s`) =>
  `${count} ${count === 1 ? singular : pluralForm}`

export interface MonthReportRow {
  month: number
  label: string
  activeDays: number
  foodDays: number
  avgCalories: number | null
  avgProtein: number | null
  avgFibre: number | null
  waterDays: number
  avgWaterMl: number | null
  activityDays: number
  activityMinutes: number
  sleepNights: number
  avgSleepMin: number | null
  moodDays: number
  moodAvg: number | null
  habitCompletion: number | null
  habitDone: number
  habitExpected: number
}

export interface HabitReportRow {
  id: string
  name: string
  emoji: string
  frequency: Habit['frequency']
  completion: number | null
  done: number
  expected: number
  longestStreak: number
  archived: boolean
}

export interface ObservationReportRow {
  name: string
  color: string
  count: number
  averageIntensity: number | null
  lastDate: DateKey | null
}

export interface MoodMixRow {
  label: string
  count: number
  color: string
}

export interface YearlyReport {
  year: number
  generatedAt: string
  displayName: string
  summary: PeriodSummary
  months: MonthReportRow[]
  habits: HabitReportRow[]
  observations: ObservationReportRow[]
  moodMix: MoodMixRow[]
  topMood: MoodMixRow | null
  journalCount: number
  reflectionCount: number
  appointmentCount: number
  calendarEntryCount: number
  hasAnyData: boolean
}

function round(value: number, digits = 1): number {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function buildMonthRow(
  year: number,
  month: number,
  data: {
    foodEntries: { date: DateKey; calories: number; protein: number; carbs: number; fat: number; fibre: number }[]
    waterEntries: { date: DateKey; amountMl: number }[]
    activities: { date: DateKey; durationMin: number }[]
    sleepEntries: { date: DateKey; durationMin: number }[]
    moodEntries: { date: DateKey; happiness: number }[]
    habitLogs: HabitLog[]
    journalEntries: { date: DateKey }[]
    reflections: { date: DateKey }[]
    observations: { date: DateKey }[]
    activeHabits: Habit[]
  },
): MonthReportRow {
  const monthStart = startOfMonth(new Date(year, month, 1))
  const monthEnd = endOfMonth(monthStart)
  const startKey = toDateKey(monthStart)
  const endKey = toDateKey(monthEnd)
  const inMonth = <T extends { date: DateKey }>(items: T[]) =>
    items.filter((item) => item.date >= startKey && item.date <= endKey)

  const food = inMonth(data.foodEntries)
  const water = inMonth(data.waterEntries)
  const activity = inMonth(data.activities)
  const sleep = inMonth(data.sleepEntries)
  const mood = inMonth(data.moodEntries)
  const logs = inMonth(data.habitLogs)
  const journal = inMonth(data.journalEntries)
  const reflections = inMonth(data.reflections)
  const observations = inMonth(data.observations)

  const foodDays = new Set(food.map((entry) => entry.date)).size
  const waterDays = new Set(water.map((entry) => entry.date)).size
  const nutrition = sumNutrition(food)
  const habitResult = calculateHabitCompletion(data.activeHabits, logs, monthStart, monthEnd)

  const activeDates = new Set<string>([
    ...food.map((entry) => entry.date),
    ...water.map((entry) => entry.date),
    ...activity.map((entry) => entry.date),
    ...sleep.map((entry) => entry.date),
    ...mood.map((entry) => entry.date),
    ...logs.map((entry) => entry.date),
    ...journal.map((entry) => entry.date),
    ...reflections.map((entry) => entry.date),
    ...observations.map((entry) => entry.date),
  ])

  return {
    month,
    label: format(monthStart, 'MMM'),
    activeDays: activeDates.size,
    foodDays,
    avgCalories: foodDays > 0 ? Math.round(nutrition.calories / foodDays) : null,
    avgProtein: foodDays > 0 ? round(nutrition.protein / foodDays) : null,
    avgFibre: foodDays > 0 ? round(nutrition.fibre / foodDays) : null,
    waterDays,
    avgWaterMl: waterDays > 0 ? Math.round(water.reduce((sum, entry) => sum + entry.amountMl, 0) / waterDays) : null,
    activityDays: new Set(activity.map((entry) => entry.date)).size,
    activityMinutes: activity.reduce((sum, entry) => sum + entry.durationMin, 0),
    sleepNights: sleep.length,
    avgSleepMin:
      sleep.length > 0 ? sleep.reduce((sum, entry) => sum + entry.durationMin, 0) / sleep.length : null,
    moodDays: mood.length,
    moodAvg: mood.length > 0 ? round(mood.reduce((sum, entry) => sum + entry.happiness, 0) / mood.length) : null,
    habitCompletion: habitResult.completion,
    habitDone: habitResult.done,
    habitExpected: habitResult.expected,
  }
}

export async function buildYearlyReport(year: number, settings: Settings): Promise<YearlyReport> {
  const start = startOfYear(new Date(year, 0, 1))
  const end = endOfYear(new Date(year, 0, 1))
  const startKey = toDateKey(start)
  const endKey = toDateKey(end)
  const range = {
    start,
    end,
    label: String(year),
  }

  const [
    summary,
    foodEntries,
    waterEntries,
    activities,
    sleepEntries,
    moodEntries,
    habits,
    habitLogs,
    observations,
    journalEntries,
    reflections,
    cycles,
    appointments,
    observationTrends,
  ] = await Promise.all([
    getPeriodSummary(range),
    db.foodEntries.where('date').between(startKey, endKey, true, true).toArray(),
    db.waterEntries.where('date').between(startKey, endKey, true, true).toArray(),
    db.activities.where('date').between(startKey, endKey, true, true).toArray(),
    db.sleepEntries.where('date').between(startKey, endKey, true, true).toArray(),
    db.moodEntries.where('date').between(startKey, endKey, true, true).toArray(),
    db.habits.toArray(),
    db.habitLogs.where('date').between(startKey, endKey, true, true).toArray(),
    db.observations.where('date').between(startKey, endKey, true, true).toArray(),
    db.journalEntries.where('date').between(startKey, endKey, true, true).toArray(),
    db.reflections.where('date').between(startKey, endKey, true, true).toArray(),
    db.cycles.where('startDate').between(startKey, endKey, true, true).toArray(),
    db.appointments.where('date').between(startKey, endKey, true, true).toArray(),
    getObservationTrends(startKey, endKey),
  ])

  const activeHabits = habits.filter((habit) => !habit.archived)
  const shared = {
    foodEntries,
    waterEntries,
    activities,
    sleepEntries,
    moodEntries,
    habitLogs,
    journalEntries,
    reflections,
    observations,
    activeHabits,
  }
  const months = Array.from({ length: 12 }, (_, month) => buildMonthRow(year, month, shared))

  const habitRows: HabitReportRow[] = habits
    .filter((habit) => !habit.archived || habitLogs.some((log) => log.habitId === habit.id))
    .map((habit) => {
      const logsForHabit = habitLogs.filter((log) => log.habitId === habit.id)
      const result = calculateHabitCompletion([habit], logsForHabit, start, end)
      return {
        id: habit.id,
        name: habit.name,
        emoji: habit.emoji,
        frequency: habit.frequency,
        completion: result.completion,
        done: result.done,
        expected: result.expected,
        longestStreak: longestHabitStreak(habit, logsForHabit),
        archived: habit.archived,
      }
    })
    .filter((row) => row.done > 0 || row.expected > 0 || !row.archived)
    .sort((a, b) => (b.completion ?? -1) - (a.completion ?? -1))

  const moodMix: MoodMixRow[] = summary.moodDistribution
    .filter((item) => item.count > 0)
    .map((item) => ({
      label: MOOD_MAP[item.mood].label,
      count: item.count,
      color: MOOD_MAP[item.mood].color,
    }))
    .sort((a, b) => b.count - a.count)

  const observationRows: ObservationReportRow[] = observationTrends.map((trend) => ({
    name: trend.category.name,
    color: trend.category.color,
    count: trend.count,
    averageIntensity: trend.averageIntensity,
    lastDate: trend.lastDate,
  }))

  const hasAnyData =
    summary.activeDays > 0 ||
    cycles.length > 0 ||
    appointments.length > 0 ||
    habitLogs.length > 0 ||
    foodEntries.length > 0

  return {
    year,
    generatedAt: new Date().toISOString(),
    displayName: settings.displayName.trim(),
    summary,
    months,
    habits: habitRows,
    observations: observationRows,
    moodMix,
    topMood: moodMix[0] ?? null,
    journalCount: journalEntries.length,
    reflectionCount: reflections.length,
    appointmentCount: appointments.length,
    calendarEntryCount: cycles.length,
    hasAnyData,
  }
}

/* --------------------------------- CSV summary ------------------------------ */

export function buildYearlySummaryCsv(report: YearlyReport): string {
  const s = report.summary
  const lines: (string | number | null)[][] = []
  lines.push(['Bloom yearly summary', String(report.year)])
  lines.push(['Generated', format(new Date(report.generatedAt), 'yyyy-MM-dd HH:mm')])
  lines.push([])
  lines.push(['Overview', 'Value', 'Note'])
  lines.push(['Days with a record', s.activeDays, `out of ${s.daysInRange} days in the year`])
  lines.push(['Meal entries', s.foodEntries, `${countOf(s.nutritionDays, 'day')} with food records`])
  lines.push(['Average calories on food days (kcal, estimate)', s.nutritionDays > 0 ? Math.round(s.nutrition.calories / s.nutritionDays) : '', 'Estimates only'])
  lines.push(['Average protein on food days (g, estimate)', s.nutritionDays > 0 ? round(s.nutrition.protein / s.nutritionDays) : '', 'Estimates only'])
  lines.push(['Average fibre on food days (g, estimate)', s.nutritionDays > 0 ? round(s.nutrition.fibre / s.nutritionDays) : '', 'Estimates only'])
  lines.push(['Water total (ml)', s.waterMl, `${countOf(s.waterDays, 'day')} with water records`])
  lines.push(['Average water on recorded days (ml)', s.waterAverageMl !== null ? Math.round(s.waterAverageMl) : '', ''])
  lines.push(['Movement (minutes)', s.activityMinutes, `${countOf(s.activitySessions, 'session')} on ${countOf(s.activityDays, 'day')}`])
  lines.push(['Average sleep on recorded nights (minutes)', s.sleepAverageMin !== null ? Math.round(s.sleepAverageMin) : '', `${countOf(s.sleepDays, 'night')} recorded`])
  lines.push(['Average sleep quality (1-5)', s.sleepAverageQuality !== null ? round(s.sleepAverageQuality) : '', ''])
  lines.push(['Sleep consistency (0-100)', s.sleepConsistency !== null ? s.sleepConsistency : '', 'Needs at least 3 nights'])
  lines.push(['Average happiness (1-5)', s.moodAverage !== null ? round(s.moodAverage) : '', `${countOf(s.moodDays, 'check-in')}; self-reported`])
  lines.push(['Habit completion (%)', s.habitCompletion !== null ? Math.round(s.habitCompletion) : '', `${s.habitCompletions} done vs about ${Math.round(s.habitOpportunities)} scheduled`])
  lines.push(['Journal entries', s.journalCount, ''])
  lines.push(['Daily reflections', s.reflectionsCount, ''])
  lines.push(['Observations', s.observationCount, ''])
  lines.push(['Appointments noted', report.appointmentCount, ''])
  lines.push(['Calendar entries', report.calendarEntryCount, ''])
  lines.push([])
  lines.push(['Month', 'Active days', 'Avg kcal / food day', 'Avg protein (g)', 'Avg fibre (g)', 'Avg water (ml)', 'Movement (min)', 'Avg sleep (h)', 'Avg happiness (1-5)', 'Habit completion (%)'])
  for (const m of report.months) {
    lines.push([
      m.label,
      m.activeDays,
      m.avgCalories ?? '',
      m.avgProtein ?? '',
      m.avgFibre ?? '',
      m.avgWaterMl ?? '',
      m.activityMinutes > 0 ? m.activityMinutes : '',
      m.avgSleepMin !== null ? round(m.avgSleepMin / 60) : '',
      m.moodAvg ?? '',
      m.habitCompletion !== null ? Math.round(m.habitCompletion) : '',
    ])
  }
  lines.push([])
  lines.push(['Habit', 'Frequency', 'Completed', 'Expected', 'Completion (%)', 'Longest streak in year', 'Archived'])
  for (const h of report.habits) {
    lines.push([h.name, h.frequency, h.done, round(h.expected), h.completion !== null ? Math.round(h.completion) : '', h.longestStreak, h.archived ? 'yes' : 'no'])
  }
  lines.push([])
  lines.push(['Observation category', 'Entries', 'Average intensity (1-10)', 'Last noted'])
  for (const o of report.observations) {
    lines.push([o.name, o.count, o.averageIntensity !== null ? round(o.averageIntensity) : '', o.lastDate ?? ''])
  }
  lines.push([])
  lines.push(['Note', MEDICAL_DISCLAIMER])

  return lines.map((row) => row.map((value) => csvEscape(value)).join(',')).join('\r\n')
}

export function downloadYearlyCsv(report: YearlyReport): void {
  downloadCsvFile(`bloom-yearly-summary-${report.year}-${timestampSlug()}.csv`, buildYearlySummaryCsv(report))
}

/* ---------------------------------- PDF ------------------------------------- */

const BRAND = {
  lavender: [125, 88, 167] as [number, number, number],
  lavenderLight: [239, 232, 247] as [number, number, number],
  lavenderPale: [247, 244, 251] as [number, number, number],
  sage: [92, 141, 102] as [number, number, number],
  sageLight: [230, 240, 231] as [number, number, number],
  blush: [191, 77, 102] as [number, number, number],
  blushLight: [251, 234, 236] as [number, number, number],
  ink: [45, 41, 51] as [number, number, number],
  soft: [93, 84, 105] as [number, number, number],
  muted: [141, 130, 151] as [number, number, number],
  border: [236, 227, 218] as [number, number, number],
  surface: [255, 253, 250] as [number, number, number],
  surface2: [248, 243, 237] as [number, number, number],
  white: [255, 255, 255] as [number, number, number],
  gold: [224, 169, 59] as [number, number, number],
  slate: [115, 137, 168] as [number, number, number],
}

const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const MARGIN = 46
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2
const FOOTER_TOP = PAGE_HEIGHT - 44

const hexToRgb = (hex: string): [number, number, number] => {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return BRAND.lavender
  const value = Number.parseInt(clean, 16)
  if (Number.isNaN(value)) return BRAND.lavender
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255]
}

const fmtNumber = (value: number | null, digits = 0): string => {
  if (value === null || !Number.isFinite(value)) return '—'
  return digits === 0 ? String(Math.round(value)) : value.toFixed(digits)
}

function drawFooter(doc: jsPDF, label: string): void {
  const total = doc.getNumberOfPages()
  for (let page = 1; page <= total; page += 1) {
    doc.setPage(page)
    doc.setDrawColor(...BRAND.border)
    doc.setLineWidth(0.6)
    doc.line(MARGIN, FOOTER_TOP - 10, PAGE_WIDTH - MARGIN, FOOTER_TOP - 10)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...BRAND.muted)
    doc.text(label, MARGIN, FOOTER_TOP)
    doc.text(`Page ${page} of ${total}`, PAGE_WIDTH - MARGIN, FOOTER_TOP, { align: 'right' })
  }
}

interface TableColumn {
  header: string
  width: number
  align?: 'left' | 'right'
}

function drawTable(
  doc: jsPDF,
  columns: TableColumn[],
  rows: string[][],
  y: number,
  options: { emptyText?: string; fontSize?: number } = {},
): number {
  const fontSize = options.fontSize ?? 8.5
  const rowHeight = 21
  const headerHeight = 23
  const tableWidth = columns.reduce((sum, column) => sum + column.width, 0)
  const x0 = MARGIN

  const ensureSpace = (needed: number) => {
    if (y + needed > FOOTER_TOP - 22) {
      doc.addPage()
      y = MARGIN + 22
    }
  }

  ensureSpace(headerHeight + rowHeight)
  doc.setFillColor(...BRAND.lavender)
  doc.roundedRect(x0, y, tableWidth, headerHeight, 4, 4, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(fontSize - 0.5)
  doc.setTextColor(...BRAND.white)
  let x = x0
  for (const column of columns) {
    if (column.align === 'right') {
      doc.text(column.header, x + column.width - 6, y + 15, { align: 'right' })
    } else {
      doc.text(column.header, x + 6, y + 15)
    }
    x += column.width
  }
  y += headerHeight

  if (rows.length === 0) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(fontSize)
    doc.setTextColor(...BRAND.muted)
    doc.text(options.emptyText ?? 'Nothing recorded for this period.', x0, y + 16)
    return y + 26
  }

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(fontSize)
  rows.forEach((row, rowIndex) => {
    if (y + rowHeight > FOOTER_TOP - 22) {
      doc.addPage()
      y = MARGIN + 22
    }
    if (rowIndex % 2 === 1) {
      doc.setFillColor(...BRAND.surface2)
      doc.rect(x0, y, tableWidth, rowHeight, 'F')
    }
    let cellX = x0
    columns.forEach((column, columnIndex) => {
      const value = row[columnIndex] ?? ''
      const isFirst = columnIndex === 0
      doc.setFont('helvetica', isFirst ? 'bold' : 'normal')
      doc.setTextColor(...(isFirst ? BRAND.ink : BRAND.soft))
      if (column.align === 'right') {
        doc.text(value, cellX + column.width - 6, y + 14, { align: 'right' })
      } else {
        const maxWidth = column.width - 12
        let display = value
        while (display.length > 1 && doc.getTextWidth(display) > maxWidth) {
          display = display.slice(0, -2)
        }
        if (display !== value) display = `${display.slice(0, -1)}…`
        doc.text(display, cellX + 6, y + 14)
      }
      cellX += column.width
    })
    doc.setDrawColor(...BRAND.border)
    doc.setLineWidth(0.4)
    doc.line(x0, y + rowHeight, x0 + tableWidth, y + rowHeight)
    y += rowHeight
  })

  return y
}

function sectionHeading(doc: jsPDF, title: string, subtitle: string | undefined, y: number): number {
  if (y + 52 > FOOTER_TOP - 24) {
    doc.addPage()
    y = MARGIN + 22
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(16)
  doc.setTextColor(...BRAND.ink)
  doc.text(title, MARGIN, y + 14)
  let next = y + 20
  if (subtitle) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...BRAND.muted)
    const lines = doc.splitTextToSize(subtitle, CONTENT_WIDTH)
    doc.text(lines, MARGIN, next + 9)
    next += lines.length * 11 + 3
  }
  return next + 8
}

function drawStatCard(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  height: number,
  label: string,
  value: string,
  hint: string,
  accent: [number, number, number],
  soft: [number, number, number],
): void {
  doc.setFillColor(...BRAND.surface)
  doc.setDrawColor(...BRAND.border)
  doc.setLineWidth(0.7)
  doc.roundedRect(x, y, width, height, 9, 9, 'FD')
  doc.setFillColor(...soft)
  doc.roundedRect(x + 11, y + 11, 5, 16, 2, 2, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(6.8)
  doc.setTextColor(...BRAND.muted)
  doc.text(label.toUpperCase(), x + 22, y + 20)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(19)
  doc.setTextColor(...accent)
  doc.text(value, x + 12, y + 45)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.2)
  doc.setTextColor(...BRAND.soft)
  const hintLines = doc.splitTextToSize(hint, width - 22).slice(0, 3)
  doc.text(hintLines, x + 12, y + 58)
}

function infoBox(
  doc: jsPDF,
  title: string,
  body: string,
  y: number,
  tone: 'lavender' | 'sage' | 'blush' = 'lavender',
): number {
  const bg = tone === 'sage' ? BRAND.sageLight : tone === 'blush' ? BRAND.blushLight : BRAND.lavenderLight
  const accent = tone === 'sage' ? BRAND.sage : tone === 'blush' ? BRAND.blush : BRAND.lavender
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.6)
  const bodyLines = doc.splitTextToSize(body, CONTENT_WIDTH - 34)
  const height = 30 + bodyLines.length * 11.5
  if (y + height > FOOTER_TOP - 22) {
    doc.addPage()
    y = MARGIN + 22
  }
  doc.setFillColor(...bg)
  doc.roundedRect(MARGIN, y, CONTENT_WIDTH, height, 9, 9, 'F')
  doc.setFillColor(...accent)
  doc.roundedRect(MARGIN, y, 4, height, 2, 2, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(9.2)
  doc.setTextColor(...accent)
  doc.text(title, MARGIN + 16, y + 18)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.6)
  doc.setTextColor(...BRAND.soft)
  doc.text(bodyLines, MARGIN + 16, y + 32)
  return y + height + 14
}

/**
 * Generates a calm, readable yearly review PDF entirely on the device.
 * Uses built-in PDF fonts so no network requests or font downloads are needed.
 */
export function buildYearlyReportPdf(report: YearlyReport): jsPDF {
  const doc = new jsPDF({ unit: 'pt', format: 'a4', compress: true })
  const s = report.summary
  const generatedLabel = format(new Date(report.generatedAt), 'd MMMM yyyy, HH:mm')

  doc.setProperties({
    title: `Bloom — Yearly Wellness Review ${report.year}`,
    subject: `Personal yearly review for ${report.year}`,
    author: 'Bloom (generated locally on device)',
    creator: 'Bloom',
  })

  /* ------------------------------- Cover / page 1 ------------------------------ */
  doc.setFillColor(...BRAND.lavender)
  doc.rect(0, 0, PAGE_WIDTH, 158, 'F')
  // Soft decorative circles
  doc.setFillColor(178, 147, 214)
  doc.circle(PAGE_WIDTH - 60, 26, 74, 'F')
  doc.setFillColor(150, 113, 194)
  doc.circle(PAGE_WIDTH - 128, 138, 52, 'F')
  doc.setFillColor(125, 88, 167)
  doc.circle(-10, 150, 56, 'F')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(32)
  doc.setTextColor(...BRAND.white)
  doc.text('Bloom', MARGIN, 64)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(239, 232, 247)
  doc.text('Small steps. Consistent care. Your journey.', MARGIN, 82)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(239, 232, 247)
  doc.text('YEARLY WELLNESS REVIEW', PAGE_WIDTH - MARGIN, 54, { align: 'right' })
  doc.setFontSize(40)
  doc.setTextColor(...BRAND.white)
  doc.text(String(report.year), PAGE_WIDTH - MARGIN, 100, { align: 'right' })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(239, 232, 247)
  doc.text('Generated locally on your device', PAGE_WIDTH - MARGIN, 118, { align: 'right' })

  let y = 194
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(21)
  doc.setTextColor(...BRAND.ink)
  doc.text(
    report.displayName ? `${report.displayName}’s ${report.year} in review` : `A gentle look back at ${report.year}`,
    MARGIN,
    y,
  )
  y += 18
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(9.5)
  doc.setTextColor(...BRAND.soft)
  const intro = report.hasAnyData
    ? `This review brings together the records you chose to keep during ${report.year}. Every figure comes from your own entries. Days without records stay blank rather than being counted as zero, and nothing here is a score or a judgement.`
    : `There were no wellness records saved for ${report.year}. This report is intentionally quiet — nothing has been filled in or estimated. If you start recording in the future, your next yearly review will grow from those real entries.`
  const introLines = doc.splitTextToSize(intro, CONTENT_WIDTH)
  doc.text(introLines, MARGIN, y)
  y += introLines.length * 13 + 10

  // Overview stat cards (8 cards, 2 columns x 4 rows)
  const cardGap = 12
  const cardWidth = (CONTENT_WIDTH - cardGap) / 2
  const cardHeight = 86
  const avgProtein = s.nutritionDays > 0 ? s.nutrition.protein / s.nutritionDays : null
  const avgCalories = s.nutritionDays > 0 ? s.nutrition.calories / s.nutritionDays : null
  const avgFibre = s.nutritionDays > 0 ? s.nutrition.fibre / s.nutritionDays : null
  const cards: { label: string; value: string; hint: string; accent: [number, number, number]; soft: [number, number, number] }[] = [
    {
      label: 'Days with a record',
      value: `${s.activeDays}`,
      hint: `of ${s.daysInRange} days in ${report.year} · ${Math.round((s.activeDays / Math.max(1, s.daysInRange)) * 100)}% coverage`,
      accent: BRAND.lavender,
      soft: BRAND.lavenderLight,
    },
    {
      label: 'Meals & nutrition',
      value: s.nutritionDays > 0 ? `${s.nutritionDays}` : '—',
      hint: s.nutritionDays > 0
        ? `${s.nutritionDays === 1 ? 'recorded day' : 'recorded days'} · avg ${fmtNumber(avgCalories)} kcal, ${fmtNumber(avgProtein, 1)} g protein, ${fmtNumber(avgFibre, 1)} g fibre (estimates)`
        : 'No meals recorded this year',
      accent: BRAND.sage,
      soft: BRAND.sageLight,
    },
    {
      label: 'Hydration',
      value: s.waterDays > 0 ? `${(s.waterMl / 1000).toFixed(1)} L` : '—',
      hint: s.waterDays > 0 ? `total across ${countOf(s.waterDays, 'recorded day')} · avg ${fmtNumber(s.waterAverageMl)} ml on ${s.waterDays === 1 ? 'that day' : 'those days'}` : 'No water logged this year',
      accent: BRAND.slate,
      soft: [234, 240, 246],
    },
    {
      label: 'Movement',
      value: s.activityDays > 0 ? `${Math.round(s.activityMinutes)} min` : '—',
      hint: s.activityDays > 0 ? `${countOf(s.activitySessions, 'session')} across ${countOf(s.activityDays, 'day')}` : 'No movement sessions recorded',
      accent: BRAND.gold,
      soft: [253, 243, 220],
    },
    {
      label: 'Sleep',
      value: s.sleepAverageMin !== null ? `${(s.sleepAverageMin / 60).toFixed(1)} h` : '—',
      hint: s.sleepDays > 0
        ? `average across ${countOf(s.sleepDays, 'recorded night')} · quality ${fmtNumber(s.sleepAverageQuality, 1)}/5${s.sleepConsistency !== null ? ` · consistency ${s.sleepConsistency}/100` : ''}`
        : 'No sleep records this year',
      accent: BRAND.lavender,
      soft: BRAND.lavenderLight,
    },
    {
      label: 'Mood & emotions',
      value: s.moodAverage !== null ? `${s.moodAverage.toFixed(1)} / 5` : '—',
      hint: s.moodDays > 0 ? `average happiness from ${countOf(s.moodDays, 'check-in')}${report.topMood ? ` · most logged: ${report.topMood.label}` : ''}` : 'No mood check-ins this year',
      accent: BRAND.gold,
      soft: [253, 243, 220],
    },
    {
      label: 'Habits & routines',
      value: s.habitCompletion !== null ? `${Math.round(s.habitCompletion)}%` : '—',
      hint: s.habitCompletion !== null
        ? `${countOf(s.habitCompletions, 'check-in')} completed vs about ${countOf(Math.round(s.habitOpportunities), 'scheduled opportunity', 'scheduled opportunities')}`
        : report.habits.length > 0 ? 'No habit check-ins recorded yet' : 'No active habits this year',
      accent: BRAND.blush,
      soft: BRAND.blushLight,
    },
    {
      label: 'Reflections & notes',
      value: `${report.journalCount + report.reflectionCount}`,
      hint: `${report.journalCount} journal ${report.journalCount === 1 ? 'entry' : 'entries'} · ${report.reflectionCount} daily ${report.reflectionCount === 1 ? 'reflection' : 'reflections'} · ${s.observationCount} ${s.observationCount === 1 ? 'observation' : 'observations'}`,
      accent: BRAND.sage,
      soft: BRAND.sageLight,
    },
  ]

  const gridRows = Math.ceil(cards.length / 2)
  const gridHeight = gridRows * cardHeight + (gridRows - 1) * cardGap
  if (y + gridHeight > FOOTER_TOP - 24) {
    doc.addPage()
    y = MARGIN + 22
  }
  cards.forEach((card, index) => {
    const column = index % 2
    const row = Math.floor(index / 2)
    const x = MARGIN + column * (cardWidth + cardGap)
    const cardY = y + row * (cardHeight + cardGap)
    drawStatCard(doc, x, cardY, cardWidth, cardHeight, card.label, card.value, card.hint, card.accent, card.soft)
  })
  y += gridHeight + 18

  y = infoBox(
    doc,
    'How to read this review',
    'Nutrition figures are estimates based on the foods and portions you entered. Mood, energy and stress ratings are your own self-reflections, not clinical measures. Averages are calculated only over days or nights with real records — missing days are never treated as zero. This report is a personal keepsake, not a medical document.',
    y,
    'lavender',
  )

  /* --------------------------------- Page 2: months ---------------------------- */
  doc.addPage()
  y = MARGIN + 26
  y = sectionHeading(
    doc,
    'Month by month',
    'Averages use recorded days only. A dash means nothing was recorded that month — it is not a zero.',
    y,
  )
  const monthColumns: TableColumn[] = [
    { header: 'Month', width: 42 },
    { header: 'Active', width: 44, align: 'right' },
    { header: 'Avg kcal', width: 52, align: 'right' },
    { header: 'Protein', width: 50, align: 'right' },
    { header: 'Fibre', width: 44, align: 'right' },
    { header: 'Water', width: 54, align: 'right' },
    { header: 'Movement', width: 62, align: 'right' },
    { header: 'Sleep', width: 48, align: 'right' },
    { header: 'Mood', width: 46, align: 'right' },
    { header: 'Habits', width: 56, align: 'right' },
  ]
  const monthRows = report.months.map((m) => [
    m.label,
    m.activeDays > 0 ? `${m.activeDays} d` : '—',
    m.avgCalories !== null ? `${m.avgCalories}` : '—',
    m.avgProtein !== null ? `${m.avgProtein} g` : '—',
    m.avgFibre !== null ? `${m.avgFibre} g` : '—',
    m.avgWaterMl !== null ? `${m.avgWaterMl} ml` : '—',
    m.activityDays > 0 ? `${Math.round(m.activityMinutes)} min` : '—',
    m.avgSleepMin !== null ? `${(m.avgSleepMin / 60).toFixed(1)} h` : '—',
    m.moodAvg !== null ? `${m.moodAvg}/5` : '—',
    m.habitCompletion !== null ? `${Math.round(m.habitCompletion)}%` : '—',
  ])
  y = drawTable(doc, monthColumns, monthRows, y, { fontSize: 8.2 })

  // Simple active-days bar chart
  y += 26
  if (y + 168 > FOOTER_TOP - 22) {
    doc.addPage()
    y = MARGIN + 26
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(13)
  doc.setTextColor(...BRAND.ink)
  doc.text('Days with any record, by month', MARGIN, y)
  y += 10
  const chartX = MARGIN
  const chartY = y
  const chartHeight = 108
  const chartWidth = CONTENT_WIDTH
  doc.setFillColor(...BRAND.surface2)
  doc.roundedRect(chartX, chartY, chartWidth, chartHeight + 34, 9, 9, 'F')
  const maxDays = Math.max(31, ...report.months.map((m) => m.activeDays))
  const slot = (chartWidth - 28) / 12
  const barWidth = Math.min(24, slot * 0.58)
  report.months.forEach((m, index) => {
    const baseX = chartX + 14 + index * slot + (slot - barWidth) / 2
    const barHeight = m.activeDays > 0 ? Math.max(3, (m.activeDays / maxDays) * (chartHeight - 10)) : 0
    const baseY = chartY + chartHeight
    if (barHeight > 0) {
      const barColor: [number, number, number] =
        m.activeDays >= 20 ? BRAND.lavender : m.activeDays >= 8 ? [178, 147, 214] : [205, 184, 230]
      doc.setFillColor(...barColor)
      doc.roundedRect(baseX, baseY - barHeight, barWidth, barHeight, 3, 3, 'F')
      doc.setFont('helvetica', 'bold')
      doc.setFontSize(7)
      doc.setTextColor(...BRAND.soft)
      doc.text(String(m.activeDays), baseX + barWidth / 2, baseY - barHeight - 4, { align: 'center' })
    }
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.2)
    doc.setTextColor(...BRAND.muted)
    doc.text(m.label, baseX + barWidth / 2, baseY + 12, { align: 'center' })
  })
  y = chartY + chartHeight + 34 + 20

  /* ---------------------------------- Habits ---------------------------------- */
  y = sectionHeading(
    doc,
    'Habits & gentle consistency',
    'Completion compares completed check-ins with scheduled opportunities since each habit was created. Rest days pause a streak rather than breaking it.',
    y,
  )
  const habitColumns: TableColumn[] = [
    { header: 'Habit', width: 182 },
    { header: 'Rhythm', width: 80 },
    { header: 'Done', width: 50, align: 'right' },
    { header: 'Planned', width: 58, align: 'right' },
    { header: 'Rate', width: 55, align: 'right' },
    { header: 'Best streak', width: 78, align: 'right' },
  ]
  const rhythmLabel = (frequency: Habit['frequency']) =>
    frequency === 'daily' ? 'Daily' : frequency === 'weekly' ? 'Weekly target' : 'Specific days'
  const habitRows = report.habits.map((h) => [
    `${h.name}${h.archived ? ' (archived)' : ''}`,
    rhythmLabel(h.frequency),
    `${h.done}`,
    `${Math.round(h.expected)}`,
    h.completion !== null ? `${Math.round(h.completion)}%` : '—',
    `${h.longestStreak} ${h.longestStreak === 1 ? 'day' : 'days'}`,
  ])
  y = drawTable(doc, habitColumns, habitRows, y, { emptyText: 'No habits were set up during this year.' })
  y += 14

  /* --------------------------- Mood, observations, notes ---------------------- */
  if (y + 150 > FOOTER_TOP - 22) {
    doc.addPage()
    y = MARGIN + 26
  }
  y = sectionHeading(doc, 'Mood, observations & reflections', 'Your own words and ratings, kept private on this device.', y)

  // Mood bars
  if (report.moodMix.length > 0) {
    const maxMood = Math.max(...report.moodMix.map((m) => m.count))
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(...BRAND.ink)
    doc.text('Mood check-ins', MARGIN, y + 6)
    y += 16
    report.moodMix.slice(0, 6).forEach((mood) => {
      doc.setFont('helvetica', 'normal')
      doc.setFontSize(8.4)
      doc.setTextColor(...BRAND.soft)
      doc.text(mood.label, MARGIN, y + 9)
      const barX = MARGIN + 74
      const barMax = CONTENT_WIDTH - 130
      doc.setFillColor(...BRAND.surface2)
      doc.roundedRect(barX, y + 1, barMax, 9, 4, 4, 'F')
      if (mood.count > 0 && maxMood > 0) {
        doc.setFillColor(...hexToRgb(mood.color))
        doc.roundedRect(barX, y + 1, Math.max(6, (mood.count / maxMood) * barMax), 9, 4, 4, 'F')
      }
      doc.setFont('helvetica', 'bold')
      doc.setTextColor(...BRAND.ink)
      doc.text(String(mood.count), PAGE_WIDTH - MARGIN, y + 9, { align: 'right' })
      y += 16
    })
    y += 8
  } else {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(...BRAND.muted)
    doc.text('No mood check-ins were recorded this year.', MARGIN, y + 8)
    y += 24
  }

  const obsColumns: TableColumn[] = [
    { header: 'Observation category', width: 210 },
    { header: 'Entries', width: 70, align: 'right' },
    { header: 'Avg intensity', width: 100, align: 'right' },
    { header: 'Last noted', width: 120, align: 'right' },
  ]
  const obsRows = report.observations.slice(0, 10).map((o) => [
    o.name,
    `${o.count}`,
    o.averageIntensity !== null ? `${o.averageIntensity.toFixed(1)} / 10` : '—',
    o.lastDate ? format(new Date(`${o.lastDate}T12:00:00`), 'd MMM yyyy') : '—',
  ])
  y = drawTable(doc, obsColumns, obsRows, y, { emptyText: 'No personal observations were logged this year.', fontSize: 8.3 })
  y += 12

  const notesText = `Journal entries: ${report.journalCount} · Daily reflections: ${report.reflectionCount} · Appointments noted: ${report.appointmentCount} · Calendar entries: ${report.calendarEntryCount}.`
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.8)
  doc.setTextColor(...BRAND.soft)
  const notesLines = doc.splitTextToSize(notesText, CONTENT_WIDTH)
  if (y + notesLines.length * 12 + 16 > FOOTER_TOP - 22) {
    doc.addPage()
    y = MARGIN + 26
  }
  doc.text(notesLines, MARGIN, y + 6)
  y += notesLines.length * 12 + 18

  y = infoBox(
    doc,
    'A gentle closing note',
    'Numbers in this review are simply records of what you chose to log. A quieter month is not a failure, and a fuller month is not a grade. Bodies, routines and lives change. If anything in your records worries you, consider talking it through with a qualified healthcare professional — you can bring your own notes along.',
    y,
    'sage',
  )
  y = infoBox(doc, 'Important disclaimer', MEDICAL_DISCLAIMER, y, 'blush')

  drawFooter(
    doc,
    `Bloom · Yearly review ${report.year}${report.displayName ? ` for ${report.displayName}` : ''} · Generated ${generatedLabel}`,
  )

  return doc
}

export function downloadYearlyReportPdf(report: YearlyReport): void {
  const doc = buildYearlyReportPdf(report)
  doc.save(`bloom-yearly-review-${report.year}-${timestampSlug()}.pdf`)
}
