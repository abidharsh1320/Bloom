import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import {
  CalendarClock,
  Check,
  ClipboardList,
  Clock,
  Copy,
  HelpCircle,
  MapPin,
  NotebookPen,
  Pencil,
  Plus,
  Search,
  Stethoscope,
  Trash2,
} from 'lucide-react'
import {
  addAppointment,
  deleteAppointment,
  getAppointments,
  updateAppointment,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import type { Appointment, DateKey } from '../types/models'
import { formatDate, relativeDayLabel, todayKey } from '../utils/dates'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  InfoNote,
  Modal,
  PageHeader,
  SectionTitle,
  SegmentedControl,
} from '../components/ui'

type Tab = 'upcoming' | 'past' | 'all'

interface AppointmentFormState {
  date: DateKey
  time: string
  title: string
  practitioner: string
  location: string
  questions: string
  notes: string
  observations: string
}

const blankForm = (date = todayKey()): AppointmentFormState => ({
  date,
  time: '',
  title: '',
  practitioner: '',
  location: '',
  questions: '',
  notes: '',
  observations: '',
})

function toForm(appointment: Appointment): AppointmentFormState {
  return {
    date: appointment.date,
    time: appointment.time ?? '',
    title: appointment.title,
    practitioner: appointment.practitioner ?? '',
    location: appointment.location ?? '',
    questions: appointment.questions,
    notes: appointment.notes,
    observations: appointment.observations,
  }
}

export function AppointmentsPage() {
  const { addToast } = useApp()
  const today = todayKey()
  const [searchParams, setSearchParams] = useSearchParams()
  const [tab, setTab] = useState<Tab>('upcoming')
  const [query, setQuery] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Appointment | null>(null)
  const [form, setForm] = useState<AppointmentFormState>(blankForm())
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Appointment | null>(null)
  const [viewing, setViewing] = useState<Appointment | null>(null)

  const appointments = useLiveQuery(() => getAppointments(), [], [])

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setEditing(null)
      setForm(blankForm())
      setError(null)
      setFormOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const sorted = useMemo(
    () =>
      [...appointments].sort((a, b) => {
        const dateCompare = b.date.localeCompare(a.date)
        if (dateCompare !== 0) return dateCompare
        return (b.time ?? '').localeCompare(a.time ?? '')
      }),
    [appointments],
  )

  const upcoming = useMemo(
    () => sorted.filter((appointment) => appointment.date >= today).sort((a, b) => a.date.localeCompare(b.date) || (a.time ?? '').localeCompare(b.time ?? '')),
    [sorted, today],
  )
  const past = useMemo(() => sorted.filter((appointment) => appointment.date < today), [sorted, today])

  const filtered = useMemo(() => {
    const base = tab === 'upcoming' ? upcoming : tab === 'past' ? past : tab === 'all' ? [...upcoming, ...past] : []
    const q = query.trim().toLowerCase()
    if (!q) return base
    return base.filter(
      (appointment) =>
        appointment.title.toLowerCase().includes(q) ||
        (appointment.practitioner ?? '').toLowerCase().includes(q) ||
        (appointment.location ?? '').toLowerCase().includes(q) ||
        appointment.questions.toLowerCase().includes(q) ||
        appointment.notes.toLowerCase().includes(q) ||
        appointment.observations.toLowerCase().includes(q),
    )
  }, [tab, upcoming, past, query])

  const nextAppointment = upcoming[0] ?? null

  const openAdd = () => {
    setEditing(null)
    setForm(blankForm())
    setError(null)
    setFormOpen(true)
  }

  const openEdit = (appointment: Appointment) => {
    setEditing(appointment)
    setForm(toForm(appointment))
    setError(null)
    setViewing(null)
    setFormOpen(true)
  }

  const save = async () => {
    const title = form.title.trim()
    if (!title) {
      setError('Add a title, such as “Quarterly check-in” or “Dentist”.')
      return
    }
    if (!form.date) {
      setError('Choose a date for this appointment.')
      return
    }
    setSaving(true)
    try {
      const payload = {
        date: form.date,
        time: form.time || undefined,
        title,
        practitioner: form.practitioner.trim() || undefined,
        location: form.location.trim() || undefined,
        questions: form.questions.trim(),
        notes: form.notes.trim(),
        observations: form.observations.trim(),
      }
      if (editing) {
        await updateAppointment(editing.id, payload)
        addToast({ title: 'Appointment updated', tone: 'success' })
      } else {
        await addAppointment(payload)
        addToast({ title: 'Appointment saved', message: 'You can add questions and notes anytime before the visit.', tone: 'success' })
      }
      setFormOpen(false)
    } finally {
      setSaving(false)
    }
  }

  const copyPrep = async (appointment: Appointment) => {
    const text = [
      `${appointment.title} — ${formatDate(appointment.date, 'EEEE, d MMMM yyyy')}${appointment.time ? ` at ${appointment.time}` : ''}`,
      appointment.practitioner ? `With: ${appointment.practitioner}` : '',
      appointment.location ? `Where: ${appointment.location}` : '',
      '',
      'Questions I want to ask:',
      appointment.questions || '—',
      '',
      'Notes & updates:',
      appointment.notes || '—',
      '',
      'Observations to mention:',
      appointment.observations || '—',
    ]
      .filter((line, index, array) => line !== '' || array[index - 1] !== '')
      .join('\n')
    try {
      await navigator.clipboard.writeText(text)
      addToast({ title: 'Prep notes copied', message: 'Paste them into any notes app or share with your practitioner if you wish.', tone: 'success' })
    } catch {
      addToast({ title: 'Could not copy automatically', message: 'Your browser blocked clipboard access. You can select and copy the text from the appointment view.', tone: 'warning' })
    }
  }

  const renderCard = (appointment: Appointment) => {
    const isUpcoming = appointment.date >= today
    const questionCount = appointment.questions.trim() ? appointment.questions.split('\n').filter((line) => line.trim()).length : 0
    return (
      <article key={appointment.id} className="card card-hover p-4 sm:p-5">
        <div className="flex items-start gap-3.5">
          <div className="flex w-14 shrink-0 flex-col items-center rounded-2xl bg-primary-soft py-2 text-primary-app">
            <span className="text-[10px] font-bold uppercase tracking-wide">{formatDate(appointment.date, 'MMM')}</span>
            <span className="stat-number text-2xl font-semibold leading-none">{formatDate(appointment.date, 'd')}</span>
            <span className="mt-0.5 text-[10px] font-medium">{formatDate(appointment.date, 'EEE')}</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-lg font-semibold leading-tight">{appointment.title}</h3>
              {isUpcoming ? (
                <span className="chip chip-active px-2 py-0.5 text-[10px]">{relativeDayLabel(appointment.date)}</span>
              ) : (
                <span className="chip px-2 py-0.5 text-[10px]">Past visit</span>
              )}
            </div>
            <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
              {appointment.time && (
                <span className="inline-flex items-center gap-1"><Clock size={12} /> {appointment.time}</span>
              )}
              {appointment.practitioner && (
                <span className="inline-flex items-center gap-1"><Stethoscope size={12} /> {appointment.practitioner}</span>
              )}
              {appointment.location && (
                <span className="inline-flex items-center gap-1"><MapPin size={12} /> {appointment.location}</span>
              )}
            </div>

            <div className="mt-3 grid gap-1.5 text-xs">
              {questionCount > 0 && (
                <p className="flex items-start gap-1.5 text-soft">
                  <HelpCircle size={13} className="mt-0.5 shrink-0 text-lavender-500" />
                  <span><span className="font-semibold text-app">{questionCount}</span> {questionCount === 1 ? 'question' : 'questions'} prepared</span>
                </p>
              )}
              {appointment.observations.trim() && (
                <p className="flex items-start gap-1.5 text-soft">
                  <NotebookPen size={13} className="mt-0.5 shrink-0 text-sage-600 dark:text-sage-300" />
                  <span className="line-clamp-2">{appointment.observations}</span>
                </p>
              )}
            </div>

            <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
              <Button size="sm" variant="soft" icon={ClipboardList} onClick={() => setViewing(appointment)}>
                Open prep notes
              </Button>
              <Button size="sm" variant="ghost" icon={Pencil} onClick={() => openEdit(appointment)}>
                Edit
              </Button>
              <button type="button" onClick={() => void copyPrep(appointment)} className="btn-icon h-8 w-8" aria-label={`Copy prep notes for ${appointment.title}`} title="Copy prep notes">
                <Copy size={14} />
              </button>
              <button type="button" onClick={() => setDeleteTarget(appointment)} className="btn-icon h-8 w-8 hover:text-red-600" aria-label={`Delete ${appointment.title}`} title="Delete">
                <Trash2 size={14} />
              </button>
            </div>
          </div>
        </div>
      </article>
    )
  }

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Appointment journal"
        icon={ClipboardList}
        title="Walk in feeling prepared"
        subtitle="Keep questions, notes and observations together for upcoming visits — and a gentle record of what was discussed afterwards. This is your personal notebook, not a medical record."
        actions={<Button icon={Plus} onClick={openAdd}>New appointment</Button>}
      />

      {/* Summary */}
      <section className="grid gap-3 sm:grid-cols-3 sm:gap-4">
        <div className="card bg-gradient-hero p-4 sm:p-5">
          <p className="eyebrow mb-1.5">Next appointment</p>
          {nextAppointment ? (
            <>
              <p className="font-display text-xl font-semibold leading-tight">{nextAppointment.title}</p>
              <p className="mt-1.5 text-xs text-soft">
                {relativeDayLabel(nextAppointment.date)} · {formatDate(nextAppointment.date, 'EEEE, d MMMM')}
                {nextAppointment.time ? ` at ${nextAppointment.time}` : ''}
              </p>
              {nextAppointment.practitioner && <p className="mt-1 text-xs text-muted">With {nextAppointment.practitioner}</p>}
            </>
          ) : (
            <>
              <p className="font-display text-xl font-semibold leading-tight">Nothing coming up</p>
              <p className="mt-1.5 text-xs leading-relaxed text-soft">When you have a visit planned, add it here so you can collect your thoughts beforehand.</p>
            </>
          )}
        </div>
        <div className="card p-4 sm:p-5">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Upcoming</p>
          <p className="stat-number mt-2 text-[1.8rem] font-semibold leading-none">{upcoming.length}</p>
          <p className="mt-2 text-xs text-muted">{upcoming.length === 1 ? 'Appointment' : 'Appointments'} on or after today</p>
        </div>
        <div className="card p-4 sm:p-5">
          <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">Past visits noted</p>
          <p className="stat-number mt-2 text-[1.8rem] font-semibold leading-none">{past.length}</p>
          <p className="mt-2 text-xs text-muted">Kept for your own reference and exported in reports</p>
        </div>
      </section>

      {/* List */}
      <section>
        <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
          <SectionTitle title="Appointments" subtitle="Questions, notes and observations for each visit" icon={CalendarClock} />
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <SegmentedControl
              size="sm"
              ariaLabel="Appointment filter"
              value={tab}
              onChange={setTab}
              options={[
                { value: 'upcoming', label: `Upcoming (${upcoming.length})` },
                { value: 'past', label: `Past (${past.length})` },
                { value: 'all', label: 'All' },
              ]}
            />
            <div className="relative w-full sm:w-56">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="input py-2 pl-9 text-xs"
                placeholder="Search appointments…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
          </div>
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={ClipboardList}
            title={
              query.trim()
                ? 'No appointments match your search'
                : tab === 'upcoming'
                  ? 'No upcoming appointments'
                  : tab === 'past'
                    ? 'No past visits recorded yet'
                    : 'No appointments yet'
            }
            description={
              query.trim()
                ? 'Try a different word, or view all appointments.'
                : 'Prepare for your next visit by collecting questions, notes and observations in one calm place. After the visit, jot down what you discussed while it is fresh.'
            }
            action={<Button icon={Plus} onClick={openAdd}>Add an appointment</Button>}
          />
        ) : (
          <div className="grid gap-3.5 xl:grid-cols-2">{filtered.map(renderCard)}</div>
        )}
      </section>

      <InfoNote tone="neutral">
        <strong>A note on privacy:</strong> appointment notes are stored locally on this device and included in JSON backups. If you share this device, remember that anyone using this browser profile may be able to open them. Discreet mode in Settings can hide this section from navigation.
      </InfoNote>

      {/* Viewing modal */}
      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.title ?? 'Appointment'}
        description={
          viewing
            ? `${formatDate(viewing.date, 'EEEE, d MMMM yyyy')}${viewing.time ? ` at ${viewing.time}` : ''}${viewing.practitioner ? ` · ${viewing.practitioner}` : ''}${viewing.location ? ` · ${viewing.location}` : ''}`
            : undefined
        }
        size="lg"
        footer={
          viewing ? (
            <>
              <Button variant="ghost" icon={Copy} onClick={() => void copyPrep(viewing)}>Copy prep notes</Button>
              <Button variant="secondary" icon={Pencil} onClick={() => openEdit(viewing)}>Edit</Button>
              <Button icon={Check} onClick={() => setViewing(null)}>Close</Button>
            </>
          ) : undefined
        }
      >
        {viewing && (
          <div className="space-y-4">
            <PrepBlock icon={HelpCircle} title="Questions I want to ask" text={viewing.questions} placeholder="No questions added yet. You can add them by editing this appointment." tone="lavender" />
            <PrepBlock icon={NotebookPen} title="Notes & updates" text={viewing.notes} placeholder="No notes added yet." tone="sage" />
            <PrepBlock icon={ClipboardList} title="Observations to mention" text={viewing.observations} placeholder="No observations added yet. You can log observations in the Observations module and summarise them here." tone="blush" />
            <InfoNote tone="neutral">
              This summary is written by you for your own use during a consultation. It is not a clinical assessment and Bloom does not share it with anyone.
            </InfoNote>
          </div>
        )}
      </Modal>

      {/* Form modal */}
      <Modal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editing ? 'Edit appointment' : 'New appointment'}
        description="A place to gather your thoughts and questions before a visit — and remember what was discussed afterwards."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setFormOpen(false)}>Cancel</Button>
            <Button icon={Check} loading={saving} onClick={() => void save()}>
              {editing ? 'Save changes' : 'Save appointment'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[1fr_150px_130px]">
            <Field label="Appointment title">
              <input
                className="input"
                placeholder="e.g. Annual health check-in"
                value={form.title}
                maxLength={80}
                onChange={(event) => {
                  setForm((current) => ({ ...current, title: event.target.value }))
                  setError(null)
                }}
                autoFocus
              />
            </Field>
            <Field label="Date">
              <input
                className="input"
                type="date"
                value={form.date}
                onChange={(event) => {
                  setForm((current) => ({ ...current, date: event.target.value || today }))
                  setError(null)
                }}
              />
            </Field>
            <Field label="Time" optional>
              <input className="input" type="time" value={form.time} onChange={(event) => setForm((current) => ({ ...current, time: event.target.value }))} />
            </Field>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Practitioner / clinic" optional>
              <input
                className="input"
                placeholder="Dr. … or clinic name"
                value={form.practitioner}
                maxLength={80}
                onChange={(event) => setForm((current) => ({ ...current, practitioner: event.target.value }))}
              />
            </Field>
            <Field label="Location / link" optional>
              <input
                className="input"
                placeholder="Clinic address, room number or video link"
                value={form.location}
                maxLength={120}
                onChange={(event) => setForm((current) => ({ ...current, location: event.target.value }))}
              />
            </Field>
          </div>

          <Field label="Questions I want to ask" optional hint="One question per line works nicely.">
            <textarea
              className="textarea"
              rows={4}
              placeholder={'e.g.\nWhat might be causing…\nAre there non-medication options?\nWhat should I track before my next visit?'}
              value={form.questions}
              maxLength={2000}
              onChange={(event) => setForm((current) => ({ ...current, questions: event.target.value }))}
            />
          </Field>

          <Field label="Notes & updates" optional hint="Anything that changed since your last visit, or things you want to remember to say.">
            <textarea
              className="textarea"
              rows={3}
              placeholder="Symptoms, changes, recent results, life updates…"
              value={form.notes}
              maxLength={2000}
              onChange={(event) => setForm((current) => ({ ...current, notes: event.target.value }))}
            />
          </Field>

          <Field label="Observations to mention" optional hint="Patterns from your personal observations, or anything you have noticed day to day.">
            <textarea
              className="textarea"
              rows={3}
              placeholder="e.g. Headaches on 4 days last month, usually in the evening…"
              value={form.observations}
              maxLength={2000}
              onChange={(event) => setForm((current) => ({ ...current, observations: event.target.value }))}
            />
          </Field>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">
              {error}
            </p>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete “${deleteTarget?.title ?? 'this appointment'}”?`}
        description="The appointment and all its questions and notes will be permanently removed from this device."
        confirmLabel="Delete appointment"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteAppointment(deleteTarget.id)
            addToast({ title: 'Appointment deleted', tone: 'success' })
          }
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}

function PrepBlock({
  icon: Icon,
  title,
  text,
  placeholder,
  tone,
}: {
  icon: typeof HelpCircle
  title: string
  text: string
  placeholder: string
  tone: 'lavender' | 'sage' | 'blush'
}) {
  const toneClass =
    tone === 'lavender'
      ? 'bg-primary-soft text-primary-app'
      : tone === 'sage'
        ? 'bg-sage-100 text-sage-700 dark:bg-sage-900/40 dark:text-sage-200'
        : 'bg-blush-100 text-blush-700 dark:bg-blush-900/40 dark:text-blush-200'
  return (
    <section className="rounded-2xl border border-app bg-surface-2/60 p-4">
      <div className="mb-2.5 flex items-center gap-2">
        <span className={`flex h-8 w-8 items-center justify-center rounded-xl ${toneClass}`}>
          <Icon size={15} />
        </span>
        <h3 className="font-display text-lg font-semibold leading-tight">{title}</h3>
      </div>
      {text.trim() ? (
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-soft">{text}</p>
      ) : (
        <p className="text-xs italic leading-relaxed text-muted">{placeholder}</p>
      )}
    </section>
  )
}
