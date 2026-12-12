import { Building2, Search } from 'lucide-react'

import { Button } from '@/components/ui/Button'

export function HospitalPanelEmptyState({
  isIdle,
  onSearchNearby,
}: {
  isIdle: boolean
  onSearchNearby: () => void
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-8 text-center">
      <Building2 className="h-8 w-8 text-slate-400" aria-hidden="true" />
      <h3 className="mt-2 text-sm font-semibold text-slate-900">
        {isIdle
          ? 'Ask VaidyaX or Search Nearby Hospitals'
          : 'No Matching Hospitals Found'}
      </h3>
      <p className="mt-1 max-w-md text-xs text-slate-600">
        {isIdle
          ? 'Speak to the VaidyaX Live Assistant on the left (e.g. "Find nearest hospitals" or "Which hospital has ICU beds?") or load nearby Odisha facilities now.'
          : 'Try expanding your search radius or clearing the ICU/specialty filters.'}
      </p>
      <Button type="button" size="sm" className="mt-3" onClick={onSearchNearby}>
        <Search className="h-3.5 w-3.5" aria-hidden="true" />
        Find Nearby Hospitals
      </Button>
    </div>
  )
}
