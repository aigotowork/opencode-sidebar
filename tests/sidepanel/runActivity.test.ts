import { describe, expect, it } from "vitest"
import { collectAssistantRuns, runStartIndex } from "../../src/sidepanel/runActivity"
import type { ChatMessage } from "../../src/shared/types"
import { makeMessage } from "../helpers/factories"

function userMsg(id: string, text: string): ChatMessage {
  return { kind: "user", id, text, time: 1 }
}

describe("sidepanel/runActivity", () => {
  it("groups contiguous assistant messages into one AssistantRun", () => {
    const messages: ChatMessage[] = [
      userMsg("u1", "hello"),
      makeMessage({
        id: "a1",
        reasoning: "first thought",
        text: "",
        tools: [{ id: "t1", name: "navigate", status: "ok" }],
      }),
      makeMessage({
        id: "a2",
        reasoning: "  second thought  ",
        text: "final answer",
        tools: [
          { id: "t2", name: "question", status: "running" },
          { id: "t3", name: "read_page", status: "ok" },
        ],
        error: "minor warning",
      }),
      userMsg("u2", "next"),
      makeMessage({
        id: "a3",
        text: "",
        reasoning: "third thought",
        streaming: true,
      }),
    ]

    expect(runStartIndex(messages, 2)).toBe(1)
    expect(runStartIndex(messages, 4)).toBe(4)

    const runs = collectAssistantRuns(messages)
    expect(runs.size).toBe(2)

    const first = runs.get(1)!
    expect(first.id).toBe("a1")
    expect(first.startIndex).toBe(1)
    expect(first.endIndex).toBe(2)
    expect(first.reasonings.map((r) => ({ step: r.step, text: r.text }))).toEqual([
      { step: 1, text: "first thought" },
      { step: 2, text: "second thought" },
    ])
    expect(first.tools.map((t) => t.id)).toEqual(["t1", "t3"])
    expect(first.questions.map((t) => t.id)).toEqual(["t2"])
    expect(first.texts).toEqual(["final answer"])
    expect(first.errors).toEqual(["minor warning"])
    expect(first.hasStreamingReasoning).toBe(false)
    expect(first.hasHiddenModeContent).toBe(true)

    const second = runs.get(4)!
    expect(second.hasStreamingReasoning).toBe(true)
    expect(second.hasHiddenModeContent).toBe(false)
  })
})
