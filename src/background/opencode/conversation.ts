import type {
  SessionMessageAssistant,
  SessionMessageAssistantTool,
  SessionMessageInfo,
  SessionMessageUser,
  ToolContent,
} from "@opencode/client"
import { isPromptImage, type MessageAttachment } from "../../shared/draft"
import type { ChatMessage, ImagePayload, ToolCallView } from "../../shared/types"
import { messageUsage } from "./usage"
import { formatOpencodeError } from "./client"

/** Converte o contexto nativo para a apresentação do chat. */
export class ConversationMapper {
  constructor(private readonly toolImages: ReadonlyMap<string, ImagePayload[]> = new Map()) {}

  map(messages: readonly SessionMessageInfo[]): ChatMessage[] {
    const output: ChatMessage[] = []
    for (const message of messages) {
      if (message.type === "user") output.push(this.user(message))
      if (message.type === "assistant") output.push(this.assistant(message))
    }
    return output
  }

  private user(message: SessionMessageUser): ChatMessage {
    const attachments: MessageAttachment[] = (message.files ?? []).map((file) => ({
      ...(file.name ? { name: file.name } : {}),
      ...(isPromptImage(file.mime) ? { image: `data:${file.mime};base64,${file.data}` } : {}),
    }))
    return {
      kind: "user",
      id: message.id,
      text: message.text,
      time: message.time.created,
      ...(attachments.length ? { attachments } : {}),
    }
  }

  private assistant(message: SessionMessageAssistant): ChatMessage {
    const text: string[] = []
    const reasoning: string[] = []
    const tools: ToolCallView[] = []
    for (const part of message.content) {
      switch (part.type) {
        case "text":
          text.push(part.text)
          break
        case "reasoning":
          reasoning.push(part.text)
          break
        case "tool":
          tools.push(this.tool(part))
          break
      }
    }
    return {
      kind: "assistant",
      id: message.id,
      text: text.join("\n\n"),
      reasoning: reasoning.join("\n\n"),
      tools,
      time: message.time.created,
      streaming: false,
      error: message.error ? formatOpencodeError(message.error) : undefined,
      usage: messageUsage(message),
    }
  }

  tool(part: SessionMessageAssistantTool): ToolCallView {
    const state = part.state
    const content = state.status === "completed" || state.status === "error" ? state.content ?? [] : []
    const text = content.flatMap((item) => item.type === "text" ? [item.text] : []).filter(Boolean).join("\n")
    const images = this.images(content)
    return {
      id: part.id,
      name: part.name,
      input: state.input,
      status: state.status === "error" ? "error" : state.status === "completed" ? "ok" : "running",
      output: text || (state.status === "error" ? formatOpencodeError(state.error) : undefined),
      images: images.length ? images : this.toolImages.get(part.id),
      metadata: state.status === "streaming" ? undefined : state.metadata,
      startedAt: part.time.ran ?? part.time.created,
      finishedAt: part.time.completed,
    }
  }

  private images(content: readonly ToolContent[]): ImagePayload[] {
    const images: ImagePayload[] = []
    for (const item of content) {
      if (item.type !== "file" || !item.mime.startsWith("image/")) continue
      const prefix = `data:${item.mime};base64,`
      if (!item.uri.startsWith(prefix)) continue
      images.push({ name: item.name ?? "image", mime: item.mime, data: item.uri.slice(prefix.length) })
    }
    return images
  }
}
