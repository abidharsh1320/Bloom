import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import {
  Activity as ActivityIcon,
  CalendarCheck,
  Droplets,
  HeartHandshake,
  Lightbulb,
  MoonStar,
  NotebookPen,
  RefreshCw,
  Smile,
  Sparkles,
  Sprout,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import {
  generateInsights,
  type Insight,
  type InsightCategory,
  type InsightPeriod,
} from '../services/insights'
import { Button, EmptyState, InfoNote, PageHeader, SegmentedControl, Toggle } from '../components/ui'

const PERIOD_OPTIONS: { value: InsightPeriod; label: string }[] = [
  { value: 'week', label: 'This week' },
  { value: 'month', label: 'This month' },
  { value: 'year', label: 'This year' },
]

const CATEGORY_META: Record<InsightCategory, { label: string; icon: LucideIcon; tint: string }> = {
  sleep: { label: 'Sleep', icon: MoonStar, tint: '#9671c2' },
  hydration: { label: 'Hydration', icon: Droplets, tint: '#7389a8' },
  activity: { label: 'Movement', icon: ActivityIcon, tint: '#eb7c4d' },
  nutrition: { label: 'Nutrition', icon: UtensilsCrossed, tint: '#5c8d66' },
  habits: { label: 'Habits', icon: HeartHandshake, tint: '#d66a80' },
  mood: { label: 'Mood', icon: Smile, tint: '#e0a93b' },
  observations: { label: 'Observations', icon: Sparkles, tint: '#9671c2' },
  consistency: { label: 'Consistency', icon: CalendarCheck, tint: '#5c8d66' },
  journal: { label: 'Journal', icon: NotebookPen, tint: '#b293d6' },
  welcome: { label: 'Getting started', icon: Sprout, tint: '#7d58a7' },
}

const TONE_STYLE: Record<Insight['tone'], { chip: string; label: string }> = {
  positive: {
    chip: 'bg-sage-100 text-sage-700 dark:bg-sage-900/40 dark:text-sage-200',
    label: 'Encouraging',
  },
  neutral: {
    chip: 'bg-lavender-100 text-lavender-700 dark:bg-lavender-900/40 dark:text-lavender-200',
    label: 'Pattern',
  },
  reflective: {
    chip: 'bg-blush-100 text-blush-700 dark:bg-blush-900/40 dark:text-blush-200',
    label: 'For reflection',
  },
}

const PERIOD_WORDS: Record<InsightPeriod, string> = {
  day: 'today',
  week: 'this week',
  month: 'this month',
  year: 'this year',
}

export function InsightsPage() {
  const { settings, updateSettings, addToast } = useApp()
  const [period, setPeriod] = useState<InsightPeriod>('week')
  const [category, setCategory] = useState<'all' | InsightCategory>('all')
  const [nonce, setNonce] = useState(0)

  const enabled = settings?.insightsEnabled ?? true
  const weekStartsOn = settings?.weekStartsOn ?? 1

  const insights = useLiveQuery(
    () => (settings && settings.insightsEnabled ? generateInsights(settings, period) : Promise.resolve([])),
    [period, weekStartsOn, enabled, nonce, settings],
    [] as Insight[] | undefined,
  )

  const list = insights ?? []
  const categoriesPresent = useMemo(
    () => Array.from(new Set(list.map((insight) => insight.category))),
    [list],
  )
  const filtered = category === 'all' ? list : list.filter((insight) => insight.category === category)

  if (!settings) return null

  const toggleEnabled = async (checked: boolean) => {
    await updateSettings({ insightsEnabled: checked })
    addToast({
      title: checked ? 'Gentle insights turned on' : 'Gentle insights turned off',
      message: checked
        ? 'Bloom will reflect patterns from your own records.'
        : 'You can turn them back on whenever you like.',
      tone: 'info',
    })
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Gentle insights"
        icon={Lightbulb}
        title="Patterns worth noticing"
        subtitle="Simple, rule-based reflections generated on your device from the records you keep. No AI service, no diagnosis, no judgement — just a calm noticing of what your own data shows."
        actions={
          <Button
            variant="secondary"
            icon={RefreshCw}
            onClick={() => {
              setNonce((value) => value + 1)
              addToast({ title: 'Insights refreshed', message: 'Recalculated from your latest records.', tone: 'info' })
            }}
            disabled={!settings.insightsEnabled}
          >
            Refresh
          </Button>
        }
      />

      {!settings.insightsEnabled ? (
        <div className="card p-6 sm:p-8">
          <EmptyState
            icon={Lightbulb}
            title="Gentle insights are switched off"
            description="When this is on, Bloom looks at your own records for the selected period and writes short, plain-language observations. It never sends anything anywhere and never offers medical advice."
            action={
              <Button
                icon={Lightbulb}
                onClick={() => {
                  void toggleEnabled(true)
                }}
              >
                Turn insights on
              </Button>
            }
          />
        </div>
      ) : (
        <>
          <section className="card p-4 sm:p-5">
            <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
                <SegmentedControl
                  ariaLabel="Insight period"
                  value={period}
                  onChange={(value) => {
                    setPeriod(value)
                    setCategory('all')
                  }}
                  options={PERIOD_OPTIONS}
                />
                <span className="text-xs text-muted">
                  Looking at your records {PERIOD_WORDS[period]} · compared gently with the period before
                </span>
              </div>
              <div className="lg:w-[290px]">
                <Toggle
                  checked={settings.insightsEnabled}
                  onChange={(checked) => void toggleEnabled(checked)}
                  label="Insights enabled"
                  description="These cards also appear on your dashboard when enabled."
                />
              </div>
            </div>

            {categoriesPresent.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-app pt-4">
                <button
                  type="button"
                  onClick={() => setCategory('all')}
                  aria-pressed={category === 'all'}
                  className={`chip transition-colors ${category === 'all' ? 'chip-active' : ''}`}
                >
                  All ({list.length})
                </button>
                {categoriesPresent.map((item) => {
                  const meta = CATEGORY_META[item]
                  const count = list.filter((insight) => insight.category === item).length
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setCategory(item)}
                      aria-pressed={category === item}
                      className={`chip transition-colors ${category === item ? 'chip-active' : ''}`}
                    >
                      <meta.icon size={13} />
                      {meta.label} ({count})
                    </button>
                  )
                })}
              </div>
            )}
          </section>

          {filtered.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title="Nothing to reflect on yet"
              description={
                list.length === 0
                  ? `There are no insights for ${PERIOD_WORDS[period]} yet. Add a meal, glass of water, movement session, mood check-in or habit, and check back — insights grow only from real records.`
                  : 'No insights in this category for the selected period. Try “All” or another period.'
              }
            />
          ) : (
            <section className="grid gap-4 lg:grid-cols-2">
              {filtered.map((insight) => {
                const meta = CATEGORY_META[insight.category]
                const tone = TONE_STYLE[insight.tone]
                const Icon = meta.icon
                return (
                  <article key={insight.id} className="card card-hover relative overflow-hidden p-5 sm:p-6">
                    <span
                      className="absolute inset-y-0 left-0 w-1"
                      style={{ background: meta.tint }}
                      aria-hidden="true"
                    />
                    <div className="flex items-start justify-between gap-3">
                      <span
                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl"
                        style={{ background: `color-mix(in srgb, ${meta.tint} 16%, transparent)`, color: meta.tint }}
                      >
                        <Icon size={19} />
                      </span>
                      <div className="flex flex-wrap items-center justify-end gap-1.5">
                        <span className="chip px-2.5 py-0.5 text-[10px]">{meta.label}</span>
                        <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${tone.chip}`}>
                          {tone.label}
                        </span>
                      </div>
                    </div>
                    <h2 className="mt-4 font-display text-xl font-semibold leading-snug tracking-tight">
                      {insight.title}
                    </h2>
                    <p className="mt-2 text-sm leading-relaxed text-soft">{insight.body}</p>
                  </article>
                )
              })}
            </section>
          )}

          <InfoNote tone="neutral">
            <strong>How these are made:</strong> Bloom applies fixed, transparent rules to the records in the selected period — for example, counting days with entries or comparing averages with the previous period. Insights are not generated by an external AI service, are not stored as a score, and never diagnose or predict health conditions. They are simply prompts for your own reflection.
            {settings.modules.analytics && (
              <>
                {' '}
                <Link to="/analytics" className="font-semibold text-primary-app">
                  Explore the full charts in Analytics
                </Link>
                .
              </>
            )}
          </InfoNote>

          <InfoNote tone="blush">
            <strong>A note on wellbeing:</strong> A pattern in an app cannot tell you what is happening in your body or mind. If something you notice worries you or affects daily life, consider speaking with a qualified healthcare professional. Your records can be a helpful conversation starter if you choose to share them.
          </InfoNote>
        </>
      )}
    </div>
  )
}
