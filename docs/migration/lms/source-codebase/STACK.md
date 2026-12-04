---
last_mapped_commit: e1ca480b57442d4df54e0baf82848292f97a35b9
last_mapped_at: 2026-11-26
---

# Technology Stack

**Analysis Date:** 2026-11-26

## Languages

**Primary:**

- TypeScript 5.x (root devDependency pins `typescript` 5.9.2) - all application code in `apps/backend/src/`, `apps/web/src/`, and `packages/*/src/`
- TSX/React - Strapi admin customisations under `apps/backend/src/admin/` and the Next.js UI under `apps/web/src/app/` and `apps/web/src/components/`

**Secondary:**

- JavaScript (ESM/CJS) - Node scripts in `scripts/` (e.g. `scripts/gen-resource-model.mjs`, `scripts/edbright-proxy.js`), Strapi migrations in `apps/backend/database/migrations/*.js`, and the PDF watermark child process `apps/web/src/lib/pdf-watermark/stamp-watermark-process.mjs`
- Bash - deployment and CI helpers in `scripts/deploy/`, `scripts/local-deploy/`, `scripts/r2/`, `overlay-with-new-code.sh`
- HCL (Terraform) - infrastructure under `terraform/stacks/` (`ai-marking`, `cold-start-scheduler`, `observability`)
- Python - `terraform/ci/matrix.py` and `terraform/ci/test_matrix.py` (CI matrix helper)
- SQL - Postgres DDL/migrations in `apps/backend/database/migrations/`

## Runtime

**Environment:**

- Node.js `>=22.12.0` (root and workspace `engines`); `.nvmrc` pins `22.23.2`; `.tool-versions` lists `nodejs 22.19.0` and `yarn 1.22.22`
- Docker base image: `node:22-slim` for all Dockerfiles (`apps/backend/Dockerfile`, `apps/web/Dockerfile`)
- Browser runtime for web: React 19 client components, served by Next.js

**Package Manager:**

- Yarn 1.22.22 (declared via `packageManager` in root `package.json`)
- Workspaces: `apps/*`, `packages/*`
- Lockfile: present - `yarn.lock` (root, ~730 KB); `package-lock.json` also present at root (~756 KB) - Yarn is authoritative (Docker builds use `yarn install --frozen-lockfile` after `turbo prune`)
- `.npmrc` present at root (not read for values; contains registry/config settings only)

## Monorepo Tooling

- Turborepo `^2.5.6` - task orchestration; config in `turbo.json`; pinned to `turbo@2.5.6` in Dockerfiles (`npm install -g turbo@2.5.6`)
- Root scripts (`package.json`): `build`, `dev`, `lint`, `check-types`, `format`, `format:check`, `gen:types`, `check:drift`, `gen:resource-model`, `check:resource-model-drift`
- Prettier `^3.6.2` with `prettier-plugin-organize-imports` `^4.3.0` - config in `.prettierrc`
- lint-staged `^16.1.6` and Husky hooks in `.husky/` (hooks path set via `prepare` script)
- Makefiles: root `Makefile`, `apps/backend/Makefile`, `apps/web/Makefile`

## Workspace Packages

Internal packages under `packages/` (all `private`, consumed as `"*"` workspace deps):

- `@repo/observability` (`packages/observability`) - OpenTelemetry bootstrap; compiled to CJS in `dist/` and required at runtime (see Dockerfiles, issue #540)
- `@repo/media-storage` (`packages/media-storage`) - server-only CJS package wrapping `@google-cloud/storage`; built explicitly before Strapi/Next builds
- `@repo/online-test-grading` (`packages/online-test-grading`) - online test grading logic shared by backend and web
- `@repo/math-markdown` (`packages/math-markdown`) - markdown + KaTeX rendering; ships TypeScript source and is transpiled by Next (`transpilePackages` in `apps/web/next.config.ts`)
- `@repo/ui` (`packages/ui`) - shared React UI components (source-consumed)
- `@repo/eslint-config`, `@repo/typescript-config` - shared lint and TS configs

## Frameworks

**Backend (`apps/backend`):**

- Strapi `5.23.6` (`@strapi/strapi`, `@strapi/plugin-users-permissions`, `@strapi/plugin-cloud`) - headless CMS and REST API; config in `apps/backend/config/*.ts`; 31 content-type folders under `apps/backend/src/api/`
- Koa (transitive via Strapi; imported directly in `apps/backend/src/`)
- `better-auth` `1.6.23` - learner identity provider (see INTEGRATIONS.md); plugins `username` and `oneTimeToken`
- `@strapi/design-system` and `@strapi/icons` - Strapi admin UI
- `styled-components` `^6` - Strapi admin styling
- `zod` `^3.25.67` - runtime validation
- `pg-boss` `12` - Postgres-backed job queue (`apps/backend/src/services/ai-job-queue.ts`, `apps/backend/src/scripts/worker-drain.ts`)

**Frontend (`apps/web`):**

- Next.js `15.5.2` (`next`), `output: 'standalone'` in `apps/web/next.config.ts`; dev server uses `next dev --turbopack`
- React `19.1.0` and React DOM `19.1.0` (pinned via root `resolutions`)
- `better-auth` `1.6.23` - client and server session handling (`apps/web/src/lib/better-auth/`)
- `@tanstack/react-query` `^5.90.12` (+ devtools) - client data fetching (`apps/web/src/lib/query/`)
- Tailwind CSS `^4` with `@tailwindcss/postcss` - styling (`apps/web/postcss.config.mjs`)
- Radix UI (`@radix-ui/react-dialog`, `-dropdown-menu`, `-avatar`, `-separator`, `-slot`) and `@headlessui/react` `^2.2.9` - primitives
- `shadcn` `^3.5.0`, `class-variance-authority`, `clsx`, `tailwind-merge`, `lucide-react` `^0.554.0` - UI kit helpers (`apps/web/components.json`)
- `recharts` `3.9.1` - charts
- `react-pdf` `^10.1.0`, `pdfjs-dist` `^5.4.149`, `pdf-lib` `^1.17.1` - PDF rendering and watermarking
- `katex` `^0.17.0` - math rendering
- `isomorphic-dompurify` `^3.14.0` - HTML sanitisation (`apps/web/src/lib/sanitize-submission-html`)
- `qs` `^6.14.0` - query-string building for Strapi REST calls

**Testing:**

- Vitest `^4` - all workspaces (`apps/backend/vitest.config.ts`, `apps/backend/vitest.integration.config.ts`, `apps/web/vitest.config.ts`, package `vitest` devDependencies)
- `@vitest/coverage-v8` `^4` - coverage
- `@testing-library/react` `^16.3.2`, `@testing-library/user-event` `^14.6.1`, `@testing-library/jest-dom` `^6.9.1` (web)
- `happy-dom` `^20.9.0` - DOM environment

**Build/Dev:**

- Turbo `^2.5.6` - monorepo task runner
- Vite `^8.0.14` and `@vitejs/plugin-react` `^6.0.2` (web devDependencies; used by Vitest)
- TypeScript `^5` (apps) / `5.9.2` (root)
- ESLint `^9.34.0` (flat config at `apps/web/eslint.config.js`; `next lint --max-warnings 0`)
- `xslt3` `^2.7.0` and `saxon-js` `^2.7.0` - XSLT processing for the docx test import pipeline (`apps/backend/src/services/docx-test-import/`)
- `openapi-typescript` `^7` (root) and `^7.10.1` (web) - OpenAPI type generation (`scripts/gen-openapi-types.sh`, `npm run gen:types`)
- `@strapi/strapi` CLI commands: `strapi develop`, `strapi build`, `strapi start`, `strapi openapi generate`

## Key Dependencies

**Critical:**

- `@strapi/strapi` `5.23.6` - the entire backend and admin UI; schema changes flow through `apps/backend/src/api/*/content-types/*/schema.json` and explicit migrations in `apps/backend/database/migrations/`
- `pg` `8.8.0` - Postgres driver (backend DB pool and better-auth pool)
- `better-auth` `1.6.23` - learner authentication, sessions, impersonation (both apps)
- `next` `15.5.2` and `react` `19.1.0` - web frontend
- `openai` `^6.7.0` - LLM calls for AI marking, moderation, OMR, DOCX import (`apps/backend/src/services/openai.ts`)
- `pg-boss` `12` - durable job queue for AI marking and workers
- `@google-cloud/run` `^3.2.1` - triggers the AI-marking Cloud Run Job (`apps/backend/src/services/cloud-run-job-trigger.ts`)
- `@strapi-community/strapi-provider-upload-google-cloud-storage` `^5.0.5` - Strapi upload provider to GCS (`apps/backend/config/plugins.ts`)
- `resend` `6.16.0` - transactional email (`apps/backend/src/services/email/resend.ts`)
- `vimeo` `^2.3.1` (backend and web) and `@vimeo/player` `^2.29.7` (web) - Vimeo video hosting and playback
- `@opentelemetry/*` (sdk-node, auto-instrumentations-node, exporter-trace/metrics-otlp-http, api, etc.) via `@repo/observability`
- `google-auth-library` (via `@repo/observability`) - OTLP exporter auth headers (`packages/observability/src/auth-headers.ts`)
- `@google-cloud/storage` (via `@repo/media-storage`)
- `better-sqlite3` `11.3.0` - SQLite driver for local dev only (`DATABASE_CLIENT` default in `apps/backend/config/database.ts`)
- `@napi-rs/canvas` `^0.1.80` and `sharp` (resolution `0.34.3`) - image handling
- `mathlive` `^0.105.0`, `mathml-to-latex` `^1.8.0`, `@codemirror/*` (view, state, commands, language, lang-markdown) - math and rich-text editing in the Strapi admin
- `fast-xml-parser` `^4.5.7` - XML parsing
- `pdfjs-dist` `^5.4.149` - PDF parsing in backend (`apps/backend/src/services/`) and web

**Infrastructure:**

- `axios` `^1.12.2` (backend) and `^1.11.0` (web) - HTTP client
- `zod` `^3.25.67` - schema validation (backend and web)
- `qs` - Strapi REST query serialisation
- `react-router-dom` `^6` (backend admin) - only in the Strapi admin bundle

## Configuration

**Environment:**

- Backend configuration is read through Strapi's `env()` helper in `apps/backend/config/*.ts` (`database.ts`, `server.ts`, `plugins.ts`, `admin.ts`, `api.ts`, `middlewares.ts`, `logger.ts`)
- Web configuration is read from `process.env` (Next runtime; server-only variables are not prefixed with `NEXT_PUBLIC_` - no `NEXT_PUBLIC_*` variables were detected)
- Key env var names (values never recorded here):
  - Database: `DATABASE_CLIENT`, `DATABASE_URL`, `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `DATABASE_SCHEMA`, `DATABASE_SSL`, `DATABASE_SSL_CA`, `DATABASE_SSL_CERT`, `DATABASE_SSL_KEY`, `DATABASE_SSL_REJECT_UNAUTHORIZED`, `DATABASE_POOL_MIN`, `DATABASE_POOL_MAX`, `DATABASE_STATEMENT_TIMEOUT`, `DATABASE_IDLE_IN_TRANSACTION_TIMEOUT`, `DATABASE_CONNECTION_TIMEOUT`, `DATABASE_FILENAME`, `BETTER_AUTH_DB_POOL_MAX`
  - Strapi secrets: `APP_KEYS`, `API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `JWT_SECRET`, `TRANSFER_TOKEN_SALT`, `ENCRYPTION_KEY`
  - Server: `HOST`, `PORT`, `FRONTEND_URL`
  - Auth: `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_FORWARD_SECRET`, `BETTER_AUTH_FORWARD_SECRET_PREVIOUS`, `BETTER_AUTH_ENABLED`, `BETTER_AUTH_IMPERSONATION_ENABLED`, `BETTER_AUTH_CLIENT_IP_MODE`
  - Web-to-Strapi: `STRAPI_API_URL`, `STRAPI_API_TOKEN`
  - AI: `OPENAI_API_KEY`, `OPENAI_API_KEY_AI_MARKING`, `OPENAI_API_KEY_MODERATION`, `OPENAI_API_KEY_OMR`, `OPENAI_API_KEY_ONLINE_TEST_IMPORTER`, `DOCX_IMPORT_VISION_MODEL`, `DOCX_IMPORT_VISION_ESCALATION_MODEL`, `DOCX_IMPORT_KP_MODEL`, `DOCX_IMPORT_KP_ESCALATION_MODEL`, `STRAPI_AI_QUEUE_MODE`, `AI_MARKING_JOB_NAME`, `AI_MARKING_JOB_PROJECT`, `AI_MARKING_JOB_REGION`
  - Email: `EMAIL_PROVIDER`, `EMAIL_FROM`, `RESEND_API_KEY`
  - Storage and media: `USE_GCS_UPLOAD`, `GCS_BUCKET_NAME`, `GCS_BASE_URL`, `PRIVATE_MEDIA_RUNTIME`, `MEDIA_PROXY_SIGNING_KEY_CURRENT`, `ADMIN_MEDIA_PROXY_SIGNING_KEY_CURRENT`
  - Video: `VIMEO_CLIENT_ID`, `VIMEO_CLIENT_SECRET`, `VIMEO_ACCESS_TOKEN`, `VIMEO_WHITELIST_DOMAINS`
  - Edge proxy: `EDGE_ORIGIN_SECRET`, `EDGE_ORIGIN_SECRET_PREVIOUS`, `EDGE_PROOF_MODE`, `BO_EDGE_ORIGIN_SECRET`, `BO_EDGE_ORIGIN_SECRET_PREVIOUS`, `BACKOFFICE_EDGE_PROOF_MODE`
  - Alerts: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`, `MODERATION_ALERT_BOT_TOKEN`, `MODERATION_ALERT_CHAT_ID`
  - Observability: `OTEL_SDK_DISABLED`, `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_PROJECT`, `OTEL_RESOURCE_ATTRIBUTES`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`, `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`, `OTEL_TRACES_SAMPLER`, `OTEL_METRICS_EXPORTER`, `OTEL_LOGS_EXPORTER`, `OTEL_BSP_SCHEDULE_DELAY`, `OTEL_METRIC_EXPORT_INTERVAL`, `OTEL_METRIC_EXPORT_TIMEOUT`, `OTEL_SEMCONV_STABILITY_OPT_IN`
  - Misc: `NODE_ENV`, `GOOGLE_CLOUD_PROJECT`, `REQUIRED_RELATION_ENFORCEMENT`, `FLAG_NPS`, `FLAG_PROMOTE_EE`, `ALWAYS_SHOW_AI_REMARK_BUTTON`, `HEARTBEAT_INTERVAL_SECONDS`, `GRACE_SECONDS`, `DRAIN_REASON`, `WRITE_DOCX_TEMPLATE`, `EXAM_LINK_TEST_NOW`
- Per-environment deploy manifests (key names only): `.github/deploy/env.dev.yaml`, `.github/deploy/env.prod.yaml`, `.github/deploy/env.frontend.dev.yaml`, `.github/deploy/env.frontend.prod.yaml`, `.github/deploy/job.dev.yaml`, `.github/deploy/job.prod.yaml`; rendered by the local composite action `.github/actions/render-cloudrun-config`
- Local env files: `.env*` files are gitignored; their presence is not recorded in detail and they must never be read or committed
- Strapi-specific config: `apps/backend/config/database.ts` (client switch: postgres / mysql / sqlite; per-connection `statement_timeout` default 120000 ms and `idle_in_transaction_session_timeout` default 60000 ms via pool `afterCreate`), `apps/backend/config/plugins.ts` (GCS upload when `USE_GCS_UPLOAD` is true), `apps/backend/config/middlewares.ts` (CSP `worker-src 'self'`, CORS, security, favicon)
- Next config: `apps/web/next.config.ts` (`output: 'standalone'`, `outputFileTracingIncludes` for the PDF stamper, `serverExternalPackages` for OTel and `pdf-lib`, Vimeo image remote pattern)

**Build:**

- Backend: `apps/backend/package.json` scripts - `prebuild` builds `@repo/observability`, `@repo/online-test-grading`, `@repo/media-storage`; `build` runs `strapi build`; Docker copies `dist/build` and `dist/config` into runtime
- Web: `apps/web/package.json` - `prebuild` builds the same three packages; `build` runs `next build`
- Turbo pipeline: `turbo.json`
- Schema/type gates: `scripts/check-drift.sh`, `scripts/check-resource-model-drift.sh`, `scripts/schema-gate/`, `apps/backend/src/scripts/required-column-drift.ts`, `required-relation-drift.ts`

## Platform Requirements

**Development:**

- Node.js 22.x (`.nvmrc`), Yarn 1.22.x
- Local backend DB: SQLite by default (`DATABASE_CLIENT` falls back to `sqlite`); Postgres for production-like runs
- Git hooks via Husky (`.husky/`)
- Local run documented in `README.runLocally.md`, `README.backend.md`, `README.web.md`
- Build prerequisites in Docker images: `python3 make g++` for native modules (`better-sqlite3`, `@napi-rs/canvas`, `sharp`)

**Production:**

- Google Cloud Run (region `australia-southeast2`, per `.github/deploy/*.yaml` and workflow `REGION` env) - services for backend and both Next.js frontends (backoffice and learner web), plus a Cloud Run Job for AI marking
- Container images built from `apps/backend/Dockerfile` and `apps/web/Dockerfile` and pushed to Artifact Registry (`${REGION}-docker.pkg.dev`)
- Cloud SQL Postgres (backend uses `DATABASE_CLIENT=postgres`, `DATABASE_SSL` enabled)
- Cloudflare Worker edge proxy `edbright-proxy` (`scripts/edbright-proxy.js`, `scripts/wrangler.toml`) fronting prod and dev custom domains; deployed by `.github/workflows/cf-worker-edbright-proxy-{dev,prod}.yml` via `cloudflare/wrangler-action@v4`
- GitHub Actions workflows in `.github/workflows/` (`frontend-prod.yml`, `frontend-dev.yml`, `backoffice-*.yml`, `backend-test.yml`, `backend-integration-test.yml`, `frontend-test.yml`, `format-check.yml`, `check-openapi-drift.yml`, `check-resource-model-drift.yml`, `terraform.yml`) - backend tests run on a self-hosted `edbright-runner` label; deploy jobs run on `ubuntu-latest`

---

_Stack analysis: 2026-11-26_
