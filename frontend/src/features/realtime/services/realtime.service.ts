import axios from 'axios'

import { env } from '@/app/config/env'
import {
  inventoryUpdatedEventSchema,
  type ConnectionState,
  type InventoryUpdatedEvent,
} from '@/features/realtime/types/realtime.types'
import { apiClient } from '@/lib/api-client'
import type { ApiResponse } from '@/types/api'

const BASE_DELAY_MS = 1000
const MAX_DELAY_MS = 30000
const MAX_SEEN_EVENTS = 100

interface RealtimeTicketData {
  ticket: string
  expires_in_seconds: number
}

export function buildInventoryWsUrl(ticket: string): string {
  const apiUrl = env.VITE_API_BASE_URL.replace(/\/api\/v1\/?$/, '')
  const wsBase = apiUrl.replace(/^http:\/\//i, 'ws://').replace(/^https:\/\//i, 'wss://')
  return `${wsBase}/ws/v1/inventory?ticket=${encodeURIComponent(ticket)}`
}

export async function fetchRealtimeTicket(): Promise<string> {
  const res = await apiClient.post<ApiResponse<RealtimeTicketData>>('/realtime/ticket')
  return res.data.data.ticket
}

export type StatusListener = (status: ConnectionState) => void
export type EventListener = (event: InventoryUpdatedEvent) => void
export type AmbulanceEventListener = (event: {
  type: string
  event_id: string
  timestamp: string
  is_simulation?: boolean
  [key: string]: unknown
}) => void

export class RealtimeInventoryClient {
  private socket: WebSocket | null = null
  private reconnectTimer: number | null = null
  private attempt = 0
  private manualDisconnect = false
  private activeSession = false
  private connecting = false
  private status: ConnectionState = 'disconnected'
  private seenEventIds = new Set<string>()
  private statusListeners = new Set<StatusListener>()
  private eventListeners = new Set<EventListener>()
  private ambulanceListeners = new Set<AmbulanceEventListener>()

  getStatus(): ConnectionState {
    return this.status
  }

  subscribeStatus(listener: StatusListener): () => void {
    this.statusListeners.add(listener)
    listener(this.status)
    return () => {
      this.statusListeners.delete(listener)
    }
  }

  subscribeEvents(listener: EventListener): () => void {
    this.eventListeners.add(listener)
    return () => {
      this.eventListeners.delete(listener)
    }
  }

  subscribeAmbulanceEvents(listener: AmbulanceEventListener): () => void {
    this.ambulanceListeners.add(listener)
    return () => {
      this.ambulanceListeners.delete(listener)
    }
  }

  private setStatus(next: ConnectionState): void {
    if (this.status === next) return
    this.status = next
    this.statusListeners.forEach((fn) => fn(next))
  }

  connect(): void {
    if (this.connecting) return
    if (this.socket && this.socket.readyState <= WebSocket.OPEN) {
      return
    }
    this.manualDisconnect = false
    this.activeSession = true
    this.clearReconnectTimer()
    void this.openSocketWithTicket()
  }

  disconnect(): void {
    this.manualDisconnect = true
    this.activeSession = false
    this.connecting = false
    this.attempt = 0
    this.clearReconnectTimer()
    if (this.socket) {
      this.socket.onopen = null
      this.socket.onmessage = null
      this.socket.onerror = null
      this.socket.onclose = null
      this.socket.close(1000, 'Client logout')
      this.socket = null
    }
    this.setStatus('disconnected')
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
  }

  private async openSocketWithTicket(): Promise<void> {
    if (!this.activeSession || this.manualDisconnect || typeof WebSocket === 'undefined') {
      this.setStatus('disconnected')
      return
    }

    this.connecting = true
    let ticket: string
    try {
      ticket = await fetchRealtimeTicket()
    } catch (err) {
      this.connecting = false
      if (this.manualDisconnect || !this.activeSession) {
        this.setStatus('disconnected')
        return
      }
      // Stop reconnecting on permanent auth/permission failures
      if (
        axios.isAxiosError(err) &&
        (err.response?.status === 401 || err.response?.status === 403)
      ) {
        this.activeSession = false
        this.setStatus('disconnected')
        return
      }
      this.scheduleReconnect()
      return
    }

    this.connecting = false
    if (this.manualDisconnect || !this.activeSession) {
      this.setStatus('disconnected')
      return
    }

    if (this.socket) {
      this.socket.onopen = null
      this.socket.onmessage = null
      this.socket.onerror = null
      this.socket.onclose = null
      this.socket.close()
    }

    // Ticket is used once in the handshake URL and immediately discarded
    const ws = new WebSocket(buildInventoryWsUrl(ticket))
    this.socket = ws

    ws.onopen = () => {
      this.attempt = 0
      this.setStatus('connected')
    }

    ws.onmessage = (msgEvent) => {
      this.handleRawMessage(msgEvent.data)
    }

    ws.onerror = () => {
      // onclose handles state transition and backoff
    }

    ws.onclose = (closeEvent) => {
      this.socket = null
      if (this.manualDisconnect || !this.activeSession) {
        this.setStatus('disconnected')
        return
      }
      // Do not reconnect indefinitely when ticket/auth fails (1008 Policy Violation)
      if (closeEvent.code === 1008) {
        this.activeSession = false
        this.setStatus('disconnected')
        return
      }
      this.scheduleReconnect()
    }
  }

  handleRawMessage(rawData: unknown): boolean {
    if (typeof rawData !== 'string') return false
    let parsedJson: unknown
    try {
      parsedJson = JSON.parse(rawData)
    } catch {
      return false
    }

    if (
      typeof parsedJson === 'object' &&
      parsedJson !== null &&
      'type' in parsedJson &&
      typeof (parsedJson as { type: unknown }).type === 'string' &&
      (parsedJson as { type: string }).type.startsWith('ambulance.')
    ) {
      const evt = parsedJson as {
        type: string
        event_id?: string
        timestamp?: string
        [key: string]: unknown
      }
      const eid = evt.event_id ?? ''
      if (eid && this.seenEventIds.has(eid)) {
        return false
      }
      if (eid) {
        if (this.seenEventIds.size >= MAX_SEEN_EVENTS) {
          const oldest = this.seenEventIds.values().next().value
          if (oldest) this.seenEventIds.delete(oldest)
        }
        this.seenEventIds.add(eid)
      }
      this.ambulanceListeners.forEach((fn) =>
        fn({
          ...evt,
          event_id: eid,
          timestamp: evt.timestamp ?? new Date().toISOString(),
        }),
      )
      return true
    }

    const validated = inventoryUpdatedEventSchema.safeParse(parsedJson)
    if (!validated.success) {
      return false
    }

    const event = validated.data
    if (this.seenEventIds.has(event.event_id)) {
      return false
    }

    if (this.seenEventIds.size >= MAX_SEEN_EVENTS) {
      const oldest = this.seenEventIds.values().next().value
      if (oldest) this.seenEventIds.delete(oldest)
    }
    this.seenEventIds.add(event.event_id)
    this.eventListeners.forEach((fn) => fn(event))
    return true
  }

  private scheduleReconnect(): void {
    if (this.manualDisconnect || !this.activeSession) {
      this.setStatus('disconnected')
      return
    }
    this.setStatus('reconnecting')
    const delay = Math.min(BASE_DELAY_MS * 2 ** this.attempt, MAX_DELAY_MS)
    this.attempt += 1
    this.clearReconnectTimer()
    this.reconnectTimer = window.setTimeout(() => {
      void this.openSocketWithTicket()
    }, delay)
  }
}

export const realtimeClient = new RealtimeInventoryClient()
