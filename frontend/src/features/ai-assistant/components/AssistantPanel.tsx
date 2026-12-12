import { useMutation } from '@tanstack/react-query'
import { Bot, RotateCcw } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { AssistantErrorState } from '@/features/ai-assistant/components/AssistantErrorState'
import { ChatInput } from '@/features/ai-assistant/components/ChatInput'
import { ChatMessage, type ChatTurn } from '@/features/ai-assistant/components/ChatMessage'
import { LanguageSelector } from '@/features/ai-assistant/components/LanguageSelector'
import { SuggestedPrompts } from '@/features/ai-assistant/components/SuggestedPrompts'
import { TypingIndicator } from '@/features/ai-assistant/components/TypingIndicator'
import type { UserLocationState } from '@/features/map/types/map.types'
import { extractApiErrorMessage } from '@/lib/api-client'
import { assistantService } from '@/services/assistant.service'
import type { AssistantChatResponse, AssistantLanguage } from '@/types/api'

export function AssistantPanel({
  location,
  onResultsSync,
}: {
  location?: UserLocationState
  onResultsSync?: (res: AssistantChatResponse, userMessage: string) => void
} = {}) {
  const [language, setLanguage] = useState<AssistantLanguage>('en')
  const [conversationId, setConversationId] = useState<string | undefined>(undefined)
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [lastFailedText, setLastFailedText] = useState<string | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const scrollEndRef = useRef<HTMLDivElement | null>(null)

  const chatMutation = useMutation({
    mutationFn: (payload: { message: string; lang: AssistantLanguage; cid?: string }) =>
      assistantService.chat({
        message: payload.message,
        language: payload.lang,
        conversation_id: payload.cid,
        location_hint: location?.source === 'geolocation' ? location.city : undefined,
        shared_coordinates:
          location?.source === 'geolocation'
            ? { latitude: location.coords.lat, longitude: location.coords.lon }
            : undefined,
      }),
    onSuccess: (data, variables) => {
      setConversationId(data.conversation_id)
      setErrorMessage(null)
      setLastFailedText(null)
      onResultsSync?.(data, variables.message)
      setTurns((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: data.reply,
          response: data,
        },
      ])
    },
    onError: (err) => {
      setErrorMessage(extractApiErrorMessage(err, 'Unable to reach the VaidyaX AI assistant.'))
    },
  })

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [turns, chatMutation.isPending])

  const handleSend = (text: string) => {
    if (chatMutation.isPending) return
    setErrorMessage(null)
    setLastFailedText(text)
    setTurns((prev) => [
      ...prev,
      {
        id: `user-${Date.now()}`,
        role: 'user',
        text,
      },
    ])
    chatMutation.mutate({ message: text, lang: language, cid: conversationId })
  }

  const handleReset = () => {
    setTurns([])
    setConversationId(undefined)
    setErrorMessage(null)
    setLastFailedText(null)
  }

  return (
    <Card className="flex h-[calc(100vh-14rem)] min-h-[520px] flex-col overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-teal-700 text-white">
            <Bot className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              VaidyaX Multilingual Navigation Assistant
            </h2>
            <p className="text-[11px] text-slate-500">
              English · हिंदी · ଓଡ଼ିଆ · Healthcare navigation only (not medical diagnosis)
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <LanguageSelector value={language} onChange={setLanguage} />
          {turns.length > 0 ? (
            <Button variant="outline" size="sm" onClick={handleReset}>
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Reset
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {turns.length === 0 ? (
          <div className="flex h-full flex-col justify-center space-y-5 py-6">
            <div className="max-w-lg space-y-1.5">
              <p className="text-sm font-semibold text-slate-900">
                Ask for hospitals, simulated ICU/General beds, or specialist doctors
              </p>
              <p className="text-xs leading-5 text-slate-600">
                All results are retrieved directly from VaidyaX&apos;s synthetic Odisha database.
                In an emergency, call <strong>112</strong> immediately.
              </p>
            </div>
            <SuggestedPrompts
              language={language}
              disabled={chatMutation.isPending}
              onSelect={handleSend}
            />
          </div>
        ) : (
          <>
            {turns.map((turn) => (
              <ChatMessage key={turn.id} turn={turn} />
            ))}
            {chatMutation.isPending ? <TypingIndicator /> : null}
            {errorMessage ? (
              <AssistantErrorState
                message={errorMessage}
                onRetry={
                  lastFailedText
                    ? () =>
                        chatMutation.mutate({
                          message: lastFailedText,
                          lang: language,
                          cid: conversationId,
                        })
                    : undefined
                }
              />
            ) : null}
            <div ref={scrollEndRef} />
          </>
        )}
      </div>

      <ChatInput language={language} disabled={chatMutation.isPending} onSend={handleSend} />
    </Card>
  )
}
