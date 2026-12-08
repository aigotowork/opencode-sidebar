# GitHub releases

[简体中文](zh-CN/release.md) · [Documentation](index.md)

Distribution uses GitHub Releases. The package remains private; do not publish
to npm. Local preparation does not create a tag or publish a release.

1. Align `package.json`, `package-lock.json` and `public/manifest.json` versions.
3. Run `npm ci`, `npm run lint`, `npm run typecheck`, `npm run test:coverage`,
   `npm run package`, `npm run check:release`, `npm run build-storybook`.
4. Extract the full ZIP into a clean directory. Load `extension/`, run its
   installer, restart OpenCode and pair. Use a test conversation for browser
   tools and SDK probe, scoped listing, attachments, append and approved send.
5. Confirm the destination GitHub repository. A maintainer
   pushes `v<version>` after review; the workflow validates and uploads assets.

| Asset | Contents |
|---|---|
| `opencode-sidebar.zip` | Extension, plugin, installer, SDK, examples, docs, license |
| `opencode-sidebar-sdk.zip` | SDK ESM, declarations, example, bilingual guides, license |
| `SHA256SUMS` | SHA-256 digest of each ZIP |

Local and CI packaging share `scripts/package-release.mjs`. Packaging requires
`zip` and `unzip` on PATH; consumers only need an extractor and Node for the
plugin installer. `check:release` validates identity, versions, locale resources,
documentation links, archive contents and checksums.

Preserve the manifest key to retain the extension ID and browser storage. Ship
no personal settings, tokens, screenshots, node_modules or coverage. Reload the
extension, reinstall the plugin and restart OpenCode after installing updates.
