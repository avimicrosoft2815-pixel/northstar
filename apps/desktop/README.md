# Northstar desktop (scaffold)

Secure Electron shell around the web renderer. Not part of the npm workspace — install on a
desktop OS:

```bash
cd apps/desktop
npm install
# 1) build the web renderer and copy it in:
npm --prefix ../.. run build
cp -R ../../apps/web/dist web
# 2) package (Windows example — run on Windows for a real .exe):
npm run package:win
```

Without signing credentials the output in `release/` is an **unsigned test build**.
See `docs/DESKTOP_DISTRIBUTION.md`. The renderer never gets Node access; it uses only the
typed `window.northstar` preload bridge. The local repository helper is not yet implemented.
