import { LoadingSkeleton } from '@/components/feedback/StateFeedback'

export function HospitalPanelLoadingState() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading hospital discovery results">
      <LoadingSkeleton rows={4} />
    </div>
  )
}
