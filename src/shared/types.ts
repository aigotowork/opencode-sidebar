import type { MessageAttachment } from "./draft";
import type { AgentInfo, CommandInfo, FormInfo, ModelInfo, ModelRef, SessionInfo } from "@opencode/client";

export type { AgentInfo, CommandInfo, FormAnswer, FormField, FormInfo, ModelInfo, ModelRef, SessionInfo } from "@opencode/client";

export type PermissionMode = "ask" | "allow" | "deny";

export interface BrowserTabContext {
  id: number;
  title: string;
  url: string;
  active: boolean;
}

export interface ToolCallView {
  id: string;
  name: string;
  input?: unknown;
  status: "running" | "ok" | "error";
  output?: string;
  images?: ImagePayload[];
  metadata?: Record<string, unknown>;
  startedAt?: number;
  finishedAt?: number;
}

export interface TokenUsage {
  total?: number;
  input?: number;
  output?: number;
  reasoning?: number;
  cacheRead?: number;
  cacheWrite?: number;
  cache?: { read?: number; write?: number };
  cost?: number;
}

export interface ImagePayload {
  name: string;
  mime: string;
  data: string;
}

export type ChatMessage =
  | {
      kind: "user";
      id: string;
      text: string;
      time: number;
      attachments?: MessageAttachment[];
    }
  | {
      kind: "assistant";
      id: string;
      text: string;
      reasoning: string;
      tools: ToolCallView[];
      time: number;
      streaming: boolean;
      error?: string;
      usage?: TokenUsage;
    };

export interface OpencodeConfig {
  baseUrl: string;
  token: string;
  directory?: string;
  defaultModel?: ModelRef;
  permissionMode: PermissionMode;
  permissionTimeoutMs?: number;
  /** Optional base port for the local browser relay (default: 8799). */
  relayPort?: number;
  findMode?: "heuristic" | "model";
  soundEnabled?: boolean;
  notifyEnabled?: boolean;
  /** How tool calls appear in chat. Default: grouped in a modal. */
  toolDisplay?: "grouped" | "rows" | "full" | "hidden";
  /**
   * Allow agent actions to activate Chrome tabs/windows. Default: `false` so
   * the extension works in the background without stealing focus.
   */
  bringTabsToFront?: boolean;
  /** Show the conversation for the focused tab group in the panel. Default: true. */
  followTabGroups?: boolean;
  /**
   * Create a tab group (with a background tab) when starting a new conversation.
   * Default: `false` — the group is created when the agent uses the browser.
   */
  autoGroupNewSessions?: boolean;
}

export interface PermissionRequest {
  id: string;
  kind: "action" | "plan" | "domain" | "submission";
  /** Originating session ID for this permission request. */
  sessionID?: string;
  tool: string;
  title: string;
  detail?: string;
  url?: string;
  host?: string;
  screenshot?: string;
  text?: string;
  plan?: {
    domains: string[];
    approach: string[];
  };
  fromDomain?: string;
  toDomain?: string;
  /** Epoch timestamp (ms) when this permission request times out. */
  expiresAt?: number;
}

export type PermissionScope = "once" | "site" | "always";

export interface PermissionDecision {
  allowed: boolean;
  scope?: PermissionScope;
}

/** Reason for the last relay disconnect, used to pick UI guidance. */
export type RelayFailure =
  | "missing_plugin"
  | "rejected"
  | "closed"
  | "silent";

export interface RelayState {
  connected: boolean;
  url: string;
  lastError?: string;
  reason?: RelayFailure;
  /** Timestamp of the last message received from the plugin (liveness proof). */
  lastSeenAt?: number;
}

/** State of the HTTP/SSE channel to the OpenCode server. */
export type ConnectionPhase =
  | "unconfigured"
  | "connecting"
  | "online"
  | "offline";

export type ConnectionFailure =
  | "unreachable"
  | "timeout"
  | "unauthorized"
  | "server_error"
  | "stream_closed";

export interface ConnectionState {
  phase: ConnectionPhase;
  failure: ConnectionFailure | null;
  detail: string | null;
  attempts: number;
  lastOnlineAt: number | null;
  /** When phase transitioned to `offline`; used to close orphaned runs. */
  offlineSince: number | null;
}

/** Compact live state per conversation for the session drawer. */
export interface SessionMeta {
  sessionID: string;
  busy: boolean;
  unread: boolean;
}

export interface AppSnapshot {
  config: OpencodeConfig | null;
  models: ModelInfo[];
  sessions: SessionInfo[];
  activeSessionID: string | null;
  messages: ChatMessage[];
  forms: FormInfo[];
  /** Sessions with live state (running or unread output). */
  sessionMeta?: SessionMeta[];
  relay: RelayState;
  busy: boolean;
  connection: ConnectionState;
  /** Usage of the latest message in the active session (context window). */
  contextUsage?: TokenUsage;
  defaultModel: ModelRef | null;
  agents: AgentInfo[];
  commands: CommandInfo[];
  statusMessage: string | null;
}

export interface PairResult {
  ok: boolean;
  error?: string;
}
