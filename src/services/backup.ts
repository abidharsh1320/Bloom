import { z } from 'zod'
import { db } from '../database/db'
import { DEFAULT_OBSERVATION_CATEGORIES, SEED_FOODS } from '../database/seed'
import {
  DEFAULT_DASHBOARD_WIDGETS,
  DEFAULT_GOALS,
  DEFAULT_MODULES,
  DEFAULT_SETTINGS,
  type BackupPayload,
  type DashboardWidget,
  type Settings,
} from '../types/models'

/**
 * Version of the backup file format.
 * v1 — initial format (before daily reflections existed in schema v2 of the DB).
 * v2 — adds reflections collection and calendar preferences in settings.
 */
export const BACKUP_SCHEMA_VERSION = 2
export const APP_VERSION = '1.0.0'

type BackupData = BackupPayload['data']
type DataKey = keyof BackupData

const nowIso = () => new Date().toISOString()

/* --------------------------------- Schemas --------------------------------- */

const isoString = z.string().min(1)
const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected a yyyy-MM-dd date')
const timeString = z.string().min(1)
const hexColor = z.string().min(1)

const nutritionShape = {
  calories: z.number().finite().nonnegative(),
  protein: z.number().finite().nonnegative(),
  carbs: z.number().finite().nonnegative(),
  fat: z.number().finite().nonnegative(),
  fibre: z.number().finite().nonnegative(),
}

const mealTypeSchema = z.enum(['breakfast', 'mid-morning', 'lunch', 'evening', 'dinner', 'custom'])
const activityCategorySchema = z.enum([
  'walking',
  'running',
  'cycling',
  'yoga',
  'gym',
  'strength',
  'stretching',
  'meditation',
  'other',
])
const moodKeySchema = z.enum(['radiant', 'content', 'steady', 'tender', 'low', 'overwhelmed'])
const flowLevelSchema = z.enum(['none', 'spotting', 'light', 'medium', 'heavy'])
const habitFrequencySchema = z.enum(['daily', 'weekly', 'custom'])
const habitLogStatusSchema = z.enum(['done', 'rest'])
const observationFrequencySchema = z.enum(['once', 'intermittent', 'frequent', 'constant'])
const reminderTypeSchema = z.enum(['water', 'meal', 'activity', 'sleep', 'habit', 'personal'])
const moduleKeys = Object.keys(DEFAULT_MODULES) as (keyof Settings['modules'])[]
const widgetEnum = z.enum([
  'habits',
  'nutrition',
  'hydration',
  'activity',
  'sleep',
  'mood',
  'weekly',
  'insights',
  'journal',
  'observations',
])

const foodSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: z.string().default('Other'),
  ...nutritionShape,
  servingSize: z.number().finite().positive(),
  servingUnit: z.string().min(1),
  isCustom: z.boolean().default(false),
  isFavorite: z.boolean().default(false),
  notes: z.string().optional(),
  createdAt: isoString.default(nowIso),
})

const foodEntrySchema = z.object({
  id: z.string().min(1),
  date: dateKey,
  time: timeString.default('12:00'),
  mealType: mealTypeSchema,
  mealLabel: z.string().optional(),
  foodId: z.string().optional(),
  name: z.string().min(1),
  quantity: z.number().finite().nonnegative(),
  unit: z.string().default('serving'),
  ...nutritionShape,
  notes: z.string().optional(),
  createdAt: isoString.default(nowIso),
})

const mealTemplateItemSchema = z.object({
  name: z.string().min(1),
  quantity: z.number().finite().nonnegative(),
  unit: z.string().default('serving'),
  ...nutritionShape,
  foodId: z.string().optional(),
})

const mealTemplateSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  mealType: mealTypeSchema,
  items: z.array(mealTemplateItemSchema).default([]),
  createdAt: isoString.default(nowIso),
})

const activitySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  category: activityCategorySchema,
  date: dateKey,
  startTime: timeString.default('12:00'),
  durationMin: z.number().finite().nonnegative(),
  intensity: z.enum(['gentle', 'moderate', 'energetic']).default('moderate'),
  notes: z.string().optional(),
  createdAt: isoString.default(nowIso),
})

const waterEntrySchema = z.object({
  id: z.string().min(1),
  date: dateKey,
  time: timeString.default('12:00'),
  amountMl: z.number().finite().positive(),
  createdAt: isoString.default(nowIso),
})

const sleepEntrySchema = z.object({
  id: z.string().min(1),
  date: dateKey,
  bedtime: isoString,
  wakeTime: isoString,
  durationMin: z.number().finite().nonnegative(),
  quality: z.number().min(1).max(5),
  interruptions: z.number().int().nonnegative().default(0),
  energy: z.number().min(1).max(5).default(3),
  notes: z.string().optional(),
  createdAt: isoString.default(nowIso),
})

const moodEntrySchema = z.object({
  id: z.string().min(1),
  date: dateKey,
  mood: moodKeySchema,
  happiness: z.number().min(1).max(5),
  stress: z.number().min(1).max(5),
  energy: z.number().min(1).max(5),
  emotions: z.array(z.string()).default([]),
  notes: z.string().optional(),
  createdAt: isoString.default(nowIso),
})

const journalEntrySchema = z.object({
  id: z.string().min(1),
  date: dateKey,
  title: z.string().default(''),
  content: z.string().default(''),
  tags: z.array(z.string()).default([]),
  createdAt: isoString.default(nowIso),
  updatedAt: isoString.default(nowIso),
})

const habitSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  emoji: z.string().default('🌿'),
  color: hexColor.default('#9671c2'),
  frequency: habitFrequencySchema.default('daily'),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).default([1, 2, 3, 4, 5]),
  targetPerWeek: z.number().int().min(1).max(7).optional(),
  reminderTime: z.string().optional(),
  archived: z.boolean().default(false),
  createdAt: isoString.default(nowIso),
})

const habitLogSchema = z.object({
  id: z.string().min(1),
  habitId: z.string().min(1),
  date: dateKey,
  status: habitLogStatusSchema.default('done'),
  createdAt: isoString.default(nowIso),
})

const observationCategorySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  color: hexColor.default('#9671c2'),
  isCustom: z.boolean().default(true),
  createdAt: isoString.default(nowIso),
})

const observationSchema = z.object({
  id: z.string().min(1),
  categoryId: z.string().min(1),
  date: dateKey,
  intensity: z.number().int().min(1).max(10),
  frequency: observationFrequencySchema.default('intermittent'),
  description: z.string().default(''),
  createdAt: isoString.default(nowIso),
})

const cycleSchema = z.object({
  id: z.string().min(1),
  startDate: dateKey,
  endDate: dateKey.optional(),
  flow: flowLevelSchema.default('medium'),
  spotting: z.boolean().default(false),
  symptoms: z.array(z.string()).default([]),
  notes: z.string().optional(),
  createdAt: isoString.default(nowIso),
})

const appointmentSchema = z.object({
  id: z.string().min(1),
  date: dateKey,
  time: z.string().optional(),
  title: z.string().min(1),
  practitioner: z.string().optional(),
  location: z.string().optional(),
  questions: z.string().default(''),
  notes: z.string().default(''),
  observations: z.string().default(''),
  createdAt: isoString.default(nowIso),
})

const reflectionSchema = z.object({
  id: z.string().min(1),
  date: dateKey,
  prompt: z.string().default(''),
  content: z.string().default(''),
  createdAt: isoString.default(nowIso),
  updatedAt: isoString.default(nowIso),
})

const reminderSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  time: z.string().regex(/^\d{2}:\d{2}$/, 'Expected HH:mm time'),
  type: reminderTypeSchema.default('personal'),
  enabled: z.boolean().default(true),
  days: z.array(z.number().int().min(0).max(6)).default([0, 1, 2, 3, 4, 5, 6]),
})

const settingsSchema = z
  .object({
    displayName: z.string().default(''),
    onboarded: z.boolean().default(true),
    theme: z.enum(['light', 'dark', 'system']).default('system'),
    units: z.enum(['metric', 'imperial']).default('metric'),
    weekStartsOn: z.union([z.literal(0), z.literal(1)]).default(1),
    modules: z.record(z.string(), z.boolean()).optional(),
    dashboardWidgets: z.array(z.string()).optional(),
    goals: z
      .object({
        waterMl: z.number().finite().nonnegative().optional(),
        proteinG: z.number().finite().nonnegative().optional(),
        fibreG: z.number().finite().nonnegative().optional(),
        activityMin: z.number().finite().nonnegative().optional(),
        sleepHours: z.number().finite().nonnegative().optional(),
        habitsPerDay: z.number().finite().nonnegative().optional(),
      })
      .partial()
      .optional(),
    glassSizeMl: z.number().finite().positive().optional(),
    bottleSizeMl: z.number().finite().positive().optional(),
    calendarPreferences: z
      .object({
        showEstimates: z.boolean().optional(),
        typicalCycleLength: z.number().finite().min(15).max(60).optional(),
        typicalPeriodLength: z.number().finite().min(1).max(10).optional(),
        reminderEnabled: z.boolean().optional(),
      })
      .partial()
      .optional(),
    reminders: z.array(reminderSchema).optional(),
    notificationsEnabled: z.boolean().optional(),
    insightsEnabled: z.boolean().optional(),
    sensitiveHidden: z.boolean().optional(),
    lastBackupAt: z.string().optional(),
    foodDbVersion: z.number().optional(),
    createdAt: z.string().optional(),
    updatedAt: z.string().optional(),
  })
  .partial()

const dataSchema = z
  .object({
    foods: z.array(foodSchema).optional(),
    foodEntries: z.array(foodEntrySchema).optional(),
    mealTemplates: z.array(mealTemplateSchema).optional(),
    activities: z.array(activitySchema).optional(),
    waterEntries: z.array(waterEntrySchema).optional(),
    sleepEntries: z.array(sleepEntrySchema).optional(),
    moodEntries: z.array(moodEntrySchema).optional(),
    journalEntries: z.array(journalEntrySchema).optional(),
    habits: z.array(habitSchema).optional(),
    habitLogs: z.array(habitLogSchema).optional(),
    observationCategories: z.array(observationCategorySchema).optional(),
    observations: z.array(observationSchema).optional(),
    cycles: z.array(cycleSchema).optional(),
    appointments: z.array(appointmentSchema).optional(),
    reflections: z.array(reflectionSchema).optional(),
  })
  .partial()

const backupFileSchema = z.object({
  app: z.literal('bloom'),
  schemaVersion: z.number().int().min(1),
  exportedAt: z.string().min(1),
  appVersion: z.string().optional(),
  settings: settingsSchema.optional(),
  data: dataSchema.optional(),
})

/* ------------------------------- Normalization ------------------------------ */

function normalizeSettings(input: settingsSchemaInput | undefined): Settings {
  const s = input ?? {}
  const modules = { ...DEFAULT_MODULES }
  if (s.modules) {
    for (const key of moduleKeys) {
      const value = s.modules[key]
      if (typeof value === 'boolean') modules[key] = value
    }
  }
  const widgets = Array.isArray(s.dashboardWidgets)
    ? (s.dashboardWidgets.filter((widget): widget is DashboardWidget =>
        (widgetEnum.options as string[]).includes(widget),
      ) as DashboardWidget[])
    : [...DEFAULT_DASHBOARD_WIDGETS]

  return {
    id: 'app',
    displayName: s.displayName ?? '',
    onboarded: s.onboarded ?? true,
    theme: s.theme ?? 'system',
    units: s.units ?? 'metric',
    weekStartsOn: s.weekStartsOn ?? 1,
    modules,
    dashboardWidgets: [...new Set(widgets)],
    goals: { ...DEFAULT_GOALS, ...(s.goals ?? {}) },
    glassSizeMl: s.glassSizeMl ?? DEFAULT_SETTINGS.glassSizeMl,
    bottleSizeMl: s.bottleSizeMl ?? DEFAULT_SETTINGS.bottleSizeMl,
    calendarPreferences: {
      ...DEFAULT_SETTINGS.calendarPreferences,
      ...(s.calendarPreferences ?? {}),
    },
    reminders: s.reminders ?? [],
    notificationsEnabled: s.notificationsEnabled ?? false,
    insightsEnabled: s.insightsEnabled ?? true,
    sensitiveHidden: s.sensitiveHidden ?? false,
    lastBackupAt: s.lastBackupAt,
    foodDbVersion: 1,
    createdAt: s.createdAt ?? nowIso(),
    updatedAt: nowIso(),
  }
}

type settingsSchemaInput = z.infer<typeof settingsSchema>

const DATA_KEYS: DataKey[] = [
  'foods',
  'foodEntries',
  'mealTemplates',
  'activities',
  'waterEntries',
  'sleepEntries',
  'moodEntries',
  'journalEntries',
  'habits',
  'habitLogs',
  'observationCategories',
  'observations',
  'cycles',
  'appointments',
  'reflections',
]

function normalizeData(input: z.infer<typeof dataSchema> | undefined): BackupData {
  const source = input ?? {}
  return {
    foods: source.foods ?? [],
    foodEntries: source.foodEntries ?? [],
    mealTemplates: source.mealTemplates ?? [],
    activities: source.activities ?? [],
    waterEntries: source.waterEntries ?? [],
    sleepEntries: source.sleepEntries ?? [],
    moodEntries: source.moodEntries ?? [],
    journalEntries: source.journalEntries ?? [],
    habits: source.habits ?? [],
    habitLogs: source.habitLogs ?? [],
    observationCategories: source.observationCategories ?? [],
    observations: source.observations ?? [],
    cycles: source.cycles ?? [],
    appointments: source.appointments ?? [],
    reflections: source.reflections ?? [],
  }
}

/* ---------------------------------- Export ---------------------------------- */

export async function buildBackupPayload(): Promise<BackupPayload> {
  const [
    settings,
    foods,
    foodEntries,
    mealTemplates,
    activities,
    waterEntries,
    sleepEntries,
    moodEntries,
    journalEntries,
    habits,
    habitLogs,
    observationCategories,
    observations,
    cycles,
    appointments,
    reflections,
  ] = await Promise.all([
    db.settings.get('app'),
    db.foods.toArray(),
    db.foodEntries.toArray(),
    db.mealTemplates.toArray(),
    db.activities.toArray(),
    db.waterEntries.toArray(),
    db.sleepEntries.toArray(),
    db.moodEntries.toArray(),
    db.journalEntries.toArray(),
    db.habits.toArray(),
    db.habitLogs.toArray(),
    db.observationCategories.toArray(),
    db.observations.toArray(),
    db.cycles.toArray(),
    db.appointments.toArray(),
    db.reflections.toArray(),
  ])

  const resolvedSettings: Settings = settings
    ? { ...DEFAULT_SETTINGS, ...settings }
    : { ...DEFAULT_SETTINGS, onboarded: true }

  return {
    app: 'bloom',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: nowIso(),
    settings: resolvedSettings,
    data: {
      foods,
      foodEntries,
      mealTemplates,
      activities,
      waterEntries,
      sleepEntries,
      moodEntries,
      journalEntries,
      habits,
      habitLogs,
      observationCategories,
      observations,
      cycles,
      appointments,
      reflections,
    },
  }
}

/* ------------------------------ Parse & migrate ----------------------------- */

export interface BackupPreview {
  payload: BackupPayload
  originalSchemaVersion: number
  migrated: boolean
  counts: Record<DataKey, number>
  totalRecords: number
  warnings: string[]
}

export const DATA_COLLECTION_LABELS: Record<DataKey, string> = {
  foods: 'Foods',
  foodEntries: 'Meal entries',
  mealTemplates: 'Meal templates',
  activities: 'Movement sessions',
  waterEntries: 'Water entries',
  sleepEntries: 'Sleep records',
  moodEntries: 'Mood check-ins',
  journalEntries: 'Journal entries',
  habits: 'Habits',
  habitLogs: 'Habit check-ins',
  observationCategories: 'Observation categories',
  observations: 'Observations',
  cycles: 'Calendar entries',
  appointments: 'Appointments',
  reflections: 'Daily reflections',
}

/**
 * Parse, validate and (if needed) migrate raw JSON text into a safe backup payload.
 * Throws an Error with a user-friendly message when the file cannot be used.
 */
export function parseBackupText(text: string): BackupPreview {
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error('This file is not valid JSON. Please choose a Bloom backup file (.json) that you downloaded earlier.')
  }

  const parsed = backupFileSchema.safeParse(json)
  if (!parsed.success) {
    const details = parsed.error.issues
      .slice(0, 3)
      .map((issue) => `${issue.path.join('.') || 'file'}: ${issue.message}`)
      .join(' · ')
    throw new Error(`This does not look like a valid Bloom backup. ${details ? `(${details})` : ''}`)
  }

  const file = parsed.data
  if (file.schemaVersion > BACKUP_SCHEMA_VERSION) {
    throw new Error(
      `This backup was created by a newer version of Bloom (backup format v${file.schemaVersion}). Update Bloom and try again — this version can read up to v${BACKUP_SCHEMA_VERSION}.`,
    )
  }

  const warnings: string[] = []
  const data = normalizeData(file.data)
  const original = file.schemaVersion

  // v1 → v2 migration: the reflections collection was introduced in backup format v2.
  if (original < 2) {
    data.reflections = data.reflections ?? []
    warnings.push('This backup used an older format (v1). It was upgraded to v2 automatically; daily reflections were added as an empty collection if they were missing.')
  }

  if (!file.settings) {
    warnings.push('This backup did not include preferences, so Bloom’s default settings were used for the saved preferences.')
  }

  const settings = normalizeSettings(file.settings)

  if (data.observationCategories.length === 0) {
    data.observationCategories = DEFAULT_OBSERVATION_CATEGORIES.map((category) => ({ ...category }))
  }

  // Referential sanity checks (non-blocking).
  const habitIds = new Set(data.habits.map((habit) => habit.id))
  const orphanLogs = data.habitLogs.filter((log) => !habitIds.has(log.habitId)).length
  if (orphanLogs > 0) {
    warnings.push(`${orphanLogs} habit check-in ${orphanLogs === 1 ? 'was' : 'were'} linked to habits that are not in this backup. They will be ignored when restoring.`)
    data.habitLogs = data.habitLogs.filter((log) => habitIds.has(log.habitId))
  }
  const categoryIds = new Set(data.observationCategories.map((category) => category.id))
  const orphanObservations = data.observations.filter((entry) => !categoryIds.has(entry.categoryId)).length
  if (orphanObservations > 0) {
    warnings.push(`${orphanObservations} observation ${orphanObservations === 1 ? 'entry references' : 'entries reference'} a category that is not in this backup and will be skipped when restoring.`)
    data.observations = data.observations.filter((entry) => categoryIds.has(entry.categoryId))
  }

  const counts = Object.fromEntries(
    DATA_KEYS.map((key) => [key, data[key].length]),
  ) as Record<DataKey, number>
  const totalRecords = Object.values(counts).reduce((sum, count) => sum + count, 0)

  const payload: BackupPayload = {
    app: 'bloom',
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: file.exportedAt,
    settings,
    data,
  }

  return {
    payload,
    originalSchemaVersion: original,
    migrated: original < BACKUP_SCHEMA_VERSION,
    counts,
    totalRecords,
    warnings,
  }
}

/* ---------------------------------- Restore --------------------------------- */

type AnyRecord = { id: string } & Record<string, unknown>

interface CollectionConfig {
  key: DataKey
  signature: (record: AnyRecord) => string
}

const text = (value: unknown): string => (typeof value === 'string' ? value.trim().toLowerCase() : '')

const COLLECTIONS: CollectionConfig[] = [
  { key: 'foods', signature: (r) => `${text(r.name)}|${text(r.category)}|${r.servingSize}|${text(r.servingUnit)}|${r.isCustom ? '1' : '0'}` },
  { key: 'foodEntries', signature: (r) => `${r.date}|${r.time}|${r.mealType}|${text(r.name)}|${r.quantity}|${text(r.unit)}` },
  { key: 'mealTemplates', signature: (r) => `${text(r.name)}|${r.mealType}` },
  { key: 'activities', signature: (r) => `${r.date}|${r.startTime}|${text(r.name)}|${r.durationMin}` },
  { key: 'waterEntries', signature: (r) => `${r.date}|${r.time}|${r.amountMl}` },
  { key: 'sleepEntries', signature: (r) => `${r.date}` },
  { key: 'moodEntries', signature: (r) => `${r.date}` },
  { key: 'journalEntries', signature: (r) => `${r.date}|${text(r.title)}|${text(r.content)}` },
  { key: 'habits', signature: (r) => `${text(r.name)}` },
  { key: 'habitLogs', signature: (r) => `${r.habitId}|${r.date}` },
  { key: 'observationCategories', signature: (r) => `${text(r.name)}` },
  { key: 'observations', signature: (r) => `${r.categoryId}|${r.date}|${r.intensity}|${text(r.description)}|${r.frequency}` },
  { key: 'cycles', signature: (r) => `${r.startDate}` },
  { key: 'appointments', signature: (r) => `${r.date}|${r.time ?? ''}|${text(r.title)}` },
  { key: 'reflections', signature: (r) => `${r.date}` },
]

export type RestoreMode = 'merge' | 'replace'

export interface RestoreResult {
  mode: RestoreMode
  added: Record<DataKey, number>
  skipped: Record<DataKey, number>
  totalAdded: number
  totalSkipped: number
}

/**
 * Duplicate-aware merge:
 * - Records with the same id or the same natural key as an existing record are skipped.
 * - Skipped habits/categories are mapped by name so that imported check-ins and
 *   observations attach to the existing habit/category instead of becoming orphans.
 * - Your current preferences are kept in merge mode.
 */
export async function restoreBackup(preview: BackupPreview, mode: RestoreMode): Promise<RestoreResult> {
  const incoming = preview.payload.data
  const added = Object.fromEntries(DATA_KEYS.map((key) => [key, 0])) as Record<DataKey, number>
  const skipped = Object.fromEntries(DATA_KEYS.map((key) => [key, 0])) as Record<DataKey, number>

  const tables = [...COLLECTIONS.map((collection) => db.table(collection.key)), db.settings]

  const run = async () => {
    if (mode === 'replace') {
      for (const collection of COLLECTIONS) {
        const table = db.table(collection.key)
        await table.clear()
        const records = incoming[collection.key] as unknown as AnyRecord[]
        if (records.length > 0) {
          await table.bulkPut(records as never[])
          added[collection.key] = records.length
        }
      }
      await db.settings.put(preview.payload.settings)
      return
    }

    // Merge mode — existing records are kept, only new unique records are added.
    const idRemap: Partial<Record<DataKey, Map<string, string>>> = {
      habits: new Map(),
      observationCategories: new Map(),
    }

    for (const collection of COLLECTIONS) {
      const table = db.table(collection.key)
      const existing = (await table.toArray()) as AnyRecord[]
      const ids = new Set(existing.map((record) => record.id))
      const signatureToId = new Map<string, string>()
      for (const record of existing) {
        signatureToId.set(collection.signature(record), record.id)
      }

      const toAdd: AnyRecord[] = []
      for (const raw of incoming[collection.key] as unknown as AnyRecord[]) {
        const record: AnyRecord = { ...raw }

        // Re-point references after remapping.
        if (collection.key === 'habitLogs' && typeof record.habitId === 'string') {
          const mapped = idRemap.habits?.get(record.habitId)
          if (mapped) record.habitId = mapped
        }
        if (collection.key === 'observations' && typeof record.categoryId === 'string') {
          const mapped = idRemap.observationCategories?.get(record.categoryId)
          if (mapped) record.categoryId = mapped
        }

        const signature = collection.signature(record)
        const existingIdWithSignature = signatureToId.get(signature)
        const remap = idRemap[collection.key]

        if (ids.has(record.id)) {
          remap?.set(String(raw.id), record.id)
          skipped[collection.key] += 1
          continue
        }
        if (existingIdWithSignature) {
          remap?.set(String(raw.id), existingIdWithSignature)
          skipped[collection.key] += 1
          continue
        }

        ids.add(record.id)
        signatureToId.set(signature, record.id)
        toAdd.push(record)
      }

      if (toAdd.length > 0) {
        await table.bulkAdd(toAdd as never[])
        added[collection.key] = toAdd.length
      }
    }
    // Merge keeps existing preferences; nothing to write to settings.
  }

  await db.transaction('rw', tables, run)
  await ensureEssentials()

  const totalAdded = Object.values(added).reduce((sum, count) => sum + count, 0)
  const totalSkipped = Object.values(skipped).reduce((sum, count) => sum + count, 0)
  return { mode, added, skipped, totalAdded, totalSkipped }
}

/**
 * Guarantees the app always has settings, a food library and at least one
 * observation category after destructive operations or restores.
 */
export async function ensureEssentials(): Promise<void> {
  const settings = await db.settings.get('app')
  if (!settings) {
    await db.settings.put({
      ...DEFAULT_SETTINGS,
      onboarded: true,
      createdAt: nowIso(),
      updatedAt: nowIso(),
    })
  }
  if ((await db.foods.count()) === 0) {
    await db.foods.bulkPut(SEED_FOODS)
  }
  if ((await db.observationCategories.count()) === 0) {
    await db.observationCategories.bulkPut(DEFAULT_OBSERVATION_CATEGORIES)
  }
}
