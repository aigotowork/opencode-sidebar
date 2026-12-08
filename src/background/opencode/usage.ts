import type { SessionMessageAssistant } from "@opencode/client"
import type { TokenUsage } from "../../shared/types"

/** Projeta os tokens e o custo nativos para os campos exibidos pelo painel. */
export function messageUsage(
  message: Pick<SessionMessageAssistant, "tokens" | "cost">,
): TokenUsage | undefined {
  const { tokens, cost } = message
  if (!tokens && cost === undefined) return undefined
  return {
    ...(tokens ? {
      input: tokens.input,
      output: tokens.output,
      reasoning: tokens.reasoning,
      cacheRead: tokens.cache.read,
      cacheWrite: tokens.cache.write,
    } : {}),
    ...(cost !== undefined ? { cost } : {}),
  }
}
