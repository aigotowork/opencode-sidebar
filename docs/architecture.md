# Architecture and security

[简体中文](zh-CN/architecture.md) · [Documentation](index.md)

The MV3 extension owns presentation, permissions, browser actions and drafts.
The official `@opencode/client` 2.4.5 owns API transport, SSE and server types.
`src/shared/` defines extension contracts and the public page protocol. Page
content derives from `Pick<SessionPromptInput, "text" | "files">`; images are files.

The background orchestrates API/SSE, permissions, relay and tools. React panel
and options use trusted extension runtime ports. Content scripts provide
accessibility refs, DOM actions, the indicator and page bridge. The offscreen
document provides keepalive, sound and GIF encoding. The file-distributed SDK
is an ESM client without Chrome APIs or server credentials.

The extension initiates a loopback WebSocket to the relay and sends `hello`
before tool dispatch. Ports are 8799–8802. The plugin validates extension origin
and stores private metadata with directory 0700/file 0600 permissions. CDP
provides trusted input, screenshots, console and network inspection; iframe refs
can fall back to DOM events. The close tool is `browser_tabs_close_tab` with wire
name `tabs_close` to avoid collision with native OpenCode tools. Batches allow
at most 20 actions.

Pairing tokens stay in extension local storage and authenticate the configured
local API. Model providers can process submitted content remotely according to
OpenCode configuration. Page scripts receive no tokens or trusted UI access.
The bridge checks origin, source, channel and version; all scripts in one
document share its trust boundary. Each listing/write needs user consent.
Project discovery is exact and scoped; paths, reserved names and ambiguity are
rejected. Explicit session targets do not change panel selection; omitted targets
bind to the active conversation when received.

Draft inbox entries and receipts use local storage with `unlimitedStorage`.
Consumed receipts retain no attachment bytes. Deduplication binds ID, document,
tab, origin, content and target. Different content under one ID fails with
CONFLICT. Tab/window removal bounds receipt/inbox lifetime. Editable drafts are
panel memory. Timeouts do not cancel delivery; retry with the same ID.

Treat page content, screenshots and tool output as untrusted. Preserve the
manifest key during updates and exclude private browser data from releases.
See [SDK semantics](page-sdk.md) and [development](development.md).
