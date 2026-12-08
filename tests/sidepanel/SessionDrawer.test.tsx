import { fireEvent, render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { SessionDrawer } from "../../src/sidepanel/SessionDrawer"
import type { SessionDrawerProps } from "../../src/sidepanel/SessionDrawer"
import { makeSession } from "../helpers/factories"

function setup(overrides: Partial<SessionDrawerProps> = {}) {
  const props: SessionDrawerProps = {
    open: true,
    pinned: false,
    sessions: [makeSession()],
    activeID: "ses_test",
    busy: false,
    onHoverOpen: vi.fn(),
    onHoverClose: vi.fn(),
    onClose: vi.fn(),
    onSelect: vi.fn(),
    onNew: vi.fn(),
    onDelete: vi.fn(),
    ...overrides,
  }
  return { ...render(<SessionDrawer {...props} />), props }
}

describe("sidepanel/SessionDrawer", () => {
  it("recolhe projetos por padrão e alterna sessões recentes por atualização", async () => {
    const user = userEvent.setup()
    setup({ sessions: [makeSession({ title: "Antiga", time: { created: 1, updated: 1 } }), makeSession({ id: "new", title: "Recente", time: { created: 1, updated: 20 } })] })
    expect(screen.queryByRole("button", { name: "Antiga" })).not.toBeInTheDocument()
    const group = document.querySelector(".drawer-group-label")!
    expect(group).toHaveAttribute("aria-expanded", "false")
    await user.click(group)
    expect(screen.getByRole("button", { name: "Antiga" })).toBeVisible()
    await user.click(group)
    await user.click(screen.getByRole("button", { name: "Recent sessions" }))
    expect(document.querySelectorAll(".drawer-item-title")[0]).toHaveTextContent("Recente")
    await user.click(screen.getByRole("button", { name: "Recent sessions" }))
    expect(screen.queryByRole("button", { name: "Antiga" })).not.toBeInTheDocument()
  })
  it("oculta o painel recolhido e oferece o gatilho de hover", () => {
    const { container, props } = setup({ open: false })
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument()
    expect(container.querySelector("aside")).toHaveAttribute("inert")
    fireEvent.mouseEnter(container.querySelector(".drawer-edge-trigger")!)
    expect(props.onHoverOpen).toHaveBeenCalledOnce()
  })

  it("encaminha hover, backdrop e Escape somente quando aberto", () => {
    const { container, props, rerender } = setup()
    const drawer = screen.getByRole("complementary")
    fireEvent.mouseEnter(drawer)
    fireEvent.mouseLeave(drawer)
    expect(props.onHoverOpen).toHaveBeenCalledOnce()
    expect(props.onHoverClose).toHaveBeenCalledOnce()
    fireEvent.click(container.querySelector(".drawer-backdrop")!)
    fireEvent.keyDown(window, { key: "Escape" })
    expect(props.onClose).toHaveBeenCalledTimes(2)
    rerender(<SessionDrawer {...props} open={false} />)
    fireEvent.keyDown(window, { key: "Escape" })
    expect(props.onClose).toHaveBeenCalledTimes(2)
  })

  it("marca a sessão ativa, seleciona e fecha", async () => {
    const user = userEvent.setup()
    const { props } = setup()
    await user.click(document.querySelector(".drawer-group-label")!)
    const item = screen.getByRole("button", { name: "Sessão de teste" })
    expect(item).toHaveAttribute("aria-current", "true")
    expect(item.closest("li")).toHaveClass("active")
    await user.click(item)
    expect(props.onSelect).toHaveBeenCalledWith("ses_test")
    expect(props.onClose).toHaveBeenCalledOnce()
  })

  it("cria, fecha pelo botão e exclui pelo ID", async () => {
    const user = userEvent.setup()
    const { props } = setup()
    await user.click(document.querySelector(".drawer-group-label")!)
    await user.click(screen.getByRole("button", { name: "New conversation" }))
    await user.click(screen.getByRole("button", { name: "Delete session" }))
    await user.click(screen.getByRole("button", { name: "Close conversations panel" }))
    expect(props.onNew).toHaveBeenCalledOnce()
    expect(props.onDelete).toHaveBeenCalledWith("ses_test")
    expect(props.onClose).toHaveBeenCalledOnce()
  })

  it("bloqueia criar durante criação e excluir só a sessão ativa ocupada", () => {
    setup({ busy: true, creating: true, sessions: [makeSession(), makeSession({ id: "other", title: "Outra" })] })
    fireEvent.click(document.querySelector(".drawer-group-label")!)
    expect(screen.getByRole("button", { name: "New conversation" })).toBeDisabled()
    expect(screen.getByRole("button", { name: "New conversation" })).toHaveAttribute("aria-busy", "true")
    const buttons = screen.getAllByRole("button", { name: "Delete session" })
    expect(buttons[0]).toBeDisabled()
    expect(buttons[1]).toBeEnabled()
  })

  it("agrupa por projeto e busca pelo nome, projeto e diretório", async () => {
    const user = userEvent.setup()
    const { props } = setup({
      sessions: [makeSession({ title: "Original", projectID: "alpha", location: { directory: "/alpha" } }), makeSession({ id: "other", title: "Outra", projectID: "beta", location: { directory: "/sandbox/beta" } })],
      projects: [
        { id: "alpha", name: "Alpha", canonical: "/alpha", sandboxes: [], time: { created: 1, updated: 1 } },
        { id: "beta", name: "Beta", canonical: "/beta", sandboxes: ["/sandbox/beta"], time: { created: 1, updated: 1 } },
      ],
    })
    expect(document.querySelectorAll(".drawer-group")).toHaveLength(2)
    const search = screen.getByRole("searchbox")
    for (const query of ["Outra", "Beta", "/sandbox"]) {
      await user.type(search, query)
      expect(screen.getByRole("button", { name: "Outra" })).toBeInTheDocument()
      expect(screen.queryByRole("button", { name: "Original" })).not.toBeInTheDocument()
      await user.clear(search)
    }
    await user.click(screen.getByRole("button", { name: "Filter by project" }))
    await user.selectOptions(screen.getByRole("combobox"), "project:alpha")
    expect(screen.getByRole("button", { name: "Original" })).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Outra" })).not.toBeInTheDocument()
    expect(props.onSelect).not.toHaveBeenCalled()
  })

  it("preserva a opção de projeto removido", async () => {
    const user = userEvent.setup()
    const { props, rerender } = setup({ sessions: [makeSession({ projectID: "alpha", location: { directory: "/alpha" } }), makeSession({ id: "beta", projectID: "beta", location: { directory: "/beta" } })] })
    await user.click(screen.getByRole("button", { name: "Filter by project" }))
    await user.selectOptions(screen.getByRole("combobox"), "project:alpha")
    rerender(<SessionDrawer {...props} sessions={[]} />)
    await user.click(screen.getByRole("button", { name: "Filter by project" }))
    expect(screen.getByRole("combobox")).toHaveValue("project:alpha")
    expect(screen.getByRole("option", { name: "Current project" })).toBeInTheDocument()
  })

  it("mostra estados vazio e sem resultados e título de fallback", async () => {
    const user = userEvent.setup()
    const { props, rerender } = setup({ sessions: [] })
    expect(screen.getByText("No sessions")).toBeInTheDocument()
    rerender(<SessionDrawer {...props} sessions={[makeSession({ id: "ses_abcdef123456", title: " " })]} />)
    await user.click(document.querySelector(".drawer-group-label")!)
    expect(screen.getByRole("button", { name: "Session 123456" })).toBeInTheDocument()
    await user.type(screen.getByRole("searchbox"), "inexistente")
    expect(document.querySelector(".drawer-empty")).toHaveTextContent(/No sessions/)
    await user.click(screen.getByRole("button", { name: "Cancel" }))
    expect(screen.getByRole("searchbox")).toHaveValue("")
  })

  it("mostra pontos de execução e resposta não lida com prioridade para execução", () => {
    setup({ sessions: [makeSession(), makeSession({ id: "other", title: "Outra" })], meta: [
      { sessionID: "ses_test", busy: true, unread: true },
      { sessionID: "other", busy: false, unread: true },
    ] })
    fireEvent.click(document.querySelector(".drawer-group-label")!)
    expect(within(screen.getByRole("button", { name: /Sessão de teste/ })).getByTitle(/running/)).toHaveClass("is-busy")
    expect(within(screen.getByRole("button", { name: /Outra/ })).getByTitle(/new reply/)).toHaveClass("is-unread")
  })
})
