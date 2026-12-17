import { afterEach, describe, expect, it, vi } from "vitest"
import { DRAFT_ELEMENT_REQUEST } from "../../src/shared/protocol"
import { ContextElement } from "../../src/content/contextElement"

function makeContextEvent(path: EventTarget[], trusted = true): Event {
  return { isTrusted: trusted, composedPath: () => path } as unknown as Event
}

describe("content/ContextElement", () => {
  afterEach(() => {
    document.body.innerHTML = ""
    Reflect.deleteProperty(globalThis, DRAFT_ELEMENT_REQUEST)
    vi.restoreAllMocks()
  })

  it("captures element selector, aria-label/alt/text and responds to runtime requests", () => {
    let onContextMenu: ((event: Event) => void) | undefined
    const origAdd = document.addEventListener.bind(document)
    vi.spyOn(document, "addEventListener").mockImplementation((type, listener, options) => {
      if (type === "contextmenu" && typeof listener === "function") onContextMenu = listener
      return origAdd(type, listener, options)
    })

    ContextElement.install()
    // Calling install twice is idempotent
    ContextElement.install()
    expect(chrome.runtime.onMessage.listeners).toHaveLength(1)
    expect(onContextMenu).toBeTypeOf("function")

    const section = document.createElement("section")
    const first = document.createElement("button")
    const target = document.createElement("button")
    target.setAttribute("aria-label", "Submit order")
    section.append(first, target)
    document.body.append(section)

    onContextMenu!(makeContextEvent([target, section, document.body, document.documentElement]))
    const respond = vi.fn()
    chrome.runtime.onMessage.emit({ type: DRAFT_ELEMENT_REQUEST }, {}, respond)
    expect(respond).toHaveBeenCalledWith({
      selector: "html:nth-of-type(1) > body:nth-of-type(1) > section:nth-of-type(1) > button:nth-of-type(2)",
      text: "Submit order",
      url: location.href,
    })

    // Element with ID stops traversal at #id
    const card = document.createElement("div")
    card.id = "checkout-card"
    const img = document.createElement("img")
    img.setAttribute("alt", "Product preview")
    card.append(img)
    document.body.append(card)

    onContextMenu!(makeContextEvent([img, card]))
    const respondId = vi.fn()
    chrome.runtime.onMessage.emit({ type: DRAFT_ELEMENT_REQUEST }, {}, respondId)
    expect(respondId).toHaveBeenCalledWith({
      selector: "#checkout-card > img:nth-of-type(1)",
      text: "Product preview",
      url: location.href,
    })

    // Untrusted event is ignored
    onContextMenu!(makeContextEvent([first], false))
    const respondUntrusted = vi.fn()
    chrome.runtime.onMessage.emit({ type: DRAFT_ELEMENT_REQUEST }, {}, respondUntrusted)
    expect(respondUntrusted).toHaveBeenCalledWith({
      selector: "#checkout-card > img:nth-of-type(1)",
      text: "Product preview",
      url: location.href,
    })

    // Non-matching message type does not respond
    const respondOther = vi.fn()
    chrome.runtime.onMessage.emit({ type: "unrelated" }, {}, respondOther)
    expect(respondOther).not.toHaveBeenCalled()
  })

  it("builds shadow DOM selectors and clamps long text content", () => {
    let onContextMenu: ((event: Event) => void) | undefined
    const origAdd = document.addEventListener.bind(document)
    vi.spyOn(document, "addEventListener").mockImplementation((type, listener, options) => {
      if (type === "contextmenu" && typeof listener === "function") onContextMenu = listener
      return origAdd(type, listener, options)
    })

    ContextElement.install()
    const host = document.createElement("div")
    host.id = "widget-host"
    document.body.append(host)
    const shadow = host.attachShadow({ mode: "open" })
    const inner = document.createElement("span")
    inner.textContent = "x".repeat(4500)
    shadow.append(inner)

    onContextMenu!(makeContextEvent([inner, shadow, host]))
    const respond = vi.fn()
    chrome.runtime.onMessage.emit({ type: DRAFT_ELEMENT_REQUEST }, {}, respond)
    expect(respond).toHaveBeenCalledWith({
      selector: "#widget-host > shadow root > span:nth-of-type(1)",
      text: "x".repeat(4000),
      url: location.href,
    })

    // Shadow node with id
    const innerWithId = document.createElement("p")
    innerWithId.id = "notice"
    innerWithId.textContent = "Alert"
    shadow.append(innerWithId)
    onContextMenu!(makeContextEvent([innerWithId, shadow, host]))
    const respondShadowId = vi.fn()
    chrome.runtime.onMessage.emit({ type: DRAFT_ELEMENT_REQUEST }, {}, respondShadowId)
    expect(respondShadowId).toHaveBeenCalledWith({
      selector: "#widget-host > shadow root > #notice",
      text: "Alert",
      url: location.href,
    })
  })
})
