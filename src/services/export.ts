import { format } from 'date-fns'
import { db } from '../database/db'
import { ACTIVITY_CATEGORIES, FLOW_LEVELS, MEAL_LABELS, MOOD_MAP } from '../utils/constants'
import { downloadCsvFile, timestampSlug } from './download'

export type CsvKind =
  | 'food'
  | 'water'
  | 'activity'
  | 'sleep'
  | 'mood'
  | 'habits'
  | 'journal'
  | 'observations'
  | 'cycles'
  | 'appointments'
  | 'reflections'

export const CSV_KIND_LABELS: Record<CsvKind, string> = {
  food: 'Food & nutrition entries',
  water: 'Hydration entries',
  activity: 'Movement sessions',
  sleep: 'Sleep records',
  mood: 'Mood check-ins',
  habits: 'Habit check-ins',
  journal: 'Journal entries',
  observations: 'Personal observations',
  cycles: 'Personal calendar entries',
  appointments: 'Appointment notes',
  reflections: 'Daily reflections',
}

type CsvValue = string | number | null | undefined

export function csvEscape(value: CsvValue): string {
  if (value === null || value === undefined) return ''
  const text = String(value)
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`
  }
  return text
}

export function toCsv(headers: string[], rows: CsvValue[][]): string {
  const lines = [headers.map(csvEscape).join(',')]
  for (const row of rows) {
    lines.push(row.map(csvEscape).join(','))
  }
  return lines.join('\r\n')
}

const round = (value: number, digits = 1) => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}

function inYear(date: string | undefined, year?: number): boolean {
  if (!year) return true
  return Boolean(date && date.startsWith(`${year}-`))
}

function fileStamp(kind: CsvKind, year?: number): string {
  return `bloom-${kind}${year ? `-${year}` : ''}-${timestampSlug()}.csv`
}

async function buildRows(kind: CsvKind, year?: number): Promise<{ headers: string[]; rows: CsvValue[][] }> {
  switch (kind) {
    case 'food': {
      const entries = (await db.foodEntries.orderBy('date').toArray()).filter(
        (entry) => inYear(entry.date, year) && entry.date <= (year ? `${year}-12-31` : '9999-12-31'),
      )
      return {
        headers: ['Date', 'Time', 'Meal', 'Food / item', 'Quantity', 'Unit', 'Calories (kcal, est.)', 'Protein (g, est.)', 'Carbs (g, est.)', 'Fat (g, est.)', 'Fibre (g, est.)', 'Notes'],
        rows: entries.map((entry) => [
          entry.date,
          entry.time,
          entry.mealType === 'custom' && entry.mealLabel ? entry.mealLabel : MEAL_LABELS[entry.mealType],
          entry.name,
          round(entry.quantity, 2),
          entry.unit,
          round(entry.calories),
          round(entry.protein),
          round(entry.carbs),
          round(entry.fat),
          round(entry.fibre),
          entry.notes ?? '',
        ]),
      }
    }
    case 'water': {
      const entries = (await db.waterEntries.orderBy('date').toArray()).filter((entry) => inYear(entry.date, year))
      return {
        headers: ['Date', 'Time', 'Amount (ml)'],
        rows: entries.map((entry) => [entry.date, entry.time, entry.amountMl]),
      }
    }
    case 'activity': {
      const entries = (await db.activities.orderBy('date').toArray()).filter((entry) => inYear(entry.date, year))
      const categoryLabels = new Map(ACTIVITY_CATEGORIES.map((category) => [category.value, category.label]))
      return {
        headers: ['Date', 'Start time', 'Activity', 'Category', 'Duration (min)', 'Intensity', 'Notes'],
        rows: entries.map((entry) => [
          entry.date,
          entry.startTime,
          entry.name,
          categoryLabels.get(entry.category) ?? entry.category,
          entry.durationMin,
          entry.intensity,
          entry.notes ?? '',
        ]),
      }
    }
    case 'sleep': {
      const entries = (await db.sleepEntries.orderBy('date').toArray()).filter((entry) => inYear(entry.date, year))
      return {
        headers: ['Wake date', 'Bedtime', 'Wake time', 'Duration (minutes)', 'Duration (hours)', 'Quality (1-5)', 'Energy (1-5)', 'Interruptions', 'Notes'],
        rows: entries.map((entry) => [
          entry.date,
          format(new Date(entry.bedtime), 'yyyy-MM-dd HH:mm'),
          format(new Date(entry.wakeTime), 'yyyy-MM-dd HH:mm'),
          entry.durationMin,
          round(entry.durationMin / 60, 2),
          entry.quality,
          entry.energy,
          entry.interruptions,
          entry.notes ?? '',
        ]),
      }
    }
    case 'mood': {
      const entries = (await db.moodEntries.orderBy('date').toArray()).filter((entry) => inYear(entry.date, year))
      return {
        headers: ['Date', 'Mood', 'Happiness (1-5)', 'Stress (1-5)', 'Energy (1-5)', 'Emotions', 'Notes'],
        rows: entries.map((entry) => [
          entry.date,
          MOOD_MAP[entry.mood]?.label ?? entry.mood,
          entry.happiness,
          entry.stress,
          entry.energy,
          entry.emotions.join('; '),
          entry.notes ?? '',
        ]),
      }
    }
    case 'habits': {
      const [habits, logs] = await Promise.all([db.habits.toArray(), db.habitLogs.orderBy('date').toArray()])
      const habitMap = new Map(habits.map((habit) => [habit.id, habit]))
      const filtered = logs.filter((log) => inYear(log.date, year) && habitMap.has(log.habitId))
      return {
        headers: ['Date', 'Habit', 'Status', 'Frequency', 'Archived habit'],
        rows: filtered.map((log) => {
          const habit = habitMap.get(log.habitId)!
          return [log.date, habit.name, log.status === 'rest' ? 'Rest day' : 'Done', habit.frequency, habit.archived ? 'Yes' : 'No']
        }),
      }
    }
    case 'journal': {
      const entries = (await db.journalEntries.orderBy('date').toArray()).filter((entry) => inYear(entry.date, year))
      return {
        headers: ['Date', 'Title', 'Tags', 'Entry', 'Created at', 'Updated at'],
        rows: entries.map((entry) => [
          entry.date,
          entry.title,
          entry.tags.join('; '),
          entry.content,
          entry.createdAt,
          entry.updatedAt,
        ]),
      }
    }
    case 'observations': {
      const [categories, observations] = await Promise.all([
        db.observationCategories.toArray(),
        db.observations.orderBy('date').toArray(),
      ])
      const categoryMap = new Map(categories.map((category) => [category.id, category.name]))
      const filtered = observations.filter((entry) => inYear(entry.date, year))
      return {
        headers: ['Date', 'Category', 'Intensity (1-10)', 'Frequency', 'Description'],
        rows: filtered.map((entry) => [
          entry.date,
          categoryMap.get(entry.categoryId) ?? 'Uncategorised',
          entry.intensity,
          entry.frequency,
          entry.description,
        ]),
      }
    }
    case 'cycles': {
      const entries = (await db.cycles.orderBy('startDate').toArray()).filter((entry) => inYear(entry.startDate, year))
      const flowLabels = new Map(FLOW_LEVELS.map((level) => [level.value, level.label]))
      return {
        headers: ['First day', 'Last day', 'Flow', 'Spotting', 'Symptoms', 'Notes'],
        rows: entries.map((entry) => [
          entry.startDate,
          entry.endDate ?? '',
          flowLabels.get(entry.flow) ?? entry.flow,
          entry.spotting ? 'Yes' : 'No',
          entry.symptoms.join('; '),
          entry.notes ?? '',
        ]),
      }
    }
    case 'appointments': {
      const entries = (await db.appointments.orderBy('date').toArray()).filter((entry) => inYear(entry.date, year))
      return {
        headers: ['Date', 'Time', 'Title', 'Practitioner / clinic', 'Location / link', 'Questions', 'Notes', 'Observations'],
        rows: entries.map((entry) => [
          entry.date,
          entry.time ?? '',
          entry.title,
          entry.practitioner ?? '',
          entry.location ?? '',
          entry.questions,
          entry.notes,
          entry.observations,
        ]),
      }
    }
    case 'reflections': {
      const entries = (await db.reflections.orderBy('date').toArray()).filter((entry) => inYear(entry.date, year))
      return {
        headers: ['Date', 'Prompt', 'Reflection', 'Updated at'],
        rows: entries.map((entry) => [entry.date, entry.prompt, entry.content, entry.updatedAt]),
      }
    }
  }
}

/**
 * Builds and downloads a CSV for a tracker. Returns the number of exported rows
 * (excluding the header) so the UI can report what happened.
 */
export async function exportTrackerCsv(kind: CsvKind, year?: number): Promise<{ filename: string; count: number }> {
  const { headers, rows } = await buildRows(kind, year)
  const filename = fileStamp(kind, year)
  downloadCsvFile(filename, toCsv(headers, rows))
  return { filename, count: rows.length }
}

/** Preview helper used by the privacy screen to show how many rows a CSV would include. */
export async function countCsvRows(kind: CsvKind, year?: number): Promise<number> {
  const { rows } = await buildRows(kind, year)
  return rows.length
}
