import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { expect, it } from "vitest"
import App from "../src/options/App"

it("defaults to English and persists an explicit Chinese selection", async () => {
  chrome.i18n.getUILanguage.mockReturnValue("zh-CN")
  chrome.runtime.sendMessage.mockResolvedValue({ ok: true, snapshot: {
    config: null, models: [], sessions: [], activeSessionID: null, messages: [],
    relay: { connected: false, url: "ws://127.0.0.1:8799" }, busy: false,
    connection: { phase: "offline", failure: null, detail: null, attempts: 0, lastOnlineAt: null, offlineSince: null },
    defaultModel: null, agents: [], commands: [], statusMessage: null,
  } })
  const user = userEvent.setup()
  render(<App />)
  const language = await screen.findByLabelText("Interface language")
  expect(language).toHaveValue("en")
  expect(language.querySelectorAll("option")).toHaveLength(2)
  await user.selectOptions(language, "zh-CN")
  await screen.findByRole("heading", { name: "语言" })
  await waitFor(async () => expect(await chrome.storage.local.get("ui.locale")).toEqual({ "ui.locale": "zh-CN" }))
})
