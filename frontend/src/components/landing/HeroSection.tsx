import { Link } from 'react-router-dom'

export function HeroSection() {
  const scrollToFeatures = () => {
    const element = document.getElementById('features')
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'start' })
    }
  }

  return (
    <section className="relative overflow-hidden bg-gradient-to-b from-slate-50 to-white px-5 py-20 dark:from-slate-900 dark:to-slate-900 sm:px-8 sm:py-28 lg:py-36">
      {/* Background Decoration */}
      <div className="absolute inset-0 -z-10">
        <div className="absolute left-1/2 top-0 -translate-x-1/2">
          <div className="size-[800px] rounded-full bg-gradient-to-br from-indigo-100 to-violet-100 opacity-20 blur-3xl dark:from-indigo-950 dark:to-violet-950 dark:opacity-30" />
        </div>
      </div>

      <div className="mx-auto max-w-7xl">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
          {/* Left Column - Content */}
          <div className="flex flex-col justify-center">
            {/* Badge */}
            <div className="inline-flex w-fit items-center gap-2 rounded-full border border-indigo-200 bg-indigo-50 px-4 py-1.5 text-sm font-medium text-indigo-700 dark:border-indigo-900 dark:bg-indigo-950 dark:text-indigo-400">
              <svg
                aria-hidden="true"
                className="size-4"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
              >
                <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" />
              </svg>
              AI-Powered Analytics
            </div>

            {/* Headline */}
            <h1 className="mt-6 text-4xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-5xl lg:text-6xl">
              Turn Your Data Into
              <span className="mt-2 block bg-gradient-to-r from-indigo-600 to-violet-600 bg-clip-text text-transparent dark:from-indigo-400 dark:to-violet-400">
                Decisions with AI
              </span>
            </h1>

            {/* Description */}
            <p className="mt-6 text-lg leading-8 text-slate-600 dark:text-slate-300 sm:text-xl">
              Upload your datasets, explore intelligent insights, create visualizations, and
              interact with your data using natural language.
            </p>

            {/* CTAs */}
            <div className="mt-8 flex flex-col gap-4 sm:flex-row">
              <Link
                className="group inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition-all hover:bg-indigo-700 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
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
              <button
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-6 py-3.5 text-base font-semibold text-slate-700 shadow-sm transition-all hover:bg-slate-50 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                onClick={scrollToFeatures}
                type="button"
              >
                Explore Features
                <svg
                  aria-hidden="true"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path d="M19 14l-7 7m0 0l-7-7m7 7V3" />
                </svg>
              </button>
            </div>

            {/* Trust Indicators */}
            <div className="mt-10 flex flex-wrap items-center gap-6 text-sm text-slate-600 dark:text-slate-400">
              <div className="flex items-center gap-2">
                <svg
                  aria-hidden="true"
                  className="size-5 text-emerald-600 dark:text-emerald-500"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                No credit card required
              </div>
              <div className="flex items-center gap-2">
                <svg
                  aria-hidden="true"
                  className="size-5 text-emerald-600 dark:text-emerald-500"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                Free to start
              </div>
              <div className="flex items-center gap-2">
                <svg
                  aria-hidden="true"
                  className="size-5 text-emerald-600 dark:text-emerald-500"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path d="M20 6 9 17l-5-5" />
                </svg>
                No coding needed
              </div>
            </div>
          </div>

          {/* Right Column - Product Preview */}
          <div className="relative">
            {/* Main Dashboard Card */}
            <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl shadow-indigo-500/10 dark:border-slate-700 dark:bg-slate-800 dark:shadow-indigo-500/5">
              {/* Dashboard Header */}
              <div className="mb-5 flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex size-10 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600">
                    <svg
                      aria-hidden="true"
                      className="size-5 text-white"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                    >
                      <path d="M4 19V5m0 14h16M8 15v-3m4 3V8m4 7v-5m4 5V6" />
                    </svg>
                  </div>
                  <div>
                    <div className="h-3 w-28 rounded bg-slate-200 dark:bg-slate-700" />
                    <div className="mt-1.5 h-2 w-20 rounded bg-slate-100 dark:bg-slate-600" />
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <div className="size-8 rounded-full bg-slate-100 dark:bg-slate-700" />
                </div>
              </div>

              <div className="space-y-4">
                {/* Quality Score Card */}
                <div className="rounded-xl border border-slate-200 bg-gradient-to-br from-emerald-50 to-white p-5 dark:border-slate-600 dark:from-emerald-950/20 dark:to-slate-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="text-xs font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        Data Quality
                      </p>
                      <p className="mt-2 text-4xl font-bold text-slate-900 dark:text-white">A</p>
                      <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">Score: 95/100</p>
                    </div>
                    <div className="grid size-16 place-items-center rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-400">
                      <svg
                        aria-hidden="true"
                        className="size-8"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        viewBox="0 0 24 24"
                      >
                        <path d="M20 6 9 17l-5-5" />
                      </svg>
                    </div>
                  </div>
                </div>

                {/* Stats Grid */}
                <div className="grid grid-cols-2 gap-4">
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-600 dark:bg-slate-700/50">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Total Rows</p>
                    <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">1,234</p>
                  </div>
                  <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-600 dark:bg-slate-700/50">
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Columns</p>
                    <p className="mt-2 text-2xl font-semibold text-slate-900 dark:text-white">12</p>
                  </div>
                </div>

                {/* Chart Preview */}
                <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-600 dark:bg-slate-700/50">
                  <p className="mb-3 text-xs font-medium text-slate-500 dark:text-slate-400">
                    Column Analysis
                  </p>
                  <div className="flex items-end gap-2">
                    {[40, 65, 25, 85, 50, 70, 30].map((height, i) => (
                      <div
                        className="flex-1 rounded-t bg-gradient-to-t from-indigo-600 to-indigo-400 dark:from-indigo-500 dark:to-indigo-300"
                        key={i}
                        style={{ height: `${height}px` }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Decorative Blurs */}
            <div className="absolute -right-4 -top-4 -z-10 size-32 rounded-full bg-violet-200 opacity-60 blur-3xl dark:bg-violet-900 dark:opacity-30" />
            <div className="absolute -bottom-4 -left-4 -z-10 size-40 rounded-full bg-indigo-200 opacity-60 blur-3xl dark:bg-indigo-900 dark:opacity-30" />
          </div>
        </div>
      </div>
    </section>
  )
}
