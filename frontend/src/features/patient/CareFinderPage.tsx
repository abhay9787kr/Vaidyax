import { useMutation, useQuery } from '@tanstack/react-query'
import {
  AlertTriangle,
  BrainCircuit,
  CheckCircle2,
  LocateFixed,
  MapPin,
  Navigation,
  Phone,
  Sparkles,
} from 'lucide-react'
import { useMemo, useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  SyntheticNotice,
} from '@/components/feedback/StateFeedback'
import { Badge, bedStatusTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField, SelectField, TextareaField } from '@/components/ui/FormFields'
import { HospitalDetailModal } from '@/features/hospitals/HospitalDetailModal'
import { NavigationPage } from '@/features/navigation/NavigationPage'
import { HospitalMap } from '@/features/map/components/HospitalMap'
import { useHospitalRoute } from '@/features/map/hooks/useHospitalRoute'
import { useUserLocation } from '@/features/map/hooks/useUserLocation'
import { ODISHA_CITY_CENTERS, formatDistanceKm } from '@/features/map/utils/map.utils'
import { extractApiErrorMessage } from '@/lib/api-client'
import {
  intelligentCareService,
  type HospitalRecommendation,
  type IntelligentCareResponse,
  type PatientRequirementPayload,
} from '@/services/intelligentCare.service'
import type { NearbyHospital } from '@/types/api'
import { formatDateTime } from '@/utils/format'

const SPECIALTIES = [
  'General Medicine',
  'Cardiology',
  'Neurology',
  'Orthopedics',
  'Pediatrics',
  'Gynecology',
  'Dermatology',
  'Emergency Medicine',
  'General Surgery',
  'Pulmonology',
  'Nephrology',
  'Oncology',
  'ENT',
  'Ophthalmology',
]

function toNearbyHospital(rec: HospitalRecommendation): NearbyHospital {
  return {
    id: rec.hospital_id,
    hospital_code: rec.hospital_code,
    hospital_name: rec.hospital_name,
    hospital_type: rec.hospital_type,
    address: rec.address,
    locality: rec.locality,
    city: rec.city,
    district: rec.district,
    state: 'Odisha',
    postal_code: '',
    latitude: rec.latitude,
    longitude: rec.longitude,
    phone: rec.phone,
    emergency_available: rec.emergency_available,
    operating_status: rec.operating_status,
    updated_at: rec.last_updated,
    distance_km: rec.distance_km ?? 0,
    distance_note: 'Straight-line Haversine estimate',
    bed_inventories: rec.bed_inventories,
  }
}

export function CareFinderPage() {
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab: 'finder' | 'navigation' =
    searchParams.get('tab') === 'navigation' || Boolean(searchParams.get('hospitalId'))
      ? 'navigation'
      : 'finder'
  const { location, setManualCity, requestBrowserLocation } = useUserLocation('Bhubaneswar')
  const { route, requestRoute, clearRoute } = useHospitalRoute()

  const [symptomsText, setSymptomsText] = useState('')
  const [knownCondition, setKnownCondition] = useState('')
  const [requiredSpecialty, setRequiredSpecialty] = useState('')
  const [bedPreference, setBedPreference] = useState('')
  const [urgency, setUrgency] = useState<'routine' | 'urgent' | 'emergency'>('routine')
  const [accessibilityRequired, setAccessibilityRequired] = useState(false)
  const [additionalNotes, setAdditionalNotes] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [result, setResult] = useState<IntelligentCareResponse | null>(null)
  const [selectedHospitalId, setSelectedHospitalId] = useState<number | null>(null)
  const [detailHospitalId, setDetailHospitalId] = useState<number | null>(null)

  const modelInfoQuery = useQuery({
    queryKey: ['intelligent-care', 'model-info'],
    queryFn: () => intelligentCareService.getModelInfo(),
  })

  const recommendMutation = useMutation({
    mutationFn: (payload: PatientRequirementPayload) => intelligentCareService.recommend(payload),
    onSuccess: (data) => {
      setResult(data)
      setSelectedHospitalId(data.recommendations[0]?.hospital_id ?? null)
      clearRoute()
      setFormError(null)
    },
    onError: (err) => {
      setFormError(extractApiErrorMessage(err, 'Unable to analyze requirements right now.'))
    },
  })

  const mapHospitals = useMemo(
    () => (result ? result.recommendations.map(toNearbyHospital) : []),
    [result],
  )

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (
      !symptomsText.trim() &&
      !knownCondition.trim() &&
      !requiredSpecialty &&
      !bedPreference
    ) {
      setFormError(
        'Please describe your symptoms or select at least a specialty or bed category.',
      )
      return
    }
    setFormError(null)

    const payload: PatientRequirementPayload = {
      symptoms_text: symptomsText.trim() || undefined,
      known_condition: knownCondition.trim() || undefined,
      required_specialty: requiredSpecialty || undefined,
      preferred_location: location.city,
      latitude: location.source === 'geolocation' ? location.coords.lat : undefined,
      longitude: location.source === 'geolocation' ? location.coords.lon : undefined,
      bed_category_preference: (bedPreference || undefined) as
        | PatientRequirementPayload['bed_category_preference'],
      urgency,
      accessibility_required: accessibilityRequired,
      additional_notes: additionalNotes.trim() || undefined,
      max_distance_km: 50,
      limit: 10,
    }
    recommendMutation.mutate(payload)
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-teal-700">
            <BrainCircuit className="h-5 w-5" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              VaidyaX Intelligent Care Engine
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">
            Smart Hospital Care Finder
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Describe your care needs in plain language or select filters to get ranked synthetic
            hospital recommendations.
          </p>
        </div>

        {modelInfoQuery.data ? (
          <Badge tone="teal">
            {modelInfoQuery.data.inference_mode === 'ml_plus_baseline'
              ? `ML + Baseline v${modelInfoQuery.data.model_version}`
              : 'Deterministic Baseline'}
          </Badge>
        ) : null}
      </div>

      <SyntheticNotice text="Non-diagnostic navigation tool. Hospital availability, suitability scores, and operational estimates use synthetic demonstration data and are not verified in real time." />

      <div
        role="tablist"
        aria-label="Care Finder and Live Navigation"
        className="inline-flex flex-wrap gap-2 rounded-xl border border-slate-200 bg-slate-100 p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'finder'}
          onClick={() => setSearchParams({})}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'finder'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <BrainCircuit className="h-4 w-4 text-teal-700" aria-hidden="true" />
          Care Finder &amp; ML Ranking
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'navigation'}
          onClick={() => setSearchParams({ tab: 'navigation' })}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
            activeTab === 'navigation'
              ? 'bg-white text-slate-900 shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Navigation className="h-4 w-4 text-teal-700" aria-hidden="true" />
          Live Route &amp; GPS Navigation
        </button>
      </div>

      {activeTab === 'navigation' ? (
        <NavigationPage />
      ) : (
        <>
      <Card className="p-5">
        <form onSubmit={handleSubmit} className="space-y-4">
          {formError ? (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
            >
              {formError}
            </div>
          ) : null}

          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <TextareaField
                id="care-symptoms"
                label="Symptoms or care requirements (optional if specialty selected)"
                rows={2}
                placeholder="e.g. Need cardiology evaluation in Bhubaneswar, or persistent fever and cough..."
                value={symptomsText}
                onChange={(e) => setSymptomsText(e.target.value)}
              />
            </div>

            <InputField
              id="care-condition"
              label="Known condition (optional)"
              placeholder="e.g. Hypertension, asthma, fracture..."
              value={knownCondition}
              onChange={(e) => setKnownCondition(e.target.value)}
            />

            <SelectField
              id="care-specialty"
              label="Required Specialty (optional)"
              value={requiredSpecialty}
              onChange={(e) => setRequiredSpecialty(e.target.value)}
            >
              <option value="">Not sure / Any specialty</option>
              {SPECIALTIES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </SelectField>

            <SelectField
              id="care-city"
              label="Preferred Odisha City"
              value={location.city}
              onChange={(e) => setManualCity(e.target.value)}
            >
              {Object.keys(ODISHA_CITY_CENTERS).map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </SelectField>

            <SelectField
              id="care-bed"
              label="Bed Category Preference (optional)"
              value={bedPreference}
              onChange={(e) => setBedPreference(e.target.value)}
            >
              <option value="">Any available bed</option>
              <option value="General">General</option>
              <option value="ICU">ICU</option>
              <option value="Emergency">Emergency</option>
              <option value="HDU">HDU</option>
              <option value="Pediatric ICU">Pediatric ICU</option>
            </SelectField>

            <SelectField
              id="care-urgency"
              label="Urgency"
              value={urgency}
              onChange={(e) =>
                setUrgency(e.target.value as 'routine' | 'urgent' | 'emergency')
              }
            >
              <option value="routine">Routine</option>
              <option value="urgent">Urgent</option>
              <option value="emergency">Emergency</option>
            </SelectField>

            <InputField
              id="care-notes"
              label="Additional notes (optional)"
              placeholder="Any extra context..."
              value={additionalNotes}
              onChange={(e) => setAdditionalNotes(e.target.value)}
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-4">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={accessibilityRequired}
                  onChange={(e) => setAccessibilityRequired(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-teal-700"
                />
                <span>Accessibility support needed</span>
              </label>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={requestBrowserLocation}
                isLoading={location.status === 'loading'}
              >
                <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
                {location.source === 'geolocation' ? 'Using GPS Location' : 'Use My Location'}
              </Button>
            </div>

            <Button type="submit" isLoading={recommendMutation.isPending}>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Analyze &amp; Recommend Hospitals
            </Button>
          </div>
        </form>
      </Card>

      {recommendMutation.isPending ? (
        <LoadingSkeleton rows={4} />
      ) : recommendMutation.isError && !result ? (
        <ErrorState message={formError ?? 'Recommendation request failed.'} />
      ) : result ? (
        <div className="space-y-5">
          {result.emergency_escalation ? (
            <div
              role="alert"
              className="rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-950"
            >
              <div className="flex items-start gap-3">
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" aria-hidden="true" />
                <div>
                  <p className="font-semibold">
                    Emergency Safety Escalation — Call 112 Immediately
                  </p>
                  <p className="mt-1 text-xs leading-5 text-red-900">
                    {result.parsed_requirements.emergency_guidance}
                  </p>
                </div>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Evaluated <strong>{result.total_candidates_evaluated}</strong> hospitals ·{' '}
              <strong>{result.eligible_candidates}</strong> eligible · Showing top{' '}
              <strong>{result.recommendations.length}</strong>
            </span>
            <span>
              Mode: <strong>{result.inference_mode}</strong> ({result.model_version})
            </span>
          </div>

          {result.recommendations.length === 0 ? (
            <EmptyState
              title="No eligible hospitals matched all constraints"
              description="Try clearing the specific bed category or specialty filter, or selecting a broader Odisha city."
            />
          ) : (
            <div className="grid gap-6 lg:grid-cols-12">
              <div className="space-y-3 lg:col-span-5">
                {result.recommendations.map((rec, idx) => {
                  const isSelected = rec.hospital_id === selectedHospitalId
                  return (
                    <Card
                      key={rec.hospital_id}
                      className={`p-4 transition-colors ${
                        isSelected ? 'border-teal-600 ring-2 ring-teal-600/20' : ''
                      }`}
                    >
                      <div
                        role="button"
                        tabIndex={0}
                        onClick={() => setSelectedHospitalId(rec.hospital_id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault()
                            setSelectedHospitalId(rec.hospital_id)
                          }
                        }}
                        className="cursor-pointer space-y-2.5 focus:outline-none"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wider text-teal-700">
                              Rank #{idx + 1}
                            </p>
                            <h2 className="text-sm font-semibold text-slate-900">
                              {rec.hospital_name}
                            </h2>
                            <p className="text-xs text-slate-500">
                              {rec.hospital_type} · {rec.locality}, {rec.city}
                            </p>
                          </div>
                          <div className="text-right">
                            <Badge tone="teal">Score {rec.suitability_score.toFixed(1)}/100</Badge>
                            {rec.operational_probability !== null &&
                            rec.operational_probability !== undefined ? (
                              <p className="mt-1 text-[10px] text-slate-500">
                                Fit est. {(rec.operational_probability * 100).toFixed(0)}%
                              </p>
                            ) : null}
                          </div>
                        </div>

                        <div className="flex flex-wrap gap-1.5">
                          <Badge tone={bedStatusTone(rec.availability_status)}>
                            {rec.availability_status} (simulated)
                          </Badge>
                          {rec.distance_km !== null && rec.distance_km !== undefined ? (
                            <Badge tone="blue">{formatDistanceKm(rec.distance_km)}</Badge>
                          ) : null}
                          {rec.emergency_available ? (
                            <Badge tone="emerald">Emergency Ready</Badge>
                          ) : null}
                        </div>

                        <ul className="space-y-1 text-xs text-slate-700">
                          {rec.match_reasons.map((reason) => (
                            <li key={reason} className="flex items-start gap-1.5">
                              <CheckCircle2
                                className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600"
                                aria-hidden="true"
                              />
                              <span>{reason}</span>
                            </li>
                          ))}
                        </ul>

                        <div className="space-y-0.5 text-[11px] text-slate-500">
                          <p className="flex items-center gap-1">
                            <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{rec.address}</span>
                          </p>
                          <p className="flex items-center gap-1">
                            <Phone className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span>{rec.phone}</span>
                          </p>
                          <p>Updated: {formatDateTime(rec.last_updated)}</p>
                        </div>
                      </div>

                      <div className="mt-3 flex flex-wrap gap-2 border-t border-slate-100 pt-3">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setDetailHospitalId(rec.hospital_id)}
                        >
                          Quick Info
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            navigate(
                              `/patient/care-finder?tab=navigation&hospitalId=${rec.hospital_id}`,
                              {
                                state: { recommendation: rec },
                              },
                            )
                          }
                        >
                          Navigate
                        </Button>
                        <Button
                          size="sm"
                          className="flex-1"
                          onClick={() =>
                            navigate(`/patient/hospitals/${rec.hospital_id}/availability`, {
                              state: { recommendation: rec },
                            })
                          }
                        >
                          Availability &amp; Book
                        </Button>
                      </div>
                    </Card>
                  )
                })}
              </div>

              <div className="lg:col-span-7">
                <div className="lg:sticky lg:top-20">
                  <HospitalMap
                    hospitals={mapHospitals}
                    userLocation={location}
                    selectedHospitalId={selectedHospitalId}
                    route={route}
                    onSelectHospital={(h) => setSelectedHospitalId(h.id)}
                    onInspectDetails={(id) => setDetailHospitalId(id)}
                    onRequestRoute={(h) => {
                      setSelectedHospitalId(h.id)
                      void requestRoute(
                        location.coords,
                        { lat: h.latitude, lon: h.longitude },
                        h.id,
                        h.hospital_name,
                      )
                    }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      ) : null}

      <HospitalDetailModal
        hospitalId={detailHospitalId}
        onClose={() => setDetailHospitalId(null)}
      />
        </>
      )}
    </div>
  )
}
