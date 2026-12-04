---
last_mapped_commit: e1ca480b57442d4df54e0baf82848292f97a35b9
last_mapped_at: 2026-11-26
---

<!-- refreshed: 2026-11-26 -->

# Architecture

**Analysis Date:** 2026-11-26

## System Overview

```text
┌──────────────────────────────────────────────────────────────────────────┐
│                 Browser (learner, tutor, admin impersonation)             │
│        Next.js App Router pages in `apps/web/src/app/`                    │
└───────────────┬──────────────────────────────────────┬───────────────────┘
                │ page requests (cookie)               │ /api/* (BFF calls)
                ▼                                      ▼
┌──────────────────────────────┐      ┌─────────────────────────────────────┐
│ Edge/Node middleware          │      │ Next.js BFF route handlers           │
│ `apps/web/src/middleware.ts`  │      │ `apps/web/src/app/api/**/route.ts`   │
│ optimistic cookie gate only   │      │ wrapped by `lib/auth-wrapper.ts`     │
└──────────────────────────────┘      └───────┬──────────────────┬──────────┘
                                              │ STRAPI_API_TOKEN │ user cookie
                                              ▼                  ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│ Strapi 5 backend — `apps/backend` (Service process role)                     │
│  REST `/api/*` · Admin panel `src/admin` · custom admin routes               │
│  Document Service middleware · Better Auth (`/api/auth`, Koa bridge)         │
└───────┬──────────────────────────┬──────────────────────────┬───────────────┘
        │ SQL (knex / pg)          │ pg-boss jobs             │ HTTP
        ▼                          ▼                          ▼
┌──────────────────┐   ┌─────────────────────────┐   ┌──────────────────────────┐
│ PostgreSQL       │   │ Cloud Run Job worker     │   │ External: OpenAI, Vimeo, │
│ (Strapi tables + │   │ `src/scripts/worker-     │   │ GCS, Resend email,       │
│  Better Auth +   │   │  drain.ts` (role=worker) │   │ Telegram                 │
│  pg-boss schema) │   └─────────────────────────┘   └──────────────────────────┘
└──────────────────┘
```

The system is a two-application monorepo. `apps/web` never talks to Strapi with
the static API token from the browser. All Strapi reads and writes for portal
pages go through Next.js BFF route handlers, which resolve the Better Auth
session first and then call Strapi server-side.

## Pattern Overview

**Overall:** Monorepo with a headless CMS-style backend (Strapi 5) and a
server-rendered React frontend (Next.js 15 App Router) that uses a
Backend-for-Frontend (BFF) layer. Long-running AI work is moved off the request
path into a Postgres-backed queue (pg-boss) drained by a scale-to-zero Cloud Run
Job.

**Key Characteristics:**

- Turborepo + Yarn 1 workspaces: `apps/*` and `packages/*` (root `package.json`, `turbo.json`).
- Strapi content types are the domain model. Each lives in `apps/backend/src/api/<name>/` with `content-types/`, `controllers/`, `routes/`, `services/`.
- Two backend process roles from one codebase: `service` (API/admin) and `worker` (Cloud Run Job). The role is set by `EDBRIGHT_PROCESS_ROLE` (`apps/backend/src/lib/private-media/config.ts`) and is asserted at boot (`assertRuntimeMatchesProcessRole`).
- Authorization is enforced server-side in two places: BFF wrappers in the web app and policies/guards in the backend. Middleware in the web app is a UX gate and is explicitly not a security boundary.
- Cross-cutting invariants are enforced in the Strapi Document Service layer, not in database constraints (see Architectural Constraints).
- Shared logic lives in `packages/*` and is imported by both apps via `@repo/*` workspace names.

## Layers

**Shared packages (`packages/*`):**

- Purpose: Framework-neutral logic reused by backend and/or web.
- Location: `packages/math-markdown/src/`, `packages/online-test-grading/src/`, `packages/media-storage/src/`, `packages/observability/src/`, `packages/ui/src/`, `packages/eslint-config/`, `packages/typescript-config/`.
- Contains: Markdown/math rendering, online test grading and selection logic, media canonicalisation/digest/storage, OpenTelemetry and log setup, UI primitives (`button.tsx`, `card.tsx`, `code.tsx`).
- Depends on: Nothing in the apps.
- Used by: `apps/backend` (`@repo/online-test-grading`, `@repo/media-storage`, `@repo/observability`, `@repo/math-markdown`) and `apps/web` (`@repo/ui`, `@repo/math-markdown`, `@repo/media-storage`, `@repo/observability`, `@repo/online-test-grading`).
- Note: `observability`, `online-test-grading`, and `media-storage` are built to `dist/` and must be built before the apps (`prebuild` scripts in both `apps/*/package.json`).

**Backend content API layer (`apps/backend/src/api/*`):**

- Purpose: Strapi collection types and their REST surface.
- Location: `apps/backend/src/api/<name>/` (29 content types with `content-types/<name>/schema.json`).
- Contains: Schema JSON, Strapi core controllers/services/routers created via `factories.createCoreController('api::<name>.<name>')` (example: `apps/backend/src/api/class/controllers/class.ts`), plus hand-written controllers where needed.
- Depends on: Strapi Document Service, components in `apps/backend/src/components/`, and cross-cutting middleware in `apps/backend/src/documents/`.
- Used by: `apps/web` BFF routes (through `STRAPI_API_URL` with `STRAPI_API_TOKEN`) and the Strapi admin panel.

**Backend custom API surfaces (non-CRUD):**

- Purpose: Endpoints that do not fit the generic core router.
- Location: `apps/backend/src/api/online-test-authoring/` (composite test create/list/get), `apps/backend/src/api/offline-exam-import/`, and `apps/backend/src/lib/*/register-route.ts`.
- Contains: Route handlers registered in `apps/backend/src/index.ts` (`register()`), guarded by `adminOrEditorPolicy` (`apps/backend/src/api/online-test-authoring/policies/admin-or-editor.ts`).
- Depends on: Strapi Document Service with transactions, OpenAI/Vimeo services.
- Used by: The Strapi admin panel (`apps/backend/src/admin/pages/*`).

**Backend domain services and libs (`apps/backend/src/services/*`, `apps/backend/src/lib/*`):**

- Purpose: Business logic, external integrations, and feature modules.
- Location: `apps/backend/src/services/` (`ai-job-queue.ts`, `openai.ts`, `vimeo-upload.ts`, `moderation.ts`, `email/`, `docx-test-import/`, `offline-exam-omr/`, `event-log/`) and `apps/backend/src/lib/` (`better-auth/`, `private-media/`, `apply-window/`, `online-test/`, `admin-branding/`, `admin-media/`, `backoffice-edge-proof/`, `test-assignment-admin/`).
- Contains: Feature folders that typically expose `register.ts` (wires routes or services at boot) and `register-route.ts` or a core module with pure logic and a `*.test.ts` next to it.
- Depends on: Strapi, pg, knex, pg-boss, external SDKs.
- Used by: `apps/backend/src/index.ts`, controllers, and subscribers.

**Backend lifecycle hooks (`apps/backend/src/subscribers/`, `apps/backend/src/extensions/`):**

- Purpose: React to model events and extend Strapi's built-in plugins.
- Location: `apps/backend/src/subscribers/{classrecording,homeworkvideo,lmsuser}.ts`, `apps/backend/src/extensions/content-manager/strapi-server.ts`, `apps/backend/src/extensions/users-permissions/strapi-server.ts`.
- Contains: Lifecycle subscriptions registered via `registerXSubscriber` from `apps/backend/src/subscribers/index.ts`; Vimeo lifecycle and staging logic in `vimeo-lifecycle.ts` and `vimeo-staging.ts`.
- Depends on: Strapi event bus and services.
- Used by: Strapi runtime.

**Web BFF layer (`apps/web/src/app/api/*`):**

- Purpose: The only path from the portal UI to Strapi data, plus proxies for auth, media, and PDFs.
- Location: `apps/web/src/app/api/strapi/**/route.ts` (about 40 routes), `apps/web/src/app/api/auth/[...all]/route.ts`, `apps/web/src/app/api/me/route.ts`, `apps/web/src/app/api/{image-proxy,video-proxy,pdf-proxy,image-grant}/`.
- Contains: Next.js route handlers wrapped by `withAuth`, `withRole`, `withFreshPermissions`, or `withAssignedOnlineTestAccess` from `apps/web/src/lib/auth-wrapper.ts`.
- Depends on: `apps/web/src/lib/better-auth-session.ts`, `apps/web/src/lib/user-permissions.ts`, `apps/web/src/lib/time-window.ts`, `apps/web/src/lib/private-media/`, `qs`, and `STRAPI_API_URL`/`STRAPI_API_TOKEN` env.
- Used by: Client-side API modules in `apps/web/src/lib/api/`.

**Web client/data layer (`apps/web/src/lib/api/`, `apps/web/src/lib/query/`, `apps/web/src/lib/better-auth/`):**

- Purpose: Typed fetch wrappers and React Query hooks used by pages and components.
- Location: `apps/web/src/lib/api/client.ts` (axios instance with error normalisation, `ApiError`), `apps/web/src/lib/api/<resource>.ts` (one module per resource), `apps/web/src/lib/query/` (`client.ts`, `keys.ts`, `provider.tsx`, `hooks/`), `apps/web/src/lib/better-auth/use-user.ts`.
- Contains: Query key factories, Strapi response typing (`@/types/strapi`, generated OpenAPI types in `apps/web/src/types/openapi-strapi.d.ts`).
- Depends on: BFF routes only (relative URLs; `baseURL: ''`).
- Used by: Page and component code in `apps/web/src/app` and `apps/web/src/components`.

**Web presentation layer (`apps/web/src/app/*`, `apps/web/src/components/*`):**

- Purpose: Pages, layouts, and feature components.
- Location: Route groups `apps/web/src/app/(public)/`, `(auth)/`, `(protected)/`, plus top-level `exam/[documentId]/` and `exam-entry/`. Components grouped by domain in `apps/web/src/components/{auth,classes,dashboard,homework,layout,online-test,submissions,viewers,shared,ui}/`.
- Contains: Client and server components. Feature folders for the learner portal.
- Depends on: `apps/web/src/lib/*`, `@repo/ui`.
- Used by: Browser.

**AI-marking worker (`apps/backend/src/services/ai-job-queue.ts`, `apps/backend/src/scripts/worker-drain*.ts`, `terraform/stacks/ai-marking/`):**

- Purpose: Asynchronous AI marking of writing-homework submissions.
- Location: Queue in `ai-job-queue.ts` (`JOB_NAME = 'ai-generation'`), drain logic in `apps/backend/src/scripts/worker-drain-core.ts`, entry in `apps/backend/src/scripts/worker-drain.ts` (`node dist/src/scripts/worker-drain.js`).
- Contains: pg-boss queue on the same Postgres, retry budget (`AI_CRON_MAX_ATTEMPTS = 3`), heartbeat touch loop, a 29-minute soft deadline inside a 30-minute Cloud Run task timeout.
- Depends on: `services/openai.ts`, `services/cloud-run-job-trigger.ts` (`@google-cloud/run`), `lib/private-media/config.ts` (worker role).
- Used by: The Service process (enqueue on demand or nightly scan), Cloud Scheduler (nightly trigger). Design: `docs/design/ai-marking-queue.md`.

## Data Flow

### Primary Request Path (learner page loads class data)

1. Browser requests a protected page, for example `/my-classes`. `apps/web/src/middleware.ts` checks only that the Better Auth session cookie exists (`getSessionCookie`). It does not validate roles.
2. The route-group layout `apps/web/src/app/(protected)/layout.tsx` wraps children in `ProtectedPortalGate` (`apps/web/src/components/auth/ProtectedPortalGate.tsx`). This is the UX gate for pending-activation accounts.
3. The page component calls a function in `apps/web/src/lib/api/classes.ts`, which calls axios through `apps/web/src/lib/api/client.ts` against a relative `/api/strapi/classes` URL.
4. The BFF handler `apps/web/src/app/api/strapi/classes/route.ts` is wrapped by `withAuth`/`withRole`. `resolveBetterAuthSession` validates the session with Strapi. Unauthenticated gives 401, upstream session failure gives 503, and impersonation sessions are read-only (mutations return 403 in `apps/web/src/lib/auth-wrapper.ts`).
5. The handler fetches the role fresh via `fetchUserPermissions` (`apps/web/src/lib/user-permissions.ts`), builds a `qs`-encoded query with paging (`STRAPI_PAGE_SIZE = 100`), applies time-window filters (`apps/web/src/lib/time-window.ts`), and calls `STRAPI_API_URL` with `STRAPI_API_TOKEN` on the server.
6. Strapi core router `apps/backend/src/api/class/routes/class.ts` → core controller/service → Document Service. Global middleware in `apps/backend/src/index.ts` (`requiredRelationMiddleware`) runs on every create/update.
7. The handler post-processes the response (media serialisation via `apps/web/src/lib/private-media/serialize.ts`, role-specific populate shapes) and returns JSON. React Query caches it (`apps/web/src/lib/query/`).

### Authentication Flow

1. Login UI posts to the BFF auth proxy `apps/web/src/app/api/auth/[...all]/route.ts`. It forwards the browser's own auth cookies to Strapi `${STRAPI_API_URL}/auth` and must not attach `STRAPI_API_TOKEN`.
2. Strapi mounts Better Auth at `/api/auth` through the Koa bridge `apps/backend/src/lib/better-auth/koa-bridge.ts`, configured in `apps/backend/src/lib/better-auth/index.ts` with a dedicated small `pg` pool (max 3) on the shared Postgres.
3. Login side-effects run through `apps/backend/src/lib/better-auth/login-event.ts`. Password reset and email flows are in `reset-completion.ts`, `email.ts`, and `admin-*.ts`.
4. Admin impersonation (`apps/backend/src/lib/better-auth/admin-impersonate.ts`) produces read-only sessions that the web wrappers enforce.

### AI Marking (asynchronous)

1. An enqueue call (controller or nightly cron scan) goes through `apps/backend/src/services/ai-job-queue.ts` to pg-boss on Postgres.
2. Cloud Scheduler triggers the Cloud Run Job (`terraform/stacks/ai-marking/`); `apps/backend/src/services/cloud-run-job-trigger.ts` can also start it on demand.
3. The Job runs `apps/backend/src/scripts/worker-drain.ts` with `EDBRIGHT_PROCESS_ROLE=worker`. It fetches jobs, calls OpenAI via `services/openai.ts`, writes results via the Document Service, and completes or fails jobs.
4. Terminal failures move the submission to `failed_permanent`. Successful generation resets the attempt counter.

### Strapi Boot Sequence

1. `apps/backend/config/server.ts`, `config/database.ts`, `config/middlewares.ts`, `config/plugins.ts` supply runtime config.
2. `apps/backend/src/index.ts` `register({ strapi })` swaps services (`vimeo-upload`, `openai`), registers the `math-markdown` custom fields, installs Document Service middleware, and registers custom admin routes (`strapi.server.routes({ type: 'admin' })`).
3. Migrations in `apps/backend/database/migrations/` run explicitly before Strapi's auto schema-sync (see `docs/design/strapi-schema-migrations.md`).
4. `bootstrap()` in `apps/backend/src/index.ts` runs `ensureIndexes` (`apps/backend/src/bootstrap/ensure-indexes.ts`), registers subscribers, and starts the AI job queue on Service role.

**State Management:**

- Server state: Postgres (Strapi tables, Better Auth tables, pg-boss schema). Strapi `documents` API is the write path.
- Client state: React Query for server data (`apps/web/src/lib/query/`); `apps/web/src/lib/local-draft.ts` and `marking-draft.ts` persist unsaved tutor edits locally.
- Session state: Better Auth cookie; role is never stored in the session and is refetched per request.

## Key Abstractions

**Strapi content type (API module):**

- Purpose: One domain entity with REST, schema, and service.
- Examples: `apps/backend/src/api/class/`, `apps/backend/src/api/writinghomeworksubmission/`, `apps/backend/src/api/onlinetestsubmission/`.
- Pattern: `api::<name>.<name>` UID; schema JSON; core factory controller/service/router. Documents are addressed by `documentId`.

**Document Service middleware:**

- Purpose: Enforce invariants that Strapi does not check on its own.
- Examples: `apps/backend/src/documents/required-relation-middleware.ts` (required relations; Strapi 5 does not validate `required` on relations; controlled by `REQUIRED_RELATION_ENFORCEMENT`), `apps/backend/src/documents/onlinetestquestion-content-middleware.ts` (single vs. multiple correct options), `apps/backend/src/documents/effective-relation.ts`, `single-row-target.ts`.
- Pattern: `strapi.documents.use(middleware)` in `register()`.

**Composite transactional authoring:**

- Purpose: Create a whole online test (questions, passages, options) atomically.
- Examples: `apps/backend/src/api/online-test-authoring/controllers/online-test-authoring.ts`, `build-question-data.ts`, `normalize-test.ts`.
- Pattern: Strapi v5 AsyncLocalStorage transaction around `strapi.documents(...)` calls; server re-validates correctness and KP scope and never trusts client authority facts.

**BFF auth wrapper:**

- Purpose: Uniform authentication, role gating, impersonation read-only enforcement.
- Examples: `apps/web/src/lib/auth-wrapper.ts` (`withAuth`, `withRole`, `withFreshPermissions`, `withAssignedOnlineTestAccess`, `withImpersonationResetAuth`).
- Pattern: Higher-order function around `(request, session, ...args) => NextResponse`. Fail closed: fetch errors give 500 or 503, missing user gives 404.

**Process-role split:**

- Purpose: Keep Better Auth, the admin panel, and the job queue on the right process.
- Examples: `apps/backend/src/lib/private-media/config.ts` (`PROCESS_ROLE_ENV`, `markWorkerProcessRole`, `assertRuntimeMatchesProcessRole`), `apps/backend/src/lib/better-auth/index.ts` (lazy instance so the worker builds no Better Auth pool).
- Pattern: Env marker set by the entrypoint, checked at boot; mismatches abort startup.

**Time-window visibility:**

- Purpose: Control when class, module, homework, and announcement content is visible.
- Examples: `apps/web/src/lib/time-window.ts`, `apps/web/src/lib/time-window-order.ts`, `apps/backend/src/lib/apply-window/`.
- Pattern: Filter on list queries and re-check on populate read-back. See `docs/design/time-window-model.md`.

**Private media:**

- Purpose: Serve uploaded images, PDFs, and video without public URLs.
- Examples: `apps/backend/src/lib/private-media/` (`upload-contract.ts`, `upload-provider-options.ts`), `apps/backend/src/lib/admin-media/`, `apps/web/src/lib/private-media/`, `apps/web/src/app/api/image-grant/refresh/route.ts`, `packages/media-storage/src/`.
- Pattern: Signed grants issued by the backend and verified by BFF proxy routes (`image-proxy`, `pdf-proxy`, `video-proxy`).

**Import pipelines:**

- Purpose: Build tests from `.docx` and offline exam scans.
- Examples: `apps/backend/src/services/docx-test-import/` (`extract.ts`, `structure.ts`, `enrich/`, `docx-writer.ts`), `apps/backend/src/services/offline-exam-omr/`, `apps/backend/src/services/memory-intensive-import-admission.ts`.
- Pattern: Pipeline with an injected enricher (`createDocxEnricher`) bound at `register()` time; a shared per-process admission permit limits memory use for DOCX and OMR work.

## Entry Points

**Backend runtime:**

- Location: `apps/backend/src/index.ts` (`register`, `bootstrap`), `apps/backend/config/server.ts`, `apps/backend/package.json` (`strapi develop` / `strapi start`).
- Triggers: Cloud Run Service container (`apps/backend/Dockerfile`), local `yarn dev`.
- Responsibilities: Boot Strapi, register services, middleware, custom routes, subscribers, job queue client on Service role.

**Backend worker:**

- Location: `apps/backend/src/scripts/worker-drain.ts` (`yarn worker:drain`).
- Triggers: Cloud Run Job execution from Cloud Scheduler (nightly) or `cloud-run-job-trigger.ts` (on demand).
- Responsibilities: Boot Strapi in worker role, drain the AI queue, run maintenance and nightly digest, and exit before the Job timeout.

**Backend admin panel:**

- Location: `apps/backend/src/admin/app.tsx` and `apps/backend/src/admin/pages/{offline-exam-import,online-test-authoring,test-assignments}/`.
- Triggers: Admin users in the Strapi admin origin.
- Responsibilities: Custom admin UI for authoring, imports, and test assignments.

**Web middleware:**

- Location: `apps/web/src/middleware.ts` (Node runtime, self-hosted standalone via `node apps/web/server.js`).
- Triggers: Every request matched by its `config`.
- Responsibilities: Route classification (`apps/web/src/lib/constants/routers.ts`), edge-proof gate (`apps/web/src/lib/edge-proof-gate.ts`), and optimistic redirect for unauthenticated users. No role decisions.

**Web instrumentation:**

- Location: `apps/web/src/instrumentation.ts`.
- Triggers: Next.js server start.
- Responsibilities: Observability initialisation and boot logging (including `EDGE_PROOF_MODE`).

**Web pages:**

- Location: `apps/web/src/app/(public)/page.tsx`, `apps/web/src/app/(auth)/login/page.tsx`, `apps/web/src/app/(protected)/dashboard/page.tsx`, `apps/web/src/app/exam/[documentId]/page.tsx`, `apps/web/src/app/exam-entry/page.tsx`.
- Triggers: Browser navigation.
- Responsibilities: Render portal and exam-taking UI.

## Architectural Constraints

- **Threading:** Node.js single-threaded event loop for both apps. The AI worker is a separate Cloud Run Job process with a soft 29-minute deadline (`DRAIN_DEADLINE_MS` in `apps/backend/src/scripts/worker-drain.ts`).
- **Global state:** Module-level singletons. `apps/backend/src/services/ai-job-queue.ts` holds the pg-boss client (`initAIJobQueueClient`, `getActiveBoss`). `apps/backend/src/lib/better-auth/index.ts` builds its instance lazily to avoid a second pool. `apps/backend/src/services/memory-intensive-import-admission.ts` holds a per-process permit counter shared by DOCX and OMR.
- **Circular imports:** No cycles are documented. Keep `apps/backend/src/index.ts` as the only file that wires services and routes together.
- **Single database:** Strapi, Better Auth, and pg-boss share one Postgres. Connection pools are deliberately small. `apps/backend/config/database.ts` sets server-side `statement_timeout` and `idle_in_transaction_session_timeout` on every pooled connection.
- **Schema changes are two-step:** Explicit migrations in `apps/backend/database/migrations/` must run before auto schema-sync (`docs/design/strapi-schema-migrations.md`).
- **Strapi custom routes:** Strapi forces `type: 'content-api'` on routers under `apps/backend/src/api/*/routes/`. Admin-only custom routes must be registered in `apps/backend/src/index.ts` with `strapi.server.routes({ type: 'admin' })`.
- **Strapi token visibility:** A populated relation the API token cannot read is silently stripped. `apps/web/src/app/api/strapi/classes/route.ts` pins populate shapes with tests for this reason.
- **Student identity:** `lmsuser.username` is the canonical student number (`docs/design/student-number.md`).

## Anti-Patterns

### Relying on the web middleware for authorisation

**What happens:** Role or active-state checks added to `apps/web/src/middleware.ts`.
**Why it's wrong:** The middleware only checks cookie presence and deliberately has no DB or secret access. Role and active checks there would be bypassed by any direct API call.
**Do this instead:** Add the check to the BFF route with `withRole` or `withFreshPermissions` from `apps/web/src/lib/auth-wrapper.ts`, and keep the page gate in `apps/web/src/app/(protected)/layout.tsx` as UX only.

### Calling Strapi from the browser

**What happens:** Client components calling `STRAPI_API_URL` or passing `STRAPI_API_TOKEN` to the client.
**Why it's wrong:** Exposes the static API token and skips session, role, and impersonation checks.
**Do this instead:** Add a route under `apps/web/src/app/api/strapi/<resource>/route.ts` and a client function in `apps/web/src/lib/api/<resource>.ts`.

### Putting admin-only routes under `src/api/*/routes`

**What happens:** Adding `type: 'admin'` in a router file under `apps/backend/src/api/*/routes/`.
**Why it's wrong:** Strapi silently downgrades it to `content-api`, so it mounts under `/api` and rejects admin JWTs.
**Do this instead:** Register it in `apps/backend/src/index.ts` with `strapi.server.routes({ type: 'admin', ... })` and apply `adminOrEditorPolicy` inside the handler.

### Trusting client authority fields in authoring

**What happens:** Accepting `subjectLevel`, KP IDs, or answer correctness from the request body unchanged.
**Why it's wrong:** The client can forge ownership or scope.
**Do this instead:** Resolve these server-side, as `apps/backend/src/api/online-test-authoring/controllers/online-test-authoring.ts` does for `subjectLevel` (module → class → subjectLevel), `assertKpScope`, and `validateQuestionContent`.

### Adding a worker-side dependency to the Service role (or the reverse)

**What happens:** Importing Better Auth or the admin panel into the worker path, or running queue handlers in the Service.
**Why it's wrong:** The worker has no Better Auth pool by design. Mixed roles break boot checks and blow the Cloud Run memory and connection budget.
**Do this instead:** Keep worker code in `apps/backend/src/scripts/worker-drain-core.ts` and gate Service-only setup behind the role check in `apps/backend/src/lib/private-media/config.ts`.

## Error Handling

**Strategy:** Fail closed at boundaries, typed errors inside services.

**Patterns:**

- BFF: 401 for unauthenticated, 503 with `Retry-After` for transient session failures, 403 for impersonation mutations, 404 for missing users, 500 for permission-fetch failures. Errors normalised by `ApiError` in `apps/web/src/lib/api/client.ts`.
- Backend: Guard functions return a denial sentinel or call `ctx.forbidden(...)`. Strapi `ValidationError` and `ApplicationError` for domain failures. Transactions roll back on throw.
- Import and OMR pipelines return structured results with diagnostics rather than throwing for content problems.

## Cross-Cutting Concerns

**Logging:** `apps/web/src/lib/logger.ts` and `apps/backend/config/logger.ts` on top of `@repo/observability` (`packages/observability/src/`). Auth header propagation in `auth-headers.ts` and `bff-root-propagator.ts`.
**Validation:** Zod (`apps/web`, backend `zod`), Yup via Strapi schemas, and Document Service middleware for cross-field invariants.
**Authentication:** Better Auth (backend `apps/backend/src/lib/better-auth/`, web `apps/web/src/lib/better-auth/`). Legacy Strapi `users-permissions` is extended in `apps/backend/src/extensions/users-permissions/`.
**Edge proof:** Optional header-based gate for backoffice requests (`apps/backend/src/lib/backoffice-edge-proof/`, `apps/web/src/lib/edge-proof-gate.ts`, mode from `EDGE_PROOF_MODE`).
**Infrastructure as code:** Terraform in `terraform/stacks/{ai-marking,cold-start-scheduler,observability}/` and `terraform/ci/`.

---

_Architecture analysis: 2026-11-26_
