import { Building2, MapPin, Phone, Stethoscope } from 'lucide-react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import type { AssistantAction, AssistantResultItem, SafeActionType } from '@/types/api'

const SAFE_ACTION_PATHS: Record<SafeActionType, string> = {
  OPEN_HOSPITAL: '/patient/hospitals',
  OPEN_HOSPITALS: '/patient/hospitals',
  OPEN_DOCTOR: '/patient/doctors',
  OPEN_DOCTORS: '/patient/doctors',
  OPEN_EMERGENCY_DISCOVERY: '/patient/emergency',
  OPEN_MEDICAL_RECORDS: '/patient/records',
  OPEN_CONSENTS: '/patient/consents',
}

export function isValidSafeAction(action: AssistantAction): boolean {
  return action.type in SAFE_ACTION_PATHS && typeof action.label === 'string' && action.label.length > 0
}

export function AssistantActionChip({ action }: { action: AssistantAction }) {
  if (!isValidSafeAction(action)) return null
  const to = SAFE_ACTION_PATHS[action.type]
  return (
    <Link
      to={to}
      className="inline-flex min-h-8 items-center rounded-lg border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-medium text-teal-800 hover:bg-teal-100"
    >
      {action.label}
    </Link>
  )
}

export function AssistantResultCard({ item }: { item: AssistantResultItem }) {
  if (item.result_type === 'hospital') {
    return (
      <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="flex items-start gap-2">
            <Building2 className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
            <div>
              <p className="font-semibold text-slate-900">{item.hospital_name}</p>
              <p className="text-[11px] text-slate-500">
                {item.hospital_type} · {item.locality}, {item.city}
              </p>
            </div>
          </div>
          {item.distance_km !== null && item.distance_km !== undefined ? (
            <Badge tone="blue">{item.distance_km.toFixed(1)} km straight-line</Badge>
          ) : null}
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          <Badge tone={item.emergency_available ? 'emerald' : 'neutral'}>
            {item.emergency_available ? 'Emergency Ready' : 'Standard Care'}
          </Badge>
          {item.bed_summary ? <Badge tone="amber">{item.bed_summary} (simulated)</Badge> : null}
        </div>

        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {item.address}
          </span>
          <span className="inline-flex items-center gap-1">
            <Phone className="h-3 w-3" aria-hidden="true" />
            {item.phone}
          </span>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <Stethoscope className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
          <div>
            <p className="font-semibold text-slate-900">{item.full_name}</p>
            <p className="text-[11px] font-medium text-teal-700">
              {item.specialization} · {item.qualifications}
            </p>
          </div>
        </div>
        <Badge tone="neutral">₹{item.consultation_fee}</Badge>
      </div>
      <div className="mt-2 space-y-0.5 text-[11px] text-slate-500">
        <p>
          {item.hospital_name ?? `Hospital #${item.hospital_id}`}
          {item.hospital_city ? `, ${item.hospital_city}` : ''}
        </p>
        <p>
          {item.experience_years} yrs exp · {item.consultation_type} · {item.languages}
        </p>
      </div>
    </div>
  )
}
