import { Rating, type Grade } from 'ts-fsrs'
import { cx } from '../../lib/ui'

const RATINGS: { rating: Grade; label: string; className: string }[] = [
  { rating: Rating.Again, label: '忘记', className: 'border-accent text-accent hover:bg-accent-soft' },
  {
    rating: Rating.Hard,
    label: '模糊',
    className: 'border-warning text-warning hover:bg-warning-soft',
  },
  {
    rating: Rating.Good,
    label: '记住',
    className: 'border-success text-success hover:bg-success-soft',
  },
  {
    rating: Rating.Easy,
    label: '简单',
    className: 'border-border-strong text-fg hover:bg-surface-sunken',
  },
]

interface RatingButtonsProps {
  onRate: (rating: Grade) => void
  size?: 'sm' | 'md'
  className?: string
}

export function RatingButtons({ onRate, size = 'md', className }: RatingButtonsProps) {
  return (
    <div className={cx('grid grid-cols-4 gap-2', className)}>
      {RATINGS.map((item) => (
        <button
          key={item.rating}
          type="button"
          onClick={() => onRate(item.rating)}
          className={cx(
            'rounded-md border bg-surface transition-colors',
            size === 'sm' ? 'px-1 py-1.5 text-xs' : 'px-2 py-2 text-sm',
            item.className,
          )}
        >
          {item.label}
        </button>
      ))}
    </div>
  )
}
