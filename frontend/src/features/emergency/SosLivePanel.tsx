import {
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  RefreshCw,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react'
import { useState, type FormEvent } from 'react'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { InputField } from '@/components/ui/FormFields'
import type { SosLanguage } from '@/features/emergency/sos.i18n'
import {
  useGeminiLive,
  type LiveConnectionState,
  type LiveVoiceActivity,
} from '@/features/emergency/useGeminiLive'

const STATE_BADGE: Record<
  LiveConnectionState,
  { label: string; tone: 'neutral' | 'blue' | 'emerald' | 'amber' | 'red' }
> = {
  idle: { label: 'Ready', tone: 'neutral' },
  connecting: { label: 'Connecting to VaidyaX Live...', tone: 'blue' },
  live: { label: 'VaidyaX Live Voice Connected', tone: 'emerald' },
  reconnecting: { label: 'Reconnecting...', tone: 'blue' },
  fallback: { label: 'Voice connection unavailable — Text Assistant Active', tone: 'amber' },
  error: { label: 'Connection Error', tone: 'red' },
  ended: { label: 'Session Ended', tone: 'neutral' },
}

const ACTIVITY_LABEL: Record<LiveVoiceActivity, string> = {
  idle: '',
  listening: 'Mic Listening',
  processing: 'Processing...',
  speaking: 'VaidyaX Speaking',
  interrupted: 'Interrupted',
}

export function SosLivePanel({
  language,
  live,
}: {
  language: SosLanguage
  live?: ReturnType<typeof useGeminiLive>
}) {
  const internalLive = useGeminiLive(language)
  const {
    state,
    voiceActivity,
    isMuted,
    error,
    setIsMuted,
    connect,
    disconnect,
    sendText,
    interrupt,
  } = live ?? internalLive

  const [textInput, setTextInput] = useState('')
  const isSessionOpen =
    state === 'connecting' || state === 'live' || state === 'reconnecting' || state === 'fallback'
  const isVoiceLive = state === 'live'
  const badge = STATE_BADGE[state]

  const handleSendText = (e: FormEvent) => {
    e.preventDefault()
    if (!textInput.trim()) return
    sendText(textInput)
    setTextInput('')
  }

  return (
    <Card className="space-y-2.5 border-teal-200 bg-white px-3.5 py-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Radio className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h2 className="text-xs font-semibold text-slate-900 sm:text-sm">
            VaidyaX Live Two-Way Voice Assistant
          </h2>
          {isVoiceLive && ACTIVITY_LABEL[voiceActivity] ? (
            <Badge tone={voiceActivity === 'speaking' ? 'blue' : 'emerald'}>
              {ACTIVITY_LABEL[voiceActivity]}
            </Badge>
          ) : null}
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!isSessionOpen ? (
            <Button type="button" size="sm" onClick={() => void connect()}>
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              Start Live Voice Session
            </Button>
          ) : (
            <>
              {isVoiceLive ? (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setIsMuted(!isMuted)}
                  >
                    {isMuted ? (
                      <>
                        <MicOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Unmute Mic
                      </>
                    ) : (
                      <>
                        <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                        Mute Mic
                      </>
                    )}
                  </Button>
                  <Button type="button" variant="outline" size="sm" onClick={interrupt}>
                    {voiceActivity === 'speaking' ? (
                      <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    Interrupt
                  </Button>
                </>
              ) : null}
              {state === 'fallback' ? (
                <Button type="button" variant="outline" size="sm" onClick={() => void connect()}>
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry Voice Connection
                </Button>
              ) : null}
              <Button type="button" variant="danger" size="sm" onClick={disconnect}>
                <PhoneOff className="h-3.5 w-3.5" aria-hidden="true" />
                {state === 'fallback' ? 'End Session' : 'End Voice Session'}
              </Button>
            </>
          )}
        </div>
      </div>

      {error ? (
        <p role="alert" className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
          {error}
        </p>
      ) : null}

      {isSessionOpen ? (
        <div
          data-testid="voice-activity-dots"
          aria-live="polite"
          className="flex items-center justify-between rounded-lg border border-teal-100 bg-teal-50/50 px-3 py-2 text-xs text-teal-900"
        >
          <div className="flex items-center gap-2.5">
            <span className="flex items-center gap-1" aria-hidden="true">
              {[0, 150, 300, 450].map((delayMs) => (
                <span
                  key={delayMs}
                  style={{ animationDelay: `${delayMs}ms` }}
                  className={`h-2 w-2 rounded-full bg-teal-700 ${
                    state === 'live' && !isMuted ? 'vx-voice-dot' : 'opacity-45'
                  }`}
                />
              ))}
            </span>
            <span className="font-medium">
              {state === 'connecting' || state === 'reconnecting'
                ? 'Connecting voice channel...'
                : state === 'fallback'
                  ? 'Text assistant active'
                  : isMuted
                    ? 'Microphone muted'
                    : voiceActivity === 'speaking'
                      ? 'VaidyaX Live responding...'
                      : voiceActivity === 'processing'
                        ? 'Processing request...'
                        : 'Listening for your voice...'}
            </span>
          </div>
        </div>
      ) : null}

      {isSessionOpen ? (
        <form onSubmit={handleSendText} className="flex items-end gap-2">
          <div className="flex-1">
            <InputField
              id="sos-live-text"
              label={
                state === 'fallback'
                  ? 'Text message (Text Assistant Fallback)'
                  : 'Text message in Live session'
              }
              placeholder="Ask about matched hospitals, doctors, or slots..."
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm" disabled={!textInput.trim()}>
            <Send className="h-4 w-4" aria-hidden="true" />
            Send
          </Button>
        </form>
      ) : null}
    </Card>
  )
}
