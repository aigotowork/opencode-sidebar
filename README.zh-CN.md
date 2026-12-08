# OpenCode Sidebar

在浏览器侧栏中使用 OpenCode：跨项目会话、角色与模型选择、可编辑草稿、图片与文件、浏览器自动化，以及网页素材接入 SDK。界面默认英文，可在设置中选择简体中文。

[English](README.md)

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
