import { describe, expect, it } from "vitest"
import { describeRelay } from "../../src/components/relayStatus"
import type { RelayState } from "../../src/shared/types"

function state(partial: Partial<RelayState>): RelayState {
  return { connected: false, url: "ws://127.0.0.1:8799", ...partial }
}

describe("describeRelay", () => {
  it("indica o plugin conectado", () => {
    expect(describeRelay(state({ connected: true }))).toBe("Plugin connected")
  })

  it("explica cada motivo de queda", () => {
    expect(describeRelay(state({ reason: "missing_plugin" }))).toMatch(
      /Plugin not found/,
    )
    expect(describeRelay(state({ reason: "rejected" }))).toMatch(
      /Plugin refused the connection/,
    )
    expect(describeRelay(state({ reason: "silent" }))).toMatch(
      /Plugin stopped responding/,
    )
    expect(describeRelay(state({ reason: "closed" }))).toMatch(
      /Plugin disconnected/,
    )
  })

  it("cai no lastError e no texto padrão", () => {
    expect(describeRelay(state({ lastError: "Connection encerrada (1006)." }))).toBe(
      "Connection encerrada (1006).",
    )
    expect(describeRelay(state({}))).toBe("Plugin disconnected")
  })
})
