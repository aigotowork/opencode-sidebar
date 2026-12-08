import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { SessionDialog } from "../../src/sidepanel/SessionDialog"
import { request } from "../../src/sidepanel/api"

vi.mock("../../src/sidepanel/api", () => ({ request: vi.fn() }))

describe("sidepanel/SessionDialog", () => {
  it("usa rótulos curtos, preserva caminhos e cria na pasta selecionada", async () => {
    vi.mocked(request).mockResolvedValue({ ok: true, agents: [] })
    const onCreate = vi.fn()
    render(<SessionDialog configuredDirectory="/very/long/browser" projects={[
      { id: "alpha", name: "Alpha", canonical: "/very/long/alpha", sandboxes: ["/worktrees/feature"], time: { created: 1, updated: 1 } },
    ]} projectsLoading={false} projectsError={null} creating={false} obscured={false} error={null} onClose={vi.fn()} onCreate={onCreate} />)
    expect(screen.getByRole("option", { name: "Alpha" })).toHaveAttribute("title", "/very/long/alpha")
    expect(screen.getByRole("option", { name: "feature" })).toHaveValue("/worktrees/feature")
    await waitFor(() => expect(screen.getAllByRole("combobox")[1]).toBeEnabled())
    fireEvent.submit(screen.getByRole("dialog").querySelector("form")!)
    expect(onCreate).toHaveBeenCalledWith({ location: { directory: "/very/long/browser" }, agent: null })
  })

  it("mantém carregamento junto dos rótulos e errors visíveis", () => {
    vi.mocked(request).mockReturnValue(new Promise(() => {}))
    render(<SessionDialog projects={[]} projectsLoading projectsError="Falha ao carregar" creating={false} obscured={false} error={null} onClose={vi.fn()} onCreate={vi.fn()} />)
    expect(screen.getByRole("dialog").querySelectorAll(".session-field-label-row [role=status]")).toHaveLength(2)
    expect(screen.getByText("Falha ao carregar")).toBeInTheDocument()
    expect(screen.getAllByRole("combobox")[1]).toBeDisabled()
  })
})
