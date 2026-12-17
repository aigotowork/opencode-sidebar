import { currentTheme, type ResolvedTheme } from "../shared/theme"

export interface MermaidRenderResult {
  readonly svg: string
}

export interface MermaidEngine {
  initialize(config: Record<string, unknown>): void
  render(id: string, definition: string): Promise<{ svg: string }>
}

const MAX_CACHE_ENTRIES = 64

const LIGHT_VARS = {
  fontFamily: "Inter, -apple-system, BlinkMacSystemFont, PingFang SC, Segoe UI, sans-serif",
  fontSize: "13px",
  primaryColor: "#f3f4f6",
  primaryTextColor: "#111827",
  primaryBorderColor: "#d1d5db",
  lineColor: "#6b7280",
  secondaryColor: "#eff6ff",
  tertiaryColor: "#ffffff",
  background: "#ffffff",
  mainBkg: "#f9fafb",
  nodeBorder: "#cbd5e1",
  clusterBkg: "#f8fafc",
  clusterBorder: "#e2e8f0",
  edgeLabelBackground: "#ffffff",
}

const DARK_VARS = {
  fontFamily: "Inter, -apple-system, BlinkMacSystemFont, PingFang SC, Segoe UI, sans-serif",
  fontSize: "13px",
  primaryColor: "#1f232c",
  primaryTextColor: "#f3f4f6",
  primaryBorderColor: "#374151",
  lineColor: "#9ca3af",
  secondaryColor: "#1e293b",
  tertiaryColor: "#171a21",
  background: "#171a21",
  mainBkg: "#1f232c",
  nodeBorder: "#4b5563",
  clusterBkg: "#14171d",
  clusterBorder: "#374151",
  edgeLabelBackground: "#171a21",
}

/**
 * Lazy-loading Mermaid SVG renderer with strict security, theme awareness,
 * bounded LRU cache and clean error handling (no orphaned DOM error nodes).
 */
export class MermaidRenderer {
  private enginePromise: Promise<MermaidEngine> | null = null
  private initializedTheme: ResolvedTheme | null = null
  private counter = 0
  private readonly cache = new Map<string, string>()

  constructor(private readonly loadEngine: () => Promise<MermaidEngine> = defaultLoadEngine) {}

  private cacheKey(source: string, theme: ResolvedTheme): string {
    return `${theme}:${source.trim()}`
  }

  getCached(source: string, theme: ResolvedTheme = currentTheme()): string | null {
    return this.cache.get(this.cacheKey(source, theme)) ?? null
  }

  async render(source: string, theme: ResolvedTheme = currentTheme()): Promise<MermaidRenderResult> {
    const normalized = source.trim()
    if (!normalized) throw new Error("Empty Mermaid diagram")

    const key = this.cacheKey(normalized, theme)
    const cached = this.cache.get(key)
    if (cached) {
      this.cache.delete(key)
      this.cache.set(key, cached)
      return { svg: cached }
    }

    const engine = await this.getEngine(theme)
    const id = `mermaid-diagram-${++this.counter}`
    try {
      const result = await engine.render(id, normalized)
      const svg = result.svg
      this.remember(key, svg)
      return { svg }
    } finally {
      if (typeof document !== "undefined") {
        document.getElementById(`d${id}`)?.remove()
      }
    }
  }

  clearCache(): void {
    this.cache.clear()
  }

  private async getEngine(theme: ResolvedTheme): Promise<MermaidEngine> {
    if (!this.enginePromise) {
      this.enginePromise = this.loadEngine()
    }
    const engine = await this.enginePromise
    if (this.initializedTheme !== theme) {
      engine.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        suppressErrorRendering: true,
        theme: "base",
        themeVariables: theme === "dark" ? DARK_VARS : LIGHT_VARS,
      })
      this.initializedTheme = theme
    }
    return engine
  }

  private remember(key: string, svg: string): void {
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldest = this.cache.keys().next().value
      if (oldest !== undefined) this.cache.delete(oldest)
    }
    this.cache.set(key, svg)
  }
}

async function defaultLoadEngine(): Promise<MermaidEngine> {
  const mod = await import("mermaid")
  return mod.default as unknown as MermaidEngine
}

export const mermaidRenderer = new MermaidRenderer()
