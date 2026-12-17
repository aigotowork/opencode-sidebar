# Development

[简体中文](zh-CN/development.md) · [Documentation](index.md)

Use Node.js 20+ and npm; CI uses Node 22. `package-lock.json` is the lockfile.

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

Coverage must reach 80% for statements, branches, functions and lines. Vitest
uses jsdom, Testing Library and Chrome mocks in `tests/helpers/`. Typechecking
covers `src/` and `plugin/` (`tsconfig.plugin.json`); plugin behavior is also
verified by `tests/plugin/`.

Five Vite configurations build the UI, background worker, content script,
offscreen document and standalone ESM SDK. The UI build cleans `dist/`; later
builds preserve it. Static extension assets come from `public/`; the SDK never
copies them. `tsconfig.sdk.json` emits SDK declarations. Never edit `dist/`.

`npm run dev` serves UI development only. `npm run storybook` serves component
and user-journey stories, with English and Chinese in the locale toolbar.

Use readable English identifiers, comments and documentation. TypeScript is
strict; use two spaces, double quotes, no semicolons and type-only imports.
Shared contracts belong in `src/shared/`. User-visible text uses `useI18n()` in
React and `t()` elsewhere. `en.ts` defines keys and parameters; `zh-CN.ts`
implements that contract. Saved `ui.locale` propagates across extension contexts.
Tool descriptions and model-facing results use English.

Load `dist/` at `chrome://extensions` and reload after builds. For plugin changes,
run `npm run install:plugin` and `opencode service restart`. In a test conversation
verify streaming, steer, stop, attachments, upward history reading and browser
actions. Serve the SDK example over HTTP with `dist/sdk/` available at `/sdk/`.
Verify approved project listing, append and send without using real conversations.

Inspect the service-worker console and relay health at
`http://127.0.0.1:8799/health` (fallback ports 8800–8802). Plugins use XDG config
roots, defaulting to `~/.config/opencode/plugins/`. Private relay metadata lives
under `$XDG_RUNTIME_DIR/opencode-sidebar/` or `~/.cache/opencode-sidebar/`.
