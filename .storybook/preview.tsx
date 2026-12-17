import type { Preview } from "@storybook/react-vite"
import "../src/styles/app.css"
import { setLocale } from "../src/shared/i18n/runtime"
import type { Locale } from "../src/shared/i18n"
import { setThemeInMemory, type ThemePreference } from "../src/shared/theme"

// Storybook 11 uses initialGlobals; defaultValue keeps toolbar metadata intact.
const localeToolbar = {
  description: "Locale",
  defaultValue: "en",
  toolbar: {
    icon: "globe",
    dynamicTitle: true,
    items: [
      { value: "zh-CN", title: "简体中文" },
      { value: "en", title: "English" },
    ],
  },
} satisfies NonNullable<Preview["globalTypes"]>[string] & { defaultValue: Locale }

const themeToolbar = {
  description: "Theme",
  defaultValue: "light",
  toolbar: {
    icon: "mirror",
    dynamicTitle: true,
    items: [
      { value: "light", title: "Light" },
      { value: "dark", title: "Dark" },
    ],
  },
} satisfies NonNullable<Preview["globalTypes"]>[string] & { defaultValue: ThemePreference }

const preview: Preview = {
  globalTypes: {
    locale: localeToolbar,
    theme: themeToolbar,
  },
  initialGlobals: { locale: "en", theme: "light" },
  decorators: [
    (Story, context) => {
      setLocale((context.globals.locale as Locale) || "en")
      setThemeInMemory((context.globals.theme as ThemePreference) || "light")
      return (
        <>
          <style>{"body { background: var(--bg); }"}</style>
          <Story />
        </>
      )
    },
  ],
  parameters: {
    layout: "centered",
  },
}

export default preview
