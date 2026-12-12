import { MapPin, RefreshCw } from 'lucide-react'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import type { UserLocationState } from '@/features/map/types/map.types'
import { formatDateTime } from '@/utils/format'

interface HospitalDiscoveryHeaderProps {
  totalCount: number
  searchRadiusKm: number
  location: UserLocationState
  lastUpdated: string | null
  isLoading: boolean
  onRefresh: () => void
  onRequestLocation: () => void
}

export function HospitalDiscoveryHeader({
  totalCount,
  searchRadiusKm,
  location,
  lastUpdated,
  isLoading,
  onRefresh,
  onRequestLocation,
}: HospitalDiscoveryHeaderProps) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-200 pb-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-semibold text-slate-900">
            Nearby Healthcare Facilities
          </h2>
          <Badge tone="neutral">Synthetic Demo</Badge>
          {totalCount > 0 ? (
            <Badge tone="blue">{totalCount} hospitals found</Badge>
          ) : null}
        </div>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1">
            <MapPin className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            {location.source === 'geolocation'
              ? `Within ${searchRadiusKm} km of your location`
              : `${location.city} · Within ${searchRadiusKm} km`}
          </span>
          {lastUpdated ? (
            <span>Updated: {formatDateTime(lastUpdated)}</span>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {location.source !== 'geolocation' ? (
          <Button type="button" size="sm" variant="outline" onClick={onRequestLocation}>
            <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
            Share GPS
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={onRefresh}
          disabled={isLoading}
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          Refresh
        </Button>
      </div>
    </div>
  )
}
