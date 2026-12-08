import { DraftFiles, MAX_ATTACHMENT_BYTES, type DraftAddition } from "../shared/draft"
import { DraftInbox } from "../shared/storage"
import {
  MAX_FILES, MAX_MESSAGE_BYTES, MAX_TEXT_LENGTH, PAGE_CHANNEL, PAGE_VERSION, PageProtocolError,
  type MessageContent, type PageOperation, type PageReceipt, type PageRequest, type PageResponse,
  type ProbeResult, type SessionEntry,
} from "../shared/pageProtocol"

interface SubmissionRecord {
  fingerprint: string
  sessionID: string
  receipt?: PageReceipt
}
export interface PageSubmissionHost {
  probe(): Promise<ProbeResult>
  session(id?: string): Promise<string | null>
  list(project: string): Promise<SessionEntry[]>
  authorize(operation: PageOperation, origin: string, sessionID: string, detail: string): Promise<boolean>
  send(sessionID: string, id: string, content: MessageContent): Promise<void>
}

export class SubmissionContent {
  readonly value: MessageContent
  readonly addition: DraftAddition

  constructor(input: unknown) {
    if (!input || typeof input !== "object") throw new PageProtocolError("INVALID_REQUEST", "Content is required")
    const value = input as MessageContent
    if (typeof value.text !== "string" || (value.files !== undefined && !Array.isArray(value.files))) throw new PageProtocolError("INVALID_REQUEST", "Expected text and optional files")
    if (value.text.length > MAX_TEXT_LENGTH || (value.files?.length ?? 0) > MAX_FILES) throw new PageProtocolError("TOO_LARGE", "Text or file count exceeds limits")
    let bytes = new TextEncoder().encode(value.text).length
    const items = (value.files ?? []).map((file) => {
      if (!file || typeof file.uri !== "string" || (file.name !== undefined && (typeof file.name !== "string" || file.name.length > 255)) ||
        (file.description !== undefined && (typeof file.description !== "string" || file.description.length > 4000)) || file.source || file.mention) {
        throw new PageProtocolError("INVALID_REQUEST", "Expected inline files without source or mention")
      }
      const match = /^data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(file.uri)
      if (!match || match[2].length % 4) throw new PageProtocolError("INVALID_REQUEST", "Expected a base64 data URI")
      const size = match[2].length / 4 * 3 - (match[2].endsWith("==") ? 2 : match[2].endsWith("=") ? 1 : 0)
      if (size > MAX_ATTACHMENT_BYTES) throw new PageProtocolError("TOO_LARGE", "File exceeds 20 MiB")
      bytes += size
      return DraftFiles.fromDataURL(file.name || "attachment", file.uri, file.description)
    })
    if (bytes > MAX_MESSAGE_BYTES) throw new PageProtocolError("TOO_LARGE", "Message exceeds 24 MiB")
    if (!value.text.trim() && !items.length) throw new PageProtocolError("INVALID_REQUEST", "Message is empty")
    this.value = { text: value.text, files: items.map(({ uri, name, description }) => ({ uri, name, description })) }
    this.addition = { text: value.text, items }
  }
}

/** O projeto público é um nome ou ID exato, nunca um caminho ou pesquisa global. */
export class ProjectScope {
  static parse(value: unknown): string {
    if (typeof value !== "string" || !value.trim() || value !== value.trim() || value.length > 200 ||
      /[/\\~]/.test(value) || Array.from(value).some((character) => character.charCodeAt(0) < 32) || value === "." || value === ".." || value.startsWith(".")) {
      throw new PageProtocolError("INVALID_REQUEST", "Specify one project name or ID, not a path")
    }
    return value
  }

  static visible(name: string): boolean {
    return !!name.trim() && !["/", ".", "..", "~"].includes(name.trim())
  }
}

export class PageSubmissions {
  private readonly pending = new Map<string, { fingerprint: string; result: Promise<PageReceipt> }>()
  private readonly busyDocuments = new Set<string>()

  constructor(private readonly host: PageSubmissionHost) {}

  async discardTab(tabID: number): Promise<void> {
    const prefix = `page.submission.${tabID}.`
    const records = await chrome.storage.local.get(null)
    await chrome.storage.local.remove(Object.keys(records).filter((key) => key.startsWith(prefix)))
  }

  async handle(input: unknown, sender: chrome.runtime.MessageSender): Promise<PageResponse> {
    const request = input as PageRequest
    const base = { channel: PAGE_CHANNEL, version: PAGE_VERSION, id: typeof request?.id === "string" ? request.id : "" } as const
    try {
      const origin = this.origin(sender)
      if (request?.channel !== PAGE_CHANNEL || typeof request.id !== "string" || !/^[\w-]{1,128}$/.test(request.id)) throw new PageProtocolError("INVALID_REQUEST", "Invalid request envelope or ID")
      if (request.version !== PAGE_VERSION) throw new PageProtocolError("UNSUPPORTED_VERSION", "Unsupported page protocol version")
      if (request.operation === "probe") return { ...base, ok: true, result: { ...await this.host.probe(), maxMessageBytes: MAX_MESSAGE_BYTES, maxFiles: MAX_FILES, maxTextLength: MAX_TEXT_LENGTH } }
      if (request.operation === "sessions.list") {
        const project = ProjectScope.parse(request.project)
        if (!await this.host.authorize(request.operation, origin, "", project)) throw new PageProtocolError("DENIED", "Project listing was not approved")
        const result = (await this.host.list(project)).filter((entry) => ProjectScope.visible(entry.name))
        return { ...base, ok: true, result }
      }
      if (request.operation !== "draft.append" && request.operation !== "message.send") throw new PageProtocolError("INVALID_REQUEST", "Unknown operation")
      if (request.sessionID !== undefined && (typeof request.sessionID !== "string" || !/^[\w-]{1,200}$/.test(request.sessionID))) throw new PageProtocolError("INVALID_REQUEST", "Invalid session ID")
      // Captura o destino antes de ler storage, calcular hashes ou pedir consentimento.
      const target = this.host.session(request.sessionID).catch(() => null)
      const content = new SubmissionContent(request.content)
      const document = `${sender.tab!.id}.${sender.documentId ?? sender.frameId}.${origin}`
      const key = `page.submission.${document}.${request.id}`
      const fingerprint = await this.fingerprint(JSON.stringify([request.operation, request.sessionID, content.value]))
      const inFlight = this.pending.get(key)
      if (inFlight) {
        if (inFlight.fingerprint !== fingerprint) throw new PageProtocolError("CONFLICT", "Request ID belongs to different content")
        return { ...base, ok: true, result: await inFlight.result }
      }
      if (this.busyDocuments.has(document)) throw new PageProtocolError("CONFLICT", "Another request is awaiting approval")
      this.busyDocuments.add(document)
      const result = this.deliver(key, request, content, origin, sender.tab!.windowId, fingerprint, target)
      this.pending.set(key, { fingerprint, result })
      try { return { ...base, ok: true, result: await result } }
      finally { this.pending.delete(key); this.busyDocuments.delete(document) }
    } catch (error) {
      const failure = error instanceof PageProtocolError ? error : new PageProtocolError("UNAVAILABLE", "Submission failed; retry with the same request ID")
      return { ...base, ok: false, error: { code: failure.code, message: failure.message } }
    }
  }

  private async deliver(key: string, request: PageRequest, content: SubmissionContent, origin: string, windowId: number, fingerprint: string, target: Promise<string | null>): Promise<PageReceipt> {
    const existing = (await chrome.storage.local.get(key))[key] as SubmissionRecord | undefined
    if (existing && existing.fingerprint !== fingerprint) throw new PageProtocolError("CONFLICT", "Request ID belongs to different content")
    if (existing?.receipt) return existing.receipt
    const sessionID = existing?.sessionID ?? await target
    if (!sessionID) throw new PageProtocolError("NO_SESSION", "Select a conversation or supply a valid session ID")
    await chrome.storage.local.set({ [key]: { fingerprint, sessionID } satisfies SubmissionRecord })
    const detail = [content.value.text.slice(0, 4000), ...(content.value.files ?? []).map((file) => file.name || "attachment")].join("\n")
    if (!await this.host.authorize(request.operation, origin, sessionID, detail)) throw new PageProtocolError("DENIED", "Submission was not approved")
    const id = await this.fingerprint(key)
    if (request.operation === "draft.append") await DraftInbox.add({ windowId, sessionID, addition: content.addition }, id)
    else await this.host.send(sessionID, `msg_${id}`, content.value)
    const receipt: PageReceipt = { sessionID, status: request.operation === "draft.append" ? "queued" : "sent" }
    await chrome.storage.local.set({ [key]: { fingerprint, sessionID, receipt } satisfies SubmissionRecord })
    return receipt
  }

  private origin(sender: chrome.runtime.MessageSender): string {
    if (sender.id !== chrome.runtime.id || sender.tab?.id === undefined || sender.tab.windowId < 0 || !sender.url) throw new PageProtocolError("DENIED", "A web document is required")
    const url = new URL(sender.url)
    if (!/^https?:$/.test(url.protocol) || (sender.origin && sender.origin !== url.origin)) throw new PageProtocolError("DENIED", "Unsupported origin")
    return url.origin
  }

  private async fingerprint(value: string): Promise<string> {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value))
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("")
  }
}
