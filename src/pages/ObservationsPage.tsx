import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { startOfYear, subDays } from 'date-fns'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity,
  Check,
  ClipboardList,
  Pencil,
  Plus,
  Search,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react'
import {
  addObservation,
  addObservationCategory,
  deleteObservation,
  deleteObservationCategory,
  getObservationCategories,
  getObservationsInRange,
  updateObservation,
  updateObservationCategory,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import { getObservationTrends } from '../services/analytics'
import type { DateKey, Observation, ObservationCategory } from '../types/models'
import { CHART_PALETTE, OBSERVATION_FREQUENCIES } from '../utils/constants'
import { formatDate, toDateKey, todayKey } from '../utils/dates'
import {
  Button,
  ChartTooltip,
  ConfirmDialog,
  EmptyState,
  Field,
  InfoNote,
  Modal,
  PageHeader,
  SectionTitle,
  SegmentedControl,
} from '../components/ui'

type RangeOption = '30' | '90' | 'year'

const FREQUENCY_LABELS: Record<Observation['frequency'], string> = {
  once: 'Once',
  intermittent: 'Intermittent',
  frequent: 'Frequent',
  constant: 'Constant',
}

const CATEGORY_COLORS = ['#9671c2', '#5c8d66', '#d66a80', '#eb7c4d', '#e0a93b', '#7389a8', '#b293d6', '#d8ba8d']

interface ObservationFormState {
  categoryId: string
  date: DateKey
  intensity: number
  frequency: Observation['frequency']
  description: string
}

export function ObservationsPage() {
  const { settings, addToast } = useApp()
  const today = todayKey()
  const [searchParams, setSearchParams] = useSearchParams()
  const [rangeOption, setRangeOption] = useState<RangeOption>('90')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Observation | null>(null)
  const [form, setForm] = useState<ObservationFormState>({
    categoryId: '',
    date: today,
    intensity: 5,
    frequency: 'intermittent',
    description: '',
  })
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Observation | null>(null)
  const [categoryModalOpen, setCategoryModalOpen] = useState(false)
  const [categoryEditing, setCategoryEditing] = useState<ObservationCategory | 'new' | null>(null)
  const [categoryForm, setCategoryForm] = useState({ name: '', color: CATEGORY_COLORS[0] })
  const [categoryError, setCategoryError] = useState<string | null>(null)
  const [categoryDeleteTarget, setCategoryDeleteTarget] = useState<ObservationCategory | null>(null)
  const [categorySaving, setCategorySaving] = useState(false)
  const [filterCategory, setFilterCategory] = useState<string>('all')

  const categories = useLiveQuery(() => getObservationCategories(), [], [])

  const range = useMemo(() => {
    const end = new Date()
    if (rangeOption === 'year') return { start: startOfYear(end), end, label: `${end.getFullYear()} so far` }
    const days = Number(rangeOption)
    return { start: subDays(end, days - 1), end, label: `Last ${days} days` }
  }, [rangeOption])

  const startKey = toDateKey(range.start)
  const endKey = toDateKey(range.end)

  const observations = useLiveQuery(
    () => getObservationsInRange(startKey, endKey),
    [startKey, endKey],
    [],
  )
  const trends = useLiveQuery(() => getObservationTrends(startKey, endKey), [startKey, endKey], [])

  const categoryMap = useMemo(
    () => new Map(categories.map((category) => [category.id, category])),
    [categories],
  )

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      const first = categories[0]?.id ?? ''
      setEditing(null)
      setForm({ categoryId: first, date: today, intensity: 5, frequency: 'intermittent', description: '' })
      setFormError(null)
      setFormOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams, categories, today])

  const filteredObservations = useMemo(() => {
    const list = filterCategory === 'all' ? observations : observations.filter((entry) => entry.categoryId === filterCategory)
    return [...list].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  }, [observations, filterCategory])

  const chartData = (trends ?? []).map((trend) => ({
    name: trend.category.name,
    count: trend.count,
    avg: trend.averageIntensity !== null ? Number(trend.averageIntensity.toFixed(1)) : null,
    color: trend.category.color,
  }))

  const totalLogs = observations.length
  const recordedDays = new Set(observations.map((entry) => entry.date)).size
  const mostFrequent = trends && trends.length > 0 ? trends[0] : null
  const averageIntensity =
    observations.length > 0 ? observations.reduce((sum, entry) => sum + entry.intensity, 0) / observations.length : null

  if (!settings) return null

  const openAdd = () => {
    if (categories.length === 0) {
      addToast({ title: 'Create a category first', message: 'Observations are grouped by categories you choose.', tone: 'info' })
      setCategoryModalOpen(true)
      return
    }
    setEditing(null)
    setForm({
      categoryId: categories[0].id,
      date: today,
      intensity: 5,
      frequency: 'intermittent',
      description: '',
    })
    setFormError(null)
    setFormOpen(true)
  }

  const openEdit = (observation: Observation) => {
    setEditing(observation)
    setForm({
      categoryId: observation.categoryId,
      date: observation.date,
      intensity: observation.intensity,
      frequency: observation.frequency,
      description: observation.description,
    })
    setFormError(null)
    setFormOpen(true)
  }

  const saveObservation = async () => {
    if (!form.categoryId) {
      setFormError('Choose a category for this observation.')
      return
    }
    if (form.date > today) {
      setFormError('Choose today or an earlier date.')
      return
    }
    if (!Number.isFinite(form.intensity) || form.intensity < 1 || form.intensity > 10) {
      setFormError('Intensity should be between 1 and 10.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        categoryId: form.categoryId,
        date: form.date,
        intensity: Math.round(form.intensity),
        frequency: form.frequency,
        description: form.description.trim(),
      }
      if (editing) {
        await updateObservation(editing.id, payload)
        addToast({ title: 'Observation updated', tone: 'success' })
      } else {
        await addObservation(payload)
        addToast({ title: 'Observation saved', message: 'It will show up in your trends and reports.', tone: 'success' })
      }
      setFormOpen(false)
    } finally {
      setSaving(false)
    }
  }

  const openCategoryNew = () => {
    setCategoryEditing('new')
    setCategoryForm({ name: '', color: CATEGORY_COLORS[(categories?.length ?? 0) % CATEGORY_COLORS.length] })
    setCategoryError(null)
  }

  const openCategoryEdit = (category: ObservationCategory) => {
    setCategoryEditing(category)
    setCategoryForm({ name: category.name, color: category.color })
    setCategoryError(null)
  }

  const saveCategory = async () => {
    const name = categoryForm.name.trim()
    if (!name) {
      setCategoryError('Give this category a name.')
      return
    }
    if (categories.some((category) => category.name.toLowerCase() === name.toLowerCase() && (categoryEditing === 'new' || category.id !== categoryEditing?.id))) {
      setCategoryError('You already have a category with this name.')
      return
    }
    setCategorySaving(true)
    try {
      if (categoryEditing === 'new') {
        await addObservationCategory({ name, color: categoryForm.color, isCustom: true })
        addToast({ title: `“${name}” added to your categories`, tone: 'success' })
      } else if (categoryEditing) {
        await updateObservationCategory(categoryEditing.id, { name, color: categoryForm.color })
        addToast({ title: 'Category updated', tone: 'success' })
      }
      setCategoryEditing(null)
      setCategoryError(null)
    } finally {
      setCategorySaving(false)
    }
  }

  const activeCategory = categoryMap.get(form.categoryId)

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Personal observations"
        icon={Sparkles}
        title="Notice your own patterns"
        subtitle="Track anything you would like to understand better — in your own words and your own categories. Bloom keeps these observations private and never interprets what they mean."
        actions={
          <>
            <Button variant="secondary" icon={Settings2} onClick={() => setCategoryModalOpen(true)}>
              Categories
            </Button>
            <Button icon={Plus} onClick={openAdd}>Log observation</Button>
          </>
        }
      />

      {/* Summary */}
      <section>
        <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow mb-1">Overview</p>
            <h2 className="font-display text-xl font-semibold tracking-tight">Patterns in {range.label.toLowerCase()}</h2>
          </div>
          <SegmentedControl
            size="sm"
            ariaLabel="Observation period"
            value={rangeOption}
            onChange={setRangeOption}
            options={[
              { value: '30', label: '30 days' },
              { value: '90', label: '90 days' },
              { value: 'year', label: 'This year' },
            ]}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
          <div className="card p-4 sm:p-5">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Observations logged</p>
            <p className="stat-number mt-2 text-[1.8rem] font-semibold leading-none">{totalLogs}</p>
            <p className="mt-2 text-xs text-muted">{recordedDays} {recordedDays === 1 ? 'day' : 'days'} with a note in this period</p>
          </div>
          <div className="card p-4 sm:p-5">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Most logged</p>
            <p className="mt-2 truncate font-display text-xl font-semibold leading-tight">
              {mostFrequent ? mostFrequent.category.name : '—'}
            </p>
            <p className="mt-2 text-xs text-muted">
              {mostFrequent ? `${mostFrequent.count} ${mostFrequent.count === 1 ? 'entry' : 'entries'} in this period` : 'Nothing recorded yet'}
            </p>
          </div>
          <div className="card p-4 sm:p-5">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Average intensity</p>
            <p className="stat-number mt-2 text-[1.8rem] font-semibold leading-none">
              {averageIntensity !== null ? averageIntensity.toFixed(1) : '—'}
              {averageIntensity !== null && <span className="ml-1 text-sm font-medium text-muted">/ 10</span>}
            </p>
            <p className="mt-2 text-xs text-muted">Across all your logged observations in this period</p>
          </div>
          <div className="card p-4 sm:p-5">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Categories in use</p>
            <p className="stat-number mt-2 text-[1.8rem] font-semibold leading-none">{trends?.length ?? 0}</p>
            <p className="mt-2 text-xs text-muted">Of {categories.length} total {categories.length === 1 ? 'category' : 'categories'} you have set up</p>
          </div>
        </div>
      </section>

      <section className="grid gap-4 lg:grid-cols-[.9fr_1.1fr]">
        {/* Trend list */}
        <div className="card p-4 sm:p-5">
          <SectionTitle title="By category" subtitle="Frequency and average intensity from your records" icon={ClipboardList} />
          {trends && trends.length > 0 ? (
            <div className="space-y-3.5">
              {trends.map((trend) => {
                const maxCount = Math.max(...trends.map((item) => item.count), 1)
                return (
                  <div key={trend.category.id}>
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="flex min-w-0 items-center gap-2 font-semibold text-app">
                        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: trend.category.color }} />
                        <span className="truncate">{trend.category.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-muted">
                        {trend.count}× · avg {trend.averageIntensity !== null ? trend.averageIntensity.toFixed(1) : '—'}/10
                      </span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                      <div
                        className="h-full rounded-full transition-all duration-700"
                        style={{ width: `${(trend.count / maxCount) * 100}%`, background: trend.category.color }}
                      />
                    </div>
                    <p className="mt-1 text-[10px] text-muted">
                      Last noted {trend.lastDate ? formatDate(trend.lastDate, 'd MMM yyyy') : '—'}
                    </p>
                  </div>
                )
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-app bg-surface-2/50 px-5 py-10 text-center">
              <Activity size={22} className="mx-auto mb-2.5 text-muted" />
              <p className="text-xs leading-relaxed text-muted">
                Nothing recorded in this period yet. When you log an observation, patterns across your categories will appear here.
              </p>
            </div>
          )}
        </div>

        {/* Chart */}
        <div className="card flex flex-col p-4 sm:p-5">
          <SectionTitle title="Observation frequency" subtitle="Number of entries per category in this period" icon={Sparkles} />
          {chartData.length > 0 ? (
            <>
              <div className="h-[250px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} layout="vertical" margin={{ top: 4, right: 16, left: 4, bottom: 0 }} barCategoryGap="28%">
                    <CartesianGrid horizontal={false} strokeDasharray="3 6" />
                    <XAxis type="number" allowDecimals={false} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" width={112} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: 'var(--surface-2)', radius: 8 }}
                      content={<ChartTooltip formatter={(value) => `${value} ${value === 1 ? 'entry' : 'entries'}`} />}
                    />
                    <Bar dataKey="count" name="Entries" radius={[3, 8, 8, 3]}>
                      {chartData.map((entry, index) => (
                        <Cell key={entry.name} fill={entry.color || CHART_PALETTE[index % CHART_PALETTE.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-2 text-[11px] leading-relaxed text-muted">
                Counts reflect only what you have logged. Bloom does not draw conclusions from these numbers — they are here to help you reflect.
              </p>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-app px-5 py-10 text-center">
              <Sparkles size={22} className="mb-2.5 text-muted" />
              <p className="max-w-xs text-xs leading-relaxed text-muted">
                Your chart will build from real observations. Try the 30-day or yearly view, or log something new.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Log list */}
      <section className="card p-4 sm:p-5">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <SectionTitle
            title="Observation log"
            subtitle={`${filteredObservations.length} ${filteredObservations.length === 1 ? 'entry' : 'entries'} in ${range.label.toLowerCase()}`}
            icon={ClipboardList}
          />
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <select
                className="select w-auto min-w-[160px] py-2 pl-8 text-xs"
                value={filterCategory}
                onChange={(event) => setFilterCategory(event.target.value)}
                aria-label="Filter observations by category"
              >
                <option value="all">All categories</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.name}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {filteredObservations.length === 0 ? (
          <EmptyState
            icon={Sparkles}
            title={filterCategory === 'all' ? 'No observations in this period' : 'Nothing in this category yet'}
            description={
              filterCategory === 'all'
                ? 'Log anything you want to keep track of in your own words — Bloom keeps it private and never assigns a meaning to it.'
                : 'Choose another period or category, or log a new observation.'
            }
            action={<Button icon={Plus} onClick={openAdd}>Log an observation</Button>}
          />
        ) : (
          <div className="space-y-2.5">
            {filteredObservations.map((observation) => {
              const category = categoryMap.get(observation.categoryId)
              const color = category?.color ?? '#9671c2'
              return (
                <article key={observation.id} className="group rounded-2xl border border-app bg-surface-2/60 p-3.5 transition-colors hover:border-[var(--border-strong)]">
                  <div className="flex items-start gap-3">
                    <span
                      className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                      style={{ background: `color-mix(in srgb, ${color} 18%, transparent)`, color }}
                      aria-hidden="true"
                    >
                      <Sparkles size={16} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                        <p className="font-semibold text-app">{category?.name ?? 'Uncategorised'}</p>
                        <span className="text-[11px] text-muted">{formatDate(observation.date, 'EEE, d MMM yyyy')}</span>
                        <span className="chip px-2 py-0.5 text-[10px]">{FREQUENCY_LABELS[observation.frequency]}</span>
                        <span className="chip px-2 py-0.5 text-[10px]">Intensity {observation.intensity}/10</span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <div className="flex flex-1 gap-0.5" aria-hidden="true">
                          {Array.from({ length: 10 }, (_, index) => (
                            <span
                              key={index}
                              className="h-1.5 flex-1 rounded-full"
                              style={{ background: index < observation.intensity ? color : 'var(--surface-3)' }}
                            />
                          ))}
                        </div>
                      </div>
                      {observation.description && (
                        <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-soft">{observation.description}</p>
                      )}
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button type="button" onClick={() => openEdit(observation)} className="btn-icon h-8 w-8" aria-label="Edit observation" title="Edit">
                        <Pencil size={14} />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(observation)} className="btn-icon h-8 w-8 hover:text-red-600" aria-label="Delete observation" title="Delete">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </section>

      <InfoNote tone="neutral">
        Personal observations are a self-reflection tool, not a medical record or diagnostic aid. Bloom does not interpret your entries or suggest causes. If a pattern worries you or affects your daily life, consider talking with a qualified healthcare professional — your log can be a helpful conversation starter.
      </InfoNote>

      {/* Add / edit observation modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit observation' : 'Log an observation'}
        description="Use your own words. There is no right or wrong way to describe what you notice."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button icon={Check} loading={saving} onClick={() => void saveObservation()}>
              {editing ? 'Save changes' : 'Save observation'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div>
            <p className="label">Category</p>
            <div className="flex flex-wrap gap-1.5">
              {categories.map((category) => {
                const active = form.categoryId === category.id
                return (
                  <button
                    key={category.id}
                    type="button"
                    onClick={() => {
                      setForm((current) => ({ ...current, categoryId: category.id }))
                      setFormError(null)
                    }}
                    aria-pressed={active}
                    className="focus-ring inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-all"
                    style={
                      active
                        ? { background: category.color, borderColor: category.color, color: '#fff' }
                        : { borderColor: 'var(--border)', background: 'var(--surface)', color: 'var(--text-soft)' }
                    }
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: active ? '#fff' : category.color }} />
                    {category.name}
                  </button>
                )
              })}
              <button
                type="button"
                onClick={() => {
                  setCategoryModalOpen(true)
                  openCategoryNew()
                }}
                className="chip text-xs"
              >
                <Plus size={12} /> New category
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Date">
              <input
                className="input"
                type="date"
                max={today}
                value={form.date}
                onChange={(event) => setForm((current) => ({ ...current, date: event.target.value || today }))}
              />
            </Field>
            <Field label="How often did you notice it?">
              <select
                className="select"
                value={form.frequency}
                onChange={(event) => setForm((current) => ({ ...current, frequency: event.target.value as Observation['frequency'] }))}
              >
                {OBSERVATION_FREQUENCIES.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </Field>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <span className="label mb-0">Intensity</span>
              <span className="text-xs font-bold tabular-nums" style={{ color: activeCategory?.color ?? 'var(--primary-strong)' }}>
                {form.intensity} / 10
              </span>
            </div>
            <div className="grid grid-cols-10 gap-1.5">
              {Array.from({ length: 10 }, (_, index) => index + 1).map((value) => {
                const active = form.intensity === value
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setForm((current) => ({ ...current, intensity: value }))}
                    aria-pressed={active}
                    className={`focus-ring h-9 rounded-lg text-xs font-semibold tabular-nums transition-all ${
                      active ? 'text-white shadow-soft' : 'bg-surface-2 text-muted hover:bg-surface-3'
                    }`}
                    style={active ? { background: activeCategory?.color ?? 'var(--primary)' } : undefined}
                  >
                    {value}
                  </button>
                )
              })}
            </div>
            <div className="mt-1.5 flex justify-between text-[10px] text-muted">
              <span>1 · Very mild</span>
              <span>10 · Most intense it has been</span>
            </div>
          </div>

          <Field label="Description" optional hint="What did you notice? Where, when, what else was happening?">
            <textarea
              className="textarea"
              rows={4}
              placeholder="Describe it in your own words…"
              value={form.description}
              maxLength={1000}
              onChange={(event) => setForm((current) => ({ ...current, description: event.target.value }))}
            />
          </Field>

          {formError && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">
              {formError}
            </p>
          )}
        </div>
      </Modal>

      {/* Category manager modal */}
      <Modal
        open={categoryModalOpen}
        onClose={() => {
          setCategoryModalOpen(false)
          setCategoryEditing(null)
          setCategoryError(null)
        }}
        title="Observation categories"
        description="Create your own categories. They are stored locally and used for logging, trends and reports."
        size="lg"
        footer={
          categoryEditing ? (
            <>
              <Button variant="ghost" onClick={() => { setCategoryEditing(null); setCategoryError(null) }}>Back</Button>
              <Button icon={Check} loading={categorySaving} onClick={() => void saveCategory()}>
                {categoryEditing === 'new' ? 'Add category' : 'Save category'}
              </Button>
            </>
          ) : (
            <>
              <Button variant="ghost" onClick={() => setCategoryModalOpen(false)}>Close</Button>
              <Button icon={Plus} onClick={openCategoryNew}>New category</Button>
            </>
          )
        }
      >
        {categoryEditing ? (
          <div className="space-y-4">
            <Field label="Category name">
              <input
                className="input"
                placeholder="e.g. Skin changes, Energy dips, Cravings"
                value={categoryForm.name}
                maxLength={40}
                onChange={(event) => {
                  setCategoryForm((current) => ({ ...current, name: event.target.value }))
                  setCategoryError(null)
                }}
                autoFocus
              />
            </Field>
            <div>
              <p className="label">Colour</p>
              <div className="flex flex-wrap gap-2">
                {CATEGORY_COLORS.map((color) => (
                  <button
                    key={color}
                    type="button"
                    onClick={() => setCategoryForm((current) => ({ ...current, color }))}
                    aria-label={`Choose colour ${color}`}
                    aria-pressed={categoryForm.color === color}
                    className={`focus-ring h-8 w-8 rounded-full transition-transform ${categoryForm.color === color ? 'scale-110 ring-2 ring-offset-2 ring-offset-[var(--surface)]' : ''}`}
                    style={{ background: color }}
                  />
                ))}
              </div>
            </div>
            <div className="rounded-2xl bg-surface-2 p-3.5">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-muted">Preview</p>
              <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white" style={{ background: categoryForm.color }}>
                <Sparkles size={12} /> {categoryForm.name.trim() || 'Category name'}
              </span>
            </div>
            {categoryError && (
              <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">
                {categoryError}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="space-y-1.5">
              {categories.map((category) => {
                const count = observations.filter((entry) => entry.categoryId === category.id).length
                return (
                  <div key={category.id} className="flex items-center justify-between gap-3 rounded-2xl border border-app bg-surface-2/60 px-3.5 py-2.5">
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: category.color }} />
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-app">{category.name}</span>
                        <span className="block text-[11px] text-muted">
                          {category.isCustom ? 'Your category' : 'Suggested'} · {count} in selected period
                        </span>
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-0.5">
                      <button type="button" onClick={() => openCategoryEdit(category)} className="btn-icon h-8 w-8" aria-label={`Edit ${category.name}`} title="Edit">
                        <Pencil size={14} />
                      </button>
                      <button type="button" onClick={() => setCategoryDeleteTarget(category)} className="btn-icon h-8 w-8 hover:text-red-600" aria-label={`Delete ${category.name}`} title="Delete">
                        <Trash2 size={14} />
                      </button>
                    </span>
                  </div>
                )
              })}
            </div>
            <InfoNote tone="neutral" className="mt-4">
              Deleting a category also removes the observations recorded under it. You can keep the category and simply stop using it instead. Suggested categories can be edited or removed just like your own.
            </InfoNote>
          </>
        )}
      </Modal>

      <ConfirmDialog
        open={Boolean(categoryDeleteTarget)}
        title={`Delete “${categoryDeleteTarget?.name}”?`}
        description={`This will permanently remove the category and all observations recorded under it (${observations.filter((entry) => entry.categoryId === categoryDeleteTarget?.id).length} in the selected period, plus any older ones). This cannot be undone.`}
        confirmLabel="Delete category & entries"
        onCancel={() => setCategoryDeleteTarget(null)}
        onConfirm={async () => {
          if (categoryDeleteTarget) {
            await deleteObservationCategory(categoryDeleteTarget.id)
            if (filterCategory === categoryDeleteTarget.id) setFilterCategory('all')
            addToast({ title: `“${categoryDeleteTarget.name}” deleted`, tone: 'success' })
          }
          setCategoryDeleteTarget(null)
        }}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this observation?"
        description={
          deleteTarget
            ? `The ${categoryMap.get(deleteTarget.categoryId)?.name ?? 'uncategorised'} observation from ${formatDate(deleteTarget.date, 'd MMM yyyy')} will be permanently removed.`
            : ''
        }
        confirmLabel="Delete observation"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteObservation(deleteTarget.id)
            addToast({ title: 'Observation deleted', tone: 'success' })
          }
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}
