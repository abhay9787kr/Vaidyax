import { useQuery } from '@tanstack/react-query'
import { MapPin, Phone, Stethoscope } from 'lucide-react'
import { Link } from 'react-router-dom'

import {
  ErrorState,
  LoadingSkeleton,
  SyntheticNotice,
} from '@/components/feedback/StateFeedback'
import { Badge, bedStatusTone } from '@/components/ui/Badge'
import { Modal } from '@/components/ui/Modal'
import { extractApiErrorMessage } from '@/lib/api-client'
import { hospitalService } from '@/services/hospital.service'
import { formatDateTime } from '@/utils/format'

export function HospitalDetailModal({
  hospitalId,
  onClose,
}: {
  hospitalId: number | null
  onClose: () => void
}) {
  const detailQuery = useQuery({
    queryKey: ['hospital', 'detail', hospitalId],
    queryFn: () => hospitalService.getDetail(hospitalId!),
    enabled: hospitalId !== null,
  })

  const doctorsQuery = useQuery({
    queryKey: ['hospital', 'doctors', hospitalId],
    queryFn: () => hospitalService.getDoctors(hospitalId!, 1, 10),
    enabled: hospitalId !== null,
  })

  return (
    <Modal
      open={hospitalId !== null}
      onClose={onClose}
      title={detailQuery.data?.hospital_name ?? 'Hospital Details'}
      subtitle={
        detailQuery.data
          ? `${detailQuery.data.hospital_code} · ${detailQuery.data.hospital_type}`
          : undefined
      }
    >
      {detailQuery.isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : detailQuery.isError ? (
        <ErrorState
          message={extractApiErrorMessage(detailQuery.error)}
          onRetry={() => void detailQuery.refetch()}
        />
      ) : detailQuery.data ? (
        <div className="space-y-5">
          <SyntheticNotice text={detailQuery.data.data_notice} />

          <div className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 sm:grid-cols-2">
            <div className="flex items-start gap-2">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" aria-hidden="true" />
              <div>
                <p className="font-medium text-slate-900">{detailQuery.data.address}</p>
                <p>
                  {detailQuery.data.locality}, {detailQuery.data.city}, {detailQuery.data.district}{' '}
                  ({detailQuery.data.postal_code})
                </p>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2">
                <Phone className="h-4 w-4 text-teal-700" aria-hidden="true" />
                <span className="font-medium text-slate-900">{detailQuery.data.phone}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <Badge tone={detailQuery.data.emergency_available ? 'emerald' : 'neutral'}>
                  {detailQuery.data.emergency_available ? 'Emergency Available' : 'No Emergency'}
                </Badge>
                <Badge tone="teal">{detailQuery.data.operating_status}</Badge>
              </div>
            </div>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-slate-900">Bed Inventory (Simulated)</h3>
            <div className="mt-2 overflow-x-auto rounded-lg border border-slate-200">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 font-medium">Category</th>
                    <th className="px-3 py-2 font-medium">Available</th>
                    <th className="px-3 py-2 font-medium">Occupied</th>
                    <th className="px-3 py-2 font-medium">Total</th>
                    <th className="px-3 py-2 font-medium">Status</th>
                    <th className="px-3 py-2 font-medium">Last Updated</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 bg-white">
                  {detailQuery.data.bed_inventories.map((bed) => (
                    <tr key={bed.id}>
                      <td className="px-3 py-2 font-medium text-slate-900">{bed.bed_category}</td>
                      <td className="px-3 py-2 font-semibold text-teal-700">
                        {bed.available_beds}
                      </td>
                      <td className="px-3 py-2 text-slate-600">{bed.occupied_beds}</td>
                      <td className="px-3 py-2 text-slate-600">{bed.total_beds}</td>
                      <td className="px-3 py-2">
                        <Badge tone={bedStatusTone(bed.availability_status)}>
                          {bed.availability_status}
                        </Badge>
                      </td>
                      <td className="px-3 py-2 text-slate-500">
                        {formatDateTime(bed.last_updated)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <Stethoscope className="h-4 w-4 text-teal-700" aria-hidden="true" />
              Affiliated Doctors
            </h3>
            {doctorsQuery.isLoading ? (
              <p className="mt-2 text-xs text-slate-500">Loading doctors...</p>
            ) : doctorsQuery.data && doctorsQuery.data.data.length > 0 ? (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {doctorsQuery.data.data.map((doc) => (
                  <div
                    key={doc.id}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                  >
                    <p className="font-semibold text-slate-900">{doc.full_name}</p>
                    <p className="text-slate-600">
                      {doc.specialization} · {doc.experience_years} yrs
                    </p>
                  </div>
                ))}
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">No active doctors listed.</p>
            )}
          </div>

          <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-3">
            <Link
              to={`/patient/navigation?hospitalId=${detailQuery.data.id}`}
              onClick={onClose}
              className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Navigate to Hospital
            </Link>
            <Link
              to={`/patient/hospitals/${detailQuery.data.id}/availability`}
              onClick={onClose}
              className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-teal-700 px-4 py-2 text-sm font-medium text-white hover:bg-teal-800"
            >
              Open Availability Portal &amp; Book Bed
            </Link>
          </div>
        </div>
      ) : null}
    </Modal>
  )
}
