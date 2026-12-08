import { describe, expect, it } from "vitest"
import { en, zhCN, DEFAULT_LOCALE, LOCALES, effectiveLocale, resolveLocale, translate } from "../../src/shared/i18n"

describe("English and Chinese catalog contract", () => {
  it("has exactly two languages and defaults to English", () => {
    expect(LOCALES).toEqual(["en", "zh-CN"])
    expect(DEFAULT_LOCALE).toBe("en")
    expect(effectiveLocale(null, "zh-CN")).toBe("en")
    expect(effectiveLocale("zh-CN", "en")).toBe("zh-CN")
    expect(resolveLocale("zh-Hans")).toBe("zh-CN")
    expect(resolveLocale("en-US")).toBe("en")
    expect(resolveLocale(null)).toBe("en")
  })
  it("keeps keys, message kinds and function parameters aligned", () => {
    expect(Object.keys(zhCN).sort()).toEqual(Object.keys(en).sort())
    const fields = (value: unknown) => [...new Set([...String(value).matchAll(/p\.([A-Za-z_][A-Za-z0-9_]*)/g)].map((match) => match[1]))].sort()
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      const source = en[key]
      const translated = zhCN[key]
      expect(typeof translated).toBe(typeof source)
      if (typeof source === "string") {
        expect(source.trim()).not.toBe("")
        expect(String(translated).trim()).not.toBe("")
      } else {
        expect(fields(translated)).toEqual(fields(source))
        const parameters = Object.fromEntries(fields(source).map((field) => [field, ["id", "count", "percent", "seconds", "code", "tabId", "x", "y"].includes(field) ? 7 : "value"]))
        for (const message of [source, translated]) {
          const text = (message as (input: unknown) => string)(parameters)
          expect(text.trim()).not.toBe("")
          expect(text).not.toMatch(/undefined|NaN/)
        }
      }
    }
  })
  it("translates text and parameters", () => {
    expect(translate("en", "app.retry")).toBe("Try again")
    expect(translate("zh-CN", "app.retry")).toBe("重试")
    expect(translate("en", "composer.contextPercent", { tokens: "1,200", percent: 6 })).toBe("Context 1,200 (6%)")
  })
})
