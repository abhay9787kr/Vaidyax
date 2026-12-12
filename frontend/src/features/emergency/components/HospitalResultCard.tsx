import {
  Building2,
  ChevronDown,
  ChevronUp,
  MapPin,
  Navigation,
  Phone,
  Stethoscope,
} from 'lucide-react'
import { Link } from 'react-router-dom'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import {
  AvailabilityBadge,
  HospitalAvailabilitySummary,
} from '@/features/emergency/components/HospitalAvailabilitySummary'
import { formatDistanceKm } from '@/features/map/utils/map.utils'
import type { SosHospitalCard } from '@/services/sos.service'
import { formatDateTime } from '@/utils/format'

interface HospitalResultCardProps {
  hospital: SosHospitalCard
  isSelected: boolean
  onSelect: (hospitalId: number) => void
  onRequestRoute: (hospital: SosHospitalCard) => void
  onFindDoctors: (hospitalId: number) => void
}

export function HospitalResultCard({
  hospital,
  isSelected,
  onSelect,
  onRequestRoute,
  onFindDoctors,
}: HospitalResultCardProps) {
  return (
    <div
      className={`space-y-3 rounded-xl border p-3.5 transition-colors ${
        isSelected
          ? 'border-teal-600 bg-teal-50/40 shadow-sm'
          : 'border-slate-200 bg-white hover:border-slate-300'
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Building2 className="h-4 w-4 text-teal-700" aria-hidden="true" />
              {hospital.hospital_name}
            </h3>
            {hospital.emergency_available ? (
              <Badge tone="red">Emergency</Badge>
            ) : null}
            <AvailabilityBadge state={hospital.availability_state} />
          </div>
          <p className="mt-0.5 flex items-center gap-1 text-xs text-slate-600">
            <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
            {hospital.address}, {hospital.city} ({hospital.district})
          </p>
        </div>

        <div className="text-right text-xs">
          {hospital.distance_km !== null ? (
            <p className="font-semibold text-slate-900">
              {formatDistanceKm(hospital.distance_km)}
              {hospital.estimated_travel_minutes !== null
                ? ` · ~${hospital.estimated_travel_minutes} min est.`
                : ''}
            </p>
          ) : null}
          {hospital.suitability_score !== null ? (
            <p className="text-[11px] text-teal-800">
              Decision-support score: {Math.round(hospital.suitability_score)}
            </p>
          ) : null}
        </div>
      </div>

      <div className="grid gap-2 text-xs text-slate-700 sm:grid-cols-3">
        <div className="rounded-md bg-slate-50 px-2.5 py-1.5">
          <span className="text-slate-500">ICU Beds: </span>
          <strong>
            {hospital.icu_available_beds !== null
              ? hospital.icu_available_beds
              : 'Unknown'}
          </strong>
        </div>
        <div className="rounded-md bg-slate-50 px-2.5 py-1.5">
          <span className="text-slate-500">General Beds: </span>
          <strong>
            {hospital.general_available_beds !== null
              ? hospital.general_available_beds
              : 'Unknown'}
          </strong>
        </div>
        <div className="rounded-md bg-slate-50 px-2.5 py-1.5">
          <span className="text-slate-500">Status: </span>
          <strong>{hospital.operating_status}</strong>
        </div>
      </div>

      {hospital.available_specialties.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {hospital.available_specialties.slice(0, 5).map((spec) => (
            <Badge key={spec} tone="neutral">
              {spec}
            </Badge>
          ))}
        </div>
      ) : null}

      <p className="text-[11px] text-slate-500">
        {hospital.ranking_explanation}
        {hospital.last_inventory_updated
          ? ` · Updated ${formatDateTime(hospital.last_inventory_updated)}`
          : ''}
      </p>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          variant={isSelected ? 'primary' : 'outline'}
          onClick={() => onSelect(hospital.hospital_id)}
        >
          {isSelected ? (
            <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
          )}
          {isSelected ? 'Selected' : 'View Details'}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onRequestRoute(hospital)}
        >
          <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
          Show Route
        </Button>
        <Link
          to={`/patient/care-finder?tab=navigation&hospitalId=${hospital.hospital_id}`}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Navigate
        </Link>
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => onFindDoctors(hospital.hospital_id)}
        >
          <Stethoscope className="h-3.5 w-3.5" aria-hidden="true" />
          Find Doctors
        </Button>
      </div>

      {isSelected ? (
        <div className="space-y-2.5 border-t border-teal-200 pt-3">
          {hospital.phone ? (
            <p className="flex items-center gap-1.5 text-xs text-slate-700">
              <Phone className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              Contact: <strong>{hospital.phone}</strong>
            </p>
          ) : null}
          <HospitalAvailabilitySummary
            beds={hospital.beds}
            availabilityState={hospital.availability_state}
            lastUpdated={hospital.last_inventory_updated}
          />
        </div>
      ) : null}
    </div>
  )
}
