import { PAGE_CHANNEL, PAGE_VERSION, PAGE_REQUEST, type PageRequest, type PageResponse } from "../shared/pageProtocol"

/** A autorização é feita no background, usando a origem real do documento. */
export class PageBridge {
  static install(): void {
    if (Reflect.has(globalThis, PAGE_REQUEST)) return
    Reflect.set(globalThis, PAGE_REQUEST, true)
    window.addEventListener("message", (event: MessageEvent<PageRequest>) => {
      const request = event.data
      if (event.source !== window || event.origin !== location.origin || !/^https?:$/.test(location.protocol) ||
        request?.channel !== PAGE_CHANNEL || "ok" in request || typeof request.id !== "string") return
      void chrome.runtime.sendMessage({ type: PAGE_REQUEST, request }).then((response: PageResponse) => {
        if (response) window.postMessage(response, location.origin)
      }).catch(() => {
        window.postMessage({ channel: PAGE_CHANNEL, version: PAGE_VERSION, id: request.id, ok: false,
          error: { code: "UNAVAILABLE", message: "Extension is unavailable; reload the page" } } satisfies PageResponse, location.origin)
      })
    })
  }
}
