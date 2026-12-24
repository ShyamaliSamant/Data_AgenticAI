import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Input } from './Input'

describe('Input', () => {
  it('renders input field', () => {
    render(<Input placeholder="Enter text" />)
    expect(screen.getByPlaceholderText('Enter text')).toBeInTheDocument()
  })

  it('renders with label', () => {
    render(<Input label="Username" />)
    expect(screen.getByLabelText('Username')).toBeInTheDocument()
  })

  it('associates label with input using htmlFor', () => {
    render(<Input id="test-input" label="Test Label" />)
    const label = screen.getByText('Test Label')
    const input = screen.getByLabelText('Test Label')
    expect(label).toHaveAttribute('for', 'test-input')
    expect(input).toHaveAttribute('id', 'test-input')
  })

  it('generates unique id when not provided', () => {
    const { container: container1 } = render(<Input label="Field 1" />)
    const { container: container2 } = render(<Input label="Field 2" />)

    const input1 = container1.querySelector('input')
    const input2 = container2.querySelector('input')

    expect(input1?.id).toBeTruthy()
    expect(input2?.id).toBeTruthy()
    expect(input1?.id).not.toBe(input2?.id)
  })

  it('displays error message', () => {
    render(<Input error="This field is required" />)
    expect(screen.getByRole('alert')).toHaveTextContent('This field is required')
  })

  it('applies error styles when error is present', () => {
    render(<Input error="Error message" />)
    const input = screen.getByRole('textbox')
    expect(input).toHaveClass('border-rose-300')
  })

  it('displays helper text when no error', () => {
    render(<Input helperText="Enter your username" />)
    expect(screen.getByText('Enter your username')).toBeInTheDocument()
  })

  it('hides helper text when error is shown', () => {
    render(<Input error="Error" helperText="Helper text" />)
    expect(screen.queryByText('Helper text')).not.toBeInTheDocument()
    expect(screen.getByText('Error')).toBeInTheDocument()
  })

  it('handles user input', async () => {
    const handleChange = vi.fn()
    const user = userEvent.setup()

    render(<Input onChange={handleChange} placeholder="Type here" />)
    const input = screen.getByPlaceholderText('Type here')

    await user.type(input, 'Hello')
    expect(handleChange).toHaveBeenCalled()
    expect(input).toHaveValue('Hello')
  })

  it('is disabled when disabled prop is true', () => {
    render(<Input disabled placeholder="Disabled input" />)
    const input = screen.getByPlaceholderText('Disabled input')
    expect(input).toBeDisabled()
  })

  it('applies disabled styles', () => {
    render(<Input disabled />)
    const input = screen.getByRole('textbox')
    expect(input).toHaveClass('disabled:bg-slate-50')
    expect(input).toHaveClass('disabled:cursor-not-allowed')
  })

  it('accepts custom className', () => {
    render(<Input className="custom-wrapper" />)
    const wrapper = screen.getByRole('textbox').parentElement
    expect(wrapper).toHaveClass('custom-wrapper')
  })

  it('forwards other HTML input attributes', () => {
    render(
      <Input
        data-testid="test-input"
        maxLength={10}
        placeholder="Max 10 chars"
        type="email"
      />,
    )
    const input = screen.getByTestId('test-input')
    expect(input).toHaveAttribute('type', 'email')
    expect(input).toHaveAttribute('maxLength', '10')
  })
})
