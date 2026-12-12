/** @aiPurpose Compose drafts and configure the conversation independently of response streaming. */
import { useEffect, useRef, useState } from "react"
import { Check, Plus } from "lucide-react"
import { IMAGE_TYPES, isPromptImage, type ConversationDraft } from "../shared/draft"
import type { AgentInfo, BrowserTabContext, CommandInfo, ModelInfo, ModelRef } from "../shared/types"
import { LinkIcon, SendIcon, StopIcon, XIcon } from "../components/icons"
import { Button, IconButton, Popover } from "../components/ui"
import type { Translate } from "../shared/i18n"
import { ModelPicker } from "./ModelPicker"
import { SessionDirectory } from "./sessionDirectory"
import { formatCost, formatTokens, type SessionStats } from "./sessionStats"
import { useI18n } from "../shared/i18n/react"
import { DraftItems } from "./DraftItems"

const MIN_HEIGHT = 22
const MAX_HEIGHT = 160

/**
 * Ajusta a altura ao conteúdo. Com o campo vazio, remove o inline e deixa o
 * CSS/`rows` definir — assim um valor residual nunca fica congelado no teto.
 */
function fit(element: HTMLTextAreaElement): void {
  if (!element.value) {
    element.style.height = ""
    return
  }
  element.style.height = "0px"
  const next = Math.min(
    Math.max(element.scrollHeight, MIN_HEIGHT),
    MAX_HEIGHT,
  )
  element.style.height = `${next}px`
}

interface Props {
  activeSessionID?: string | null
  models?: ModelInfo[]
  currentModel?: ModelRef | null
  onModelChange?: (model: ModelRef) => void
  agents?: AgentInfo[]
  activeAgent?: string
  agentChanging?: boolean
  onAgentChange?: (agent: string) => void
  contextTabs?: BrowserTabContext[]
  contextError?: string | null
  onAttachTab?: () => void
  onDetachTab?: (tabID: number) => void
  draft: ConversationDraft
  busy: boolean
  sending: boolean
  disabled?: boolean
  blockedReason?: string | null
  relayConnected: boolean
  stats?: SessionStats | null
  commands: CommandInfo[]
  modelInputs?: string[]
  onChange: (value: string) => void
  onFiles: (files: File[]) => void
  onTextFile: (name: string, text: string) => boolean
  onRemove: (id: string) => void
  onComment: (id: string, comment: string) => void
  onSend: () => void
  onStop: () => void
}

/**
 * @aiPurpose Keep draft, conversation settings and browser context available during generation.
 * @aiUsage Supply session-scoped callbacks; busy controls steer/stop behavior, not configuration access.
 */
export function Composer({
  activeSessionID,
  models,
  currentModel,
  onModelChange,
  agents = [],
  activeAgent,
  agentChanging,
  onAgentChange,
  contextTabs = [],
  contextError,
  onAttachTab,
  onDetachTab,
  draft,
  busy,
  sending,
  disabled,
  blockedReason,
  relayConnected,
  stats,
  commands,
  modelInputs,
  onChange,
  onFiles,
  onTextFile,
  onRemove,
  onComment,
  onSend,
  onStop,
}: Props) {
  const { t, locale } = useI18n()
  const ref = useRef<HTMLTextAreaElement>(null)
  const picker = useRef<HTMLInputElement>(null)
  const [editingFile, setEditingFile] = useState(false)
  const [contextMenuOpen, setContextMenuOpen] = useState(false)
  const [addMenuOpen, setAddMenuOpen] = useState(false)
  const [roleMenuOpen, setRoleMenuOpen] = useState(false)
  const roles = SessionDirectory.visibleRoles(agents)
  const roleName = roles.find((role) => role.id === activeAgent)?.name || activeAgent || t("session.roleServerDefault")
  const roleInitial = activeAgent === "opencode-sidebar" ? "B" : Array.from(roleName)[0]?.toUpperCase()
  const hasConnectedTabs = contextTabs.length > 0
  const value = draft.text
  const unsupportedMedia = modelInputs && draft.files.some(({ mime }) =>
    (isPromptImage(mime) && !modelInputs.includes("image")) ||
    (mime === "application/pdf" && !modelInputs.includes("pdf")),
  )
  const canSend = !disabled && !sending && !editingFile && !blockedReason && !unsupportedMedia && !draft.empty

  useEffect(() => {
    const element = ref.current
    if (!element) return
    fit(element)
  }, [value])

  useEffect(() => {
    const element = ref.current
    if (!element) return
    const onWindowResize = () => fit(element)
    window.addEventListener("resize", onWindowResize)
    let width = element.clientWidth
    const observer =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(() => {
            if (element.clientWidth === width) return
            width = element.clientWidth
            fit(element)
          })
    if (observer) observer.observe(element.parentElement ?? element)
    return () => {
      window.removeEventListener("resize", onWindowResize)
      observer?.disconnect()
    }
  }, [])

  const slash = /^\/([^\s]*)$/.exec(value)
  const matches = slash
    ? commands
        .filter((command) => command.name.toLowerCase().startsWith(slash[1].toLowerCase()))
        .slice(0, 6)
    : []

  const tokens = stats?.contextUsed !== undefined ? formatTokens(stats.contextUsed, locale) : null
  const contextLabel =
    tokens === null
      ? null
      : stats?.percent !== undefined
        ? t("composer.contextPercent", { tokens, percent: stats.percent })
        : t("composer.contextTokens", { tokens })
  const costLabel =
    stats?.cost !== undefined
      ? t("composer.sessionCost", { cost: formatCost(stats.cost, locale) })
      : null
  const statsLabel = [contextLabel, costLabel].filter(Boolean).join(" · ")

  return (
    <div className="composer"
      onPaste={(event) => {
        if (disabled || editingFile || !event.clipboardData.files.length) return
        event.preventDefault()
        const text = event.clipboardData.getData("text/plain")
        if (text && event.target === ref.current) {
          const start = ref.current?.selectionStart ?? value.length
          const end = ref.current?.selectionEnd ?? start
          onChange(`${value.slice(0, start)}${text}${value.slice(end)}`)
        }
        onFiles(Array.from(event.clipboardData.files))
      }}
      onDragOver={(event) => {
        if (!disabled && event.dataTransfer.types.includes("Files")) event.preventDefault()
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.files.length) return
        event.preventDefault()
        if (!disabled) onFiles(Array.from(event.dataTransfer.files))
      }}>
      <DraftItems items={draft.items} onRemove={onRemove} onComment={onComment} />
      {unsupportedMedia ? <div className="draft-notice" role="alert">{t("composer.modelUnsupported")}</div> : null}
      {editingFile ? (
        <form className="draft-text-file" aria-label={t("composer.textAsFile")} onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.preventDefault()
            setEditingFile(false)
            ref.current?.focus()
          }
        }} onSubmit={(event) => {
          event.preventDefault()
          const fields = new FormData(event.currentTarget)
          const name = String(fields.get("name")).trim()
          const text = String(fields.get("content"))
          if (name && text && onTextFile(name, text)) {
            setEditingFile(false)
            ref.current?.focus()
          }
        }}>
          <input aria-label={t("composer.fileName")} name="name" placeholder="response.json" maxLength={255} required />
          <textarea aria-label={t("composer.fileContent")} name="content" rows={4} required />
          <div>
            <button type="button" className="btn" onClick={() => setEditingFile(false)}>{t("composer.cancelFile")}</button>
            <button type="submit" className="btn">{t("composer.attachFile")}</button>
          </div>
        </form>
      ) : null}
      {matches.length > 0 ? (
        <div className="command-menu">
          {matches.map((command) => (
            <button key={command.name} type="button" onClick={() => onChange(`/${command.name} `)}>
              <span className="command-name">/{command.name}</span>
              {command.description ? <span className="command-desc">{command.description}</span> : null}
            </button>
          ))}
        </div>
      ) : null}
      <div className="composer-box">
        <textarea
          ref={ref}
          value={value}
          rows={1}
          aria-label={t("composer.inputLabel")}
          placeholder={
            !value && blockedReason ? blockedReason : busy ? t("composer.placeholder.busy") : t("composer.placeholder.idle")
          }
          disabled={disabled}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
              event.preventDefault()
              if (canSend) onSend()
            }
          }}
        />
        <div className="composer-toolbar" style={{ flexWrap: "nowrap" }}>
          <div className="composer-controls" style={{ flexWrap: "nowrap", minWidth: 0 }}>
            <input ref={picker} type="file" hidden multiple
              accept={[...IMAGE_TYPES, "application/pdf", "text/*", ".json", ".md", ".csv", ".xml", ".yaml", ".yml", ".log", ".svg"].join(",")}
              onChange={(event) => {
                onFiles(Array.from(event.currentTarget.files ?? []))
                event.currentTarget.value = ""
              }} />
            <Popover open={addMenuOpen} onOpenChange={setAddMenuOpen} side="top" align="start" className="composer-add-menu" ariaLabel={t("composer.attachFile")} trigger={
              <IconButton className="composer-add-btn" disabled={disabled} title={t("composer.attachFile")} aria-label={t("composer.attachFile")} style={{ width: 28, height: 28, flexShrink: 0 }}><Plus size={16} /></IconButton>
            }>
              <Button onClick={() => { setAddMenuOpen(false); picker.current?.click() }}>{t("composer.attachFile")}</Button>
              <Button disabled={editingFile} onClick={() => { setAddMenuOpen(false); setEditingFile(true) }}>{t("composer.textAsFile")}</Button>
            </Popover>
            {onAttachTab && onDetachTab ? (
              hasConnectedTabs ? (
                <Popover open={contextMenuOpen} onOpenChange={setContextMenuOpen} side="top" align="start" className="session-attach-menu" ariaLabel={t("session.attach.menu")} trigger={
                  <IconButton className={`session-attach${relayConnected ? " connected is-connected" : ""}`} style={{ height: 28, minWidth: 28, flexShrink: 0 }} disabled={!activeSessionID} title={t("session.attach.title", { count: contextTabs.length, error: contextError ?? null })} aria-label={t("session.attach.aria", { count: contextTabs.length })}>
                    <LinkIcon size={14} /><span className="session-attach-count" aria-hidden="true">{contextTabs.length}</span>
                  </IconButton>
                }>
                  <ul>
                    {contextTabs.map((tab) => (
                      <li key={tab.id}>
                        <div className="context-tab-info">
                          <span className="context-tab-title">{tab.title || t("session.tabNoTitle")}</span>
                          <span className="context-tab-url">{originOf(tab.url, t)}</span>
                        </div>
                        <IconButton className="context-remove" onClick={() => { onDetachTab(tab.id); setContextMenuOpen(false) }} title={t("session.attach.remove", { title: tab.title })} aria-label={t("session.attach.remove", { title: tab.title })}><XIcon size={14} /></IconButton>
                      </li>
                    ))}
                  </ul>
                  <Button className="session-attach-add" onClick={() => { setContextMenuOpen(false); onAttachTab() }}><LinkIcon size={14} />{t("session.attach.add")}</Button>
                </Popover>
              ) : (
                <IconButton className="session-attach" style={{ width: 28, height: 28, flexShrink: 0 }} onClick={onAttachTab} disabled={!activeSessionID} title={t("session.attach.title", { count: 0, error: contextError ?? null })} aria-label={t("session.attach.aria", { count: 0 })}><LinkIcon size={14} /></IconButton>
              )
            ) : null}
            {agents.length > 0 && onAgentChange ? (
              <Popover open={roleMenuOpen} onOpenChange={setRoleMenuOpen} side="top" align="start" className="composer-role-menu" ariaLabel={t("session.agentTitle")} trigger={
                <IconButton className="composer-role-badge" title={roleName} aria-label={`${t("session.agentTitle")}: ${roleName}`} disabled={agentChanging || !activeSessionID || !roles.length} style={{ width: 28, height: 28, borderRadius: "50%", flexShrink: 0 }}>{roleInitial}</IconButton>
              }>
                {roles.map((role) => <Button key={role.id} className="composer-role-option" aria-pressed={role.id === activeAgent} onClick={() => { onAgentChange(role.id); setRoleMenuOpen(false) }}>
                  <span>{role.name || role.id}</span>{role.id === activeAgent ? <Check size={14} aria-hidden="true" /> : null}
                </Button>)}
              </Popover>
            ) : null}
            {models && onModelChange ? <ModelPicker compact models={models} value={currentModel ?? null} onChange={onModelChange} /> : null}
          </div>
          <div className="composer-actions" style={{ flexShrink: 0 }}>
            {stats ? <Popover side="top" align="end" className="composer-usage-menu" ariaLabel={t("composer.usageHint")} trigger={
              <IconButton className="composer-usage-btn" title={statsLabel || t("composer.usageHint")} aria-label={statsLabel || t("composer.usageHint")} style={{ width: 28, height: 28 }}>
                <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                  <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeWidth="2" opacity="0.2" />
                  <circle cx="9" cy="9" r="7" fill="none" stroke="currentColor" strokeWidth="2" pathLength="100" strokeDasharray={`${Math.min(100, Math.max(0, stats.percent ?? 0))} 100`} transform="rotate(-90 9 9)" />
                </svg>
              </IconButton>
            }>
              {contextLabel ? <div>{contextLabel}</div> : null}
              {costLabel ? <div>{costLabel}</div> : null}
            </Popover> : null}
            {busy ? (
              <button
                className="send-btn stop-btn"
                style={{ width: 32, height: 32, borderRadius: "50%", flexShrink: 0 }}
                onClick={onStop}
                title={t("composer.stop")}
                aria-label={t("composer.stop")}
              >
                <StopIcon size={14} />
              </button>
            ) : null}
            {!busy || !draft.empty ? (
              <button
                className="send-btn"
                style={{ width: 32, height: 32, borderRadius: "50%", flexShrink: 0 }}
                onClick={onSend}
                disabled={!canSend}
                title={blockedReason ?? t(busy ? "composer.steer" : "composer.send")}
                aria-label={blockedReason ?? t(busy ? "composer.steer" : "composer.send")}
              >
                <SendIcon size={14} />
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  )
}

function originOf(url: string, t: Translate): string {
  try {
    return new URL(url).origin
  } catch {
    return url || t("session.tabNoAddress")
  }
}
