import {
  ArrowRight,
  BedDouble,
  FileText,
  Lock,
  Siren,
  Stethoscope,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { getRoleHomePath } from '@/utils/format'
import { useAuth } from '@/features/authentication/AuthContext'

const HOME_SERVICES = [
  {
    id: 'beds',
    title: 'Find hospital beds',
    subtitle: 'Check availability and compare nearby care',
    icon: BedDouble,
    bg: 'bg-[#16734d] border-[#16734d] hover:border-[#0f5236]',
    toAuth: '/patient/care-finder',
    toGuest: '/login',
  },
  {
    id: 'doctors',
    title: 'Find a doctor',
    subtitle: 'Discover a suitable specialist',
    icon: Stethoscope,
    bg: 'bg-[#2459a6] border-[#2459a6] hover:border-[#1a417a]',
    toAuth: '/patient/doctors',
    toGuest: '/login',
  },
  {
    id: 'history',
    title: 'Health history',
    subtitle: 'Manage and share your records',
    icon: FileText,
    bg: 'bg-[#6750a4] border-[#6750a4] hover:border-[#4d3a7d]',
    toAuth: '/patient/profile?tab=healthvault',
    toGuest: '/login',
  },
] as const

export function LandingPage() {
  const { user, isAuthenticated } = useAuth()

  return (
    <div className="min-h-screen bg-[#f5f7fa] text-[#172534]">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-xl focus:bg-[#104f59] focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white"
      >
        Skip to main content
      </a>

      <header className="sticky top-0 z-30 border-b border-[#e3e8ee] bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-8">
          <Link to="/" className="vx-wordmark text-2xl text-[#172534]">
            Vaidya<span className="text-[#f4a83b]">X</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              to="/emergency"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#c91f42] px-3.5 py-2 text-xs font-bold text-white transition-transform duration-150 hover:bg-[#a91836] active:scale-[0.98]"
            >
              <Siren className="h-4 w-4" aria-hidden="true" />
              SOS
            </Link>
            {isAuthenticated && user ? (
              <Link
                to={getRoleHomePath(user.role)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#104f59] px-4 py-2 text-sm font-semibold text-white transition-transform duration-150 hover:bg-[#087f78] active:scale-[0.98]"
              >
                Dashboard
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="inline-flex min-h-11 items-center rounded-xl border border-[#e3e8ee] bg-white px-4 py-2 text-sm font-semibold text-[#172534] transition-colors hover:bg-[#f5f7fa]"
                >
                  Login
                </Link>
                <Link
                  to="/register"
                  className="hidden min-h-11 items-center rounded-xl bg-[#104f59] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#087f78] sm:inline-flex"
                >
                  Get started
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <div className="border-b border-[#e3e8ee] bg-[#f5f7fa] px-5 py-2 text-[10px] font-bold uppercase tracking-[0.65px] text-[#536273] sm:px-8">
        <div className="mx-auto max-w-6xl">
          Interactive Demo · All healthcare data is simulated
        </div>
      </div>

      <main
        id="main-content"
        className="vx-page-enter mx-auto max-w-6xl space-y-6 px-4 py-7 sm:px-8 sm:py-10"
      >
        <div>
          <p className="text-[11px] font-extrabold uppercase tracking-[1.5px] text-[#536273]">
            Your Health, Connected
          </p>

          <div className="mt-2.5 rounded-2xl border border-[#dceae7] bg-white px-5 py-6 sm:px-8 sm:py-7">
            <h1 className="text-center text-2xl font-bold tracking-tight text-[#172534] sm:text-3xl">
              The right care. <span className="text-[#087f78]">When you need it.</span>
            </h1>
          </div>
        </div>

        <section className="space-y-3.5">
          <h2 className="text-lg font-bold text-[#172534]">Explore services</h2>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
            {HOME_SERVICES.map((svc) => {
              const Icon = svc.icon
              const target =
                isAuthenticated && user
                  ? user.role === 'patient'
                    ? svc.toAuth
                    : getRoleHomePath(user.role)
                  : svc.toGuest

              return (
                <Link
                  key={svc.id}
                  to={target}
                  className={`group flex min-h-[168px] flex-col justify-between rounded-2xl border p-5 text-white transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] sm:p-6 ${svc.bg}`}
                >
                  <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 text-white">
                    <Icon className="h-6 w-6" aria-hidden="true" />
                  </div>

                  <div className="mt-4 flex items-end justify-between gap-3">
                    <div>
                      <strong className="block text-lg font-bold leading-tight sm:text-xl">
                        {svc.title}
                      </strong>
                      <small className="mt-1 block text-xs leading-snug text-white/90 sm:text-sm">
                        {svc.subtitle}
                      </small>
                    </div>
                    <ArrowRight
                      className="h-5 w-5 shrink-0 text-white transition-transform duration-150 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              )
            })}
          </div>
        </section>

        <div className="flex items-center gap-4 rounded-2xl border border-[#e3e8ee] bg-white p-5">
          <div className="grid h-13 w-13 shrink-0 place-items-center rounded-2xl bg-[#f3effb] text-[#6750a4]">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-base font-bold text-[#172534]">Your records. Your control.</h3>
            <p className="mt-0.5 text-sm text-[#536273]">Share only with explicit consent.</p>
          </div>
        </div>
      </main>

      <Link
        to="/emergency"
        aria-label="Open Emergency SOS coordination"
        className="fixed bottom-5 right-5 z-20 inline-flex min-h-12 items-center gap-1.5 rounded-full border-2 border-white bg-[#c91f42] px-4 py-2.5 text-xs font-bold text-white shadow-md transition-transform duration-150 hover:bg-[#a91836] active:scale-95"
      >
        <Siren className="h-4 w-4" aria-hidden="true" />
        <span>SOS</span>
      </Link>
    </div>
  )
}
