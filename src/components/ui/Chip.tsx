import type { ReactNode } from 'react'
import { cx } from '../../lib/ui'

const ACTIVE = 'border-accent-solid bg-accent-solid text-accent-contrast'
const INACTIVE =
  'border-border bg-surface text-fg-muted hover:border-border-strong hover:text-fg'

interface ChipProps {
  active?: boolean
  count?: number
  disabled?: boolean
  onClick?: () => void
  children: ReactNode
}

export function Chip({ active = false, count, disabled = false, onClick, children }: ChipProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={active}
      className={cx(
        'inline-flex items-center gap-1 rounded-pill border px-3 py-1.5 text-xs transition-colors',
        'disabled:cursor-not-allowed disabled:opacity-50',
        active ? ACTIVE : INACTIVE,
      )}
    >
      {children}
      {count !== undefined && <span className="opacity-70">{count}</span>}
    </button>
  )
}

export interface SegmentedOption<T extends string> {
  value: T
  label: ReactNode
  count?: number
}

interface SegmentedProps<T extends string> {
  options: SegmentedOption<T>[]
  value: T | null
  onChange: (value: T) => void
  label?: string
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  label,
}: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(option.value)}
            className={cx(
              'inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs transition-colors',
              active ? ACTIVE : INACTIVE,
            )}
          >
            {option.label}
            {option.count !== undefined && <span className="opacity-70">{option.count}</span>}
          </button>
        )
      })}
    </div>
  )
}
