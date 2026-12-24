import { useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { AuthenticationRequestError } from '../services/api'
import { useAuth } from './AuthContext'

const fieldClassName =
  'mt-1.5 min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 shadow-sm outline-none placeholder:text-slate-400 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100'
const submitClassName =
  'inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60'

function AuthLayout({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4 py-10 sm:px-6">
      <section
        aria-labelledby="auth-heading"
        className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
      >
        <div className="mb-7">
          <Link
            className="text-sm font-semibold text-indigo-700 hover:text-indigo-800"
            to="/"
          >
            â† Back to Home
          </Link>
          <h1
            className="mt-5 text-2xl font-semibold tracking-tight text-slate-900"
            id="auth-heading"
          >
            {title}
          </h1>
          <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>
        </div>
        {children}
      </section>
    </main>
  )
}

function requestErrorMessage(error: unknown): string {
  if (error instanceof AuthenticationRequestError) {
    return error.message
  }
  if (error instanceof TypeError) {
    return 'Could not connect to the server. Check your connection and try again.'
  }
  return 'The request could not be completed. Please try again.'
}

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const submitting = useRef(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) {
      return
    }

    submitting.current = true
    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      await login(email.trim(), password)
      setPassword('')
      navigate('/dashboard', { replace: true, state: location.state })
    } catch (error: unknown) {
      setErrorMessage(requestErrorMessage(error))
    } finally {
      setPassword('')
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  const registrationSucceeded =
    typeof location.state === 'object' &&
    location.state !== null &&
    'registered' in location.state &&
    location.state.registered === true

  return (
    <AuthLayout
      description="Sign in to securely access your data workspace."
      title="Welcome back"
    >
      {registrationSucceeded && (
        <p
          className="mb-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          role="status"
        >
          Your account is ready. Sign in to continue.
        </p>
      )}
      <form className="space-y-5" onSubmit={handleSubmit}>
        <div>
          <label className="text-sm font-medium text-slate-700" htmlFor="login-email">
            Email
          </label>
          <input
            autoComplete="email"
            className={fieldClassName}
            id="login-email"
            name="email"
            onChange={(event) => setEmail(event.currentTarget.value)}
            required
            type="email"
            value={email}
          />
        </div>
        <div>
          <label
            className="text-sm font-medium text-slate-700"
            htmlFor="login-password"
          >
            Password
          </label>
          <input
            autoComplete="current-password"
            className={fieldClassName}
            id="login-password"
            maxLength={128}
            name="password"
            onChange={(event) => setPassword(event.currentTarget.value)}
            required
            type="password"
            value={password}
          />
        </div>
        {errorMessage && (
          <p
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            role="alert"
          >
            {errorMessage}
          </p>
        )}
        <button className={submitClassName} disabled={isSubmitting} type="submit">
          {isSubmitting ? 'Signing inâ€¦' : 'Sign in'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Donâ€™t have an account?{' '}
        <Link className="font-semibold text-indigo-700 hover:text-indigo-800" to="/register">
          Create one
        </Link>
      </p>
    </AuthLayout>
  )
}

export function RegisterPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const submitting = useRef(false)
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (submitting.current) {
      return
    }

    const trimmedName = name.trim()
    if (!trimmedName || trimmedName.length > 100) {
      setErrorMessage('Enter a name between 1 and 100 characters.')
      return
    }
    if (password.length < 8 || password.length > 128) {
      setErrorMessage('Password must be between 8 and 128 characters.')
      return
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match.')
      return
    }

    submitting.current = true
    setIsSubmitting(true)
    setErrorMessage(null)
    try {
      await register(trimmedName, email.trim(), password)
      setName('')
      setEmail('')
      navigate('/login', { replace: true, state: { registered: true } })
    } catch (error: unknown) {
      setErrorMessage(requestErrorMessage(error))
    } finally {
      setPassword('')
      setConfirmPassword('')
      submitting.current = false
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout
      description="Create an account to keep your datasets private and accessible to you."
      title="Create your account"
    >
      <form className="space-y-4" onSubmit={handleSubmit}>
        <div>
          <label className="text-sm font-medium text-slate-700" htmlFor="register-name">
            Name
          </label>
          <input
            autoComplete="name"
            className={fieldClassName}
            id="register-name"
            maxLength={100}
            name="name"
            onChange={(event) => setName(event.currentTarget.value)}
            required
            value={name}
          />
        </div>
        <div>
          <label
            className="text-sm font-medium text-slate-700"
            htmlFor="register-email"
          >
            Email
          </label>
          <input
            autoComplete="email"
            className={fieldClassName}
            id="register-email"
            name="email"
            onChange={(event) => setEmail(event.currentTarget.value)}
            required
            type="email"
            value={email}
          />
        </div>
        <div>
          <label
            className="text-sm font-medium text-slate-700"
            htmlFor="register-password"
          >
            Password
          </label>
          <input
            autoComplete="new-password"
            className={fieldClassName}
            id="register-password"
            maxLength={128}
            minLength={8}
            name="password"
            onChange={(event) => setPassword(event.currentTarget.value)}
            required
            type="password"
            value={password}
          />
        </div>
        <div>
          <label
            className="text-sm font-medium text-slate-700"
            htmlFor="register-confirm-password"
          >
            Confirm password
          </label>
          <input
            autoComplete="new-password"
            className={fieldClassName}
            id="register-confirm-password"
            maxLength={128}
            minLength={8}
            name="confirm-password"
            onChange={(event) => setConfirmPassword(event.currentTarget.value)}
            required
            type="password"
            value={confirmPassword}
          />
        </div>
        {errorMessage && (
          <p
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            role="alert"
          >
            {errorMessage}
          </p>
        )}
        <button className={submitClassName} disabled={isSubmitting} type="submit">
          {isSubmitting ? 'Creating accountâ€¦' : 'Create account'}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-slate-600">
        Already registered?{' '}
        <Link className="font-semibold text-indigo-700 hover:text-indigo-800" to="/login">
          Sign in
        </Link>
      </p>
    </AuthLayout>
  )
}
