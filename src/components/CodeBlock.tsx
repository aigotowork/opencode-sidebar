import { useState, type ReactNode } from "react"
import { Check, Copy } from "lucide-react"
import { IconButton } from "./ui"
import { useI18n } from "../shared/i18n/react"

interface Props {
  language?: string
  code: string
  children: ReactNode
}

export function CodeBlock({ language, code, children }: Props) {
  const { t } = useI18n()
  const [copied, setCopied] = useState(false)
  const label = language?.trim() || t("media.code")

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1600)
    } catch {
      // Ignore clipboard permission denial.
    }
  }

  return (
    <div className="code-block-card">
      <div className="code-block-toolbar">
        <span className="code-block-lang">{label}</span>
        <span className="spacer" />
        <IconButton
          type="button"
          className="code-block-copy"
          onClick={() => void handleCopy()}
          title={copied ? t("media.copied") : t("media.copyCode")}
          aria-label={copied ? t("media.copied") : t("media.copyCode")}
        >
          {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
        </IconButton>
      </div>
      <pre className="code-block-pre">{children}</pre>
    </div>
  )
}
