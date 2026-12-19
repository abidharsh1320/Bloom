import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { addDays, endOfYear, format, startOfYear, subMonths } from 'date-fns'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Check,
  Droplets,
  Pencil,
  Plus,
  Settings2,
  Trash2,
  Waves,
} from 'lucide-react'
import {
  addWater,
  deleteWater,
  getWaterByDate,
  getWaterInRange,
  updateWater,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import { getPeriodSummary } from '../services/analytics'
import type { DateKey, WaterEntry } from '../types/models'
import {
  formatDate,
  formatMonth,
  fromDateKey,
  getLastNDays,
  getRange,
  toDateKey,
  todayKey,
} from '../utils/dates'
import {
  Button,
  ChartTooltip,
  ConfirmDialog,
  DateNavigator,
  Field,
  InfoNote,
  Modal,
  PageHeader,
  SectionTitle,
  SegmentedControl,
  StatCard,
} from '../components/ui'

type HistoryTab = 'week' | 'month' | 'year'

export function HydrationPage() {
  const { settings, updateSettings, addToast } = useApp()
  const today = todayKey()
  const [selectedDate, setSelectedDate] = useState<DateKey>(today)
  const [searchParams, setSearchParams] = useSearchParams()
  const [historyTab, setHistoryTab] = useState<HistoryTab>('week')
  const [amount, setAmount] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [addForm, setAddForm] = useState({ date: today, time: format(new Date(), 'HH:mm'), amount: '' })
  const [editEntry, setEditEntry] = useState<WaterEntry | null>(null)
  const [editForm, setEditForm] = useState({ time: '', amount: '' })
  const [deleteTarget, setDeleteTarget] = useState<WaterEntry | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [settingsForm, setSettingsForm] = useState({ goal: '2000', glass: '250', bottle: '750' })
  const [error, setError] = useState<string | null>(null)

  const entries = useLiveQuery(() => getWaterByDate(selectedDate), [selectedDate], [])
  const total = entries.reduce((sum, entry) => sum + entry.amountMl, 0)
  const goal = settings?.goals.waterMl ?? 2000
  const percent = goal > 0 ? (total / goal) * 100 : 0

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setAddOpen(true)
      setAddForm({ date: selectedDate, time: format(new Date(), 'HH:mm'), amount: '' })
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams, selectedDate])

  const history = useLiveQuery(async () => {
    const now = new Date()
    if (historyTab === 'year') {
      const year = now.getFullYear()
      const start = startOfYear(now)
      const end = endOfYear(now)
      const all = await getWaterInRange(toDateKey(start), toDateKey(end))
      const points = Array.from({ length: 12 }, (_, month) => {
        const monthEntries = all.filter((entry) => Number(entry.date.slice(5, 7)) === month + 1)
        const days = new Set(monthEntries.map((entry) => entry.date)).size
        return {
          label: format(new Date(year, month, 1), 'MMM'),
          value: days > 0 ? Number((monthEntries.reduce((sum, entry) => sum + entry.amountMl, 0) / 1000).toFixed(1)) : null,
        }
      })
      return { points, unit: 'L total', hasData: all.length > 0, average: null as number | null }
    }
    if (historyTab === 'month') {
      const range = getRange('month', now, settings?.weekStartsOn ?? 1)
      const all = await getWaterInRange(toDateKey(range.start), toDateKey(range.end))
      const byDate = new Map<DateKey, number>()
      for (const entry of all) byDate.set(entry.date, (byDate.get(entry.date) ?? 0) + entry.amountMl)
      const days = Array.from({ length: range.end.getDate() }, (_, index) => {
        const date = new Date(now.getFullYear(), now.getMonth(), index + 1)
        const key = toDateKey(date)
        return { label: String(index + 1), value: byDate.has(key) ? byDate.get(key)! : null }
      })
      const avg = byDate.size > 0 ? all.reduce((sum, entry) => sum + entry.amountMl, 0) / byDate.size : null
      return { points: days, unit: 'ml', hasData: all.length > 0, average: avg }
    }
    const keys = getLastNDays(7)
    const all = await getWaterInRange(keys[0], keys[6])
    const byDate = new Map<DateKey, number>()
    for (const entry of all) byDate.set(entry.date, (byDate.get(entry.date) ?? 0) + entry.amountMl)
    const points = keys.map((key) => ({
      label: format(fromDateKey(key), 'EEE'),
      value: byDate.has(key) ? byDate.get(key)! : null,
    }))
    const avg = byDate.size > 0 ? all.reduce((sum, entry) => sum + entry.amountMl, 0) / byDate.size : null
    return { points, unit: 'ml', hasData: all.length > 0, average: avg }
  }, [historyTab, today, settings?.weekStartsOn])

  const monthComparison = useLiveQuery(async () => {
    const now = new Date()
    const current = await getPeriodSummary(getRange('month', now, settings?.weekStartsOn ?? 1))
    const previous = await getPeriodSummary(getRange('month', subMonths(now, 1), settings?.weekStartsOn ?? 1))
    return { current, previous }
  }, [today, settings?.weekStartsOn])

  if (!settings) return null

  const quickAdd = async (ml: number) => {
    if (!Number.isFinite(ml) || ml <= 0 || ml > 5000) {
      addToast({ title: 'Enter an amount between 1 and 5000 ml', tone: 'warning' })
      return
    }
    await addWater({ date: selectedDate, time: format(new Date(), 'HH:mm'), amountMl: Math.round(ml) })
    addToast({ title: `${Math.round(ml)} ml logged`, message: 'Every sip counts.', tone: 'success' })
  }

  const saveCustomAdd = async () => {
    const ml = Number(addForm.amount)
    if (!Number.isFinite(ml) || ml <= 0 || ml > 5000) {
      setError('Enter an amount between 1 and 5000 ml.')
      return
    }
    await addWater({ date: addForm.date, time: addForm.time, amountMl: Math.round(ml) })
    addToast({ title: `${Math.round(ml)} ml logged`, tone: 'success' })
    setAddOpen(false)
    setSelectedDate(addForm.date)
  }

  const openAdd = (date = selectedDate) => {
    setAddForm({ date, time: format(new Date(), 'HH:mm'), amount: amount || '' })
    setError(null)
    setAddOpen(true)
  }

  const openEdit = (entry: WaterEntry) => {
    setEditEntry(entry)
    setEditForm({ time: entry.time, amount: String(entry.amountMl) })
    setError(null)
  }

  const saveEdit = async () => {
    if (!editEntry) return
    const ml = Number(editForm.amount)
    if (!Number.isFinite(ml) || ml <= 0 || ml > 5000) {
      setError('Enter an amount between 1 and 5000 ml.')
      return
    }
    await updateWater(editEntry.id, { amountMl: Math.round(ml), time: editForm.time })
    addToast({ title: 'Water entry updated', tone: 'success' })
    setEditEntry(null)
  }

  const openSettings = () => {
    setSettingsForm({
      goal: String(settings.goals.waterMl),
      glass: String(settings.glassSizeMl),
      bottle: String(settings.bottleSizeMl),
    })
    setError(null)
    setSettingsOpen(true)
  }

  const saveSettings = async () => {
    const goalValue = Number(settingsForm.goal)
    const glassValue = Number(settingsForm.glass)
    const bottleValue = Number(settingsForm.bottle)
    if (goalValue < 0 || goalValue > 10000) return setError('Goal should be between 0 and 10000 ml.')
    if (glassValue <= 0 || glassValue > 5000 || bottleValue <= 0 || bottleValue > 5000) {
      return setError('Glass and bottle sizes should be between 1 and 5000 ml.')
    }
    await updateSettings({
      goals: { ...settings.goals, waterMl: Math.round(goalValue) },
      glassSizeMl: Math.round(glassValue),
      bottleSizeMl: Math.round(bottleValue),
    })
    addToast({ title: 'Hydration preferences saved', tone: 'success' })
    setSettingsOpen(false)
  }

  const tabUnit = history?.unit ?? 'ml'

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Hydration"
        icon={Droplets}
        title="A little water, a little care"
        subtitle="Log what you drink in a way that fits your day. Your goal is personal — Bloom never assumes one target works for everyone."
        actions={
          <>
            <Button variant="secondary" icon={Settings2} onClick={openSettings}>Goals & sizes</Button>
            <Button icon={Plus} onClick={() => openAdd()}>Add water</Button>
          </>
        }
      />

      <section className="grid gap-4 lg:grid-cols-[1.05fr_.95fr]">
        {/* Today's hydration */}
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-app px-4 py-3.5 sm:px-5">
            <DateNavigator
              label={format(fromDateKey(selectedDate), 'EEE, d MMM')}
              onPrev={() => setSelectedDate(toDateKey(addDays(fromDateKey(selectedDate), -1)))}
              onNext={() => setSelectedDate(toDateKey(addDays(fromDateKey(selectedDate), 1)))}
              onToday={() => setSelectedDate(today)}
              nextDisabled={selectedDate >= today}
            />
            <span className="chip">Goal {goal} ml</span>
          </div>
          <div className="p-5 sm:p-6">
            <div className="flex flex-col items-center gap-5 sm:flex-row sm:gap-7">
              <div className="relative flex h-44 w-44 shrink-0 items-center justify-center" aria-label={`${Math.round(percent)} percent of hydration goal`}>
                <svg viewBox="0 0 160 160" className="absolute inset-0 h-full w-full -rotate-90" aria-hidden="true">
                  <circle cx="80" cy="80" r="68" fill="none" stroke="var(--surface-3)" strokeWidth="11" />
                  <circle
                    cx="80"
                    cy="80"
                    r="68"
                    fill="none"
                    stroke="url(#water-ring)"
                    strokeWidth="11"
                    strokeLinecap="round"
                    strokeDasharray={2 * Math.PI * 68}
                    strokeDashoffset={2 * Math.PI * 68 * (1 - Math.min(1, Math.max(0, percent / 100)))}
                    style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.7,.3,1)' }}
                  />
                  <defs>
                    <linearGradient id="water-ring" x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#7cc0e8" />
                      <stop offset="100%" stopColor="#5f8fc9" />
                    </linearGradient>
                  </defs>
                </svg>
                <div className="relative z-10 text-center">
                  <Droplets size={24} className="mx-auto mb-1 text-sky-500" />
                  <p className="stat-number text-3xl font-semibold leading-none">{entries.length > 0 ? total : '—'}</p>
                  <p className="mt-1 text-[11px] font-medium text-muted">of {goal} ml personal goal</p>
                  <p className="mt-0.5 text-[10px] font-semibold text-sky-600 dark:text-sky-300">{entries.length > 0 ? `${Math.round(percent)}%` : 'nothing logged yet'}</p>
                </div>
              </div>

              <div className="w-full min-w-0 flex-1">
                <p className="text-sm font-semibold text-app">
                  {goal === 0
                    ? 'No goal set — just notice your rhythm.'
                    : percent >= 100
                      ? 'You reached your personal goal for today.'
                      : percent >= 50
                        ? 'A gentle pace. Keep listening to your thirst.'
                        : total === 0
                          ? 'Nothing logged yet. A glass of water is a lovely place to start.'
                          : 'You are on your way — no rush.'}
                </p>
                <p className="mt-1 text-xs leading-relaxed text-muted">
                  {entries.length} {entries.length === 1 ? 'entry' : 'entries'} recorded on this day. Need different amounts? Add a custom entry.
                </p>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => void quickAdd(settings.glassSizeMl)} className="btn btn-soft flex-col gap-1 py-3.5">
                    <span className="flex items-center gap-1.5"><Plus size={15} /> One glass</span>
                    <span className="text-[10px] font-medium opacity-75">{settings.glassSizeMl} ml</span>
                  </button>
                  <button type="button" onClick={() => void quickAdd(settings.bottleSizeMl)} className="btn btn-secondary flex-col gap-1 py-3.5">
                    <span className="flex items-center gap-1.5"><Plus size={15} /> One bottle</span>
                    <span className="text-[10px] font-medium text-muted">{settings.bottleSizeMl} ml</span>
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    className="input"
                    type="number"
                    min={1}
                    max={5000}
                    placeholder="Custom amount in ml"
                    value={amount}
                    onChange={(event) => setAmount(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void quickAdd(Number(amount))
                    }}
                  />
                  <Button
                    variant="secondary"
                    onClick={() => {
                      void quickAdd(Number(amount))
                      setAmount('')
                    }}
                    className="shrink-0"
                  >
                    Add
                  </Button>
                </div>
              </div>
            </div>

            {/* Entries */}
            <div className="mt-6">
              <div className="mb-2 flex items-center justify-between">
                <p className="eyebrow">Entries for this day</p>
                <button type="button" onClick={() => openAdd()} className="text-xs font-semibold text-primary-app">
                  + Custom entry
                </button>
              </div>
              {entries.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-app bg-surface-2/50 px-4 py-6 text-center text-xs text-muted">
                  No water logged yet for this day.
                </div>
              ) : (
                <div className="max-h-56 space-y-1.5 overflow-y-auto pr-1">
                  {entries.map((entry) => (
                    <div key={entry.id} className="group flex items-center gap-3 rounded-xl bg-surface-2 px-3 py-2">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-600 dark:bg-sky-900/40 dark:text-sky-300">
                        <Droplets size={15} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-semibold tabular-nums text-app">{entry.amountMl} ml</p>
                        <p className="text-[11px] text-muted">{entry.time} · {formatDate(entry.date, 'd MMM')}</p>
                      </div>
                      <button type="button" onClick={() => openEdit(entry)} className="btn-icon h-7 w-7" aria-label="Edit water entry">
                        <Pencil size={13} />
                      </button>
                      <button type="button" onClick={() => setDeleteTarget(entry)} className="btn-icon h-7 w-7 hover:text-red-600" aria-label="Delete water entry">
                        <Trash2 size={13} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* History */}
        <div className="card flex flex-col p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow mb-1">Hydration patterns</p>
              <h2 className="font-display text-xl font-semibold tracking-tight">
                {historyTab === 'week' ? 'Last 7 days' : historyTab === 'month' ? formatMonth(new Date()) : `${new Date().getFullYear()} overview`}
              </h2>
            </div>
            <SegmentedControl
              size="sm"
              ariaLabel="Hydration history period"
              value={historyTab}
              onChange={setHistoryTab}
              options={[
                { value: 'week', label: 'Week' },
                { value: 'month', label: 'Month' },
                { value: 'year', label: 'Year' },
              ]}
            />
          </div>

          {history?.hasData ? (
            <>
              <div className="h-[210px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={history.points} margin={{ top: 8, right: 6, left: -16, bottom: 0 }} barCategoryGap="24%">
                    <CartesianGrid vertical={false} strokeDasharray="3 6" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={10} />
                    <YAxis axisLine={false} tickLine={false} width={42} />
                    {historyTab !== 'year' && goal > 0 && (
                      <ReferenceLine y={goal} stroke="#5c8d66" strokeDasharray="4 4" strokeOpacity={0.7} />
                    )}
                    <Tooltip
                      cursor={{ fill: 'var(--surface-2)', radius: 8 }}
                      content={<ChartTooltip formatter={(value) => `${value} ${tabUnit}`} />}
                    />
                    <Bar dataKey="value" name="Water" radius={[7, 7, 3, 3]}>
                      {history.points.map((point, index) => (
                        <Cell key={index} fill={point.value !== null && goal > 0 && historyTab !== 'year' && point.value >= goal ? '#5c8d66' : '#7cc0e8'} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                {historyTab !== 'year' && goal > 0 && (
                  <span className="flex items-center gap-1.5">
                    <span className="h-0.5 w-4 bg-sage-500" /> Personal goal ({goal} ml)
                  </span>
                )}
                <span>Gaps are days without records, not zero.</span>
              </div>
              {history.average !== null && (
                <div className="mt-3 rounded-2xl bg-surface-2 px-3.5 py-2.5 text-xs text-soft">
                  Average on recorded days:{' '}
                  <span className="font-semibold text-app">
                    {historyTab === 'year' ? `${history.average.toFixed(1)} L` : `${Math.round(history.average)} ml`}
                  </span>
                </div>
              )}
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-app px-5 py-10 text-center">
              <Waves size={24} className="mb-2.5 text-muted" />
              <p className="text-sm font-semibold">No hydration records yet</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                Log a glass of water and your weekly, monthly and yearly history will start to take shape here.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Monthly comparison */}
      <section>
        <SectionTitle
          title="Monthly comparison"
          subtitle="This month compared with last month, using only recorded days"
          icon={Waves}
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
          <StatCard
            icon={Droplets}
            label={formatMonth(new Date())}
            value={monthComparison?.current.waterDays ? (monthComparison.current.waterMl / 1000).toFixed(1) : '—'}
            unit={monthComparison?.current.waterDays ? 'L recorded' : undefined}
            hint={monthComparison?.current.waterDays ? `On ${monthComparison.current.waterDays} recorded days` : 'No water logged this month yet.'}
            tone="sage"
          />
          <StatCard
            icon={Droplets}
            label={formatMonth(subMonths(new Date(), 1))}
            value={monthComparison?.previous.waterDays ? (monthComparison.previous.waterMl / 1000).toFixed(1) : '—'}
            unit={monthComparison?.previous.waterDays ? 'L recorded' : undefined}
            hint={monthComparison?.previous.waterDays ? `On ${monthComparison.previous.waterDays} recorded days` : 'No records for last month.'}
            tone="lavender"
          />
          <StatCard
            icon={Waves}
            label="Avg on recorded days"
            value={monthComparison?.current.waterAverageMl ? Math.round(monthComparison.current.waterAverageMl) : '—'}
            unit={monthComparison?.current.waterAverageMl ? 'ml' : undefined}
            hint={
              monthComparison?.current.waterAverageMl && monthComparison?.previous.waterAverageMl
                ? `Last month: ${Math.round(monthComparison.previous.waterAverageMl)} ml average.`
                : 'Needs records in both months to compare.'
            }
            tone="peach"
          />
          <StatCard
            icon={Droplets}
            label="Days logged"
            value={monthComparison?.current.waterDays ?? '—'}
            unit="days"
            hint={
              monthComparison?.previous.waterDays
                ? `Last month: ${monthComparison.previous.waterDays} days.`
                : 'No recorded days last month yet.'
            }
            tone="blush"
          />
        </div>
      </section>

      <InfoNote tone="neutral">
        Fluid needs vary with body size, weather, activity and health. Your goal here is simply a personal reference that you can change anytime. If a clinician has given you a specific fluid target, follow their guidance.
      </InfoNote>

      {/* Add modal */}
      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add water"
        description="Record an amount you drank."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddOpen(false)}>Cancel</Button>
            <Button icon={Check} onClick={() => void saveCustomAdd()}>Save entry</Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Amount (ml)">
            <input
              className="input"
              type="number"
              min={1}
              max={5000}
              placeholder="e.g. 300"
              value={addForm.amount}
              onChange={(event) => {
                setAddForm((current) => ({ ...current, amount: event.target.value }))
                setError(null)
              }}
              autoFocus
            />
          </Field>
          <Field label="Time">
            <input className="input" type="time" value={addForm.time} onChange={(event) => setAddForm((current) => ({ ...current, time: event.target.value }))} />
          </Field>
          <Field label="Date" className="sm:col-span-2">
            <input
              className="input"
              type="date"
              max={today}
              value={addForm.date}
              onChange={(event) => setAddForm((current) => ({ ...current, date: event.target.value || today }))}
            />
          </Field>
        </div>
        {error && <p className="mt-3 text-xs font-medium text-red-600 dark:text-red-300">{error}</p>}
      </Modal>

      {/* Edit modal */}
      <Modal
        open={Boolean(editEntry)}
        onClose={() => setEditEntry(null)}
        title="Edit water entry"
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditEntry(null)}>Cancel</Button>
            <Button icon={Check} onClick={() => void saveEdit()}>Save changes</Button>
          </>
        }
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Amount (ml)">
            <input
              className="input"
              type="number"
              min={1}
              max={5000}
              value={editForm.amount}
              onChange={(event) => {
                setEditForm((current) => ({ ...current, amount: event.target.value }))
                setError(null)
              }}
              autoFocus
            />
          </Field>
          <Field label="Time">
            <input className="input" type="time" value={editForm.time} onChange={(event) => setEditForm((current) => ({ ...current, time: event.target.value }))} />
          </Field>
        </div>
        {error && <p className="mt-3 text-xs font-medium text-red-600 dark:text-red-300">{error}</p>}
      </Modal>

      {/* Preferences modal */}
      <Modal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Hydration goals & sizes"
        description="Make the quick buttons match your everyday glass and bottle."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setSettingsOpen(false)}>Cancel</Button>
            <Button icon={Check} onClick={() => void saveSettings()}>Save preferences</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label="Daily hydration goal (ml)" hint="Set 0 if you prefer not to track against a goal.">
            <input className="input" type="number" min={0} max={10000} step={50} value={settingsForm.goal} onChange={(event) => setSettingsForm((current) => ({ ...current, goal: event.target.value }))} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Glass size (ml)">
              <input className="input" type="number" min={1} max={5000} value={settingsForm.glass} onChange={(event) => setSettingsForm((current) => ({ ...current, glass: event.target.value }))} />
            </Field>
            <Field label="Bottle size (ml)">
              <input className="input" type="number" min={1} max={5000} value={settingsForm.bottle} onChange={(event) => setSettingsForm((current) => ({ ...current, bottle: event.target.value }))} />
            </Field>
          </div>
          {error && <p className="text-xs font-medium text-red-600 dark:text-red-300">{error}</p>}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this water entry?"
        description={
          deleteTarget
            ? `${deleteTarget.amountMl} ml logged at ${deleteTarget.time} will be removed from your hydration history.`
            : ''
        }
        confirmLabel="Delete entry"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteWater(deleteTarget.id)
            addToast({ title: 'Water entry deleted', tone: 'success' })
          }
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}
