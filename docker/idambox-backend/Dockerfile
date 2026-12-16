# idambox-backend: the production Strapi image. Build context: the repository root
#
#   docker build -f docker/idambox-backend/Dockerfile -t idambox-backend:local .

FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS base
ENV CI=true
RUN corepack enable

# --- Stage 1: reduce the workspace to this deployable ----------------------------
FROM base AS prune
WORKDIR /repo
COPY . .
RUN pnpm dlx turbo@2.11.3 prune @idambox/backend --docker

# --- Stage 2: install, then build ------------------------------------------------
FROM base AS build
WORKDIR /repo
COPY --from=prune /repo/out/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=prune /repo/out/full/ .
RUN pnpm turbo run build --filter=@idambox/backend

# --- Stage 3: production dependencies only ---------------------------------------
# pnpm deploy leaves out git-ignored files, so the build output is copied in after it.
RUN pnpm --filter @idambox/backend --prod deploy --legacy /deploy \
 && cp -R apps/backend/dist /deploy/dist \
 && rm -rf /deploy/tests /deploy/dist/tests /deploy/.env.example \
 && mkdir -p /deploy/public/uploads /deploy/.tmp/attachments

# --- Stage 4: runtime ------------------------------------------------------------
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
ENV NODE_ENV=production
ENV STRAPI_TELEMETRY_DISABLED=true
ENV FLAG_NPS=false
ENV FLAG_PROMOTE_EE=false
WORKDIR /app
COPY --from=build --chown=node:node /deploy/ .
COPY --chmod=0755 docker/idambox-backend/entrypoint.sh /usr/local/bin/idambox-entrypoint.sh
USER node
EXPOSE 1337
ENTRYPOINT ["idambox-entrypoint.sh"]
CMD ["node", "node_modules/@strapi/strapi/bin/strapi.js", "start"]
