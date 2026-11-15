---
last_mapped_commit: 9fb528b72f969161ff0c7fd6715e1e594358ad0a
last_mapped_at: 2026-10-20
---

# External Integrations

**Analysis Date:** 2026-10-20

## APIs & External Services

**AI / LLM (OpenAI):**

- OpenAI API - AI marking of written and online answers, offline exam OMR vision recognition, online test importer, and docx import vision model.
  - SDK/Client: `openai ^6.7.0`, instantiated in `apps/backend/src/services/openai.ts` (multiple `new OpenAI(...)` call sites), `apps/backend/src/services/offline-exam-omr/vlm-recognizer.ts`.
  - Auth: `OPENAI_API_KEY` (general), `OPENAI_API_KEY_AI_MARKING`, `OPENAI_API_KEY_ONLINE_TEST_IMPORTER`, `OPENAI_API_KEY_OMR` (per-feature keys).
  - Model selection: `DOCX_IMPORT_VISION_MODEL` env var; model names are set in code (`gpt-4o-mini` and a `gpt-5.6-*` family are referenced).
- Anthropic / other LLM providers - Not detected in runtime code.

**Email (transactional):**

- Resend - sends transactional email (password, notifications).
  - SDK/Client: `resend 6.16.0`, `apps/backend/src/services/email/resend.ts`.
  - Auth: `RESEND_API_KEY`.
  - Sender: `EMAIL_FROM`.
  - Provider selection: `EMAIL_PROVIDER` (default `resend`), dispatched in `apps/backend/src/services/email/index.ts` and `apps/backend/src/services/email/transport.ts`. Unknown values warn at boot.
  - Alerting email: `apps/backend/src/services/email/alerting.ts`.

**Video Hosting:**

- Vimeo - hosts course and homework videos; uploads, staging lifecycle and playback.
  - SDK/Client: `vimeo ^2.3.1` (backend and web), `@vimeo/player ^2.29.7` (web playback).
  - Backend: `apps/backend/src/services/vimeo-upload.ts`, `apps/backend/src/subscribers/vimeo-lifecycle.ts`, `apps/backend/src/subscribers/vimeo-staging.ts`.
  - Web: `apps/web/src/app/api/video-proxy/route.ts` (proxies Vimeo video requests), `apps/web/next.config.ts` allows images from `i.vimeocdn.com`.
  - Auth: `VIMEO_ACCESS_TOKEN`, `VIMEO_CLIENT_ID`, `VIMEO_CLIENT_SECRET`; domain allow-list `VIMEO_WHITELIST_DOMAINS`.

**Identity (legacy Auth0):**

- Auth0 - user management client used by the backend for user provisioning.
  - SDK/Client: `auth0 ^4.29.0`, `apps/backend/src/services/auth0-user.ts`.
  - Auth: `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_CONNECTION`.
  - See `AUTH0-README.md` at the repo root. Better Auth is the primary auth path (see below).

**Alerting / Notifications:**

- Telegram Bot API - operational alerts sent to a chat.
  - Client: `apps/backend/src/services/telegram.ts` (direct HTTP).
  - Auth: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.

**Edge / CDN:**

- Cloudflare Workers - `edbright-proxy` edge proxy with per-environment Workers (`edbright-proxy-dev`, `edbright-proxy-prod`) and KV-backed rate limiting.
  - Config: `scripts/wrangler.toml`, source `edbright-proxy.js` (referenced from `scripts/wrangler.toml`).
  - Binding: `API_RATE_LIMITER` (KV namespace, id in `scripts/wrangler.toml`).
  - Deploy: `.github/workflows/cf-worker-edbright-proxy-dev.yml`, `.github/workflows/cf-worker-edbright-proxy-prod.yml`.
  - Application-side rate limiter: `apps/web/src/lib/rate-limit.ts`.

**Google Cloud Platform:**

- Cloud Run (services and Jobs) - hosts the backend, web app and AI-marking Job.
  - Client: `@google-cloud/run ^3.2.1` (`apps/backend/src/services/cloud-run-job-trigger.ts`).
  - Job config: `AI_MARKING_JOB_PROJECT`, `AI_MARKING_JOB_REGION`, `AI_MARKING_JOB_NAME`, `GOOGLE_CLOUD_PROJECT`.
  - Infra: `terraform/stacks/ai-marking`, `terraform/stacks/cold-start-scheduler`.
- Cloud Scheduler - nightly and on-demand triggers for the AI-marking Job and cold-start control (`google_cloud_scheduler_job` in `terraform/stacks/*`). Requires an `oauthToken` (see `docs/design/ai-marking-queue.md`).
- Cloud Monitoring - dashboards (`terraform/stacks/observability/dashboard.json.tftpl`, `google_monitoring_dashboard`).
- Cloud Storage (GCS) - media and upload storage.
  - Client: `@google-cloud/storage 7.17.3` via `packages/media-storage`; Strapi provider `@strapi-community/strapi-provider-upload-google-cloud-storage`.
  - Config: `GCS_BUCKET_NAME`, `GCS_BASE_URL`, `USE_GCS_UPLOAD` (toggle), `PRIVATE_MEDIA_MODE`, `MEDIA_PROXY_SIGNING_KEY_CURRENT` (private media signing).
  - Private media proxy: `apps/backend/src/lib/admin-media/proxy.ts`, `apps/web/src/app/api/image-proxy`, `apps/web/src/app/api/image-grant`, `apps/web/src/app/api/pdf-proxy`.
- Cloud SQL (PostgreSQL) - production database; see Data Storage.
- Google Auth - `google-auth-library 10.9.0` used by `packages/observability/src/auth-headers.ts` for OTLP exporter auth.

**Observability backend:**

- OpenTelemetry OTLP - traces and metrics exported via HTTP.
  - SDK: `@opentelemetry/*` packages through `@repo/observability`.
  - Config: `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`, `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_PROJECT`, `OTEL_SDK_DISABLED`, `OTEL_TRACES_EXPORTER`, `OTEL_METRICS_EXPORTER`, `OTEL_LOGS_EXPORTER`, `OTEL_BSP_SCHEDULE_DELAY`, `OTEL_METRIC_EXPORT_INTERVAL`, `OTEL_METRIC_EXPORT_TIMEOUT`.
  - Init: `packages/observability/src/index.ts`; web bootstrap `apps/web/src/instrumentation.ts`.

**Document / Media Processing:**

- No hosted third-party document service detected. PDF, docx, XSLT and math are processed in-process (`pdfjs-dist`, `pdf-lib`, `saxon-js`, `@napi-rs/canvas`).

## Data Storage

**Databases:**

- PostgreSQL (production and deployed dev).
  - Connection env vars: `DATABASE_CLIENT=postgres`, `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `DATABASE_SCHEMA`, `DATABASE_URL`.
  - TLS: `DATABASE_SSL`, `DATABASE_SSL_CA`, `DATABASE_SSL_CERT`, `DATABASE_SSL_KEY`, `DATABASE_SSL_REJECT_UNAUTHORIZED`.
  - Pool and timeouts: configured in `apps/backend/config/database.ts`; `BETTER_AUTH_DB_POOL_MAX`.
  - Client: `pg 8.8.0` through Strapi's Knex layer.
  - Migrations: `apps/backend/database/migrations/*.js`; boot schema guard in `apps/backend/src/scripts/boot-schema-guard.ts`.
  - Job queue tables: `pg-boss 12` (`apps/backend/src/services/ai-job-queue.ts`).
- SQLite (local development default).
  - Connection: `DATABASE_CLIENT` default `sqlite` in `apps/backend/config/database.ts`.
  - Client: `better-sqlite3 11.3.0`.

**File Storage:**

- Google Cloud Storage (see GCP section) for uploads when `USE_GCS_UPLOAD` is enabled.
- Local filesystem for development uploads (Strapi default when GCS is off).

**Caching:**

- None detected as a dedicated cache service. Client-side caching via TanStack React Query (`apps/web/src/lib/query/`).
- Rate-limit counters in Cloudflare KV (`API_RATE_LIMITER`).

## Authentication & Identity

**Auth Provider:**

- Better Auth `1.6.23` - primary authentication for the web app and backend.
  - Backend: `apps/backend/src/lib/better-auth/index.ts` (config), `koa-bridge.ts` (mounts `/api/auth/*` in Strapi), `admin-impersonate.ts`, `exam-link.ts` (exam magic links), `admin-send-password-email.ts`, `admin-set-password.ts`.
  - Web: route handler `apps/web/src/app/api/auth/[...all]/route.ts`, client `apps/web/src/lib/better-auth/client.ts`, server session helpers `apps/web/src/lib/better-auth-session.ts`, route gate `apps/web/src/middleware.ts`.
  - Feature flags: `BETTER_AUTH_ENABLED`, `BETTER_AUTH_IMPERSONATION_ENABLED`.
  - Secrets and URLs: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `FRONTEND_URL`.
  - Strapi admin JWT: `ADMIN_JWT_SECRET` (`apps/backend/config/admin.ts`).
  - Strapi API access: `STRAPI_API_TOKEN` and `STRAPI_API_URL` used by the web BFF to call Strapi.
- Auth0 - legacy path (see APIs section).

**Identity sync:**

- Backfill: `apps/backend/src/scripts/backfill-ba-users.ts`.
- Provisioning: `apps/backend/src/lib/better-auth/provision-data.ts`, `apps/backend/src/services/better-auth-user.ts`.

## Monitoring & Observability

**Error Tracking:**

- None detected as a hosted error tracker (no Sentry or similar SDK in `package.json` files).

**Logs:**

- Structured logging via `apps/backend/config/logger.ts` and `apps/web/src/lib/logger.ts`, with trace IDs from `packages/observability/src/trace-context.ts`.
- Cloud Run logs are read through the `/cloudrun-logs` skill (`.claude/skills/cloudrun-logs`).

**Metrics and traces:**

- OpenTelemetry to an OTLP endpoint (see APIs section). Dashboards defined in `terraform/stacks/observability`.
- Operational alerts to Telegram (`apps/backend/src/services/telegram.ts`).

## CI/CD & Deployment

**Hosting:**

- Google Cloud Run (backend, web, AI-marking Job) - images deployed from `apps/backend/Dockerfile` and `apps/web/Dockerfile`.
- Cloudflare Workers (edge proxy) - `scripts/wrangler.toml`.
- Break-glass local deploys: `scripts/local-deploy/*` (see `.claude/skills/local-deploy`).

**CI Pipeline:**

- GitHub Actions - workflows in `.github/workflows/`:
  - `backend-test.yml`, `backend-integration-test.yml`, `frontend-test.yml`, `format-check.yml`, `check-openapi-drift.yml`, `check-resource-model-drift.yml`, `deploy-config-test.yml`, `qa-docs-count.yml`.
  - Deploy: `backoffice-dev.yml`, `backoffice-prod.yml`, `frontend-dev.yml`, `frontend-prod.yml`, `cf-worker-edbright-proxy-*.yml`.
  - Infra: `terraform.yml`.
- Self-hosted runner label: `edbright-runner` (`backend-test.yml`).
- Deploy manifests: `.github/deploy/env.dev.yaml`, `.github/deploy/env.prod.yaml`, `.github/deploy/job.dev.yaml`.

## Environment Configuration

**Required env vars (names only; values are never recorded in this document):**

- Database: `DATABASE_CLIENT`, `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `DATABASE_SCHEMA`, `DATABASE_URL`.
- Strapi: `ADMIN_JWT_SECRET`, `STRAPI_API_URL`, `STRAPI_API_TOKEN`, `FRONTEND_URL`.
- Auth: `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `BETTER_AUTH_ENABLED`, `BETTER_AUTH_IMPERSONATION_ENABLED`, `BETTER_AUTH_DB_POOL_MAX`.
- Email: `EMAIL_PROVIDER`, `RESEND_API_KEY`, `EMAIL_FROM`.
- AI: `OPENAI_API_KEY`, `OPENAI_API_KEY_AI_MARKING`, `OPENAI_API_KEY_OMR`, `OPENAI_API_KEY_ONLINE_TEST_IMPORTER`, `DOCX_IMPORT_VISION_MODEL`, `STRAPI_AI_QUEUE_MODE`.
- Video: `VIMEO_ACCESS_TOKEN`, `VIMEO_CLIENT_ID`, `VIMEO_CLIENT_SECRET`, `VIMEO_WHITELIST_DOMAINS`.
- Storage: `USE_GCS_UPLOAD`, `GCS_BUCKET_NAME`, `GCS_BASE_URL`, `PRIVATE_MEDIA_MODE`, `MEDIA_PROXY_SIGNING_KEY_CURRENT`.
- GCP: `GOOGLE_CLOUD_PROJECT`, `AI_MARKING_JOB_PROJECT`, `AI_MARKING_JOB_REGION`, `AI_MARKING_JOB_NAME`.
- Auth0 (legacy): `AUTH0_DOMAIN`, `AUTH0_CLIENT_ID`, `AUTH0_CLIENT_SECRET`, `AUTH0_CONNECTION`.
- Alerts: `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`.
- Observability: `OTEL_*` variables listed above, `NODE_ENV`.
- Misc: `REQUIRED_RELATION_ENFORCEMENT`, `HEARTBEAT_INTERVAL_SECONDS`, `GRACE_SECONDS`, `DRAIN_REASON`, `PRIVATE_MEDIA_MODE`.
- Test-only: `WRITE_DOCX_TEMPLATE`, `EXAM_LINK_TEST_NOW`.

**Secrets location:**

- Runtime secrets are supplied via Cloud Run environment/secret configuration and GitHub Actions secrets referenced by `.github/deploy/*.yaml` and `.github/workflows/*.yml`. Local development uses `.env*` files that are git-ignored. Contents are not recorded in this repository's docs.

## Webhooks & Callbacks

**Incoming:**

- Better Auth callback and API routes under `/api/auth/*` (backend Koa bridge and web `apps/web/src/app/api/auth/[...all]/route.ts`).
- Strapi lifecycle and subscriber hooks are internal, not webhooks (`apps/backend/src/subscribers/*.ts`).
- Cloud Scheduler calls the AI-marking Job trigger (outbound from GCP to Cloud Run; no app endpoint). See `terraform/stacks/cold-start-scheduler`.
- Enrolment endpoint: `apps/web/src/app/api/strapi/enrolment/route.ts`.

**Outgoing:**

- Resend email API (transactional mail).
- OpenAI API (marking, OMR, import).
- Vimeo API (uploads, metadata, playback).
- Auth0 Management API (legacy user operations).
- Telegram Bot API (alerts).
- Google Cloud Run Admin API (Job execution) and Cloud Storage API.
- OTLP HTTP endpoints for traces and metrics.

---

_Integration audit: 2026-10-20_
