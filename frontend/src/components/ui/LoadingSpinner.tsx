import type { HTMLAttributes } from 'react'

export type LoadingSpinnerSize = 'sm' | 'md' | 'lg'

export interface LoadingSpinnerProps extends HTMLAttributes<HTMLDivElement> {
  size?: LoadingSpinnerSize
  label?: string
  className?: string
}

const sizeStyles: Record<LoadingSpinnerSize, string> = {
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-6',
}

export function LoadingSpinner({
  size = 'md',
  label = 'Loading',
  className = '',
  ...props
}: LoadingSpinnerProps) {
  return (
    <div
      aria-label={label}
      aria-live="polite"
      className={`inline-flex items-center gap-3 ${className}`}
      role="status"
      {...props}
    >
      <svg
        aria-hidden="true"
        className={`${sizeStyles[size]} animate-spin text-indigo-600 dark:text-indigo-400`}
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
      <span className="sr-only">{label}</span>
    </div>
  )
}
