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
  findMode?: "heuristic" | "model";
  soundEnabled?: boolean;
  notifyEnabled?: boolean;
  /** Como as tools aparecem no chat. Padrão: agrupadas em um modal. */
  toolDisplay?: "grouped" | "rows" | "full" | "hidden";
  /**
   * Permite que as ações do agente ativem abas/janelas do Chrome. Padrão:
   * `false` — a extensão trabalha em segundo plano para não tirar o foco da
   * janela em que o usuário está.
   */
  bringTabsToFront?: boolean;
  /** Mostra no painel a sessão do grupo de abas que está em foco. Padrão: true. */
  followTabGroups?: boolean;
  /**
   * Cria um grupo de abas (com uma aba em segundo plano) ao iniciar uma nova
   * conversa. Padrão: `false` — o grupo nasce quando o agente usa o navegador.
   */
  autoGroupNewSessions?: boolean;
}

export interface PermissionRequest {
  id: string;
  kind: "action" | "plan" | "domain" | "submission";
  /** Sessão que pediu a permissão (permite exibir a origem do pedido). */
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
}

export type PermissionScope = "once" | "site" | "always";

export interface PermissionDecision {
  allowed: boolean;
  scope?: PermissionScope;
}

/** Motivo da última queda do relay, usado para escolher a instrução na UI. */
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
  /** Última mensagem recebida do plugin (prova de vida). */
  lastSeenAt?: number;
}

/** Estado do canal HTTP/SSE com o servidor do OpenCode. */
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
  /** Quando a fase virou `offline`; usado para encerrar execuções órfãs. */
  offlineSince: number | null;
}

/** Situação resumida de cada conversa viva, para a barra de sessões. */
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
  /** Sessões com estado vivo (executando ou com resultado não lido). */
  sessionMeta?: SessionMeta[];
  relay: RelayState;
  busy: boolean;
  connection: ConnectionState;
  /** Usage da última mensagem da sessão ativa (contexto da janela). */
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
