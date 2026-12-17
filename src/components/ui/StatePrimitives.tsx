import React from 'react'
import { Link } from 'react-router-dom'
import { AlertCircle, ArrowUpRight, RefreshCw } from 'lucide-react'

export type StatusTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger' | 'info'

const STATUS_TONE_STYLES: Record<StatusTone, { badge: string; dot: string }> = {
  neutral: {
    badge:
      'bg-slate-100 text-slate-700 border-slate-200/90 dark:bg-zinc-800/80 dark:text-zinc-300 dark:border-zinc-700',
    dot: 'bg-slate-400 dark:bg-zinc-500',
  },
  primary: {
    badge:
      'bg-indigo-50 text-[#5B4DF5] border-indigo-200/80 dark:bg-indigo-500/15 dark:text-indigo-300 dark:border-indigo-500/30',
    dot: 'bg-[#6658FF] dark:bg-indigo-400',
  },
  success: {
    badge:
      'bg-emerald-50 text-emerald-700 border-emerald-200/90 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
  },
  warning: {
    badge:
      'bg-amber-50 text-amber-800 border-amber-200/90 dark:bg-amber-500/15 dark:text-amber-300 dark:border-amber-500/30',
    dot: 'bg-amber-500 dark:bg-amber-400',
  },
  danger: {
    badge:
      'bg-rose-50 text-rose-700 border-rose-200/90 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
    dot: 'bg-rose-500 dark:bg-rose-400',
  },
  info: {
    badge:
      'bg-sky-50 text-sky-700 border-sky-200/90 dark:bg-sky-500/15 dark:text-sky-300 dark:border-sky-500/30',
    dot: 'bg-sky-500 dark:bg-sky-400',
  },
}

interface StatusPillProps {
  label: string
  tone?: StatusTone
  withDot?: boolean
  className?: string
}

export const StatusPill: React.FC<StatusPillProps> = ({
  label,
  tone = 'neutral',
  withDot = true,
  className = '',
}) => {
  const styles = STATUS_TONE_STYLES[tone]
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-medium border whitespace-nowrap ${styles.badge} ${className}`}
    >
      {withDot && <span className={`w-1.5 h-1.5 rounded-full ${styles.dot}`} aria-hidden="true" />}
      <span>{label}</span>
    </span>
  )
}

interface PageHeaderProps {
  eyebrow?: string
  title: string
  subtitle?: string
  badge?: React.ReactNode
  actions?: React.ReactNode
  breadcrumb?: Array<{ label: string; to?: string }>
  className?: string
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  eyebrow,
  title,
  subtitle,
  badge,
  actions,
  breadcrumb,
  className = '',
}) => {
  return (
    <div
      className={`flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200/90 dark:border-zinc-800 ${className}`}
    >
      <div className="min-w-0 space-y-1.5">
        {breadcrumb && breadcrumb.length > 0 && (
          <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-zinc-400">
            {breadcrumb.map((item, idx) => (
              <React.Fragment key={`${item.label}-${idx}`}>
                {idx > 0 && <span aria-hidden="true">/</span>}
                {item.to ? (
                  <Link
                    to={item.to}
                    className="font-medium hover:text-[#6658FF] dark:hover:text-[#A59EFF] transition-colors truncate"
                  >
                    {item.label}
                  </Link>
                ) : (
                  <span className="font-medium text-slate-700 dark:text-zinc-200 truncate">{item.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        )}
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[#5B4DF5] dark:text-[#9D95FF]">
            {eyebrow}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-zinc-50">
            {title}
          </h1>
          {badge}
        </div>
        {subtitle && (
          <p className="text-sm text-slate-600 dark:text-zinc-400 max-w-2xl leading-relaxed">{subtitle}</p>
        )}
      </div>

      {actions && (
        <div className="flex flex-wrap items-center gap-2 shrink-0">{actions}</div>
      )}
    </div>
  )
}

interface SaaSCardProps {
  title?: string
  subtitle?: string
  headerAction?: React.ReactNode
  children: React.ReactNode
  className?: string
  bodyClassName?: string
  hoverable?: boolean
}

export const SaaSCard: React.FC<SaaSCardProps> = ({
  title,
  subtitle,
  headerAction,
  children,
  className = '',
  bodyClassName = 'p-5',
  hoverable = false,
}) => {
  return (
    <section
      className={`cph-card rounded-xl overflow-hidden ${
        hoverable ? 'cph-card-hover' : ''
      } ${className}`}
    >
      {(title || subtitle || headerAction) && (
        <div className="px-5 py-3.5 border-b border-slate-100 dark:border-zinc-800/90 flex items-center justify-between gap-3">
          <div className="min-w-0">
            {title && (
              <h2 className="text-sm font-semibold text-slate-900 dark:text-zinc-100 tracking-tight truncate">
                {title}
              </h2>
            )}
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 leading-relaxed">{subtitle}</p>
            )}
          </div>
          {headerAction && <div className="shrink-0">{headerAction}</div>}
        </div>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  )
}

interface MetricTileProps {
  label: string
  value: string | number
  hint?: string
  icon?: React.ReactNode
  tone?: 'primary' | 'success' | 'warning' | 'danger' | 'neutral'
  to?: string
}

const METRIC_ICON_BG: Record<NonNullable<MetricTileProps['tone']>, string> = {
  primary: 'bg-indigo-50 text-[#5B4DF5] dark:bg-indigo-500/15 dark:text-indigo-300',
  success: 'bg-emerald-50 text-emerald-600 dark:bg-emerald-500/15 dark:text-emerald-300',
  warning: 'bg-amber-50 text-amber-600 dark:bg-amber-500/15 dark:text-amber-300',
  danger: 'bg-rose-50 text-rose-600 dark:bg-rose-500/15 dark:text-rose-300',
  neutral: 'bg-slate-100 text-slate-600 dark:bg-zinc-800 dark:text-zinc-300',
}

export const MetricTile: React.FC<MetricTileProps> = ({
  label,
  value,
  hint,
  icon,
  tone = 'neutral',
  to,
}) => {
  const inner = (
    <div className="cph-card cph-card-hover rounded-xl p-4 sm:p-5 h-full flex flex-col justify-between gap-2.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">{label}</span>
        {icon && (
          <span
            className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${METRIC_ICON_BG[tone]}`}
          >
            {icon}
          </span>
        )}
      </div>
      <div>
        <p className="text-2xl font-semibold text-slate-900 dark:text-zinc-50 tracking-tight cph-tabular">
          {value}
        </p>
        {hint && (
          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 flex items-center justify-between gap-1">
            <span className="truncate">{hint}</span>
            {to && <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />}
          </p>
        )}
      </div>
    </div>
  )

  if (to) {
    return (
      <Link to={to} className="block focus:outline-none focus-visible:ring-2 focus-visible:ring-[#6658FF]/40 rounded-xl">
        {inner}
      </Link>
    )
  }

  return inner
}

interface EmptyStateProps {
  icon?: React.ReactNode
  title: string
  description: string
  action?: React.ReactNode
  compact?: boolean
  className?: string
}

export const EmptyState: React.FC<EmptyStateProps> = ({
  icon,
  title,
  description,
  action,
  compact = false,
  className = '',
}) => {
  return (
    <div
      className={`rounded-xl border border-dashed border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-900/40 text-center flex flex-col items-center justify-center ${
        compact ? 'px-5 py-7' : 'px-6 py-11'
      } ${className}`}
    >
      {icon && (
        <div className="w-10 h-10 rounded-lg bg-white dark:bg-zinc-900 border border-slate-200/90 dark:border-zinc-800 text-slate-500 dark:text-zinc-400 flex items-center justify-center mb-3">
          {icon}
        </div>
      )}
      <h3 className="text-sm font-semibold text-slate-900 dark:text-zinc-100">{title}</h3>
      <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-md leading-relaxed">{description}</p>
      {action && <div className="mt-4 flex flex-wrap items-center justify-center gap-2">{action}</div>}
    </div>
  )
}

interface ErrorStateProps {
  title?: string
  message: string
  onRetry?: () => void
  className?: string
}

export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Unable to load this view',
  message,
  onRetry,
  className = '',
}) => {
  return (
    <div
      role="alert"
      className={`rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/90 dark:bg-rose-500/10 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}
    >
      <div className="flex items-start gap-3">
        <span className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center shrink-0">
          <AlertCircle className="w-4 h-4" />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-rose-950 dark:text-rose-200">{title}</h3>
          <p className="text-xs text-rose-800 dark:text-rose-300 mt-0.5 leading-relaxed">{message}</p>
        </div>
      </div>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white dark:bg-zinc-900 hover:bg-rose-50 dark:hover:bg-rose-950/60 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold text-rose-700 dark:text-rose-300 transition-colors cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </button>
      )}
    </div>
  )
}

export const SkeletonBlock: React.FC<{ className?: string }> = ({ className = 'h-4 w-full' }) => (
  <div
    aria-hidden="true"
    className={`animate-pulse rounded-md bg-slate-200/80 dark:bg-zinc-800/90 ${className}`}
  />
)

export const SkeletonDashboardGrid: React.FC = () => (
  <div aria-busy="true" aria-label="Loading workspace content" className="space-y-6">
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      {[0, 1, 2, 3].map((item) => (
        <div key={item} className="cph-card rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-3.5 w-24" />
            <SkeletonBlock className="h-7 w-7 rounded-lg" />
          </div>
          <SkeletonBlock className="h-7 w-16" />
          <SkeletonBlock className="h-3 w-32" />
        </div>
      ))}
    </div>

    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 cph-card rounded-xl p-5 space-y-4">
        <SkeletonBlock className="h-4 w-44" />
        {[0, 1, 2].map((row) => (
          <div key={row} className="p-4 rounded-lg border border-slate-100 dark:border-zinc-800 space-y-2">
            <SkeletonBlock className="h-4 w-2/3" />
            <SkeletonBlock className="h-3 w-1/2" />
          </div>
        ))}
      </div>
      <div className="cph-card rounded-xl p-5 space-y-4">
        <SkeletonBlock className="h-4 w-36" />
        {[0, 1, 2, 3].map((row) => (
          <div key={row} className="flex items-center gap-3">
            <SkeletonBlock className="h-8 w-8 rounded-lg shrink-0" />
            <div className="flex-1 space-y-1.5">
              <SkeletonBlock className="h-3.5 w-3/4" />
              <SkeletonBlock className="h-2.5 w-1/2" />
            </div>
          </div>
        ))}
      </div>
    </div>
  </div>
)

export const SkeletonListRows: React.FC<{ rows?: number }> = ({ rows = 4 }) => (
  <div aria-busy="true" aria-label="Loading list items" className="space-y-3">
    {Array.from({ length: rows }).map((_, idx) => (
      <div
        key={idx}
        className="cph-card rounded-xl p-4 flex items-center justify-between gap-4"
      >
        <div className="flex-1 space-y-2">
          <SkeletonBlock className="h-4 w-1/2" />
          <SkeletonBlock className="h-3 w-3/4" />
        </div>
        <SkeletonBlock className="h-6 w-20 rounded-md shrink-0" />
      </div>
    ))}
  </div>
)
