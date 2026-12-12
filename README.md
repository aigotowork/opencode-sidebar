# OpenCode Sidebar

A browser-native way to use OpenCode and give an agent access to the page you are
currently viewing. OpenCode Sidebar brings the OpenCode conversation into a
browser side panel and connects that conversation to the browser through the
`browser_*` tools.

The interface defaults to English; Simplified Chinese is selectable in Settings.

[Website](https://opencode-sidebar.aigotowork.work/) · [简体中文](README.zh-CN.md) · [Documentation](docs/index.md)

## Why this exists

OpenCode is powerful when it can understand the same page that you are looking
at. OpenCode Sidebar closes that gap inside the browser.

### 1. Use OpenCode directly in the browser

The side panel is a practical browser workspace for OpenCode conversations. You
can read and continue sessions, create a conversation, choose a role and model,
edit a draft, attach files or images, and steer or stop a running response
without leaving the page you are working on.

### 2. Connect the current page to the agent

Bind a conversation to the browser tabs you are working with. The agent can then
read the current page, inspect its accessible structure and text, work with
forms, navigate, use connected tabs and perform approved browser actions. Each
conversation gets an isolated tab group, so the agent operates in the context
you selected rather than across unrelated browser tabs.

This makes the extension especially useful for:

- **Page development and debugging:** ask the agent to inspect the page you are
  building, check rendered text and controls, follow a user flow, fill forms,
  verify focus and report what is actually visible in the browser.
- **Browser automation:** turn a repeatable workflow into approved actions,
  such as navigating, collecting information, testing a form or checking a
  multi-step interaction.
- **Contextual investigation:** keep the page, browser state and OpenCode
  conversation together while researching documentation, reproducing a bug or
  comparing pages.

## Additional value

Beyond the two core capabilities, OpenCode Sidebar provides:

- **A continuous page-to-agent workflow.** The page SDK can probe availability,
  list sessions for one project, append content to a draft or send a message
  directly from a webpage. This lets a web application hand useful context to
  the same OpenCode workflow without exposing the OpenCode server token.
- **Conversation continuity.** Cross-project session history, recent-session
  access, editable drafts, attachments and generation-time steering keep work
  connected instead of forcing a new prompt for every browser action.
- **Controlled browser access.** Browser tools are scoped to the conversation's
  connected tabs. Navigation and page-changing actions follow configurable
  permissions; read-only tools follow the extension's read policy. SDK listing
  and writing require individual consent, and the relay listens only locally.
- **A better feedback loop for agents.** The agent can observe the result of an
  action in the real browser, reason about it, and continue from the updated
  state. This is more useful for UI work than relying only on source files or
  static assumptions.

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
