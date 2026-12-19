#!/usr/bin/env bash
# Package a clean source ZIP: no node_modules, dist, .env, secrets or user data.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION="$(node -p "require('./package.json').version")"
OUT="northstar-source-v${VERSION}.zip"
rm -f "$OUT"
python3 - "$OUT" <<'PY'
import subprocess, sys, zipfile, os
out = sys.argv[1]
# cwd is already the repo root (the bash wrapper cd's there).
try:
    listed = subprocess.check_output(["git", "ls-files", "-co", "--exclude-standard"], text=True).splitlines()
except Exception:
    listed = []
skip_dirs = ("node_modules/", "dist/", ".git/", "release/")
skip_exact = {".env", "release-manifest.json"}
files = [f for f in listed if f and not f.startswith(skip_dirs) and f not in skip_exact and os.path.isfile(f)]
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for f in files:
        z.write(f)
print(f"[package-source] {len(files)} files -> {out}")
PY
echo "[package-source] verify contents with: python3 -m zipfile -l $OUT"
sha256sum "$OUT" 2>/dev/null || shasum -a 256 "$OUT" || true
ls -lh "$OUT"
