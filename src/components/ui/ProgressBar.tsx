import type { ReactNode } from 'react'
import { cx } from '../../lib/ui'

type Tone = 'accent' | 'success' | 'warning'

const TONES: Record<Tone, string> = {
  accent: 'bg-accent-solid',
  success: 'bg-success',
  warning: 'bg-warning',
}

interface ProgressBarProps {
  value: number
  max: number
  tone?: Tone
  label?: ReactNode
  className?: string
}

export function ProgressBar({ value, max, tone = 'accent', label, className }: ProgressBarProps) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0
  return (
    <div className={className}>
      {label && (
        <div className="mb-1 flex items-center justify-between gap-2 text-xs text-fg-muted">
          {label}
        </div>
      )}
      <div
        role="progressbar"
        aria-valuenow={value}
        aria-valuemin={0}
        aria-valuemax={max}
        className="h-1.5 overflow-hidden rounded-pill bg-border"
      >
        <div
          className={cx('h-full rounded-pill transition-all', TONES[tone])}
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  )
}
