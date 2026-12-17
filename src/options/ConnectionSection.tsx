import type { AppSnapshot, OpencodeConfig } from "../shared/types"
import { RefreshIcon } from "../components/icons"
import { Button, Input } from "../components/ui"
import { describeRelay } from "../components/relayStatus"
import { useI18n } from "../shared/i18n/react"
import { describeConnection } from "./settingsDraft"

interface Props {
  snapshot: AppSnapshot
  config: OpencodeConfig | null
  link: string
  busy: boolean
  saving: boolean
  onLinkChange: (value: string) => void
  onPair: () => void
  onUnpair: () => void
  onReconnectBackend: () => void
  onReconnectRelay: () => void
}

export function ConnectionSection({
  snapshot,
  config,
  link,
  busy,
  saving,
  onLinkChange,
  onPair,
  onUnpair,
  onReconnectBackend,
  onReconnectRelay,
}: Props) {
  const { t, locale } = useI18n()
  const apiDot =
    snapshot.connection.phase === "online"
      ? "ok"
      : snapshot.connection.phase === "offline"
        ? "err"
        : "warn"

  return (
    <section className="card" id="options-connection">
      <h2>{t("options.connection")}</h2>
      <div className="status-line">
        <div className="status-detail">
          <span className={`dot ${apiDot}`} />
          <span className="status-label">
            {t("options.api", { state: describeConnection(snapshot.connection, t) })}
          </span>
        </div>
        {config ? (
          <Button size="sm" onClick={onReconnectBackend}>
            <RefreshIcon size={13} /> {t("options.reconnect")}
          </Button>
        ) : null}
      </div>
      <div className="status-line">
        <div className="status-detail">
          <span className={`dot ${snapshot.relay.connected ? "ok" : "warn"}`} />
          <span className="status-label">
            {t("options.tools", { state: describeRelay(snapshot.relay, locale) })}
          </span>
        </div>
        <Button size="sm" onClick={onReconnectRelay}>
          <RefreshIcon size={13} /> {t("options.reconnectPlugin")}
        </Button>
      </div>
      {config ? (
        <>
          <dl className="kv">
            <dt>{t("options.server")}</dt>
            <dd>{config.baseUrl}</dd>
            <dt>{t("options.token")}</dt>
            <dd>{t("options.tokenHidden", { head: config.token.slice(0, 6), tail: config.token.slice(-4) })}</dd>
          </dl>
          <div className="row">
            <Button variant="danger" disabled={saving} onClick={onUnpair}>
              {t("options.disconnect")}
            </Button>
          </div>
        </>
      ) : (
        <div className="field">
          <label htmlFor="pair">{t("options.pairLabel")}</label>
          <Input
            id="pair"
            value={link}
            onChange={(event) => onLinkChange(event.target.value)}
            placeholder="http://127.0.0.1:49374/auth/connect/..."
            spellCheck={false}
          />
          <div className="row">
            <Button variant="primary" disabled={busy || !link.trim()} onClick={onPair}>
              {busy ? t("options.pairBusy") : t("options.pairAction")}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
