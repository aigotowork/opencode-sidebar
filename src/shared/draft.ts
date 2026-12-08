import type { SessionPromptInput } from "@opencode/client"

export const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024

type PromptFile = NonNullable<SessionPromptInput["files"]>[number]
type DraftPrompt = Pick<SessionPromptInput, "text" | "files">

export interface DraftFile extends PromptFile {
  kind: "file"
  id: string
  mime: string
  name: string
}

export interface DraftQuote {
  kind: "quote"
  id: string
  text: string
  source?: string
  selector?: string
  comment?: string
}

export type DraftItem = DraftFile | DraftQuote

export interface DraftAddition {
  text?: string
  items?: readonly DraftItem[]
}

export class ConversationDraft {
  constructor(
    readonly text = "",
    readonly items: readonly DraftItem[] = [],
    readonly messageID?: string,
  ) {}

  get empty(): boolean {
    return !this.text.trim() && this.items.length === 0
  }

  get files(): DraftFile[] {
    return this.items.filter((item): item is DraftFile => item.kind === "file")
  }

  withText(text: string): ConversationDraft {
    return text === this.text ? this : new ConversationDraft(text, this.items)
  }

  append({ text, items = [] }: DraftAddition): ConversationDraft {
    return new ConversationDraft([this.text, text].filter(Boolean).join("\n\n"), [...this.items, ...items])
  }

  remove(id: string): ConversationDraft {
    return new ConversationDraft(this.text, this.items.filter((item) => item.id !== id))
  }

  comment(id: string, comment: string): ConversationDraft {
    return new ConversationDraft(this.text, this.items.map((item) =>
      item.kind === "quote" && item.id === id ? { ...item, comment } : item,
    ))
  }

  restoreAfterFailure(newer: ConversationDraft): ConversationDraft {
    return newer.empty ? this : this.append(newer)
  }

  submissionID(): string {
    return this.messageID ?? `msg_${crypto.randomUUID()}`
  }

  toPrompt(body = this.text): DraftPrompt {
    const quotes = this.items.flatMap((item) => {
      if (item.kind !== "quote") return []
      const source = item.source ? ` (${item.source})` : ""
      const selector = item.selector ? `\nElement: ${item.selector}` : ""
      const quote = item.text.split(/\r?\n/).map((line) => `> ${line}`).join("\n")
      const comment = item.comment?.trim() ? `\n\nComment: ${item.comment.trim()}` : ""
      return [`Quoted webpage content${source}:${selector}\n${quote}${comment}`]
    })
    const files = this.files.map(({ uri, name, description }) => ({ uri, name, description }))
    return {
      text: [body.trim(), ...quotes].filter(Boolean).join("\n\n"),
      ...(files.length ? { files } : {}),
    }
  }
}

export interface MessageAttachment {
  name?: string
  image?: string
}

export const IMAGE_TYPES = ["image/png", "image/jpeg", "image/gif", "image/webp"] as const

export function isPromptImage(mime: string): boolean {
  return IMAGE_TYPES.some((type) => type === mime)
}

export class DraftFileError extends Error {
  constructor(readonly reason: "tooLarge" | "unsupported", readonly filename: string) {
    super(reason)
  }
}

export class DraftFiles {
  static fromDataURL(name: string, uri: string, description?: string): DraftFile {
    const match = /^data:([\w.+-]+\/[\w.+-]+);base64,([A-Za-z0-9+/]*={0,2})$/.exec(uri)
    if (!match || match[2].length % 4) throw new DraftFileError("unsupported", name)
    const encoded = match[2]
    const padding = encoded.endsWith("==") ? 2 : encoded.endsWith("=") ? 1 : 0
    const bytes = (encoded.length / 4) * 3 - padding
    if (bytes > MAX_ATTACHMENT_BYTES) throw new DraftFileError("tooLarge", name)
    return { kind: "file", id: crypto.randomUUID(), mime: match[1], name, uri, description }
  }

  static fromText(name: string, text: string, description?: string): DraftFile {
    const bytes = new TextEncoder().encode(text)
    if (bytes.length > MAX_ATTACHMENT_BYTES) throw new DraftFileError("tooLarge", name)
    const chunks: string[] = []
    for (let offset = 0; offset < bytes.length; offset += 16384) {
      chunks.push(String.fromCharCode(...bytes.subarray(offset, offset + 16384)))
    }
    return this.fromDataURL(name, `data:text/plain;base64,${btoa(chunks.join(""))}`, description)
  }

  static async fromFile(file: File): Promise<DraftFile> {
    if (file.size > MAX_ATTACHMENT_BYTES) throw new DraftFileError("tooLarge", file.name)
    const content = await this.read(file, (reader) => reader.readAsArrayBuffer(file))
    const bytes = new Uint8Array(content as ArrayBuffer)
    const startsWith = (...signature: number[]) => signature.every((byte, index) => bytes[index] === byte)
    let mime = "text/plain"
    if (startsWith(137, 80, 78, 71, 13, 10, 26, 10)) mime = "image/png"
    else if (startsWith(255, 216, 255)) mime = "image/jpeg"
    else if (startsWith(71, 73, 70, 56) && (bytes[4] === 55 || bytes[4] === 57) && bytes[5] === 97) mime = "image/gif"
    else if (startsWith(82, 73, 70, 70) && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP") mime = "image/webp"
    else if (startsWith(37, 80, 68, 70, 45)) mime = "application/pdf"
    else {
      try {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes)
        if (text.includes("\0")) throw new DraftFileError("unsupported", file.name)
      } catch {
        throw new DraftFileError("unsupported", file.name)
      }
    }
    return this.encode(file.name, file.slice(0, file.size, mime))
  }

  private static async encode(name: string, blob: Blob, description?: string): Promise<DraftFile> {
    if (blob.size > MAX_ATTACHMENT_BYTES) throw new DraftFileError("tooLarge", name)
    const uri = await this.read(blob, (reader) => reader.readAsDataURL(blob))
    return this.fromDataURL(name, uri as string, description)
  }

  private static read(blob: Blob, start: (reader: FileReader) => void): Promise<string | ArrayBuffer | null> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(reader.result)
      reader.onerror = () => reject(reader.error)
      reader.onabort = () => reject(new Error(blob.type))
      start(reader)
    })
  }

  /** No service worker, que não oferece FileReader. */
  static fromSelection(text: string, source?: string): DraftFile {
    let name = "selection.txt"
    try {
      JSON.parse(text)
      name = "selection.json"
    } catch { /* Uma seleção comum continua sendo um arquivo de texto. */ }
    return this.fromText(name, text, source)
  }
}
