import { describe, expect, it, vi } from "vitest"
import { PageBridge } from "../../src/content/pageBridge"
import { PAGE_CHANNEL, PAGE_REQUEST, PAGE_VERSION } from "../../src/shared/pageProtocol"

describe("page bridge", () => {
  it("installs once and forwards only same-document requests", async () => {
    const listen = vi.spyOn(window, "addEventListener")
    Reflect.deleteProperty(globalThis, PAGE_REQUEST)
    PageBridge.install()
    PageBridge.install()
    const listener = listen.mock.calls.find(([type]) => type === "message")![1] as (event: MessageEvent) => void
    const request = { channel: PAGE_CHANNEL, version: PAGE_VERSION, id: "test", operation: "probe" }
    const response = { ...request, ok: true, result: { available: true } }
    chrome.runtime.sendMessage.mockResolvedValue(response)
    const post = vi.spyOn(window, "postMessage").mockImplementation(() => {})
    listener(new MessageEvent("message", { source: window, origin: location.origin, data: request }))
    await vi.waitFor(() => expect(post).toHaveBeenCalledWith(response, location.origin))
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: PAGE_REQUEST, request })
    chrome.runtime.sendMessage.mockClear()
    listener(new MessageEvent("message", { source: window, origin: "https://evil.example", data: request }))
    listener(new MessageEvent("message", { source: null, origin: location.origin, data: request }))
    listener(new MessageEvent("message", { source: window, origin: location.origin, data: response }))
    expect(chrome.runtime.sendMessage).not.toHaveBeenCalled()
    chrome.runtime.sendMessage.mockRejectedValueOnce(new Error("gone"))
    listener(new MessageEvent("message", { source: window, origin: location.origin, data: request }))
    await vi.waitFor(() => expect(post).toHaveBeenCalledWith(expect.objectContaining({ ok: false, error: { code: "UNAVAILABLE", message: expect.any(String) } }), location.origin))
    window.removeEventListener("message", listener)
    Reflect.deleteProperty(globalThis, PAGE_REQUEST)
  })
})
