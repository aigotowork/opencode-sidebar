import type { AppSnapshot, ConnectionState, ModelRef, PermissionMode } from "../shared/types"
import type { Translate } from "../shared/i18n"

export const TOOLS = [
  "tabs_context",
  "tabs_create",
  "tabs_close",
  "tabs_attach",
  "navigate",
  "read_page",
  "find",
  "get_page_text",
  "form_input",
  "computer",
  "javascript_tool",
  "read_console_messages",
  "read_network_requests",
  "resize_window",
  "update_plan",
  "upload_image",
  "gif_creator",
  "browser_batch",
] as const

export type ToolDisplayMode = "grouped" | "rows" | "full" | "hidden"

export interface SettingsDraft {
  mode: PermissionMode
  defaultModel: ModelRef | null
  findMode: "heuristic" | "model"
  timeoutSeconds: number
  soundEnabled: boolean
  notifyEnabled: boolean
  bringTabsToFront: boolean
  toolDisplay: ToolDisplayMode
  followTabGroups: boolean
  autoGroupNewSessions: boolean
  workspace: string
  relayPort: string
  allowText: string
  denyText: string
}

export function describeConnection(connection: ConnectionState, t: Translate): string {
  if (connection.phase === "online") return t("app.status.online")
  if (connection.phase === "connecting") return t("app.status.connecting")
  if (connection.phase === "unconfigured") return t("options.apiUnconfigured")
  switch (connection.failure) {
    case "unauthorized":
      return t("options.apiUnauthorized")
    case "timeout":
      return t("options.apiTimeout")
    case "server_error":
      return t("options.apiServerError")
    case "stream_closed":
      return t("options.apiStreamClosed")
    default:
      return t("options.apiUnreachable")
  }
}

export function parseHosts(text: string): string[] {
  return text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean)
}

export function parseRelayPort(raw: string): number | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  const parsed = Number(trimmed)
  if (!Number.isInteger(parsed) || parsed < 1024 || parsed > 65532) return undefined
  return parsed
}

export function draftFromSnapshot(
  snapshot: AppSnapshot,
  allowText: string,
  denyText: string,
): SettingsDraft {
  const config = snapshot.config
  return {
    mode: config?.permissionMode ?? "allow",
    defaultModel: config?.defaultModel ?? snapshot.defaultModel ?? null,
    findMode: config?.findMode ?? "heuristic",
    timeoutSeconds: Math.round((config?.permissionTimeoutMs ?? 60_000) / 1000),
    soundEnabled: config?.soundEnabled !== false,
    notifyEnabled: config?.notifyEnabled !== false,
    bringTabsToFront: config?.bringTabsToFront === true,
    toolDisplay: config?.toolDisplay ?? "grouped",
    followTabGroups: config?.followTabGroups !== false,
    autoGroupNewSessions: config?.autoGroupNewSessions === true,
    workspace: config?.directory ?? "",
    relayPort: config?.relayPort ? String(config.relayPort) : "",
    allowText,
    denyText,
  }
}
