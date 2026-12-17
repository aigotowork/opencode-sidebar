import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import type { Project } from "@opencode/client"
import { beforeEach, describe, expect, it, vi } from "vitest"
import App from "../../src/sidepanel/App"
import { DraftInbox } from "../../src/shared/storage"
import type { AppSnapshot, ChatMessage, ConnectionState, PermissionRequest } from "../../src/shared/types"
import type { FakePort } from "../helpers/chrome"
import { makeAgent, makeCommand, makeForm, makeMessage, makeModel, makeSession } from "../helpers/factories"

const CONNECTION_ONLINE: ConnectionState = {
  phase: "online",
  failure: null,
  detail: null,
  attempts: 0,
  lastOnlineAt: null,
  offlineSince: null,
}

function offlineConnection(partial: Partial<ConnectionState> = {}): ConnectionState {
  return {
    ...CONNECTION_ONLINE,
    phase: "offline",
    failure: "unreachable",
    detail: "conexão recusada",
    offlineSince: Date.now(),
    ...partial,
  }
}

function makeSnapshot(partial: Partial<AppSnapshot> = {}): AppSnapshot {
  return {
    config: {
      baseUrl: "http://127.0.0.1:49374",
      token: "token-de-teste-123456",
      permissionMode: "ask",
    },
    models: [makeModel()],
    sessions: [makeSession()],
    activeSessionID: "ses_test",
    messages: [],
    forms: [],
    relay: { connected: true, url: "ws://127.0.0.1:8799" },
    busy: false,
    connection: CONNECTION_ONLINE,
    defaultModel: null,
    agents: [makeAgent()],
    commands: [makeCommand()],
    statusMessage: null,
    ...partial,
  }
}

const PERMISSION: PermissionRequest = {
  id: "req_1",
  kind: "action",
  tool: "navigate",
  title: "Navigate to example.com",
  host: "example.com",
}

const PROJECT = {
  id: "project-work",
  canonical: "/work/project",
  name: "Workspace",
  time: { created: 1, updated: 1 },
  sandboxes: ["/work/sandbox"],
} satisfies Project

const QUESTION_MESSAGE: ChatMessage = makeMessage({
  id: "a1",
  tools: [
    {
      id: "t1",
      name: "question",
      status: "running",
      input: {
        questions: [
          {
            header: "Escopo",
            question: "Apagar tudo?",
            multiple: false,
            options: [{ label: "Yes" }, { label: "Não" }],
          },
        ],
      },
    },
  ],
})

function mockSendMessage(snapshot: AppSnapshot | null, overrides: Record<string, unknown> = {}) {
  chrome.runtime.sendMessage.mockImplementation(async (message: { type: string }) => {
    if (Object.prototype.hasOwnProperty.call(overrides, message.type)) return overrides[message.type]
    if (message.type === "state:get") return snapshot ? { ok: true, snapshot } : { ok: true }
    return { ok: true }
  })
}

function lastPort(): FakePort {
  const port = chrome.__state.ports.at(-1)
  if (!port) throw new Error("nenhum port criado")
  return port
}

function sent(type: string): any {
  return chrome.runtime.sendMessage.mock.calls.map(([message]: any[]) => message).find((message: any) => message?.type === type)
}

async function renderApp(snapshot: AppSnapshot | null, overrides: Record<string, unknown> = {}) {
  mockSendMessage(snapshot, overrides)
  render(<App />)
  if (snapshot) await waitFor(() => expect(screen.queryByText(/loading/)).not.toBeInTheDocument())
  return { port: lastPort(), user: userEvent.setup() }
}

it("reúne texto, citação, JSON e imagem no mesmo envio", async () => {
  const quote = { kind: "quote", id: "quote", text: "First selection", source: "https://example.com/" } as const
  await DraftInbox.add({ windowId: 1, sessionID: "ses_test", addition: { items: [quote] } })
  const { user } = await renderApp(makeSnapshot())
  const composer = screen.getByPlaceholderText("Ask OpenCode something...")
  expect(await screen.findByText("First selection")).toBeInTheDocument()
  await user.type(composer, "My message")
  await user.type(screen.getByRole("textbox", { name: "Add a comment" }), "My comment")
  await act(async () => {
    await DraftInbox.add({ windowId: 2, sessionID: "ses_test", addition: { text: "Another window" } })
    await DraftInbox.add({ windowId: 1, sessionID: "other", addition: { text: "Another conversation" } })
    await DraftInbox.add({ windowId: 1, sessionID: "ses_test", addition: { text: "Additional text" } })
  })
  fireEvent.drop(composer, { dataTransfer: { files: [
    new File(['{"ok":true}'], "response.json", { type: "application/json" }),
    new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], "capture.png", { type: "image/png" }),
  ] } })
  expect(await screen.findByText("response.json")).toBeInTheDocument()
  expect(screen.getByRole("img", { name: "capture.png" })).toBeInTheDocument()
  expect(composer).toHaveValue("My message\n\nAdditional text")
  expect(sent("prompt")).toBeUndefined()
  await user.click(screen.getByRole("button", { name: /Send/ }))
  expect(sent("prompt")).toMatchObject({
    input: {
      sessionID: "ses_test", id: expect.stringMatching(/^msg_/),
      text: "My message\n\nAdditional text\n\nQuoted webpage content (https://example.com/):\n> First selection\n\nComment: My comment",
      files: [
        { name: "response.json", uri: "data:text/plain;base64,eyJvayI6dHJ1ZX0=" },
        { name: "capture.png", uri: expect.stringMatching(/^data:image\/png;base64,/) },
      ],
    },
  })
})

it("preserva o JSON e o ID da mensagem após um envio recusado", async () => {
  const { user } = await renderApp(makeSnapshot(), {
    prompt: { ok: false, error: "Attachment recusado" },
  })
  await user.click(screen.getByRole("button", { name: "Attach file" }))
  await user.click(screen.getByRole("button", { name: "Add text as a file" }))
  fireEvent.change(screen.getByRole("textbox", { name: "File name" }), { target: { value: "response.json" } })
  fireEvent.change(screen.getByRole("textbox", { name: "File content" }), { target: { value: '{"ok":true}' } })
  await user.click(within(screen.getByRole("form", { name: "Add text as a file" })).getByRole("button", { name: "Attach file" }))
  expect(await screen.findByText("response.json")).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: /Send/ }))
  expect(await screen.findByText("Attachment recusado")).toBeInTheDocument()
  expect(screen.getByText("response.json")).toBeInTheDocument()
  await user.click(screen.getByRole("button", { name: /Send/ }))
  const prompts = chrome.runtime.sendMessage.mock.calls.map(([message]) => message).filter((message) => message.type === "prompt")
  expect(prompts).toHaveLength(2)
  expect(prompts[0]).toEqual(prompts[1])
  expect(prompts[0].input).toMatchObject({ text: "", files: [{ name: "response.json" }] })
})

beforeEach(() => {
  // jsdom não implementa scrollIntoView
  Element.prototype.scrollIntoView = vi.fn()
  HTMLDialogElement.prototype.showModal = function () { this.open = true }
  HTMLDialogElement.prototype.close = function () { this.open = false }
})

describe("sidepanel/App", () => {
  it("mantém modelo e controles no composer com cabeçalho mínimo", async () => {
    await renderApp(makeSnapshot())
    const header = document.querySelector(".header")!
    expect(within(header as HTMLElement).queryByRole("combobox")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Model One" }).closest(".composer-controls")).not.toBeNull()
    expect(screen.getByRole("button", { name: "Connect current tab" }).closest(".composer-controls")).not.toBeNull()
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(document.querySelector(".workspace .session-drawer")).not.toBeNull()
  })

  it("abre ao passar o mouse, cancela o fechamento ao voltar e respeita pin", async () => {
    const { user } = await renderApp(makeSnapshot())
    vi.useFakeTimers()
    try {
      fireEvent.mouseEnter(document.querySelector(".drawer-edge-trigger")!)
      const drawer = screen.getByRole("complementary")
      fireEvent.mouseLeave(drawer)
      act(() => vi.advanceTimersByTime(179))
      expect(screen.getByRole("complementary")).toBeInTheDocument()
      fireEvent.mouseEnter(drawer)
      act(() => vi.advanceTimersByTime(180))
      expect(screen.getByRole("complementary")).toBeInTheDocument()
      fireEvent.mouseLeave(drawer)
      act(() => vi.advanceTimersByTime(180))
      expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
    await user.click(screen.getByRole("button", { name: "Open projects and conversations" }))
    expect(screen.getByRole("complementary")).toHaveAttribute("data-pinned", "true")
    fireEvent.mouseLeave(screen.getByRole("complementary"))
    expect(screen.getByRole("complementary")).toBeInTheDocument()
    await user.click(within(document.querySelector(".header")!).getByRole("button", { name: "Close conversations panel" }))
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
  })

  it("exclui uma sessão inativa pelo drawer sem trocar a ativa", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true)
    const { user } = await renderApp(makeSnapshot({ busy: true, sessions: [makeSession(), makeSession({ id: "other", title: "Outra" })] }))
    await user.click(screen.getByRole("button", { name: "Open projects and conversations" }))
    await user.click(screen.getByRole("button", { name: "Recent sessions" }))
    const item = screen.getByRole("button", { name: "Outra" }).closest("li")!
    await user.click(within(item).getByRole("button", { name: "Delete session" }))
    expect(sent("session:delete")).toEqual({ type: "session:delete", id: "other" })
    expect(sent("session:select")).toBeUndefined()
  })

  it("mostra o estado de carregamento e depois o snapshot", async () => {
    let resolveState!: (value: unknown) => void
    chrome.runtime.sendMessage.mockImplementation(
      () => new Promise((resolve) => { resolveState = resolve }),
    )

    render(<App />)
    expect(screen.getByText(/loading/)).toBeInTheDocument()

    await act(async () => {
      resolveState({ ok: true, snapshot: makeSnapshot() })
    })
    expect(screen.queryByText(/loading/)).not.toBeInTheDocument()
    expect(screen.getByTitle("Sessão de teste")).toBeInTheDocument()
  })

  it("mostra o toast quando o state:get falha durante o carregamento", async () => {
    chrome.runtime.sendMessage.mockResolvedValue({ ok: false, error: "service worker mudo" })
    render(<App />)

    await waitFor(() => expect(chrome.runtime.sendMessage).toHaveBeenCalledWith({ type: "state:get" }))
    expect(screen.getByText(/loading/)).toBeInTheDocument()
    expect(await screen.findByText("service worker mudo")).toBeInTheDocument()
  })

  it("mostra o onboarding quando não há config", async () => {
    await renderApp(makeSnapshot({ config: null, sessions: [], activeSessionID: null }))

    expect(screen.getByRole("heading", { name: "Connect your browser to the OpenCode on your machine" })).toBeInTheDocument()
    expect(screen.queryByTitle("OpenCode sessions")).not.toBeInTheDocument()
    expect(screen.queryByTitle("OpenCode model")).not.toBeInTheDocument()
  })

  it("pareia pelo onboarding e mostra o toast de sucesso", async () => {
    const { user } = await renderApp(makeSnapshot({ config: null, sessions: [], activeSessionID: null }))

    await user.type(screen.getByLabelText(/`opencode pair`/), "http://127.0.0.1:1/auth/connect/abc")
    await user.click(screen.getByRole("button", { name: "Connect to OpenCode" }))

    expect(sent("pair")).toEqual({ type: "pair", link: "http://127.0.0.1:1/auth/connect/abc" })
    expect(await screen.findByText("Connected to OpenCode.")).toBeInTheDocument()
  })

  it("mostra o error de pairing no onboarding", async () => {
    const { user } = await renderApp(makeSnapshot({ config: null, sessions: [], activeSessionID: null }), {
      pair: { ok: false, error: "link inválido" },
    })

    await user.type(screen.getByLabelText(/`opencode pair`/), "http://x")
    await user.click(screen.getByRole("button", { name: "Connect to OpenCode" }))
    expect(await screen.findByText("link inválido")).toBeInTheDocument()
  })

  it("renderiza chat com mensagens, raciocínio e tools", async () => {
    const { user } = await renderApp(
      makeSnapshot({
        messages: [
          { kind: "user", id: "u1", text: "olá agente", time: 1 },
          makeMessage({
            id: "a1",
            text: "resposta **forte**",
            reasoning: "pensei muito",
            tools: [{ id: "t1", name: "navigate", status: "ok", input: { url: "https://example.com" }, output: "ok" }],
          }),
        ],
      }),
    )

    expect(screen.getByText("olá agente")).toBeInTheDocument()
    const reasoningBtn = screen.getByRole("button", { name: "Reasoning" })
    expect(reasoningBtn).toBeInTheDocument()
    expect(screen.queryByText("pensei muito")).not.toBeInTheDocument()
    await user.click(reasoningBtn)
    expect(screen.getByText("pensei muito")).toBeInTheDocument()
    expect(screen.getByText("Navigate")).toBeInTheDocument()
    expect(screen.getByText("https://example.com")).toBeInTheDocument()
  })

  it("mostra o banner de status", async () => {
    await renderApp(makeSnapshot({ statusMessage: "iniciando sessão..." }))
    expect(screen.getByText("iniciando sessão...")).toBeInTheDocument()
  })

  it("mostra o backend online e offline", async () => {
    await renderApp(makeSnapshot({ connection: offlineConnection() }))
    expect(document.querySelector(".header-connection-status")).toHaveAttribute("aria-label", expect.stringContaining("offline"))
  })

  it("mostra banner acionável quando o OpenCode não responde", async () => {
    const { user } = await renderApp(makeSnapshot({ connection: offlineConnection() }))

    expect(screen.getByText("OpenCode is not responding")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /Try again/ }))

    expect(sent("connection:reconnect")).toEqual({ type: "connection:reconnect" })
  })

  it("bloqueia o envio enquanto o backend está offline", async () => {
    await renderApp(makeSnapshot({ connection: offlineConnection() }))

    expect(screen.getByRole("textbox")).toBeEnabled()
    expect(screen.getByRole("textbox")).toHaveAttribute(
      "placeholder",
      "OpenCode offline — start the server to send",
    )
  })

  it("mostra as abas conectadas no botão de contexto e permite removê-las", async () => {
    const { user } = await renderApp(
      makeSnapshot({
        connection: offlineConnection(),
        relay: { connected: false, url: "ws://127.0.0.1:8799", lastError: "conexão recusada" },
      }),
      {
        "tabs:list": {
          ok: true,
          tabs: [{ id: 9, title: "Portal do cliente", url: "https://example.com/dashboard?token=segredo", active: true }],
        },
      },
    )

    expect(document.querySelector(".header-connection-status")).toHaveAttribute("aria-label", expect.stringContaining("offline"))
    expect(document.querySelector(".header-connection-status")).toHaveAttribute("aria-label", expect.stringContaining("conexão recusada"))

    await user.click(await screen.findByRole("button", { name: "Show 1 connected tab" }))
    expect(screen.getByText("Portal do cliente")).toBeInTheDocument()
    expect(screen.getByText("https://example.com")).toBeInTheDocument()
    expect(screen.queryByText(/token=segredo/)).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Connect a new tab" }))
    expect(sent("tabs:attach-current")).toEqual({ type: "tabs:attach-current", sessionID: "ses_test" })
    expect(sent("tabs:list")).toEqual({ type: "tabs:list", sessionID: "ses_test" })

    await user.click(screen.getByRole("button", { name: "Show 1 connected tab" }))
    await user.click(screen.getByRole("button", { name: "Remove Portal do cliente from the context" }))
    expect(sent("tabs:detach")).toEqual({
      type: "tabs:detach",
      sessionID: "ses_test",
      tabID: 9,
    })
  })

  it("envia o prompt pelo composer", async () => {
    const { user } = await renderApp(makeSnapshot())
    const textarea = screen.getByPlaceholderText("Ask OpenCode something...")

    await user.type(textarea, "faça algo útil")
    await user.keyboard("{Enter}")

    expect(sent("prompt")).toEqual({ type: "prompt", input: { text: "faça algo útil", id: expect.stringMatching(/^msg_/), sessionID: "ses_test", delivery: "steer" } })
    expect(textarea).toHaveValue("")
  })

  it("mantém o estado vazio silencioso e o status no tooltip", async () => {
    await renderApp(makeSnapshot({ messages: [] }))
    expect(screen.queryByRole("button", { name: /Hacker News/ })).not.toBeInTheDocument()
    expect(screen.getByPlaceholderText("Ask OpenCode something...")).toHaveValue("")
    const status = document.querySelector(".header-connection-status")
    expect(status).toHaveTextContent("")
    expect(status).toHaveAttribute("title", expect.stringContaining("online"))
    expect(status).toHaveAttribute("aria-label", expect.stringContaining("Plugin connected"))
  })

  it("abre o menu de comandos e envia /comando", async () => {
    const { user } = await renderApp(
      makeSnapshot({ commands: [makeCommand({ name: "review", description: "Revisa o diff" })] }),
    )
    const textarea = screen.getByPlaceholderText("Ask OpenCode something...")

    await user.type(textarea, "/review")
    await user.click(screen.getByRole("button", { name: /review/ }))
    expect(textarea).toHaveValue("/review ")

    await user.type(textarea, "corrija o diff")
    await user.keyboard("{Enter}")

    expect(sent("command")).toEqual({
      type: "command",
      input: { text: "corrija o diff", name: "review", sessionID: "ses_test", delivery: "steer" },
    })
  })

  it("interrompe pelo botão Stop quando busy", async () => {
    const { user } = await renderApp(
      makeSnapshot({ busy: true, messages: [makeMessage({ streaming: true, text: "working" })] }),
    )

    await user.click(screen.getByTitle("Stop"))
    expect(sent("interrupt")).toEqual({ type: "interrupt" })
  })

  it("envia um steer na sessão ativa sem interromper a execução", async () => {
    const { user } = await renderApp(makeSnapshot({ busy: true }))
    const textarea = screen.getByPlaceholderText("Add a follow-up…")
    await user.type(textarea, "priorize a leitura{Enter}")

    expect(sent("prompt")).toMatchObject({
      type: "prompt", input: { text: "priorize a leitura", sessionID: "ses_test", delivery: "steer" },
    })
    expect(sent("interrupt")).toBeUndefined()
    expect(textarea).toHaveValue("")
  })

  it("cria uma nova sessão sem herdar o modelo da conversa anterior", async () => {
    const { user } = await renderApp(makeSnapshot())

    await user.click(screen.getByRole("button", { name: "New conversation" }))
    expect(sent("session:new")).toBeUndefined()
    await user.click(screen.getByRole("button", { name: "Create conversation" }))
    expect(sent("session:new")).toEqual({
      type: "session:new",
      windowId: 1,
      input: { location: null, agent: null },
    })
  })

  it("segue o modelo padrão atualizado quando não há sessão ativa", async () => {
    const models = [
      makeModel(),
      makeModel({ id: "model-2", providerID: "provider-2", name: "Model Two" }),
    ]
    const base = makeSnapshot({
      sessions: [],
      activeSessionID: null,
      models,
      config: {
        ...makeSnapshot().config!,
        defaultModel: { id: "model-1", providerID: "provider-1" },
      },
    })
    const { port } = await renderApp(base)
    expect(screen.getByRole("button", { name: "Model One" })).toBeInTheDocument()

    act(() => {
      port.postMessage({
        type: "snapshot",
        snapshot: {
          ...base,
          config: {
            ...base.config!,
            defaultModel: { id: "model-2", providerID: "provider-2" },
          },
        },
      })
    })

    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Model Two" })).toBeInTheDocument(),
    )
  })

  it("mostra imediatamente o modelo padrão escolhido sem sessão ativa", async () => {
    const models = [
      makeModel(),
      makeModel({ id: "model-2", providerID: "provider-2", name: "Model Two" }),
    ]
    const base = makeSnapshot({
      sessions: [],
      activeSessionID: null,
      models,
      config: {
        ...makeSnapshot().config!,
        defaultModel: { id: "model-1", providerID: "provider-1" },
      },
    })
    const updated = {
      ...base,
      config: {
        ...base.config!,
        defaultModel: { id: "model-2", providerID: "provider-2" },
      },
    }
    const { user } = await renderApp(base, {
      "settings:update": { ok: true, snapshot: updated },
    })

    await user.click(screen.getByRole("button", { name: "Model One" }))
    await user.click(screen.getByRole("button", { name: "Model Two" }))
    expect(screen.getByRole("button", { name: "Model Two" })).toBeInTheDocument()
  })

  it("usa o modelo padrão quando a sessão ativa não tem modelo", async () => {
    const models = [
      makeModel(),
      makeModel({ id: "model-2", providerID: "provider-2", name: "Model Two" }),
    ]
    await renderApp(
      makeSnapshot({
        models,
        sessions: [makeSession({ model: undefined })],
        config: {
          ...makeSnapshot().config!,
          defaultModel: { id: "model-2", providerID: "provider-2" },
        },
      }),
    )

    expect(screen.getByRole("button", { name: "Model Two" })).toBeInTheDocument()
  })

  it("seleciona uma sessão", async () => {
    const { user } = await renderApp(
      makeSnapshot({
        sessions: [makeSession(), makeSession({ id: "ses_other", title: "Outra" })],
      }),
    )

    await user.click(screen.getByRole("button", { name: "Open projects and conversations" }))
    await user.click(screen.getByRole("button", { name: "Recent sessions" }))
    await user.click(screen.getByRole("button", { name: "Outra" }))
    expect(sent("session:select")).toEqual({ type: "session:select", id: "ses_other" })
  })

  it("exclui a sessão ativa após confirmação", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(true)
    const { user } = await renderApp(makeSnapshot())

    await user.click(screen.getByRole("button", { name: "Open projects and conversations" }))
    await user.click(screen.getByRole("button", { name: "Recent sessions" }))
    await user.click(screen.getByTitle("Delete session"))
    expect(confirmSpy).toHaveBeenCalled()
    expect(sent("session:delete")).toEqual({ type: "session:delete", id: "ses_test" })
  })

  it("não exclui a sessão quando a confirmação é cancelada", async () => {
    const confirmSpy = vi.spyOn(window, "confirm").mockReturnValue(false)
    const { user } = await renderApp(makeSnapshot())

    await user.click(screen.getByRole("button", { name: "Open projects and conversations" }))
    await user.click(screen.getByRole("button", { name: "Recent sessions" }))
    await user.click(screen.getByTitle("Delete session"))
    expect(confirmSpy).toHaveBeenCalled()
    expect(sent("session:delete")).toBeUndefined()
  })

  it("changes the active session model while streaming", async () => {
    const { user } = await renderApp(
      makeSnapshot({
        busy: true,
        models: [makeModel(), makeModel({ id: "model-2", providerID: "provider-2", name: "Model Two" })],
      }),
    )

    await user.click(screen.getByRole("button", { name: "Model One" }))
    await user.click(screen.getByRole("button", { name: "Model Two" }))
    expect(sent("session:model")).toEqual({
      type: "session:model",
      model: { id: "model-2", providerID: "provider-2" },
      sessionID: "ses_test",
    })
  })

  it("troca o modelo padrão quando não há sessão ativa", async () => {
    const { user } = await renderApp(
      makeSnapshot({
        sessions: [],
        activeSessionID: null,
        models: [makeModel(), makeModel({ id: "model-2", providerID: "provider-2", name: "Model Two" })],
      }),
    )

    await user.click(screen.getByRole("button", { name: "OpenCode model" }))
    await user.click(screen.getByRole("button", { name: "Model Two" }))
    expect(sent("settings:update")).toEqual({
      type: "settings:update",
      patch: { defaultModel: { id: "model-2", providerID: "provider-2" } },
    })
  })

  it("changes the active agent while streaming using its directory's roles", async () => {
    const { user } = await renderApp(makeSnapshot({ busy: true, sessions: [makeSession({ agent: "opencode-sidebar", location: { directory: "/work/project" } })] }), {
      "agents:list": { ok: true, agents: [makeAgent({ id: "opencode-sidebar" }), makeAgent({ id: "plan", name: "Plan" })] },
      "session:agent": { ok: true, snapshot: makeSnapshot({ sessions: [makeSession({ agent: "plan", location: { directory: "/work/project" } })] }) },
    })

    expect(screen.getByRole("button", { name: "Model One" })).toBeInTheDocument()
    const roles = await screen.findByRole("button", { name: /OpenCode agent:/ })
    expect(sent("agents:list")).toEqual({ type: "agents:list", directory: "/work/project" })
    await user.click(roles)
    await user.click(screen.getByRole("button", { name: "Plan" }))
    expect(sent("session:agent")).toEqual({ type: "session:agent", id: "ses_test", agent: "plan" })
    expect(screen.getByRole("button", { name: /OpenCode agent: Plan/ })).toBeInTheDocument()
  })

  it("attaches the current tab to the explicit session while streaming", async () => {
    const { user } = await renderApp(makeSnapshot({ busy: true }))

    await user.click(screen.getByRole("button", { name: "Connect current tab" }))
    expect(sent("tabs:attach-current")).toEqual({ type: "tabs:attach-current", sessionID: "ses_test" })
  })

  it("mostra toast quando a troca de modelo falha", async () => {
    const { user } = await renderApp(
      makeSnapshot({
        models: [makeModel(), makeModel({ id: "model-2", providerID: "provider-2", name: "Model Two" })],
      }),
      { "session:model": { ok: false, error: "modelo indisponível" } },
    )

    await user.click(screen.getByRole("button", { name: "Model One" }))
    await user.click(screen.getByRole("button", { name: "Model Two" }))
    expect(await screen.findByText("modelo indisponível")).toBeInTheDocument()
  })

  it("mostra toast quando a troca do modelo padrão falha", async () => {
    const { user } = await renderApp(
      makeSnapshot({
        sessions: [],
        activeSessionID: null,
        models: [makeModel(), makeModel({ id: "model-2", providerID: "provider-2", name: "Model Two" })],
      }),
      { "settings:update": { ok: false, error: "config inválida" } },
    )

    await user.click(screen.getByRole("button", { name: "OpenCode model" }))
    await user.click(screen.getByRole("button", { name: "Model Two" }))
    expect(await screen.findByText("config inválida")).toBeInTheDocument()
  })

  it("mostra no diálogo quando criar uma nova sessão falha", async () => {
    const { user } = await renderApp(makeSnapshot(), {
      "session:new": { ok: false, error: "limite de sessões" },
    })

    await user.click(screen.getByRole("button", { name: "New conversation" }))
    await user.click(screen.getByRole("button", { name: "Create conversation" }))
    expect(await screen.findByText("limite de sessões")).toBeInTheDocument()
  })

  it("mostra toast quando excluir a sessão falha", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true)
    const { user } = await renderApp(makeSnapshot(), {
      "session:delete": { ok: false, error: "sessão em uso" },
    })

    await user.click(screen.getByRole("button", { name: "Open projects and conversations" }))
    await user.click(screen.getByRole("button", { name: "Recent sessions" }))
    await user.click(screen.getByTitle("Delete session"))
    expect(await screen.findByText("sessão em uso")).toBeInTheDocument()
  })

  it("mostra toast quando responder a permissão falha", async () => {
    const { port, user } = await renderApp(makeSnapshot(), {
      "permission:respond": { ok: false, error: "pedido expirado" },
    })

    act(() => {
      port.onMessage.emit({ type: "permission", request: PERMISSION })
    })
    await user.click(screen.getByRole("button", { name: /Allow once/ }))

    expect(await screen.findByText("pedido expirado")).toBeInTheDocument()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("abre as configurações", async () => {
    const { user } = await renderApp(makeSnapshot())

    await user.click(screen.getByTitle("Settings"))
    expect(sent("open:options")).toEqual({ type: "open:options" })
  })

  it("mostra o overlay de permissão e responde a decisão", async () => {
    const { port, user } = await renderApp(makeSnapshot())

    act(() => {
      port.onMessage.emit({ type: "permission", request: PERMISSION })
    })
    expect(screen.getByRole("dialog", { name: "Permission request" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Allow in this session" }))
    expect(sent("permission:respond")).toEqual({
      type: "permission:respond",
      requestId: "req_1",
      decision: { allowed: true, scope: "site" },
    })
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("fecha o overlay quando o pedido é resolvido", async () => {
    const { port } = await renderApp(makeSnapshot())

    act(() => {
      port.onMessage.emit({ type: "permission", request: PERMISSION })
    })
    act(() => {
      port.onMessage.emit({ type: "permission:resolved", requestId: "outro" })
    })
    expect(screen.getByRole("dialog")).toBeInTheDocument()

    act(() => {
      port.onMessage.emit({ type: "permission:resolved", requestId: "req_1" })
    })
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
  })

  it("atualiza a UI com o evento snapshot do port", async () => {
    const { port } = await renderApp(makeSnapshot())

    const messages: ChatMessage[] = [{ kind: "user", id: "u1", text: "veio pelo port", time: 1 }]
    act(() => {
      port.onMessage.emit({ type: "snapshot", snapshot: makeSnapshot({ messages }) })
    })
    expect(await screen.findByText("veio pelo port")).toBeInTheDocument()
  })

  it("atualiza o relay com o evento relay do port", async () => {
    const { port } = await renderApp(makeSnapshot())

    expect(document.querySelector(".header-connection-status")).toHaveAttribute("aria-label", expect.stringContaining("Plugin connected"))
    act(() => {
      port.onMessage.emit({ type: "relay", relay: { connected: false, url: "ws://127.0.0.1:8799", lastError: "recusado" } })
    })
    expect(document.querySelector(".header-connection-status")).toHaveAttribute("aria-label", expect.stringContaining("recusado"))
  })

  it("mostra toast de error e devolve o texto ao rascunho", async () => {
    const { user } = await renderApp(makeSnapshot(), {
      prompt: { ok: false, error: "backend fora do ar" },
    })
    const textarea = screen.getByPlaceholderText("Ask OpenCode something...")

    await user.type(textarea, "oi")
    await user.keyboard("{Enter}")

    expect(await screen.findByText("backend fora do ar")).toBeInTheDocument()
    await waitFor(() => expect(textarea).toHaveValue("oi"))
  })

  it("não duplica no toast a falha de conexão já mostrada no banner", async () => {
    const { user } = await renderApp(makeSnapshot(), {
      prompt: { ok: false, error: "sem conexão", failure: "unreachable" },
    })
    const textarea = screen.getByPlaceholderText("Ask OpenCode something...")

    await user.type(textarea, "oi")
    await user.keyboard("{Enter}")

    await waitFor(() => expect(textarea).toHaveValue("oi"))
    expect(screen.queryByText("sem conexão")).not.toBeInTheDocument()
  })

  it("responde uma pergunta do agente pelo card da tool", async () => {
    const { user } = await renderApp(
      makeSnapshot({ forms: [makeForm()], messages: [QUESTION_MESSAGE] }),
    )

    expect(await screen.findByText("Escopo da limpeza")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /Yes/ }))
    await user.click(screen.getByRole("button", { name: /Answer/ }))

    expect(sent("form:respond")).toEqual({
      type: "form:respond",
      sessionID: "ses_test",
      formID: "frm_1",
      answer: { q0: "Yes" },
    })
  })

  it("cancela uma pergunta do agente", async () => {
    const { user } = await renderApp(
      makeSnapshot({ forms: [makeForm()], messages: [QUESTION_MESSAGE] }),
    )

    await user.click(await screen.findByRole("button", { name: /Cancel/ }))
    expect(sent("form:cancel")).toEqual({
      type: "form:cancel",
      sessionID: "ses_test",
      formID: "frm_1",
    })
  })

  it("mostra toast quando responder a pergunta falha", async () => {
    const { user } = await renderApp(
      makeSnapshot({ forms: [makeForm()], messages: [QUESTION_MESSAGE] }),
      { "form:respond": { ok: false, error: "form expirado" } },
    )

    await user.click(await screen.findByRole("button", { name: /Yes/ }))
    await user.click(screen.getByRole("button", { name: /Answer/ }))
    expect(await screen.findByText("form expirado")).toBeInTheDocument()
  })

  it("mostra a pergunta quando um novo snapshot traz o form", async () => {
    const { port } = await renderApp(makeSnapshot({ messages: [QUESTION_MESSAGE] }))

    expect(screen.queryByText("Escopo da limpeza")).not.toBeInTheDocument()
    act(() => {
      port.onMessage.emit({
        type: "snapshot",
        snapshot: makeSnapshot({ forms: [makeForm()], messages: [QUESTION_MESSAGE] }),
      })
    })
    expect(await screen.findByText("Escopo da limpeza")).toBeInTheDocument()
  })

  it("reconecta o port quando ele desconecta", async () => {
    const { port } = await renderApp(makeSnapshot())
    expect(chrome.runtime.connect).toHaveBeenCalledTimes(1)

    act(() => {
      port.onDisconnect.emit(port)
    })

    await waitFor(() => expect(chrome.runtime.connect).toHaveBeenCalledTimes(2), { timeout: 2500 })
  })
})

describe("sidepanel/App: criação de conversa", () => {
  it("usa agentes da pasta do navegador e do sandbox selecionado", async () => {
    const snapshot = makeSnapshot({ config: { ...makeSnapshot().config!, directory: "/browser" } })
    chrome.runtime.sendMessage.mockImplementation(async ({ type, directory }) => {
      if (type === "state:get") return { ok: true, snapshot }
      if (type === "projects:list") return { ok: true, projects: [PROJECT] }
      if (type === "agents:list" && directory === "/browser") return { ok: true, agents: [makeAgent({ id: "opencode-sidebar" })] }
      if (type === "agents:list" && directory === "/work/sandbox") return { ok: true, agents: [makeAgent({ id: "review", name: "Review" })] }
      return { ok: true }
    })
    render(<App />)
    const user = userEvent.setup()
    await user.click(await screen.findByRole("button", { name: "New conversation" }))
    const dialog = within(screen.getByRole("dialog", { name: "New conversation" }))
    const projects = dialog.getByRole("combobox", { name: "Project" })
    const role = dialog.getByRole("combobox", { name: "Agent role" })
    expect(projects).toHaveValue("/browser")
    await waitFor(() => expect(role).toHaveValue("opencode-sidebar"))
    expect(dialog.getByRole("group", { name: "Workspace" })).toBeInTheDocument()
    await user.selectOptions(projects, "/work/sandbox")
    expect(role).toHaveValue("")
    expect(within(role).queryByRole("option", { name: "opencode-sidebar" })).not.toBeInTheDocument()
    await user.selectOptions(role, "review")
    await user.click(dialog.getByRole("button", { name: "Create conversation" }))
    expect(sent("session:new")).toEqual({ type: "session:new", windowId: 1, input: { location: { directory: "/work/sandbox" }, agent: "review" } })
  })

  it("permite selecionar o padrão do servidor na pasta do navegador", async () => {
    const { user } = await renderApp(makeSnapshot({ config: { ...makeSnapshot().config!, directory: "/browser" } }), {
      "agents:list": { ok: true, agents: [makeAgent({ id: "opencode-sidebar" })] },
    })
    await user.click(screen.getByRole("button", { name: "New conversation" }))
    const dialog = within(screen.getByRole("dialog", { name: "New conversation" }))
    const role = dialog.getByRole("combobox", { name: "Agent role" })
    await waitFor(() => expect(role).toHaveValue("opencode-sidebar"))
    await user.selectOptions(role, "")
    await user.click(dialog.getByRole("button", { name: "Create conversation" }))
    expect(sent("session:new")).toEqual({ type: "session:new", windowId: 1, input: { location: { directory: "/browser" }, agent: null } })
  })

  it("envia null para a pasta e o papel padrão após sair da pasta do navegador", async () => {
    const { user } = await renderApp(makeSnapshot({ config: { ...makeSnapshot().config!, directory: "/browser" } }), {
      "agents:list": { ok: true, agents: [makeAgent({ id: "opencode-sidebar" })] },
    })
    await user.click(screen.getByRole("button", { name: "New conversation" }))
    const dialog = within(screen.getByRole("dialog", { name: "New conversation" }))
    await user.selectOptions(dialog.getByRole("combobox", { name: "Project" }), "")
    await waitFor(() => expect(dialog.getByRole("combobox", { name: "Agent role" })).toBeEnabled())
    expect(dialog.getByRole("combobox", { name: "Agent role" })).toHaveValue("")
    await user.click(dialog.getByRole("button", { name: "Create conversation" }))
    expect(sent("session:new")).toEqual({ type: "session:new", windowId: 1, input: { location: null, agent: null } })
  })

  it("atualiza projetos ao reabrir o diálogo", async () => {
    const { user } = await renderApp(makeSnapshot())
    const count = () => chrome.runtime.sendMessage.mock.calls.filter(([message]) => message.type === "projects:list").length
    const initial = count()
    await user.click(screen.getByRole("button", { name: "New conversation" }))
    expect(count()).toBeGreaterThan(initial)
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    const closed = count()
    await user.click(screen.getByRole("button", { name: "New conversation" }))
    expect(count()).toBeGreaterThan(closed)
  })

  it("ignora o segundo envio do formulário de criação", async () => {
    const { user } = await renderApp(makeSnapshot())
    await user.click(screen.getByRole("button", { name: "New conversation" }))
    const button = screen.getByRole("button", { name: "Create conversation" }) as HTMLButtonElement

    await act(async () => {
      fireEvent.submit(button.form!)
      fireEvent.submit(button.form!)
    })

    await waitFor(() => {
      const calls = chrome.runtime.sendMessage.mock.calls.filter(
        ([message]: any[]) => message?.type === "session:new",
      )
      expect(calls).toHaveLength(1)
    })
  })

  it("mantém o rascunho ao abrir, cancelar e criar antes do primeiro envio", async () => {
    const { user } = await renderApp(makeSnapshot({ sessions: [], activeSessionID: null }), {
      "session:new": { ok: true, snapshot: makeSnapshot() },
    })
    const composer = () => screen.getByPlaceholderText("Ask OpenCode something...")
    const send = () => user.click(screen.getByRole("button", { name: /Send/ }))
    await user.type(composer(), "Rascunho sem sessão")
    await send()
    expect(sent("session:new")).toBeUndefined()
    expect(sent("prompt")).toBeUndefined()
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect(composer()).toHaveValue("Rascunho sem sessão")
    await send()
    await user.click(screen.getByRole("button", { name: "Create conversation" }))
    expect(composer()).toHaveValue("Rascunho sem sessão")
    expect(sent("prompt")).toBeUndefined()
    await send()
    expect(sent("prompt")).toMatchObject({ input: { sessionID: "ses_test", text: "Rascunho sem sessão" } })
  })

  it("mantém o rascunho separado por sessão", async () => {
    const sessions = [makeSession(), makeSession({ id: "ses_other", title: "Outra" })]
    const { port, user } = await renderApp(makeSnapshot({ sessions }))
    const textarea = screen.getByPlaceholderText("Ask OpenCode something...")

    await user.type(textarea, "texto da A")
    act(() => {
      port.onMessage.emit({
        type: "snapshot",
        snapshot: makeSnapshot({ sessions, activeSessionID: "ses_other" }),
      })
    })
    expect(screen.getByPlaceholderText("Ask OpenCode something...")).toHaveValue("")

    await user.type(screen.getByPlaceholderText("Ask OpenCode something..."), "texto da B")
    act(() => {
      port.onMessage.emit({ type: "snapshot", snapshot: makeSnapshot({ sessions }) })
    })
    expect(screen.getByPlaceholderText("Ask OpenCode something...")).toHaveValue("texto da A")
  })

  it("enfileira pedidos de permissão de sessões diferentes", async () => {
    const sessions = [makeSession(), makeSession({ id: "ses_other", title: "Outra" })]
    const { port } = await renderApp(makeSnapshot({ sessions }))

    act(() => {
      port.onMessage.emit({
        type: "permission",
        request: {
          ...PERMISSION,
          id: "req_outra",
          sessionID: "ses_other",
          title: "Permissão da outra conversa",
        },
      })
      port.onMessage.emit({
        type: "permission",
        request: { ...PERMISSION, sessionID: "ses_test" },
      })
    })

    // O pedido da sessão exibida tem prioridade, mesmo tendo chegado depois.
    expect(screen.getByText("Navigate to example.com")).toBeInTheDocument()
    expect(screen.queryByText("Permissão da outra conversa")).not.toBeInTheDocument()

    act(() => {
      port.onMessage.emit({ type: "permission:resolved", requestId: "req_1" })
    })

    expect(screen.getByText("Permissão da outra conversa")).toBeInTheDocument()
    expect(within(screen.getByRole("dialog")).getByTitle("Outra")).toHaveTextContent("example.com")
  })
})

describe("sidepanel/App: criação e permissões", () => {
  it("permite tentar novamente quando a criação falha", async () => {
    const { user } = await renderApp(makeSnapshot(), {
      "session:new": { ok: false, error: "limite de sessões" },
    })

    await user.click(screen.getByRole("button", { name: "New conversation" }))
    await user.click(screen.getByRole("button", { name: "Create conversation" }))

    expect(await screen.findByText("limite de sessões")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Create conversation" })).toBeEnabled()
  })

  it("aplica a sessão devolvida por session:select", async () => {
    const sessions = [
      makeSession(),
      makeSession({ id: "ses_other", title: "Outra" }),
    ]
    const { user } = await renderApp(makeSnapshot({ sessions }), {
      "session:select": {
        ok: true,
        snapshot: makeSnapshot({ sessions, activeSessionID: "ses_other" }),
      },
    })

    await user.click(screen.getByRole("button", { name: "Open projects and conversations" }))
    await user.click(screen.getByRole("button", { name: "Recent sessions" }))
    await user.click(screen.getByRole("button", { name: "Outra" }))

    expect(screen.getByTitle("Outra")).toBeInTheDocument()
  })

  it("substitui a fila de permissões ao reconectar", async () => {
    const { port } = await renderApp(makeSnapshot())

    act(() => {
      port.onMessage.emit({
        type: "permission:sync",
        requests: [
          { ...PERMISSION, id: "req_1", sessionID: "ses_test" },
          {
            ...PERMISSION,
            id: "req_2",
            sessionID: "ses_test",
            title: "Segundo pedido",
          },
        ],
      })
    })
    expect(screen.getByText("Navigate to example.com")).toBeInTheDocument()

    act(() => {
      port.onMessage.emit({ type: "permission:sync", requests: [] })
    })
    expect(screen.queryByText("Navigate to example.com")).not.toBeInTheDocument()
  })
})
