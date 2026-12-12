import { Stethoscope } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import { DoctorAppointmentSlots } from '@/features/emergency/components/DoctorAppointmentSlots'
import type { DoctorSlot, SosDoctorMatch } from '@/services/sos.service'

export function DoctorResultCard({
  doctor,
  overrideSlots,
}: {
  doctor: SosDoctorMatch
  overrideSlots?: DoctorSlot[]
}) {
  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
            <Stethoscope className="h-4 w-4 text-teal-700" aria-hidden="true" />
            {doctor.full_name}
          </p>
          <p className="text-xs text-slate-600">
            {doctor.specialization} · {doctor.qualifications} · {doctor.experience_years} yrs
          </p>
          <p className="text-xs text-slate-500">
            {doctor.hospital_name} · Fee: ₹{doctor.consultation_fee} ({doctor.consultation_type})
          </p>
        </div>
        <Badge tone="neutral">{doctor.languages}</Badge>
      </div>

      <DoctorAppointmentSlots doctor={doctor} slots={overrideSlots} />
    </div>
  )
}
