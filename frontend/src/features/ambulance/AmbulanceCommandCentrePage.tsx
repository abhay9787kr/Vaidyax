import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Activity,
  Ambulance,
  CheckCircle2,
  LocateFixed,
  Pause,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  ShieldAlert,
  Siren,
  Trash2,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'

import { EmptyState, ErrorState, LoadingSkeleton } from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { useAuth } from '@/features/authentication/AuthContext'
import { AmbulanceGridMap } from '@/features/ambulance/components/AmbulanceGridMap'
import { ConnectionStatus } from '@/features/realtime/components/ConnectionStatus'
import { useInventoryUpdates } from '@/features/realtime/hooks/useInventoryUpdates'
import {
  ambulanceService,
  type AmbulanceIncident,
  type AmbulanceItem,
  type AmbulanceOperationalMode,
  type DispatchCandidate,
} from '@/services/ambulance.service'
import { hospitalService } from '@/services/hospital.service'
import { formatDateTime } from '@/utils/format'

const STATUS_TABS = [
  'ALL',
  'AVAILABLE',
  'ASSIGNED',
  'EN_ROUTE',
  'ON_SCENE',
  'TRANSPORTING',
  'OFFLINE',
] as const

function statusTone(status: string): 'emerald' | 'blue' | 'amber' | 'neutral' | 'red' {
  switch (status) {
    case 'AVAILABLE':
      return 'emerald'
    case 'ASSIGNED':
    case 'EN_ROUTE':
    case 'TRANSPORTING':
      return 'blue'
    case 'ON_SCENE':
      return 'amber'
    case 'CRITICAL':
      return 'red'
    default:
      return 'neutral'
  }
}

export function AmbulanceCommandCentrePage() {
  const { user } = useAuth()
  const queryClient = useQueryClient()
  const { status: wsStatus, reconnect } = useInventoryUpdates()

  const isDispatcher = user?.role === 'platform_admin' || user?.role === 'hospital_admin'
  const [mode, setMode] = useState<AmbulanceOperationalMode>('simulation')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [leftTab, setLeftTab] = useState<'fleet' | 'incidents'>('fleet')
  const [selectedAmbulance, setSelectedAmbulance] = useState<AmbulanceItem | null>(null)
  const [selectedIncident, setSelectedIncident] = useState<AmbulanceIncident | null>(null)
  const [fitTrigger, setFitTrigger] = useState(0)
  const autoStartedRef = useRef(false)

  const simStatusQuery = useQuery({
    queryKey: ['ambulance-grid', 'sim-status'],
    queryFn: () => ambulanceService.getSimulationStatus(),
    refetchInterval: mode === 'simulation' ? 2000 : false,
  })

  const simActive = Boolean(simStatusQuery.data?.running && !simStatusQuery.data?.paused)

  const fleetQuery = useQuery({
    queryKey: ['ambulance-grid', 'fleet', mode, statusFilter],
    queryFn: () => ambulanceService.listFleet(mode, statusFilter === 'ALL' ? undefined : statusFilter),
    refetchInterval: mode === 'simulation' && simActive ? 1500 : 10000,
  })

  const metricsQuery = useQuery({
    queryKey: ['ambulance-grid', 'metrics', mode],
    queryFn: () => ambulanceService.getMetrics(mode),
    refetchInterval: mode === 'simulation' && simActive ? 2000 : 10000,
  })

  const incidentsQuery = useQuery({
    queryKey: ['ambulance-grid', 'incidents', mode],
    queryFn: () => ambulanceService.listIncidents(mode),
    refetchInterval: mode === 'simulation' && simActive ? 2000 : 10000,
  })

  const activeMissionsQuery = useQuery({
    queryKey: ['ambulance-grid', 'missions', mode],
    queryFn: () => ambulanceService.listMissions(mode, true),
    refetchInterval: mode === 'simulation' && simActive ? 2000 : 10000,
  })

  const hospitalsQuery = useQuery({
    queryKey: ['hospitals', 'nearby', 20.2961, 85.8245, 50],
    queryFn: () =>
      hospitalService.nearby({
        latitude: 20.2961,
        longitude: 85.8245,
        radius_km: 50,
        page_size: 20,
      }),
  })

  const incidentAnalysisQuery = useQuery({
    queryKey: ['ambulance-grid', 'analysis', selectedIncident?.id],
    queryFn: () => ambulanceService.analyzeIncident(selectedIncident!.id),
    enabled: Boolean(selectedIncident && isDispatcher),
  })

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: ['ambulance-grid'] })
  }

  const startSim = useMutation({
    mutationFn: () => ambulanceService.startSimulation(),
    onSuccess: invalidateAll,
  })

  // Auto-start simulation once on initial Command Centre visit so fleet movement is immediately visible
  useEffect(() => {
    if (
      isDispatcher &&
      mode === 'simulation' &&
      simStatusQuery.data &&
      !simStatusQuery.data.running &&
      !simStatusQuery.data.paused &&
      !autoStartedRef.current
    ) {
      autoStartedRef.current = true
      startSim.mutate()
    }
  }, [isDispatcher, mode, simStatusQuery.data, startSim])
  const pauseSim = useMutation({
    mutationFn: () => ambulanceService.pauseSimulation(),
    onSuccess: invalidateAll,
  })
  const resumeSim = useMutation({
    mutationFn: () => ambulanceService.resumeSimulation(),
    onSuccess: invalidateAll,
  })
  const resetSim = useMutation({
    mutationFn: () => ambulanceService.resetSimulation(),
    onSuccess: () => {
      setSelectedIncident(null)
      setSelectedAmbulance(null)
      invalidateAll()
    },
  })
  const speedSim = useMutation({
    mutationFn: (spd: 1 | 2 | 5 | 10) => ambulanceService.setSimulationSpeed(spd),
    onSuccess: invalidateAll,
  })
  const genIncident = useMutation({
    mutationFn: () => ambulanceService.generateSimulatedIncident(),
    onSuccess: (tracking) => {
      setSelectedIncident(tracking.incident)
      setLeftTab('incidents')
      invalidateAll()
    },
  })
  const clearCompleted = useMutation({
    mutationFn: () => ambulanceService.clearCompletedSimulation(),
    onSuccess: invalidateAll,
  })
  const assignMut = useMutation({
    mutationFn: (vars: { incidentId: number; ambulanceId?: number; hospitalId?: number }) =>
      ambulanceService.assignAmbulance(vars.incidentId, {
        ambulance_id: vars.ambulanceId,
        destination_hospital_id: vars.hospitalId,
      }),
    onSuccess: (tracking) => {
      setSelectedIncident(tracking.incident)
      invalidateAll()
    },
  })
  const reassignMut = useMutation({
    mutationFn: (vars: { incidentId: number; ambulanceId?: number }) =>
      ambulanceService.reassignAmbulance(vars.incidentId, { ambulance_id: vars.ambulanceId }),
    onSuccess: (tracking) => {
      setSelectedIncident(tracking.incident)
      invalidateAll()
    },
  })

  const ambulances = fleetQuery.data?.data ?? []
  const incidents = incidentsQuery.data ?? []
  const activeMissions = useMemo(
    () => activeMissionsQuery.data ?? [],
    [activeMissionsQuery.data],
  )
  const metrics = metricsQuery.data
  const simStatus = simStatusQuery.data

  const activeMissionForSelectedAmb = useMemo(
    () =>
      selectedAmbulance
        ? activeMissions.find((m) => m.ambulance_id === selectedAmbulance.id) ?? null
        : null,
    [selectedAmbulance, activeMissions],
  )

  return (
    <div className="space-y-4">
      {/* Top Mode & Command Bar */}
      <Card className="border-slate-200 bg-white p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-800">
              <Ambulance className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-bold text-slate-900">
                  VaidyaX Ambulance Grid
                </h1>
                <Badge tone={mode === 'simulation' ? 'amber' : 'emerald'}>
                  {mode === 'simulation'
                    ? 'SIMULATION MODE — SYNTHETIC DATA'
                    : 'LIVE OPERATIONS — AUTHENTICATED VEHICLE DATA'}
                </Badge>
              </div>
              <p className="text-xs text-slate-500">
                CareGrid city-wide dispatch intelligence · Nearest ≠ Fastest · Fastest Appropriate Care
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isDispatcher ? (
              <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode('simulation')
                    setSelectedAmbulance(null)
                    setSelectedIncident(null)
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    mode === 'simulation' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Simulation
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('live')
                    setSelectedAmbulance(null)
                    setSelectedIncident(null)
                  }}
                  className={`rounded-md px-2.5 py-1 font-medium ${
                    mode === 'live' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
                  }`}
                >
                  Live Ops
                </button>
              </div>
            ) : null}

            <ConnectionStatus status={wsStatus} onReconnect={reconnect} />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setFitTrigger((t) => t + 1)}
            >
              <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
              Fit Fleet
            </Button>
          </div>
        </div>

        {/* Simulation Controls (Admin/Dispatcher only, Simulation Mode only) */}
        {mode === 'simulation' && isDispatcher ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              {!simStatus?.running ? (
                <Button
                  type="button"
                  size="sm"
                  onClick={() => startSim.mutate()}
                  isLoading={startSim.isPending}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Start Simulation
                </Button>
              ) : simStatus.paused ? (
                <Button type="button" size="sm" onClick={() => resumeSim.mutate()}>
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Resume
                </Button>
              ) : (
                <Button type="button" variant="outline" size="sm" onClick={() => pauseSim.mutate()}>
                  <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                  Pause
                </Button>
              )}

              <Button type="button" variant="outline" size="sm" onClick={() => resetSim.mutate()}>
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reset
              </Button>

              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => genIncident.mutate()}
                isLoading={genIncident.isPending}
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Generate Emergency
              </Button>

              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => clearCompleted.mutate()}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear Completed
              </Button>
            </div>

            <div className="flex items-center gap-1.5 text-xs">
              <span className="text-slate-500">Speed:</span>
              {([1, 2, 5, 10] as const).map((spd) => (
                <button
                  key={spd}
                  type="button"
                  onClick={() => speedSim.mutate(spd)}
                  className={`rounded-md border px-2 py-0.5 font-medium ${
                    simStatus?.speed_multiplier === spd
                      ? 'border-teal-700 bg-teal-50 text-teal-800'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {spd}x
                </button>
              ))}
              <span className="ml-2 text-[11px] text-slate-400">
                Tick #{simStatus?.tick_count ?? 0}
              </span>
            </div>
          </div>
        ) : null}
      </Card>

      {/* Main 3-Column Command Centre */}
      <div className="grid gap-4 lg:grid-cols-12 lg:items-start">
        {/* Left Sidebar: Fleet & Incident Queue */}
        <Card className="space-y-3 border-slate-200 bg-white p-3 lg:col-span-3">
          <div className="grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1 text-xs">
            <button
              type="button"
              onClick={() => setLeftTab('fleet')}
              className={`rounded-md py-1.5 font-semibold ${
                leftTab === 'fleet' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Fleet ({ambulances.length})
            </button>
            <button
              type="button"
              onClick={() => setLeftTab('incidents')}
              className={`rounded-md py-1.5 font-semibold ${
                leftTab === 'incidents' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600'
              }`}
            >
              Incidents ({incidents.length})
            </button>
          </div>

          {leftTab === 'fleet' ? (
            <>
              <div className="flex flex-wrap gap-1">
                {STATUS_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setStatusFilter(tab)}
                    className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                      statusFilter === tab
                        ? 'bg-teal-700 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              {fleetQuery.isLoading ? (
                <LoadingSkeleton rows={4} />
              ) : fleetQuery.isError ? (
                <ErrorState message="Failed to load fleet." onRetry={() => void fleetQuery.refetch()} />
              ) : ambulances.length === 0 ? (
                <EmptyState title="No vehicles" description="No ambulances match this filter." />
              ) : (
                <div className="max-h-[460px] space-y-2 overflow-y-auto pr-1">
                  {ambulances.map((amb) => (
                    <button
                      key={amb.id}
                      type="button"
                      onClick={() => {
                        setSelectedAmbulance(amb)
                        setSelectedIncident(null)
                      }}
                      className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors ${
                        selectedAmbulance?.id === amb.id
                          ? 'border-teal-700 bg-teal-50/60'
                          : 'border-slate-200 bg-white hover:bg-slate-50'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-900">{amb.vehicle_code}</span>
                        <Badge tone={statusTone(amb.operational_status)}>
                          {amb.operational_status}
                        </Badge>
                      </div>
                      <p className="mt-0.5 text-[11px] text-slate-600">
                        {amb.ambulance_type} · {amb.operator_name}
                      </p>
                      {amb.is_gps_stale ? (
                        <p className="mt-0.5 text-[10px] font-medium text-amber-700">
                          GPS signal stale
                        </p>
                      ) : null}
                    </button>
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="max-h-[490px] space-y-2 overflow-y-auto pr-1">
              {incidents.length === 0 ? (
                <EmptyState title="No incidents" description="No active or recent incidents." />
              ) : (
                incidents.map((inc) => (
                  <button
                    key={inc.id}
                    type="button"
                    onClick={() => {
                      setSelectedIncident(inc)
                      setSelectedAmbulance(null)
                    }}
                    className={`w-full rounded-lg border p-2.5 text-left text-xs transition-colors ${
                      selectedIncident?.id === inc.id
                        ? 'border-red-700 bg-red-50/40'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-slate-900">{inc.incident_code}</span>
                      <Badge tone={inc.priority === 'CRITICAL' ? 'red' : 'amber'}>
                        {inc.priority}
                      </Badge>
                    </div>
                    <p className="mt-0.5 text-[11px] font-medium text-slate-700">
                      {inc.emergency_category}
                    </p>
                    <p className="text-[11px] text-slate-500">Status: {inc.incident_status}</p>
                  </button>
                ))
              )}
            </div>
          )}
        </Card>

        {/* Central Dominant Map */}
        <div className="lg:col-span-6">
          <AmbulanceGridMap
            ambulances={ambulances}
            incidents={incidents}
            hospitals={hospitalsQuery.data?.data ?? []}
            activeMissions={activeMissions}
            selectedAmbulanceId={selectedAmbulance?.id ?? null}
            selectedIncidentId={selectedIncident?.id ?? null}
            onSelectAmbulance={(amb) => {
              setSelectedAmbulance(amb)
              setSelectedIncident(null)
            }}
            onSelectIncident={(inc) => {
              setSelectedIncident(inc)
              setSelectedAmbulance(null)
            }}
            fitTrigger={fitTrigger}
          />
        </div>

        {/* Right Info & Dispatch Panel */}
        <Card className="space-y-3 border-slate-200 bg-white p-3.5 lg:col-span-3">
          {selectedAmbulance ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {selectedAmbulance.vehicle_code}
                  </h2>
                  <p className="text-slate-500">{selectedAmbulance.operator_name}</p>
                </div>
                <Badge tone={statusTone(selectedAmbulance.operational_status)}>
                  {selectedAmbulance.operational_status}
                </Badge>
              </div>

              <div className="space-y-1 rounded-lg bg-slate-50 p-2.5 text-[11px]">
                <p>
                  <strong>Type:</strong> {selectedAmbulance.ambulance_type}
                </p>
                {selectedAmbulance.registration_number ? (
                  <p>
                    <strong>Reg:</strong> {selectedAmbulance.registration_number}
                  </p>
                ) : null}
                {selectedAmbulance.driver ? (
                  <p>
                    <strong>Driver:</strong> {selectedAmbulance.driver.full_name} (
                    {selectedAmbulance.driver.duty_status})
                  </p>
                ) : null}
                <p>
                  <strong>GPS:</strong>{' '}
                  {selectedAmbulance.current_latitude?.toFixed(4)},{' '}
                  {selectedAmbulance.current_longitude?.toFixed(4)}
                </p>
                <p>
                  <strong>Last Update:</strong>{' '}
                  {formatDateTime(selectedAmbulance.last_location_update)}
                </p>
              </div>

              <div>
                <p className="mb-1 font-semibold text-slate-800">Verified Fleet Capabilities</p>
                <div className="flex flex-wrap gap-1">
                  {selectedAmbulance.capabilities.map((cap) => (
                    <Badge key={cap.capability_code} tone="neutral">
                      {cap.label}
                    </Badge>
                  ))}
                </div>
              </div>

              {activeMissionForSelectedAmb ? (
                <div className="space-y-1 rounded-lg border border-teal-200 bg-teal-50/70 p-2.5 text-[11px]">
                  <p className="font-semibold text-teal-950">
                    Active Mission: {activeMissionForSelectedAmb.mission_code}
                  </p>
                  <p>Status: {activeMissionForSelectedAmb.mission_status}</p>
                  {activeMissionForSelectedAmb.destination_hospital_name ? (
                    <p>Destination: {activeMissionForSelectedAmb.destination_hospital_name}</p>
                  ) : null}
                  {activeMissionForSelectedAmb.estimated_duration_min ? (
                    <p>
                      Est. Time: ~{activeMissionForSelectedAmb.estimated_duration_min} min (
                      {activeMissionForSelectedAmb.estimated_distance_km} km)
                    </p>
                  ) : null}
                  <p className="text-teal-900">{activeMissionForSelectedAmb.assignment_reason}</p>
                </div>
              ) : null}
            </div>
          ) : selectedIncident ? (
            <div className="space-y-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">
                    {selectedIncident.incident_code}
                  </h2>
                  <p className="text-slate-600">{selectedIncident.emergency_category}</p>
                </div>
                <Badge tone={selectedIncident.priority === 'CRITICAL' ? 'red' : 'amber'}>
                  {selectedIncident.priority}
                </Badge>
              </div>

              <div className="rounded-lg bg-slate-50 p-2.5 text-[11px] space-y-1">
                <p>
                  <strong>Status:</strong> {selectedIncident.incident_status}
                </p>
                <p>
                  <strong>Pickup:</strong> {selectedIncident.latitude.toFixed(4)},{' '}
                  {selectedIncident.longitude.toFixed(4)}
                </p>
                <p>
                  <strong>Requested:</strong> {formatDateTime(selectedIncident.requested_at)}
                </p>
                {selectedIncident.description ? <p>{selectedIncident.description}</p> : null}
              </div>

              {isDispatcher && incidentAnalysisQuery.data ? (
                <div className="space-y-2.5">
                  <div>
                    <p className="mb-1 font-semibold text-slate-800">
                      Top Dispatch Candidates
                    </p>
                    <div className="max-h-44 space-y-1.5 overflow-y-auto">
                      {(incidentAnalysisQuery.data.candidates as DispatchCandidate[])
                        .filter((c) => c.eligible)
                        .slice(0, 4)
                        .map((cand) => (
                          <div
                            key={cand.ambulance_id}
                            className="rounded border border-slate-200 p-2 text-[11px]"
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-semibold">{cand.vehicle_code}</span>
                              <span className="font-bold text-teal-700">
                                {cand.total_score.toFixed(1)}/100
                              </span>
                            </div>
                            <p className="text-slate-600">
                              {cand.ambulance_type} · ~{cand.estimated_duration_min} min (
                              {cand.estimated_distance_km} km)
                            </p>
                            {!selectedIncident.assigned_mission_id ? (
                              <Button
                                type="button"
                                size="sm"
                                className="mt-1.5 w-full"
                                onClick={() =>
                                  assignMut.mutate({
                                    incidentId: selectedIncident.id,
                                    ambulanceId: cand.ambulance_id,
                                  })
                                }
                              >
                                Assign {cand.vehicle_code}
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                className="mt-1.5 w-full"
                                onClick={() =>
                                  reassignMut.mutate({
                                    incidentId: selectedIncident.id,
                                    ambulanceId: cand.ambulance_id,
                                  })
                                }
                              >
                                Reassign to {cand.vehicle_code}
                              </Button>
                            )}
                          </div>
                        ))}
                    </div>
                  </div>

                  <div>
                    <p className="mb-1 font-semibold text-slate-800">
                      CareGrid Hospital Recommendations
                    </p>
                    <div className="max-h-36 space-y-1.5 overflow-y-auto">
                      {incidentAnalysisQuery.data.recommended_hospitals.slice(0, 3).map((h) => (
                        <div
                          key={h.hospital_id}
                          className="rounded border border-slate-200 bg-slate-50 p-2 text-[11px]"
                        >
                          <p className="font-semibold text-slate-900">{h.hospital_name}</p>
                          <p className="text-slate-600">
                            Score {h.suitability_score} · ~{h.estimated_duration_min} min ·{' '}
                            {h.available_beds_total} synthetic beds
                          </p>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          ) : (
            <div className="space-y-2 text-xs text-slate-600">
              <div className="flex items-center gap-2 font-semibold text-slate-900">
                <Activity className="h-4 w-4 text-teal-700" />
                CareGrid Operations Inspector
              </div>
              <p>
                Click any ambulance or emergency incident on the map or sidebar to inspect real-time
                GPS telemetry, verified capabilities, dispatch scoring, and hospital coordination.
              </p>
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-[11px]">
                <p className="font-semibold text-slate-800">Active Missions: {activeMissions.length}</p>
                <p className="mt-1 text-slate-500">
                  Routes use public OSRM estimates without live traffic. Synthetic bed counts do not
                  represent emergency department acceptance.
                </p>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Bottom Compact Operational Statistics */}
      {metrics ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {[
            { label: 'Total Fleet', val: metrics.total_ambulances, icon: Ambulance },
            { label: 'Available', val: metrics.available_ambulances, icon: CheckCircle2 },
            { label: 'Assigned', val: metrics.assigned_ambulances, icon: ShieldAlert },
            { label: 'En Route', val: metrics.en_route_ambulances, icon: RefreshCw },
            { label: 'On Scene', val: metrics.on_scene_ambulances, icon: Siren },
            { label: 'Transporting', val: metrics.transporting_ambulances, icon: Activity },
            { label: 'Active Incidents', val: metrics.active_incidents, icon: Siren },
            {
              label: 'Avg Est. ETA',
              val:
                metrics.average_estimated_response_minutes !== null &&
                metrics.average_estimated_response_minutes !== undefined
                  ? `${metrics.average_estimated_response_minutes}m`
                  : '—',
              icon: Activity,
            },
          ].map((stat) => {
            const Icon = stat.icon
            return (
              <Card key={stat.label} className="border-slate-200 bg-white p-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{stat.label}</span>
                  <Icon className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                </div>
                <p className="mt-1 text-lg font-bold text-slate-900">{stat.val}</p>
              </Card>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
