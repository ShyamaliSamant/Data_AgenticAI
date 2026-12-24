import { Link } from 'react-router-dom'

export function FinalCTASection() {
  return (
    <section className="bg-gradient-to-br from-indigo-600 to-violet-700 px-5 py-20 dark:from-indigo-700 dark:to-violet-800 sm:px-8 sm:py-28">
      <div className="mx-auto max-w-4xl text-center">
        {/* Content */}
        <h2 className="text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-5xl">
          Ready to transform your data analysis?
        </h2>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-8 text-indigo-100">
          Join users who are already making smarter, data-driven decisions with AI-powered analytics.
          No credit card required.
        </p>

        {/* CTA Buttons */}
        <div className="mt-10 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <Link
            className="group inline-flex w-full items-center justify-center gap-2 rounded-lg bg-white px-8 py-4 text-base font-semibold text-indigo-600 shadow-xl transition-all hover:bg-indigo-50 hover:shadow-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
            to="/register"
          >
            Get Started Free
            <svg
              aria-hidden="true"
              className="size-5 transition-transform group-hover:translate-x-1"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path d="M5 12h14m-7-7 7 7-7 7" />
            </svg>
          </Link>
          <Link
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg border-2 border-white/30 bg-white/10 px-8 py-4 text-base font-semibold text-white backdrop-blur-sm transition-all hover:bg-white/20 hover:border-white/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:w-auto"
            to="/login"
          >
            Sign In
          </Link>
        </div>

        {/* Trust Indicators */}
        <div className="mt-12 flex flex-wrap items-center justify-center gap-6 text-sm text-indigo-100">
          <div className="flex items-center gap-2">
            <svg
              aria-hidden="true"
              className="size-5 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
            Free forever plan
          </div>
          <div className="flex items-center gap-2">
            <svg
              aria-hidden="true"
              className="size-5 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
            No coding required
          </div>
          <div className="flex items-center gap-2">
            <svg
              aria-hidden="true"
              className="size-5 text-white"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
            Secure & private
          </div>
        </div>
      </div>
    </section>
  )
}
