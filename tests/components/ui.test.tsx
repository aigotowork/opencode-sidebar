import { createRef, StrictMode } from "react"
import { fireEvent, render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"
import { Badge, Button, Dialog, Field, IconButton, Input, Notice, Popover, Select } from "../../src/components/ui"

describe("components/ui/Button", () => {
  it("usa os padrões e encaminha referência e atributos nativos", () => {
    const ref = createRef<HTMLButtonElement>()
    render(<Button ref={ref} className="extra" name="action">Save</Button>)
    const button = screen.getByRole("button", { name: "Save" })
    expect(button).toHaveAttribute("type", "button")
    expect(button).toHaveAttribute("name", "action")
    expect(button.className).toBe("btn extra")
    expect(ref.current).toBe(button)
  })

  it.each(["default", "primary", "danger", "ghost"] as const)("compõe a variante %s", (variant) => {
    render(<Button variant={variant}>Ação</Button>)
    expect(screen.getByRole("button").className).toBe(variant === "default" ? "btn" : `btn ${variant}`)
  })

  it.each(["md", "sm"] as const)("compõe o tamanho %s", (size) => {
    render(<Button size={size}>Ação</Button>)
    expect(screen.getByRole("button").className).toBe(size === "sm" ? "btn small" : "btn")
  })

  it("preserva submit, disabled e bloqueia cliques quando desabilitado", () => {
    const onClick = vi.fn()
    render(<Button type="submit" disabled onClick={onClick}>Send</Button>)
    const button = screen.getByRole("button")
    expect(button).toHaveAttribute("type", "submit")
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })
})

describe("components/ui/IconButton", () => {
  it("encaminha referência, atributos e cliques com estado ativo", () => {
    const ref = createRef<HTMLButtonElement>()
    const onClick = vi.fn()
    const { rerender } = render(<IconButton ref={ref} active className="extra" aria-label="Abrir" onClick={onClick} />)
    const button = screen.getByRole("button", { name: "Abrir" })
    expect(button).toHaveAttribute("type", "button")
    expect(button.className).toBe("icon-btn active extra")
    expect(ref.current).toBe(button)
    fireEvent.click(button)
    expect(onClick).toHaveBeenCalledOnce()
    rerender(<IconButton type="submit" aria-label="Abrir" />)
    expect(button.className).toBe("icon-btn")
    expect(button).toHaveAttribute("type", "submit")
  })
})

describe("components/ui/Select e Input", () => {
  it("encaminha valor, alterações e referência do select de largura total", () => {
    const ref = createRef<HTMLSelectElement>()
    const onChange = vi.fn()
    const { rerender } = render(
      <Select ref={ref} fullWidth className="extra" value="a" onChange={onChange} aria-label="Project">
        <option value="a">A</option><option value="b">B</option>
      </Select>,
    )
    const select = screen.getByRole("combobox", { name: "Project" })
    expect(select.className).toBe("select ui-select full-width extra")
    expect(select).toHaveValue("a")
    expect(ref.current).toBe(select)
    fireEvent.change(select, { target: { value: "b" } })
    expect(onChange).toHaveBeenCalledOnce()
    expect(onChange.mock.calls[0][0].target).toBe(select)
    rerender(<Select aria-label="Project" disabled><option>A</option></Select>)
    expect(select.className).toBe("select")
    expect(select).toBeDisabled()
  })

  it("encaminha valor, alterações e referência do input pequeno", () => {
    const ref = createRef<HTMLInputElement>()
    const onChange = vi.fn()
    const { rerender } = render(<Input ref={ref} size="sm" className="extra" value="Inicial" onChange={onChange} aria-label="Nome" />)
    const input = screen.getByRole("textbox", { name: "Nome" })
    expect(input.className).toBe("input ui-input small extra")
    expect(input).toHaveValue("Inicial")
    expect(input).not.toHaveAttribute("size")
    expect(ref.current).toBe(input)
    fireEvent.change(input, { target: { value: "Novo" } })
    expect(onChange).toHaveBeenCalledOnce()
    expect(onChange.mock.calls[0][0].target).toBe(input)
    rerender(<Input size="md" aria-label="Nome" disabled />)
    expect(input.className).toBe("input")
    expect(input).toBeDisabled()
  })

  it("usa tamanho médio por padrão", () => {
    render(<Input aria-label="Nome" />)
    expect(screen.getByRole("textbox").className).toBe("input")
  })
})

describe("components/ui/Field", () => {
  it("associa rótulo, controle, dica e error", () => {
    const { container } = render(
      <Field label="Nome" htmlFor="nome" hint="Nome completo" error="Obrigatório" className="extra">
        <Input id="nome" />
      </Field>,
    )
    expect(screen.getByLabelText("Nome")).toBe(screen.getByRole("textbox"))
    expect(screen.getByText("Nome")).toHaveAttribute("for", "nome")
    expect(screen.getByText("Nome completo")).toHaveClass("ui-field-hint")
    expect(screen.getByRole("alert")).toHaveTextContent("Obrigatório")
    expect(container.firstChild).toHaveClass("ui-field", "extra")
    expect(screen.getByRole("textbox").parentElement).toHaveClass("ui-field-control")
  })

  it("omite dica e error ausentes", () => {
    const { container } = render(<Field label="Nome"><Input /></Field>)
    expect(container.querySelector(".ui-field-hint")).toBeNull()
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})

describe("components/ui/Dialog", () => {
  it("abre modal com título acessível, cabeçalho, corpo e rodapé", () => {
    render(
      <Dialog open title="Configurar" onClose={vi.fn()} className="extra" headerExtra={<span>Ajuda</span>} footer={<Button>Save</Button>}>
        Conteúdo
      </Dialog>,
    )
    const dialog = screen.getByRole("dialog", { name: "Configurar" })
    expect(dialog).toHaveClass("ui-dialog", "extra")
    expect(dialog).not.toHaveAttribute("aria-describedby")
    expect(screen.getByText("Ajuda").parentElement).toHaveClass("ui-dialog-head")
    expect(screen.getByText("Conteúdo")).toHaveClass("ui-dialog-body")
    expect(screen.getByRole("button", { name: "Save" }).parentElement).toHaveClass("ui-dialog-footer")
  })

  it("desmonta o conteúdo quando fechado e permite reabrir", () => {
    const onClose = vi.fn()
    const { rerender, unmount } = render(<Dialog open={false} title="Título" onClose={onClose}>Corpo</Dialog>)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(document.querySelector(".ui-dialog-footer")).toBeNull()
    rerender(<Dialog open title="Título" onClose={onClose}>Corpo</Dialog>)
    expect(screen.getByRole("dialog", { name: "Título" })).toBeInTheDocument()
    rerender(<Dialog open={false} title="Título" onClose={onClose}>Corpo</Dialog>)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(screen.queryByText("Corpo")).not.toBeInTheDocument()
    rerender(<Dialog open title="Título" onClose={onClose}>Corpo</Dialog>)
    expect(screen.getByRole("dialog", { name: "Título" })).toBeInTheDocument()
    unmount()
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(onClose).not.toHaveBeenCalled()
  })

  it.each([false, true])("controla Escape com busy=%s", (busy) => {
    const onClose = vi.fn()
    render(<Dialog open title="Título" busy={busy} onClose={onClose}>Corpo</Dialog>)
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" })
    expect(onClose).toHaveBeenCalledTimes(busy ? 0 : 1)
  })

  it("associa a descrição e suporta o ciclo de efeitos do StrictMode", () => {
    render(
      <StrictMode>
        <Dialog open title="Primeiro" description="Detalhes da configuração" onClose={vi.fn()}>Um</Dialog>
      </StrictMode>,
    )
    expect(screen.getByRole("dialog", { name: "Primeiro" })).toHaveAccessibleDescription("Detalhes da configuração")
    expect(screen.getByText("Detalhes da configuração")).toHaveClass("ui-dialog-desc")
  })
})

describe("components/ui/Popover", () => {
  it("abre pelo gatilho com nome acessível e fecha com Escape", () => {
    render(
      <Popover trigger={<Button>Opções</Button>} ariaLabel="Ações da sessão" className="extra" side="bottom" align="start" sideOffset={6}>
        Conteúdo do popover
      </Popover>,
    )
    const trigger = screen.getByRole("button", { name: "Opções" })
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    fireEvent.click(trigger)
    const content = screen.getByRole("dialog", { name: "Ações da sessão" })
    expect(content).toHaveClass("ui-popover", "extra")
    expect(content).toHaveTextContent("Conteúdo do popover")
    expect(content).toHaveAttribute("data-side", "bottom")
    expect(content).toHaveAttribute("data-align", "start")
    expect(trigger).toHaveAttribute("aria-expanded", "true")
    fireEvent.keyDown(content, { key: "Escape" })
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    expect(trigger).toHaveAttribute("aria-expanded", "false")
  })

  it("respeita open controlado e notifica alterações", () => {
    const onOpenChange = vi.fn()
    const { rerender } = render(
      <Popover open={false} onOpenChange={onOpenChange} trigger={<Button>Opções</Button>} ariaLabel="Ações">Conteúdo</Popover>,
    )
    fireEvent.click(screen.getByRole("button", { name: "Opções" }))
    expect(onOpenChange).toHaveBeenLastCalledWith(true)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    rerender(<Popover open onOpenChange={onOpenChange} trigger={<Button>Opções</Button>} ariaLabel="Ações">Conteúdo</Popover>)
    fireEvent.keyDown(screen.getByRole("dialog", { name: "Ações" }), { key: "Escape" })
    expect(onOpenChange).toHaveBeenLastCalledWith(false)
    expect(screen.getByRole("dialog", { name: "Ações" })).toBeInTheDocument()
    rerender(<Popover open={false} onOpenChange={onOpenChange} trigger={<Button>Opções</Button>} ariaLabel="Ações">Conteúdo</Popover>)
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })
})

describe("components/ui/Badge e Notice", () => {
  it.each(["neutral", "accent", "context", "ok", "warn", "err"] as const)("compõe badge %s e pill", (tone) => {
    const ref = createRef<HTMLSpanElement>()
    render(<Badge ref={ref} tone={tone} pill className="extra" title="Detalhes">Estado</Badge>)
    const badge = screen.getByText("Estado")
    expect(badge.className).toBe(`ui-badge ${tone} pill extra`)
    expect(badge).toHaveAttribute("title", "Detalhes")
    expect(ref.current).toBe(badge)
  })

  it("usa badge neutro sem pill por padrão", () => {
    render(<Badge>Estado</Badge>)
    expect(screen.getByText("Estado").className).toBe("ui-badge neutral")
  })

  it.each([
    ["info", null], ["status", "status"], ["error", "alert"],
  ] as const)("define papel acessível de notice %s", (tone, role) => {
    const ref = createRef<HTMLParagraphElement>()
    render(<Notice ref={ref} tone={tone} className="extra" id="aviso">Mensagem</Notice>)
    const notice = screen.getByText("Mensagem")
    expect(notice.className).toBe(`ui-notice ${tone} extra`)
    expect(notice.getAttribute("role")).toBe(role)
    expect(notice).toHaveAttribute("id", "aviso")
    expect(ref.current).toBe(notice)
  })

  it("usa info por padrão e permite sobrescrever o papel acessível", () => {
    const { rerender } = render(<Notice>Mensagem</Notice>)
    expect(screen.getByText("Mensagem").className).toBe("ui-notice info")
    expect(screen.getByText("Mensagem")).not.toHaveAttribute("role")
    rerender(<Notice tone="error" role="status">Mensagem</Notice>)
    expect(screen.getByRole("status")).toHaveTextContent("Mensagem")
    expect(screen.queryByRole("alert")).not.toBeInTheDocument()
  })
})
