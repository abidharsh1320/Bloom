import {
  useEffect,
  useId,
  type ButtonHTMLAttributes,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Info,
  Loader2,
  X,
  type LucideIcon,
} from 'lucide-react'

/* --------------------------------- Button ---------------------------------- */

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'soft' | 'danger'
  size?: 'sm' | 'md' | 'lg'
  loading?: boolean
  icon?: LucideIcon
}

export function Button({
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  className = '',
  children,
  disabled,
  ...props
}: ButtonProps) {
  const sizeClass = size === 'sm' ? 'px-3 py-2 text-xs rounded-lg' : size === 'lg' ? 'px-5 py-3 text-sm rounded-2xl' : ''
  return (
    <button
      type="button"
      className={`btn btn-${variant} ${sizeClass} ${className}`}
      disabled={disabled || loading}
      {...props}
    >
      {loading ? <Loader2 size={16} className="animate-spin" /> : Icon ? <Icon size={size === 'sm' ? 15 : 17} /> : null}
      {children}
    </button>
  )
}

/* ---------------------------------- Modal ---------------------------------- */

interface ModalProps {
  open: boolean
  onClose: () => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  size?: 'sm' | 'md' | 'lg' | 'xl'
}

export function Modal({ open, onClose, title, description, children, footer, size = 'md' }: ModalProps) {
  const titleId = useId()

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [open, onClose])

  if (!open) return null

  const maxWidth =
    size === 'sm' ? 'max-w-md' : size === 'lg' ? 'max-w-2xl' : size === 'xl' ? 'max-w-4xl' : 'max-w-lg'

  return createPortal(
    <div className="fixed inset-0 z-[80] flex items-end justify-center sm:items-center sm:p-6" role="presentation">
      <div
        className="absolute inset-0 animate-fade-in bg-ink-950/45 backdrop-blur-sm"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`relative flex max-h-[92svh] w-full ${maxWidth} animate-scale-in flex-col overflow-hidden rounded-t-[1.75rem] border border-app bg-surface shadow-lift sm:rounded-[1.75rem]`}
      >
        <div className="flex items-start justify-between gap-4 border-b border-app px-5 py-4 sm:px-6 sm:py-5">
          <div>
            <h2 id={titleId} className="font-display text-xl font-semibold tracking-tight sm:text-2xl">
              {title}
            </h2>
            {description && <p className="mt-1 text-sm text-soft">{description}</p>}
          </div>
          <button type="button" onClick={onClose} className="btn-icon -mr-1.5 -mt-1 shrink-0" aria-label="Close dialog">
            <X size={19} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-app bg-surface-2 px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-4">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body,
  )
}

/* ------------------------------ Confirm dialog ------------------------------ */

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: string
  confirmLabel?: string
  cancelLabel?: string
  danger?: boolean
  onConfirm: () => void | Promise<void>
  onCancel: () => void
  loading?: boolean
}

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel = 'Delete',
  cancelLabel = 'Keep it',
  danger = true,
  onConfirm,
  onCancel,
  loading = false,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onClose={onCancel}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="ghost" onClick={onCancel}>
            {cancelLabel}
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={loading}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex items-start gap-3">
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
            danger ? 'bg-blush-100 text-blush-700 dark:bg-blush-900/40 dark:text-blush-200' : 'bg-primary-soft text-primary-app'
          }`}
        >
          <AlertTriangle size={19} />
        </div>
        <p className="pt-1.5 text-sm leading-relaxed text-soft">{description}</p>
      </div>
    </Modal>
  )
}

/* -------------------------------- Page header ------------------------------- */

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  actions,
  icon: Icon,
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  actions?: ReactNode
  icon?: LucideIcon
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
        <div className="flex items-center gap-3">
          {Icon && (
            <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary-soft text-primary-app sm:flex">
              <Icon size={21} />
            </span>
          )}
          <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
            {title}
          </h1>
        </div>
        {subtitle && <p className="mt-2 max-w-2xl text-sm leading-relaxed text-soft sm:text-[15px]">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </header>
  )
}

/* ------------------------------- Section title ------------------------------ */

export function SectionTitle({
  title,
  subtitle,
  action,
  icon: Icon,
}: {
  title: string
  subtitle?: string
  action?: ReactNode
  icon?: LucideIcon
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2.5">
        {Icon && (
          <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-soft text-primary-app">
            <Icon size={16} />
          </span>
        )}
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold tracking-tight sm:text-xl">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs leading-relaxed text-muted sm:text-[13px]">{subtitle}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

/* ------------------------------- Empty state -------------------------------- */

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className = '',
}: {
  icon: LucideIcon
  title: string
  description: string
  action?: ReactNode
  className?: string
}) {
  return (
    <div className={`flex flex-col items-center justify-center rounded-3xl border border-dashed border-app bg-surface-2/60 px-6 py-10 text-center ${className}`}>
      <div className="relative mb-4">
        <div className="absolute inset-0 rounded-full bg-primary/20 blur-xl" aria-hidden="true" />
        <div className="relative flex h-14 w-14 items-center justify-center rounded-full border border-app bg-surface text-primary-app shadow-soft">
          <Icon size={23} strokeWidth={1.7} />
        </div>
      </div>
      <h3 className="font-display text-lg font-semibold">{title}</h3>
      <p className="mx-auto mt-1.5 max-w-sm text-sm leading-relaxed text-soft">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/* -------------------------------- Stat card --------------------------------- */

const toneStyles: Record<string, { bg: string; text: string; ring: string }> = {
  lavender: { bg: 'bg-lavender-100 dark:bg-lavender-900/40', text: 'text-lavender-700 dark:text-lavender-200', ring: '#9671c2' },
  sage: { bg: 'bg-sage-100 dark:bg-sage-900/40', text: 'text-sage-700 dark:text-sage-200', ring: '#5c8d66' },
  blush: { bg: 'bg-blush-100 dark:bg-blush-900/40', text: 'text-blush-700 dark:text-blush-200', ring: '#d66a80' },
  peach: { bg: 'bg-peach-100 dark:bg-peach-900/40', text: 'text-peach-700 dark:text-peach-200', ring: '#eb7c4d' },
  gold: { bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-700 dark:text-amber-200', ring: '#e0a93b' },
  slate: { bg: 'bg-slate-100 dark:bg-slate-800', text: 'text-slate-700 dark:text-slate-200', ring: '#7389a8' },
}

export type Tone = keyof typeof toneStyles

export function StatCard({
  icon: Icon,
  label,
  value,
  unit,
  hint,
  tone = 'lavender',
  onClick,
  progress,
}: {
  icon: LucideIcon
  label: string
  value: string | number
  unit?: string
  hint?: string
  tone?: Tone
  onClick?: () => void
  progress?: number
}) {
  const style = toneStyles[tone]
  const Wrapper = onClick ? 'button' : 'div'
  return (
    <Wrapper
      onClick={onClick}
      className={`card card-hover group relative w-full overflow-hidden p-4 text-left sm:p-5 ${onClick ? 'focus-ring cursor-pointer' : ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <p className="text-[12px] font-semibold uppercase tracking-wide text-muted">{label}</p>
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${style.bg} ${style.text}`}>
          <Icon size={17} />
        </span>
      </div>
      <div className="mt-2.5 flex items-baseline gap-1.5">
        <span className="stat-number text-[1.8rem] font-semibold leading-none">{value}</span>
        {unit && <span className="text-xs font-medium text-muted">{unit}</span>}
      </div>
      {hint && <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted">{hint}</p>}
      {typeof progress === 'number' && (
        <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-surface-3">
          <div
            className="h-full rounded-full transition-all duration-700"
            style={{ width: `${Math.max(0, Math.min(100, progress))}%`, background: style.ring }}
          />
        </div>
      )}
    </Wrapper>
  )
}

/* ------------------------------ Progress ring ------------------------------- */

export function ProgressRing({
  value,
  size = 92,
  stroke = 8,
  color = '#9671c2',
  trackColor,
  label,
  sublabel,
  children,
}: {
  value: number | null
  size?: number
  stroke?: number
  color?: string
  trackColor?: string
  label?: string
  sublabel?: string
  children?: ReactNode
}) {
  const radius = (size - stroke) / 2
  const circumference = 2 * Math.PI * radius
  const safeValue = value === null ? 0 : Math.max(0, Math.min(100, value))
  const offset = circumference - (safeValue / 100) * circumference
  return (
    <div className="relative inline-flex shrink-0 items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={trackColor ?? 'var(--surface-3)'}
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset .8s cubic-bezier(.2,.7,.3,1)' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
        {children ?? (
          <>
            <span className="stat-number text-lg font-semibold leading-none">
              {value === null ? '—' : `${Math.round(safeValue)}%`}
            </span>
            {label && <span className="mt-0.5 text-[10px] font-medium text-muted">{label}</span>}
            {sublabel && <span className="text-[9px] text-muted">{sublabel}</span>}
          </>
        )}
      </div>
    </div>
  )
}

/* ----------------------------- Segmented control ---------------------------- */

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  size = 'md',
  className = '',
  ariaLabel,
}: {
  options: { value: T; label: string; icon?: LucideIcon }[]
  value: T
  onChange: (value: T) => void
  size?: 'sm' | 'md'
  className?: string
  ariaLabel?: string
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={`no-scrollbar inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-2xl border border-app bg-surface-2 p-1 ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value
        const Icon = option.icon
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={`focus-ring inline-flex shrink-0 items-center gap-1.5 rounded-xl font-semibold transition-all duration-200 ${
              size === 'sm' ? 'px-2.5 py-1.5 text-[11px]' : 'px-3.5 py-2 text-xs'
            } ${
              active
                ? 'bg-surface text-primary-app shadow-soft'
                : 'text-muted hover:text-app'
            }`}
          >
            {Icon && <Icon size={14} />}
            {option.label}
          </button>
        )
      })}
    </div>
  )
}

/* ---------------------------------- Field ----------------------------------- */

export function Field({
  label,
  hint,
  error,
  children,
  className = '',
  optional,
}: {
  label?: string
  hint?: string
  error?: string
  children: ReactNode
  className?: string
  optional?: boolean
}) {
  return (
    <label className={`block ${className}`}>
      {label && (
        <span className="label flex items-center justify-between gap-2">
          <span>{label}</span>
          {optional && <span className="text-[10px] font-normal text-muted">Optional</span>}
        </span>
      )}
      {children}
      {error && <span className="mt-1.5 block text-xs font-medium text-red-600 dark:text-red-300">{error}</span>}
      {hint && !error && <span className="mt-1.5 block text-[11px] leading-relaxed text-muted">{hint}</span>}
    </label>
  )
}

/* --------------------------------- Toggle ----------------------------------- */

export function Toggle({
  checked,
  onChange,
  label,
  description,
  disabled = false,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  label?: string
  description?: string
  disabled?: boolean
}) {
  const id = useId()
  return (
    <div className="flex items-start justify-between gap-4">
      {(label || description) && (
        <label htmlFor={id} className="min-w-0 cursor-pointer">
          {label && <span className="block text-sm font-semibold text-app">{label}</span>}
          {description && <span className="mt-0.5 block text-xs leading-relaxed text-muted">{description}</span>}
        </label>
      )}
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`focus-ring relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 disabled:opacity-50 ${
          checked ? 'bg-lavender-500' : 'bg-surface-3 border border-app'
        }`}
      >
        <span
          className={`inline-block h-[18px] w-[18px] rounded-full bg-white shadow-sm transition-transform duration-200 ${
            checked ? 'translate-x-[23px]' : 'translate-x-[3px]'
          }`}
        />
      </button>
    </div>
  )
}

/* ------------------------------- Info banner -------------------------------- */

export function InfoNote({
  children,
  tone = 'info',
  icon: Icon = Info,
  className = '',
}: {
  children: ReactNode
  tone?: 'info' | 'sage' | 'blush' | 'neutral'
  icon?: LucideIcon
  className?: string
}) {
  const style =
    tone === 'sage'
      ? 'bg-sage-50 border-sage-200 text-sage-800 dark:bg-sage-900/25 dark:border-sage-800 dark:text-sage-100'
      : tone === 'blush'
        ? 'bg-blush-50 border-blush-200 text-blush-800 dark:bg-blush-900/25 dark:border-blush-800 dark:text-blush-100'
        : tone === 'neutral'
          ? 'bg-surface-2 border-app text-soft'
          : 'bg-lavender-50 border-lavender-200 text-lavender-800 dark:bg-lavender-900/25 dark:border-lavender-800 dark:text-lavender-100'
  return (
    <div className={`flex items-start gap-2.5 rounded-2xl border px-3.5 py-3 text-xs leading-relaxed ${style} ${className}`}>
      <Icon size={15} className="mt-0.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  )
}

/* ----------------------------- Date navigator ------------------------------- */

export function DateNavigator({
  label,
  onPrev,
  onNext,
  onToday,
  nextDisabled = false,
  prevDisabled = false,
}: {
  label: string
  onPrev: () => void
  onNext: () => void
  onToday?: () => void
  nextDisabled?: boolean
  prevDisabled?: boolean
}) {
  return (
    <div className="flex items-center gap-1.5">
      <button type="button" onClick={onPrev} disabled={prevDisabled} className="btn-icon border border-app bg-surface disabled:opacity-40" aria-label="Previous">
        <ChevronLeft size={17} />
      </button>
      <span className="min-w-[132px] text-center text-sm font-semibold text-app">{label}</span>
      <button type="button" onClick={onNext} disabled={nextDisabled} className="btn-icon border border-app bg-surface disabled:opacity-40" aria-label="Next">
        <ChevronRight size={17} />
      </button>
      {onToday && (
        <button type="button" onClick={onToday} className="btn btn-ghost ml-1 px-2.5 py-1.5 text-xs">
          Today
        </button>
      )}
    </div>
  )
}

/* --------------------------------- Loading ---------------------------------- */

export function Spinner({ label = 'Loading' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2 py-10 text-sm text-muted">
      <Loader2 size={18} className="animate-spin" />
      <span>{label}…</span>
    </div>
  )
}

export function PageSkeleton() {
  return (
    <div className="space-y-6" aria-label="Loading page">
      <div className="space-y-2">
        <div className="skeleton h-3 w-24" />
        <div className="skeleton h-9 w-56" />
        <div className="skeleton h-4 w-80 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((item) => (
          <div key={item} className="skeleton h-28" />
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="skeleton h-64" />
        <div className="skeleton h-64" />
      </div>
    </div>
  )
}

/* ------------------------------- Chart tooltip ------------------------------ */

export function ChartTooltip({
  active,
  payload,
  label,
  formatter,
}: {
  active?: boolean
  payload?: { name?: string; value?: number | string | null; color?: string; dataKey?: string | number }[]
  label?: string | number
  formatter?: (value: number | string | null | undefined, name?: string) => string
}) {
  if (!active || !payload?.length) return null
  const visible = payload.filter((entry) => entry.value !== null && entry.value !== undefined)
  if (!visible.length) {
    return (
      <div className="tooltip-card">
        <p className="font-semibold text-app">{label}</p>
        <p className="mt-1 text-muted">No record</p>
      </div>
    )
  }
  return (
    <div className="tooltip-card min-w-[120px]">
      <p className="mb-1.5 font-semibold text-app">{label}</p>
      <div className="space-y-1">
        {visible.map((entry, index) => (
          <div key={`${entry.dataKey}-${index}`} className="flex items-center justify-between gap-4">
            <span className="flex items-center gap-1.5 text-muted">
              <span className="h-2 w-2 rounded-full" style={{ background: entry.color }} />
              {entry.name}
            </span>
            <span className="font-semibold tabular-nums text-app">
              {formatter ? formatter(entry.value, entry.name) : entry.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}
