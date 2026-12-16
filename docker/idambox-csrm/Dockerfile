# idambox-csrm: the production Next.js image. Build context: the repository root
#
#   docker build -f docker/idambox-csrm/Dockerfile -t idambox-csrm:local .

FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS base
ENV CI=true
RUN corepack enable

# --- Stage 1: reduce the workspace to this deployable ----------------------------
FROM base AS prune
WORKDIR /repo
COPY . .
RUN pnpm dlx turbo@2.11.3 prune @idambox/csrm --docker

# --- Stage 2: install, then build ------------------------------------------------
FROM base AS build
ENV NEXT_TELEMETRY_DISABLED=1
ENV CSRM_NEXT_OUTPUT=standalone
WORKDIR /repo
COPY --from=prune /repo/out/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=prune /repo/out/full/ .
# Not through turbo: its strict environment would drop CSRM_NEXT_OUTPUT.
RUN pnpm --filter @idambox/csrm build

# --- Stage 3: runtime ------------------------------------------------------------
# Standalone output holds only what the server traced, and leaves out the static
# assets, which server.js serves when they are copied in beside it.
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3000
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/csrm/.next/standalone/ .
COPY --from=build --chown=node:node /repo/apps/csrm/.next/static/ apps/csrm/.next/static/
COPY --from=build --chown=node:node /repo/apps/csrm/public/ apps/csrm/public/
USER node
EXPOSE 3000
CMD ["node", "apps/csrm/server.js"]
