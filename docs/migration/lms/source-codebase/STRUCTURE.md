---
last_mapped_commit: e1ca480b57442d4df54e0baf82848292f97a35b9
last_mapped_at: 2026-11-26
---

# Codebase Structure

**Analysis Date:** 2026-11-26

## Directory Layout

```
edalas-dylan/                          # repo root (Turborepo + Yarn 1 workspaces)
├── apps/
│   ├── backend/                       # Strapi 5 backend (CMS, API, worker entry)
│   │   ├── config/                    # Strapi runtime config (server, database, middlewares, plugins, logger)
│   │   ├── database/migrations/       # Explicit dated migrations (run before schema-sync)
│   │   ├── public/                    # Static assets served by Strapi
│   │   ├── src/
│   │   │   ├── admin/                 # Strapi admin panel customisation (React)
│   │   │   ├── api/                   # Content types and custom API modules (one folder each)
│   │   │   ├── bootstrap/             # Boot-time checks (ensure-indexes)
│   │   │   ├── components/            # Strapi components (onlinetest/option, rubric/tier)
│   │   │   ├── constants/             # Shared constants (roles.ts)
│   │   │   ├── data/                  # Static data (knowledge-point-catalogue.json)
│   │   │   ├── documents/             # Document Service middleware and relation helpers
│   │   │   ├── extensions/            # Extensions to content-manager and users-permissions plugins
│   │   │   ├── lib/                   # Feature modules (better-auth, private-media, apply-window, ...)
│   │   │   ├── scripts/               # Node entrypoints: worker-drain, seeds, drift checks, backfills
│   │   │   ├── services/              # Domain services and integrations (openai, vimeo, email, queue, docx/OMR)
│   │   │   ├── subscribers/           # Strapi lifecycle subscribers
│   │   │   ├── test/                  # Vitest setup and pool guard
│   │   │   ├── index.ts               # register() and bootstrap() wiring
│   │   │   └── otel-preload.ts        # OpenTelemetry preload
│   │   ├── tests/                     # Additional test suites
│   │   ├── types/generated/           # Generated Strapi types
│   │   ├── specification.json         # API/spec artifact
│   │   └── vitest.config.ts, vitest.integration.config.ts
│   └── web/                           # Next.js 15 App Router portal (learner/tutor UI + BFF)
│       ├── public/                    # Static assets
│       ├── scripts/                   # Web build/verify scripts
│       ├── src/
│       │   ├── app/                   # Routes: pages, layouts, route handlers (see below)
│       │   ├── components/            # Feature components grouped by domain
│       │   ├── hooks/                 # Shared React hooks
│       │   ├── lib/                   # Client and server helpers (api, auth, query, constants, ...)
│       │   ├── types/                 # strapi.ts, homework.ts, marking.ts, openapi-strapi.d.ts
│       │   ├── test/                  # Test setup helpers
│       │   ├── assets/                # Fonts, images, logos imported by components
│       │   ├── middleware.ts          # Request gate (cookie presence, edge-proof)
│       │   └── instrumentation.ts     # Next.js instrumentation hook
│       ├── next.config.ts, tsconfig.json, vitest.config.ts, eslint.config.js
│       └── STRAPI_README.md, AGENTS.md
├── packages/                          # Shared workspace packages (@repo/*)
│   ├── eslint-config/                 # @repo/eslint-config (base, next-js, react-internal)
│   ├── typescript-config/             # @repo/typescript-config (shared tsconfig)
│   ├── math-markdown/src/             # @repo/math-markdown (render, figure gallery)
│   ├── media-storage/src/             # @repo/media-storage (canonicalise, digest, storage, open)
│   ├── observability/src/             # @repo/observability (OTel init, auth headers, route metrics)
│   ├── online-test-grading/src/       # @repo/online-test-grading (grading, selection, types)
│   └── ui/src/                        # @repo/ui (button, card, code)
├── docs/
│   ├── design/                        # Design docs (resource-model, time-window-model, ai-marking-queue, ...)
│   ├── qa/                            # System test plan tables (*.md) and fixtures/
│   └── runbooks/                      # Operational runbooks (better-auth-cutover, private-media-rollout)
├── scripts/                           # Root automation
│   ├── deploy/, local-deploy/, qa/, qa-docs/, r2/, reports/, schema-gate/
│   ├── gen-openapi-types.sh           # yarn gen:types
│   ├── gen-resource-model.mjs         # yarn gen:resource-model
│   └── check-drift.sh, check-resource-model-drift.sh
├── terraform/
│   ├── ci/                            # CI infrastructure
│   └── stacks/
│       ├── ai-marking/                # Cloud Run Job, queue infra
│       ├── cold-start-scheduler/      # Scheduler stack
│       └── observability/             # Observability stack
├── misc/
│   ├── datamodel/                     # Data model references
│   └── seed-data/                     # Seed data
├── writing-hw-prompts/                # Writing homework prompt assets
├── .github/
│   ├── workflows/                     # CI and deploy workflows
│   ├── actions/                       # Composite actions (gcloud-auth, offpeak-deploy-gate, render-cloudrun-config, schema-migration-gate)
│   └── deploy/                        # Deploy configuration
├── .claude/                           # Agent guidance (dev, build, qa, pr, security, docs, skills/)
├── .planning/codebase/                # GSD codebase map (this document set)
├── package.json, turbo.json, yarn.lock, .npmrc, .nvmrc
└── AGENTS.md, CLAUDE.md, README*.md
```

## Directory Purposes

**`apps/backend/src/api/`:**

- Purpose: One folder per Strapi collection type or custom API module.
- Contains: 29 content types (`<name>/content-types/<name>/schema.json`), plus `controllers/`, `routes/`, `services/` per folder. Custom non-CRUD modules: `online-test-authoring/` (with `controllers/`, `policies/`, `build-question-data.ts`, `normalize-test.ts`, `docx-enrichment.ts`, `import-controller.ts`) and `offline-exam-import/` (`controller.ts`).
- Key files: `apps/backend/src/api/class/content-types/class/schema.json`, `apps/backend/src/api/class/controllers/class.ts`, `apps/backend/src/api/online-test-authoring/controllers/online-test-authoring.ts`.
- Content types present: `academic-period`, `announcement`, `campus`, `class`, `classrecording`, `criterion`, `enrolment`, `eventlog`, `homeworkvideo`, `knowledgepoint`, `level`, `lmsuser`, `material`, `module`, `onlinetest`, `onlinetestanswer`, `onlinetestassignment`, `onlinetestpassage`, `onlinetestquestion`, `onlinetestsubmission`, `questionattempt`, `questionset`, `questionsetitem`, `strand`, `subject`, `subject-level`, `writinghomework`, `writinghomeworkai`, `writinghomeworksubmission`.

**`apps/backend/src/lib/`:**

- Purpose: Feature modules with boot wiring and pure logic.
- Contains: `better-auth/` (auth instance, Koa bridge, admin routes, login events), `private-media/` (config, upload contract, provider options), `apply-window/` (window rules, schema, preflight, `register-route.ts`), `online-test/` (student test keys), `online-test-authoring-admin/` (`register-route.ts`), `test-assignment-admin/` (`register-route.ts`), `admin-branding/`, `admin-media/`, `backoffice-edge-proof/`, `proof-headers/`.
- Key files: `apps/backend/src/lib/better-auth/index.ts`, `apps/backend/src/lib/private-media/config.ts`, `apps/backend/src/lib/apply-window/register-route.ts`.

**`apps/backend/src/services/`:**

- Purpose: Domain services and third-party integrations.
- Key files: `ai-job-queue.ts` (pg-boss), `openai.ts`, `vimeo-upload.ts`, `cloud-run-job-trigger.ts`, `moderation.ts`, `moderation-policy.ts`, `event-log/`, `email/`, `telegram.ts`, `knowledge-point-code.ts`, `strand-unique-key.ts`, `memory-intensive-import-admission.ts`, `docx-test-import/` (pipeline with `enrich/`, `template/`, `xml.ts`, `zip-reader.ts`, `zip-writer.ts`), `offline-exam-omr/` (`cv-recognizer.ts`, `materialize.ts`, `config.ts`).

**`apps/backend/src/scripts/`:**

- Purpose: Standalone Node entrypoints run from `dist/src/scripts/` (compiled output).
- Pattern: Pair `<name>.ts` (entrypoint, boots Strapi) with `<name>-core.ts` (testable logic) and `<name>.test.ts`.
- Key files: `worker-drain.ts` and `worker-drain-core.ts` (AI worker), `seed-reference-data.ts`, `seed-knowledge-point-model.ts`, `load-kp-catalogue.ts`, `kp-catalogue/gen-kp-catalogue.ts`, `required-column-drift.ts`, `required-relation-drift.ts`, `boot-schema-guard.ts`, `backfill-ba-users.ts`, `reclassify-moderation-advisory.ts`, `evaluate-offline-exam-omr.ts`, `script-teardown.ts`.

**`apps/backend/src/documents/`:**

- Purpose: Document Service middleware and relation helpers used across content types.
- Key files: `required-relation-middleware.ts`, `onlinetestquestion-content-middleware.ts`, `effective-relation.ts`, `single-row-target.ts`.

**`apps/backend/src/admin/`:**

- Purpose: Strapi admin panel extensions.
- Contains: `app.tsx` (registration), `pages/` (`offline-exam-import/`, `online-test-authoring/`, `test-assignments/`), `components/` (`ImpersonateButton.tsx`, `SetPasswordButton.tsx`, `LmsuserToolsPanel.tsx`, `AssignTestsButton.tsx`, `ApplyWindowButton.tsx`), `custom-fields/`, `hooks/`, `lib/`. Example config `vite.config.example.ts`.

**`apps/backend/src/subscribers/`:**

- Purpose: Lifecycle subscribers wired from `index.ts` via `subscribers/index.ts`.
- Key files: `lmsuser.ts`, `classrecording.ts`, `homeworkvideo.ts`, `vimeo-lifecycle.ts`, `vimeo-staging.ts`, `lmsuser-delete-alert.ts`.

**`apps/backend/config/`:**

- Purpose: Strapi configuration. `database.ts` (pool and statement timeouts), `server.ts`, `api.ts`, `admin.ts`, `middlewares.ts`, `plugins.ts`, `logger.ts`. Tests sit beside each file.

**`apps/backend/database/migrations/`:**

- Purpose: Explicit schema migrations, named `YYYY-MM-DD-<description>.js` (46 files; latest `2026-11-21-drop-lmsuser-password.js`).
- Rules: See `docs/design/strapi-schema-migrations.md`.

**`apps/web/src/app/`:**

- Purpose: Next.js App Router tree.
- Route groups (parenthesised, do not appear in URLs):
  - `(public)/`: `page.tsx` (home), `contact/`, `enrollment/`, `programs/`, `register/`.
  - `(auth)/`: `login/`, `impersonate/`, `verify-email/`, `forgot-password/`, `reset-password/`.
  - `(protected)/`: `layout.tsx` (pending-activation gate), `dashboard/`, `my-classes/`, `homework/`, `practice/`, `progress/`, `kp-mastery/`, `submissions/`, `profile/`, `announcement/`, `online-tests/`, `pdf/`, `video/`.
- Non-group routes: `exam/[documentId]/` (exam taking), `exam-entry/`.
- Route handlers: `api/` (see below).

**`apps/web/src/app/api/`:**

- Purpose: BFF route handlers. Every `route.ts` here is server-only.
- Structure: `strapi/<resource>/route.ts` (list) and `strapi/<resource>/[documentId]/route.ts` (item) and nested action routes (for example `strapi/online-tests/[documentId]/submit/route.ts`, `strapi/writing-homework-submissions/[submissionId]/generate-ai/route.ts`, `strapi/question-sets/by-subject/[subjectId]/practice/route.ts`).
- Other: `auth/[...all]/route.ts` (Better Auth proxy), `me/route.ts`, `image-proxy/`, `video-proxy/`, `pdf-proxy/`, `image-grant/refresh/`.
- Tests: `moderation-query-guard.test.ts` beside the routes.

**`apps/web/src/components/`:**

- Purpose: Feature components by domain.
- Folders: `auth/` (`ProtectedPortalGate.tsx`, `PendingActivationPage.tsx`), `classes/` (`ModuleSidebar.tsx`, `LearningMaterials.tsx`, `OnlineTestSection.tsx`, `index.ts` barrel), `dashboard/`, `homework/` (`WritingHomeworkViewer.tsx`, `RubricTable.tsx`, `index.ts`), `layout/` (`Header.tsx`, `Footer.tsx`, `SiteChrome.tsx`, `index.ts`), `online-test/` (`OnlineTestPlayer.tsx`, `OnlineTestReview.tsx`, `OnlineTestPreview.tsx`, `CountdownTimer.tsx`, `charts/`), `submissions/`, `viewers/`, `shared/`, `ui/` (shadcn-style primitives).

**`apps/web/src/lib/`:**

- Purpose: Non-component logic. Mostly co-located with `*.test.ts`.
- Key subfolders: `api/` (one module per Strapi resource plus `client.ts` and `index.ts`), `better-auth/` (`client.ts`, `use-user.ts`, `use-require-role.ts`, `use-is-impersonating.ts`), `query/` (`client.ts`, `keys.ts`, `provider.tsx`, `hooks/`), `constants/` (`paths.ts`, `roles.ts`, `routers.ts`, `ai-job.ts`), `online-test/` (`bff.ts`, `access.ts`, `grading.ts`, `config.ts`), `private-media/`, `pdf-watermark/`, `question-set/`.
- Key top-level files: `auth-wrapper.ts`, `better-auth-session.ts`, `user-permissions.ts`, `time-window.ts`, `time-window-order.ts`, `edge-proof-gate.ts`, `logger.ts`, `local-draft.ts`, `marking-draft.ts`, `rate-limit.ts`, `moderation-access.ts`.

**`apps/web/src/types/`:**

- Purpose: Typed contracts. `strapi.ts` (domain and query types), `openapi-strapi.d.ts` (generated, `yarn gen:types`), `homework.ts`, `marking.ts`.

**`packages/*/src/`:**

- Purpose: Shared code with its own tests. Entry points are `src/index.ts` for `math-markdown`, and `dist/index.js` (built) for `media-storage`, `observability`, and `online-test-grading`.

**`docs/`:**

- Purpose: Design and QA documentation. `docs/design/*.md` are the authoritative design notes listed in `CLAUDE.md`. `docs/qa/*.md` holds the system test plan tables. `docs/runbooks/` holds rollout and cutover procedures.

**`terraform/stacks/`:**

- Purpose: Infrastructure per deployable piece. `ai-marking/` (Cloud Run Job and scheduler), `cold-start-scheduler/`, `observability/`.

## Key File Locations

**Entry Points:**

- `apps/backend/src/index.ts`: Strapi `register()` and `bootstrap()`.
- `apps/backend/src/scripts/worker-drain.ts`: AI-marking Cloud Run Job entry.
- `apps/web/src/middleware.ts`: Request gate.
- `apps/web/src/instrumentation.ts`: Server instrumentation.
- `apps/web/src/app/(protected)/layout.tsx`: Protected-route gate.

**Configuration:**

- `package.json`, `turbo.json`, `.npmrc`, `.nvmrc` (Node 22.12+), `.tool-versions`, `.prettierrc`: Root tooling.
- `apps/backend/config/*.ts`: Strapi runtime.
- `apps/web/next.config.ts`, `apps/web/tsconfig.json`, `apps/web/eslint.config.js`, `apps/web/components.json`: Web tooling.
- `apps/backend/vitest.config.ts`, `apps/web/vitest.config.ts`: Test runners.
- `apps/backend/Dockerfile`, `apps/web/Dockerfile`, `.dockerignore`, `Makefile`: Container and build.
- `.env*` files exist locally and are gitignored. Their contents are not documented here.

**Core Logic:**

- `apps/backend/src/api/online-test-authoring/`: Composite test authoring.
- `apps/backend/src/services/ai-job-queue.ts`: AI marking queue.
- `apps/backend/src/lib/better-auth/`: Learner identity.
- `apps/web/src/lib/auth-wrapper.ts`: BFF authorisation.
- `packages/online-test-grading/src/grading.ts`: Grading rules shared by both apps.

**Testing:**

- Unit tests are co-located as `*.test.ts` or `*.test.tsx` beside their source (both apps and all packages).
- `apps/backend/src/test/setup.ts`, `apps/backend/src/test/pool-abort-guard.ts`: Backend test setup.
- `apps/backend/vitest.integration.config.ts`: Integration suite (`yarn test:integration`).
- `apps/web/src/test/`: Web test setup.
- `docs/qa/` and `docs/qa/fixtures/`: System test plan and fixtures.
- `scripts/qa/`, `scripts/qa-docs/`: QA automation.

## Naming Conventions

**Files:**

- Kebab-case for multi-word files and folders: `required-relation-middleware.ts`, `worker-drain-core.ts`, `online-test-authoring`.
- Single-word or PascalCase for React components: `ProtectedPortalGate.tsx`, `OnlineTestPlayer.tsx`, `HomeworkList.tsx`.
- Tests: `<source-name>.test.ts(x)` beside the source. Browser-like tests: `*.realRefresh.test.tsx`, `*.render.test.tsx`.
- Core and entrypoint split in scripts: `<name>.ts` and `<name>-core.ts`.
- Migrations: `YYYY-MM-DD-<kebab-description>.js`.
- Design docs: `docs/design/<kebab-topic>.md`.

**Directories:**

- Strapi content-type folders are lowercase, no separators: `classrecording`, `writinghomeworksubmission`, `onlinetestquestion`. Two outliers (`academic-period`, `subject-level`) predate the rule. Do not rename them.
- Strapi UID: `api::<folder>.<folder>`.
- Dynamic Next.js segments: `[documentId]`, `[submissionId]`, `[subjectId]`, `[...all]`.
- Route groups: `(public)`, `(auth)`, `(protected)`.
- Feature components grouped by domain folder under `apps/web/src/components/`.

**Identifiers:**

- Strapi `documentId` is the public id in URLs. Numeric `id` is internal.
- Package names: `@repo/<folder-name>`.

## Where to Add New Code

**New Strapi content type:**

- Schema: `apps/backend/src/api/<name>/content-types/<name>/schema.json`.
- Controller, service, router: `apps/backend/src/api/<name>/{controllers,services,routes}/<name>.ts` using `factories.createCore*`.
- Migration if the change touches existing tables: `apps/backend/database/migrations/YYYY-MM-DD-<desc>.js` (read `docs/design/strapi-schema-migrations.md` first).
- Relation changes: regenerate the resource model with `yarn gen:resource-model`. Update `docs/design/resource-model.md` if needed.
- Required-relation rules are enforced by `apps/backend/src/documents/required-relation-middleware.ts`. No extra wiring is needed.
- Types: `yarn gen:types` updates `apps/web/src/types/openapi-strapi.d.ts`.

**New custom backend endpoint:**

- Handler: `apps/backend/src/api/<feature>/controllers/<feature>.ts` for content-api, or `apps/backend/src/lib/<feature>/register-route.ts` for admin routes.
- Admin route: register in `apps/backend/src/index.ts` with `strapi.server.routes({ type: 'admin' })`, not under `src/api/*/routes/`.
- Policy: reuse `apps/backend/src/api/online-test-authoring/policies/admin-or-editor.ts`.

**New background job or queue handler:**

- Queue client and job definition: `apps/backend/src/services/ai-job-queue.ts`.
- Worker logic: `apps/backend/src/scripts/worker-drain-core.ts`. Keep the entry thin.

**New portal page:**

- Route: `apps/web/src/app/(protected)/<route>/page.tsx` (inherits the pending-activation gate), or `(public)/` or `(auth)/` as appropriate.
- Components: `apps/web/src/components/<domain>/<Component>.tsx`, with `index.ts` barrel if the domain has one.
- Add the route to `apps/web/src/lib/constants/routers.ts` and `paths.ts` so the middleware classifies it.

**New BFF endpoint (portal data):**

- Route: `apps/web/src/app/api/strapi/<resource>/route.ts`, wrapped in `withAuth`, `withRole`, or `withFreshPermissions` from `apps/web/src/lib/auth-wrapper.ts`.
- Client: `apps/web/src/lib/api/<resource>.ts` using `apiClient` from `apps/web/src/lib/api/client.ts`.
- Query hook: `apps/web/src/lib/query/hooks/`, with a key in `apps/web/src/lib/query/keys.ts`.

**Shared logic used by both apps:**

- `packages/<name>/src/` with `index.ts` exports. Build to `dist/` if the apps consume it as a compiled package (see `prebuild` in both apps).
- Shared UI primitives: `packages/ui/src/`.

**Utilities:**

- Web: `apps/web/src/lib/<name>.ts` (with `<name>.test.ts`).
- Backend: `apps/backend/src/services/<name>.ts` for integrations, `apps/backend/src/lib/<feature>/` for feature-scoped helpers.

**Design or implementation docs:**

- Repo design notes: `docs/design/<topic>.md`. Generated per-issue docs follow `.claude/docs.md`.

## Special Directories

**`apps/backend/database/migrations/`:**

- Purpose: Explicit DB migrations.
- Generated: No.
- Committed: Yes.

**`apps/backend/types/generated/`:**

- Purpose: Generated Strapi type declarations.
- Generated: Yes (Strapi build/type generation).
- Committed: Yes.

**`apps/web/src/types/openapi-strapi.d.ts`:**

- Purpose: OpenAPI-derived types for Strapi responses.
- Generated: Yes (`yarn gen:types`, `scripts/gen-openapi-types.sh`).
- Committed: Yes.

**`apps/backend/src/data/knowledge-point-catalogue.json`:**

- Purpose: Reference catalogue loaded by `load-kp-catalogue.ts`.
- Generated: Partly (`gen:kp-catalogue`).
- Committed: Yes.

**`apps/backend/public/`, `apps/web/public/`:**

- Purpose: Static assets served directly.
- Committed: Yes.

**`.turbo/`, `.next/`, `dist/`, `build/`, `coverage/`, `node_modules/`:**

- Purpose: Build and cache output.
- Generated: Yes.
- Committed: No (gitignored).

**`.planning/codebase/`:**

- Purpose: GSD codebase map consumed by planning commands.
- Generated: Yes (`/gsd-map-codebase`).
- Committed: Yes.

---

_Structure analysis: 2026-11-26_
