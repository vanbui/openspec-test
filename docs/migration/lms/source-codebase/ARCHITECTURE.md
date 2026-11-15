---
last_mapped_commit: 9fb528b72f969161ff0c7fd6715e1e594358ad0a
last_mapped_at: 2026-10-20
---

<!-- refreshed: 2026-10-20 -->

# Architecture

**Analysis Date:** 2026-10-20

## System Overview

```text
┌─────────────────────────────────────────────────────────────────────┐
│        Browser (students, tutors, staff)                             │
└───────────────┬─────────────────────────────────────┬───────────────┘
                │ HTTPS                               │ HTTPS (admin)
                ▼                                     ▼
┌───────────────────────────────────┐   ┌─────────────────────────────┐
│ Edge proxy (Cloudflare Worker)    │   │ Strapi admin panel          │
│ `scripts/edbright-proxy.js`       │   │ `apps/backend` (/admin)     │
└───────────────┬───────────────────┘   └──────────────┬──────────────┘
                │ proxy                                │
                ▼                                      │
┌───────────────────────────────────┐                  │
│ Next.js BFF + UI                  │                  │
│ `apps/web/src/app`                │                  │
│  pages · `api/**/route.ts`        │                  │
│  auth wrappers `src/lib/`         │                  │
└───────────────┬───────────────────┘                  │
                │ REST + STRAPI_API_TOKEN              │
                │ + x-actor-* headers                  │
                ▼                                      ▼
┌─────────────────────────────────────────────────────────────────────┐
│ Strapi 5 API + Better Auth  `apps/backend/src`                       │
│  `api/<type>/{content-types,routes,controllers,services}`           │
│  `documents/` middlewares · `lib/` feature modules · `services/`    │
└───────┬──────────────────────┬──────────────────────┬───────────────┘
        │ SQL                  │ enqueue              │ upload/email
        ▼                      ▼                      ▼
┌──────────────────┐  ┌────────────────────┐  ┌────────────────────────┐
│ PostgreSQL       │  │ pg-boss queue      │  │ Vimeo · Resend · GCS   │
│ content + auth + │◄─│ (AI-marking jobs)  │  │ (`services/vimeo-*`,   │
│ queue tables     │  └─────────▲──────────┘  │  `services/email`)     │
└──────────────────┘            │ drain      └────────────────────────┘
                     ┌──────────┴─────────────────────────┐
                     │ AI-marking Cloud Run Job           │
                     │ `apps/backend/src/scripts/worker-drain.ts` │
                     │ → OpenAI (`services/openai.ts`)    │
                     └────────────────────────────────────┘
```

Shared TypeScript packages under `packages/*` (`@repo/observability`, `@repo/media-storage`, `@repo/online-test-grading`, `@repo/math-markdown`, `@repo/ui`) are consumed by both apps.

## Pattern Overview

**Overall:** Layered backend-for-frontend (BFF) in front of a headless content API (Strapi 5), with a durable background worker for AI marking.

**Key Characteristics:**

- Browsers never call Strapi directly. Every data call goes through a Next.js route handler in `apps/web/src/app/api/**/route.ts` that authenticates the session and calls Strapi with a single shared `STRAPI_API_TOKEN`.
- Authorization is enforced in two places: the BFF wrappers (role, active flag, impersonation read-only guard) and Strapi controllers/policies/document middlewares. Edge middleware only checks that a session cookie is present.
- Actor attribution is passed as trusted headers (`x-actor-lmsuser-id`, `x-actor-role`) built from the BFF's own session, because Strapi sees only the shared token.
- Each Strapi content type is a self-contained module under `apps/backend/src/api/<name>/` using Strapi's `factories.createCore*` pattern, with custom behaviour layered on top.
- Long-running AI marking is moved off the request path onto a `pg-boss` queue drained by a scale-to-zero Cloud Run Job.
- The web app is a Next.js App Router application with route groups for public, auth and protected pages.

## Layers

**Edge proxy (Cloudflare Worker):**

- Purpose: Hostname routing, KV-backed rate limiting on abuse-prone paths.
- Location: `scripts/edbright-proxy.js`, `scripts/wrangler.toml`
- Contains: Routing and rate-limit rules.
- Depends on: Cloud Run origins for frontend and backoffice.
- Used by: All browser traffic.

**Edge middleware (Next.js):**

- Purpose: Optimistic gating. Presence of the Better Auth session cookie means "logged in". Unauthenticated `/api/*` requests get `401`, except for listed public routes and `OPTIONS`.
- Location: `apps/web/src/middleware.ts`, route lists in `apps/web/src/lib/constants/routers.ts`
- Contains: `getSessionCookie` checks, redirect logic for pages.
- Depends on: `better-auth/cookies`, `apps/web/src/lib/constants/paths.ts`.
- Used by: Every request to `apps/web`. It deliberately performs no role or active checks.

**BFF route handlers and auth wrappers:**

- Purpose: Authenticate, authorise, shape queries, call Strapi, shape responses.
- Location: `apps/web/src/app/api/**/route.ts` (38 route handlers), wrappers in `apps/web/src/lib/auth-wrapper.ts`, session resolution in `apps/web/src/lib/better-auth-session.ts`, permissions in `apps/web/src/lib/user-permissions.ts`.
- Contains: Route handlers using `withAuth`, `withRole`, `withFreshPermissions`, `withAssignedOnlineTestAccess`, `withImpersonationResetAuth`.
- Depends on: Strapi REST API, `apps/web/src/lib/actor-headers.ts`, `apps/web/src/lib/time-window.ts`.
- Used by: Browser client code in `apps/web/src/lib/api/` and components.

**Web UI (App Router pages and components):**

- Purpose: Render student, tutor and staff screens.
- Location: `apps/web/src/app/` (31 `page.tsx` files), `apps/web/src/components/`, `apps/web/src/hooks/`
- Contains: Server and client components, data hooks.
- Depends on: BFF endpoints through the typed client in `apps/web/src/lib/api/` (Axios, `client.ts`).
- Used by: Browsers.

**Strapi API modules:**

- Purpose: Content types, REST routes, controllers, services for each domain entity.
- Location: `apps/backend/src/api/<content-type>/` (86 content-type-related directories across 31 API modules, for example `apps/backend/src/api/class/`).
- Contains: `content-types/<name>/schema.json`, `routes/<name>.ts`, `controllers/<name>.ts`, `services/<name>.ts`.
- Depends on: Strapi Document Service, `apps/backend/src/services/`, `apps/backend/src/lib/`.
- Used by: BFF route handlers, admin panel, the AI worker.

**Document middlewares:**

- Purpose: Invariants applied to every document write, regardless of caller.
- Location: `apps/backend/src/documents/` (`required-relation-middleware.ts`, `onlinetestquestion-content-middleware.ts`, `effective-relation.ts`, `single-row-target.ts`).
- Contains: Required-relation enforcement, online-test question content shape checks.
- Depends on: Strapi document service middleware hooks, registered in `apps/backend/src/index.ts`.
- Used by: All content writes.

**Backend feature libraries:**

- Purpose: Cross-cutting features that are not a single content type.
- Location: `apps/backend/src/lib/` (`better-auth/`, `private-media/`, `admin-branding/`, `admin-media/`, `apply-window/`, `online-test/`, `online-test-authoring-admin/`, `test-assignment-admin/`).
- Contains: Route registrations (`register-route.ts`), Koa bridges, config guards.
- Depends on: Strapi server, `services/`.
- Used by: `apps/backend/src/index.ts` `register`/`bootstrap`.

**Backend services:**

- Purpose: Integrations and reusable logic.
- Location: `apps/backend/src/services/` (for example `ai-job-queue.ts`, `cloud-run-job-trigger.ts`, `openai.ts`, `vimeo-upload.ts`, `telegram.ts`, `email/`, `event-log/`, `docx-test-import/`, `offline-exam-omr/`).
- Contains: Queue client, external API clients, parsers.
- Depends on: Third-party SDKs, PostgreSQL via Strapi.
- Used by: Controllers, subscribers, the worker entrypoint.

**Subscribers (lifecycle hooks):**

- Purpose: React to content-type lifecycle events.
- Location: `apps/backend/src/subscribers/` (`classrecording.ts`, `homeworkvideo.ts`, `lmsuser.ts`, with Vimeo and alert helpers).
- Contains: Registration functions called from `apps/backend/src/index.ts`.
- Used by: Strapi lifecycle events.

**Worker (scripts):**

- Purpose: Drain the AI-marking queue in a Cloud Run Job, plus maintenance and seed tooling.
- Location: `apps/backend/src/scripts/` (`worker-drain.ts` entrypoint, `worker-drain-core.ts`, `seed-*`, `verify-*`, `backfill-ba-users*`).
- Contains: Headless Strapi boot plus queue drain loop with a 29-minute soft deadline.
- Depends on: `services/ai-job-queue.ts`, `services/openai.ts`.
- Used by: Cloud Run Job and CLI operators.

**Shared packages:**

- Purpose: Reuse across apps.
- Location: `packages/observability`, `packages/media-storage`, `packages/online-test-grading`, `packages/math-markdown`, `packages/ui`, `packages/eslint-config`, `packages/typescript-config`.
- Depends on: Nothing app-specific.
- Used by: `apps/web`, `apps/backend`.

## Data Flow

### Primary Request Path (authenticated read, e.g. student class list)

1. Browser request reaches the edge proxy (`scripts/edbright-proxy.js`), which forwards it to the Cloud Run origin.
2. `apps/web/src/middleware.ts` checks the session cookie and returns `401` for `/api/*` without one.
3. The route handler `apps/web/src/app/api/strapi/classes/route.ts` is wrapped by `withAuth` (`apps/web/src/lib/auth-wrapper.ts`). It resolves the session through Better Auth `get-session` in `apps/web/src/lib/better-auth-session.ts` and fails closed on error.
4. The handler fetches role and active state through `fetchUserPermissions` (`apps/web/src/lib/user-permissions.ts`) and selects a student or tutor populate shape.
5. The handler calls Strapi `GET /api/classes` with `Authorization: Bearer ${STRAPI_API_TOKEN}`, paginating in 100-row pages and applying time-window filters from `apps/web/src/lib/time-window.ts`.
6. Strapi routes to `apps/backend/src/api/class/routes/class.ts`, then the core controller and service from `apps/backend/src/api/class/`, which read PostgreSQL through the Document Service.
7. The BFF returns JSON. Private media references are rewritten into signed grants by `apps/web/src/lib/private-media/serialize.ts`.

### Authenticated Mutation Path

1. A client calls a mutating BFF route, for example `POST` under `apps/web/src/app/api/strapi/writing-homework-submissions/`.
2. `withAuth` blocks `POST`, `PUT`, `PATCH`, `DELETE` for read-only impersonation sessions (`apps/web/src/lib/read-only-access.ts`).
3. The handler attaches `x-actor-lmsuser-id` and `x-actor-role` from `apps/web/src/lib/actor-headers.ts`. These are built only from the BFF session, never from request bodies.
4. The Strapi controller reads the headers to attribute the action in the event log (`apps/backend/src/services/event-log/`).

### AI Marking (asynchronous)

1. A tutor triggers marking through the BFF route `.../writing-homework-submissions/[submissionId]/generate-ai`, which calls Strapi's `generate-ai` endpoint.
2. The controller in `apps/backend/src/api/writinghomeworksubmission/` checks the submission state and enqueues a job via `apps/backend/src/services/ai-job-queue.ts`. The API service runs with `STRAPI_AI_QUEUE_MODE=enqueue-only`.
3. `apps/backend/src/services/cloud-run-job-trigger.ts` starts the Cloud Run Job.
4. `apps/backend/src/scripts/worker-drain.ts` boots Strapi headlessly, drains the queue (29-minute soft deadline), calls OpenAI through `apps/backend/src/services/openai.ts`, writes results, and exits. A nightly Cloud Scheduler run drains and re-enqueues recoverable work.

See `docs/design/ai-marking-queue.md` for the full design.

### Authentication Flow

1. Login uses Better Auth mounted on Strapi at `/api/auth` by `apps/backend/src/lib/better-auth/koa-bridge.ts` and `apps/backend/src/lib/better-auth/index.ts`.
2. The web app proxies the auth catch-all at `apps/web/src/app/api/auth/[...all]/route.ts`.
3. Admin-only routes for impersonation, password set and email, and exam magic links are registered in `apps/backend/src/index.ts` (`lib/better-auth/admin-*.ts`).

**State Management:**

- Server state lives in PostgreSQL. The BFF is stateless apart from the signed session cookie (`apps/web/src/lib/session.ts`) and an in-process rate limiter (`apps/web/src/lib/rate-limit.ts`).
- Client state uses React hooks and query helpers (`apps/web/src/lib/query/`, `apps/web/src/hooks/`).

## Key Abstractions

**Auth wrappers:**

- Purpose: Turn a plain handler into an authenticated, authorised one.
- Examples: `apps/web/src/lib/auth-wrapper.ts`
- Pattern: Higher-order functions, `export const GET = withAuth(async (request, session) => {...})`.

**Strapi module triplet:**

- Purpose: Each content type exposes core router, controller and service through Strapi factories.
- Examples: `apps/backend/src/api/class/routes/class.ts`, `apps/backend/src/api/class/controllers/class.ts`, `apps/backend/src/api/class/services/class.ts`
- Pattern: `factories.createCoreRouter('api::class.class')`, with overrides added per module (for example `apps/backend/src/api/online-test-authoring/controllers/online-test-authoring.ts`).

**Time-window visibility:**

- Purpose: Decide when classes, modules, homework and announcements are visible.
- Examples: `apps/web/src/lib/time-window.ts`, `apps/web/src/lib/time-window-order.ts`, `docs/design/time-window-model.md`
- Pattern: Filters applied on list queries, with populate read-back rules.

**Private media:**

- Purpose: Serve uploads through short-lived signed grants.
- Examples: `apps/backend/src/lib/private-media/config.ts`, `apps/web/src/lib/private-media/`, `packages/media-storage/src/`
- Pattern: Backend stores canonical media, BFF issues grants and proxies at `apps/web/src/app/api/image-grant/` and `apps/web/src/app/api/image-proxy/`.

**Online test grading:**

- Purpose: Score online tests and selections.
- Examples: `packages/online-test-grading/src/grading.ts`, `packages/online-test-grading/src/selection.ts`
- Pattern: Pure functions consumed by both apps.

## Entry Points

**Strapi bootstrap:**

- Location: `apps/backend/src/index.ts`
- Triggers: `strapi start` or `develop` (`apps/backend/package.json`).
- Responsibilities: `register` (service registration, Better Auth env validation, admin routes), `bootstrap` (`ensure-indexes`, boot schema guard, subscribers, queue startup).

**Strapi config:**

- Location: `apps/backend/config/server.ts`, `apps/backend/config/database.ts`, `apps/backend/config/middlewares.ts`, `apps/backend/config/plugins.ts`, `apps/backend/config/api.ts`, `apps/backend/config/admin.ts`, `apps/backend/config/logger.ts`.
- Triggers: Strapi loader.

**Web root layout and pages:**

- Location: `apps/web/src/app/layout.tsx`, route groups `apps/web/src/app/(public)/`, `(auth)/`, `(protected)/`.
- Triggers: Next.js App Router.
- Responsibilities: Global layout and providers. `(protected)/layout.tsx` gates pages.

**Edge middleware:**

- Location: `apps/web/src/middleware.ts`
- Triggers: Every request matching the middleware matcher.

**AI-marking worker:**

- Location: `apps/backend/src/scripts/worker-drain.ts`
- Triggers: Cloud Run Job execution and Cloud Scheduler.

**Instrumentation:**

- Location: `apps/web/src/instrumentation.ts`, `apps/backend/src/otel-preload.ts`, `packages/observability/src/init.ts`
- Triggers: Process start.

## Architectural Constraints

- **Threading:** Node.js single-threaded event loop for both apps. The AI worker runs as a separate process in a Cloud Run Job, not in the API process.
- **Global state:** Module-level singletons include the Axios instance in `apps/web/src/lib/api/client.ts`, the rate limiter in `apps/web/src/lib/rate-limit.ts`, and the queue client in `apps/backend/src/services/ai-job-queue.ts`. Strapi services are registered on the `services` registry in `apps/backend/src/index.ts`.
- **Circular imports:** Not detected in the surveyed modules. Keep `services/` free of imports from `api/` controllers.
- **Shared token:** All BFF-to-Strapi calls use one `STRAPI_API_TOKEN`. Strapi cannot distinguish users without actor headers, so every new mutating route must send them.
- **Edge middleware limits:** `apps/web/src/middleware.ts` must not enforce roles. Role checks belong in wrappers.
- **Boot-time guards:** Better Auth env (`apps/backend/src/lib/better-auth/boot-validation.ts`), private media role (`apps/backend/src/lib/private-media/config.ts`) and upload contract (`apps/backend/src/lib/private-media/upload-contract.ts`) are validated at startup.

## Anti-Patterns

### Calling Strapi directly from the browser

**What happens:** Client components would call the Strapi origin with the shared token.
**Why it's wrong:** The token would leak and there would be no session or role enforcement.
**Do this instead:** Add a route handler under `apps/web/src/app/api/strapi/<resource>/route.ts` wrapped by a wrapper from `apps/web/src/lib/auth-wrapper.ts`, then call it through `apps/web/src/lib/api/`.

### Role checks in edge middleware

**What happens:** Adding role or active redirects to `apps/web/src/middleware.ts`.
**Why it's wrong:** The middleware only sees a cookie and cannot validate it. Its comments state this is intentional.
**Do this instead:** Use `withRole` or `withFreshPermissions` in the route handler, and page-level guards in `apps/web/src/app/(protected)/layout.tsx`.

### Mutating Strapi without actor headers

**What happens:** A BFF mutation omits `x-actor-*` headers.
**Why it's wrong:** The event log attributes the action to the system, not the user.
**Do this instead:** Build headers with `apps/web/src/lib/actor-headers.ts` for every mutating call.

### Putting AI calls on the request path

**What happens:** A controller calls OpenAI synchronously.
**Why it's wrong:** Requests time out and the work is not durable.
**Do this instead:** Enqueue through `apps/backend/src/services/ai-job-queue.ts` and let the worker in `apps/backend/src/scripts/worker-drain.ts` process it.

## Error Handling

**Strategy:** Fail closed at the BFF. Session resolution errors are treated as unauthenticated. Strapi errors are mapped to HTTP responses by the wrappers.

**Patterns:**

- BFF handlers return `NextResponse.json({ error: ... }, { status })`. Client errors are wrapped as `ApiError` in `apps/web/src/lib/api/client.ts`.
- Strapi uses `strapi::errors` middleware (`apps/backend/config/middlewares.ts`).
- Document middlewares throw on invariant violations (`apps/backend/src/documents/required-relation-middleware.ts`).

## Cross-Cutting Concerns

**Logging:** Backend logger in `apps/backend/config/logger.ts`. Web logger in `apps/web/src/lib/logger.ts`. Traces via OpenTelemetry in `packages/observability/`.
**Validation:** Strapi schemas in `apps/backend/src/api/*/content-types/*/schema.json`, payload validation in `apps/backend/src/api/online-test-authoring/validate-payload.ts`, and request shaping in the BFF handlers.
**Authentication:** Better Auth on both sides. Session cookie in the web app, bridge on the Strapi side. See `docs/design/student-number.md` for the identity model.

---

_Architecture analysis: 2026-10-20_
