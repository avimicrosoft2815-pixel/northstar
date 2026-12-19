# Release process

Per version (only after CI is green):
1. `npm run test && npm run typecheck && npm run build`
2. `npm run sbom` — regenerate and commit `SBOM.spdx.json`.
3. `npm run package:source` — `northstar-source-vX.Y.Z.zip` (no `node_modules`, `.env`,
   secrets, or user data; verify by listing contents).
4. `node scripts/verify-release.mjs` — SHA-256 manifest for the web build; signature status is
   reported honestly (none configured in CI yet).
5. Desktop (Windows runner only): build, smoke-test install/launch/uninstall, record
   signed/unsigned status. macOS/Linux only with platform runners + signing configured.
6. Release notes: version, commit SHA, platform/arch, signature status, checksums, SBOM,
   upgrade/migration notes, known limitations. Channels: private beta → signed public beta →
   stable (desktop), Vercel previews for web.
