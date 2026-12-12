import { useQuery } from '@tanstack/react-query'
import { CalendarCheck2, CalendarClock, Languages, MapPin, Siren, Stethoscope } from 'lucide-react'
import { useState } from 'react'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PaginationControls,
} from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField, SelectField } from '@/components/ui/FormFields'
import { Modal } from '@/components/ui/Modal'
import { DoctorAppointmentSlots } from '@/features/emergency/components/DoctorAppointmentSlots'
import { extractApiErrorMessage } from '@/lib/api-client'
import { doctorService } from '@/services/doctor.service'
import { sosService, type SosDoctorMatch } from '@/services/sos.service'
import type { Doctor } from '@/types/api'

const ODISHA_CITIES = [
  'Bhubaneswar',
  'Cuttack',
  'Puri',
  'Rourkela',
  'Sambalpur',
  'Berhampur',
  'Balasore',
  'Angul',
  'Jajpur',
  'Jharsuguda',
]

function DoctorDetailModal({
  doctor,
  onClose,
  onSwitchToEmergency,
}: {
  doctor: Doctor | null
  onClose: () => void
  onSwitchToEmergency: () => void
}) {
  const slotsQuery = useQuery({
    queryKey: ['sos', 'doctor', 'slots', doctor?.id],
    queryFn: () => sosService.getDoctorSlots(doctor!.id),
    enabled: doctor !== null,
  })

  const asSosDoctor: SosDoctorMatch | null = doctor
    ? {
        id: doctor.id,
        doctor_code: doctor.doctor_code,
        full_name: doctor.full_name,
        specialization: doctor.specialization,
        qualifications: doctor.qualifications,
        experience_years: doctor.experience_years,
        hospital_id: doctor.hospital_id,
        hospital_name: doctor.hospital_name ?? `Hospital #${doctor.hospital_id}`,
        consultation_type: doctor.consultation_type,
        languages: doctor.languages,
        consultation_fee: doctor.consultation_fee,
        available_slots: slotsQuery.data ?? [],
      }
    : null

  return (
    <Modal
      open={doctor !== null}
      onClose={onClose}
      title={doctor?.full_name ?? 'Doctor Profile'}
      subtitle={doctor ? `${doctor.specialization} · ${doctor.doctor_code}` : undefined}
    >
      {doctor ? (
        <div className="space-y-5">
          <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 sm:grid-cols-2">
            <div className="space-y-1.5">
              <p>
                <span className="font-medium text-slate-900">Qualifications:</span>{' '}
                {doctor.qualifications}
              </p>
              <p>
                <span className="font-medium text-slate-900">Experience:</span>{' '}
                {doctor.experience_years} years
              </p>
              <p>
                <span className="font-medium text-slate-900">Languages:</span> {doctor.languages}
              </p>
            </div>
            <div className="space-y-1.5">
              <p>
                <span className="font-medium text-slate-900">Hospital:</span>{' '}
                {doctor.hospital_name ?? `Hospital #${doctor.hospital_id}`}
              </p>
              <p>
                <span className="font-medium text-slate-900">Consultation Mode:</span>{' '}
                {doctor.consultation_type}
              </p>
              <p>
                <span className="font-medium text-slate-900">Consultation Fee:</span> ₹
                {doctor.consultation_fee}
              </p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                <CalendarClock className="h-4 w-4 text-teal-700" aria-hidden="true" />
                Available Appointment Slots (Direct Booking)
              </h3>
              <Badge tone="emerald">Synthetic Demo Booking</Badge>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Select a slot below to confirm your appointment. Booked appointments appear
              immediately in My Bookings.
            </p>

            {slotsQuery.isLoading ? (
              <p className="mt-3 text-xs text-slate-500">Loading available slots...</p>
            ) : slotsQuery.isError ? (
              <p className="mt-3 text-xs text-red-600">
                {extractApiErrorMessage(slotsQuery.error)}
              </p>
            ) : asSosDoctor && (slotsQuery.data?.length ?? 0) > 0 ? (
              <div className="mt-3">
                <DoctorAppointmentSlots doctor={asSosDoctor} slots={slotsQuery.data} />
              </div>
            ) : (
              <div className="mt-3 space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                <p>
                  No open scheduled slots found for this doctor right now (or outside standard
                  hours). For urgent care, switch to Emergency Medicine doctors ready for
                  beyond-hours emergency triage.
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onClose()
                    onSwitchToEmergency()
                  }}
                >
                  <Siren className="h-3.5 w-3.5 text-red-700" aria-hidden="true" />
                  View Emergency Ready Doctors
                </Button>
              </div>
            )}
          </div>
        </div>
      ) : null}
    </Modal>
  )
}

export function DoctorsPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [specialization, setSpecialization] = useState('')
  const [city, setCity] = useState('')
  const [consultationMode, setConsultationMode] = useState('')
  const [language, setLanguage] = useState('')
  const [page, setPage] = useState(1)
  const [selectedDoctor, setSelectedDoctor] = useState<Doctor | null>(null)

  const specialtiesQuery = useQuery({
    queryKey: ['doctors', 'specialties'],
    queryFn: () => doctorService.getSpecialties(),
  })

  const doctorsQuery = useQuery({
    queryKey: ['doctors', 'search', searchTerm, specialization, city, consultationMode, language, page],
    queryFn: () =>
      doctorService.search({
        q: searchTerm || undefined,
        specialization: specialization || undefined,
        city: city || undefined,
        consultation_mode: consultationMode || undefined,
        language: language || undefined,
        page,
        page_size: 12,
      }),
  })

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Doctor Discovery &amp; Booking</h1>
          <p className="mt-1 text-sm text-slate-600">
            Find specialists or beyond-hours Emergency Ready doctors across Odisha hospitals and
            book available slots directly.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          variant={specialization === 'Emergency Medicine' ? 'danger' : 'outline'}
          onClick={() => {
            setSpecialization((prev) =>
              prev === 'Emergency Medicine' ? '' : 'Emergency Medicine',
            )
            setPage(1)
          }}
        >
          <Siren className="h-4 w-4" aria-hidden="true" />
          {specialization === 'Emergency Medicine'
            ? 'Showing Emergency Ready Doctors'
            : 'Emergency Ready Doctors (24/7)'}
        </Button>
      </div>

      <Card className="p-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <InputField
            id="doc-search"
            label="Search doctor or hospital"
            placeholder="Name, qualification..."
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value)
              setPage(1)
            }}
          />

          <SelectField
            id="doc-spec"
            label="Specialty"
            value={specialization}
            onChange={(e) => {
              setSpecialization(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All specialties</option>
            {specialtiesQuery.data?.map((s) => (
              <option key={s.specialization} value={s.specialization}>
                {s.specialization} ({s.doctor_count})
              </option>
            ))}
          </SelectField>

          <SelectField
            id="doc-city"
            label="City"
            value={city}
            onChange={(e) => {
              setCity(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All cities</option>
            {ODISHA_CITIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectField>

          <SelectField
            id="doc-mode"
            label="Consultation Mode"
            value={consultationMode}
            onChange={(e) => {
              setConsultationMode(e.target.value)
              setPage(1)
            }}
          >
            <option value="">Any mode</option>
            <option value="In-person">In-person</option>
            <option value="Teleconsultation">Teleconsultation</option>
          </SelectField>

          <SelectField
            id="doc-lang"
            label="Language"
            value={language}
            onChange={(e) => {
              setLanguage(e.target.value)
              setPage(1)
            }}
          >
            <option value="">Any language</option>
            <option value="Odia">Odia</option>
            <option value="Hindi">Hindi</option>
            <option value="English">English</option>
          </SelectField>
        </div>
      </Card>

      {doctorsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : doctorsQuery.isError ? (
        <ErrorState
          message={extractApiErrorMessage(doctorsQuery.error)}
          onRetry={() => void doctorsQuery.refetch()}
        />
      ) : doctorsQuery.data && doctorsQuery.data.data.length === 0 ? (
        <EmptyState
          title="No matching doctors"
          description="Try clearing your specialty or city filter to see more doctors."
        />
      ) : doctorsQuery.data ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {doctorsQuery.data.data.map((doc) => (
              <Card key={doc.id} className="flex flex-col justify-between p-5">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-sm font-semibold text-slate-900">{doc.full_name}</h2>
                      <p className="text-xs font-medium text-teal-700">{doc.specialization}</p>
                    </div>
                    <Badge tone="neutral">₹{doc.consultation_fee}</Badge>
                  </div>

                  <p className="text-xs text-slate-600">
                    {doc.qualifications} · {doc.experience_years} yrs exp
                  </p>

                  <p className="flex items-center gap-1.5 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate">
                      {doc.hospital_name ?? `Hospital #${doc.hospital_id}`}
                      {doc.hospital_city ? `, ${doc.hospital_city}` : ''}
                    </span>
                  </p>

                  <p className="flex items-center gap-1.5 text-xs text-slate-600">
                    <Languages className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{doc.languages}</span>
                  </p>

                  <div className="flex items-center gap-1.5">
                    <Stethoscope className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    <span className="text-xs text-slate-600">{doc.consultation_type}</span>
                  </div>
                </div>

                <div className="mt-4 flex gap-2 border-t border-slate-100 pt-3">
                  <Button
                    variant="primary"
                    size="sm"
                    className="flex-1"
                    onClick={() => setSelectedDoctor(doc)}
                  >
                    <CalendarCheck2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Book Appointment
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedDoctor(doc)}
                  >
                    Profile
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          <PaginationControls
            pagination={doctorsQuery.data.pagination}
            onPageChange={(next) => setPage(next)}
          />
        </div>
      ) : null}

      <DoctorDetailModal
        doctor={selectedDoctor}
        onClose={() => setSelectedDoctor(null)}
        onSwitchToEmergency={() => {
          setSpecialization('Emergency Medicine')
          setPage(1)
        }}
      />
    </div>
  )
}
