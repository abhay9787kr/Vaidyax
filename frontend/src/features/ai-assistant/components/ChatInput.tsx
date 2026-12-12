import { Send } from 'lucide-react'
import { useState, type FormEvent, type KeyboardEvent } from 'react'

import { Button } from '@/components/ui/Button'
import type { AssistantLanguage } from '@/types/api'

const PLACEHOLDERS: Record<AssistantLanguage, string> = {
  en: 'Ask about hospitals, ICU beds, doctors, or VaidyaX features...',
  hi: 'अस्पताल, ICU बेड, डॉक्टर या VaidyaX सुविधाओं के बारे में पूछें...',
  or: 'ହସ୍ପିଟାଲ୍, ICU ବେଡ୍, ଡାକ୍ତର କିମ୍ବା VaidyaX ସୁବିଧା ବିଷୟରେ ପଚାରନ୍ତୁ...',
}

export function ChatInput({
  language,
  disabled,
  onSend,
}: {
  language: AssistantLanguage
  disabled: boolean
  onSend: (text: string) => void
}) {
  const [text, setText] = useState('')

  const submit = () => {
    const trimmed = text.trim()
    if (!trimmed || disabled) return
    onSend(trimmed)
    setText('')
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    submit()
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      submit()
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-end gap-2 border-t border-slate-200 bg-white p-3">
      <label htmlFor="assistant-chat-input" className="sr-only">
        Message VaidyaX Assistant
      </label>
      <textarea
        id="assistant-chat-input"
        rows={2}
        maxLength={1000}
        disabled={disabled}
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={handleKeyDown}
        placeholder={PLACEHOLDERS[language]}
        className="max-h-32 min-h-11 flex-1 resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-600/20 disabled:bg-slate-50"
      />
      <Button type="submit" disabled={disabled || text.trim().length === 0} isLoading={disabled}>
        <Send className="h-4 w-4" aria-hidden="true" />
        <span className="hidden sm:inline">Send</span>
      </Button>
    </form>
  )
}
