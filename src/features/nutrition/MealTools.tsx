import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { format, subDays } from 'date-fns'
import {
  BookmarkPlus,
  CalendarDays,
  Clock,
  Copy,
  History,
  Trash2,
} from 'lucide-react'
import { db } from '../../database/db'
import {
  addFoodEntries,
  addMealTemplate,
  deleteMealTemplate,
  getMealTemplates,
  getRecentMeals,
  type RecentMeal
} from '../../database/repositories'
import { useApp } from '../../context/AppContext'
import type { DateKey, FoodEntry, MealTemplate, MealType } from '../../types/models'
import { MEAL_ICONS, MEAL_LABELS } from '../../utils/constants'
import { formatDate, relativeDayLabel, toDateKey, todayKey } from '../../utils/dates'
import { Button, ConfirmDialog, EmptyState, Field, InfoNote, Modal } from '../../components/ui'

export function SaveTemplateModal({
  open,
  onClose,
  entries,
  mealType,
  mealLabel,
}: {
  open: boolean
  onClose: () => void
  entries: FoodEntry[]
  mealType: MealType
  mealLabel?: string
}) {
  const { addToast } = useApp()
  const [name, setName] = useState(mealLabel || MEAL_LABELS[mealType])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const save = async () => {
    if (!name.trim()) {
      setError('Give this combination a name.')
      return
    }
    setSaving(true)
    try {
      await addMealTemplate({
        name: name.trim(),
        mealType,
        items: entries.map((entry) => ({
          name: entry.name,
          quantity: entry.quantity,
          unit: entry.unit,
          calories: entry.calories,
          protein: entry.protein,
          carbs: entry.carbs,
          fat: entry.fat,
          fibre: entry.fibre,
          foodId: entry.foodId,
        })),
      })
      addToast({ title: 'Meal combination saved', message: 'You can reuse it from Combos anytime.', tone: 'success' })
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Save as a meal combination"
      description="Keep this group of foods together so you can add it again in one tap."
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} loading={saving} icon={BookmarkPlus}>Save combination</Button>
        </>
      }
    >
      <Field label="Combination name">
        <input
          className="input"
          value={name}
          onChange={(event) => {
            setName(event.target.value)
            setError(null)
          }}
          maxLength={60}
          autoFocus
        />
      </Field>
      {error && <p className="mt-2 text-xs font-medium text-red-600 dark:text-red-300">{error}</p>}
      <div className="mt-4 rounded-2xl bg-surface-2 p-3">
        <p className="mb-2 text-[11px] font-bold uppercase tracking-wide text-muted">
          {entries.length} {entries.length === 1 ? 'item' : 'items'}
        </p>
        <div className="space-y-1.5">
          {entries.map((entry) => (
            <div key={entry.id} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate text-soft">{entry.name}</span>
              <span className="shrink-0 font-medium tabular-nums text-app">{Math.round(entry.calories)} kcal</span>
            </div>
          ))}
        </div>
      </div>
    </Modal>
  )
}

export function TemplatesModal({
  open,
  onClose,
  date,
}: {
  open: boolean
  onClose: () => void
  date: DateKey
}) {
  const { addToast } = useApp()
  const templates = useLiveQuery(
    async () => (open ? await getMealTemplates() : []),
    [open],
    [] as MealTemplate[],
  )
  const [deleteTarget, setDeleteTarget] = useState<MealTemplate | null>(null)
  const [applyingId, setApplyingId] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  const filtered = templates.filter((template) =>
    template.name.toLowerCase().includes(query.trim().toLowerCase()),
  )

  const applyTemplate = async (template: MealTemplate) => {
    setApplyingId(template.id)
    try {
      await addFoodEntries(
        template.items.map((item) => ({
          date,
          time: format(new Date(), 'HH:mm'),
          mealType: template.mealType,
          name: item.name,
          quantity: item.quantity,
          unit: item.unit,
          calories: item.calories,
          protein: item.protein,
          carbs: item.carbs,
          fat: item.fat,
          fibre: item.fibre,
          foodId: item.foodId,
          notes: `From combo: ${template.name}`,
        })),
      )
      addToast({
        title: `${template.name} added`,
        message: `${template.items.length} items added to ${formatDate(date, 'd MMM')}.`,
        tone: 'success',
      })
      onClose()
    } finally {
      setApplyingId(null)
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title="Meal combinations"
        description="Reusable groups of foods — like your usual breakfast or a favourite thali."
        size="lg"
      >
        {templates.length === 0 ? (
          <EmptyState
            icon={BookmarkPlus}
            title="No combinations yet"
            description="Open a meal with two or more foods and choose “Save combo”. It will appear here for one-tap logging."
          />
        ) : (
          <>
            <input
              className="input mb-4"
              placeholder="Search combinations…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            <div className="space-y-3">
              {filtered.map((template) => (
                <div key={template.id} className="rounded-2xl border border-app bg-surface-2/60 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-display text-lg font-semibold leading-tight">{template.name}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        {MEAL_ICONS[template.mealType]} {MEAL_LABELS[template.mealType]} · {template.items.length} items ·{' '}
                        {Math.round(template.items.reduce((sum, item) => sum + item.calories, 0))} kcal (est.)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(template)}
                      className="btn-icon h-8 w-8 shrink-0 hover:text-red-600"
                      aria-label={`Delete ${template.name}`}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                  <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-soft">
                    {template.items.map((item) => `${item.name} (${item.quantity} ${item.unit})`).join(' · ')}
                  </p>
                  <Button
                    size="sm"
                    className="mt-3"
                    icon={Copy}
                    loading={applyingId === template.id}
                    onClick={() => void applyTemplate(template)}
                  >
                    Add to {formatDate(date, 'd MMM')}
                  </Button>
                </div>
              ))}
              {filtered.length === 0 && (
                <p className="py-8 text-center text-sm text-muted">No combinations match “{query}”.</p>
              )}
            </div>
          </>
        )}
      </Modal>
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete “${deleteTarget?.name}”?`}
        description="This removes the reusable combination. Meals already logged from it are not affected."
        confirmLabel="Delete combination"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteMealTemplate(deleteTarget.id)
            addToast({ title: 'Combination deleted', tone: 'success' })
          }
          setDeleteTarget(null)
        }}
      />
    </>
  )
}

export function DuplicateMealModal({
  open,
  onClose,
  targetDate,
}: {
  open: boolean
  onClose: () => void
  targetDate: DateKey
}) {
  const { addToast } = useApp()
  const [copyingKey, setCopyingKey] = useState<string | null>(null)
  const meals = useLiveQuery(
    () => (open ? getRecentMeals(21, targetDate) : Promise.resolve([])),
    [open, targetDate],
    [],
  )

  const copyMeal = async (meal: RecentMeal) => {
    setCopyingKey(meal.key)
    try {
      await addFoodEntries(
        meal.entries.map((entry) => ({
          date: targetDate,
          time: format(new Date(), 'HH:mm'),
          mealType: entry.mealType,
          mealLabel: entry.mealLabel,
          name: entry.name,
          quantity: entry.quantity,
          unit: entry.unit,
          calories: entry.calories,
          protein: entry.protein,
          carbs: entry.carbs,
          fat: entry.fat,
          fibre: entry.fibre,
          foodId: entry.foodId,
          notes: entry.notes,
        })),
      )
      addToast({
        title: `${meal.mealLabel || MEAL_LABELS[meal.mealType]} copied`,
        message: `${meal.entries.length} items added to ${formatDate(targetDate, 'd MMM')}. You can edit them in the diary.`,
        tone: 'success',
      })
      onClose()
    } finally {
      setCopyingKey(null)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Duplicate a previous meal"
      description={`Copy a meal you have logged before into ${formatDate(targetDate, 'EEEE, d MMMM')}.`}
      size="lg"
    >
      {meals.length === 0 ? (
        <EmptyState
          icon={History}
          title="No earlier meals to copy yet"
          description="Once you have logged a few meals, they will appear here so you can repeat them in one tap."
        />
      ) : (
        <div className="space-y-2.5">
          {meals.map((meal) => (
            <div key={meal.key} className="flex items-start justify-between gap-3 rounded-2xl border border-app bg-surface-2/60 p-3.5">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-app">
                  {MEAL_ICONS[meal.mealType]} {meal.mealLabel || MEAL_LABELS[meal.mealType]}
                </p>
                <p className="mt-0.5 text-[11px] text-muted">
                  {relativeDayLabel(meal.date)} · {formatDate(meal.date, 'd MMM')} · {Math.round(meal.calories)} kcal est.
                </p>
                <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-soft">
                  {meal.entries.map((entry) => `${entry.name} (${entry.quantity} ${entry.unit})`).join(' · ')}
                </p>
              </div>
              <Button
                size="sm"
                variant="soft"
                icon={Copy}
                loading={copyingKey === meal.key}
                onClick={() => void copyMeal(meal)}
                className="shrink-0"
              >
                Copy
              </Button>
            </div>
          ))}
        </div>
      )}
    </Modal>
  )
}

export function MealHistoryModal({
  open,
  onClose,
  onSelectDate,
  selectedDate,
}: {
  open: boolean
  onClose: () => void
  onSelectDate: (date: DateKey) => void
  selectedDate: DateKey
}) {
  const start = toDateKey(subDays(new Date(), 120))
  const entries = useLiveQuery(
    async () =>
      open
        ? await db.foodEntries.where('date').between(start, todayKey(), true, true).toArray()
        : [],
    [open, start],
    [] as FoodEntry[],
  )

  const days = useMemo(() => {
    const grouped = new Map<DateKey, FoodEntry[]>()
    for (const entry of entries) {
      const list = grouped.get(entry.date) ?? []
      list.push(entry)
      grouped.set(entry.date, list)
    }
    return [...grouped.entries()]
      .map(([date, list]) => ({
        date,
        count: list.length,
        calories: list.reduce((sum, entry) => sum + entry.calories, 0),
        meals: new Set(list.map((entry) => entry.mealType)).size,
      }))
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [entries])

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Meal history"
      description="Days with recorded meals in the last 120 days. Select a day to open its diary."
      size="md"
    >
      {days.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="No meal history yet"
          description="Your recorded days will be listed here so you can revisit them easily."
        />
      ) : (
        <div className="space-y-1.5">
          {days.map((day) => (
            <button
              key={day.date}
              type="button"
              onClick={() => {
                onSelectDate(day.date)
                onClose()
              }}
              className={`focus-ring flex w-full items-center justify-between gap-3 rounded-2xl border px-3.5 py-3 text-left transition-colors ${
                day.date === selectedDate
                  ? 'border-lavender-400 bg-primary-soft'
                  : 'border-app bg-surface hover:bg-surface-2'
              }`}
            >
              <span>
                <span className="block text-sm font-semibold text-app">{formatDate(day.date, 'EEE, d MMM yyyy')}</span>
                <span className="mt-0.5 block text-[11px] text-muted">
                  {relativeDayLabel(day.date)} · {day.meals} {day.meals === 1 ? 'meal' : 'meals'} · {day.count} {day.count === 1 ? 'item' : 'items'}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-1 text-xs font-semibold tabular-nums text-soft">
                <Clock size={12} /> {Math.round(day.calories)} kcal
              </span>
            </button>
          ))}
        </div>
      )}
      <InfoNote tone="neutral" className="mt-4">
        Tap any day to view, edit or duplicate its meals. Calories are estimates.
      </InfoNote>
    </Modal>
  )
}


