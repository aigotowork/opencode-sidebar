import { useState } from "react"
import type { RelayState } from "../shared/types"
import { describeRelay } from "../components/relayStatus"
import { Copy } from "lucide-react"
import { CheckIcon, RefreshIcon, TerminalIcon } from "../components/icons"
import { Button, IconButton, Input } from "../components/ui"
import { useI18n } from "../shared/i18n/react"

interface Props {
  relay: RelayState
  error?: string | null
  busy: boolean
  onPair: (link: string) => Promise<void>
  onReconnect: () => void
}

const PAIR_COMMAND = "opencode pair"
const PLUGIN_COMMAND = "cp plugin/browser-relay.ts ~/.config/opencode/plugins/"

export function Onboarding({ relay, error, busy, onPair, onReconnect }: Props) {
  const { t } = useI18n()
  const [link, setLink] = useState("")
  const [copied, setCopied] = useState<string | null>(null)

  async function copy(value: string, key: string) {
    try {
      await navigator.clipboard.writeText(value)
      setCopied(key)
      setTimeout(() => setCopied(null), 1500)
    } catch {
      // clipboard may be blocked
    }
  }

  return (
    <div className="onboarding">
      <div className="onboarding-title">
        <TerminalIcon size={16} />
        <h1>{t("onboarding.title")}</h1>
      </div>

      <div className="onboarding-command">
        <span className="label">{t("onboarding.step1")}</span>
        <div className="code-line" style={{ marginTop: 6 }}>
          <code>{PAIR_COMMAND}</code>
          <IconButton onClick={() => void copy(PAIR_COMMAND, "pair")} title={t("app.copyCommand")}>
            {copied === "pair" ? <CheckIcon size={14} /> : <Copy size={14} aria-hidden="true" />}
          </IconButton>
        </div>
      </div>

      <div className="field onboarding-pair">
        <label htmlFor="pair-link">{t("onboarding.pairLabel")}</label>
        <Input
          id="pair-link"
          value={link}
          onChange={(event) => setLink(event.target.value)}
          placeholder="http://127.0.0.1:49374/auth/connect/..."
          spellCheck={false}
          onKeyDown={(event) => {
            if (event.key === "Enter" && link.trim() && !busy) void onPair(link.trim())
          }}
        />
        {error ? <div className="error-banner">{error}</div> : null}
        <Button variant="primary" disabled={busy || !link.trim()} onClick={() => void onPair(link.trim())}>
          {busy ? t("onboarding.pairBusy") : t("onboarding.pairAction")}
        </Button>
      </div>

      <details className="onboarding-plugin-disclosure">
        <summary style={{ cursor: "pointer", fontWeight: 600, fontSize: 13 }}>
          {t("onboarding.plugin.title")}
        </summary>
        <div style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 10 }}>
          <p className="desc">{t("onboarding.plugin.body")}</p>
          <div className="code-line">
            <code>{PLUGIN_COMMAND}</code>
            <IconButton onClick={() => void copy(PLUGIN_COMMAND, "plugin")} title={t("app.copyCommand")}>
              {copied === "plugin" ? <CheckIcon size={14} /> : <Copy size={14} aria-hidden="true" />}
            </IconButton>
          </div>
          <div className="status-line">
            <div className="status-detail">
              <span className={`dot ${relay.connected ? "ok" : "warn"}`} />
              <span className="status-label">
                {relay.connected ? t("onboarding.plugin.connected") : describeRelay(relay)}
              </span>
            </div>
            <Button size="sm" onClick={onReconnect}>
              <RefreshIcon size={13} /> {t("onboarding.plugin.reconnect")}
            </Button>
          </div>
        </div>
      </details>
    </div>
  )
}
