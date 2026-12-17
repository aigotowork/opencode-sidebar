import { fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { Chat } from "../../src/sidepanel/Chat"
import type { ChatMessage } from "../../src/shared/types"
import { makeForm, makeMessage } from "../helpers/factories"

function userMessage(text: string): ChatMessage {
  return { kind: "user", id: `user-${text}`, text, time: 1 }
}

describe("sidepanel/Chat", () => {
  it("preserva leitura ao atualizar e permite voltar ao fim", () => {
    const props = { busy: true, onSuggestion: vi.fn() }
    const { container, rerender } = render(<Chat {...props} messages={[userMessage("histórico")]} />)
    const viewport = container.querySelector(".chat") as HTMLDivElement
    Object.defineProperties(viewport, {
      scrollHeight: { configurable: true, value: 1600 },
      clientHeight: { configurable: true, value: 400 },
    })
    viewport.scrollTop = 200
    fireEvent.scroll(viewport)
    rerender(<Chat {...props} messages={[userMessage("histórico"), makeMessage({ text: "novo texto" })]} />)
    expect(viewport.scrollTop).toBe(200)
    fireEvent.click(screen.getByRole("button", { name: "Back to latest" }))
    expect(viewport.scrollTop).toBe(1600)
    expect(screen.queryByRole("button", { name: "Back to latest" })).not.toBeInTheDocument()
    rerender(<Chat {...props} messages={[userMessage("histórico"), makeMessage({ text: "continua" })]} />)
    expect(viewport.scrollTop).toBe(1600)
  })
  it("mostra apenas um logo discreto no estado vazio", () => {
    const { container } = render(<Chat messages={[]} busy={false} onSuggestion={vi.fn()} />)

    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
    expect(screen.queryByRole("button")).not.toBeInTheDocument()
    expect(container.querySelector(".chat-empty-logo svg")).toHaveAttribute("width", "28")
    expect(container.querySelector(".chat-empty-logo")).toHaveStyle({ opacity: "0.35" })
  })

  it("mostra 'thinking' no estado vazio enquanto busy", () => {
    render(<Chat messages={[]} busy onSuggestion={vi.fn()} />)
    expect(screen.getByText(/waiting for OpenCode/)).toBeInTheDocument()
  })

  it("renderiza mensagens do usuário", () => {
    render(<Chat messages={[userMessage("faça isso")]} busy={false} onSuggestion={vi.fn()} />)

    const message = screen.getByText("faça isso")
    expect(message).toHaveClass("msg-user")
    expect(screen.queryByRole("heading")).not.toBeInTheDocument()
  })

  it("renderiza assistente com markdown, raciocínio e tools", () => {
    const { container } = render(
      <Chat
        messages={[
          makeMessage({
            id: "a1",
            text: "resposta **forte**",
            reasoning: "considerei as opções",
            tools: [{ id: "t1", name: "navigate", status: "ok", input: { url: "https://example.com" }, output: "ok" }],
          }),
        ]}
        busy={false}
        onSuggestion={vi.fn()}
        toolDisplay="rows"
      />,
    )

    expect(screen.queryByText("OpenCode")).not.toBeInTheDocument()
    expect(container.querySelector("strong")).toHaveTextContent("forte")

    const details = screen.getByText("Reasoning").closest("details")
    expect(details).not.toBeNull()
    expect(details).toHaveTextContent("considerei as opções")
    expect(details).not.toHaveAttribute("open")

    expect(screen.getByText("Navigate")).toBeInTheDocument()
    expect(screen.getByText("https://example.com")).toBeInTheDocument()
  })

  it("não renderiza raciocínio quando vazio", () => {
    render(<Chat messages={[makeMessage({ reasoning: "" })]} busy={false} onSuggestion={vi.fn()} />)
    expect(screen.queryByText("Reasoning")).not.toBeInTheDocument()
  })

  it("não renderiza um passo do assistente sem conteúdo", () => {
    const { container } = render(
      <Chat
        messages={[makeMessage({ text: "", reasoning: "", tools: [] })]}
        busy={false}
        onSuggestion={vi.fn()}
      />,
    )
    expect(container.querySelectorAll(".msg-assistant")).toHaveLength(0)
  })

  it("não deixa bolha vazia para passo só com tool concluída no modo agrupado", () => {
    const { container } = render(
      <Chat
        messages={[
          makeMessage({
            id: "a1",
            text: "",
            tools: [{ id: "t1", name: "navigate", status: "ok", input: { url: "https://example.com" }, output: "ok" }],
          }),
          makeMessage({ id: "a2", text: "final" }),
        ]}
        busy={false}
        onSuggestion={vi.fn()}
      />,
    )

    expect(container.querySelectorAll(".msg-assistant")).toHaveLength(1)
    expect(screen.getByText("final")).toBeInTheDocument()
    expect(screen.getByText("Navigate")).toBeInTheDocument()
    expect(screen.queryByText("OpenCode")).not.toBeInTheDocument()
  })

  it("mostra error do assistente", () => {
    const { container } = render(
      <Chat messages={[makeMessage({ error: "falha na chamada" })]} busy={false} onSuggestion={vi.fn()} />,
    )
    expect(screen.getByText("falha na chamada")).toBeInTheDocument()
    expect(container.querySelector(".error-banner")).toHaveTextContent("falha na chamada")
  })

  it("agrupa as tools do run em uma linha e abre o modal", async () => {
    const user = userEvent.setup()
    const message = makeMessage({
      tools: [
        { id: "t1", name: "navigate", status: "ok", input: { url: "https://x.com" }, output: "ok", startedAt: 1_000, finishedAt: 1_400 },
        { id: "t2", name: "computer", status: "error", input: { action: "click" }, output: "Ref inexistente.", startedAt: 1_500, finishedAt: 3_000 },
      ],
    })
    render(<Chat messages={[message]} busy={false} onSuggestion={vi.fn()} />)

    expect(screen.getByText("2 tools")).toBeInTheDocument()
    expect(screen.getByText("1 error")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /2 tools/ })).toHaveClass("tool-run-trigger")
    expect(screen.queryByText("view")).not.toBeInTheDocument()
    expect(screen.queryByText("Navigate")).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /2 tools/ }))
    const dialog = screen.getByRole("dialog")
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText("Navigate")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /Navigate/ }))
    expect(screen.getByText("Parameters")).toBeInTheDocument()

    await user.keyboard("{Escape}")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("respeita os modos de linhas e cards completos", () => {
    const message = makeMessage({
      tools: [
        { id: "t1", name: "navigate", status: "ok", input: { url: "https://x.com" }, output: "ok" },
      ],
    })
    const { rerender } = render(
      <Chat messages={[message]} busy={false} onSuggestion={vi.fn()} toolDisplay="rows" />,
    )
    expect(screen.getByText("Navigate")).toBeInTheDocument()
    expect(screen.queryByText("2 tools")).not.toBeInTheDocument()

    rerender(
      <Chat messages={[message]} busy={false} onSuggestion={vi.fn()} toolDisplay="full" />,
    )
    expect(screen.getByText("Parameters")).toBeInTheDocument()
    expect(screen.getByText("Result")).toBeInTheDocument()
  })

  it("esconde tools e raciocínio e mostra só o indicador de trabalho", () => {
    const message = makeMessage({
      reasoning: "pensei nas opções",
      text: "resposta",
      tools: [
        {
          id: "t1",
          name: "navigate",
          status: "ok",
          input: { url: "https://x.com" },
          output: "ok",
        },
      ],
    })
    const { rerender } = render(
      <Chat messages={[message]} busy={false} onSuggestion={vi.fn()} toolDisplay="hidden" />,
    )
    expect(screen.queryByText("Reasoning")).not.toBeInTheDocument()
    expect(screen.queryByText("Navigate")).not.toBeInTheDocument()
    expect(screen.queryByText(/working/)).not.toBeInTheDocument()

    rerender(
      <Chat messages={[message]} busy onSuggestion={vi.fn()} toolDisplay="hidden" />,
    )
    expect(screen.getAllByText(/working/)).toHaveLength(1)
  })

  it("mantém perguntas do agente visíveis no modo oculto", () => {
    const message = makeMessage({
      tools: [
        {
          id: "t1",
          name: "question",
          status: "running",
          input: {
            questions: [{ question: "Apagar tudo?", options: [{ label: "Yes" }] }],
          },
        },
      ],
    })
    render(
      <Chat messages={[message]} busy={false} onSuggestion={vi.fn()} toolDisplay="hidden" />,
    )

    expect(screen.getByText("Question")).toBeInTheDocument()
    expect(screen.getByText("Apagar tudo?")).toBeInTheDocument()
  })

  it("mostra a tool atual no indicador do modo oculto", () => {
    const message = makeMessage({
      text: "resposta",
      tools: [{ id: "t1", name: "browser_read_page", status: "running" }],
    })
    render(
      <Chat messages={[message]} busy onSuggestion={vi.fn()} toolDisplay="hidden" />,
    )

    expect(
      screen.getByText(/working: reading the page/),
    ).toBeInTheDocument()
  })

  it("agrupa o run em um único bloco no modo oculto", () => {
    const messages = [
      { kind: "user" as const, id: "u1", text: "faça", time: 1 },
      makeMessage({ id: "a1", text: "primeiro", tools: [] }),
      makeMessage({
        id: "a2",
        text: "",
        tools: [{ id: "t1", name: "navigate", status: "ok", input: { url: "https://x" } }],
      }),
      makeMessage({ id: "a3", text: "final", tools: [] }),
    ]
    render(
      <Chat messages={messages} busy={false} onSuggestion={vi.fn()} toolDisplay="hidden" />,
    )

    expect(screen.queryByText("OpenCode")).not.toBeInTheDocument()
    expect(screen.getByText("primeiro")).toBeInTheDocument()
    expect(screen.getByText("final")).toBeInTheDocument()
    expect(screen.queryByText("Navigate")).not.toBeInTheDocument()
  })

  it("mostra os pontos de streaming quando o assistente está transmitindo", () => {
    const { container } = render(
      <Chat messages={[makeMessage({ streaming: true, text: "parcial" })]} busy onSuggestion={vi.fn()} />,
    )
    const message = container.querySelector(".msg-assistant")
    expect(message?.querySelector(".thinking")).not.toBeNull()
    expect(screen.queryByText(/waiting for OpenCode/)).not.toBeInTheDocument()
  })

  it("mostra 'working' quando o assistente transmite sem texto nem tools", () => {
    const { container } = render(
      <Chat messages={[makeMessage({ streaming: true, text: "", tools: [] })]} busy onSuggestion={vi.fn()} />,
    )
    expect(screen.getByText(/working/)).toBeInTheDocument()
    expect(container.querySelectorAll(".thinking")).toHaveLength(1)
  })

  it("mostra 'waiting for OpenCode' quando busy sem streaming", () => {
    render(<Chat messages={[userMessage("oi")]} busy onSuggestion={vi.fn()} />)
    expect(screen.getByText(/waiting for OpenCode/)).toBeInTheDocument()
  })

  it("mantém só um indicador mesmo com múltiplos passos em streaming", () => {
    const { container } = render(
      <Chat
        messages={[
          makeMessage({ id: "a1", streaming: true, text: "" }),
          makeMessage({ id: "a2", streaming: true, text: "" }),
        ]}
        busy
        onSuggestion={vi.fn()}
      />,
    )
    expect(container.querySelectorAll(".thinking")).toHaveLength(1)
  })

  it("não mostra 'waiting' quando já existe assistente em streaming", () => {
    render(
      <Chat
        messages={[makeMessage({ streaming: true, text: "ok" })]}
        busy
        onSuggestion={vi.fn()}
      />,
    )
    expect(screen.queryByText(/waiting for OpenCode/)).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: /Copy reply/ })).not.toBeInTheDocument()
  })

  it("copies completed assistant reply text to clipboard", async () => {
    const writeText = vi.fn(async () => undefined)
    const user = userEvent.setup()
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    })
    render(
      <Chat
        messages={[makeMessage({ id: "a_copy", streaming: false, text: "Final markdown reply" })]}
        busy={false}
        onSuggestion={vi.fn()}
      />,
    )
    await user.click(screen.getByRole("button", { name: "Copy reply" }))
    expect(writeText).toHaveBeenCalledWith("Final markdown reply")
    expect(screen.getByRole("button", { name: "Copied" })).toBeInTheDocument()
  })


  it("renderiza um form sem tool question visível (elicitation) e responde", async () => {
    const form = makeForm({ metadata: undefined })
    const onFormSubmit = vi.fn()
    const user = userEvent.setup()
    render(
      <Chat
        messages={[userMessage("oi")]}
        busy={false}
        onSuggestion={vi.fn()}
        forms={[form]}
        onFormSubmit={onFormSubmit}
      />,
    )

    expect(screen.getByText("Escopo da limpeza")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /Yes/ }))
    await user.click(screen.getByRole("button", { name: /Answer/ }))
    expect(onFormSubmit).toHaveBeenCalledWith(form, { q0: "Yes" })
  })

  it("mostra o form órfão mesmo sem mensagens", () => {
    render(
      <Chat messages={[]} busy={false} onSuggestion={vi.fn()} forms={[makeForm({ metadata: undefined })]} />,
    )
    expect(screen.queryByRole("heading", { name: "Your browser, with OpenCode models" })).not.toBeInTheDocument()
    expect(screen.getByText("Escopo da limpeza")).toBeInTheDocument()
  })

  it("não duplica um form que já tem card de question", () => {
    const form = makeForm()
    render(
      <Chat
        messages={[
          makeMessage({
            tools: [{ id: "t1", name: "question", status: "running", input: { questions: [] } }],
          }),
        ]}
        busy={false}
        onSuggestion={vi.fn()}
        forms={[form]}
        onFormSubmit={vi.fn()}
      />,
    )
    expect(screen.getAllByText("Escopo da limpeza")).toHaveLength(1)
  })

  it("agrupa múltiplos blocos de raciocínio do mesmo run em uma linha e abre o modal", async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    })
    const messages: ChatMessage[] = [
      userMessage("investigue"),
      makeMessage({
        id: "a1",
        text: "",
        reasoning: "primeiro raciocínio",
        tools: [{ id: "t1", name: "navigate", status: "ok" }],
      }),
      makeMessage({
        id: "a2",
        text: "",
        reasoning: "segundo raciocínio",
        tools: [{ id: "t2", name: "read_page", status: "ok" }],
      }),
      makeMessage({
        id: "a3",
        text: "resposta concluída",
        reasoning: "terceiro raciocínio",
      }),
    ]
    const { container } = render(<Chat messages={messages} busy={false} onSuggestion={vi.fn()} />)

    expect(container.querySelectorAll("details.reasoning")).toHaveLength(0)
    expect(container.querySelectorAll(".msg-assistant")).toHaveLength(1)

    const trigger = screen.getByRole("button", { name: /Reasoning · 3 steps/ })
    expect(trigger).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /2 tools/ })).toBeInTheDocument()

    await user.click(trigger)
    const dialog = screen.getByRole("dialog", { name: "Reasoning in this run" })
    expect(dialog).toBeInTheDocument()
    expect(screen.getByText("Step 1")).toBeInTheDocument()
    expect(screen.getByText("primeiro raciocínio")).toBeInTheDocument()
    expect(screen.getByText("Step 2")).toBeInTheDocument()
    expect(screen.getByText("segundo raciocínio")).toBeInTheDocument()
    expect(screen.getByText("Step 3")).toBeInTheDocument()
    expect(screen.getByText("terceiro raciocínio")).toBeInTheDocument()

    const copyButtons = screen.getAllByRole("button", { name: "Copy source" })
    await user.click(copyButtons[0])
    expect(writeText).toHaveBeenCalledWith("primeiro raciocínio")

    await user.keyboard("{Escape}")
    expect(screen.queryByRole("dialog", { name: "Reasoning in this run" })).not.toBeInTheDocument()
  })

  it("mantém raciocínio individual no modo rows", () => {
    const { container } = render(
      <Chat
        messages={[
          makeMessage({ id: "a1", reasoning: "passo 1", text: "" }),
          makeMessage({ id: "a2", reasoning: "passo 2", text: "fim" }),
        ]}
        busy={false}
        onSuggestion={vi.fn()}
        toolDisplay="rows"
      />,
    )
    expect(container.querySelectorAll("details.reasoning")).toHaveLength(2)
  })
})
