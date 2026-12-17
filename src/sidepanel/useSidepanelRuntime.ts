import { useCallback, useEffect, useRef, useState } from "react"
import type { Project } from "@opencode/client"
import { PORT_NAME, type UiEvent } from "../shared/protocol"
import type { AppSnapshot, BrowserTabContext, PermissionRequest } from "../shared/types"
import { DraftInbox } from "../shared/storage"
import { ConversationDraft } from "../shared/draft"
import { request } from "./api"

export const EMPTY_DRAFT = new ConversationDraft()

export async function listSessionTabs(sessionID: string): Promise<BrowserTabContext[]> {
  const response = await request({ type: "tabs:list", sessionID })
  if (!response.ok) throw new Error(response.error)
  return response.tabs ?? []
}

export function useDrawerState() {
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [drawerPinned, setDrawerPinned] = useState(false)
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) clearTimeout(hoverTimerRef.current)
    hoverTimerRef.current = null
  }, [])

  const closeDrawer = useCallback(() => {
    clearHoverTimer()
    setDrawerOpen(false)
    setDrawerPinned(false)
  }, [clearHoverTimer])

  const toggleDrawer = useCallback(() => {
    if (drawerOpen && drawerPinned) {
      closeDrawer()
      return
    }
    clearHoverTimer()
    setDrawerOpen(true)
    setDrawerPinned(true)
  }, [drawerOpen, drawerPinned, closeDrawer, clearHoverTimer])

  const hoverOpenDrawer = useCallback(() => {
    clearHoverTimer()
    setDrawerOpen(true)
  }, [clearHoverTimer])

  const hoverCloseDrawer = useCallback(() => {
    if (drawerPinned) return
    clearHoverTimer()
    hoverTimerRef.current = setTimeout(() => setDrawerOpen(false), 180)
  }, [drawerPinned, clearHoverTimer])

  useEffect(() => () => {
    if (hoverTimerRef.current !== null) clearTimeout(hoverTimerRef.current)
  }, [])

  return {
    drawerOpen,
    drawerPinned,
    closeDrawer,
    toggleDrawer,
    hoverOpenDrawer,
    hoverCloseDrawer,
  }
}

export function useSidepanelRuntime({
  createDialog,
  onError,
}: {
  createDialog: boolean
  onError: (message: string) => void
}) {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null)
  const [permissions, setPermissions] = useState<PermissionRequest[]>([])
  const [drafts, setDrafts] = useState<Record<string, ConversationDraft>>({})
  const [projectResult, setProjectResult] = useState<{
    serverUrl: string
    projects: Project[]
    error?: string
  } | null>(null)
  const [contextResult, setContextResult] = useState<{
    sessionID: string
    tabs: BrowserTabContext[]
    error: string | null
  } | null>(null)
  const onErrorRef = useRef(onError)

  useEffect(() => {
    onErrorRef.current = onError
  }, [onError])

  const updateDraft = useCallback(
    (key: string, update: (current: ConversationDraft) => ConversationDraft) => {
      setDrafts((current) => ({ ...current, [key]: update(current[key] ?? EMPTY_DRAFT) }))
    },
    [],
  )

  const serverUrl = snapshot?.config?.baseUrl
  const online = snapshot?.connection.phase === "online"
  useEffect(() => {
    if (!serverUrl || !online) return
    let current = true
    void request({ type: "projects:list" }).then((response) => {
      if (!current) return
      setProjectResult(
        response.ok
          ? { serverUrl, projects: response.projects ?? [] }
          : { serverUrl, projects: [], error: response.error },
      )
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
  }, [updateDraft])

  useEffect(() => {
    let disposed = false
    let port: chrome.runtime.Port | null = null
    let timer: ReturnType<typeof setTimeout> | null = null

    const handle = (message: UiEvent) => {
      if (message.type === "snapshot") setSnapshot(message.snapshot)
      if (message.type === "sessions:meta") {
        setSnapshot((current) => (current ? { ...current, sessionMeta: message.items } : current))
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
        setPermissions((current) => current.filter((item) => item.id !== message.requestId))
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
        else if (!response.ok) onErrorRef.current(response.error)
      })
    }

    connect()
    return () => {
      disposed = true
      if (timer) clearTimeout(timer)
      port?.disconnect()
    }
  }, [])

  const toolRevision =
    snapshot?.messages
      .flatMap((message) => (message.kind === "assistant" ? message.tools : []))
      .map((tool) => `${tool.id}:${tool.status}`)
      .join("|") ?? ""

  useEffect(() => {
    const sessionID = snapshot?.activeSessionID
    if (!sessionID) return
    let current = true
    void listSessionTabs(sessionID)
      .then((tabs) => {
        if (!current) return
        setContextResult({ sessionID, tabs, error: null })
      })
      .catch((error: unknown) => {
        if (!current) return
        setContextResult({
          sessionID,
          tabs: [],
          error: error instanceof Error ? error.message : String(error),
        })
      })
    return () => { current = false }
  }, [snapshot?.activeSessionID, toolRevision])

  const projectCatalog = projectResult?.serverUrl === serverUrl ? projectResult : null
  const hasCurrentContext = contextResult?.sessionID === snapshot?.activeSessionID
  const contextTabs = hasCurrentContext ? contextResult?.tabs ?? [] : []
  const contextError = hasCurrentContext ? contextResult?.error ?? null : null

  return {
    snapshot,
    setSnapshot,
    permissions,
    setPermissions,
    drafts,
    setDrafts,
    updateDraft,
    projectCatalog,
    contextTabs,
    contextError,
    setContextResult,
    online,
  }
}
