import { useQueryClient } from '@tanstack/react-query'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react'

import { useAuth } from '@/features/authentication/AuthContext'
import { realtimeClient } from '@/features/realtime/services/realtime.service'
import type {
  ConnectionState,
  InventoryUpdatedEvent,
} from '@/features/realtime/types/realtime.types'
import { getStoredToken } from '@/lib/api-client'

interface RealtimeContextValue {
  status: ConnectionState
  lastEvent: InventoryUpdatedEvent | null
  reconnect: () => void
}

const RealtimeContext = createContext<RealtimeContextValue>({
  status: 'disconnected',
  lastEvent: null,
  reconnect: () => {},
})

export function RealtimeProvider({ children }: PropsWithChildren) {
  const { isAuthenticated, user } = useAuth()
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<ConnectionState>('disconnected')
  const [lastEvent, setLastEvent] = useState<InventoryUpdatedEvent | null>(null)
  const prevStatusRef = useRef<ConnectionState>('disconnected')

  const invalidateInventoryQueries = useCallback(
    (hospitalId?: number) => {
      if (hospitalId !== undefined) {
        void queryClient.invalidateQueries({ queryKey: ['hospital', 'detail', hospitalId] })
        void queryClient.invalidateQueries({ queryKey: ['hospital', 'beds', hospitalId] })
        void queryClient.invalidateQueries({ queryKey: ['hospital', 'availability', hospitalId] })
      } else {
        void queryClient.invalidateQueries({ queryKey: ['hospital', 'detail'] })
        void queryClient.invalidateQueries({ queryKey: ['hospital', 'beds'] })
        void queryClient.invalidateQueries({ queryKey: ['hospital', 'availability'] })
      }
      void queryClient.invalidateQueries({ queryKey: ['hospitals', 'nearby'] })
      void queryClient.invalidateQueries({ queryKey: ['hospitals', 'search'] })
      void queryClient.invalidateQueries({ queryKey: ['beds'] })
      void queryClient.invalidateQueries({ queryKey: ['bookings'] })
      void queryClient.invalidateQueries({ queryKey: ['hospital-bookings'] })
      void queryClient.invalidateQueries({ queryKey: ['dashboard', 'summary'] })
    },
    [queryClient],
  )

  useEffect(() => {
    const unsubStatus = realtimeClient.subscribeStatus((nextStatus) => {
      const prev = prevStatusRef.current
      prevStatusRef.current = nextStatus
      setStatus(nextStatus)
      // Recover missed events when connection is restored after reconnecting
      if (prev === 'reconnecting' && nextStatus === 'connected') {
        invalidateInventoryQueries()
      }
    })

    const unsubEvents = realtimeClient.subscribeEvents((event) => {
      setLastEvent(event)
      invalidateInventoryQueries(event.hospital_id)
    })

    const unsubAmbulance = realtimeClient.subscribeAmbulanceEvents(() => {
      void queryClient.invalidateQueries({ queryKey: ['ambulance-grid'] })
      void queryClient.invalidateQueries({ queryKey: ['driver-mission'] })
      void queryClient.invalidateQueries({ queryKey: ['ambulance-incident-tracking'] })
    })

    return () => {
      unsubStatus()
      unsubEvents()
      unsubAmbulance()
    }
  }, [invalidateInventoryQueries, queryClient])

  useEffect(() => {
    const token = getStoredToken()
    if (isAuthenticated && user && token) {
      realtimeClient.connect()
    } else {
      realtimeClient.disconnect()
      setLastEvent(null)
    }
  }, [isAuthenticated, user])

  const reconnect = useCallback(() => {
    const token = getStoredToken()
    if (isAuthenticated && token) {
      realtimeClient.connect()
    }
  }, [isAuthenticated])

  const value = useMemo<RealtimeContextValue>(
    () => ({ status, lastEvent, reconnect }),
    [status, lastEvent, reconnect],
  )

  return <RealtimeContext.Provider value={value}>{children}</RealtimeContext.Provider>
}

export function useInventoryUpdates() {
  return useContext(RealtimeContext)
}
