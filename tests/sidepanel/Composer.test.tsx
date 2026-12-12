import { useState } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, describe, expect, it, vi } from "vitest"
import { Composer } from "../../src/sidepanel/Composer"
import type { SessionStats } from "../../src/sidepanel/sessionStats"
import type { CommandInfo } from "../../src/shared/types"
import { ConversationDraft } from "../../src/shared/draft"
import { makeAgent, makeCommand, makeModel } from "../helpers/factories"

interface HarnessProps {
  controls?: Partial<Parameters<typeof Composer>[0]>
  initialValue?: string
  busy?: boolean
  disabled?: boolean
  blockedReason?: string | null
  relayConnected?: boolean
  stats?: SessionStats | null
  commands?: CommandInfo[]
  onSend?: () => void
  onStop?: () => void
  onChangeSpy?: (value: string) => void
}

function Harness({ initialValue = "", onChangeSpy, ...rest }: HarnessProps) {
  const [value, setValue] = useState(initialValue)
  return <Controlled {...rest} value={value} onChangeSpy={(next) => {
        setValue(next)
        onChangeSpy?.(next)
      }} />
}

function Controlled({ value, ...rest }: HarnessProps & { value: string }) {
  return (
    <Composer
      draft={new ConversationDraft(value)}
      busy={rest.busy ?? false}
      sending={false}
      disabled={rest.disabled}
      blockedReason={rest.blockedReason}
      relayConnected={rest.relayConnected ?? false}
      stats={rest.stats}
      commands={rest.commands ?? []}
      onChange={rest.onChangeSpy ?? (() => {})}
      onFiles={() => {}}
      onTextFile={() => true}
      onRemove={() => {}}
      onComment={() => {}}
      onSend={rest.onSend ?? (() => {})}
      onStop={rest.onStop ?? (() => {})}
      {...rest.controls}
    />
  )
}

describe("sidepanel/Composer", () => {
  it("mostra papéis visíveis no dock e muda agente e modelo", async () => {
    const user = userEvent.setup()
    const onAgentChange = vi.fn()
    const onModelChange = vi.fn()
    render(<Controlled value="" controls={{
      activeSessionID: "ses_test", activeAgent: "build",
      agents: [makeAgent({ id: "build", name: "Build" }), makeAgent({ id: "plan", name: "Plan" }), makeAgent({ id: "hidden", hidden: true }), makeAgent({ id: "sub", mode: "subagent" })],
      onAgentChange, models: [makeModel()], currentModel: null, onModelChange,
    }} />)
    const roles = screen.getByRole("button", { name: "OpenCode agent: Build" })
    expect(roles.closest(".composer-controls")).not.toBeNull()
    expect(screen.queryByRole("option", { name: "hidden" })).not.toBeInTheDocument()
    expect(screen.queryByRole("option", { name: "sub" })).not.toBeInTheDocument()
    expect(roles).toHaveTextContent("B")
    await user.click(roles)
    expect(screen.queryByRole("button", { name: "hidden" })).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "sub" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Plan" }))
    expect(onAgentChange).toHaveBeenCalledWith("plan")
    expect(screen.queryByRole("button", { name: "Plan" })).not.toBeInTheDocument()
    await user.click(screen.getByTitle("OpenCode model"))
    await user.click(screen.getByRole("button", { name: "Model One" }))
    expect(onModelChange).toHaveBeenCalledWith({ id: "model-1", providerID: "provider-1" })
  })

  it("keeps conversation controls available while streaming and preserves a missing agent", () => {
    render(<Controlled value="" busy controls={{ activeSessionID: "ses_test", activeAgent: "removed", agents: [makeAgent()], onAgentChange: vi.fn(), models: [makeModel()], onModelChange: vi.fn(), onAttachTab: vi.fn(), onDetachTab: vi.fn() }} />)
    expect(screen.getByTitle("removed")).toHaveTextContent("R")
    expect(screen.getByTitle("removed")).toBeEnabled()
    expect(screen.getByTitle("OpenCode model")).toBeEnabled()
    expect(screen.getByRole("button", { name: "Connect current tab" })).toBeEnabled()
  })

  it("changes agent, model and reasoning variant while streaming without stopping", async () => {
    const user = userEvent.setup()
    const onAgentChange = vi.fn()
    const onModelChange = vi.fn()
    const onStop = vi.fn()
    render(<Controlled value="Next question" busy onStop={onStop} controls={{
      activeSessionID: "ses_test", activeAgent: "build",
      agents: [makeAgent({ id: "build", name: "Build" }), makeAgent({ id: "plan", name: "Plan" })],
      onAgentChange, onModelChange,
      models: [makeModel({ variants: [{ id: "low" }, { id: "high" }] }), makeModel({ id: "model-2", name: "Model Two" })],
      currentModel: { id: "model-1", providerID: "provider-1", variant: "low" },
    }} />)
    await user.click(screen.getByRole("button", { name: "OpenCode agent: Build" }))
    await user.click(screen.getByRole("button", { name: "Plan" }))
    expect(onAgentChange).toHaveBeenCalledWith("plan")
    await user.click(screen.getByRole("button", { name: "Model One · low" }))
    await user.click(screen.getByRole("button", { name: "high" }))
    expect(onModelChange).toHaveBeenCalledWith({ id: "model-1", providerID: "provider-1", variant: "high" })
    await user.click(screen.getByRole("button", { name: "Model Two" }))
    expect(onModelChange).toHaveBeenCalledWith({ id: "model-2", providerID: "provider-1" })
    expect(screen.getByRole("textbox")).toHaveValue("Next question")
    expect(screen.getByRole("button", { name: "Stop" })).toBeEnabled()
    expect(onStop).not.toHaveBeenCalled()
  })

  it("connects and removes browser context while streaming", async () => {
    const user = userEvent.setup()
    const onAttachTab = vi.fn()
    const onDetachTab = vi.fn()
    const controls = { activeSessionID: "ses_test", onAttachTab, onDetachTab }
    const { rerender } = render(<Controlled value="" busy controls={controls} />)
    await user.click(screen.getByRole("button", { name: "Connect current tab" }))
    expect(onAttachTab).toHaveBeenCalledOnce()
    rerender(<Controlled value="" busy controls={{ ...controls, contextTabs: [{ id: 9, title: "Portal", url: "https://example.com", active: true }] }} />)
    await user.click(screen.getByRole("button", { name: "Show 1 connected tab" }))
    await user.click(screen.getByRole("button", { name: "Connect a new tab" }))
    expect(onAttachTab).toHaveBeenCalledTimes(2)
    await user.click(screen.getByRole("button", { name: "Show 1 connected tab" }))
    await user.click(screen.getByRole("button", { name: "Remove Portal from the context" }))
    expect(onDetachTab).toHaveBeenCalledWith(9)
  })

  it("conecta diretamente e desabilita o botão sem sessão", async () => {
    const user = userEvent.setup()
    const controls = { activeSessionID: "ses_test", onAttachTab: vi.fn(), onDetachTab: vi.fn() }
    const { rerender } = render(<Controlled value="" controls={controls} />)
    await user.click(screen.getByRole("button", { name: "Connect current tab" }))
    expect(controls.onAttachTab).toHaveBeenCalledOnce()
    rerender(<Controlled value="" controls={{ ...controls, activeSessionID: null }} />)
    expect(screen.getByRole("button", { name: "Connect current tab" })).toBeDisabled()
  })

  it("abre o popover, mostra apenas a origem, conecta outra e remove pelo ID", async () => {
    const user = userEvent.setup()
    const onAttachTab = vi.fn()
    const onDetachTab = vi.fn()
    render(<Controlled value="" controls={{ activeSessionID: "ses_test", contextTabs: [{ id: 9, title: "Portal", url: "https://example.com/path?secret=1", active: true }], onAttachTab, onDetachTab }} />)
    const trigger = screen.getByRole("button", { name: "Show 1 connected tab" })
    expect(trigger).not.toHaveClass("connected")
    expect(trigger).not.toHaveClass("is-connected")
    await user.click(trigger)
    expect(screen.getByText("Portal")).toBeInTheDocument()
    expect(screen.getByText("https://example.com")).toBeInTheDocument()
    expect(screen.queryByText(/secret=1/)).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Connect a new tab" }))
    expect(onAttachTab).toHaveBeenCalledOnce()
    expect(screen.queryByText("Portal")).not.toBeInTheDocument()
    await user.click(trigger)
    await user.keyboard("{Escape}")
    expect(screen.queryByText("Portal")).not.toBeInTheDocument()
    await user.click(trigger)
    await user.click(screen.getByRole("button", { name: "Remove Portal from the context" }))
    expect(onDetachTab).toHaveBeenCalledWith(9)
    expect(screen.queryByText("Portal")).not.toBeInTheDocument()
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("mostra a conexão apenas no botão de abas", () => {
    const controls = { activeSessionID: "ses_test", contextTabs: [{ id: 9, title: "Portal", url: "https://example.com", active: true }], onAttachTab: vi.fn(), onDetachTab: vi.fn() }
    const { rerender } = render(<Controlled value="" relayConnected controls={controls} />)
    expect(screen.getByRole("button", { name: "Show 1 connected tab" })).toHaveClass("is-connected")
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
    rerender(<Controlled value="" relayConnected={false} controls={controls} />)
    expect(screen.getByRole("button", { name: "Show 1 connected tab" })).not.toHaveClass("is-connected")
  })

  it("permite editar o rascunho offline mas bloqueia o envio", () => {
    const { container } = render(
      <Controlled
        value="oi"
        blockedReason="OpenCode offline — start the server to send"
      />,
    )

    const textarea = screen.getByRole("textbox")
    expect(textarea).toBeEnabled()
    expect(container.querySelector(".send-btn")).toBeDisabled()
    expect(screen.getByRole("button", { name: "OpenCode offline — start the server to send" })).toBeDisabled()
    expect(textarea).toHaveAttribute("placeholder", "Ask OpenCode something...")
  })

  it("ajusta a altura do textarea conforme o conteúdo (auto-resize)", () => {
    const scrollHeight = vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(200)
    const { rerender } = render(<Controlled value="linha" />)
    const textarea = screen.getByPlaceholderText("Ask OpenCode something...")
    expect(textarea.style.height).toBe("160px")

    scrollHeight.mockReturnValue(40)
    rerender(<Controlled value="duas linhas" />)
    expect(textarea.style.height).toBe("40px")

    rerender(<Controlled value="" />)
    expect(textarea.style.height).toBe("")
  })

  it("recalcula a altura no resize da janela para não ficar presa", () => {
    const scrollHeight = vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(40)
    render(<Controlled value="texto" />)
    const textarea = screen.getByPlaceholderText("Ask OpenCode something...")
    expect(textarea.style.height).toBe("40px")

    scrollHeight.mockReturnValue(200)
    fireEvent(window, new Event("resize"))
    expect(textarea.style.height).toBe("160px")

    scrollHeight.mockReturnValue(4)
    fireEvent(window, new Event("resize"))
    expect(textarea.style.height).toBe("22px")
  })

  it("Enter envia quando há texto", async () => {
    const onSend = vi.fn()
    const user = userEvent.setup()
    render(<Harness onSend={onSend} />)

    await user.type(screen.getByPlaceholderText("Ask OpenCode something..."), "olá{Enter}")
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  it("Enter não envia com texto vazio ou só espaços", async () => {
    const onSend = vi.fn()
    const user = userEvent.setup()
    render(<Harness onSend={onSend} />)

    const textarea = screen.getByPlaceholderText("Ask OpenCode something...")
    await user.type(textarea, "{Enter}")
    await user.type(textarea, "   {Enter}")
    expect(onSend).not.toHaveBeenCalled()
  })

  it("envia steer enquanto busy e mantém parar disponível", async () => {
    const onSend = vi.fn()
    const user = userEvent.setup()
    render(<Harness busy initialValue="olá" onSend={onSend} />)

    await user.type(screen.getByPlaceholderText("Add a follow-up…"), "{Enter}")
    expect(onSend).toHaveBeenCalledOnce()
    await user.click(screen.getByRole("button", { name: "Steer (Enter)" }))
    expect(onSend).toHaveBeenCalledTimes(2)
    expect(screen.getByRole("button", { name: /Stop/ })).toBeEnabled()
  })

  it("Shift+Enter quebra linha sem enviar", async () => {
    const onSend = vi.fn()
    const user = userEvent.setup()
    render(<Harness onSend={onSend} />)

    const textarea = screen.getByPlaceholderText("Ask OpenCode something...")
    await user.type(textarea, "linha{Shift>}{Enter}{/Shift}")
    expect(onSend).not.toHaveBeenCalled()
    expect(textarea).toHaveValue("linha\n")
  })

  it("botão de enviar desabilitado sem texto e habilitado com texto", async () => {
    const onSend = vi.fn()
    const user = userEvent.setup()
    render(<Harness onSend={onSend} />)

    const sendButton = screen.getByTitle("Send (Enter)")
    expect(sendButton).toBeDisabled()

    await user.type(screen.getByPlaceholderText("Ask OpenCode something..."), "oi")
    expect(sendButton).toBeEnabled()

    await user.click(sendButton)
    expect(onSend).toHaveBeenCalledTimes(1)
  })

  it("botão de enviar desabilitado quando disabled", () => {
    render(<Harness disabled initialValue="oi" />)
    expect(screen.getByTitle("Send (Enter)")).toBeDisabled()
  })

  it("mostra o botão Stop quando busy e chama onStop", async () => {
    const onStop = vi.fn()
    const user = userEvent.setup()
    render(<Harness busy onStop={onStop} />)

    expect(screen.queryByTitle("Send (Enter)")).not.toBeInTheDocument()
    const stop = screen.getByTitle("Stop")
    await user.click(stop)
    expect(onStop).toHaveBeenCalledTimes(1)
  })

  it("mostra o menu de comandos filtrado pelo prefixo", async () => {
    const onChangeSpy = vi.fn()
    const user = userEvent.setup()
    const commands = [
      makeCommand({ name: "review", description: "Revisa o diff" }),
      makeCommand({ name: "refactor", description: "Refatora" }),
      makeCommand({ name: "test", description: "Roda testes" }),
    ]
    render(<Harness commands={commands} onChangeSpy={onChangeSpy} />)

    await user.type(screen.getByPlaceholderText("Ask OpenCode something..."), "/re")
    const menu = document.querySelector(".command-menu")
    expect(menu).not.toBeNull()
    expect(menu?.querySelectorAll("button")).toHaveLength(2)
    expect(screen.queryByText("/test")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /\/refactor/ }))
    expect(onChangeSpy).toHaveBeenCalledWith("/refactor ")
  })

  it("limita o menu a seis comandos", async () => {
    const user = userEvent.setup()
    const commands = Array.from({ length: 8 }, (_, index) => makeCommand({ name: `cmd${index}` }))
    render(<Harness commands={commands} />)

    await user.type(screen.getByPlaceholderText("Ask OpenCode something..."), "/")
    expect(document.querySelectorAll(".command-menu button")).toHaveLength(6)
  })

  it("não mostra o menu quando não há correspondências", async () => {
    const user = userEvent.setup()
    render(<Harness commands={[makeCommand({ name: "review" })]} />)

    await user.type(screen.getByPlaceholderText("Ask OpenCode something..."), "/zzz")
    expect(document.querySelector(".command-menu")).toBeNull()
  })

  it("não mostra o menu fora do padrão de barra", async () => {
    const user = userEvent.setup()
    render(<Harness commands={[makeCommand({ name: "review" })]} />)

    await user.type(screen.getByPlaceholderText("Ask OpenCode something..."), "/review texto")
    expect(document.querySelector(".command-menu")).toBeNull()
  })

  it("mantém apenas o campo e a barra sem dicas permanentes", () => {
    const { container } = render(<Harness />)
    expect(screen.queryByText("Enter sends · Shift+Enter breaks the line")).not.toBeInTheDocument()
    expect(screen.queryByRole("status")).not.toBeInTheDocument()
    expect(container.querySelector(".composer-hint, .composer-meta")).toBeNull()
    expect(container.querySelector(".composer-toolbar")).toHaveStyle({ flexWrap: "nowrap" })
    expect(screen.getByRole("textbox", { name: "Message to the agent" })).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Send (Enter)" })).toBeDisabled()
  })

  it("mostra contexto e custo no popover do anel de uso", async () => {
    const user = userEvent.setup()
    render(
      <Controlled
        value=""
        stats={{
          contextUsed: 12_000,
          contextLimit: 200_000,
          percent: 6,
          cost: 0.03,
        }}
      />,
    )

    expect(screen.queryByText(/Context 12,000 \(6%\)/)).not.toBeInTheDocument()
    const usage = screen.getByRole("button", { name: /Context 12,000 \(6%\).*Session \$/ })
    expect(usage.querySelector("svg")).toHaveAttribute("width", "18")
    await user.click(usage)
    expect(screen.getByText("Context 12,000 (6%)")).toBeInTheDocument()
    expect(screen.getByText("Session $0.0300")).toBeInTheDocument()
  })

  it("mostra só os tokens quando o modelo não informa a janela", async () => {
    const user = userEvent.setup()
    render(<Controlled value="" stats={{ contextUsed: 1200 }} />)
    await user.click(screen.getByRole("button", { name: "Context 1,200 tokens" }))
    expect(screen.getByText("Context 1,200 tokens")).toBeInTheDocument()
  })

  it("mostra o bloqueio no placeholder apenas no rascunho vazio", () => {
    render(<Controlled value="" blockedReason="Offline" />)
    expect(screen.getByRole("textbox")).toHaveAttribute("placeholder", "Offline")
    expect(screen.getByRole("button", { name: "Offline" })).toHaveAttribute("title", "Offline")
    expect(screen.queryByText("Offline")).not.toBeInTheDocument()
  })

  it("unifica anexos no menu e fecha o editor com Escape", async () => {
    const user = userEvent.setup()
    const onTextFile = vi.fn().mockReturnValue(true)
    const { container } = render(<Controlled value="" controls={{ onTextFile }} />)
    expect(screen.queryByRole("button", { name: "Texto como arquivo" })).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Attach file" }))
    const textAction = container.ownerDocument.querySelector(".composer-add-menu button:last-child") as HTMLButtonElement
    await user.click(textAction)
    const form = container.querySelector(".draft-text-file")!
    fireEvent.keyDown(form, { key: "Escape" })
    expect(container.querySelector(".draft-text-file")).toBeNull()
    expect(screen.getByRole("textbox")).toHaveFocus()
  })
})
