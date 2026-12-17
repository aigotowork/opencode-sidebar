import { useCallback, useEffect, useState } from "react"
import type { AppSnapshot, ModelRef, OpencodeConfig, PermissionMode } from "../shared/types"
import { ModelPicker } from "../sidepanel/ModelPicker"
import { request } from "../sidepanel/api"
import { TerminalIcon } from "../components/icons"
import { Button, Input, Select } from "../components/ui"
import { useI18n } from "../shared/i18n/react"
import { applyLocalePreference, loadLocale, watchLocalePreference } from "../shared/i18n/runtime"
import { applyThemePreference, getThemePreference, loadTheme, watchThemePreference, type ThemePreference } from "../shared/theme"
import {
  getAllowList,
  getDenyList,
  getLocalePreference,
  setPermissionLists,
} from "../shared/storage"
import type { LocalePreference } from "../shared/i18n"
import { draftFromSnapshot, parseHosts, parseRelayPort, type SettingsDraft, type ToolDisplayMode } from "./settingsDraft"
import { ConnectionSection } from "./ConnectionSection"
import { PermissionsSection } from "./PermissionsSection"
import { ChatToolsSection } from "./ChatToolsSection"

export default function App() {
  const { t } = useI18n()
  const [language, setLanguage] = useState<LocalePreference>("en")
  const [theme, setTheme] = useState<ThemePreference>("system")
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [savedDraft, setSavedDraft] = useState<SettingsDraft | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [allowText, setAllowText] = useState("")
  const [denyText, setDenyText] = useState("")
  const [mode, setMode] = useState<PermissionMode>("allow")
  const [defaultModel, setDefaultModel] = useState<ModelRef | null>(null)
  const [modelTouched, setModelTouched] = useState(false)
  const [findMode, setFindMode] = useState<"heuristic" | "model">("heuristic")
  const [timeoutSeconds, setTimeoutSeconds] = useState(60)
  const [soundEnabled, setSoundEnabled] = useState(true)
  const [notifyEnabled, setNotifyEnabled] = useState(true)
  const [bringTabsToFront, setBringTabsToFront] = useState(false)
  const [toolDisplay, setToolDisplay] = useState<ToolDisplayMode>("grouped")
  const [followTabGroups, setFollowTabGroups] = useState(true)
  const [autoGroupNewSessions, setAutoGroupNewSessions] = useState(false)
  const [workspace, setWorkspace] = useState("")
  const [relayPort, setRelayPort] = useState("")
  const [link, setLink] = useState("")
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<string | null>(null)

  function showToast(message: string) {
    setToast(message)
    setTimeout(() => setToast((current) => (current === message ? null : current)), 3000)
  }

  const applyDraft = useCallback((draft: SettingsDraft) => {
    setMode(draft.mode)
    setDefaultModel(draft.defaultModel)
    setFindMode(draft.findMode)
    setTimeoutSeconds(draft.timeoutSeconds)
    setSoundEnabled(draft.soundEnabled)
    setNotifyEnabled(draft.notifyEnabled)
    setBringTabsToFront(draft.bringTabsToFront)
    setToolDisplay(draft.toolDisplay)
    setFollowTabGroups(draft.followTabGroups)
    setAutoGroupNewSessions(draft.autoGroupNewSessions)
    setWorkspace(draft.workspace)
    setRelayPort(draft.relayPort)
    setAllowText(draft.allowText)
    setDenyText(draft.denyText)
  }, [])

  const currentDraft: SettingsDraft = {
    mode,
    defaultModel,
    findMode,
    timeoutSeconds,
    soundEnabled,
    notifyEnabled,
    bringTabsToFront,
    toolDisplay,
    followTabGroups,
    autoGroupNewSessions,
    workspace,
    relayPort,
    allowText,
    denyText,
  }
  const hasChanges = savedDraft !== null && JSON.stringify(currentDraft) !== JSON.stringify(savedDraft)

  useEffect(() => {
    void loadLocale()
    watchLocalePreference()
    void loadTheme()
    watchThemePreference()
    void getLocalePreference().then((value) => setLanguage(value ?? "en"))
    void getThemePreference().then((value) => setTheme(value))
    let active = true
    void Promise.all([request({ type: "state:get" }), getAllowList(), getDenyList()]).then(([response, allow, deny]) => {
      if (!active) return
      const nextAllow = allow.join("\n")
      const nextDeny = deny.join("\n")
      setAllowText(nextAllow)
      setDenyText(nextDeny)
      if (response.ok && response.snapshot) {
        setSnapshot(response.snapshot)
        const draft = draftFromSnapshot(response.snapshot, nextAllow, nextDeny)
        applyDraft(draft)
        setSavedDraft(draft)
      }
    }).catch((error: unknown) => {
      if (!active) return
      setToast(error instanceof Error ? error.message : String(error))
    })
    return () => { active = false }
  }, [applyDraft])

  async function pair() {
    if (!link.trim()) return
    setBusy(true)
    const response = await request({ type: "pair", link: link.trim() })
    setBusy(false)
    if (!response.ok) {
      showToast(response.error)
      return
    }
    setLink("")
    setSnapshot(response.snapshot ?? null)
    setModelTouched(false)
    if (response.snapshot) {
      const draft = draftFromSnapshot(response.snapshot, allowText, denyText)
      applyDraft(draft)
      setSavedDraft(draft)
    }
    showToast(t("common.connected"))
  }

  async function reconnectBackend() {
    const response = await request({ type: "connection:reconnect" })
    if (!response.ok) {
      showToast(response.error)
      return
    }
    if (response.snapshot) {
      setSnapshot(response.snapshot)
      if (!modelTouched) {
        setDefaultModel(response.snapshot.config?.defaultModel ?? response.snapshot.defaultModel ?? null)
      }
    }
  }

  async function saveSettings() {
    if (!hasChanges || saving) return
    const permissionListsChanged =
      currentDraft.allowText !== savedDraft?.allowText ||
      currentDraft.denyText !== savedDraft?.denyText
    setSaving(true)
    setSaveError(null)
    try {
      const response = await request({
        type: "settings:update",
        patch: {
          permissionMode: currentDraft.mode,
          ...(modelTouched ? { defaultModel: currentDraft.defaultModel ?? undefined } : {}),
          findMode: currentDraft.findMode,
          permissionTimeoutMs: currentDraft.timeoutSeconds * 1000,
          soundEnabled: currentDraft.soundEnabled,
          notifyEnabled: currentDraft.notifyEnabled,
          bringTabsToFront: currentDraft.bringTabsToFront,
          toolDisplay: currentDraft.toolDisplay,
          followTabGroups: currentDraft.followTabGroups,
          autoGroupNewSessions: currentDraft.autoGroupNewSessions,
          directory: currentDraft.workspace.trim() || undefined,
          relayPort: parseRelayPort(currentDraft.relayPort),
        },
      })
      if (!response.ok) {
        setSaveError(response.error)
        return
      }
      setSnapshot((current) =>
        current && response.snapshot ? { ...current, config: response.snapshot.config } : current,
      )
      setSavedDraft({
        ...currentDraft,
        allowText: savedDraft?.allowText ?? "",
        denyText: savedDraft?.denyText ?? "",
      })
      setModelTouched(false)
      if (permissionListsChanged) {
        try {
          await setPermissionLists(parseHosts(currentDraft.allowText), parseHosts(currentDraft.denyText))
        } catch (error) {
          const detail = error instanceof Error ? error.message : String(error)
          setSaveError(t("options.saveListsFailed", { detail }))
          return
        }
      }
      setSavedDraft(currentDraft)
      showToast(t("options.saved"))
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  function discardChanges() {
    if (!savedDraft) return
    applyDraft(savedDraft)
    setModelTouched(false)
    setSaveError(null)
  }

  async function unpair() {
    if (!window.confirm(t("options.confirmDisconnect"))) return
    const response = await request({ type: "unpair" })
    if (response.ok) {
      setSnapshot(response.snapshot ?? null)
      showToast(t("options.disconnected"))
    } else showToast(response.error)
  }

  async function openPanel() {
    try {
      const win = await chrome.windows.getCurrent()
      if (win.id !== undefined) {
        await chrome.sidePanel.open({ windowId: win.id })
        return
      }
    } catch {
      // Fall back to opening the sidepanel document in a tab.
    }
    await chrome.tabs.create({ url: chrome.runtime.getURL("sidepanel.html") })
  }

  if (!snapshot) {
    return (
      <div className="options-page">
        <div className="options-shell">
          <p className="lead">{t("app.loading")}</p>
        </div>
      </div>
    )
  }

  const config: OpencodeConfig | null = snapshot.config

  return (
    <div className="options-page">
      <div className="options-shell">
        <div className="row">
          <span className="brand-mark">
            <TerminalIcon size={14} />
          </span>
          <h1>{t("options.title")}</h1>
          <span className="spacer" />
          <Button onClick={() => void openPanel()}>{t("options.openPanel")}</Button>
        </div>
        <p className="lead">{t("options.lead")}</p>

        {config ? (
          <nav className="options-nav" aria-label={t("options.navigation")}>
            <a href="#options-language">{t("options.language.title")}</a>
            <a href="#options-connection">{t("options.connection")}</a>
            <a href="#options-sessions">{t("options.sessions")}</a>
            <a href="#options-access">{t("options.permissions")}</a>
            <a href="#options-behavior">{t("options.behavior")}</a>
            <a href="#options-chat">{t("options.chat")}</a>
          </nav>
        ) : null}

        {config && savedDraft ? (
          <div className="options-savebar">
            <div className={`options-savebar-state${hasChanges ? " pending" : ""}`} role="status" aria-live="polite">
              <span className={`dot ${hasChanges ? "warn" : "ok"}`} />
              {saving ? t("options.saving") : hasChanges ? t("options.unsaved") : t("options.savedStatus")}
            </div>
            <div className="options-savebar-actions">
              <Button disabled={!hasChanges || saving} onClick={discardChanges}>{t("options.discard")}</Button>
              <Button variant="primary" disabled={!hasChanges || saving} onClick={() => void saveSettings()}>
                {saving ? t("options.saving") : t("options.saveChanges")}
              </Button>
            </div>
            {saveError ? <p className="options-save-error" role="alert">{saveError}</p> : null}
          </div>
        ) : null}

        <section className="card" id="options-language">
          <h2>{t("options.language.title")}</h2>
          <div className="field">
            <label htmlFor="language">{t("options.language.label")}</label>
            <Select
              id="language"
              value={language}
              onChange={(event) => {
                const value = event.target.value as LocalePreference
                setLanguage(value)
                void applyLocalePreference(value)
              }}
            >
              <option value="en">English</option>
              <option value="zh-CN">{t("options.language.zhCN")}</option>
            </Select>
            <p className="desc">{t("options.language.hint")}</p>
          </div>
          <div className="field">
            <label htmlFor="theme">{t("options.theme.label")}</label>
            <Select
              id="theme"
              value={theme}
              onChange={(event) => {
                const value = event.target.value as ThemePreference
                setTheme(value)
                void applyThemePreference(value)
              }}
            >
              <option value="system">{t("options.theme.system")}</option>
              <option value="light">{t("options.theme.light")}</option>
              <option value="dark">{t("options.theme.dark")}</option>
            </Select>
          </div>
        </section>

        <ConnectionSection
          snapshot={snapshot}
          config={config}
          link={link}
          busy={busy}
          saving={saving}
          onLinkChange={setLink}
          onPair={() => void pair()}
          onUnpair={() => void unpair()}
          onReconnectBackend={() => void reconnectBackend()}
          onReconnectRelay={() => void request({ type: "relay:reconnect" })}
        />

        {config ? (
          <fieldset className="options-form" disabled={saving}>
            <section className="card" id="options-sessions">
              <h2>{t("options.sessions")}</h2>
              <div className="field">
                <span className="field-label">{t("options.defaultModel")}</span>
                <p className="desc">{t("options.defaultModelHint")}</p>
                <div className="row wrap">
                  <ModelPicker
                    models={snapshot.models}
                    value={defaultModel}
                    onChange={(model) => {
                      setDefaultModel(model)
                      setModelTouched(true)
                    }}
                  />
                </div>
                <p className="desc">{t("options.modelsCount", { count: snapshot.models.length })}</p>
              </div>
              <label className="settings-toggle">
                <input type="checkbox" checked={followTabGroups} onChange={(e) => setFollowTabGroups(e.target.checked)} />
                <span>{t("options.followGroups")}</span>
              </label>
              <label className="settings-toggle">
                <input type="checkbox" checked={autoGroupNewSessions} onChange={(e) => setAutoGroupNewSessions(e.target.checked)} />
                <span>{t("options.autoGroup")}</span>
              </label>
              <div className="field">
                <label htmlFor="workspace">{t("options.workspace.label")}</label>
                <Input
                  id="workspace"
                  value={workspace}
                  onChange={(event) => setWorkspace(event.target.value)}
                  placeholder="~/.opencode-sidebar"
                  spellCheck={false}
                />
                <p className="desc">
                  {t("options.workspace.hint")} <code>~/.opencode-sidebar</code>).
                </p>
              </div>
            </section>

            <PermissionsSection
              mode={mode}
              timeoutSeconds={timeoutSeconds}
              allowText={allowText}
              denyText={denyText}
              onModeChange={setMode}
              onTimeoutChange={setTimeoutSeconds}
              onAllowTextChange={setAllowText}
              onDenyTextChange={setDenyText}
            />

            <section className="card" id="options-behavior">
              <h2>{t("options.behavior")}</h2>
              <div className="field">
                <label htmlFor="find-mode">{t("options.findMode")}</label>
                <Select
                  id="find-mode"
                  value={findMode}
                  onChange={(event) => setFindMode(event.target.value as "heuristic" | "model")}
                >
                  <option value="heuristic">{t("options.findMode.heuristic")}</option>
                  <option value="model">{t("options.findMode.model")}</option>
                </Select>
              </div>
              <label className="settings-toggle">
                <input type="checkbox" checked={soundEnabled} onChange={(e) => setSoundEnabled(e.target.checked)} />
                <span>{t("options.sound")}</span>
              </label>
              <label className="settings-toggle">
                <input type="checkbox" checked={notifyEnabled} onChange={(e) => setNotifyEnabled(e.target.checked)} />
                <span>{t("options.notify")}</span>
              </label>
              <label className="settings-toggle">
                <input type="checkbox" checked={bringTabsToFront} onChange={(e) => setBringTabsToFront(e.target.checked)} />
                <span>{t("options.bringToFront")}</span>
              </label>
              <div className="field">
                <label htmlFor="relay-port">{t("options.relayPort.label")}</label>
                <Input
                  id="relay-port"
                  type="number"
                  min={1024}
                  max={65532}
                  value={relayPort}
                  onChange={(event) => setRelayPort(event.target.value)}
                  placeholder="8799"
                />
                <p className="desc">{t("options.relayPort.hint")}</p>
              </div>
            </section>

            <ChatToolsSection toolDisplay={toolDisplay} onToolDisplayChange={setToolDisplay} />
          </fieldset>
        ) : null}
      </div>
      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  )
}
