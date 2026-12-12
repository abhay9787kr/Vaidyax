import { useQuery } from '@tanstack/react-query'
import { Ambulance, MapPin, Phone, Search } from 'lucide-react'
import { useState } from 'react'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PaginationControls,
  SyntheticNotice,
} from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField, SelectField } from '@/components/ui/FormFields'
import { AmbulanceQuickDispatchCard } from '@/features/ambulance/components/AmbulanceQuickDispatchCard'
import { HospitalDetailModal } from '@/features/hospitals/HospitalDetailModal'
import { useUserLocation } from '@/features/map/hooks/useUserLocation'
import { extractApiErrorMessage } from '@/lib/api-client'
import { hospitalService } from '@/services/hospital.service'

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

export function HospitalsPage() {
  const [searchTerm, setSearchTerm] = useState('')
  const [city, setCity] = useState('')
  const [hospitalType, setHospitalType] = useState('')
  const [bedCategory, setBedCategory] = useState('')
  const [emergencyOnly, setEmergencyOnly] = useState(false)
  const [page, setPage] = useState(1)
  const [selectedHospitalId, setSelectedHospitalId] = useState<number | null>(null)
  const [dispatchHospital, setDispatchHospital] = useState<{ id: number; name: string } | null>(null)
  const { location } = useUserLocation('Bhubaneswar')

  const hospitalsQuery = useQuery({
    queryKey: ['hospitals', 'search', searchTerm, city, hospitalType, bedCategory, emergencyOnly, page],
    queryFn: () =>
      hospitalService.search({
        q: searchTerm || undefined,
        city: city || undefined,
        hospital_type: hospitalType || undefined,
        bed_category: bedCategory || undefined,
        min_available_beds: bedCategory ? 1 : undefined,
        emergency_available: emergencyOnly ? true : undefined,
        page,
        page_size: 12,
      }),
  })

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Hospital Directory</h1>
        <p className="mt-1 text-sm text-slate-600">
          Search synthetic Odisha hospitals by name, locality, type, and bed availability.
        </p>
      </div>

      <SyntheticNotice />

      <AmbulanceQuickDispatchCard
        location={location}
        title="Hospital Panel — CareGrid Ambulance Dispatch & Moving Fleet"
        targetHospitalId={dispatchHospital?.id ?? null}
        targetHospitalName={dispatchHospital?.name ?? null}
        onClearTargetHospital={() => setDispatchHospital(null)}
      />

      <Card className="p-4">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <div className="lg:col-span-2">
            <InputField
              id="hosp-search"
              label="Search hospital or locality"
              placeholder="e.g. Patia, Kalinga, OD-HOSP..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setPage(1)
              }}
            />
          </div>

          <SelectField
            id="hosp-city"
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
            id="hosp-type"
            label="Hospital Type"
            value={hospitalType}
            onChange={(e) => {
              setHospitalType(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All types</option>
            <option value="Government">Government</option>
            <option value="Private">Private</option>
            <option value="Multi-specialty">Multi-specialty</option>
            <option value="Specialty">Specialty</option>
            <option value="Teaching hospital">Teaching hospital</option>
          </SelectField>

          <SelectField
            id="hosp-bed"
            label="Available Bed Type"
            value={bedCategory}
            onChange={(e) => {
              setBedCategory(e.target.value)
              setPage(1)
            }}
          >
            <option value="">Any</option>
            <option value="General">General</option>
            <option value="ICU">ICU</option>
            <option value="Emergency">Emergency</option>
            <option value="HDU">HDU</option>
            <option value="Pediatric ICU">Pediatric ICU</option>
          </SelectField>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={emergencyOnly}
              onChange={(e) => {
                setEmergencyOnly(e.target.checked)
                setPage(1)
              }}
              className="h-4 w-4 rounded border-slate-300 text-teal-700"
            />
            <span>Emergency-available facilities only</span>
          </label>
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            {hospitalsQuery.data?.pagination.total_items ?? 0} hospitals matched
          </span>
        </div>
      </Card>

      {hospitalsQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : hospitalsQuery.isError ? (
        <ErrorState
          message={extractApiErrorMessage(hospitalsQuery.error)}
          onRetry={() => void hospitalsQuery.refetch()}
        />
      ) : hospitalsQuery.data && hospitalsQuery.data.data.length === 0 ? (
        <EmptyState
          title="No matching hospitals"
          description="Try broadening your search query or clearing some filters."
        />
      ) : hospitalsQuery.data ? (
        <div className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {hospitalsQuery.data.data.map((hosp) => (
              <Card key={hosp.id} className="flex flex-col justify-between p-5">
                <div className="space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="text-sm font-semibold text-slate-900">{hosp.hospital_name}</h2>
                    <Badge tone={hosp.emergency_available ? 'emerald' : 'neutral'}>
                      {hosp.emergency_available ? 'Emergency' : 'Standard'}
                    </Badge>
                  </div>
                  <p className="text-xs text-slate-500">
                    {hosp.hospital_type} · {hosp.hospital_code}
                  </p>
                  <p className="flex items-start gap-1.5 text-xs text-slate-600">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>
                      {hosp.locality}, {hosp.city}, {hosp.district}
                    </span>
                  </p>
                  <p className="flex items-center gap-1.5 text-xs text-slate-600">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{hosp.phone}</span>
                  </p>
                </div>

                <div className="mt-4 flex flex-col gap-2 border-t border-slate-100 pt-3">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setSelectedHospitalId(hosp.id)}
                  >
                    Inspect Bed Inventory &amp; Details
                  </Button>
                  <Button
                    size="sm"
                    className="w-full"
                    onClick={() => {
                      setDispatchHospital({ id: hosp.id, name: hosp.hospital_name })
                      window.scrollTo({ top: 0, behavior: 'smooth' })
                    }}
                  >
                    <Ambulance className="h-3.5 w-3.5" aria-hidden="true" />
                    Dispatch Ambulance to Hospital
                  </Button>
                </div>
              </Card>
            ))}
          </div>

          <PaginationControls
            pagination={hospitalsQuery.data.pagination}
            onPageChange={(next) => setPage(next)}
          />
        </div>
      ) : null}

      <HospitalDetailModal
        hospitalId={selectedHospitalId}
        onClose={() => setSelectedHospitalId(null)}
      />
    </div>
  )
}
