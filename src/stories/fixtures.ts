import type { AgentInfo, ModelInfo, ModelRef, Project, SessionInfo } from "@opencode/client"
import type { BrowserTabContext, ChatMessage, ConnectionState, FormInfo, PermissionRequest, RelayState, SessionMeta, ToolCallView } from "../shared/types"
import { ConversationDraft } from "../shared/draft"

export const fixtureTime = Date.UTC(2026, 11, 7, 9)
export const configuredDirectory = "/Users/alex/OpenCode/browser"

export const projects: Project[] = [
  { id: "project_extension", name: "opencode-sidebar", canonical: "/Users/alex/code/opencode-sidebar", sandboxes: ["/Users/alex/worktrees/browser-accessibility"], time: { created: fixtureTime, updated: fixtureTime, active: fixtureTime } },
  { id: "project_design", name: "design-workbench", canonical: "/Users/alex/code/design-workbench", sandboxes: ["/Users/alex/worktrees/design-tokens"], time: { created: fixtureTime, updated: fixtureTime, active: fixtureTime } },
]

export const agents: AgentInfo[] = [
  { id: "opencode-sidebar", name: "opencode-sidebar", mode: "primary", hidden: false, description: "Research and act in connected browser tabs", permissions: [], request: { settings: {}, headers: {}, body: {} } },
  { id: "build", name: "Build", mode: "primary", hidden: false, description: "Implement and verify changes", permissions: [], request: { settings: {}, headers: {}, body: {} } },
  { id: "plan", name: "Plan", mode: "primary", hidden: false, description: "Explore approaches before implementation", permissions: [], request: { settings: {}, headers: {}, body: {} } },
]

export const models: ModelInfo[] = [
  { id: "claude-sonnet-4-5", modelID: "claude-sonnet-4-5", providerID: "anthropic", name: "Claude Sonnet 4.5", capabilities: { tools: true, input: ["text", "image", "pdf"], output: ["text"] }, variants: [{ id: "medium" }, { id: "high" }], time: { released: fixtureTime }, cost: [{ input: 3, output: 15, cache: { read: 0.3, write: 3.75 } }], status: "active", enabled: true, limit: { context: 200000, output: 64000 } },
  { id: "gpt-5", modelID: "gpt-5", providerID: "openai", name: "GPT-5", capabilities: { tools: true, input: ["text", "image"], output: ["text"] }, variants: [{ id: "low" }, { id: "medium" }, { id: "high" }], time: { released: fixtureTime }, cost: [{ input: 1.25, output: 10, cache: { read: 0.125, write: 0 } }], status: "active", enabled: true, limit: { context: 400000, output: 128000 } },
]

export const defaultModel: ModelRef = { providerID: "anthropic", id: "claude-sonnet-4-5", variant: "medium" }

export function makeSession(id: string, title: string, directory = configuredDirectory, projectID = "project_browser", agent = "opencode-sidebar"): SessionInfo {
  return { id, title, projectID, agent, model: defaultModel, cost: 0.0248, tokens: { input: 12480, output: 740, reasoning: 120, cache: { read: 0, write: 0 } }, time: { created: fixtureTime, updated: fixtureTime }, location: { directory } }
}

export const sessions: SessionInfo[] = [
  makeSession("session_accessibility", "Audit checkout accessibility", projects[0].canonical, projects[0].id),
  makeSession("session_tabs", "Fix connected tab recovery", projects[0].sandboxes[0], projects[0].id, "build"),
  makeSession("session_tokens", "Review semantic color tokens", projects[1].canonical, projects[1].id, "plan"),
  makeSession("session_mobile", "Compare mobile navigation", projects[1].sandboxes[0], projects[1].id),
  makeSession("session_research", "Research accessible forms"),
  makeSession("session_release", "Summarize release notes"),
]

export const sessionMeta: SessionMeta[] = [
  { sessionID: sessions[1].id, busy: true, unread: false },
  { sessionID: sessions[2].id, busy: false, unread: true },
  { sessionID: sessions[5].id, busy: false, unread: true },
]

export const contextTabs: BrowserTabContext[] = [
  { id: 101, title: "Checkout · Acme Store", url: "https://shop.example.com/checkout", active: true },
  { id: 102, title: "Accessible forms · MDN", url: "https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms", active: false },
]

export const tools: ToolCallView[] = [
  { id: "tool_read", name: "browser_read_page", status: "ok", input: { tabId: 101 }, output: "Checkout: contact email, delivery address, Continue button. Email input is missing a label.", startedAt: fixtureTime, finishedAt: fixtureTime + 380 },
  { id: "tool_find", name: "browser_find", status: "ok", input: { query: "email", tabId: 101 }, output: "ref_12: textbox, placeholder Email address", startedAt: fixtureTime + 400, finishedAt: fixtureTime + 620 },
  { id: "tool_console", name: "browser_read_console_messages", status: "ok", input: { tabId: 101, onlyErrors: true }, output: "No console errors.", startedAt: fixtureTime + 650, finishedAt: fixtureTime + 900 },
]

export function assistantMessage(text: string, id = "assistant_summary"): Extract<ChatMessage, { kind: "assistant" }> {
  return { id, kind: "assistant", text, reasoning: "", tools: [], time: fixtureTime, streaming: false }
}

export const messages: ChatMessage[] = [
  { id: "user_audit", kind: "user", text: "Check this checkout for accessibility issues.", time: fixtureTime, attachments: [{ name: "Webpage quote · shop.example.com — ‘Enter your email to continue’" }] },
  { ...assistantMessage("I inspected the form and checked the console. The email field needs a visible label.\n\n```tsx\n<label htmlFor=\"email\">Email address</label>\n<input id=\"email\" type=\"email\" />\n```\n\nThe console is clean. Next, we can verify keyboard navigation."), tools, usage: { input: 12480, output: 740, cost: 0.0248 } },
  { id: "user_followup", kind: "user", text: "Which checks should we run next?", time: fixtureTime + 1000 },
  assistantMessage("Start with **keyboard navigation** and **required-field errors**. I can test both in the connected checkout tab.", "assistant_followup"),
]

export const form: FormInfo = {
  id: "form_checks", sessionID: sessions[0].id, title: "Choose the next accessibility checks",
  fields: [{ key: "checks", type: "multiselect", title: "What should I verify?", required: true, options: [{ value: "keyboard", label: "Keyboard navigation" }, { value: "validation", label: "Required-field errors" }, { value: "contrast", label: "Color contrast" }], default: ["keyboard"] }],
}

export const permission: PermissionRequest = { id: "permission_checkout", sessionID: sessions[0].id, kind: "action", tool: "computer", title: "Interact with the checkout form?", host: "shop.example.com", url: contextTabs[0].url, detail: "Focus the email field and test keyboard navigation. The order will not be submitted." }
export const online: ConnectionState = { phase: "online", failure: null, detail: null, attempts: 0, lastOnlineAt: fixtureTime, offlineSince: null }
export const offline: ConnectionState = { ...online, phase: "offline", failure: "unreachable", attempts: 2, offlineSince: fixtureTime }
export const relayOnline: RelayState = { connected: true, url: "ws://127.0.0.1:8799", lastSeenAt: fixtureTime }
export const relayOffline: RelayState = { connected: false, url: "ws://127.0.0.1:8799", reason: "missing_plugin" }
export const offlineDraft = new ConversationDraft("Keep checking the checkout keyboard flow when the connection returns.")

export function localizedStoryContent(locale: string) {
  if (locale !== "zh-CN") {
    return {
      sessions,
      messages,
      form,
      permission,
      offlineDraft,
      continueReply: (title: string) => `Ready to continue **${title}**. What would you like to explore?`,
      reviewReply: "I reviewed your request in the connected tabs. Start with the email field, then use **Tab** to verify the focus order. Would you like me to check validation next?",
      stoppedReply: "Stopped. You can revise your request and continue whenever you're ready.",
      newTitle: "New conversation",
      blockedReason: "Reconnect to send. Your draft is saved here.",
      checksReply: (value: string) => `I'll check: **${value}**.`,
      checksCancelled: "Checks cancelled. You can choose them again.",
      chooseAgain: "Choose checks again",
      reviewPermission: "Review browser permission",
      connectedTab: (title: string) => `Connected ${title}`,
      tabsAlreadyConnected: "Both available tabs are already connected.",
      fileTooLarge: "This file is too large. Try a smaller text attachment.",
      permissionGranted: (scope: string) => `Permission granted (${scope}). Ready to continue.`,
      permissionDenied: "Permission denied. You can review it again.",
      settingsTitle: "Workspace settings",
      settingsFolder: (dir: string) => `Browser folder: ${dir}`,
      settingsHint: "Roles and models can be changed in the composer. Drafts are preserved when switching conversations.",
      reconnectReturn: "Reconnect and return",
    }
  }

  const zhSessions: SessionInfo[] = [
    makeSession("session_accessibility", "审查结账页无障碍体验", projects[0].canonical, projects[0].id),
    makeSession("session_tabs", "修复已连接标签页恢复逻辑", projects[0].sandboxes[0], projects[0].id, "build"),
    makeSession("session_tokens", "核对语义色彩令牌", projects[1].canonical, projects[1].id, "plan"),
    makeSession("session_mobile", "对比移动端导航交互", projects[1].sandboxes[0], projects[1].id),
    makeSession("session_research", "调研无障碍表单规范"),
    makeSession("session_release", "整理版本发布说明"),
  ]

  const zhMessages: ChatMessage[] = [
    {
      id: "user_audit",
      kind: "user",
      text: "帮我检查这个结账页面的无障碍问题。",
      time: fixtureTime,
      attachments: [{ name: "网页摘录 · shop.example.com — “请输入邮箱以继续”" }],
    },
    {
      ...assistantMessage(
        "我已检查表单结构和控制台输出。邮箱输入框缺少可见标签：\n\n```tsx\n<label htmlFor=\"email\">Email address</label>\n<input id=\"email\" type=\"email\" />\n```\n\n控制台没有报错。接下来可以继续验证键盘焦点顺序。",
      ),
      tools,
      usage: { input: 12480, output: 740, cost: 0.0248 },
    },
    { id: "user_followup", kind: "user", text: "下一步应该先验证哪些检查项？", time: fixtureTime + 1000 },
    assistantMessage("建议先检查**键盘导航**和**必填项错误提示**，我可以直接在已连接的结账标签页里逐项验证。", "assistant_followup"),
  ]

  const zhForm: FormInfo = {
    id: "form_checks",
    sessionID: zhSessions[0].id,
    title: "选择下一批无障碍检查项",
    fields: [
      {
        key: "checks",
        type: "multiselect",
        title: "希望先验证哪些项目？",
        required: true,
        options: [
          { value: "keyboard", label: "键盘导航顺序" },
          { value: "validation", label: "必填项错误提示" },
          { value: "contrast", label: "文字与控件对比度" },
        ],
        default: ["keyboard"],
      },
    ],
  }

  const zhPermission: PermissionRequest = {
    id: "permission_checkout",
    sessionID: zhSessions[0].id,
    kind: "action",
    tool: "computer",
    title: "允许在结账表单中执行交互吗？",
    host: "shop.example.com",
    url: contextTabs[0].url,
    detail: "聚焦邮箱输入框并测试键盘导航顺序，不会提交订单。",
  }

  return {
    sessions: zhSessions,
    messages: zhMessages,
    form: zhForm,
    permission: zhPermission,
    offlineDraft: new ConversationDraft("恢复连接后，继续检查结账页的键盘导航流程。"),
    continueReply: (title: string) => `已准备好继续处理 **${title}**，接下来想先看哪一部分？`,
    reviewReply: "我已在已连接的标签页中复核了请求。建议从邮箱输入框开始按 **Tab** 检查焦点顺序，需要继续验证表单校验吗？",
    stoppedReply: "已停止当前生成。你可以修改要求后随时继续。",
    newTitle: "新会话",
    blockedReason: "请重新连接后再发送，当前草稿已保留在此处。",
    checksReply: (value: string) => `我将依次检查：**${value}**。`,
    checksCancelled: "已取消本次检查选择，可随时重新选择。",
    chooseAgain: "重新选择检查项",
    reviewPermission: "查看浏览器权限请求",
    connectedTab: (title: string) => `已连接 ${title}`,
    tabsAlreadyConnected: "当前可用标签页均已连接。",
    fileTooLarge: "文件过大，请尝试更小的文本附件。",
    permissionGranted: (scope: string) => `已授予权限（${scope}），可以继续执行。`,
    permissionDenied: "已拒绝此次权限，你可以随时重新查看。",
    settingsTitle: "工作区设置",
    settingsFolder: (dir: string) => `浏览器文件夹：${dir}`,
    settingsHint: "角色和模型可在输入框下方直接切换；切换会话时草稿会自动保留。",
    reconnectReturn: "重新连接并返回",
  }
}
