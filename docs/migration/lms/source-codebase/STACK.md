---
last_mapped_commit: 9fb528b72f969161ff0c7fd6715e1e594358ad0a
last_mapped_at: 2026-10-20
---

# Technology Stack

**Analysis Date:** 2026-10-20

## Languages

**Primary:**

- TypeScript 5.x (root pins `typescript 5.9.2`; apps use `^5`) - backend (`apps/backend/src`, `apps/backend/config`), web (`apps/web/src`), shared packages (`packages/*`), and scripts.

**Secondary:**

- JavaScript (ESM/CJS mix) - Strapi config and scripts (`apps/backend/config/*.ts` compiled output, `scripts/*.mjs`, `apps/web/scripts/verify-standalone-stamp-process.mjs`, `apps/web/src/lib/pdf-watermark/stamp-watermark-process.mjs`).
- Python 3 - repo tooling for Terraform matrix generation (`terraform/ci/matrix.py`, `terraform/ci/test_matrix.py`).
- Bash - CI/deploy helper scripts (`scripts/gen-openapi-types.sh`, `scripts/check-drift.sh`, `scripts/local-deploy/*`, `overlay-with-new-code.sh`).
- HCL (Terraform) - GCP infrastructure in `terraform/stacks/{ai-marking,cold-start-scheduler,observability}`.
- SQL - Postgres migrations in `apps/backend/database/migrations/*.js`.
- Cloudflare Worker JavaScript - `scripts/wrangler.toml` deploys `edbright-proxy.js` (edge proxy).

## Runtime

**Environment:**

- Node.js `22.23.2` (`.nvmrc`); `.tool-versions` lists `nodejs 22.19.0`. Both root and app `package.json` declare `engines.node >=22.12.0`.
- Docker base image `node:22-slim` for backend and web (`apps/backend/Dockerfile`, `apps/web/Dockerfile`).
- Backend CI runs on `actions/setup-node@v6` with `node-version: "22"` (`.github/workflows/backend-test.yml`), on a self-hosted runner label `edbright-runner`.

**Package Manager:**

- Yarn Classic `1.22.22` (declared via `packageManager` in root `package.json`).
- Workspaces: `apps/*`, `packages/*`.
- Lockfile: present - `yarn.lock` (root). `package-lock.json` also exists at root (legacy, not used by the Dockerfiles, which run `yarn install --frozen-lockfile`).
- `.npmrc` present at root (contents not catalogued here).

**Monorepo orchestration:**

- Turborepo `^2.5.6` (root devDependency; `turbo.json`). Docker builds use `turbo prune <app> --docker` (`apps/backend/Dockerfile`, `apps/web/Dockerfile`).

## Frameworks

**Core (backend):**

- Strapi `5.23.6` (`@strapi/strapi`, `@strapi/plugin-users-permissions`, `@strapi/plugin-cloud`) - headless CMS and API layer, entrypoint `apps/backend/src/index.ts`, config in `apps/backend/config/*.ts`.
- Koa (via Strapi) - HTTP layer; Better Auth is mounted as a Koa bridge (`apps/backend/src/lib/better-auth/koa-bridge.ts`).
- Better Auth `1.6.23` - authentication (`apps/backend/src/lib/better-auth/index.ts`).

**Core (web):**

- Next.js `15.5.2` (`apps/web`, `output: 'standalone'` in `apps/web/next.config.ts`), App Router under `apps/web/src/app`.
- React `19.1.0` (web and `@repo/ui`, pinned via root `resolutions`). Backend declares `react ^18.0.0` for the Strapi admin panel (`apps/backend/src/admin/`).
- Tailwind CSS `^4` with `@tailwindcss/postcss` (`apps/web/postcss.config.mjs`).
- shadcn CLI `^3.5.0` and Radix UI primitives (`apps/web/components.json`, `@radix-ui/react-*`).
- TanStack React Query `^5.90.12` - client data layer (`apps/web/src/lib/query/`).
- Better Auth client in the web app (`apps/web/src/lib/better-auth/client.ts`).

**Shared packages (`packages/`):**

- `@repo/observability` - OpenTelemetry bootstrap for backend and web (`packages/observability/src/index.ts`).
- `@repo/media-storage` - Google Cloud Storage access, depends on `@google-cloud/storage 7.17.3`.
- `@repo/online-test-grading` - online test grading logic (built to `dist/`).
- `@repo/math-markdown` - Markdown + KaTeX rendering (`markdown-it ^14.2.0`, `katex ^0.17.0`); ships TypeScript source (`main: ./src/index.ts`).
- `@repo/ui` - shared React components (React 19).
- `@repo/eslint-config`, `@repo/typescript-config` - shared lint and TS configs.

**Testing:**

- Vitest `^4` - backend (`apps/backend/vitest.config.ts`, `vitest.integration.config.ts`) and web (`apps/web/vitest.config.ts`).
- `@testing-library/react ^16.3.2`, `@testing-library/user-event ^14.6.1`, `@testing-library/jest-dom ^6.9.1` (web).
- `happy-dom ^20.9.0` - DOM environment.
- `@vitest/coverage-v8 ^4` - coverage.

**Build/Dev:**

- Turborepo `^2.5.6` - task runner (`turbo.json`).
- Next.js Turbopack - `next dev --turbopack --port 3000` (`apps/web/package.json`).
- Strapi dev server - `strapi develop` (`apps/backend`).
- Vite `^8.0.14` - web devDependency (`@vitejs/plugin-react ^6`).
- ESLint `^9.34.0` with `eslint.config.js` in `apps/web`; `next lint --max-warnings 0`.
- Prettier `^3.6.2` with `prettier-plugin-organize-imports ^4.3.0` (`.prettierrc`), run via `lint-staged` (`^16.1.6`) and Husky hooks (`.husky/`).
- `openapi-typescript ^7` - regenerates API types (`yarn gen:types`, `scripts/gen-openapi-types.sh`); also a dependency of `apps/web`.
- `xslt3 ^2.7.0` and `saxon-js ^2.7.0` - XSLT processing (backend).
- Terraform `>= 1.5.0` with `hashicorp/google ~> 5.0` provider.
- Wrangler (Cloudflare) - deploys the edge proxy (`scripts/wrangler.toml`).

## Key Dependencies

**Critical (backend, `apps/backend/package.json`):**

- `pg 8.8.0` - PostgreSQL driver (production DB, see `apps/backend/config/database.ts`).
- `better-sqlite3 11.3.0` - SQLite driver for local/dev default (`DATABASE_CLIENT` defaults to `sqlite`).
- `pg-boss 12` - Postgres-backed job queue (AI-marking queue; `apps/backend/src/services/ai-job-queue.ts`, `apps/backend/src/scripts/worker-drain-core.ts`).
- `openai ^6.7.0` - LLM calls for marking, OMR and docx import (`apps/backend/src/services/openai.ts`).
- `resend 6.16.0` - transactional email (`apps/backend/src/services/email/resend.ts`).
- `auth0 ^4.29.0` - Auth0 management client (`apps/backend/src/services/auth0-user.ts`).
- `@google-cloud/run ^3.2.1` - Cloud Run Jobs trigger (`apps/backend/src/services/cloud-run-job-trigger.ts`).
- `@strapi-community/strapi-provider-upload-google-cloud-storage ^5.0.5` - Strapi upload provider (GCS, enabled via `USE_GCS_UPLOAD`).
- `vimeo ^2.3.1` - Vimeo API client (`apps/backend/src/services/vimeo-upload.ts`).
- `pdfjs-dist ^5.4.149`, `@napi-rs/canvas ^0.1.80` - PDF and canvas rendering for docx/OMR pipelines.
- `mathlive ^0.105.0`, `mathml-to-latex ^1.8.0` - math input and conversion.
- `fast-xml-parser ^4.5.7` - XML parsing.
- `zod ^3.25.67` - runtime schema validation.
- `axios ^1.12.2` - HTTP client.
- `@codemirror/*` packages - in-admin Markdown editor.
- `@repo/observability`, `@repo/media-storage`, `@repo/online-test-grading`, `@repo/math-markdown` - workspace packages.

**Critical (web, `apps/web/package.json`):**

- `next 15.5.2`, `react 19.1.0`, `better-auth 1.6.23`.
- `@tanstack/react-query ^5.90.12` - server-state cache.
- `recharts 3.9.1` - charts.
- `react-pdf ^10.1.0`, `pdf-lib ^1.17.1`, `pdfjs-dist ^5.4.149` - PDF viewing and watermark stamping (`apps/web/src/lib/pdf-watermark/`).
- `@vimeo/player ^2.29.7`, `vimeo ^2.3.1` - video playback.
- `isomorphic-dompurify ^3.14.0` - HTML sanitisation.
- `katex ^0.17.0` - math rendering.
- `lucide-react ^0.554.0`, `class-variance-authority`, `clsx`, `tailwind-merge` - UI utilities.
- `qs ^6.14.0` - query-string encoding for Strapi REST calls.
- `axios ^1.11.0` - HTTP client.
- `zod ^3.25.67`.

**Infrastructure (observability, `packages/observability/package.json`):**

- `@opentelemetry/sdk-node 0.220.0`, `@opentelemetry/api 1.9.1`, `@opentelemetry/auto-instrumentations-node 0.78.0`.
- OTLP HTTP exporters: `@opentelemetry/exporter-trace-otlp-http 0.220.0`, `@opentelemetry/exporter-metrics-otlp-http 0.220.0`.
- `@opentelemetry/sdk-metrics 2.4.0`, `@opentelemetry/resources 2.9.0`, `@opentelemetry/semantic-conventions 1.43.0`.
- `google-auth-library 10.9.0` - GCP auth headers for the OTLP exporter (`packages/observability/src/auth-headers.ts`).

**Other:**

- `better-auth 1.6.23` is pinned identically in backend and web; keep versions in sync.
- `react-router-dom ^6.0.0` appears in backend dependencies (Strapi admin UI).
- `styled-components ^6.0.0` - backend admin UI styling.
- `@strapi/design-system` and `@strapi/icons` - Strapi admin components used by `apps/backend/src/admin/components/`.

## Configuration

**Environment:**

- Configuration is read from environment variables via `process.env` and Strapi's `env()` helper. Full list of names is in `INTEGRATIONS.md` (Environment Configuration).
- Env var files: `.env*` files exist at repo and app level (contents intentionally not recorded here). Production values are supplied through deploy manifests in `.github/deploy/` (`env.dev.yaml`, `env.prod.yaml`, `job.dev.yaml`) and Cloud Run / secret configuration, not committed `.env` files.
- Key runtime switches: `DATABASE_CLIENT` (`sqlite` default, `postgres` in dev/prod deploys), `NODE_ENV`, `EMAIL_PROVIDER` (default `resend`), `USE_GCS_UPLOAD`, `STRAPI_AI_QUEUE_MODE`, `OTEL_SDK_DISABLED`, `BETTER_AUTH_ENABLED`.
- Backend Postgres session limits are set in `apps/backend/config/database.ts` (`statement_timeout` / `idle_in_transaction_session_timeout`, validated integers, 0 disables).

**Build:**

- Root: `package.json` (workspaces, scripts `build`, `dev`, `lint`, `check-types`, `gen:types`, `check:drift`, `gen:resource-model`), `turbo.json`, `.prettierrc`, `.npmrc`, `.nvmrc`, `.tool-versions`, `.dockerignore`, `.husky/`.
- Backend: `apps/backend/package.json` (`prebuild` builds `@repo/observability`, `@repo/online-test-grading`, `@repo/media-storage`; then `strapi build`), `apps/backend/tsconfig.json`, `apps/backend/Dockerfile` (multi-stage: prune, deps, build, prod-deps), `apps/backend/Makefile`.
- Web: `apps/web/package.json`, `apps/web/next.config.ts` (`output: 'standalone'`, `serverExternalPackages` for OTel and `pdf-lib`), `apps/web/tsconfig.json`, `apps/web/eslint.config.js`, `apps/web/postcss.config.mjs`, `apps/web/components.json`, `apps/web/Dockerfile`, `apps/web/Makefile`.
- Edge: `scripts/wrangler.toml` (Workers `edbright-proxy-dev` and `edbright-proxy-prod`).
- Infra: `terraform/stacks/*/versions.tf`, `providers.tf`, `main.tf`.

## Platform Requirements

**Development:**

- Node.js 22 (`.nvmrc`), Yarn 1.22.22.
- SQLite works out of the box for backend development (`DATABASE_CLIENT` default). Postgres is used when `DATABASE_CLIENT=postgres`.
- Native build toolchain (`python3 make g++`) is required for `better-sqlite3`, installed in the Docker deps stage (`apps/backend/Dockerfile`).
- Local run docs: `README.runLocally.md`, `README.backend.md`, `README.web.md`.

**Production:**

- Google Cloud Run: backend Strapi service, web (Next.js standalone) service, and a scale-to-zero AI-marking Cloud Run Job (`terraform/stacks/ai-marking`).
- Cloud SQL for PostgreSQL (backend `DATABASE_CLIENT=postgres`).
- Cloudflare Workers edge proxy in front of the apps (`scripts/wrangler.toml`; custom domains are configured there).
- Google Cloud region in use: `australia-southeast2` (primary), `australia-southeast1` (referenced in Terraform/config).
- Container images built from `apps/backend/Dockerfile` and `apps/web/Dockerfile`.

---

_Stack analysis: 2026-10-20_
