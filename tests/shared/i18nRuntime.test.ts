import { describe, expect, it, vi } from "vitest"
import { chromeMock } from "../setup"
import { getLocalePreference, setLocalePreference } from "../../src/shared/storage"
import { applyLocalePreference, browserLanguage, currentLocale, loadLocale, setLocale, subscribeLocale, t, watchLocalePreference } from "../../src/shared/i18n/runtime"

describe("runtime language preference", () => {
  it("uses English regardless of browser language until explicitly selected", async () => {
    chrome.i18n.getUILanguage.mockReturnValue("zh-CN")
    expect(browserLanguage()).toBe("zh-CN")
    await expect(loadLocale()).resolves.toBe("en")
    await setLocalePreference("zh-CN")
    await expect(loadLocale()).resolves.toBe("zh-CN")
    expect(t("app.retry")).toBe("重试")
    expect(await getLocalePreference()).toBe("zh-CN")
  })
  it("handles missing browser APIs and invalid stored preferences", async () => {
    chrome.i18n.getUILanguage.mockImplementation(() => { throw new Error("unavailable") })
    expect(browserLanguage()).toBe(navigator.language)
    await chrome.storage.local.set({ "ui.locale": "unsupported" })
    expect(await getLocalePreference()).toBeNull()
    await expect(loadLocale()).resolves.toBe("en")
  })
  it("notifies subscribers only while subscribed", async () => {
    const listener = vi.fn()
    const stop = subscribeLocale(listener)
    await applyLocalePreference("zh-CN")
    expect(listener).toHaveBeenCalled()
    stop()
    const count = listener.mock.calls.length
    await applyLocalePreference("en")
    expect(listener).toHaveBeenCalledTimes(count)
  })
  it("watches only the local preference and defaults on removal", () => {
    setLocale("zh-CN")
    watchLocalePreference()
    chromeMock.__state.emitStorageChanged({ "ui.locale": { newValue: "en" } }, "session")
    expect(currentLocale()).toBe("zh-CN")
    chromeMock.__state.emitStorageChanged({ "ui.locale": { newValue: "en" } }, "local")
    expect(currentLocale()).toBe("en")
    chromeMock.__state.emitStorageChanged({ "ui.locale": { newValue: "zh-CN" } }, "local")
    expect(currentLocale()).toBe("zh-CN")
    chromeMock.__state.emitStorageChanged({ "ui.locale": { newValue: undefined } }, "local")
    expect(currentLocale()).toBe("en")
  })
})
