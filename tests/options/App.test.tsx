import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import App from "../../src/options/App"
import type { AppSnapshot, ConnectionState, OpencodeConfig } from "../../src/shared/types"
import { makeAgent, makeModel } from "../helpers/factories"

const CONNECTION_ONLINE: ConnectionState = {
  phase: "online",
  failure: null,
  detail: null,
  attempts: 0,
  lastOnlineAt: null,
  offlineSince: null,
}

function makeConfig(partial: Partial<OpencodeConfig> = {}): OpencodeConfig {
  return {
    baseUrl: "http://127.0.0.1:49374",
    token: "abcdef123456",
    permissionMode: "ask",
    ...partial,
  }
}

function makeSnapshot(partial: Partial<AppSnapshot> = {}): AppSnapshot {
  return {
    config: makeConfig(),
    models: [makeModel()],
    sessions: [],
    activeSessionID: null,
    messages: [],
    relay: { connected: true, url: "ws://127.0.0.1:8799" },
    busy: false,
    connection: CONNECTION_ONLINE,
    defaultModel: null,
    agents: [makeAgent()],
    commands: [],
    statusMessage: null,
    ...partial,
  }
}

function mockSendMessage(snapshot: AppSnapshot | null, overrides: Record<string, unknown> = {}) {
  chrome.runtime.sendMessage.mockImplementation(async (message: { type: string }) => {
    if (Object.prototype.hasOwnProperty.call(overrides, message.type)) return overrides[message.type]
    if (message.type === "state:get") return snapshot ? { ok: true, snapshot } : { ok: true }
    return { ok: true }
  })
}

function sent(type: string): any {
  return chrome.runtime.sendMessage.mock.calls
    .map(([message]: any[]) => message)
    .find((message: any) => message?.type === type)
}

async function renderOptions(snapshot: AppSnapshot | null, overrides: Record<string, unknown> = {}) {
  mockSendMessage(snapshot, overrides)
  render(<App />)
  if (snapshot) await screen.findByRole("heading", { name: "Connection" })
  return { user: userEvent.setup() }
}

describe("options/App", () => {
  it("mostra loading e depois o conteúdo", async () => {
    await renderOptions(makeSnapshot())
    expect(screen.getByRole("heading", { name: "OpenCode Sidebar" })).toBeInTheDocument()
    expect(screen.queryByText("Loading...")).not.toBeInTheDocument()
  })

  it("exibe servidor, token mascarado e pasta das conversas vazia", async () => {
    await renderOptions(makeSnapshot())

    expect(screen.getByText("http://127.0.0.1:49374")).toBeInTheDocument()
    expect(screen.getByText("abcdef…3456 (hidden)")).toBeInTheDocument()
    expect(screen.getByLabelText("Browser conversations folder")).toHaveValue("")
    expect(screen.getByPlaceholderText("~/.opencode-sidebar")).toBeInTheDocument()
  })

  it("exibe a pasta das conversas configurada", async () => {
    await renderOptions(
      makeSnapshot({ config: makeConfig({ directory: "/home/teste/.opencode-sidebar" }) }),
    )
    expect(screen.getByLabelText("Browser conversations folder")).toHaveValue(
      "/home/teste/.opencode-sidebar",
    )
  })

  it("salva a preferência de exibição das ferramentas", async () => {
    const { user } = await renderOptions(makeSnapshot())

    const select = screen.getByLabelText("Tools in the chat")
    expect(select).toHaveValue("grouped")

    await user.selectOptions(select, "hidden")
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(sent("settings:update").patch.toolDisplay).toBe("hidden")
  })

  it("mostra alterações pendentes e permite descartá-las", async () => {
    const { user } = await renderOptions(makeSnapshot())
    const save = screen.getByRole("button", { name: "Save changes" })
    const discard = screen.getByRole("button", { name: "Discard" })
    const display = screen.getByLabelText("Tools in the chat")

    expect(save).toBeDisabled()
    await user.selectOptions(display, "hidden")
    expect(save).toBeEnabled()
    expect(screen.getByRole("status")).toHaveTextContent("You have unsaved changes")

    await user.click(discard)
    expect(display).toHaveValue("grouped")
    expect(save).toBeDisabled()
  })

  it("usa permitir ações automaticamente quando a config não traz o modo", async () => {
    await renderOptions(
      makeSnapshot({
        config: { ...makeConfig(), permissionMode: undefined } as unknown as OpencodeConfig,
      }),
    )

    expect(
      screen.getByRole("radio", { name: /Allow actions automatically/ }),
    ).toBeChecked()
    expect(screen.getByText(/Actions on the site will run without asking for confirmation/)).toBeInTheDocument()
  })

  it("não oferece controles de agente nas opções", async () => {
    await renderOptions(
      makeSnapshot({ agents: [makeAgent(), makeAgent({ id: "plan", name: "Plan" })] }),
    )

    expect(screen.queryByTitle("Agente padrão")).not.toBeInTheDocument()
    expect(
      screen.queryByRole("checkbox", { name: /opencode-sidebar.*novas sessões/ }),
    ).not.toBeInTheDocument()
  })

  it("salva a pasta das conversas informada", async () => {
    const { user } = await renderOptions(makeSnapshot())

    const input = screen.getByLabelText("Browser conversations folder")
    await user.clear(input)
    await user.type(input, "/tmp/conversas")
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(sent("settings:update").patch.directory).toBe("/tmp/conversas")
  })

  it("exibe o estado da API e do plugin", async () => {
    await renderOptions(
      makeSnapshot({
        connection: {
          ...CONNECTION_ONLINE,
          phase: "offline",
          failure: "unreachable",
          offlineSince: Date.now(),
        },
        relay: { connected: false, url: "ws://x", lastError: "conexão recusada" },
      }),
    )

    expect(screen.getByText(/API: offline — server did not respond/)).toBeInTheDocument()
    expect(screen.getByText(/conexão recusada/)).toBeInTheDocument()
  })

  it("exibe estado not configured do backend", async () => {
    await renderOptions(
      makeSnapshot({ connection: { ...CONNECTION_ONLINE, phase: "unconfigured" } }),
    )
    expect(screen.getByText(/API: not configured/)).toBeInTheDocument()
  })

  it("mostra o formulário de pairing quando não há config", async () => {
    await renderOptions(makeSnapshot({ config: null }))

    expect(screen.getByText("`opencode pair` link")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Connect" })).toBeDisabled()
    expect(screen.queryByText("Server")).not.toBeInTheDocument()
    expect(screen.queryByText("Default model")).not.toBeInTheDocument()
  })

  it("pareia e atualiza a tela", async () => {
    const user = userEvent.setup()
    const connected = makeSnapshot()
    mockSendMessage(makeSnapshot({ config: null }), { pair: { ok: true, snapshot: connected } })
    render(<App />)
    await screen.findByRole("heading", { name: "Connection" })

    const button = screen.getByRole("button", { name: "Connect" })
    expect(button).toBeDisabled()

    await user.type(screen.getByLabelText(/`opencode pair`/), "  http://127.0.0.1:1/auth/connect/abc  ")
    expect(button).toBeEnabled()

    await user.click(button)
    expect(sent("pair")).toEqual({ type: "pair", link: "http://127.0.0.1:1/auth/connect/abc" })
    expect(await screen.findByText("Connected.")).toBeInTheDocument()
    expect(screen.getByText("Server")).toBeInTheDocument()
  })

  it("mostra toast quando o pairing falha", async () => {
    const user = userEvent.setup()
    mockSendMessage(makeSnapshot({ config: null }), { pair: { ok: false, error: "link expirado" } })
    render(<App />)
    await screen.findByRole("heading", { name: "Connection" })

    await user.type(screen.getByLabelText(/`opencode pair`/), "http://x")
    await user.click(screen.getByRole("button", { name: "Connect" }))
    expect(await screen.findByText("link expirado")).toBeInTheDocument()
  })

  it("carrega as listas de permissões do storage", async () => {
    await chrome.storage.local.set({
      "permissions.allow": ["github.com", "example.com"],
      "permissions.deny": ["banco.com"],
    })
    await renderOptions(makeSnapshot())

    expect(screen.getByLabelText("Always allowed sites (one per line)")).toHaveValue("github.com\nexample.com")
    expect(screen.getByLabelText("Always blocked sites (one per line)")).toHaveValue("banco.com")
  })

  it("ignora listas inválidas no storage", async () => {
    await chrome.storage.local.set({ "permissions.allow": "não é lista" })
    await renderOptions(makeSnapshot())
    expect(screen.getByLabelText("Always allowed sites (one per line)")).toHaveValue("")
  })

  it("salva permissões, listas e preferências", async () => {
    const user = userEvent.setup()
    const snapshot = makeSnapshot()
    mockSendMessage(snapshot, {
      "settings:update": { ok: true, snapshot: { ...snapshot, config: makeConfig({ permissionMode: "allow" }) } },
    })
    render(<App />)
    await screen.findByRole("heading", { name: "Connection" })

    await user.click(screen.getByRole("radio", { name: /Allow actions automatically/ }))
    await user.selectOptions(screen.getByLabelText(/Time to answer/), "120")
    await user.selectOptions(screen.getByLabelText(/Element search/), "model")
    await user.click(screen.getByRole("checkbox", { name: /Play a sound/ }))
    await user.click(screen.getByRole("checkbox", { name: /Show a system notification/ }))

    fireEvent.change(screen.getByLabelText("Always allowed sites (one per line)"), {
      target: { value: "github.com\n\n  example.com  \n" },
    })
    fireEvent.change(screen.getByLabelText("Always blocked sites (one per line)"), {
      target: { value: "banco.com\n" },
    })

    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(chrome.storage.local.data.get("permissions.allow")).toEqual(["github.com", "example.com"])
    expect(chrome.storage.local.data.get("permissions.deny")).toEqual(["banco.com"])
    expect(sent("settings:update")).toEqual({
      type: "settings:update",
      patch: {
        permissionMode: "allow",
        findMode: "model",
        permissionTimeoutMs: 120000,
        soundEnabled: false,
        notifyEnabled: false,
        bringTabsToFront: false,
        toolDisplay: "grouped",
        followTabGroups: true,
        autoGroupNewSessions: false,
        directory: undefined,
      },
    })
    expect(await screen.findByText("Settings saved.")).toBeInTheDocument()
  })

  it("mostra toast quando salvar permissões falha", async () => {
    const user = userEvent.setup()
    mockSendMessage(makeSnapshot(), { "settings:update": { ok: false, error: "config inválida" } })
    render(<App />)
    await screen.findByRole("heading", { name: "Connection" })

    await chrome.storage.local.set({ "permissions.allow": ["old.example"] })
    fireEvent.change(screen.getByLabelText("Always allowed sites (one per line)"), {
      target: { value: "new.example" },
    })
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(await screen.findByText("config inválida")).toBeInTheDocument()
    expect(chrome.storage.local.data.get("permissions.allow")).toEqual(["old.example"])
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled()
  })

  it("mantém o estado pendente se falhar ao gravar as listas locais", async () => {
    const { user } = await renderOptions(makeSnapshot())
    vi.spyOn(chrome.storage.local, "set").mockRejectedValueOnce(new Error("storage cheio"))
    fireEvent.change(screen.getByLabelText("Always allowed sites (one per line)"), {
      target: { value: "example.com" },
    })

    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(await screen.findByRole("alert")).toHaveTextContent(/site lists were not.*storage cheio/)
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled()
    expect(screen.getByRole("status")).toHaveTextContent("You have unsaved changes")
  })

  it("usa os valores salvos da config nos campos", async () => {
    await renderOptions(
      makeSnapshot({
        config: makeConfig({
          permissionMode: "deny",
          permissionTimeoutMs: 300000,
          findMode: "model",
          soundEnabled: false,
          notifyEnabled: false,
        }),
      }),
    )

    expect(screen.getByRole("radio", { name: /Block actions/ })).toBeChecked()
    expect(screen.getByLabelText(/Time to answer/)).toHaveValue("300")
    expect(screen.getByLabelText(/Element search/)).toHaveValue("model")
    expect(screen.getByRole("checkbox", { name: /Play a sound/ })).not.toBeChecked()
    expect(screen.getByRole("checkbox", { name: /Show a system notification/ })).not.toBeChecked()
  })

  it("desconecta após confirmação", async () => {
    const user = userEvent.setup()
    vi.spyOn(window, "confirm").mockReturnValue(true)
    const snapshot = makeSnapshot()
    mockSendMessage(snapshot, { unpair: { ok: true, snapshot: { ...snapshot, config: null } } })
    render(<App />)
    await screen.findByRole("heading", { name: "Connection" })

    await user.click(screen.getByRole("button", { name: "Disconnect" }))
    expect(sent("unpair")).toEqual({ type: "unpair" })
    expect(await screen.findByText("Disconnected.")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Connect" })).toBeInTheDocument()
  })

  it("não desconecta quando a confirmação é cancelada", async () => {
    const user = userEvent.setup()
    vi.spyOn(window, "confirm").mockReturnValue(false)
    await renderOptions(makeSnapshot())

    await user.click(screen.getByRole("button", { name: "Disconnect" }))
    expect(sent("unpair")).toBeUndefined()
    expect(screen.getByText("Server")).toBeInTheDocument()
  })

  it("mostra toast quando a desconexão falha", async () => {
    const user = userEvent.setup()
    vi.spyOn(window, "confirm").mockReturnValue(true)
    await renderOptions(makeSnapshot(), { unpair: { ok: false, error: "sem conexão" } })

    await user.click(screen.getByRole("button", { name: "Disconnect" }))
    expect(await screen.findByText("sem conexão")).toBeInTheDocument()
  })

  it("reconecta o relay", async () => {
    const { user } = await renderOptions(makeSnapshot())
    await user.click(screen.getByRole("button", { name: "Reconnect plugin" }))
    expect(sent("relay:reconnect")).toEqual({ type: "relay:reconnect" })
  })

  it("reconecta a API do OpenCode", async () => {
    const { user } = await renderOptions(makeSnapshot())
    await user.click(screen.getByRole("button", { name: "Reconnect" }))
    expect(sent("connection:reconnect")).toEqual({ type: "connection:reconnect" })
  })

  it("abre o painel lateral na janela atual", async () => {
    const { user } = await renderOptions(makeSnapshot())
    chrome.windows.getCurrent.mockResolvedValue({ id: 7 })

    await user.click(screen.getByRole("button", { name: "Open panel" }))
    await waitFor(() => expect(chrome.sidePanel.open).toHaveBeenCalledWith({ windowId: 7 }))
    expect(chrome.tabs.create).not.toHaveBeenCalled()
  })

  it("abre o painel em uma aba quando o side panel falha", async () => {
    const { user } = await renderOptions(makeSnapshot())
    chrome.windows.getCurrent.mockRejectedValue(new Error("sem janela"))

    await user.click(screen.getByRole("button", { name: "Open panel" }))
    await waitFor(() =>
      expect(chrome.tabs.create).toHaveBeenCalledWith({ url: "chrome-extension://test-extension-id/sidepanel.html" }),
    )
  })

  it("abre o painel em uma aba quando não há id de janela", async () => {
    const { user } = await renderOptions(makeSnapshot())
    chrome.windows.getCurrent.mockResolvedValue({})

    await user.click(screen.getByRole("button", { name: "Open panel" }))
    await waitFor(() => expect(chrome.tabs.create).toHaveBeenCalledTimes(1))
    expect(chrome.sidePanel.open).not.toHaveBeenCalled()
  })

  it("lista as ferramentas do navegador", async () => {
    const { user } = await renderOptions(makeSnapshot())

    await user.click(screen.getByText("Browser tools"))

    expect(screen.getByText("browser_batch")).toBeInTheDocument()
    expect(screen.getByText("runs several actions in sequence")).toBeInTheDocument()
    expect(screen.getByText("tabs_context")).toBeInTheDocument()
    expect(screen.getByText("gif_creator")).toBeInTheDocument()
  })

  it("mostra a contagem de modelos e o seletor de modelo padrão", async () => {
    const { user } = await renderOptions(
      makeSnapshot({
        models: [makeModel(), makeModel({ id: "model-2", providerID: "provider-2", name: "Model Two" })],
      }),
    )

    expect(screen.getByText("2 model(s) available. Models without tool support can still chat, but do not control the browser.")).toBeInTheDocument()

    await user.selectOptions(screen.getByTitle("OpenCode model"), "provider-2/model-2")
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(sent("settings:update").patch.defaultModel).toEqual({ id: "model-2", providerID: "provider-2" })
  })

  it("não apaga o modelo padrão ao salvar sem mexer no seletor", async () => {
    const { user } = await renderOptions(
      makeSnapshot({
        config: makeConfig({
          defaultModel: { id: "model-2", providerID: "provider-2" },
        }),
        models: [makeModel()],
      }),
    )

    // O modelo salvo não está na lista; mesmo assim não pode ser descartado.
    expect(screen.getByTitle("OpenCode model")).toHaveValue("provider-2/model-2")

    await user.selectOptions(screen.getByLabelText(/Time to answer/), "120")
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(sent("settings:update").patch).not.toHaveProperty("defaultModel")
  })

  it("não apaga o modelo adotado no pairing ao salvar sem tocar no seletor", async () => {
    const user = userEvent.setup()
    const unpaired = makeSnapshot({
      config: null,
      models: [],
      connection: { ...CONNECTION_ONLINE, phase: "unconfigured" },
    })
    const paired = makeSnapshot({
      config: makeConfig({
        defaultModel: { id: "model-2", providerID: "provider-2" },
      }),
      models: [
        makeModel(),
        makeModel({ id: "model-2", providerID: "provider-2" }),
      ],
    })
    mockSendMessage(unpaired, { pair: { ok: true, snapshot: paired } })
    render(<App />)
    await screen.findByRole("heading", { name: "Connection" })

    await user.type(
      screen.getByLabelText(/`opencode pair`/),
      "http://127.0.0.1:49374/auth/connect/abc",
    )
    await user.click(screen.getByRole("button", { name: "Connect" }))
    await screen.findByText("Connected.")

    await user.selectOptions(screen.getByLabelText(/Time to answer/), "120")
    await user.click(screen.getByRole("button", { name: "Save changes" }))
    expect(sent("settings:update").patch).not.toHaveProperty("defaultModel")
  })

  it("não mostra o seletor de agente sem agentes", async () => {
    await renderOptions(makeSnapshot({ agents: [] }))
    expect(screen.queryByTitle("Agente padrão")).not.toBeInTheDocument()
  })

  it("mostra a seção de segurança", async () => {
    const { user } = await renderOptions(makeSnapshot())
    await user.click(screen.getByText("Security"))
    expect(screen.getByText("Security")).toBeInTheDocument()
    expect(screen.getByText(/ws:\/\/127\.0\.0\.1:8799/)).toBeInTheDocument()
  })
})

describe("options/App: grupo automático", () => {
  it("salva a preferência de criar grupo ao iniciar uma conversa", async () => {
    const { user } = await renderOptions(makeSnapshot())

    const toggle = screen.getByRole("checkbox", {
      name: /Create a tab group when starting a new conversation/,
    })
    expect(toggle).not.toBeChecked()

    await user.click(toggle)
    await user.click(screen.getByRole("button", { name: "Save changes" }))

    expect(sent("settings:update").patch.autoGroupNewSessions).toBe(true)
  })
})
