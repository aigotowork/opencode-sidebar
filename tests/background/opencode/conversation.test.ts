import { describe, expect, it } from "vitest"
import type { SessionMessageAssistant, SessionMessageUser } from "@opencode/client"
import { ConversationMapper } from "../../../src/background/opencode/conversation"

describe("ConversationMapper", () => {
  it("hydrates native user attachments from base64 data", () => {
    const user: SessionMessageUser = {
      type: "user", id: "msg_user", time: { created: 10 }, text: "Inspect these files",
      files: [
        { name: "screen.png", mime: "image/png", data: "aGVsbG8=", source: { type: "inline" } },
        { name: "notes.txt", mime: "text/plain", data: "aGVsbG8=", source: { type: "inline" } },
      ],
    }
    expect(new ConversationMapper().map([user])).toEqual([{
      kind: "user", id: "msg_user", time: 10, text: "Inspect these files",
      attachments: [{ name: "screen.png", image: "data:image/png;base64,aGVsbG8=" }, { name: "notes.txt" }],
    }])
  })

  it("maps native tool states, file content, errors, timing and usage", () => {
    const assistant: SessionMessageAssistant = {
      type: "assistant", id: "msg_assistant", time: { created: 20, completed: 40 },
      agent: "build", model: { providerID: "provider", id: "model" },
      error: { type: "provider", message: "Provider failed" },
      tokens: { input: 10, output: 4, reasoning: 1, cache: { read: 2, write: 3 } }, cost: 0.5,
      content: [
        { type: "text", text: "Answer" }, { type: "reasoning", text: "Thought" },
        { type: "tool", id: "tool_ok", name: "browser", time: { created: 21, ran: 22, completed: 23 },
          state: { status: "completed", input: { tab: 1 }, metadata: { title: "Page" }, content: [
            { type: "text", text: "Done" }, { type: "file", name: "screen.png", mime: "image/png", uri: "data:image/png;base64,aGVsbG8=" },
          ] } },
        { type: "tool", id: "tool_error", name: "read", time: { created: 24 },
          state: { status: "error", input: {}, error: { type: "tool", message: "Missing file" } } },
        { type: "tool", id: "tool_stream", name: "write", time: { created: 25 },
          state: { status: "streaming", input: "{" } },
      ],
    }
    const [result] = new ConversationMapper().map([assistant])
    expect(result).toMatchObject({ kind: "assistant", text: "Answer", reasoning: "Thought", streaming: false,
      error: "Provider failed", usage: { input: 10, output: 4, reasoning: 1, cacheRead: 2, cacheWrite: 3, cost: 0.5 },
      tools: [
        { id: "tool_ok", status: "ok", output: "Done", metadata: { title: "Page" }, startedAt: 22, finishedAt: 23,
          images: [{ name: "screen.png", mime: "image/png", data: "aGVsbG8=" }] },
        { id: "tool_error", status: "error", output: "Missing file" },
        { id: "tool_stream", status: "running", input: "{" },
      ],
    })
  })
})
