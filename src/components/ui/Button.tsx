import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { cx } from '../../lib/ui'

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent-solid text-accent-contrast hover:bg-accent-strong',
  secondary:
    'border border-border bg-surface text-fg hover:border-border-strong hover:bg-surface-sunken',
  ghost: 'text-fg-secondary hover:bg-surface-sunken hover:text-fg',
  danger: 'border border-accent text-accent hover:bg-accent-soft',
}

const SIZES: Record<ButtonSize, string> = {
  sm: 'h-8 gap-1.5 px-3 text-xs',
  md: 'h-10 gap-2 px-4 text-sm',
}

export function buttonClass(
  variant: ButtonVariant = 'primary',
  size: ButtonSize = 'md',
  fullWidth = false,
): string {
  return cx(
    'inline-flex items-center justify-center rounded-md font-medium transition-colors',
    'disabled:cursor-not-allowed disabled:opacity-50',
    VARIANTS[variant],
    SIZES[size],
    fullWidth && 'w-full',
  )
}

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: ReactNode
  fullWidth?: boolean
}

export function Button({
  variant,
  size,
  icon,
  fullWidth,
  className,
  children,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button type={type} className={cx(buttonClass(variant, size, fullWidth), className)} {...rest}>
      {icon}
      {children}
    </button>
  )
}
