import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"
import { ConnectionBanner } from "../../src/sidepanel/ConnectionBanner"
import type { ConnectionState, RelayState } from "../../src/shared/types"

const ONLINE: ConnectionState = {
  phase: "online",
  failure: null,
  detail: null,
  attempts: 0,
  lastOnlineAt: null,
  offlineSince: null,
}

const RELAY_OK: RelayState = { connected: true, url: "ws://127.0.0.1:8799" }

function offline(partial: Partial<ConnectionState> = {}): ConnectionState {
  return {
    ...ONLINE,
    phase: "offline",
    failure: "unreachable",
    detail: null,
    offlineSince: Date.now(),
    ...partial,
  }
}

function setup(
  connection: ConnectionState,
  relay: RelayState = RELAY_OK,
): { onRetry: ReturnType<typeof vi.fn>; onOpenOptions: ReturnType<typeof vi.fn> } {
  const onRetry = vi.fn()
  const onOpenOptions = vi.fn()
  render(
    <ConnectionBanner
      connection={connection}
      relay={relay}
      onRetry={onRetry}
      onRetryRelay={vi.fn()}
      onOpenOptions={onOpenOptions}
    />,
  )
  return { onRetry, onOpenOptions }
}

describe("ConnectionBanner", () => {
  it("não aparece quando o backend está online ou not configured", () => {
    const { container } = render(
      <ConnectionBanner
        connection={ONLINE}
        relay={RELAY_OK}
        onRetry={vi.fn()}
        onRetryRelay={vi.fn()}
        onOpenOptions={vi.fn()}
      />,
    )
    expect(container).toBeEmptyDOMElement()

    const { container: unconfigured } = render(
      <ConnectionBanner
        connection={{ ...ONLINE, phase: "unconfigured" }}
        relay={RELAY_OK}
        onRetry={vi.fn()}
        onRetryRelay={vi.fn()}
        onOpenOptions={vi.fn()}
      />,
    )
    expect(unconfigured).toBeEmptyDOMElement()
  })

  it("avisa e permite reconectar o plugin quando só o relay está offline", async () => {
    const user = userEvent.setup()
    const onRetryRelay = vi.fn()
    render(
      <ConnectionBanner
        connection={ONLINE}
        relay={{ connected: false, url: "ws://127.0.0.1:8799", reason: "missing_plugin" }}
        onRetry={vi.fn()}
        onRetryRelay={onRetryRelay}
        onOpenOptions={vi.fn()}
      />,
    )

    expect(screen.getByText("Browser tools disconnected")).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "Reconnect plugin" }))
    expect(onRetryRelay).toHaveBeenCalledOnce()
  })

  it("orienta a iniciar o servidor quando ele não responde", async () => {
    const user = userEvent.setup()
    const { onRetry } = setup(offline())

    expect(screen.getByText("OpenCode is not responding")).toBeInTheDocument()
    expect(screen.queryByText(/opencode serve/)).not.toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: "OpenCode is not responding" }))
    expect(screen.getByText("opencode serve", { exact: true })).toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: /Try again/ }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it("pede um novo pairing quando o token é inválido", async () => {
    const user = userEvent.setup()
    const { onOpenOptions } = setup(offline({ failure: "unauthorized" }))

    expect(screen.getByText(/OpenCode token invalid or expired/)).toBeInTheDocument()
    await user.click(screen.getByRole("button", { name: /Open settings/ }))
    expect(onOpenOptions).toHaveBeenCalledTimes(1)
  })

  it("mostra o detalhe técnico em timeout e o texto padrão em error do servidor", () => {
    const { unmount } = render(
      <ConnectionBanner
        connection={offline({ failure: "timeout", detail: "did not respond within 15s" })}
        relay={RELAY_OK}
        onRetry={vi.fn()}
        onRetryRelay={vi.fn()}
        onOpenOptions={vi.fn()}
      />,
    )
    expect(screen.queryByText("did not respond within 15s")).not.toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Try again/ })).toBeInTheDocument()
    unmount()

    setup(offline({ failure: "server_error", detail: null }))
    expect(screen.getByText("OpenCode responded with an error")).toBeInTheDocument()
    expect(screen.queryByText(/Confira o log do servidor/)).not.toBeInTheDocument()
  })

  it("usa o texto padrão de timeout sem detalhe", () => {
    setup(offline({ failure: "timeout", detail: null }))
    expect(screen.queryByText(/O servidor pode estar travado/)).not.toBeInTheDocument()
  })

  it("usa a causa e o detalhe do stream encerrado", () => {
    setup(offline({ failure: "stream_closed", detail: "HTTP 502" }))
    expect(screen.getByText("The connection to OpenCode was closed")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: /Reconnect/ })).toBeInTheDocument()
  })

  it("prioriza o servidor e expõe o estado do plugin só ao expandir", async () => {
    setup(offline(), {
      connected: false,
      url: "ws://127.0.0.1:8799",
      reason: "missing_plugin",
    })
    expect(screen.queryByText(/Plugin not found/)).not.toBeInTheDocument()
    expect(screen.queryByText("Browser tools disconnected")).not.toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Reconnect plugin" })).not.toBeInTheDocument()
    await userEvent.setup().click(screen.getByRole("button", { name: "OpenCode is not responding" }))
    expect(screen.getByText(/Plugin not found/)).toBeInTheDocument()
  })

  it("mostra a fase de conexão", () => {
    setup({ ...ONLINE, phase: "connecting" })
    expect(screen.getByText("Connecting to OpenCode…")).toBeInTheDocument()
    expect(screen.getByRole("button", { name: "Connecting to OpenCode…" })).toHaveAttribute("aria-expanded", "false")
  })
})
