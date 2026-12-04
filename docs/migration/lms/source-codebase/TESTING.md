---
last_mapped_commit: e1ca480b57442d4df54e0baf82848292f97a35b9
last_mapped_at: 2026-11-26
---

# Testing Patterns

**Analysis Date:** 2026-11-26

## Test Framework

**Runner:**

- Vitest 4 (`vitest` in `apps/web/package.json`, `apps/backend/package.json`, and the `packages/*` workspaces).
- Config files:
  - `apps/web/vitest.config.ts`: `happy-dom` environment, `globals: true`, `setupFiles: ['./src/test/setup.ts']`, includes `src/**/*.test.ts(x)`, `@vitejs/plugin-react`, and aliases `@` to `src` plus `@repo/observability` and `@repo/media-storage` to their TypeScript sources.
  - `apps/backend/vitest.config.ts`: `node` environment, `globals: false`, `setupFiles: ['./src/test/setup.ts']`, includes `src/**/*.test.{ts,tsx}` and `config/**/*.test.{ts,tsx}`.
  - `apps/backend/vitest.integration.config.ts`: integration suite under `apps/backend/tests/integration/`, requires a real Postgres.
  - `packages/math-markdown/vitest.config.ts`, `packages/observability/vitest.config.ts`, `packages/media-storage/vitest.config.ts`: per-package configs. `packages/online-test-grading` runs `vitest run` with its default config.
- Coverage: `@vitest/coverage-v8` (v8 provider, `text` and `lcov` reporters).

**Assertion Library:**

- Vitest's built-in `expect`. `@testing-library/jest-dom` matchers are loaded in `apps/web/src/test/setup.ts` (`import '@testing-library/jest-dom';`).

**Component and user-interaction libraries:**

- `@testing-library/react` 16 and `@testing-library/user-event` 14 (web and backend admin tests). About 122 web/backend test files import `@testing-library/react`.

**Run Commands:**

```bash
cd apps/web && yarn test                 # Run all web unit tests (vitest run)
cd apps/web && yarn test:watch           # Watch mode (vitest)
cd apps/web && yarn test:coverage        # Coverage (v8)

cd apps/backend && yarn test             # Backend unit tests (src/** and config/**), no DB needed
cd apps/backend && yarn test:watch
cd apps/backend && yarn test:coverage
cd apps/backend && yarn test:integration # Needs MIGRATION_TEST_DATABASE_URL pointing at real Postgres

cd packages/<name> && yarn test          # Per-package unit tests (vitest run)
cd apps/web && yarn test:standalone-stamp-process   # node scripts/verify-standalone-stamp-process.mjs
bash scripts/deploy/render-cloudrun-config.test.sh  # Shell test for deploy config rendering
# scripts/edbright-proxy.test.mjs is a standalone script test with no package script wrapping it
```

Run all workspaces through Turborepo from the root with `yarn test` (`turbo.json`).

## CI Coverage

- `.github/workflows/frontend-test.yml`: runs `yarn install --frozen-lockfile`, `yarn build`, and `yarn test` for `apps/web` and `packages/observability`.
- `.github/workflows/backend-test.yml`: runs `yarn test` for `apps/backend` (about 970 unit tests, roughly 3 seconds) and `packages/math-markdown`. Triggered on changes under `apps/backend/**`, `packages/observability/**`, `packages/math-markdown/**`, root `package.json`, `yarn.lock`, `turbo.json`, and the workflow file.
- `.github/workflows/backend-integration-test.yml`: integration suite (`tests/integration/**`) against Postgres.
- `.github/workflows/format-check.yml`: `yarn format:check` on every PR.
- `.github/workflows/check-openapi-drift.yml`, `check-resource-model-drift.yml`: generated-artifact guards.
- Not in the PR job: backend integration tests and backend build/typecheck (`.claude/build.md`). Run the integration suite locally before touching `database/migrations/**`:

```bash
docker run -d --name pgmig -e POSTGRES_PASSWORD=pw -p 55432:5432 postgres:18-alpine
cd apps/backend && MIGRATION_TEST_DATABASE_URL=postgres://postgres:pw@127.0.0.1:55432/postgres \
  yarn test:integration
```

## Test File Organization

**Location:**

- Unit tests are colocated next to the module they test: `apps/web/src/lib/rate-limit.ts` with `apps/web/src/lib/rate-limit.test.ts`; `apps/web/src/components/ImpersonationBanner.tsx` with `ImpersonationBanner.test.tsx`; `apps/web/src/hooks/useLocalDraft.ts` with `useLocalDraft.test.ts`.
- Backend unit tests are colocated under `apps/backend/src/` (for example `apps/backend/src/scripts/worker-drain.test.ts`, `apps/backend/src/documents/effective-relation.test.ts`) and `apps/backend/config/*.test.ts`.
- Backend integration tests live separately in `apps/backend/tests/integration/` and use the `.integration.test.ts` suffix (about 45 files, for example `apps/backend/tests/integration/onlinetestassignment.integration.test.ts`).
- Web route-level tests are colocated with the route: `apps/web/src/app/api/pdf-proxy/` and `apps/web/src/app/(protected)/dashboard/page.test.tsx`.
- Component-variant tests use a suffix: `ProtectedPortalGate.test.tsx` and `ProtectedPortalGate.reconnect.test.tsx`.

**Naming:**

- `<source-file>.test.ts` or `.test.tsx`. Use the same basename as the module under test.
- Suffixes for scenarios: `.reconnect.test.tsx`, `.integration.test.ts`.
- Some backend tests are named after the behaviour they guard (`lmsuser-campus-guard.integration.test.ts`, `boot-schema-guard.integration.test.ts`).

**Structure:**

```
apps/web/src/lib/<feature>/<module>.ts
apps/web/src/lib/<feature>/<module>.test.ts      # colocated unit test
apps/web/src/test/setup.ts                         # global jest-dom setup
apps/backend/src/<area>/<module>.test.ts
apps/backend/tests/integration/<name>.integration.test.ts
```

## Test Structure

**Suite Organization:**
Use `describe` for the unit under test and `it` for behaviour (483 files use `it(`, 2 use `test(`; prefer `it`). Example from `apps/web/src/lib/rate-limit.test.ts`:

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

- Import Vitest APIs explicitly (`import { describe, expect, it, vi } from 'vitest';`). The web config sets `globals: true`, but explicit imports are the convention in the existing suites; the backend config sets `globals: false`, so explicit imports are required there.
- Put a short comment above a non-obvious assertion explaining the invariant (see the `ip-b must be unaffected` comment in `rate-limit.test.ts`).
- Long files use section banners (`// ---- Mocks ----`, `// ---- Helpers ----`) as in `apps/web/src/components/ImpersonationBanner.test.tsx`.

**Patterns:**

- Setup: `beforeEach` resets module-level state through an exported `__reset*` helper (`__resetRateLimitStore`).
- Teardown: `afterEach` restores timers (`vi.useRealTimers()`) and resets state.
- Time-dependent logic: `vi.useFakeTimers()` plus `vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))`, then `vi.advanceTimersByTime(...)`.
- Assertions: prefer exact matchers (`toBe`, `toEqual`, `toBeGreaterThan`). Use `expect(...).toThrow(...)` for error paths. Use `waitFor` from `@testing-library/react` for async UI.
- Integration tests guard boot and migrations: `apps/backend/src/index.test.ts` asserts the wiring of `register()` by calling the real function and driving a real `.docx` fixture through the handler, rather than inspecting source. Prefer behavioural assertions like this over string-matching source.

## Mocking

**Framework:** Vitest (`vi`). About 221 files call `vi.mock(`.

**Hoisted mock state:** Use `vi.hoisted` when a mock factory must reference variables, as in `apps/web/src/components/ImpersonationBanner.test.tsx`:

```typescript
const { mockUseSession, mockSignOut } = vi.hoisted(() => ({
  mockUseSession: vi.fn(),
  mockSignOut: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/lib/better-auth/client', () => ({
  authClient: { useSession: mockUseSession, signOut: mockSignOut },
}));

const mockedUseUser = vi.mocked(useUser);
```

Use `vi.mocked(fn)` to get typed access to a mocked import.

**Global fetch:** Stub with `vi.stubGlobal('fetch', ...)` or `global.fetch = vi.fn()` (about 66 web test files). Restore with `vi.unstubAllGlobals()` in `afterEach`.

**Patterns:**

- Mock at the module boundary by path alias, not by deep relative path: `vi.mock('@/lib/better-auth/use-user', ...)`.
- Mock workspace packages by package name when a test needs a fake.
- For backend code, prefer injected dependencies (for example the `deps` argument of `createDocxEnricher` in `apps/backend/src/services/docx-test-import/`) over `vi.mock`.

**What to Mock:**

- Network and third-party SDKs (Strapi HTTP calls, Auth/session hooks, Vimeo, OpenAI, Resend).
- Auth/session providers (`@/lib/better-auth/client`, `@/lib/better-auth/use-user`).
- Time (`vi.useFakeTimers`) for rate limits, deadlines, time windows.
- Browser-only modules in happy-dom tests where they are not functional under test.

**What NOT to Mock:**

- Pure functions in `apps/web/src/lib/` (for example `class-order.ts`, `time-window.ts`, `diff-utils.ts`). Test them directly.
- The logic under test in an integration test. The backend integration tests run against a real Postgres and a real Strapi boot.
- The Strapi boot path in `apps/backend/src/index.test.ts`: the test calls the real `register()` so that wiring regressions fail.

## Fixtures and Factories

**Test Data:**

- Shared fixtures are colocated with the feature. Examples:
  - `apps/web/src/lib/private-media/leak-guard/fixtures.ts` (leak-guard signing key matches the ambient env in `apps/web/vitest.config.ts`).
  - `apps/backend/src/services/docx-test-import/fixtures/build-fixtures.ts` builds real `.docx` files for pipeline tests.
  - `apps/backend/src/admin/pages/online-test-authoring/factories.ts` builds admin UI test data.
- Inline builders are used for one-off data: a `fetchError(status, name, message)` helper defined inside each test file that needs it and the `setSession({ impersonatedBy, user })` helper in `ImpersonationBanner.test.tsx`.

**Environment for tests:**

- `apps/web/vitest.config.ts` supplies ambient `env` values (`STRAPI_API_URL`, `STRAPI_API_TOKEN`, `GCS_BUCKET_NAME`, `MEDIA_PROXY_SIGNING_KEY_CURRENT`). Do not copy these into per-file env fixtures; add tests for missing-config behaviour by injecting an explicit env object into the function under test.
- Backend unit tests run with no database and no build step. Integration tests need `MIGRATION_TEST_DATABASE_URL`.

**Location:**

- Shared setup: `apps/web/src/test/setup.ts`, `apps/backend/src/test/setup.ts` (empty by design; stubs are per test), `apps/backend/src/test/pool-abort-guard.test.ts`. The web app also has `apps/web/src/test/strapi-schema-media.ts` for shared Strapi media schema helpers.
- Feature fixtures: next to the feature under `fixtures/` or `factories.ts`.

## Coverage

**Requirements:** No numeric threshold is enforced in the vitest configs. Coverage is reported with `yarn test:coverage`.

**View Coverage:**

```bash
cd apps/web && yarn test:coverage
cd apps/backend && yarn test:coverage
```

Reports are text to stdout and `lcov` under each app's `coverage/` directory.

## Test Types

**Unit Tests:**

- Pure logic in `apps/web/src/lib/**` and `packages/*/src/**`, for example `packages/online-test-grading/src/grading.test.ts`, `packages/media-storage/src/digest.test.ts`, `packages/math-markdown/src/render-math-markdown.test.ts`.
- Hooks with `renderHook` or direct state assertions (`apps/web/src/hooks/useLocalDraft.test.ts`).
- Components with `render`, `screen`, `fireEvent`, and `waitFor` (`apps/web/src/components/**/*.test.tsx`).
- Route handlers tested through their exported `GET` / `POST` functions with a mocked `fetch`.

**Integration Tests:**

- Backend only, under `apps/backend/tests/integration/`. Each file boots the relevant Strapi/pg-boss path against a real Postgres (`MIGRATION_TEST_DATABASE_URL`).
- Schema migration tests (`*-migration.integration.test.ts`) check idempotency, exact-match preconditions, and preflight failures for each migration in `apps/backend/database/migrations/`. Follow `docs/design/strapi-schema-migrations.md` when adding one: a migration needs a matching integration test.
- Worker and queue tests (`worker-drain.integration.test.ts`, `exam-link-verify-lock.integration.test.ts`, `onlinetestanswer-create-race.integration.test.ts`) exercise concurrency with real Postgres locks.

**E2E Tests:**

- Not run in CI. Browser QA is a separate manual/agent workflow: `/qa-only` and `/qa` skills, with cases in `docs/system-test-plan.md` and `docs/qa/*.md` (`.claude/qa.md`).
- `apps/web/src/lib/` tests and `docs/qa/` tables are the two places a user-facing behaviour is recorded. Any behaviour change must update the matching case in the same PR (AGENTS.md).

## Common Patterns

**Async Testing:**

```typescript
it('shows the error after the request fails', async () => {
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')));

  render(<MyComponent />);

  await waitFor(() => {
    expect(screen.getByRole('alert')).toHaveTextContent(/failed/i);
  });
});
```

**Timer-driven async (fake timers):**

```typescript
vi.useFakeTimers();
vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
// ... act
vi.advanceTimersByTime(OPTS.windowMs + 1);
expect(checkRateLimit('ip-c', OPTS).allowed).toBe(true);
vi.useRealTimers();
```

**Error Testing:**

```typescript
it('rejects an oversized source', async () => {
  await expect(stampPdf(hugeBuffer)).rejects.toBeInstanceOf(SourceTooLargeError);
});

it('maps a 404 upstream error to the not-enabled message', () => {
  expect(resolveSetPasswordError(fetchError(404, 'NotFoundError', 'Not Found'))).toBe(NOT_ENABLED_MESSAGE);
});
```

Assert on typed error subclasses (see `apps/web/src/lib/pdf-watermark/guards.ts`) rather than message text where a class exists.

## Writing New Tests: Checklist

- Colocate `<module>.test.ts(x)` beside the source. Use `.integration.test.ts` under `apps/backend/tests/integration/` only when a real DB or boot is required.
- Import Vitest APIs explicitly and use `it`, not `test`.
- Reset module-level state with the exported `__reset*` helper in `beforeEach` / `afterEach`.
- Mock at the `@/` or package boundary; inject dependencies where the code supports it.
- For a bug fix, add a regression test that fails before the fix.
- Run the package's `yarn test` plus `yarn build` for the changed app before committing (`.claude/build.md`).

---

_Testing analysis: 2026-11-26_
