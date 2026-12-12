import type { AssistantLanguage } from '@/types/api'

const PROMPTS_BY_LANGUAGE: Record<AssistantLanguage, string[]> = {
  en: [
    'Find hospitals near Bhubaneswar.',
    'Show hospitals with available ICU beds.',
    'Find a cardiologist near Bhubaneswar.',
    'How can I share my medical records?',
  ],
  hi: [
    'भुवनेश्वर के पास अस्पताल खोजें।',
    'उपलब्ध ICU बेड वाले अस्पताल दिखाएं।',
    'हृदय रोग विशेषज्ञ खोजें।',
  ],
  or: [
    'ଭୁବନେଶ୍ୱର ନିକଟରେ ହସ୍ପିଟାଲ୍ ଖୋଜନ୍ତୁ।',
    'ICU ବେଡ୍ ଥିବା ହସ୍ପିଟାଲ୍ ଦେଖାନ୍ତୁ।',
    'ହୃଦ୍‌ରୋଗ ବିଶେଷଜ୍ଞ ଖୋଜନ୍ତୁ।',
  ],
}

export function SuggestedPrompts({
  language,
  onSelect,
  disabled,
}: {
  language: AssistantLanguage
  onSelect: (prompt: string) => void
  disabled?: boolean
}) {
  const prompts = PROMPTS_BY_LANGUAGE[language]

  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-slate-500">Suggested questions</p>
      <div className="flex flex-wrap gap-2">
        {prompts.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={disabled}
            onClick={() => onSelect(prompt)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-left text-xs text-slate-700 hover:border-teal-300 hover:bg-teal-50/50 disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>
    </div>
  )
}
