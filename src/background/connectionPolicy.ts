import { OpencodeError } from "./opencode/client"
import type { ConnectionFailure, ConnectionPhase, ConnectionState } from "../shared/types"

export function freshConnection(phase: ConnectionPhase, now = Date.now()): ConnectionState {
  return {
    phase,
    failure: null,
    detail: null,
    attempts: 0,
    lastOnlineAt: null,
    offlineSince: phase === "offline" ? now : null,
  }
}

export function transitionConnection(
  previous: ConnectionState,
  patch: Partial<ConnectionState>,
  now = Date.now(),
): { next: ConnectionState; visibleChange: boolean } {
  const next: ConnectionState = { ...previous, ...patch }
  if (patch.phase === "online" && previous.phase !== "online") {
    next.lastOnlineAt = now
    next.offlineSince = null
  }
  if (patch.phase === "offline" && previous.phase !== "offline") {
    next.offlineSince = now
  }
  if (patch.phase !== undefined && patch.phase !== "offline") {
    next.offlineSince = null
  }
  const visibleChange =
    next.phase !== previous.phase ||
    next.failure !== previous.failure ||
    next.detail !== previous.detail
  return { next, visibleChange }
}

export function classifyFailure(error: unknown): ConnectionFailure {
  if (error instanceof OpencodeError) {
    if (error.timedOut) return "timeout"
    if (error.status === 401 || error.status === 403) return "unauthorized"
    if (error.status !== undefined) return "server_error"
  }
  return "unreachable"
}

/**
 * Returns a failure kind only when the transport channel itself failed (not a
 * model provider error). The UI uses this to avoid repeating in a toast what
 * the persistent connection banner already explains.
 */
export function connectionFailureOf(error: unknown): ConnectionFailure | undefined {
  if (!(error instanceof OpencodeError)) return undefined
  if (error.timedOut) return "timeout"
  if (error.status === 401 || error.status === 403) return "unauthorized"
  if (error.status !== undefined) return undefined
  return "unreachable"
}

export function isConnectionFailure(failure: ConnectionFailure): boolean {
  return (
    failure === "unreachable" ||
    failure === "timeout" ||
    failure === "unauthorized"
  )
}

export function nextRetryDelay(
  attempts: number,
  failure: ConnectionFailure | null,
): number {
  if (failure === "unauthorized") return 60_000
  const exponent = Math.min(Math.max(attempts - 1, 0), 4)
  return Math.min(2_000 * 2 ** exponent, 30_000)
}
