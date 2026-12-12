import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Building2,
  FileText,
  FolderLock,
  ShieldCheck,
  Siren,
  Stethoscope,
  UserCircle,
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
    to: '/patient/emergency',
    title: 'Emergency Hospital & Beds',
    description: 'Find nearby emergency-ready hospitals and ICU/General bed counts.',
    icon: Siren,
    tone: 'text-red-700 bg-red-50',
  },
  {
    to: '/patient/hospitals',
    title: 'Browse Hospitals',
    description: 'Search synthetic Odisha hospitals by city, type, and bed category.',
    icon: Building2,
    tone: 'text-teal-700 bg-teal-50',
  },
  {
    to: '/patient/doctors',
    title: 'Find Doctors',
    description: 'Filter specialists by language, consultation mode, and availability.',
    icon: Stethoscope,
    tone: 'text-sky-700 bg-sky-50',
  },
  {
    to: '/patient/healthvault',
    title: 'HealthVault Drive',
    description: 'Upload medical documents, view doctor prescriptions, appointments, and timeline.',
    icon: FolderLock,
    tone: 'text-teal-700 bg-teal-50',
  },
  {
    to: '/patient/records',
    title: 'Medical Records',
    description: 'View and organize prescriptions, lab reports, and summaries.',
    icon: FileText,
    tone: 'text-indigo-700 bg-indigo-50',
  },
  {
    to: '/patient/consents',
    title: 'Consent Management',
    description: 'Grant time-bound record access or revoke active permissions.',
    icon: ShieldCheck,
    tone: 'text-emerald-700 bg-emerald-50',
  },
  {
    to: '/patient/profile',
    title: 'My Profile',
    description: 'Review your emergency contact, blood group, and city details.',
    icon: UserCircle,
    tone: 'text-slate-700 bg-slate-100',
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
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
            Welcome back, {user?.full_name}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Coordinate hospital discovery, specialist care, and consent-governed records.
          </p>
        </div>
        {summary.profile_complete ? (
          <Badge tone="emerald">Profile Complete</Badge>
        ) : (
          <Badge tone="amber">Profile Incomplete</Badge>
        )}
      </div>

      <SyntheticNotice />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Medical Records</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {summary.medical_record_count}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Active Consents</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {summary.active_consent_count}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Blood Group</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {profileQuery.data?.blood_group ?? summary.blood_group ?? '—'}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">City</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {profileQuery.data?.city ?? summary.city ?? '—'}
          </p>
        </Card>
      </div>

      <div>
        <h2 className="text-base font-semibold text-slate-900">Quick Actions</h2>
        <div className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {SHORTCUTS.map((item) => {
            const Icon = item.icon
            return (
              <Link key={item.to} to={item.to} className="group block">
                <Card className="h-full p-5 transition-colors group-hover:border-teal-300">
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`flex h-10 w-10 items-center justify-center rounded-lg ${item.tone}`}
                    >
                      <Icon className="h-5 w-5" aria-hidden="true" />
                    </div>
                    <ArrowRight
                      className="h-4 w-4 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-teal-700"
                      aria-hidden="true"
                    />
                  </div>
                  <h3 className="mt-4 text-sm font-semibold text-slate-900">{item.title}</h3>
                  <p className="mt-1 text-xs leading-5 text-slate-600">{item.description}</p>
                </Card>
              </Link>
            )
          })}
        </div>
      </div>
    </div>
  )
}
