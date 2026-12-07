import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { cx } from '../../lib/ui'

interface SectionProps {
  title?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}

// 区块自身只负责内边距；页面用 divide-y divide-border 容器提供分隔线。
export function Section({ title, action, children, className }: SectionProps) {
  return (
    <section className={cx('py-6', className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-sm font-semibold text-fg">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  )
}

interface PageHeaderProps {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
}

export function PageHeader({ title, description, actions }: PageHeaderProps) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 py-6">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-fg">{title}</h1>
        {description && <p className="mt-1 text-sm text-fg-muted">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </header>
  )
}

interface BackLinkProps {
  to: string
  label: string
  className?: string
}

export function BackLink({ to, label, className }: BackLinkProps) {
  return (
    <Link
      to={to}
      className={cx(
        '-ml-2 inline-flex min-h-9 items-center gap-1.5 rounded-md px-2 text-sm text-fg-muted transition-colors hover:bg-surface-sunken hover:text-fg',
        className,
      )}
    >
      <ArrowLeft size={16} />
      {label}
    </Link>
  )
}
