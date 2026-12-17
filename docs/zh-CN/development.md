# 开发

[English](../development.md) · [文档](index.md)

使用 Node.js 20+ 和 npm，CI 使用 Node 22。唯一锁文件是 `package-lock.json`。

```bash
npm ci
npm run lint
npm run typecheck
npm test
npm run test:coverage
npm run build
npm run build-storybook
npm run package
npm run check:release
```

语句、分支、函数、行覆盖率均需达到 80%。Vitest 使用 jsdom、Testing Library 和 Chrome
mock。类型检查覆盖 `src/` 与 `plugin/`（`tsconfig.plugin.json`），插件行为由 `tests/plugin/` 验证。

五份 Vite 配置分别构建 UI、后台、内容脚本、offscreen 和 ESM SDK。UI 构建清空 `dist/`，
后续构建保留目录。扩展静态资源来自 `public/`，不会复制进 SDK。
`tsconfig.sdk.json` 生成声明文件。不要手动编辑 `dist/`。

`npm run dev` 仅开发 UI；`npm run storybook` 提供组件和用户流程，可切换英文、中文。
使用英文标识符、注释与主文档。TypeScript 严格模式、双空格、双引号、无分号。
共享契约位于 `src/shared/`。用户文案使用 `useI18n()` 或 `t()`，`en.ts` 定义键与参数，
`zh-CN.ts` 实现相同契约。保存的 `ui.locale` 同步到各扩展上下文。工具输出固定英文。

构建后在 `chrome://extensions` 重新加载 `dist/`。插件变更后运行 `npm run install:plugin`
和 `opencode service restart`。使用测试会话验证流式回复、引导、停止、附件、历史滚动、
浏览器工具。通过 HTTP 提供 SDK 示例，并在 `/sdk/` 提供 `dist/sdk/`，验证批准后的
项目列表、追加和发送，不向真实会话提交测试消息。

检查 service worker 控制台及 `http://127.0.0.1:8799/health`（备用端口 8800–8802）。
插件遵循 XDG 配置目录，默认 `~/.config/opencode/plugins/`。私有 relay 元数据位于
`$XDG_RUNTIME_DIR/opencode-sidebar/` 或 `~/.cache/opencode-sidebar/`，不要发布。
