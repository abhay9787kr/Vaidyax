import axios from 'axios'
import { useCallback, useEffect, useRef, useState } from 'react'

import { fetchOsrmDrivingRoute } from '@/features/map/services/routing.service'
import type { LatLngPoint, RouteSummary } from '@/features/map/types/map.types'

export function useHospitalRoute() {
  const [route, setRoute] = useState<RouteSummary | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)

  const clearRoute = useCallback(() => {
    abortRef.current?.abort()
    abortRef.current = null
    setRoute(null)
    setError(null)
    setIsLoading(false)
  }, [])

  const requestRoute = useCallback(
    async (
      origin: LatLngPoint,
      destination: LatLngPoint,
      hospitalId: number,
      hospitalName: string,
    ) => {
      abortRef.current?.abort()
      const controller = new AbortController()
      abortRef.current = controller

      setIsLoading(true)
      setError(null)
      setRoute(null)

      try {
        const result = await fetchOsrmDrivingRoute(
          origin,
          destination,
          hospitalId,
          hospitalName,
          controller.signal,
        )
        if (!controller.signal.aborted) {
          setRoute(result)
          setIsLoading(false)
        }
      } catch (err) {
        if (axios.isCancel(err) || controller.signal.aborted) {
          return
        }
        setError(err instanceof Error ? err.message : 'Unable to fetch driving route.')
        setIsLoading(false)
      }
    },
    [],
  )

  useEffect(() => {
    return () => {
      abortRef.current?.abort()
    }
  }, [])

  return {
    route,
    isLoading,
    error,
    requestRoute,
    clearRoute,
  }
}
