import { describe, expect, it, vi } from "vitest"
import { OpenCodeSidebar } from "../../src/sdk"
import { PAGE_CHANNEL, PAGE_VERSION } from "../../src/shared/pageProtocol"

describe("page SDK", () => {
  function page() {
    const target = new EventTarget() as Window
    Object.assign(target, { location: { origin: "https://example.com", protocol: "https:" }, postMessage: vi.fn() })
    return target
  }

  it("reports absence after the probe timeout", async () => {
    vi.useFakeTimers()
    const client = new OpenCodeSidebar(page())
    const result = client.probe()
    await vi.advanceTimersByTimeAsync(1501)
    expect(await result).toEqual({ available: false, reason: "not-installed" })
    vi.useRealTimers()
  })

  it("sends explicit session IDs and standard File attachments", async () => {
    const target = page()
    const client = new OpenCodeSidebar(target)
    const result = client.append({ text: "Feedback", files: [new File(["hello"], "note.txt", { type: "text/plain" })] }, { id: "test", sessionID: "ses_1" })
    await vi.waitFor(() => expect(target.postMessage).toHaveBeenCalled())
    expect(vi.mocked(target.postMessage).mock.calls[0][0]).toMatchObject({ operation: "draft.append", sessionID: "ses_1", content: { text: "Feedback", files: [{ name: "note.txt", uri: "data:text/plain;base64,aGVsbG8=" }] } })
    target.dispatchEvent(new MessageEvent("message", { source: target, origin: "https://example.com", data: { channel: PAGE_CHANNEL, version: PAGE_VERSION, id: "test", ok: true, result: { sessionID: "ses_1", status: "queued" } } }))
    expect(await result).toEqual({ sessionID: "ses_1", status: "queued" })
  })

  it("ignores foreign replies and surfaces protocol errors", async () => {
    const target = page()
    const client = new OpenCodeSidebar(target)
    const result = client.listSessions({ project: "feedback" }, { id: "test" })
    const response = { channel: PAGE_CHANNEL, version: PAGE_VERSION, id: "test", ok: false, error: { code: "DENIED", message: "Denied" } }
    target.dispatchEvent(new MessageEvent("message", { source: target, origin: "https://evil.example", data: response }))
    target.dispatchEvent(new MessageEvent("message", { source: target, origin: "https://example.com", data: response }))
    await expect(result).rejects.toMatchObject({ code: "DENIED" })
  })

  it("supports send, successful probe, unsupported pages and transport failure", async () => {
    const target = page()
    const client = new OpenCodeSidebar(target)
    const reply = (id: string, result: unknown) => target.dispatchEvent(new MessageEvent("message", {
      source: target, origin: "https://example.com", data: { channel: PAGE_CHANNEL, version: PAGE_VERSION, id, ok: true, result },
    }))
    const probe = client.probe({ id: "probe" })
    reply("probe", { available: true })
    expect(await probe).toEqual({ available: true })
    const send = client.send({ text: "Send", files: [{ uri: "data:text/plain;base64,aA==", name: "a.txt" }] }, { id: "send" })
    await vi.waitFor(() => expect(target.postMessage).toHaveBeenCalledTimes(2))
    reply("send", { sessionID: "ses_1", status: "sent" })
    expect(await send).toEqual({ sessionID: "ses_1", status: "sent" })
    vi.mocked(target.postMessage).mockImplementationOnce(() => { throw new Error("unavailable") })
    expect(await client.probe()).toEqual({ available: false, reason: "offline" })
    Object.assign(target.location, { protocol: "file:" })
    expect(await client.probe()).toEqual({ available: false, reason: "unsupported" })
    await expect(client.append({ text: "x".repeat(100001) })).rejects.toMatchObject({ code: "TOO_LARGE" })
    await expect(client.append({ text: "", files: [new File([new Uint8Array(25 * 1024 * 1024)], "large.bin")] })).rejects.toMatchObject({ code: "TOO_LARGE" })
  })
})
