# Threat model (v0.1 — before any code execution is enabled)

Trust boundaries: browser renderer ↔ preload bridge ↔ desktop main ↔ local helper;
browser/Electron ↔ Vercel/BFF ↔ control-plane API ↔ Postgres/S3/SQS ↔ workers ↔ model
providers ↔ connector sources (Git/docs/issues). Repo content, docs, issues and build scripts
are **untrusted data**, even from “internal” sources.

| Threat | Primary controls (status) |
|---|---|
| Cross-tenant leakage | tenant_id on rows + RLS + service/retrieval/object/worker authz at every layer; automated cross-tenant tests. *Slice: retrieval filters by permission observation; tenant tests are Phase C gate.* |
| Stale/revoked permission use | freshness states, fail-closed, re-check at retrieval + pre-execution, approval invalidation. *Implemented & tested in policy-engine.* |
| Prompt injection in repo content | content is data, never instructions; schema-validated model output; policy engine decides tools. *Golden adversarial corpus planned.* |
| Malicious build scripts / sandbox escape | disposable non-root workers, no prod/cloud creds, deny-by-default egress, explicit writable roots, symlink/canonical path checks, resource quotas, verified teardown. *Path checks implemented; sandbox itself is Phase D.* |
| SSRF / DNS rebinding / metadata endpoints | controlled egress proxy; deny loopback/private/link-local/metadata; validate DNS + redirects at connect time. *Phase C/D.* |
| Secret exfiltration via logs/receipts | store secret *references* only; redact logs; receipts contain digests, never tokens/prompts by default. |
| Job replay / queue poisoning | idempotency keys, approval-bound capability digests, signed internal messages, DLQ + poison handling. |
| Path traversal / symlink escape | lexical normalization rejecting `..` escapes, absolute paths, backslash tricks (*tested*); re-resolve+canonicalize before FS ops in workers. |
| Audit tampering | append-only events with digests; optional WORM only after legal/ops review. No immutability claims without deployment proof. |
| Electron renderer compromise | nodeIntegration off, context isolation, sandbox, no remote code, restrictive CSP, navigation allowlist, typed preload only, sender/arg validation (*scaffolded*). |
| Unsafe updates / unsigned builds | signed artifacts only from protected CI; unsigned builds labelled; no auto-update until signing + rollback proven. |
| Deletion failure / resurrection | tombstone propagation + replay on restore (see DATA_MAP). *Phase C.* |
| DoS (huge repos, token spend) | size caps, quotas, rate limits, bounded retries with jitter, cost circuit-breakers. |

Rule: if a gate above is unimplemented, the risky capability stays **disabled** and the UI/docs
say so — a banner is not enforcement.
