# Northstar Workbench

**Every answer has evidence. Every action has permission. Every result has verification.**

Northstar helps software teams understand a complex codebase and make controlled, verifiable
changes. A cited answer alone isn't proof a change follows from the evidence; a passing test
isn't proof the right requirement was implemented; a permission checked at indexing time may
have been revoked since. Northstar connects those steps into one auditable record:

> authorized question → permission-filtered evidence with exact citations → structured plan →
> scoped human approval → isolated sandbox run → deterministic validation → reproducible
> receipt with known gaps → human merge (outside Northstar).

## Run the demo (no credentials, no network beyond npm install)

```bash
npm install
npm run dev        # landing page + demo workspace at http://localhost:5173
npm run test       # 28 unit/contract tests over the policy + evidence engines
npm run typecheck
npm run build      # production web build (apps/web/dist)
npm run package:source   # clean source ZIP (no node_modules/.env/secrets)
node scripts/verify-release.mjs   # hash manifest for the build (signatures: none configured)
npm run sbom       # regenerate SBOM.spdx.json from the lockfile
```

The demo is explicitly labelled **DEMO WORKSPACE / synthetic data** everywhere. Nothing is
connected, nothing is sent anywhere, and no real repository, model, or cloud service is used.

### Try the core loop in the demo workspace

1. **Evidence map** — ask the preset questions. The session question answers with citations;
   the grace-period question **abstains** (stale source); the feature-flag question abstains
   (revoked source). Free-text questions retrieve but abstain rather than fabricate citations.
2. **Work plans** — approve plan v3, then toggle the audit-file scope: the plan digest changes
   and the approval **invalidates**, exactly as designed.
3. **Runs & receipts** — run the approved plan. One check fails and stays failed. You get a
   SHA-256 receipt you can export and recompute.
4. **Sources** — re-check the stale runbook (simulated) to make it usable; the revoked source
   stays blocked.

## Repository layout

```
apps/web/            Vite + React + TypeScript: landing page (“Evidence Fibres”) + demo workspace
apps/desktop/        Electron shell (secure defaults) — scaffold; see DESKTOP_DISTRIBUTION.md
packages/contracts/  Versioned zod schemas + job-state/permission types (API boundary)
packages/policy-engine/  Deterministic policy: permission freshness (fail-closed), capability broker, approval binding, job state machine
packages/evidence-core/  Authorization-first retrieval, citation validation, evidence-coverage gate, story-clock interpolation
packages/test-fixtures/  Synthetic corpus (acme/billing-api) used by demo + tests
packages/design-system/  Design tokens (--stage, --fiber-cyan, …)
docs/  PRODUCT · ARCHITECTURE · API/OpenAPI · THREAT_MODEL · SECURITY · PRIVACY · DATA_MAP · RELEASE · VERCEL_DEPLOY · DESKTOP_DISTRIBUTION · RUNBOOKS
infra/  deployment topology notes (production infra is credential-gated — see docs)
scripts/  source packaging, SBOM generation, release verification
```

See `docs/ARCHITECTURE.md` for the full architecture, `ADRS/0001-*.md` for the stack decisions
(including what this slice deliberately does **not** implement yet: hosted API, Postgres, SQS,
real sandbox workers, signing), and `docs/PRODUCT.md` for scope and non-goals.

## Honest status

- ✅ Implemented & tested: landing story (WebGL2 + Canvas2D fallback, reduced-motion), demo
  workspace, permission/policy/evidence engines (28 tests), build, release scripts.
- 🧪 Scaffolded, not run here: Electron desktop packaging (needs a desktop OS + signing cert:
  artifacts would be **unsigned**), hosted Fastify/Postgres/SQS deployment (needs cloud account).
- ⛔ Not claimed: production readiness, legal/trademark clearance, security certification,
  “zero hallucination”, or any performance/accuracy metric.

License: MIT (see `LICENSE`). Dependencies: see `LICENSES/THIRD_PARTY.md`.
