import { useEffect, useMemo, useState } from 'react'
import { format } from 'date-fns'
import { Check, Search, Star, UtensilsCrossed } from 'lucide-react'
import {
  addFoodEntry,
  toggleFavoriteFood,
  updateFoodEntry,
} from '../../database/repositories'
import { useApp } from '../../context/AppContext'
import type { DateKey, Food, FoodEntry, MealType } from '../../types/models'
import { MEAL_LABELS, MEAL_ORDER } from '../../utils/constants'
import { Button, Field, InfoNote, Modal, SegmentedControl } from '../../components/ui'

type Mode = 'library' | 'custom'

interface Props {
  open: boolean
  onClose: () => void
  date: DateKey
  mealType: MealType
  entry?: FoodEntry | null
  foods: Food[]
}

const emptyCustom = {
  name: '',
  quantity: '1',
  unit: 'serving',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
  fibre: '',
  time: format(new Date(), 'HH:mm'),
  notes: '',
}

export function FoodEntryModal({ open, onClose, date, mealType: initialMeal, entry, foods }: Props) {
  const { addToast } = useApp()
  const [mode, setMode] = useState<Mode>('library')
  const [query, setQuery] = useState('')
  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(null)
  const [mealType, setMealType] = useState<MealType>(initialMeal)
  const [mealLabel, setMealLabel] = useState('')
  const [quantity, setQuantity] = useState('1')
  const [time, setTime] = useState(format(new Date(), 'HH:mm'))
  const [notes, setNotes] = useState('')
  const [custom, setCustom] = useState(emptyCustom)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    setSaving(false)
    setQuery('')
    setNotes(entry?.notes ?? '')
    setMealType(entry?.mealType ?? initialMeal)
    setMealLabel(entry?.mealLabel ?? '')
    setTime(entry?.time ?? format(new Date(), 'HH:mm'))
    if (entry) {
      setMode('custom')
      setSelectedFoodId(null)
      setQuantity(String(entry.quantity))
      setCustom({
        name: entry.name,
        quantity: String(entry.quantity),
        unit: entry.unit,
        calories: String(entry.calories),
        protein: String(entry.protein),
        carbs: String(entry.carbs),
        fat: String(entry.fat),
        fibre: String(entry.fibre),
        time: entry.time,
        notes: entry.notes ?? '',
      })
    } else {
      setMode('library')
      setSelectedFoodId(null)
      setQuantity('1')
      setCustom({ ...emptyCustom, time: format(new Date(), 'HH:mm') })
    }
  }, [open, entry, initialMeal])

  const selectedFood = foods.find((food) => food.id === selectedFoodId) ?? null

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q
      ? foods.filter(
          (food) => food.name.toLowerCase().includes(q) || food.category.toLowerCase().includes(q),
        )
      : [...foods].sort(
          (a, b) => Number(b.isFavorite) - Number(a.isFavorite) || a.name.localeCompare(b.name),
        )
    return list.slice(0, 60)
  }, [foods, query])

  const selectFood = (food: Food) => {
    setSelectedFoodId(food.id)
    setQuantity(String(food.servingSize))
  }

  const qty = Math.max(0, Number(quantity) || 0)
  const factor = selectedFood && selectedFood.servingSize > 0 ? qty / selectedFood.servingSize : 0
  const preview = selectedFood
    ? {
        calories: selectedFood.calories * factor,
        protein: selectedFood.protein * factor,
        carbs: selectedFood.carbs * factor,
        fat: selectedFood.fat * factor,
        fibre: selectedFood.fibre * factor,
      }
    : null

  const save = async () => {
    setError(null)
    if (mealType === 'custom' && !mealLabel.trim() && !entry) {
      setError('Give this custom meal a short name.')
      return
    }

    if (mode === 'library' && !entry) {
      if (!selectedFood) {
        setError('Choose a food from the library first.')
        return
      }
      if (!Number.isFinite(qty) || qty <= 0 || qty > 5000) {
        setError('Enter a quantity greater than 0 (up to 5000).')
        return
      }
      setSaving(true)
      try {
        await addFoodEntry({
          date,
          time,
          mealType,
          mealLabel: mealType === 'custom' ? mealLabel.trim() : undefined,
          foodId: selectedFood.id,
          name: selectedFood.name,
          quantity: qty,
          unit: selectedFood.servingUnit,
          calories: preview!.calories,
          protein: preview!.protein,
          carbs: preview!.carbs,
          fat: preview!.fat,
          fibre: preview!.fibre,
          notes: notes.trim() || undefined,
        })
        addToast({ title: `${selectedFood.name} added to ${MEAL_LABELS[mealType].toLowerCase()}`, message: 'Nutrition figures are estimates.', tone: 'success' })
        onClose()
      } finally {
        setSaving(false)
      }
      return
    }

    const name = custom.name.trim()
    const values = {
      calories: Number(custom.calories) || 0,
      protein: Number(custom.protein) || 0,
      carbs: Number(custom.carbs) || 0,
      fat: Number(custom.fat) || 0,
      fibre: Number(custom.fibre) || 0,
      quantity: Number(custom.quantity),
    }
    if (!name) {
      setError('Add a food name.')
      return
    }
    if (!Number.isFinite(values.quantity) || values.quantity <= 0) {
      setError('Quantity must be greater than 0.')
      return
    }
    if (!custom.unit.trim()) {
      setError('Add a serving unit such as piece, cup or g.')
      return
    }
    if ([values.calories, values.protein, values.carbs, values.fat, values.fibre].some((value) => value < 0 || !Number.isFinite(value))) {
      setError('Nutrition values cannot be negative.')
      return
    }
    if (values.calories > 20000 || values.protein > 1000 || values.carbs > 2000 || values.fat > 1000 || values.fibre > 500) {
      setError('One of these values looks unusually large. Please double-check it.')
      return
    }

    setSaving(true)
    try {
      if (entry) {
        await updateFoodEntry(entry.id, {
          name,
          quantity: values.quantity,
          unit: custom.unit.trim(),
          calories: values.calories,
          protein: values.protein,
          carbs: values.carbs,
          fat: values.fat,
          fibre: values.fibre,
          mealType,
          mealLabel: mealType === 'custom' ? mealLabel.trim() || entry.mealLabel : undefined,
          time: custom.time,
          notes: custom.notes.trim() || undefined,
        })
        addToast({ title: 'Food entry updated', tone: 'success' })
      } else {
        await addFoodEntry({
          date,
          time: custom.time,
          mealType,
          mealLabel: mealType === 'custom' ? mealLabel.trim() : undefined,
          name,
          quantity: values.quantity,
          unit: custom.unit.trim(),
          calories: values.calories,
          protein: values.protein,
          carbs: values.carbs,
          fat: values.fat,
          fibre: values.fibre,
          notes: custom.notes.trim() || undefined,
        })
        addToast({ title: `${name} added`, message: 'Nutrition figures are estimates.', tone: 'success' })
      }
      onClose()
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={entry ? 'Edit food entry' : 'Add food'}
      description={`${format(new Date(`${date}T12:00:00`), 'EEEE, d MMMM')} · values are estimates`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={() => void save()} loading={saving} icon={Check}>
            {entry ? 'Save changes' : 'Add to diary'}
          </Button>
        </>
      }
    >
      {!entry && (
        <SegmentedControl
          ariaLabel="How would you like to add food?"
          value={mode}
          onChange={(value) => {
            setMode(value)
            setError(null)
          }}
          options={[
            { value: 'library', label: 'Food library', icon: Search },
            { value: 'custom', label: 'Quick custom entry', icon: UtensilsCrossed },
          ]}
          className="mb-5"
        />
      )}

      {mode === 'library' && !entry ? (
        <div className="space-y-4">
          {selectedFood ? (
            <div className="rounded-2xl border border-app bg-surface-2 p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-app">{selectedFood.name}</p>
                  <p className="mt-0.5 text-xs text-muted">
                    1 serving = {selectedFood.servingSize} {selectedFood.servingUnit} · {Math.round(selectedFood.calories)} kcal · {selectedFood.category}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={async () => {
                      await toggleFavoriteFood(selectedFood.id)
                      addToast({
                        title: selectedFood.isFavorite ? 'Removed from favourites' : 'Saved to favourites',
                        tone: 'success',
                      })
                    }}
                    className={`btn-icon h-8 w-8 ${selectedFood.isFavorite ? 'text-amber-500' : ''}`}
                    aria-label={selectedFood.isFavorite ? 'Remove from favourites' : 'Save to favourites'}
                    title="Favourite"
                  >
                    <Star size={16} fill={selectedFood.isFavorite ? 'currentColor' : 'none'} />
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedFoodId(null)}
                    className="text-xs font-semibold text-primary-app"
                  >
                    Change
                  </button>
                </div>
              </div>

              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <Field label={`Quantity (${selectedFood.servingUnit})`} hint={`About ${factor.toFixed(2)} serving${factor === 1 ? '' : 's'}`}>
                  <input
                    className="input"
                    type="number"
                    min={0.1}
                    step="any"
                    value={quantity}
                    onChange={(event) => setQuantity(event.target.value)}
                    autoFocus
                  />
                </Field>
                <Field label="Meal">
                  <select className="select" value={mealType} onChange={(event) => setMealType(event.target.value as MealType)}>
                    {MEAL_ORDER.map((type) => (
                      <option key={type} value={type}>{MEAL_LABELS[type]}</option>
                    ))}
                  </select>
                </Field>
                {mealType === 'custom' && (
                  <Field label="Custom meal name" className="sm:col-span-2">
                    <input className="input" placeholder="e.g. Sunday brunch" value={mealLabel} onChange={(event) => setMealLabel(event.target.value)} />
                  </Field>
                )}
                <Field label="Time">
                  <input className="input" type="time" value={time} onChange={(event) => setTime(event.target.value)} />
                </Field>
                <Field label="Notes" optional className="sm:col-span-2">
                  <input className="input" placeholder="Homemade, extra ghee, small portion…" value={notes} onChange={(event) => setNotes(event.target.value)} />
                </Field>
              </div>

              {preview && (
                <div className="mt-4 grid grid-cols-5 gap-2 rounded-xl bg-surface p-3 text-center">
                  {[
                    ['Est. kcal', Math.round(preview.calories)],
                    ['Protein', `${preview.protein.toFixed(1)} g`],
                    ['Carbs', `${preview.carbs.toFixed(1)} g`],
                    ['Fat', `${preview.fat.toFixed(1)} g`],
                    ['Fibre', `${preview.fibre.toFixed(1)} g`],
                  ].map(([label, value]) => (
                    <div key={label}>
                      <p className="text-[10px] uppercase tracking-wide text-muted">{label}</p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">{value}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="relative">
                <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className="input pl-10"
                  placeholder="Search the food library — idli, dosa, pongal, ragi, dal…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  autoFocus
                />
              </div>
              <div className="grid max-h-[360px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                {filtered.map((food) => (
                  <button
                    key={food.id}
                    type="button"
                    onClick={() => selectFood(food)}
                    className="focus-ring flex items-center justify-between gap-3 rounded-2xl border border-app bg-surface px-3.5 py-3 text-left transition-all hover:border-lavender-300 hover:bg-surface-2"
                  >
                    <span className="min-w-0">
                      <span className="flex items-center gap-1.5 truncate text-sm font-semibold text-app">
                        {food.isFavorite && <Star size={12} className="shrink-0 fill-amber-400 text-amber-400" />}
                        {food.name}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-muted">
                        {food.servingSize} {food.servingUnit} · {food.category}
                      </span>
                    </span>
                    <span className="shrink-0 text-right">
                      <span className="block text-xs font-semibold tabular-nums text-soft">{Math.round(food.calories)} kcal</span>
                      <span className="block text-[10px] tabular-nums text-muted">{food.protein.toFixed(1)}g protein</span>
                    </span>
                  </button>
                ))}
                {filtered.length === 0 && (
                  <div className="col-span-full rounded-2xl border border-dashed border-app px-4 py-8 text-center">
                    <p className="text-sm text-muted">No foods match “{query}”.</p>
                    <button type="button" onClick={() => setMode('custom')} className="mt-2 text-xs font-semibold text-primary-app">
                      Add it as a quick custom entry
                    </button>
                  </div>
                )}
              </div>
              <InfoNote tone="neutral">
                Nutritional values are estimates for typical preparations and will vary with recipe, portion and brand. You can edit foods in the Food library.
              </InfoNote>
            </>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Food name">
              <input
                className="input"
                placeholder="e.g. Homemade ragi dosa"
                value={custom.name}
                onChange={(event) => setCustom((current) => ({ ...current, name: event.target.value }))}
                autoFocus={!entry}
              />
            </Field>
            <Field label="Meal">
              <select className="select" value={mealType} onChange={(event) => setMealType(event.target.value as MealType)}>
                {MEAL_ORDER.map((type) => (
                  <option key={type} value={type}>{MEAL_LABELS[type]}</option>
                ))}
              </select>
            </Field>
            {mealType === 'custom' && (
              <Field label="Custom meal name" className="sm:col-span-2">
                <input className="input" placeholder="e.g. Sunday brunch" value={mealLabel} onChange={(event) => setMealLabel(event.target.value)} />
              </Field>
            )}
          </div>

          <div className="rounded-2xl border border-app bg-surface-2 p-4">
            <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
              {entry ? 'Entry totals · adjust if needed' : 'Nutrition totals for this portion'}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              <Field label="Quantity">
                <input
                  className="input"
                  type="number"
                  min={0.1}
                  step="any"
                  value={custom.quantity}
                  onChange={(event) => setCustom((current) => ({ ...current, quantity: event.target.value }))}
                />
              </Field>
              <Field label="Serving unit">
                <input
                  className="input"
                  placeholder="piece, cup, g…"
                  value={custom.unit}
                  onChange={(event) => setCustom((current) => ({ ...current, unit: event.target.value }))}
                />
              </Field>
              <Field label="Estimated calories">
                <input
                  className="input"
                  type="number"
                  min={0}
                  step="any"
                  placeholder="0"
                  value={custom.calories}
                  onChange={(event) => setCustom((current) => ({ ...current, calories: event.target.value }))}
                />
              </Field>
              <Field label="Protein (g)">
                <input className="input" type="number" min={0} step="any" placeholder="0" value={custom.protein} onChange={(event) => setCustom((current) => ({ ...current, protein: event.target.value }))} />
              </Field>
              <Field label="Carbohydrates (g)">
                <input className="input" type="number" min={0} step="any" placeholder="0" value={custom.carbs} onChange={(event) => setCustom((current) => ({ ...current, carbs: event.target.value }))} />
              </Field>
              <Field label="Fat (g)">
                <input className="input" type="number" min={0} step="any" placeholder="0" value={custom.fat} onChange={(event) => setCustom((current) => ({ ...current, fat: event.target.value }))} />
              </Field>
              <Field label="Fibre (g)">
                <input className="input" type="number" min={0} step="any" placeholder="0" value={custom.fibre} onChange={(event) => setCustom((current) => ({ ...current, fibre: event.target.value }))} />
              </Field>
              <Field label="Time">
                <input className="input" type="time" value={custom.time} onChange={(event) => setCustom((current) => ({ ...current, time: event.target.value }))} />
              </Field>
            </div>
          </div>

          <Field label="Notes" optional>
            <textarea
              className="textarea"
              rows={2}
              placeholder="Anything you'd like to remember about this meal…"
              value={custom.notes}
              onChange={(event) => setCustom((current) => ({ ...current, notes: event.target.value }))}
            />
          </Field>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">
          {error}
        </p>
      )}
    </Modal>
  )
}
