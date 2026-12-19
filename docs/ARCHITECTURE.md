# Architecture

## What exists in this slice (runnable today)
- **Web** (`apps/web`, Vite + React + TS): Evidence Fibres landing page and the demo workspace.
  The landing scene sits behind `EvidenceSceneRenderer`
  (`init/resize/setProgress/setReducedMotion/setQuality/render/dispose`) with a WebGL2 ribbon
  implementation (seeded bézier strands evaluated in the vertex shader, premultiplied blending,
  sRGB→linear conversion, soft-edge ribbons + node points) and a Canvas2D fallback mirroring the
  same stage math; a static SVG graph is the final fallback. Scroll progress → story clock
  τ∈[0,20] via monotone-cubic (Fritsch–Carlson) interpolation, exponentially smoothed
  (τc≈130 ms), deterministic in reverse, snapped to the final frame under reduced motion.
  Adaptive quality reduces strand count when frame times slip; DPR is capped (1.5 desktop /
  1.25 mobile); `visibilitychange` and WebGL context lost/restored are handled; all GPU
  resources are deleted on dispose. A separate FBO bloom pass is **deferred** (documented
  trade-off: soft ribbons + additive nodes at bounded cost on integrated GPUs).
- **Engines** (`packages/policy-engine`, `packages/evidence-core`): pure deterministic TS.
  Permission freshness (fail-closed), path safety, capability allowlists, approval binding to
  plan/capability digests + policy version + expiry, job state machine
  (`created→queued→planning→awaiting_approval→authorized→preparing_sandbox→executing→validating→review_ready`,
  `awaiting_approval` has no side effects), authorization-first retrieval, claim-level citation
  validation, and the evidence-coverage gate (gaps reported, correctness never declared).
- **Demo service layer** (in the web app): simulates connector re-checks, sandbox runs and
  receipt generation (real SHA-256 via WebCrypto) over the synthetic fixture corpus, with an
  append-only audit list. This is the Phase B/C seam where the hosted API plugs in.

## Production target (Phases C–F; requires credentials — see VERCEL_DEPLOY.md)
```
Browser/Electron ─HTTPS+OIDC─▶ Vercel (Next.js UI + short BFF only)
                              └─▶ Fastify control plane (ECS/Fargate behind ALB)
                                    ├ PostgreSQL (RDS/Aurora, tenant_id + RLS, Drizzle/Prisma TBD by ADR)
                                    ├ S3+KMS (private artifacts/logs, scoped signed URLs)
                                    ├ SQS + DLQ (transactional outbox, idempotency keys)
                                    ├ ingestion/retrieval workers (ECS)
                                    ├ execution workers (ephemeral, scoped capability, no prod creds)
                                    └ OTel collector (redacted logs/metrics/traces)
```
Search starts with Postgres FTS/trigram + AST/symbol maps; pgvector only after measured need.
Long work never runs in a Vercel request; clients get a job ID and poll/subscribe with cursors.

## Key algorithms
- **Permissions:** states `verified_current|stale|revoked|unknown`; fail closed on anything but
  fresh `verified_current`, re-checked at retrieval *and* immediately before execution.
- **Citations:** claims resolve to stored span+revision, permission-checked atomically;
  statuses supported/partially_supported/conflicting/stale/unverified/unsupported; the product
  abstains when nothing is supported.
- **Coverage:** criterion counts covered only with current evidence + planned change + passing
  named validation. Unimplemented/unsupported/failed/skipped/unrelated-test/rationale-less
  changes are enumerated as gaps.
- **Receipts:** base commit, patch digest, toolchain/image digest, lockfile state, policy
  version, approval id, validation results → SHA-256. Tamper-evident, not a correctness proof.

## Testing gates (this slice)
`npm run test` (Vitest: freshness, path traversal, capability allowlist, approval invalidation,
state machine, retrieval authorization, citation statuses, coverage gaps, interpolation),
`npm run typecheck`, `npm run build`. Planned: Playwright E2E, Postgres/SQS integration,
golden-corpus evaluation, sandbox-escape tests, Electron IPC tests (see THREAT_MODEL.md).
