import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DataTypeIcon, inferDataTypeCategory } from './DataTypeIcon'

describe('DataTypeIcon', () => {
  it('renders numeric icon', () => {
    const { container } = render(<DataTypeIcon category="numeric" />)
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveClass('text-sky-600')
  })

  it('renders categorical icon', () => {
    const { container } = render(<DataTypeIcon category="categorical" />)
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveClass('text-purple-600')
  })

  it('renders datetime icon', () => {
    const { container } = render(<DataTypeIcon category="datetime" />)
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveClass('text-emerald-600')
  })

  it('renders boolean icon', () => {
    const { container } = render(<DataTypeIcon category="boolean" />)
    const svg = container.querySelector('svg')
    expect(svg).toBeInTheDocument()
    expect(svg).toHaveClass('text-amber-600')
  })

  it('renders small size', () => {
    const { container } = render(<DataTypeIcon category="numeric" size="sm" />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveClass('size-4')
  })

  it('renders medium size by default', () => {
    const { container } = render(<DataTypeIcon category="numeric" />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveClass('size-5')
  })

  it('renders large size', () => {
    const { container } = render(<DataTypeIcon category="numeric" size="lg" />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveClass('size-6')
  })

  it('shows label when showLabel is true', () => {
    render(<DataTypeIcon category="numeric" showLabel={true} />)
    expect(screen.getByText('Numeric')).toBeInTheDocument()
  })

  it('does not show label by default', () => {
    render(<DataTypeIcon category="numeric" />)
    expect(screen.queryByText('Numeric')).not.toBeInTheDocument()
  })

  it('includes dtype in title attribute', () => {
    const { container } = render(<DataTypeIcon category="numeric" dtype="int64" />)
    const span = container.querySelector('span')
    expect(span).toHaveAttribute('title', 'Numeric (int64)')
  })

  it('shows only category label in title when dtype not provided', () => {
    const { container } = render(<DataTypeIcon category="categorical" />)
    const span = container.querySelector('span')
    expect(span).toHaveAttribute('title', 'Categorical')
  })

  it('applies custom className', () => {
    const { container } = render(
      <DataTypeIcon category="numeric" className="custom-class" />,
    )
    const span = container.querySelector('span')
    expect(span).toHaveClass('custom-class')
  })
})

describe('inferDataTypeCategory', () => {
  it('infers numeric from int types', () => {
    expect(inferDataTypeCategory('int64')).toBe('numeric')
    expect(inferDataTypeCategory('int32')).toBe('numeric')
    expect(inferDataTypeCategory('int8')).toBe('numeric')
    expect(inferDataTypeCategory('uint64')).toBe('numeric')
  })

  it('infers numeric from float types', () => {
    expect(inferDataTypeCategory('float64')).toBe('numeric')
    expect(inferDataTypeCategory('float32')).toBe('numeric')
    expect(inferDataTypeCategory('number')).toBe('numeric')
  })

  it('infers numeric from complex types', () => {
    expect(inferDataTypeCategory('complex64')).toBe('numeric')
    expect(inferDataTypeCategory('complex128')).toBe('numeric')
  })

  it('infers datetime from date types', () => {
    expect(inferDataTypeCategory('datetime64')).toBe('datetime')
    expect(inferDataTypeCategory('datetime64[ns]')).toBe('datetime')
    expect(inferDataTypeCategory('timestamp')).toBe('datetime')
    expect(inferDataTypeCategory('date')).toBe('datetime')
    expect(inferDataTypeCategory('period[D]')).toBe('datetime')
  })

  it('infers boolean from bool types', () => {
    expect(inferDataTypeCategory('bool')).toBe('boolean')
    expect(inferDataTypeCategory('boolean')).toBe('boolean')
  })

  it('infers categorical from object types', () => {
    expect(inferDataTypeCategory('object')).toBe('categorical')
    expect(inferDataTypeCategory('string')).toBe('categorical')
    expect(inferDataTypeCategory('category')).toBe('categorical')
  })

  it('handles case insensitivity', () => {
    expect(inferDataTypeCategory('INT64')).toBe('numeric')
    expect(inferDataTypeCategory('FLOAT32')).toBe('numeric')
    expect(inferDataTypeCategory('DATETIME64')).toBe('datetime')
    expect(inferDataTypeCategory('BOOL')).toBe('boolean')
  })

  it('defaults to categorical for unknown types', () => {
    expect(inferDataTypeCategory('unknown')).toBe('categorical')
    expect(inferDataTypeCategory('custom_type')).toBe('categorical')
    expect(inferDataTypeCategory('')).toBe('categorical')
  })
})
