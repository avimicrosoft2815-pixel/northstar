# Infrastructure (production target — not deployed by this slice)

Planned topology (see docs/ARCHITECTURE.md): Vercel for the web UI; Fastify control plane on
AWS ECS/Fargate behind an HTTPS load balancer; RDS/Aurora Postgres (tenant_id + RLS, reviewed
migrations); private S3+KMS buckets; SQS + DLQ with transactional outbox; separate ingestion
and ephemeral execution task families (short-lived scoped capabilities, no general cloud creds,
CPU/memory/time/egress quotas, verified teardown); OpenTelemetry with redaction.

One IaC tool must be chosen and pinned (Terraform *or* CDK) when an AWS account is provisioned —
it is deliberately not scaffolded here to avoid fake, untested infrastructure. Environments:
local (compose.yaml: Postgres only — the demo slice needs no DB), preview (isolated schema,
synthetic data only), staging (prod-like), production (separate account, protected approvals,
tested backups). Secrets via a managed vault; `.env.example` lists names only.
