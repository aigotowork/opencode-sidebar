import { useEffect, useRef, useState } from "react"
import type { ComponentProps, ReactNode } from "react"
import type { Meta, StoryObj } from "@storybook/react-vite"
import { expect, screen } from "storybook/test"
import type { ModelRef, SessionCreateInput, SessionInfo } from "@opencode/client"
import { Menu, Plus, Settings } from "lucide-react"
import { SessionDrawer } from "../sidepanel/SessionDrawer"
import { SessionDialog } from "../sidepanel/SessionDialog"
import { Composer } from "../sidepanel/Composer"
import { Chat } from "../sidepanel/Chat"
import { ConnectionBanner } from "../sidepanel/ConnectionBanner"
import { Onboarding } from "../sidepanel/Onboarding"
import { PermissionCard } from "../components/PermissionCard"
import { Logo } from "../components/icons"
import { FormCard } from "../components/FormCard"
import { Button, Dialog, IconButton } from "../components/ui"
import { ConversationDraft, DraftFiles } from "../shared/draft"
import { useI18n } from "../shared/i18n/react"
import type { BrowserTabContext, ChatMessage } from "../shared/types"
import type { UiRequest, UiResponse } from "../shared/protocol"
import * as fixtures from "./fixtures"

const meta = { title: "User Journeys/Side Panel", parameters: { layout: "centered" } } satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

function SidePanelShell({ children }: { children: ReactNode }) {
  return <div style={{ width: "min(380px, calc(100vw - 32px))", height: 720, border: "1px solid var(--line)", borderRadius: 16, overflow: "hidden", boxShadow: "var(--shadow)", display: "flex", flexDirection: "column", background: "var(--bg, #fff)", position: "relative", isolation: "isolate" }}>
    <div className="app" style={{ height: "100%", minHeight: 0, position: "relative" }}>{children}</div>
  </div>
}

/** O mock só existe no canvas sem runtime; nunca substitui uma extensão real. */
function StorySessionDialog(props: ComponentProps<typeof SessionDialog>) {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    if (typeof globalThis.chrome?.runtime?.sendMessage === "function") {
      queueMicrotask(() => setReady(true))
      return
    }
    const original = Object.getOwnPropertyDescriptor(globalThis, "chrome")
    const runtime = { sendMessage: async (message: UiRequest): Promise<UiResponse> => message.type === "agents:list" ? { ok: true, agents: fixtures.agents } : { ok: false, error: "This Storybook canvas only simulates agent discovery." } }
    Object.defineProperty(globalThis, "chrome", { configurable: true, value: { ...globalThis.chrome, runtime } })
    queueMicrotask(() => setReady(true))
    return () => {
      if (original) Object.defineProperty(globalThis, "chrome", original)
      else Reflect.deleteProperty(globalThis, "chrome")
    }
  }, [])
  return ready ? <SessionDialog {...props} /> : null
}

interface WorkspaceProps {
  empty?: boolean
  drawer?: boolean
  create?: boolean
  approvals?: boolean
  permission?: boolean
  disconnected?: boolean
  streaming?: boolean
}

function Workspace({ empty = false, drawer = false, create = false, approvals = false, permission = false, disconnected = false, streaming = false }: WorkspaceProps) {
  const { t, locale } = useI18n()
  const content = fixtures.localizedStoryContent(locale)
  const [sessions, setSessions] = useState(content.sessions)
  const [activeID, setActiveID] = useState(content.sessions[0].id)
  const [conversations, setConversations] = useState<Record<string, ChatMessage[]>>(() => {
    const history = content.sessions.map((session, index) => {
      if (empty) return [session.id, []] as const
      if (index > 0) {
        const summary = fixtures.assistantMessage(content.continueReply(session.title ?? session.id), `summary_${session.id}`)
        return [session.id, [summary]] as const
      }
      if (!streaming) return [session.id, content.messages] as const
      const text = Array.from({ length: 12 }, () => content.reviewReply).join("\n\n")
      const reply = { ...fixtures.assistantMessage(text, "streaming-preview"), streaming: true }
      return [session.id, [...content.messages, reply]] as const
    })
    return Object.fromEntries(history)
  })
  const [drafts, setDrafts] = useState<Record<string, ConversationDraft>>(() => ({ [activeID]: disconnected ? content.offlineDraft : new ConversationDraft() }))
  const [drawerOpen, setDrawerOpen] = useState(drawer)
  const [pinned, setPinned] = useState(drawer)
  const [dialogOpen, setDialogOpen] = useState(create)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [tabs, setTabs] = useState<BrowserTabContext[]>(fixtures.contextTabs)
  const [connection, setConnection] = useState(disconnected ? fixtures.offline : fixtures.online)
  const [relay, setRelay] = useState(disconnected ? fixtures.relayOffline : fixtures.relayOnline)
  const [runningID, setRunningID] = useState<string | null>(streaming ? content.sessions[0].id : null)
  const [permissionOpen, setPermissionOpen] = useState(permission)
  const [formPending, setFormPending] = useState(approvals)
  const [notice, setNotice] = useState("")
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current) }, [])
  useEffect(() => {
    if (!streaming || !runningID) return
    const interval = setInterval(() => {
      setConversations((current) => ({
        ...current,
        [runningID]: current[runningID].map((message) =>
          message.kind === "assistant" && message.id === "streaming-preview" && message.text.length < 12_000
            ? { ...message, text: `${message.text}\n\n${content.reviewReply}` }
            : message,
        ),
      }))
    }, 1000)
    return () => clearInterval(interval)
  }, [streaming, runningID, content.reviewReply])
  const active = sessions.find((session) => session.id === activeID)
  const draft = drafts[activeID] ?? new ConversationDraft()
  const messages = conversations[activeID] ?? []
  const busy = runningID !== null
  const blockedReason = connection.phase !== "online" ? content.blockedReason : null

  function updateDraft(next: ConversationDraft) {
    setDrafts((current) => ({ ...current, [activeID]: next }))
  }
  function updateSession(change: Partial<SessionInfo>) {
    setSessions((current) => current.map((session) => session.id === activeID ? { ...session, ...change } : session))
  }
  function appendMessage(id: string, message: ChatMessage) {
    setConversations((current) => ({ ...current, [id]: [...(current[id] ?? []), message] }))
  }
  function send() {
    if (draft.empty || blockedReason) return
    const id = activeID
    appendMessage(id, { kind: "user", id: crypto.randomUUID(), text: draft.text, attachments: draft.items.map((item) => ({ name: item.kind === "file" ? item.name : item.text })), time: Date.now() })
    updateDraft(new ConversationDraft())
    if (busy) return
    setRunningID(id)
    timer.current = setTimeout(() => {
      appendMessage(id, fixtures.assistantMessage(content.reviewReply, crypto.randomUUID()))
      setRunningID(null)
      timer.current = null
    }, 1400)
  }
  function stop() {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    if (runningID) {
      setConversations((current) => ({
        ...current,
        [runningID]: [
          ...current[runningID].map((message) => message.kind === "assistant" && message.streaming ? { ...message, streaming: false } : message),
          fixtures.assistantMessage(content.stoppedReply, crypto.randomUUID()),
        ],
      }))
    }
    setRunningID(null)
  }
  function createSession(input: SessionCreateInput) {
    const directory = input.location?.directory ?? fixtures.projects[0].canonical
    const project = fixtures.projects.find((item) => item.canonical === directory || item.sandboxes.includes(directory))
    const session = fixtures.makeSession(crypto.randomUUID(), content.newTitle, directory, project?.id, input.agent ?? "opencode-sidebar")
    setSessions((current) => [session, ...current])
    setActiveID(session.id)
    setDialogOpen(false)
    setDrawerOpen(false)
  }
  function deleteSession(id: string) {
    const remaining = sessions.filter((session) => session.id !== id)
    if (!remaining.length) remaining.push(fixtures.makeSession(crypto.randomUUID(), content.newTitle))
    setSessions(remaining)
    if (id === activeID) setActiveID(remaining[0].id)
  }

  return <SidePanelShell>
    <header className="topbar" style={{ height: 44, minHeight: 44, display: "flex", alignItems: "center", gap: 8, padding: "0 10px", borderBottom: "1px solid var(--line)" }}>
      <IconButton title={pinned ? t("drawer.close") : t("drawer.open")} aria-label={t("drawer.title")} active={pinned} onClick={() => { setPinned(!pinned); setDrawerOpen(!pinned) }}><Menu size={16} /></IconButton>
      <Logo size={15} />
      <strong style={{ fontSize: 12, flex: 1 }}>OpenCode Sidebar</strong>
      <span className="status" title={connection.phase} aria-label={connection.phase === "online" ? t("app.status.online") : t("app.status.offline")}><span className={`dot ${connection.phase === "online" ? "ok" : "warn"}`} /></span>
      <IconButton aria-label={t("session.new")} title={t("session.new")} onClick={() => setDialogOpen(true)}><Plus size={16} /></IconButton>
      <IconButton aria-label={t("app.settingsTitle")} title={t("app.settingsTitle")} onClick={() => setSettingsOpen(true)}><Settings size={15} /></IconButton>
    </header>
    <ConnectionBanner connection={connection} relay={relay} onRetry={() => setConnection(fixtures.online)} onRetryRelay={() => setRelay(fixtures.relayOnline)} onOpenOptions={() => setSettingsOpen(true)} />
    {notice ? <div className="note" role="status" style={{ padding: 8 }}>{notice}</div> : null}
    <Chat key={activeID} messages={messages} busy={busy} onSuggestion={(text) => updateDraft(draft.withText(text))} />
    {approvals ? <div style={{ padding: "0 12px 8px", maxHeight: 320, overflow: "auto", display: "grid", gap: 8 }}>
      {formPending ? <FormCard form={content.form} onSubmit={(answer) => { setFormPending(false); appendMessage(activeID, fixtures.assistantMessage(content.checksReply(String(answer.checks)), crypto.randomUUID())) }} onCancel={() => { setFormPending(false); setNotice(content.checksCancelled) }} /> : <Button onClick={() => setFormPending(true)}>{content.chooseAgain}</Button>}
    </div> : null}
    <Composer activeSessionID={activeID} models={fixtures.models} currentModel={active?.model ?? fixtures.defaultModel} onModelChange={(model: ModelRef) => updateSession({ model })} agents={fixtures.agents} activeAgent={active?.agent} onAgentChange={(agent) => updateSession({ agent })} contextTabs={tabs}
      onAttachTab={() => {
        const next = fixtures.contextTabs.find((tab) => !tabs.some((connected) => connected.id === tab.id))
        if (next) setTabs((current) => [...current, next])
        setNotice(next ? content.connectedTab(next.title) : content.tabsAlreadyConnected)
      }} onDetachTab={(id) => setTabs((current) => current.filter((tab) => tab.id !== id))}
      draft={draft} busy={busy} sending={false} relayConnected={relay.connected} blockedReason={blockedReason} commands={[]} stats={messages.length ? { contextUsed: 12480, percent: 6, cost: 0.0248 } : null}
      onChange={(text) => updateDraft(draft.withText(text))} onRemove={(id) => updateDraft(draft.remove(id))} onComment={(id, comment) => updateDraft(draft.comment(id, comment))}
      onFiles={(files) => void Promise.all(files.map((file) => DraftFiles.fromFile(file))).then((items) => setDrafts((current) => ({ ...current, [activeID]: (current[activeID] ?? new ConversationDraft()).append({ items }) }))).catch((error: unknown) => setNotice(error instanceof Error ? error.message : String(error)))}
      onTextFile={(name, text) => {
        try { updateDraft(draft.append({ items: [DraftFiles.fromText(name, text)] })); return true }
        catch { setNotice(content.fileTooLarge); return false }
      }} onSend={send} onStop={stop} />
    <SessionDrawer open={drawerOpen} pinned={pinned} sessions={sessions} activeID={activeID} busy={busy} meta={fixtures.sessionMeta} projects={fixtures.projects} configuredDirectory={fixtures.configuredDirectory} onHoverOpen={() => setDrawerOpen(true)} onHoverClose={() => { if (!pinned) setDrawerOpen(false) }} onClose={() => { setDrawerOpen(false); setPinned(false) }} onSelect={setActiveID} onNew={() => { setDrawerOpen(false); setDialogOpen(true) }} onDelete={deleteSession} />
    {dialogOpen ? <StorySessionDialog configuredDirectory={fixtures.configuredDirectory} projects={fixtures.projects} projectsLoading={false} projectsError={null} creating={false} obscured={false} error={null} onClose={() => setDialogOpen(false)} onCreate={createSession} /> : null}
    {settingsOpen ? <Dialog open title={content.settingsTitle} onClose={() => setSettingsOpen(false)}><p>{content.settingsFolder(fixtures.configuredDirectory)}</p><p>{content.settingsHint}</p><Button onClick={() => { setConnection(fixtures.online); setRelay(fixtures.relayOnline); setSettingsOpen(false) }}>{content.reconnectReturn}</Button></Dialog> : null}
    {permissionOpen ? <div style={{ position: "absolute", inset: 0, zIndex: 100, background: "rgba(0,0,0,.25)", display: "grid", alignItems: "center", padding: 12 }}><PermissionCard request={content.permission} onDecision={(decision) => { setPermissionOpen(false); setNotice(decision.allowed ? content.permissionGranted(decision.scope ?? "once") : content.permissionDenied) }} /></div> : null}
  </SidePanelShell>
}

function PairingJourney() {
  const [paired, setPaired] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [relay, setRelay] = useState(fixtures.relayOffline)
  if (paired) return <Workspace empty />
  return <SidePanelShell><Onboarding relay={relay} busy={busy} error={error} onReconnect={() => setRelay(fixtures.relayOnline)} onPair={async (link) => {
    setError(null)
    let url: URL
    try { url = new URL(link) } catch { setError("Paste the full local pairing URL from opencode pair."); return }
    if (!["127.0.0.1", "localhost"].includes(url.hostname) || !url.pathname.startsWith("/auth/connect/")) { setError("Use the local /auth/connect/ link generated by opencode pair."); return }
    setBusy(true)
    await new Promise((resolve) => setTimeout(resolve, 750))
    setBusy(false)
    setPaired(true)
  }} /></SidePanelShell>
}

export const Step1_Onboarding: Story = { render: () => <PairingJourney /> }
export const Step2_EmptyWorkspace: Story = { render: () => <Workspace empty /> }
export const Step3_DrawerProjectBrowsing: Story = { render: () => <Workspace drawer /> }
export const Step3b_RecentSessions: Story = {
  render: () => <Workspace drawer />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { pressed: false, name: /最近会话|Recent sessions|Sessões recentes/ }))
    await expect(canvas.getByRole("button", { pressed: true, name: /最近会话|Recent sessions|Sessões recentes/ })).toBeVisible()
  },
}
export const Step4_CreateSessionDialog: Story = { render: () => <Workspace empty create /> }
export const Step5_ActiveConversationAndControls: Story = { render: () => <Workspace /> }
export const Step6_ApprovalsAndInteractiveForm: Story = { render: () => <Workspace approvals /> }
export const Step6b_PermissionDecision: Story = { render: () => <Workspace approvals permission /> }
export const Step7_OfflineAndRecovery: Story = { render: () => <Workspace disconnected /> }
export const Step8_InteractiveClosedLoop: Story = { render: () => <Workspace /> }
export const Step9_StreamingAndSteering: Story = {
  render: () => <Workspace streaming />,
  play: async ({ canvas, userEvent }) => {
    const input = canvas.getByRole("textbox")
    await userEvent.type(input, "请先处理滚动问题")
    await userEvent.keyboard("{Enter}")
    await expect(canvas.getByText("请先处理滚动问题", { exact: true })).toBeVisible()
    await expect(input).toHaveValue("")
  },
}

export const Step10_StreamingConfigurationAndBrowserContext: Story = {
  globals: { locale: "en" },
  render: () => <Workspace streaming />,
  play: async ({ canvas, userEvent }) => {
    await userEvent.click(canvas.getByRole("button", { name: /OpenCode agent:/ }))
    await expect(screen.getByRole("button", { name: "Plan" })).toBeEnabled()
    await userEvent.click(screen.getByRole("button", { name: "Plan" }))
    await expect(canvas.getByRole("button", { name: /OpenCode agent: Plan/ })).toBeVisible()
    await userEvent.click(canvas.getByRole("button", { name: /Claude Sonnet/ }))
    await expect(screen.getByRole("button", { name: "high" })).toBeEnabled()
    await userEvent.click(screen.getByRole("button", { name: "high" }))
    await userEvent.keyboard("{Escape}")
    await userEvent.click(canvas.getByRole("button", { name: "Show 2 connected tabs" }))
    await userEvent.click(screen.getByRole("button", { name: "Connect a new tab" }))
    await expect(canvas.getByRole("button", { name: /Show .* connected tab/ })).toBeVisible()
    await expect(canvas.getByRole("button", { name: /Stop/ })).toBeEnabled()
  },
}
