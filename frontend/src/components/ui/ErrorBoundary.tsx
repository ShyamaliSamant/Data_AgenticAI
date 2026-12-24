import { Component, type ErrorInfo, type ReactNode } from 'react'

export interface ErrorBoundaryProps {
  children: ReactNode
  fallback?: (error: Error, reset: () => void) => ReactNode
  onError?: (error: Error, errorInfo: ErrorInfo) => void
}

interface ErrorBoundaryState {
  hasError: boolean
  error: Error | null
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props)
    this.state = { hasError: false, error: null }
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    this.props.onError?.(error, errorInfo)
    console.error('ErrorBoundary caught an error:', error, errorInfo)
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps): void {
    // If children changed and we're in an error state, reset the error
    // This allows the error boundary to recover when props change
    if (this.state.hasError && prevProps.children !== this.props.children) {
      this.setState({ hasError: false, error: null })
    }
  }

  handleReset = (): void => {
    this.setState({ hasError: false, error: null })
  }

  render(): ReactNode {
    if (this.state.hasError && this.state.error) {
      if (this.props.fallback) {
        return this.props.fallback(this.state.error, this.handleReset)
      }

      return (
        <div
          className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-rose-200 bg-rose-50 p-6"
          role="alert"
        >
          <div className="mb-4 grid size-12 place-items-center rounded-full bg-rose-100 text-rose-600">
            <svg
              aria-hidden="true"
              className="size-6"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
              viewBox="0 0 24 24"
            >
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v4m0 4h.01" />
            </svg>
          </div>
          <h3 className="text-base font-semibold text-rose-900">
            Something went wrong
          </h3>
          <p className="mt-2 max-w-md text-sm leading-6 text-rose-800">
            An unexpected error occurred. Please try again or contact support if the
            problem persists.
          </p>
          <button
            className="mt-4 inline-flex min-h-10 items-center justify-center rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
            onClick={this.handleReset}
            type="button"
          >
            Try again
          </button>
          {import.meta.env.DEV && (
            <details className="mt-4 w-full max-w-2xl">
              <summary className="cursor-pointer text-sm font-medium text-rose-900">
                Error details (development only)
              </summary>
              <pre className="mt-2 overflow-auto rounded-lg bg-rose-100 p-4 text-left text-xs text-rose-900">
                {this.state.error.toString()}
                {'\n\n'}
                {this.state.error.stack}
              </pre>
            </details>
          )}
        </div>
      )
    }

    return this.props.children
  }
}
