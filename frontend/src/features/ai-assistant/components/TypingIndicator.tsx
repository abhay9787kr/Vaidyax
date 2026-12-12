import { Bot } from 'lucide-react'

export function TypingIndicator() {
  return (
    <div className="flex items-center gap-2.5" aria-live="polite" aria-label="Assistant is responding">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-800">
        <Bot className="h-4 w-4" aria-hidden="true" />
      </div>
      <div className="rounded-2xl rounded-tl-xs border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-500">
        Searching VaidyaX directory...
      </div>
    </div>
  )
}
