import type { ChatMessage, ToolCallView } from "../shared/types"
import { normalizeToolName } from "./toolNames"

export interface ReasoningStep {
  readonly id: string
  readonly messageID: string
  readonly step: number
  readonly text: string
  readonly streaming: boolean
}

/**
 * Domain aggregate for one contiguous sequence of assistant messages
 * between user prompts. Owns tool and reasoning aggregation invariants.
 */
export class AssistantRun {
  readonly id: string
  readonly startIndex: number
  endIndex: number
  readonly tools: ToolCallView[] = []
  readonly reasonings: ReasoningStep[] = []
  readonly texts: string[] = []
  readonly errors: string[] = []
  readonly questions: ToolCallView[] = []

  constructor(id: string, startIndex: number) {
    this.id = id
    this.startIndex = startIndex
    this.endIndex = startIndex
  }

  addMessage(message: Extract<ChatMessage, { kind: "assistant" }>, index: number): void {
    this.endIndex = index
    const trimmedText = message.text.trim()
    if (trimmedText) this.texts.push(message.text)
    if (message.error) this.errors.push(message.error)

    const trimmedReasoning = message.reasoning.trim()
    if (trimmedReasoning) {
      this.reasonings.push({
        id: `${message.id}:reasoning:${this.reasonings.length + 1}`,
        messageID: message.id,
        step: this.reasonings.length + 1,
        text: trimmedReasoning,
        streaming: message.streaming,
      })
    }

    for (const tool of message.tools) {
      if (normalizeToolName(tool.name) === "question") {
        this.questions.push(tool)
      } else {
        this.tools.push(tool)
      }
    }
  }

  get hasStreamingReasoning(): boolean {
    return this.reasonings.some((step) => step.streaming)
  }

  get hasHiddenModeContent(): boolean {
    return this.texts.length > 0 || this.errors.length > 0 || this.questions.length > 0
  }
}

/** Finds the index of the first assistant message in the run containing `index`. */
export function runStartIndex(messages: readonly ChatMessage[], index: number): number {
  let start = index
  while (start > 0 && messages[start - 1].kind === "assistant") start -= 1
  return start
}

/** Builds all assistant run aggregates indexed by their `startIndex`. */
export function collectAssistantRuns(messages: readonly ChatMessage[]): Map<number, AssistantRun> {
  const runs = new Map<number, AssistantRun>()
  messages.forEach((message, index) => {
    if (message.kind === "user") return
    const start = runStartIndex(messages, index)
    let run = runs.get(start)
    if (!run) {
      run = new AssistantRun(messages[start].id, start)
      runs.set(start, run)
    }
    run.addMessage(message, index)
  })
  return runs
}
