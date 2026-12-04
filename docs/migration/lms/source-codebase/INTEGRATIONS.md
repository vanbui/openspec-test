---
last_mapped_commit: e1ca480b57442d4df54e0baf82848292f97a35b9
last_mapped_at: 2026-11-26
---

# External Integrations

**Analysis Date:** 2026-11-26

## APIs & External Services

**Large Language Models (OpenAI):**

- Used for AI marking of writing homework, content moderation, offline exam OMR evaluation, online-test importing, and DOCX test import (vision and knowledge-point extraction)
- SDK/Client: `openai` `^6.7.0` - `apps/backend/src/services/openai.ts`, `apps/backend/src/services/moderation.ts`, `apps/backend/src/services/offline-exam-omr/config.ts`
- Models referenced in code: `gpt-4o-mini`, `gpt-5.6-luna` (configurable through `DOCX_IMPORT_*_MODEL` env vars); moderation uses `omni-moderation-latest` and `omni-moderation-2024-09-26`
- Auth: one API key per feature - `OPENAI_API_KEY_AI_MARKING`, `OPENAI_API_KEY_MODERATION`, `OPENAI_API_KEY_OMR`, `OPENAI_API_KEY_ONLINE_TEST_IMPORTER`, with a generic `OPENAI_API_KEY` fallback
- Setup notes: `OPENAI-README.md`; prompts are uploaded into Strapi from `writing-hw-prompts/`

**Email (Resend):**

- Transactional email (verification, password reset, and general notifications)
- SDK/Client: `resend` `6.16.0` - `apps/backend/src/services/email/resend.ts`; provider selection in `apps/backend/src/services/email/index.ts`
- Auth: `RESEND_API_KEY`; sender address `EMAIL_FROM`; provider switch `EMAIL_PROVIDER`
- Templates for auth emails: `apps/backend/src/lib/better-auth/email.ts`. Provider no-ops when unconfigured (per `apps/backend/src/lib/better-auth/index.ts`)

**Video Hosting (Vimeo):**

- Hosts homework videos and class recordings; the web app embeds the player
- SDK/Client: `vimeo` `^2.3.1` (backend: `apps/backend/src/lib/admin-media/proxy.ts`, `apps/backend/src/index.ts`; web: `apps/web/src/`), `@vimeo/player` `^2.29.7` (web playback)
- Auth: `VIMEO_CLIENT_ID`, `VIMEO_CLIENT_SECRET`, `VIMEO_ACCESS_TOKEN`; domain allow-list `VIMEO_WHITELIST_DOMAINS`
- Content types referencing Vimeo: `apps/backend/src/api/homeworkvideo/`, `apps/backend/src/api/classrecording/`
- Images from `i.vimeocdn.com` are allowed by `images.remotePatterns` in `apps/web/next.config.ts`

**Telegram (alerts and deployment notices):**

- Deployment and moderation alert messages sent to Telegram chats
- API: Telegram Bot API via `appleboy/telegram-action@v0.1.0` in `.github/workflows/cf-worker-edbright-proxy-prod.yml` and sibling deploy workflows (`TELEGRAM_DEPLOYMENT_BOT_TOKEN`, `TELEGRAM_DEPLOYMENT_BOT_CHAT_ID` GitHub secrets)
- Runtime alerts: `TELEGRAM_BOT_TOKEN` / `TELEGRAM_CHAT_ID` and `MODERATION_ALERT_BOT_TOKEN` / `MODERATION_ALERT_CHAT_ID` (`process.env.MODERATION_ALERT_*` referenced in backend services)

**Google Cloud Run (AI marking worker):**

- The backend enqueues AI-marking work with `pg-boss` and triggers a scale-to-zero Cloud Run Job
- SDK/Client: `@google-cloud/run` `^3.2.1` - `apps/backend/src/services/cloud-run-job-trigger.ts`
- Config: `AI_MARKING_JOB_NAME`, `AI_MARKING_JOB_PROJECT`, `AI_MARKING_JOB_REGION`, `STRAPI_AI_QUEUE_MODE` (tri-state)
- Job manifests: `.github/deploy/job.dev.yaml`, `.github/deploy/job.prod.yaml`; infra in `terraform/stacks/ai-marking/`; design in `docs/design/ai-marking-queue.md`
- Nightly and on-demand triggers via Cloud Scheduler (`terraform/stacks/cold-start-scheduler/`, `google_cloud_scheduler_job`)

**Cloudflare:**

- Edge proxy Worker `edbright-proxy` (`scripts/edbright-proxy.js`) serves the custom domains (`edbright.com.au`, `bo.edbright.com.au`, dev equivalents) and enforces rate limiting via KV namespace `API_RATE_LIMITER`
- Config: `scripts/wrangler.toml` (`[env.dev]`, `[env.prod]`)
- Deploy: `cloudflare/wrangler-action@v4` in `.github/workflows/cf-worker-edbright-proxy-dev.yml` and `cf-worker-edbright-proxy-prod.yml`; `cf-worker-proxy-test.yml` for tests
- Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` (GitHub secrets)
- Origin proof: `EDGE_ORIGIN_SECRET` / `_PREVIOUS` and `BO_EDGE_ORIGIN_SECRET` / `_PREVIOUS` with mode flags `EDGE_PROOF_MODE` and `BACKOFFICE_EDGE_PROOF_MODE`

**Cloudflare R2 (media upload helper):**

- Used by `scripts/r2/` to upload images to issues and PRs (referenced in `AGENTS.md` quick reference)

**OpenTelemetry collector (OTLP):**

- Traces and metrics exported over OTLP/HTTP from both apps via `@repo/observability`
- SDK: `@opentelemetry/sdk-node`, `@opentelemetry/exporter-trace-otlp-http`, `@opentelemetry/exporter-metrics-otlp-http`, `@opentelemetry/auto-instrumentations-node`
- Config: `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT`, `OTEL_EXPORTER_OTLP_METRICS_ENDPOINT`, `OTEL_SDK_DISABLED`, `OTEL_SERVICE_NAME`, `OTEL_RESOURCE_PROJECT`; the web app defaults to OTel disabled on Cloud Run per `apps/web/Dockerfile`
- Auth headers via `google-auth-library` (`packages/observability/src/auth-headers.ts`)
- Dashboards: `terraform/stacks/observability/` (`google_monitoring_dashboard`, `dashboard.json.tftpl`)

**Google Cloud Storage:**

- Strapi uploads and private media objects
- SDK/Client: `@strapi-community/strapi-provider-upload-google-cloud-storage` `^5.0.5` (backend, `apps/backend/config/plugins.ts`); `@google-cloud/storage` via `packages/media-storage/`
- Config: `USE_GCS_UPLOAD`, `GCS_BUCKET_NAME`, `GCS_BASE_URL`, `PRIVATE_MEDIA_RUNTIME`, media signing keys `MEDIA_PROXY_SIGNING_KEY_CURRENT`, `ADMIN_MEDIA_PROXY_SIGNING_KEY_CURRENT`
- Uploaded objects are served privately: metadata marks `cacheControl: private, no-store` (`apps/backend/config/plugins.ts`)
- Web routes proxying media: `apps/web/src/app/api/` (image proxy, PDF proxy) using `apps/web/src/lib/private-media/`

**Google Cloud Platform (infrastructure and auth):**

- Google Auth Action `google-github-actions/auth@v3` and `setup-gcloud@v3` in deploy workflows, using `GCP_SA_KEY` (deploy) and `GCP_TF_PLAN_SA_KEY` / `GCP_TF_APPLY_SA_KEY` (Terraform)
- Terraform provider `google` (`terraform/stacks/*/providers.tf`)
- GCP project and Cloud Run region are set in `.github/deploy/*.yaml` and the workflow `env` blocks

## Data Storage

**Databases:**

- PostgreSQL (production and integration)
  - Connection: `DATABASE_CLIENT=postgres` with `DATABASE_HOST`, `DATABASE_PORT`, `DATABASE_NAME`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `DATABASE_SCHEMA`, `DATABASE_URL`; SSL via `DATABASE_SSL*` variables
  - Cloud SQL instance on Cloud Run (deploy omits `--set-cloudsql-instances` for frontend services per `.github/workflows/frontend-prod.yml`)
  - Client: Strapi DB layer (knex) with `pg` `8.8.0`; pool sizes `DATABASE_POOL_MIN` / `DATABASE_POOL_MAX`; per-connection timeouts in `apps/backend/config/database.ts`
  - Shared with better-auth (`BETTER_AUTH_DB_POOL_MAX` controls its separate pool in `apps/backend/src/lib/better-auth/index.ts`)
  - Read-only access for analysis: GitHub secrets `DATABASE_USER_PROD_RO` and `DATABASE_PASSWORD_PROD_RO` (used by workflows; values not recorded)
- MySQL - supported client branch in `apps/backend/config/database.ts` (not the documented default)
- SQLite - default local client (`DATABASE_CLIENT` fallback `sqlite`, file via `DATABASE_FILENAME`, driver `better-sqlite3` `11.3.0`); dev only
- Job queue storage: `pg-boss` tables in the same Postgres (`apps/backend/src/services/ai-job-queue.ts`, `apps/backend/src/scripts/worker-drain.ts`)

**File Storage:**

- Google Cloud Storage bucket (`GCS_BUCKET_NAME`) for uploads and private media, via the Strapi GCS provider (see above)
- Local filesystem for Strapi defaults when `USE_GCS_UPLOAD` is false (`apps/backend/public/`)

**Caching:**

- None detected as a dedicated service (no Redis/Memcached client in the manifests)
- Cloudflare KV `API_RATE_LIMITER` is used for edge rate limiting, not application caching (`scripts/wrangler.toml`)
- TanStack Query client-side cache in the web app (`apps/web/src/lib/query/`)

## Authentication & Identity

**Learner identity provider - Better Auth:**

- `better-auth` `1.6.23` is the only learner identity provider (per the header comment in `apps/backend/src/lib/better-auth/index.ts`)
- Backend: `apps/backend/src/lib/better-auth/index.ts` (plugins `username`, `oneTimeToken`, and a custom exam-link plugin in `exam-link.ts`); shares Postgres with Strapi via a separate pool; migration `database/migrations/2026-07-01-add-better-auth-schema.js`
- Web: `apps/web/src/lib/better-auth/` (client, `use-user`, `use-require-role`, `use-is-impersonating`), `apps/web/src/lib/better-auth-session`, `apps/web/src/lib/auth-wrapper`
- Config: `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_ENABLED`, `BETTER_AUTH_FORWARD_SECRET` (+ `_PREVIOUS` for rotation), `BETTER_AUTH_IMPERSONATION_ENABLED`, `BETTER_AUTH_CLIENT_IP_MODE` (client IP trust header, `CLIENT_IP_HEADER` in `apps/backend/src/lib/better-auth/client-ip-gate.ts`)
- Login/session events handled in `apps/backend/src/lib/better-auth/login-event.ts`; password reset completion in `reset-completion.ts`
- Email verification and password reset emails use Resend (see Email above)

**Strapi admin and API auth:**

- Strapi admin JWT: `ADMIN_JWT_SECRET`; API token salt `API_TOKEN_SALT`; transfer token salt `TRANSFER_TOKEN_SALT`; app keys `APP_KEYS`; encryption `ENCRYPTION_KEY`; `JWT_SECRET` (users-permissions plugin)
- Web-to-Strapi server calls authenticate with `STRAPI_API_TOKEN` (sent from `apps/web/src/lib/api/`, `STRAPI_API_URL` base)
- Service-to-service edge proof: `EDGE_ORIGIN_SECRET` (web) and `BO_EDGE_ORIGIN_SECRET` (backoffice), validated against the Cloudflare edge worker

**Auth0:**

- `AUTH0-README.md` documents an Auth0 setup, but no Auth0 SDK is present in any `package.json`; treat that file as legacy/historical. Auth0 strings found in `apps/web/src/app/(protected)/profile/` are not an integration.

## Monitoring & Observability

**Error Tracking:**

- No dedicated error-tracking SaaS (no Sentry/Bugsnag client) detected

**Logs:**

- Strapi logger configured in `apps/backend/config/logger.ts` and `apps/backend/src/lib/logger` (structured, trace ids from OpenTelemetry)
- Web logger `apps/web/src/lib/logger.ts` reads active trace context via `@repo/observability`
- Cloud Run logs are read with the `/cloudrun-logs` skill (`.claude/skills/`)
- Dashboards and alerts: `terraform/stacks/observability/`

**Metrics and traces:**

- OpenTelemetry via `@repo/observability` to an OTLP/HTTP endpoint (see above)

## CI/CD & Deployment

**Hosting:**

- Google Cloud Run (`australia-southeast2`): backend Strapi service (`.github/deploy/env.{dev,prod}.yaml`), backoffice and learner Next.js services (`.github/deploy/env.frontend.{dev,prod}.yaml`), AI-marking Job (`.github/deploy/job.{dev,prod}.yaml`)
- Cloudflare Workers: `edbright-proxy-dev`, `edbright-proxy-prod`
- Local break-glass deploy: `scripts/local-deploy/`, `.claude/skills/local-deploy`

**CI Pipeline:**

- GitHub Actions (`.github/workflows/`):
  - Build and deploy: `frontend-dev.yml`, `frontend-prod.yml`, `frontend-test.yml`, `backoffice-dev.yml`, `backoffice-prod.yml`, `cf-worker-*.yml`, `deploy-config-test.yml`
  - Quality gates: `backend-test.yml`, `backend-integration-test.yml`, `format-check.yml`, `check-openapi-drift.yml`, `check-resource-model-drift.yml`, `qa-docs-count.yml`
  - Infrastructure: `terraform.yml` (plan and apply with `GCP_TF_PLAN_SA_KEY` / `GCP_TF_APPLY_SA_KEY`)
- Image build: Docker Buildx `docker/setup-buildx-action@v4`; images pushed to Artifact Registry
- Notifications: Telegram action on deploy results (see above)
- Required GitHub secrets (names only): `GCP_SA_KEY`, `GCP_TF_PLAN_SA_KEY`, `GCP_TF_APPLY_SA_KEY`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `TELEGRAM_DEPLOYMENT_BOT_TOKEN`, `TELEGRAM_DEPLOYMENT_BOT_CHAT_ID`, `DATABASE_USER_PROD_RO`, `DATABASE_PASSWORD_PROD_RO`

## Environment Configuration

**Required env vars (backend, by key name):**

- `DATABASE_CLIENT`, `DATABASE_HOST`, `DATABASE_NAME`, `DATABASE_USERNAME`, `DATABASE_PASSWORD`, `DATABASE_SSL`
- `APP_KEYS`, `API_TOKEN_SALT`, `ADMIN_JWT_SECRET`, `JWT_SECRET`, `TRANSFER_TOKEN_SALT`, `ENCRYPTION_KEY`
- `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_FORWARD_SECRET`
- `OPENAI_API_KEY_AI_MARKING`, `OPENAI_API_KEY_MODERATION`, `OPENAI_API_KEY_ONLINE_TEST_IMPORTER`
- `RESEND_API_KEY`, `EMAIL_FROM`
- `VIMEO_CLIENT_ID`, `VIMEO_CLIENT_SECRET`, `VIMEO_ACCESS_TOKEN`
- `GCS_BUCKET_NAME`, `GCS_BASE_URL`, `FRONTEND_URL`

**Required env vars (web, by key name):**

- `STRAPI_API_URL`, `STRAPI_API_TOKEN`, `BETTER_AUTH_FORWARD_SECRET`, `EDGE_ORIGIN_SECRET`, `MEDIA_PROXY_SIGNING_KEY_CURRENT`, `VIMEO_ACCESS_TOKEN`, `VIMEO_CLIENT_ID`, `GCS_BUCKET_NAME`, `GCS_BASE_URL`, `EDGE_PROOF_MODE`

**Secrets location:**

- Runtime secrets are injected into Cloud Run from Google Secret Manager via the deploy manifests (`.github/deploy/env.*.yaml`, `scripts/migrate-cloud-run-secrets.sh`); CI secrets are GitHub Actions secrets
- Local development values live in gitignored `.env*` files (not read or recorded in this document)
- Security policy: `.claude/security.md`

## Webhooks & Callbacks

**Incoming:**

- Cloudflare Worker edge proxy receives all public traffic for the custom domains and forwards to Cloud Run origins with origin-proof headers (`scripts/edbright-proxy.js`)
- Better Auth HTTP routes mounted by the backend (`apps/backend/src/lib/better-auth/index.ts`) and called by the web app
- Strapi REST and admin endpoints (`apps/backend/src/api/*`)
- No third-party inbound webhooks (for example Stripe or GitHub app webhooks) detected in application code

**Outgoing:**

- OpenAI API calls (AI marking, moderation, OMR, DOCX import)
- Resend email API
- Vimeo API (uploads, metadata)
- Telegram Bot API (alerts)
- Google Cloud Run Jobs API (AI-marking job execution) and Cloud Scheduler (nightly trigger)
- OTLP/HTTP telemetry endpoints
- Google Cloud Storage API
- Postgres (Cloud SQL) for Strapi, better-auth, and pg-boss

---

_Integration audit: 2026-11-26_
