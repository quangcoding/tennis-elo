import type { vi } from './locales/vi'

export type Locale = 'vi' | 'en'

type DeepStringify<T> = {
  [K in keyof T]: T[K] extends string ? string : DeepStringify<T[K]>
}

export type Messages = DeepStringify<typeof vi>

type LeafPaths<T, Prefix extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${Prefix}${K}`
    : LeafPaths<T[K], `${Prefix}${K}.`>
}[keyof T & string]

export type TranslationKey = LeafPaths<typeof vi>

export type TranslationParams = Record<string, string | number>
