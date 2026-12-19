# Web frontend container (static build via nginx). Build context = repo root.
# NOTE: not exercised in the sandbox (no Docker there); CI builds without it.
FROM node:22-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY apps/web/package.json apps/web/package.json
COPY packages/contracts/package.json packages/contracts/package.json
COPY packages/policy-engine/package.json packages/policy-engine/package.json
COPY packages/evidence-core/package.json packages/evidence-core/package.json
COPY packages/test-fixtures/package.json packages/test-fixtures/package.json
RUN npm ci --ignore-scripts
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
ENV PORT=80
COPY docker/nginx.conf.template /etc/nginx/templates/default.conf.template
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
