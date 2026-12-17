import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { MermaidRenderer, type MermaidEngine } from "../../src/components/mermaidRenderer"
import { MermaidDiagram } from "../../src/components/MermaidDiagram"
import { MarkdownImage, isSafeImageSrc } from "../../src/components/MarkdownImage"
import { MediaViewer, isExternalHttpUrl } from "../../src/components/MediaViewer"

function makeFakeEngine(impl?: (id: string, def: string) => Promise<{ svg: string }>): MermaidEngine {
  return {
    initialize: vi.fn(),
    render: vi.fn(impl ?? (async (_id, def) => ({ svg: `<svg data-testid="rendered-svg"><text>${def}</text></svg>` }))),
  }
}

describe("components/MermaidRenderer", () => {
  it("initializes engine once, caches rendered svg and cleans up temporary error nodes", async () => {
    const engine = makeFakeEngine(async (id) => {
      const orphan = document.createElement("div")
      orphan.id = `d${id}`
      document.body.appendChild(orphan)
      return { svg: `<svg id="${id}"></svg>` }
    })
    const renderer = new MermaidRenderer(async () => engine)

    const first = await renderer.render("graph TD; A-->B")
    const second = await renderer.render("  graph TD; A-->B  ")
    expect(first.svg).toBe(second.svg)
    expect(engine.initialize).toHaveBeenCalledTimes(1)
    expect(engine.render).toHaveBeenCalledTimes(1)
    expect(document.querySelector("[id^='dmermaid-diagram-']")).toBeNull()
    expect(renderer.getCached("graph TD; A-->B")).toBe(first.svg)

    renderer.clearCache()
    expect(renderer.getCached("graph TD; A-->B")).toBeNull()
  })

  it("rejects empty diagram source", async () => {
    const renderer = new MermaidRenderer(async () => makeFakeEngine())
    await expect(renderer.render("   ")).rejects.toThrow("Empty Mermaid diagram")
  })
})

describe("components/MermaidDiagram", () => {
  it("renders SVG, toggles source view, copies source and opens lightbox viewer", async () => {
    const user = userEvent.setup()
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    const renderer = new MermaidRenderer(async () => makeFakeEngine())

    render(<MermaidDiagram code={"graph LR\nA --> B"} renderer={renderer} />)

    await waitFor(() => {
      expect(screen.getByTestId("rendered-svg")).toBeInTheDocument()
    })

    await user.click(screen.getByRole("button", { name: "View source" }))
    expect(screen.getByText(/graph LR/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "View diagram" }))
    expect(screen.getByTestId("rendered-svg")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Copy source" }))
    expect(writeText).toHaveBeenCalledWith("graph LR\nA --> B")

    await user.click(screen.getAllByRole("button", { name: "Inspect" })[0])
    const dialog = screen.getByRole("dialog", { name: "Mermaid" })
    expect(dialog).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Zoom in" }))
    expect(screen.getByText("125%")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Zoom out" }))
    expect(screen.getByText("100%")).toBeInTheDocument()
    await user.keyboard("+")
    expect(screen.getByText("125%")).toBeInTheDocument()
    await user.keyboard("0")
    expect(screen.getByText("100%")).toBeInTheDocument()
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("falls back to source code when mermaid fails to render", async () => {
    const renderer = new MermaidRenderer(async () =>
      makeFakeEngine(async () => {
        throw new Error("Syntax error")
      }),
    )
    render(<MermaidDiagram code="invalid syntax" renderer={renderer} />)

    await waitFor(() => {
      expect(screen.getByText("Could not render diagram")).toBeInTheDocument()
    })
    expect(screen.getByText("invalid syntax")).toBeInTheDocument()
  })

  it("buffers incomplete mermaid syntax while streaming without flashing errors", async () => {
    vi.useFakeTimers()
    try {
      let fail = true
      const engine = makeFakeEngine(async (_id, def) => {
        if (fail) throw new Error("Incomplete")
        return { svg: `<svg data-testid="stream-svg"><text>${def}</text></svg>` }
      })
      const renderer = new MermaidRenderer(async () => engine)
      const { rerender } = render(<MermaidDiagram code="graph TD; A -->" streaming renderer={renderer} />)

      await vi.advanceTimersByTimeAsync(300)
      expect(screen.queryByText("Could not render diagram")).not.toBeInTheDocument()
      expect(screen.getByText("Rendering diagram…")).toBeInTheDocument()

      fail = false
      vi.useRealTimers()
      rerender(<MermaidDiagram code="graph TD; A --> B" streaming={false} renderer={renderer} />)
      await waitFor(() => {
        expect(screen.getByTestId("stream-svg")).toBeInTheDocument()
      })
    } finally {
      vi.useRealTimers()
    }
  })
})

describe("components/MarkdownImage & MediaViewer", () => {
  it("validates image schemes and external URLs", () => {
    expect(isSafeImageSrc("https://example.com/a.png")).toBe(true)
    expect(isSafeImageSrc("data:image/png;base64,AAA")).toBe(true)
    expect(isSafeImageSrc("javascript:alert(1)")).toBe(false)
    expect(isSafeImageSrc("")).toBe(false)
    expect(isExternalHttpUrl("https://example.com/a.png")).toBe(true)
    expect(isExternalHttpUrl("data:image/png;base64,AAA")).toBe(false)
  })

  it("opens lightbox on click and handles broken image fallback", async () => {
    const user = userEvent.setup()
    render(
      <MarkdownImage
        src="https://example.com/diagram.png"
        alt="Architecture"
        title="System overview"
      />,
    )

    await user.click(screen.getByRole("button", { name: "Inspect: Architecture" }))
    const dialog = screen.getByRole("dialog", { name: "System overview" })
    expect(dialog).toBeInTheDocument()
    expect(within(dialog).getByRole("link", { name: "Open in new tab" })).toHaveAttribute(
      "href",
      "https://example.com/diagram.png",
    )
    await user.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

    const img = screen.getByAltText("Architecture")
    fireEvent.error(img)
    expect(screen.getByText("Architecture")).toBeInTheDocument()
    expect(screen.getByRole("link", { name: "Open in new tab" })).toBeInTheDocument()
  })

  it("renders fallback for unsafe image src", () => {
    render(<MarkdownImage src="javascript:alert(1)" alt="Blocked" />)
    expect(screen.getByRole("img", { name: "Blocked" })).toBeInTheDocument()
  })

  it("supports pan and wheel zoom in MediaViewer", async () => {
    const user = userEvent.setup()
    const onClose = vi.fn()
    const { container } = render(
      <MediaViewer
        target={{ kind: "image", src: "data:image/png;base64,AAA", alt: "Shot" }}
        onClose={onClose}
      />,
    )
    const stage = container.querySelector(".media-viewer-stage") as HTMLElement
    fireEvent.pointerDown(stage, { button: 0, clientX: 10, clientY: 10, pointerId: 1 })
    fireEvent.pointerMove(stage, { clientX: 30, clientY: 25, pointerId: 1 })
    fireEvent.pointerUp(stage, { pointerId: 1 })
    const canvas = container.querySelector(".media-viewer-canvas") as HTMLElement
    expect(canvas.style.transform).toContain("translate(20px, 15px)")

    fireEvent.wheel(stage, { deltaY: -100, ctrlKey: true })
    expect(screen.getByText("125%")).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Reset zoom" }))
    expect(screen.getByText("100%")).toBeInTheDocument()

    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } })
    await user.click(screen.getByRole("button", { name: "Copy source" }))
    expect(writeText).toHaveBeenCalledWith("data:image/png;base64,AAA")

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    await user.click(screen.getByRole("button", { name: "Download" }))
    expect(clickSpy).toHaveBeenCalled()
    clickSpy.mockRestore()

    fireEvent.mouseDown(container.querySelector(".media-viewer-backdrop") as HTMLElement)
    expect(onClose).toHaveBeenCalledOnce()
  })

  it("downloads SVG from MediaViewer and opens Mermaid via keyboard", async () => {
    const user = userEvent.setup()
    const createObjectURL = vi.fn(() => "blob:mermaid-svg")
    const revokeObjectURL = vi.fn()
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }))
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {})
    const renderer = new MermaidRenderer(async () => makeFakeEngine())

    const { container } = render(<MermaidDiagram code="graph TD; A-->B" renderer={renderer} />)
    await waitFor(() => expect(screen.getByTestId("rendered-svg")).toBeInTheDocument())

    const stage = container.querySelector(".mermaid-stage") as HTMLElement
    fireEvent.keyDown(stage, { key: "Enter" })
    expect(screen.getByRole("dialog", { name: "Mermaid" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Download" }))
    expect(createObjectURL).toHaveBeenCalledOnce()
    expect(clickSpy).toHaveBeenCalledOnce()
    clickSpy.mockRestore()
  })

  it("navigates multi-image gallery with buttons and arrow keys", async () => {
    const user = userEvent.setup()
    const items = [
      { kind: "image" as const, src: "data:image/png;base64,AAA1", alt: "First", title: "First" },
      { kind: "image" as const, src: "data:image/png;base64,AAA2", alt: "Second", title: "Second" },
    ]
    render(<MediaViewer items={items} initialIndex={0} onClose={vi.fn()} />)

    expect(screen.getByText("1 / 2")).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "First" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Next" }))
    expect(screen.getByText("2 / 2")).toBeInTheDocument()
    expect(screen.getByRole("dialog", { name: "Second" })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Previous" }))
    expect(screen.getByText("1 / 2")).toBeInTheDocument()

    await user.keyboard("{ArrowRight}")
    expect(screen.getByText("2 / 2")).toBeInTheDocument()
    await user.keyboard("{ArrowLeft}")
    expect(screen.getByText("1 / 2")).toBeInTheDocument()
  })
})
