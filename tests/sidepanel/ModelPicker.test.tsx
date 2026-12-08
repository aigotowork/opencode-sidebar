import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ModelPicker } from "../../src/sidepanel/ModelPicker"
import type { ModelInfo } from "../../src/shared/types"
import { makeModel } from "../helpers/factories"

const MODELS: ModelInfo[] = [
  makeModel({ id: "model-1", providerID: "provider-1", name: "Model One" }),
  makeModel({ id: "model-2", providerID: "provider-1", name: "Model Two", capabilities: { tools: false } }),
  makeModel({ id: "model-3", providerID: "provider-2", name: "Model Three" }),
]

describe("sidepanel/ModelPicker", () => {
  it("agrupa os modelos por provider", () => {
    const { container } = render(<ModelPicker models={MODELS} value={null} onChange={vi.fn()} />)

    const groups = [...container.querySelectorAll("optgroup")]
    expect(groups.map((group) => group.getAttribute("label"))).toEqual(["provider-1", "provider-2"])
    expect(groups[0].querySelectorAll("option")).toHaveLength(2)
    expect(groups[1].querySelectorAll("option")).toHaveLength(1)
  })

  it("marca modelos sem suporte a tools", () => {
    render(<ModelPicker models={MODELS} value={null} onChange={vi.fn()} />)
    expect(screen.getByRole("option", { name: "Model Two (no tools)" })).toBeInTheDocument()
    expect(screen.getByRole("option", { name: "Model One" })).toBeInTheDocument()
  })

  it("usa o id quando o modelo não tem nome", () => {
    render(<ModelPicker models={[makeModel({ id: "model-x", name: undefined })]} value={null} onChange={vi.fn()} />)
    expect(screen.getByRole("option", { name: "model-x" })).toBeInTheDocument()
  })

  it("mostra 'No models' e desabilita o select sem modelos", () => {
    render(<ModelPicker models={[]} value={null} onChange={vi.fn()} />)
    const select = screen.getByTitle("OpenCode model")
    expect(select).toBeDisabled()
    expect(screen.getByRole("option", { name: "No models" })).toBeInTheDocument()
  })

  it("reflete o valor selecionado", () => {
    render(<ModelPicker models={MODELS} value={{ id: "model-3", providerID: "provider-2" }} onChange={vi.fn()} />)
    expect(screen.getByTitle("OpenCode model")).toHaveValue("provider-2/model-3")
  })

  it("muda o valor no formato provider/id", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    render(<ModelPicker models={MODELS} value={{ id: "model-1", providerID: "provider-1" }} onChange={onChange} />)

    await user.selectOptions(screen.getByTitle("OpenCode model"), "provider-2/model-3")
    expect(onChange).toHaveBeenCalledWith({ id: "model-3", providerID: "provider-2" })
  })

  it("aceita ids que contêm barra", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    const models = [makeModel({ id: "a/b", providerID: "provider-1" })]
    render(<ModelPicker models={models} value={null} onChange={onChange} />)

    await user.selectOptions(screen.getByTitle("OpenCode model"), "provider-1/a/b")
    expect(onChange).toHaveBeenCalledWith({ id: "a/b", providerID: "provider-1" })
  })

  it("seleciona a primeira variante ao trocar para um modelo com variantes", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    const models = [
      makeModel({ id: "model-1", providerID: "provider-1" }),
      makeModel({
        id: "model-4",
        providerID: "provider-1",
        variants: [{ id: "fast" }, { id: "slow" }],
      }),
    ]
    render(<ModelPicker models={models} value={{ id: "model-1", providerID: "provider-1" }} onChange={onChange} />)

    await user.selectOptions(screen.getByTitle("OpenCode model"), "provider-1/model-4")
    expect(onChange).toHaveBeenCalledWith({ id: "model-4", providerID: "provider-1", variant: "fast" })
  })

  it("mostra o select de variante quando há mais de uma", async () => {
    const onChange = vi.fn()
    const user = userEvent.setup()
    const models = [
      makeModel({
        id: "model-1",
        providerID: "provider-1",
        variants: [{ id: "fast" }, { id: "slow" }],
      }),
    ]
    render(<ModelPicker models={models} value={{ id: "model-1", providerID: "provider-1" }} onChange={onChange} />)

    const variants = screen.getByTitle("Model variant")
    expect(variants).toHaveValue("fast")

    await user.selectOptions(variants, "slow")
    expect(onChange).toHaveBeenCalledWith({ id: "model-1", providerID: "provider-1", variant: "slow" })
  })

  it("usa a variante do valor quando definida", () => {
    const models = [
      makeModel({
        id: "model-1",
        providerID: "provider-1",
        variants: [{ id: "fast" }, { id: "slow" }],
      }),
    ]
    render(
      <ModelPicker
        models={models}
        value={{ id: "model-1", providerID: "provider-1", variant: "slow" }}
        onChange={vi.fn()}
      />,
    )
    expect(screen.getByTitle("Model variant")).toHaveValue("slow")
  })

  it("mostra o modelo salvo como indisponível quando ele não está na lista", () => {
    render(
      <ModelPicker
        models={MODELS}
        value={{ id: "model-x", providerID: "provider-x" }}
        onChange={vi.fn()}
      />,
    )

    expect(screen.getByTitle("OpenCode model")).toHaveValue("provider-x/model-x")
    expect(
      screen.getByRole("option", { name: "provider-x/model-x (unavailable)" }),
    ).toBeInTheDocument()
  })

  it("mostra o modelo salvo mesmo sem lista de modelos", () => {
    render(
      <ModelPicker
        models={[]}
        value={{ id: "model-x", providerID: "provider-x" }}
        onChange={vi.fn()}
      />,
    )

    const select = screen.getByTitle("OpenCode model")
    expect(select).toHaveValue("provider-x/model-x")
    expect(select).toBeDisabled()
    expect(screen.queryByRole("option", { name: "No models" })).not.toBeInTheDocument()
  })

  it("mostra a variante salva como indisponível", () => {
    const models = [
      makeModel({
        id: "model-1",
        providerID: "provider-1",
        variants: [{ id: "fast" }, { id: "slow" }],
      }),
    ]
    render(
      <ModelPicker
        models={models}
        value={{ id: "model-1", providerID: "provider-1", variant: "turbo" }}
        onChange={vi.fn()}
      />,
    )

    const variants = screen.getByTitle("Model variant")
    expect(variants).toHaveValue("turbo")
    expect(screen.getByRole("option", { name: "turbo (unavailable)" })).toBeInTheDocument()
  })

  it("esconde o select de variante com zero ou uma variante", () => {
    const { rerender } = render(<ModelPicker models={MODELS} value={null} onChange={vi.fn()} />)
    expect(screen.queryByTitle("Model variant")).not.toBeInTheDocument()

    const single = [makeModel({ id: "model-1", providerID: "provider-1", variants: [{ id: "fast" }] })]
    rerender(<ModelPicker models={single} value={{ id: "model-1", providerID: "provider-1" }} onChange={vi.fn()} />)
    expect(screen.queryByTitle("Model variant")).not.toBeInTheDocument()
  })

  it("desabilita os selects com a prop disabled", () => {
    const models = [
      makeModel({
        id: "model-1",
        providerID: "provider-1",
        variants: [{ id: "fast" }, { id: "slow" }],
      }),
    ]
    render(
      <ModelPicker
        models={models}
        value={{ id: "model-1", providerID: "provider-1" }}
        disabled
        onChange={vi.fn()}
      />,
    )
    expect(screen.getByTitle("OpenCode model")).toBeDisabled()
    expect(screen.getByTitle("Model variant")).toBeDisabled()
  })

  it("aplica a classe compact quando compact", () => {
    render(<ModelPicker models={MODELS} value={null} compact onChange={vi.fn()} />)
    expect(screen.getByTitle("OpenCode model")).toHaveClass("composer-model-btn")
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument()
  })

  it("combina modelo e variantes no popover compacto", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const models = [makeModel({ name: "Claude Sonnet 4.5", variants: [{ id: "fast" }, { id: "slow" }] }), MODELS[2]]
    render(<ModelPicker models={models} compact value={{ id: "model-1", providerID: "provider-1", variant: "slow" }} onChange={onChange} />)
    const trigger = screen.getByRole("button", { name: "Claude Sonnet 4.5 · slow" })
    expect(trigger).toHaveTextContent("Sonnet 4.5")
    expect(trigger).not.toHaveTextContent("Claude")
    await user.click(trigger)
    expect(screen.getByRole("button", { name: "slow" })).toHaveAttribute("aria-pressed", "true")
    await user.click(screen.getByRole("button", { name: "fast" }))
    expect(onChange).toHaveBeenCalledWith({ id: "model-1", providerID: "provider-1", variant: "fast" })
    expect(screen.getByRole("group", { name: "provider-2" })).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Model Three" }))
    expect(onChange).toHaveBeenLastCalledWith({ id: "model-3", providerID: "provider-2" })
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  it("seleciona a primeira variante e fecha com Escape no compacto", async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    const models = [makeModel({ variants: [{ id: "fast" }] })]
    render(<ModelPicker models={models} compact value={null} onChange={onChange} />)
    await user.click(screen.getByTitle("OpenCode model"))
    await user.keyboard("{Escape}")
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
    await user.click(screen.getByTitle("OpenCode model"))
    await user.click(screen.getByRole("button", { name: "Model One" }))
    expect(onChange).toHaveBeenCalledWith({ id: "model-1", providerID: "provider-1", variant: "fast" })
  })
})
