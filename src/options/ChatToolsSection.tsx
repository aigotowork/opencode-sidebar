import { Select } from "../components/ui"
import { useI18n } from "../shared/i18n/react"
import { TOOLS, type ToolDisplayMode } from "./settingsDraft"

interface Props {
  toolDisplay: ToolDisplayMode
  onToolDisplayChange: (value: ToolDisplayMode) => void
}

export function ChatToolsSection({ toolDisplay, onToolDisplayChange }: Props) {
  const { t } = useI18n()
  return (
    <section className="card" id="options-chat">
      <h2>{t("options.chat")}</h2>
      <div className="field">
        <label htmlFor="tool-display">{t("options.toolDisplay")}</label>
        <Select
          id="tool-display"
          value={toolDisplay}
          onChange={(event) => onToolDisplayChange(event.target.value as ToolDisplayMode)}
        >
          <option value="grouped">{t("options.toolDisplay.grouped")}</option>
          <option value="rows">{t("options.toolDisplay.rows")}</option>
          <option value="full">{t("options.toolDisplay.full")}</option>
          <option value="hidden">{t("options.toolDisplay.hidden")}</option>
        </Select>
        <p className="desc">{t("options.toolDisplayHint")}</p>
      </div>
      <details className="options-details">
        <summary>{t("options.browserTools")}</summary>
        <p className="desc">{t("options.browserToolsHint")}</p>
        <dl className="kv tools">
          {TOOLS.map((name) => (
            <div className="tool-definition" key={name}>
              <dt>{name}</dt>
              <dd>{t(`options.tool.${name}`)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </section>
  )
}
