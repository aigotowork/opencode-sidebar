import { useState } from "react"
import { Check, ChevronDown, Cpu } from "lucide-react"
import type { ModelInfo, ModelRef } from "../shared/types"
import { useI18n } from "../shared/i18n/react"
import { Popover, Select } from "../components/ui"

interface Props {
  models: ModelInfo[]
  value: ModelRef | null
  disabled?: boolean
  compact?: boolean
  onChange: (model: ModelRef) => void
}

const keyOf = (model: { providerID: string; id: string }) => `${model.providerID}/${model.id}`

export function ModelPicker({ models, value, disabled, compact, onChange }: Props) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const selected = value ? keyOf(value) : ""
  const groups = new Map<string, ModelInfo[]>()
  for (const model of models) {
    const list = groups.get(model.providerID) ?? []
    list.push(model)
    groups.set(model.providerID, list)
  }
  const current = models.find((model) => keyOf(model) === selected)
  // O valor salvo pode não estar mais na lista (modelo desabilitado, provider
  // fora do ar): mostra o que está selecionado em vez de deixar o select vazio.
  const missing = value !== null && current === undefined
  const variants = current?.variants ?? []
  const missingVariant =
    value?.variant !== undefined &&
    !variants.some((variant) => variant.id === value.variant)

  if (compact) {
    const fullName = current?.name ?? current?.id ?? value?.id ?? t("model.title")
    const shortName = fullName.replace(/^(?:anthropic[ /·:-]+)?claude[ -]+/i, "").replace(/^anthropic[ /·:-]+/i, "")
    const variantID = value?.variant ?? variants[0]?.id
    const label = [fullName, variantID].filter(Boolean).join(" · ")
    return (
      <Popover open={open} onOpenChange={setOpen} side="top" align="start" className="composer-model-menu" ariaLabel={t("model.title")} trigger={
        <button type="button" className="composer-model-btn" title={label} aria-label={label} disabled={disabled || models.length === 0} style={{ height: 28, minWidth: 0, display: "flex", alignItems: "center", gap: 4, whiteSpace: "nowrap" }}>
          <Cpu className="composer-model-icon" size={15} aria-hidden="true" />
          <span>{models.length === 0 && !value ? t("model.empty") : shortName}</span>
          <ChevronDown className="composer-model-chevron" size={12} aria-hidden="true" />
        </button>
      }>
        {variants.length > 0 || missingVariant ? (
          <div className="composer-model-variants" role="group" aria-label={t("model.variantTitle")}>
            {missingVariant && value?.variant ? <button type="button" disabled aria-pressed>{t("common.unavailable", { value: value.variant })}</button> : null}
            {variants.map((variant) => <button key={variant.id} type="button" className="composer-variant-pill" aria-pressed={variant.id === variantID} disabled={disabled} onClick={() => {
              if (value) onChange({ ...value, variant: variant.id })
            }}>{variant.id}</button>)}
          </div>
        ) : null}
        {missing && value ? <div>{t("common.unavailable", { value: `${value.providerID}/${value.id}` })}</div> : null}
        {[...groups].map(([provider, list]) => (
          <div key={provider} className="composer-model-group" role="group" aria-label={provider}>
            <div className="composer-model-provider">{provider}</div>
            {list.map((model) => <button key={keyOf(model)} type="button" className="composer-model-option" aria-pressed={keyOf(model) === selected} disabled={disabled} onClick={() => {
              const variant = model.variants?.[0]?.id
              onChange({ id: model.id, providerID: model.providerID, ...(variant ? { variant } : {}) })
              setOpen(false)
            }}>
              <span>{model.name ?? model.id}{model.capabilities?.tools === false ? t("model.noTools") : ""}</span>
              {keyOf(model) === selected ? <Check size={14} aria-hidden="true" /> : null}
            </button>)}
          </div>
        ))}
      </Popover>
    )
  }

  return (
    <>
      <Select
        className={`model-select${compact ? " composer-select compact" : ""}`}
        value={selected}
        disabled={disabled || models.length === 0}
        onChange={(event) => {
          const [providerID, ...rest] = event.target.value.split("/")
          const id = rest.join("/")
          const model = models.find((item) => item.providerID === providerID && item.id === id)
          const variant = model?.variants?.[0]?.id
          onChange({ id, providerID, ...(variant ? { variant } : {}) })
        }}
        title={t("model.title")}
      >
        {models.length === 0 && !missing ? <option value="">{t("model.empty")}</option> : null}
        {missing && value ? (
          <option value={selected}>
            {t("common.unavailable", { value: `${value.providerID}/${value.id}` })}
          </option>
        ) : null}
        {[...groups.entries()].map(([provider, list]) => (
          <optgroup key={provider} label={provider}>
            {list.map((model) => (
              <option key={keyOf(model)} value={keyOf(model)}>
                {model.name ?? model.id}
                {model.capabilities?.tools === false ? t("model.noTools") : ""}
              </option>
            ))}
          </optgroup>
        ))}
      </Select>
      {variants.length > 1 || missingVariant ? (
        <Select
          className={compact ? "composer-select" : undefined}
          value={value?.variant ?? variants[0]?.id ?? ""}
          disabled={disabled}
          onChange={(event) => {
            if (!value) return
            onChange({ ...value, variant: event.target.value })
          }}
          title={t("model.variantTitle")}
        >
          {missingVariant && value?.variant ? (
            <option value={value.variant}>
              {t("common.unavailable", { value: value.variant })}
            </option>
          ) : null}
          {variants.map((variant) => (
            <option key={variant.id} value={variant.id}>
              {variant.id}
            </option>
          ))}
        </Select>
      ) : null}
    </>
  )
}
