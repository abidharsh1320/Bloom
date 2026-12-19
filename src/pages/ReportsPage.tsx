import { useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import {
  Activity as ActivityIcon,
  CalendarRange,
  Droplets,
  FileDown,
  FileJson,
  FileSpreadsheet,
  FileText,
  HeartHandshake,
  Lightbulb,
  MoonStar,
  NotebookPen,
  Smile,
  Sparkles,
  Table2,
  UtensilsCrossed,
} from 'lucide-react'
import { useApp } from '../context/AppContext'
import { buildBackupPayload } from '../services/backup'
import { downloadJson, timestampSlug } from '../services/download'
import {
  buildYearlyReport,
  downloadYearlyCsv,
  downloadYearlyReportPdf,
  type YearlyReport,
} from '../services/reports'
import { MEDICAL_DISCLAIMER } from '../utils/constants'
import { formatDate, formatMinutes, yearOptions } from '../utils/dates'
import {
  Button,
  ChartTooltip,
  EmptyState,
  InfoNote,
  PageHeader,
  SectionTitle,
  StatCard,
} from '../components/ui'

type ExportingKind = 'pdf' | 'csv' | 'json' | null

function formatReportDate(report: YearlyReport): string {
  return formatDate(new Date(report.generatedAt), 'd MMM yyyy, HH:mm')
}

export function ReportsPage() {
  const { settings, updateSettings, addToast } = useApp()
  const currentYear = new Date().getFullYear()
  const years = useMemo(() => yearOptions(6), [])
  const [year, setYear] = useState(currentYear)
  const [exporting, setExporting] = useState<ExportingKind>(null)

  const report = useLiveQuery(
    () => (settings ? buildYearlyReport(year, settings) : Promise.resolve(undefined)),
    [year, settings],
  )

  if (!settings) return null

  const runExport = async (kind: Exclude<ExportingKind, null>) => {
    if (!report) return
    setExporting(kind)
    try {
      // Let the button show its loading state before the (synchronous) file generation begins.
      await new Promise((resolve) => window.setTimeout(resolve, 40))
      if (kind === 'pdf') {
        downloadYearlyReportPdf(report)
        addToast({
          title: `Your ${year} review is ready`,
          message: 'The PDF was saved to your device’s downloads folder.',
          tone: 'success',
        })
      } else if (kind === 'csv') {
        downloadYearlyCsv(report)
        addToast({
          title: `Yearly summary CSV exported`,
          message: 'It contains the overview, monthly breakdown, habits and observations from your real records.',
          tone: 'success',
        })
      } else {
        const payload = await buildBackupPayload()
        downloadJson(`bloom-backup-${timestampSlug()}.json`, payload)
        await updateSettings({ lastBackupAt: new Date().toISOString() })
        addToast({
          title: 'Full backup downloaded',
          message: 'Keep the JSON file somewhere safe. You can restore it from Privacy & data.',
          tone: 'success',
        })
      }
    } catch (error) {
      addToast({
        title: 'Export could not be completed',
        message: error instanceof Error ? error.message : 'Please try again.',
        tone: 'error',
      })
    } finally {
      setExporting(null)
    }
  }

  const s = report?.summary
  const daysInYear = s?.daysInRange ?? 365
  const avgProtein = s && s.nutritionDays > 0 ? s.nutrition.protein / s.nutritionDays : null
  const avgFibre = s && s.nutritionDays > 0 ? s.nutrition.fibre / s.nutritionDays : null
  const avgCalories = s && s.nutritionDays > 0 ? s.nutrition.calories / s.nutritionDays : null

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Yearly report"
        icon={FileText}
        title="Your year in review"
        subtitle="A calm, printable keepsake built only from the records you kept this year. Missing days stay missing — nothing is filled in, estimated for you, or turned into a grade."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              <span className="sr-only">Report year</span>
              <select
                className="select w-auto py-2.5 pr-9 text-sm font-semibold"
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
                aria-label="Choose report year"
              >
                {years.map((option) => (
                  <option key={option} value={option}>
                    {option}
                  </option>
                ))}
              </select>
            </label>
            <Button
              icon={FileDown}
              loading={exporting === 'pdf'}
              disabled={!report || (exporting !== null && exporting !== 'pdf')}
              onClick={() => void runExport('pdf')}
            >
              Download PDF
            </Button>
          </div>
        }
      />

      {/* Export options */}
      <section className="card p-4 sm:p-5">
        <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-app">
              <Sparkles size={18} />
            </span>
            <div>
              <h2 className="font-display text-lg font-semibold leading-tight">Take your {year} review with you</h2>
              <p className="mt-0.5 max-w-xl text-xs leading-relaxed text-muted">
                Files are generated right here in your browser. A PDF for keeping or printing, a CSV summary for spreadsheets, and a full JSON backup of everything.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              icon={FileDown}
              loading={exporting === 'pdf'}
              disabled={!report || (exporting !== null && exporting !== 'pdf')}
              onClick={() => void runExport('pdf')}
            >
              Yearly PDF
            </Button>
            <Button
              variant="secondary"
              icon={FileSpreadsheet}
              loading={exporting === 'csv'}
              disabled={!report || (exporting !== null && exporting !== 'csv')}
              onClick={() => void runExport('csv')}
            >
              Summary CSV
            </Button>
            <Button
              variant="secondary"
              icon={FileJson}
              loading={exporting === 'json'}
              disabled={exporting !== null && exporting !== 'json'}
              onClick={() => void runExport('json')}
            >
              Full JSON backup
            </Button>
          </div>
        </div>
      </section>

      {!report ? (
        <div className="space-y-3">
          <div className="skeleton h-36" />
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {[0, 1, 2, 3].map((item) => (
              <div key={item} className="skeleton h-28" />
            ))}
          </div>
          <div className="skeleton h-64" />
        </div>
      ) : (
        <>
          {/* Hero */}
          <section className="card relative overflow-hidden bg-gradient-hero p-5 sm:p-7">
            <div className="relative max-w-2xl">
              <p className="eyebrow mb-2">Bloom · Yearly wellness review · {report.year}</p>
              <h2 className="font-display text-2xl font-semibold leading-tight tracking-tight sm:text-3xl">
                {report.displayName ? `${report.displayName}’s ${report.year}, gathered gently` : `A gentle look back at ${report.year}`}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-soft">
                {report.hasAnyData
                  ? `You recorded something on ${s?.activeDays ?? 0} of ${daysInYear} days in ${report.year}. This page and the PDF bring those real entries together — your meals, movement, rest, moods, routines and reflections.`
                  : `There are no wellness records saved for ${report.year} yet. Nothing has been invented to fill the space — this review is simply waiting for real entries whenever you are ready.`}
              </p>
              <p className="mt-3 text-[11px] text-muted">Prepared {formatReportDate(report)} · generated locally on this device</p>
            </div>
          </section>

          {!report.hasAnyData && (
            <EmptyState
              icon={CalendarRange}
              title={`No records for ${report.year}`}
              description="Once you log meals, water, movement, sleep, moods, habits or notes in this year, your summary cards, monthly table and PDF will fill with your own data. You can still download an honest, empty review."
              action={
                <Button icon={FileDown} onClick={() => void runExport('pdf')}>
                  Download PDF anyway
                </Button>
              }
            />
          )}

          {/* Summary cards */}
          {s && (
            <section>
              <SectionTitle
                title={`${report.year} at a glance`}
                subtitle="Every figure uses only days or entries you actually recorded"
                icon={Table2}
              />
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4 sm:gap-4">
                <StatCard
                  icon={CalendarRange}
                  label="Days with a record"
                  value={s.activeDays}
                  unit={`of ${daysInYear}`}
                  hint={`${Math.round((s.activeDays / Math.max(1, daysInYear)) * 100)}% of the year had at least one entry.`}
                  progress={(s.activeDays / Math.max(1, daysInYear)) * 100}
                  tone="lavender"
                />
                <StatCard
                  icon={UtensilsCrossed}
                  label="Avg on food days"
                  value={avgProtein !== null ? avgProtein.toFixed(1) : '—'}
                  unit={avgProtein !== null ? 'g protein' : undefined}
                  hint={
                    s.nutritionDays > 0
                      ? `${s.nutritionDays} recorded food ${s.nutritionDays === 1 ? 'day' : 'days'} · est. ${avgCalories ? Math.round(avgCalories) : 0} kcal · fibre ${avgFibre?.toFixed(1)} g. Estimates only.`
                      : 'No meals recorded this year.'
                  }
                  tone="sage"
                />
                <StatCard
                  icon={Droplets}
                  label="Hydration"
                  value={s.waterDays > 0 ? (s.waterMl / 1000).toFixed(1) : '—'}
                  unit={s.waterDays > 0 ? 'L total' : undefined}
                  hint={
                    s.waterDays > 0
                      ? `Across ${s.waterDays} recorded ${s.waterDays === 1 ? 'day' : 'days'} · avg ${Math.round(s.waterAverageMl ?? 0)} ml on ${s.waterDays === 1 ? 'that day' : 'those days'}.`
                      : 'No water logged this year.'
                  }
                  tone="slate"
                />
                <StatCard
                  icon={ActivityIcon}
                  label="Movement"
                  value={s.activityDays > 0 ? formatMinutes(s.activityMinutes) : '—'}
                  hint={
                    s.activityDays > 0
                      ? `${s.activitySessions} ${s.activitySessions === 1 ? 'session' : 'sessions'} across ${s.activityDays} ${s.activityDays === 1 ? 'day' : 'days'}.`
                      : 'No movement sessions recorded.'
                  }
                  tone="peach"
                />
                <StatCard
                  icon={MoonStar}
                  label="Avg sleep"
                  value={s.sleepAverageMin !== null ? (s.sleepAverageMin / 60).toFixed(1) : '—'}
                  unit={s.sleepAverageMin !== null ? 'hrs / recorded night' : undefined}
                  hint={
                    s.sleepDays > 0
                      ? `${s.sleepDays} recorded ${s.sleepDays === 1 ? 'night' : 'nights'} · avg quality ${s.sleepAverageQuality?.toFixed(1) ?? '—'}/5${s.sleepConsistency !== null ? ` · consistency ${s.sleepConsistency}/100` : ''}.`
                      : 'No sleep logged this year.'
                  }
                  tone="lavender"
                />
                <StatCard
                  icon={Smile}
                  label="Mood check-ins"
                  value={s.moodDays}
                  unit={s.moodAverage !== null ? `· avg ${s.moodAverage.toFixed(1)}/5` : undefined}
                  hint={
                    s.moodDays > 0
                      ? `${report.topMood ? `Most logged feeling: ${report.topMood.label}. ` : ''}Self-reported reflections, not a clinical measure.`
                      : 'No mood check-ins this year.'
                  }
                  tone="gold"
                />
                <StatCard
                  icon={HeartHandshake}
                  label="Habit completion"
                  value={s.habitCompletion !== null ? Math.round(s.habitCompletion) : '—'}
                  unit={s.habitCompletion !== null ? '%' : undefined}
                  hint={
                    s.habitCompletion !== null
                      ? `${s.habitCompletions} ${s.habitCompletions === 1 ? 'check-in' : 'check-ins'} completed vs about ${Math.round(s.habitOpportunities)} scheduled ${Math.round(s.habitOpportunities) === 1 ? 'opportunity' : 'opportunities'}. Rest days excluded.`
                      : report.habits.length > 0
                        ? 'No check-ins recorded yet this year.'
                        : 'No active habits this year.'
                  }
                  progress={s.habitCompletion ?? undefined}
                  tone="blush"
                />
                <StatCard
                  icon={NotebookPen}
                  label="Reflections & journal"
                  value={report.journalCount + report.reflectionCount}
                  unit="written"
                  hint={`${report.journalCount} journal ${report.journalCount === 1 ? 'entry' : 'entries'} · ${report.reflectionCount} daily ${report.reflectionCount === 1 ? 'reflection' : 'reflections'} · ${s.observationCount} ${s.observationCount === 1 ? 'observation' : 'observations'}.`}
                  tone="sage"
                />
              </div>
            </section>
          )}

          {/* Monthly table + chart */}
          {report.hasAnyData && (
            <>
              <section className="grid gap-4 xl:grid-cols-[1.05fr_.95fr]">
                <div className="card flex flex-col p-4 sm:p-5">
                  <SectionTitle
                    title="Days with a record"
                    subtitle="Any logged meal, water, movement, sleep, mood, habit, journal, reflection or observation"
                    icon={CalendarRange}
                  />
                  <div className="h-[250px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={report.months.map((m) => ({ ...m, name: m.label }))} margin={{ top: 16, right: 8, left: -22, bottom: 0 }} barCategoryGap="26%">
                        <CartesianGrid vertical={false} strokeDasharray="3 6" />
                        <XAxis dataKey="label" axisLine={false} tickLine={false} />
                        <YAxis allowDecimals={false} axisLine={false} tickLine={false} width={36} />
                        <Tooltip
                          cursor={{ fill: 'var(--surface-2)', radius: 8 }}
                          content={<ChartTooltip formatter={(value) => `${value} ${value === 1 ? 'day' : 'days'} with a record`} />}
                        />
                        <Bar dataKey="activeDays" name="Days recorded" fill="#9671c2" radius={[6, 6, 2, 2]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                  <p className="mt-2 text-[11px] leading-relaxed text-muted">
                    Months with no records show no bar. In {currentYear === year ? 'the current year, days after today have not happened yet and stay blank.' : 'a past year, gaps simply mean nothing was logged that month.'}
                  </p>
                </div>

                <div className="card p-4 sm:p-5">
                  <SectionTitle
                    title="Mood mix"
                    subtitle={`${s?.moodDays ?? 0} check-ins in ${report.year}`}
                    icon={Smile}
                  />
                  {report.moodMix.length > 0 ? (
                    <div className="space-y-3">
                      {report.moodMix.map((mood) => (
                        <div key={mood.label}>
                          <div className="mb-1 flex items-center justify-between text-xs">
                            <span className="flex items-center gap-1.5 font-medium text-soft">
                              <span className="h-2 w-2 rounded-full" style={{ background: mood.color }} />
                              {mood.label}
                            </span>
                            <span className="font-semibold tabular-nums text-app">
                              {mood.count} <span className="font-normal text-muted">({Math.round((mood.count / Math.max(1, s?.moodDays ?? 1)) * 100)}%)</span>
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${(mood.count / report.moodMix[0].count) * 100}%`, background: mood.color }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-dashed border-app px-4 py-8 text-center text-xs leading-relaxed text-muted">
                      No mood check-ins were recorded in {report.year}.
                    </p>
                  )}
                </div>
              </section>

              <section className="card overflow-hidden">
                <div className="border-b border-app px-4 py-4 sm:px-5">
                  <SectionTitle
                    title={`${report.year} month by month`}
                    subtitle="Dashes mean nothing was recorded that month — never zero."
                    icon={Table2}
                  />
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[900px] text-left text-sm">
                    <thead>
                      <tr className="border-b border-app bg-surface-2 text-[10px] font-bold uppercase tracking-wide text-muted">
                        <th className="px-4 py-2.5">Month</th>
                        <th className="px-3 py-2.5 text-right">Active days</th>
                        <th className="px-3 py-2.5 text-right">Avg kcal / food day</th>
                        <th className="px-3 py-2.5 text-right">Avg protein</th>
                        <th className="px-3 py-2.5 text-right">Avg fibre</th>
                        <th className="px-3 py-2.5 text-right">Avg water</th>
                        <th className="px-3 py-2.5 text-right">Movement</th>
                        <th className="px-3 py-2.5 text-right">Avg sleep</th>
                        <th className="px-3 py-2.5 text-right">Avg mood</th>
                        <th className="px-3 py-2.5 text-right">Habits</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border)]">
                      {report.months.map((month) => {
                        const empty = month.activeDays === 0
                        return (
                          <tr key={month.month} className={empty ? 'opacity-55' : ''}>
                            <td className="px-4 py-2.5 text-xs font-semibold text-app">{month.label}</td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.activeDays > 0 ? month.activeDays : '—'}</td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.avgCalories ?? '—'}</td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.avgProtein !== null ? `${month.avgProtein} g` : '—'}</td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.avgFibre !== null ? `${month.avgFibre} g` : '—'}</td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.avgWaterMl !== null ? `${month.avgWaterMl} ml` : '—'}</td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.activityDays > 0 ? formatMinutes(month.activityMinutes) : '—'}</td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.avgSleepMin !== null ? `${(month.avgSleepMin / 60).toFixed(1)} h` : '—'}</td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.moodAvg !== null ? `${month.moodAvg} / 5` : '—'}</td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{month.habitCompletion !== null ? `${Math.round(month.habitCompletion)}%` : '—'}</td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="border-t border-app px-4 py-3 text-[11px] leading-relaxed text-muted sm:px-5">
                  Averages are calculated over recorded days or nights only. Nutrition values are estimates based on the foods and portions you entered.
                </div>
              </section>

              {/* Habits */}
              <section className="card overflow-hidden">
                <div className="border-b border-app px-4 py-4 sm:px-5">
                  <SectionTitle
                    title="Habits & routines"
                    subtitle="Completed check-ins compared with scheduled opportunities from when each habit was created"
                    icon={HeartHandshake}
                  />
                </div>
                {report.habits.length === 0 ? (
                  <div className="px-5 py-8 text-center">
                    <p className="text-sm font-semibold">No habits set up for {report.year}</p>
                    <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted">
                      When you create habits and check in, their consistency and best streaks for the year will be summarised here and in your PDF.
                    </p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] text-left text-sm">
                      <thead>
                        <tr className="border-b border-app bg-surface-2 text-[10px] font-bold uppercase tracking-wide text-muted">
                          <th className="px-4 py-2.5">Habit</th>
                          <th className="px-3 py-2.5">Rhythm</th>
                          <th className="px-3 py-2.5 text-right">Completed</th>
                          <th className="px-3 py-2.5 text-right">Planned</th>
                          <th className="px-3 py-2.5 text-right">Completion</th>
                          <th className="px-3 py-2.5 text-right">Best streak</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {report.habits.map((habit) => (
                          <tr key={habit.id}>
                            <td className="px-4 py-2.5">
                              <span className="flex items-center gap-2 text-xs font-semibold text-app">
                                <span aria-hidden="true">{habit.emoji}</span>
                                <span className="truncate">{habit.name}</span>
                                {habit.archived && <span className="chip px-2 py-0.5 text-[9px]">Archived</span>}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-muted">
                              {habit.frequency === 'weekly' ? 'Weekly target' : habit.frequency === 'custom' ? 'Specific days' : 'Daily'}
                            </td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{habit.done}</td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">{Math.round(habit.expected)}</td>
                            <td className="px-3 py-2.5 text-right text-xs font-semibold tabular-nums text-app">
                              {habit.completion !== null ? `${Math.round(habit.completion)}%` : '—'}
                            </td>
                            <td className="px-3 py-2.5 text-right text-xs tabular-nums text-soft">
                              {habit.longestStreak} {habit.longestStreak === 1 ? 'day' : 'days'}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>

              {/* Observations + writing */}
              <section className="grid gap-4 lg:grid-cols-2">
                <div className="card p-4 sm:p-5">
                  <SectionTitle
                    title="Personal observations"
                    subtitle={`${report.observations.length} ${report.observations.length === 1 ? 'category has' : 'categories have'} entries in ${report.year}`}
                    icon={Sparkles}
                  />
                  {report.observations.length > 0 ? (
                    <div className="space-y-3">
                      {report.observations.slice(0, 8).map((observation) => (
                        <div key={observation.name}>
                          <div className="mb-1 flex items-center justify-between gap-2 text-xs">
                            <span className="flex min-w-0 items-center gap-1.5 font-medium text-soft">
                              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: observation.color }} />
                              <span className="truncate">{observation.name}</span>
                            </span>
                            <span className="shrink-0 tabular-nums text-muted">
                              {observation.count}×{observation.averageIntensity !== null ? ` · avg ${observation.averageIntensity.toFixed(1)}/10` : ''}
                            </span>
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-full bg-surface-3">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${(observation.count / report.observations[0].count) * 100}%`,
                                background: observation.color,
                              }}
                            />
                          </div>
                          {observation.lastDate && (
                            <p className="mt-1 text-[10px] text-muted">Last noted {formatDate(observation.lastDate, 'd MMM yyyy')}</p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="rounded-2xl border border-dashed border-app px-4 py-8 text-center text-xs leading-relaxed text-muted">
                      No personal observations were logged in {report.year}.
                    </p>
                  )}
                </div>

                <div className="card bg-gradient-hero p-4 sm:p-5">
                  <SectionTitle title="Words & reflections" subtitle="The quieter parts of your year" icon={NotebookPen} />
                  <div className="grid grid-cols-2 gap-3">
                    {[
                      { label: 'Journal entries', value: report.journalCount },
                      { label: 'Daily reflections', value: report.reflectionCount },
                      { label: 'Appointments noted', value: report.appointmentCount },
                      { label: 'Calendar entries', value: report.calendarEntryCount },
                    ].map((item) => (
                      <div key={item.label} className="rounded-2xl border border-app bg-surface p-3.5">
                        <p className="stat-number text-2xl font-semibold leading-none">{item.value}</p>
                        <p className="mt-1.5 text-[11px] font-medium text-muted">{item.label}</p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-4 text-xs leading-relaxed text-soft">
                    {report.journalCount + report.reflectionCount > 0
                      ? 'Your written entries stay in your Journal and on your dashboard reflections. Open them anytime to revisit what you were thinking and feeling.'
                      : 'No journal entries or daily reflections were saved this year. Writing even one line can be a gentle way to notice how things are going.'}
                  </p>
                  {settings.modules.journal && (
                    <Link
                      to="/journal"
                      className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary-app"
                    >
                      <NotebookPen size={13} /> Open your journal
                    </Link>
                  )}
                </div>
              </section>

              {settings.modules.insights && (
                <InfoNote tone="neutral" icon={Lightbulb}>
                  Want a softer, non-numeric summary?{' '}
                  <Link to="/insights" className="font-semibold text-primary-app">
                    See your gentle insights for this week, month or year
                  </Link>
                  .
                </InfoNote>
              )}
            </>
          )}

          <InfoNote tone="blush">
            <strong>Estimates, not assessments.</strong> {MEDICAL_DISCLAIMER}
          </InfoNote>
        </>
      )}
    </div>
  )
}
