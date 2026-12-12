import { useQuery } from '@tanstack/react-query'
import { Building2, CalendarClock, Stethoscope } from 'lucide-react'
import { Link } from 'react-router-dom'

import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Card, CardHeader } from '@/components/ui/Card'
import { extractApiErrorMessage } from '@/lib/api-client'
import { dashboardService } from '@/services/dashboard.service'
import { doctorService } from '@/services/doctor.service'
import type { DoctorDashboardSummary } from '@/types/api'

function useDoctorDashboard() {
  return useQuery({
    queryKey: ['dashboard', 'summary', 'doctor'],
    queryFn: () => dashboardService.getSummary() as Promise<DoctorDashboardSummary>,
  })
}

export function DoctorDashboardPage() {
  const query = useDoctorDashboard()

  if (query.isLoading) return <LoadingSkeleton rows={4} />
  if (query.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    )
  }

  const data = query.data!
  if (!data.doctor_profile) {
    return (
      <EmptyState
        title="Doctor profile not linked"
        description="No doctor profile was found for this account."
      />
    )
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">
          {data.doctor_profile.full_name}
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          {data.doctor_profile.specialization} · {data.doctor_profile.qualifications}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Scheduled Slots</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {data.availability_summary?.total_slots ?? 0}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Available Slots</p>
          <p className="mt-2 text-2xl font-semibold text-teal-700">
            {data.availability_summary?.available_slots ?? 0}
          </p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Experience</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">
            {data.doctor_profile.experience_years} yrs
          </p>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="p-5">
          <div className="flex items-center gap-2 text-teal-700">
            <Building2 className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Affiliated Hospital</h2>
          </div>
          {data.hospital ? (
            <div className="mt-3 space-y-1 text-sm text-slate-600">
              <p className="font-medium text-slate-900">{data.hospital.hospital_name}</p>
              <p>
                {data.hospital.locality}, {data.hospital.city}, {data.hospital.district}
              </p>
              <p>Phone: {data.hospital.phone}</p>
            </div>
          ) : (
            <p className="mt-2 text-xs text-slate-500">No hospital linked.</p>
          )}
        </Card>

        <Card className="p-5">
          <div className="flex items-center gap-2 text-teal-700">
            <CalendarClock className="h-5 w-5" aria-hidden="true" />
            <h2 className="text-base font-semibold text-slate-900">Schedule &amp; Profile</h2>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Review your scheduled availability windows and consultation details.
          </p>
          <div className="mt-4 flex flex-wrap gap-3">
            <Link
              to="/doctor/availability"
              className="inline-flex min-h-9 items-center rounded-lg bg-teal-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
            >
              View Availability
            </Link>
            <Link
              to="/doctor/profile"
              className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              View Profile
            </Link>
          </div>
        </Card>
      </div>
    </div>
  )
}

export function DoctorProfilePage() {
  const query = useDoctorDashboard()

  if (query.isLoading) return <LoadingSkeleton rows={3} />
  if (query.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    )
  }

  const doc = query.data?.doctor_profile
  if (!doc) {
    return (
      <EmptyState
        title="Doctor profile not found"
        description="No doctor profile is linked to this account."
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Doctor Profile</h1>
          <p className="mt-1 text-sm text-slate-600">
            Read-only view (doctor profile editing endpoint is not implemented in Phase 2).
          </p>
        </div>
        <Badge tone="neutral">Read-Only</Badge>
      </div>

      <Card>
        <CardHeader title={doc.full_name} subtitle={`${doc.doctor_code} · ${doc.specialization}`} />
        <dl className="divide-y divide-slate-100 px-5 text-sm">
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Qualifications</dt>
            <dd className="font-medium text-slate-900">{doc.qualifications}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Experience</dt>
            <dd className="font-medium text-slate-900">{doc.experience_years} years</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Consultation Type</dt>
            <dd className="font-medium text-slate-900">{doc.consultation_type}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Languages</dt>
            <dd className="font-medium text-slate-900">{doc.languages}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Consultation Fee</dt>
            <dd className="font-medium text-slate-900">₹{doc.consultation_fee}</dd>
          </div>
        </dl>
      </Card>
    </div>
  )
}

export function DoctorAvailabilityPage() {
  const dashQuery = useDoctorDashboard()
  const doctorId = dashQuery.data?.doctor_profile?.id

  const availQuery = useQuery({
    queryKey: ['doctor', 'availability', doctorId],
    queryFn: () => doctorService.getAvailability(doctorId!),
    enabled: Boolean(doctorId),
  })

  if (dashQuery.isLoading || availQuery.isLoading) return <LoadingSkeleton rows={3} />
  if (dashQuery.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(dashQuery.error)}
        onRetry={() => void dashQuery.refetch()}
      />
    )
  }
  if (availQuery.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(availQuery.error)}
        onRetry={() => void availQuery.refetch()}
      />
    )
  }

  const slots = availQuery.data ?? []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Availability Schedule</h1>
          <p className="mt-1 text-sm text-slate-600">
            Read-only schedule from the backend (slot mutation endpoints are not yet exposed).
          </p>
        </div>
        <Badge tone="neutral">
          <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
          {slots.length} Slots
        </Badge>
      </div>

      {slots.length === 0 ? (
        <EmptyState
          title="No availability slots"
          description="No availability windows are currently recorded for your profile."
        />
      ) : (
        <Card className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Date</th>
                <th className="px-4 py-3 font-medium">Time Window</th>
                <th className="px-4 py-3 font-medium">Mode</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {slots.map((slot) => (
                <tr key={slot.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{slot.availability_date}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {slot.start_time.slice(0, 5)} – {slot.end_time.slice(0, 5)}
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone="blue">{slot.consultation_mode}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <Badge tone={slot.availability_status === 'Available' ? 'emerald' : 'amber'}>
                      {slot.availability_status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}
    </div>
  )
}
