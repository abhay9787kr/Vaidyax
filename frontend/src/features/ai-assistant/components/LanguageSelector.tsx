import type { AssistantLanguage } from '@/types/api'

const LANGUAGES: Array<{ code: AssistantLanguage; label: string }> = [
  { code: 'en', label: 'English' },
  { code: 'hi', label: 'हिंदी' },
  { code: 'or', label: 'ଓଡ଼ିଆ' },
]

export function LanguageSelector({
  value,
  onChange,
}: {
  value: AssistantLanguage
  onChange: (lang: AssistantLanguage) => void
}) {
  return (
    <div
      role="group"
      aria-label="Assistant response language"
      className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5"
    >
      {LANGUAGES.map((lang) => {
        const active = value === lang.code
        return (
          <button
            key={lang.code}
            type="button"
            onClick={() => onChange(lang.code)}
            aria-pressed={active}
            className={`min-h-8 rounded-md px-3 py-1 text-xs font-medium transition-colors ${
              active
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {lang.label}
          </button>
        )
      })}
    </div>
  )
}
