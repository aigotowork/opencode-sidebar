import { useEffect, useRef, useState } from "react"
import { PORT_NAME, type UiEvent, type UiResponse } from "../shared/protocol"
import type { AppSnapshot, BrowserTabContext, FormAnswer, FormInfo, ModelRef, PermissionDecision, PermissionRequest } from "../shared/types"
import { Logo } from "../components/icons"
import { describeRelay } from "../components/relayStatus"
import { Badge, IconButton } from "../components/ui"
import { PanelLeft, Plus, Settings } from "lucide-react"
import { PermissionCard } from "../components/PermissionCard"
import { Chat } from "./Chat"
import { Composer } from "./Composer"
import { ConnectionBanner } from "./ConnectionBanner"
import { Onboarding } from "./Onboarding"
import { SessionDrawer } from "./SessionDrawer"
import { sessionLabel } from "../shared/sessionLabel"
import { sessionStats } from "./sessionStats"
import { request } from "./api"
import { useI18n } from "../shared/i18n/react"
import { loadLocale, watchLocalePreference } from "../shared/i18n/runtime"
import { DraftInbox } from "../shared/storage"
import { ConversationDraft, DraftFileError, DraftFiles, type DraftFile } from "../shared/draft"
import { SessionDialog, useSessionRoles } from "./SessionDialog"
import type { Project, SessionCreateInput } from "@opencode/client"

const EMPTY_DRAFT = new ConversationDraft()

async function listSessionTabs(sessionID: string): Promise<BrowserTabContext[]> {
  const response = await request({ type: "tabs:list", sessionID })
  if (!response.ok) throw new Error(response.error)
  return response.tabs ?? []
}

export default function App() {
  const { t, locale } = useI18n()
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [permissions, setPermissions] = useState<PermissionRequest[]>([])
  const [formBusyID, setFormBusyID] = useState<string | null>(null)
  const [pairError, setPairError] = useState<string | null>(null)
  const [pairBusy, setPairBusy] = useState(false)
  const [drafts, setDrafts] = useState<Record<string, ConversationDraft>>({})
  const [sending, setSending] = useState(false)
  const [readingFiles, setReadingFiles] = useState<number>(0)
  const sendingRef = useRef(false)
  const [creating, setCreating] = useState(false)
  const [createDialog, setCreateDialog] = useState(false)
  const [projectResult, setProjectResult] = useState<{ serverUrl: string; projects: Project[]; error?: string } | null>(null)
  const [createError, setCreateError] = useState<string | null>(null)
  const [agentChanging, setAgentChanging] = useState<string | null>(null)
  const creatingRef = useRef(false)
  const [modelChange, setModelChange] = useState<{ sessionID: string | null; model: ModelRef } | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [contextResult, setContextResult] = useState<{
    sessionID: string
    tabs: BrowserTabContext[]
    error: string | null
  } | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerPinned, setDrawerPinned] = useState(false)
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  function clearHoverTimer() {
    if (hoverTimerRef.current !== null) clearTimeout(hoverTimerRef.current)
    hoverTimerRef.current = null
  }

  function closeDrawer() {
    clearHoverTimer()
    setDrawerOpen(false)
    setDrawerPinned(false)
  }

  function toggleDrawer() {
    if (drawerOpen && drawerPinned) {
      closeDrawer()
      return
    }
    clearHoverTimer()
    setDrawerOpen(true)
    setDrawerPinned(true)
  }

  function hoverOpenDrawer() {
    clearHoverTimer()
    setDrawerOpen(true)
  }

  function hoverCloseDrawer() {
    if (drawerPinned) return
    clearHoverTimer()
    hoverTimerRef.current = setTimeout(() => setDrawerOpen(false), 180)
  }

  useEffect(() => () => {
    if (hoverTimerRef.current !== null) clearTimeout(hoverTimerRef.current)
  }, [])

  // O rascunho é por conversa: trocar de sessão não pode apagar o que foi
  // digitado na outra.
  const draftKey = snapshot?.activeSessionID ?? "none"
  const draft = drafts[draftKey] ?? EMPTY_DRAFT

  function updateDraft(key: string, update: (current: ConversationDraft) => ConversationDraft) {
    setDrafts((current) => ({ ...current, [key]: update(current[key] ?? EMPTY_DRAFT) }))
  }

  function setDraft(text: string) {
    updateDraft(draftKey, (current) => current.withText(text))
  }

  function showToast(message: string) {
    setToast(message)
    setTimeout(() => setToast((current) => (current === message ? null : current)), 3000)
  }

  useEffect(() => {
    void loadLocale()
    watchLocalePreference()
  }, [])

  const serverUrl = snapshot?.config?.baseUrl
  const online = snapshot?.connection.phase === "online"
  useEffect(() => {
    if (!serverUrl || !online) return
    let current = true
    void request({ type: "projects:list" }).then((response) => {
      if (!current) return
      setProjectResult(response.ok
        ? { serverUrl, projects: response.projects ?? [] }
        : { serverUrl, projects: [], error: response.error })
    })
    return () => { current = false }
  }, [serverUrl, online, createDialog])

  useEffect(() => {
    let disposed = false
    let stopWatching: (() => void) | undefined
    void chrome.windows.getCurrent().then(({ id }) => {
      if (disposed || id === undefined) return
      stopWatching = DraftInbox.subscribe(id, ({ sessionID, addition }) => {
        updateDraft(sessionID ?? "none", (current) => current.append(addition))
      })
    }).catch(console.error)
    return () => {
      disposed = true
      stopWatching?.()
    }
  }, [])

  useEffect(() => {
    let disposed = false
    let port: chrome.runtime.Port | null = null
    let timer: ReturnType<typeof setTimeout> | null = null

    const handle = (message: UiEvent) => {
      if (message.type === "snapshot") setSnapshot(message.snapshot)
      if (message.type === "sessions:meta") {
        setSnapshot((current) => current ? { ...current, sessionMeta: message.items } : current)
      }
      if (message.type === "relay") {
        setSnapshot((current) => (current ? { ...current, relay: message.relay } : current))
      }
      if (message.type === "permission") {
        setPermissions((current) =>
          current.some((item) => item.id === message.request.id)
            ? current
            : [...current, message.request],
        )
      }
      if (message.type === "permission:sync") setPermissions(message.requests)
      if (message.type === "permission:resolved") {
        setPermissions((current) =>
          current.filter((item) => item.id !== message.requestId),
        )
      }
    }

    const connect = () => {
      if (disposed) return
      port = chrome.runtime.connect({ name: PORT_NAME })
      port.onMessage.addListener(handle)
      port.onDisconnect.addListener(() => {
        port = null
        if (!disposed) timer = setTimeout(connect, 1200)
      })
      void request({ type: "state:get" }).then((response) => {
        if (disposed) return
        if (response.ok && response.snapshot) setSnapshot(response.snapshot)
        else if (!response.ok) showToast(response.error)
      })
    }

    connect()
    return () => {
      disposed = true
      if (timer) clearTimeout(timer)
      port?.disconnect()
    }
  }, [])

  const activeSession = snapshot?.sessions.find((session) => session.id === snapshot.activeSessionID)
  const activeRoles = useSessionRoles(activeSession?.location?.directory, !!activeSession && online)
  const projectCatalog = projectResult?.serverUrl === serverUrl ? projectResult : null
  // Sincroniza a sessão exibida com a resposta do service worker: o broadcast
  // pode não ter chegado quando o usuário já começa a digitar.
  function applySelectedSession(response: UiResponse) {
    if (!response.ok || !response.snapshot) return
    const next = response.snapshot
    setSnapshot((current) => {
      if (!current) return next
      if (current.activeSessionID === next.activeSessionID) return current
      return next
    })
  }
  // Um pedido de permissão de outra conversa não pode se perder: a fila mostra
  // primeiro o da sessão exibida e mantém os demais até serem respondidos.
  const activePermission =
    permissions.find((item) => item.sessionID === snapshot?.activeSessionID) ??
    permissions[0] ??
    null
  const hasCurrentContext = contextResult?.sessionID === snapshot?.activeSessionID
  const contextTabs = hasCurrentContext ? contextResult?.tabs ?? [] : []
  const contextError = hasCurrentContext ? contextResult?.error ?? null : null
  const toolRevision = snapshot?.messages
    .flatMap((message) => message.kind === "assistant" ? message.tools : [])
    .map((tool) => `${tool.id}:${tool.status}`)
    .join("|") ?? ""

  useEffect(() => {
    const sessionID = snapshot?.activeSessionID
    if (!sessionID) return
    let current = true
    void listSessionTabs(sessionID).then((tabs) => {
      if (!current) return
      setContextResult({ sessionID, tabs, error: null })
    }).catch((error: unknown) => {
      if (!current) return
      setContextResult({
        sessionID,
        tabs: [],
        error: error instanceof Error ? error.message : String(error),
      })
    })
    return () => { current = false }
  }, [snapshot?.activeSessionID, toolRevision])

  async function pair(link: string) {
    setPairBusy(true)
    setPairError(null)
    const response = await request({ type: "pair", link })
    setPairBusy(false)
    if (!response.ok) setPairError(response.error)
    else showToast(t("app.toast.paired"))
  }

  async function changeModel(model: ModelRef) {
    const sessionID = snapshot?.activeSessionID ?? null
    const pending = { sessionID, model }
    setModelChange(pending)
    const response = sessionID
      ? await request({ type: "session:model", model, sessionID })
      : await request({ type: "settings:update", patch: { defaultModel: model } })
    if (!response.ok) {
      setModelChange((current) => current === pending ? null : current)
      showToast(response.error)
      return
    }
    const next = response.snapshot
    if (next) {
      setSnapshot((current) => {
        if (!current) return next
        if (!sessionID) return { ...current, config: next.config }
        return { ...current, sessions: current.sessions.map((session) =>
          session.id === sessionID ? next.sessions.find((item) => item.id === sessionID) ?? session : session,
        ) }
      })
      setModelChange((current) => current === pending ? null : current)
    }
  }

  async function newSession(input: SessionCreateInput) {
    if (creatingRef.current) return
    creatingRef.current = true
    setCreating(true)
    try {
      const window = await chrome.windows.getCurrent().catch(() => undefined)
      // `null` preserva a escolha explícita dos padrões do servidor no diálogo.
      // Sem `model`: o worker usa o modelo padrão das configurações, em vez do
      // modelo que estava selecionado na conversa anterior.
      const response = await request({ type: "session:new", windowId: window?.id, input })
      if (!response.ok) {
        setCreateError(response.error)
        return
      }
      applySelectedSession(response)
      setCreateDialog(false)
      if (response.groupCreated) {
        showToast(t("app.toast.groupCreated"))
      }
      const createdID = response.snapshot?.activeSessionID
      if (createdID) {
        setDrafts((current) => {
          const pending = current.none
          if (!pending) return current
          const next = { ...current, [createdID]: pending.append(current[createdID] ?? EMPTY_DRAFT) }
          delete next.none
          return next
        })
      }
    } finally {
      creatingRef.current = false
      setCreating(false)
    }
  }

  function openCreateDialog() {
    setCreateError(null)
    setCreateDialog(true)
  }

  async function changeAgent(agent: string) {
    const id = snapshot?.activeSessionID
    if (!id || agentChanging || !agent) return
    setAgentChanging(id)
    const response = await request({ type: "session:agent", id, agent })
    setAgentChanging(null)
    if (!response.ok) {
      showToast(response.error)
      return
    }
    const updated = response.snapshot?.sessions.find((session) => session.id === id)
    if (updated) setSnapshot((current) => current ? {
      ...current,
      sessions: current.sessions.map((session) => session.id === id ? updated : session),
    } : current)
  }

  async function selectSession(id: string) {
    const response = await request({ type: "session:select", id })
    if (!response.ok) showToast(response.error)
    else applySelectedSession(response)
  }

  async function deleteSession(targetId?: string) {
    const id = targetId ?? snapshot?.activeSessionID
    if (!id) return
    if (!window.confirm(t("app.confirm.deleteSession"))) return
    const response = await request({ type: "session:delete", id })
    if (!response.ok) showToast(response.error)
    else setDrafts((current) => {
      const next = { ...current }
      delete next[id]
      return next
    })
  }

  async function attachCurrentTab() {
    const sessionID = snapshot?.activeSessionID
    if (!sessionID) return
    const response = await request({ type: "tabs:attach-current", sessionID })
    if (!response.ok) {
      showToast(response.error)
      return
    }
    try {
      setContextResult({ sessionID, tabs: await listSessionTabs(sessionID), error: null })
    } catch (error) {
      setContextResult({
        sessionID,
        tabs: [],
        error: error instanceof Error ? error.message : String(error),
      })
    }
  }

  async function detachTab(tabID: number) {
    const sessionID = snapshot?.activeSessionID
    if (!sessionID) return
    const response = await request({ type: "tabs:detach", sessionID, tabID })
    if (!response.ok) {
      showToast(response.error)
      return
    }
    setContextResult({ sessionID, tabs: response.tabs ?? [], error: null })
  }

  async function addFiles(files: readonly File[]) {
    const attachments: DraftFile[] = []
    if (!files.length) return
    setReadingFiles((count) => count + 1)
    try {
      for (const file of files) {
        try {
          attachments.push(await DraftFiles.fromFile(file))
        } catch (error) {
          showFileError(error, file.name)
        }
      }
      if (attachments.length) updateDraft(draftKey, (current) => current.append({ items: attachments }))
    } finally {
      setReadingFiles((count) => count - 1)
    }
  }

  function addTextFile(name: string, text: string): boolean {
    try {
      const file = DraftFiles.fromText(name, text)
      updateDraft(draftKey, (current) => current.append({ items: [file] }))
      return true
    } catch (error) {
      showFileError(error, name)
      return false
    }
  }

  function showFileError(error: unknown, name: string) {
    const key = error instanceof DraftFileError
      ? error.reason === "tooLarge" ? "composer.fileTooLarge" : "composer.fileUnsupported"
      : "composer.fileReadFailed"
    showToast(t(key, { name }))
  }

  async function send() {
    if (draft.empty || creatingRef.current || sendingRef.current || agentChanging) return
    const sessionID = snapshot?.activeSessionID
    if (!sessionID) {
      openCreateDialog()
      return
    }
    sendingRef.current = true
    setSending(true)
    const messageID = draft.submissionID()
    const submitted = new ConversationDraft(draft.text, draft.items, messageID)
    updateDraft(draftKey, () => EMPTY_DRAFT)
    try {
      const match = /^\/([^\s]+)\s*([\s\S]*)$/.exec(submitted.text.trim())
      const command = match && snapshot?.commands.find((item) => item.name === match[1])
      const response = command
        ? await request({ type: "command", input: { ...submitted.toPrompt(match[2]), name: command.name, sessionID, delivery: "steer" } })
        : await request({ type: "prompt", input: { ...submitted.toPrompt(), id: messageID, sessionID, delivery: "steer" } })
      if (!response.ok) {
        updateDraft(draftKey, (current) => submitted.restoreAfterFailure(current))
        if (!response.failure) showToast(response.error)
      }
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  async function decide(decision: PermissionDecision) {
    if (!activePermission) return
    const id = activePermission.id
    setPermissions((current) => current.filter((item) => item.id !== id))
    const response = await request({ type: "permission:respond", requestId: id, decision })
    if (!response.ok) showToast(response.error)
  }

  async function respondForm(form: FormInfo, answer: FormAnswer) {
    setFormBusyID(form.id)
    const response = await request({
      type: "form:respond",
      sessionID: form.sessionID,
      formID: form.id,
      answer,
    })
    setFormBusyID(null)
    if (!response.ok) showToast(response.error)
  }

  async function cancelForm(form: FormInfo) {
    setFormBusyID(form.id)
    const response = await request({
      type: "form:cancel",
      sessionID: form.sessionID,
      formID: form.id,
    })
    setFormBusyID(null)
    if (!response.ok) showToast(response.error)
  }

  if (!snapshot) {
    return (
      <div className="app">
        <div className="empty">
          <div className="thinking">
            <span />
            <span />
            <span /> {t("app.loadingInline")}
          </div>
        </div>
        {toast ? (
          <div className="toast" role="status" aria-live="polite">
            {toast}
          </div>
        ) : null}
      </div>
    )
  }

  const backendClass =
    snapshot.connection.phase === "online"
      ? "ok"
      : snapshot.connection.phase === "offline"
        ? "err"
        : "warn"
  const statusLabel =
    snapshot.connection.phase === "online"
      ? t("app.status.online")
      : snapshot.connection.phase === "offline"
        ? t("app.status.offline")
        : snapshot.connection.phase === "connecting"
          ? t("app.status.connecting")
          : t("app.status.unknown")
  const offlineReason = !snapshot.config
    ? null
    : snapshot.connection.phase === "offline"
      ? t("app.offline.startServer")
      : snapshot.connection.phase === "connecting"
        ? t("app.offline.connecting")
        : snapshot.connection.phase === "unconfigured"
          ? t("app.offline.unconfigured")
           : null
  const connectionLabel = `${t("app.apiTitle", {
    status: statusLabel,
    detail: snapshot.connection.detail ?? undefined,
  })} · ${describeRelay(snapshot.relay, locale)}`
  const pendingModel = modelChange?.sessionID === snapshot.activeSessionID ? modelChange.model : undefined
  const currentModel = pendingModel ?? activeSession?.model ?? snapshot.config?.defaultModel ?? snapshot.defaultModel
  const modelInfo = snapshot.models.find(
    (model) =>
      model.id === currentModel?.id &&
      model.providerID === currentModel?.providerID,
  )
  const usageStats = sessionStats(
    snapshot.messages,
    modelInfo,
    activeSession,
    snapshot.contextUsage,
  )

  return (
    <div className="app">
      <div className="header">
        {snapshot.config ? <IconButton onClick={toggleDrawer} active={drawerOpen} aria-expanded={drawerOpen} aria-label={drawerOpen ? t("drawer.close") : t("drawer.open")} title={drawerOpen ? t("drawer.close") : t("drawer.open")}><PanelLeft size={16} /></IconButton> : null}
        {!activeSession || !snapshot.config ? <div className="brand">
          <span className="brand-mark" role="img" aria-label={t("app.brand")}>
            <Logo size={15} />
          </span>
          <span className="brand-text" aria-hidden="true">{t("app.brand")}</span>
        </div> : (
          <div className="header-title">
          <span className="session-title" title={sessionLabel(activeSession)}>
            {sessionLabel(activeSession)}
          </span>
          </div>
        )}
        <span className="spacer" />
        <Badge pill tone={backendClass}
          className="status header-connection-status"
          role="status"
          title={connectionLabel}
          aria-label={connectionLabel}
        >
          <span className={`dot ${backendClass}`} aria-hidden="true" />
        </Badge>
        {snapshot.config ? <IconButton onClick={openCreateDialog} disabled={creating} aria-busy={creating} aria-label={t("session.new")} title={creating ? t("session.newBusy") : t("session.new")}><Plus size={16} /></IconButton> : null}
        <IconButton
          title={t("app.settingsTitle")}
          aria-label={t("app.settingsTitle")}
          onClick={() => void request({ type: "open:options" })}
        >
          <Settings size={16} />
        </IconButton>
      </div>

      {!snapshot.config ? (
        <Onboarding
          relay={snapshot.relay}
          error={pairError}
          busy={pairBusy}
          onPair={pair}
          onReconnect={() => void request({ type: "relay:reconnect" })}
        />
      ) : (
        <main className="workspace">
          <SessionDrawer
            open={drawerOpen}
            pinned={drawerPinned}
            sessions={snapshot.sessions}
            activeID={snapshot.activeSessionID}
            busy={snapshot.busy}
            creating={creating}
            meta={snapshot.sessionMeta ?? []}
            onHoverOpen={hoverOpenDrawer}
            onHoverClose={hoverCloseDrawer}
            onClose={closeDrawer}
            onSelect={(id) => void selectSession(id)}
            onNew={openCreateDialog}
            onDelete={(id) => void deleteSession(id)}
            projects={projectCatalog?.projects}
            configuredDirectory={snapshot.config.directory}
          />
          <ConnectionBanner
            connection={snapshot.connection}
            relay={snapshot.relay}
            onRetry={() => void request({ type: "connection:reconnect" })}
            onRetryRelay={() => void request({ type: "relay:reconnect" })}
            onOpenOptions={() => void request({ type: "open:options" })}
          />
          <Chat
            key={`chat:${snapshot.activeSessionID ?? "none"}`}
            messages={snapshot.messages}
            busy={snapshot.busy}
            onSuggestion={setDraft}
            forms={snapshot.forms}
            busyFormID={formBusyID}
            onFormSubmit={(form, answer) => void respondForm(form, answer)}
            onFormCancel={(form) => void cancelForm(form)}
            toolDisplay={snapshot.config?.toolDisplay ?? "grouped"}
          />
          {snapshot.statusMessage ? (
            <div className="status-banner">
              <span className="spinner" />
              {snapshot.statusMessage}
            </div>
          ) : null}
          <Composer
            key={draftKey}
            activeSessionID={snapshot.activeSessionID}
            models={snapshot.models}
            currentModel={currentModel}
            onModelChange={(model) => void changeModel(model)}
            agents={activeRoles?.roles ?? []}
            activeAgent={activeSession?.agent}
            agentChanging={!!agentChanging || !online}
            onAgentChange={(agent) => void changeAgent(agent)}
            contextTabs={contextTabs}
            contextError={contextError}
            onAttachTab={() => void attachCurrentTab()}
            onDetachTab={(tabID) => void detachTab(tabID)}
            draft={draft}
            busy={snapshot.busy}
            sending={sending || creating || !!agentChanging || readingFiles > 0}
            disabled={!snapshot.config}
            blockedReason={offlineReason}
            modelInputs={modelInfo?.capabilities?.input}
            relayConnected={snapshot.relay.connected}
            stats={usageStats}
            commands={snapshot.commands}
            onChange={setDraft}
            onFiles={(files) => void addFiles(files)}
            onTextFile={addTextFile}
            onRemove={(id) => updateDraft(draftKey, (current) => current.remove(id))}
            onComment={(id, comment) => updateDraft(draftKey, (current) => current.comment(id, comment))}
            onSend={() => void send()}
            onStop={() => void request({ type: "interrupt" })}
          />
        </main>
      )}

      {createDialog ? (
        <SessionDialog
          configuredDirectory={snapshot.config?.directory}
          projects={projectCatalog?.projects ?? []}
          projectsLoading={online && !projectCatalog}
          projectsError={projectCatalog?.error ?? null}
          creating={creating}
          obscured={!!activePermission}
          error={createError}
          onClose={() => { setCreateDialog(false); setCreateError(null) }}
          onCreate={(input) => { setCreateError(null); void newSession(input) }}
        />
      ) : null}

      {activePermission ? (
        <div className="overlay">
          <PermissionCard
            request={activePermission}
            sessionLabel={
              activePermission.sessionID && activePermission.sessionID !== snapshot.activeSessionID
                ? sessionLabel(
                    snapshot.sessions.find((session) => session.id === activePermission.sessionID) ?? {
                      id: activePermission.sessionID,
                    },
                    locale,
                  )
                : undefined
            }
            onDecision={(decision) => void decide(decision)}
          />
        </div>
      ) : null}

      {toast ? (
        <div className="toast" role="status" aria-live="polite">
          {toast}
        </div>
      ) : null}
    </div>
  )
}
