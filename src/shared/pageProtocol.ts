import type { SessionPromptInput } from "@opencode/client"

export const PAGE_CHANNEL = "opencode-sidebar"
export const PAGE_VERSION = 1
export const PAGE_REQUEST = "opencode:page-request"
export const MAX_MESSAGE_BYTES = 24 * 1024 * 1024
export const MAX_TEXT_LENGTH = 100_000
export const MAX_FILES = 10

export type MessageContent = Pick<SessionPromptInput, "text" | "files">
export type PageOperation = "probe" | "sessions.list" | "draft.append" | "message.send"
export interface PageRequest {
  channel: typeof PAGE_CHANNEL
  version: typeof PAGE_VERSION
  id: string
  operation: PageOperation
  sessionID?: string
  project?: string
  content?: MessageContent
}
export interface SessionEntry { id: string; name: string }
export interface PageReceipt { sessionID: string; status: "queued" | "sent" }
export interface ProbeResult {
  available: boolean
  reason?: "not-installed" | "not-configured" | "offline" | "unsupported"
  maxMessageBytes?: number
  maxFiles?: number
  maxTextLength?: number
}
export type PageResult = PageReceipt | ProbeResult | SessionEntry[]
export type PageErrorCode = "INVALID_REQUEST" | "UNSUPPORTED_VERSION" | "NO_SESSION" | "DENIED" | "TOO_LARGE" | "CONFLICT" | "UNAVAILABLE" | "TIMEOUT"
export type PageResponse = {
  channel: typeof PAGE_CHANNEL
  version: typeof PAGE_VERSION
  id: string
} & ({ ok: true; result: PageResult } | { ok: false; error: { code: PageErrorCode; message: string } })

export class PageProtocolError extends Error {
  constructor(readonly code: PageErrorCode, message: string) {
    super(message)
    this.name = "PageProtocolError"
  }
}
