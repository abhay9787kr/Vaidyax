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
  connecting: { label: 'Connecting to Gemini Live...', tone: 'blue' },
  live: { label: 'Gemini Live Voice Connected', tone: 'emerald' },
  reconnecting: { label: 'Reconnecting...', tone: 'blue' },
  fallback: { label: 'Voice connection unavailable — Text Assistant Active', tone: 'amber' },
  error: { label: 'Connection Error', tone: 'red' },
  ended: { label: 'Session Ended', tone: 'neutral' },
}

const ACTIVITY_LABEL: Record<LiveVoiceActivity, string> = {
  idle: '',
  listening: 'Mic Listening',
  processing: 'Processing...',
  speaking: 'Gemini Speaking',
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
    transcripts,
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
    <Card className="space-y-3 border-teal-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Radio className="h-4 w-4 text-teal-700" aria-hidden="true" />
          <h2 className="text-sm font-semibold text-slate-900">
            Gemini Live Two-Way Voice Assistant
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {isVoiceLive && ACTIVITY_LABEL[voiceActivity] ? (
            <Badge tone={voiceActivity === 'speaking' ? 'blue' : 'emerald'}>
              {ACTIVITY_LABEL[voiceActivity]}
            </Badge>
          ) : null}
          <Badge tone={badge.tone}>{badge.label}</Badge>
        </div>
      </div>

      <p className="text-xs text-slate-600">
        Speak or type in <strong>any language</strong> (English, Hindi, Odia, regional languages).
        Gemini uses validated VaidyaX tools to read synthetic hospital, doctor, and slot data—never
        diagnoses or books without your confirmation.
      </p>

      <div className="flex flex-wrap items-center gap-2">
        {!isSessionOpen ? (
          <Button type="button" size="sm" onClick={() => void connect()}>
            <Mic className="h-4 w-4" aria-hidden="true" />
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
                      <MicOff className="h-4 w-4" aria-hidden="true" />
                      Unmute Mic
                    </>
                  ) : (
                    <>
                      <Mic className="h-4 w-4" aria-hidden="true" />
                      Mute Mic
                    </>
                  )}
                </Button>
                <Button type="button" variant="outline" size="sm" onClick={interrupt}>
                  {voiceActivity === 'speaking' ? (
                    <VolumeX className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Volume2 className="h-4 w-4" aria-hidden="true" />
                  )}
                  Interrupt
                </Button>
              </>
            ) : null}
            {state === 'fallback' ? (
              <Button type="button" variant="outline" size="sm" onClick={() => void connect()}>
                <RefreshCw className="h-4 w-4" aria-hidden="true" />
                Retry Voice Connection
              </Button>
            ) : null}
            <Button type="button" variant="danger" size="sm" onClick={disconnect}>
              <PhoneOff className="h-4 w-4" aria-hidden="true" />
              {state === 'fallback' ? 'End Session' : 'End Voice Session'}
            </Button>
          </>
        )}
      </div>

      {error ? (
        <p role="alert" className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-900">
          {error}
        </p>
      ) : null}

      {transcripts.length > 0 ? (
        <div className="max-h-48 space-y-2 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs">
          {transcripts.map((item) => (
            <div
              key={item.id}
              className={`rounded-md p-2 ${
                item.role === 'user'
                  ? 'bg-white text-slate-800'
                  : 'bg-teal-50 text-teal-950'
              }`}
            >
              <strong className="uppercase">{item.role === 'user' ? 'You' : 'Gemini Live'}: </strong>
              <span>{item.text}</span>
            </div>
          ))}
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
