import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ClipboardList, LogIn, RefreshCw, X } from 'lucide-react'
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
import { SelectField, TextareaField } from '@/components/ui/FormFields'
import { Modal } from '@/components/ui/Modal'
import { ConnectionStatus } from '@/features/realtime/components/ConnectionStatus'
import { useInventoryUpdates } from '@/features/realtime/hooks/useInventoryUpdates'
import { extractApiErrorMessage } from '@/lib/api-client'
import {
  bookingService,
  type BookingRecord,
  type ReservationStatus,
} from '@/services/booking.service'
import { formatDateTime } from '@/utils/format'

type AdminAction = 'confirm' | 'reject' | 'check_in' | 'complete'

function statusTone(status: ReservationStatus) {
  switch (status) {
    case 'CONFIRMED':
    case 'COMPLETED':
      return 'emerald'
    case 'PENDING':
      return 'amber'
    case 'CHECKED_IN':
      return 'blue'
    default:
      return 'red'
  }
}

export function HospitalBookingsPage() {
  const queryClient = useQueryClient()
  const { status: wsStatus, reconnect } = useInventoryUpdates()
  const [statusFilter, setStatusFilter] = useState('')
  const [page, setPage] = useState(1)
  const [pendingAction, setPendingAction] = useState<{
    booking: BookingRecord
    action: AdminAction
  } | null>(null)
  const [adminNotes, setAdminNotes] = useState('')
  const [actionError, setActionError] = useState<string | null>(null)

  const bookingsQuery = useQuery({
    queryKey: ['hospital-bookings', statusFilter, page],
    queryFn: () =>
      bookingService.listHospitalBookings({
        status: statusFilter || undefined,
        page,
        page_size: 20,
      }),
  })

  const transitionMutation = useMutation({
    mutationFn: async (vars: { ref: string; action: AdminAction; notes?: string }) => {
      if (vars.action === 'confirm') {
        return bookingService.confirmHospitalBooking(vars.ref, vars.notes)
      }
      if (vars.action === 'reject') {
        return bookingService.rejectHospitalBooking(vars.ref, vars.notes)
      }
      if (vars.action === 'check_in') {
        return bookingService.checkInHospitalBooking(vars.ref, vars.notes)
      }
      return bookingService.completeHospitalBooking(vars.ref, vars.notes)
    },
    onSuccess: () => {
      setPendingAction(null)
      setAdminNotes('')
      setActionError(null)
      void queryClient.invalidateQueries({ queryKey: ['hospital-bookings'] })
      void queryClient.invalidateQueries({ queryKey: ['hospital', 'beds'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'summary'] })
    },
    onError: (err) => {
      setActionError(extractApiErrorMessage(err, 'Unable to update reservation status.'))
    },
  })

  if (bookingsQuery.isLoading) return <LoadingSkeleton rows={4} />
  if (bookingsQuery.isError) {
    return (
      <ErrorState
        message={extractApiErrorMessage(bookingsQuery.error)}
        onRetry={() => void bookingsQuery.refetch()}
      />
    )
  }

  const data = bookingsQuery.data!
  const summary = data.summary

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-teal-700">
            <ClipboardList className="h-5 w-5" aria-hidden="true" />
            <span className="text-xs font-semibold uppercase tracking-wider">
              Hospital Reservation Coordination
            </span>
          </div>
          <h1 className="mt-1 text-2xl font-semibold text-slate-900">Booking Requests</h1>
          <p className="mt-1 text-sm text-slate-600">
            Confirm, reject, check in, or complete synthetic bed reservation requests for your
            hospital.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <ConnectionStatus
            status={wsStatus}
            onReconnect={reconnect}
            onManualRefresh={() => void bookingsQuery.refetch()}
          />
          <Button variant="outline" size="sm" onClick={() => void bookingsQuery.refetch()}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            Refresh
          </Button>
        </div>
      </div>

      <SyntheticNotice text="Demonstration reservation queue only. Actions update the synthetic VaidyaX database and broadcast inventory updates to connected demo sessions." />

      <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <Card className="p-4">
          <p className="text-xs text-slate-500">Pending Requests</p>
          <p className="mt-1 text-2xl font-semibold text-amber-700">{summary.pending}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Confirmed</p>
          <p className="mt-1 text-2xl font-semibold text-emerald-700">{summary.confirmed}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Checked-In</p>
          <p className="mt-1 text-2xl font-semibold text-sky-700">{summary.checked_in}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Completed</p>
          <p className="mt-1 text-2xl font-semibold text-slate-900">{summary.completed}</p>
        </Card>
        <Card className="p-4">
          <p className="text-xs text-slate-500">Expired</p>
          <p className="mt-1 text-2xl font-semibold text-slate-500">{summary.expired}</p>
        </Card>
      </div>

      <Card className="p-4">
        <div className="max-w-xs">
          <SelectField
            id="admin-booking-status"
            label="Filter by Status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value)
              setPage(1)
            }}
          >
            <option value="">All statuses</option>
            <option value="PENDING">PENDING</option>
            <option value="CONFIRMED">CONFIRMED</option>
            <option value="CHECKED_IN">CHECKED_IN</option>
            <option value="COMPLETED">COMPLETED</option>
            <option value="REJECTED">REJECTED</option>
            <option value="CANCELLED">CANCELLED</option>
            <option value="EXPIRED">EXPIRED</option>
          </SelectField>
        </div>
      </Card>

      {data.data.length === 0 ? (
        <EmptyState
          title="No reservation requests"
          description="No bed reservation requests match the selected filter for your hospital."
        />
      ) : (
        <div className="space-y-4">
          <Card className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-600">
                <tr>
                  <th className="px-4 py-3 font-medium">Reference</th>
                  <th className="px-4 py-3 font-medium">Patient</th>
                  <th className="px-4 py-3 font-medium">Category</th>
                  <th className="px-4 py-3 font-medium">Requested / Expires</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                  <th className="px-4 py-3 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white text-xs">
                {data.data.map((b) => (
                  <tr key={b.booking_reference}>
                    <td className="px-4 py-3 font-semibold text-teal-800">
                      {b.booking_reference}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-900">
                        {b.patient_name ?? `Patient #${b.patient_id}`}
                      </p>
                      {b.patient_notes ? (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Note: {b.patient_notes}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-800">{b.bed_category}</td>
                    <td className="px-4 py-3 text-slate-600">
                      <p>{formatDateTime(b.requested_at)}</p>
                      {b.status === 'PENDING' ? (
                        <p className="text-[11px] text-amber-700">
                          Expires: {formatDateTime(b.expires_at)}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3">
                      <Badge tone={statusTone(b.status)}>{b.status}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {b.status === 'PENDING' ? (
                          <>
                            <Button
                              size="sm"
                              onClick={() => {
                                setActionError(null)
                                setPendingAction({ booking: b, action: 'confirm' })
                              }}
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              Confirm
                            </Button>
                            <Button
                              variant="danger"
                              size="sm"
                              onClick={() => {
                                setActionError(null)
                                setPendingAction({ booking: b, action: 'reject' })
                              }}
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                              Reject
                            </Button>
                          </>
                        ) : null}
                        {b.status === 'CONFIRMED' ? (
                          <Button
                            size="sm"
                            onClick={() => {
                              setActionError(null)
                              setPendingAction({ booking: b, action: 'check_in' })
                            }}
                          >
                            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                            Check In
                          </Button>
                        ) : null}
                        {b.status === 'CHECKED_IN' ? (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setActionError(null)
                              setPendingAction({ booking: b, action: 'complete' })
                            }}
                          >
                            Complete Visit
                          </Button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>

          <PaginationControls
            pagination={data.pagination}
            onPageChange={(next) => setPage(next)}
          />
        </div>
      )}

      <Modal
        open={pendingAction !== null}
        onClose={() => setPendingAction(null)}
        title={`Confirm Action: ${pendingAction?.action.replace('_', ' ').toUpperCase() ?? ''}`}
        subtitle={
          pendingAction
            ? `${pendingAction.booking.booking_reference} · ${pendingAction.booking.bed_category}`
            : undefined
        }
      >
        {pendingAction ? (
          <div className="space-y-4">
            {actionError ? (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
              >
                {actionError}
              </div>
            ) : null}

            <p className="text-sm text-slate-600">
              Proceed with <strong>{pendingAction.action.replace('_', ' ')}</strong> for{' '}
              <strong>{pendingAction.booking.booking_reference}</strong>? This updates the
              hospital&apos;s bed inventory atomically.
            </p>

            <TextareaField
              id="admin-action-notes"
              label="Coordinator note (optional)"
              rows={2}
              placeholder="e.g. Bed assigned in Ward B..."
              value={adminNotes}
              onChange={(e) => setAdminNotes(e.target.value)}
            />

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setPendingAction(null)}>
                Cancel
              </Button>
              <Button
                variant={pendingAction.action === 'reject' ? 'danger' : 'primary'}
                isLoading={transitionMutation.isPending}
                onClick={() =>
                  transitionMutation.mutate({
                    ref: pendingAction.booking.booking_reference,
                    action: pendingAction.action,
                    notes: adminNotes.trim() || undefined,
                  })
                }
              >
                Confirm
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  )
}
