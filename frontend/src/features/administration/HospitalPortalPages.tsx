import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BedDouble, Edit3 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'

import {
  EmptyState,
  ErrorState,
  LoadingSkeleton,
  PaginationControls,
  SyntheticNotice,
} from '@/components/feedback/StateFeedback'
import { Badge, bedStatusTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { InputField } from '@/components/ui/FormFields'
import { Modal } from '@/components/ui/Modal'
import { ConnectionStatus } from '@/features/realtime/components/ConnectionStatus'
import { useInventoryUpdates } from '@/features/realtime/hooks/useInventoryUpdates'
import { extractApiErrorMessage } from '@/lib/api-client'
import { bedService } from '@/services/bed.service'
import { dashboardService } from '@/services/dashboard.service'
import { hospitalService } from '@/services/hospital.service'
import type { BedInventory, HospitalAdminDashboardSummary } from '@/types/api'
import { formatDateTime } from '@/utils/format'

function useHospitalAdminSummary() {
  return useQuery({
    queryKey: ['dashboard', 'summary', 'hospital_admin'],
    queryFn: () => dashboardService.getSummary() as Promise<HospitalAdminDashboardSummary>,
  })
}

export function HospitalDashboardPage() {
  const query = useHospitalAdminSummary()

  if (query.isLoading) return <LoadingSkeleton rows={4} />
  if (query.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(query.error)}
        onRetry={() => void query.refetch()}
      />
    )
  }

  const data = query.data!
  if (!data.hospital) {
    return (
      <EmptyState
        title="No hospital assigned"
        description="This administrator account is not assigned to a hospital."
      />
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">{data.hospital.hospital_name}</h1>
          <p className="mt-1 text-sm text-slate-600">
            {data.hospital.hospital_code} · {data.hospital.locality}, {data.hospital.city}
          </p>
        </div>
        <Link
          to="/hospital/inventory"
          className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
        >
          <BedDouble className="h-4 w-4" aria-hidden="true" />
          Manage Bed Inventory
        </Link>
      </div>

      <SyntheticNotice text={data.data_notice} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Total Beds</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{data.total_beds ?? 0}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Occupied Beds</p>
          <p className="mt-2 text-2xl font-semibold text-slate-900">{data.occupied_beds ?? 0}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Available Beds</p>
          <p className="mt-2 text-2xl font-semibold text-teal-700">{data.available_beds ?? 0}</p>
        </Card>
        <Card className="p-5">
          <p className="text-xs font-medium text-slate-500">Last Inventory Update</p>
          <p className="mt-2 text-sm font-semibold text-slate-900">
            {formatDateTime(data.last_inventory_update)}
          </p>
        </Card>
      </div>

      <Card>
        <CardHeader title="Bed Category Breakdown" subtitle="Simulated demonstration inventory" />
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs text-slate-600">
              <tr>
                <th className="px-4 py-3 font-medium">Category</th>
                <th className="px-4 py-3 font-medium">Available</th>
                <th className="px-4 py-3 font-medium">Occupied</th>
                <th className="px-4 py-3 font-medium">Total</th>
                <th className="px-4 py-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {data.bed_categories.map((b) => (
                <tr key={b.id}>
                  <td className="px-4 py-3 font-medium text-slate-900">{b.bed_category}</td>
                  <td className="px-4 py-3 font-semibold text-teal-700">{b.available_beds}</td>
                  <td className="px-4 py-3 text-slate-600">{b.occupied_beds}</td>
                  <td className="px-4 py-3 text-slate-600">{b.total_beds}</td>
                  <td className="px-4 py-3">
                    <Badge tone={bedStatusTone(b.availability_status)}>
                      {b.availability_status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  )
}

export function HospitalInventoryPage() {
  const queryClient = useQueryClient()
  const summaryQuery = useHospitalAdminSummary()
  const hospitalId = summaryQuery.data?.hospital?.id
  const { status: wsStatus, reconnect } = useInventoryUpdates()

  const [editingBed, setEditingBed] = useState<BedInventory | null>(null)
  const [totalBeds, setTotalBeds] = useState('')
  const [occupiedBeds, setOccupiedBeds] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)

  const bedsQuery = useQuery({
    queryKey: ['hospital', 'beds', hospitalId],
    queryFn: () => hospitalService.getBeds(hospitalId!),
    enabled: Boolean(hospitalId),
  })

  const updateMutation = useMutation({
    mutationFn: (vars: { bedId: number; total: number; occupied: number }) =>
      bedService.updateHospitalBed(hospitalId!, vars.bedId, {
        total_beds: vars.total,
        occupied_beds: vars.occupied,
      }),
    onSuccess: (updated) => {
      void queryClient.invalidateQueries({ queryKey: ['hospital', 'beds', hospitalId] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'summary'] })
      setEditingBed(null)
      setFormError(null)
      setSuccessMsg(
        `Saved to database: ${updated.bed_category} now has ${updated.available_beds} available of ${updated.total_beds} (simulated demo data).`,
      )
    },
    onError: (err) => setFormError(extractApiErrorMessage(err)),
  })

  if (summaryQuery.isLoading || bedsQuery.isLoading) return <LoadingSkeleton rows={4} />
  if (summaryQuery.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(summaryQuery.error)}
        onRetry={() => void summaryQuery.refetch()}
      />
    )
  }
  if (!hospitalId) {
    return (
      <EmptyState
        title="No hospital assigned"
        description="This administrator account is not linked to a hospital."
      />
    )
  }

  const openEdit = (bed: BedInventory) => {
    setEditingBed(bed)
    setTotalBeds(String(bed.total_beds))
    setOccupiedBeds(String(bed.occupied_beds))
    setFormError(null)
  }

  const handleSave = (e: FormEvent) => {
    e.preventDefault()
    if (!editingBed) return
    const t = Number(totalBeds)
    const o = Number(occupiedBeds)
    if (!Number.isInteger(t) || !Number.isInteger(o) || t < 0 || o < 0) {
      setFormError('Bed counts must be non-negative whole numbers.')
      return
    }
    if (o > t) {
      setFormError('Occupied beds cannot exceed total beds.')
      return
    }
    setFormError(null)
    updateMutation.mutate({ bedId: editingBed.id, total: t, occupied: o })
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold text-slate-900">Bed Inventory Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Update total and occupied bed counts. Available beds and status are calculated by the
            backend.
          </p>
        </div>
        <ConnectionStatus
          status={wsStatus}
          onReconnect={reconnect}
          onManualRefresh={() => void bedsQuery.refetch()}
        />
      </div>

      <SyntheticNotice text="Hospital inventory shown in this demonstration uses simulated data and is not verified in real time with hospitals." />

      {successMsg ? (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800">
          {successMsg}
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        {(bedsQuery.data ?? []).map((bed) => (
          <Card key={bed.id} className="p-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">{bed.bed_category}</h2>
                <p className="text-xs text-slate-500">Updated {formatDateTime(bed.last_updated)}</p>
              </div>
              <Badge tone={bedStatusTone(bed.availability_status)}>{bed.availability_status}</Badge>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center text-xs">
              <div>
                <p className="text-slate-500">Total</p>
                <p className="mt-0.5 text-base font-semibold text-slate-900">{bed.total_beds}</p>
              </div>
              <div>
                <p className="text-slate-500">Occupied</p>
                <p className="mt-0.5 text-base font-semibold text-slate-900">{bed.occupied_beds}</p>
              </div>
              <div>
                <p className="text-slate-500">Available</p>
                <p className="mt-0.5 text-base font-semibold text-teal-700">{bed.available_beds}</p>
              </div>
            </div>

            <div className="mt-4">
              <Button variant="outline" size="sm" className="w-full" onClick={() => openEdit(bed)}>
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                Update Counts
              </Button>
            </div>
          </Card>
        ))}
      </div>

      <Modal
        open={editingBed !== null}
        onClose={() => setEditingBed(null)}
        title={`Update ${editingBed?.bed_category ?? ''} Inventory`}
        subtitle="Available beds and status are computed automatically on the server."
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError ? (
            <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
              {formError}
            </p>
          ) : null}

          <InputField
            id="edit-total-beds"
            label="Total Beds"
            type="number"
            min={0}
            value={totalBeds}
            onChange={(e) => setTotalBeds(e.target.value)}
          />
          <InputField
            id="edit-occupied-beds"
            label="Occupied Beds"
            type="number"
            min={0}
            value={occupiedBeds}
            onChange={(e) => setOccupiedBeds(e.target.value)}
          />

          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setEditingBed(null)}>
              Cancel
            </Button>
            <Button type="submit" isLoading={updateMutation.isPending}>
              Save Inventory
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  )
}

export function HospitalDoctorsPage() {
  const summaryQuery = useHospitalAdminSummary()
  const hospitalId = summaryQuery.data?.hospital?.id
  const [page, setPage] = useState(1)

  const doctorsQuery = useQuery({
    queryKey: ['hospital', 'doctors', hospitalId, page],
    queryFn: () => hospitalService.getDoctors(hospitalId!, page, 20),
    enabled: Boolean(hospitalId),
  })

  if (summaryQuery.isLoading || doctorsQuery.isLoading) return <LoadingSkeleton rows={3} />
  if (doctorsQuery.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(doctorsQuery.error)}
        onRetry={() => void doctorsQuery.refetch()}
      />
    )
  }

  const docs = doctorsQuery.data?.data ?? []

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Hospital Doctors</h1>
        <p className="mt-1 text-sm text-slate-600">
          Active doctors affiliated with {summaryQuery.data?.hospital?.hospital_name}.
        </p>
      </div>

      {docs.length === 0 ? (
        <EmptyState title="No doctors listed" description="No active doctors found." />
      ) : (
        <div className="space-y-4">
          <Card className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Name</th>
                  <th className="px-4 py-3 font-medium">Specialty</th>
                  <th className="px-4 py-3 font-medium">Experience</th>
                  <th className="px-4 py-3 font-medium">Mode</th>
                  <th className="px-4 py-3 font-medium">Fee</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {docs.map((d) => (
                  <tr key={d.id}>
                    <td className="px-4 py-3 font-medium text-slate-900">{d.full_name}</td>
                    <td className="px-4 py-3 text-teal-700">{d.specialization}</td>
                    <td className="px-4 py-3 text-slate-600">{d.experience_years} yrs</td>
                    <td className="px-4 py-3 text-slate-600">{d.consultation_type}</td>
                    <td className="px-4 py-3 text-slate-600">₹{d.consultation_fee}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          {doctorsQuery.data ? (
            <PaginationControls
              pagination={doctorsQuery.data.pagination}
              onPageChange={(next) => setPage(next)}
            />
          ) : null}
        </div>
      )}
    </div>
  )
}

export function HospitalProfilePage() {
  const summaryQuery = useHospitalAdminSummary()
  if (summaryQuery.isLoading) return <LoadingSkeleton rows={3} />
  if (summaryQuery.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(summaryQuery.error)}
        onRetry={() => void summaryQuery.refetch()}
      />
    )
  }

  const hosp = summaryQuery.data?.hospital
  if (!hosp) {
    return <EmptyState title="No hospital assigned" description="No hospital profile found." />
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Hospital Profile</h1>
        <p className="mt-1 text-sm text-slate-600">Read-only facility details.</p>
      </div>

      <Card>
        <CardHeader title={hosp.hospital_name} subtitle={`${hosp.hospital_code} · ${hosp.hospital_type}`} />
        <dl className="divide-y divide-slate-100 px-5 text-sm">
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Address</dt>
            <dd className="text-right font-medium text-slate-900">
              {hosp.address}, {hosp.locality}, {hosp.city}
            </dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">District / State</dt>
            <dd className="font-medium text-slate-900">
              {hosp.district}, {hosp.state} ({hosp.postal_code})
            </dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Phone</dt>
            <dd className="font-medium text-slate-900">{hosp.phone}</dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Emergency Available</dt>
            <dd>
              <Badge tone={hosp.emergency_available ? 'emerald' : 'neutral'}>
                {hosp.emergency_available ? 'Yes' : 'No'}
              </Badge>
            </dd>
          </div>
          <div className="flex justify-between py-3">
            <dt className="text-slate-500">Operating Status</dt>
            <dd>
              <Badge tone="teal">{hosp.operating_status}</Badge>
            </dd>
          </div>
        </dl>
      </Card>
    </div>
  )
}
