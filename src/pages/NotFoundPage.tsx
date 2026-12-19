import { Link } from 'react-router-dom'
import { Compass, Home, Menu } from 'lucide-react'
import { BloomMark } from '../components/Brand'

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl py-8 sm:py-16">
      <div className="card relative overflow-hidden p-6 text-center sm:p-10">
        <div className="pointer-events-none absolute -right-16 -top-16 h-48 w-48 rounded-full bg-lavender-200/50 blur-3xl dark:bg-lavender-800/20" aria-hidden="true" />
        <div className="pointer-events-none absolute -bottom-20 -left-16 h-52 w-52 rounded-full bg-blush-200/45 blur-3xl dark:bg-blush-900/20" aria-hidden="true" />
        <div className="relative">
          <BloomMark size={56} className="mx-auto" />
          <p className="eyebrow mb-2 mt-5">Page not found</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">
            This page has wandered off
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-soft">
            The address may have changed, or there may be a small typo in the link. Your records are safe —
            let’s take you back to somewhere familiar.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
            <Link to="/" className="btn btn-primary">
              <Home size={16} />
              Back to Today
            </Link>
            <Link to="/more" className="btn btn-secondary">
              <Compass size={16} />
              Explore all areas
            </Link>
            <Link to="/settings" className="btn btn-ghost">
              <Menu size={16} />
              Settings
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
