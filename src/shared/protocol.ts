import type {
  AppSnapshot,
  AgentInfo,
  BrowserTabContext,
  ConnectionFailure,
  FormAnswer,
  ImagePayload,
  ModelInfo,
  ModelRef,
  OpencodeConfig,
  PermissionDecision,
  PermissionRequest,
  RelayState,
  SessionInfo,
  SessionMeta,
} from "./types";
import type { Project, SessionCommandInput, SessionCreateInput, SessionPromptInput } from "@opencode/client";

export const RELAY_PORT = 8799;
export const RELAY_URL = `ws://127.0.0.1:${RELAY_PORT}`;
export const RELAY_PROTOCOL = 1;

/** Plugin -> extension */
export type RelayInbound =
  | {
      /** Plugin handshake carrying home and conversations workspace paths. */
      type: "ready";
      v?: number;
      home?: string;
      workspace?: string;
    }
  | {
      type: "tool_request";
      id: string;
      tool: string;
      args: Record<string, unknown>;
      sessionID?: string;
      permissionMode?: string;
    }
  | { type: "cancel"; id: string }
  | { type: "ping" }
  | {
      type: "ensure_agent_result";
      id: string;
      ok: boolean;
      path?: string;
      error?: string;
    };

/** Extension -> plugin */
export type RelayOutbound =
  | { type: "hello"; v: number; extensionId: string }
  | {
      type: "tool_result";
      id: string;
      ok: boolean;
      content?: string;
      images?: ImagePayload[];
      error?: string;
      metadata?: Record<string, unknown>;
    }
  | { type: "progress"; id: string; phase: string; detail?: string }
  | { type: "pong" }
  | { type: "ensure_agent"; id: string };

export type UiRequest =
  | { type: "state:get" }
  | { type: "pair"; link: string }
  | { type: "unpair" }
  | { type: "models:refresh" }
  | { type: "sessions:list" }
  | { type: "projects:list" }
  | { type: "agents:list"; directory?: string }
  | {
      type: "session:new";
      input?: SessionCreateInput;
      /** Panel window ID so auto-created tab groups open in the same window. */
      windowId?: number;
    }
  | { type: "session:select"; id: string }
  | { type: "session:delete"; id: string }
  | { type: "session:model"; model: ModelRef; sessionID?: string }
  | { type: "session:agent"; id: string; agent: string }
  | { type: "tabs:attach-current"; sessionID?: string }
  | { type: "tabs:list"; sessionID: string }
  | { type: "tabs:detach"; sessionID: string; tabID: number }
  | { type: "prompt"; input: SessionPromptInput }
  | { type: "command"; input: SessionCommandInput }
  | { type: "interrupt"; sessionID?: string }
  | { type: "settings:update"; patch: Partial<OpencodeConfig> }
  | { type: "open:options" }
  | { type: "open:sidepanel" }
  | {
      type: "permission:respond";
      requestId: string;
      decision: PermissionDecision;
    }
  | {
      type: "form:respond";
      sessionID: string;
      formID: string;
      answer: FormAnswer;
    }
  | {
      type: "form:cancel";
      sessionID: string;
      formID: string;
      message?: string;
    }
  | { type: "relay:reconnect" }
  | { type: "connection:reconnect" };

export type UiResponse =
  | {
      ok: true;
      snapshot?: AppSnapshot;
      models?: ModelInfo[];
      sessions?: SessionInfo[];
      projects?: Project[];
      agents?: AgentInfo[];
      session?: SessionInfo;
      tabs?: BrowserTabContext[];
      /** `session:new`: true when a tab group was created alongside the session. */
      groupCreated?: boolean;
    }
  | { ok: false; error: string; failure?: ConnectionFailure };

/** Broadcast from service worker to extension pages. */
export type UiEvent =
  | { type: "snapshot"; snapshot: AppSnapshot }
  /** Lightweight busy/unread update for background sessions. */
  | { type: "sessions:meta"; items: SessionMeta[] }
  | { type: "relay"; relay: RelayState }
  | { type: "permission"; request: PermissionRequest }
  /** Authoritative list of open permission requests sent on panel connect. */
  | { type: "permission:sync"; requests: PermissionRequest[] }
  | { type: "permission:resolved"; requestId: string };

export type OpencodeEvent = import("@opencode/client").OpenCodeEvent;

export const PORT_NAME = "opencode-sidebar-ui";

export const DRAFT_ELEMENT_REQUEST = "draft:context-element";

export interface DraftElementContext {
  selector: string;
  text: string;
  url: string;
}
