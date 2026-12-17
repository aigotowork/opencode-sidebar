import { useEffect, useState } from "react"
import { Check, Code2, Copy, Eye, Maximize2, Workflow } from "lucide-react"
import { IconButton } from "./ui"
import { MediaViewer } from "./MediaViewer"
import { mermaidRenderer, type MermaidRenderer } from "./mermaidRenderer"
import { useI18n } from "../shared/i18n/react"
import { currentTheme, subscribeTheme, type ResolvedTheme } from "../shared/theme"

interface Props {
  code: string
  streaming?: boolean
  renderer?: MermaidRenderer
}

interface RenderState {
  source: string
  svg: string | null
  error: string | null
}

const STREAMING_DEBOUNCE_MS = 260

export function MermaidDiagram({ code, streaming = false, renderer = mermaidRenderer }: Props) {
  const { t } = useI18n()
  const [theme, setTheme] = useState<ResolvedTheme>(() => currentTheme())
  const trimmed = code.trim()
  const cached = renderer.getCached(trimmed, theme)
  const [state, setState] = useState<RenderState | null>(null)
  const [lastGoodSvg, setLastGoodSvg] = useState<string | null>(cached)
  const [showCode, setShowCode] = useState(false)
  const [copied, setCopied] = useState(false)
  const [expanded, setExpanded] = useState(false)

  useEffect(() => subscribeTheme(setTheme), [])

  useEffect(() => {
    if (!trimmed || renderer.getCached(trimmed, theme)) return
    let active = true

    const execute = () => {
      void renderer.render(trimmed, theme).then(
        (result) => {
          if (!active) return
          setLastGoodSvg(result.svg)
          setState({ source: `${theme}:${trimmed}`, svg: result.svg, error: null })
        },
        (reason: unknown) => {
          if (!active) return
          if (streaming) {
            // While streaming, incomplete syntax is expected: avoid flashing an error.
            return
          }
          setState({
            source: `${theme}:${trimmed}`,
            svg: null,
            error: reason instanceof Error ? reason.message : String(reason),
          })
        },
      )
    }

    if (streaming) {
      const timer = setTimeout(execute, STREAMING_DEBOUNCE_MS)
      return () => {
        active = false
        clearTimeout(timer)
      }
    }

    execute()
    return () => {
      active = false
    }
  }, [trimmed, streaming, renderer, theme])

  const renderKey = `${theme}:${trimmed}`
  const currentSvg = cached ?? (state?.source === renderKey ? state.svg : null)
  const svg = currentSvg ?? (streaming ? lastGoodSvg : null)
  const error = streaming || cached ? null : (state?.source === renderKey ? state.error : null)

  async function copySource() {
    try {
      await navigator.clipboard.writeText(trimmed)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Ignore clipboard permission denial.
    }
  }

  const displayCode = showCode || Boolean(error)

  return (
    <div className="mermaid-card">
      <div className="mermaid-toolbar">
        <span className="mermaid-badge">
          <Workflow size={13} aria-hidden="true" />
          {t("media.mermaid")}
        </span>
        <span className="spacer" />
        <IconButton
          type="button"
          className="mermaid-action"
          onClick={() => setShowCode((current) => !current)}
          disabled={Boolean(error)}
          title={displayCode ? t("media.viewDiagram") : t("media.viewCode")}
          aria-label={displayCode ? t("media.viewDiagram") : t("media.viewCode")}
        >
          {displayCode ? <Eye size={13} aria-hidden="true" /> : <Code2 size={13} aria-hidden="true" />}
        </IconButton>
        <IconButton
          type="button"
          className="mermaid-action"
          onClick={() => void copySource()}
          title={copied ? t("media.copied") : t("media.copySource")}
          aria-label={copied ? t("media.copied") : t("media.copySource")}
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
        </IconButton>
        {svg ? (
          <IconButton
            type="button"
            className="mermaid-action"
            onClick={() => setExpanded(true)}
            title={t("media.expand")}
            aria-label={t("media.expand")}
          >
            <Maximize2 size={13} aria-hidden="true" />
          </IconButton>
        ) : null}
      </div>

      {error ? (
        <div className="mermaid-fallback">
          <div className="mermaid-error" role="status">{t("media.renderError")}</div>
          <pre><code>{trimmed}</code></pre>
        </div>
      ) : displayCode ? (
        <pre className="mermaid-source"><code>{trimmed}</code></pre>
      ) : svg ? (
        <div
          className="mermaid-stage"
          role="button"
          tabIndex={0}
          aria-label={t("media.expand")}
          onClick={() => setExpanded(true)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault()
              setExpanded(true)
            }
          }}
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="mermaid-loading" role="status">{t("media.rendering")}</div>
      )}

      {expanded && svg ? (
        <MediaViewer
          target={{ kind: "svg", svg, title: t("media.mermaid"), sourceCode: trimmed }}
          onClose={() => setExpanded(false)}
        />
      ) : null}
    </div>
  )
}
