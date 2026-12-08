# GitHub 发布

[English](../release.md) · [文档](index.md)

仅通过 GitHub Releases 分发，package 保持 private，不发布 npm。本地构建不代表发布。

1. 同步 `package.json`、`package-lock.json` 和 `public/manifest.json` 版本。
3. 运行 `npm ci`、`npm run lint`、`npm run typecheck`、`npm run test:coverage`、
   `npm run package`、`npm run check:release`、`npm run build-storybook`。
4. 在干净目录解压完整包，加载 `extension/`、安装插件、重启、配对。在测试会话验证浏览器
   工具，以及 SDK probe、单项目列表、附件、追加、批准发送。
5. 确认目标 GitHub 仓库。维护者审阅后推送 `v<version>`，工作流重复验证并上传。

| 文件 | 内容 |
|---|---|
| `opencode-sidebar.zip` | 扩展、插件、安装器、SDK、示例、文档、许可证 |
| `opencode-sidebar-sdk.zip` | ESM、声明、示例、双语指南、许可证 |
| `SHA256SUMS` | 两个 ZIP 的 SHA-256 |

本地和 CI 共用 `scripts/package-release.mjs`。打包环境需要 `zip`、`unzip`；使用者只需
解压工具及运行插件安装器所需的 Node。`check:release` 检查身份、版本、语言资源、
文档链接、归档内容和校验和。保留 manifest key 以保留扩展 ID 和浏览器存储。
不要打包令牌、私人设置、截图、node_modules 或覆盖率报告。更新后重新加载扩展、
安装插件并重启 OpenCode。
