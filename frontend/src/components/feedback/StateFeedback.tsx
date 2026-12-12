import { AlertCircle, ChevronLeft, ChevronRight, Inbox, Info } from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@/components/ui/Button'
import type { PaginationMeta } from '@/types/api'

export function LoadingSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div
          key={i}
          className="h-24 animate-pulse rounded-xl border border-[#e3e8ee] bg-[#eef2f6]"
        />
      ))}
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#cbd5e1] bg-white px-6 py-10 text-center">
      <div className="flex h-11 w-11 items-center justify-center rounded-full bg-[#f5f7fa] text-[#536273]">
        <Inbox className="h-5 w-5" aria-hidden="true" />
      </div>
      <h3 className="mt-3 text-sm font-semibold text-[#172534]">{title}</h3>
      <p className="mt-1 max-w-md text-xs leading-5 text-[#536273]">{description}</p>
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  )
}

export function ErrorState({
  message,
  onRetry,
}: {
  message: string
  onRetry?: () => void
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-start justify-between gap-3 rounded-xl border border-[#f5ccd4] bg-[#fff1f3] p-4 sm:flex-row sm:items-center"
    >
      <div className="flex items-start gap-2.5">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#c91f42]" aria-hidden="true" />
        <div>
          <p className="text-sm font-semibold text-[#172534]">Unable to load data</p>
          <p className="text-xs text-[#c91f42]">{message}</p>
        </div>
      </div>
      {onRetry ? (
        <Button variant="outline" size="sm" onClick={onRetry}>
          Retry
        </Button>
      ) : null}
    </div>
  )
}

export function SyntheticNotice({
  text = 'Availability shown is simulated demonstration data. Please contact the hospital to verify real-world availability.',
}: {
  text?: string
}) {
  return (
    <div className="flex items-start gap-2.5 rounded-xl border border-[#f4dfb8] bg-[#fff6e5] px-4 py-3 text-xs text-[#945800]">
      <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#945800]" aria-hidden="true" />
      <span>{text}</span>
    </div>
  )
}

export function PaginationControls({
  pagination,
  onPageChange,
}: {
  pagination: PaginationMeta
  onPageChange: (page: number) => void
}) {
  if (pagination.total_pages <= 1) return null

  return (
    <div className="vx-num flex flex-wrap items-center justify-between gap-3 border-t border-[#e3e8ee] pt-4 text-xs text-[#536273]">
      <span>
        Page <strong className="text-[#172534]">{pagination.page}</strong> of{' '}
        <strong className="text-[#172534]">{pagination.total_pages}</strong> ({pagination.total_items}{' '}
        total)
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={pagination.page <= 1}
          onClick={() => onPageChange(pagination.page - 1)}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          Previous
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={pagination.page >= pagination.total_pages}
          onClick={() => onPageChange(pagination.page + 1)}
        >
          Next
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  )
}
