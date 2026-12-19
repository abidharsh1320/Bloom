import { db } from './db'
import type {
  Activity,
  Appointment,
  Cycle,
  DateKey,
  Food,
  FoodEntry,
  Habit,
  HabitLog,
  JournalEntry,
  MealTemplate,
  MealType,
  MoodEntry,
  Observation,
  ObservationCategory,
  Reflection,
  Settings,
  SleepEntry,
  WaterEntry,
} from '../types/models'

export const createId = (): string => {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
    return crypto.randomUUID()
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`
}

const now = () => new Date().toISOString()

/* ---------------------------------- Settings --------------------------------- */

export const getSettings = () => db.settings.get('app')

export const updateSettings = async (patch: Partial<Settings>) => {
  await db.settings.update('app', { ...patch, updatedAt: now() })
}

export const replaceSettings = async (settings: Settings) => {
  await db.settings.put(settings)
}

/* ----------------------------------- Foods ----------------------------------- */

export const getAllFoods = () => db.foods.orderBy('name').toArray()

export const getCustomFoods = () => db.foods.filter((food) => food.isCustom).toArray()

export const getFavoriteFoods = () => db.foods.filter((food) => food.isFavorite).toArray()

export async function searchFoods(query: string, limit = 40): Promise<Food[]> {
  const normalized = query.trim().toLowerCase()
  if (!normalized) return db.foods.orderBy('name').limit(limit).toArray()
  const all = await db.foods.orderBy('name').toArray()
  return all
    .filter(
      (food) =>
        food.name.toLowerCase().includes(normalized) ||
        food.category.toLowerCase().includes(normalized),
    )
    .slice(0, limit)
}

export const addFood = async (food: Omit<Food, 'id' | 'createdAt'>): Promise<Food> => {
  const record: Food = { ...food, id: createId(), createdAt: now() }
  await db.foods.add(record)
  return record
}

export const updateFood = (id: string, patch: Partial<Food>) => db.foods.update(id, patch)

export const deleteFood = (id: string) => db.foods.delete(id)

export const toggleFavoriteFood = async (id: string) => {
  const food = await db.foods.get(id)
  if (!food) return
  await db.foods.update(id, { isFavorite: !food.isFavorite })
}

/* -------------------------------- Food entries ------------------------------- */

export const getFoodEntriesByDate = (date: DateKey) =>
  db.foodEntries.where('date').equals(date).sortBy('time')

export const getFoodEntriesInRange = (start: DateKey, end: DateKey) =>
  db.foodEntries.where('date').between(start, end, true, true).sortBy('date')

export const addFoodEntry = async (entry: Omit<FoodEntry, 'id' | 'createdAt'>) => {
  const record: FoodEntry = { ...entry, id: createId(), createdAt: now() }
  await db.foodEntries.add(record)
  return record
}

export const updateFoodEntry = (id: string, patch: Partial<FoodEntry>) =>
  db.foodEntries.update(id, patch)

export const deleteFoodEntry = (id: string) => db.foodEntries.delete(id)

export const addFoodEntries = async (entries: Omit<FoodEntry, 'id' | 'createdAt'>[]) => {
  const records = entries.map((entry) => ({ ...entry, id: createId(), createdAt: now() }))
  await db.foodEntries.bulkAdd(records)
  return records
}

export interface RecentMeal {
  key: string
  date: DateKey
  mealType: MealType
  mealLabel?: string
  entries: FoodEntry[]
  calories: number
}

export async function getRecentMeals(daysBack: number, excludeDate?: DateKey): Promise<RecentMeal[]> {
  const start = new Date()
  start.setDate(start.getDate() - daysBack)
  const startKey = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, '0')}-${String(start.getDate()).padStart(2, '0')}`
  const entries = await db.foodEntries.where('date').between(startKey, excludeDate ?? '9999-12-31', true, false).toArray()
  const grouped = new Map<string, FoodEntry[]>()
  for (const entry of entries) {
    const key = `${entry.date}|${entry.mealType}|${entry.mealLabel ?? ''}`
    const list = grouped.get(key) ?? []
    list.push(entry)
    grouped.set(key, list)
  }
  return [...grouped.entries()]
    .map(([key, list]) => {
      const sorted = [...list].sort((a, b) => a.time.localeCompare(b.time))
      return {
        key,
        date: sorted[0].date,
        mealType: sorted[0].mealType,
        mealLabel: sorted[0].mealLabel,
        entries: sorted,
        calories: sorted.reduce((sum, entry) => sum + entry.calories, 0),
      }
    })
    .sort((a, b) => b.date.localeCompare(a.date) || (b.entries[0]?.time ?? '').localeCompare(a.entries[0]?.time ?? ''))
    .slice(0, 15)
}

/* ------------------------------- Meal templates ------------------------------ */

export const getMealTemplates = () => db.mealTemplates.orderBy('name').toArray()

export const addMealTemplate = async (template: Omit<MealTemplate, 'id' | 'createdAt'>) => {
  const record: MealTemplate = { ...template, id: createId(), createdAt: now() }
  await db.mealTemplates.add(record)
  return record
}

export const deleteMealTemplate = (id: string) => db.mealTemplates.delete(id)

/* --------------------------------- Activities -------------------------------- */

export const getActivitiesByDate = (date: DateKey) =>
  db.activities.where('date').equals(date).sortBy('startTime')

export const getActivitiesInRange = (start: DateKey, end: DateKey) =>
  db.activities.where('date').between(start, end, true, true).sortBy('date')

export const addActivity = async (activity: Omit<Activity, 'id' | 'createdAt'>) => {
  const record: Activity = { ...activity, id: createId(), createdAt: now() }
  await db.activities.add(record)
  return record
}

export const updateActivity = (id: string, patch: Partial<Activity>) =>
  db.activities.update(id, patch)

export const deleteActivity = (id: string) => db.activities.delete(id)

/* ----------------------------------- Water ----------------------------------- */

export const getWaterByDate = (date: DateKey) =>
  db.waterEntries.where('date').equals(date).sortBy('time')

export const getWaterInRange = (start: DateKey, end: DateKey) =>
  db.waterEntries.where('date').between(start, end, true, true).sortBy('date')

export const addWater = async (entry: Omit<WaterEntry, 'id' | 'createdAt'>) => {
  const record: WaterEntry = { ...entry, id: createId(), createdAt: now() }
  await db.waterEntries.add(record)
  return record
}

export const updateWater = (id: string, patch: Partial<WaterEntry>) =>
  db.waterEntries.update(id, patch)

export const deleteWater = (id: string) => db.waterEntries.delete(id)

/* ----------------------------------- Sleep ----------------------------------- */

export const getSleepByDate = (date: DateKey) => db.sleepEntries.where('date').equals(date).first()

export const getSleepInRange = (start: DateKey, end: DateKey) =>
  db.sleepEntries.where('date').between(start, end, true, true).sortBy('date')

export const addSleep = async (entry: Omit<SleepEntry, 'id' | 'createdAt'>) => {
  const record: SleepEntry = { ...entry, id: createId(), createdAt: now() }
  await db.sleepEntries.add(record)
  return record
}

export const updateSleep = (id: string, patch: Partial<SleepEntry>) =>
  db.sleepEntries.update(id, patch)

export const deleteSleep = (id: string) => db.sleepEntries.delete(id)

export const upsertSleepForDate = async (date: DateKey, entry: Omit<SleepEntry, 'id' | 'createdAt' | 'date'>) => {
  const existing = await getSleepByDate(date)
  if (existing) {
    await updateSleep(existing.id, { ...entry, date })
    return existing.id
  }
  const created = await addSleep({ ...entry, date })
  return created.id
}

/* ----------------------------------- Mood ------------------------------------ */

export const getMoodByDate = (date: DateKey) => db.moodEntries.where('date').equals(date).first()

export const getMoodsInRange = (start: DateKey, end: DateKey) =>
  db.moodEntries.where('date').between(start, end, true, true).sortBy('date')

export const addMood = async (entry: Omit<MoodEntry, 'id' | 'createdAt'>) => {
  const record: MoodEntry = { ...entry, id: createId(), createdAt: now() }
  await db.moodEntries.add(record)
  return record
}

export const updateMood = (id: string, patch: Partial<MoodEntry>) =>
  db.moodEntries.update(id, patch)

export const deleteMood = (id: string) => db.moodEntries.delete(id)

export const upsertMoodForDate = async (date: DateKey, entry: Omit<MoodEntry, 'id' | 'createdAt' | 'date'>) => {
  const existing = await getMoodByDate(date)
  if (existing) {
    await updateMood(existing.id, { ...entry, date })
    return existing.id
  }
  const created = await addMood({ ...entry, date })
  return created.id
}

/* ---------------------------------- Journal ---------------------------------- */

export const getJournalEntries = () => db.journalEntries.orderBy('date').reverse().toArray()

export const getJournalEntry = (id: string) => db.journalEntries.get(id)

export const addJournalEntry = async (entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'>) => {
  const timestamp = now()
  const record: JournalEntry = {
    ...entry,
    id: createId(),
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  await db.journalEntries.add(record)
  return record
}

export const updateJournalEntry = (id: string, patch: Partial<JournalEntry>) =>
  db.journalEntries.update(id, { ...patch, updatedAt: now() })

export const deleteJournalEntry = (id: string) => db.journalEntries.delete(id)

/* ----------------------------------- Habits ---------------------------------- */

export const getHabits = () => db.habits.filter((habit) => !habit.archived).toArray()

export const getAllHabits = () => db.habits.toArray()

export const addHabit = async (habit: Omit<Habit, 'id' | 'createdAt' | 'archived'>) => {
  const record: Habit = {
    ...habit,
    id: createId(),
    archived: false,
    createdAt: now(),
  }
  await db.habits.add(record)
  return record
}

export const updateHabit = (id: string, patch: Partial<Habit>) => db.habits.update(id, patch)

export const deleteHabit = async (id: string) => {
  await db.transaction('rw', db.habits, db.habitLogs, async () => {
    await db.habitLogs.where('habitId').equals(id).delete()
    await db.habits.delete(id)
  })
}

export const getHabitLogsForDate = (date: DateKey) =>
  db.habitLogs.where('date').equals(date).toArray()

export const getHabitLogsInRange = (start: DateKey, end: DateKey) =>
  db.habitLogs.where('date').between(start, end, true, true).toArray()

export const getHabitLogsForHabit = (habitId: string) =>
  db.habitLogs.where('habitId').equals(habitId).toArray()

export const toggleHabitLog = async (habitId: string, date: DateKey) => {
  const existing = await db.habitLogs.where({ habitId, date }).first()
  if (existing) {
    await db.habitLogs.delete(existing.id)
    return null
  }
  const log: HabitLog = {
    id: createId(),
    habitId,
    date,
    status: 'done',
    createdAt: now(),
  }
  await db.habitLogs.add(log)
  return log
}

export const setHabitLogStatus = async (
  habitId: string,
  date: DateKey,
  status: 'done' | 'rest' | null,
) => {
  const existing = await db.habitLogs.where({ habitId, date }).first()
  if (status === null) {
    if (existing) await db.habitLogs.delete(existing.id)
    return
  }
  if (existing) {
    await db.habitLogs.update(existing.id, { status })
    return
  }
  await db.habitLogs.add({
    id: createId(),
    habitId,
    date,
    status,
    createdAt: now(),
  })
}

/* ------------------------------- Observations -------------------------------- */

export const getObservationCategories = async () => {
  const categories = await db.observationCategories.toArray()
  return categories.sort((a, b) => a.name.localeCompare(b.name))
}

export const addObservationCategory = async (category: Omit<ObservationCategory, 'id' | 'createdAt'>) => {
  const record: ObservationCategory = { ...category, id: createId(), createdAt: now() }
  await db.observationCategories.add(record)
  return record
}

export const updateObservationCategory = (id: string, patch: Partial<ObservationCategory>) =>
  db.observationCategories.update(id, patch)

export const deleteObservationCategory = async (id: string) => {
  await db.transaction('rw', db.observationCategories, db.observations, async () => {
    await db.observations.where('categoryId').equals(id).delete()
    await db.observationCategories.delete(id)
  })
}

export const getObservationsInRange = (start: DateKey, end: DateKey) =>
  db.observations.where('date').between(start, end, true, true).sortBy('date')

export const getObservationsByDate = (date: DateKey) =>
  db.observations.where('date').equals(date).toArray()

export const addObservation = async (observation: Omit<Observation, 'id' | 'createdAt'>) => {
  const record: Observation = { ...observation, id: createId(), createdAt: now() }
  await db.observations.add(record)
  return record
}

export const updateObservation = (id: string, patch: Partial<Observation>) =>
  db.observations.update(id, patch)

export const deleteObservation = (id: string) => db.observations.delete(id)

/* ----------------------------------- Cycles ---------------------------------- */

export const getCycles = () => db.cycles.orderBy('startDate').reverse().toArray()

export const getCyclesInRange = (start: DateKey, end: DateKey) =>
  db.cycles.where('startDate').between(start, end, true, true).toArray()

export const addCycle = async (cycle: Omit<Cycle, 'id' | 'createdAt'>) => {
  const record: Cycle = { ...cycle, id: createId(), createdAt: now() }
  await db.cycles.add(record)
  return record
}

export const updateCycle = (id: string, patch: Partial<Cycle>) => db.cycles.update(id, patch)

export const deleteCycle = (id: string) => db.cycles.delete(id)

/* -------------------------------- Appointments ------------------------------- */

export const getAppointments = () => db.appointments.orderBy('date').reverse().toArray()

export const addAppointment = async (appointment: Omit<Appointment, 'id' | 'createdAt'>) => {
  const record: Appointment = { ...appointment, id: createId(), createdAt: now() }
  await db.appointments.add(record)
  return record
}

export const updateAppointment = (id: string, patch: Partial<Appointment>) =>
  db.appointments.update(id, patch)

export const deleteAppointment = (id: string) => db.appointments.delete(id)

/* -------------------------------- Reflections -------------------------------- */

export const getReflectionByDate = (date: DateKey) =>
  db.reflections.where('date').equals(date).first()

export const getReflections = () => db.reflections.orderBy('date').reverse().toArray()

export const saveReflection = async (date: DateKey, prompt: string, content: string) => {
  const existing = await getReflectionByDate(date)
  const timestamp = now()
  if (existing) {
    await db.reflections.update(existing.id, { content, prompt, updatedAt: timestamp })
    return existing.id
  }
  const record: Reflection = {
    id: createId(),
    date,
    prompt,
    content,
    createdAt: timestamp,
    updatedAt: timestamp,
  }
  await db.reflections.add(record)
  return record.id
}

/* ----------------------------------- Data ------------------------------------ */

export const countAllRecords = async (): Promise<number> => {
  const counts = await Promise.all([
    db.foodEntries.count(),
    db.activities.count(),
    db.waterEntries.count(),
    db.sleepEntries.count(),
    db.moodEntries.count(),
    db.journalEntries.count(),
    db.habitLogs.count(),
    db.observations.count(),
    db.cycles.count(),
    db.appointments.count(),
    db.reflections.count(),
  ])
  return counts.reduce((sum, count) => sum + count, 0)
}

export const clearWellnessData = async () => {
  await db.transaction(
    'rw',
    [
      db.foodEntries,
      db.activities,
      db.waterEntries,
      db.sleepEntries,
      db.moodEntries,
      db.journalEntries,
      db.habitLogs,
      db.habits,
      db.observations,
      db.observationCategories,
      db.cycles,
      db.appointments,
      db.reflections,
      db.mealTemplates,
    ],
    async () => {
      await Promise.all([
        db.foodEntries.clear(),
        db.activities.clear(),
        db.waterEntries.clear(),
        db.sleepEntries.clear(),
        db.moodEntries.clear(),
        db.journalEntries.clear(),
        db.habitLogs.clear(),
        db.habits.clear(),
        db.observations.clear(),
        db.observationCategories.clear(),
        db.cycles.clear(),
        db.appointments.clear(),
        db.reflections.clear(),
        db.mealTemplates.clear(),
      ])
    },
  )
}

export const deleteEntireDatabase = async () => {
  await db.delete()
}
