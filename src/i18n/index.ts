import { computed, ref } from 'vue'
import { vi } from './locales/vi'
import { en } from './locales/en'
import type { Locale, Messages, TranslationKey, TranslationParams } from './types'

export type { Locale, Messages, TranslationKey, TranslationParams }

const LOCALE_STORAGE_KEY = 'tennis_elo_locale_v1'
const DEFAULT_LOCALE: Locale = 'vi'

const MESSAGES: Record<Locale, Messages> = { vi, en }

const readInitialLocale = (): Locale => {
  if (typeof window === 'undefined') return DEFAULT_LOCALE
  try {
    const saved = window.localStorage.getItem(LOCALE_STORAGE_KEY)
    if (saved === 'vi' || saved === 'en') return saved
  } catch {
    // Ignore storage access errors (e.g., private mode)
  }
  return DEFAULT_LOCALE
}

const syncDocumentLang = (loc: Locale) => {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = loc
  }
}

export const locale = ref<Locale>(readInitialLocale())
syncDocumentLang(locale.value)

export const getLocale = (): Locale => locale.value

export const setLocale = (next: Locale) => {
  if (next !== 'vi' && next !== 'en') return
  locale.value = next
  syncDocumentLang(next)
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next)
    } catch {
      // Ignore storage write errors
    }
  }
}

export const toggleLocale = () => {
  setLocale(locale.value === 'vi' ? 'en' : 'vi')
}

const resolvePath = (obj: unknown, path: string): string | undefined => {
  const parts = path.split('.')
  let current: unknown = obj
  for (const part of parts) {
    if (current == null || typeof current !== 'object') return undefined
    current = (current as Record<string, unknown>)[part]
  }
  return typeof current === 'string' ? current : undefined
}

const interpolate = (template: string, params?: TranslationParams): string => {
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, key: string) => {
    const val = params[key]
    return val !== undefined ? String(val) : match
  })
}

/**
 * Translate a strongly-typed key in the currently active locale.
 * Reading `locale.value` inside this function makes template calls automatically reactive!
 */
export const t = (key: TranslationKey, params?: TranslationParams): string => {
  const current = locale.value
  const message =
    resolvePath(MESSAGES[current], key) ?? resolvePath(MESSAGES[DEFAULT_LOCALE], key) ?? key
  return interpolate(message, params)
}

/** Display helper: translates stored guest names ("Vãng lai") in the active language. */
export const displayParticipantName = (name: string): string =>
  name.trim() === 'Vãng lai' ? t('common.guest') : name

export const useI18n = () => {
  const isVi = computed(() => locale.value === 'vi')
  const isEn = computed(() => locale.value === 'en')

  return {
    locale,
    isVi,
    isEn,
    t,
    setLocale,
    toggleLocale,
    displayParticipantName,
  }
}
