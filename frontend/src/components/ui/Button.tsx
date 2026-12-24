import type { ButtonHTMLAttributes, ReactNode } from 'react'

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger'
export type ButtonSize = 'sm' | 'md' | 'lg'

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  isLoading?: boolean
  children: ReactNode
  className?: string
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    'bg-indigo-600 text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-indigo-600 disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none dark:bg-indigo-600 dark:hover:bg-indigo-700 dark:disabled:bg-slate-700 dark:disabled:text-slate-500',
  secondary:
    'bg-white text-slate-700 border border-slate-300 shadow-sm hover:bg-slate-50 focus-visible:outline-indigo-600 disabled:opacity-60 dark:bg-slate-700 dark:text-slate-200 dark:border-slate-600 dark:hover:bg-slate-600',
  outline:
    'bg-transparent text-indigo-700 border border-indigo-300 hover:bg-indigo-50 focus-visible:outline-indigo-600 disabled:opacity-60 dark:text-indigo-400 dark:border-indigo-700 dark:hover:bg-indigo-950',
  ghost:
    'bg-transparent text-slate-700 hover:bg-slate-100 focus-visible:outline-indigo-600 disabled:opacity-60 dark:text-slate-300 dark:hover:bg-slate-800',
  danger:
    'bg-white text-rose-800 border border-rose-300 hover:bg-rose-50 focus-visible:outline-rose-700 disabled:opacity-60 dark:bg-slate-700 dark:text-rose-400 dark:border-rose-700 dark:hover:bg-rose-950',
}

const sizeStyles: Record<ButtonSize, string> = {
  sm: 'min-h-9 px-3 py-1.5 text-sm',
  md: 'min-h-10 px-4 py-2 text-sm',
  lg: 'min-h-11 px-5 py-2.5 text-sm',
}

const baseStyles =
  'inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed'

export function Button({
  variant = 'primary',
  size = 'md',
  isLoading = false,
  disabled,
  className = '',
  children,
  ...props
}: ButtonProps) {
  return (
    <button
      className={`${baseStyles} ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
      disabled={disabled || isLoading}
      {...props}
    >
      {isLoading && (
        <svg
          aria-hidden="true"
          className="size-4 animate-spin"
          fill="none"
          viewBox="0 0 24 24"
        >
          <circle
            className="opacity-25"
            cx="12"
            cy="12"
            r="10"
            stroke="currentColor"
            strokeWidth="4"
          />
          <path
            className="opacity-75"
            d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4Z"
            fill="currentColor"
          />
        </svg>
      )}
      {children}
    </button>
  )
}
