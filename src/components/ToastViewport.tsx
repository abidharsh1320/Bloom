import { CheckCircle2, Info, TriangleAlert, X, XCircle } from 'lucide-react'
import { useApp } from '../context/AppContext'

const icons = {
  success: CheckCircle2,
  info: Info,
  warning: TriangleAlert,
  error: XCircle,
}

const tones = {
  success: 'text-sage-600 dark:text-sage-300',
  info: 'text-lavender-600 dark:text-lavender-300',
  warning: 'text-amber-600 dark:text-amber-300',
  error: 'text-red-600 dark:text-red-300',
}

export function ToastViewport() {
  const { toasts, dismissToast } = useApp()
  if (toasts.length === 0) return null
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-[100] flex flex-col items-center gap-2 px-4 lg:bottom-6 lg:left-auto lg:right-6 lg:items-end lg:px-0">
      {toasts.map((toast) => {
        const tone = toast.tone ?? 'info'
        const Icon = icons[tone]
        return (
          <div
            key={toast.id}
            role="status"
            className="pointer-events-auto flex w-full max-w-sm animate-fade-up items-start gap-3 rounded-2xl border border-app bg-surface p-3.5 shadow-lift"
          >
            <Icon size={19} className={`mt-0.5 shrink-0 ${tones[tone]}`} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-app">{toast.title}</p>
              {toast.message && <p className="mt-0.5 text-xs leading-relaxed text-muted">{toast.message}</p>}
            </div>
            <button
              type="button"
              className="btn-icon -mr-1 -mt-1 h-7 w-7 shrink-0"
              onClick={() => dismissToast(toast.id)}
              aria-label="Dismiss notification"
            >
              <X size={15} />
            </button>
          </div>
        )
      })}
    </div>
  )
}
