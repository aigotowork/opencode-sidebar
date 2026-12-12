# 安装与使用 OpenCode Sidebar

[English](../user-guide.md) · [文档](index.md)

要求 Chrome/Chromium 116+、Node.js 20+ 和 OpenCode API v2。官方客户端契约为
`@opencode/client` 2.4.5，模型提供商在 OpenCode 中配置。

1. 从本仓库 GitHub Releases 下载 `opencode-sidebar.zip`，完整解压到固定目录。
2. 在 `chrome://extensions` 启用开发者模式，加载包内 `extension/`。
3. 在包根目录运行 `node scripts/install-plugin.mjs`，然后运行 `opencode service restart`。
4. 打开扩展，终端运行 `opencode pair`，粘贴链接完成配对。
5. 选择或创建会话，选择角色与模型。界面默认英文，在 Settings → Interface language
   中选择简体中文。

源码构建运行 `npm ci`、`npm run build` 和 `npm run install:plugin`，加载 `dist/`。
GitHub 自动生成的 Source code 归档不是编译后的扩展。更新需要重新加载扩展、安装插件、
重启 OpenCode。保留 manifest key 和浏览器配置文件；断开配对不会删除服务器会话历史。

## 会话与草稿

在抽屉中展开项目、搜索标题，或显示最近 20 条已加载会话。输入文字、附加图片或文件后
按 Enter 发送。生成期间可继续输入以引导当前会话；停止按钮独立中断生成。
向上阅读历史不会自动跳回底部，点击返回最新可恢复跟随新消息。

回复输出期间仍可切换会话的 Agent、模型或思考强度，并准备下一条消息。这些操作通过
OpenCode 更新会话配置，不会重启或重新生成当前回复。新设置何时影响后续模型调用取决于
服务器执行时机。生成期间也可关联或移除浏览器标签页；关联只是把页面加入会话的浏览器
上下文，不会自动读取页面或发送新消息。

网页追加保留现有草稿；直接发送只提交调用提供的内容。编辑后的草稿保存在面板内存中，
关闭面板可能丢失尚未发送的编辑。

## 浏览器权限

使用上下文入口连接标签页，每个会话拥有独立标签组。默认在后台操作，除非开启置前选项。
代理动作遵循询问、允许、拒绝及站点列表。网页 SDK 的会话列表、追加、发送分别需要确认，
不受自动化权限授权。确认卡片显示来源与目标。面板关闭时通知可引导打开面板；浏览器可能
限制无用户手势的自动打开。

连接失败时检查本机服务、重新生成配对链接并在设置中检查 relay。聊天需要 API，浏览器
工具还需要插件。网页 SDK 要求扩展具有该站点访问权限。
