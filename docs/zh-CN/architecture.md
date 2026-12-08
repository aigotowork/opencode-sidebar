# 架构与安全

[English](../architecture.md) · [文档](index.md)

MV3 扩展负责界面、权限、浏览器动作和草稿；官方 `@opencode/client` 2.4.5 负责 API、SSE
和服务器类型。共享契约位于 `src/shared/`，网页内容派生自
`Pick<SessionPromptInput, "text" | "files">`，图片也是文件。

后台编排 API/SSE、权限、relay 和工具。React 面板与设置使用受信的扩展 runtime port。
内容脚本提供可访问性引用、DOM 操作、指示器和网页桥接。offscreen 提供保活、声音和 GIF。
SDK 为文件分发的 ESM，不使用 Chrome API，也不持有服务器凭据。

扩展主动连接本机 relay 并发送 `hello` 后才可调度工具，端口 8799–8802。插件验证扩展
来源，元数据目录权限为 0700、文件为 0600。CDP 提供可信输入、截图、控制台和网络读取，
iframe 引用可以使用 DOM 回退。关闭工具为 `browser_tabs_close_tab`，wire 名 `tabs_close`，
避免与 OpenCode 原生工具冲突。批处理最多 20 个动作。

配对令牌保存在扩展 local storage，只用于配置的本机 API。模型提供商可能按 OpenCode
配置远程处理内容。网页脚本无法获得令牌或调用受信 UI 操作。桥接检查来源、origin、
channel 和版本；同一文档的脚本共享信任边界。每次列表或写入均需用户批准。
项目发现为精确单项目查询，拒绝路径、保留名称及歧义。显式会话不改变面板选择，省略时
在请求到达时绑定当前会话。

草稿收件箱与回执使用带 `unlimitedStorage` 的 local storage；消费后的回执不保留附件。
去重绑定 ID、文档、标签页、来源、内容与目标。同 ID 不同内容返回 CONFLICT。
标签页和窗口删除会清理相应回执或收件箱。编辑草稿留在面板内存。超时不取消投递，重试
必须复用 ID。网页内容、截图和工具输出是不可信输入。更新保留 manifest key，发布包
不得包含私有浏览数据。详见 [SDK](page-sdk.md) 与 [开发](development.md)。
