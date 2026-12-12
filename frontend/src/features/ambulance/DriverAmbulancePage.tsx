import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Ambulance,
  CheckCircle2,
  LocateFixed,
  Navigation,
  Power,
  Radio,
  XCircle,
} from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

import { ErrorState, LoadingSkeleton } from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField } from '@/components/ui/FormFields'
import { AmbulanceGridMap } from '@/features/ambulance/components/AmbulanceGridMap'
import { ConnectionStatus } from '@/features/realtime/components/ConnectionStatus'
import { useInventoryUpdates } from '@/features/realtime/hooks/useInventoryUpdates'
import { ambulanceService, type DriverDutyStatus } from '@/services/ambulance.service'
import { extractApiErrorMessage } from '@/lib/api-client'
import { formatDateTime } from '@/utils/format'

export function DriverAmbulancePage() {
  const queryClient = useQueryClient()
  const { status: wsStatus, reconnect } = useInventoryUpdates()

  const [gpsEnabled, setGpsEnabled] = useState(false)
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string>('GPS sharing is paused.')
  const [rejectReason, setRejectReason] = useState('')
  const [showRejectBox, setShowRejectBox] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const watchIdRef = useRef<number | null>(null)

  const missionQuery = useQuery({
    queryKey: ['driver-mission'],
    queryFn: () => ambulanceService.getDriverMission(),
    refetchInterval: 6000,
  })

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: ['driver-mission'] })
  }

  const dutyMut = useMutation({
    mutationFn: (duty: DriverDutyStatus) => ambulanceService.setDriverDuty(duty),
    onSuccess: refresh,
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  })

  const acceptMut = useMutation({
    mutationFn: (missionId: number) => ambulanceService.driverAcceptMission(missionId),
    onSuccess: refresh,
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  })

  const rejectMut = useMutation({
    mutationFn: (vars: { missionId: number; reason: string }) =>
      ambulanceService.driverRejectMission(vars.missionId, vars.reason),
    onSuccess: () => {
      setShowRejectBox(false)
      setRejectReason('')
      refresh()
    },
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  })

  const statusMut = useMutation({
    mutationFn: (vars: { missionId: number; status: string }) =>
      ambulanceService.driverUpdateStatus(vars.missionId, vars.status),
    onSuccess: refresh,
    onError: (err) => setActionError(extractApiErrorMessage(err)),
  })

  // Explicit browser GPS tracking via watchPosition
  useEffect(() => {
    if (!gpsEnabled) {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current)
        watchIdRef.current = null
      }
      return
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatusMsg('Geolocation is not supported by this browser.')
      setGpsEnabled(false)
      return
    }

    setGpsStatusMsg('Acquiring browser GPS signal...')
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const { latitude, longitude, accuracy, speed, heading } = pos.coords
        setGpsStatusMsg(
          `Live GPS active (${latitude.toFixed(4)}, ${longitude.toFixed(4)}, ±${Math.round(accuracy)}m)`,
        )
        void ambulanceService
          .driverSendLocation({
            latitude,
            longitude,
            accuracy_meters: accuracy,
            speed_kmh: speed !== null && speed >= 0 ? Math.round(speed * 3.6 * 10) / 10 : undefined,
            heading_deg: heading !== null && heading >= 0 ? heading : undefined,
          })
          .then(() => {
            refresh()
          })
          .catch(() => {
            setGpsStatusMsg('Unable to transmit GPS update; last verified coordinate preserved.')
          })
      },
      (err) => {
        setGpsStatusMsg(`GPS permission/signal issue: ${err.message}`)
        setGpsEnabled(false)
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 10000 },
    )

    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current)
        watchIdRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gpsEnabled])

  if (missionQuery.isLoading) return <LoadingSkeleton rows={4} />
  if (missionQuery.isError) {
    return (
      <ErrorState
        message="Unable to load driver dashboard."
        onRetry={() => void missionQuery.refetch()}
      />
    )
  }

  const data = missionQuery.data!
  const amb = data.ambulance
  const msn = data.mission

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Driver Header & Duty Control */}
      <Card className="space-y-3 border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-50 text-teal-800">
              <Ambulance className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-base font-bold text-slate-900">
                Driver Operations · {amb?.vehicle_code ?? 'Unassigned'}
              </h1>
              <p className="text-xs text-slate-500">
                {amb ? `${amb.ambulance_type} · ${amb.operator_name}` : 'No vehicle linked'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Badge
              tone={
                data.duty_status === 'ON_DUTY' || data.duty_status === 'ON_MISSION'
                  ? 'emerald'
                  : 'neutral'
              }
            >
              {data.duty_status}
            </Badge>
            <ConnectionStatus status={wsStatus} onReconnect={reconnect} />
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant={data.duty_status === 'ON_DUTY' ? 'primary' : 'outline'}
            onClick={() => dutyMut.mutate('ON_DUTY')}
            disabled={data.duty_status === 'ON_MISSION'}
          >
            <Power className="h-3.5 w-3.5" aria-hidden="true" />
            Go On Duty
          </Button>
          <Button
            type="button"
            size="sm"
            variant={data.duty_status === 'OFF_DUTY' ? 'danger' : 'outline'}
            onClick={() => {
              setGpsEnabled(false)
              dutyMut.mutate('OFF_DUTY')
            }}
            disabled={data.duty_status === 'ON_MISSION'}
          >
            Go Off Duty
          </Button>

          <Button
            type="button"
            size="sm"
            variant={gpsEnabled ? 'primary' : 'outline'}
            onClick={() => setGpsEnabled((prev) => !prev)}
          >
            <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
            {gpsEnabled ? 'Stop GPS Sharing' : 'Share Live GPS'}
          </Button>
        </div>

        <div className="rounded-lg bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
          <p className="flex items-center gap-1.5 font-medium text-slate-800">
            <Radio className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
            {gpsStatusMsg}
          </p>
          <p className="mt-0.5 text-slate-500">
            Last DB coordinate: {amb?.current_latitude?.toFixed(4) ?? '—'},{' '}
            {amb?.current_longitude?.toFixed(4) ?? '—'} ·{' '}
            {formatDateTime(amb?.last_location_update)}. Note: Browser GPS pauses if the device
            screen locks or tab is backgrounded.
          </p>
        </div>

        {actionError ? (
          <p role="alert" className="rounded-lg bg-red-50 p-2.5 text-xs text-red-800">
            {actionError}
          </p>
        ) : null}
      </Card>

      {/* Active Mission Card */}
      {msn ? (
        <Card className="space-y-4 border-teal-200 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Active Mission: {msn.mission_code}
              </h2>
              <p className="text-xs text-slate-600">
                Pickup: {msn.pickup_latitude.toFixed(4)}, {msn.pickup_longitude.toFixed(4)}
                {msn.destination_hospital_name
                  ? ` → Destination: ${msn.destination_hospital_name}`
                  : ''}
              </p>
            </div>
            <Badge tone="blue">{msn.mission_status}</Badge>
          </div>

          <p className="rounded-lg bg-teal-50/70 p-2.5 text-xs text-teal-950">
            {msn.assignment_reason}
          </p>

          {/* Driver Workflow Controls */}
          <div className="flex flex-wrap gap-2">
            {msn.mission_status === 'ASSIGNED' ? (
              <>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => acceptMut.mutate(msn.id)}
                  isLoading={acceptMut.isPending}
                >
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Accept Assignment
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="danger"
                  onClick={() => setShowRejectBox((v) => !v)}
                >
                  <XCircle className="h-4 w-4" aria-hidden="true" />
                  Reject Assignment
                </Button>
              </>
            ) : null}

            {msn.mission_status === 'DRIVER_ACCEPTED' ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  statusMut.mutate({ missionId: msn.id, status: 'EN_ROUTE_TO_PICKUP' })
                }
              >
                <Navigation className="h-4 w-4" aria-hidden="true" />
                Start En Route to Pickup
              </Button>
            ) : null}

            {['DISPATCHED', 'EN_ROUTE_TO_PICKUP'].includes(msn.mission_status) ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  statusMut.mutate({ missionId: msn.id, status: 'ARRIVED_AT_PICKUP' })
                }
              >
                Arrived at Pickup
              </Button>
            ) : null}

            {msn.mission_status === 'ARRIVED_AT_PICKUP' ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  statusMut.mutate({ missionId: msn.id, status: 'PATIENT_PICKED_UP' })
                }
              >
                Patient Picked Up
              </Button>
            ) : null}

            {msn.mission_status === 'PATIENT_PICKED_UP' ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  statusMut.mutate({ missionId: msn.id, status: 'EN_ROUTE_TO_HOSPITAL' })
                }
              >
                Start Hospital Journey
              </Button>
            ) : null}

            {msn.mission_status === 'EN_ROUTE_TO_HOSPITAL' ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  statusMut.mutate({ missionId: msn.id, status: 'ARRIVED_AT_HOSPITAL' })
                }
              >
                Arrived at Hospital
              </Button>
            ) : null}

            {msn.mission_status === 'ARRIVED_AT_HOSPITAL' ? (
              <Button
                type="button"
                size="sm"
                onClick={() => statusMut.mutate({ missionId: msn.id, status: 'COMPLETED' })}
              >
                Complete Mission
              </Button>
            ) : null}

            {msn.destination_hospital_id ? (
              <Link
                to={`/patient/navigation?hospitalId=${msn.destination_hospital_id}`}
                className="inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                <Navigation className="h-3.5 w-3.5 text-teal-700" aria-hidden="true" />
                Open Map Navigation
              </Link>
            ) : null}
          </div>

          {showRejectBox ? (
            <div className="space-y-2 rounded-lg border border-red-200 bg-red-50/50 p-3">
              <InputField
                id="driver-reject-reason"
                label="Rejection Reason (Required for Reassignment)"
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                placeholder="e.g., Mechanical fault / traffic block"
              />
              <Button
                type="button"
                size="sm"
                variant="danger"
                disabled={rejectReason.trim().length < 3}
                onClick={() => rejectMut.mutate({ missionId: msn.id, reason: rejectReason.trim() })}
              >
                Confirm Rejection & Reassign
              </Button>
            </div>
          ) : null}

          {amb ? (
            <AmbulanceGridMap
              ambulances={[amb]}
              activeMissions={[msn]}
              heightClassName="h-[280px]"
            />
          ) : null}
        </Card>
      ) : (
        <Card className="border-slate-200 bg-white p-6 text-center text-xs text-slate-600">
          <p className="text-sm font-semibold text-slate-900">No Active Mission Assigned</p>
          <p className="mt-1">
            Keep your status <strong>ON_DUTY</strong> and share GPS to remain eligible for CareGrid
            dispatch.
          </p>
        </Card>
      )}
    </div>
  )
}
