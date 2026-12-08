import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  OpencodeClient,
  OpencodeError,
} from "../../../src/background/opencode/client";
import type { AgentInfo, ModelInfo } from "../../../src/shared/types";
import {
  makeAgent,
  makeCommand,
  makeModel,
  makeSession,
} from "../../helpers/factories";

const BASE = "http://127.0.0.1:49374";
const TOKEN = "tok-secreto";

function expectedAuth(token = TOKEN): string {
  return `Basic ${btoa(`opencode:${token}`)}`;
}

interface ResponseOptions {
  status?: number;
  body?: ReadableStream<Uint8Array> | null;
}

function response({ status = 200, body }: ResponseOptions = {}): Response {
  return new Response(body ?? null, {
    status,
    headers: { "content-type": body === undefined ? "text/plain" : "text/event-stream" },
  });
}

function jsonResponse(payload: unknown, status = 200): Response {
  return Response.json(payload, { status });
}

function sseBody(...frames: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      for (const frame of frames) controller.enqueue(encoder.encode(frame));
      controller.close();
    },
  });
}

function sseFrame(type: string, data?: Record<string, unknown>): string {
  return `data: ${JSON.stringify({ type, ...(data ? { data } : {}) })}\n\n`;
}

let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function makeClient(directory?: string): OpencodeClient {
  return new OpencodeClient(BASE, TOKEN, directory);
}

function lastCall(): {
  url: string;
  init: RequestInit;
  headers: Record<string, string>;
} {
  const call = fetchMock.mock.calls.at(-1) as [URL, RequestInit] | undefined;
  if (!call) throw new Error("fetch não foi chamado");
  const init = call[1] ?? {};
  return {
    url: String(call[0]),
    init,
    headers: Object.fromEntries(new Headers(init.headers).entries()),
  };
}

async function captureError(promise: Promise<unknown>): Promise<OpencodeError> {
  const error = await promise.then(
    () => null,
    (reason: unknown) => reason,
  );
  expect(error).toBeInstanceOf(OpencodeError);
  return error as OpencodeError;
}

describe("OpencodeClient.parsePairLink", () => {
  it("extrai baseUrl e código de um link válido", () => {
    expect(
      OpencodeClient.parsePairLink(
        "http://127.0.0.1:49374/auth/connect/abc_123-XYZ",
      ),
    ).toEqual({
      baseUrl: "http://127.0.0.1:49374",
      code: "abc_123-XYZ",
    });
  });

  it("aceita query/hash, espaços ao redor e https", () => {
    expect(
      OpencodeClient.parsePairLink(
        "  https://relay.example.com/auth/connect/CODE9?utm=1#top  ",
      ),
    ).toEqual({ baseUrl: "https://relay.example.com", code: "CODE9" });
  });

  it("encontra o código mesmo com prefixo no caminho", () => {
    expect(
      OpencodeClient.parsePairLink("http://host:1234/x/auth/connect/code1"),
    ).toEqual({
      baseUrl: "http://host:1234",
      code: "code1",
    });
  });

  it("rejeita link que não é URL", () => {
    let error: unknown;
    try {
      OpencodeClient.parsePairLink("opencode pair");
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(OpencodeError);
    expect((error as OpencodeError).name).toBe("OpencodeError");
    expect((error as OpencodeError).message).toMatch(/Invalid link/);
  });

  it("rejeita protocolo que não seja http/https", () => {
    for (const link of [
      "ftp://host/auth/connect/x",
      "ws://127.0.0.1:8799/auth/connect/x",
    ]) {
      expect(() => OpencodeClient.parsePairLink(link)).toThrow(
        /http:\/\/ or https:\/\//,
      );
    }
  });

  it("rejeita link sem /auth/connect/<código>", () => {
    for (const link of [
      "http://host/",
      "http://host/other/path",
      "http://host/auth/connect",
      "http://host/auth/connect/",
    ]) {
      expect(() => OpencodeClient.parsePairLink(link)).toThrow(
        /does not contain \/auth\/connect/,
      );
    }
  });
});

describe("OpencodeClient.pair", () => {
  it("troca o código por um token sem enviar authorization", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ token: "tok-abc" }));

    await expect(
      OpencodeClient.pair("http://127.0.0.1:49374/auth/connect/CODE"),
    ).resolves.toEqual({
      baseUrl: "http://127.0.0.1:49374",
      token: "tok-abc",
    });

    const { url, init, headers } = lastCall();
    expect(url).toBe("http://127.0.0.1:49374/auth/connect/CODE");
    expect(init.cache).toBe("no-store");
    expect(headers).toEqual({ accept: "application/json" });
    expect(headers.authorization).toBeUndefined();
  });

  it("explica link expirado quando o servidor responde 401", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({}, 401),
    );

    const error = await captureError(
      OpencodeClient.pair("http://host/auth/connect/CODE"),
    );
    expect(error.message).toMatch(/Link expired or already used/);
    expect(error.status).toBe(401);
  });

  it("usa mensagem genérica quando o corpo do error não é JSON", async () => {
    fetchMock.mockResolvedValue(response({ status: 500 }));

    const error = await captureError(
      OpencodeClient.pair("http://host/auth/connect/CODE"),
    );
    expect(error.message).toBe("Pairing failed (HTTP 500).");
    expect(error.status).toBe(500);
  });

  it("rejeita quando o servidor não devolve token", async () => {
    for (const payload of [
      {},
      { token: "" },
      { token: 123 },
      { token: null },
    ]) {
      fetchMock.mockResolvedValue(jsonResponse(payload));
      await expect(
        OpencodeClient.pair("http://host/auth/connect/CODE"),
      ).rejects.toThrow(/did not return a session token/);
    }
  });

  it("devolve mensagem amigável quando a rede falha", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    await expect(
      OpencodeClient.pair("http://host/auth/connect/CODE"),
    ).rejects.toThrow(
      "Could not reach OpenCode at http://host. Is it running?",
    );
  });
});

describe("OpencodeClient.request (via métodos públicos)", () => {
  it("envia authorization Basic de opencode:<token> e cache no-store", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [], cursor: {} }));

    await makeClient().listSessions();

    const { url, init, headers } = lastCall();
    expect(url).toBe(`${BASE}/api/session`);
    expect(headers).toEqual({
      authorization: expectedAuth(),
      accept: "application/json",
    });
    expect(init.cache).toBe("no-store");
  });

  it("propaga a mensagem de error em JSON do servidor", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ message: "sessão não encontrada" }, 404),
    );

    const error = await captureError(makeClient().listSessions());
    expect(error.message).toBe("sessão não encontrada");
    expect(error.status).toBe(404);
  });

  it("usa HTTP <status> quando o corpo do error não é JSON", async () => {
    fetchMock.mockResolvedValue(response({ status: 503 }));

    const error = await captureError(makeClient().listSessions());
    expect(error.message).toBe("HTTP 503");
    expect(error.status).toBe(503);
  });

  it("mostra detalhes estruturados do corpo de error", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ _tag: "Error", detail: "x" }, 500),
    );

    const error = await captureError(makeClient().listSessions());
    expect(error.message).toBe("x");
    expect(error.status).toBe(500);
  });

  it("orienta quando a resposta da API indica créditos insuficientes", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse(
        { errors: [{ message: "insufficient_quota: no credits" }] },
        402,
      ),
    );

    const error = await captureError(makeClient().listSessions());
    expect(error.message).toContain("insufficient_quota: no credits");
    expect(error.message).toMatch(/balance and spending limits/i);
    expect(error.status).toBe(402);
  });

  it("traduz falha de rede em mensagem amigável", async () => {
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));

    const error = await captureError(makeClient().listSessions());
    expect(error.message).toBe(
      `Could not reach OpenCode at ${BASE}. Is it running?`,
    );
    expect(error.status).toBeUndefined();
  });

  it("não lê o corpo em respostas 204", async () => {
    const noContent = response({ status: 204 });
    const text = vi.spyOn(noContent, "text");
    fetchMock.mockResolvedValue(noContent);

    await expect(makeClient().deleteSession("ses_1")).resolves.toBeUndefined();
    expect(text).not.toHaveBeenCalled();
  });

  it("codifica o id da sessão na URL", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { id: "msg_test" } }));

    await makeClient().prompt({ sessionID: "ses/1 2", id: "msg_test", text: "oi" });

    const { url } = lastCall();
    expect(new URL(url).pathname).toBe("/api/session/ses%2F1%202/prompt");
  });

  it("inclui o diretório informado na listagem e não usa o diretório do cliente", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ data: [], cursor: {} }));

    const client = makeClient("/outro");
    await client.listSessions({ directory: "proj/α β" });
    const withDirectory = new URL(lastCall().url);
    expect(withDirectory.searchParams.get("directory")).toBe("proj/α β");

    await client.listSessions();
    expect(new URL(lastCall().url).searchParams.has("directory")).toBe(false);
  });

  it("preserva o error de conteúdo inesperado do SDK", async () => {
    fetchMock.mockResolvedValue(response({ status: 200 }));

    const error = await captureError(makeClient().listSessions());
    expect(error.cause).toMatchObject({ reason: "UnsupportedContentType" });
  });
});

describe("OpencodeClient.listModels", () => {
  it("filtra modelos desabilitados no catálogo do diretório", async () => {
    const active = { ...makeModel({ id: "a", providerID: "p" }), enabled: true };
    fetchMock.mockResolvedValue(
      jsonResponse({
        location: { directory: "/proj" },
        data: [active, { ...active, id: "b", enabled: false }],
      }),
    );

    await expect(makeClient("/outro").listModels("/proj")).resolves.toEqual([active]);
    const url = new URL(lastCall().url);
    expect(url.pathname).toBe("/api/model");
    expect(url.searchParams.get("location[directory]")).toBe("/proj");
  });
});

describe("OpencodeClient.defaultModel", () => {
  it("extrai o ref de um corpo { data }", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: makeModel({ id: "m1", providerID: "p1" }) }),
    );

    await expect(makeClient().defaultModel()).resolves.toEqual({
      id: "m1",
      providerID: "p1",
    });
    expect(lastCall().url).toBe(`${BASE}/api/model/default`);
  });

  it("devolve null quando o diretório não tem modelo padrão", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ location: { directory: "/proj" }, data: null }));
    await expect(makeClient("/proj").defaultModel()).resolves.toBeNull();
    expect(new URL(lastCall().url).searchParams.get("location[directory]")).toBe("/proj");
  });
});

describe("OpencodeClient.listAgents", () => {
  it("filtra subagents e agentes ocultos", async () => {
    const payload = {
      data: [
        makeAgent({ id: "build" }),
        makeAgent({ id: "explore", mode: "subagent" }),
        makeAgent({ id: "oculto", hidden: true }),
        makeAgent({ id: "general", mode: "subagent", hidden: true }),
        makeAgent({ id: "plan", mode: "primary" }),
      ] satisfies AgentInfo[],
    };
    fetchMock.mockResolvedValue(jsonResponse(payload));

    const agents = await makeClient().listAgents();
    expect(agents.map((agent) => agent.id)).toEqual(["build", "plan"]);
    expect(lastCall().url).toBe(`${BASE}/api/agent`);
  });

  it("consulta o diretório informado", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ location: { directory: "/proj" }, data: [] }));
    await expect(makeClient("/outro").listAgents("/proj")).resolves.toEqual([]);
    expect(new URL(lastCall().url).searchParams.get("location[directory]")).toBe("/proj");
  });
});

describe("OpencodeClient.listCommands", () => {
  it("devolve os comandos do corpo", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: [makeCommand(), makeCommand({ name: "test" })] }),
    );

    await expect(makeClient().listCommands()).resolves.toEqual([
      makeCommand(),
      makeCommand({ name: "test" }),
    ]);
    expect(lastCall().url).toBe(`${BASE}/api/command`);
  });

  it("consulta o diretório informado", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ location: { directory: "/proj" }, data: [] }));
    await expect(makeClient("/outro").listCommands("/proj")).resolves.toEqual([]);
    expect(new URL(lastCall().url).searchParams.get("location[directory]")).toBe("/proj");
  });
});

describe("OpencodeClient.listSessions", () => {
  it("preserva a página e seus cursores e envia os filtros do SDK", async () => {
    const page = { data: [makeSession()], cursor: { previous: "prev", next: "next" } };
    fetchMock.mockResolvedValue(jsonResponse(page));

    await expect(makeClient().listSessions({ cursor: "current", parentID: null, project: "p", limit: 1 })).resolves.toEqual(page);
    expect(Object.fromEntries(new URL(lastCall().url).searchParams.entries())).toEqual({
      cursor: "current",
      parentID: "null",
      project: "p",
      limit: "1",
    });
  });
});

describe("OpencodeClient.listProjects", () => {
  it("devolve a lista de projetos sem escopo de diretório", async () => {
    const projects = [{ id: "p", canonical: "/proj", sandboxes: [], time: { created: 1, updated: 2 } }];
    fetchMock.mockResolvedValue(jsonResponse(projects));
    await expect(makeClient("/outro").listProjects()).resolves.toEqual(projects);
    expect(lastCall().url).toBe(`${BASE}/api/project`);
  });
});

describe("OpencodeClient.getSession", () => {
  it("devolve a sessão pelo ID", async () => {
    const session = makeSession({ id: "ses_2" });
    fetchMock.mockResolvedValue(jsonResponse({ data: session }));
    await expect(makeClient().getSession(session.id)).resolves.toEqual(session);
    expect(lastCall().url).toBe(`${BASE}/api/session/ses_2`);
  });
});

describe("OpencodeClient.lastAssistantUsage", () => {
  it("escolhe a mensagem mais nova mesmo com a ordem invertida", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: [
          {
            type: "assistant",
            time: { created: 100 },
            tokens: { input: 4_465, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
          },
          {
            type: "assistant",
            time: { created: 200 },
            tokens: { input: 1_128, output: 0, reasoning: 0, cache: { read: 23_153, write: 0 } },
          },
        ],
      }),
    );

    await expect(makeClient().lastAssistantUsage("ses_1")).resolves.toEqual({
      input: 1_128,
      output: 0,
      reasoning: 0,
      cacheRead: 23_153,
      cacheWrite: 0,
    });
  });

  it("aceita a ordem da API (mais nova primeiro)", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: [
          {
            type: "assistant",
            time: { created: 200 },
            tokens: { input: 1_128, output: 0, reasoning: 0, cache: { read: 23_153, write: 0 } },
          },
          {
            type: "assistant",
            time: { created: 100 },
            tokens: { input: 4_465, output: 0, reasoning: 0, cache: { read: 0, write: 0 } },
          },
        ],
      }),
    );

    await expect(makeClient().lastAssistantUsage("ses_1")).resolves.toEqual({
      input: 1_128,
      output: 0,
      reasoning: 0,
      cacheRead: 23_153,
      cacheWrite: 0,
    });
  });

  it("ignora mensagens sem usage e devolve undefined quando não há assistente", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({
        data: [{ type: "assistant", time: { created: 10 } }, { type: "idle" }],
      }),
    );

    await expect(makeClient().lastAssistantUsage("ses_1")).resolves.toBeUndefined();
  });

  it("pede a rota de mensagens da sessão", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [] }));

    await makeClient().lastAssistantUsage("ses_1");

    expect(new URL(lastCall().url).pathname).toBe(
      "/api/session/ses_1/message",
    );
  });
});

describe("OpencodeClient.createSession", () => {
  it("envia model, agent e location no body", async () => {
    const model = { id: "m1", providerID: "p1" };
    fetchMock.mockResolvedValue(
      jsonResponse({ data: makeSession({ id: "ses_nova" }) }),
    );

    await expect(
      makeClient("/outro").createSession({ model, agent: "build", location: { directory: "/proj" } }),
    ).resolves.toEqual(makeSession({ id: "ses_nova" }));

    const { url, init, headers } = lastCall();
    expect(init.method).toBe("POST");
    expect(new URL(url).pathname).toBe("/api/session");
    expect(new URL(url).search).toBe("");
    expect(JSON.parse(init.body as string)).toEqual({
      model,
      agent: "build",
      location: { directory: "/proj" },
    });
    expect(headers.authorization).toBe(expectedAuth());
  });

  it("envia o agente quando não há model ou directory", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: makeSession() }));

    await makeClient().createSession({ agent: "opencode-sidebar" });

    expect(JSON.parse(lastCall().init.body as string)).toEqual({
      agent: "opencode-sidebar",
    });
    expect(new URL(lastCall().url).searchParams.has("directory")).toBe(false);
  });

  it("rejeita sessão criada sem id", async () => {
    for (const payload of [
      {},
      { data: {} },
      { data: null },
      { data: { title: "sem id" } },
    ]) {
      fetchMock.mockResolvedValue(jsonResponse(payload));
      await expect(
        makeClient().createSession({ agent: "opencode-sidebar" }),
      ).rejects.toThrow(
        /Session created without an id/,
      );
    }
  });
});

describe("OpencodeClient.deleteSession", () => {
  it("faz DELETE na sessão", async () => {
    fetchMock.mockResolvedValue(response({ status: 204 }));

    await expect(makeClient().deleteSession("ses_1")).resolves.toBeUndefined();

    const { url, init } = lastCall();
    expect(init.method).toBe("DELETE");
    expect(new URL(url).pathname).toBe("/api/session/ses_1");
  });
});

describe("OpencodeClient.switchModel", () => {
  it("faz POST com o model no body", async () => {
    fetchMock.mockResolvedValue(response({ status: 204 }));
    const model = { id: "m9", providerID: "p9", variant: "fast" };

    await expect(
      makeClient().switchModel("ses_1", model),
    ).resolves.toBeUndefined();

    const { url, init } = lastCall();
    expect(init.method).toBe("POST");
    expect(new URL(url).pathname).toBe("/api/session/ses_1/model");
    expect(JSON.parse(init.body as string)).toEqual({ model });
  });
});

describe("OpencodeClient.switchAgent", () => {
  it("faz POST com o agente no body", async () => {
    fetchMock.mockResolvedValue(response({ status: 204 }));
    await expect(makeClient().switchAgent("ses_1", "plan")).resolves.toBeUndefined();
    const { url, init } = lastCall();
    expect(init.method).toBe("POST");
    expect(new URL(url).pathname).toBe("/api/session/ses_1/agent");
    expect(JSON.parse(init.body as string)).toEqual({ agent: "plan" });
  });
});

describe("OpencodeClient.context", () => {
  it("devolve o contexto da sessão", async () => {
    fetchMock.mockResolvedValue(
      jsonResponse({ data: [{ id: "msg_1" }, { id: "msg_2" }] }),
    );

    await expect(makeClient().context("ses_1")).resolves.toEqual([
      { id: "msg_1" },
      { id: "msg_2" },
    ]);
    expect(new URL(lastCall().url).pathname).toBe("/api/session/ses_1/context");
  });

  it("devolve a lista vazia do servidor", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [] }));
    await expect(makeClient().context("ses_1")).resolves.toEqual([]);
  });
});

describe("OpencodeClient.prompt", () => {
  it("faz POST com o texto", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { id: "msg_test" } }));

    const files = [{ name: "sample.json", uri: "data:text/plain;base64,e30=" }];
    const prompt = { id: "msg_test", text: "olá", files, delivery: "queue" } as const;
    await expect(makeClient().prompt({ sessionID: "ses_1", ...prompt })).resolves.toBeUndefined();

    const { url, init } = lastCall();
    expect(init.method).toBe("POST");
    expect(new URL(url).pathname).toBe("/api/session/ses_1/prompt");
    expect(JSON.parse(init.body as string)).toEqual(prompt);
  });
});

describe("OpencodeClient.runCommand", () => {
  it("faz POST com nome e texto do comando", async () => {
    fetchMock.mockResolvedValue(response({ status: 204 }));

    await expect(
      makeClient().runCommand({ sessionID: "ses_1", name: "review", text: "revise isso", delivery: "steer" }),
    ).resolves.toBeUndefined();

    const { url, init } = lastCall();
    expect(init.method).toBe("POST");
    expect(new URL(url).pathname).toBe("/api/session/ses_1/command");
    expect(JSON.parse(init.body as string)).toEqual({
      name: "review",
      text: "revise isso",
      delivery: "steer",
    });
  });
});

describe("OpencodeClient.interrupt", () => {
  it("faz POST sem body", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ queued: [] }));

    await expect(makeClient().interrupt("ses_1")).resolves.toBeUndefined();

    const { url, init } = lastCall();
    expect(init.method).toBe("POST");
    expect(init.body).toBeUndefined();
    expect(new URL(url).pathname).toBe("/api/session/ses_1/interrupt");
  });
});

describe("OpencodeClient.generate", () => {
  it("envia o model quando informado", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { text: "resposta" } }));
    const model = { id: "m1", providerID: "p1" };

    await expect(makeClient().generate("pergunta", model)).resolves.toBe(
      "resposta",
    );

    const { url, init } = lastCall();
    expect(init.method).toBe("POST");
    expect(new URL(url).pathname).toBe("/api/experimental/generate/text");
    expect(JSON.parse(init.body as string)).toEqual({
      prompt: "pergunta",
      model,
    });
  });

  it("omite o model quando não informado", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { text: "ok" } }));

    await makeClient().generate("pergunta");

    expect(JSON.parse(lastCall().init.body as string)).toEqual({
      prompt: "pergunta",
    });
    expect(JSON.parse(lastCall().init.body as string)).not.toHaveProperty(
      "model",
    );
  });

  it("envia o diretório efetivo no cabeçalho de localização", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: { text: "ok" } }));
    await makeClient("/outro").generate("pergunta", undefined, "/proj/α β");
    expect(lastCall().headers["x-opencode-directory"]).toBe(encodeURIComponent("/proj/α β"));
  });
});

describe("OpencodeClient.subscribe", () => {
  it("reconstrói frames CRLF, dados multilinha e caracteres multibyte entre chunks", async () => {
    const encoder = new TextEncoder();
    const text = 'data: {"type":"message.part",\r\ndata: "data":{"text":"coração"}}\r\n\r\n';
    const bytes = encoder.encode(text);
    const cut = encoder.encode(text.slice(0, text.indexOf("ç"))).length + 1;
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(bytes.slice(0, cut));
        controller.enqueue(bytes.slice(cut, -1));
        controller.enqueue(bytes.slice(-1));
        controller.close();
      },
    });
    fetchMock.mockResolvedValue(response({ body }));
    const onEvent = vi.fn();
    await makeClient().subscribe(onEvent, new AbortController().signal);
    expect(onEvent).toHaveBeenCalledWith({ type: "message.part", data: { text: "coração" } });
    expect(body.locked).toBe(false);
  });

  it("instala a compatibilidade do iterador em versões antigas do Chrome", async () => {
    const descriptor = Object.getOwnPropertyDescriptor(Promise, "withResolvers");
    Reflect.deleteProperty(Promise, "withResolvers");
    try {
      fetchMock.mockResolvedValue(response({ body: sseBody(sseFrame("server.connected")) }));
      const onEvent = vi.fn();
      await makeClient().subscribe(onEvent, new AbortController().signal);
      expect(onEvent).toHaveBeenCalledWith({ type: "server.connected" });
    } finally {
      if (descriptor) Object.defineProperty(Promise, "withResolvers", descriptor);
      else Reflect.deleteProperty(Promise, "withResolvers");
    }
  });

  it("não abre conexão para uma assinatura já cancelada", async () => {
    const abort = new AbortController();
    abort.abort();
    await makeClient().subscribe(vi.fn(), abort.signal);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("falha quando a resposta não é ok", async () => {
    fetchMock.mockResolvedValue(response({ status: 500, body: null }));

    const error = await captureError(
      makeClient().subscribe(vi.fn(), new AbortController().signal),
    );
    expect(error.message).toBe("Event stream unavailable (HTTP 500).");
    expect(error.status).toBe(500);
  });

  it("falha quando a resposta não tem body", async () => {
    fetchMock.mockResolvedValue(response({ status: 200, body: null }));

    const error = await captureError(
      makeClient().subscribe(vi.fn(), new AbortController().signal),
    );
    expect(error.cause).toMatchObject({ reason: "MalformedResponse" });
  });

  it("entrega os eventos do stream e ignora heartbeats", async () => {
    const signal = new AbortController().signal;
    fetchMock.mockResolvedValue(
      response({
        status: 200,
        body: sseBody(
          sseFrame("session.updated", { id: "ses_1" }),
          ": heartbeat\n\n",
          sseFrame("message.updated"),
        ),
      }),
    );
    const onEvent = vi.fn();

    await makeClient().subscribe(onEvent, signal);

    expect(onEvent.mock.calls.map(([event]) => event)).toEqual([
      { type: "session.updated", data: { id: "ses_1" } },
      { type: "message.updated" },
    ]);

    const { url, init, headers } = lastCall();
    expect(url).toBe(`${BASE}/api/event`);
    expect(init.signal).toBeInstanceOf(AbortSignal);
    expect(headers.accept).toBe("text/event-stream");
    expect(headers.authorization).toBe(expectedAuth());
  });

  it("propaga um stream malformado para disparar a reconexão", async () => {
    fetchMock.mockResolvedValue(response({ body: sseBody("data: {quebrado\n\n") }));
    const onOpen = vi.fn();
    const error = await captureError(makeClient().subscribe(vi.fn(), new AbortController().signal, onOpen));
    expect(error.cause).toMatchObject({ reason: "MalformedResponse" });
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("aborta a conexão SSE ao cancelar a assinatura", async () => {
    const abort = new AbortController();
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode(sseFrame("server.connected")));
      },
    });
    fetchMock.mockResolvedValue(response({ body }));
    const onEvent = vi.fn(() => abort.abort());
    await makeClient().subscribe(onEvent, abort.signal);
    expect(onEvent).toHaveBeenCalledTimes(1);
    expect(lastCall().init.signal?.aborted).toBe(true);
  });

  it("avisa quando o stream abre e não avisa em error", async () => {
    const onOpen = vi.fn();
    fetchMock.mockResolvedValue(
      response({ status: 200, body: sseBody(sseFrame("server.connected")) }),
    );

    await makeClient().subscribe(vi.fn(), new AbortController().signal, onOpen);
    expect(onOpen).toHaveBeenCalledTimes(1);

    onOpen.mockClear();
    fetchMock.mockResolvedValue(response({ status: 401, body: null }));
    await captureError(
      makeClient().subscribe(vi.fn(), new AbortController().signal, onOpen),
    );
    expect(onOpen).not.toHaveBeenCalled();
  });
});

describe("OpencodeClient.timeout", () => {
  it("mantém o timeout até terminar de ler o corpo JSON", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async (_url, init: RequestInit) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          controller.enqueue(new TextEncoder().encode('{"data":'));
          init.signal?.addEventListener("abort", () => controller.error(new DOMException("Aborted", "AbortError")));
        },
      });
      return new Response(body, { headers: { "content-type": "application/json" } });
    });
    const pending = expect(new OpencodeClient(BASE, TOKEN, undefined, 30).listSessions()).rejects.toMatchObject({ timedOut: true });
    await vi.advanceTimersByTimeAsync(30);
    await pending;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("aborta e sinaliza timeout quando o servidor não responde", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(
      (_url: string, init?: RequestInit) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new Error("aborted")),
          );
        }),
    );
    const client = new OpencodeClient(BASE, TOKEN, undefined, 30);

    const promise = expect(client.listSessions()).rejects.toMatchObject({
      timedOut: true,
      message: expect.stringContaining("did not respond within"),
    });
    await vi.advanceTimersByTimeAsync(30);
    await promise;
    expect(vi.getTimerCount()).toBe(0);
  });

  it("limpa o timer quando a requisição termina", async () => {
    vi.useFakeTimers();
    fetchMock.mockResolvedValue(jsonResponse({ data: [] }));

    await makeClient().listSessions();

    expect(vi.getTimerCount()).toBe(0);
  });

  it("probe consulta /api/info", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ version: "2.4.4" }));

    await makeClient().probe();

    expect(lastCall().url).toBe(`${BASE}/api/info`);
  });
});

describe("OpencodeClient.listForms", () => {
  it("devolve os forms pendentes da sessão", async () => {
    const form = {
      id: "frm_1",
      sessionID: "ses_1",
      title: "Questions",
      fields: [{ key: "q0", type: "string" }],
    };
    fetchMock.mockResolvedValue(jsonResponse({ data: [form] }));

    await expect(makeClient().listForms("ses_1")).resolves.toEqual([form]);
    expect(new URL(lastCall().url).pathname).toBe("/api/session/ses_1/form");
  });

  it("devolve a lista vazia do servidor", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ data: [] }));
    await expect(makeClient().listForms("ses_1")).resolves.toEqual([]);
  });
});

describe("OpencodeClient.replyForm", () => {
  it("faz POST com a resposta no body", async () => {
    fetchMock.mockResolvedValue(response({ status: 204 }));

    await expect(
      makeClient().replyForm("ses_1", "frm_1", { q0: "Yes", q1: ["a", "b"] }),
    ).resolves.toBeUndefined();

    const { url, init } = lastCall();
    expect(init.method).toBe("POST");
    expect(new URL(url).pathname).toBe("/api/session/ses_1/form/frm_1/reply");
    expect(JSON.parse(init.body as string)).toEqual({
      answer: { q0: "Yes", q1: ["a", "b"] },
    });
  });
});

describe("OpencodeClient.cancelForm", () => {
  it("faz DELETE sem mensagem", async () => {
    fetchMock.mockResolvedValue(response({ status: 204 }));
    await expect(
      makeClient().cancelForm("ses_1", "frm_1"),
    ).resolves.toBeUndefined();
    const { url, init } = lastCall();
    expect(init.method).toBe("DELETE");
    expect(new URL(url).pathname).toBe("/api/session/ses_1/form/frm_1");
    expect(new URL(url).search).toBe("");
  });

  it("faz DELETE com ?message= codificado", async () => {
    fetchMock.mockResolvedValue(response({ status: 204 }));
    await expect(
      makeClient().cancelForm("ses_1", "frm_1", "não agora"),
    ).resolves.toBeUndefined();
    expect(new URL(lastCall().url).searchParams.get("message")).toBe("não agora");
  });
});
