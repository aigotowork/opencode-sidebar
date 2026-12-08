import { useLayoutEffect, useRef, useState } from "react"
import { ArrowDown } from "lucide-react"
import type { ChatMessage, FormAnswer, FormInfo, ToolCallView } from "../shared/types"
import { Markdown } from "../components/Markdown"
import { PendingFormCard, ToolCard, ToolRunSummary, questionToolID } from "./ToolCard"
import { Logo } from "../components/icons"
import { activityText } from "./toolActivity"
import { normalizeToolName } from "./toolNames"
import { ToolsModal } from "./ToolsModal"
import { useI18n } from "../shared/i18n/react"
import { Attachment } from "./DraftItems"

export type ToolDisplay = "grouped" | "rows" | "full" | "hidden"

interface HiddenRun {
  texts: string[]
  errors: string[]
  questions: ToolCallView[]
}

interface Props {
  messages: ChatMessage[]
  busy: boolean
  onSuggestion: (text: string) => void
  forms?: FormInfo[]
  busyFormID?: string | null
  onFormSubmit?: (form: FormInfo, answer: FormAnswer) => void
  onFormCancel?: (form: FormInfo) => void
  /** Agrupadas no modal (padrão), linhas compactas ou cards completos. */
  toolDisplay?: ToolDisplay
}



/** Índice da primeira mensagem de assistente do run que contém `index`. */function runStartIndex(messages: ChatMessage[], index: number): number {
  let start = index
  while (start > 0 && messages[start - 1].kind === "assistant") start -= 1
  return start
}

/** Todas as tools (sem `question`) de cada run, indexadas pelo início dele. */
function collectRunTools(messages: ChatMessage[]): Map<number, ToolCallView[]> {
  const runs = new Map<number, ToolCallView[]>()
  messages.forEach((message, index) => {
    if (message.kind === "user") return
    const start = runStartIndex(messages, index)
    const list = runs.get(start) ?? []
    list.push(...message.tools.filter((tool) => tool.name !== "question"))
    runs.set(start, list)
  })
  return runs
}

export function Chat({ messages, busy, forms, busyFormID, onFormSubmit, onFormCancel, toolDisplay = "grouped" }: Props) {
  const { t, locale } = useI18n()
  const [openRunID, setOpenRunID] = useState<string | null>(null)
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
  const activity = hidden ? activityText(messages, locale) : t("app.waiting")
  let streamingIndex = -1
  messages.forEach((message, index) => {
    if (message.kind === "assistant" && message.streaming) streamingIndex = index
  })
  const runTools = collectRunTools(messages)
  const hiddenRuns = new Map<number, HiddenRun>()
  if (hidden) {
    messages.forEach((message, index) => {
      if (message.kind === "user") return
      const start = runStartIndex(messages, index)
      const run = hiddenRuns.get(start) ?? {
        texts: [],
        errors: [],
        questions: [],
      }
      if (message.text.trim()) run.texts.push(message.text)
      if (message.error) run.errors.push(message.error)
      for (const tool of message.tools) {
      if (normalizeToolName(tool.name) === "question") run.questions.push(tool)
      }
      hiddenRuns.set(start, run)
    })
  }
  const openStart = openRunID
    ? messages.findIndex((message) => message.id === openRunID)
    : -1
  const openTools = openStart >= 0 ? runTools.get(openStart) ?? [] : []

  const matchedToolIDs = new Set(
    messages.flatMap((message) =>
      message.kind === "assistant"
        ? message.tools.filter((tool) => normalizeToolName(tool.name) === "question").map((tool) => tool.id)
        : [],
    ),
  )
  // Forms que não têm um card de tool `question` visível (ex.: elicitation de
  // MCP) precisam de um lugar para serem respondidos, senão a sessão trava.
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
                {message.attachments?.map((attachment, index) => (
                  <Attachment key={index} {...attachment} />
                ))}
              </div>
            )
          }

          const start = runStartIndex(messages, index)
          const runEnds =
            index === messages.length - 1 || messages[index + 1].kind === "user"

          if (hidden) {
            if (!runEnds) return null
            const run = hiddenRuns.get(start)
            if (
              !run ||
              (!run.texts.length && !run.errors.length && !run.questions.length)
            ) {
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

          const tools = runTools.get(start) ?? []
          const inlineTools =
            toolDisplay === "grouped"
              ? message.tools.filter(
                  (tool) =>
                    normalizeToolName(tool.name) === "question" ||
                    tool.status === "running",
                )
              : message.tools
          const showGroupedTools =
            toolDisplay === "grouped" && runEnds && tools.length > 0
          const hasVisibleContent = Boolean(
            message.text ||
              message.reasoning ||
              message.error ||
              message.streaming ||
              inlineTools.length,
          )

          // Passos vazios (ou só com tools já concluídas no modo agrupado) não
          // têm o que mostrar; o resumo das tools aparece no fim do run.
          if (!hasVisibleContent && !showGroupedTools) return null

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
              {message.reasoning ? (
                <details className="reasoning">
                  <summary>{t("chat.reasoning")}</summary>
                  <div>{message.reasoning}</div>
                </details>
              ) : null}
              {message.text ? <Markdown text={message.text} /> : null}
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
              {showGroupedTools ? (
                tools.length === 1 ? (
                  inlineTools.some((tool) => tool.id === tools[0].id) ? null : (
                    <ToolCard
                      tool={tools[0]}
                      forms={forms}
                      busyFormID={busyFormID}
                      onFormSubmit={onFormSubmit}
                      onFormCancel={onFormCancel}
                      detailed={false}
                    />
                  )
                ) : tools.length > 1 ? (
                  <ToolRunSummary
                    tools={tools}
                    onOpen={() => setOpenRunID(messages[start].id)}
                  />
                ) : null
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
      {!hidden && openRunID && openTools.length ? (
        <ToolsModal
          tools={openTools}
          title={t("tool.modalTitle")}
          onClose={() => setOpenRunID(null)}
        />
      ) : null}
    </>
  )
}
