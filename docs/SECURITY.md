# Security policy

## Reporting
Report vulnerabilities privately to the maintainers (add a `security@` alias before any public
launch). Do not open public issues with exploit details, tokens, or customer content.

## Posture in this slice
- No secrets in the repo: `.env.example` contains placeholder names only; demo mode needs no
  credentials and makes no network calls.
- Deterministic policy engine: permissions fail closed, capability requests are allowlisted
  item-by-item, approvals are bound to plan + capability digests, policy version and expiry.
- Web build ships a restrictive CSP (`vercel.json` + index meta guidance); the Electron scaffold
  uses `nodeIntegration:false`, `contextIsolation:true`, `sandbox:true`, no remote navigation.
- Dependencies are pinned by `package-lock.json`; `SBOM.spdx.json` is generated from it.
  Run `npm audit` in CI/release checks; this slice's initial install reported advisories in
  transitive dev tooling — treat the lockfile as the record and upgrade deliberately.

## Release gates (must pass before calling anything production-ready)
Zero cross-tenant leakage findings; 100% citation resolution on the golden corpus; every write
approval-bound and audited; no execution job with prod creds or open network; sandbox teardown
verified; no critical/high dependency findings without owner+date exceptions; installer and
source ZIP smoke-tested on a clean machine.

See THREAT_MODEL.md for boundaries and DATA_MAP.md for data handling.
