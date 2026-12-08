# OpenCode Sidebar — contributor guidance

This directory is an independent project within the Browser Plugin Collection.
Run all project commands here. The repository is `aigotowork/opencode-sidebar`.

## Commands and verification

Use Node.js 20+ and npm with `package-lock.json` (CI uses Node 22).

- `npm ci`: install locked dependencies.
- `npm run dev`: UI development only.
- `npm run storybook` / `npm run build-storybook`: interactive/static stories.
- `npm run lint`, `npm run typecheck`, `npm test`: required for code changes.
- `npm run test:coverage`: 80% minimum for all four coverage metrics.
- `npm run build`: UI, background, content, offscreen and SDK builds.
- `npm run install:plugin`: install the relay, agent template and browser skill.
- `npm run package` / `npm run check:release`: build, package and validate release.

Run the build for build/manifest changes. Reload the extension after building.
Reinstall the plugin and run `opencode service restart` after plugin/template
changes. Do not restart the user's service during active work without accounting
for ongoing sessions. Typechecking covers `src/`, not `plugin/` or `tests/`.

## Architecture and contracts

Read [architecture](docs/architecture.md), [development](docs/development.md),
[SDK](docs/page-sdk.md) or [release](docs/release.md) for the affected area.

- The official `@opencode/client` owns API/SSE transport and server types.
- Extension contracts live in `src/shared/`; do not duplicate upstream types.
- The background orchestrates state, permissions, relay and browser tools.
- Content scripts provide accessibility refs, DOM fallbacks and page bridging.
- React owns panel/options; offscreen owns sound, GIF and keepalive.
- `plugin/browser-relay.ts` must remain independently installable using Node/Bun
  APIs; do not import `@opencode/plugin` or introduce POSIX shell dependencies.
- Tool names are `browser_*`. Close is exposed as `browser_tabs_close_tab` with
  wire name `tabs_close` to avoid a native OpenCode collision. Batch limit: 20.
- The relay is loopback-only, validates origin and requires `hello` before tool
  dispatch. Keep private relay metadata private. Never log tokens.
- Each conversation owns its tab group. Activation goes through `focus.ts` and
  respects `bringTabsToFront`, default false. Reapply CDP focus emulation after
  navigation. Attaching a tab from another window is refused.
- Page SDK listing/writes need individual consent independent of automation
  permission. Preserve request identity, target binding and receipt semantics.
- Preserve server conversations and unknown user configuration during updates.

## Language, style and documentation

English is the default; Simplified Chinese is the only selectable alternative.
`src/shared/i18n/en.ts` defines message keys and parameter signatures;
`zh-CN.ts` implements that contract. React uses `useI18n()`; other contexts use
`t()`. Load and watch the saved language preference in every runtime context.
Model-facing tool descriptions/results and browser agent guidance use English.
Use readable English identifiers, comments and fixtures. TypeScript is strict;
use type-only imports, two spaces, double quotes and no semicolons.

English documentation lives directly in `docs/`, mirrored in `docs/zh-CN/`.
Update both for contract changes. Do not create changelogs, historical release
records, obsolete website mirrors or demonstration media. Keep documentation
focused on current behavior. Generated `dist/`, `release/`, coverage and
Storybook output are not source files.

## Identity and licensing

Preserve the manifest key to retain the extension ID. Public identity is
OpenCode Sidebar, protocol `opencode-sidebar`, agent `opencode-sidebar` and
environment variables `OPENCODE_SIDEBAR_*`. Agent and skill templates use
version markers; preserve the installer behavior for unmarked/user-owned files.
Keep only one installed relay copy.

Distribution is GitHub files, not npm. Preserve `LICENSE` and `NOTICE` in both
release packages. PolyForm Noncommercial applies to new/modified project
material; inherited MIT rights and notices remain intact. Do not tag, push or
publish without user authorization.
