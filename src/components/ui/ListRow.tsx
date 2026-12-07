import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cx } from '../../lib/ui'

interface ListRowProps {
  to?: string
  onClick?: () => void
  leading?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  meta?: ReactNode
  trailing?: ReactNode
  active?: boolean
  className?: string
}

const BASE =
  'flex w-full items-start gap-3 px-3 py-3 text-left transition-colors hover:bg-surface-sunken'
const ACTIVE = 'bg-surface-sunken'

export function ListRow({
  to,
  onClick,
  leading,
  title,
  subtitle,
  meta,
  trailing,
  active = false,
  className,
}: ListRowProps) {
  const content = (
    <>
      {leading}
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-sm font-medium text-fg">{title}</span>
          {trailing}
        </div>
        {subtitle && (
          <div className="mt-0.5 flex items-center gap-1.5 text-xs text-fg-muted">{subtitle}</div>
        )}
        {meta && <div className="mt-1 flex items-center gap-1.5 text-xs text-fg-muted">{meta}</div>}
      </div>
    </>
  )

  const classes = cx(BASE, active && ACTIVE, className)

  if (to) {
    return (
      <Link to={to} className={classes}>
        {content}
      </Link>
    )
  }
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={classes}>
        {content}
      </button>
    )
  }
  return <div className={classes}>{content}</div>
}
