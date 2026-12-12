import { useCallback, useEffect, useRef, useState } from 'react'

import type { SosLanguage } from '@/features/emergency/sos.i18n'

interface SpeechRecognitionEventLike {
  results: ArrayLike<{
    isFinal: boolean
    0: { transcript: string }
  }>
}

interface SpeechRecognitionErrorEventLike {
  error: string
}

interface SpeechRecognitionInstance {
  lang: string
  continuous: boolean
  interimResults: boolean
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance

const LANG_TO_BCP47: Record<SosLanguage, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  or: 'or-IN',
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor
    webkitSpeechRecognition?: SpeechRecognitionConstructor
  }
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null
}

export function useEmergencyVoice(
  language: SosLanguage,
  onTranscript: (text: string) => void,
) {
  const [isSupported] = useState(() => getSpeechRecognitionCtor() !== null)
  const [isListening, setIsListening] = useState(false)
  const [voiceError, setVoiceError] = useState<string | null>(null)
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null)

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop()
    } catch {
      // Ignore stop errors if already stopped
    }
    recognitionRef.current = null
    setIsListening(false)
  }, [])

  const startListening = useCallback(() => {
    const Ctor = getSpeechRecognitionCtor()
    if (!Ctor) {
      setVoiceError('Browser speech recognition is not supported on this device.')
      return
    }

    stopListening()
    setVoiceError(null)

    const recognition = new Ctor()
    recognition.lang = LANG_TO_BCP47[language]
    recognition.continuous = false
    recognition.interimResults = false

    recognition.onresult = (event) => {
      let combined = ''
      for (let i = 0; i < event.results.length; i += 1) {
        const piece = event.results[i]?.[0]?.transcript ?? ''
        if (piece) combined += `${piece} `
      }
      const trimmed = combined.trim()
      if (!trimmed) {
        setVoiceError('No speech was detected. Please try again or type your message.')
        return
      }
      onTranscript(trimmed)
    }

    recognition.onerror = (event) => {
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setVoiceError(
          'Microphone permission was denied. Please use text input or allow microphone access.',
        )
      } else if (event.error === 'no-speech') {
        setVoiceError('No speech detected. You can try again or type your emergency details.')
      } else {
        setVoiceError(`Voice recognition error (${event.error}). Text input remains available.`)
      }
      setIsListening(false)
    }

    recognition.onend = () => {
      setIsListening(false)
      recognitionRef.current = null
    }

    try {
      recognitionRef.current = recognition
      setIsListening(true)
      recognition.start()
    } catch {
      setIsListening(false)
      setVoiceError('Unable to start microphone recognition. Please use text input.')
    }
  }, [language, onTranscript, stopListening])

  useEffect(() => {
    return () => {
      stopListening()
    }
  }, [stopListening])

  return {
    isSupported,
    isListening,
    voiceError,
    startListening,
    stopListening,
  }
}
