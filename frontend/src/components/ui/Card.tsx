import type { HTMLAttributes, ReactNode } from 'react'

export type CardVariant = 'standard' | 'elevated' | 'interactive'

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant
  children: ReactNode
  className?: string
}

const variantStyles: Record<CardVariant, string> = {
  standard: 'border border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800',
  elevated: 'border border-slate-200/50 bg-white shadow-sm dark:border-slate-700/50 dark:bg-slate-800',
  interactive:
    'border border-slate-200 bg-white hover:border-slate-300 hover:shadow-md transition-all cursor-pointer dark:border-slate-700 dark:bg-slate-800 dark:hover:border-slate-600',
}

const baseStyles = 'rounded-xl'

export function Card({
  variant = 'standard',
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <div className={`${baseStyles} ${variantStyles[variant]} ${className}`} {...props}>
      {children}
    </div>
  )
}
