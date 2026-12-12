import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react'

import {
  translateText,
  UI_TRANSLATIONS,
  type AppLanguage,
} from '@/features/i18n/translations'

const STORAGE_KEY = 'vaidyax_language'

function readInitialLanguage(): AppLanguage {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY)
    if (stored === 'en' || stored === 'hi' || stored === 'or') {
      return stored
    }
  } catch {
    // Ignore storage access errors
  }
  return 'en'
}

interface LanguageContextValue {
  language: AppLanguage
  setLanguage: (lang: AppLanguage) => void
  t: (englishText: string) => string
}

const LanguageContext = createContext<LanguageContextValue | null>(null)

// Build reverse lookup so DOM auto-translation can restore English when switching back from HI/OR
const REVERSE_TO_ENGLISH = new Map<string, string>()
for (const [en, pair] of Object.entries(UI_TRANSLATIONS)) {
  REVERSE_TO_ENGLISH.set(pair.hi, en)
  REVERSE_TO_ENGLISH.set(pair.or, en)
}

function translateElementSubtree(root: HTMLElement, language: AppLanguage): void {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT)
  let node: Node | null = walker.nextNode()
  while (node) {
    const raw = node.nodeValue
    if (raw) {
      const trimmed = raw.trim()
      if (trimmed) {
        const canonicalEn = REVERSE_TO_ENGLISH.get(trimmed) ?? trimmed
        if (UI_TRANSLATIONS[canonicalEn]) {
          const translated = translateText(canonicalEn, language)
          if (translated !== trimmed) {
            node.nodeValue = raw.replace(trimmed, translated)
          }
        }
      }
    }
    node = walker.nextNode()
  }
}

export function LanguageProvider({ children }: PropsWithChildren) {
  const [language, setLanguageState] = useState<AppLanguage>(readInitialLanguage)

  const setLanguage = useCallback((next: AppLanguage) => {
    setLanguageState(next)
    try {
      window.localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // Ignore storage errors
    }
  }, [])

  useEffect(() => {
    document.documentElement.lang = language
    const root = document.getElementById('root')
    if (!root) return

    translateElementSubtree(root, language)

    let rafId = 0
    const observer = new MutationObserver(() => {
      if (rafId) cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        translateElementSubtree(root, language)
      })
    })
    observer.observe(root, { childList: true, subtree: true, characterData: true })

    return () => {
      if (rafId) cancelAnimationFrame(rafId)
      observer.disconnect()
    }
  }, [language])

  const t = useCallback(
    (englishText: string) => translateText(englishText, language),
    [language],
  )

  const value = useMemo<LanguageContextValue>(
    () => ({ language, setLanguage, t }),
    [language, setLanguage, t],
  )

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
}

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext)
  if (ctx) return ctx
  return {
    language: 'en',
    setLanguage: () => {},
    t: (text: string) => text,
  }
}
