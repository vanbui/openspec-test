---
last_mapped_commit: 9fb528b72f969161ff0c7fd6715e1e594358ad0a
last_mapped_at: 2026-10-20
---

# Codebase Structure

**Analysis Date:** 2026-10-20

## Directory Layout

```
edbright-portal-core/
├── apps/
│   ├── backend/              # Strapi 5 headless CMS/API + Better Auth
│   │   ├── config/           # Strapi config (server, database, middlewares, plugins, logger)
│   │   ├── database/         # Explicit SQL/JS migrations (run before auto schema sync)
│   │   ├── public/           # Static assets served by Strapi
│   │   ├── src/              # Application source
│   │   ├── tests/            # Integration tests
│   │   └── types/            # Generated and ambient type declarations
│   └── web/                  # Next.js App Router BFF + UI
│       ├── public/           # Static assets
│       ├── scripts/          # Web-only tooling
│       └── src/              # Application source
├── packages/                 # Shared workspace packages
│   ├── eslint-config/
│   ├── math-markdown/
│   ├── media-storage/
│   ├── observability/
│   ├── online-test-grading/
│   ├── typescript-config/
│   └── ui/
├── docs/                     # Hand-authored and generated docs
│   ├── architecture/         # overview.md
│   ├── backend/              # api-modules.md
│   ├── design/               # Design docs (resource model, queue, time windows, ...)
│   ├── frontend/             # routes.md
│   ├── guides/               # getting-started, configuration, development, testing
│   ├── infrastructure/
│   ├── qa/                   # System test plan cases (docs/qa/*.md)
│   └── runbooks/             # Operational runbooks
├── scripts/                  # Repo tooling (deploy, local-deploy, qa, r2, schema-gate, reports, codegen)
├── terraform/                # Infrastructure
│   ├── ci/
│   └── stacks/               # ai-marking, cold-start-scheduler, observability
├── misc/                     # Data model notes and seed data
├── writing-hw-prompts/       # Prompt templates for writing homework
├── .github/workflows/        # CI/CD workflows
├── .claude/                  # Agent skills, hooks, and workflow docs
├── .planning/codebase/       # Generated codebase maps (this document)
└── .worktrees/              # Git worktrees (not part of the source tree)
```

## Directory Purposes

**`apps/backend/src/api/`:**

- Purpose: One folder per Strapi content type or API module (31 modules).
- Contains: `content-types/<name>/schema.json` (plus `index.ts`), `routes/`, `controllers/`, `services/`.
- Key files: `apps/backend/src/api/class/`, `apps/backend/src/api/writinghomework/`, `apps/backend/src/api/writinghomeworksubmission/`, `apps/backend/src/api/onlinetest/`, `apps/backend/src/api/online-test-authoring/`, `apps/backend/src/api/offline-exam-import/`, `apps/backend/src/api/knowledgepoint/`, `apps/backend/src/api/lmsuser/`.

**`apps/backend/src/lib/`:**

- Purpose: Feature modules with route registration, config guards and bridges that are not a single content type.
- Contains: `better-auth/`, `private-media/`, `admin-branding/`, `admin-media/`, `apply-window/`, `online-test/`, `online-test-authoring-admin/`, `test-assignment-admin/`.
- Key files: `apps/backend/src/lib/better-auth/koa-bridge.ts`, `apps/backend/src/lib/private-media/config.ts`.

**`apps/backend/src/services/`:**

- Purpose: Reusable services and third-party clients.
- Contains: `ai-job-queue.ts`, `cloud-run-job-trigger.ts`, `openai.ts`, `vimeo-upload.ts`, `telegram.ts`, `knowledge-point-code.ts`, `strand-unique-key.ts`, `memory-intensive-import-admission.ts`, subfolders `email/`, `event-log/`, `docx-test-import/`, `offline-exam-omr/`.
- Co-located tests: `*.test.ts` alongside the source.

**`apps/backend/src/documents/`:**

- Purpose: Strapi Document Service middlewares and helpers.
- Key files: `required-relation-middleware.ts`, `onlinetestquestion-content-middleware.ts`, `effective-relation.ts`, `single-row-target.ts`.

**`apps/backend/src/scripts/`:**

- Purpose: Headless entrypoints and maintenance jobs (AI worker, seeds, verifiers, backfills).
- Key files: `worker-drain.ts`, `worker-drain-core.ts`, `seed-reference-data.ts`, `seed-knowledge-point-model.ts`, `verify-manifest-completeness.ts`, `boot-schema-guard.ts`.
- Subfolders: `kp-catalogue/` (knowledge-point catalogue data).

**`apps/backend/src/subscribers/`:**

- Purpose: Strapi lifecycle subscribers.
- Key files: `index.ts`, `lmsuser.ts`, `classrecording.ts`, `homeworkvideo.ts`, `vimeo-lifecycle.ts`.

**`apps/backend/src/bootstrap/`:**

- Purpose: Boot-time setup.
- Key files: `ensure-indexes.ts`.

**`apps/backend/src/extensions/`:**

- Purpose: Overrides to Strapi plugins.
- Contains: `users-permissions/`.

**`apps/backend/src/index.ts`:**

- Purpose: Strapi `register` and `bootstrap` lifecycle entry, including service registration and route wiring.

**`apps/backend/database/migrations/`:**

- Purpose: Explicit migrations that run before automatic schema sync.
- Naming: `YYYY-MM-DD-<slug>.js`, for example `2026-09-12-drop-enrolment-selected-class-ids.js`.
- See `docs/design/strapi-schema-migrations.md`.

**`apps/backend/tests/integration/`:**

- Purpose: Backend integration tests.

**`apps/web/src/app/`:**

- Purpose: Next.js App Router pages and BFF route handlers.
- Route groups:
  - `(public)/`: `page.tsx` home, `contact/`, `enrollment/`, `programs/`, `register/`.
  - `(auth)/`: `login/`, `forgot-password/`, `reset-password/`, `verify-email/`, `impersonate/`, `layout.tsx`.
  - `(protected)/`: `dashboard/`, `my-classes/`, `homework/`, `online-tests/`, `submissions/`, `progress/`, `kp-mastery/`, `practice/`, `announcement/`, `pdf/`, `video/`, `profile/`, `layout.tsx`.
- Other top-level routes: `exam/[documentId]/`, `exam-entry/page.tsx`.
- BFF routes: `api/auth/[...all]/`, `api/me/`, `api/strapi/<resource>/` (for example `api/strapi/classes/`, `api/strapi/writing-homework-submissions/`), `api/image-grant/refresh/`, `api/image-proxy/`, `api/pdf-proxy/`, `api/video-proxy/`.
- Co-located tests: `route.test.ts`, `page.test.tsx`, `layout.test.tsx`.

**`apps/web/src/lib/`:**

- Purpose: Server and shared client utilities.
- Key files:
  - `auth-wrapper.ts`: route wrappers (`withAuth`, `withRole`, `withFreshPermissions`, ...).
  - `better-auth-session.ts`, `session.ts`: session resolution and cookie.
  - `user-permissions.ts`: role and active lookup.
  - `actor-headers.ts`: trusted actor headers.
  - `time-window.ts`, `time-window-order.ts`: visibility windows.
  - `rate-limit.ts`, `logger.ts`, `read-only-access.ts`.
- Subfolders: `api/` (typed Axios client modules per domain, for example `classes.ts`, `online-test.ts`, `submissions.ts`), `better-auth/`, `constants/` (`paths.ts`, `routers.ts`, `roles.ts`), `online-test/`, `private-media/`, `query/`, `question-set/`, `pdf-watermark/`.

**`apps/web/src/components/`:**

- Purpose: React components grouped by feature.
- Subfolders: `auth/`, `classes/`, `dashboard/`, `homework/`, `layout/`, `online-test/`, `shared/`, `submissions/`, `ui/`, `viewers/`.
- Top-level: `ImpersonationBanner.tsx`.

**`apps/web/src/hooks/`:**

- Purpose: Client hooks for marking flows (`useMarkingSubmission.ts`, `useSubmitMarking.ts`, `useRubricSelections.ts`, `useAIRubricSelections.ts`).

**`apps/web/src/types/`:**

- Purpose: Types for the web app.
- Key files: `strapi.ts` (query and response types), `openapi-strapi.d.ts` (generated from the backend OpenAPI spec by `yarn gen:types`), `homework.ts`, `marking.ts`.

**`apps/web/public/`, `apps/web/scripts/`:** Static assets and web-only scripts.

**`packages/*/src/`:**

- `packages/observability/src/`: `init.ts`, `config.ts`, `auth-headers.ts`, `bff-root-propagator.ts`, `next-route-metric.ts`, `trace-context.ts`.
- `packages/media-storage/src/`: `storage.ts`, `open.ts`, `digest.ts`, `canonicalize.ts`, `errors.ts`, `types.ts`.
- `packages/online-test-grading/src/`: `grading.ts`, `selection.ts`, `types.ts`.
- `packages/math-markdown/src/`: `render-math-markdown.ts`, `figure-gallery.ts`.
- `packages/ui/src/`: shared UI primitives (`button.tsx`, `card.tsx`, `code.tsx`).

**`scripts/`:**

- Purpose: Repository tooling.
- Subfolders: `deploy/` (`render-cloudrun-config.sh`), `local-deploy/`, `qa/`, `qa-docs/`, `r2/` (image upload to issues and PRs), `reports/`, `schema-gate/`.
- Top-level: `gen-openapi-types.sh`, `check-drift.sh`, `gen-resource-model.mjs`, `check-resource-model-drift.sh`, `edbright-proxy.js` and `wrangler.toml` (edge worker).

**`terraform/`:**

- `terraform/stacks/ai-marking/`: Cloud Run Job, Service and Scheduler for AI marking.
- `terraform/stacks/cold-start-scheduler/`, `terraform/stacks/observability/`.
- `terraform/ci/`: CI-level Terraform.

**`docs/`:**

- Purpose: Project documentation. `docs/qa/*.md` holds the system test plan cases referenced by `docs/system-test-plan.md`.

## Key File Locations

**Entry Points:**

- `apps/backend/src/index.ts`: Strapi lifecycle (`register`, `bootstrap`).
- `apps/backend/src/otel-preload.ts`: OpenTelemetry preload.
- `apps/backend/src/scripts/worker-drain.ts`: AI worker entrypoint.
- `apps/web/src/app/layout.tsx`: Root layout.
- `apps/web/src/middleware.ts`: Edge middleware.
- `apps/web/src/instrumentation.ts`: Next.js instrumentation.

**Configuration:**

- `apps/backend/config/*.ts`: Strapi configuration.
- `apps/web/next.config.*`: Next.js configuration.
- `apps/web/src/lib/constants/routers.ts`: Public, protected and API route lists.
- `turbo.json`: Turborepo pipeline.
- `package.json`: Workspaces (`apps/*`, `packages/*`) and root scripts.
- `.nvmrc`, `.tool-versions`, `.npmrc`: Toolchain pins.
- `.prettierrc`: Formatting.

**Core Logic:**

- `apps/backend/src/api/*/`: Domain content types and controllers.
- `apps/web/src/app/api/strapi/`: BFF data endpoints.
- `apps/web/src/lib/auth-wrapper.ts`: Auth enforcement for BFF.

**Testing:**

- Co-located `*.test.ts` and `*.test.tsx` next to source in both apps and in `packages/*/src/`.
- `apps/backend/tests/integration/`: Backend integration tests.
- `docs/qa/` and `scripts/qa/`: QA plans and tooling.

## Naming Conventions

**Files:**

- Source: kebab-case `.ts` / `.tsx`, for example `auth-wrapper.ts`, `time-window-order.ts`.
- Tests: `<name>.test.ts(x)` co-located, and `*.integration.test.ts` for integration tests.
- Next.js routes: `page.tsx`, `layout.tsx`, `route.ts`, `[documentId]/`, `[...all]/`.
- Strapi content type folders: lowercase, no separator, for example `writinghomeworksubmission/`. Legacy outliers `academic-period/` and `subject-level/` are kept as is.
- Migrations: `YYYY-MM-DD-<slug>.js`.

**Directories:**

- Backend API modules: lowercase single word matching the content type name (`api/class/`).
- Web route segments: kebab-case (`my-classes/`, `writing-homework-submissions/`).
- Feature libs: kebab-case under `lib/` (`private-media/`, `online-test-authoring-admin/`).

**Exports:**

- Strapi modules export `default` objects from `factories`.
- Web wrappers and utilities use named exports (`withAuth`, `withRole`).

## Where to Add New Code

**New Strapi content type or API module:**

- Schema: `apps/backend/src/api/<name>/content-types/<name>/schema.json` and `index.ts`
- Routes, controller, service: `apps/backend/src/api/<name>/routes/<name>.ts`, `controllers/<name>.ts`, `services/<name>.ts`, following `apps/backend/src/api/class/`.
- Register subscribers in `apps/backend/src/subscribers/index.ts` if it needs lifecycle hooks.
- Add a schema migration under `apps/backend/database/migrations/` for structural changes (see `docs/design/strapi-schema-migrations.md`).
- Regenerate types with `yarn gen:types` and the resource-model diagram with `yarn gen:resource-model` when the content-type surface changes.
- Tests: co-located `*.test.ts` in the same folder.

**New backend integration or shared logic:**

- Implementation: `apps/backend/src/services/<name>.ts` (with a co-located `<name>.test.ts`).
- Multi-file feature with its own registration: `apps/backend/src/lib/<feature>/`.

**New BFF endpoint:**

- Route: `apps/web/src/app/api/strapi/<resource>/route.ts` (or nested `[documentId]/route.ts`), wrapped by a helper from `apps/web/src/lib/auth-wrapper.ts`.
- Typed client function: `apps/web/src/lib/api/<domain>.ts`.
- Add the path to `apps/web/src/lib/constants/routers.ts` only if it must be public.
- Tests: `route.test.ts` beside the route.

**New web page:**

- Protected: `apps/web/src/app/(protected)/<segment>/page.tsx`.
- Public: `apps/web/src/app/(public)/<segment>/page.tsx`.
- Feature components: `apps/web/src/components/<feature>/`.
- Feature-specific hooks: `apps/web/src/hooks/`.
- Route list update: `apps/web/src/lib/constants/routers.ts` so middleware sees it.

**New shared package:**

- `packages/<name>/src/index.ts` with a `package.json` in `packages/<name>/`, consumed through the workspace.

**Utilities:**

- Web shared helpers: `apps/web/src/lib/utils.ts` or a focused module in `apps/web/src/lib/`.
- Backend shared helpers: `apps/backend/src/services/` or a focused module in `apps/backend/src/lib/`.
- Cross-app pure logic: `packages/<name>/src/`.

## Special Directories

**`apps/backend/database/migrations/`:**

- Purpose: Explicit schema migrations.
- Generated: No.
- Committed: Yes.

**`apps/backend/.tmp/`, `apps/web/.next/`, `apps/*/dist/`, `.turbo/`:**

- Purpose: Build and cache output.
- Generated: Yes.
- Committed: No.

**`apps/web/src/types/openapi-strapi.d.ts`:**

- Purpose: Generated Strapi OpenAPI types.
- Generated: Yes, by `yarn gen:types` (`scripts/gen-openapi-types.sh`).
- Committed: Yes. CI checks drift in `.github/workflows/check-openapi-drift.yml`.

**`docs/design/resource-model.md`:**

- Purpose: Mermaid ERD between `AUTOGEN` markers.
- Generated: Yes, by `scripts/gen-resource-model.mjs` (`yarn gen:resource-model`).
- Committed: Yes. CI checks drift in `.github/workflows/check-resource-model-drift.yml`.

**`.claude/`:**

- Purpose: Agent skills, hooks and workflow docs.
- Generated: No.
- Committed: Yes.

**`.planning/`:**

- Purpose: Generated planning and codebase maps.
- Generated: Yes.
- Committed: Varies by file.

---

_Structure analysis: 2026-10-20_
