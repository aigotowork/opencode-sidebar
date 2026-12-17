import type { ChatMessage, ImagePayload, ToolCallView } from "../shared/types"
import type { SessionState } from "./sessionState"

type AssistantMessage = Extract<ChatMessage, { kind: "assistant" }>

export function ensureAssistant(state: SessionState, id: string): AssistantMessage {
  const existing = state.messages.find(
    (message): message is AssistantMessage =>
      message.kind === "assistant" && message.id === id,
  )
  if (existing) return existing
  const created: AssistantMessage = {
    kind: "assistant",
    id,
    text: "",
    reasoning: "",
    tools: [],
    time: Date.now(),
    streaming: true,
  }
  // Only one assistant step can be actively streaming at a time.
  for (const message of state.messages) {
    if (message.kind === "assistant") message.streaming = false
  }
  state.messages.push(created)
  return created
}

export function findTool(state: SessionState, id: string): ToolCallView | undefined {
  for (const message of state.messages) {
    if (message.kind !== "assistant") continue
    const tool = message.tools.find((item) => item.id === id)
    if (tool) return tool
  }
  return undefined
}

export function ensureTool(
  state: SessionState,
  id: string,
  assistantID: string | undefined,
  toolNames: ReadonlyMap<string, string>,
  toolImages: ReadonlyMap<string, ImagePayload[]>,
): ToolCallView | undefined {
  const existing = findTool(state, id)
  if (existing) return existing
  const message = assistantID
    ? ensureAssistant(state, assistantID)
    : [...state.messages].reverse().find((item) => item.kind === "assistant")
  if (!message || message.kind !== "assistant") return undefined
  const tool: ToolCallView = {
    id,
    name: toolNames.get(id) ?? "tool",
    status: "running",
    images: toolImages.get(id),
    startedAt: Date.now(),
  }
  message.tools.push(tool)
  return tool
}

export function contentText(content: unknown): string | undefined {
  if (!Array.isArray(content)) return undefined
  const text = content
    .map((entry) => {
      const value = entry as Record<string, unknown>
      return value.type === "text" && typeof value.text === "string"
        ? value.text
        : ""
    })
    .filter(Boolean)
    .join("\n")
  return text || undefined
}
