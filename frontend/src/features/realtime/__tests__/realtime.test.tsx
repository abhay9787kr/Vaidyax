import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ConnectionStatus } from '@/features/realtime/components/ConnectionStatus'
import { RealtimeProvider } from '@/features/realtime/hooks/useInventoryUpdates'
import {
  RealtimeInventoryClient,
  buildInventoryWsUrl,
  realtimeClient,
} from '@/features/realtime/services/realtime.service'
import { apiClient } from '@/lib/api-client'

vi.mock('@/features/authentication/AuthContext', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
  }),
}))

describe('RealtimeInventoryClient & ConnectionStatus (Ticket Auth)', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.restoreAllMocks()
  })

  it('builds WebSocket URL using single-use ticket parameter (never JWT)', () => {
    const url = buildInventoryWsUrl('one-time-ticket-xyz')
    expect(url).toMatch(/^wss?:\/\/.*\/ws\/v1\/inventory\?ticket=one-time-ticket-xyz$/)
    expect(url).not.toContain('token=')
  })

  it('validates incoming events, rejects malformed ones, and deduplicates event_id', () => {
    const client = new RealtimeInventoryClient()
    const received: number[] = []
    client.subscribeEvents((ev) => received.push(ev.hospital_id))

    expect(client.handleRawMessage('not-json')).toBe(false)
    expect(client.handleRawMessage(JSON.stringify({ type: 'unknown' }))).toBe(false)

    const validPayload = JSON.stringify({
      type: 'inventory.updated',
      event_id: 'ev-1',
      timestamp: '2026-12-12T10:30:00Z',
      hospital_id: 1,
      bed_inventory: {
        bed_id: 3,
        category: 'ICU',
        total_beds: 20,
        occupied_beds: 10,
        available_beds: 10,
        availability_status: 'Available',
        last_updated: '2026-12-12T10:30:00Z',
      },
      data_source: 'synthetic_demo',
    })

    expect(client.handleRawMessage(validPayload)).toBe(true)
    expect(client.handleRawMessage(validPayload)).toBe(false)
    expect(received).toEqual([1])
  })

  it('requests fresh single-use tickets on connect/reconnect, stops on 1008, and disconnects on logout', async () => {
    const sockets: Array<{
      url: string
      onopen: (() => void) | null
      onclose: ((e: { code: number }) => void) | null
      close: ReturnType<typeof vi.fn>
      readyState: number
    }> = []

    class MockWebSocket {
      static OPEN = 1
      readyState = 1
      url: string
      onopen: (() => void) | null = null
      onmessage: ((e: { data: unknown }) => void) | null = null
      onerror: (() => void) | null = null
      onclose: ((e: { code: number }) => void) | null = null
      close = vi.fn()
      constructor(url: string) {
        this.url = url
        sockets.push(this)
      }
    }

    vi.stubGlobal('WebSocket', MockWebSocket)

    const ticketSpy = vi
      .spyOn(apiClient, 'post')
      .mockResolvedValueOnce({ data: { data: { ticket: 'ticket-1', expires_in_seconds: 45 } } })
      .mockResolvedValueOnce({ data: { data: { ticket: 'ticket-2', expires_in_seconds: 45 } } })
      .mockResolvedValueOnce({ data: { data: { ticket: 'ticket-3', expires_in_seconds: 45 } } })

    const client = new RealtimeInventoryClient()
    client.connect()

    await act(async () => {
      await Promise.resolve()
    })
    expect(ticketSpy).toHaveBeenCalledWith('/realtime/ticket')
    expect(sockets).toHaveLength(1)
    expect(sockets[0].url).toContain('ticket=ticket-1')

    sockets[0].onopen?.()
    expect(client.getStatus()).toBe('connected')

    // Unexpected close triggers reconnecting state + fresh ticket fetch
    sockets[0].onclose?.({ code: 1006 })
    expect(client.getStatus()).toBe('reconnecting')

    await act(async () => {
      vi.advanceTimersByTime(1000)
      await Promise.resolve()
    })
    expect(sockets).toHaveLength(2)
    expect(sockets[1].url).toContain('ticket=ticket-2')

    // 1008 Policy Violation stops reconnecting
    sockets[1].onclose?.({ code: 1008 })
    expect(client.getStatus()).toBe('disconnected')
    await act(async () => {
      vi.advanceTimersByTime(30000)
      await Promise.resolve()
    })
    expect(sockets).toHaveLength(2)

    // Reconnect and explicit logout disconnect
    client.connect()
    await act(async () => {
      await Promise.resolve()
    })
    expect(sockets).toHaveLength(3)
    expect(sockets[2].url).toContain('ticket=ticket-3')
    client.disconnect()
    expect(sockets[2].close).toHaveBeenCalled()
    expect(client.getStatus()).toBe('disconnected')
  })

  it('invalidates relevant TanStack Query keys when an inventory event arrives', () => {
    const queryClient = new QueryClient()
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')

    render(
      <QueryClientProvider client={queryClient}>
        <RealtimeProvider>
          <div>child</div>
        </RealtimeProvider>
      </QueryClientProvider>,
    )

    act(() => {
      realtimeClient.handleRawMessage(
        JSON.stringify({
          type: 'inventory.updated',
          event_id: 'ev-cache-1',
          timestamp: '2026-12-12T10:35:00Z',
          hospital_id: 42,
          bed_inventory: {
            bed_id: 9,
            category: 'General',
            total_beds: 50,
            occupied_beds: 20,
            available_beds: 30,
            availability_status: 'Available',
            last_updated: '2026-12-12T10:35:00Z',
          },
          data_source: 'synthetic_demo',
        }),
      )
    })

    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['hospital', 'detail', 42] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['hospital', 'beds', 42] })
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ['hospitals', 'nearby'] })
  })

  it('renders ConnectionStatus states and triggers manual refresh fallback', () => {
    const onRefresh = vi.fn()
    const onReconnect = vi.fn()

    const { rerender } = render(
      <ConnectionStatus
        status="connected"
        onManualRefresh={onRefresh}
        onReconnect={onReconnect}
      />,
    )
    expect(screen.getByText('Sync: Connected')).toBeInTheDocument()

    rerender(
      <ConnectionStatus
        status="reconnecting"
        onManualRefresh={onRefresh}
        onReconnect={onReconnect}
      />,
    )
    expect(screen.getByText('Sync: Reconnecting...')).toBeInTheDocument()

    rerender(
      <ConnectionStatus
        status="disconnected"
        onManualRefresh={onRefresh}
        onReconnect={onReconnect}
      />,
    )
    expect(screen.getByText(/REST fallback active/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Refresh' }))
    expect(onRefresh).toHaveBeenCalledTimes(1)
  })
})
