import type { Project } from "@opencode/client"
import { describe, expect, it } from "vitest"
import { BROWSER_AGENT_ID, SessionDirectory } from "../../src/sidepanel/sessionDirectory"
import type { SessionFilterQuery } from "../../src/sidepanel/sessionDirectory"
import { makeAgent, makeSession } from "../helpers/factories"

function makeProject(partial: Partial<Project> = {}): Project {
  return { id: "alpha", canonical: "/alpha", time: { created: 1, updated: 1 }, ...partial }
}

const query: SessionFilterQuery = {
  search: "",
  projectKey: "",
  locale: "en",
  browserFolderLabel: "Browser folder",
}

describe("SessionDirectory", () => {
  it.each([
    ["  Alpha  ", "Alpha"],
    ["   ", "/alpha"],
    [undefined, "/alpha"],
  ])("resolve o nome do projeto %s", (name, expected) => {
    expect(SessionDirectory.projectLabel(makeProject({ name }))).toBe(expected)
  })

  it("mantém agentes primary e all e remove ocultos e subagentes", () => {
    const primary = makeAgent()
    const all = makeAgent({ id: "all", mode: "all" })
    const agents = Object.freeze([
      primary, all,
      makeAgent({ id: "hidden", hidden: true }),
      makeAgent({ id: "child", mode: "subagent" }),
    ])
    expect(SessionDirectory.visibleRoles(agents)).toEqual([primary, all])
    expect(agents).toHaveLength(4)
    expect(SessionDirectory.visibleRoles([])).toEqual([])
  })

  it("identifica apenas a pasta configurada não vazia", () => {
    const directory = new SessionDirectory([], "/browser")
    expect(directory.isBrowserDirectory("/browser")).toBe(true)
    expect(directory.isBrowserDirectory("/browser/")).toBe(false)
    expect(directory.isBrowserDirectory("")).toBe(false)
    expect(directory.isBrowserDirectory()).toBe(false)
    expect(new SessionDirectory().isBrowserDirectory("/browser")).toBe(false)
    expect(new SessionDirectory([], "").isBrowserDirectory("")).toBe(false)
  })

  it("escolhe o agente do navegador somente se visível na pasta configurada", () => {
    const directory = new SessionDirectory([], "/browser")
    const browser = makeAgent({ id: BROWSER_AGENT_ID })
    expect(directory.defaultRoleFor("/browser", [makeAgent(), browser])).toBe(BROWSER_AGENT_ID)
    expect(directory.defaultRoleFor("/browser", [makeAgent()])).toBe("")
    expect(directory.defaultRoleFor("/browser", [])).toBe("")
    expect(directory.defaultRoleFor("/browser", [{ ...browser, hidden: true }])).toBe("")
    expect(directory.defaultRoleFor("/browser", [{ ...browser, mode: "subagent" }])).toBe("")
    expect(directory.defaultRoleFor("/other", [browser])).toBe("")
    expect(directory.defaultRoleFor(undefined, [browser])).toBe("")
  })

  it("deduplica caminhos, exclui a pasta configurada e remove grupos vazios", () => {
    const projects = Object.freeze([
      makeProject({ name: " Alpha ", sandboxes: ["/alpha", "/worktree", "/worktree", "/browser"] }),
      makeProject({ id: "browser", canonical: "/browser", sandboxes: ["/browser"] }),
      makeProject({ id: "beta", canonical: "/beta" }),
    ])
    const directory = new SessionDirectory(projects, "/browser")
    const expected = [
      { id: "alpha", label: "Alpha", paths: ["/alpha", "/worktree"] },
      { id: "beta", label: "/beta", paths: ["/beta"] },
    ]
    expect(directory.locationGroups()).toEqual(expected)
    directory.locationGroups()[0].paths.push("/unrelated")
    expect(directory.locationGroups()).toEqual(expected)
    expect(projects[0].sandboxes).toEqual(["/alpha", "/worktree", "/worktree", "/browser"])
    expect(new SessionDirectory().locationGroups()).toEqual([])
  })

  describe("groupSessions", () => {
    const directory = new SessionDirectory([
      makeProject({ name: "Alpha" }),
      makeProject({ id: "beta", canonical: "/beta", name: "Beta" }),
    ], "/browser")
    const sessions = Object.freeze([
      makeSession({ id: "beta-new", title: "Review", projectID: "beta", location: { directory: "/beta" }, time: { created: 1, updated: 5 } }),
      makeSession({ id: "alpha", title: "Fix login", projectID: "alpha", location: { directory: "/alpha" }, time: { created: 1, updated: 4 } }),
      makeSession({ id: "browser", title: "Browse", projectID: "alpha", location: { directory: "/browser" }, time: { created: 1, updated: 3 } }),
      makeSession({ id: "beta-old", title: "Fix logout", projectID: "beta", location: { directory: "/beta/worktree" }, time: { created: 1, updated: 2 } }),
      makeSession({ id: "unlocated", title: "Detached", projectID: "", location: undefined, time: { created: 1, updated: 1 } }),
    ])

    it("agrupa projetos por primeira aparição e preserva a ordem das sessões", () => {
      const result = directory.groupSessions(sessions, query)
      expect(result.groups.map((group) => [group.key, group.label, group.directory, group.items.map((item) => item.id)])).toEqual([
        ["project:beta", "Beta", "/beta", ["beta-new", "beta-old"]],
        ["project:alpha", "Alpha", "/alpha", ["alpha"]],
        ["directory:/browser", "Browser folder", "/browser", ["browser"]],
        ["__ungrouped__", "Browser folder", undefined, ["unlocated"]],
      ])
      expect(result.items).toEqual(directory.filterSessions(sessions, query).items)
      expect(result.projectOptions).toEqual(directory.filterSessions(sessions, query).projectOptions)
      expect(result.groups[0].items[0]).toBe(result.items[0])
      expect(sessions.map((session) => session.id)).toEqual(["beta-new", "alpha", "browser", "beta-old", "unlocated"])
    })

    it("agrupa a pasta do navegador separadamente do projeto associado", () => {
      const browser = makeSession({ id: "browser-second", projectID: "beta", location: { directory: "/browser" } })
      const { groups } = directory.groupSessions([...sessions, browser], { ...query, projectKey: "directory:/browser" })
      expect(groups).toHaveLength(1)
      expect(groups[0]).toMatchObject({ key: "directory:/browser", label: "Browser folder", directory: "/browser" })
      expect(groups[0].items.map((item) => item.id)).toEqual(["browser", "browser-second"])
    })

    it("aplica busca antes de agrupar sem limitar opções de projeto", () => {
      const result = directory.groupSessions(sessions, { ...query, search: "fix" })
      expect(result.groups.map((group) => [group.key, group.items.map((item) => item.id)])).toEqual([
        ["project:alpha", ["alpha"]],
        ["project:beta", ["beta-old"]],
      ])
      expect(result.projectOptions).toEqual(directory.filterSessions(sessions, query).projectOptions)
    })

    it("combina busca e chave de projeto e omite grupos vazios", () => {
      const result = directory.groupSessions(sessions, { ...query, search: "fix", projectKey: "project:beta" })
      expect(result.groups.map((group) => group.key)).toEqual(["project:beta"])
      expect(result.groups[0].items.map((item) => item.id)).toEqual(["beta-old"])
      expect(directory.groupSessions(sessions, { ...query, projectKey: "project:absent" }).groups).toEqual([])
      expect(new SessionDirectory().groupSessions([], query)).toEqual({ groups: [], items: [], projectOptions: [] })
    })
  })

  describe("filterSessions", () => {
    const projects = [
      makeProject({ name: "Zulu" }),
      makeProject({ id: "beta", canonical: "/beta", name: "Alpha" }),
    ]
    const directory = new SessionDirectory(projects, "/browser")
    const sessions = Object.freeze([
      makeSession({ id: "title", title: "  Fix Login  ", projectID: "alpha", location: { directory: "/worktrees/one" } }),
      makeSession({ id: "project", title: "Review", projectID: "beta", location: { directory: "/beta" } }),
      makeSession({ id: "browser", title: "Browse", projectID: "alpha", location: { directory: "/browser" } }),
      makeSession({ id: "unknown", title: "Unknown", projectID: "missing", location: { directory: "/unknown" } }),
      makeSession({ id: "directory", title: "Detached", projectID: "", location: { directory: "/detached" } }),
      makeSession({ id: "no-location", title: "Nowhere", projectID: "", location: undefined }),
      makeSession({ id: "missing-location", title: "Lost", projectID: "unlisted", location: undefined }),
    ])

    it.each([
      ["  FIX LOGIN  ", ["title"]],
      ["zUlU", ["title"]],
      ["WORKTREES/ONE", ["title"]],
      ["BROWSER FOLDER", ["browser"]],
      ["unknown", ["unknown"]],
      ["no match", []],
    ])("busca título, projeto e diretório: %s", (search, ids) => {
      expect(directory.filterSessions(sessions, { ...query, search }).items.map((item) => item.id)).toEqual(ids)
    })

    it("preserva ordem, dados da sessão e agrupamento de cada origem", () => {
      const { items } = directory.filterSessions(sessions, query)
      expect(items.map((item) => [item.id, item.projectKey, item.projectLabel])).toEqual([
        ["title", "project:alpha", "Zulu"],
        ["project", "project:beta", "Alpha"],
        ["browser", "directory:/browser", "Browser folder"],
        ["unknown", "project:missing", "/unknown"],
        ["directory", "directory:/detached", "/detached"],
        ["no-location", "", undefined],
        ["missing-location", "project:unlisted", undefined],
      ])
      expect(items[0]).toEqual({
        id: "title", title: "Fix Login", projectKey: "project:alpha",
        projectLabel: "Zulu", directory: "/worktrees/one", session: sessions[0],
      })
      expect(items[0].session).toBe(sessions[0])
      expect(sessions[0].title).toBe("  Fix Login  ")
    })

    it.each([
      ["project:alpha", ["title"]],
      ["directory:/browser", ["browser"]],
      ["directory:/detached", ["directory"]],
      ["project:missing", ["unknown"]],
      ["project:absent", []],
    ])("filtra pela chave %s", (projectKey, ids) => {
      expect(directory.filterSessions(sessions, { ...query, projectKey }).items.map((item) => item.id)).toEqual(ids)
    })

    it("combina os filtros sem limitar as opções de projeto", () => {
      const result = directory.filterSessions(sessions, { ...query, search: "login", projectKey: "project:beta" })
      expect(result.items).toEqual([])
      expect(result.projectOptions).toEqual([
        { key: "directory:/detached", label: "/detached" },
        { key: "project:missing", label: "/unknown" },
        { key: "project:beta", label: "Alpha" },
        { key: "directory:/browser", label: "Browser folder" },
        { key: "project:alpha", label: "Zulu" },
      ])
    })

    it("semeia opções mesmo sem sessões e retorna coleções independentes", () => {
      const expected = [
        { key: "project:beta", label: "Alpha" },
        { key: "project:alpha", label: "Zulu" },
      ]
      expect(directory.filterSessions([], query)).toEqual({ items: [], projectOptions: expected })
      directory.filterSessions([], query).projectOptions[0].label = "Changed"
      expect(directory.filterSessions([], query).projectOptions).toEqual(expected)
      expect(new SessionDirectory().filterSessions([], query)).toEqual({ items: [], projectOptions: [] })
    })

    it("usa o locale na busca e o fallback traduzido de títulos vazios", () => {
      const untitled = makeSession({ id: "ses_123456", title: "   ", projectID: "", location: undefined })
      expect(directory.filterSessions([untitled], { ...query, search: "Session", locale: "en" }).items[0].title).toBe("Session 123456")
      expect(directory.filterSessions([untitled], { ...query, search: "session", locale: "en" }).items[0].title).toBe("Session 123456")
      const turkish = makeSession({ title: "ISTANBUL", projectID: "", location: undefined })
      expect(directory.filterSessions([turkish], { ...query, search: "ıstanbul", locale: "tr" }).items).toHaveLength(1)
    })
  })
})
