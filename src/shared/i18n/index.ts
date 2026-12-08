import { en, type Catalog, type MessageKey } from "./en"
import { zhCN } from "./zh-CN"

export type Locale = "en" | "zh-CN"
export type LocalePreference = Locale

export const LOCALES: Locale[] = ["en", "zh-CN"]
export const DEFAULT_LOCALE: Locale = "en"

const CATALOGS: Record<Locale, Catalog> = { en, "zh-CN": zhCN }

/** Idioma do navegador (`chrome.i18n.getUILanguage()`) → locale suportado. */
export function resolveLocale(language: string | null | undefined): Locale {
  if (!language) return DEFAULT_LOCALE
  const tag = language.toLowerCase()
  if (tag === "zh" || tag.startsWith("zh-") || tag.startsWith("zh_")) return "zh-CN"
  return "en"
}

/** Preferência salva + idioma do navegador → locale efetivo. */
export function effectiveLocale(
  preference: LocalePreference | null | undefined,
  _browserLanguage?: string | null,
): Locale {
  if (preference && (LOCALES as readonly string[]).includes(preference)) return preference as Locale
  return DEFAULT_LOCALE
}

/** Troca a mensagem por uma função quando ela tem parâmetros. */
export type MessageArgs<K extends MessageKey> =
  Catalog[K] extends (p: infer P) => string ? [p: P] : []

/**
 * Traduz uma chave no locale dado. Mensagens sem parâmetro ignoram `args`;
 * mensagens com parâmetro exigem o objeto (garantido pelo tipo).
 */
export function translate<K extends MessageKey>(
  locale: Locale,
  key: K,
  ...args: MessageArgs<K>
): string {
  const entry = CATALOGS[locale]?.[key] ?? CATALOGS[DEFAULT_LOCALE][key]
  if (typeof entry === "function") {
    return (entry as (p: unknown) => string)(args[0])
  }
  return entry ?? key
}

export type Translate = <K extends MessageKey>(key: K, ...args: MessageArgs<K>) => string

export function translator(
  locale: Locale,
  custom?: Catalog,
): Translate {
  return (key, ...args) => {
    const entry = custom?.[key] ?? CATALOGS[locale]?.[key] ?? CATALOGS[DEFAULT_LOCALE][key]
    if (typeof entry === "function") {
      return (entry as (p: unknown) => string)(args[0])
    }
    return entry ?? key
  }
}

/** `t` no locale informado, como função solta (usada na UI e no background). */
export function messages(locale: Locale): Translate {
  return translator(locale)
}

/**
 * Troca a mensagem no locale; aceita chave ausente do catálogo (fallback para o
 * texto original) sem quebrar o tipo, para casos como `lastError` vindo do plugin.
 */
export function optional(locale: Locale, key: string, fallback: string): string {
  const catalog = CATALOGS[locale] as Record<string, unknown>
  const entry = catalog?.[key]
  return typeof entry === "string" ? entry : fallback
}

export { en, zhCN }
export type { Catalog, MessageKey }
