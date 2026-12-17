import { afterEach, describe, expect, it, vi } from "vitest"
import {
  applyThemePreference,
  currentTheme,
  currentThemePreference,
  getThemePreference,
  loadTheme,
  setThemeInMemory,
  subscribeTheme,
  watchThemePreference,
} from "../../src/shared/theme"

describe("shared/theme", () => {
  afterEach(() => {
    setThemeInMemory("light")
    vi.restoreAllMocks()
  })

  it("persists and resolves light, dark, and system theme preferences", async () => {
    await expect(getThemePreference()).resolves.toBe("system")

    const changes: string[] = []
    const unsubscribe = subscribeTheme((next) => changes.push(next))

    await expect(applyThemePreference("dark")).resolves.toBe("dark")
    expect(currentTheme()).toBe("dark")
    expect(currentThemePreference()).toBe("dark")
    expect(document.documentElement.dataset.theme).toBe("dark")
    expect(changes).toEqual(["dark"])

    await expect(getThemePreference()).resolves.toBe("dark")
    await expect(loadTheme()).resolves.toBe("dark")

    await expect(applyThemePreference("light")).resolves.toBe("light")
    expect(document.documentElement.dataset.theme).toBe("light")
    expect(changes).toEqual(["dark", "light"])

    unsubscribe()
  })

  it("reacts to chrome.storage changes via watchThemePreference", async () => {
    watchThemePreference()
    await chrome.storage.local.set({ "ui.theme": "dark" })
    expect(currentTheme()).toBe("dark")
    await chrome.storage.local.set({ "ui.theme": "invalid" })
    expect(currentThemePreference()).toBe("system")
  })
})
