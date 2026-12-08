# OpenCode Sidebar

A browser side panel for OpenCode conversations and browser automation. Supports
cross-project history, roles, models, editable drafts, attachments and a page SDK.
The interface defaults to English; Simplified Chinese is selectable in Settings.

[简体中文](README.zh-CN.md) · [Documentation](docs/index.md)

## Choose your path

| Goal | Entry point |
|---|---|
| Install and chat | Instructions below · [User guide](docs/user-guide.md) |
| Integrate a web page | [SDK guide](docs/page-sdk.md) · [Example](examples/page-integration.html) |
| Build and contribute | [Development](docs/development.md) |
| Prepare a release | [Release guide](docs/release.md) |
| Understand the system | [Architecture](docs/architecture.md) · [Security](docs/architecture.md) |

## Install from GitHub

Download **opencode-sidebar.zip** from this repository's **Releases** page, not
GitHub's automatic Source code archive. Extract it to a permanent directory.

Requires Chrome/Chromium 116+, Node.js 20+, and OpenCode API v2. This project uses
`@opencode/client` 2.4.5. Configure model providers in OpenCode.

1. Enable developer mode at `chrome://extensions` and load `extension/` unpacked.
2. From the extracted package root:
   ```bash
   node scripts/install-plugin.mjs
   opencode service restart
   ```
3. Open the extension toolbar icon or press `Ctrl+Shift+O` (`Command+Shift+O` on macOS).
4. Run `opencode pair` and paste the link into the panel.
5. Select or create a conversation, choose a role/model, and send your message.

Chat uses the OpenCode API; the plugin adds `browser_*` automation tools. Agent
automation permissions are configurable. SDK page requests require individual
consent. The relay is loopback-only; model providers may process data remotely
according to your OpenCode configuration.

## Use the SDK without npm

Download **opencode-sidebar-sdk.zip**, or use `sdk/` from the complete package.
Serve the module with your application and import `OpenCodeSidebar` from
`opencode-sidebar.js`. APIs: `probe`, `listSessions`, `append`, `send`.
Declarations, documentation and a working example are included. There is **no npm
distribution**.

## Build from source

```bash
npm ci
npm run build
npm run install:plugin
opencode service restart
```

Load `dist/` instead of `extension/`. To verify and package:

```bash
npm run lint
npm run typecheck
npm run test:coverage
npm run package
npm run check:release
```

Archives are written to `release/`. Reload the extension after updates; reinstall
the plugin and restart OpenCode when it changes. The manifest key preserves the
extension ID. Existing history and configuration are not deleted. Public IDs,
agent names and environment variables use `opencode-sidebar` / `OPENCODE_SIDEBAR_*`.

## License

[PolyForm Noncommercial 1.0.0](LICENSE) permits personal and other
noncommercial use. Commercial use requires a separate license. See [NOTICE](NOTICE)
for the license status of code inherited from the earlier MIT-licensed project.
