import { describe, expect, it } from "vitest"
import { messageUsage } from "../../../src/background/opencode/usage"

describe("messageUsage", () => {
  it("projects official token counts and preserves zero values", () => {
    expect(messageUsage({ tokens: {
      input: 10, output: 0, reasoning: 0, cache: { read: 2, write: 0 },
    }, cost: 0 })).toEqual({ input: 10, output: 0, reasoning: 0, cacheRead: 2, cacheWrite: 0, cost: 0 })
  })

  it("supports absent usage and cost-only messages", () => {
    expect(messageUsage({})).toBeUndefined()
    expect(messageUsage({ cost: 0.25 })).toEqual({ cost: 0.25 })
  })
})
