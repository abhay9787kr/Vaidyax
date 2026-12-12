import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Ambulance, CheckCircle2, Plus } from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { ErrorState, LoadingSkeleton } from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField, SelectField } from '@/components/ui/FormFields'
import {
  ambulanceService,
  type AmbulanceOperationalMode,
  type AmbulanceStatus,
} from '@/services/ambulance.service'
import { extractApiErrorMessage } from '@/lib/api-client'
import { formatDateTime } from '@/utils/format'

const CAPABILITY_OPTIONS = [
  { code: 'BASIC_LIFE_SUPPORT', label: 'Basic Life Support' },
  { code: 'ADVANCED_LIFE_SUPPORT', label: 'Advanced Life Support' },
  { code: 'OXYGEN_SUPPORT', label: 'Oxygen Support' },
  { code: 'DEFIBRILLATOR', label: 'Defibrillator' },
  { code: 'CARDIAC_MONITOR', label: 'Cardiac Monitor' },
  { code: 'VENTILATOR', label: 'Ventilator' },
  { code: 'STRETCHER', label: 'Stretcher' },
  { code: 'TRAINED_EMT', label: 'Trained EMT' },
]

export function AdminAmbulancePage() {
  const queryClient = useQueryClient()
  const [mode, setMode] = useState<AmbulanceOperationalMode>('live')
  const [vehicleCode, setVehicleCode] = useState('')
  const [regNumber, setRegNumber] = useState('')
  const [ambType, setAmbType] = useState('ALS')
  const [operatorName, setOperatorName] = useState('')
  const [selectedCaps, setSelectedCaps] = useState<string[]>([
    'BASIC_LIFE_SUPPORT',
    'ADVANCED_LIFE_SUPPORT',
    'OXYGEN_SUPPORT',
    'STRETCHER',
  ])
  const [formError, setFormError] = useState<string | null>(null)

  const fleetQuery = useQuery({
    queryKey: ['ambulance-grid', 'admin-fleet', mode],
    queryFn: () => ambulanceService.listFleet(mode),
  })

  const missionsQuery = useQuery({
    queryKey: ['ambulance-grid', 'admin-missions', mode],
    queryFn: () => ambulanceService.listMissions(mode, true),
  })

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ['ambulance-grid'] })
  }

  const createMut = useMutation({
    mutationFn: () =>
      ambulanceService.createAmbulance({
        vehicle_code: vehicleCode.trim(),
        registration_number: regNumber.trim(),
        ambulance_type: ambType,
        operator_name: operatorName.trim(),
        current_latitude: 20.2961,
        current_longitude: 85.8245,
        capability_codes: selectedCaps,
        is_simulation: mode === 'simulation',
      }),
    onSuccess: () => {
      setVehicleCode('')
      setRegNumber('')
      setOperatorName('')
      setFormError(null)
      invalidate()
    },
    onError: (err) => setFormError(extractApiErrorMessage(err)),
  })

  const updateStatusMut = useMutation({
    mutationFn: (vars: { id: number; status: AmbulanceStatus }) =>
      ambulanceService.updateAmbulance(vars.id, { operational_status: vars.status }),
    onSuccess: invalidate,
  })

  const confirmHandoverMut = useMutation({
    mutationFn: (missionId: number) =>
      ambulanceService.updateMissionStatus(
        missionId,
        'COMPLETED',
        'Hospital handover confirmed via Admin portal',
      ),
    onSuccess: invalidate,
  })

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setFormError(null)
    createMut.mutate()
  }

  const toggleCap = (code: string) => {
    setSelectedCaps((prev) =>
      prev.includes(code) ? prev.filter((c) => c !== code) : [...prev, code],
    )
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            Ambulance Fleet & Hospital Coordination
          </h1>
          <p className="text-xs text-slate-600">
            Register vehicles, manage verified fleet capabilities, and confirm hospital handovers.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setMode('live')}
            className={`rounded-md px-3 py-1 font-medium ${
              mode === 'live' ? 'bg-teal-700 text-white' : 'text-slate-600'
            }`}
          >
            Live Fleet
          </button>
          <button
            type="button"
            onClick={() => setMode('simulation')}
            className={`rounded-md px-3 py-1 font-medium ${
              mode === 'simulation' ? 'bg-teal-700 text-white' : 'text-slate-600'
            }`}
          >
            Simulation Fleet
          </button>
        </div>
      </div>

      {/* Incoming Hospital Missions */}
      {missionsQuery.data && missionsQuery.data.length > 0 ? (
        <Card className="space-y-3 border-teal-200 bg-white p-4">
          <h2 className="text-sm font-bold text-slate-900">
            Incoming & Active Ambulance Missions ({missionsQuery.data.length})
          </h2>
          <div className="grid gap-3 md:grid-cols-2">
            {missionsQuery.data.map((m) => (
              <div
                key={m.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 p-3 text-xs"
              >
                <div>
                  <p className="font-semibold text-slate-900">
                    {m.mission_code} · {m.vehicle_code}
                  </p>
                  <p className="text-slate-600">
                    Status: {m.mission_status} · Destination:{' '}
                    {m.destination_hospital_name ?? 'Unassigned'}
                  </p>
                </div>
                {m.mission_status === 'ARRIVED_AT_HOSPITAL' ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => confirmHandoverMut.mutate(m.id)}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Confirm Handover
                  </Button>
                ) : (
                  <Badge tone="blue">{m.mission_status}</Badge>
                )}
              </div>
            ))}
          </div>
        </Card>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-12 lg:items-start">
        {/* Register Ambulance */}
        <Card className="space-y-3 border-slate-200 bg-white p-4 lg:col-span-4">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Plus className="h-4 w-4 text-teal-700" aria-hidden="true" />
            Register Ambulance ({mode.toUpperCase()})
          </h2>
          <form onSubmit={handleSubmit} className="space-y-3">
            <InputField
              id="reg-veh-code"
              label="Vehicle Code"
              placeholder="AMB-OD-009"
              value={vehicleCode}
              onChange={(e) => setVehicleCode(e.target.value)}
              required
            />
            <InputField
              id="reg-num"
              label="Registration Number"
              placeholder="OD-02-VA-2009"
              value={regNumber}
              onChange={(e) => setRegNumber(e.target.value)}
              required
            />
            <SelectField
              id="reg-type"
              label="Ambulance Type"
              value={ambType}
              onChange={(e) => setAmbType(e.target.value)}
            >
              <option value="BLS">BLS</option>
              <option value="ALS">ALS</option>
              <option value="ICU_CRITICAL">ICU Critical</option>
              <option value="NEONATAL">Neonatal</option>
              <option value="PATIENT_TRANSPORT">Patient Transport</option>
            </SelectField>
            <InputField
              id="reg-operator"
              label="Operator / Hospital Unit"
              placeholder="VaidyaX Demo Unit"
              value={operatorName}
              onChange={(e) => setOperatorName(e.target.value)}
              required
            />
            <div className="space-y-1">
              <p className="text-xs font-medium text-slate-700">Verified Capabilities</p>
              <div className="flex flex-wrap gap-1.5">
                {CAPABILITY_OPTIONS.map((cap) => (
                  <button
                    key={cap.code}
                    type="button"
                    onClick={() => toggleCap(cap.code)}
                    className={`rounded border px-2 py-1 text-[11px] ${
                      selectedCaps.includes(cap.code)
                        ? 'border-teal-700 bg-teal-50 text-teal-900'
                        : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {cap.label}
                  </button>
                ))}
              </div>
            </div>

            {formError ? (
              <p role="alert" className="text-xs text-red-700">
                {formError}
              </p>
            ) : null}

            <Button type="submit" className="w-full" isLoading={createMut.isPending}>
              <Ambulance className="h-4 w-4" aria-hidden="true" />
              Add Vehicle
            </Button>
          </form>
        </Card>

        {/* Fleet Table */}
        <Card className="border-slate-200 bg-white p-4 lg:col-span-8">
          <h2 className="mb-3 text-sm font-bold text-slate-900">
            Registered Fleet ({fleetQuery.data?.data.length ?? 0})
          </h2>
          {fleetQuery.isLoading ? (
            <LoadingSkeleton rows={4} />
          ) : fleetQuery.isError ? (
            <ErrorState message="Failed to load fleet." onRetry={() => void fleetQuery.refetch()} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Vehicle</th>
                    <th className="py-2 pr-3">Type</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Last GPS</th>
                    <th className="py-2">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {fleetQuery.data?.data.map((amb) => (
                    <tr key={amb.id}>
                      <td className="py-2 pr-3">
                        <p className="font-semibold text-slate-900">{amb.vehicle_code}</p>
                        <p className="text-[11px] text-slate-500">{amb.operator_name}</p>
                      </td>
                      <td className="py-2 pr-3">{amb.ambulance_type}</td>
                      <td className="py-2 pr-3">
                        <Badge tone={amb.operational_status === 'AVAILABLE' ? 'emerald' : 'blue'}>
                          {amb.operational_status}
                        </Badge>
                      </td>
                      <td className="py-2 pr-3 text-[11px] text-slate-500">
                        {formatDateTime(amb.last_location_update)}
                      </td>
                      <td className="py-2">
                        <select
                          aria-label={`Status for ${amb.vehicle_code}`}
                          value={amb.operational_status}
                          onChange={(e) =>
                            updateStatusMut.mutate({
                              id: amb.id,
                              status: e.target.value as AmbulanceStatus,
                            })
                          }
                          className="rounded border border-slate-300 px-2 py-1 text-[11px]"
                        >
                          <option value="AVAILABLE">AVAILABLE</option>
                          <option value="MAINTENANCE">MAINTENANCE</option>
                          <option value="OFFLINE">OFFLINE</option>
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}
