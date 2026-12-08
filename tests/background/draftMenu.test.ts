import { describe, expect, it, vi } from "vitest"
import { DraftMenu } from "../../src/background/draftMenu"
import { DRAFT_ELEMENT_REQUEST } from "../../src/shared/protocol"

const url = "https://example.com/settings?secret=value#section"
const tab = { id: 12, windowId: 2, active: true, url }

describe("DraftMenu", () => {
  it("registra as ações nativas e entrega cada tipo apenas ao rascunho de destino", async () => {
    new DraftMenu(async () => "ses_target").install()
    chrome.runtime.onInstalled.emit()
    await vi.waitFor(() => expect(chrome.contextMenus.create).toHaveBeenCalledTimes(5))
    chrome.tabs.query.mockResolvedValue([tab])
    chrome.tabs.sendMessage.mockResolvedValue({ selector: "#save", text: "Save", url })
    const emit = (menuItemId: string, extra = {}) => chrome.contextMenus.onClicked.emit({ menuItemId, pageUrl: url, ...extra }, tab)
    emit("opencode.addSelection", { selectionText: "Selected" })
    emit("opencode.appendSelection", { selectionText: "Editable text" })
    emit("opencode.attachSelection", { selectionText: '{"ok":true}' })
    emit("opencode.addElement", { frameId: 3, frameUrl: url })
    emit("opencode.attachScreenshot")
    expect(chrome.sidePanel.open).toHaveBeenCalledTimes(5)
    expect(chrome.tabs.sendMessage).toHaveBeenCalledWith(12, { type: DRAFT_ELEMENT_REQUEST }, { frameId: 3 })
    expect(chrome.tabs.captureVisibleTab).toHaveBeenCalledWith(2, { format: "png" })
    await vi.waitFor(async () => {
      const delivered = Object.values(await chrome.storage.local.get(null))
      expect(delivered).toHaveLength(5)
      expect(delivered).toContainEqual(expect.objectContaining({ addition: { text: "Editable text" } }))
      const items = delivered.flatMap((delivery) => (delivery as { addition: { items?: unknown[] } }).addition.items ?? [])
      expect(delivered.every((delivery) => (delivery as { sessionID: string }).sessionID === "ses_target")).toBe(true)
      expect(items).toEqual(expect.arrayContaining([
        expect.objectContaining({ kind: "quote", text: "Selected", source: "https://example.com/settings" }),
        expect.objectContaining({ kind: "quote", text: "Save", selector: "#save" }),
        expect.objectContaining({ kind: "file", name: "selection.json", uri: "data:text/plain;base64,eyJvayI6dHJ1ZX0=" }),
        expect.objectContaining({ kind: "file", name: "screenshot.png", mime: "image/png" }),
      ]))
    })
    chrome.windows.onRemoved.emit(2)
    await vi.waitFor(async () => expect(await chrome.storage.local.get(null)).toEqual({}))
  })

  it("descarta a captura se a aba visível mudou", async () => {
    new DraftMenu(async () => "ses_target").install()
    chrome.tabs.query.mockResolvedValue([{ ...tab, id: 99 }])
    chrome.contextMenus.onClicked.emit({ menuItemId: "opencode.attachScreenshot", pageUrl: url }, tab)
    await vi.waitFor(() => expect(chrome.notifications.create).toHaveBeenCalledOnce())
    expect(await chrome.storage.local.get(null)).toEqual({})
  })
})
