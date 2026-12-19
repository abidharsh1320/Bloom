import { Link } from 'react-router-dom'

export function BloomMark({ size = 40, className = '' }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <defs>
        <linearGradient id="bloom-petal-a" x1="10" y1="8" x2="48" y2="48" gradientUnits="userSpaceOnUse">
          <stop stopColor="#b293d6" />
          <stop offset="1" stopColor="#7d58a7" />
        </linearGradient>
        <linearGradient id="bloom-petal-b" x1="16" y1="46" x2="52" y2="18" gradientUnits="userSpaceOnUse">
          <stop stopColor="#efb8c2" />
          <stop offset="1" stopColor="#d66a80" />
        </linearGradient>
        <linearGradient id="bloom-petal-c" x1="46" y1="44" x2="18" y2="20" gradientUnits="userSpaceOnUse">
          <stop stopColor="#cee1d1" />
          <stop offset="1" stopColor="#7eab86" />
        </linearGradient>
      </defs>
      <path
        d="M32 31c-1-8 3-15 10-18 4 7 2 15-4 20-2 1-4 1-6-2Z"
        fill="url(#bloom-petal-a)"
      />
      <path
        d="M31 33c-7 2-14 0-18-5 5-6 13-6 19-1 1 2 1 4-1 6Z"
        fill="url(#bloom-petal-b)"
      />
      <path
        d="M33 34c6 3 9 10 8 17-8 0-13-5-14-12 0-3 2-5 6-5Z"
        fill="url(#bloom-petal-c)"
      />
      <circle cx="31.5" cy="32.5" r="4.2" fill="#fff8ec" />
      <circle cx="31.5" cy="32.5" r="2" fill="#e0a93b" />
    </svg>
  )
}

export function Brand({
  compact = false,
  to = '/',
}: {
  compact?: boolean
  to?: string
}) {
  return (
    <Link to={to} className="focus-ring flex items-center gap-3 rounded-xl" aria-label="Bloom home">
      <BloomMark size={compact ? 34 : 40} />
      <span className="leading-none">
        <span className="block font-display text-[1.55rem] font-semibold tracking-tight text-app">
          Bloom
        </span>
        {!compact && (
          <span className="mt-1 block text-[9px] font-bold uppercase tracking-[0.2em] text-muted">
            Wellness companion
          </span>
        )}
      </span>
    </Link>
  )
}
