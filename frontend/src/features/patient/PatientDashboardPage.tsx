import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  BedDouble,
  CalendarCheck2,
  FileText,
  Lock,
  Stethoscope,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import {
  ErrorState,
  LoadingSkeleton,
  SyntheticNotice,
} from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { useAuth } from '@/features/authentication/AuthContext'
import { extractApiErrorMessage } from '@/lib/api-client'
import { dashboardService } from '@/services/dashboard.service'
import { patientService } from '@/services/patient.service'
import type { PatientDashboardSummary } from '@/types/api'

const SHORTCUTS = [
  {
    to: '/patient/care-finder',
    title: 'Find hospital beds',
    description: 'Check availability and compare nearby care',
    icon: BedDouble,
    bg: 'bg-[#16734d] border-[#16734d] hover:border-[#0f5236]',
  },
  {
    to: '/patient/doctors',
    title: 'Find a doctor',
    description: 'Discover a suitable specialist',
    icon: Stethoscope,
    bg: 'bg-[#2459a6] border-[#2459a6] hover:border-[#1a417a]',
  },
  {
    to: '/patient/profile?tab=healthvault',
    title: 'Health history',
    description: 'Manage and share your records',
    icon: FileText,
    bg: 'bg-[#6750a4] border-[#6750a4] hover:border-[#4d3a7d]',
  },
]

export function PatientDashboardPage() {
  const { user } = useAuth()

  const summaryQuery = useQuery({
    queryKey: ['dashboard', 'summary', user?.id],
    queryFn: () => dashboardService.getSummary(),
  })

  const profileQuery = useQuery({
    queryKey: ['patient', 'me', user?.id],
    queryFn: () => patientService.getMe(),
    retry: false,
  })

  if (summaryQuery.isLoading) {
    return <LoadingSkeleton rows={4} />
  }

  if (summaryQuery.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(summaryQuery.error)}
        onRetry={() => void summaryQuery.refetch()}
      />
    )
  }

  const summary = summaryQuery.data as PatientDashboardSummary

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border border-[#e3e8ee] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#087f78]">
              Your Health, Connected
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight text-[#172534] sm:text-3xl">
              The right care. <span className="text-[#087f78]">When you need it.</span>
            </h1>
            <p className="mt-1 text-sm text-[#536273]">
              Welcome back, {user?.full_name}. Coordinate hospital discovery, specialist care, and
              consent-governed records.
            </p>
          </div>
          {summary.profile_complete ? (
            <Badge tone="emerald">Profile Complete</Badge>
          ) : (
            <Badge tone="amber">Profile Incomplete</Badge>
          )}
        </div>
      </div>

      <SyntheticNotice />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-[#536273]">Medical Records</p>
          <p className="mt-2 text-2xl font-bold text-[#172534]">
            {summary.medical_record_count}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[#536273]">Active Consents</p>
          <p className="mt-2 text-2xl font-bold text-[#172534]">
            {summary.active_consent_count}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[#536273]">Blood Group</p>
          <p className="mt-2 text-2xl font-bold text-[#172534]">
            {profileQuery.data?.blood_group ?? summary.blood_group ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-[#536273]">City</p>
          <p className="mt-2 text-2xl font-bold text-[#172534]">
            {profileQuery.data?.city ?? summary.city ?? '—'}
          </p>
        </Card>
      </div>

      <div>
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-[#172534]">Explore Services</h2>
          <Link
            to="/patient/profile?tab=bookings"
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#087f78] hover:text-[#104f59]"
          >
            <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
            View My Bookings
          </Link>
        </div>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3 lg:gap-5">
          {SHORTCUTS.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`group flex min-h-[164px] flex-col justify-between rounded-2xl border p-5 text-white transition-transform duration-150 hover:-translate-y-0.5 active:scale-[0.98] sm:p-6 ${item.bg}`}
              >
                <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/15 text-white">
                  <Icon className="h-6 w-6" aria-hidden="true" />
                </div>
                <div className="mt-4 flex items-end justify-between gap-3">
                  <div>
                    <h3 className="text-lg font-bold leading-tight sm:text-xl">{item.title}</h3>
                    <p className="mt-1 text-xs leading-snug text-white/90 sm:text-sm">
                      {item.description}
                    </p>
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

        <Link
          to="/patient/profile?tab=consents"
          className="mt-5 flex items-center gap-4 rounded-2xl border border-[#e3e8ee] bg-white p-5 transition-colors hover:border-[#087f78]"
        >
          <div className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-[#f3effb] text-[#6750a4]">
            <Lock className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-[#172534]">Your records. Your control.</h3>
            <p className="mt-0.5 text-xs text-[#536273]">Share only with explicit consent.</p>
          </div>
        </Link>
      </div>
    </div>
  )
}
