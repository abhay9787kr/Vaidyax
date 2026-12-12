import { useCallback, useEffect, useRef, useState } from 'react'

import { env } from '@/app/config/env'
import { apiClient, extractApiErrorMessage } from '@/lib/api-client'
import type { SosLanguage } from '@/features/emergency/sos.i18n'
import type { SosDiscoveryEvent, SosDiscoveryEventType } from '@/services/sos.service'
import type { ApiResponse } from '@/types/api'

export type LiveConnectionState =
  | 'idle'
  | 'connecting'
  | 'live'
  | 'reconnecting'
  | 'fallback'
  | 'error'
  | 'ended'

export type LiveVoiceActivity =
  | 'idle'
  | 'listening'
  | 'processing'
  | 'speaking'
  | 'interrupted'

export interface LiveTranscriptItem {
  id: string
  role: 'user' | 'assistant'
  text: string
}

function getLiveWsUrl(ticket: string, forceIpv4Loopback = false): string {
  const apiUrl = new URL(env.VITE_API_BASE_URL, window.location.origin)
  const wsProtocol = apiUrl.protocol === 'https:' ? 'wss:' : 'ws:'
  const host =
    forceIpv4Loopback && apiUrl.hostname === 'localhost'
      ? apiUrl.host.replace(/^localhost\b/, '127.0.0.1')
      : apiUrl.host
  return `${wsProtocol}//${host}/ws/v1/sos/live?ticket=${encodeURIComponent(ticket)}`
}

function int16ToBase64(pcm: Int16Array): string {
  const bytes = new Uint8Array(pcm.buffer)
  let binary = ''
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i])
  }
  return btoa(binary)
}

function base64ToInt16(b64: string): Int16Array {
  const binary = atob(b64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return new Int16Array(bytes.buffer)
}

export interface UseGeminiLiveOptions {
  onDiscoveryEvent?: (event: SosDiscoveryEvent) => void
}

export function useGeminiLive(language: SosLanguage, options?: UseGeminiLiveOptions) {
  const [state, setState] = useState<LiveConnectionState>('idle')
  const [voiceActivity, setVoiceActivity] = useState<LiveVoiceActivity>('idle')
  const [isMuted, setIsMuted] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [transcripts, setTranscripts] = useState<LiveTranscriptItem[]>([])
  const [lastToolResult, setLastToolResult] = useState<unknown>(null)

  const wsRef = useRef<WebSocket | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const audioCtxRef = useRef<AudioContext | null>(null)
  const playbackCtxRef = useRef<AudioContext | null>(null)
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set())
  const processorRef = useRef<ScriptProcessorNode | null>(null)
  const nextPlayTimeRef = useRef<number>(0)
  const isMutedRef = useRef(false)
  const stateRef = useRef<LiveConnectionState>('idle')
  const onDiscoveryEventRef = useRef(options?.onDiscoveryEvent)
  onDiscoveryEventRef.current = options?.onDiscoveryEvent
  isMutedRef.current = isMuted
  stateRef.current = state

  const stopPlayback = useCallback(() => {
    nextPlayTimeRef.current = 0
    activeSourcesRef.current.forEach((src) => {
      try {
        src.stop()
        src.disconnect()
      } catch {
        // Ignore already-stopped nodes
      }
    })
    activeSourcesRef.current.clear()
  }, [])

  const stopAudioCapture = useCallback(() => {
    try {
      processorRef.current?.disconnect()
    } catch {
      // Ignore
    }
    processorRef.current = null
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
    if (audioCtxRef.current) {
      void audioCtxRef.current.close()
      audioCtxRef.current = null
    }
  }, [])

  const closePlaybackContext = useCallback(() => {
    stopPlayback()
    if (playbackCtxRef.current) {
      void playbackCtxRef.current.close()
      playbackCtxRef.current = null
    }
  }, [stopPlayback])

  const disconnect = useCallback(() => {
    try {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'close' }))
      }
      wsRef.current?.close()
    } catch {
      // Ignore
    }
    wsRef.current = null
    stopAudioCapture()
    closePlaybackContext()
    setVoiceActivity('idle')
    setState((prev) => (prev === 'idle' ? 'idle' : 'ended'))
  }, [closePlaybackContext, stopAudioCapture])

  const playPcm24k = useCallback((b64: string) => {
    let ctx = playbackCtxRef.current ?? audioCtxRef.current
    if (!ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      if (!AudioCtx) return
      ctx = new AudioCtx()
      playbackCtxRef.current = ctx
    }
    const pcm = base64ToInt16(b64)
    const floatData = new Float32Array(pcm.length)
    for (let i = 0; i < pcm.length; i += 1) {
      floatData[i] = pcm[i] / 32768
    }
    const buffer = ctx.createBuffer(1, floatData.length, 24000)
    buffer.getChannelData(0).set(floatData)
    const src = ctx.createBufferSource()
    src.buffer = buffer
    src.connect(ctx.destination)
    activeSourcesRef.current.add(src)
    src.onended = () => {
      activeSourcesRef.current.delete(src)
    }
    const startAt = Math.max(ctx.currentTime, nextPlayTimeRef.current)
    src.start(startAt)
    nextPlayTimeRef.current = startAt + buffer.duration
    setVoiceActivity('speaking')
  }, [])

  const connect = useCallback(async () => {
    disconnect()
    setState('connecting')
    setError(null)

    let ticket: string
    try {
      const res = await apiClient.post<ApiResponse<{ ticket: string }>>('/realtime/ticket')
      ticket = res.data.data.ticket
    } catch (err) {
      setState('error')
      setError(
        `Sign in to start a VaidyaX Live session (${extractApiErrorMessage(err)}). Text SOS tools remain available.`,
      )
      return
    }

    const openSocket = (wsUrl: string, allowIpv4Retry: boolean) => {
      let opened = false
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      ws.onopen = () => {
        opened = true
      }

      ws.onmessage = (evt) => {
        try {
          const msg = JSON.parse(evt.data as string) as {
            type: string
            state?: string
            message?: string
            role?: 'user' | 'assistant'
            text?: string
            data?: string
            tool?: string
            event_type?: SosDiscoveryEventType
            payload?: Record<string, unknown>
          }
          if (msg.type === 'status' && msg.state) {
            if (msg.state === 'live' || msg.state === 'connected' || msg.state === 'listening') {
              setState('live')
              setVoiceActivity('listening')
              setError(null)
            } else if (msg.state === 'fallback') {
              stopAudioCapture()
              setState('fallback')
              setVoiceActivity('idle')
              setError(
                msg.message ?? 'Voice connection unavailable — Text Assistant Active.',
              )
            } else if (msg.state === 'interrupted') {
              stopPlayback()
              setVoiceActivity('interrupted')
            } else if (msg.state === 'reconnecting') {
              setState('reconnecting')
            } else if (msg.state === 'ended') {
              setState('ended')
              setVoiceActivity('idle')
            } else if (msg.state === 'error') {
              setState('error')
              if (msg.message) setError(msg.message)
            }
          } else if (msg.type === 'transcript' && msg.text && msg.role) {
            const role = msg.role
            const text = msg.text
            setTranscripts((prev) => [
              ...prev,
              { id: `${Date.now()}-${Math.random()}`, role, text },
            ])
          } else if (msg.type === 'audio' && msg.data) {
            playPcm24k(msg.data)
          } else if (msg.type === 'tool_result') {
            setLastToolResult(msg.data)
          } else if (msg.type === 'discovery_event' && msg.event_type) {
            onDiscoveryEventRef.current?.({
              event_type: msg.event_type,
              payload: msg.payload ?? {},
            })
          }
        } catch {
          // Ignore malformed frames
        }
      }

      ws.onerror = () => {
        if (!opened && allowIpv4Retry) {
          // On macOS, "localhost" may resolve to ::1 while uvicorn binds 127.0.0.1
          setState('reconnecting')
          void (async () => {
            try {
              const retryRes = await apiClient.post<ApiResponse<{ ticket: string }>>('/realtime/ticket')
              openSocket(getLiveWsUrl(retryRes.data.data.ticket, true), false)
              return
            } catch {
              // Fall through to error state below
            }
            setState('error')
            setError('VaidyaX Live WebSocket connection failed.')
          })()
          return
        }
        setState('error')
        setError('VaidyaX Live WebSocket connection failed.')
      }

      ws.onclose = () => {
        if (!opened && allowIpv4Retry) return
        stopAudioCapture()
        closePlaybackContext()
        setVoiceActivity('idle')
        setState((prev) => (prev === 'error' ? 'error' : 'ended'))
      }
    }

    openSocket(getLiveWsUrl(ticket, false), true)

    // Request microphone only after user explicitly clicked Start Voice Conversation
    if (typeof navigator !== 'undefined' && navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
        streamRef.current = stream
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
        const ctx = new AudioCtx({ sampleRate: 16000 })
        audioCtxRef.current = ctx
        const source = ctx.createMediaStreamSource(stream)
        const processor = ctx.createScriptProcessor(4096, 1, 1)
        processorRef.current = processor

        processor.onaudioprocess = (audioEvt) => {
          if (
            isMutedRef.current ||
            stateRef.current !== 'live' ||
            wsRef.current?.readyState !== WebSocket.OPEN
          ) {
            return
          }
          const input = audioEvt.inputBuffer.getChannelData(0)
          const pcm = new Int16Array(input.length)
          for (let i = 0; i < input.length; i += 1) {
            const s = Math.max(-1, Math.min(1, input[i]))
            pcm[i] = s < 0 ? s * 0x8000 : s * 0x7fff
          }
          wsRef.current.send(JSON.stringify({ type: 'audio', data: int16ToBase64(pcm) }))
        }

        source.connect(processor)
        processor.connect(ctx.destination)
      } catch {
        setError(
          'Microphone permission denied or unavailable; you can still type messages in the Live panel.',
        )
      }
    }
  }, [closePlaybackContext, disconnect, playPcm24k, stopAudioCapture, stopPlayback])

  const sendText = useCallback(
    (text: string) => {
      const trimmed = text.trim()
      if (!trimmed || wsRef.current?.readyState !== WebSocket.OPEN) return
      if (stateRef.current === 'live') {
        setVoiceActivity('processing')
      }
      wsRef.current.send(JSON.stringify({ type: 'text', text: trimmed, language }))
    },
    [language],
  )

  const interrupt = useCallback(() => {
    stopPlayback()
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'interrupt' }))
    }
    setVoiceActivity('interrupted')
  }, [stopPlayback])

  const sendLocationContext = useCallback(
    (loc: {
      authorized: boolean
      latitude?: number
      longitude?: number
      city?: string
      source?: string
    }) => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'location_update', ...loc }))
      }
    },
    [],
  )

  useEffect(() => {
    return () => {
      disconnect()
    }
  }, [disconnect])

  return {
    state,
    voiceActivity,
    isMuted,
    error,
    transcripts,
    lastToolResult,
    setIsMuted,
    connect,
    disconnect,
    sendText,
    interrupt,
    sendLocationContext,
  }
}
