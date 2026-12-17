# Install and use OpenCode Sidebar

[简体中文](zh-CN/user-guide.md) · [Documentation](index.md)

Requires Chrome/Chromium 116+, Node.js 20+ and OpenCode API v2. The official
client contract is `@opencode/client` 2.4.5. Configure providers in OpenCode.

1. Download `opencode-sidebar.zip` from this repository's GitHub Releases page,
   and extract the whole archive into a permanent directory.
2. At `chrome://extensions`, enable Developer mode and load `extension/` unpacked.
3. From the package root run `node scripts/install-plugin.mjs`, then
   `opencode service restart`.
4. Open the extension, run `opencode pair` and paste the link into the panel.
5. Select or create a conversation, role and model. Settings → Interface language
   switches from the English default to 简体中文, and Appearance switches between
   Match system, Light and Dark themes (including Mermaid diagrams).

Source builds use `npm ci`, `npm run build`, `npm run install:plugin` and load
`dist/`. The automatic GitHub Source code archive is not a compiled extension.
Updates require reloading the extension, reinstalling the plugin and restarting
OpenCode. Keep the manifest key and browser profile. Server conversations are
preserved; disconnecting removes pairing credentials, not conversation history.

## Conversations and drafts

Expand project groups in the drawer, search titles, or use Recent sessions for
the latest 20 loaded sessions. Type text, attach files or images and press Enter
to send. During generation the composer can steer the conversation; Stop
independently interrupts generation. Reading upward does not jump to the bottom;
Back to latest resumes following new replies.

While a reply is streaming, you can change the conversation's agent, model or
reasoning variant and prepare the next message. These controls update session
configuration through OpenCode; they do not restart or regenerate the current
reply. When the new settings affect subsequent model calls depends on the
server's execution timing. You can also connect or remove browser tabs while
generation continues. Connecting a tab adds it to the conversation's browser
context; it does not automatically read the page or send a new message.

In grouped display mode (default), multiple reasoning blocks in a single
assistant run collapse into one summary pill beside the tool run summary; click
it to inspect each reasoning step in a modal. Markdown replies render fenced
code blocks with a language label and one-click copy, and render `mermaid`
blocks as interactive SVG diagrams (debounced while streaming) with source
toggle, copy, zoom/pan lightbox and SVG download. Referenced images in Markdown,
user attachments and tool screenshots open in the zoomable lightbox viewer, with
prev/next gallery navigation when multiple images appear together. Completed
assistant replies also offer a one-click Copy reply action.

Page append preserves your draft; direct send submits only supplied content.
Draft edits remain in panel memory and can be lost when the panel closes.

## Browser permissions

Use the context control to connect tabs. Each conversation owns an isolated tab
group. Tabs stay in the background unless Bring tabs to front is enabled.
Agent actions follow configured ask/allow/deny (default `allow`) and site lists,
with a live timeout countdown shown on each permission card. Page SDK listing,
append and send each require individual approval independent of automation
permissions. Review the origin and destination in the permission card.
Notifications can direct you to a closed panel; automatic opening depends on
browser gesture restrictions.

For connection failures check the local service, create a fresh pairing link,
and inspect relay status (or configure a custom plugin relay port) in Settings. Chat needs the API; browser tools also
need the plugin. Site access must permit the page for the SDK bridge to work.
