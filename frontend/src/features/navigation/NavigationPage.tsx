import { useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Compass,
  LocateFixed,
  Navigation,
  Phone,
  RefreshCw,
  Route,
  ShieldAlert,
  Square,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  SyntheticNotice,
} from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { SelectField } from '@/components/ui/FormFields'
import { HospitalDetailModal } from '@/features/hospitals/HospitalDetailModal'
import { HospitalMap } from '@/features/map/components/HospitalMap'
import type { GpsTrackingStatus } from '@/features/map/types/map.types'
import {
  formatDistanceKm,
  isValidCoordinate,
  ODISHA_CITY_CENTERS,
} from '@/features/map/utils/map.utils'
import { formatEtaClockRange } from '@/features/map/utils/navigation.utils'
import { useLiveNavigation } from '@/features/navigation/hooks/useLiveNavigation'
import { bookingService } from '@/services/booking.service'
import { hospitalService } from '@/services/hospital.service'
import { extractApiErrorMessage } from '@/lib/api-client'
import type { HospitalRecommendation } from '@/services/intelligentCare.service'
import type { NearbyHospital } from '@/types/api'

const GPS_STATUS_META: Record<
  GpsTrackingStatus,
  { label: string; tone: 'neutral' | 'blue' | 'emerald' | 'amber' | 'red' }
> = {
  inactive: { label: 'GPS Inactive', tone: 'neutral' },
  requesting: { label: 'Requesting Permission', tone: 'blue' },
  active: { label: 'GPS Active', tone: 'emerald' },
  inaccurate: { label: 'GPS Inaccurate', tone: 'amber' },
  stale: { label: 'GPS Stale', tone: 'amber' },
  denied: { label: 'GPS Permission Denied', tone: 'red' },
  unavailable: { label: 'GPS Unavailable', tone: 'red' },
  unsupported: { label: 'GPS Unsupported', tone: 'red' },
}

export function NavigationPage() {
  const [searchParams] = useSearchParams()
  const routerLocation = useLocation()
  const navState = routerLocation.state as {
    recommendation?: HospitalRecommendation
  } | null

  const rawHospitalId = searchParams.get('hospitalId')
  const hospitalId = rawHospitalId ? Number(rawHospitalId) : null
  const bookingRef = searchParams.get('bookingRef')
  const [detailModalOpen, setDetailModalOpen] = useState(false)

  const hasValidHospitalId =
    hospitalId !== null && Number.isInteger(hospitalId) && hospitalId > 0

  const hospitalQuery = useQuery({
    queryKey: ['hospital', 'detail', hospitalId],
    queryFn: () => hospitalService.getDetail(hospitalId!),
    enabled: hasValidHospitalId,
  })

  const bookingQuery = useQuery({
    queryKey: ['bookings', 'detail', bookingRef],
    queryFn: () => bookingService.getBooking(bookingRef!),
    enabled: Boolean(bookingRef),
  })

  const hospital = hospitalQuery.data ?? null
  const hasValidCoords = hospital
    ? isValidCoordinate(hospital.latitude, hospital.longitude)
    : false

  const destination = useMemo(
    () =>
      hospital && hasValidCoords
        ? {
            hospitalId: hospital.id,
            hospitalName: hospital.hospital_name,
            coords: { lat: hospital.latitude, lon: hospital.longitude },
          }
        : null,
    [hospital, hasValidCoords],
  )

  const defaultCity =
    hospital && ODISHA_CITY_CENTERS[hospital.city] ? hospital.city : 'Bhubaneswar'

  const {
    navStatus,
    gpsStatus,
    gpsError,
    lastUpdatedAt,
    arrivalConfirmedAt,
    userLocation,
    routes,
    selectedRoute,
    alternativeRoutes,
    routesLoading,
    routesError,
    metrics,
    setSelectedRouteId,
    setManualCity,
    requestCurrentLocation,
    reloadRoutes,
    startNavigation,
    confirmArrival,
    endNavigation,
    resetToSetup,
  } = useLiveNavigation(destination, defaultCity)

  const autoStartedRef = useRef(false)
  useEffect(() => {
    if (
      searchParams.get('autostart') === '1' &&
      destination &&
      navStatus === 'setup' &&
      !autoStartedRef.current
    ) {
      autoStartedRef.current = true
      requestCurrentLocation()
      startNavigation()
    }
  }, [destination, navStatus, requestCurrentLocation, searchParams, startNavigation])

  const mapHospitals: NearbyHospital[] = useMemo(() => {
    if (!hospital || !hasValidCoords) return []
    return [
      {
        ...hospital,
        distance_km: metrics?.remainingStraightKm ?? 0,
        distance_note: 'Straight-line distance',
      },
    ]
  }, [hospital, hasValidCoords, metrics?.remainingStraightKm])

  if (!hasValidHospitalId) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Hospital Navigation</h1>
          <p className="mt-1 text-sm text-slate-600">
            Select a hospital from Care Finder, the Hospital Directory, or your Bookings to start
            route discovery and live GPS tracking.
          </p>
        </div>

        <EmptyState
          title="No destination hospital selected"
          description="Choose a hospital first so VaidyaX can load verified database coordinates and OSRM route alternatives."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link
                to="/patient/care-finder"
                className="inline-flex min-h-10 items-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
              >
                Open Care Finder
              </Link>
              <Link
                to="/patient/bookings"
                className="inline-flex min-h-10 items-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                My Bookings
              </Link>
            </div>
          }
        />
      </div>
    )
  }

  if (hospitalQuery.isLoading) {
    return <LoadingSkeleton rows={6} />
  }

  if (hospitalQuery.isError || !hospital) {
    return (
      <ErrorState
        message={
          hospitalQuery.isError
            ? extractApiErrorMessage(hospitalQuery.error)
            : 'Hospital record could not be found.'
        }
        onRetry={() => void hospitalQuery.refetch()}
      />
    )
  }

  const booking = bookingQuery.data ?? null
  const isInactiveBooking =
    booking !== null &&
    (booking.status === 'CANCELLED' ||
      booking.status === 'REJECTED' ||
      booking.status === 'EXPIRED')

  const gpsBadge = GPS_STATUS_META[gpsStatus]

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link
            to="/patient/care-finder"
            className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to Care Finder
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold text-slate-900">
              Navigate to {hospital.hospital_name}
            </h1>
            <Badge tone={gpsBadge.tone}>{gpsBadge.label}</Badge>
            {navStatus === 'active' ? <Badge tone="teal">Navigation Active</Badge> : null}
            {navStatus === 'arrived' ? <Badge tone="emerald">Destination Reached</Badge> : null}
          </div>
          <p className="mt-1 text-sm text-slate-600">
            {hospital.address}, {hospital.city}, {hospital.district} ·{' '}
            <span className="inline-flex items-center gap-1">
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              {hospital.phone}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setDetailModalOpen(true)}>
            Hospital Details
          </Button>
          <Link
            to={`/patient/hospitals/${hospital.id}/availability`}
            className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            Availability &amp; Book
          </Link>
        </div>
      </div>

      <SyntheticNotice text="Hospital locations and bed capacities are synthetic demonstration records. Navigation uses public OSRM routing without live traffic feeds and does not dispatch ambulances or contact hospitals." />

      {/* Care Finder recommendation context if navigated from Care Finder */}
      {navState?.recommendation ? (
        <Card className="border-teal-200 bg-teal-50/50 p-3.5 text-xs text-slate-700">
          <p className="font-semibold text-teal-900">
            Care Finder Suitability Score: {Math.round(navState.recommendation.suitability_score)}/100
          </p>
          <p className="mt-0.5">{navState.recommendation.match_reasons.join(' · ')}</p>
        </Card>
      ) : null}

      {/* Booking status integration */}
      {booking ? (
        <Card
          className={`p-4 ${
            isInactiveBooking
              ? 'border-red-200 bg-red-50'
              : booking.status === 'CONFIRMED'
                ? 'border-emerald-200 bg-emerald-50/60'
                : 'border-amber-200 bg-amber-50/60'
          }`}
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">
                  Booking {booking.booking_reference}
                </span>
                <Badge
                  tone={
                    isInactiveBooking
                      ? 'red'
                      : booking.status === 'CONFIRMED'
                        ? 'emerald'
                        : 'amber'
                  }
                >
                  {booking.status}
                </Badge>
                <span className="text-slate-600">· {booking.bed_category} Bed</span>
              </div>
              {isInactiveBooking ? (
                <p className="flex items-center gap-1.5 font-medium text-red-900">
                  <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
                  This reservation is {booking.status.toLowerCase()} and is no longer active. You
                  may still travel to the hospital, or book another bed first.
                </p>
              ) : booking.status === 'PENDING' ? (
                <p className="text-amber-950">
                  Pending prototype reservation — not a confirmed admission. Navigation and arrival do
                  not automatically confirm or check in your booking.
                </p>
              ) : (
                <p className="text-slate-700">
                  Prototype reservation attached. Hospital check-in remains a separate authorized
                  step at the facility.
                </p>
              )}
            </div>
            <Link
              to="/patient/bookings"
              className="text-xs font-medium text-teal-800 hover:underline"
            >
              View Booking
            </Link>
          </div>
        </Card>
      ) : null}

      {!hasValidCoords ? (
        <ErrorState message="This hospital does not have valid coordinates in the database, so road routing cannot be calculated." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left Panel: Controls, Route Comparison, Active Metrics */}
          <div className="space-y-4 lg:col-span-5">
            {/* Location & Tracking Controls */}
            <Card className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Compass className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  Starting Location &amp; GPS Control
                </h2>
                {lastUpdatedAt ? (
                  <span className="text-[11px] text-slate-500">
                    Updated {new Date(lastUpdatedAt).toLocaleTimeString()}
                  </span>
                ) : null}
              </div>

              <p className="text-xs text-slate-600">
                Location access is only requested when you choose to share it. Continuous GPS
                tracking stays local to your browser while this page remains open.
              </p>

              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField
                  id="nav-manual-city"
                  label="Manual Odisha City Fallback"
                  value={userLocation.city}
                  disabled={navStatus === 'active'}
                  onChange={(e) => setManualCity(e.target.value)}
                >
                  {Object.keys(ODISHA_CITY_CENTERS).map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </SelectField>

                <div className="flex items-end">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full"
                    onClick={requestCurrentLocation}
                    isLoading={gpsStatus === 'requesting'}
                  >
                    <LocateFixed className="h-4 w-4" aria-hidden="true" />
                    Use My GPS Location
                  </Button>
                </div>
              </div>

              <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                <p>
                  <strong>Origin:</strong> {userLocation.label}
                  {userLocation.accuracyMeters !== null
                    ? ` (±${userLocation.accuracyMeters} m)`
                    : ''}
                </p>
              </div>

              {gpsError ? (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-950"
                >
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{gpsError}</span>
                </div>
              ) : null}
            </Card>

            {/* Active Navigation Telemetry */}
            {navStatus === 'active' && selectedRoute && metrics ? (
              <Card className="space-y-3 border-teal-200 bg-white p-4">
                <div className="flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                    <Navigation className="h-4 w-4 text-teal-700" aria-hidden="true" />
                    Active Navigation Progress
                  </h2>
                  <span className="text-xs font-semibold text-teal-700">
                    {metrics.progressPercent}% est.
                  </span>
                </div>

                <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-teal-600 transition-all"
                    style={{ width: `${metrics.progressPercent}%` }}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <p className="text-slate-500">Remaining Distance</p>
                    <p className="mt-0.5 text-base font-semibold text-slate-900">
                      {formatDistanceKm(metrics.remainingRoadKm)}
                    </p>
                    {metrics.remainingStraightKm !== null ? (
                      <p className="text-[11px] text-slate-500">
                        {formatDistanceKm(metrics.remainingStraightKm)} straight-line
                      </p>
                    ) : null}
                  </div>
                  <div className="rounded-lg border border-slate-200 p-2.5">
                    <p className="text-slate-500">ETA Range (No Live Traffic)</p>
                    <p className="mt-0.5 text-base font-semibold text-slate-900">
                      {metrics.remainingEtaMin}–{metrics.remainingEtaMax} min
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Arrival ~{formatEtaClockRange(metrics.remainingEtaMin, metrics.remainingEtaMax)}
                    </p>
                  </div>
                </div>

                {metrics.withinArrivalThreshold ? (
                  <div className="rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-xs text-emerald-950">
                    <p className="font-semibold">
                      You appear to have arrived near {hospital.hospital_name} (
                      {formatDistanceKm(metrics.remainingStraightKm)} away).
                    </p>
                    <p className="mt-1">
                      Confirm arrival below to end GPS tracking. Note: hospital check-in remains a
                      separate staff step.
                    </p>
                    <Button
                      size="sm"
                      className="mt-2.5 w-full bg-emerald-700 hover:bg-emerald-800"
                      onClick={confirmArrival}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      Confirm Arrival
                    </Button>
                  </div>
                ) : null}

                <Button variant="danger" className="w-full" onClick={endNavigation}>
                  <Square className="h-4 w-4" aria-hidden="true" />
                  End Navigation
                </Button>
              </Card>
            ) : null}

            {/* Arrived / Ended Summary */}
            {(navStatus === 'arrived' || navStatus === 'ended') && (
              <Card className="space-y-3 border-slate-200 p-4">
                <div className="flex items-center gap-2 text-slate-900">
                  <CheckCircle2
                    className={`h-5 w-5 ${
                      navStatus === 'arrived' ? 'text-emerald-600' : 'text-slate-600'
                    }`}
                    aria-hidden="true"
                  />
                  <h2 className="text-base font-semibold">
                    {navStatus === 'arrived' ? 'Arrival Confirmed' : 'Navigation Ended'}
                  </h2>
                </div>
                <p className="text-xs text-slate-600">
                  {navStatus === 'arrived' && arrivalConfirmedAt
                    ? `Marked arrived at ${hospital.hospital_name} at ${new Date(
                        arrivalConfirmedAt,
                      ).toLocaleTimeString()}. GPS tracking has been stopped.`
                    : `GPS tracking for ${hospital.hospital_name} has been stopped cleanly.`}
                </p>
                {booking ? (
                  <p className="text-xs text-slate-700">
                    Preserved booking: <strong>{booking.booking_reference}</strong> ({booking.status}
                    )
                  </p>
                ) : null}
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" onClick={resetToSetup}>
                    Restart Navigation
                  </Button>
                  <Link
                    to="/patient/bookings"
                    className="inline-flex min-h-9 items-center rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Go to My Bookings
                  </Link>
                </div>
              </Card>
            )}

            {/* Route Alternatives & Heuristic Scoring */}
            <Card className="space-y-3 p-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                  <Route className="h-4 w-4 text-teal-700" aria-hidden="true" />
                  Route Options ({routes.length})
                </h2>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => void reloadRoutes()}
                  isLoading={routesLoading}
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Refresh Route
                </Button>
              </div>

              {routesLoading && routes.length === 0 ? (
                <LoadingSkeleton rows={3} />
              ) : routesError ? (
                <div className="space-y-2 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-950">
                  <p className="font-medium">{routesError}</p>
                  <p>
                    Straight-line distance to hospital:{' '}
                    <strong>{formatDistanceKm(metrics?.remainingStraightKm)}</strong>.
                  </p>
                </div>
              ) : routes.length > 0 ? (
                <div className="space-y-2.5">
                  {routes.map((r) => {
                    const isSelected = selectedRoute?.id === r.id
                    return (
                      <button
                        key={r.id}
                        type="button"
                        onClick={() => setSelectedRouteId(r.id)}
                        className={`w-full rounded-lg border p-3 text-left transition-colors ${
                          isSelected
                            ? 'border-teal-600 bg-teal-50/70'
                            : 'border-slate-200 bg-white hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-slate-900">
                            {r.summaryLabel}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {r.isRecommended ? (
                              <Badge tone="teal">Recommended</Badge>
                            ) : (
                              <Badge tone="neutral">Alternative</Badge>
                            )}
                            <Badge tone="blue">Score {r.suitabilityScore}/100</Badge>
                          </div>
                        </div>

                        <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-700">
                          <span className="flex items-center gap-1 font-medium">
                            <Clock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                            {r.etaMinMinutes}–{r.etaMaxMinutes} min
                          </span>
                          <span>{formatDistanceKm(r.roadDistanceKm)} road</span>
                          {r.stepCount !== null ? <span>{r.stepCount} steps</span> : null}
                        </div>

                        <p className="mt-1 text-[11px] text-slate-600">{r.recommendationReason}</p>
                      </button>
                    )
                  })}

                  <p className="text-[11px] text-slate-500">
                    Heuristic score weighs estimated duration (65%), road distance (25%), and step
                    simplicity (10%). Public OSRM does not include live traffic or road closures.
                  </p>

                  {navStatus === 'setup' ? (
                    <Button
                      className="w-full"
                      onClick={startNavigation}
                      disabled={!selectedRoute}
                    >
                      <Navigation className="h-4 w-4" aria-hidden="true" />
                      Start Navigation
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </Card>
          </div>

          {/* Right Panel: Live Map */}
          <div className="lg:col-span-7">
            <div className="lg:sticky lg:top-20">
              <HospitalMap
                hospitals={mapHospitals}
                userLocation={userLocation}
                selectedHospitalId={hospital.id}
                route={selectedRoute}
                alternativeRoutes={alternativeRoutes}
                onSelectHospital={() => {}}
                onInspectDetails={() => setDetailModalOpen(true)}
                onRequestRoute={() => void reloadRoutes()}
              />
            </div>
          </div>
        </div>
      )}

      <HospitalDetailModal
        hospitalId={detailModalOpen ? hospital.id : null}
        onClose={() => setDetailModalOpen(false)}
      />
    </div>
  )
}
