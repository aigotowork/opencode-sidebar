import { DRAFT_ELEMENT_REQUEST, type DraftElementContext } from "../shared/protocol"

export class ContextElement {
  static install(): void {
    // O bridge também pode injetar o bundle de novo numa aba aberta.
    if (!Reflect.has(globalThis, DRAFT_ELEMENT_REQUEST)) {
      Reflect.set(globalThis, DRAFT_ELEMENT_REQUEST, true)
      new ContextElement().listen()
    }
  }

  private current: DraftElementContext | null = null

  private listen(): void {
    document.addEventListener("contextmenu", (event) => {
      const element = event.isTrusted
        ? event.composedPath().find((target): target is Element => target instanceof Element)
        : undefined
      if (!event.isTrusted) return
      this.current = element ? {
        selector: this.selector(element),
        text: (element.getAttribute("aria-label") || element.getAttribute("alt") || element.textContent || "")
          .trim().slice(0, 4000),
        url: location.href,
      } : null
    }, { capture: true })

    chrome.runtime.onMessage.addListener((message, _sender, respond) => {
      if (message?.type === DRAFT_ELEMENT_REQUEST) respond(this.current)
    })
  }

  private selector(element: Element): string {
    const segments: string[] = []
    for (let node: Element | null = element; node; node = node.parentElement) {
      if (node.id) {
        segments.unshift(`#${CSS.escape(node.id)}`)
        const root = node.getRootNode()
        if (root instanceof ShadowRoot) return `${this.selector(root.host)} > shadow root > ${segments.join(" > ")}`
        break
      } else {
        let index = 1
        for (let sibling = node.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
          if (sibling.localName === node.localName) index++
        }
        segments.unshift(`${CSS.escape(node.localName)}:nth-of-type(${index})`)
      }
      if (node.parentElement) continue
      const root = node.getRootNode()
      if (root instanceof ShadowRoot) return `${this.selector(root.host)} > shadow root > ${segments.join(" > ")}`
    }
    return segments.join(" > ")
  }
}
