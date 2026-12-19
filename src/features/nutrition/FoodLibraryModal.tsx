import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import {
  ArrowLeft,
  Check,
  Pencil,
  Plus,
  Search,
  Star,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import {
  addFood,
  deleteFood,
  getAllFoods,
  toggleFavoriteFood,
  updateFood,
} from '../../database/repositories'
import { useApp } from '../../context/AppContext'
import type { Food } from '../../types/models'
import { Button, ConfirmDialog, Field, InfoNote, Modal, SegmentedControl } from '../../components/ui'

interface FoodFormState {
  name: string
  category: string
  servingSize: string
  servingUnit: string
  calories: string
  protein: string
  carbs: string
  fat: string
  fibre: string
}

const emptyForm: FoodFormState = {
  name: '',
  category: 'Custom',
  servingSize: '1',
  servingUnit: 'serving',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
  fibre: '',
}

const CATEGORY_SUGGESTIONS = [
  'Breakfast',
  'Grains',
  'Meals',
  'Protein',
  'Dairy',
  'Vegetable',
  'Fruit',
  'Snacks',
  'Nuts',
  'Beverages',
  'Fats',
  'Custom',
]

function toForm(food: Food): FoodFormState {
  return {
    name: food.name,
    category: food.category,
    servingSize: String(food.servingSize),
    servingUnit: food.servingUnit,
    calories: String(food.calories),
    protein: String(food.protein),
    carbs: String(food.carbs),
    fat: String(food.fat),
    fibre: String(food.fibre),
  }
}

export function FoodLibraryModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { addToast } = useApp()
  const foods = useLiveQuery(() => getAllFoods(), [], [])
  const [filter, setFilter] = useState<'all' | 'favorites' | 'custom'>('all')
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<Food | 'new' | null>(null)
  const [form, setForm] = useState<FoodFormState>(emptyForm)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Food | null>(null)

  useEffect(() => {
    if (!open) {
      setEditing(null)
      setQuery('')
      setFilter('all')
      setError(null)
    }
  }, [open])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return foods.filter((food) => {
      if (filter === 'favorites' && !food.isFavorite) return false
      if (filter === 'custom' && !food.isCustom) return false
      if (q && !food.name.toLowerCase().includes(q) && !food.category.toLowerCase().includes(q)) return false
      return true
    })
  }, [foods, filter, query])

  const startEdit = (food: Food | 'new') => {
    setEditing(food)
    setForm(food === 'new' ? emptyForm : toForm(food))
    setError(null)
  }

  const validate = () => {
    if (!form.name.trim()) return 'Add a food name.'
    const serving = Number(form.servingSize)
    if (!Number.isFinite(serving) || serving <= 0) return 'Serving size must be greater than 0.'
    if (!form.servingUnit.trim()) return 'Add a serving unit such as piece, cup or g.'
    if (!form.category.trim()) return 'Add a category.'
    const values = [form.calories, form.protein, form.carbs, form.fat, form.fibre].map((value) => Number(value) || 0)
    if (values.some((value) => value < 0 || !Number.isFinite(value))) return 'Nutrition values cannot be negative.'
    if (values[0] > 20000 || values[1] > 1000 || values[2] > 2000 || values[3] > 1000 || values[4] > 500) {
      return 'One of these values looks unusually large. Please double-check it.'
    }
    return null
  }

  const saveFood = async () => {
    const validation = validate()
    if (validation) {
      setError(validation)
      return
    }
    setSaving(true)
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category.trim(),
        servingSize: Number(form.servingSize),
        servingUnit: form.servingUnit.trim(),
        calories: Number(form.calories) || 0,
        protein: Number(form.protein) || 0,
        carbs: Number(form.carbs) || 0,
        fat: Number(form.fat) || 0,
        fibre: Number(form.fibre) || 0,
      }
      if (editing === 'new') {
        await addFood({ ...payload, isCustom: true, isFavorite: false })
        addToast({ title: `${payload.name} added to your food library`, tone: 'success' })
      } else if (editing) {
        await updateFood(editing.id, payload)
        addToast({ title: `${payload.name} updated`, message: 'Past diary entries keep the values recorded at the time.', tone: 'success' })
      }
      setEditing(null)
      setError(null)
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={editing ? (editing === 'new' ? 'Add a custom food' : 'Edit food') : 'Food library'}
        description={
          editing
            ? 'Nutrition figures are estimates for one serving.'
            : 'Search, favourite and personalise the foods you use most.'
        }
        size="xl"
        footer={
          editing ? (
            <>
              <Button variant="ghost" icon={ArrowLeft} onClick={() => { setEditing(null); setError(null) }}>
                Back to library
              </Button>
              <Button onClick={() => void saveFood()} loading={saving} icon={Check}>
                {editing === 'new' ? 'Add to library' : 'Save food'}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={onClose}>Close</Button>
              <Button icon={Plus} onClick={() => startEdit('new')}>Add custom food</Button>
            </>
          )
        }
      >
        {editing ? (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Food name" className="sm:col-span-2">
                <input
                  className="input"
                  placeholder="e.g. Homemade oats upma"
                  value={form.name}
                  onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                  autoFocus
                />
              </Field>
              <Field label="Category">
                <input
                  className="input"
                  list="food-categories"
                  value={form.category}
                  onChange={(event) => setForm((current) => ({ ...current, category: event.target.value }))}
                />
                <datalist id="food-categories">
                  {CATEGORY_SUGGESTIONS.map((category) => (
                    <option key={category} value={category} />
                  ))}
                </datalist>
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Serving size">
                  <input
                    className="input"
                    type="number"
                    min={0.1}
                    step="any"
                    value={form.servingSize}
                    onChange={(event) => setForm((current) => ({ ...current, servingSize: event.target.value }))}
                  />
                </Field>
                <Field label="Serving unit">
                  <input
                    className="input"
                    placeholder="cup, piece, g…"
                    value={form.servingUnit}
                    onChange={(event) => setForm((current) => ({ ...current, servingUnit: event.target.value }))}
                  />
                </Field>
              </div>
            </div>

            <div className="rounded-2xl border border-app bg-surface-2 p-4">
              <p className="mb-3 text-xs font-semibold uppercase tracking-wide text-muted">
                Nutrition per serving · estimates
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
                {[
                  ['Calories (kcal)', 'calories'],
                  ['Protein (g)', 'protein'],
                  ['Carbs (g)', 'carbs'],
                  ['Fat (g)', 'fat'],
                  ['Fibre (g)', 'fibre'],
                ].map(([label, key]) => (
                  <Field key={key} label={label}>
                    <input
                      className="input"
                      type="number"
                      min={0}
                      step="any"
                      placeholder="0"
                      value={form[key as keyof FoodFormState]}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, [key]: event.target.value }))
                      }
                    />
                  </Field>
                ))}
              </div>
            </div>

            <InfoNote tone="neutral">
              Values are stored only on this device. Editing a food does not change nutrition already saved in past diary entries.
            </InfoNote>
            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">
                {error}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <SegmentedControl
                ariaLabel="Filter foods"
                value={filter}
                onChange={setFilter}
                options={[
                  { value: 'all', label: `All (${foods.length})` },
                  { value: 'favorites', label: `Favourites (${foods.filter((food) => food.isFavorite).length})` },
                  { value: 'custom', label: `My foods (${foods.filter((food) => food.isCustom).length})` },
                ]}
              />
              <div className="relative w-full sm:w-64">
                <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input
                  className="input py-2 pl-9 text-xs"
                  placeholder="Search foods…"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                />
              </div>
            </div>

            {filtered.length === 0 ? (
              <div className="rounded-3xl border border-dashed border-app px-6 py-12 text-center">
                <UtensilsCrossed size={26} className="mx-auto mb-3 text-muted" />
                <p className="font-display text-lg font-semibold">
                  {filter === 'custom' ? 'No custom foods yet' : filter === 'favorites' ? 'No favourites yet' : 'No foods found'}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-muted">
                  {filter === 'favorites'
                    ? 'Tap the star beside any food to keep it close at hand.'
                    : filter === 'custom'
                      ? 'Add your own recipes and everyday foods so they are one tap away.'
                      : 'Try another search, or add a custom food.'}
                </p>
                <Button className="mt-4" icon={Plus} onClick={() => startEdit('new')}>
                  Add custom food
                </Button>
              </div>
            ) : (
              <div className="overflow-hidden rounded-2xl border border-app">
                <div className="hidden grid-cols-[minmax(0,1fr)_90px_70px_70px_70px_70px_86px] items-center gap-2 border-b border-app bg-surface-2 px-4 py-2.5 text-[10px] font-bold uppercase tracking-wide text-muted md:grid">
                  <span>Food</span>
                  <span className="text-right">Serving</span>
                  <span className="text-right">kcal</span>
                  <span className="text-right">Protein</span>
                  <span className="text-right">Carbs</span>
                  <span className="text-right">Fat</span>
                  <span className="text-right">Actions</span>
                </div>
                <div className="max-h-[440px] divide-y divide-[var(--border)] overflow-y-auto">
                  {filtered.map((food) => (
                    <div
                      key={food.id}
                      className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-3 transition-colors hover:bg-surface-2/60 md:grid-cols-[minmax(0,1fr)_90px_70px_70px_70px_70px_86px]"
                    >
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 truncate text-sm font-semibold text-app">
                          {food.name}
                          {food.isCustom && (
                            <span className="rounded-full bg-primary-soft px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-primary-app">
                              Mine
                            </span>
                          )}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-muted">
                          {food.category} · {food.servingSize} {food.servingUnit}
                          <span className="md:hidden">
                            {' '}· {Math.round(food.calories)} kcal · P {food.protein.toFixed(1)}g · C {food.carbs.toFixed(1)}g · F {food.fat.toFixed(1)}g
                          </span>
                        </p>
                      </div>
                      <span className="hidden text-right text-xs tabular-nums text-soft md:block">
                        {food.servingSize} {food.servingUnit}
                      </span>
                      <span className="hidden text-right text-xs font-semibold tabular-nums text-app md:block">
                        {Math.round(food.calories)}
                      </span>
                      <span className="hidden text-right text-xs tabular-nums text-soft md:block">{food.protein.toFixed(1)}g</span>
                      <span className="hidden text-right text-xs tabular-nums text-soft md:block">{food.carbs.toFixed(1)}g</span>
                      <span className="hidden text-right text-xs tabular-nums text-soft md:block">{food.fat.toFixed(1)}g</span>
                      <div className="flex items-center justify-end gap-0.5">
                        <button
                          type="button"
                          onClick={() => void toggleFavoriteFood(food.id)}
                          className={`btn-icon h-8 w-8 ${food.isFavorite ? 'text-amber-500' : ''}`}
                          aria-label={food.isFavorite ? `Remove ${food.name} from favourites` : `Favourite ${food.name}`}
                          title="Favourite"
                        >
                          <Star size={15} fill={food.isFavorite ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(food)}
                          className="btn-icon h-8 w-8"
                          aria-label={`Edit ${food.name}`}
                          title="Edit"
                        >
                          <Pencil size={15} />
                        </button>
                        {food.isCustom && (
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(food)}
                            className="btn-icon h-8 w-8 hover:text-red-600"
                            aria-label={`Delete ${food.name}`}
                            title="Delete"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              Showing {filtered.length} of {foods.length} foods. Built-in values are typical estimates; edit any food to match how you prepare it.
            </p>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name ?? 'this food'}?`}
        description="It will be removed from your food library. Diary entries already recorded with it will stay intact."
        confirmLabel="Delete food"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteFood(deleteTarget.id)
            addToast({ title: `${deleteTarget.name} deleted`, tone: 'success' })
          }
          setDeleteTarget(null)
        }}
      />
    </>
  )
}
