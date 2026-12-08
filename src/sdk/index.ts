import {
  PAGE_CHANNEL, PAGE_VERSION, MAX_MESSAGE_BYTES, MAX_FILES, MAX_TEXT_LENGTH, PageProtocolError,
  type MessageContent, type PageOperation, type PageReceipt, type PageRequest,
  type PageResponse, type PageResult, type ProbeResult, type SessionEntry,
} from "../shared/pageProtocol"

export type { MessageContent, PageReceipt, ProbeResult, SessionEntry } from "../shared/pageProtocol"
export { PageProtocolError } from "../shared/pageProtocol"

export interface BrowserMessageContent extends Omit<MessageContent, "files"> {
  files?: readonly (NonNullable<MessageContent["files"]>[number] | File)[]
}
export interface RequestOptions {
  /** Reuse the same ID and payload after a timeout. */
  id?: string
  timeoutMs?: number
}
export interface DeliveryOptions extends RequestOptions { sessionID?: string }

/** Cliente público da página; não precisa de token nem conhece o servidor local. */
export class OpenCodeSidebar {
  constructor(private readonly page: Window = window) {}

  async probe(options: RequestOptions = {}): Promise<ProbeResult> {
    if (!/^https?:$/.test(this.page.location.protocol)) return { available: false, reason: "unsupported" }
    try {
      return await this.request("probe", {}, { timeoutMs: 1500, ...options }) as ProbeResult
    } catch (error) {
      if (error instanceof PageProtocolError && error.code === "TIMEOUT") return { available: false, reason: "not-installed" }
      return { available: false, reason: "offline" }
    }
  }

  listSessions(input: { project: string }, options?: RequestOptions): Promise<SessionEntry[]> {
    return this.request("sessions.list", input, options) as Promise<SessionEntry[]>
  }

  async append(content: BrowserMessageContent, options: DeliveryOptions = {}): Promise<PageReceipt> {
    return this.request("draft.append", { content: await this.encode(content), sessionID: options.sessionID }, options) as Promise<PageReceipt>
  }

  async send(content: BrowserMessageContent, options: DeliveryOptions = {}): Promise<PageReceipt> {
    return this.request("message.send", { content: await this.encode(content), sessionID: options.sessionID }, options) as Promise<PageReceipt>
  }

  private async encode(content: BrowserMessageContent): Promise<MessageContent> {
    const files = content.files ?? []
    if (content.text.length > MAX_TEXT_LENGTH || files.length > MAX_FILES) throw new PageProtocolError("TOO_LARGE", "Message exceeds limits")
    const bytes = files.reduce((sum, file) => sum + (file instanceof File ? file.size : (file.uri.split(",")[1]?.length ?? 0) * 3 / 4), new TextEncoder().encode(content.text).length)
    if (bytes > MAX_MESSAGE_BYTES) throw new PageProtocolError("TOO_LARGE", "Message exceeds 24 MiB")
    const encoded = await Promise.all(files.map(async (file) => {
      if (!(file instanceof File)) return file
      const uri = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.onabort = () => reject(new PageProtocolError("INVALID_REQUEST", "File reading was aborted"))
        reader.readAsDataURL(file.type ? file : new Blob([file], { type: "application/octet-stream" }))
      })
      return { uri, name: file.name }
    }))
    return { text: content.text, ...(encoded.length ? { files: encoded } : {}) }
  }

  private request(operation: PageOperation, payload: Pick<PageRequest, "sessionID" | "project" | "content">, options: RequestOptions = {}): Promise<PageResult> {
    const id = options.id ?? crypto.randomUUID()
    const request: PageRequest = { channel: PAGE_CHANNEL, version: PAGE_VERSION, id, operation, ...payload }
    return new Promise((resolve, reject) => {
      const cleanup = () => {
        this.page.removeEventListener("message", receive)
        clearTimeout(timer)
      }
      const receive = (event: MessageEvent<PageResponse>) => {
        const response = event.data
        if (event.source !== this.page || event.origin !== this.page.location.origin ||
          response?.channel !== PAGE_CHANNEL || response.version !== PAGE_VERSION || response.id !== id || typeof response.ok !== "boolean") return
        cleanup()
        if (response.ok) resolve(response.result)
        else reject(new PageProtocolError(response.error.code, response.error.message))
      }
      const timer = setTimeout(() => {
        cleanup()
        reject(new PageProtocolError("TIMEOUT", "No response; retry the same request ID to query its outcome"))
      }, options.timeoutMs ?? 120_000)
      this.page.addEventListener("message", receive)
      try { this.page.postMessage(request, this.page.location.origin) }
      catch (error) { cleanup(); reject(error) }
    })
  }
}
