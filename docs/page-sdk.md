# Page integration SDK

English is the default interface language; Chinese is selectable in Settings.

The page SDK submits content to OpenCode Sidebar without exposing server tokens.
Its content contract is `Pick<SessionPromptInput, "text" | "files">` from
`@opencode/client` 2.4.5. Images are files. Quotes, selectors and annotations are
application-organized content, not protocol types.

## Build and use

Download `opencode-sidebar-sdk.zip` from GitHub Releases, or use `sdk/` from the
complete archive. Serve `opencode-sidebar.js` with your application. The bundled
`examples/page-integration.html` expects `sdk/` beside `examples/`.

From source, `npm run build` includes `npm run build:sdk`. Ship
`dist/sdk/opencode-sidebar.js` and declarations in `dist/sdk/types/` with your
application. The SDK is distributed as GitHub files, with no npm publication,
and does not depend on Chrome APIs. Declarations at `types/sdk/index.d.ts`
reference official `@opencode/client` types; JavaScript has no runtime dependency.

```js
import { OpenCodeSidebar } from "./opencode-sidebar.js"

const browser = new OpenCodeSidebar()
const probe = await browser.probe()
if (!probe.available) {
  console.log(probe.reason)
} else {
  const sessions = await browser.listSessions({ project: "my-project" })
  await browser.append({ text: "Review this issue", files: [screenshotFile] }, {
    sessionID: sessions[0].id,
    id: crypto.randomUUID(),
  })
}
```

`append(content, options)` adds to a draft without replacing existing content.
`send(content, options)` sends only this call's content without consuming the
draft, using `delivery: "steer"`. Both accept optional `sessionID`: omitted, the
active conversation is used; explicit, that conversation is validated and used
without selecting it in the panel.

`files` accepts standard `File` objects in the SDK, or `{ uri, name?, description? }`.
On the wire, `uri` must be a base64 data URI. Remote URLs, local paths, `source`
and `mention` are rejected. There is no implicit fetch. MIME processing depends
on OpenCode and the model provider.

## Discovery and scope

`probe()` requires no approval and returns `{ available, reason? }`. Its 1.5 s
timeout means the bridge was not detected (`not-installed`), which can also
mean the extension lacks page access. Other reasons: `not-configured`, `offline`,
`unsupported`. It discloses no sessions or configuration.

`listSessions({ project })` requires the exact name or ID of **one** project.
When the server provides no name, the canonical directory's last segment is used,
as in the panel. Hidden and reserved project names are not exposed.
Approval is required before returning only `{ id, name }`. There is no
global search, project enumeration or path lookup. Ambiguous projects are
rejected; `/`, `.`, `..`, `~`, paths and dot-prefixed names are prohibited.
Archived sessions and reserved titles `/`, `.`, `..`, `~` are omitted. All
internal catalog pages are read, then filtered by the exact `projectID`.

## Consent, delivery and limits

Listing, appending and sending require individual approval in the panel; agent
automation permissions do not authorize page requests. If the panel is closed,
a notification provides access. Browsers can block programmatic panel opening
without a trusted gesture; callers must not assume the panel opens automatically.

Append returns `{ sessionID, status: "queued" }`: accepted into the originating
window's inbox and consumed when its panel mounts. This does not mean sent to
the model. Send returns `{ sessionID, status: "sent" }`: accepted by the server,
not completion of model generation.

Limits: 100,000 text characters, 10 files, 20 MiB per file and 24 MiB decoded
content per call. Attachments use extension local storage with `unlimitedStorage`,
avoiding session storage's 10 MiB limit. Consumption receipts retain no file
payload. Edited panel drafts remain in memory with the panel's existing lifecycle.

Reuse an `id` for the same call after a timeout. Receipts bind origin, tab,
document, ID and content to the original destination. Different content under
the same ID produces `CONFLICT`. The SDK does not automatically retry sends.
Network failures can have an unknown outcome; retries use the same OpenCode
message ID. Local timeouts do not cancel pending approval or delivery.

Errors: `INVALID_REQUEST`, `UNSUPPORTED_VERSION`, `NO_SESSION`, `DENIED`,
`TOO_LARGE`, `CONFLICT`, `UNAVAILABLE`, `TIMEOUT`. `RequestOptions.timeoutMs`
controls local timeout (120 s by default, except probe).

## Raw postMessage

```js
window.postMessage({
  channel: "opencode-sidebar",
  version: 1,
  id: crypto.randomUUID(),
  operation: "draft.append",
  sessionID: "ses_example", // optional
  content: { text: "Feedback", files: [] },
}, location.origin)
```

Operations: `probe`, `sessions.list` (`project` field), `draft.append`,
`message.send` (`content` and optional `sessionID`). Replies carry the same
channel/version/id and `{ ok: true, result }` or `{ ok: false, error: { code, message } }`.
Check `event.source === window` and `event.origin === location.origin`.
HTTP/HTTPS documents and non-opaque frames are supported. All scripts in one
document share this boundary; postMessage does not authenticate individual
libraries. Third-party extensions can use this protocol in page content scripts;
there is no external runtime endpoint.
