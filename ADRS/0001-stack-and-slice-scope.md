# ADR-0001 — Stack and slice scope

**Status:** accepted for the demoable vertical slice (2026-12-19).

## Decision
- **Web:** Vite + React + TypeScript SPA (hash-routed landing + workspace) instead of Next.js
  for this slice. Trade-off: the brief prefers Next.js App Router; a static SPA builds in ~1s,
  previews anywhere (including `vercel.json` static output), and lets the deterministic engines
  be exercised without a server. Moving to Next.js later changes the shell, not the packages:
  engines/contracts/fixtures are framework-free.
- **Packages over services:** `contracts`, `policy-engine`, `evidence-core`, `test-fixtures`,
  `design-system` are source-aliased (no per-package build step). The hosted Fastify API,
  Postgres, SQS and sandbox workers are specified (`docs/API.md`, `docs/openapi.yaml`,
  `infra/`) but **not implemented** — they need cloud credentials and would be fake modularity
  without them. The demo service layer implements the same contracts locally.
- **Desktop:** Electron + electron-builder (one packager), scaffolded in `apps/desktop`,
  excluded from npm workspaces so web contributors don't install Electron. No Rust helper in
  this slice.
- **Lint = strict typecheck gate.** No ESLint config is committed in this slice; `npm run lint`
  runs the TypeScript strict gate and says so. Add ESLint deliberately, not accidentally.

## Consequences
- `npm run dev` works credential-free; production deployment paths are documented, not claimed.
- Desktop artifacts built from the scaffold without a signing cert are **unsigned test builds**.
- Revisit when Phase C starts: Next.js vs SPA for the workspace shell, Drizzle vs Prisma,
  Temporal only if orchestration complexity is measured (not before).
