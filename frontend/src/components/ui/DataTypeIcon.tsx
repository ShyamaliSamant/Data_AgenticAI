import type { HTMLAttributes } from 'react'

export type DataTypeCategory = 'numeric' | 'categorical' | 'datetime' | 'boolean'

export interface DataTypeIconProps extends HTMLAttributes<HTMLSpanElement> {
  category: DataTypeCategory
  dtype?: string
  size?: 'sm' | 'md' | 'lg'
  showLabel?: boolean
  className?: string
}

const sizeStyles = {
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-6',
}

const categoryInfo: Record<
  DataTypeCategory,
  { icon: React.ReactNode; label: string; colorClass: string }
> = {
  numeric: {
    icon: (
      <>
        <path d="M3 3v18h18" />
        <path d="M18 17V9l-5 8V9" />
      </>
    ),
    label: 'Numeric',
    colorClass: 'text-sky-600',
  },
  categorical: {
    icon: (
      <>
        <path d="M4 7h16M4 12h10M4 17h6" />
        <circle cx="17" cy="17" r="2" />
      </>
    ),
    label: 'Categorical',
    colorClass: 'text-purple-600',
  },
  datetime: {
    icon: (
      <>
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
        <circle cx="12" cy="15" r="2" />
      </>
    ),
    label: 'Date/Time',
    colorClass: 'text-emerald-600',
  },
  boolean: {
    icon: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="M9 12l2 2 4-4" />
      </>
    ),
    label: 'Boolean',
    colorClass: 'text-amber-600',
  },
}

export function DataTypeIcon({
  category,
  dtype,
  size = 'md',
  showLabel = false,
  className = '',
  ...props
}: DataTypeIconProps) {
  const info = categoryInfo[category]
  const title = dtype ? `${info.label} (${dtype})` : info.label

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${className}`}
      title={title}
      {...props}
    >
      <svg
        aria-hidden="true"
        className={`${sizeStyles[size]} ${info.colorClass}`}
        fill="none"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.7"
        viewBox="0 0 24 24"
      >
        {info.icon}
      </svg>
      {showLabel && (
        <span className="text-xs font-medium text-slate-700">{info.label}</span>
      )}
    </span>
  )
}

export function inferDataTypeCategory(dtype: string): DataTypeCategory {
  const normalizedType = dtype.toLowerCase()

  // Check for datetime types
  if (
    normalizedType.includes('datetime') ||
    normalizedType.includes('timestamp') ||
    normalizedType.includes('date') ||
    normalizedType.startsWith('period')
  ) {
    return 'datetime'
  }

  // Check for boolean types
  if (normalizedType === 'bool' || normalizedType === 'boolean') {
    return 'boolean'
  }

  // Check for numeric types
  if (
    normalizedType.startsWith('int') ||
    normalizedType.startsWith('uint') ||
    normalizedType.startsWith('float') ||
    normalizedType === 'number' ||
    normalizedType.startsWith('complex')
  ) {
    return 'numeric'
  }

  // Default to categorical
  return 'categorical'
}
