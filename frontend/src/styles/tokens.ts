/**
 * Design Tokens
 *
 * Centralized design system constants for the AI Data Analyst application.
 * These tokens work with Tailwind CSS v4 and provide consistent styling across components.
 */

export const colors = {
  // Primary - Indigo
  primary: {
    DEFAULT: '#4f46e5', // indigo-600
    hover: '#4338ca', // indigo-700
    light: '#eef2ff', // indigo-50
    dark: '#3730a3', // indigo-800
  },

  // Background & Surface
  background: '#f8fafc', // slate-50
  surface: '#ffffff', // white

  // Sidebar
  sidebar: {
    background: '#0f172a', // slate-900
    hover: '#1e293b', // slate-800
    text: '#cbd5e1', // slate-300
    textActive: '#f1f5f9', // slate-100
  },

  // Text Hierarchy
  text: {
    heading: '#0f172a', // slate-900
    body: '#334155', // slate-700
    secondary: '#64748b', // slate-500
    tertiary: '#94a3b8', // slate-400
    disabled: '#cbd5e1', // slate-300
  },

  // Semantic Colors
  semantic: {
    success: '#10b981', // emerald-500
    successLight: '#d1fae5', // emerald-100
    successDark: '#047857', // emerald-700
    warning: '#f59e0b', // amber-500
    warningLight: '#fef3c7', // amber-100
    warningDark: '#d97706', // amber-600
    error: '#f43f5e', // rose-500
    errorLight: '#ffe4e6', // rose-100
    errorDark: '#e11d48', // rose-600
    info: '#0ea5e9', // sky-500
    infoLight: '#e0f2fe', // sky-100
    infoDark: '#0369a1', // sky-700
  },

  // Borders
  border: {
    DEFAULT: 'rgba(226, 232, 240, 0.8)', // slate-200 with opacity
    light: '#f1f5f9', // slate-100
    medium: '#cbd5e1', // slate-300
    dark: '#94a3b8', // slate-400
  },

  // Data Visualization
  chart: {
    primary: '#6366f1', // indigo-500
    secondary: '#8b5cf6', // violet-500
    tertiary: '#a855f7', // purple-500
    positive: '#10b981', // emerald-500
    negative: '#f43f5e', // rose-500
    neutral: '#94a3b8', // slate-400
  },
} as const

export const spacing = {
  // Section Spacing
  sectionGap: '2.5rem', // 40px - space-y-10
  contentGap: '1.5rem', // 24px - space-y-6
  elementGap: '1rem', // 16px - space-y-4
  tightGap: '0.75rem', // 12px - space-y-3

  // Card Padding
  cardLarge: '2rem', // 32px - p-8
  cardStandard: '1.5rem', // 24px - p-6
  cardCompact: '1rem', // 16px - p-4
  cardDense: '0.75rem', // 12px - p-3

  // Layout Margins
  pageHorizontal: '2rem', // 32px - px-8
  pageVertical: '2.5rem', // 40px - py-10
  pageHorizontalMobile: '1.25rem', // 20px - px-5
  pageVerticalMobile: '2rem', // 32px - py-8
} as const

export const typography = {
  // Font Sizes
  size: {
    h1: '1.875rem', // 30px - text-3xl
    h2: '1.25rem', // 20px - text-xl
    h3: '1rem', // 16px - text-base
    h4: '0.875rem', // 14px - text-sm
    bodyLarge: '1rem', // 16px - text-base
    body: '0.875rem', // 14px - text-sm
    bodySmall: '0.75rem', // 12px - text-xs
    caption: '0.6875rem', // 11px - text-[11px]
  },

  // Font Weights
  weight: {
    normal: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },

  // Line Heights
  leading: {
    tight: '1.25',
    normal: '1.5',
    relaxed: '1.625',
    loose: '2',
  },
} as const

export const borderRadius = {
  // Radius Scale
  button: '0.5rem', // 8px - rounded-lg
  input: '0.5rem', // 8px - rounded-lg
  card: '0.75rem', // 12px - rounded-xl
  cardLarge: '1rem', // 16px - rounded-2xl
  badge: '9999px', // rounded-full
  pill: '9999px', // rounded-full
} as const

export const shadows = {
  // Shadow Scale
  none: 'none',
  sm: '0 1px 2px 0 rgb(0 0 0 / 0.05)',
  base: '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
  md: '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
  lg: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
  xl: '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)',
  '2xl': '0 25px 50px -12px rgb(0 0 0 / 0.25)',
} as const

export const transitions = {
  // Duration
  duration: {
    fast: '150ms',
    normal: '200ms',
    slow: '300ms',
  },

  // Easing
  easing: {
    default: 'cubic-bezier(0.4, 0, 0.2, 1)',
    in: 'cubic-bezier(0.4, 0, 1, 1)',
    out: 'cubic-bezier(0, 0, 0.2, 1)',
    inOut: 'cubic-bezier(0.4, 0, 0.2, 1)',
  },
} as const

export const breakpoints = {
  sm: '640px',
  md: '768px',
  lg: '1024px',
  xl: '1280px',
  '2xl': '1536px',
} as const

export const zIndex = {
  base: 0,
  dropdown: 10,
  sticky: 20,
  fixed: 30,
  modalBackdrop: 40,
  modal: 50,
  popover: 60,
  tooltip: 70,
} as const

// Accessibility
export const a11y = {
  minTouchTarget: '44px', // Minimum touch target size
  focusRing: '0 0 0 2px rgba(79, 70, 229, 0.5)', // Primary focus ring
  focusRingOffset: '2px',
} as const
