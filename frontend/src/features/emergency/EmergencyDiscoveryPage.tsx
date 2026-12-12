import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ambulance,
  Bot,
  Copy,
  Languages,
  LocateFixed,
  Map as MapIcon,
  MapPin,
  Navigation,
  Phone,
  PhoneCall,
  Siren,
  X,
} from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PaginationControls,
  SyntheticNotice,
} from '@/components/feedback/StateFeedback'
import { Badge, bedStatusTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { SelectField } from '@/components/ui/FormFields'
import { AmbulanceQuickDispatchCard } from '@/features/ambulance/components/AmbulanceQuickDispatchCard'
import { SosLivePanel } from '@/features/emergency/SosLivePanel'
import { HospitalDiscoveryPanel } from '@/features/emergency/components/HospitalDiscoveryPanel'
import { useGeminiLive } from '@/features/emergency/useGeminiLive'
import {
  useHospitalDiscovery,
  type SosExtractedContext,
} from '@/features/emergency/useHospitalDiscovery'
import {
  SOS_TRANSLATIONS,
  type SosLanguage,
} from '@/features/emergency/sos.i18n'
import { HospitalDetailModal } from '@/features/hospitals/HospitalDetailModal'
import { HospitalMap } from '@/features/map/components/HospitalMap'
import { useHospitalRoute } from '@/features/map/hooks/useHospitalRoute'
import { useUserLocation } from '@/features/map/hooks/useUserLocation'
import type { MapBedFilter } from '@/features/map/types/map.types'
import {
  ODISHA_CITY_CENTERS,
  filterHospitalsByMapFilter,
  formatDistanceKm,
  formatDurationMinutes,
  getHospitalAvailabilityInfo,
} from '@/features/map/utils/map.utils'
import { ConnectionStatus } from '@/features/realtime/components/ConnectionStatus'
import { useInventoryUpdates } from '@/features/realtime/hooks/useInventoryUpdates'
import { extractApiErrorMessage } from '@/lib/api-client'
import { hospitalService } from '@/services/hospital.service'
import type { NearbyHospital } from '@/types/api'
import { formatDateTime } from '@/utils/format'

const SYNTHETIC_DISCLOSURE =
  'Hospital inventory shown in this demonstration uses simulated data and is not verified in real time with hospitals.'

export function EmergencyDiscoveryPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { location, setManualCity, requestBrowserLocation } = useUserLocation('Bhubaneswar')
  const { route, isLoading: routeLoading, error: routeError, requestRoute, clearRoute } =
    useHospitalRoute()
  const { status: wsStatus, lastEvent, reconnect } = useInventoryUpdates()

  // SOS Language & Reporting State
  const [language, setLanguage] = useState<SosLanguage>('en')
  const t = SOS_TRANSLATIONS[language]
  const [mobileWorkspaceTab, setMobileWorkspaceTab] = useState<'assistant' | 'hospitals'>('assistant')

  const [extractedContext, setExtractedContext] = useState<SosExtractedContext | null>(null)
  const [voiceDispatchedIncidentId, setVoiceDispatchedIncidentId] = useState<number | null>(null)

  // Coordinated Two-Panel Discovery + Gemini Live State
  const discovery = useHospitalDiscovery(location, {
    onContextExtracted: (ctx) => {
      setExtractedContext(ctx)
    },
    onStartNavigation: (hospitalId) => {
      requestBrowserLocation()
      navigate(`/patient/care-finder?tab=navigation&hospitalId=${hospitalId}&autostart=1`)
    },
  })
  const liveSession = useGeminiLive(language, {
    onDiscoveryEvent: (evt) => {
      if (evt.event_type === 'ambulance_dispatched') {
        const incId = (evt.payload as { incident?: { id?: number } })?.incident?.id
        if (typeof incId === 'number') {
          setVoiceDispatchedIncidentId(incId)
        }
        void queryClient.invalidateQueries({ queryKey: ['ambulance-grid'] })
        void queryClient.invalidateQueries({ queryKey: ['ambulance-incident-tracking'] })
        return
      }
      discovery.applyDiscoveryEvent(evt)
    },
  })

  // Automatically retrieve real-time GPS location on SOS page load when supported
  useEffect(() => {
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      requestBrowserLocation()
    }
  }, [requestBrowserLocation])

  const { sendLocationContext } = liveSession
  useEffect(() => {
    sendLocationContext({
      authorized: location.source === 'geolocation',
      latitude: location.source === 'geolocation' ? location.coords.lat : undefined,
      longitude: location.source === 'geolocation' ? location.coords.lon : undefined,
      city: location.city,
      source: location.source,
    })
  }, [
    liveSession.state,
    location.city,
    location.coords.lat,
    location.coords.lon,
    location.source,
    sendLocationContext,
  ])

  useEffect(() => {
    if (lastEvent && discovery.state.hospitals.length > 0) {
      void discovery.refreshCurrent()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lastEvent])

  const [copiedLocation, setCopiedLocation] = useState(false)

  // Hospital Discovery State
  const [radiusKm, setRadiusKm] = useState(25)
  const [mapFilter, setMapFilter] = useState<MapBedFilter>('all')
  const [emergencyOnly, setEmergencyOnly] = useState(true)
  const [page, setPage] = useState(1)
  const [selectedHospitalId, setSelectedHospitalId] = useState<number | null>(null)
  const [detailHospitalId, setDetailHospitalId] = useState<number | null>(null)
  const [showMobileMap, setShowMobileMap] = useState(false)

  const handleCopyLocation = async () => {
    const text = `${location.coords.lat.toFixed(5)}, ${location.coords.lon.toFixed(5)} (${location.label})`
    try {
      await navigator.clipboard?.writeText(text)
      setCopiedLocation(true)
      setTimeout(() => setCopiedLocation(false), 2000)
    } catch {
      // Ignore
    }
  }

  const backendBedCategory =
    mapFilter === 'General' || mapFilter === 'ICU' ? mapFilter : undefined

  const nearbyQuery = useQuery({
    queryKey: [
      'hospitals',
      'nearby',
      location.coords.lat,
      location.coords.lon,
      radiusKm,
      backendBedCategory,
      emergencyOnly,
      page,
    ],
    queryFn: () =>
      hospitalService.nearby({
        latitude: location.coords.lat,
        longitude: location.coords.lon,
        radius_km: radiusKm,
        emergency_available: emergencyOnly ? true : undefined,
        bed_category: backendBedCategory,
        min_available_beds: backendBedCategory ? 1 : undefined,
        page,
        page_size: 20,
      }),
  })

  const filteredHospitals = useMemo(() => {
    const raw = nearbyQuery.data?.data ?? []
    return filterHospitalsByMapFilter(raw, mapFilter)
  }, [nearbyQuery.data, mapFilter])

  const handleSelectHospital = (hosp: NearbyHospital) => {
    if (selectedHospitalId !== hosp.id) {
      clearRoute()
    }
    setSelectedHospitalId(hosp.id)
  }

  const handleRequestRoute = (hosp: NearbyHospital) => {
    setSelectedHospitalId(hosp.id)
    setShowMobileMap(true)
    void requestRoute(
      location.coords,
      { lat: hosp.latitude, lon: hosp.longitude },
      hosp.id,
      hosp.hospital_name,
    )
  }

  return (
    <div className="space-y-3">
      {/* Deterministic Immediate 112 Safety Layer — Compact bar; never waits on AI, GPS, or API */}
      <Card className="border-red-300 bg-red-50/90 px-3.5 py-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-red-800">
                <Siren className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {t.badgeTitle}
              </span>
              <span className="text-slate-300" aria-hidden="true">·</span>
              <h1 className="text-sm font-bold text-slate-900 sm:text-base">{t.call112Title}</h1>
            </div>
            <p className="text-[11px] leading-snug text-red-950">
              {t.call112Subtitle} <span className="font-medium text-red-900">{t.noReplaceWarning}</span>
            </p>
          </div>

          <div className="flex shrink-0 flex-row items-center justify-between gap-2 sm:flex-col sm:items-end sm:gap-0.5">
            <a
              href="tel:112"
              className="inline-flex min-h-9 items-center justify-center gap-1.5 rounded-lg bg-red-700 px-3.5 py-1.5 text-xs font-bold text-white shadow-sm hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600 sm:text-sm"
            >
              <PhoneCall className="h-3.5 w-3.5" aria-hidden="true" />
              {t.call112Button}
            </a>
            <span className="text-[10px] text-red-900">{t.desktopCallNote}</span>
          </div>
        </div>
      </Card>

      {/* Header + Language Selector + Connection Status */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-slate-900">{t.pageTitle}</h2>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/patient/ambulance"
            className="inline-flex min-h-8 items-center gap-1.5 rounded-lg border border-teal-700 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-900 hover:bg-teal-100"
          >
            <Ambulance className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            Request Ambulance
          </Link>
          <div className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white p-1">
            <Languages className="ml-1.5 h-4 w-4 text-slate-500" aria-hidden="true" />
            <span className="sr-only">{t.languageLabel}</span>
            {(
              [
                { code: 'en', label: 'English' },
                { code: 'hi', label: 'हिन्दी' },
                { code: 'or', label: 'ଓଡ଼ିଆ' },
              ] as const
            ).map((lang) => (
              <button
                key={lang.code}
                type="button"
                onClick={() => setLanguage(lang.code)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  language === lang.code
                    ? 'bg-teal-700 text-white'
                    : 'text-slate-700 hover:bg-slate-100'
                }`}
              >
                {lang.label}
              </button>
            ))}
          </div>
          <ConnectionStatus status={wsStatus} onReconnect={reconnect} />
        </div>
      </div>

      {extractedContext ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-teal-200 bg-teal-50/70 px-4 py-2.5 text-xs text-teal-950">
          <div>
            <strong>Active SOS Context:</strong> {extractedContext.category ?? 'EMERGENCY'}
            {extractedContext.description ? ` — “${extractedContext.description}”` : ''}
            {extractedContext.relevant_specialties?.length
              ? ` · Specialties: ${extractedContext.relevant_specialties.join(', ')}`
              : ''}
          </div>
          {extractedContext.urgent ? <Badge tone="red">Urgent Priority</Badge> : null}
        </div>
      ) : null}

      {/* Stacked SOS Workspace: Upper Two-Way Voice Assistant + Lower Full-Width Map & Hospital Navigation */}
      <div className="space-y-4">
        <div
          role="tablist"
          aria-label="SOS Workspace Views"
          className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1 lg:hidden"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mobileWorkspaceTab === 'assistant'}
            onClick={() => setMobileWorkspaceTab('assistant')}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              mobileWorkspaceTab === 'assistant'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Assistant
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileWorkspaceTab === 'hospitals'}
            onClick={() => setMobileWorkspaceTab('hospitals')}
            className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              mobileWorkspaceTab === 'hospitals'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Nearby Hospitals ({discovery.state.hospitals.length})
          </button>
        </div>

        <div className="flex flex-col gap-5">
          <div className={mobileWorkspaceTab === 'assistant' ? 'block' : 'hidden lg:block'}>
            <SosLivePanel language={language} live={liveSession} />
          </div>
          <div className={mobileWorkspaceTab === 'hospitals' ? 'block' : 'hidden lg:block'}>
            <HospitalDiscoveryPanel
              discovery={discovery.state}
              location={location}
              dispatchedIncidentId={voiceDispatchedIncidentId}
              onRequestLocation={requestBrowserLocation}
              onSearch={(overrides) => void discovery.searchHospitals(overrides)}
              onRefresh={() => void discovery.refreshCurrent()}
              onSelectHospital={(id) => void discovery.selectHospital(id)}
              onFindDoctors={(id) => void discovery.loadHospitalDoctors(id)}
              onRequestRoute={(hosp) => void discovery.requestRouteToHospital(hosp)}
              onClearRoute={discovery.clearRoute}
            />
          </div>
          <AmbulanceQuickDispatchCard
            location={location}
            title="SOS CareGrid Ambulance Dispatch & Moving Fleet"
            defaultCategory={extractedContext?.category ?? 'GENERAL_EMERGENCY'}
            targetHospitalId={discovery.state.selectedHospitalId}
            targetHospitalName={
              discovery.state.hospitals.find(
                (h) => h.hospital_id === discovery.state.selectedHospitalId,
              )?.hospital_name ?? null
            }
            externalIncidentId={voiceDispatchedIncidentId}
          />
        </div>
      </div>

      {/* Explicit Location Sharing & Nearby Hospital Filters */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">{t.locationTitle}</h2>
          <span className="text-xs text-slate-600">
            {location.label}
            {location.accuracyMeters !== null ? ` (±${location.accuracyMeters} m)` : ''}
          </span>
        </div>

        <p className="text-xs text-slate-500">{t.locationConsentNote}</p>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <SelectField
            id="emergency-city"
            label="Reference City (Manual Fallback)"
            value={location.city}
            onChange={(e) => {
              clearRoute()
              setManualCity(e.target.value)
              setPage(1)
            }}
          >
            {Object.keys(ODISHA_CITY_CENTERS).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </SelectField>

          <SelectField
            id="emergency-radius"
            label="Search Radius"
            value={String(radiusKm)}
            onChange={(e) => {
              setRadiusKm(Number(e.target.value))
              setPage(1)
            }}
          >
            <option value="10">Within 10 km</option>
            <option value="25">Within 25 km</option>
            <option value="50">Within 50 km</option>
            <option value="100">Within 100 km</option>
          </SelectField>

          <SelectField
            id="emergency-bed-filter"
            label="Bed Availability Filter"
            value={mapFilter}
            onChange={(e) => {
              setMapFilter(e.target.value as MapBedFilter)
              setPage(1)
            }}
          >
            <option value="all">All Hospitals</option>
            <option value="available">With Available Beds</option>
            <option value="General">General Beds Available</option>
            <option value="ICU">ICU Beds Available</option>
            <option value="unavailable">No Available Beds</option>
          </SelectField>

          <div className="flex items-end">
            <label className="flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700">
              <input
                type="checkbox"
                checked={emergencyOnly}
                onChange={(e) => {
                  setEmergencyOnly(e.target.checked)
                  setPage(1)
                }}
                className="h-4 w-4 rounded border-slate-300 text-teal-700"
              />
              <span>Emergency-marked only</span>
            </label>
          </div>

          <div className="flex items-end gap-2">
            {location.source === 'geolocation' ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="flex-1"
                  onClick={handleCopyLocation}
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  {copiedLocation ? 'Copied' : t.copyLocationBtn}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setManualCity(location.city)}
                >
                  {t.stopSharingBtn}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={requestBrowserLocation}
                isLoading={location.status === 'loading'}
              >
                <LocateFixed className="h-4 w-4" aria-hidden="true" />
                {t.shareLocationBtn}
              </Button>
            )}
          </div>
        </div>

        {location.error ? (
          <p role="status" className="text-xs text-amber-800">
            {location.error}
          </p>
        ) : null}
      </Card>

      <SyntheticNotice text={SYNTHETIC_DISCLOSURE} />

      {/* Mobile Map Toggle & Route Summary */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold text-slate-900">{t.nearbyHospitalsTitle}</h2>
        <div className="flex items-center gap-2">
          <Link
            to="/patient/assistant"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Bot className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            AI Assistant
          </Link>
          <Button
            variant="outline"
            size="sm"
            className="lg:hidden"
            onClick={() => setShowMobileMap((prev) => !prev)}
          >
            <MapIcon className="h-4 w-4" aria-hidden="true" />
            {showMobileMap ? 'Hide Map' : 'Show Map'}
          </Button>
        </div>
      </div>

      {routeLoading ? (
        <Card className="p-3 text-xs text-slate-600">
          Calculating estimated road route via public OSRM...
        </Card>
      ) : routeError ? (
        <Card className="border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
          <div className="flex items-center justify-between gap-2">
            <span>{routeError}</span>
            <button
              type="button"
              onClick={clearRoute}
              className="font-medium underline hover:no-underline"
            >
              Dismiss
            </button>
          </div>
        </Card>
      ) : route ? (
        <Card className="border-teal-200 bg-teal-50/70 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="space-y-0.5 text-xs">
              <p className="font-semibold text-teal-950">
                Estimated Road Route (OSRM) to {route.hospitalName}
              </p>
              <p className="text-teal-900">
                Road distance: <strong>{formatDistanceKm(route.roadDistanceKm)}</strong> · Est.
                driving time: <strong>{formatDurationMinutes(route.durationMinutes)}</strong> (via
                public OSRM, no live traffic)
              </p>
            </div>
            <Button variant="ghost" size="sm" onClick={clearRoute}>
              <X className="h-4 w-4" aria-hidden="true" />
              Clear Route
            </Button>
          </div>
        </Card>
      ) : null}

      {/* Main Split View: Hospital List + Interactive Leaflet Map */}
      {nearbyQuery.isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : nearbyQuery.isError ? (
        <ErrorState
          message={extractApiErrorMessage(nearbyQuery.error)}
          onRetry={() => void nearbyQuery.refetch()}
        />
      ) : nearbyQuery.data ? (
        <div className="grid gap-5 lg:grid-cols-12">
          <div className="space-y-3 lg:col-span-5">
            {filteredHospitals.length === 0 ? (
              <EmptyState
                title="No hospitals match these filters"
                description="Try increasing the search radius or changing the availability filter."
              />
            ) : (
              <div className="space-y-3">
                {filteredHospitals.map((hosp) => {
                  const avail = getHospitalAvailabilityInfo(hosp)
                  const isSelected = hosp.id === selectedHospitalId
                  const firstInv = hosp.bed_inventories[0]
                  return (
                    <Card
                      key={hosp.id}
                      className={`p-4 transition-colors ${
                        isSelected ? 'border-teal-600 ring-1 ring-teal-600' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <button
                            type="button"
                            onClick={() => handleSelectHospital(hosp)}
                            className="text-left text-sm font-semibold text-slate-900 hover:text-teal-700"
                          >
                            {hosp.hospital_name}
                          </button>
                          <p className="text-xs text-slate-500">
                            {hosp.hospital_type} · {hosp.city}, {hosp.district}
                          </p>
                        </div>
                        <Badge tone="blue">{formatDistanceKm(hosp.distance_km)}</Badge>
                      </div>

                      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                        <Badge
                          tone={
                            avail.category === 'available'
                              ? 'emerald'
                              : avail.category === 'low'
                                ? 'amber'
                                : 'red'
                          }
                        >
                          {avail.availableBeds} / {avail.totalBeds} synthetic beds
                        </Badge>
                        {hosp.emergency_available ? (
                          <Badge tone="red">Emergency Listed</Badge>
                        ) : null}
                        {firstInv ? (
                          <Badge tone={bedStatusTone(firstInv.availability_status)}>
                            {firstInv.bed_category}: {firstInv.available_beds}
                          </Badge>
                        ) : null}
                      </div>

                      <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                        <p className="flex items-center gap-1.5">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <span>{hosp.address}</span>
                        </p>
                        <p className="flex items-center gap-1.5">
                          <Phone className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                          <a href={`tel:${hosp.phone}`} className="text-teal-700 hover:underline">
                            {hosp.phone}
                          </a>
                        </p>
                        <p className="text-[11px] text-slate-400">
                          Updated: {formatDateTime(hosp.updated_at)}
                        </p>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDetailHospitalId(hosp.id)}
                        >
                          View Details
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRequestRoute(hosp)}
                        >
                          <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
                          Road Route
                        </Button>
                        <Link
                          to={`/patient/navigation?hospitalId=${hosp.id}`}
                          className="inline-flex min-h-9 flex-1 items-center justify-center gap-1 rounded-lg bg-teal-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-teal-800"
                        >
                          {t.navigateBtn}
                        </Link>
                      </div>
                    </Card>
                  )
                })}
              </div>
            )}

            <PaginationControls
              pagination={nearbyQuery.data.pagination}
              onPageChange={(next) => setPage(next)}
            />
          </div>

          <div
            className={`lg:col-span-7 ${showMobileMap ? 'block' : 'hidden lg:block'}`}
          >
            <div className="lg:sticky lg:top-20">
              <HospitalMap
                hospitals={filteredHospitals}
                userLocation={location}
                selectedHospitalId={selectedHospitalId}
                route={route}
                onSelectHospital={handleSelectHospital}
                onInspectDetails={(id) => setDetailHospitalId(id)}
                onRequestRoute={handleRequestRoute}
              />
            </div>
          </div>
        </div>
      ) : null}

      <HospitalDetailModal
        hospitalId={detailHospitalId}
        onClose={() => setDetailHospitalId(null)}
      />
    </div>
  )
}
