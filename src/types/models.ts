export type ID = string
export type DateKey = string // yyyy-MM-dd
export type ThemeMode = 'light' | 'dark' | 'system'
export type Units = 'metric' | 'imperial'
export type RangeKey = 'day' | 'week' | 'month' | 'quarter' | 'year' | 'custom'
export type MealType =
  | 'breakfast'
  | 'mid-morning'
  | 'lunch'
  | 'evening'
  | 'dinner'
  | 'custom'

export type ActivityCategory =
  | 'walking'
  | 'running'
  | 'cycling'
  | 'yoga'
  | 'gym'
  | 'strength'
  | 'stretching'
  | 'meditation'
  | 'other'

export type MoodKey =
  | 'radiant'
  | 'content'
  | 'steady'
  | 'tender'
  | 'low'
  | 'overwhelmed'

export type FlowLevel = 'none' | 'spotting' | 'light' | 'medium' | 'heavy'

export type HabitFrequency = 'daily' | 'weekly' | 'custom'
export type HabitLogStatus = 'done' | 'rest'

export interface Nutrition {
  calories: number
  protein: number
  carbs: number
  fat: number
  fibre: number
}

export interface Food extends Nutrition {
  id: ID
  name: string
  category: string
  servingSize: number
  servingUnit: string
  isCustom: boolean
  isFavorite: boolean
  notes?: string
  createdAt: string
}

export interface FoodEntry extends Nutrition {
  id: ID
  date: DateKey
  time: string
  mealType: MealType
  mealLabel?: string
  foodId?: ID
  name: string
  quantity: number
  unit: string
  notes?: string
  createdAt: string
}

export interface MealTemplateItem {
  name: string
  quantity: number
  unit: string
  calories: number
  protein: number
  carbs: number
  fat: number
  fibre: number
  foodId?: ID
}

export interface MealTemplate {
  id: ID
  name: string
  mealType: MealType
  items: MealTemplateItem[]
  createdAt: string
}

export interface Activity {
  id: ID
  name: string
  category: ActivityCategory
  date: DateKey
  startTime: string
  durationMin: number
  intensity: 'gentle' | 'moderate' | 'energetic'
  notes?: string
  createdAt: string
}

export interface WaterEntry {
  id: ID
  date: DateKey
  time: string
  amountMl: number
  createdAt: string
}

export interface SleepEntry {
  id: ID
  date: DateKey // morning / wake date
  bedtime: string // ISO datetime
  wakeTime: string // ISO datetime
  durationMin: number
  quality: number // 1-5
  interruptions: number
  energy: number // 1-5
  notes?: string
  createdAt: string
}

export interface MoodEntry {
  id: ID
  date: DateKey
  mood: MoodKey
  happiness: number // 1-5
  stress: number // 1-5
  energy: number // 1-5
  emotions: string[]
  notes?: string
  createdAt: string
}

export interface JournalEntry {
  id: ID
  date: DateKey
  title: string
  content: string
  tags: string[]
  createdAt: string
  updatedAt: string
}

export interface Habit {
  id: ID
  name: string
  description?: string
  emoji: string
  color: string
  frequency: HabitFrequency
  daysOfWeek: number[] // 0 Sun - 6 Sat
  targetPerWeek?: number
  reminderTime?: string
  archived: boolean
  createdAt: string
}

export interface HabitLog {
  id: ID
  habitId: ID
  date: DateKey
  status: HabitLogStatus
  createdAt: string
}

export interface ObservationCategory {
  id: ID
  name: string
  color: string
  isCustom: boolean
  createdAt: string
}

export interface Observation {
  id: ID
  categoryId: ID
  date: DateKey
  intensity: number // 1-10
  frequency: 'once' | 'intermittent' | 'frequent' | 'constant'
  description: string
  createdAt: string
}

export interface Cycle {
  id: ID
  startDate: DateKey
  endDate?: DateKey
  flow: FlowLevel
  spotting: boolean
  symptoms: string[]
  notes?: string
  createdAt: string
}

export interface Appointment {
  id: ID
  date: DateKey
  time?: string
  title: string
  practitioner?: string
  location?: string
  questions: string
  notes: string
  observations: string
  createdAt: string
}

export interface Reflection {
  id: ID
  date: DateKey
  prompt: string
  content: string
  createdAt: string
  updatedAt: string
}

export interface Reminder {
  id: ID
  title: string
  time: string // HH:mm
  type: 'water' | 'meal' | 'activity' | 'sleep' | 'habit' | 'personal'
  enabled: boolean
  days: number[] // 0 Sun - 6 Sat
}

export interface WellnessGoals {
  waterMl: number
  proteinG: number
  fibreG: number
  activityMin: number
  sleepHours: number
  habitsPerDay: number
}

export interface ModuleSettings {
  nutrition: boolean
  activity: boolean
  hydration: boolean
  sleep: boolean
  mood: boolean
  habits: boolean
  journal: boolean
  wellness: boolean
  calendar: boolean
  appointments: boolean
  insights: boolean
  analytics: boolean
  reports: boolean
}

export type DashboardWidget =
  | 'habits'
  | 'nutrition'
  | 'hydration'
  | 'activity'
  | 'sleep'
  | 'mood'
  | 'weekly'
  | 'insights'
  | 'journal'
  | 'observations'

export interface CalendarPreferences {
  showEstimates: boolean
  typicalCycleLength: number
  typicalPeriodLength: number
  reminderEnabled: boolean
}

export interface Settings {
  id: 'app'
  displayName: string
  onboarded: boolean
  theme: ThemeMode
  units: Units
  weekStartsOn: 0 | 1
  modules: ModuleSettings
  dashboardWidgets: DashboardWidget[]
  goals: WellnessGoals
  glassSizeMl: number
  bottleSizeMl: number
  calendarPreferences: CalendarPreferences
  reminders: Reminder[]
  notificationsEnabled: boolean
  insightsEnabled: boolean
  sensitiveHidden: boolean
  lastBackupAt?: string
  foodDbVersion: number
  createdAt: string
  updatedAt: string
}

export interface BackupPayload {
  app: 'bloom'
  schemaVersion: number
  exportedAt: string
  settings: Settings
  data: {
    foods: Food[]
    foodEntries: FoodEntry[]
    mealTemplates: MealTemplate[]
    activities: Activity[]
    waterEntries: WaterEntry[]
    sleepEntries: SleepEntry[]
    moodEntries: MoodEntry[]
    journalEntries: JournalEntry[]
    habits: Habit[]
    habitLogs: HabitLog[]
    observationCategories: ObservationCategory[]
    observations: Observation[]
    cycles: Cycle[]
    appointments: Appointment[]
    reflections: Reflection[]
  }
}

export const DEFAULT_GOALS: WellnessGoals = {
  waterMl: 2000,
  proteinG: 60,
  fibreG: 25,
  activityMin: 30,
  sleepHours: 8,
  habitsPerDay: 3,
}

export const DEFAULT_MODULES: ModuleSettings = {
  nutrition: true,
  activity: true,
  hydration: true,
  sleep: true,
  mood: true,
  habits: true,
  journal: true,
  wellness: true,
  calendar: false,
  appointments: true,
  insights: true,
  analytics: true,
  reports: true,
}

export const DEFAULT_DASHBOARD_WIDGETS: DashboardWidget[] = [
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
]

export const DEFAULT_SETTINGS: Settings = {
  id: 'app',
  displayName: '',
  onboarded: false,
  theme: 'system',
  units: 'metric',
  weekStartsOn: 1,
  modules: DEFAULT_MODULES,
  dashboardWidgets: DEFAULT_DASHBOARD_WIDGETS,
  goals: DEFAULT_GOALS,
  glassSizeMl: 250,
  bottleSizeMl: 750,
  calendarPreferences: {
    showEstimates: true,
    typicalCycleLength: 28,
    typicalPeriodLength: 5,
    reminderEnabled: false,
  },
  reminders: [],
  notificationsEnabled: false,
  insightsEnabled: true,
  sensitiveHidden: false,
  foodDbVersion: 1,
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
}
