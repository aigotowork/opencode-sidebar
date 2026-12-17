import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { Markdown } from "../../src/components/Markdown"

describe("components/Markdown", () => {
  it("renderiza parágrafos e negrito", () => {
    const { container } = render(<Markdown text={"Um **forte** parágrafo.\n\nSegundo parágrafo."} />)

    const body = container.querySelector(".msg-body")
    expect(body).not.toBeNull()
    expect(container.querySelectorAll("p")).toHaveLength(2)
    expect(container.querySelector("strong")).toHaveTextContent("forte")
    expect(screen.getByText(/Segundo parágrafo/)).toBeInTheDocument()
  })

  it("renderiza listas com itens", () => {
    const { container } = render(<Markdown text={"- alfa\n- beta\n\n1. um\n2. dois"} />)

    expect(container.querySelectorAll("ul li")).toHaveLength(2)
    expect(container.querySelectorAll("ol li")).toHaveLength(2)
    expect(screen.getByText("alfa")).toBeInTheDocument()
    expect(screen.getByText("dois")).toBeInTheDocument()
  })

  it("renderiza código inline", () => {
    const { container } = render(<Markdown text={"Use `npm test` agora."} />)

    const code = container.querySelector("p code")
    expect(code).toHaveTextContent("npm test")
  })

  it("renderiza bloco de código", () => {
    const { container } = render(<Markdown text={"```ts\nconst a = 1\n```"} />)

    const pre = container.querySelector("pre")
    expect(pre).not.toBeNull()
    expect(pre?.querySelector("code")).toHaveTextContent("const a = 1")
  })

  it("renderiza tabela GFM", () => {
    render(<Markdown text={"| nome | valor |\n| --- | --- |\n| alfa | 1 |\n| beta | 2 |"} />)

    const table = screen.getByRole("table")
    expect(within(table).getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual(["nome", "valor"])
    expect(within(table).getAllByRole("cell")).toHaveLength(4)
    expect(within(table).getByText("beta")).toBeInTheDocument()
  })

  it("abre links em nova aba sem referrer", () => {
    render(<Markdown text={"Veja o [site oficial](https://example.com/docs)."} />)

    const link = screen.getByRole("link", { name: "site oficial" })
    expect(link).toHaveAttribute("href", "https://example.com/docs")
    expect(link).toHaveAttribute("target", "_blank")
    expect(link).toHaveAttribute("rel", "noreferrer")
  })

  it("renderiza citações e texto simples", () => {
    const { container } = render(<Markdown text={"> cuidado com isto"} />)
    expect(container.querySelector("blockquote")).toHaveTextContent("cuidado com isto")
  })

  it("lida com texto vazio", () => {
    const { container } = render(<Markdown text="" />)
    expect(container.querySelector(".msg-body")).toBeEmptyDOMElement()
  })

  it("renderiza bloco mermaid com toolbar interativa", () => {
    render(<Markdown text={"```mermaid\ngraph TD\nA --> B\n```"} />)
    expect(screen.getByText("Mermaid")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "View source" })).toBeInTheDocument()
  })

  it("renderiza imagem markdown com controle de ampliação", () => {
    render(<Markdown text="![Preview](https://example.com/pic.png)" />)
    expect(screen.getByRole("button", { name: "Inspect: Preview" })).toBeInTheDocument()
  })

  it("renderiza bloco de código com idioma e botão de cópia", async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    render(<Markdown text={"```ts\nconst x = 42\n```"} />)

    expect(screen.getByText("ts")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Copy code" }))
    expect(writeText).toHaveBeenCalledWith("const x = 42")
  })

  it("abre galeria multi-imagem quando há várias imagens no mesmo markdown", async () => {
    const user = userEvent.setup()
    render(
      <Markdown
        text={"![One](https://example.com/1.png \"One\")\n\n![Two](data:image/png;base64,AAA \"Two\")"}
      />,
    )
    expect(screen.getByAltText("Two")).toHaveAttribute("src", "data:image/png;base64,AAA")
    await user.click(screen.getByRole("button", { name: "Inspect: One" }))
    expect(screen.getByText("1 / 2")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Next" }))
    expect(screen.getByText("2 / 2")).toBeInTheDocument()
  })
})
