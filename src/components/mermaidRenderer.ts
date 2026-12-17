export interface MermaidRenderResult {
  readonly svg: string
}

export interface MermaidEngine {
  initialize(config: Record<string, unknown>): void
  render(id: string, definition: string): Promise<{ svg: string }>
}

const MAX_CACHE_ENTRIES = 64

/**
 * Lazy-loading Mermaid SVG renderer with strict security, bounded LRU cache
 * and clean error handling (no orphaned DOM error nodes).
 */
export class MermaidRenderer {
  private enginePromise: Promise<MermaidEngine> | null = null
  private initialized = false
  private counter = 0
  private readonly cache = new Map<string, string>()

  constructor(private readonly loadEngine: () => Promise<MermaidEngine> = defaultLoadEngine) {}

  getCached(source: string): string | null {
    const key = source.trim()
    return this.cache.get(key) ?? null
  }

  async render(source: string): Promise<MermaidRenderResult> {
    const normalized = source.trim()
    if (!normalized) throw new Error("Empty Mermaid diagram")

    const cached = this.cache.get(normalized)
    if (cached) {
      this.cache.delete(normalized)
      this.cache.set(normalized, cached)
      return { svg: cached }
    }

    const engine = await this.getEngine()
    const id = `mermaid-diagram-${++this.counter}`
    try {
      const result = await engine.render(id, normalized)
      const svg = result.svg
      this.remember(normalized, svg)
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

  private async getEngine(): Promise<MermaidEngine> {
    if (!this.enginePromise) {
      this.enginePromise = this.loadEngine()
    }
    const engine = await this.enginePromise
    if (!this.initialized) {
      engine.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        suppressErrorRendering: true,
        theme: "base",
        themeVariables: {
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
        },
      })
      this.initialized = true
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
