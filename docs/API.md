# API contract

Authoritative machine-readable contract: `docs/openapi.yaml` (OpenAPI 3.1, hand-authored from
`packages/contracts` zod schemas). The demo service layer implements the same semantics locally;
the hosted Fastify API (Phase C) must pass contract tests against this file.

Conventions: problem+json errors with `requestId`; cursor pagination; `Idempotency-Key` on
writes; optimistic concurrency (`If-Match`/version) on plans/approvals; tenant from auth context
only — never from the request body; list endpoints never return connector tokens or full private
source contents.

Endpoints: workspaces, connectors/github installations, sources sync/status, questions,
plans + approval-requests, approvals decisions, jobs (+cancel/events), runs receipts,
audit-events, data-exports, resource deletion. Job events carry `job_id`, sequence, schema
version, state, safe summary and trace id — no raw source text or secrets; clients reconnect
with a cursor and cannot subscribe across tenants.

Job states: `created → queued → planning → awaiting_approval → authorized →
preparing_sandbox → executing → validating → review_ready`; cancel from any active state;
terminals: `review_ready, failed, cancelled, expired, policy_blocked`. Transitions are enforced
server-side (see the tested state machine in `packages/policy-engine`).
