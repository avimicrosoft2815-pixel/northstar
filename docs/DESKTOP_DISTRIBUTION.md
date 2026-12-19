# Desktop distribution

Electron + electron-builder (chosen once, per ADR-0001). The scaffold lives in `apps/desktop`
(excluded from npm workspaces; install there separately on a desktop OS).

## Security defaults (implemented in the scaffold)
`nodeIntegration:false`, `contextIsolation:true`, `sandbox:true`, `webSecurity:true`,
typed preload API only (no raw `ipcRenderer`/`shell`/generic send), IPC handlers validate the
sender frame URL and argument types, window-open/navigation denied, restrictive CSP via
`session.webRequest` for `file://` pages, external links denied by default. The optional local
helper is **not** implemented in this slice: when added it must bind loopback-only on an
ephemeral port with a per-session token, reject browser origins, validate paths against
user-selected roots, and expose no shell endpoint.

## Artifacts & signing honesty
- Windows targets configured: NSIS per-user installer (`Northstar-Setup-x64.exe`) + portable.
  macOS `.dmg/.zip` and Linux AppImage targets are named in comments, **not enabled** until
  platform CI + signing exist.
- Without a code-signing certificate (protected CI secret/HSM), any `.exe` produced is an
  **unsigned test build**: Windows SmartScreen will warn. Never call it a trusted release.
- A `.exe` cannot be credibly produced/tested from this Linux sandbox; use the
  `desktop-windows` GitHub workflow (manual dispatch / tags) on a Windows runner, smoke-test
  install → launch → uninstall on a clean machine/VM, then run `scripts/verify-release.mjs`.
- No auto-update until signing, update metadata, rollback and security review are complete.
