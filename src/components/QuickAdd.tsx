import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { format } from 'date-fns'
import { Link } from 'react-router-dom'
import {
  Activity as ActivityIcon,
  Check,
  Droplets,
  Minus,
  Plus,
  Search,
  Smile,
  UtensilsCrossed,
} from 'lucide-react'
import { db } from '../database/db'
import {
  addActivity,
  addFoodEntry,
  addWater,
  getMoodByDate,
  upsertMoodForDate,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import type { ActivityCategory, MealType, MoodKey } from '../types/models'
import {
  ACTIVITY_CATEGORIES,
  EMOTIONS,
  MEAL_LABELS,
  MEAL_ORDER,
  MOODS,
  MOOD_MAP,
} from '../utils/constants'
import { formatMinutes, todayKey } from '../utils/dates'
import { Button, Field, InfoNote, Modal, SegmentedControl } from './ui'

type QuickTab = 'water' | 'food' | 'activity' | 'mood'

function defaultMealForHour(hour: number): MealType {
  if (hour < 11) return 'breakfast'
  if (hour < 12) return 'mid-morning'
  if (hour < 15) return 'lunch'
  if (hour < 18) return 'evening'
  return 'dinner'
}

const moodDefaults: Record<MoodKey, { happiness: number; stress: number; energy: number }> = {
  radiant: { happiness: 5, stress: 1, energy: 5 },
  content: { happiness: 4, stress: 2, energy: 4 },
  steady: { happiness: 3, stress: 3, energy: 3 },
  tender: { happiness: 2, stress: 3, energy: 2 },
  low: { happiness: 2, stress: 4, energy: 2 },
  overwhelmed: { happiness: 2, stress: 5, energy: 2 },
}

export function QuickAdd({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { settings, addToast } = useApp()
  const [tab, setTab] = useState<QuickTab>('water')
  const [saving, setSaving] = useState(false)
  const today = todayKey()

  // Water
  const [waterAmount, setWaterAmount] = useState('')

  // Food
  const [foodQuery, setFoodQuery] = useState('')
  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(null)
  const [quantity, setQuantity] = useState('1')
  const [mealType, setMealType] = useState<MealType>('breakfast')

  // Activity
  const [activityCategory, setActivityCategory] = useState<ActivityCategory>('walking')
  const [activityName, setActivityName] = useState('')
  const [duration, setDuration] = useState('20')
  const [intensity, setIntensity] = useState<'gentle' | 'moderate' | 'energetic'>('moderate')
  const [startTime, setStartTime] = useState(format(new Date(), 'HH:mm'))

  // Mood
  const [mood, setMood] = useState<MoodKey>('steady')
  const [happiness, setHappiness] = useState(3)
  const [stress, setStress] = useState(3)
  const [energy, setEnergy] = useState(3)
  const [emotions, setEmotions] = useState<string[]>([])
  const [moodNotes, setMoodNotes] = useState('')

  const foods = useLiveQuery(() => db.foods.orderBy('name').toArray(), [], [])
  const existingMood = useLiveQuery(
    async () => (open ? await getMoodByDate(today) : undefined),
    [open, today],
  )

  const filteredFoods = useMemo(() => {
    const query = foodQuery.trim().toLowerCase()
    const list = query
      ? foods.filter(
          (food) =>
            food.name.toLowerCase().includes(query) ||
            food.category.toLowerCase().includes(query),
        )
      : [...foods].sort((a, b) => Number(b.isFavorite) - Number(a.isFavorite) || a.name.localeCompare(b.name))
    return list.slice(0, 8)
  }, [foods, foodQuery])

  const selectedFood = foods.find((food) => food.id === selectedFoodId) ?? null
  const qty = Math.max(0, Number(quantity) || 0)
  const factor = selectedFood && selectedFood.servingSize > 0 ? qty / selectedFood.servingSize : 0
  const mealNutrition = selectedFood
    ? {
        calories: selectedFood.calories * factor,
        protein: selectedFood.protein * factor,
        carbs: selectedFood.carbs * factor,
        fat: selectedFood.fat * factor,
        fibre: selectedFood.fibre * factor,
      }
    : null

  useEffect(() => {
    if (!open) return
    setSaving(false)
    setSelectedFoodId(null)
    setFoodQuery('')
    setQuantity('1')
    setWaterAmount('')
    setActivityCategory('walking')
    setActivityName('')
    setDuration('20')
    setIntensity('moderate')
    setStartTime(format(new Date(), 'HH:mm'))
    setMealType(defaultMealForHour(new Date().getHours()))
  }, [open])

  useEffect(() => {
    if (!open || !existingMood) return
    setMood(existingMood.mood)
    setHappiness(existingMood.happiness)
    setStress(existingMood.stress)
    setEnergy(existingMood.energy)
    setEmotions(existingMood.emotions)
    setMoodNotes(existingMood.notes ?? '')
  }, [open, existingMood])

  if (!settings) return null

  const nowTime = () => format(new Date(), 'HH:mm')

  const saveWater = async (amount: number) => {
    if (!Number.isFinite(amount) || amount <= 0 || amount > 5000) {
      addToast({ title: 'Enter an amount between 1 and 5000 ml', tone: 'warning' })
      return
    }
    setSaving(true)
    try {
      await addWater({ date: today, time: nowTime(), amountMl: Math.round(amount) })
      addToast({ title: `${Math.round(amount)} ml logged`, message: 'A small sip of care.', tone: 'success' })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const saveFood = async () => {
    if (!selectedFood || qty <= 0 || qty > 50) {
      addToast({ title: 'Choose a food and a quantity between 0 and 50', tone: 'warning' })
      return
    }
    if (!mealNutrition) return
    setSaving(true)
    try {
      await addFoodEntry({
        date: today,
        time: nowTime(),
        mealType,
        mealLabel: mealType === 'custom' ? 'Quick add' : undefined,
        foodId: selectedFood.id,
        name: selectedFood.name,
        quantity: qty,
        unit: selectedFood.servingUnit,
        calories: mealNutrition.calories,
        protein: mealNutrition.protein,
        carbs: mealNutrition.carbs,
        fat: mealNutrition.fat,
        fibre: mealNutrition.fibre,
        notes: undefined,
      })
      addToast({ title: `${selectedFood.name} added`, message: 'Nutrition figures are estimates.', tone: 'success' })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const saveActivity = async () => {
    const minutes = Number(duration)
    if (!Number.isFinite(minutes) || minutes <= 0 || minutes > 600) {
      addToast({ title: 'Enter a duration between 1 and 600 minutes', tone: 'warning' })
      return
    }
    const category = ACTIVITY_CATEGORIES.find((entry) => entry.value === activityCategory)
    const name = activityName.trim() || category?.label || 'Movement'
    setSaving(true)
    try {
      await addActivity({
        name,
        category: activityCategory,
        date: today,
        startTime,
        durationMin: Math.round(minutes),
        intensity,
        notes: undefined,
      })
      addToast({
        title: `${name} logged`,
        message: `${formatMinutes(minutes)} of movement recorded.`,
        tone: 'success',
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const saveMood = async () => {
    setSaving(true)
    try {
      await upsertMoodForDate(today, {
        mood,
        happiness,
        stress,
        energy,
        emotions,
        notes: moodNotes.trim() || undefined,
      })
      addToast({
        title: existingMood ? 'Today’s check-in updated' : 'Check-in saved',
        message: 'Thank you for noticing how you feel.',
        tone: 'success',
      })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  const selectMood = (key: MoodKey) => {
    setMood(key)
    const defaults = moodDefaults[key]
    setHappiness(defaults.happiness)
    setStress(defaults.stress)
    setEnergy(defaults.energy)
  }

  const toggleEmotion = (emotion: string) => {
    setEmotions((current) =>
      current.includes(emotion) ? current.filter((item) => item !== emotion) : [...current, emotion],
    )
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Quick log"
      description={`Something small for ${format(new Date(), 'EEEE, d MMMM')}.`}
      size="lg"
    >
      <SegmentedControl
        ariaLabel="What would you like to log?"
        value={tab}
        onChange={setTab}
        className="mb-5 w-full sm:w-auto"
        options={[
          { value: 'water', label: 'Water', icon: Droplets },
          { value: 'food', label: 'Meal', icon: UtensilsCrossed },
          { value: 'activity', label: 'Movement', icon: ActivityIcon },
          { value: 'mood', label: 'Mood', icon: Smile },
        ]}
      />

      {tab === 'water' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveWater(settings.glassSizeMl)}
              className="card card-hover flex flex-col items-center gap-2 p-5 text-center"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300">
                <Droplets size={22} />
              </span>
              <span className="text-sm font-semibold">One glass</span>
              <span className="text-xs text-muted">{settings.glassSizeMl} ml</span>
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveWater(settings.bottleSizeMl)}
              className="card card-hover flex flex-col items-center gap-2 p-5 text-center"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-lavender-100 text-lavender-700 dark:bg-lavender-900/40 dark:text-lavender-200">
                <Droplets size={22} />
              </span>
              <span className="text-sm font-semibold">One bottle</span>
              <span className="text-xs text-muted">{settings.bottleSizeMl} ml</span>
            </button>
          </div>
          <div className="flex items-end gap-2">
            <Field label="Custom amount" className="flex-1">
              <input
                className="input"
                type="number"
                min={1}
                max={5000}
                placeholder="e.g. 300"
                value={waterAmount}
                onChange={(event) => setWaterAmount(event.target.value)}
              />
            </Field>
            <Button
              variant="soft"
              loading={saving}
              onClick={() => void saveWater(Number(waterAmount))}
              className="mb-[1px]"
            >
              Add ml
            </Button>
          </div>
        </div>
      )}

      {tab === 'food' && (
        <div className="space-y-4">
          {selectedFood ? (
            <div className="rounded-2xl border border-app bg-surface-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-app">{selectedFood.name}</p>
                  <p className="text-xs text-muted">
                    {selectedFood.servingSize} {selectedFood.servingUnit} per serving · {Math.round(selectedFood.calories)} kcal
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedFoodId(null)}
                  className="text-xs font-semibold text-primary-app"
                >
                  Change
                </button>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <Field label={`Quantity (${selectedFood.servingUnit})`} hint={`About ${factor.toFixed(2)} serving${factor === 1 ? '' : 's'}`}>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      className="btn-icon h-10 w-10 shrink-0 border border-app bg-surface"
                      onClick={() => setQuantity(String(Math.max(0.5, Math.round((qty - 1) * 100) / 100)))}
                      aria-label="Decrease quantity"
                    >
                      <Minus size={15} />
                    </button>
                    <input
                      className="input text-center"
                      type="number"
                      min={0.1}
                      step="any"
                      value={quantity}
                      onChange={(event) => setQuantity(event.target.value)}
                    />
                    <button
                      type="button"
                      className="btn-icon h-10 w-10 shrink-0 border border-app bg-surface"
                      onClick={() => setQuantity(String(Math.round((qty + 1) * 100) / 100))}
                      aria-label="Increase quantity"
                    >
                      <Plus size={15} />
                    </button>
                  </div>
                </Field>
                <Field label="Meal">
                  <select className="select" value={mealType} onChange={(event) => setMealType(event.target.value as MealType)}>
                    {MEAL_ORDER.map((type) => (
                      <option key={type} value={type}>
                        {MEAL_LABELS[type]}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              {mealNutrition && (
                <div className="mt-3 grid grid-cols-5 gap-2 rounded-xl bg-surface p-3 text-center">
                  {[
                    ['kcal', mealNutrition.calories],
                    ['Protein', `${mealNutrition.protein.toFixed(1)}g`],
                    ['Carbs', `${mealNutrition.carbs.toFixed(1)}g`],
                    ['Fat', `${mealNutrition.fat.toFixed(1)}g`],
                    ['Fibre', `${mealNutrition.fibre.toFixed(1)}g`],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="text-[10px] uppercase tracking-wide text-muted">{label}</p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">
                        {typeof value === 'number' ? Math.round(value) : value}
                      </p>
                    </div>
                  ))}
                </div>
              )}
              <Button onClick={() => void saveFood()} loading={saving} className="mt-4 w-full">
                <Check size={16} /> Add to today
              </Button>
            </div>
          ) : (
            <>
              <div className="relative">
                <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className="input pl-10"
                  placeholder="Search idli, dosa, dal, fruit…"
                  value={foodQuery}
                  onChange={(event) => setFoodQuery(event.target.value)}
                  autoFocus
                />
              </div>
              <div className="max-h-64 space-y-1.5 overflow-y-auto pr-1">
                {filteredFoods.map((food) => (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => {
                      setSelectedFoodId(food.id)
                      setQuantity(String(food.servingSize))
                    }}
                    className="focus-ring flex w-full items-center justify-between gap-3 rounded-xl border border-transparent px-3 py-2.5 text-left transition-colors hover:border-app hover:bg-surface-2"
                  >
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold text-app">{food.name}</span>
                      <span className="block text-[11px] text-muted">
                        {food.servingSize} {food.servingUnit} · {food.category}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold tabular-nums text-soft">
                      {Math.round(food.calories)} kcal
                    </span>
                  </button>
                ))}
                {filteredFoods.length === 0 && (
                  <p className="px-3 py-6 text-center text-sm text-muted">
                    No foods match “{foodQuery}”. Add a custom food in the food diary.
                  </p>
                )}
              </div>
              <InfoNote tone="neutral">
                Values are estimates. For custom foods or full meal tools,{' '}
                <Link to="/nutrition" onClick={onClose} className="font-semibold underline decoration-dotted">
                  open the food diary
                </Link>
                .
              </InfoNote>
            </>
          )}
        </div>
      )}

      {tab === 'activity' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {ACTIVITY_CATEGORIES.slice(0, 5).map((category) => (
              <button
                key={category.value}
                type="button"
                onClick={() => setActivityCategory(category.value)}
                className={`rounded-2xl border px-2 py-3 text-center text-xs font-semibold transition-all ${
                  activityCategory === category.value
                    ? 'border-lavender-400 bg-primary-soft text-primary-app'
                    : 'border-app bg-surface text-soft hover:bg-surface-2'
                }`}
              >
                <span className="mx-auto mb-1 block h-2 w-2 rounded-full" style={{ background: category.color }} />
                {category.label}
              </button>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Activity name" optional>
              <input
                className="input"
                placeholder={ACTIVITY_CATEGORIES.find((item) => item.value === activityCategory)?.label}
                value={activityName}
                onChange={(event) => setActivityName(event.target.value)}
              />
            </Field>
            <Field label="Duration (minutes)">
              <input
                className="input"
                type="number"
                min={1}
                max={600}
                value={duration}
                onChange={(event) => setDuration(event.target.value)}
              />
            </Field>
            <Field label="Intensity">
              <select
                className="select"
                value={intensity}
                onChange={(event) => setIntensity(event.target.value as typeof intensity)}
              >
                <option value="gentle">Gentle</option>
                <option value="moderate">Moderate</option>
                <option value="energetic">Energetic</option>
              </select>
            </Field>
            <Field label="Start time">
              <input className="input" type="time" value={startTime} onChange={(event) => setStartTime(event.target.value)} />
            </Field>
          </div>
          <Button onClick={() => void saveActivity()} loading={saving} className="w-full sm:w-auto">
            <Check size={16} /> Save movement
          </Button>
        </div>
      )}

      {tab === 'mood' && (
        <div className="space-y-5">
          {existingMood && (
            <InfoNote tone="neutral">You already checked in today. Saving will update today’s entry.</InfoNote>
          )}
          <div>
            <p className="label">How are you feeling right now?</p>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {MOODS.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectMood(item.key)}
                  className={`rounded-2xl border px-2 py-3 text-center transition-all ${
                    mood === item.key
                      ? 'border-lavender-400 bg-primary-soft shadow-soft'
                      : 'border-app bg-surface hover:bg-surface-2'
                  }`}
                >
                  <span
                    className="mx-auto mb-1.5 flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold"
                    style={{ background: item.soft, color: item.color }}
                  >
                    {item.label.charAt(0)}
                  </span>
                  <span className="block text-xs font-semibold text-app">{item.label}</span>
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">{MOOD_MAP[mood].description}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            {[
              { label: 'Happiness', value: happiness, set: setHappiness, low: 'Low', high: 'Bright' },
              { label: 'Stress', value: stress, set: setStress, low: 'Calm', high: 'Tense' },
              { label: 'Energy', value: energy, set: setEnergy, low: 'Resting', high: 'Lively' },
            ].map((slider) => (
              <div key={slider.label}>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="label mb-0">{slider.label}</span>
                  <span className="text-xs font-bold tabular-nums text-primary-app">{slider.value}/5</span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={5}
                  step={1}
                  value={slider.value}
                  onChange={(event) => slider.set(Number(event.target.value))}
                  className="w-full accent-lavender-600"
                  aria-label={slider.label}
                />
                <div className="mt-1 flex justify-between text-[10px] text-muted">
                  <span>{slider.low}</span>
                  <span>{slider.high}</span>
                </div>
              </div>
            ))}
          </div>
          <div>
            <p className="label">Emotions present (optional)</p>
            <div className="flex flex-wrap gap-1.5">
              {EMOTIONS.map((emotion) => (
                <button
                  key={emotion}
                  type="button"
                  onClick={() => toggleEmotion(emotion)}
                  className={`chip transition-colors ${emotions.includes(emotion) ? 'chip-active' : ''}`}
                >
                  {emotion}
                </button>
              ))}
            </div>
          </div>
          <Field label="A few words, if you'd like" optional>
            <textarea
              className="textarea"
              rows={2}
              placeholder="What’s on your mind?"
              value={moodNotes}
              onChange={(event) => setMoodNotes(event.target.value)}
            />
          </Field>
          <Button onClick={() => void saveMood()} loading={saving} className="w-full sm:w-auto">
            <Check size={16} /> {existingMood ? 'Update check-in' : 'Save check-in'}
          </Button>
        </div>
      )}
    </Modal>
  )
}
