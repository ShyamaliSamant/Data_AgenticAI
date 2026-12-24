import type { InputHTMLAttributes } from 'react'

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helperText?: string
  className?: string
}

const baseInputStyles =
  'w-full rounded-lg border bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500 dark:bg-slate-800 dark:text-slate-100 dark:border-slate-600 dark:placeholder:text-slate-500 dark:focus:border-indigo-400 dark:focus:ring-indigo-900 dark:disabled:bg-slate-900 dark:disabled:text-slate-600'

const errorInputStyles =
  'border-rose-300 focus:border-rose-500 focus:ring-rose-100 dark:border-rose-700 dark:focus:border-rose-500 dark:focus:ring-rose-900'

const normalInputStyles = 'border-slate-300 dark:border-slate-600'

export function Input({
  label,
  error,
  helperText,
  className = '',
  id,
  disabled,
  ...props
}: InputProps) {
  const inputId = id || `input-${Math.random().toString(36).substring(2, 9)}`
  const hasError = Boolean(error)

  return (
    <div className={className}>
      {label && (
        <label
          className="block text-sm font-medium text-slate-700 dark:text-slate-300"
          htmlFor={inputId}
        >
          {label}
        </label>
      )}
      <input
        className={`${baseInputStyles} ${hasError ? errorInputStyles : normalInputStyles} ${label ? 'mt-1.5' : ''}`}
        disabled={disabled}
        id={inputId}
        {...props}
      />
      {error && (
        <p className="mt-1.5 text-sm text-rose-600 dark:text-rose-400" role="alert">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">{helperText}</p>
      )}
    </div>
  )
}
