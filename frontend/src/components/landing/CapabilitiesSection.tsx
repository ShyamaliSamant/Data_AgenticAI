export function CapabilitiesSection() {
  const capabilities = [
    'Automated Exploratory Data Analysis (EDA)',
    'Data Quality Scoring and Grading',
    'Missing Value Detection and Visualization',
    'Duplicate Row Identification',
    'Statistical Summary for Numeric Columns',
    'Frequency Analysis for Categorical Data',
    'Correlation Matrix and Insights',
    'AI-Powered Natural Language Q&A',
    'Conversation History and Management',
    'CSV and Excel File Support',
    'Secure Dataset Storage',
    'Instant Analytics Dashboard',
  ]

  return (
    <section className="bg-white px-5 py-20 dark:bg-slate-900 sm:px-8 sm:py-28" id="capabilities">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-12 lg:grid-cols-2 lg:gap-16">
          <div className="flex flex-col justify-center">
            <p className="text-sm font-semibold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
              Capabilities
            </p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 dark:text-white sm:text-4xl lg:text-5xl">
              Comprehensive analytics toolkit
            </h2>
            <p className="mt-4 text-lg text-slate-600 dark:text-slate-300">
              Data Analyst AI provides a complete suite of tools for understanding and exploring
              your data, from basic profiling to advanced AI-powered insights.
            </p>

            <div className="mt-8">
              <a
                className="inline-flex items-center gap-2 text-base font-semibold text-indigo-600 transition-colors hover:text-indigo-700 dark:text-indigo-400 dark:hover:text-indigo-300"
                href="/register"
              >
                Start analyzing your data
                <svg
                  aria-hidden="true"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                >
                  <path d="M5 12h14m-7-7 7 7-7 7" />
                </svg>
              </a>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-8 dark:border-slate-700 dark:bg-slate-800">
            <ul className="grid gap-4 sm:grid-cols-2">
              {capabilities.map((capability, index) => (
                <li className="flex items-start gap-3" key={index}>
                  <svg
                    aria-hidden="true"
                    className="mt-0.5 size-5 shrink-0 text-indigo-600 dark:text-indigo-400"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                  <span className="text-sm text-slate-700 dark:text-slate-300">{capability}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
