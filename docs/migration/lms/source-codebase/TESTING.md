---
last_mapped_commit: 9fb528b72f969161ff0c7fd6715e1e594358ad0a
last_mapped_at: 2026-10-20
---

<!-- refreshed: 2026-10-20 -->

# Testing Patterns

**Analysis Date:** 2026-10-20

## Test Framework

**Runner:**

- Vitest, used in every TypeScript workspace. Versions come from each `package.json` devDependencies.
- Web: `apps/web/vitest.config.ts` (environment `happy-dom`, `globals: true`, setup file `apps/web/src/test/setup.ts`).
- Backend unit: `apps/backend/vitest.config.ts` (environment `node`, `globals: false`, setup file `apps/backend/src/test/setup.ts`).
- Backend integration: `apps/backend/vitest.integration.config.ts` (environment `node`, `pool: 'forks'`, `fileParallelism: false`, `teardownTimeout: 10_000`, `server.deps.fallbackCJS: true`).
- Shared packages: `packages/math-markdown/vitest.config.ts`, `packages/observability/vitest.config.ts`, `packages/media-storage/vitest.config.ts`.
- Node built-in test runner for the Cloudflare Worker proxy: `scripts/edbright-proxy.test.mjs`, run with `node --test`.
- Bash tests for deliver-with-herdr helpers: `.claude/skills/deliver-with-herdr/tests/*.test.sh`, aggregated by `.claude/skills/deliver-with-herdr/tests/run.sh`.

**Assertion Library:**

- Vitest `expect`, plus `@testing-library/jest-dom` matchers (loaded globally by `apps/web/src/test/setup.ts`).
- React rendering: `@testing-library/react` (v16) with `@testing-library/user-event` (v14) for interactions.

**Run Commands:**

```bash
yarn test                              # Web and backend unit suites (each workspace runs `vitest run`)
yarn workspace web test:watch          # Web watch mode (vitest)
yarn workspace backend test:watch      # Backend watch mode (vitest)
yarn workspace web test:coverage       # Web coverage (v8, text + lcov)
yarn workspace backend test:coverage   # Backend coverage (v8, text + lcov)
yarn workspace backend test:integration  # Backend integration suite (needs real Postgres or SQLite app boot)
npx vitest run path/to/file.test.ts    # Run a single file from the workspace directory
```

Run tests from the owning workspace (`apps/web` or `apps/backend`) so the correct config and aliases load. `yarn test` at the root runs through Turbo.

## Test File Organization

**Location:**

- Unit tests are co-located with the source file they cover:
  - `apps/web/src/lib/rate-limit.ts` with `apps/web/src/lib/rate-limit.test.ts`
  - `apps/web/src/components/ImpersonationBanner.tsx` with `apps/web/src/components/ImpersonationBanner.test.tsx`
  - `apps/web/src/app/api/strapi/question-sets/route.ts` with `apps/web/src/app/api/strapi/question-sets/route.test.ts`
  - `apps/web/src/middleware.ts` with `apps/web/src/middleware.test.ts`
  - `apps/backend/src/services/ai-job-queue.ts` with `apps/backend/src/services/ai-job-queue.test.ts`
  - `apps/backend/src/api/onlinetestsubmission/controllers/event-capture.ts` with `event-capture.test.ts` in the same folder
- Backend integration tests are separate, under `apps/backend/tests/integration/`. The directory holds about 45 `*.integration.test.ts` files (CI `backend-integration-test.yml` states "all 17 files" in its scope comment, which is stale; treat the directory listing as authoritative).
- Shared backend test helper: `apps/backend/src/test/pool-abort-guard.ts` (with its own `pool-abort-guard.test.ts`).
- Shared web test setup: `apps/web/src/test/setup.ts`.

**Naming:**

- Unit: `<source-name>.test.ts` or `<source-name>.test.tsx`. The vitest `include` globs are `src/**/*.test.ts` and `src/**/*.test.tsx` (web), and `src/**/*.test.{ts,tsx}` plus `config/**/*.test.{ts,tsx}` (backend).
- Integration: `<topic>.integration.test.ts` under `apps/backend/tests/integration/`.
- Strapi lifecycle tests are placed next to the lifecycle file: `apps/backend/src/api/onlinetestquestion/content-types/onlinetestquestion/lifecycles.test.ts`.

**Structure:**

```
apps/web/src/lib/<domain>/
  bff.ts              # server data access
  bff.test.ts
  access.ts
  access.test.ts
apps/backend/tests/integration/
  <topic>.integration.test.ts
```

## Test Structure

**Suite organization:**
Web pure-logic tests use a top-level `describe` per exported function, with `it` cases stated as behaviour (from `apps/web/src/lib/rate-limit.test.ts`):

```typescript
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { __resetRateLimitStore, checkRateLimit } from './rate-limit';

const OPTS = { limit: 5, windowMs: 60_000 };

beforeEach(() => {
  __resetRateLimitStore();
});

afterEach(() => {
  vi.useRealTimers();
  __resetRateLimitStore();
});

describe('checkRateLimit', () => {
  it('allows up to the limit then blocks the next request', () => {
    for (let i = 0; i < OPTS.limit; i++) {
      expect(checkRateLimit('ip-a', OPTS).allowed).toBe(true);
    }
    const blocked = checkRateLimit('ip-a', OPTS);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);
  });
});
```

Test files open with a `/** ... */` header that names the unit under test and states the mocking strategy (see `apps/web/src/middleware.test.ts`, `apps/web/src/lib/utils.test.ts`).

**Patterns:**

- Setup: `beforeEach` resets module-level state through an exported `__reset...` helper, or `mockReset()` on shared `vi.fn()` mocks.
- Teardown: `afterEach` restores timers with `vi.useRealTimers()`. Backend integration tests use `afterAll` to destroy Strapi and pg-boss and to restore environment variables (see `withPoolAbortGuard` usage in `apps/backend/tests/integration/lmsuser-campus-guard.integration.test.ts`).
- Assertion: use `expect(...).toBe`, `toEqual`, `toBeGreaterThan`, and `expect(promise).resolves` / `rejects` for async. For HTTP responses, check `res.status` and then `await res.json()` (see `apps/web/src/middleware.test.ts`).
- Describe blocks group by layer or branch, e.g. `describe('middleware — /api/* branch', ...)`.

## Mocking

**Framework:** Vitest `vi` (`vi.mock`, `vi.fn`, `vi.hoisted`, `vi.mocked`, `vi.useFakeTimers`, `vi.setSystemTime`, `vi.advanceTimersByTime`).

**Patterns:**

Module mock with a factory, then a typed handle through `vi.mocked` (from `apps/web/src/middleware.test.ts`):

```typescript
vi.mock('better-auth/cookies', () => ({ getSessionCookie: vi.fn() }));

const mockedGetSessionCookie = vi.mocked(getSessionCookie);

function loggedIn(): void {
  mockedGetSessionCookie.mockReturnValue('better-auth.session_token=abc');
}
```

Partial mock that keeps the real module and overrides one export (from `apps/web/src/app/api/strapi/question-sets/route.test.ts`):

```typescript
vi.mock('@/lib/user-permissions', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/user-permissions')>();
  return { ...actual, fetchUserPermissions: vi.fn() };
});
```

Hoisted mocks shared with the `vi.mock` factory (from `apps/web/src/components/ImpersonationBanner.test.tsx` and `apps/backend/src/services/ai-job-queue.test.ts`):

```typescript
const { mockUseSession, mockSignOut } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockSignOut: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/better-auth/client', () => ({
  authClient: { useSession: mockUseSession, signOut: mockSignOut },
}));
```

Constructor mock for an external SDK (from `apps/backend/src/services/ai-job-queue.test.ts`):

```typescript
const pgBossMock = vi.hoisted(() => {
  const start = vi.fn().mockResolvedValue(undefined);
  const ctor = vi.fn(function PgBossMock(_opts?: Record<string, unknown>) {
    return { start, createQueue, work, on };
  });
  return { start, createQueue, work, on, ctor };
});
vi.mock('pg-boss', () => ({ PgBoss: pgBossMock.ctor }));
```

Dependency injection instead of module mocks where the code exposes a seam. Examples: `__setBossForTest` in `apps/backend/src/services/ai-job-queue.ts`, and the injected `strapi` fakes built by `makeStrapi(...)` in `ai-job-queue.test.ts`.

**Strapi test doubles:** Unit tests build a minimal `Core.Strapi`-shaped object with `vi.fn()` for `documents`, `db.query`, and `log`, typed `as unknown as Core.Strapi` or `Core.Strapi` (see `makeStrapi` in `apps/backend/src/services/ai-job-queue.test.ts`). Integration tests use a real Strapi instance instead.

**Environment:** Web config stubs `STRAPI_API_URL` and `STRAPI_API_TOKEN` through `test.env` in `apps/web/vitest.config.ts`, so BFF module-level constants populate on import. Do not depend on real `.env` values in unit tests.

**Workspace aliases:** Both app configs alias `@repo/observability` and `@repo/media-storage` to their TypeScript sources (`packages/*/src/index.ts`). This keeps unit tests independent of the gitignored `dist/` build output. Do not point tests at `dist/`.

**What to Mock:**

- Network and SDK boundaries: `better-auth/cookies`, `better-auth/client`, `pg-boss`, OpenAI and Auth0 clients, Axios where a route calls out.
- Session and permission resolution in route tests: `@/lib/better-auth-session` (`getBetterAuthSession`) and `@/lib/user-permissions` (`fetchUserPermissions`).
- Time: use fake timers (`vi.useFakeTimers()` plus `vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))`) for anything that reads the clock, e.g. `formatRelativeTime` in `apps/web/src/lib/utils.test.ts` and the rate-limit window in `apps/web/src/lib/rate-limit.test.ts`.
- Strapi persistence in unit tests (use `vi.fn` document/query stubs).

**What NOT to Mock:**

- Pure helpers under test (`cn`, `sortHomeworkByDate`, `checkRateLimit`). Test them directly.
- The database in integration tests. `apps/backend/tests/integration/` boots a real Strapi app and writes through `strapi.documents(...)`; a mocked DB defeats the point of the campus-guard and migration tests.
- The auth wrappers under test. Route tests mock the session lookup, not `withAuth` itself, so the 401/403/read-only gates are exercised.

## Fixtures and Factories

**Test data:**

- Inline literals are the norm. Build the minimal object each test needs; there is no shared factory library in the web app.
- Helpers local to a test file build request and session data, e.g. `request(path, method)` in `apps/web/src/middleware.test.ts` (wraps `new NextRequest(...)`), `makeRequest()` in `apps/web/src/app/api/strapi/question-sets/route.test.ts`, and `setSession(...)` / `setProfile(...)` in `apps/web/src/components/ImpersonationBanner.test.tsx`.
- Backend fixtures include docx test assets under `apps/backend/src/services/docx-test-import/` and `apps/backend/src/services/knowledge-point-code.vectors.ts` (shared vectors for code-generation tests).
- Test-only doubles for Strapi live in each test file rather than a common module.

**Location:**

- Per-file helpers at the top of the test file.
- Shared setup only in `apps/web/src/test/setup.ts`, `apps/backend/src/test/setup.ts` (currently empty, "most stubs are per-test"), and `apps/backend/src/test/pool-abort-guard.ts`.

## Coverage

**Requirements:** None enforced. Coverage scripts exist (`test:coverage`) and use the v8 provider with `text` and `lcov` reporters, but no `thresholds` are configured in `apps/web/vitest.config.ts` or `apps/backend/vitest.config.ts`.

**View coverage:**

```bash
yarn workspace web test:coverage
yarn workspace backend test:coverage
```

## Test Types

**Unit tests (web):**

- Scope: pure helpers in `apps/web/src/lib/`, React components in `apps/web/src/components/`, BFF route handlers in `apps/web/src/app/api/`, and the Edge middleware.
- Approach: happy-dom environment, Testing Library for components, `NextRequest` for route handlers. Route tests assert status codes and JSON bodies.
- Approximate size (grep count of `it(` calls, not test cases after expansion): about 2,180 in `apps/web/src`, about 3,800 in `apps/backend/src`, about 325 in `apps/backend/tests`.

**Unit tests (backend):**

- Scope: services in `apps/backend/src/services/`, lifecycle hooks, controllers that have custom logic, and config (`apps/backend/config/*.test.ts`).
- Approach: node environment, mocked Strapi and external SDKs. Run without a database; CI workflow `.github/workflows/backend-test.yml` runs `yarn test`.

**Integration tests (backend):**

- Scope: schema migrations (e.g. `lmsuser-username-auth0-unique-preflight.integration.test.ts`, `eventlog-schema-migration.integration.test.ts`), real Strapi document-service writes (`lmsuser-campus-guard.integration.test.ts`), pg-boss job behaviour, and the boot schema guard (`boot-schema-guard.integration.test.ts`).
- Approach: boots a hermetic Strapi app. Some tests use SQLite via `DATABASE_CLIENT: 'sqlite'` in their `ENV_OVERRIDES`; the production path uses Postgres because `pg-boss` requires it (see `.claude/dev.md`).
- Gating: tests skip when no `DATABASE_URL` / `DATABASE_HOST` is set. Run via `yarn test:integration` (`apps/backend/vitest.integration.config.ts`). CI runs it in `.github/workflows/backend-integration-test.yml`.
- Use `fileParallelism: false`. Tests share the process-level env and the Strapi singleton. Snapshot and restore `process.env` in `beforeAll` / `afterAll`.

**Shared-package tests:**

- `packages/online-test-grading/src/*.test.ts` (grading logic), `packages/media-storage/src/*.test.ts` (storage and digest), `packages/observability/src/*.test.ts` (trace propagation and config), `packages/math-markdown/src/*.test.ts` (rendering).

**Infra and script tests:**

- `scripts/edbright-proxy.test.mjs` runs with `node --test` (`.github/workflows/cf-worker-proxy-test.yml`).
- `scripts/deploy/render-cloudrun-config.test.sh` and `scripts/verify-standalone-stamp-process.mjs` cover deploy scripts.

**E2E tests:**

- Not run in the unit pipeline. Browser QA is driven through the `/qa-only` skill and the `docs/qa/*.md` system test plan (see `.claude/qa.md`).

## CI Test Jobs

| Job                 | Workflow file                                    | Command                                                    |
| ------------------- | ------------------------------------------------ | ---------------------------------------------------------- |
| Frontend unit       | `.github/workflows/frontend-test.yml`            | `yarn test` in `apps/web` (no build step)                  |
| Backend unit        | `.github/workflows/backend-test.yml`             | `yarn test` in `apps/backend`                              |
| Backend integration | `.github/workflows/backend-integration-test.yml` | `yarn test:integration`                                    |
| Worker proxy        | `.github/workflows/cf-worker-proxy-test.yml`     | `node --test scripts/edbright-proxy.test.mjs`              |
| Format              | `.github/workflows/format-check.yml`             | `prettier --check` plus the deliver-with-herdr shell tests |

Unit suites must not require build output or live credentials. Add an alias in the vitest config, as described above, rather than adding a build prerequisite to CI.

## Common Patterns

**Async testing:**

```typescript
it('rejects a protected API path with 401 when no session cookie', async () => {
  loggedOut();
  const res = await middleware(request('/api/strapi/classes'));
  expect(res.status).toBe(401);
  await expect(res.json()).resolves.toEqual({ error: 'Not Authenticated' });
});
```

**Error testing:**
Use `rejects.toThrow(...)` with the message or `rejects.toBeInstanceOf(...)` for typed errors such as `AiGenerationSkippedError` (`apps/backend/src/services/ai-job-queue.ts`). For `ApiError` (`apps/web/src/lib/api/client.ts`), assert `status` and `code` on the caught error. For route handlers, assert the status and JSON `error` field (see `apps/web/src/middleware.test.ts`).

**Time-dependent testing:**

```typescript
vi.useFakeTimers();
vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
vi.advanceTimersByTime(OPTS.windowMs + 1);
```

**Component testing:**

```typescript
render(<ImpersonationBanner />);
fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
await waitFor(() => expect(mockSignOut).toHaveBeenCalled());
```

Query by role and accessible name first. Use `waitFor` for asynchronous state. Use `userEvent` (v14, `await user.click(...)`) when the interaction needs realistic event sequencing.

**Regression-guard tests:**
Several tests exist to stop a specific wiring from silently regressing. `apps/backend/src/index.test.ts` asserts the `.docx` import route is bound to the real enrichment pipeline by driving the real `register()` and a real `.docx` fixture, rather than inspecting source. Follow that style for wiring bugs: assert behaviour through the real entry point.

## Adding New Tests: Checklist

- Place a unit test next to the source as `<name>.test.ts(x)`. Place a DB-backed test under `apps/backend/tests/integration/`.
- Import from `vitest` explicitly (`globals` is false in the backend). Web tests may rely on globals, but match the explicit-import style of neighbouring files.
- Reset shared module state in `beforeEach` through the exported `__reset...` helper or `mockReset()`.
- For time-dependent logic, pin the clock with fake timers and restore them in `afterEach`.
- For new behaviour that users see, add or update the matching case in `docs/qa/*.md` (see `.claude/qa.md`).

---

_Testing analysis: 2026-10-20_
