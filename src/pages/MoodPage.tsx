import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import {
  addMonths,
  endOfMonth,
  endOfYear,
  format,
  isSameMonth,
  startOfMonth,
  startOfYear,
  subMonths,
} from 'date-fns'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Check,
  CloudRain,
  Heart,
  Meh,
  Save,
  Smile,
  Sparkles,
  Waves,
} from 'lucide-react'
import {
  getMoodByDate,
  getMoodsInRange,
  upsertMoodForDate,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import { getMoodAverageForEntries, moodDistribution, moodSeries } from '../services/analytics'
import type { DateKey, MoodKey } from '../types/models'
import { EMOTIONS, MOODS, MOOD_MAP } from '../utils/constants'
import {
  formatDate,
  fromDateKey,
  getLastNDays,
  monthCalendarDays,
  toDateKey,
  todayKey,
} from '../utils/dates'
import {
  Button,
  ChartTooltip,
  DateNavigator,
  Field,
  InfoNote,
  PageHeader,
  SectionTitle,
} from '../components/ui'

const MOOD_ICONS: Record<MoodKey, typeof Smile> = {
  radiant: Sparkles,
  content: Smile,
  steady: Meh,
  tender: Heart,
  low: CloudRain,
  overwhelmed: Waves,
}

const MOOD_DEFAULTS: Record<MoodKey, { happiness: number; stress: number; energy: number }> = {
  radiant: { happiness: 5, stress: 1, energy: 5 },
  content: { happiness: 4, stress: 2, energy: 4 },
  steady: { happiness: 3, stress: 3, energy: 3 },
  tender: { happiness: 2, stress: 3, energy: 2 },
  low: { happiness: 2, stress: 4, energy: 2 },
  overwhelmed: { happiness: 2, stress: 5, energy: 2 },
}

export function MoodPage() {
  const { settings, addToast } = useApp()
  const today = todayKey()
  const [searchParams, setSearchParams] = useSearchParams()
  const [selectedDate, setSelectedDate] = useState<DateKey>(today)
  const [calendarMonth, setCalendarMonth] = useState(startOfMonth(new Date()))
  const [mood, setMood] = useState<MoodKey>('steady')
  const [happiness, setHappiness] = useState(3)
  const [stress, setStress] = useState(3)
  const [energy, setEnergy] = useState(3)
  const [emotions, setEmotions] = useState<string[]>([])
  const [notes, setNotes] = useState('')
  const [saving, setSaving] = useState(false)
  const [dirty, setDirty] = useState(false)

  const weekStartsOn = settings?.weekStartsOn ?? 1
  const selectedEntry = useLiveQuery(() => getMoodByDate(selectedDate), [selectedDate])

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setSelectedDate(today)
      setCalendarMonth(startOfMonth(new Date()))
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams, today])

  // Load the selected day's entry into the form.
  useEffect(() => {
    if (selectedEntry) {
      setMood(selectedEntry.mood)
      setHappiness(selectedEntry.happiness)
      setStress(selectedEntry.stress)
      setEnergy(selectedEntry.energy)
      setEmotions(selectedEntry.emotions)
      setNotes(selectedEntry.notes ?? '')
    } else {
      setMood('steady')
      setHappiness(3)
      setStress(3)
      setEnergy(3)
      setEmotions([])
      setNotes('')
    }
    setDirty(false)
  }, [selectedDate, selectedEntry?.id, selectedEntry?.mood, selectedEntry?.happiness, selectedEntry?.stress, selectedEntry?.energy, selectedEntry?.notes, selectedEntry?.emotions])

  const monthMoods = useLiveQuery(async () => {
    const start = startOfMonth(calendarMonth)
    const end = endOfMonth(calendarMonth)
    return getMoodsInRange(toDateKey(start), toDateKey(end))
  }, [calendarMonth.getTime()], [])

  const stats = useLiveQuery(async () => {
    const now = new Date()
    const weekKeys = getLastNDays(7)
    const weekMoods = await getMoodsInRange(weekKeys[0], weekKeys[6])
    const monthMoodsList = await getMoodsInRange(toDateKey(startOfMonth(now)), toDateKey(endOfMonth(now)))
    const prevMonthMoods = await getMoodsInRange(
      toDateKey(startOfMonth(subMonths(now, 1))),
      toDateKey(endOfMonth(subMonths(now, 1))),
    )
    const yearMoods = await getMoodsInRange(toDateKey(startOfYear(now)), toDateKey(endOfYear(now)))
    return {
      week: { entries: weekMoods, series: moodSeries(weekMoods, fromDateKey(weekKeys[0]), fromDateKey(weekKeys[6])) },
      month: {
        entries: monthMoodsList,
        average: getMoodAverageForEntries(monthMoodsList),
        distribution: moodDistribution(monthMoodsList).filter((item) => item.count > 0),
      },
      previousMonth: { average: getMoodAverageForEntries(prevMonthMoods), days: prevMonthMoods.length },
      year: { entries: yearMoods },
    }
  }, [today, selectedEntry?.id, selectedEntry?.mood])

  const yearOverview = useMemo(() => {
    const year = new Date().getFullYear()
    const entries = stats?.year.entries ?? []
    return Array.from({ length: 12 }, (_, month) => {
      const monthEntries = entries.filter((entry) => Number(entry.date.slice(5, 7)) === month + 1)
      return {
        label: format(new Date(year, month, 1), 'MMM'),
        happiness: monthEntries.length
          ? Number((monthEntries.reduce((sum, entry) => sum + entry.happiness, 0) / monthEntries.length).toFixed(2))
          : null,
        checkins: monthEntries.length,
      }
    })
  }, [stats?.year.entries])

  if (!settings) return null

  const selectMood = (key: MoodKey) => {
    setMood(key)
    const defaults = MOOD_DEFAULTS[key]
    setHappiness(defaults.happiness)
    setStress(defaults.stress)
    setEnergy(defaults.energy)
    setDirty(true)
  }

  const toggleEmotion = (emotion: string) => {
    setEmotions((current) =>
      current.includes(emotion) ? current.filter((item) => item !== emotion) : [...current, emotion],
    )
    setDirty(true)
  }

  const save = async () => {
    setSaving(true)
    try {
      await upsertMoodForDate(selectedDate, {
        mood,
        happiness,
        stress,
        energy,
        emotions,
        notes: notes.trim() || undefined,
      })
      addToast({
        title: selectedEntry ? 'Check-in updated' : 'Check-in saved',
        message: `Your ${formatDate(selectedDate, 'd MMM')} reflection is kept privately on this device.`,
        tone: 'success',
      })
      setDirty(false)
    } finally {
      setSaving(false)
    }
  }

  const calendarDays = monthCalendarDays(calendarMonth, weekStartsOn)
  const weekdayLabels = Array.from({ length: 7 }, (_, index) =>
    format(new Date(2024, 0, 7 + ((index + (weekStartsOn === 1 ? 0 : 6)) % 7)), 'EEEEE'),
  )
  const monthMap = new Map((monthMoods ?? []).map((entry) => [entry.date, entry]))
  const maxCount = Math.max(1, ...(stats?.month.distribution.map((item) => item.count) ?? [1]))
  const activeMood = MOOD_MAP[mood]
  const ActiveIcon = MOOD_ICONS[mood]

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Mood & emotional wellness"
        icon={Smile}
        title="How are you, truly?"
        subtitle="A private space to name what you feel, without judgement. Mood check-ins are personal reflections — not a diagnosis or a measure of your worth."
      />

      <section className="grid gap-4 xl:grid-cols-[1.08fr_.92fr]">
        {/* Check-in */}
        <div className="card p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="eyebrow mb-1">{selectedDate === today ? 'Today’s check-in' : 'Past check-in'}</p>
              <h2 className="font-display text-xl font-semibold tracking-tight">
                {selectedEntry ? 'A moment already noticed' : 'Take a quiet moment'}
              </h2>
            </div>
            <DateNavigator
              label={format(fromDateKey(selectedDate), 'EEE, d MMM')}
              onPrev={() => {
                const prev = new Date(fromDateKey(selectedDate))
                prev.setDate(prev.getDate() - 1)
                setSelectedDate(toDateKey(prev))
                setCalendarMonth(startOfMonth(prev))
              }}
              onNext={() => {
                const next = new Date(fromDateKey(selectedDate))
                next.setDate(next.getDate() + 1)
                setSelectedDate(toDateKey(next))
                setCalendarMonth(startOfMonth(next))
              }}
              onToday={() => {
                setSelectedDate(today)
                setCalendarMonth(startOfMonth(new Date()))
              }}
              nextDisabled={selectedDate >= today}
            />
          </div>

          <p className="label">Which word feels closest right now?</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {MOODS.map((item) => {
              const Icon = MOOD_ICONS[item.key]
              const active = mood === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => selectMood(item.key)}
                  aria-pressed={active}
                  className={`focus-ring flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 transition-all ${
                    active
                      ? 'border-lavender-400 bg-primary-soft shadow-soft'
                      : 'border-app bg-surface hover:-translate-y-0.5 hover:border-lavender-200'
                  }`}
                >
                  <span
                    className="flex h-9 w-9 items-center justify-center rounded-full"
                    style={{ background: item.soft, color: item.color }}
                  >
                    <Icon size={18} />
                  </span>
                  <span className="text-[11px] font-semibold text-app">{item.label}</span>
                </button>
              )
            })}
          </div>
          <div className="mt-3 flex items-center gap-2 rounded-xl bg-surface-2 px-3 py-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full" style={{ background: activeMood.soft, color: activeMood.color }}>
              <ActiveIcon size={14} />
            </span>
            <p className="text-xs text-soft">
              <span className="font-semibold text-app">{activeMood.label}:</span> {activeMood.description}. There is no wrong feeling.
            </p>
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-3">
            {[
              { label: 'Happiness', value: happiness, set: setHappiness, low: 'Low', high: 'Bright', color: '#e0a93b' },
              { label: 'Stress', value: stress, set: setStress, low: 'Calm', high: 'Tense', color: '#d66a80' },
              { label: 'Energy', value: energy, set: setEnergy, low: 'Resting', high: 'Lively', color: '#5c8d66' },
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
                  onChange={(event) => {
                    slider.set(Number(event.target.value))
                    setDirty(true)
                  }}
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

          <div className="mt-5">
            <p className="label">Emotions present <span className="font-normal text-muted">(optional)</span></p>
            <div className="flex flex-wrap gap-1.5">
              {EMOTIONS.map((emotion) => (
                <button
                  key={emotion}
                  type="button"
                  onClick={() => toggleEmotion(emotion)}
                  aria-pressed={emotions.includes(emotion)}
                  className={`chip transition-colors ${emotions.includes(emotion) ? 'chip-active' : ''}`}
                >
                  {emotion}
                </button>
              ))}
            </div>
          </div>

          <Field label="A few words, if you'd like" optional className="mt-4">
            <textarea
              className="textarea"
              rows={3}
              placeholder="What’s on your mind? What do you need right now?"
              value={notes}
              maxLength={1000}
              onChange={(event) => {
                setNotes(event.target.value)
                setDirty(true)
              }}
            />
          </Field>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[11px] text-muted">
              {selectedEntry
                ? dirty
                  ? 'You have unsaved changes.'
                  : 'Saved privately on this device.'
                : 'Your check-in stays on this device.'}
            </p>
            <Button icon={selectedEntry ? Save : Check} loading={saving} onClick={() => void save()} disabled={Boolean(selectedEntry) && !dirty}>
              {selectedEntry ? 'Update check-in' : 'Save check-in'}
            </Button>
          </div>
        </div>

        {/* Calendar + month distribution */}
        <div className="space-y-4">
          <div className="card p-4 sm:p-5">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <p className="eyebrow mb-1">Mood calendar</p>
                <h2 className="font-display text-xl font-semibold tracking-tight">{format(calendarMonth, 'MMMM yyyy')}</h2>
              </div>
              <div className="flex items-center gap-1">
                <button type="button" className="btn-icon border border-app bg-surface" onClick={() => setCalendarMonth((month) => subMonths(month, 1))} aria-label="Previous month">‹</button>
                <button type="button" className="btn-icon border border-app bg-surface" onClick={() => setCalendarMonth(startOfMonth(new Date()))} aria-label="This month" title="This month">•</button>
                <button type="button" className="btn-icon border border-app bg-surface" onClick={() => setCalendarMonth((month) => addMonths(month, 1))} aria-label="Next month">›</button>
              </div>
            </div>
            <div className="grid grid-cols-7 gap-1 text-center">
              {weekdayLabels.map((label, index) => (
                <span key={`${label}-${index}`} className="pb-1 text-[10px] font-bold uppercase tracking-wide text-muted">{label}</span>
              ))}
              {calendarDays.map((day) => {
                const key = toDateKey(day)
                const entry = monthMap.get(key)
                const inMonth = isSameMonth(day, calendarMonth)
                const future = key > today
                const selected = key === selectedDate
                const style = entry ? { background: MOOD_MAP[entry.mood].soft, color: MOOD_MAP[entry.mood].color } : undefined
                return (
                  <button
                    key={key}
                    type="button"
                    disabled={future}
                    onClick={() => {
                      setSelectedDate(key)
                      setCalendarMonth(startOfMonth(day))
                    }}
                    style={style}
                    className={`focus-ring relative flex aspect-square flex-col items-center justify-center rounded-xl text-xs font-semibold transition-all disabled:cursor-default ${
                      selected
                        ? 'ring-2 ring-lavender-500 ring-offset-1 ring-offset-[var(--surface)]'
                        : inMonth
                          ? entry
                            ? 'hover:brightness-95'
                            : 'text-soft hover:bg-surface-2'
                          : 'text-muted opacity-35'
                    } ${future ? 'opacity-30' : ''}`}
                    aria-label={`${format(day, 'd MMMM')}${entry ? `, mood ${MOOD_MAP[entry.mood].label}` : ', no check-in'}`}
                  >
                    <span>{format(day, 'd')}</span>
                    {entry && (
                      <span className="mt-0.5 h-1 w-1 rounded-full" style={{ background: MOOD_MAP[entry.mood].color }} />
                    )}
                  </button>
                )
              })}
            </div>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">
              {MOODS.map((item) => (
                <span key={item.key} className="flex items-center gap-1 text-[10px] text-muted">
                  <span className="h-2 w-2 rounded-full" style={{ background: item.color }} /> {item.label}
                </span>
              ))}
            </div>
          </div>

          <div className="card p-4 sm:p-5">
            <div className="mb-2 flex items-start justify-between gap-2">
              <div>
                <p className="eyebrow mb-1">This month’s emotions</p>
                <h2 className="font-display text-xl font-semibold tracking-tight">
                  {stats?.month.entries.length ? `${stats.month.entries.length} check-ins` : 'No check-ins yet'}
                </h2>
              </div>
              {stats?.month.average !== null && stats?.month.average !== undefined && (
                <span className="chip chip-active">{stats.month.average.toFixed(1)} / 5 avg happiness</span>
              )}
            </div>
            {stats && stats.month.distribution.length > 0 ? (
              <div className="grid items-center gap-3 sm:grid-cols-[150px_1fr]">
                <div className="h-[160px] w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={stats.month.distribution.map((item) => ({ ...item, name: MOOD_MAP[item.mood].label, color: MOOD_MAP[item.mood].color }))}
                        dataKey="count"
                        nameKey="name"
                        innerRadius={40}
                        outerRadius={68}
                        paddingAngle={3}
                        stroke="none"
                      >
                        {stats.month.distribution.map((item) => (
                          <Cell key={item.mood} fill={MOOD_MAP[item.mood].color} />
                        ))}
                      </Pie>
                      <Tooltip content={<ChartTooltip formatter={(value) => `${value} check-in${value === 1 ? '' : 's'}`} />} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
                <div className="space-y-2">
                  {stats.month.distribution.map((item) => (
                    <div key={item.mood}>
                      <div className="mb-1 flex items-center justify-between text-xs">
                        <span className="flex items-center gap-1.5 text-soft">
                          <span className="h-2 w-2 rounded-full" style={{ background: MOOD_MAP[item.mood].color }} />
                          {MOOD_MAP[item.mood].label}
                        </span>
                        <span className="font-semibold tabular-nums text-app">{item.count}</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                        <div className="h-full rounded-full" style={{ width: `${(item.count / maxCount) * 100}%`, background: MOOD_MAP[item.mood].color }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <p className="rounded-2xl border border-dashed border-app bg-surface-2/50 px-4 py-5 text-center text-xs leading-relaxed text-muted">
                Your monthly mood mix will appear here after your first check-in this month.
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Trends */}
      <section className="grid gap-4 lg:grid-cols-2">
        <div className="card p-4 sm:p-5">
          <SectionTitle title="Last 7 days" subtitle="Happiness, stress and energy — only on days you checked in" icon={Sparkles} />
          {stats && stats.week.entries.length > 0 ? (
            <>
              <div className="h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={stats.week.series} margin={{ top: 8, right: 8, left: -22, bottom: 0 }}>
                    <CartesianGrid vertical={false} strokeDasharray="3 6" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} interval={0} />
                    <YAxis domain={[1, 5]} ticks={[1, 2, 3, 4, 5]} axisLine={false} tickLine={false} width={32} />
                    <Tooltip content={<ChartTooltip formatter={(value) => `${value} / 5`} />} />
                    <Line type="monotone" dataKey="happiness" name="Happiness" stroke="#e0a93b" strokeWidth={2.5} connectNulls={false} dot={{ r: 3, strokeWidth: 0, fill: '#e0a93b' }} />
                    <Line type="monotone" dataKey="energy" name="Energy" stroke="#5c8d66" strokeWidth={2.5} connectNulls={false} dot={{ r: 3, strokeWidth: 0, fill: '#5c8d66' }} />
                    <Line type="monotone" dataKey="stress" name="Stress" stroke="#d66a80" strokeWidth={2.5} connectNulls={false} dot={{ r: 3, strokeWidth: 0, fill: '#d66a80' }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-muted">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#e0a93b]" /> Happiness</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#5c8d66]" /> Energy</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[#d66a80]" /> Stress</span>
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-app bg-surface-2/50 px-5 py-10 text-center text-xs leading-relaxed text-muted">
              No mood check-ins in the last seven days. When you check in, your week will take shape here.
            </div>
          )}
        </div>

        <div className="card p-4 sm:p-5">
          <SectionTitle title={`${new Date().getFullYear()} emotional wellness overview`} subtitle="Average happiness by month, from your check-ins only" icon={Sparkles} />
          {stats && stats.year.entries.length > 0 ? (
            <>
              <div className="h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={yearOverview} margin={{ top: 8, right: 6, left: -22, bottom: 0 }} barCategoryGap="26%">
                    <CartesianGrid vertical={false} strokeDasharray="3 6" />
                    <XAxis dataKey="label" axisLine={false} tickLine={false} />
                    <YAxis domain={[0, 5]} ticks={[0, 1, 2, 3, 4, 5]} axisLine={false} tickLine={false} width={32} />
                    <Tooltip
                      cursor={{ fill: 'var(--surface-2)', radius: 8 }}
                      content={<ChartTooltip formatter={(value) => `${value} / 5 avg happiness`} />}
                    />
                    <Bar dataKey="happiness" name="Happiness" fill="#b293d6" radius={[7, 7, 3, 3]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <p className="mt-1 text-[11px] text-muted">
                {stats.year.entries.length} check-ins so far this year. Months without records stay empty.
              </p>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-app bg-surface-2/50 px-5 py-10 text-center text-xs leading-relaxed text-muted">
              No check-ins this year yet. Your yearly emotional overview will be built from real reflections only.
            </div>
          )}
        </div>
      </section>

      <InfoNote tone="neutral">
        Bloom is not a mental health assessment tool and does not diagnose or treat any condition. Mood check-ins are simply a private way to notice how you feel over time. If you are struggling, you deserve support from a qualified professional or someone you trust.
      </InfoNote>
    </div>
  )
}
