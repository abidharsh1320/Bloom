import { useMemo, useRef, useState, type ChangeEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { differenceInCalendarDays, format } from 'date-fns'
import { useNavigate } from 'react-router-dom'
import {
  Activity as ActivityIcon,
  AlertTriangle,
  BookOpen,
  CalendarHeart,
  CheckCircle2,
  ClipboardList,
  Clock,
  Database,
  Download,
  Droplets,
  FileJson,
  FileSpreadsheet,
  HardDrive,
  HeartHandshake,
  Info,
  Lock,
  MoonStar,
  NotebookPen,
  RefreshCw,
  ShieldCheck,
  Smile,
  Sparkles,
  Trash2,
  Upload,
  UtensilsCrossed,
} from 'lucide-react'
import { db, initializeDatabase } from '../database/db'
import {
  clearWellnessData,
  deleteEntireDatabase,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import {
  BACKUP_SCHEMA_VERSION,
  DATA_COLLECTION_LABELS,
  buildBackupPayload,
  ensureEssentials,
  parseBackupText,
  restoreBackup,
  type BackupPreview,
  type RestoreMode,
  type RestoreResult,
} from '../services/backup'
import { downloadJson, timestampSlug } from '../services/download'
import {
  CSV_KIND_LABELS,
  countCsvRows,
  exportTrackerCsv,
  type CsvKind,
} from '../services/export'
import { MEDICAL_DISCLAIMER, PRIVACY_POINTS } from '../utils/constants'
import { formatDate, yearOptions } from '../utils/dates'
import {
  Button,
  ConfirmDialog,
  InfoNote,
  Modal,
  PageHeader,
  SectionTitle,
} from '../components/ui'

const CSV_KINDS: CsvKind[] = [
  'food',
  'water',
  'activity',
  'sleep',
  'mood',
  'habits',
  'journal',
  'reflections',
  'observations',
  'cycles',
  'appointments',
]

const CSV_ICONS: Record<CsvKind, typeof UtensilsCrossed> = {
  food: UtensilsCrossed,
  water: Droplets,
  activity: ActivityIcon,
  sleep: MoonStar,
  mood: Smile,
  habits: HeartHandshake,
  journal: NotebookPen,
  reflections: BookOpen,
  observations: Sparkles,
  cycles: CalendarHeart,
  appointments: ClipboardList,
}

interface StorageCounts {
  customFoods: number
  foodEntries: number
  mealTemplates: number
  waterEntries: number
  activitySessions: number
  sleepRecords: number
  moodCheckins: number
  habits: number
  habitLogs: number
  journalEntries: number
  reflections: number
  observationEntries: number
  observationCategories: number
  calendarEntries: number
  appointmentNotes: number
}

async function readStorageCounts(): Promise<StorageCounts> {
  const [
    customFoods,
    foodEntries,
    mealTemplates,
    waterEntries,
    activitySessions,
    sleepRecords,
    moodCheckins,
    habits,
    habitLogs,
    journalEntries,
    reflections,
    observationEntries,
    observationCategories,
    calendarEntries,
    appointmentNotes,
  ] = await Promise.all([
    db.foods.filter((food) => food.isCustom).count(),
    db.foodEntries.count(),
    db.mealTemplates.count(),
    db.waterEntries.count(),
    db.activities.count(),
    db.sleepEntries.count(),
    db.moodEntries.count(),
    db.habits.count(),
    db.habitLogs.count(),
    db.journalEntries.count(),
    db.reflections.count(),
    db.observations.count(),
    db.observationCategories.count(),
    db.cycles.count(),
    db.appointments.count(),
  ])
  return {
    customFoods,
    foodEntries,
    mealTemplates,
    waterEntries,
    activitySessions,
    sleepRecords,
    moodCheckins,
    habits,
    habitLogs,
    journalEntries,
    reflections,
    observationEntries,
    observationCategories,
    calendarEntries,
    appointmentNotes,
  }
}

function safeFormat(iso: string | undefined, pattern: string): string {
  if (!iso) return 'an unknown date'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'an unknown date'
  return format(date, pattern)
}

export function PrivacyPage() {
  const { settings, updateSettings, addToast } = useApp()
  const navigate = useNavigate()

  /* --------------------------------- Backup --------------------------------- */

  const [downloading, setDownloading] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  /* --------------------------------- Restore -------------------------------- */

  const [preview, setPreview] = useState<BackupPreview | null>(null)
  const [previewOpen, setPreviewOpen] = useState(false)
  const [restoreError, setRestoreError] = useState<string | null>(null)
  const [restoring, setRestoring] = useState(false)
  const [pendingMode, setPendingMode] = useState<RestoreMode | null>(null)
  const [replaceConfirmOpen, setReplaceConfirmOpen] = useState(false)
  const [result, setResult] = useState<RestoreResult | null>(null)

  /* ----------------------------------- CSV ---------------------------------- */

  const [csvYear, setCsvYear] = useState<string>('all')
  const [exportingCsv, setExportingCsv] = useState<CsvKind | null>(null)
  const csvYearOptions = useMemo(() => yearOptions(6), [])

  /* --------------------------------- Danger --------------------------------- */

  const [clearOpen, setClearOpen] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleteText, setDeleteText] = useState('')
  const [deleting, setDeleting] = useState(false)

  /* --------------------------------- Queries -------------------------------- */

  const storage = useLiveQuery(() => readStorageCounts(), [])
  const csvCounts = useLiveQuery(
    () =>
      Promise.all(
        CSV_KINDS.map(
          async (kind) =>
            [kind, await countCsvRows(kind, csvYear === 'all' ? undefined : Number(csvYear))] as const,
        ),
      ),
    [csvYear],
  )
  const csvCountMap = useMemo(() => {
    const map: Partial<Record<CsvKind, number>> = {}
    for (const [kind, count] of csvCounts ?? []) map[kind] = count
    return map
  }, [csvCounts])

  if (!settings) return null

  const selectedCsvYear = csvYear === 'all' ? undefined : Number(csvYear)

  const backupDate = settings.lastBackupAt ? new Date(settings.lastBackupAt) : null
  const backupValid = Boolean(backupDate && !Number.isNaN(backupDate.getTime()))
  const backupAgeDays = backupValid && backupDate ? differenceInCalendarDays(new Date(), backupDate) : null
  const backupStatus: 'never' | 'overdue' | 'due' | 'fresh' =
    backupAgeDays === null ? 'never' : backupAgeDays >= 14 ? 'overdue' : backupAgeDays >= 7 ? 'due' : 'fresh'

  const backupStatusCopy: Record<typeof backupStatus, { title: string; body: string; box: string; badge: string }> = {
    never: {
      title: 'No backup yet',
      body: 'Your records live only in this browser right now. Downloading a backup gives you a private copy you can restore later if this browser’s storage is cleared or you move to another device.',
      box: 'border-blush-200 bg-blush-50 dark:border-blush-800/70 dark:bg-blush-900/25',
      badge: 'bg-blush-100 text-blush-700 dark:bg-blush-900/50 dark:text-blush-100',
    },
    overdue: {
      title: `It has been ${backupAgeDays} days since your last backup`,
      body: 'A quick backup now keeps your recent entries safe. It only takes a moment and stays entirely on your device.',
      box: 'border-blush-200 bg-blush-50 dark:border-blush-800/70 dark:bg-blush-900/25',
      badge: 'bg-blush-100 text-blush-700 dark:bg-blush-900/50 dark:text-blush-100',
    },
    due: {
      title: `Last backup was ${backupAgeDays} ${backupAgeDays === 1 ? 'day' : 'days'} ago`,
      body: 'It may be a nice moment to refresh your backup so your latest entries are included.',
      box: 'border-amber-200 bg-amber-50 dark:border-amber-800/60 dark:bg-amber-900/20',
      badge: 'bg-amber-100 text-amber-800 dark:bg-amber-900/50 dark:text-amber-100',
    },
    fresh: {
      title: 'Your backup is up to date',
      body: `Last backup downloaded ${backupAgeDays === 0 ? 'today' : `${backupAgeDays} ${backupAgeDays === 1 ? 'day' : 'days'} ago`}. Keep the file somewhere you trust — Bloom cannot recover it for you.`,
      box: 'border-sage-200 bg-sage-50 dark:border-sage-800/70 dark:bg-sage-900/25',
      badge: 'bg-sage-100 text-sage-700 dark:bg-sage-900/50 dark:text-sage-100',
    },
  }
  const statusCopy = backupStatusCopy[backupStatus]

  const storageRows: { label: string; value: number; icon: typeof UtensilsCrossed; detail?: string }[] = storage
    ? [
        { label: 'Meal entries', value: storage.foodEntries, icon: UtensilsCrossed, detail: `${storage.customFoods} custom ${storage.customFoods === 1 ? 'food' : 'foods'} · ${storage.mealTemplates} ${storage.mealTemplates === 1 ? 'template' : 'templates'}` },
        { label: 'Water entries', value: storage.waterEntries, icon: Droplets },
        { label: 'Movement sessions', value: storage.activitySessions, icon: ActivityIcon },
        { label: 'Sleep records', value: storage.sleepRecords, icon: MoonStar },
        { label: 'Mood check-ins', value: storage.moodCheckins, icon: Smile },
        { label: 'Habits', value: storage.habits, icon: HeartHandshake, detail: `${storage.habitLogs} check-ins` },
        { label: 'Journal entries', value: storage.journalEntries, icon: NotebookPen },
        { label: 'Daily reflections', value: storage.reflections, icon: BookOpen },
        { label: 'Personal observations', value: storage.observationEntries, icon: Sparkles, detail: `${storage.observationCategories} ${storage.observationCategories === 1 ? 'category' : 'categories'}` },
        { label: 'Calendar entries', value: storage.calendarEntries, icon: CalendarHeart },
        { label: 'Appointment notes', value: storage.appointmentNotes, icon: ClipboardList },
      ]
    : []
  const totalStored =
    (storage?.foodEntries ?? 0) +
    (storage?.waterEntries ?? 0) +
    (storage?.activitySessions ?? 0) +
    (storage?.sleepRecords ?? 0) +
    (storage?.moodCheckins ?? 0) +
    (storage?.habitLogs ?? 0) +
    (storage?.habits ?? 0) +
    (storage?.journalEntries ?? 0) +
    (storage?.reflections ?? 0) +
    (storage?.observationEntries ?? 0) +
    (storage?.calendarEntries ?? 0) +
    (storage?.appointmentNotes ?? 0)

  /* --------------------------------- Actions -------------------------------- */

  const downloadBackup = async () => {
    setDownloading(true)
    try {
      const payload = await buildBackupPayload()
      const stamp = timestampSlug()
      const filename = `bloom-backup-${stamp}.json`
      downloadJson(filename, payload)
      await updateSettings({ lastBackupAt: new Date().toISOString() })
      const recordCount = Object.values(payload.data).reduce(
        (sum: number, list) => sum + (list as unknown[]).length,
        0,
      )
      addToast({
        title: 'Backup downloaded',
        message: `${filename} contains ${recordCount} saved ${recordCount === 1 ? 'item' : 'items'} plus your preferences. Store it somewhere safe.`,
        tone: 'success',
      })
    } catch (error) {
      addToast({
        title: 'Backup could not be created',
        message: error instanceof Error ? error.message : 'Please try again.',
        tone: 'error',
      })
    } finally {
      setDownloading(false)
    }
  }

  const onPickFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setRestoreError(null)
    if (file.size > 30 * 1024 * 1024) {
      setRestoreError('That file is larger than 30 MB. Please check that you selected a Bloom JSON backup.')
      return
    }
    try {
      const text = await file.text()
      const parsed = parseBackupText(text)
      setPreview(parsed)
      setResult(null)
      setPreviewOpen(true)
    } catch (error) {
      setRestoreError(
        error instanceof Error
          ? error.message
          : 'This file could not be read as a Bloom backup. Nothing was changed.',
      )
    }
  }

  const runRestore = async (mode: RestoreMode) => {
    if (!preview) return
    setRestoring(true)
    setPendingMode(mode)
    setRestoreError(null)
    try {
      const outcome = await restoreBackup(preview, mode)
      setResult(outcome)
      setPreviewOpen(false)
      setReplaceConfirmOpen(false)
      setPreview(null)
      addToast({
        title: mode === 'replace' ? 'Backup restored' : 'Backup merged',
        message:
          mode === 'replace'
            ? `${outcome.totalAdded} ${outcome.totalAdded === 1 ? 'item was' : 'items were'} restored. Your current records were replaced with the backup.`
            : `${outcome.totalAdded} new ${outcome.totalAdded === 1 ? 'item was' : 'items were'} added and ${outcome.totalSkipped} ${outcome.totalSkipped === 1 ? 'duplicate was' : 'duplicates were'} skipped. Your existing records and preferences were kept.`,
        tone: 'success',
      })
    } catch (error) {
      setRestoreError(
        error instanceof Error ? error.message : 'The restore could not be completed. Nothing was changed.',
      )
      setReplaceConfirmOpen(false)
    } finally {
      setRestoring(false)
      setPendingMode(null)
    }
  }

  const exportCsv = async (kind: CsvKind) => {
    setExportingCsv(kind)
    try {
      const { filename, count } = await exportTrackerCsv(kind, selectedCsvYear)
      addToast({
        title: `${CSV_KIND_LABELS[kind]} exported`,
        message:
          count > 0
            ? `${count} ${count === 1 ? 'row' : 'rows'} saved to ${filename}.`
            : `${filename} was downloaded with headers only — there were no rows for that period.`,
        tone: 'success',
      })
    } catch (error) {
      addToast({
        title: 'CSV export failed',
        message: error instanceof Error ? error.message : 'Please try again.',
        tone: 'error',
      })
    } finally {
      setExportingCsv(null)
    }
  }

  const runClearWellness = async () => {
    setClearing(true)
    try {
      await clearWellnessData()
      await ensureEssentials()
      setClearOpen(false)
      setResult(null)
      addToast({
        title: 'Wellness records cleared',
        message: 'Your settings, preferences, custom foods and food library were kept. Default observation categories were restored.',
        tone: 'success',
      })
    } catch (error) {
      addToast({
        title: 'Records could not be cleared',
        message: error instanceof Error ? error.message : 'Please try again.',
        tone: 'error',
      })
    } finally {
      setClearing(false)
    }
  }

  const runDeleteEverything = async () => {
    if (deleteText.trim().toUpperCase() !== 'DELETE') return
    setDeleting(true)
    try {
      await deleteEntireDatabase()
      await db.open()
      await initializeDatabase()
      setDeleteOpen(false)
      setDeleteText('')
      setResult(null)
      addToast({
        title: 'Bloom has been reset',
        message: 'Every local record and preference was removed from this browser. You can start fresh whenever you like.',
        tone: 'info',
      })
      navigate('/onboarding', { replace: true })
    } catch (error) {
      addToast({
        title: 'Bloom could not be reset',
        message: error instanceof Error ? error.message : 'Please close other tabs of Bloom and try again.',
        tone: 'error',
      })
      setDeleting(false)
    }
  }

  const previewCountRows = preview
    ? (Object.keys(DATA_COLLECTION_LABELS) as (keyof typeof DATA_COLLECTION_LABELS)[]).map((key) => ({
        key,
        label: DATA_COLLECTION_LABELS[key],
        count: preview.counts[key],
      }))
    : []
  const resultRows = result
    ? (Object.keys(DATA_COLLECTION_LABELS) as (keyof typeof DATA_COLLECTION_LABELS)[])
        .map((key) => ({
          key,
          label: DATA_COLLECTION_LABELS[key],
          added: result.added[key],
          skipped: result.skipped[key],
        }))
        .filter((row) => row.added > 0 || row.skipped > 0)
    : []

  /* --------------------------------- Render --------------------------------- */

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Privacy & data"
        icon={ShieldCheck}
        title="Your data stays yours"
        subtitle="Bloom keeps everything in this browser on this device. Here is exactly what is stored, how to take a copy with you, and how to remove it whenever you choose."
      />

      {/* Backup & restore */}
      <section className="card p-4 sm:p-6" id="backup">
        <SectionTitle
          title="Backup & restore"
          subtitle="A JSON backup includes every record and all of your preferences"
          icon={Database}
          action={
            <Button icon={Download} loading={downloading} onClick={() => void downloadBackup()}>
              Download JSON backup
            </Button>
          }
        />

        <div className={`flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-start sm:justify-between ${statusCopy.box}`}>
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-surface/70 text-primary-app">
              {backupStatus === 'fresh' ? <CheckCircle2 size={19} /> : backupStatus === 'due' ? <Clock size={19} /> : <AlertTriangle size={19} />}
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-app">{statusCopy.title}</p>
                <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusCopy.badge}`}>
                  {backupStatus === 'fresh' ? 'Backed up' : backupStatus === 'due' ? 'Refresh suggested' : 'Backup recommended'}
                </span>
              </div>
              <p className="mt-1 max-w-2xl text-xs leading-relaxed text-soft">{statusCopy.body}</p>
              <p className="mt-1.5 text-[11px] text-muted">
                {backupValid && backupDate
                  ? `Last backup: ${formatDate(backupDate, 'd MMM yyyy, HH:mm')}`
                  : 'Tip: backing up about once a week keeps the copy reasonably fresh.'}
              </p>
            </div>
          </div>
        </div>

        {result && (
          <div
            role="status"
            aria-live="polite"
            className="mt-4 rounded-2xl border border-sage-200 bg-sage-50 p-4 dark:border-sage-800/70 dark:bg-sage-900/25"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sage-100 text-sage-700 dark:bg-sage-900/50 dark:text-sage-100">
                  <CheckCircle2 size={18} />
                </span>
                <div>
                  <p className="text-sm font-semibold text-app">
                    {result.mode === 'replace' ? 'Backup restored' : 'Backup merged into your records'}
                  </p>
                  <p className="mt-0.5 text-xs leading-relaxed text-soft">
                    {result.totalAdded} {result.totalAdded === 1 ? 'item' : 'items'} {result.mode === 'replace' ? 'restored' : 'added'}
                    {result.mode === 'merge' ? ` · ${result.totalSkipped} ${result.totalSkipped === 1 ? 'duplicate' : 'duplicates'} skipped` : ''}
                    {result.mode === 'replace' ? ' · your preferences were restored from the backup' : ' · your existing records and preferences were kept'}.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResult(null)}
                className="rounded-lg px-2 py-1 text-[11px] font-semibold text-soft hover:bg-sage-100 dark:hover:bg-sage-900/50"
              >
                Dismiss
              </button>
            </div>
            {resultRows.length > 0 && (
              <ul className="mt-3 grid gap-x-5 gap-y-1 border-t border-sage-200/70 pt-3 text-xs text-soft sm:grid-cols-2 dark:border-sage-800/60">
                {resultRows.map((row) => (
                  <li key={row.key} className="flex items-center justify-between gap-3">
                    <span>{row.label}</span>
                    <span className="tabular-nums">
                      {result.mode === 'replace'
                        ? `${row.added} restored`
                        : `${row.added} added${row.skipped > 0 ? `, ${row.skipped} skipped` : ''}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="mt-5 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-app bg-surface-2 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-app">
              <Download size={16} className="text-primary-app" /> Create a backup
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-soft">
              Downloads one readable <code className="rounded bg-surface-3 px-1 py-0.5 text-[11px]">bloom-backup-YYYY-MM-DD.json</code> file.
              It contains all of your wellness records, custom foods, meal templates, habits, notes and preferences. Keep it somewhere you trust.
            </p>
            <Button className="mt-3" icon={FileJson} variant="secondary" loading={downloading} onClick={() => void downloadBackup()}>
              Download full backup
            </Button>
          </div>

          <div className="rounded-2xl border border-app bg-surface-2 p-4">
            <div className="flex items-center gap-2 text-sm font-semibold text-app">
              <Upload size={16} className="text-primary-app" /> Restore from a backup file
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-soft">
              Choose a Bloom backup file (.json). You will see what it contains before deciding whether to merge new records or replace everything. Older v1 backups are upgraded automatically.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              onChange={(event) => void onPickFile(event)}
              aria-label="Choose a Bloom backup file"
            />
            <Button
              className="mt-3"
              icon={Upload}
              variant="secondary"
              onClick={() => fileInputRef.current?.click()}
            >
              Choose backup file…
            </Button>
            {restoreError && !previewOpen && (
              <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-red-700 dark:bg-red-900/25 dark:text-red-200">
                {restoreError}
              </p>
            )}
            <p className="mt-3 text-[11px] leading-relaxed text-muted">
              Merging never deletes current records. Replacing clears current records first — only choose it if you mean to.
            </p>
          </div>
        </div>
      </section>

      {/* Storage overview */}
      <section className="card p-4 sm:p-6">
        <SectionTitle
          title="What is stored on this device"
          subtitle={
            storage
              ? `${totalStored} ${totalStored === 1 ? 'record' : 'records'} across your trackers · updated live`
              : 'Counting your saved records…'
          }
          icon={HardDrive}
        />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {storage
            ? storageRows.map((row) => (
                <div key={row.label} className="flex items-center gap-3 rounded-2xl border border-app bg-surface-2/60 px-3.5 py-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-app">
                    <row.icon size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-medium text-muted">{row.label}</p>
                    <p className="stat-number text-xl font-semibold leading-tight text-app">{row.value}</p>
                    {row.detail && <p className="truncate text-[10px] text-muted">{row.detail}</p>}
                  </div>
                </div>
              ))
            : Array.from({ length: 6 }, (_, index) => <div key={index} className="skeleton h-[68px]" />)}
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-muted">
          The built-in starter food library is stored alongside your own entries but is not counted as a wellness record. No data is sent to a server, and there are no third-party analytics or tracking scripts in Bloom.
        </p>
      </section>

      {/* CSV exports */}
      <section className="card p-4 sm:p-6" id="csv">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <SectionTitle
            title="Spreadsheet exports"
            subtitle="One CSV per area, ready for Excel, Numbers or Google Sheets"
            icon={FileSpreadsheet}
          />
          <label className="flex shrink-0 items-center gap-2 pt-1">
            <span className="sr-only">Year for CSV export</span>
            <select
              className="select w-auto py-2 pr-9 text-xs font-semibold"
              value={csvYear}
              onChange={(event) => setCsvYear(event.target.value)}
              aria-label="Choose year for CSV exports"
            >
              <option value="all">All years</option>
              {csvYearOptions.map((year) => (
                <option key={year} value={String(year)}>
                  {year}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className="mt-4 grid gap-2.5 lg:grid-cols-2">
          {CSV_KINDS.map((kind) => {
            const Icon = CSV_ICONS[kind]
            const count = csvCountMap[kind]
            const busy = exportingCsv === kind
            const anyBusy = exportingCsv !== null
            return (
              <div
                key={kind}
                className="flex min-w-0 items-center justify-between gap-3 rounded-2xl border border-app bg-surface-2/60 px-3.5 py-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-sage-100 text-sage-700 dark:bg-sage-900/40 dark:text-sage-200">
                    <Icon size={16} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-app">{CSV_KIND_LABELS[kind]}</p>
                    <p className="text-[11px] text-muted">
                      {count === undefined ? 'Counting…' : `${count} ${count === 1 ? 'row' : 'rows'} for ${selectedCsvYear ?? 'all years'}`}
                    </p>
                  </div>
                </div>
                <Button
                  size="sm"
                  variant="secondary"
                  icon={Download}
                  loading={busy}
                  disabled={anyBusy && !busy}
                  onClick={() => void exportCsv(kind)}
                  aria-label={`Export ${CSV_KIND_LABELS[kind]} as CSV`}
                  className="shrink-0"
                >
                  Export
                </Button>
              </div>
            )
          })}
        </div>
        <p className="mt-4 text-[11px] leading-relaxed text-muted">
          CSVs are for reading and analysis in spreadsheet apps. They do not include your settings, and they cannot be re-imported into Bloom — use a JSON backup for a complete, restorable copy. Files are generated locally in your browser.
        </p>
      </section>

      {/* Privacy principles */}
      <section className="grid gap-4 xl:grid-cols-[1.05fr_.95fr]">
        <div className="card p-4 sm:p-6">
          <SectionTitle title="How Bloom protects your privacy" subtitle="Plain-language promises, no fine print" icon={Lock} />
          <ul className="space-y-3">
            {PRIVACY_POINTS.map((point) => (
              <li key={point} className="flex items-start gap-2.5 text-sm leading-relaxed text-soft">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-sage-100 text-sage-700 dark:bg-sage-900/40 dark:text-sage-200">
                  <CheckCircle2 size={13} />
                </span>
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>
        <div className="space-y-4">
          <InfoNote tone="neutral" icon={Info}>
            <strong>Browser storage is not encryption.</strong> Anyone who can use this device and browser profile may be able to open Bloom and see your records. For sensitive information, use your device’s screen lock and a separate browser profile if that feels right for you.
          </InfoNote>
          <InfoNote tone="neutral" icon={RefreshCw}>
            <strong>Schema & backup versions.</strong> Bloom’s local database is at schema v2 (daily reflections were added in an additive migration), and backups are written in format v{BACKUP_SCHEMA_VERSION}. Backups from older versions are upgraded on import. Backups from newer versions are refused with a clear message rather than partially read.
          </InfoNote>
          <InfoNote tone="blush" icon={Sparkles}>
            {MEDICAL_DISCLAIMER}
          </InfoNote>
        </div>
      </section>

      {/* Danger zone */}
      <section className="card border-blush-200 p-4 sm:p-6 dark:border-blush-900/60">
        <SectionTitle
          title="Clear or delete data"
          subtitle="These actions only affect this browser and cannot be undone"
          icon={AlertTriangle}
        />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-blush-200 bg-blush-50/60 p-4 dark:border-blush-900/60 dark:bg-blush-900/20">
            <div className="flex items-center gap-2 text-sm font-semibold text-app">
              <Trash2 size={16} className="text-blush-600 dark:text-blush-300" /> Clear wellness records
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-soft">
              Removes all meal entries, water logs, movement sessions, sleep records, mood check-ins, habits and check-ins, journal entries, daily reflections, observations, calendar entries, appointment notes and meal templates. Your settings, goals, reminders, custom foods and food library are kept.
            </p>
            <Button className="mt-3" variant="secondary" icon={Trash2} onClick={() => setClearOpen(true)}>
              Clear wellness records…
            </Button>
          </div>
          <div className="rounded-2xl border border-blush-200 bg-blush-50/60 p-4 dark:border-blush-900/60 dark:bg-blush-900/20">
            <div className="flex items-center gap-2 text-sm font-semibold text-app">
              <AlertTriangle size={16} className="text-blush-600 dark:text-blush-300" /> Delete everything & reset Bloom
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-soft">
              Permanently removes the entire local Bloom database — every record, custom food, preference, reminder and setting — and restarts the app as if it were new. Download a backup first if there is any chance you will want your data later.
            </p>
            <Button className="mt-3" variant="danger" icon={Trash2} onClick={() => setDeleteOpen(true)}>
              Delete all data…
            </Button>
          </div>
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2 text-[11px] text-muted">
          <Download size={13} />
          <span>Consider downloading a backup before clearing or deleting anything.</span>
          <button
            type="button"
            onClick={() => void downloadBackup()}
            disabled={downloading}
            className="font-semibold text-primary-app hover:underline disabled:opacity-50"
          >
            Download backup now
          </button>
        </div>
      </section>

      {/* ------------------------------ Restore preview ----------------------------- */}
      <Modal
        open={previewOpen && Boolean(preview)}
        onClose={() => {
          if (restoring) return
          setPreviewOpen(false)
          setPreview(null)
          setRestoreError(null)
        }}
        title="Review this backup"
        description="Nothing has been changed yet. Check the details below, then choose how to restore."
        size="lg"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={restoring}
              onClick={() => {
                setPreviewOpen(false)
                setPreview(null)
                setRestoreError(null)
              }}
            >
              Cancel
            </Button>
            <Button
              variant="secondary"
              loading={restoring && pendingMode === 'merge'}
              disabled={restoring || !preview || preview.totalRecords === 0}
              onClick={() => void runRestore('merge')}
            >
              Merge new records
            </Button>
            <Button
              variant="danger"
              icon={Trash2}
              loading={restoring && pendingMode === 'replace'}
              disabled={restoring || !preview}
              onClick={() => setReplaceConfirmOpen(true)}
            >
              Replace everything
            </Button>
          </>
        }
      >
        {preview && (
          <div className="space-y-5">
            {preview.warnings.length > 0 && (
              <div className="space-y-2">
                {preview.warnings.map((warning) => (
                  <div
                    key={warning}
                    className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 px-3.5 py-3 text-xs leading-relaxed text-amber-900 dark:border-amber-800/60 dark:bg-amber-900/20 dark:text-amber-100"
                  >
                    <AlertTriangle size={15} className="mt-0.5 shrink-0" />
                    <span>{warning}</span>
                  </div>
                ))}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-2xl border border-app bg-surface-2 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Backup created</p>
                <p className="mt-1 text-sm font-semibold text-app">
                  {safeFormat(preview.payload.exportedAt, 'd MMM yyyy, HH:mm')}
                </p>
              </div>
              <div className="rounded-2xl border border-app bg-surface-2 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Format</p>
                <p className="mt-1 text-sm font-semibold text-app">
                  v{preview.originalSchemaVersion}
                  {preview.migrated && (
                    <span className="ml-1.5 rounded-full bg-lavender-100 px-2 py-0.5 text-[10px] font-semibold text-lavender-700 dark:bg-lavender-900/40 dark:text-lavender-200">
                      upgraded to v{BACKUP_SCHEMA_VERSION}
                    </span>
                  )}
                </p>
              </div>
              <div className="rounded-2xl border border-app bg-surface-2 p-3.5">
                <p className="text-[10px] font-bold uppercase tracking-wide text-muted">Records inside</p>
                <p className="mt-1 text-sm font-semibold text-app">{preview.totalRecords}</p>
              </div>
            </div>

            <div>
              <h3 className="mb-2 text-sm font-semibold text-app">Contents</h3>
              <div className="grid gap-x-5 gap-y-1.5 rounded-2xl border border-app bg-surface-2/60 p-3.5 sm:grid-cols-2">
                {previewCountRows.map((row) => (
                  <div key={row.key} className="flex items-center justify-between gap-3 text-xs">
                    <span className={row.count > 0 ? 'text-soft' : 'text-muted'}>{row.label}</span>
                    <span className={`tabular-nums ${row.count > 0 ? 'font-semibold text-app' : 'text-muted'}`}>
                      {row.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="rounded-2xl border border-sage-200 bg-sage-50 p-4 dark:border-sage-800/70 dark:bg-sage-900/25">
                <p className="text-sm font-semibold text-app">Merge new records</p>
                <p className="mt-1 text-xs leading-relaxed text-soft">
                  Keeps everything you currently have and adds only records that are not already present (checked by ID and by content). Duplicates are skipped. Your current preferences are kept{preview.payload.data.habits.length > 0 ? ', and check-ins for habits with the same name are attached to your existing habit' : ''}.
                </p>
              </div>
              <div className="rounded-2xl border border-blush-200 bg-blush-50 p-4 dark:border-blush-800/70 dark:bg-blush-900/25">
                <p className="text-sm font-semibold text-app">Replace everything</p>
                <p className="mt-1 text-xs leading-relaxed text-soft">
                  Deletes all current records in this browser and restores exactly what is in this backup, including the preferences saved inside it. Use this when moving to a new device or recovering from a cleared browser.
                </p>
              </div>
            </div>

            {restoreError && (
              <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-red-700 dark:bg-red-900/25 dark:text-red-200">
                {restoreError}
              </p>
            )}

            {preview.totalRecords === 0 && (
              <p className="rounded-2xl border border-app bg-surface-2 px-3.5 py-3 text-xs leading-relaxed text-soft">
                This backup contains no records. “Merge” has nothing to add; “Replace everything” would only restore the preferences saved inside it.
              </p>
            )}
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={replaceConfirmOpen}
        title="Replace all current data?"
        description={`Every record currently stored in this browser will be permanently deleted and replaced with the ${preview?.totalRecords ?? 0} records in this backup${preview ? ` from ${safeFormat(preview.payload.exportedAt, 'd MMM yyyy')}` : ''}. Your preferences will also be replaced with the ones saved in the backup. This cannot be undone.`}
        confirmLabel="Yes, replace everything"
        cancelLabel="Go back"
        loading={restoring}
        onCancel={() => setReplaceConfirmOpen(false)}
        onConfirm={() => void runRestore('replace')}
      />

      <ConfirmDialog
        open={clearOpen}
        title="Clear all wellness records?"
        description="This permanently removes your tracker entries, habits, journal, reflections, observations, calendar entries, appointment notes and meal templates from this browser. Your settings, reminders, custom foods and food library stay. This cannot be undone — download a backup first if you might want these records later."
        confirmLabel="Clear wellness records"
        loading={clearing}
        onCancel={() => {
          if (!clearing) setClearOpen(false)
        }}
        onConfirm={() => void runClearWellness()}
      />

      <Modal
        open={deleteOpen}
        onClose={() => {
          if (deleting) return
          setDeleteOpen(false)
          setDeleteText('')
        }}
        title="Delete everything and reset Bloom?"
        description="This is the fullest reset available. Please read carefully before continuing."
        size="md"
        footer={
          <>
            <Button
              variant="ghost"
              disabled={deleting}
              onClick={() => {
                setDeleteOpen(false)
                setDeleteText('')
              }}
            >
              Cancel
            </Button>
            <Button
              variant="danger"
              icon={Trash2}
              loading={deleting}
              disabled={deleteText.trim().toUpperCase() !== 'DELETE'}
              onClick={() => void runDeleteEverything()}
            >
              Delete everything
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="flex items-start gap-3 rounded-2xl border border-blush-200 bg-blush-50 p-4 dark:border-blush-800/70 dark:bg-blush-900/25">
            <AlertTriangle size={18} className="mt-0.5 shrink-0 text-blush-600 dark:text-blush-300" />
            <div className="text-xs leading-relaxed text-soft">
              <p className="font-semibold text-app">This permanently removes, from this browser only:</p>
              <ul className="mt-2 list-disc space-y-1 pl-4">
                <li>Every meal, water, movement, sleep, mood, habit, journal, reflection, observation, calendar and appointment record</li>
                <li>All custom foods, meal templates and built-in food library data</li>
                <li>Your profile name, goals, modules, reminders, theme and all other settings</li>
              </ul>
              <p className="mt-2">Bloom will restart at the welcome screen. Backup files you already downloaded are not affected.</p>
            </div>
          </div>
          <label className="block">
            <span className="label">Type DELETE to confirm</span>
            <input
              className="input"
              value={deleteText}
              onChange={(event) => setDeleteText(event.target.value)}
              placeholder="DELETE"
              autoComplete="off"
              aria-label="Type DELETE to confirm deleting all data"
              disabled={deleting}
            />
            <span className="mt-1.5 block text-[11px] text-muted">
              This cannot be undone. Consider downloading a backup first.
            </span>
          </label>
        </div>
      </Modal>
    </div>
  )
}
