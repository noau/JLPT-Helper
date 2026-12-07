import type { Level } from '../../types'
import { cx } from '../../lib/ui'

const STYLES: Record<Level, string> = {
  N5: 'bg-level-n5-soft text-level-n5',
  N4: 'bg-level-n4-soft text-level-n4',
  N3: 'bg-level-n3-soft text-level-n3',
  N2: 'bg-level-n2-soft text-level-n2',
  N1: 'bg-level-n1-soft text-level-n1',
}

export function LevelBadge({
  level,
  className = '',
  size = 'sm',
}: {
  level: Level
  className?: string
  size?: 'sm' | 'md'
}) {
  return (
    <span
      className={cx(
        'inline-flex shrink-0 items-center rounded-pill font-medium leading-4',
        size === 'sm' ? 'px-2 py-0.5 text-xs' : 'px-2.5 py-1 text-sm',
        STYLES[level],
        className,
      )}
    >
      {level}
    </span>
  )
}
