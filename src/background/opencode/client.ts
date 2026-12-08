import { ClientError, OpenCode } from "@opencode/client";
import type {
  AgentInfo,
  CommandInfo,
  FormAnswer,
  FormInfo,
  ModelInfo,
  ModelRef,
  OpenCodeClient,
  Project,
  SessionCreateInput,
  SessionCommandInput,
  SessionInfo,
  SessionListInput,
  SessionListOutput,
  SessionMessageInfo,
  SessionPromptInput,
} from "@opencode/client";
import type { TokenUsage } from "../../shared/types";
import type { OpencodeEvent } from "../../shared/protocol";
import { messageUsage } from "./usage";
import { t } from "../../shared/i18n/runtime";

const PAIR_PATH = /\/auth\/connect\/([A-Za-z0-9_-]+)/;
const DEFAULT_TIMEOUT_MS = 15_000;

export class OpencodeError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    options?: { cause?: unknown; timedOut?: boolean },
  ) {
    super(message, options);
    this.name = "OpencodeError";
    this.timedOut = options?.timedOut ?? false;
  }

  readonly timedOut: boolean;
}

export function formatOpencodeError(error: unknown): string {
  const detail =
    errorDetail(error) ??
    (error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : "");
  const serialized = (() => {
    try {
      return JSON.stringify(error);
    } catch {
      return "";
    }
  })();
  const searchable = `${detail} ${serialized}`.toLowerCase();
  const status =
    error && typeof error === "object"
      ? (error as { status?: unknown }).status
      : undefined;
  let guidance: string | undefined;

  if (
    status === 402 ||
    /insufficient[ _-]?(funds|credits?|quota)|out of (funds|credits?)|no credits|credit balance|billing hard limit|saldo insuficiente|cr[eé]ditos? insuficientes/.test(
      searchable,
    )
  ) {
    guidance = t("opencode.guidance.payment");
  } else if (
    status === 401 ||
    status === 403 ||
    /unauthorized|authentication|invalid api key|chave de api inv[aá]lida/.test(
      searchable,
    )
  ) {
    guidance = t("opencode.guidance.auth");
  } else if (
    status === 429 ||
    /rate.?limit|too many requests/.test(searchable)
  ) {
    guidance = t("opencode.guidance.rateLimit");
  }

  return guidance ? `${detail}\n\n${guidance}` : detail;
}

function errorDetail(error: unknown, depth = 0): string | undefined {
  if (depth > 4 || error == null) return undefined;
  if (typeof error === "string") return error;
  if (Array.isArray(error)) {
    return (
      error
        .map((item) => errorDetail(item, depth + 1))
        .filter(Boolean)
        .join("; ") || undefined
    );
  }
  if (typeof error !== "object") return undefined;

  const value = error as Record<string, unknown>;
  for (const key of [
    "message",
    "detail",
    "body",
    "data",
    "error",
    "errors",
    "cause",
  ]) {
    const detail = errorDetail(value[key], depth + 1);
    if (detail) return detail;
  }
  return typeof value.name === "string" ? value.name : undefined;
}

function sdk(baseUrl: string, headers: HeadersInit): OpenCodeClient {
  return OpenCode.make({
    baseUrl,
    headers,
    async fetch(input, init) {
      const response = await globalThis.fetch(input, { ...init, cache: "no-store" });
      if (response.ok) return response;

      // O SDK não preserva o status dos erros declarados nem o corpo dos
      // demais. Preserve ambos para os avisos de conexão e de provedor.
      const body: unknown = await response.json().catch(() => undefined);
      const status = response.status;
      const detail = formatOpencodeError({ message: errorDetail(body) ?? `HTTP ${status}`, body, status });
      throw new OpencodeError(detail, status);
    },
  });
}

function transportError(error: unknown, baseUrl: string): unknown {
  if (!(error instanceof ClientError)) return error;
  if (error.reason === "Transport") {
    if (error.cause instanceof OpencodeError) return error.cause;
    return new OpencodeError(t("opencode.unreachable", { baseUrl }), undefined, { cause: error });
  }
  return new OpencodeError(error.message, undefined, { cause: error });
}

async function timedRequest<T>(
  baseUrl: string,
  timeoutMs: number,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await run(controller.signal);
  } catch (error) {
    if (controller.signal.aborted) {
      throw new OpencodeError(
        t("opencode.timeout", { seconds: Math.round(timeoutMs / 1000) }),
        undefined,
        { cause: error, timedOut: true },
      );
    }
    throw transportError(error, baseUrl);
  } finally {
    clearTimeout(timer);
  }
}

function location(directory?: string): { location: { directory: string } } | undefined {
  return directory ? { location: { directory } } : undefined;
}

function ensureEventCompatibility(): void {
  // O iterador SSE do SDK usa withResolvers, disponível a partir do Chrome 119.
  if (!("withResolvers" in Promise)) {
    Object.defineProperty(Promise, "withResolvers", {
      configurable: true,
      writable: true,
      value<T>() {
        let resolve!: (value: T | PromiseLike<T>) => void;
        let reject!: (reason?: unknown) => void;
        const promise = new Promise<T>((resolvePromise, rejectPromise) => {
          resolve = resolvePromise;
          reject = rejectPromise;
        });
        return { promise, resolve, reject };
      },
    });
  }
}

export class OpencodeClient {
  private readonly api: OpenCodeClient;
  private readonly events: OpenCodeClient["event"];

  constructor(
    readonly baseUrl: string,
    readonly token: string,
    readonly directory?: string,
    readonly timeoutMs = DEFAULT_TIMEOUT_MS,
  ) {
    const authorization = `Basic ${btoa(`opencode:${token}`)}`;
    this.api = sdk(baseUrl, { authorization, accept: "application/json" });
    this.events = sdk(baseUrl, { authorization, accept: "text/event-stream" }).event;
  }

  static parsePairLink(link: string): { baseUrl: string; code: string } {
    const trimmed = link.trim();
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      throw new OpencodeError(t("opencode.pairInvalid"));
    }
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new OpencodeError(t("opencode.pairProtocol"));
    }
    const match = url.pathname.match(PAIR_PATH);
    if (!match?.[1]) {
      throw new OpencodeError(t("opencode.pairPath"));
    }
    return { baseUrl: url.origin, code: match[1] };
  }

  static async pair(link: string): Promise<{ baseUrl: string; token: string }> {
    const { baseUrl, code } = OpencodeClient.parsePairLink(link);
    try {
      const api = sdk(baseUrl, { accept: "application/json" });
      const payload = await timedRequest(baseUrl, DEFAULT_TIMEOUT_MS, (signal) =>
        api.server.connect({ code }, { signal }),
      );
      if (typeof payload?.token !== "string" || !payload.token) {
        throw new OpencodeError(t("opencode.noToken"));
      }
      return { baseUrl, token: payload.token };
    } catch (error) {
      if (!(error instanceof OpencodeError) || error.status === undefined) throw error;
      throw new OpencodeError(
        error.status === 401
          ? t("opencode.pairExpired")
          : t("opencode.pairFailed", { status: error.status }),
        error.status,
        { cause: error },
      );
    }
  }

  private request<T>(run: (options: { signal: AbortSignal }) => Promise<T>, timeoutMs = this.timeoutMs): Promise<T> {
    return timedRequest(this.baseUrl, timeoutMs, (signal) => run({ signal }));
  }

  async listModels(directory = this.directory): Promise<ModelInfo[]> {
    const { data } = await this.request((options) => this.api.model.list(location(directory), options));
    return data.filter((model) => model.enabled);
  }

  async defaultModel(directory = this.directory): Promise<ModelRef | null> {
    const { data: model } = await this.request((options) => this.api.model.default(location(directory), options));
    if (!model) return null;
    return { id: model.id, providerID: model.providerID };
  }

  async listAgents(directory = this.directory): Promise<AgentInfo[]> {
    const { data } = await this.request((options) => this.api.agent.list(location(directory), options));
    return data.filter(
      (agent) => agent.mode !== "subagent" && agent.hidden !== true,
    );
  }

  async listCommands(directory = this.directory): Promise<CommandInfo[]> {
    const { data } = await this.request((options) => this.api.command.list(location(directory), options));
    return data;
  }

  async runCommand(input: SessionCommandInput): Promise<void> {
    await this.request((options) => this.api.session.command(input, options));
  }

  async generate(prompt: string, model?: ModelRef, directory = this.directory): Promise<string> {
    const headers = directory ? { "x-opencode-directory": encodeURIComponent(directory) } : undefined;
    const { text } = await this.request((options) =>
      this.api.experimental.generate.text({ prompt, model }, { ...options, headers }),
    );
    return text;
  }

  listSessions(input?: SessionListInput): Promise<SessionListOutput> {
    return this.request((options) => this.api.session.list(input, options));
  }

  listProjects(): Promise<Project[]> {
    return this.request((options) => this.api.project.list(undefined, options));
  }

  getSession(id: string): Promise<SessionInfo> {
    return this.request((options) => this.api.session.get({ sessionID: id }, options));
  }

  /** Usage da última mensagem do assistente (contexto da última requisição). */
  async lastAssistantUsage(id: string): Promise<TokenUsage | undefined> {
    const { data: list } = await this.request((options) => this.api.message.list({ sessionID: id }, options));
    // A API devolve as mensagens da mais nova para a mais antiga, mas não
    // confie na ordem: escolhe a de maior `time.created`.
    let best: { created: number; usage: TokenUsage } | undefined;
    for (const message of list) {
      if (message.type !== "assistant") continue;
      const usage = messageUsage(message);
      if (!usage) continue;
      const created = message.time.created;
      if (!best || created > best.created) best = { created, usage };
    }
    return best?.usage;
  }

  async createSession(input: SessionCreateInput): Promise<SessionInfo> {
    const session = await this.request((options) => this.api.session.create(input, options));
    if (!session?.id) throw new OpencodeError(t("opencode.sessionNoID"));
    return session;
  }

  async deleteSession(id: string): Promise<void> {
    await this.request((options) => this.api.session.remove({ sessionID: id }, options));
  }

  switchAgent(id: string, agent: string): Promise<void> {
    return this.request((options) => this.api.session.switchAgent({ sessionID: id, agent }, options));
  }

  async switchModel(id: string, model: ModelRef): Promise<void> {
    await this.request((options) => this.api.session.switchModel({ sessionID: id, model }, options));
  }

  async context(id: string): Promise<SessionMessageInfo[]> {
    return this.request((options) => this.api.session.context({ sessionID: id }, options));
  }

  async prompt(input: SessionPromptInput): Promise<void> {
    await this.request((options) => this.api.session.prompt(input, options));
  }

  async listForms(sessionID: string): Promise<FormInfo[]> {
    return this.request((options) => this.api.session.form.list({ sessionID }, options));
  }

  async replyForm(
    sessionID: string,
    formID: string,
    answer: FormAnswer,
  ): Promise<void> {
    await this.request((options) => this.api.session.form.reply({ sessionID, formID, answer }, options));
  }

  async cancelForm(
    sessionID: string,
    formID: string,
    message?: string,
  ): Promise<void> {
    await this.request((options) => this.api.session.form.cancel({ sessionID, formID, message }, options));
  }

  async interrupt(id: string): Promise<void> {
    await this.request((options) => this.api.session.interrupt({ sessionID: id }, options));
  }

  async subscribe(
    onEvent: (event: OpencodeEvent) => void,
    signal: AbortSignal,
    onOpen?: () => void,
  ): Promise<void> {
    ensureEventCompatibility();
    let opened = false;
    try {
      for await (const item of this.events.subscribe({ signal })) {
        if (!opened) {
          opened = true;
          onOpen?.();
        }
        onEvent(item);
      }
    } catch (error) {
      const mapped = transportError(error, this.baseUrl);
      if (mapped instanceof OpencodeError && mapped.status !== undefined) {
        throw new OpencodeError(t("opencode.streamUnavailable", { status: mapped.status }), mapped.status, { cause: mapped });
      }
      throw mapped;
    }
  }

  /** Verificação leve de que o servidor continua respondendo. */
  async probe(timeoutMs = 5_000): Promise<void> {
    await this.request((options) => this.api.server.info(options), timeoutMs);
  }
}
