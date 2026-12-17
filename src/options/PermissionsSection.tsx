import type { PermissionMode } from "../shared/types"
import { Select } from "../components/ui"
import { useI18n } from "../shared/i18n/react"

interface Props {
  mode: PermissionMode
  timeoutSeconds: number
  allowText: string
  denyText: string
  onModeChange: (mode: PermissionMode) => void
  onTimeoutChange: (seconds: number) => void
  onAllowTextChange: (text: string) => void
  onDenyTextChange: (text: string) => void
}

export function PermissionsSection({
  mode,
  timeoutSeconds,
  allowText,
  denyText,
  onModeChange,
  onTimeoutChange,
  onAllowTextChange,
  onDenyTextChange,
}: Props) {
  const { t } = useI18n()
  const modes = [
    ["ask", t("options.mode.ask"), t("options.mode.askHint")],
    ["allow", t("options.mode.allow"), t("options.mode.allowHint")],
    ["deny", t("options.mode.deny"), t("options.mode.denyHint")],
  ] as const

  return (
    <section className="card" id="options-access">
      <h2>{t("options.permissions")}</h2>
      <p className="desc">{t("options.permissionsHint")}</p>
      <div className="radio-row">
        {modes.map(([value, label, description]) => (
          <label key={value}>
            <input
              type="radio"
              name="permission-mode"
              checked={mode === value}
              onChange={() => onModeChange(value)}
            />
            <span>
              <strong>{label}</strong>
              <br />
              <span className="desc">{description}</span>
            </span>
          </label>
        ))}
      </div>
      {mode === "allow" ? (
        <p className="permission-warning" role="note">
          {t("options.mode.allowWarning")}
        </p>
      ) : null}
      <div className="field">
        <label htmlFor="timeout">{t("options.timeout")}</label>
        <Select
          id="timeout"
          value={timeoutSeconds}
          onChange={(event) => onTimeoutChange(Number(event.target.value))}
        >
          <option value={30}>{t("options.timeout.30")}</option>
          <option value={60}>{t("options.timeout.60")}</option>
          <option value={120}>{t("options.timeout.120")}</option>
          <option value={300}>{t("options.timeout.300")}</option>
        </Select>
      </div>
      <div className="field">
        <label htmlFor="allow">{t("options.allowList")}</label>
        <textarea
          id="allow"
          className="textarea"
          value={allowText}
          onChange={(event) => onAllowTextChange(event.target.value)}
          placeholder={"github.com\nexample.com"}
          spellCheck={false}
        />
      </div>
      <div className="field">
        <label htmlFor="deny">{t("options.denyList")}</label>
        <textarea
          id="deny"
          className="textarea"
          value={denyText}
          onChange={(event) => onDenyTextChange(event.target.value)}
          placeholder="banco.com"
          spellCheck={false}
        />
      </div>
      <details className="options-details">
        <summary>{t("options.security")}</summary>
        <p className="desc">{t("options.securityHint")}</p>
      </details>
    </section>
  )
}
