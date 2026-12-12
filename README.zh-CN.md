# OpenCode Sidebar

OpenCode Sidebar 让你直接在浏览器中使用 OpenCode，并把当前正在查看的页面连接给 Agent。
它通过浏览器侧栏承载 OpenCode 会话，再通过 `browser_*` 工具让 Agent 在你授权的范围内读取和操作浏览器。
界面默认英文，可在设置中选择简体中文。

[官网](https://opencode-sidebar.aigotowork.work/) · [快速入门](https://opencode-sidebar.aigotowork.work/docs/) · [English](README.md)

## 我们为什么做这个项目

OpenCode 在能够理解你正在查看的真实页面时才真正适合处理浏览器任务。
OpenCode Sidebar 的目标，就是把 OpenCode 会话和当前浏览器工作现场连接起来。

### 1. 在浏览器里直接使用 OpenCode

侧栏是一个浏览器内的 OpenCode 工作区。你可以读取和继续已有会话、创建新会话、选择角色和模型、
编辑草稿、附加图片或文件，并在 Agent 生成过程中继续引导或停止响应，而不需要离开当前页面。

### 2. 把当前页面连接给 Agent

将会话绑定到你正在使用的浏览器标签页后，Agent 可以读取当前页面、检查可访问性结构和文本、操作表单、
导航、使用已连接的标签页，并执行经过授权的浏览器动作。每个会话拥有独立的标签组，Agent 只会在你选定的
浏览器上下文中工作，不会随意操作其他标签页。

这项能力特别适合：

- **页面开发与调试：** 让 Agent 检查正在开发的页面、读取实际显示的文字和控件、执行用户流程、填写表单、
  验证焦点行为，并报告浏览器中真实发生的结果。
- **浏览器自动化：** 将重复流程变成经过确认的动作，例如导航、收集信息、测试表单或检查多步骤交互。
- **上下文调查：** 在研究文档、复现问题或比较多个页面时，让页面、浏览器状态和 OpenCode 会话保持在一起。

## 其他价值

除以上两个核心能力外，OpenCode Sidebar 还提供：

- **页面到 Agent 的连续工作流：** 网页 SDK 可以探测扩展是否可用、查询单个项目的会话、向草稿追加内容，
  或从网页直接发送消息。网页应用可以把有用上下文交给同一个 OpenCode 工作流，同时不会接触 OpenCode 服务令牌。
- **连续的会话体验：** 跨项目历史、最近会话、可编辑草稿、附件和生成期间的引导，让浏览器工作不会被拆成大量孤立提示。
- **受控的浏览器访问：** 工具限定在会话连接的标签页内；导航和修改页面的动作遵循可配置权限，
  只读工具遵循扩展的读取策略。SDK 的列表和写入需要逐次确认，relay 只监听本机。
- **更完整的 Agent 反馈闭环：** Agent 可以观察真实浏览器中的动作结果，根据更新后的页面状态继续推理和操作，
  对 UI 开发比只依赖源代码或静态假设更有帮助。

## 从哪里开始

| 目的 | 入口 |
|---|---|
| 安装并开始对话 | 本文安装步骤 |
| 网页向草稿添加素材或发送消息 | [中文 SDK 指南](docs/zh-CN/page-sdk.md) · [可运行示例](examples/page-integration.html) |
| 查询完整功能 | [英文用户指南](docs/user-guide.md) |
| 开发构建 | [开发指南](docs/development.md) |
| 准备 GitHub Release | [发布指南](docs/release.md) |
| 技术文档 | [英文索引](docs/index.md) |

## 从 GitHub 安装

在本仓库 **Releases** 页面下载 **opencode-sidebar.zip**，不是 GitHub 自动生成的 Source code ZIP。完整解压到固定目录，后续加载扩展仍需要这些文件。

要求：Chrome/Chromium 116+、Node.js 20+、使用 API v2 的 OpenCode。当前代码基于 `@opencode/client` 2.4.5；模型与提供商在 OpenCode 中配置。

1. 打开 `chrome://extensions`，启用开发者模式，选择“加载已解压的扩展程序”，选中包内 `extension/`。
2. 在解压后的包根目录运行：
   ```bash
   node scripts/install-plugin.mjs
   opencode service restart
   ```
3. 点击扩展图标，或按 `Ctrl+Shift+O`（macOS 为 `Command+Shift+O`）。
4. 终端运行 `opencode pair`，将链接粘贴到面板完成配对。
5. 选择或创建会话，选择角色、模型后开始对话。

聊天使用 OpenCode API；插件提供 `browser_*` 自动化工具。自动化权限可以配置，网页 SDK 的读取与写入分别需要用户确认。Relay 仅监听本机；模型提供商可能按你的 OpenCode 配置远程处理内容。

## 下载 SDK 文件使用

只需接入网页时，下载 **opencode-sidebar-sdk.zip**；完整安装包也包含 `sdk/`。将 JS 模块作为自己网站的静态资源引入即可，**不依赖 npm 发布**。包内提供类型声明、英中双语说明及示例。

## 从源码构建

```bash
npm ci
npm run build
npm run install:plugin
opencode service restart
```

源码构建后加载 `dist/`，发布包则加载 `extension/`。生成发布文件：

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run package
npm run check:release
```

输出位于 `release/`。修改扩展后必须重新加载；修改插件后需要重新安装并重启 OpenCode。Manifest 保留原有 key，因此扩展 ID 保持稳定。已有历史与配置不会被删除。公开协议、代理名、环境变量统一使用 `opencode-sidebar` / `OPENCODE_SIDEBAR_*`。

## 许可证

[PolyForm Noncommercial 1.0.0](LICENSE) 允许个人及其他非商业用途，商业使用需要另行授权。
原 MIT 代码的许可状态见 [NOTICE](NOTICE)。
