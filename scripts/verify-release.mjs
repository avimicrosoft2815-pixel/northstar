#!/usr/bin/env node
/** Hash the web build into release-manifest.json; report signature status honestly. */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { join, relative } from "node:path";

const root = new URL("..", import.meta.url).pathname;
const dist = join(root, "apps/web/dist");
if (!existsSync(dist)) {
  console.error("[verify-release] apps/web/dist missing — run `npm run build` first.");
  process.exit(1);
}
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");
const files = [];
const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full);
    else files.push({ path: relative(root, full), sha256: sha256(readFileSync(full)), bytes: statSync(full).size });
  }
};
walk(dist);
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const manifest = {
  name: pkg.name,
  version: pkg.version,
  builtFromLockfile: existsSync(join(root, "package-lock.json")) ? sha256(readFileSync(join(root, "package-lock.json"))) : null,
  signatureStatus: "unsigned — no code-signing certificate configured (see docs/DESKTOP_DISTRIBUTION.md)",
  files: files.sort((a, b) => a.path.localeCompare(b.path)),
};
writeFileSync(join(root, "release-manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
console.log(`[verify-release] ${manifest.files.length} files hashed -> release-manifest.json`);
console.log(`[verify-release] signature: ${manifest.signatureStatus}`);
