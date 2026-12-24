import { describe, expect, it } from 'vitest'
import { formatFileSize, formatRelativeDate } from './formatting'

describe('formatFileSize', () => {
  it('formats bytes correctly', () => {
    expect(formatFileSize(0)).toBe('0 B')
    expect(formatFileSize(500)).toBe('500 B')
    expect(formatFileSize(1023)).toBe('1023 B')
  })

  it('formats kilobytes correctly', () => {
    expect(formatFileSize(1024)).toBe('1.0 KB')
    expect(formatFileSize(2048)).toBe('2.0 KB')
    expect(formatFileSize(1536)).toBe('1.5 KB')
  })

  it('formats megabytes correctly', () => {
    expect(formatFileSize(1024 * 1024)).toBe('1.0 MB')
    expect(formatFileSize(1024 * 1024 * 2.5)).toBe('2.5 MB')
  })

  it('formats gigabytes correctly', () => {
    expect(formatFileSize(1024 * 1024 * 1024)).toBe('1.0 GB')
    expect(formatFileSize(1024 * 1024 * 1024 * 1.5)).toBe('1.5 GB')
  })
})

describe('formatRelativeDate', () => {
  it('formats recent times correctly', () => {
    const now = new Date()
    expect(formatRelativeDate(now.toISOString())).toBe('Just now')

    const oneMinuteAgo = new Date(now.getTime() - 60000)
    expect(formatRelativeDate(oneMinuteAgo.toISOString())).toBe('1m ago')

    const oneHourAgo = new Date(now.getTime() - 3600000)
    expect(formatRelativeDate(oneHourAgo.toISOString())).toBe('1h ago')

    const oneDayAgo = new Date(now.getTime() - 86400000)
    expect(formatRelativeDate(oneDayAgo.toISOString())).toBe('1d ago')
  })

  it('formats older dates correctly', () => {
    const now = new Date()
    const eightDaysAgo = new Date(now.getTime() - 8 * 86400000)
    expect(formatRelativeDate(eightDaysAgo.toISOString())).toBe('1w ago')

    const fortyDaysAgo = new Date(now.getTime() - 40 * 86400000)
    expect(formatRelativeDate(fortyDaysAgo.toISOString())).toBe('1mo ago')
  })

  it('handles invalid dates gracefully', () => {
    expect(formatRelativeDate('invalid')).toBe('Unknown date')
    expect(formatRelativeDate('')).toBe('Unknown date')
  })
})
