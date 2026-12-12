import { Search } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Button } from '@/components/ui/Button'
import { InputField, SelectField } from '@/components/ui/FormFields'
import type { HospitalDiscoveryFilters } from '@/features/emergency/useHospitalDiscovery'

interface HospitalSearchFiltersProps {
  filters: HospitalDiscoveryFilters
  isSearching: boolean
  onApply: (next: Partial<HospitalDiscoveryFilters>) => void
}

export function HospitalSearchFilters({
  filters,
  isSearching,
  onApply,
}: HospitalSearchFiltersProps) {
  const [queryText, setQueryText] = useState(filters.query ?? '')

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    onApply({ query: queryText.trim() || undefined })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2.5 rounded-lg border border-slate-200 bg-slate-50 p-3">
      <div className="grid gap-2 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <InputField
            id="sos-panel-query"
            label="Filter by hospital or specialty"
            placeholder="e.g. Cardiology, Bhubaneswar..."
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
          />
        </div>
        <SelectField
          id="sos-panel-radius"
          label="Radius"
          value={String(filters.radiusKm)}
          onChange={(e) => onApply({ radiusKm: Number(e.target.value) })}
        >
          <option value="10">10 km</option>
          <option value="25">25 km</option>
          <option value="50">50 km</option>
          <option value="100">100 km</option>
        </SelectField>
        <div className="flex items-end">
          <Button type="submit" size="sm" className="w-full" disabled={isSearching}>
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            Search
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => onApply({ icuOnly: !filters.icuOnly })}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            filters.icuOnly
              ? 'border-teal-700 bg-teal-700 text-white'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
          }`}
        >
          ICU Beds Available
        </button>
        <button
          type="button"
          onClick={() => onApply({ emergencyOnly: !filters.emergencyOnly })}
          className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
            filters.emergencyOnly
              ? 'border-red-700 bg-red-700 text-white'
              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
          }`}
        >
          Emergency Facility
        </button>
      </div>
    </form>
  )
}
