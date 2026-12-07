import type { ReactNode } from 'react'
import { cx } from '../../lib/ui'
import { Button } from './Button'

export function Loading({ label = '加载中…' }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-3 py-16 text-sm text-fg-muted">
      <span className="h-4 w-4 animate-spin rounded-pill border-2 border-border border-t-accent" />
      {label}
    </div>
  )
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="py-12 text-center">
      <p className="text-sm text-fg-muted">{message}</p>
      {onRetry && (
        <Button className="mt-4" onClick={onRetry}>
          重试
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="px-6 py-12 text-center">
      <p className="text-sm font-medium text-fg">{title}</p>
      {hint && <p className="mt-2 text-xs text-fg-muted">{hint}</p>}
    </div>
  )
}

type NoticeTone = 'info' | 'accent' | 'success' | 'warning'

const NOTICE_TONES: Record<NoticeTone, string> = {
  info: 'bg-surface-sunken text-fg-secondary',
  accent: 'bg-accent-soft text-accent',
  success: 'bg-success-soft text-success',
  warning: 'bg-warning-soft text-warning',
}

export function Notice({
  tone = 'info',
  children,
  className,
}: {
  tone?: NoticeTone
  children: ReactNode
  className?: string
}) {
  return (
    <p className={cx('rounded-md px-3 py-2 text-xs', NOTICE_TONES[tone], className)}>{children}</p>
  )
}
