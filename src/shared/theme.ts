export const THEME_PREFERENCES = ["system", "light", "dark"] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]
export type ResolvedTheme = "light" | "dark"

const THEME_KEY = "ui.theme"
const VALID = new Set<ThemePreference>(THEME_PREFERENCES)
const listeners = new Set<(theme: ResolvedTheme) => void>()

let preference: ThemePreference = "system"
let resolved: ResolvedTheme = "light"
let watching = false

export function resolveTheme(pref: ThemePreference): ResolvedTheme {
  if (pref === "light" || pref === "dark") return pref
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"
  }
  return "light"
}

export function currentThemePreference(): ThemePreference {
  return preference
}

export function currentTheme(): ResolvedTheme {
  return resolved
}

function applyResolved(next: ResolvedTheme): void {
  const changed = resolved !== next
  resolved = next
  if (typeof document !== "undefined") {
    document.documentElement.dataset.theme = next
    document.documentElement.style.colorScheme = next
  }
  if (changed) {
    for (const listener of listeners) listener(next)
  }
}

export function setThemeInMemory(pref: ThemePreference): ResolvedTheme {
  preference = VALID.has(pref) ? pref : "system"
  const next = resolveTheme(preference)
  applyResolved(next)
  return next
}

export function subscribeTheme(listener: (theme: ResolvedTheme) => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export async function getThemePreference(): Promise<ThemePreference> {
  if (typeof chrome === "undefined" || !chrome.storage?.local) return "system"
  const data = await chrome.storage.local.get(THEME_KEY)
  const raw = data[THEME_KEY]
  return typeof raw === "string" && VALID.has(raw as ThemePreference)
    ? (raw as ThemePreference)
    : "system"
}

export async function applyThemePreference(pref: ThemePreference): Promise<ResolvedTheme> {
  const next = setThemeInMemory(pref)
  if (typeof chrome !== "undefined" && chrome.storage?.local) {
    await chrome.storage.local.set({ [THEME_KEY]: preference })
  }
  return next
}

export async function loadTheme(): Promise<ResolvedTheme> {
  const saved = await getThemePreference().catch(() => "system" as const)
  return setThemeInMemory(saved)
}

export function watchThemePreference(): void {
  if (watching) return
  watching = true
  if (typeof chrome !== "undefined" && chrome.storage?.onChanged) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !(THEME_KEY in changes)) return
      const raw = changes[THEME_KEY].newValue
      const pref = typeof raw === "string" && VALID.has(raw as ThemePreference)
        ? (raw as ThemePreference)
        : "system"
      setThemeInMemory(pref)
    })
  }
  if (typeof window !== "undefined" && typeof window.matchMedia === "function") {
    const media = window.matchMedia("(prefers-color-scheme: dark)")
    const onMediaChange = () => {
      if (preference === "system") applyResolved(resolveTheme("system"))
    }
    media.addEventListener?.("change", onMediaChange)
  }
}
