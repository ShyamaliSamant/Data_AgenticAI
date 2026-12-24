import { Link } from 'react-router-dom'

export function FooterSection() {
  return (
    <footer className="border-t border-slate-200 bg-slate-50 px-5 py-12 dark:border-slate-800 dark:bg-slate-950 sm:px-8">
      <div className="mx-auto max-w-7xl">
        <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {/* Brand */}
          <div>
            <div className="flex items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-indigo-600 text-white shadow-sm">
                <svg
                  aria-hidden="true"
                  className="size-5"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                  viewBox="0 0 24 24"
                >
                  <path d="M4 19V5m0 14h16M8 15v-3m4 3V8m4 7v-5m4 5V6" />
                </svg>
              </span>
              <span className="text-lg font-semibold tracking-tight text-slate-900 dark:text-white">
                Data Analyst AI
              </span>
            </div>
            <p className="mt-4 text-sm text-slate-600 dark:text-slate-400">
              AI-powered data analytics for everyone. No coding required.
            </p>
          </div>

          {/* Product */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Product</h3>
            <ul className="mt-4 space-y-3">
              <li>
                <Link
                  className="text-sm text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  to="/register"
                >
                  Get Started
                </Link>
              </li>
              <li>
                <Link
                  className="text-sm text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  to="/login"
                >
                  Login
                </Link>
              </li>
            </ul>
          </div>

          {/* Features */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Features</h3>
            <ul className="mt-4 space-y-3">
              <li>
                <span className="text-sm text-slate-600 dark:text-slate-400">Data Quality Analysis</span>
              </li>
              <li>
                <span className="text-sm text-slate-600 dark:text-slate-400">Statistical Analytics</span>
              </li>
              <li>
                <span className="text-sm text-slate-600 dark:text-slate-400">AI Chat Assistant</span>
              </li>
            </ul>
          </div>

          {/* Company */}
          <div>
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">Company</h3>
            <ul className="mt-4 space-y-3">
              <li>
                <Link
                  className="text-sm text-slate-600 transition-colors hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
                  to="/"
                >
                  Home
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 border-t border-slate-200 pt-8 dark:border-slate-800">
          <p className="text-center text-sm text-slate-600 dark:text-slate-400">
            Â© {new Date().getFullYear()} Data Analyst AI. All rights reserved.
          </p>
        </div>
      </div>
    </footer>
  )
}
