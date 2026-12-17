import { useEffect, useRef, useState } from "react"
import type { PermissionDecision, PermissionRequest } from "../shared/types"
import { CheckIcon, XIcon } from "./icons"
import { Button } from "./ui"
import { useI18n } from "../shared/i18n/react"

interface Props {
  request: PermissionRequest
  /** Nome da sessão de origem quando o pedido não é da conversa exibida. */
  sessionLabel?: string
  onDecision: (decision: PermissionDecision) => void
}

export function PermissionCard({ request, sessionLabel, onDecision }: Props) {
  const { t } = useI18n()
  const dialogRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const onDecisionRef = useRef(onDecision)

  useEffect(() => {
    onDecisionRef.current = onDecision
  }, [onDecision])

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null
    headingRef.current?.focus()

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault()
        onDecisionRef.current({ allowed: false })
      }
      if (event.key === "Tab") {
        const focusable = Array.from(
          dialogRef.current?.querySelectorAll<HTMLElement>(
            'button:not([disabled]), summary, a[href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
          ) ?? [],
        ).filter((element) => element.tagName === "SUMMARY" || !element.closest("details:not([open])"))
        const first = focusable[0]
        const last = focusable.at(-1)
        if (!first || !last) {
          event.preventDefault()
        } else if (event.shiftKey && (document.activeElement === first || document.activeElement === headingRef.current)) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    window.addEventListener("keydown", onKey)
    return () => {
      window.removeEventListener("keydown", onKey)
      if (previousFocus?.isConnected) previousFocus.focus()
    }
  }, [])

  const isPlan = request.kind === "plan"
  const isDomain = request.kind === "domain"
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    if (!request.expiresAt) return
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [request.expiresAt])

  const remainingSeconds = request.expiresAt
    ? Math.max(0, Math.ceil((request.expiresAt - now) / 1000))
    : null

  return (
    <div
      ref={dialogRef}
      className="permission-card"
      role="dialog"
      aria-modal="true"
      aria-label={t("permission.title")}
    >
      {request.host || remainingSeconds !== null ? (
        <div className="permission-host">
          {request.host ? <span title={sessionLabel}>{request.host}</span> : <span />}
          {remainingSeconds !== null ? (
            <span className="permission-countdown" aria-live="off">
              {t("permission.expiresIn", { seconds: remainingSeconds })}
            </span>
          ) : null}
        </div>
      ) : null}

      <h3 ref={headingRef} tabIndex={-1}>{request.kind === "submission" ? request.title : request.detail && !isPlan ? request.detail : request.title}</h3>
      {request.kind === "submission" && request.detail ? <p>{request.detail}</p> : null}

      {isPlan && request.plan ? (
        <>
          <div className="chips">
            {request.plan.domains.map((domain) => (
              <span className="chip" key={domain}>
                {domain}
              </span>
            ))}
          </div>
          <ol className="plan-list">
            {request.plan.approach.map((step, index) => (
              <li key={index}>{step}</li>
            ))}
          </ol>
        </>
      ) : null}

      {request.screenshot ? <img src={`data:image/png;base64,${request.screenshot}`} alt={t("permission.screenshotAlt")} /> : null}
      {request.text ? <div className="permission-preview">{request.text}</div> : null}

      {isDomain && request.fromDomain && request.toDomain ? (
        <div className="permission-host">
          {request.fromDomain} → {request.toDomain}
        </div>
      ) : null}

      <div className="permission-actions">
        {isPlan || isDomain ? (
          <>
            <div className="row">
              <Button onClick={() => onDecision({ allowed: false })}>
                <XIcon size={15} /> {t("permission.deny")}
              </Button>
              <Button variant="primary" onClick={() => onDecision({ allowed: true, scope: "site" })}>
                <CheckIcon size={15} /> {isPlan ? t("permission.approvePlan") : t("permission.allow")}
              </Button>
            </div>
            {isDomain ? (
              <details className="permission-more"><summary>{t("permission.scopeLabel")}</summary>
              <Button onClick={() => onDecision({ allowed: true, scope: "always" })}>
                {t("permission.allowAlwaysDomain", { domain: request.toDomain ?? "" })}
              </Button>
              </details>
            ) : null}
          </>
        ) : (
          <>
            <div className="permission-main-actions">
              <Button onClick={() => onDecision({ allowed: false })}>
                {t("permission.denyAction")}
              </Button>
              <Button variant="primary" onClick={() => onDecision({ allowed: true, scope: "once" })}>
                {t("permission.allowOnce")}
              </Button>
            </div>
            {request.kind !== "submission" ? <details className="permission-more">
              <summary>{t("permission.scopeLabel")}</summary>
              <div className="permission-scope-actions">
                <Button onClick={() => onDecision({ allowed: true, scope: "site" })}>{t("permission.allowSession")}</Button>
                <Button onClick={() => onDecision({ allowed: true, scope: "always" })}>{t("permission.allowAlways", { host: request.host ?? "" })}</Button>
              </div>
            </details> : null}
          </>
        )}
      </div>

    </div>
  )
}
