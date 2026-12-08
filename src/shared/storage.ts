import type { OpencodeConfig } from "./types"
import { LOCALES, type LocalePreference } from "./i18n"
import type { DraftAddition } from "./draft"

const CONFIG_KEY = "opencode.config"
const ALLOW_KEY = "permissions.allow"
const DENY_KEY = "permissions.deny"
const DRAFT_INBOX_PREFIX = "ui.draftInbox."

interface DraftDelivery {
  windowId: number
  sessionID: string | null
  addition: DraftAddition
}

export class DraftInbox {
  static async add(delivery: DraftDelivery, id: string = crypto.randomUUID()): Promise<void> {
    const key = `${DRAFT_INBOX_PREFIX}${delivery.windowId}.${id}`
    if ((await chrome.storage.local.get(key))[key]) return
    await chrome.storage.local.set({ [key]: delivery })
  }

  static async discardWindow(windowId: number): Promise<void> {
    const prefix = `${DRAFT_INBOX_PREFIX}${windowId}.`
    const items = await chrome.storage.local.get(null)
    await chrome.storage.local.remove(Object.keys(items).filter((key) => key.startsWith(prefix)))
  }

  static subscribe(windowId: number, append: (delivery: DraftDelivery) => void): () => void {
    const prefix = `${DRAFT_INBOX_PREFIX}${windowId}.`
    let stopped = false
    const received = new Set<string>()

    function receive(key: string, value: unknown) {
      if (stopped || !key.startsWith(prefix) || !value || !("addition" in Object(value)) || received.has(key)) return
      received.add(key)
      append(value as DraftDelivery)
      void chrome.storage.local.set({ [key]: { consumed: true } }).catch(console.error)
    }

    const listener: Parameters<typeof chrome.storage.onChanged.addListener>[0] = (changes, area) => {
      if (area !== "local") return
      for (const [key, change] of Object.entries(changes)) receive(key, change.newValue)
    }

    chrome.storage.onChanged.addListener(listener)
    void chrome.storage.local.get(null).then((items) => {
      for (const [key, value] of Object.entries(items)) receive(key, value)
    }).catch(console.error)

    return () => {
      stopped = true
      chrome.storage.onChanged.removeListener(listener)
    }
  }
}
/**
 * Idioma da interface. Fica fora de `opencode.config` porque o onboarding (e a
 * página de configurações antes do pareamento) precisa ler e trocar o idioma.
 */
const LOCALE_KEY = "ui.locale"

export async function getConfig(): Promise<OpencodeConfig | null> {
  const data = await chrome.storage.local.get(CONFIG_KEY)
  const value = data[CONFIG_KEY] as OpencodeConfig | undefined
  return value?.baseUrl && value?.token ? value : null
}

export async function setConfig(config: OpencodeConfig | null): Promise<void> {
  if (config === null) {
    await chrome.storage.local.remove(CONFIG_KEY)
    return
  }
  await chrome.storage.local.set({ [CONFIG_KEY]: config })
}

export async function getAllowList(): Promise<string[]> {
  const data = await chrome.storage.local.get(ALLOW_KEY)
  const value = data[ALLOW_KEY]
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
}

export async function setAllowList(hosts: string[]): Promise<void> {
  await chrome.storage.local.set({ [ALLOW_KEY]: [...new Set(hosts)] })
}

export async function getDenyList(): Promise<string[]> {
  const data = await chrome.storage.local.get(DENY_KEY)
  const value = data[DENY_KEY]
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : []
}

export async function setDenyList(hosts: string[]): Promise<void> {
  await chrome.storage.local.set({ [DENY_KEY]: [...new Set(hosts)] })
}

/** Persiste as duas listas em uma única operação do storage do Chrome. */
export async function setPermissionLists(allow: string[], deny: string[]): Promise<void> {
  await chrome.storage.local.set({
    [ALLOW_KEY]: [...new Set(allow)],
    [DENY_KEY]: [...new Set(deny)],
  })
}

const LOCALE_VALUES = new Set<LocalePreference>(LOCALES)

export async function getLocalePreference(): Promise<LocalePreference | null> {
  const data = await chrome.storage.local.get(LOCALE_KEY)
  const value = data[LOCALE_KEY]
  return typeof value === "string" && LOCALE_VALUES.has(value as LocalePreference)
    ? (value as LocalePreference)
    : null
}

export async function setLocalePreference(preference: LocalePreference): Promise<void> {
  await chrome.storage.local.set({ [LOCALE_KEY]: preference })
}
