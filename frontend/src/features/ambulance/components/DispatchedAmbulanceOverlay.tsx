import { Ambulance, Navigation, Phone, User } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import type { IncidentTracking } from '@/services/ambulance.service'

interface DispatchedAmbulanceOverlayProps {
  tracking: IncidentTracking | null | undefined
  placement?: 'overlay' | 'below'
}

export function DispatchedAmbulanceOverlay({
  tracking,
  placement = 'below',
}: DispatchedAmbulanceOverlayProps) {
  if (!tracking?.mission || !tracking.ambulance) return null

  const { incident, mission, ambulance } = tracking
  const driver = ambulance.driver

  const containerClass =
    placement === 'overlay'
      ? 'pointer-events-auto absolute right-2.5 top-2.5 z-[1000] w-64 rounded-xl border border-teal-200 bg-white/95 p-3 text-xs shadow-lg backdrop-blur-sm sm:w-72'
      : 'w-full rounded-xl border border-teal-200 bg-teal-50/40 p-3 text-xs shadow-sm'

  return (
    <aside
      aria-label="Dispatched Ambulance & Driver Details"
      className={containerClass}
    >
      <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
        <div className="flex items-center gap-1.5">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-teal-700 text-white">
            <Ambulance className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div>
            <p className="font-bold text-slate-900">
              {ambulance.vehicle_code} · {ambulance.ambulance_type}
            </p>
            <p className="text-[10px] text-slate-500">{ambulance.operator_name}</p>
          </div>
        </div>
        <Badge tone="blue">{incident.incident_status}</Badge>
      </div>

      <div className="mt-2 space-y-1.5 text-[11px] text-slate-700">
        {driver ? (
          <div className="flex items-center justify-between gap-2 rounded-md bg-slate-50 px-2 py-1.5">
            <span className="flex items-center gap-1.5 font-medium text-slate-900">
              <User className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
              {driver.full_name}
            </span>
            {driver.phone ? (
              <a
                href={`tel:${driver.phone}`}
                className="inline-flex items-center gap-1 font-semibold text-teal-800 hover:underline"
              >
                <Phone className="h-3 w-3" aria-hidden="true" />
                {driver.phone}
              </a>
            ) : null}
          </div>
        ) : null}

        {mission.destination_hospital_name ? (
          <p>
            <span className="text-slate-500">Hospital:</span>{' '}
            <strong className="text-slate-900">{mission.destination_hospital_name}</strong>
          </p>
        ) : null}

        {mission.estimated_duration_min !== null && mission.estimated_duration_min !== undefined ? (
          <p className="flex items-center gap-1 text-teal-900">
            <Navigation className="h-3 w-3 shrink-0 text-teal-700" aria-hidden="true" />
            <span>
              Est. Arrival: <strong>~{mission.estimated_duration_min} min</strong> (
              {mission.estimated_distance_km} km)
            </span>
          </p>
        ) : null}

        {mission.dispatch_score !== null && mission.dispatch_score !== undefined ? (
          <p className="text-[10px] text-slate-600">
            CareGrid ML Score: <strong>{mission.dispatch_score.toFixed(1)}/100</strong>
          </p>
        ) : null}

        {typeof ambulance.current_latitude === 'number' &&
        typeof ambulance.current_longitude === 'number' ? (
          <p className="font-mono text-[10px] text-slate-500">
            Live GPS: {ambulance.current_latitude.toFixed(4)},{' '}
            {ambulance.current_longitude.toFixed(4)}
          </p>
        ) : null}
      </div>
    </aside>
  )
}
