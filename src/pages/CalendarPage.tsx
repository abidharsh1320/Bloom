import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import {
  addDays,
  addMonths,
  differenceInCalendarDays,
  format,
  isSameMonth,
  startOfMonth,
  subMonths,
} from 'date-fns'
import {
  CalendarHeart,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Lock,
  Pencil,
  Plus,
  Settings2,
  Sparkles,
  Trash2,
} from 'lucide-react'
import {
  addCycle,
  deleteCycle,
  getCycles,
  updateCycle,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import type { Cycle, DateKey, FlowLevel } from '../types/models'
import { CYCLE_SYMPTOMS, FLOW_LEVELS } from '../utils/constants'
import {
  daysBetween,
  formatDate,
  fromDateKey,
  monthCalendarDays,
  toDateKey,
  todayKey,
} from '../utils/dates'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  InfoNote,
  Modal,
  PageHeader,
  SectionTitle,
  Toggle,
} from '../components/ui'

interface CycleFormState {
  startDate: DateKey
  endDate: string
  flow: FlowLevel
  spotting: boolean
  symptoms: string[]
  notes: string
}

const FLOW_COLORS: Record<FlowLevel, string> = {
  spotting: '#efb8c2',
  light: '#e48fa0',
  medium: '#d66a80',
  heavy: '#bf4d66',
  none: '#d8ba8d',
}

const REMINDER_ID = 'calendar-estimate-reminder'

function estimateCycleStats(cycles: Cycle[], fallbackCycle: number, fallbackPeriod: number) {
  const starts = [...new Set(cycles.map((cycle) => cycle.startDate))].sort()
  const gaps: number[] = []
  for (let index = 1; index < starts.length; index += 1) {
    const gap = daysBetween(starts[index - 1], starts[index])
    if (gap >= 15 && gap <= 60) gaps.push(gap)
  }
  const lengths = cycles
    .filter((cycle) => cycle.endDate)
    .map((cycle) => daysBetween(cycle.startDate, cycle.endDate!) + 1)
    .filter((length) => length >= 1 && length <= 14)

  const averageCycle =
    gaps.length > 0 ? Math.round(gaps.reduce((sum, gap) => sum + gap, 0) / gaps.length) : null
  const averagePeriod =
    lengths.length > 0 ? Math.round(lengths.reduce((sum, length) => sum + length, 0) / lengths.length) : null

  return {
    starts,
    lastStart: starts.length > 0 ? starts[starts.length - 1] : null,
    averageCycle,
    averagePeriod,
    cycleForEstimate: averageCycle ?? fallbackCycle,
    periodForEstimate: averagePeriod ?? fallbackPeriod,
    basedOnOwnData: gaps.length > 0,
  }
}

export function CalendarPage() {
  const { settings, updateSettings, addToast } = useApp()
  const today = todayKey()
  const [searchParams, setSearchParams] = useSearchParams()
  const [month, setMonth] = useState(startOfMonth(new Date()))
  const [masked, setMasked] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Cycle | null>(null)
  const [form, setForm] = useState<CycleFormState>({
    startDate: today,
    endDate: '',
    flow: 'medium',
    spotting: false,
    symptoms: [],
    notes: '',
  })
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Cycle | null>(null)
  const [prefsOpen, setPrefsOpen] = useState(false)
  const [prefsForm, setPrefsForm] = useState({ typicalCycle: '28', typicalPeriod: '5', showEstimates: true, remind: true })

  const cycles = useLiveQuery(() => getCycles(), [], [])

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setEditing(null)
      setForm({ startDate: today, endDate: '', flow: 'medium', spotting: false, symptoms: [], notes: '' })
      setError(null)
      setFormOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams, today])

  const prefs = settings?.calendarPreferences
  const fallbackCycle = prefs?.typicalCycleLength ?? 28
  const fallbackPeriod = prefs?.typicalPeriodLength ?? 5

  const stats = useMemo(
    () => estimateCycleStats(cycles ?? [], fallbackCycle, fallbackPeriod),
    [cycles, fallbackCycle, fallbackPeriod],
  )

  const showEstimates = prefs?.showEstimates ?? true

  // Predicted next start: latest recorded start + estimated cycle length, rolled forward if needed.
  const prediction = useMemo(() => {
    if (!stats.lastStart) return null
    const step = Math.max(15, Math.min(60, stats.cycleForEstimate))
    let nextStart = addDays(fromDateKey(stats.lastStart), step)
    const todayDate = fromDateKey(today)
    let guard = 0
    while (differenceInCalendarDays(todayDate, nextStart) > step && guard < 24) {
      nextStart = addDays(nextStart, step)
      guard += 1
    }
    const periodLength = Math.max(1, Math.min(10, stats.periodForEstimate))
    return {
      start: nextStart,
      end: addDays(nextStart, periodLength - 1),
      startKey: toDateKey(nextStart),
      endKey: toDateKey(addDays(nextStart, periodLength - 1)),
      daysAway: differenceInCalendarDays(nextStart, todayDate),
    }
  }, [stats.lastStart, stats.cycleForEstimate, stats.periodForEstimate, today])

  // Sync the optional gentle heads-up reminder with settings.reminders.
  useEffect(() => {
    if (!settings || !prefs) return
    const existing = settings.reminders.find((reminder) => reminder.id === REMINDER_ID)
    const shouldExist = prefs.reminderEnabled && Boolean(prediction)
    if (!shouldExist && !existing) return
    if (shouldExist && prediction) {
      const desiredDays = [new Date(`${prediction.startKey}T12:00:00`).getDay()]
      const desiredTitle = 'A gentle heads-up: your next period estimate is coming up in 2 days (estimate only).'
      const needsUpdate =
        !existing ||
        !existing.enabled ||
        existing.time !== '09:00' ||
        existing.title !== desiredTitle ||
        existing.days.join(',') !== desiredDays.join(',')
      if (needsUpdate) {
        const reminder = {
          id: REMINDER_ID,
          title: desiredTitle,
          time: '09:00',
          type: 'personal' as const,
          enabled: true,
          days: desiredDays,
        }
        void updateSettings({
          reminders: [...settings.reminders.filter((item) => item.id !== REMINDER_ID), reminder],
        })
      }
    } else if (existing) {
      void updateSettings({ reminders: settings.reminders.filter((item) => item.id !== REMINDER_ID) })
    }
  }, [settings, prefs, prediction, updateSettings])

  if (!settings) return null

  const calendarDays = monthCalendarDays(month, settings.weekStartsOn)
  const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
    format(new Date(2024, 0, 7 + ((index + (settings.weekStartsOn === 1 ? 0 : 6)) % 7)), 'EEEEE'),
  )

  const findCycleForDay = (dateKey: DateKey) =>
    (cycles ?? []).find((cycle) => {
      if (cycle.startDate === dateKey) return true
      if (cycle.endDate) return dateKey >= cycle.startDate && dateKey <= cycle.endDate
      return false
    })

  const inEstimateWindow = (dateKey: DateKey) =>
    showEstimates && prediction !== null && dateKey >= prediction.startKey && dateKey <= prediction.endKey

  const sortedCycles = [...(cycles ?? [])].sort((a, b) => b.startDate.localeCompare(a.startDate))

  const openAdd = (startDate = today) => {
    setEditing(null)
    setForm({ startDate, endDate: '', flow: 'medium', spotting: false, symptoms: [], notes: '' })
    setError(null)
    setFormOpen(true)
  }

  const openEdit = (cycle: Cycle) => {
    setEditing(cycle)
    setForm({
      startDate: cycle.startDate,
      endDate: cycle.endDate ?? '',
      flow: cycle.flow,
      spotting: cycle.spotting,
      symptoms: cycle.symptoms,
      notes: cycle.notes ?? '',
    })
    setError(null)
    setFormOpen(true)
  }

  const toggleSymptom = (symptom: string) => {
    setForm((current) => ({
      ...current,
      symptoms: current.symptoms.includes(symptom)
        ? current.symptoms.filter((item) => item !== symptom)
        : [...current.symptoms, symptom],
    }))
  }

  const saveCycle = async () => {
    if (!form.startDate) {
      setError('Choose a start date.')
      return
    }
    if (form.endDate && form.endDate < form.startDate) {
      setError('The end date cannot be before the start date.')
      return
    }
    if (form.endDate && daysBetween(form.startDate, form.endDate) > 14) {
      setError('A period longer than 14 days is unusual — please double-check the dates, or leave the end date blank if you are unsure.')
      return
    }
    if (form.flow === 'none' && !form.spotting) {
      setError('Choose a flow level, or turn on spotting if that better describes it.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        startDate: form.startDate,
        endDate: form.endDate || undefined,
        flow: form.flow,
        spotting: form.spotting,
        symptoms: form.symptoms,
        notes: form.notes.trim() || undefined,
      }
      if (editing) {
        await updateCycle(editing.id, payload)
        addToast({ title: 'Calendar entry updated', tone: 'success' })
      } else {
        await addCycle(payload)
        addToast({ title: 'Entry saved', message: 'Your personal calendar has been updated. Predictions are estimates only.', tone: 'success' })
      }
      setFormOpen(false)
    } finally {
      setSaving(false)
    }
  }

  const openPrefs = () => {
    setPrefsForm({
      typicalCycle: String(fallbackCycle),
      typicalPeriod: String(fallbackPeriod),
      showEstimates: prefs?.showEstimates ?? true,
      remind: prefs?.reminderEnabled ?? false,
    })
    setError(null)
    setPrefsOpen(true)
  }

  const savePrefs = async () => {
    const typicalCycle = Number(prefsForm.typicalCycle)
    const typicalPeriod = Number(prefsForm.typicalPeriod)
    if (!Number.isFinite(typicalCycle) || typicalCycle < 15 || typicalCycle > 60) {
      setError('Typical cycle length should be between 15 and 60 days.')
      return
    }
    if (!Number.isFinite(typicalPeriod) || typicalPeriod < 1 || typicalPeriod > 10) {
      setError('Typical period length should be between 1 and 10 days.')
      return
    }
    await updateSettings({
      calendarPreferences: {
        ...settings.calendarPreferences,
        typicalCycleLength: Math.round(typicalCycle),
        typicalPeriodLength: Math.round(typicalPeriod),
        showEstimates: prefsForm.showEstimates,
        reminderEnabled: prefsForm.remind,
      },
    })
    addToast({ title: 'Calendar preferences saved', tone: 'success' })
    setPrefsOpen(false)
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Personal calendar · optional & private"
        icon={CalendarHeart}
        title="Your personal calendar"
        subtitle="An optional, discreet space to note period days, flow and symptoms in your own words. Everything stays on this device — you can hide this module anytime in Settings."
        actions={
          <>
            <Button variant="secondary" icon={masked ? Eye : EyeOff} onClick={() => setMasked((value) => !value)}>
              {masked ? 'Show details' : 'Discreet view'}
            </Button>
            <Button variant="secondary" icon={Settings2} onClick={openPrefs}>Preferences</Button>
            <Button icon={Plus} onClick={() => openAdd(today)}>Log period</Button>
          </>
        }
      />

      {masked ? (
        <div className="card flex flex-col items-center justify-center px-6 py-16 text-center">
          <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-primary-soft text-primary-app">
            <Lock size={23} />
          </span>
          <h2 className="font-display text-2xl font-semibold">Details hidden</h2>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-muted">
            Your calendar markings, predictions and history are covered so you can share your screen comfortably.
          </p>
          <Button className="mt-5" variant="secondary" icon={Eye} onClick={() => setMasked(false)}>
            Show details
          </Button>
        </div>
      ) : (
        <>
          {/* Estimate summary */}
          <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
            <div className="card p-4 sm:p-5">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Typical cycle</p>
              <p className="stat-number mt-2 text-[1.8rem] font-semibold leading-none">
                {stats.cycleForEstimate}
                <span className="ml-1 text-sm font-medium text-muted">days</span>
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {stats.basedOnOwnData ? 'Average from your recorded start dates (estimate).' : 'Your personal default — log at least two starts for a personal average.'}
              </p>
            </div>
            <div className="card p-4 sm:p-5">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Typical period length</p>
              <p className="stat-number mt-2 text-[1.8rem] font-semibold leading-none">
                {stats.periodForEstimate}
                <span className="ml-1 text-sm font-medium text-muted">days</span>
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {stats.averagePeriod !== null ? 'Average from your recorded entries (estimate).' : 'Your personal default, used for estimates only.'}
              </p>
            </div>
            <div className="card p-4 sm:p-5">
              <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Last recorded start</p>
              <p className="mt-2 font-display text-xl font-semibold leading-tight">
                {stats.lastStart ? formatDate(stats.lastStart, 'd MMM yyyy') : '—'}
              </p>
              <p className="mt-2 text-xs leading-relaxed text-muted">
                {stats.lastStart
                  ? `${daysBetween(stats.lastStart, today)} days ago.`
                  : 'No entries yet. Log your first period day whenever you are ready.'}
              </p>
            </div>
            <div className="card relative overflow-hidden p-4 sm:p-5">
              <div className="absolute inset-0 bg-gradient-hero opacity-80" aria-hidden="true" />
              <div className="relative">
                <p className="flex items-center gap-1.5 text-[12px] font-semibold uppercase tracking-wide text-muted">
                  Next period <span className="rounded-full bg-primary-soft px-2 py-0.5 text-[9px] font-bold tracking-wide text-primary-app">ESTIMATE</span>
                </p>
                <p className="mt-2 font-display text-xl font-semibold leading-tight">
                  {showEstimates && prediction ? `${format(prediction.start, 'd MMM')} – ${format(prediction.end, 'd MMM')}` : 'Estimates hidden'}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-muted">
                  {!showEstimates
                    ? 'Turn on estimated dates in Preferences to see a projected window.'
                    : prediction
                      ? prediction.daysAway > 0
                        ? `About ${prediction.daysAway} ${prediction.daysAway === 1 ? 'day' : 'days'} from today, based on your typical cycle length. This is a rough estimate, not a prediction you can rely on.`
                        : prediction.daysAway === 0
                          ? 'Projected to begin today. Bodies vary — this is only a rough estimate.'
                          : 'Your estimate window has arrived or passed. It may simply be a longer cycle — estimates are never certain.'
                      : 'Log a period start to see an estimated window.'}
                </p>
              </div>
            </div>
          </section>

          <section className="grid gap-4 xl:grid-cols-[1.1fr_.9fr]">
            {/* Calendar */}
            <div className="card p-4 sm:p-5">
              <div className="mb-4 flex items-center justify-between gap-3">
                <div>
                  <p className="eyebrow mb-1">Calendar</p>
                  <h2 className="font-display text-xl font-semibold tracking-tight">{format(month, 'MMMM yyyy')}</h2>
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" className="btn-icon border border-app bg-surface" onClick={() => setMonth((current) => subMonths(current, 1))} aria-label="Previous month">
                    <ChevronLeft size={17} />
                  </button>
                  <button type="button" className="btn btn-ghost px-2.5 py-1.5 text-xs" onClick={() => setMonth(startOfMonth(new Date()))}>
                    Today
                  </button>
                  <button type="button" className="btn-icon border border-app bg-surface" onClick={() => setMonth((current) => addMonths(current, 1))} aria-label="Next month">
                    <ChevronRight size={17} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-7 gap-1.5 text-center">
                {weekdayLabels.map((label, index) => (
                  <span key={`${label}-${index}`} className="pb-1 text-[10px] font-bold uppercase tracking-wide text-muted">{label}</span>
                ))}
                {calendarDays.map((day) => {
                  const key = toDateKey(day)
                  const cycle = findCycleForDay(key)
                  const inMonth = isSameMonth(day, month)
                  const isToday = key === today
                  const estimated = !cycle && inEstimateWindow(key)
                  const flowColor = cycle ? FLOW_COLORS[cycle.flow] : undefined
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => (cycle ? openEdit(cycle) : openAdd(key))}
                      title={
                        cycle
                          ? `${format(day, 'd MMM')}: recorded period day — tap to edit`
                          : estimated
                            ? `${format(day, 'd MMM')}: estimated period window (estimate only)`
                            : `${format(day, 'd MMM')}: tap to log a period starting here`
                      }
                      className={`focus-ring relative flex aspect-square flex-col items-center justify-center rounded-2xl text-sm font-semibold transition-all ${
                        inMonth ? '' : 'opacity-35'
                      } ${
                        cycle
                          ? 'text-white shadow-soft hover:brightness-105'
                          : estimated
                            ? 'border border-dashed border-blush-400 bg-blush-50 text-blush-700 hover:bg-blush-100 dark:bg-blush-900/25 dark:text-blush-200'
                            : 'text-soft hover:bg-surface-2'
                      } ${isToday && !cycle ? 'ring-2 ring-lavender-400 ring-offset-1 ring-offset-[var(--surface)]' : ''} ${
                        isToday && cycle ? 'ring-2 ring-white/80 ring-offset-2 ring-offset-[var(--surface)]' : ''
                      }`}
                      style={cycle ? { background: flowColor } : undefined}
                      aria-label={`${format(day, 'd MMMM yyyy')}${cycle ? ', recorded period day' : estimated ? ', estimated period day' : ''}`}
                    >
                      <span>{format(day, 'd')}</span>
                      {cycle?.spotting && !cycle.endDate && (
                        <span className="mt-0.5 h-1 w-1 rounded-full bg-white/90" />
                      )}
                      {cycle && (
                        <span className="absolute bottom-1 text-[8px] font-bold uppercase tracking-wide opacity-80">
                          {cycle.flow === 'heavy' ? 'H' : cycle.flow === 'medium' ? 'M' : cycle.flow === 'light' ? 'L' : cycle.flow === 'spotting' ? 'S' : ''}
                        </span>
                      )}
                    </button>
                  )
                })}
              </div>

              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-app pt-3 text-[11px] text-muted">
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: FLOW_COLORS.light }} /> Light</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: FLOW_COLORS.medium }} /> Medium</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: FLOW_COLORS.heavy }} /> Heavy</span>
                <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full" style={{ background: FLOW_COLORS.spotting }} /> Spotting</span>
                {showEstimates && (
                  <span className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-[4px] border border-dashed border-blush-400 bg-blush-50" /> Estimated window</span>
                )}
                <span className="ml-auto text-[10px]">Tap a day to log or edit</span>
              </div>
            </div>

            {/* History */}
            <div className="space-y-4">
              <div className="card p-4 sm:p-5">
                <SectionTitle
                  title="Calendar history"
                  subtitle={`${sortedCycles.length} recorded ${sortedCycles.length === 1 ? 'entry' : 'entries'}`}
                  icon={CalendarHeart}
                  action={<Button size="sm" variant="soft" icon={Plus} onClick={() => openAdd(today)}>Add</Button>}
                />
                {sortedCycles.length === 0 ? (
                  <EmptyState
                    icon={CalendarHeart}
                    title="Nothing recorded yet"
                    description="When you log a period start — and optionally an end date, flow and symptoms — it will appear here and on the calendar."
                    action={<Button icon={Plus} onClick={() => openAdd(today)}>Log a period</Button>}
                  />
                ) : (
                  <div className="max-h-[420px] space-y-2 overflow-y-auto pr-1">
                    {sortedCycles.map((cycle) => (
                      <article key={cycle.id} className="rounded-2xl border border-app bg-surface-2/60 p-3.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-app">
                              {formatDate(cycle.startDate, 'd MMM yyyy')}
                              {cycle.endDate ? (
                                <span className="font-normal text-muted">→ {formatDate(cycle.endDate, 'd MMM yyyy')}</span>
                              ) : (
                                <span className="chip px-2 py-0.5 text-[10px]">Ongoing / end not noted</span>
                              )}
                            </p>
                            <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted">
                              <span className="inline-flex items-center gap-1">
                                <span className="h-2 w-2 rounded-full" style={{ background: FLOW_COLORS[cycle.flow] }} />
                                Flow: {FLOW_LEVELS.find((level) => level.value === cycle.flow)?.label ?? cycle.flow}
                              </span>
                              {cycle.spotting && <span>· Spotting noted</span>}
                              <span>
                                · {cycle.endDate ? `${daysBetween(cycle.startDate, cycle.endDate) + 1} ${daysBetween(cycle.startDate, cycle.endDate) === 0 ? 'day' : 'days'}` : 'Length not noted'}
                              </span>
                            </p>
                          </div>
                          <div className="flex shrink-0 items-center gap-0.5">
                            <button type="button" onClick={() => openEdit(cycle)} className="btn-icon h-8 w-8" aria-label="Edit calendar entry" title="Edit">
                              <Pencil size={14} />
                            </button>
                            <button type="button" onClick={() => setDeleteTarget(cycle)} className="btn-icon h-8 w-8 hover:text-red-600" aria-label="Delete calendar entry" title="Delete">
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                        {cycle.symptoms.length > 0 && (
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {cycle.symptoms.map((symptom) => (
                              <span key={symptom} className="chip px-2 py-0.5 text-[10px]">{symptom}</span>
                            ))}
                          </div>
                        )}
                        {cycle.notes && <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-soft">{cycle.notes}</p>}
                      </article>
                    ))}
                  </div>
                )}
              </div>

              <div className="card p-4 sm:p-5">
                <div className="mb-3 flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary-app">
                    <Sparkles size={15} />
                  </span>
                  <div>
                    <h3 className="font-display text-lg font-semibold leading-tight">About these estimates</h3>
                    <p className="text-[11px] text-muted">How the projected window is calculated</p>
                  </div>
                </div>
                <ul className="space-y-2 text-xs leading-relaxed text-soft">
                  <li className="flex gap-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary" /> If you have logged two or more period starts, Bloom averages the gaps between them (ignoring gaps under 15 or over 60 days). Otherwise it uses the typical cycle length you set.</li>
                  <li className="flex gap-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary" /> The window length comes from your recorded start and end dates, or your default period length.</li>
                  <li className="flex gap-2"><span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-primary" /> Cycles naturally vary with stress, travel, sleep, seasons and many other factors. Treat the window as a soft guess, never a certainty.</li>
                </ul>
              </div>
            </div>
          </section>

          <InfoNote tone="blush">
            <strong>Estimates only.</strong> Projected dates are calculated from the information you enter and are not a medical assessment. Do not use Bloom for contraception, fertility planning or to decide whether something is “normal” for you. If you have questions about your cycle or symptoms, a qualified healthcare professional can help.
          </InfoNote>
        </>
      )}

      {/* Add / edit modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit calendar entry' : 'Log a period'}
        description="Only record what feels useful to you. End date, flow, symptoms and notes are all optional."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button icon={Check} loading={saving} onClick={() => void saveCycle()}>
              {editing ? 'Save changes' : 'Save entry'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="First day">
              <input
                className="input"
                type="date"
                value={form.startDate}
                onChange={(event) => {
                  setForm((current) => ({ ...current, startDate: event.target.value || today }))
                  setError(null)
                }}
              />
            </Field>
            <Field label="Last day" optional hint="Leave blank if you're not sure or it's still ongoing.">
              <input
                className="input"
                type="date"
                value={form.endDate}
                min={form.startDate}
                onChange={(event) => {
                  setForm((current) => ({ ...current, endDate: event.target.value }))
                  setError(null)
                }}
              />
            </Field>
          </div>

          <div>
            <p className="label">Flow</p>
            <div className="grid grid-cols-5 gap-2">
              {FLOW_LEVELS.map((level) => {
                const active = form.flow === level.value
                return (
                  <button
                    key={level.value}
                    type="button"
                    onClick={() => {
                      setForm((current) => ({ ...current, flow: level.value }))
                      setError(null)
                    }}
                    aria-pressed={active}
                    className={`focus-ring rounded-xl border px-2 py-2.5 text-xs font-semibold transition-all ${
                      active ? 'border-transparent text-white shadow-soft' : 'border-app bg-surface text-soft hover:bg-surface-2'
                    }`}
                    style={active ? { background: FLOW_COLORS[level.value], color: level.value === 'spotting' ? '#722f41' : '#fff' } : undefined}
                  >
                    {level.label}
                  </button>
                )
              })}
            </div>
            <div className="mt-3">
              <Toggle
                checked={form.spotting}
                onChange={(checked) => {
                  setForm((current) => ({ ...current, spotting: checked }))
                  setError(null)
                }}
                label="Spotting noted"
                description="Light bleeding or spotting alongside or outside the main flow."
              />
            </div>
          </div>

          <div>
            <p className="label">Symptoms <span className="font-normal text-muted">(optional)</span></p>
            <div className="flex flex-wrap gap-1.5">
              {CYCLE_SYMPTOMS.map((symptom) => (
                <button
                  key={symptom}
                  type="button"
                  onClick={() => toggleSymptom(symptom)}
                  aria-pressed={form.symptoms.includes(symptom)}
                  className={`chip transition-colors ${form.symptoms.includes(symptom) ? 'chip-active' : ''}`}
                >
                  {symptom}
                </button>
              ))}
            </div>
          </div>

          <Field label="Notes" optional hint="Anything you'd like to remember — medication, rest, how you felt.">
            <textarea
              className="textarea"
              rows={3}
              placeholder="In your own words…"
              value={form.notes}
              maxLength={800}
              onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
            />
          </Field>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">
              {error}
            </p>
          )}
        </div>
      </Modal>

      {/* Preferences modal */}
      <Modal
        open={prefsOpen}
        onClose={() => setPrefsOpen(false)}
        title="Calendar preferences"
        description="These values shape the estimated window and stay private on this device."
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setPrefsOpen(false)}>Cancel</Button>
            <Button icon={Check} onClick={() => void savePrefs()}>Save preferences</Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Typical cycle (days)" hint="Used when there is not enough history for an average.">
              <input
                className="input"
                type="number"
                min={15}
                max={60}
                value={prefsForm.typicalCycle}
                onChange={(event) => {
                  setPrefsForm((current) => ({ ...current, typicalCycle: event.target.value }))
                  setError(null)
                }}
              />
            </Field>
            <Field label="Typical period (days)" hint="Used for the estimated window length.">
              <input
                className="input"
                type="number"
                min={1}
                max={10}
                value={prefsForm.typicalPeriod}
                onChange={(event) => {
                  setPrefsForm((current) => ({ ...current, typicalPeriod: event.target.value }))
                  setError(null)
                }}
              />
            </Field>
          </div>
          <div className="space-y-4 rounded-2xl border border-app bg-surface-2 p-4">
            <Toggle
              checked={prefsForm.showEstimates}
              onChange={(checked) => setPrefsForm((current) => ({ ...current, showEstimates: checked }))}
              label="Show estimated window on the calendar"
              description="Displays a dashed outline on projected days. Always labelled as an estimate."
            />
            <Toggle
              checked={prefsForm.remind}
              onChange={(checked) => setPrefsForm((current) => ({ ...current, remind: checked }))}
              label="Gentle heads-up reminder"
              description="Adds an in-app reminder two days before the projected start (at 9:00) while Bloom is open. It is an estimate, never a certainty."
            />
          </div>
          {error && <p role="alert" className="text-xs font-medium text-red-600 dark:text-red-300">{error}</p>}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this calendar entry?"
        description={
          deleteTarget
            ? `The entry starting ${formatDate(deleteTarget.startDate, 'd MMM yyyy')} will be permanently removed. Your estimates will recalculate from the remaining records.`
            : ''
        }
        confirmLabel="Delete entry"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteCycle(deleteTarget.id)
            addToast({ title: 'Calendar entry deleted', tone: 'success' })
          }
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}
