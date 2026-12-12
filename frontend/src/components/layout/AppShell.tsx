import { Activity, ShieldCheck } from 'lucide-react'
import type { PropsWithChildren } from 'react'
import { Link } from 'react-router-dom'

export function AppShell({ children }: PropsWithChildren) {
  return (
    <div className="flex min-h-screen flex-col bg-[#f5f7fa] text-[#172534]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#104f59] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="border-b border-[#e3e8ee] bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#104f59] text-white">
              <Activity className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="vx-wordmark text-lg text-[#172534]">
                Vaidya<span className="text-[#f4a83b]">X</span>
              </span>
              <span className="ml-2 hidden text-xs font-medium text-[#536273] sm:inline">
                The Health Bridge
              </span>
            </div>
          </Link>
          <div className="flex items-center gap-1.5 rounded-full border border-[#f4dfb8] bg-[#fff6e5] px-3 py-1 text-xs font-medium text-[#945800]">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Interactive Demo · Synthetic Data</span>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8"
      >
        {children}
      </main>

      <footer className="border-t border-[#e3e8ee] bg-white py-4 text-center text-xs text-[#536273]">
        VaidyaX — Swasthya Setu · Innovate Odisha Hackathon Prototype
      </footer>
    </div>
  )
}
