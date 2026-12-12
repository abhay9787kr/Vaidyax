import { RefreshCw, Wifi, WifiOff } from 'lucide-react'

import { Button } from '@/components/ui/Button'
import type { ConnectionState } from '@/features/realtime/types/realtime.types'

export function ConnectionStatus({
  status,
  onManualRefresh,
  onReconnect,
}: {
  status: ConnectionState
  onManualRefresh?: () => void
  onReconnect?: () => void
}) {
  if (status === 'connected') {
    return (
      <div
        role="status"
        aria-label="Real-time inventory stream connected"
        className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-800"
      >
        <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
        <span>Sync: Connected</span>
      </div>
    )
  }

  if (status === 'reconnecting') {
    return (
      <div
        role="status"
        aria-label="Real-time inventory stream reconnecting"
        className="inline-flex flex-wrap items-center gap-2 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-medium text-amber-900"
      >
        <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        <span>Sync: Reconnecting...</span>
        {onManualRefresh ? (
          <button
            type="button"
            onClick={onManualRefresh}
            className="underline hover:text-amber-950"
          >
            Refresh
          </button>
        ) : null}
      </div>
    )
  }

  return (
    <div
      role="status"
      aria-label="Real-time inventory stream disconnected"
      className="inline-flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-100 px-3 py-1.5 text-xs text-slate-700"
    >
      <WifiOff className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
      <span>Sync: Disconnected (REST fallback active)</span>
      {onReconnect ? (
        <Button variant="ghost" size="sm" onClick={onReconnect}>
          Reconnect
        </Button>
      ) : null}
      {onManualRefresh ? (
        <Button variant="outline" size="sm" onClick={onManualRefresh}>
          Refresh
        </Button>
      ) : null}
    </div>
  )
}
