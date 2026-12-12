import { useQuery } from '@tanstack/react-query'
import { BedDouble, Building2, Stethoscope, Users } from 'lucide-react'

import { ErrorState, LoadingSkeleton, SyntheticNotice } from '@/components/feedback/StateFeedback'
import { Badge } from '@/components/ui/Badge'
import { Card } from '@/components/ui/Card'
import { extractApiErrorMessage } from '@/lib/api-client'
import { dashboardService } from '@/services/dashboard.service'
import type { PlatformAdminDashboardSummary } from '@/types/api'

export function AdminDashboardPage() {
  const query = useQuery({
    queryKey: ['dashboard', 'summary', 'platform_admin'],
    queryFn: () => dashboardService.getSummary() as Promise<PlatformAdminDashboardSummary>,
  })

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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#172534] sm:text-3xl">
            Platform Overview
          </h1>
          <p className="mt-1 text-sm text-[#536273]">
            Aggregated metrics from the VaidyaX synthetic demonstration database.
          </p>
        </div>
        <Badge tone="amber">{data.dataset_status}</Badge>
      </div>

      <SyntheticNotice text={data.data_notice} />

      <div className="vx-num grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-5">
          <div className="flex items-center justify-between text-[#536273]">
            <span className="text-xs font-medium">Synthetic Hospitals</span>
            <Building2 className="h-4 w-4 text-[#087f78]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#172534]">{data.total_hospitals}</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-[#536273]">
            <span className="text-xs font-medium">Doctors</span>
            <Stethoscope className="h-4 w-4 text-[#087f78]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#172534]">{data.total_doctors}</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-[#536273]">
            <span className="text-xs font-medium">Patients</span>
            <Users className="h-4 w-4 text-[#087f78]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#172534]">{data.total_patients}</p>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between text-[#536273]">
            <span className="text-xs font-medium">Available / Total Beds</span>
            <BedDouble className="h-4 w-4 text-[#087f78]" aria-hidden="true" />
          </div>
          <p className="mt-2 text-2xl font-bold text-[#087f78]">
            {data.total_available_beds}{' '}
            <span className="text-sm font-normal text-[#536273]">
              / {data.total_bed_inventory}
            </span>
          </p>
        </Card>
      </div>
    </div>
  )
}
