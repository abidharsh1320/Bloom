import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ChevronRight, Search, ShieldCheck, X } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { isNavItemVisible, NAV_GROUPS, type NavItem } from '../components/navigation'
import { InfoNote, PageHeader } from '../components/ui'
import { MODULE_LABELS } from '../utils/constants'

const ROUTE_DESCRIPTIONS: Record<string, string> = {
  '/': 'Your daily overview, reflection and quick actions',
  '/settings': 'Profile, appearance, goals, modules and reminders',
  '/privacy': 'Backups, exports and control over local data',
}

function descriptionFor(item: NavItem): string {
  if (item.module) return MODULE_LABELS[item.module].description
  return ROUTE_DESCRIPTIONS[item.to] ?? ''
}

export function MorePage() {
  const { settings } = useApp()
  const [query, setQuery] = useState('')

  const groups = useMemo(() => {
    if (!settings) return []
    const needle = query.trim().toLowerCase()
    return NAV_GROUPS.map((group) => ({
      label: group.label,
      items: group.items
        .filter((item) => isNavItemVisible(item, settings.modules, settings.sensitiveHidden))
        .filter((item) => {
          if (!needle) return true
          return (
            item.label.toLowerCase().includes(needle) ||
            descriptionFor(item).toLowerCase().includes(needle) ||
            group.label.toLowerCase().includes(needle)
          )
        }),
    })).filter((group) => group.items.length > 0)
  }, [settings, query])

  if (!settings) return null

  const totalItems = groups.reduce((sum, group) => sum + group.items.length, 0)

  return (
    <div className="space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow="All areas"
        icon={ShieldCheck}
        title="Everything in Bloom"
        subtitle="Every tracker, reflection tool and report in one place. Modules you have turned off stay hidden here — you can change that anytime in Settings."
      />

      <div className="relative max-w-md">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-muted" />
        <input
          className="input pl-10 pr-10"
          type="search"
          placeholder="Search areas, e.g. sleep, habits, report…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          aria-label="Search Bloom areas"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            className="btn-icon absolute right-2 top-1/2 h-8 w-8 -translate-y-1/2"
            aria-label="Clear search"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {totalItems === 0 ? (
        <div className="rounded-3xl border border-dashed border-app bg-surface-2/60 px-6 py-10 text-center">
          <p className="text-sm font-semibold">No areas match “{query.trim()}”</p>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted">
            Try a different word, or clear the search to see every visible module.
          </p>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="btn btn-secondary mt-4 px-3.5 py-2 text-xs"
          >
            Clear search
          </button>
        </div>
      ) : (
        groups.map((group) => (
          <section key={group.label} aria-label={group.label}>
            <p className="eyebrow mb-3">{group.label}</p>
            <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
              {group.items.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  className="focus-ring card card-hover flex items-center gap-3.5 p-3.5 sm:p-4"
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-app">
                    <item.icon size={20} strokeWidth={1.9} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5">
                      <span className="truncate text-sm font-semibold text-app">{item.label}</span>
                      {item.sensitive && (
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full bg-blush-300"
                          title="Private module"
                          aria-label="Private module"
                        />
                      )}
                    </span>
                    <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-muted">
                      {descriptionFor(item)}
                    </span>
                  </span>
                  <ChevronRight size={17} className="shrink-0 text-muted" />
                </Link>
              ))}
            </div>
          </section>
        ))
      )}

      <InfoNote tone="neutral" icon={ShieldCheck}>
        Can’t find something? It may be an optional module that is currently switched off, or a sensitive
        module hidden with discreet mode. Both can be changed in{' '}
        <Link to="/settings" className="font-semibold text-primary-app">
          Settings
        </Link>
        .
      </InfoNote>
    </div>
  )
}
