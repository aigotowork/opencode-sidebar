import { useEffect, useRef, useState } from "react"
import { Brain, Check, Copy } from "lucide-react"
import { ChevronIcon, XIcon } from "../components/icons"
import { IconButton } from "../components/ui"
import { useI18n } from "../shared/i18n/react"
import type { ReasoningStep } from "./runActivity"

export function ReasoningRunSummary({
  steps,
  streaming = false,
  onOpen,
}: {
  steps: readonly ReasoningStep[]
  streaming?: boolean
  onOpen: () => void
}) {
  const { t } = useI18n()
  if (!steps.length) return null

  return (
    <button
      type="button"
      className={`tool-run-trigger reasoning-run-trigger${streaming ? " is-streaming" : ""}`}
      aria-haspopup="dialog"
      onClick={onOpen}
    >
      <Brain size={13} aria-hidden="true" />
      <span>{t("chat.reasoningSteps", { count: steps.length })}</span>
      {streaming ? <span className="reasoning-run-pulse" aria-hidden="true" /> : null}
      <ChevronIcon size={12} aria-hidden="true" />
    </button>
  )
}

export function ReasoningModal({
  steps,
  title,
  onClose,
}: {
  steps: readonly ReasoningStep[]
  title: string
  onClose: () => void
}) {
  const { t } = useI18n()
  const [copiedID, setCopiedID] = useState<string | null>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const onCloseRef = useRef(onClose)

  useEffect(() => {
    onCloseRef.current = onClose
  }, [onClose])

  useEffect(() => {
    closeRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseRef.current()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  async function copyStep(step: ReasoningStep) {
    try {
      await navigator.clipboard.writeText(step.text)
      setCopiedID(step.id)
      setTimeout(() => setCopiedID((current) => (current === step.id ? null : current)), 1600)
    } catch {
      // Clipboard access may be denied in restricted contexts.
    }
  }

  return (
    <div
      className="tools-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="tools-modal reasoning-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="tools-modal-head">
          <Brain size={14} aria-hidden="true" />
          <strong>{title}</strong>
          <span className="tools-modal-count">
            {steps.length > 1 ? t("chat.reasoningStepCount", { count: steps.length }) : null}
          </span>
          <span className="spacer" />
          <IconButton
            ref={closeRef}
            type="button"
            onClick={onClose}
            title={t("common.close")}
            aria-label={t("common.close")}
          >
            <XIcon size={14} />
          </IconButton>
        </div>

        <div className="tools-modal-list reasoning-modal-list">
          {steps.map((step) => (
            <section className="reasoning-step-card" key={step.id}>
              <div className="reasoning-step-head">
                <span className="reasoning-step-badge">
                  {steps.length > 1 ? t("chat.reasoningStepLabel", { index: step.step }) : t("chat.reasoning")}
                </span>
                <span className="spacer" />
                <IconButton
                  type="button"
                  className="reasoning-copy-btn"
                  onClick={() => void copyStep(step)}
                  title={copiedID === step.id ? t("media.copied") : t("media.copySource")}
                  aria-label={copiedID === step.id ? t("media.copied") : t("media.copySource")}
                >
                  {copiedID === step.id ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                </IconButton>
              </div>
              <div className="reasoning-step-body">{step.text}</div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
