import { useEffect, useMemo, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import {
  BookOpen,
  CalendarDays,
  Check,
  Feather,
  Pencil,
  Plus,
  Search,
  Sparkles,
  Tag,
  Trash2,
} from 'lucide-react'
import {
  addJournalEntry,
  deleteJournalEntry,
  getJournalEntries,
  getReflections,
  updateJournalEntry,
} from '../database/repositories'
import { useApp } from '../context/AppContext'
import type { DateKey, JournalEntry } from '../types/models'
import { formatDate, fromDateKey, todayKey } from '../utils/dates'
import {
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  InfoNote,
  Modal,
  PageHeader,
} from '../components/ui'

interface JournalForm {
  date: DateKey
  title: string
  content: string
  tags: string
}

const blankForm = (): JournalForm => ({
  date: todayKey(),
  title: '',
  content: '',
  tags: '',
})

export function JournalPage() {
  const { addToast } = useApp()
  const today = todayKey()
  const [searchParams, setSearchParams] = useSearchParams()
  const [query, setQuery] = useState('')
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editing, setEditing] = useState<JournalEntry | null>(null)
  const [form, setForm] = useState<JournalForm>(blankForm())
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<JournalEntry | null>(null)

  const entries = useLiveQuery(() => getJournalEntries(), [], [])
  const reflections = useLiveQuery(() => getReflections(), [], [])

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setEditing(null)
      setForm(blankForm())
      setError(null)
      setEditorOpen(true)
      setSearchParams({}, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const allTags = useMemo(() => {
    const tags = new Set<string>()
    entries.forEach((entry) => entry.tags.forEach((tag) => tags.add(tag)))
    return [...tags].sort()
  }, [entries])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return entries.filter((entry) => {
      if (tagFilter && !entry.tags.includes(tagFilter)) return false
      if (!q) return true
      return (
        entry.title.toLowerCase().includes(q) ||
        entry.content.toLowerCase().includes(q) ||
        entry.tags.some((tag) => tag.toLowerCase().includes(q))
      )
    })
  }, [entries, query, tagFilter])

  const openNew = () => {
    setEditing(null)
    setForm(blankForm())
    setError(null)
    setEditorOpen(true)
  }

  const openEdit = (entry: JournalEntry) => {
    setEditing(entry)
    setForm({
      date: entry.date,
      title: entry.title,
      content: entry.content,
      tags: entry.tags.join(', '),
    })
    setError(null)
    setEditorOpen(true)
  }

  const save = async () => {
    const content = form.content.trim()
    if (!content) {
      setError('Write a few words before saving — even one sentence is enough.')
      return
    }
    if (form.date > today) {
      setError('Choose today or an earlier date.')
      return
    }
    const tags = form.tags
      .split(',')
      .map((tag) => tag.trim().replace(/^#/, ''))
      .filter(Boolean)
      .slice(0, 8)
    setSaving(true)
    try {
      if (editing) {
        await updateJournalEntry(editing.id, {
          date: form.date,
          title: form.title.trim(),
          content,
          tags,
        })
        addToast({ title: 'Journal entry updated', tone: 'success' })
      } else {
        await addJournalEntry({
          date: form.date,
          title: form.title.trim(),
          content,
          tags,
        })
        addToast({ title: 'Journal entry saved', message: 'Your words stay private on this device.', tone: 'success' })
      }
      setEditorOpen(false)
    } finally {
      setSaving(false)
    }
  }

  const showDelete = (entry: JournalEntry) => setDeleteTarget(entry)

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="Personal journal"
        icon={Feather}
        title="A private page for your thoughts"
        subtitle="Write freely — a single line, a list, a letter to yourself. Your journal lives only in this browser and is never shared."
        actions={<Button icon={Plus} onClick={openNew}>New entry</Button>}
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_320px]">
        <section>
          <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative w-full sm:max-w-sm">
              <Search size={17} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
              <input
                className="input pl-10"
                placeholder="Search your entries, titles or tags…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </div>
            <p className="text-xs text-muted">
              {filtered.length} of {entries.length} {entries.length === 1 ? 'entry' : 'entries'}
            </p>
          </div>

          {allTags.length > 0 && (
            <div className="mb-4 flex flex-wrap gap-1.5">
              <button type="button" onClick={() => setTagFilter(null)} className={`chip ${tagFilter === null ? 'chip-active' : ''}`}>
                All
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTagFilter(tagFilter === tag ? null : tag)}
                  className={`chip ${tagFilter === tag ? 'chip-active' : ''}`}
                >
                  <Tag size={11} /> {tag}
                </button>
              ))}
            </div>
          )}

          {entries.length === 0 ? (
            <EmptyState
              icon={BookOpen}
              title="Your journal is waiting"
              description="There is nothing to catch up on. When you're ready, write a single sentence about today — how it felt, what you noticed, or what you want to remember."
              action={<Button icon={Plus} onClick={openNew}>Write your first entry</Button>}
            />
          ) : filtered.length === 0 ? (
            <EmptyState
              icon={Search}
              title="No entries match your search"
              description="Try a different word or clear the tag filter. Your other entries are still right here."
              action={<Button variant="secondary" onClick={() => { setQuery(''); setTagFilter(null) }}>Clear search</Button>}
            />
          ) : (
            <div className="space-y-3.5">
              {filtered.map((entry) => (
                <article key={entry.id} className="card card-hover group p-4 sm:p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">
                        <CalendarDays size={12} />
                        {formatDate(entry.date, 'EEEE, d MMMM yyyy')}
                      </p>
                      <h2 className="mt-1.5 font-display text-xl font-semibold leading-snug tracking-tight">
                        {entry.title || 'Untitled reflection'}
                      </h2>
                    </div>
                    <div className="flex shrink-0 items-center gap-0.5">
                      <button type="button" onClick={() => openEdit(entry)} className="btn-icon h-8 w-8" aria-label={`Edit ${entry.title || 'entry'}`} title="Edit">
                        <Pencil size={15} />
                      </button>
                      <button type="button" onClick={() => showDelete(entry)} className="btn-icon h-8 w-8 hover:text-red-600" aria-label={`Delete ${entry.title || 'entry'}`} title="Delete">
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-soft [display:-webkit-box] [-webkit-box-orient:vertical] [-webkit-line-clamp:6] overflow-hidden">
                    {entry.content}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {entry.tags.map((tag) => (
                      <button key={tag} type="button" onClick={() => setTagFilter(tag)} className="chip px-2.5 py-0.5 text-[10px]">
                        #{tag}
                      </button>
                    ))}
                    <button type="button" onClick={() => openEdit(entry)} className="ml-auto text-xs font-semibold text-primary-app">
                      Read & edit
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-4">
          <div className="card p-4 sm:p-5">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-primary-soft text-primary-app">
                <Sparkles size={15} />
              </span>
              <div>
                <h2 className="font-display text-lg font-semibold leading-tight">Daily reflections</h2>
                <p className="text-[11px] text-muted">Short prompts from your dashboard</p>
              </div>
            </div>
            {reflections.length === 0 ? (
              <p className="rounded-2xl border border-dashed border-app bg-surface-2/50 px-4 py-5 text-center text-xs leading-relaxed text-muted">
                No daily reflections yet. Answer today’s prompt on the Today page and it will be kept here.
              </p>
            ) : (
              <div className="space-y-2.5">
                {reflections.slice(0, 5).map((reflection) => (
                  <div key={reflection.id} className="rounded-2xl bg-surface-2 p-3.5">
                    <p className="text-[10px] font-bold uppercase tracking-wide text-muted">{formatDate(reflection.date, 'd MMM yyyy')}</p>
                    <p className="mt-1 text-[11px] font-medium italic leading-snug text-soft">{reflection.prompt}</p>
                    <p className="mt-2 whitespace-pre-wrap text-xs leading-relaxed text-app">{reflection.content}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="card bg-gradient-hero p-4 sm:p-5">
            <Sparkles size={18} className="mb-2 text-primary-app" />
            <p className="font-display text-lg font-medium leading-snug">
              You do not have to write beautifully. Honesty is enough.
            </p>
            <p className="mt-2 text-xs leading-relaxed text-soft">
              Some days one word is plenty. Others need a page. Both are welcome here.
            </p>
          </div>

          <InfoNote tone="neutral">
            Journal entries are stored locally in IndexedDB without encryption. Remember to create a backup from Privacy & data, and keep your device protected.
          </InfoNote>
        </aside>
      </div>

      {/* Editor modal */}
      <Modal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editing ? 'Edit journal entry' : 'New journal entry'}
        description="A private note, just for you."
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditorOpen(false)}>Cancel</Button>
            <Button icon={Check} loading={saving} onClick={() => void save()}>
              {editing ? 'Save changes' : 'Save entry'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-[160px_1fr]">
            <Field label="Date">
              <input
                className="input"
                type="date"
                max={today}
                value={form.date}
                onChange={(event) => setForm((current) => ({ ...current, date: event.target.value || today }))}
              />
            </Field>
            <Field label="Title" optional>
              <input
                className="input"
                placeholder="Give this moment a name…"
                value={form.title}
                maxLength={100}
                onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))}
              />
            </Field>
          </div>
          <Field label="Your thoughts">
            <textarea
              className="textarea min-h-[220px] leading-relaxed"
              placeholder={`${format(fromDateKey(form.date), 'EEEE, d MMMM')}…\n\nWhat happened? How did it feel? What do you want to remember?`}
              value={form.content}
              maxLength={12000}
              onChange={(event) => {
                setForm((current) => ({ ...current, content: event.target.value }))
                setError(null)
              }}
              autoFocus
            />
          </Field>
          <div className="flex items-center justify-between gap-2 text-[11px] text-muted">
            <span>{form.content.length}/12000 characters</span>
            <span>A few words are enough.</span>
          </div>
          <Field label="Tags" optional hint="Separate with commas, e.g. calm, gratitude, work">
            <input
              className="input"
              placeholder="calm, gratitude, family"
              value={form.tags}
              onChange={(event) => setForm((current) => ({ ...current, tags: event.target.value }))}
            />
          </Field>
          {error && <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:bg-red-900/25 dark:text-red-200">{error}</p>}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete this journal entry?"
        description={
          deleteTarget
            ? `“${deleteTarget.title || 'Untitled reflection'}” from ${formatDate(deleteTarget.date, 'd MMM yyyy')} will be permanently removed from this device.`
            : ''
        }
        confirmLabel="Delete entry"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={async () => {
          if (deleteTarget) {
            await deleteJournalEntry(deleteTarget.id)
            addToast({ title: 'Journal entry deleted', tone: 'success' })
          }
          setDeleteTarget(null)
        }}
      />
    </div>
  )
}
