#!/usr/bin/env node
/** Generate SBOM.spdx.json (SPDX JSON 2.3, minimal) from package-lock.json. */
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";

const lock = JSON.parse(readFileSync(new URL("../package-lock.json", import.meta.url), "utf8"));
const packages = [];
let n = 0;
for (const [path, meta] of Object.entries(lock.packages ?? {})) {
  if (!path || !meta.version) continue;
  const name = meta.name ?? path.replace(/^node_modules\//, "").replace(/node_modules\//g, "/");
  packages.push({
    SPDXID: `SPDXRef-Package-${n++}`,
    name,
    versionInfo: meta.version,
    supplier: "NOASSERTION",
    downloadLocation: meta.resolved ?? "NOASSERTION",
    filesAnalyzed: false,
    licenseConcluded: meta.license ?? "NOASSERTION",
    checksums: meta.integrity ? [{ algorithm: "SHA1", checksumValue: String(meta.integrity).slice(0, 40) }] : [],
  });
}
const doc = {
  spdxVersion: "SPDX-2.3",
  dataLicense: "CC0-1.0",
  SPDXID: "SPDXRef-DOCUMENT",
  name: "northstar-workbench",
  documentNamespace: `https://northstar.example/sbom/${createHash("sha256").update(JSON.stringify(packages.map((p) => p.name + p.versionInfo))).digest("hex").slice(0, 12)}`,
  creationInfo: { created: new Date().toISOString().replace(/\.[0-9]+Z$/, "Z"), creators: ["Tool: northstar/scripts/generate-sbom.mjs"] },
  packages,
};
writeFileSync(new URL("../SBOM.spdx.json", import.meta.url), JSON.stringify(doc, null, 2) + "\n");
console.log(`SBOM written: ${packages.length} packages -> SBOM.spdx.json`);
