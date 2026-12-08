import { describe, expect, it, vi } from "vitest"
import { PageSubmissions, ProjectScope, SubmissionContent, type PageSubmissionHost } from "../../src/background/pageSubmissions"
import { PAGE_CHANNEL, PAGE_VERSION, type PageRequest } from "../../src/shared/pageProtocol"
import { DraftInbox } from "../../src/shared/storage"

const sender = () => ({ id: chrome.runtime.id, url: "https://feedback.example/page", origin: "https://feedback.example", documentId: "document", frameId: 0, tab: { id: 10, windowId: 1 } }) as chrome.runtime.MessageSender
const request = (patch: Partial<PageRequest> = {}): PageRequest => ({ channel: PAGE_CHANNEL, version: PAGE_VERSION, id: "request-1", operation: "draft.append", content: { text: "Feedback" }, ...patch })
function setup() {
  const host: PageSubmissionHost = {
    probe: vi.fn(async () => ({ available: true })),
    session: vi.fn(async () => "ses_current"),
    list: vi.fn(async () => [{ id: "ses_1", name: "Feedback" }, { id: "root", name: "/" }]),
    authorize: vi.fn(async () => true),
    send: vi.fn(async () => {}),
  }
  return { host, service: new PageSubmissions(host) }
}

describe("page submission contract", () => {
  it("probes without exposing sessions or requiring approval", async () => {
    const { host, service } = setup()
    expect(await service.handle(request({ operation: "probe" }), sender())).toMatchObject({ ok: true, result: { available: true, maxFiles: 10 } })
    expect(host.authorize).not.toHaveBeenCalled()
  })

  it("lists one approved project and omits reserved session names", async () => {
    const { host, service } = setup()
    expect(await service.handle(request({ operation: "sessions.list", project: "feedback" }), sender())).toMatchObject({ ok: true, result: [{ id: "ses_1", name: "Feedback" }] })
    expect(host.list).toHaveBeenCalledWith("feedback")
    expect(host.authorize).toHaveBeenCalledWith("sessions.list", "https://feedback.example", "", "feedback")
    for (const project of ["/", ".", "..", "~", "~/project", "a/b", ".hidden", "", undefined]) {
      expect(await service.handle(request({ operation: "sessions.list", project }), sender())).toMatchObject({ ok: false, error: { code: "INVALID_REQUEST" } })
    }
  })

  it("appends text and images to the chosen conversation without sending", async () => {
    const { host, service } = setup()
    const input = request({ sessionID: "ses_explicit", content: { text: "Feedback", files: [{ uri: "data:image/png;base64,aGVsbG8=", name: "capture.png" }] } })
    const delivered: unknown[] = []
    const stop = DraftInbox.subscribe(1, (delivery) => delivered.push(delivery))
    expect(await service.handle(input, sender())).toMatchObject({ ok: true, result: { sessionID: "ses_current", status: "queued" } })
    expect(host.session).toHaveBeenCalledWith("ses_explicit")
    expect(delivered).toMatchObject([{ sessionID: "ses_current", addition: { text: "Feedback", items: [{ mime: "image/png", name: "capture.png" }] } }])
    expect(host.send).not.toHaveBeenCalled()
    stop()
  })

  it("deduplicates completed requests and rejects changed payloads", async () => {
    const { host, service } = setup()
    const input = request({ operation: "message.send" })
    const first = await service.handle(input, sender())
    expect(first).toMatchObject({ ok: true, result: { status: "sent" } })
    expect(await new PageSubmissions(host).handle(input, sender())).toEqual(first)
    expect(host.send).toHaveBeenCalledTimes(1)
    expect(await service.handle(request({ content: { text: "Different" } }), sender())).toMatchObject({ ok: false, error: { code: "CONFLICT" } })
  })

  it("preserves the destination after a failed send and retry", async () => {
    const { host, service } = setup()
    vi.mocked(host.send).mockRejectedValueOnce(new Error("offline"))
    expect(await service.handle(request({ operation: "message.send" }), sender())).toMatchObject({ ok: false, error: { code: "UNAVAILABLE" } })
    vi.mocked(host.session).mockResolvedValue("ses_other")
    expect(await service.handle(request({ operation: "message.send" }), sender())).toMatchObject({ ok: true, result: { sessionID: "ses_current" } })
  })

  it("does not disclose lists or write content after denial", async () => {
    const { host, service } = setup()
    vi.mocked(host.authorize).mockResolvedValue(false)
    expect(await service.handle(request(), sender())).toMatchObject({ ok: false, error: { code: "DENIED" } })
    expect(await service.handle(request({ operation: "sessions.list", project: "feedback" }), sender())).toMatchObject({ ok: false, error: { code: "DENIED" } })
    expect(host.list).not.toHaveBeenCalled()
    expect(host.send).not.toHaveBeenCalled()
  })

  it("rejects invalid origins, envelopes, versions and missing sessions", async () => {
    const { host, service } = setup()
    expect(await service.handle(request(), { ...sender(), origin: "https://other.example" })).toMatchObject({ ok: false, error: { code: "DENIED" } })
    expect(await service.handle(request(), { ...sender(), tab: undefined })).toMatchObject({ ok: false, error: { code: "DENIED" } })
    expect(await service.handle({ ...request(), version: 2 }, sender())).toMatchObject({ ok: false, error: { code: "UNSUPPORTED_VERSION" } })
    expect(await service.handle(request({ id: "a.b" }), sender())).toMatchObject({ ok: false, error: { code: "INVALID_REQUEST" } })
    vi.mocked(host.session).mockResolvedValue(null)
    expect(await service.handle(request(), sender())).toMatchObject({ ok: false, error: { code: "NO_SESSION" } })
  })

  it("validates files and text at the trust boundary", () => {
    for (const input of [null, {}, { text: "" }, { text: 1 }, { text: "x", files: {} }, { text: "x", files: [{ uri: "file:///private/token" }] }, { text: "x", files: [{ uri: "https://host/file" }] }]) {
      expect(() => new SubmissionContent(input)).toThrow()
    }
    expect(() => new SubmissionContent({ text: "x".repeat(100001) })).toThrow()
    expect(() => ProjectScope.parse("\nproject")).toThrow()
  })

  it("joins concurrent identical requests and rejects conflicting in-flight requests", async () => {
    const { host, service } = setup()
    let approve!: (value: boolean) => void
    vi.mocked(host.authorize).mockImplementation(() => new Promise((resolve) => { approve = resolve }))
    const first = service.handle(request({ operation: "message.send" }), sender())
    await vi.waitFor(() => expect(approve).toBeTypeOf("function"))
    const duplicate = service.handle(request({ operation: "message.send" }), sender())
    expect(await service.handle(request({ id: "different" }), sender())).toMatchObject({ ok: false, error: { code: "CONFLICT" } })
    expect(await service.handle(request({ operation: "message.send", content: { text: "Changed" } }), sender())).toMatchObject({ ok: false, error: { code: "CONFLICT" } })
    approve(true)
    expect(await duplicate).toEqual(await first)
    expect(host.send).toHaveBeenCalledTimes(1)
    await service.discardTab(10)
    expect(Object.keys(await chrome.storage.local.get(null)).filter((key) => key.startsWith("page.submission."))).toEqual([])
  })
})
