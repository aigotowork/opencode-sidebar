import { DraftFileError, DraftFiles, type DraftAddition } from "../shared/draft"
import { DRAFT_ELEMENT_REQUEST, type DraftElementContext } from "../shared/protocol"
import { DraftInbox } from "../shared/storage"
import { loadLocale, t } from "../shared/i18n/runtime"

const MENU_ITEMS = [
  { id: "opencode.addSelection", title: "composer.addSelection", contexts: ["selection"] },
  { id: "opencode.appendSelection", title: "composer.appendSelection", contexts: ["selection"] },
  { id: "opencode.attachSelection", title: "composer.attachSelection", contexts: ["selection"] },
  { id: "opencode.addElement", title: "composer.addElement", contexts: ["all"] },
  { id: "opencode.attachScreenshot", title: "composer.attachScreenshot", contexts: ["all"] },
] as const

type MenuAction = (typeof MENU_ITEMS)[number]["id"]

export class DraftMenu {
  constructor(private readonly targetSession: () => Promise<string | null>) {}

  install(): void {
    chrome.runtime.onInstalled.addListener(() => void this.register().catch(console.error))
    chrome.contextMenus?.onClicked.addListener((info, tab) => this.onClick(info, tab))
    chrome.windows.onRemoved.addListener((windowId) => {
      void DraftInbox.discardWindow(windowId).catch(console.error)
    })
  }

  refreshTitles(): void {
    for (const item of MENU_ITEMS) {
      chrome.contextMenus?.update(item.id, { title: t(item.title) }, () => { void chrome.runtime.lastError })
    }
  }

  private async register(): Promise<void> {
    if (!chrome.contextMenus) return
    await loadLocale()
    await new Promise<void>((resolve, reject) => chrome.contextMenus.removeAll(() => {
      const error = chrome.runtime.lastError
      if (error) reject(new Error(error.message))
      else resolve()
    }))
    for (const item of MENU_ITEMS) {
      chrome.contextMenus.create({
        id: item.id,
        title: t(item.title),
        contexts: [...item.contexts],
        documentUrlPatterns: ["http://*/*", "https://*/*"],
      }, () => {
        if (chrome.runtime.lastError) console.error(chrome.runtime.lastError.message)
      })
    }
  }

  private onClick(info: chrome.contextMenus.OnClickData, tab?: chrome.tabs.Tab): void {
    const action = MENU_ITEMS.find((item) => item.id === info.menuItemId)?.id
    if (!action || tab?.id === undefined || tab.windowId < 0) return
    const item = this.capture(action, info, tab, tab.id)
    const session = this.targetSession()
    // A abertura precisa usar o gesto do próprio menu, antes de qualquer await.
    void chrome.sidePanel.open({ windowId: tab.windowId }).catch(() => undefined)
    void Promise.all([item, session]).then(async ([addition, sessionID]) => {
      if (addition) await DraftInbox.add({ windowId: tab.windowId, sessionID, addition })
    }).catch((error: unknown) => {
      const message = error instanceof DraftFileError && error.reason === "tooLarge"
        ? t("composer.fileTooLarge", { name: error.filename })
        : t("composer.captureFailed")
      void chrome.notifications.create({
        type: "basic", iconUrl: chrome.runtime.getURL("icons/icon-128.png"),
        title: t("app.brand"), message,
      }).catch(console.error)
    })
  }

  private async capture(action: MenuAction, info: chrome.contextMenus.OnClickData, tab: chrome.tabs.Tab, tabID: number): Promise<DraftAddition | undefined> {
    const frameURL = info.frameUrl || info.pageUrl || tab.url
    const source = this.sourceURL(frameURL)
    const selection = info.selectionText?.trim() ? info.selectionText : undefined
    switch (action) {
      case "opencode.addSelection":
        return selection ? { items: [{ kind: "quote", id: crypto.randomUUID(), text: selection, source }] } : undefined
      case "opencode.appendSelection":
        return selection ? { text: selection } : undefined
      case "opencode.attachSelection":
        return selection ? { items: [DraftFiles.fromSelection(selection, source)] } : undefined
      case "opencode.addElement": {
        const context = await chrome.tabs.sendMessage(tabID, { type: DRAFT_ELEMENT_REQUEST }, { frameId: info.frameId ?? 0 }) as DraftElementContext | null
        if (!context || context.url !== frameURL) throw new Error("Element is no longer available")
        return { items: [{ kind: "quote", id: crypto.randomUUID(), text: context.text || context.selector, selector: context.selector, source }] }
      }
      case "opencode.attachScreenshot": {
        if (!tab.active) throw new Error("Tab is no longer active")
        const uri = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" })
        const [visible] = await chrome.tabs.query({ active: true, windowId: tab.windowId })
        if (visible?.id !== tabID || visible.url !== tab.url) throw new Error("Tab changed during screenshot")
        return { items: [DraftFiles.fromDataURL("screenshot.png", uri, this.sourceURL(tab.url))] }
      }
    }
  }

  private sourceURL(value?: string): string | undefined {
    if (!value) return undefined
    try {
      const url = new URL(value)
      if (url.protocol === "http:" || url.protocol === "https:") return `${url.origin}${url.pathname}`
    } catch { /* URLs sem origem web não são incluídas. */ }
    return undefined
  }
}
