import Dexie, { type Table } from 'dexie'
import {
  DEFAULT_OBSERVATION_CATEGORIES,
  SEED_FOODS,
} from './seed'
import {
  DEFAULT_SETTINGS,
  type Activity,
  type Appointment,
  type Cycle,
  type Food,
  type FoodEntry,
  type Habit,
  type HabitLog,
  type JournalEntry,
  type MealTemplate,
  type MoodEntry,
  type Observation,
  type ObservationCategory,
  type Reflection,
  type Settings,
  type SleepEntry,
  type WaterEntry,
} from '../types/models'

export class BloomDB extends Dexie {
  settings!: Table<Settings, string>
  foods!: Table<Food, string>
  foodEntries!: Table<FoodEntry, string>
  mealTemplates!: Table<MealTemplate, string>
  activities!: Table<Activity, string>
  waterEntries!: Table<WaterEntry, string>
  sleepEntries!: Table<SleepEntry, string>
  moodEntries!: Table<MoodEntry, string>
  journalEntries!: Table<JournalEntry, string>
  habits!: Table<Habit, string>
  habitLogs!: Table<HabitLog, string>
  observationCategories!: Table<ObservationCategory, string>
  observations!: Table<Observation, string>
  cycles!: Table<Cycle, string>
  appointments!: Table<Appointment, string>
  reflections!: Table<Reflection, string>

  constructor() {
    super('bloom-wellness')

    this.version(1).stores({
      settings: 'id',
      foods: 'id, name, category, isCustom, isFavorite',
      foodEntries: 'id, date, mealType, createdAt',
      mealTemplates: 'id, name',
      activities: 'id, date, category',
      waterEntries: 'id, date',
      sleepEntries: 'id, date',
      moodEntries: 'id, date',
      journalEntries: 'id, date, updatedAt',
      habits: 'id, archived',
      habitLogs: 'id, habitId, date, [habitId+date]',
      observationCategories: 'id',
      observations: 'id, date, categoryId',
      cycles: 'id, startDate',
      appointments: 'id, date',
    })

    // Schema v2 adds daily reflections. Existing records are preserved.
    this.version(2)
      .stores({
        reflections: 'id, date',
      })
      .upgrade(async (tx) => {
        // No transformation required; this is an additive migration.
        await tx.table('settings').toCollection().modify((settings: Settings) => {
          settings.updatedAt = new Date().toISOString()
        })
      })
  }
}

export const db = new BloomDB()

let initializing: Promise<void> | null = null

export async function initializeDatabase(): Promise<void> {
  if (initializing) return initializing
  initializing = (async () => {
    await db.open()

    let settings = await db.settings.get('app')
    if (!settings) {
      settings = {
        ...DEFAULT_SETTINGS,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      }
      await db.settings.put(settings)
    }

    const foodCount = await db.foods.count()
    if (foodCount === 0) {
      await db.foods.bulkPut(SEED_FOODS)
    }

    const categoryCount = await db.observationCategories.count()
    if (categoryCount === 0) {
      await db.observationCategories.bulkPut(DEFAULT_OBSERVATION_CATEGORIES)
    }

    if (settings.foodDbVersion < 1) {
      await db.settings.update('app', {
        foodDbVersion: 1,
        updatedAt: new Date().toISOString(),
      })
    }
  })()

  try {
    await initializing
  } finally {
    // Allow the app to re-initialise after a deliberate reset (e.g. deleting all data).
    initializing = null
  }
}
