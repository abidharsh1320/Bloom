import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { addDays, format, startOfYear } from 'date-fns'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  BookmarkPlus,
  BookOpen,
  Copy,
  Flame,
  History,
  Layers,
  Pencil,
  Plus,
  Salad,
  Trash2,
  UtensilsCrossed,
} from 'lucide-react'
import {
  deleteFoodEntry,
  getFoodEntriesByDate,
  getFoodEntriesInRange,
  getAllFoods,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import { nutritionSeries, sumNutrition } from '../services/analytics'
import type { DateKey, FoodEntry, MealType } from '../types/models'
import { MEAL_ICONS, MEAL_LABELS, MEAL_ORDER } from '../utils/constants'
import {
  formatDate,
  fromDateKey,
  getRange,
  toDateKey,
  todayKey,
} from '../utils/dates'
import {
  Button,
  ChartTooltip,
  ConfirmDialog,
  DateNavigator,
  InfoNote,
  PageHeader,
  SegmentedControl,
  SectionTitle,
} from '../components/ui'
import { FoodEntryModal } from '../features/nutrition/FoodEntryModal'
import { FoodLibraryModal } from '../features/nutrition/FoodLibraryModal'
import {
  DuplicateMealModal,
  MealHistoryModal,
  SaveTemplateModal,
  TemplatesModal,
} from '../features/nutrition/MealTools'

type TrendRange = 'week' | 'month' | 'year'
type TrendMetric = 'calories' | 'protein' | 'fibre'

const METRIC_META: Record<TrendMetric, { label: string; unit: string; color: string }> = {
  calories: { label: 'Calories', unit: 'kcal', color: '#9671c2' },
  protein: { label: 'Protein', unit: 'g', color: '#5c8d66' },
  fibre: { label: 'Fibre', unit: 'g', color: '#eb7c4d' },
}

function defaultMeal(): MealType {
  const hour = new Date().getHours()
  if (hour < 11) return 'breakfast'
  if (hour < 12) return 'mid-morning'
  if (hour < 15) return 'lunch'
  if (hour < 18) return 'evening'
  return 'dinner'
}

export function NutritionPage() {
  const { settings, addToast } = useApp()
  const today = todayKey()
  const [selectedDate, setSelectedDate] = useState<DateKey>(today)
  const [searchParams, setSearchParams] = useSearchParams()
  const [entryModal, setEntryModal] = useState<{ open: boolean; mealType: MealType; entry: FoodEntry | null }>({
    open: false,
    mealType: 'breakfast',
    entry: null,
  })
  const [libraryOpen, setLibraryOpen] = useState(false)
  const [templatesOpen, setTemplatesOpen] = useState(false)
  const [duplicateOpen, setDuplicateOpen] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [saveTemplateMeal, setSaveTemplateMeal] = useState<MealType | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<FoodEntry | null>(null)
  const [trendRange, setTrendRange] = useState<TrendRange>('week')
  const [trendMetric, setTrendMetric] = useState<TrendMetric>('calories')

  const foods = useLiveQuery(() => getAllFoods(), [], [])
  const entries = useLiveQuery(() => getFoodEntriesByDate(selectedDate), [selectedDate], [])
  const totals = useMemo(() => sumNutrition(entries), [entries])

  // Trend data
  const trend = useLiveQuery(async () => {
    const anchor = fromDateKey(selectedDate)
    if (trendRange === 'year') {
      const year = anchor.getFullYear()
      const yearStart = startOfYear(anchor)
      const yearEnd = new Date(year, 11, 31)
      const yearEntries = await getFoodEntriesInRange(toDateKey(yearStart), toDateKey(yearEnd))
      const monthly = Array.from({ length: 12 }, (_, month) => {
        const monthEntries = yearEntries.filter((entry) => Number(entry.date.slice(5, 7)) === month + 1)
        const recordedDays = new Set(monthEntries.map((entry) => entry.date)).size
        const monthTotals = sumNutrition(monthEntries)
        return {
          label: format(new Date(year, month, 1), 'MMM'),
          recordedDays,
          calories: recordedDays > 0 ? Math.round(monthTotals.calories / recordedDays) : null,
          protein: recordedDays > 0 ? Number((monthTotals.protein / recordedDays).toFixed(1)) : null,
          fibre: recordedDays > 0 ? Number((monthTotals.fibre / recordedDays).toFixed(1)) : null,
        }
      })
      return { points: monthly, hasData: yearEntries.length > 0, averageLabel: 'avg per recorded day, by month' }
    }
    const range = getRange(trendRange, anchor, settings?.weekStartsOn ?? 1)
    const rangeEntries = await getFoodEntriesInRange(toDateKey(range.start), toDateKey(range.end))
    const points = nutritionSeries(rangeEntries, range.start, range.end).map((point) => ({
      label: trendRange === 'week' ? point.label : format(fromDateKey(point.date), 'd'),
      recordedDays: point.recorded ? 1 : 0,
      calories: point.calories,
      protein: point.protein,
      fibre: point.fibre,
    }))
    return { points, hasData: rangeEntries.length > 0, averageLabel: 'per recorded day' }
  }, [selectedDate, trendRange, settings?.weekStartsOn], { points: [], hasData: false, averageLabel: '' })

  // Open the add modal from a query string (e.g. Quick actions).
  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setEntryModal({ open: true, mealType: defaultMeal(), entry: null })
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  if (!settings) return null

  const goals = settings.goals
  const grouped = MEAL_ORDER.map((mealType) => ({
    mealType,
    entries: entries.filter((entry) => entry.mealType === mealType),
  }))
  const goalRows = [
    { label: 'Protein', value: totals.protein, goal: goals.proteinG, color: '#5c8d66' },
    { label: 'Fibre', value: totals.fibre, goal: goals.fibreG, color: '#eb7c4d' },
  ]
  const metricMeta = METRIC_META[trendMetric]
  const trendAverage =
    trend.points.length > 0
      ? (() => {
          const values = trend.points
            .map((point) => point[trendMetric])
            .filter((value): value is number => value !== null)
          if (values.length === 0) return null
          return values.reduce((sum, value) => sum + value, 0) / values.length
        })()
      : null

  const openAdd = (mealType: MealType) => setEntryModal({ open: true, mealType, entry: null })

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Food & nutrition"
        icon={UtensilsCrossed}
        title="Your food diary"
        subtitle="Notice what nourishes you. Every nutrition figure here is an estimate, and there are no restrictive targets — only the personal references you choose."
        actions={
          <>
            <Button variant="secondary" icon={History} onClick={() => setHistoryOpen(true)}>
              History
            </Button>
            <Button variant="secondary" icon={Copy} onClick={() => setDuplicateOpen(true)}>
              Duplicate meal
            </Button>
            <Button icon={Plus} onClick={() => openAdd(defaultMeal())}>
              Add food
            </Button>
          </>
        }
      />

      {/* Date + summary */}
      <section className="grid gap-4 xl:grid-cols-[1fr_360px]">
        <div className="card p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <DateNavigator
              label={format(fromDateKey(selectedDate), 'EEE, d MMM yyyy')}
              onPrev={() => setSelectedDate(toDateKey(addDays(fromDateKey(selectedDate), -1)))}
              onNext={() => setSelectedDate(toDateKey(addDays(fromDateKey(selectedDate), 1)))}
              onToday={() => setSelectedDate(today)}
              nextDisabled={selectedDate >= today}
            />
            <div className="flex flex-wrap items-center gap-1.5">
              <button type="button" onClick={() => setLibraryOpen(true)} className="btn btn-ghost px-2.5 py-1.5 text-xs">
                <BookOpen size={14} /> Food library
              </button>
              <button type="button" onClick={() => setTemplatesOpen(true)} className="btn btn-ghost px-2.5 py-1.5 text-xs">
                <Layers size={14} /> Combos
              </button>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-[1.2fr_repeat(4,1fr)]">
            <div className="rounded-2xl bg-gradient-lavender p-4 text-white">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-white/75">Estimated energy</p>
              <p className="stat-number mt-1 text-[2.1rem] font-semibold leading-none">{entries.length > 0 ? Math.round(totals.calories) : '—'}</p>
              <p className="mt-1 text-[11px] text-white/80">{entries.length > 0 ? `kcal from ${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}` : 'no meals logged on this day yet'}</p>
              <p className="mt-3 text-[10px] leading-relaxed text-white/70">No universal calorie target. Nourishment is more than a number.</p>
            </div>
            {[
              { label: 'Protein', value: entries.length > 0 ? `${totals.protein.toFixed(1)} g` : '—', tone: 'text-sage-700 dark:text-sage-300' },
              { label: 'Carbs', value: entries.length > 0 ? `${totals.carbs.toFixed(1)} g` : '—', tone: 'text-lavender-700 dark:text-lavender-200' },
              { label: 'Fat', value: entries.length > 0 ? `${totals.fat.toFixed(1)} g` : '—', tone: 'text-peach-700 dark:text-peach-200' },
              { label: 'Fibre', value: entries.length > 0 ? `${totals.fibre.toFixed(1)} g` : '—', tone: 'text-blush-700 dark:text-blush-200' },
            ].map((macro) => (
              <div key={macro.label} className="flex flex-col justify-center rounded-2xl bg-surface-2 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">{macro.label}</p>
                <p className={`stat-number mt-1.5 text-xl font-semibold leading-none ${macro.tone}`}>{macro.value}</p>
              </div>
            ))}
          </div>

          <div className="mt-4 grid gap-4 rounded-2xl border border-app p-4 sm:grid-cols-2">
            {goalRows.map((row) => {
              const percent = row.goal > 0 ? Math.min(100, (row.value / row.goal) * 100) : 0
              return (
                <div key={row.label}>
                  <div className="mb-1.5 flex items-center justify-between text-xs">
                    <span className="font-semibold text-soft">{row.label} · personal reference</span>
                    <span className="tabular-nums text-muted">
                      <span className="font-semibold text-app">{entries.length > 0 ? `${row.value.toFixed(1)} g` : '—'}</span> of {row.goal} g
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-3">
                    <div className="h-full rounded-full transition-all duration-700" style={{ width: `${percent}%`, background: row.color }} />
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {/* Trend card */}
        <div className="card flex flex-col p-4 sm:p-5">
          <div className="mb-3 flex items-start justify-between gap-2">
            <div>
              <p className="eyebrow mb-1">Nutrition trend</p>
              <h2 className="font-display text-xl font-semibold tracking-tight">
                {trendAverage !== null
                  ? `${trendMetric === 'calories' ? Math.round(trendAverage) : trendAverage.toFixed(1)} ${metricMeta.unit}`
                  : 'No data yet'}
              </h2>
              <p className="text-[11px] text-muted">{trend.averageLabel} · {metricMeta.label.toLowerCase()}</p>
            </div>
            <select
              className="select w-auto py-1.5 text-xs"
              value={trendRange}
              onChange={(event) => setTrendRange(event.target.value as TrendRange)}
              aria-label="Trend period"
            >
              <option value="week">This week</option>
              <option value="month">This month</option>
              <option value="year">This year</option>
            </select>
          </div>

          {trend.hasData ? (
            <>
              <div className="h-[148px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={trend.points} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
                    <defs>
                      <linearGradient id="nutrition-fill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor={metricMeta.color} stopOpacity={0.32} />
                        <stop offset="100%" stopColor={metricMeta.color} stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} strokeDasharray="3 6" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={18} />
                    <YAxis axisLine={false} tickLine={false} width={38} />
                    <Tooltip
                      content={
                        <ChartTooltip
                          formatter={(value) =>
                            value === null || value === undefined ? 'No record' : `${value} ${metricMeta.unit}`
                          }
                        />
                      }
                    />
                    <Area
                      type="monotone"
                      dataKey={trendMetric}
                      name={metricMeta.label}
                      stroke={metricMeta.color}
                      strokeWidth={2.5}
                      fill="url(#nutrition-fill)"
                      connectNulls={false}
                      dot={{ r: 2.5, strokeWidth: 0, fill: metricMeta.color }}
                      activeDot={{ r: 4 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3">
                <SegmentedControl
                  size="sm"
                  ariaLabel="Nutrition metric"
                  value={trendMetric}
                  onChange={setTrendMetric}
                  options={[
                    { value: 'calories', label: 'Calories' },
                    { value: 'protein', label: 'Protein' },
                    { value: 'fibre', label: 'Fibre' },
                  ]}
                />
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-muted">
                Only days with food records are plotted. Gaps mean no record — never zero.
              </p>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-app px-4 py-6 text-center">
              <Flame size={22} className="mb-2 text-muted" />
              <p className="text-xs leading-relaxed text-muted">
                No meals recorded in this period yet. Your trend will grow from real entries only.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Meal sections */}
      <section>
        <SectionTitle
          title="Meals"
          subtitle={`${formatDate(selectedDate, 'EEEE, d MMMM')} · tap a meal to add food`}
          icon={Salad}
        />
        <div className="grid gap-4 lg:grid-cols-2">
          {grouped.map(({ mealType, entries: mealEntries }) => {
            const mealTotals = sumNutrition(mealEntries)
            const customLabel = mealEntries.find((entry) => entry.mealLabel)?.mealLabel
            return (
              <article key={mealType} className="card flex flex-col p-4 sm:p-5">
                <div className="mb-3 flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-surface-2 text-lg" aria-hidden="true">
                      {MEAL_ICONS[mealType]}
                    </span>
                    <div>
                      <h3 className="font-display text-lg font-semibold leading-tight">
                        {mealType === 'custom' && customLabel ? customLabel : MEAL_LABELS[mealType]}
                      </h3>
                      <p className="text-[11px] text-muted">
                        {mealEntries.length === 0
                          ? 'Nothing logged'
                          : `${mealEntries.length} ${mealEntries.length === 1 ? 'item' : 'items'} · ${Math.round(mealTotals.calories)} kcal est.`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {mealEntries.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setSaveTemplateMeal(mealType)}
                        className="btn-icon h-8 w-8"
                        title="Save as combination"
                        aria-label={`Save ${MEAL_LABELS[mealType]} as a combination`}
                      >
                        <BookmarkPlus size={15} />
                      </button>
                    )}
                    <Button size="sm" variant="soft" icon={Plus} onClick={() => openAdd(mealType)}>
                      Add
                    </Button>
                  </div>
                </div>

                {mealEntries.length === 0 ? (
                  <button
                    type="button"
                    onClick={() => openAdd(mealType)}
                    className="focus-ring flex flex-1 items-center justify-center gap-2 rounded-2xl border border-dashed border-app bg-surface-2/40 px-4 py-5 text-xs text-muted transition-colors hover:border-lavender-300 hover:text-primary-app"
                  >
                    <Plus size={14} /> Add something to {MEAL_LABELS[mealType].toLowerCase()}
                  </button>
                ) : (
                  <div className="space-y-1.5">
                    {mealEntries.map((entry) => (
                      <div key={entry.id} className="group flex items-start gap-2 rounded-xl px-2 py-2 transition-colors hover:bg-surface-2">
                        <span className="mt-0.5 w-10 shrink-0 text-[10px] font-medium tabular-nums text-muted">{entry.time}</span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-app">{entry.name}</p>
                          <p className="text-[11px] text-muted">
                            {entry.quantity} {entry.unit} · P {entry.protein.toFixed(1)}g · C {entry.carbs.toFixed(1)}g · F {entry.fat.toFixed(1)}g · Fibre {entry.fibre.toFixed(1)}g
                          </p>
                          {entry.notes && <p className="mt-0.5 truncate text-[11px] italic text-muted">“{entry.notes}”</p>}
                        </div>
                        <span className="mt-0.5 shrink-0 text-xs font-semibold tabular-nums text-soft">{Math.round(entry.calories)} kcal</span>
                        <div className="flex shrink-0 items-center gap-0.5 sm:opacity-0 sm:transition-opacity sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
                          <button
                            type="button"
                            onClick={() => setEntryModal({ open: true, mealType: entry.mealType, entry })}
                            className="btn-icon h-7 w-7"
                            aria-label={`Edit ${entry.name}`}
                          >
                            <Pencil size={13} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(entry)}
                            className="btn-icon h-7 w-7 hover:text-red-600"
                            aria-label={`Delete ${entry.name}`}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                    {mealEntries.length > 1 && (
                      <div className="mt-2 flex items-center justify-between border-t border-app px-2 pt-2 text-[11px] text-muted">
                        <span>Protein {mealTotals.protein.toFixed(1)} g · Carbs {mealTotals.carbs.toFixed(1)} g · Fat {mealTotals.fat.toFixed(1)} g</span>
                        <span className="font-semibold tabular-nums text-soft">{Math.round(mealTotals.calories)} kcal</span>
                      </div>
                    )}
                  </div>
                )}
              </article>
            )
          })}
        </div>
      </section>

      <InfoNote tone="neutral">
        Nutrition values are estimates based on typical preparations, portion sizes and brands. They are a gentle reference, not a prescription. If you follow specific dietary guidance, your own care team can help you interpret them.
      </InfoNote>

      {/* Modals */}
      <FoodEntryModal
        open={entryModal.open}
        onClose={() => setEntryModal((current) => ({ ...current, open: false }))}
        date={selectedDate}
        mealType={entryModal.mealType}
        entry={entryModal.entry}
        foods={foods}
      />
      <FoodLibraryModal open={libraryOpen} onClose={() => setLibraryOpen(false)} />
      <TemplatesModal open={templatesOpen} onClose={() => setTemplatesOpen(false)} date={selectedDate} />
      <DuplicateMealModal open={duplicateOpen} onClose={() => setDuplicateOpen(false)} targetDate={selectedDate} />
      <MealHistoryModal
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
      />
      {saveTemplateMeal && (
        <SaveTemplateModal
          open={Boolean(saveTemplateMeal)}
          onClose={() => setSaveTemplateMeal(null)}
          entries={entries.filter((entry) => entry.mealType === saveTemplateMeal)}
          mealType={saveTemplateMeal}
          mealLabel={entries.find((entry) => entry.mealType === saveTemplateMeal && entry.mealLabel)?.mealLabel}
        />
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name ?? 'this entry'}?`}
        description="This removes the item from your food diary for this day. Your food library is not affected."
        confirmLabel="Delete entry"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteFoodEntry(deleteTarget.id)
            addToast({ title: 'Food entry deleted', tone: 'success' })
          }
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}
