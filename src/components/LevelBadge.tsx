import type { Level } from '../types'

const STYLES: Record<Level, string> = {
  N5: 'bg-moss-soft text-moss',
  N4: 'bg-sand text-sand-ink',
  N3: 'bg-accent-soft text-accent',
  N2: 'bg-[#EAE7F5] text-[#5A4B8A]',
  N1: 'bg-[#E8E8EA] text-[#4B4B52]',
}

export function LevelBadge({ level, className = '' }: { level: Level; className?: string }) {
  return (
    <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium leading-4 ${STYLES[level]} ${className}`}>
      {level}
    </span>
  )
}
