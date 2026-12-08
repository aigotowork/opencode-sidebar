# 网页接入 OpenCode Sidebar

## 获取与目录

在 GitHub Releases 下载 `opencode-sidebar-sdk.zip`，或使用完整包里的 `sdk/`。
不需要 npm 安装，不使用服务端 token，也不需要直接访问 OpenCode 本机 API。

```text
your-site/
  sdk/
    opencode-sidebar.js
    types/sdk/index.d.ts
    types/shared/pageProtocol.d.ts
  examples/page-integration.html
```

将文件部署到 HTTP/HTTPS 网站。不要使用 file:// 打开示例。需要本地测试时，可在此目录运行 `python3 -m http.server 8080`，访问 `http://localhost:8080/examples/page-integration.html`。

## 使用

```js
import { OpenCodeSidebar } from "/sdk/opencode-sidebar.js"

const client = new OpenCodeSidebar()
const state = await client.probe()
if (!state.available) {
  console.log(state.reason)
} else {
  const sessions = await client.listSessions({ project: "my-project" })
  const target = sessions[0]
  if (target) {
    await client.append({ text: "请检查这些反馈", files: [screenshotFile] }, {
      sessionID: target.id,
      id: crypto.randomUUID(),
    })
  }
}
```

TypeScript 项目可将声明文件保留在对应目录，通过编辑器的模块声明或项目路径映射关联 `types/sdk/index.d.ts`。它引用官方 `@opencode/client` 类型；纯 JS 运行不需要该依赖。

## 四个操作

| 方法 | 语义 |
|---|---|
| `probe(options?)` | 默认 1.5 秒探测，无需授权；返回 available 和不可用原因 |
| `listSessions({ project }, options?)` | 用户批准后返回一个精确项目的 `{ id, name }[]` |
| `append(content, options?)` | 将正文与附件追加到 composer，不发送 |
| `send(content, options?)` | 直接发送本次消息，不消费已有草稿；使用 steer |

`content` 基于官方 `SessionPromptInput` 的 `text` 与 `files`。图片属于附件，文本素材可由调用方转换为 `.txt` / `.json` 文件。网页 SDK 接受标准 `File` 或 `{ uri, name?, description? }`；线上协议只接受 base64 data URI，不接受远程 URL、本地路径、source 或 mention，不隐式 fetch。

`append` / `send` 的 options 支持可选 `sessionID`：省略时绑定请求接收时的当前会话；填写时使用指定会话，不强制切换面板。没有目标时返回 `NO_SESSION`。

列表必须提供一个精确项目名或 ID，没有全局搜索、项目枚举或路径查询。未命名项目使用规范目录的最后一段名称。拒绝 `/`、`.`、`..`、`~`、隐藏项目名及路径表达；忽略已归档会话和这些保留标题。歧义项目名会被拒绝。

## 授权、回执与重试

列表、追加、发送均需用户单次批准，不继承自动化权限。面板关闭时通过通知提示用户打开。每次集成应先 probe；返回 `not-installed` 意味着未检测到 bridge，也可能是扩展没有当前页面访问权限，不保证一定未安装。其他原因：`not-configured`、`offline`、`unsupported`。

追加成功返回 `{ sessionID, status: "queued" }`，表示进入来源窗口的素材队列，面板订阅后并入草稿，不表示模型已接收。发送成功返回 `sent`，表示服务端已接受，不表示模型回复已结束。编辑后的草稿当前保存在面板内存中，生命周期与面板一致。

每次业务请求自行保留 options.id；超时后只用相同 ID、相同正文、相同附件和目标重试，避免重复投递。SDK 不自动重试。相同 ID 的不同内容返回 `CONFLICT`。本地 timeout 不取消正在等待授权的操作；网络失败可能有未知结果，重试复用 OpenCode 消息 ID。

限制：正文 100,000 字符、10 个文件、单文件 20 MiB、单次解码后总量 24 MiB。文件实际处理能力取决于 OpenCode 与所选模型。`timeoutMs` 默认 120 秒，probe 为 1.5 秒。

错误码：`INVALID_REQUEST`、`UNSUPPORTED_VERSION`、`NO_SESSION`、`DENIED`、`TOO_LARGE`、`CONFLICT`、`UNAVAILABLE`、`TIMEOUT`。

## 原生 postMessage

```js
window.postMessage({
  channel: "opencode-sidebar",
  version: 1,
  id: crypto.randomUUID(),
  operation: "draft.append",
  content: { text: "反馈", files: [] },
}, location.origin)
```

操作名：`probe`、`sessions.list`（project 字段）、`draft.append`、`message.send`（content 与可选 sessionID）。回复包含相同 channel/version/id，以及 `{ ok: true, result }` 或 `{ ok: false, error: { code, message } }`。监听时检查 event.source 为 window、event.origin 为 location.origin。支持非 opaque 的 HTTP/HTTPS frame。同一页面脚本共享信任边界，不能用 postMessage 区分不同第三方库。其他插件可以从页面 content script 调用此协议，没有外部 runtime 接口。
