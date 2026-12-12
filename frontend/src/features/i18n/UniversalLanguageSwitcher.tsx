import { Check, Languages } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import { useLanguage } from '@/features/i18n/LanguageContext'
import { APP_LANGUAGES } from '@/features/i18n/translations'

export function UniversalLanguageSwitcher() {
  const { language, setLanguage } = useLanguage()
  const [open, setOpen] = useState(false)
  const containerRef = useRef<HTMLDivElement | null>(null)

  const active = APP_LANGUAGES.find((l) => l.code === language) ?? APP_LANGUAGES[0]

  useEffect(() => {
    if (!open) return
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false)
      }
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', handleOutside)
    window.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handleOutside)
      window.removeEventListener('keydown', handleKey)
    }
  }, [open])

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Change application language"
        className="inline-flex min-h-9 items-center gap-1.5 rounded-xl border border-[#e3e8ee] bg-white px-3 py-1.5 text-xs font-semibold text-[#172534] transition-colors hover:bg-[#f5f7fa]"
      >
        <Languages className="h-4 w-4 text-[#104f59]" aria-hidden="true" />
        <span>{active.label}</span>
      </button>

      {open ? (
        <div
          role="menu"
          aria-label="Select application language"
          className="absolute right-0 top-full z-50 mt-1.5 w-40 rounded-xl border border-[#e3e8ee] bg-white p-1 shadow-lg"
        >
          {APP_LANGUAGES.map((lang) => {
            const isSelected = lang.code === language
            return (
              <button
                key={lang.code}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                onClick={() => {
                  setLanguage(lang.code)
                  setOpen(false)
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium transition-colors ${
                  isSelected
                    ? 'bg-[#eef6f5] font-semibold text-[#104f59]'
                    : 'text-[#172534] hover:bg-[#f5f7fa]'
                }`}
              >
                <span>{lang.label}</span>
                {isSelected ? <Check className="h-3.5 w-3.5 text-[#104f59]" /> : null}
              </button>
            )
          })}
        </div>
      ) : null}
    </div>
  )
}
