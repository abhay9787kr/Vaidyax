import { ErrorState } from '@/components/feedback/StateFeedback'
import { Card } from '@/components/ui/Card'
import { DoctorResultCard } from '@/features/emergency/components/DoctorResultCard'
import { HospitalDiscoveryHeader } from '@/features/emergency/components/HospitalDiscoveryHeader'
import { HospitalMapPanel } from '@/features/emergency/components/HospitalMapPanel'
import { HospitalPanelEmptyState } from '@/features/emergency/components/HospitalPanelEmptyState'
import { HospitalPanelLoadingState } from '@/features/emergency/components/HospitalPanelLoadingState'
import { HospitalResultCard } from '@/features/emergency/components/HospitalResultCard'
import { HospitalSearchFilters } from '@/features/emergency/components/HospitalSearchFilters'
import type {
  HospitalDiscoveryFilters,
  HospitalDiscoveryState,
} from '@/features/emergency/useHospitalDiscovery'
import type { UserLocationState } from '@/features/map/types/map.types'
import type { SosHospitalCard } from '@/services/sos.service'

interface HospitalDiscoveryPanelProps {
  discovery: HospitalDiscoveryState
  location: UserLocationState
  dispatchedIncidentId?: number | null
  layout?: 'split' | 'stacked'
  onRequestLocation: () => void
  onSearch: (overrides?: Partial<HospitalDiscoveryFilters>) => void
  onRefresh: () => void
  onSelectHospital: (hospitalId: number) => void
  onFindDoctors: (hospitalId: number) => void
  onRequestRoute: (hospital: SosHospitalCard) => void
  onClearRoute: () => void
}

export function HospitalDiscoveryPanel({
  discovery,
  location,
  dispatchedIncidentId = null,
  layout = 'split',
  onRequestLocation,
  onSearch,
  onRefresh,
  onSelectHospital,
  onFindDoctors,
  onRequestRoute,
  onClearRoute,
}: HospitalDiscoveryPanelProps) {
  const isLoading =
    discovery.status === 'searching' ||
    discovery.status === 'loading_details' ||
    discovery.status === 'loading_doctors'

  return (
    <Card className="flex flex-col space-y-4 border-slate-200 bg-white p-4">
      <HospitalDiscoveryHeader
        totalCount={discovery.totalCount}
        searchRadiusKm={discovery.searchRadiusKm}
        location={location}
        lastUpdated={discovery.lastUpdated}
        isLoading={isLoading}
        onRefresh={onRefresh}
        onRequestLocation={onRequestLocation}
      />

      <div
        className={
          layout === 'stacked'
            ? 'flex flex-col space-y-4'
            : 'grid gap-4 lg:grid-cols-12 lg:items-start'
        }
      >
        {layout === 'stacked' ? (
          <div>
            <HospitalMapPanel
              hospitals={discovery.hospitals}
              userLocation={location}
              selectedHospitalId={discovery.selectedHospitalId}
              route={discovery.route}
              routeLoading={discovery.routeLoading}
              routeError={discovery.routeError}
              dispatchedIncidentId={dispatchedIncidentId}
              sizeVariant="wide"
              onSelectHospital={onSelectHospital}
              onRequestRoute={onRequestRoute}
              onClearRoute={onClearRoute}
            />
          </div>
        ) : null}

        {/* Searched Hospitals List & Doctors (Left half in split, below map in stacked) */}
        <div className={layout === 'stacked' ? 'space-y-3' : 'space-y-3 lg:col-span-6'}>
          <HospitalSearchFilters
            filters={discovery.activeFilters}
            isSearching={discovery.status === 'searching'}
            onApply={onSearch}
          />

          {discovery.status === 'searching' ? <HospitalPanelLoadingState /> : null}

          {discovery.status === 'error' && discovery.error ? (
            <ErrorState message={discovery.error} onRetry={onRefresh} />
          ) : null}

          {discovery.status !== 'searching' &&
          discovery.status !== 'error' &&
          discovery.hospitals.length === 0 ? (
            <HospitalPanelEmptyState
              isIdle={discovery.status === 'idle'}
              onSearchNearby={() => onSearch()}
            />
          ) : null}

          {discovery.hospitals.length > 0 ? (
            <div
              className={
                layout === 'stacked'
                  ? 'grid max-h-[420px] gap-3 overflow-y-auto pr-1 md:grid-cols-2'
                  : 'max-h-[460px] space-y-2.5 overflow-y-auto pr-1'
              }
            >
              {discovery.hospitals.map((hospital) => (
                <HospitalResultCard
                  key={hospital.hospital_id}
                  hospital={hospital}
                  isSelected={discovery.selectedHospitalId === hospital.hospital_id}
                  onSelect={onSelectHospital}
                  onRequestRoute={onRequestRoute}
                  onFindDoctors={onFindDoctors}
                />
              ))}
            </div>
          ) : null}

          {discovery.doctors.length > 0 ? (
            <div className="space-y-2.5 border-t border-slate-200 pt-3">
              <h3 className="text-sm font-semibold text-slate-900">
                Available Doctors & Appointment Slots ({discovery.doctors.length})
              </h3>
              <div className="max-h-[340px] space-y-2.5 overflow-y-auto pr-1">
                {discovery.doctors.map((doc) => (
                  <DoctorResultCard
                    key={doc.id}
                    doctor={doc}
                    overrideSlots={
                      discovery.selectedDoctorId === doc.id
                        ? discovery.doctorSlots
                        : undefined
                    }
                  />
                ))}
              </div>
            </div>
          ) : null}
        </div>

        {/* Right Half: Square Interactive Map (split layout only) */}
        {layout === 'split' ? (
          <div className="lg:sticky lg:top-4 lg:col-span-6">
            <HospitalMapPanel
              hospitals={discovery.hospitals}
              userLocation={location}
              selectedHospitalId={discovery.selectedHospitalId}
              route={discovery.route}
              routeLoading={discovery.routeLoading}
              routeError={discovery.routeError}
              dispatchedIncidentId={dispatchedIncidentId}
              sizeVariant="square"
              onSelectHospital={onSelectHospital}
              onRequestRoute={onRequestRoute}
              onClearRoute={onClearRoute}
            />
          </div>
        ) : null}
      </div>

      <p className="text-[11px] text-slate-500">
        Synthetic demonstration dataset for Innovate Odisha. Bed counts and ML suitability scores are
        decision-support estimates and do not represent live verified hospital capacity.
      </p>
    </Card>
  )
}
