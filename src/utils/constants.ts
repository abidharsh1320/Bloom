import type {
  ActivityCategory,
  DashboardWidget,
  MealType,
  MoodKey,
  ModuleSettings,
} from '../types/models'

export const APP_NAME = 'Bloom'
export const APP_TAGLINE = 'Small Steps. Consistent Care. Your Journey.'

export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: 'Breakfast',
  'mid-morning': 'Mid-morning',
  lunch: 'Lunch',
  evening: 'Evening snack',
  dinner: 'Dinner',
  custom: 'Custom meal',
}

export const MEAL_ORDER: MealType[] = [
  'breakfast',
  'mid-morning',
  'lunch',
  'evening',
  'dinner',
  'custom',
]

export const MEAL_ICONS: Record<MealType, string> = {
  breakfast: '☀️',
  'mid-morning': '🍊',
  lunch: '🥗',
  evening: '🫖',
  dinner: '🌙',
  custom: '🍽️',
}

export const ACTIVITY_CATEGORIES: {
  value: ActivityCategory
  label: string
  icon: string
  color: string
}[] = [
  { value: 'walking', label: 'Walking', icon: 'Footprints', color: '#7eab86' },
  { value: 'running', label: 'Running', icon: 'Wind', color: '#eb7c4d' },
  { value: 'cycling', label: 'Cycling', icon: 'Bike', color: '#9671c2' },
  { value: 'yoga', label: 'Yoga', icon: 'Flower2', color: '#bf4d66' },
  { value: 'gym', label: 'Gym', icon: 'Dumbbell', color: '#7d58a7' },
  { value: 'strength', label: 'Strength', icon: 'Weight', color: '#5c8d66' },
  { value: 'stretching', label: 'Stretching', icon: 'PersonStanding', color: '#d8ba8d' },
  { value: 'meditation', label: 'Meditation', icon: 'Sparkles', color: '#b293d6' },
  { value: 'other', label: 'Other', icon: 'Activity', color: '#90869e' },
]

export const MOODS: {
  key: MoodKey
  label: string
  description: string
  color: string
  soft: string
}[] = [
  {
    key: 'radiant',
    label: 'Radiant',
    description: 'Bright and full of life',
    color: '#e0a93b',
    soft: '#fdf3dc',
  },
  {
    key: 'content',
    label: 'Content',
    description: 'Calm and satisfied',
    color: '#5c8d66',
    soft: '#e6f0e7',
  },
  {
    key: 'steady',
    label: 'Steady',
    description: 'Balanced and okay',
    color: '#9671c2',
    soft: '#efe8f7',
  },
  {
    key: 'tender',
    label: 'Tender',
    description: 'Soft, a little fragile',
    color: '#d66a80',
    soft: '#fbeaec',
  },
  {
    key: 'low',
    label: 'Low',
    description: 'Quiet and heavy',
    color: '#7389a8',
    soft: '#eaf0f6',
  },
  {
    key: 'overwhelmed',
    label: 'Overwhelmed',
    description: 'A lot at once',
    color: '#d97548',
    soft: '#ffefe6',
  },
]

export const MOOD_MAP = Object.fromEntries(MOODS.map((m) => [m.key, m])) as Record<
  MoodKey,
  (typeof MOODS)[number]
>

export const EMOTIONS = [
  'Grateful',
  'Calm',
  'Hopeful',
  'Energetic',
  'Focused',
  'Proud',
  'Tired',
  'Anxious',
  'Irritable',
  'Lonely',
  'Sad',
  'Restless',
]

export const HABIT_EMOJIS = [
  '🌿',
  '💧',
  '🥗',
  '🚶‍♀️',
  '🧘‍♀️',
  '😴',
  '📖',
  '✍️',
  '🫶',
  '🌞',
  '🫖',
  '🌸',
  '🎵',
  '🧴',
]

export const HABIT_COLORS = [
  '#9671c2',
  '#5c8d66',
  '#d66a80',
  '#eb7c4d',
  '#b293d6',
  '#d8ba8d',
  '#7389a8',
]

export const OBSERVATION_FREQUENCIES = [
  { value: 'once', label: 'Once' },
  { value: 'intermittent', label: 'Intermittent' },
  { value: 'frequent', label: 'Frequent' },
  { value: 'constant', label: 'Constant' },
] as const

export const FLOW_LEVELS = [
  { value: 'spotting', label: 'Spotting' },
  { value: 'light', label: 'Light' },
  { value: 'medium', label: 'Medium' },
  { value: 'heavy', label: 'Heavy' },
  { value: 'none', label: 'None' },
] as const

export const CYCLE_SYMPTOMS = [
  'Cramps',
  'Headache',
  'Backache',
  'Bloating',
  'Tender breasts',
  'Fatigue',
  'Nausea',
  'Food cravings',
  'Sleep changes',
  'Mood changes',
]

export const DASHBOARD_WIDGET_LABELS: Record<DashboardWidget, { title: string; description: string }> = {
  habits: { title: 'Daily habits', description: 'Your routine and streaks' },
  nutrition: { title: 'Nutrition', description: 'Calories and macro estimates' },
  hydration: { title: 'Hydration', description: 'Water intake and quick logging' },
  activity: { title: 'Movement', description: 'Activity minutes and recent sessions' },
  sleep: { title: 'Sleep & recovery', description: 'Last night and weekly rhythm' },
  mood: { title: 'Mood', description: 'Today’s check-in and emotional trend' },
  weekly: { title: 'Weekly rhythm', description: 'A seven-day view of your tracking' },
  insights: { title: 'Gentle insights', description: 'Local, data-based observations' },
  journal: { title: 'Journal', description: 'A shortcut to your reflections' },
  observations: { title: 'Observations', description: 'Personal patterns over time' },
}

export const MODULE_LABELS: Record<keyof ModuleSettings, { title: string; description: string }> = {
  nutrition: { title: 'Food & nutrition', description: 'Meals, foods and nutrition estimates' },
  activity: { title: 'Physical activity', description: 'Movement, workouts and mindful activity' },
  hydration: { title: 'Hydration', description: 'Water intake and hydration goals' },
  sleep: { title: 'Sleep & recovery', description: 'Sleep logs, quality and consistency' },
  mood: { title: 'Mood & emotions', description: 'Daily mood check-ins and trends' },
  habits: { title: 'Habits & routines', description: 'Habit checklist, streaks and rest days' },
  journal: { title: 'Personal journal', description: 'Private written reflections' },
  wellness: { title: 'Personal observations', description: 'Custom observations and patterns' },
  calendar: { title: 'Personal calendar', description: 'Optional cycle and symptom calendar' },
  appointments: { title: 'Appointment journal', description: 'Prepare notes for consultations' },
  insights: { title: 'Wellness insights', description: 'Local rule-based reflections' },
  analytics: { title: 'Analytics', description: 'Trends, comparisons and heatmaps' },
  reports: { title: 'Reports', description: 'Yearly review and exports' },
}

export const CHART_COLORS = {
  lavender: '#9671c2',
  lavenderLight: '#cdb8e6',
  sage: '#5c8d66',
  sageLight: '#a9c9ae',
  blush: '#d66a80',
  blushLight: '#efb8c2',
  peach: '#eb7c4d',
  peachLight: '#fcc2a3',
  gold: '#e0a93b',
  slate: '#7389a8',
  cream: '#d8ba8d',
}

export const CHART_PALETTE = [
  CHART_COLORS.lavender,
  CHART_COLORS.sage,
  CHART_COLORS.blush,
  CHART_COLORS.peach,
  CHART_COLORS.gold,
  CHART_COLORS.slate,
  CHART_COLORS.cream,
  CHART_COLORS.lavenderLight,
]

export const PROMPTS = [
  'What is one small thing you did today to take care of yourself?',
  'What felt gentle today?',
  'What would you like to carry into tomorrow?',
  'Where did you notice a moment of calm?',
  'What are you quietly proud of this week?',
  'What does your body need a little more of?',
]

export const NOTIFICATION_LIMITATIONS =
  'Browser notifications depend on your browser and operating system. Reminders may not arrive when Bloom is closed, when the device is asleep, or when browser background activity is restricted. In-app reminders appear whenever Bloom is open.'

export const PRIVACY_POINTS = [
  'Everything you record is stored in this browser using IndexedDB on your device.',
  'Bloom has no account system and does not automatically upload your personal records.',
  'Your data is not synced between devices or browsers.',
  'Clearing browser storage, using private browsing, or resetting the browser may delete your records.',
  'Create a JSON backup regularly and keep it somewhere you trust.',
  'Browser storage is not encryption. Anyone with access to this device and browser profile may be able to view your records.',
]

export const MEDICAL_DISCLAIMER =
  'Bloom is a personal lifestyle journal. It does not diagnose, treat, or prevent any condition and is not a substitute for professional care. Nutrition values are estimates. Cycle dates and patterns are estimates only and should not be used for contraception or fertility planning.'
