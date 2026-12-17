import { useLayoutEffect, useRef, useState } from "react"
import { ArrowDown, Check, Copy } from "lucide-react"
import type { ChatMessage, FormAnswer, FormInfo } from "../shared/types"
import { Markdown } from "../components/Markdown"
import { PendingFormCard, ToolCard, ToolRunSummary, questionToolID } from "./ToolCard"
import { Logo } from "../components/icons"
import { activityText } from "./toolActivity"
import { normalizeToolName } from "./toolNames"
import { ToolsModal } from "./ToolsModal"
import { ReasoningModal, ReasoningRunSummary } from "./ReasoningModal"
import { collectAssistantRuns, runStartIndex } from "./runActivity"
import { useI18n } from "../shared/i18n/react"
import { Attachment } from "./DraftItems"

export type ToolDisplay = "grouped" | "rows" | "full" | "hidden"

interface Props {
  messages: ChatMessage[]
  busy: boolean
  onSuggestion: (text: string) => void
  forms?: FormInfo[]
  busyFormID?: string | null
  onFormSubmit?: (form: FormInfo, answer: FormAnswer) => void
  onFormCancel?: (form: FormInfo) => void
  /** Grouped in modals (default), compact rows, full cards, or hidden. */
  toolDisplay?: ToolDisplay
}

export function Chat({ messages, busy, forms, busyFormID, onFormSubmit, onFormCancel, toolDisplay = "grouped" }: Props) {
  const { t, locale } = useI18n()
  const [openToolRunID, setOpenToolRunID] = useState<string | null>(null)
  const [openReasoningRunID, setOpenReasoningRunID] = useState<string | null>(null)
  const [copiedMessageID, setCopiedMessageID] = useState<string | null>(null)

  async function copyMessage(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedMessageID(id)
      setTimeout(() => setCopiedMessageID((current) => (current === id ? null : current)), 1600)
    } catch {
      // Ignore clipboard permission denial.
    }
  }
  const viewportRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const followingRef = useRef(true)
  const [showLatest, setShowLatest] = useState(false)

  function followLatest() {
    followingRef.current = true
    setShowLatest(false)
    const viewport = viewportRef.current
    if (viewport) viewport.scrollTop = viewport.scrollHeight
  }

  function handleScroll() {
    const viewport = viewportRef.current
    if (!viewport) return
    const atBottom = viewport.scrollHeight - viewport.scrollTop - viewport.clientHeight <= 2
    followingRef.current = atBottom
    setShowLatest(!atBottom)
  }

  useLayoutEffect(() => {
    if (followingRef.current) {
      const viewport = viewportRef.current
      if (viewport) viewport.scrollTop = viewport.scrollHeight
    }
  }, [messages, busy, forms, toolDisplay])

  useLayoutEffect(() => {
    const viewport = viewportRef.current
    const content = contentRef.current
    if (!viewport || !content || typeof ResizeObserver === "undefined") return
    const observer = new ResizeObserver(() => {
      if (followingRef.current) viewport.scrollTop = viewport.scrollHeight
    })
    observer.observe(content)
    observer.observe(viewport)
    return () => observer.disconnect()
  }, [])

  const hidden = toolDisplay === "hidden"
  const grouped = toolDisplay === "grouped"
  const activity = hidden ? activityText(messages, locale) : t("app.waiting")
  let streamingIndex = -1
  messages.forEach((message, index) => {
    if (message.kind === "assistant" && message.streaming) streamingIndex = index
  })

  const runs = collectAssistantRuns(messages)
  const openToolStart = openToolRunID
    ? messages.findIndex((message) => message.id === openToolRunID)
    : -1
  const openTools = openToolStart >= 0 ? runs.get(openToolStart)?.tools ?? [] : []
  const openReasoningStart = openReasoningRunID
    ? messages.findIndex((message) => message.id === openReasoningRunID)
    : -1
  const openReasonings = openReasoningStart >= 0 ? runs.get(openReasoningStart)?.reasonings ?? [] : []

  const matchedToolIDs = new Set(
    messages.flatMap((message) =>
      message.kind === "assistant"
        ? message.tools.filter((tool) => normalizeToolName(tool.name) === "question").map((tool) => tool.id)
        : [],
    ),
  )
  const orphanForms = (forms ?? []).filter((form) => {
    const id = questionToolID(form)
    return !id || !matchedToolIDs.has(id)
  })

  return (
    <>
      <div className="chat-viewport">
      <div className="chat" ref={viewportRef} onScroll={handleScroll}>
      <div className="chat-content" ref={contentRef}>
        {messages.length === 0 && !busy && orphanForms.length === 0 ? (
          <div className="empty chat-empty">
            <span className="chat-empty-logo" style={{ opacity: 0.35 }}><Logo size={28} /></span>
          </div>
        ) : null}
        {messages.map((message, index) => {
          if (message.kind === "user") {
            return (
              <div className="msg msg-user" key={message.id}>
                {message.text}
                {message.attachments?.map((attachment, attachmentIndex) => (
                  <Attachment key={attachmentIndex} {...attachment} />
                ))}
              </div>
            )
          }

          const start = runStartIndex(messages, index)
          const run = runs.get(start)
          const runEnds =
            index === messages.length - 1 || messages[index + 1].kind === "user"

          if (hidden) {
            if (!runEnds) return null
            if (!run || !run.hasHiddenModeContent) {
              return null
            }
            return (
              <div className="msg msg-assistant" key={`run_${messages[start].id}`}>
                {run.texts.map((text, textIndex) => (
                  <Markdown
                    key={`${messages[start].id}_t${textIndex}`}
                    text={text}
                  />
                ))}
                {run.questions.map((tool) => (
                  <ToolCard
                    key={tool.id}
                    tool={tool}
                    forms={forms}
                    busyFormID={busyFormID}
                    onFormSubmit={onFormSubmit}
                    onFormCancel={onFormCancel}
                    detailed={false}
                  />
                ))}
                {run.errors.map((error, errorIndex) => (
                  <div
                    className="error-banner"
                    key={`${messages[start].id}_e${errorIndex}`}
                  >
                    {error}
                  </div>
                ))}
              </div>
            )
          }

          const tools = run?.tools ?? []
          const reasonings = run?.reasonings ?? []
          const inlineTools = grouped
            ? message.tools.filter(
                (tool) =>
                  normalizeToolName(tool.name) === "question" ||
                  tool.status === "running",
              )
            : message.tools
          const showGroupedTools = grouped && runEnds && tools.length > 0
          const showGroupedReasoning = grouped && runEnds && reasonings.length > 0
          const showSingleToolCard =
            showGroupedTools &&
            tools.length === 1 &&
            !inlineTools.some((tool) => tool.id === tools[0].id)
          const showToolSummary = showGroupedTools && tools.length > 1
          const hasVisibleContent = Boolean(
            message.text ||
              (!grouped && message.reasoning) ||
              message.error ||
              message.streaming ||
              inlineTools.length,
          )

          if (!hasVisibleContent && !showGroupedTools && !showGroupedReasoning) return null

          return (
            <div className="msg msg-assistant" key={message.id}>
              {message.streaming && index === streamingIndex ? (
                <div className="row">
                  <span className="thinking">
                    <span />
                    <span />
                    <span /> {!message.text && message.tools.length === 0 ? t("app.working") : null}
                  </span>
                </div>
              ) : null}
              {!grouped && message.reasoning ? (
                <details className="reasoning">
                  <summary>{t("chat.reasoning")}</summary>
                  <div>{message.reasoning}</div>
                </details>
              ) : null}
              {message.text ? <Markdown text={message.text} streaming={message.streaming} /> : null}
              {!message.streaming && message.text ? (
                <div className={`msg-actions${copiedMessageID === message.id ? " copied" : ""}`}>
                  <button
                    type="button"
                    className="msg-copy-btn"
                    onClick={() => void copyMessage(message.id, message.text)}
                    aria-label={copiedMessageID === message.id ? t("chat.copied") : t("chat.copyMessage")}
                  >
                    {copiedMessageID === message.id ? <Check size={12} aria-hidden="true" /> : <Copy size={12} aria-hidden="true" />}
                    <span>{copiedMessageID === message.id ? t("chat.copied") : t("chat.copyMessage")}</span>
                  </button>
                </div>
              ) : null}
              {inlineTools.map((tool) => (
                <ToolCard
                  key={tool.id}
                  tool={tool}
                  forms={forms}
                  busyFormID={busyFormID}
                  onFormSubmit={onFormSubmit}
                  onFormCancel={onFormCancel}
                  detailed={toolDisplay === "full"}
                />
              ))}
              {message.error ? <div className="error-banner">{message.error}</div> : null}
              {showSingleToolCard ? (
                <ToolCard
                  tool={tools[0]}
                  forms={forms}
                  busyFormID={busyFormID}
                  onFormSubmit={onFormSubmit}
                  onFormCancel={onFormCancel}
                  detailed={false}
                />
              ) : null}
              {showGroupedReasoning || showToolSummary ? (
                <div className="run-summary-bar">
                  {showGroupedReasoning ? (
                    <ReasoningRunSummary
                      steps={reasonings}
                      streaming={run?.hasStreamingReasoning}
                      onOpen={() => setOpenReasoningRunID(messages[start].id)}
                    />
                  ) : null}
                  {showToolSummary ? (
                    <ToolRunSummary
                      tools={tools}
                      onOpen={() => setOpenToolRunID(messages[start].id)}
                    />
                  ) : null}
                </div>
              ) : null}
            </div>
          )
        })}
        {busy && (hidden || !messages.some((message) => message.kind === "assistant" && message.streaming)) ? (
          <div className="thinking">
            <span />
            <span />
            <span /> {activity}
          </div>
        ) : null}
        {orphanForms.map((form) => (
          <PendingFormCard
            key={form.id}
            form={form}
            busy={busyFormID === form.id}
            onSubmit={(answer) => onFormSubmit?.(form, answer)}
            onCancel={onFormCancel ? () => onFormCancel(form) : undefined}
          />
        ))}
      </div>
      </div>
      {showLatest ? <button className="chat-latest" onClick={followLatest} title={t("chat.latest")} aria-label={t("chat.latest")}><ArrowDown size={16} /></button> : null}
      </div>
      {!hidden && openToolRunID && openTools.length ? (
        <ToolsModal
          tools={openTools}
          title={t("tool.modalTitle")}
          onClose={() => setOpenToolRunID(null)}
        />
      ) : null}
      {!hidden && openReasoningRunID && openReasonings.length ? (
        <ReasoningModal
          steps={openReasonings}
          title={t("chat.reasoningModalTitle")}
          onClose={() => setOpenReasoningRunID(null)}
        />
      ) : null}
    </>
  )
}
