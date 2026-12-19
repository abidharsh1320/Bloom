import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import {
  addDays,
  endOfYear,
  format,
  startOfMonth,
  startOfYear,
  subMonths,
} from 'date-fns'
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
  BatteryMedium,
  BedDouble,
  Check,
  Clock,
  MoonStar,
  Pencil,
  Plus,
  Sunrise,
  Trash2,
} from 'lucide-react'
import {
  deleteSleep,
  getSleepByDate,
  getSleepInRange,
  upsertSleepForDate,
  updateSleep,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import {
  computeSleepConsistency,
  getPeriodSummary,
  sleepSeries,
} from '../services/analytics'
import type { DateKey, SleepEntry } from '../types/models'
import {
  calculateSleep,
  formatSleepDuration,
  fromDateKey,
  getRange,
  getWeekDays,
  isoToTime,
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
  ProgressRing,
  SectionTitle,
  SegmentedControl,
  StatCard,
} from '../components/ui'

type HistoryTab = 'week' | 'month' | 'year'

interface SleepFormState {
  date: DateKey
  bedtime: string
  wakeTime: string
  quality: number
  interruptions: string
  energy: number
  notes: string
}

const defaultForm = (date: DateKey): SleepFormState => ({
  date,
  bedtime: '22:30',
  wakeTime: '06:30',
  quality: 3,
  interruptions: '0',
  energy: 3,
  notes: '',
})

function ScaleInput({
  value,
  onChange,
  low,
  high,
  color = '#9671c2',
}: {
  value: number
  onChange: (value: number) => void
  low: string
  high: string
  color?: string
}) {
  return (
    <div>
      <div className="grid grid-cols-5 gap-1.5">
        {[1, 2, 3, 4, 5].map((number) => (
          <button
            key={number}
            type="button"
            onClick={() => onChange(number)}
            aria-pressed={value === number}
            className={`focus-ring rounded-xl border py-2 text-sm font-semibold tabular-nums transition-all ${
              number === value
                ? 'border-transparent text-white shadow-soft'
                : 'border-app bg-surface text-muted hover:bg-surface-2'
            }`}
            style={number === value ? { background: color } : undefined}
          >
            {number}
          </button>
        ))}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-muted">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  )
}

export function SleepPage() {
  const { settings, updateSettings, addToast } = useApp()
  const today = todayKey()
  const [selectedDate, setSelectedDate] = useState<DateKey>(today)
  const [searchParams, setSearchParams] = useSearchParams()
  const [historyTab, setHistoryTab] = useState<HistoryTab>('week')
  const [formOpen, setFormOpen] = useState(false)
  const [form, setForm] = useState<SleepFormState>(defaultForm(today))
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [goalOpen, setGoalOpen] = useState(false)
  const [goalInput, setGoalInput] = useState('8')

  const weekStartsOn = settings?.weekStartsOn ?? 1
  const sleepRef = settings?.goals.sleepHours ?? 8
  const selectedSleep = useLiveQuery(() => getSleepByDate(selectedDate), [selectedDate])

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setSelectedDate(today)
      setForm(defaultForm(today))
      setFormError(null)
      setFormOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams, today])

  const stats = useLiveQuery(async () => {
    const now = new Date()
    const [week, month, previousMonth, year] = await Promise.all([
      getPeriodSummary(getRange('week', now, weekStartsOn)),
      getPeriodSummary(getRange('month', now, weekStartsOn)),
      getPeriodSummary(getRange('month', subMonths(now, 1), weekStartsOn)),
      getPeriodSummary(getRange('year', now, weekStartsOn)),
    ])
    return { week, month, previousMonth, year }
  }, [today, weekStartsOn])

  const history = useLiveQuery(async () => {
    const now = new Date()
    if (historyTab === 'year') {
      const year = now.getFullYear()
      const entries = await getSleepInRange(toDateKey(startOfYear(now)), toDateKey(endOfYear(now)))
      const points = Array.from({ length: 12 }, (_, month) => {
        const monthEntries = entries.filter((entry) => Number(entry.date.slice(5, 7)) === month + 1)
        return {
          date: `${year}-${String(month + 1).padStart(2, '0')}-01`,
          label: format(new Date(year, month, 1), 'MMM'),
          bedtimeMinutes: null,
          hours: monthEntries.length
            ? Number((monthEntries.reduce((sum, entry) => sum + entry.durationMin, 0) / monthEntries.length / 60).toFixed(1))
            : null,
          quality: monthEntries.length
            ? Number((monthEntries.reduce((sum, entry) => sum + entry.quality, 0) / monthEntries.length).toFixed(1))
            : null,
          nights: monthEntries.length,
        }
      })
      return {
        points,
        nights: entries.length,
        consistency: computeSleepConsistency(entries),
        averageMin: entries.length ? entries.reduce((sum, entry) => sum + entry.durationMin, 0) / entries.length : null,
        hasData: entries.length > 0,
      }
    }

    const range =
      historyTab === 'week'
        ? getRange('week', now, weekStartsOn)
        : { start: startOfMonth(now), end: now }
    const entries = await getSleepInRange(toDateKey(range.start), toDateKey(range.end))
    const points = sleepSeries(entries, range.start, range.end)
    return {
      points,
      nights: entries.length,
      consistency: computeSleepConsistency(entries),
      averageMin: entries.length ? entries.reduce((sum, entry) => sum + entry.durationMin, 0) / entries.length : null,
      hasData: entries.length > 0,
    }
  }, [historyTab, today, weekStartsOn])

  // Bedtime rhythm for the week strip
  const weekStrip = useLiveQuery(async () => {
    const days = getWeekDays(new Date(), weekStartsOn)
    const entries = await getSleepInRange(toDateKey(days[0]), toDateKey(days[6]))
    const map = new Map(entries.map((entry) => [entry.date, entry]))
    return days.map((day) => {
      const key = toDateKey(day)
      const entry = map.get(key)
      return {
        date: key,
        label: format(day, 'EEEEE'),
        bedtime: entry ? format(new Date(entry.bedtime), 'HH:mm') : null,
        wake: entry ? format(new Date(entry.wakeTime), 'HH:mm') : null,
        hours: entry ? entry.durationMin / 60 : null,
      }
    })
  }, [today, weekStartsOn, selectedSleep?.id])

  const preview = useMemo(
    () => calculateSleep(form.date, form.bedtime, form.wakeTime),
    [form.date, form.bedtime, form.wakeTime],
  )

  if (!settings) return null

  const openAdd = (date = selectedDate) => {
    const existing = date === selectedDate ? selectedSleep : undefined
    if (existing) {
      openEdit(existing)
      return
    }
    setForm(defaultForm(date))
    setFormError(null)
    setFormOpen(true)
  }

  const openEdit = (entry: SleepEntry) => {
    setForm({
      date: entry.date,
      bedtime: isoToTime(entry.bedtime),
      wakeTime: isoToTime(entry.wakeTime),
      quality: entry.quality,
      interruptions: String(entry.interruptions),
      energy: entry.energy,
      notes: entry.notes ?? '',
    })
    setFormError(null)
    setFormOpen(true)
  }

  const save = async () => {
    const interruptions = Number(form.interruptions)
    if (form.date > today) {
      setFormError('Choose today or an earlier wake date.')
      return
    }
    if (!form.bedtime || !form.wakeTime) {
      setFormError('Add both a bedtime and a wake-up time.')
      return
    }
    if (preview.durationMin < 30 || preview.durationMin > 1440) {
      setFormError('Sleep duration should be between 30 minutes and 24 hours. Please check the times.')
      return
    }
    if (!Number.isFinite(interruptions) || interruptions < 0 || interruptions > 20) {
      setFormError('Night interruptions should be between 0 and 20.')
      return
    }
    setSaving(true)
    try {
      const existingOnDate = await getSleepByDate(form.date)
      const payload = {
        bedtime: preview.bedtimeISO,
        wakeTime: preview.wakeTimeISO,
        durationMin: preview.durationMin,
        quality: form.quality,
        interruptions: Math.round(interruptions),
        energy: form.energy,
        notes: form.notes.trim() || undefined,
      }
      if (existingOnDate) {
        await updateSleep(existingOnDate.id, payload)
        addToast({ title: 'Sleep log updated', tone: 'success' })
      } else {
        await upsertSleepForDate(form.date, payload)
        addToast({ title: 'Sleep logged', message: `${formatSleepDuration(preview.durationMin)} of rest recorded.`, tone: 'success' })
      }
      setFormOpen(false)
      setSelectedDate(form.date)
    } finally {
      setSaving(false)
    }
  }

  const saveGoal = async () => {
    const value = Number(goalInput)
    if (!Number.isFinite(value) || value < 0 || value > 16) {
      addToast({ title: 'Enter a sleep reference between 0 and 16 hours', tone: 'warning' })
      return
    }
    await updateSettings({ goals: { ...settings.goals, sleepHours: value } })
    addToast({ title: 'Sleep reference updated', tone: 'success' })
    setGoalOpen(false)
  }

  const selectedHours = selectedSleep ? selectedSleep.durationMin / 60 : null
  const monthQualityDelta =
    stats?.month.sleepAverageQuality !== null &&
    stats?.month.sleepAverageQuality !== undefined &&
    stats?.previousMonth.sleepAverageQuality !== null &&
    stats?.previousMonth.sleepAverageQuality !== undefined
      ? stats.month.sleepAverageQuality - stats.previousMonth.sleepAverageQuality
      : null

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Sleep & recovery"
        icon={MoonStar}
        title="Rest, noticed gently"
        subtitle="Keep a simple log of your nights to understand your own rhythm. Sleep needs vary — this is a record, not a rule."
        actions={
          <>
            <Button variant="secondary" icon={Clock} onClick={() => { setGoalInput(String(sleepRef)); setGoalOpen(true) }}>
              Reference · {sleepRef}h
            </Button>
            <Button icon={Plus} onClick={() => openAdd(today)}>Log sleep</Button>
          </>
        }
      />

      <section className="grid gap-4 lg:grid-cols-[.9fr_1.1fr]">
        {/* Selected night */}
        <div className="card p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <DateNavigator
              label={format(fromDateKey(selectedDate), 'EEE, d MMM')}
              onPrev={() => setSelectedDate(toDateKey(addDays(fromDateKey(selectedDate), -1)))}
              onNext={() => setSelectedDate(toDateKey(addDays(fromDateKey(selectedDate), 1)))}
              onToday={() => setSelectedDate(today)}
              nextDisabled={selectedDate >= today}
            />
          </div>

          {selectedSleep ? (
            <>
              <div className="flex flex-col items-center gap-5 sm:flex-row">
                <ProgressRing
                  value={sleepRef > 0 ? ((selectedSleep.durationMin / 60) / sleepRef) * 100 : null}
                  size={130}
                  stroke={10}
                  color="#7389a8"
                >
                  <span className="stat-number text-[1.35rem] font-semibold leading-none">{formatSleepDuration(selectedSleep.durationMin)}</span>
                  <span className="mt-1 text-[10px] text-muted">of {sleepRef}h reference</span>
                </ProgressRing>
                <div className="min-w-0 flex-1 text-center sm:text-left">
                  <div className="flex items-center justify-center gap-2 sm:justify-start">
                    <span className="chip"><BedDouble size={12} /> {isoToTime(selectedSleep.bedtime)}</span>
                    <span className="text-muted">→</span>
                    <span className="chip"><Sunrise size={12} /> {isoToTime(selectedSleep.wakeTime)}</span>
                  </div>
                  <p className="mt-3 font-display text-xl font-semibold leading-snug">
                    {selectedHours && selectedHours >= sleepRef ? 'A full night of rest.' : selectedHours && selectedHours >= 6 ? 'A night of rest, in its own way.' : 'However sleep came, it is information — not a score.'}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">
                    {selectedSleep.interruptions === 0 ? 'No interruptions noted.' : `${selectedSleep.interruptions} interruption${selectedSleep.interruptions === 1 ? '' : 's'} noted.`} Your sleep reference is {sleepRef} hours.
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-surface-2 p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-soft">Sleep quality</span>
                    <span className="text-xs font-bold tabular-nums text-primary-app">{selectedSleep.quality}/5</span>
                  </div>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((dot) => (
                      <span key={dot} className={`h-2 flex-1 rounded-full ${dot <= selectedSleep.quality ? 'bg-lavender-500' : 'bg-surface-3'}`} />
                    ))}
                  </div>
                </div>
                <div className="rounded-2xl bg-surface-2 p-3.5">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="flex items-center gap-1 text-[11px] font-semibold text-soft"><BatteryMedium size={13} /> Morning energy</span>
                    <span className="text-xs font-bold tabular-nums text-sage-600 dark:text-sage-300">{selectedSleep.energy}/5</span>
                  </div>
                  <div className="flex gap-1">
                    {[1, 2, 3, 4, 5].map((dot) => (
                      <span key={dot} className={`h-2 flex-1 rounded-full ${dot <= selectedSleep.energy ? 'bg-sage-500' : 'bg-surface-3'}`} />
                    ))}
                  </div>
                </div>
              </div>

              {selectedSleep.notes && (
                <p className="mt-3 rounded-2xl bg-surface-2 px-3.5 py-3 text-xs italic leading-relaxed text-soft">“{selectedSleep.notes}”</p>
              )}

              <div className="mt-4 flex gap-2">
                <Button variant="secondary" size="sm" icon={Pencil} onClick={() => openEdit(selectedSleep)} className="flex-1 justify-center">
                  Edit night
                </Button>
                <Button variant="ghost" size="sm" icon={Trash2} onClick={() => setDeleteOpen(true)} className="text-red-600 hover:bg-red-50 hover:text-red-700 dark:text-red-300 dark:hover:bg-red-900/20">
                  Delete
                </Button>
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-app bg-surface-2/40 px-5 py-10 text-center">
              <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-surface text-primary-app shadow-soft">
                <BedDouble size={23} />
              </span>
              <p className="font-display text-lg font-semibold">No sleep log for this night</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                When you wake up, add your bedtime and wake time. It takes less than a minute, and missing nights simply stay blank.
              </p>
              <Button className="mt-4" icon={Plus} onClick={() => openAdd(selectedDate)}>Log this night</Button>
            </div>
          )}

          {/* Week strip */}
          <div className="mt-5 border-t border-app pt-4">
            <p className="eyebrow mb-2.5">This week’s rhythm</p>
            <div className="grid grid-cols-7 gap-1.5">
              {(weekStrip ?? []).map((day) => (
                <div
                  key={day.date}
                  className={`rounded-xl px-1 py-2 text-center ${day.date === selectedDate ? 'bg-primary-soft' : 'bg-surface-2'}`}
                >
                  <p className="text-[10px] font-bold text-muted">{day.label}</p>
                  {day.bedtime ? (
                    <>
                      <p className="mt-1 text-[10px] font-semibold tabular-nums text-app">{day.hours?.toFixed(1)}h</p>
                      <p className="text-[9px] tabular-nums text-muted">{day.bedtime}</p>
                    </>
                  ) : (
                    <p className="mt-2 text-[10px] text-muted">—</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Trends */}
        <div className="card flex flex-col p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow mb-1">Sleep patterns</p>
              <h2 className="font-display text-xl font-semibold tracking-tight">
                {historyTab === 'week'
                  ? 'This week'
                  : historyTab === 'month'
                    ? format(new Date(), 'MMMM yyyy')
                    : `${new Date().getFullYear()} overview`}
              </h2>
            </div>
            <SegmentedControl
              size="sm"
              ariaLabel="Sleep history period"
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
              <div className="h-[218px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={history.points} margin={{ top: 8, right: 6, left: -18, bottom: 0 }} barCategoryGap="24%">
                    <CartesianGrid vertical={false} strokeDasharray="3 6" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={10} />
                    <YAxis axisLine={false} tickLine={false} width={38} />
                    {sleepRef > 0 && <ReferenceLine y={sleepRef} stroke="#5c8d66" strokeDasharray="4 4" strokeOpacity={0.7} />}
                    <Tooltip
                      cursor={{ fill: 'var(--surface-2)', radius: 8 }}
                      content={<ChartTooltip formatter={(value) => `${value} hours`} />}
                    />
                    <Bar dataKey="hours" name="Sleep" radius={[7, 7, 3, 3]}>
                      {history.points.map((point, index) => (
                        <Cell
                          key={index}
                          fill={point.hours !== null && point.hours * 60 >= (sleepRef - 0.5) * 60 ? '#7389a8' : '#b6c4d8'}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted">
                {sleepRef > 0 && <span className="flex items-center gap-1.5"><span className="h-0.5 w-4 bg-sage-500" /> Reference ({sleepRef}h)</span>}
                <span>{historyTab === 'year' ? 'Average hours per recorded night, by month.' : 'Bars show hours slept; gaps mean no record.'}</span>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-app px-5 py-10 text-center">
              <MoonStar size={24} className="mb-2.5 text-muted" />
              <p className="text-sm font-semibold">No sleep records in this period</p>
              <p className="mt-1 max-w-xs text-xs leading-relaxed text-muted">
                Log a night to begin seeing your personal sleep patterns here. Bloom never fills in missing nights.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Consistency + stats */}
      <section>
        <SectionTitle title="Sleep & recovery overview" subtitle="Based only on your recorded nights" icon={BatteryMedium} />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
          <StatCard
            icon={Clock}
            label="Avg sleep this month"
            value={stats?.month.sleepAverageMin !== null && stats?.month.sleepAverageMin !== undefined ? (stats.month.sleepAverageMin / 60).toFixed(1) : '—'}
            unit={stats?.month.sleepDays ? 'hrs / recorded night' : undefined}
            hint={stats?.month.sleepDays ? `${stats.month.sleepDays} recorded ${stats.month.sleepDays === 1 ? 'night' : 'nights'} this month.` : 'No sleep records this month yet.'}
            tone="slate"
          />
          <StatCard
            icon={MoonStar}
            label="Bedtime consistency"
            value={stats?.month.sleepConsistency !== null && stats?.month.sleepConsistency !== undefined ? stats.month.sleepConsistency : '—'}
            unit={stats?.month.sleepConsistency !== null && stats?.month.sleepConsistency !== undefined ? '/ 100' : undefined}
            hint={
              stats?.month.sleepConsistency !== null && stats?.month.sleepConsistency !== undefined
                ? 'Higher means your bedtimes were closer together. Needs at least 3 nights.'
                : 'Log at least 3 nights this month to see a consistency score.'
            }
            tone="lavender"
            progress={stats?.month.sleepConsistency ?? undefined}
          />
          <StatCard
            icon={BatteryMedium}
            label="Avg quality this month"
            value={stats?.month.sleepAverageQuality !== null && stats?.month.sleepAverageQuality !== undefined ? stats.month.sleepAverageQuality.toFixed(1) : '—'}
            unit={stats?.month.sleepAverageQuality !== null && stats?.month.sleepAverageQuality !== undefined ? '/ 5' : undefined}
            hint={
              monthQualityDelta === null
                ? 'Needs records this month and last month to compare.'
                : monthQualityDelta >= 0
                  ? `Up ${Math.abs(monthQualityDelta).toFixed(1)} from last month’s average.`
                  : `Down ${Math.abs(monthQualityDelta).toFixed(1)} from last month’s average.`
            }
            tone="sage"
            progress={stats?.month.sleepAverageQuality ? (stats.month.sleepAverageQuality / 5) * 100 : undefined}
          />
          <StatCard
            icon={Clock}
            label={`${new Date().getFullYear()} recorded sleep`}
            value={stats ? (stats.year.sleepDays > 0 ? stats.year.sleepDays : '—') : '—'}
            unit={stats && stats.year.sleepDays > 0 ? (stats.year.sleepDays === 1 ? 'night' : 'nights') : undefined}
            hint={
              stats?.year.sleepAverageMin !== null && stats?.year.sleepAverageMin !== undefined
                ? `Average ${(stats.year.sleepAverageMin / 60).toFixed(1)} hours across the year so far.`
                : 'No sleep recorded this year yet.'
            }
            tone="blush"
          />
        </div>
      </section>

      <InfoNote tone="neutral">
        Sleep is personal and changes with seasons, stress, age and life. A consistency score is simply a reflection of your recorded bedtimes — not a grade. If sleep difficulties are affecting your daily life, a qualified professional can help.
      </InfoNote>

      {/* Sleep form modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title="Log sleep"
        description="Use the date you woke up. Bloom works out the duration across midnight."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button icon={Check} loading={saving} onClick={() => void save()}>Save sleep log</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Wake-up date" hint="Usually today.">
              <input
                className="input"
                type="date"
                max={today}
                value={form.date}
                onChange={(event) => setForm((current) => ({ ...current, date: event.target.value || today }))}
              />
            </Field>
            <Field label="Bedtime (previous evening)">
              <input className="input" type="time" value={form.bedtime} onChange={(event) => setForm((current) => ({ ...current, bedtime: event.target.value }))} />
            </Field>
            <Field label="Wake-up time">
              <input className="input" type="time" value={form.wakeTime} onChange={(event) => setForm((current) => ({ ...current, wakeTime: event.target.value }))} />
            </Field>
          </div>

          <div className="flex items-center justify-between rounded-2xl bg-primary-soft px-4 py-3">
            <div className="flex items-center gap-2.5">
              <MoonStar size={18} className="text-primary-app" />
              <span className="text-sm font-semibold text-primary-app">Calculated sleep duration</span>
            </div>
            <span className="stat-number text-xl font-semibold text-primary-app">{formatSleepDuration(preview.durationMin)}</span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="label">Sleep quality</p>
              <ScaleInput value={form.quality} onChange={(value) => setForm((current) => ({ ...current, quality: value }))} low="Restless" high="Deep & restful" color="#9671c2" />
            </div>
            <div>
              <p className="label">Morning energy</p>
              <ScaleInput value={form.energy} onChange={(value) => setForm((current) => ({ ...current, energy: value }))} low="Drained" high="Refreshed" color="#5c8d66" />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Night interruptions" hint="Number of times you remember waking.">
              <input
                className="input"
                type="number"
                min={0}
                max={20}
                value={form.interruptions}
                onChange={(event) => setForm((current) => ({ ...current, interruptions: event.target.value }))}
              />
            </Field>
            <Field label="Notes" optional className="sm:col-span-1">
              <input
                className="input"
                placeholder="Late meal, travel, vivid dreams…"
                value={form.notes}
                onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
              />
            </Field>
          </div>

          {formError && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">{formError}</p>}
        </div>
      </Modal>

      {/* Goal modal */}
      <Modal
        open={goalOpen}
        onClose={() => setGoalOpen(false)}
        title="Your sleep reference"
        description="A personal reference point, not a target to force. Every person’s sleep needs are different."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setGoalOpen(false)}>Cancel</Button>
            <Button icon={Check} onClick={() => void saveGoal()}>Save reference</Button>
          </>
        }
      >
        <Field label="Hours per night">
          <input className="input" type="number" min={0} max={16} step={0.5} value={goalInput} onChange={(event) => setGoalInput(event.target.value)} autoFocus />
        </Field>
      </Modal>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete this sleep log?"
        description="This night’s sleep record will be removed from your trends and reports."
        confirmLabel="Delete sleep log"
        onCancel={() => setDeleteOpen(false)}
        onConfirm={async () => {
          if (selectedSleep) {
            await deleteSleep(selectedSleep.id)
            addToast({ title: 'Sleep log deleted', tone: 'success' })
          }
          setDeleteOpen(false)
        }}
      />
    </div>
  )
}
