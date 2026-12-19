# Deploying to Vercel (web frontend)

This slice builds a static SPA; `vercel.json` at the repo root is ready for it. **No deployment
has been performed for this preview build** — follow these steps with your own Vercel project.

1. Import the repo in Vercel. Settings come from `vercel.json`:
   build `npm install && npm run build`, output `apps/web/dist`, SPA rewrites to `index.html`.
2. Environment variables: set only non-secret public values in Vercel (`PUBLIC_APP_URL`).
   Server secrets (DB, OIDC, queue, model keys) belong to the Phase C API on ECS — never in
   `NEXT_PUBLIC_*`/build-time constants, never in preview deployments.
3. Headers are configured in `vercel.json` (CSP `default-src 'self'` with no external fonts/
   scripts, `frame-ancestors 'none'`, nosniff, referrer policy). Verify after deploy with
   `curl -I https://<your-domain>/`.
4. Domain/DNS: attach your domain in Vercel, enable HTTPS (managed), then smoke-test:
   landing loads, scene renders (or falls back gracefully), `#/workspace` demo works fully
   offline-style (it makes no API calls in this slice).
5. Rollback: promote the previous Vercel deployment (Deployments → Promote to Production);
   the static build has no DB migrations to roll back in this slice.
6. Future Next.js migration: keep long work off Vercel functions (queues/workers on ECS);
   check current Vercel function-duration docs at implementation time.

For the hosted backend (Phase C/D), see `infra/README.md` — it requires an AWS account,
OIDC IdP, RDS/Aurora, S3+KMS, SQS, ECS/Fargate, and connector OAuth apps.
