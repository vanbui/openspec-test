# idambox-lms: the production Next.js image. Build context: the repository root
#
#   docker build -f docker/idambox-lms/Dockerfile -t idambox-lms:local .

FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS base
ENV CI=true
RUN corepack enable

# --- Stage 1: reduce the workspace to this deployable ----------------------------
FROM base AS prune
WORKDIR /repo
COPY . .
RUN pnpm dlx turbo@2.11.3 prune @idambox/lms --docker

# --- Stage 2: install, then build ------------------------------------------------
FROM base AS build
ENV NEXT_TELEMETRY_DISABLED=1
ENV LMS_NEXT_OUTPUT=standalone
# The theme is compiled in. The BProton theme's fonts live in apps/csrm, which the pruned workspace leaves out.
ENV IDAMBOX_LMS_THEME=edbright
WORKDIR /repo
COPY --from=prune /repo/out/json/ .
RUN pnpm install --frozen-lockfile
COPY --from=prune /repo/out/full/ .
# The build type-checks every test and spec, and some import apps/backend or apps/csrm,
# which the pruned workspace leaves out. The image serves no test.
RUN rm -rf apps/lms/e2e apps/lms/playwright.config.ts \
 && find apps/lms/src \( -name '*.test.ts' -o -name '*.test.tsx' \) -delete
# Not through turbo: its strict environment would drop LMS_NEXT_OUTPUT.
RUN pnpm --filter @idambox/lms build

# --- Stage 3: runtime ------------------------------------------------------------
# Standalone output holds only what the server traced, and leaves out the static
# assets, which server.js serves when they are copied in beside it. The build
# directory is .next (apps/lms/next.config.ts), and the application has no public/.
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV HOSTNAME=0.0.0.0
ENV PORT=3001
WORKDIR /app
COPY --from=build --chown=node:node /repo/apps/lms/.next/standalone/ .
COPY --from=build --chown=node:node /repo/apps/lms/.next/static/ apps/lms/.next/static/
USER node
EXPOSE 3001
CMD ["node", "apps/lms/server.js"]
