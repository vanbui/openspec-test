---
last_mapped_commit: 9fb528b72f969161ff0c7fd6715e1e594358ad0a
last_mapped_at: 2026-10-20
---

<!-- refreshed: 2026-10-20 -->

# Coding Conventions

**Analysis Date:** 2026-10-20

## Naming Patterns

**Files:**

- React components: PascalCase, one component per file, e.g. `apps/web/src/components/classes/MaterialCard.tsx`, `apps/web/src/components/ImpersonationBanner.tsx`.
- Hooks: `useSomething.ts` / `.tsx`, e.g. `apps/web/src/lib/query/hooks/useSubmissionMutations.ts`, `apps/web/src/hooks/useSubmitMarking.ts`.
- General web libraries: kebab-case, e.g. `apps/web/src/lib/homework-utils.ts`, `apps/web/src/lib/auth-wrapper.ts`, `apps/web/src/lib/rate-limit.ts`.
- Next.js App Router entries use the fixed names `page.tsx`, `layout.tsx`, `route.ts`, e.g. `apps/web/src/app/api/strapi/question-sets/route.ts`. Dynamic segments use brackets: `apps/web/src/app/api/strapi/.../[documentId]/`.
- Co-located tests: `<name>.test.ts` / `<name>.test.tsx` next to the source file (e.g. `apps/web/src/lib/rate-limit.test.ts`, `apps/web/src/components/ImpersonationBanner.test.tsx`).
- Backend Strapi API folders use lowercase single-word content-type names with no separators, e.g. `apps/backend/src/api/writinghomework/`, `apps/backend/src/api/onlinetestsubmission/`. Existing outliers with hyphens exist (`apps/backend/src/api/academic-period/`, `apps/backend/src/api/subject-level/`); do not rename them.
- Backend service/helper modules: kebab-case, e.g. `apps/backend/src/services/ai-job-queue.ts`, `apps/backend/src/services/knowledge-point-code.ts`.
- UI primitives (shadcn-style): lowercase, e.g. `apps/web/src/components/ui/button.tsx`, `packages/ui/src/button.tsx`.
- Backend integration tests: `<topic>.integration.test.ts` under `apps/backend/tests/integration/`.

**Functions:**

- camelCase for helpers: `sortHomeworkByDate` in `apps/web/src/lib/homework-utils.ts`, `checkRateLimit` in `apps/web/src/lib/rate-limit.ts`.
- PascalCase for components: `Pagination` in `apps/web/src/components/shared/Pagination.tsx`.
- Hooks are prefixed `use`: `useSubmitHomework` in `apps/web/src/lib/query/hooks/useSubmissionMutations.ts`.
- Higher-order route/handler wrappers are verb-named: `withAuth`, `withFreshPermissions`, `withRole` in `apps/web/src/lib/auth-wrapper.ts`.
- Test-only hooks into module state are prefixed with double underscore: `__resetRateLimitStore` (`apps/web/src/lib/rate-limit.ts`), `__setBossForTest` (`apps/backend/src/services/ai-job-queue.ts`). Do not call these from production code.

**Variables:**

- camelCase, semantic identifiers: `submissionId`, `queryClient`, `totalPages`.
- Module constants that are fixed values use UPPER_SNAKE_CASE: `MUTATING_METHODS` and `OPTS`-style constants in `apps/web/src/lib/auth-wrapper.ts`; `AI_JOB_STATUS`, `AI_CRON_MAX_ATTEMPTS` in `apps/backend/src/services/ai-job-queue.ts`; `USER_ROLES` in `apps/web/src/lib/constants/roles.ts`.
- Role and status enums are exposed as const objects (`USER_ROLES.STUDENT`), not TypeScript `enum`s.

**Types:**

- PascalCase interfaces and type aliases. Component prop types use a `Props` suffix: `PaginationProps` in `apps/web/src/components/shared/Pagination.tsx`.
- Derive union types from const objects with `typeof`/indexed access, e.g. `type UserRole` from `apps/web/src/lib/constants/roles.ts`.
- Domain/Strapi response types live in `apps/web/src/types/` (e.g. `apps/web/src/types/strapi.ts`, `apps/web/src/types/marking.ts`). Transport error types live with transport code in `apps/web/src/lib/api/client.ts`.
- Use `import type` for type-only imports (e.g. `import type { Core } from '@strapi/strapi'` in `apps/backend/src/services/ai-job-queue.test.ts`, `type UseMutationOptions` in `apps/web/src/lib/query/hooks/useSubmissionMutations.ts`).

## Code Style

**Formatting:**

- Prettier is the formatter; config in `.prettierrc`: `printWidth: 120`, `semi: true`, `singleQuote: true`, `tabWidth: 2`, `trailingComma: "all"`.
- The `.prettierrc` loads `prettier-plugin-organize-imports`, so imports are sorted by the formatter. Do not hand-order imports against it.
- Root scripts: `yarn format` (`prettier --write "**/*.{ts,tsx,md}"`), `yarn format:check` (used by CI in `.github/workflows/format-check.yml`), `yarn format:staged` (lint-staged).
- The pre-commit hook `.husky/pre-commit` runs a best-effort prettier pass on staged `*.ts`, `*.tsx`, `*.md`; CI `format-check` is the enforcing backstop.
- Prettier does not cover JavaScript in the root glob. Shared JS config files (e.g. `packages/eslint-config/base.js`, `apps/web/eslint.config.js`) use mixed quote styles; match the file you are editing.
- Some files use double quotes in JS config (`packages/eslint-config/base.js`). Do not reformat them as part of unrelated work.

**Linting:**

- Flat ESLint configs. Base: `packages/eslint-config/base.js` (ESLint recommended, typescript-eslint recommended, `eslint-config-prettier`, `eslint-plugin-turbo`, `eslint-plugin-only-warn`).
- Next/React: `packages/eslint-config/next.js` adds React, React Hooks, and Next rules. The web app consumes it through `apps/web/eslint.config.js`, which disables `turbo/no-undeclared-env-vars`.
- `eslint-plugin-only-warn` downgrades all errors to warnings, so the zero-warning gate is what actually enforces lint. `apps/web` runs `next lint --max-warnings 0` (`apps/web/package.json`).
- Escape hatches are written inline and specific: `// eslint-disable-next-line @typescript-eslint/no-explicit-any` (see `apps/backend/tests/integration/lmsuser-campus-guard.integration.test.ts`). Prefer a typed alternative over adding a new disable.

**TypeScript strictness:**

- Frontend `apps/web/tsconfig.json`: `"strict": true`. New web code must type-check under strict mode.
- Backend `apps/backend/tsconfig.json`: `"strict": false`, with `noImplicitThis: true` and `noEmitOnError: true`. Do not rely on the backend being strict; annotate parameters and return types of exported functions explicitly anyway.
- Type-check scripts: `yarn check-types` (web: `tsc --noEmit`; backend: `tsc --noEmit` against `tsconfig.json` and `src/admin/tsconfig.json`).

## Import Organization

**Order (as produced by prettier-plugin-organize-imports):**

1. Side-effect or framework imports (e.g. `import '@testing-library/jest-dom';`).
2. External packages (`next/server`, `@tanstack/react-query`, `vitest`, `axios`).
3. Internal aliased imports (`@/lib/...`, `@repo/...`).
4. Relative imports (`./route`, `../keys`).

Test files commonly import the test API first (`import { describe, expect, it, vi } from 'vitest';`) and then the module under test last.

**Path aliases:**

- Web: `@/*` maps to `apps/web/src/*` (`apps/web/tsconfig.json`). Example: `import { withAuth } from '@/lib/auth-wrapper';`.
- Workspace packages: `@repo/*` resolves to `packages/*` (`@repo/observability`, `@repo/media-storage`, `@repo/online-test-grading`, `@repo/math-markdown`, `@repo/ui`, `@repo/eslint-config`, `@repo/typescript-config`).
- Use relative imports within one module family, e.g. `../keys` in `apps/web/src/lib/query/hooks/useSubmissionMutations.ts`.
- Client modules start with the `'use client';` directive before imports (e.g. `apps/web/src/lib/query/hooks/useSubmissionMutations.ts`, `apps/web/src/components/shared/Pagination.tsx`).

**Barrel files:**

- Web barrels exist at `apps/web/src/components/shared/index.ts`, `apps/web/src/components/classes/index.ts`, `apps/web/src/lib/api/index.ts`, `apps/web/src/lib/query/hooks/index.ts`. Extend the existing barrel when adding a shared export; import from the barrel path (e.g. `from '@/lib/api'`).
- `packages/ui` has no barrel; components are consumed by source-file path via the wildcard export in `packages/ui/package.json`.

## Error Handling

**Web BFF route handlers (`apps/web/src/app/api/**/route.ts`):\*\*

- Wrap handlers with the auth wrappers in `apps/web/src/lib/auth-wrapper.ts`: `withAuth`, `withFreshPermissions`, `withRole`, and `withImpersonationResetAuth`. Do not call `getBetterAuthSession` directly in a route; the private resolver is the only session gate.
- Unauthenticated requests return `NextResponse.json({ error: 'Not Authenticated' }, { status: 401 })`.
- Missing server configuration is a 500, never a 401: `NextResponse.json({ error: 'Server configuration error' }, { status: 500 })`.
- Business-rule rejections return JSON `{ error: '<message>' }` with an explicit status, e.g. `{ error: 'Forbidden' }` with 403 in `apps/web/src/app/api/strapi/question-sets/route.ts`.
- Mutating methods are blocked centrally for impersonated (read-only) sessions in `withAuth`; do not re-implement that check per route.
- Fail closed on auth/network errors: `getBetterAuthSession` returns `null` on fetch/parse failure, which becomes 401.

**Web client (`apps/web/src/lib/api/client.ts`):**

- Axios failures are normalized to `ApiError` (`class ApiError extends Error` with `status`, `code?`, `data?`). Callers should `instanceof ApiError` and branch on `status`.
- Transport and setup failures use `status: 0`, distinct from real HTTP statuses.

**React Query hooks:**

- Mutation hooks type errors as `Error` in `UseMutationOptions<TData, Error, TVariables>`, and forward caller callbacks after local cache work (see `apps/web/src/lib/query/hooks/useSubmissionMutations.ts`).

**Backend Strapi (`apps/backend/src`):**

- Errors thrown from services and lifecycles use Strapi's `errors` / `utils` package: `import utils from '@strapi/utils'` or `import { errors } from '@strapi/utils'`. Common classes in the codebase are `ValidationError` (about 350 occurrences), `ApplicationError` (about 70), and `ForbiddenError`.
- Controllers respond through `ctx.badRequest(...)`, `ctx.notFound(...)`, and `ctx.forbidden(...)` (roughly 150, 50, and 30 occurrences respectively).
- Ordinary resource controllers are the Strapi default factory, e.g. `apps/backend/src/api/class/controllers/class.ts` (`factories.createCoreController('api::class.class')`). Custom behaviour is added on top of the factory rather than replacing it.
- Background-job failures are typed: `AiGenerationSkippedError` in `apps/backend/src/services/ai-job-queue.ts`.

## Logging

**Backend:** Structured JSON logger from `apps/backend/config/logger.ts` (winston), with trace correlation via `@repo/observability`. Call sites use `logger.info(...)`, `logger.error(...)`, `logger.warn(...)`, `logger.debug(...)`.

**Web (BFF and client):**

- BFF logging uses `apps/web/src/lib/logger.ts`, a structured JSON logger that mirrors the backend contract (Cloud Logging `severity`, trace field from `buildTraceField`).
- `apps/web/src/lib/api/client.ts` uses `console.log` for request/response diagnostics, and only when `process.env.NODE_ENV === 'development'`. Network and setup failures log in every environment.
- `console.error` is used for operator errors such as `STRAPI_API_URL is not configured` in `apps/web/src/lib/auth-wrapper.ts`.

**Rules:**

- Never log secrets, tokens, or full request payloads. Diagnostic bodies already logged in `client.ts` are the existing exception, not the pattern to copy.
- Prefer the structured logger over raw `console` in new BFF and backend code.

## Comments

**When to comment:**

- Explain the why, especially for security decisions, ordering, and workarounds. Existing examples are long and reference issue numbers, e.g. the fail-closed note in `apps/web/src/lib/auth-wrapper.ts` and the `#808` teardown guard in `apps/backend/tests/integration/`.
- Reference the tracking issue as `#NNN` when a rule exists because of a specific bug or decision.
- Keep comments accurate. `apps/web/src/lib/homework-utils.ts` has an introductory comment that disagrees with its comparator; when editing such code, reconcile the comment with the implementation.

**JSDoc/TSDoc:**

- Public helpers and route handlers carry a block comment describing the route or contract, e.g. `GET /api/strapi/question-sets` in `apps/web/src/app/api/strapi/question-sets/route.ts`.
- Hooks use brief block comments (`/** Hook to submit or update homework submission */`).
- Test files open with a `/** Unit tests for ... */` header that states the strategy.

## Function Design

**Size:** No function-length rule is enforced by lint. Keep route handlers thin and move data access into `apps/web/src/lib/<domain>/bff.ts` helpers (e.g. `@/lib/question-set/bff`), and keep pure transforms in `apps/web/src/lib/<domain>/helpers.ts`.

**Parameters:**

- Use typed object arguments for options and mutations, and extend library types for configuration: `Omit<UseMutationOptions<...>, 'mutationFn'>` in `useSubmissionMutations.ts`, and `SessionResolutionOptions` in `auth-wrapper.ts`.
- Route handlers receive `(request, session, permissions)` from the wrapper; prefix unused parameters with `_` (`_request`, `_session`).

**Return values:**

- Route handlers return `NextResponse` (JSON) with an explicit status.
- Rate limiting returns a result object `{ allowed, retryAfterSeconds }` (`apps/web/src/lib/rate-limit.ts`), not a thrown error.
- React Query hooks return the query/mutation result object.

## Module Design

**Exports:**

- Prefer named exports for helpers and components (`export function checkRateLimit`, `export function Pagination`).
- Default exports are required only by frameworks and config: Next.js `page.tsx`/`layout.tsx` default exports, Strapi controller/service/route modules (`export default factories.createCoreController(...)`), and flat ESLint configs (`export default [...]`).
- Components use `export function` or `export const Name = (...)`. Both appear; match the neighbouring file.

**Barrel files:** see Import Organization above. Barrels are for shared components and API/hooks modules; do not add a barrel inside a single-feature folder unless the folder already has one.

## Language and Framework Notes

- React 19 and Next.js 15 App Router (`apps/web/package.json`). Server components are the default; add `'use client'` only where state, effects, or browser APIs are needed.
- Tailwind CSS v4 through `@tailwindcss/postcss` (`apps/web/postcss.config.mjs`); class merging via `cn` in `apps/web/src/lib/utils.ts` (clsx plus tailwind-merge).
- Strapi 5 (`@strapi/strapi` 5.23.6) with document-service APIs; content types live under `apps/backend/src/api/<name>/content-types/<name>/schema.json`.
- Do not hand-edit generated files: OpenAPI and type output come from `yarn openapi` and `scripts/gen-openapi-types.sh`; the resource-model Mermaid block is generated by `scripts/gen-resource-model.mjs` (`yarn gen:resource-model`).

---

_Convention analysis: 2026-10-20_
