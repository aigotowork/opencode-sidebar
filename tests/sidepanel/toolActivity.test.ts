import { describe, expect, it } from "vitest"
import {
  activityLabel,
  activityText,
  toolActivity,
} from "../../src/sidepanel/toolActivity"
import type { ChatMessage, ToolCallView } from "../../src/shared/types"
import { makeMessage } from "../helpers/factories"

function tool(partial: Partial<ToolCallView> = {}): ToolCallView {
  return { id: "t1", name: "read_page", status: "running", ...partial }
}

describe("toolActivity", () => {
  it("traduz as tools principais", () => {
    expect(toolActivity(tool({ name: "read_page" }))).toBe("reading the page")
    expect(toolActivity(tool({ name: "browser_read_page" }))).toBe(
      "reading the page",
    )
    expect(toolActivity(tool({ name: "browser_javascript_tool" }))).toBe(
      "running a script",
    )
    expect(toolActivity(tool({ name: "tabs_create" }))).toBe("opening a tab")
    expect(toolActivity(tool({ name: "browser_tabs_close_tab" }))).toBe(
      "closing a tab",
    )
    expect(toolActivity(tool({ name: "question" }))).toBe(
      "waiting for your answer",
    )
  })

  it("detalha navigate e computer", () => {
    expect(toolActivity(tool({ name: "navigate" }))).toBe("navigating")
    expect(
      toolActivity(tool({ name: "navigate", input: { direction: "back" } })),
    ).toBe("going back a page")
    expect(
      toolActivity(tool({ name: "navigate", input: { direction: "forward" } })),
    ).toBe("going forward a page")
    expect(
      toolActivity(tool({ name: "computer", input: { action: "click" } })),
    ).toBe("clicking")
    expect(
      toolActivity(tool({ name: "computer", input: { action: "type" } })),
    ).toBe("typing")
    expect(
      toolActivity(tool({ name: "computer", input: { action: "scroll" } })),
    ).toBe("scrolling the page")
    expect(
      toolActivity(tool({ name: "computer", input: { action: "screenshot" } })),
    ).toBe("capturing the screen")
    expect(
      toolActivity(tool({ name: "browser_computer", input: { action: "click" } })),
    ).toBe("clicking")
  })

  it("cai em 'working' para tool desconhecida", () => {
    expect(toolActivity(tool({ name: "custom" }))).toBe("working")
  })
})

describe("activityLabel", () => {
  it("prefere a tool em execução", () => {
    const messages: ChatMessage[] = [
      { kind: "user", id: "u1", text: "faça", time: 1 },
      makeMessage({
        id: "a1",
        tools: [
          tool({ id: "t1", name: "read_page", status: "ok" }),
          tool({
            id: "t2",
            name: "computer",
            status: "running",
            input: { action: "click" },
          }),
        ],
      }),
    ]

    expect(activityLabel(messages)).toBe("clicking")
  })

  it("usa a última tool quando nenhuma está running", () => {
    const messages: ChatMessage[] = [
      { kind: "user", id: "u1", text: "faça", time: 1 },
      makeMessage({
        id: "a1",
        text: "",
        tools: [tool({ name: "find", status: "ok" })],
      }),
    ]

    expect(activityLabel(messages)).toBe("searching the page")
  })

  it("mostra 'writing the reply' durante o texto final", () => {
    const messages: ChatMessage[] = [
      { kind: "user", id: "u1", text: "faça", time: 1 },
      makeMessage({
        id: "a1",
        text: "parcial",
        streaming: true,
        tools: [tool({ status: "ok" })],
      }),
    ]

    expect(activityLabel(messages)).toBe("writing the reply")
  })

  it("detalha o estado inicial e o texto final", () => {
    const thinking: ChatMessage[] = [
      { kind: "user", id: "u1", text: "faça", time: 1 },
      makeMessage({
        id: "a1",
        text: "",
        reasoning: "analisando",
        streaming: true,
      }),
    ]
    expect(activityLabel(thinking)).toBe("thinking")
    expect(activityText(thinking)).toBe("thinking")

    const writing: ChatMessage[] = [
      { kind: "user", id: "u1", text: "faça", time: 1 },
      makeMessage({ id: "a1", text: "parcial", streaming: true }),
    ]
    expect(activityText(writing)).toBe("working: writing the reply")
  })

  it("ignora tools de runs anteriores e usa 'working' sem tool", () => {
    const messages: ChatMessage[] = [
      { kind: "user", id: "u1", text: "um", time: 1 },
      makeMessage({ id: "a1", tools: [tool({ status: "ok" })] }),
      { kind: "user", id: "u2", text: "dois", time: 2 },
      makeMessage({ id: "a2", text: "", tools: [] }),
    ]

    expect(activityLabel(messages)).toBe("working")
  })
})
