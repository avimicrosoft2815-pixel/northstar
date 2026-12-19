# Deploying to Vercel (web frontend)

`vercel.json` uses the **Services** model with a single container service:

```jsonc
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "services": {
    "app": { "root": ".", "runtime": "container", "entrypoint": "Dockerfile" }
  },
  "rewrites": [{ "source": "/(.*)", "destination": { "service": "app" } }],
  "headers": [ /* security headers — valid at top level with Services */ ]
}
```

**No deployment has been performed for this preview build** — follow these steps with your
own Vercel project.

## Why one `app` container service (and not also a `web` Vite service)

- Services are internal by default; only a top-level rewrite exposes one. A second `web`
  service (root `apps/web`, framework `vite`) with no rewrite targeting it would be built
  but unreachable — duplicated cost for zero traffic.
- It would also be fragile: `apps/web` imports monorepo packages (`packages/*`) outside its
  own root, while the container builds from the repo root (`COPY . .` + root
  `npm run build`), so every import resolves.
- Smallest correct setup per Vercel's Services docs: one service + catch-all rewrite.
  When a real backend service exists (Phase C API), add it as a second service and a more
  specific rewrite first, e.g. `/api/(.*) → { "service": "api" }`, keeping the catch-all last.
- Trade-off vs. the previous static `buildCommand`/`outputDirectory` config: a container
  image (Fluid compute pricing, scale-to-zero after idle) instead of static hosting. If
  cost/simplicity wins later, reverting to the static config is a `vercel.json`-only change;
  the app itself needs no changes.

## Port
Vercel containers serve HTTP on **port 80 by default** (override with the `PORT`
environment variable in project settings). The image defaults `PORT=80` and nginx renders
`listen ${PORT}` from `docker/nginx.conf.template` at startup — do not hardcode 8080.

## Deploy checklist
1. Import the repo in Vercel. Settings come from `vercel.json` (Services model) — do **not**
   set a separate Root Directory/`framework` preset that conflicts with it.
2. Environment variables: set only non-secret public values in Vercel (`PUBLIC_APP_URL`).
   If you override `PORT`, keep it consistent end-to-end (the template reads it at startup).
   Server secrets (DB, OIDC, queue, model keys) belong to the Phase C API — never in
   build-time constants, never in preview deployments.
3. Headers are configured at top level in `vercel.json` (CSP `default-src 'self'`, no
   external fonts/scripts, `frame-ancestors 'none'`, nosniff, referrer policy) and mirrored
   in nginx for non-Vercel runs. Verify after deploy with `curl -I https://<your-domain>/`.
4. Domain/DNS: attach your domain in Vercel, enable HTTPS (managed), then smoke-test:
   landing loads, scene renders (or falls back gracefully), `#/workspace` demo works.
5. Rollback: promote the previous Vercel deployment (Deployments → Promote to Production);
   services roll back together atomically. The static build has no DB migrations in this slice.
6. Future Next.js migration: keep long work off Vercel functions (queues/workers on ECS);
   check current Vercel function-duration docs at implementation time.

Local container check (requires Docker): `docker build -t northstar-web . && docker run --rm -p 8080:80 northstar-web`
— note the host port is yours to choose; the container listens on `$PORT` (80 by default).

For the hosted backend (Phase C/D), see `infra/README.md` — it requires an AWS account,
OIDC IdP, RDS/Aurora, S3+KMS, SQS, ECS/Fargate, and connector OAuth apps.
