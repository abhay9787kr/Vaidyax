import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'

import { SyntheticNotice } from '@/components/feedback/StateFeedback'
import { AmbulanceQuickDispatchCard } from '@/features/ambulance/components/AmbulanceQuickDispatchCard'
import { AssistantPanel } from '@/features/ai-assistant/components/AssistantPanel'
import { SosLivePanel } from '@/features/emergency/SosLivePanel'
import { HospitalDiscoveryPanel } from '@/features/emergency/components/HospitalDiscoveryPanel'
import { useGeminiLive } from '@/features/emergency/useGeminiLive'
import { useHospitalDiscovery } from '@/features/emergency/useHospitalDiscovery'
import { useLanguage } from '@/features/i18n/LanguageContext'
import { useUserLocation } from '@/features/map/hooks/useUserLocation'
import { useInventoryUpdates } from '@/features/realtime/hooks/useInventoryUpdates'
import { sosService } from '@/services/sos.service'
import type {
  AssistantChatResponse,
  AssistantDoctorResult,
  AssistantHospitalResult,
} from '@/types/api'

export function AssistantPage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { language } = useLanguage()
  const { location, requestBrowserLocation } = useUserLocation('Bhubaneswar')
  const { lastEvent } = useInventoryUpdates()
  const [mobileTab, setMobileTab] = useState<'assistant' | 'discovery'>('assistant')
  const [voiceDispatchedIncidentId, setVoiceDispatchedIncidentId] = useState<number | null>(null)

  const discovery = useHospitalDiscovery(location, {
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

  const handleAssistantResultsSync = async (res: AssistantChatResponse, userMessage: string) => {
    try {
      const lower = userMessage.toLowerCase()
    const wantsRoute =
      /\b(route|go to|path|navigate|direction|reach|how long|nearest|closest)\b/.test(lower)
    const wantsDoctors = /\b(doctor|doctors|specialist|cardiolog|neurolog|pediatric|orthoped)\b/.test(
      lower,
    )
    const wantsBeds = /\b(bed|beds|icu|availability|available|capacity)\b/.test(lower)

    const hospitalResults = res.results.filter(
      (r): r is AssistantHospitalResult => r.result_type === 'hospital',
    )
    const doctorResults = res.results.filter(
      (r): r is AssistantDoctorResult => r.result_type === 'doctor',
    )

    // 1. Check if user is referencing a specific hospital already in the panel
    const existingMatch = discovery.state.hospitals.find((h) =>
      lower.includes(h.hospital_name.toLowerCase()),
    )

    if (hospitalResults.length > 0) {
      const searchPayload = await sosService.searchHospitals({
        city: location.city,
        latitude: location.source === 'geolocation' ? location.coords.lat : undefined,
        longitude: location.source === 'geolocation' ? location.coords.lon : undefined,
        icu_only: res.intent === 'FIND_ICU_BEDS',
        radius_km: discovery.state.searchRadiusKm,
        limit: 12,
      })

      discovery.applyDiscoveryEvent({
        event_type: 'hospital_results_updated',
        payload: {
          ...searchPayload,
          auto_select_hospital_id: existingMatch?.hospital_id ?? hospitalResults[0].id,
          auto_route: wantsRoute,
        },
      })
      return
    }

    if (existingMatch) {
      await discovery.selectHospital(existingMatch.hospital_id)
      if (wantsRoute) {
        await discovery.requestRouteToHospital(existingMatch)
      }
      if (wantsDoctors) {
        await discovery.loadHospitalDoctors(existingMatch.hospital_id)
      }
      return
    }

    // 2. Follow-up on currently selected hospital (doctors / beds / route)
    if (discovery.state.selectedHospitalId !== null) {
      const hid = discovery.state.selectedHospitalId
      if (wantsDoctors) {
        await discovery.loadHospitalDoctors(hid)
      }
      if (wantsBeds) {
        await discovery.selectHospital(hid)
      }
      if (wantsRoute) {
        const selected = discovery.state.hospitals.find((h) => h.hospital_id === hid)
        if (selected) {
          await discovery.requestRouteToHospital(selected)
        }
      }
      return
    }

    // 3. Doctor results returned without a hospital selected
    if (doctorResults.length > 0) {
      const firstDoc = doctorResults[0]
      await discovery.selectHospital(firstDoc.hospital_id)
      await discovery.loadHospitalDoctors(firstDoc.hospital_id)
      return
    }

    // 4. General "available hospitals" or "nearest" query when assistant returned no cards
    if (wantsRoute || wantsBeds || /\b(hospital|hospitals|available)\b/.test(lower)) {
      const searchPayload = await sosService.searchHospitals({
        city: location.city,
        latitude: location.source === 'geolocation' ? location.coords.lat : undefined,
        longitude: location.source === 'geolocation' ? location.coords.lon : undefined,
        icu_only: lower.includes('icu'),
        radius_km: discovery.state.searchRadiusKm,
        limit: 12,
      })
      discovery.applyDiscoveryEvent({
        event_type: 'hospital_results_updated',
        payload: {
          ...searchPayload,
          auto_select_hospital_id: searchPayload.hospitals[0]?.hospital_id,
          auto_route: wantsRoute,
        },
      })
    }
    } catch {
      // Preserve chat responsiveness if side-panel sync fails
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">AI Healthcare Navigation</h1>
        <p className="mt-1 text-sm text-slate-600">
          Speak or type in any language (English, Hindi, Odia, or regional languages) to discover
          hospitals, view live map routes, and book doctor appointment slots directly.
        </p>
      </div>

      <SyntheticNotice text="Navigation assistant only — not a medical diagnosis system. Hospital and bed results are synthetic demonstration data." />

      <div
        role="tablist"
        aria-label="AI Assistant Workspace Views"
        className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1 lg:hidden"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'assistant'}
          onClick={() => setMobileTab('assistant')}
          className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            mobileTab === 'assistant'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Assistant
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mobileTab === 'discovery'}
          onClick={() => setMobileTab('discovery')}
          className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
            mobileTab === 'discovery'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          Hospitals & Map ({discovery.state.hospitals.length})
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-12 lg:items-start">
        <div
          className={`space-y-4 lg:col-span-5 ${
            mobileTab === 'assistant' ? 'block' : 'hidden lg:block'
          }`}
        >
          <SosLivePanel language={language} live={liveSession} />
          <AssistantPanel
            location={location}
            onResultsSync={(res, msg) => void handleAssistantResultsSync(res, msg)}
          />
        </div>

        <div
          className={`lg:col-span-7 ${
            mobileTab === 'discovery' ? 'block' : 'hidden lg:block'
          }`}
        >
          <HospitalDiscoveryPanel
            discovery={discovery.state}
            location={location}
            dispatchedIncidentId={voiceDispatchedIncidentId}
            layout="stacked"
            onRequestLocation={requestBrowserLocation}
            onSearch={(overrides) => void discovery.searchHospitals(overrides)}
            onRefresh={() => void discovery.refreshCurrent()}
            onSelectHospital={(id) => void discovery.selectHospital(id)}
            onFindDoctors={(id) => void discovery.loadHospitalDoctors(id)}
            onRequestRoute={(hosp) => void discovery.requestRouteToHospital(hosp)}
            onClearRoute={discovery.clearRoute}
          />
        </div>
      </div>

      <AmbulanceQuickDispatchCard
        location={location}
        title="AI Assistant CareGrid Ambulance Dispatch & Moving Fleet"
        targetHospitalId={discovery.state.selectedHospitalId}
        targetHospitalName={
          discovery.state.hospitals.find(
            (h) => h.hospital_id === discovery.state.selectedHospitalId,
          )?.hospital_name ?? null
        }
        externalIncidentId={voiceDispatchedIncidentId}
      />
    </div>
  )
}
