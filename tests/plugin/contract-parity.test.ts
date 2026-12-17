import { readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { ToolRegistry } from "../../src/background/tools/registry"
import { tabsTools } from "../../src/background/tools/tabs"
import { pageTools } from "../../src/background/tools/page"
import { computerTools } from "../../src/background/tools/computer"
import { planTools } from "../../src/background/tools/plan"
import { uploadTools } from "../../src/background/tools/upload"
import { gifTools } from "../../src/background/tools/gif"
import { Recording } from "../../src/background/recording"
import { Cdp } from "../../src/background/cdp"
import { en } from "../../src/shared/i18n/en"
import { TOOLS as OPTIONS_TOOLS } from "../../src/options/settingsDraft"

const ROOT = path.resolve(import.meta.dirname, "../..")

function read(rel: string): string {
  return readFileSync(path.join(ROOT, rel), "utf8")
}

describe("Agent & Relay tool contract parity", () => {
  it("keeps relay tools, background registry, SKILL.md and Options UI in exact sync", () => {
    const relaySrc = read("plugin/browser-relay.ts")
    const skillSrc = read("plugin/skills/browser-relay/SKILL.md")

    const toolsBlock = /const tools: ToolSpec\[\] = \[([\s\S]*?)\]\n\n\/\*\*/.exec(relaySrc)?.[1] ?? ""
    expect(toolsBlock).not.toBe("")

    const relaySpecs: Array<{ exposed: string; wire: string }> = []
    for (const match of toolsBlock.matchAll(/\n\s{4}name:\s*"([a-z0-9_]+)"(?:,\n\s{4}wire:\s*"([a-z0-9_]+)")?/g)) {
      const name = match[1]
      const wire = match[2] ?? name
      relaySpecs.push({ exposed: `browser_${name}`, wire })
    }
    expect(relaySpecs).toHaveLength(18)

    const registry = new ToolRegistry([
      tabsTools,
      pageTools,
      computerTools,
      planTools,
      uploadTools,
      gifTools(new Recording(new Cdp())),
    ])
    const registryWires = registry.list()
    const relayWires = relaySpecs.map((item) => item.wire).sort()
    expect(relayWires).toEqual(registryWires)

    const skillTools = [...new Set([...skillSrc.matchAll(/`(browser_[a-z0-9_]+)`/g)].map((m) => m[1]))].sort()
    const relayExposed = relaySpecs.map((item) => item.exposed).sort()
    expect(skillTools).toEqual(relayExposed)

    const optionsTools = [...OPTIONS_TOOLS].sort()
    expect(optionsTools).toEqual(registryWires)

    for (const wire of optionsTools) {
      const key = `options.tool.${wire}` as keyof typeof en
      expect(typeof en[key]).toBe("string")
    }
  })

  it("keeps model-facing relay and tool errors in English", () => {
    const relaySrc = read("plugin/browser-relay.ts")
    const computerSrc = read("src/background/tools/computer.ts")
    const ptErrors = /Falha no hover|Informe `text`|A extensão não respondeu|O plugin do OpenCode foi encerrado|Template do agente não encontrado/
    expect(relaySrc).not.toMatch(ptErrors)
    expect(computerSrc).not.toMatch(ptErrors)
  })
})
