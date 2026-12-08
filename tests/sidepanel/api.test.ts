import { describe, expect, it, vi } from "vitest"
import { request } from "../../src/sidepanel/api"

describe("sidepanel/api", () => {
  it("devolve a resposta do service worker", async () => {
    chrome.runtime.sendMessage.mockResolvedValueOnce({ ok: true, snapshot: null })
    await expect(request({ type: "state:get" })).resolves.toEqual({ ok: true, snapshot: null })
  })

  it("trata resposta vazia", async () => {
    chrome.runtime.sendMessage.mockResolvedValueOnce(undefined)
    await expect(request({ type: "state:get" })).resolves.toEqual({
      ok: false,
      error: "The service worker did not respond.",
    })
  })

  it("converte exceção em error amigável", async () => {
    chrome.runtime.sendMessage.mockRejectedValueOnce(new Error("porta fechada"))
    await expect(request({ type: "state:get" })).resolves.toEqual({ ok: false, error: "porta fechada" })
  })

  it("converte valores não-Error em texto", async () => {
    chrome.runtime.sendMessage.mockRejectedValueOnce("falha crua")
    await expect(request({ type: "state:get" })).resolves.toEqual({ ok: false, error: "falha crua" })
  })

  it("repassa o pedido para o service worker", async () => {
    chrome.runtime.sendMessage.mockResolvedValueOnce({ ok: true })
    const prompt = { type: "prompt", input: { text: "olá", id: "msg_test", sessionID: "ses_test" } } as const
    await request(prompt)
    expect(chrome.runtime.sendMessage).toHaveBeenCalledWith(prompt)
    vi.restoreAllMocks()
  })
})
