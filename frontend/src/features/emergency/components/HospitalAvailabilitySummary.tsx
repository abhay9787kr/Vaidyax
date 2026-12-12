import { Badge } from '@/components/ui/Badge'
import type { SosAvailabilityState, SosBedCategorySummary } from '@/services/sos.service'
import { formatDateTime } from '@/utils/format'

const AVAILABILITY_BADGE: Record<
  SosAvailabilityState,
  { label: string; tone: 'emerald' | 'amber' | 'red' | 'neutral' }
> = {
  available: { label: 'Available', tone: 'emerald' },
  limited: { label: 'Limited availability', tone: 'amber' },
  full: { label: 'Fully occupied', tone: 'red' },
  unknown: { label: 'Unknown / not updated', tone: 'neutral' },
}

export function AvailabilityBadge({ state }: { state: SosAvailabilityState }) {
  const cfg = AVAILABILITY_BADGE[state]
  return <Badge tone={cfg.tone}>{cfg.label}</Badge>
}

export function HospitalAvailabilitySummary({
  beds,
  availabilityState,
  lastUpdated,
}: {
  beds: SosBedCategorySummary[]
  availabilityState: SosAvailabilityState
  lastUpdated: string | null
}) {
  if (beds.length === 0) {
    return (
      <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs text-slate-600">
        Bed inventory data is not recorded for this facility (status: Unknown / not updated).
      </div>
    )
  }

  return (
    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-slate-800">
          Bed Inventory Breakdown (Synthetic Demo)
        </span>
        <AvailabilityBadge state={availabilityState} />
      </div>
      <div className="grid gap-2 sm:grid-cols-3">
        {beds.map((b) => (
          <div
            key={b.bed_category}
            className="rounded-md border border-slate-200 bg-white px-2.5 py-2 text-xs"
          >
            <p className="font-medium text-slate-900">{b.bed_category}</p>
            <p className="text-slate-700">
              <strong>{b.available_beds}</strong> / {b.total_beds} available
            </p>
            <p className="text-[11px] text-slate-500">
              Occ: {b.occupied_beds} · Res: {b.reserved_beds}
            </p>
          </div>
        ))}
      </div>
      {lastUpdated ? (
        <p className="text-[11px] text-slate-500">
          Last inventory update: {formatDateTime(lastUpdated)}
        </p>
      ) : null}
    </div>
  )
}
