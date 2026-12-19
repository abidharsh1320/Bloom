import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { EyeOff, Settings } from 'lucide-react'
import { useApp } from '../context/AppContext'
import { MODULE_LABELS } from '../utils/constants'
import type { ModuleSettings } from '../types/models'

/**
 * Shows a friendly explanation instead of a blank page when a module is turned
 * off in Settings. Records for hidden modules are always preserved.
 */
export function ModuleGate({
  module,
  children,
}: {
  module: keyof ModuleSettings
  children: ReactNode
}) {
  const { settings } = useApp()
  if (!settings) return null
  if (settings.modules[module]) return <>{children}</>

  const info = MODULE_LABELS[module]

  return (
    <div className="mx-auto max-w-xl py-6 sm:py-12">
      <div className="card p-6 text-center sm:p-9">
        <div className="relative mx-auto mb-4 h-14 w-14">
          <div className="absolute inset-0 rounded-full bg-primary/20 blur-xl" aria-hidden="true" />
          <div className="relative flex h-14 w-14 items-center justify-center rounded-full border border-app bg-surface text-primary-app shadow-soft">
            <EyeOff size={23} strokeWidth={1.7} />
          </div>
        </div>
        <p className="eyebrow mb-2">Module hidden</p>
        <h1 className="font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          {info.title} is switched off
        </h1>
        <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-soft">
          {info.description}. It is hidden from your navigation and dashboard right now, but nothing you
          recorded there has been deleted. Turn it back on in Settings whenever you want it again.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
          <Link to="/settings" className="btn btn-primary">
            <Settings size={16} />
            Open settings
          </Link>
          <Link to="/" className="btn btn-ghost">
            Back to Today
          </Link>
        </div>
      </div>
    </div>
  )
}
