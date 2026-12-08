import type { Preview } from "@storybook/react-vite"
import "../src/styles/app.css"
import { setLocale } from "../src/shared/i18n/runtime"
import type { Locale } from "../src/shared/i18n"

// Storybook 11 usa initialGlobals; defaultValue preserva os metadados do seletor.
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

const preview: Preview = {
  globalTypes: {
    locale: localeToolbar,
  },
  initialGlobals: { locale: "en" },
  decorators: [
    (Story, context) => {
      setLocale((context.globals.locale as Locale) || "en")
      return (
        <>
          <style>{"body { background: #fafafa; }"}</style>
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
