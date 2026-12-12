import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  CalendarCheck2,
  FileText,
  FolderLock,
  ShieldCheck,
  UserCircle,
} from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'

import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/StateFeedback'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { InputField, SelectField } from '@/components/ui/FormFields'
import { HealthVaultPage } from '@/features/healthvault/HealthVaultPage'
import { ConsentsPage } from '@/features/patient/ConsentsPage'
import { MedicalRecordsPage } from '@/features/medical-records/MedicalRecordsPage'
import { PatientBookingsPage } from '@/features/patient/PatientBookingsPage'
import { extractApiErrorMessage } from '@/lib/api-client'
import { patientService, type PatientUpdatePayload } from '@/services/patient.service'
import { formatDate } from '@/utils/format'

const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'] as const
type ProfileTab = 'profile' | 'bookings' | 'healthvault' | 'records' | 'consents'

const PROFILE_TABS: Array<{ id: ProfileTab; label: string; icon: typeof UserCircle }> = [
  { id: 'profile', label: 'Profile Details', icon: UserCircle },
  { id: 'bookings', label: 'My Bookings', icon: CalendarCheck2 },
  { id: 'healthvault', label: 'HealthVault', icon: FolderLock },
  { id: 'records', label: 'Medical Records', icon: FileText },
  { id: 'consents', label: 'Consents', icon: ShieldCheck },
]

export function PatientProfilePage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const rawTab = searchParams.get('tab') as ProfileTab | null
  const activeTab: ProfileTab =
    rawTab && PROFILE_TABS.some((t) => t.id === rawTab) ? rawTab : 'profile'

  const queryClient = useQueryClient()
  const profileQuery = useQuery({
    queryKey: ['patient', 'me'],
    queryFn: () => patientService.getMe(),
    retry: false,
  })

  const [city, setCity] = useState('')
  const [stateName, setStateName] = useState('')
  const [emergencyContact, setEmergencyContact] = useState('')
  const [bloodGroup, setBloodGroup] = useState<(typeof BLOOD_GROUPS)[number]>('O+')
  const [statusMsg, setStatusMsg] = useState<string | null>(null)

  useEffect(() => {
    if (profileQuery.data) {
      setCity(profileQuery.data.city)
      setStateName(profileQuery.data.state)
      setEmergencyContact(profileQuery.data.emergency_contact)
      setBloodGroup(profileQuery.data.blood_group as (typeof BLOOD_GROUPS)[number])
    }
  }, [profileQuery.data])

  const updateMutation = useMutation({
    mutationFn: (payload: PatientUpdatePayload) => patientService.updateMe(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['patient', 'me'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      setStatusMsg('Profile updated successfully.')
    },
    onError: (err) => setStatusMsg(extractApiErrorMessage(err)),
  })

  const profile = profileQuery.data

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setStatusMsg(null)
    updateMutation.mutate({
      city,
      state: stateName,
      emergency_contact: emergencyContact,
      blood_group: bloodGroup,
    })
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">My Profile &amp; Health Hub</h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage your demographic details, bed &amp; doctor bookings, HealthVault, medical records,
          and consent permissions in one place.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Patient Profile Hub Sections"
        className="flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1.5"
      >
        {PROFILE_TABS.map((tab) => {
          const Icon = tab.icon
          const selected = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setSearchParams(tab.id === 'profile' ? {} : { tab: tab.id })}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                selected
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Icon className="h-4 w-4 text-teal-700" aria-hidden="true" />
              {tab.label}
            </button>
          )
        })}
      </div>

      {activeTab === 'bookings' ? <PatientBookingsPage /> : null}
      {activeTab === 'healthvault' ? <HealthVaultPage /> : null}
      {activeTab === 'records' ? <MedicalRecordsPage /> : null}
      {activeTab === 'consents' ? <ConsentsPage /> : null}

      {activeTab === 'profile' ? (
        profileQuery.isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : profileQuery.isError ? (
          extractApiErrorMessage(profileQuery.error).toLowerCase().includes('not found') ? (
            <EmptyState
              title="No patient profile provisioned yet"
              description="Newly registered accounts do not have a pre-seeded demographic profile in this demo. Log in with demo patient.1@demo.vaidyax.in to explore full profile data."
            />
          ) : (
            <ErrorState
              message={extractApiErrorMessage(profileQuery.error)}
              onRetry={() => void profileQuery.refetch()}
            />
          )
        ) : profile ? (
          <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader title="Identity & Demographics" subtitle="Read-only demo account fields" />
          <dl className="divide-y divide-slate-100 px-5 text-sm">
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Full Name</dt>
              <dd className="font-medium text-slate-900">{profile.full_name}</dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Email</dt>
              <dd className="font-medium text-slate-900">{profile.email}</dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Date of Birth</dt>
              <dd className="font-medium text-slate-900">{formatDate(profile.date_of_birth)}</dd>
            </div>
            <div className="flex justify-between py-3">
              <dt className="text-slate-500">Gender</dt>
              <dd className="font-medium text-slate-900">{profile.gender}</dd>
            </div>
          </dl>
        </Card>

        <Card>
          <CardHeader title="Editable Contact Details" subtitle="Saved to the backend database" />
          <form onSubmit={handleSubmit} className="space-y-4 p-5">
            {statusMsg ? (
              <p className="rounded-lg border border-teal-200 bg-teal-50 px-3 py-2 text-xs text-teal-800">
                {statusMsg}
              </p>
            ) : null}

            <SelectField
              id="profile-blood"
              label="Blood Group"
              value={bloodGroup}
              onChange={(e) => setBloodGroup(e.target.value as (typeof BLOOD_GROUPS)[number])}
            >
              {BLOOD_GROUPS.map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </SelectField>

            <InputField
              id="profile-emergency"
              label="Emergency Contact"
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
            />
            <InputField
              id="profile-city"
              label="City"
              value={city}
              onChange={(e) => setCity(e.target.value)}
            />
            <InputField
              id="profile-state"
              label="State"
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
            />

            <Button type="submit" isLoading={updateMutation.isPending}>
              Save Changes
            </Button>
          </form>
        </Card>
      </div>
        ) : null
      ) : null}
    </div>
  )
}
