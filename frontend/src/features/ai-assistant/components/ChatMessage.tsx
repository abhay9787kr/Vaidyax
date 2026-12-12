import { AlertTriangle, Bot, User } from 'lucide-react'

import {
  AssistantActionChip,
  AssistantResultCard,
  isValidSafeAction,
} from '@/features/ai-assistant/components/AssistantResultCard'
import type { AssistantChatResponse } from '@/types/api'

export interface ChatTurn {
  id: string
  role: 'user' | 'assistant'
  text: string
  response?: AssistantChatResponse
}

export function ChatMessage({ turn }: { turn: ChatTurn }) {
  if (turn.role === 'user') {
    return (
      <div className="flex justify-end gap-2.5">
        <div className="max-w-[85%] rounded-2xl rounded-tr-xs bg-teal-700 px-4 py-2.5 text-sm text-white sm:max-w-[75%]">
          <p className="whitespace-pre-wrap">{turn.text}</p>
        </div>
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-200 text-slate-700">
          <User className="h-4 w-4" aria-hidden="true" />
        </div>
      </div>
    )
  }

  const res = turn.response
  const isEmergency = res?.urgency === 'emergency'
  const validActions = (res?.actions ?? []).filter(isValidSafeAction)

  return (
    <div className="flex items-start gap-2.5">
      <div
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
          isEmergency ? 'bg-red-100 text-red-700' : 'bg-teal-100 text-teal-800'
        }`}
      >
        {isEmergency ? (
          <AlertTriangle className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Bot className="h-4 w-4" aria-hidden="true" />
        )}
      </div>

      <div className="min-w-0 flex-1 space-y-2.5">
        <div
          className={`rounded-2xl rounded-tl-xs border px-4 py-3 text-sm leading-6 ${
            isEmergency
              ? 'border-red-200 bg-red-50 text-red-950'
              : 'border-slate-200 bg-slate-50 text-slate-800'
          }`}
        >
          <p className="whitespace-pre-wrap">{turn.text}</p>
        </div>

        {res && res.results.length > 0 ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {res.results.map((item) => (
              <AssistantResultCard key={`${item.result_type}-${item.id}`} item={item} />
            ))}
          </div>
        ) : null}

        {validActions.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            {validActions.map((act, idx) => (
              <AssistantActionChip key={`${act.type}-${idx}`} action={act} />
            ))}
          </div>
        ) : null}

        {res?.data_disclaimer ? (
          <p className="text-[11px] text-slate-400">{res.data_disclaimer}</p>
        ) : null}
      </div>
    </div>
  )
}
