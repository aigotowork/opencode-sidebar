import { describe, expect, it, vi } from "vitest"
import { SessionCatalog } from "../../../src/background/opencode/sessionCatalog"
import { makeSession } from "../../helpers/factories"

describe("SessionCatalog", () => {
  it("carrega todas as páginas e projetos e ordena as sessões sem duplicar", async () => {
    const first = makeSession({ id: "first", time: { created: 1, updated: 3 } })
    const second = makeSession({ id: "second", projectID: "other", time: { created: 1, updated: 7 } })
    const listSessions = vi.fn()
      .mockResolvedValueOnce({ data: [first], cursor: { next: "next" } })
      .mockResolvedValueOnce({ data: [first, second], cursor: {} })
    const source = { listSessions }
    const catalog = new SessionCatalog(source)
    expect(catalog.uses(source)).toBe(true)
    expect(catalog.uses({ listSessions })).toBe(false)
    expect(await catalog.load()).toEqual([second, first])
    expect(listSessions.mock.calls).toEqual([
      [{ limit: 100, cursor: undefined }],
      [{ limit: 100, cursor: "next" }],
    ])
  })

  it("compartilha a leitura em andamento e permite recarregar depois", async () => {
    const listSessions = vi.fn().mockResolvedValue({ data: [], cursor: {} })
    const catalog = new SessionCatalog({ listSessions })
    const first = catalog.load()
    expect(catalog.load()).toBe(first)
    await first
    await catalog.load()
    expect(listSessions).toHaveBeenCalledTimes(2)
  })

  it("permite tentar novamente quando uma página falha", async () => {
    const listSessions = vi.fn().mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce({ data: [], cursor: {} })
    const catalog = new SessionCatalog({ listSessions })
    await expect(catalog.load()).rejects.toThrow("offline")
    expect(await catalog.load()).toEqual([])
  })

  it("encerra um cursor repetido sem entrar em loop", async () => {
    const listSessions = vi.fn().mockResolvedValue({ data: [], cursor: { next: "same" } })
    await new SessionCatalog({ listSessions }).load()
    expect(listSessions).toHaveBeenCalledTimes(2)
  })
})
