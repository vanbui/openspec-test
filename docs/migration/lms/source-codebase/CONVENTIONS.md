---
last_mapped_commit: e1ca480b57442d4df54e0baf82848292f97a35b9
last_mapped_at: 2026-11-26
---

# Coding Conventions

**Analysis Date:** 2026-11-26

## Naming Patterns

**Files:**

- Next.js route segments and `lib/` utilities use kebab-case: `apps/web/src/lib/rate-limit.ts`, `apps/web/src/lib/class-period-groups.ts`, `apps/web/src/lib/private-media/`.
- React component files use PascalCase matching the default/named export: `apps/web/src/components/auth/PendingActivationPage.tsx`, `apps/web/src/components/ui/OverdueBadge.tsx`, `apps/web/src/app/(protected)/progress/ScoresTab.tsx`.
- Exception: shadcn-generated primitives in `apps/web/src/components/ui/` are lowercase kebab-case (`button.tsx`, `dropdown-menu.tsx`, `card.tsx`). Keep them lowercase when regenerating or adding shadcn components.
- Hooks are camelCase with a `use` prefix and live in `apps/web/src/hooks/`: `useLocalDraft.ts`, `useMarkingSubmission.ts`, `useRubricSelections.ts`.
- Backend Strapi content-type folders are lowercase, no separators: `apps/backend/src/api/writinghomeworksubmission/`, `apps/backend/src/api/onlinetestassignment/`. Strapi `api/<name>/` folders are the source of truth for the `collectionName` convention in `docs/design/strapi-schema-migrations.md`.
- Backend migrations live in `apps/backend/database/migrations/` and are named by feature and purpose, not by timestamp alone (see `docs/design/strapi-schema-migrations.md`).
- Test files are colocated with source and suffixed `.test.ts` / `.test.tsx` (unit) or `.integration.test.ts` (under `apps/backend/tests/integration/`). See `TESTING.md`.

**Functions:**

- camelCase for all functions: `checkRateLimit` in `apps/web/src/lib/rate-limit.ts`, `buildTraceField` in `apps/web/src/lib/logger.ts`.
- Exported React components are named functions (`export function PendingActivationPage()`), not arrow constants. In `apps/web/src/components/` there are roughly as many `export function` declarations as `export default function`; prefer named exports for new components.
- Test-only reset hooks are prefixed `__` and exported from the module under test: `__resetRateLimitStore` in `apps/web/src/lib/rate-limit.ts`. Follow this pattern when module-level state must be cleared between tests.

**Variables:**

- camelCase for locals; SCREAMING_SNAKE_CASE for module-level constants that are configuration or fixed values: `STRAPI_URL`, `STRAPI_API_TOKEN`, `LEVEL_TO_SEVERITY` in `apps/web/src/lib/logger.ts`, `RESERVED_FIELDS`, `OPTS` in tests.
- Environment variables are read at module scope from `process.env` in BFF route files (`apps/web/src/app/api/strapi/available-classes/route.ts`). Use `||` rather than `??` when Cloud Run may inject empty strings (see the comment in `apps/web/src/lib/logger.ts`).
- Issue references are embedded in comments and some identifiers as `#NNN` (for example `[#267]` log messages in `apps/backend/src/bootstrap/`, `(#898)` in component docblocks). Keep this convention when a change is driven by a tracked issue.

**Types:**

- PascalCase for interfaces, type aliases, and classes: `StrapiResponse<T>` in `apps/web/src/lib/api/announcements.ts`, `LogFields`, `Level` in `apps/web/src/lib/logger.ts`.
- Use `interface` for object shapes that may be extended; `type` for unions and aliases (`type Level = 'debug' | 'info' | 'warn' | 'error';`).
- Strapi-generated and OpenAPI-generated types live under `apps/web/src/types/` (for example `@/types/strapi`). Do not hand-edit generated files; run `yarn gen:types` / `yarn check:drift` from the repo root (`scripts/gen-openapi-types.sh`).
- Typed error subclasses extend `Error` with no body and are exported for `instanceof` checks: `export class StampQueueFullError extends Error {}` in `apps/web/src/lib/pdf-watermark/guards.ts`.

## Code Style

**Formatting:**

- Tool: Prettier 3 (`prettier` in root `devDependencies`), config in `.prettierrc`.
- Settings: `printWidth: 120`, `tabWidth: 2`, `singleQuote: true`, `semi: true`, `trailingComma: "all"`.
- Plugin: `prettier-plugin-organize-imports` rewrites import order on save and in `format` runs.
- Check: `yarn format:check` (covers `**/*.{ts,tsx,md}`). Fix: `yarn format`. CI runs `format-check` on every PR (`.github/workflows/format-check.yml`).
- The pre-commit hook (`.husky/pre-commit`) runs Prettier on staged `*.ts`, `*.tsx`, `*.md` via lint-staged; in a worktree without `node_modules` it uses a best-effort fallback. Do not rely on it as the only gate.
- JSX attributes stay on one line when they fit 120 columns; long props break one per line.

**Linting:**

- ESLint flat config, shared presets in `packages/eslint-config/` (`base.js`, `react-internal.js`, `next.js`; see `README.eslint-config.md`).
- `apps/web/eslint.config.js` uses the `next-js` preset with `turbo/no-undeclared-env-vars` turned off.
- `packages/ui/eslint.config.mjs` uses `react-internal`.
- `eslint-plugin-only-warn` downgrades findings to warnings, but every lint script passes `--max-warnings 0` (`apps/web/package.json` `"lint": "next lint --max-warnings 0"`, `packages/ui` and `packages/math-markdown` `"lint": "eslint . --max-warnings 0"`). Any finding fails the lint task.
- Key rules in effect: `@typescript-eslint` recommended, `react-hooks/exhaustive-deps`, and `@next/next/no-img-element`; the repo suppresses these per line where needed.
- Suppressions use the next-line form with the rule named: `// eslint-disable-next-line react-hooks/exhaustive-deps` (about 80 occurrences across the repo, for example `apps/web/src/app/(protected)/online-tests/[documentId]/page.tsx`). Do not add blanket `eslint-disable` comments.

**TypeScript strictness:**

- `apps/web/tsconfig.json` and the packages (`packages/observability`, `packages/media-storage`, `packages/online-test-grading`) set `"strict": true`.
- `apps/backend/tsconfig.json` sets `"strict": false`. Do not rely on strict null checks in backend code; add explicit guards when you write new backend code.
- Avoid `any`. It appears about 68 times in `apps/web/src` and `apps/backend/src`; new code should use `unknown` and narrow, or a typed interface. Use `// @ts-expect-error` only with a reason (about 5 occurrences).

## Import Organization

**Order (enforced by `prettier-plugin-organize-imports`):**

1. Node built-ins: `import fs from 'node:fs';` (use the `node:` prefix; see `apps/backend/src/index.test.ts`)
2. Third-party packages: `import { NextResponse } from 'next/server';`, `import qs from 'qs';`
3. Workspace packages: `import { getActiveTraceContext } from '@repo/observability';`
4. Path-aliased app code: `import { useUser } from '@/lib/better-auth/use-user';`
5. Relative imports: `import { apiClient } from './client';`

**Path Aliases:**

- `@/*` maps to `apps/web/src/*` (`apps/web/tsconfig.json`). Use it for any import that crosses directories inside `apps/web/src`. Use `./` only for siblings in the same folder (for example `apps/web/src/lib/api/announcements.ts` imports `./client`).
- Workspace packages are imported by package name (`@repo/observability`, `@repo/media-storage`, `@repo/math-markdown`, `@repo/ui`, `@repo/online-test-grading`). Do not deep-import into their `src/`.

## Error Handling

**Next.js BFF route handlers (`apps/web/src/app/api/**/route.ts`):\*\*

- Wrap the handler body in `try { ... } catch (error) { ... }`, log with `console.error('<human message>:', error)`, and return a sanitized JSON body with an explicit status.
- Config failures return 500 before any upstream call: `if (!STRAPI_URL || !STRAPI_API_TOKEN) return NextResponse.json({ error: 'Strapi configuration is missing' }, { status: 500 });` (`apps/web/src/app/api/strapi/available-classes/route.ts`).
- Upstream non-OK responses are converted to a thrown `Error` with status text, then caught by the outer handler: `throw new Error(\`Strapi API error: ${response.status} ${response.statusText}\`);`.
- Internal typed errors use subclasses (see Types) and are mapped to HTTP statuses in the handler (`apps/web/src/app/api/pdf-proxy/handler.ts` defines `UpstreamTimeoutError` and `MaterialLookupTimeoutError`).
- 38 route files use `NextResponse.json`. Do not return raw error messages or stack traces to the client.

**Strapi backend (`apps/backend/src/**`):\*\*

- Inside controllers and custom routes, use the Koa context helpers: `ctx.badRequest(...)` (about 93 uses), `ctx.notFound(...)` (about 42), `ctx.forbidden(...)` (about 19), `ctx.conflict(...)` (about 9), `ctx.internalServerError(...)` (about 18), and `ctx.throw(...)` (about 12).
- For errors shared with Strapi's error envelope, use `import utils from '@strapi/utils'` (about 19 files) or `import { errors } from '@strapi/utils'` (3 files) and throw the matching `errors.*` class.
- Services throw plain `Error` for infrastructure failures; the controller layer translates them to `ctx.*` responses.
- Failures in bootstrap and migrations are logged and, when they represent a data-integrity guard, rethrown to fail boot (see `apps/backend/src/bootstrap/ensure-indexes.ts` and `apps/backend/src/scripts/boot-schema-guard.ts`).

**Frontend React:**

- Use TanStack Query for server state (`@tanstack/react-query` in `apps/web/package.json`); surface errors through query state, not try/catch in components.
- Client-side API calls go through the typed wrappers in `apps/web/src/lib/api/` (for example `announcementsApi` in `apps/web/src/lib/api/announcements.ts`), which share `apiClient` from `apps/web/src/lib/api/client.ts`.

## Logging

**Framework:**

- Web BFF: `apps/web/src/lib/logger.ts` emits structured JSON with a Cloud Logging `severity` field and `logging.googleapis.com/trace`. Reserved control fields (`timestamp`, `severity`, `message`, `stack`, the trace key) cannot be overridden by caller fields.
- Backend: Strapi's logger, configured by `apps/backend/config/logger.ts` (winston via `@strapi/logger`). Use `strapi.log.info/warn/error(...)` inside bootstrap and services (about 47 files).
- Trace correlation comes from `@repo/observability` (`getActiveTraceContext`).
- Note: `console.*` is still used widely in `apps/web/src` (about 112 call sites outside tests), mostly in route handlers. New BFF code should prefer the `lib/logger.ts` helpers when it needs trace correlation; `console.error` is acceptable for simple route-level failures that match the existing pattern.

**Patterns:**

- Prefix log messages with a tracked issue tag when the change is driven by one: `strapi.log.info('[#267] unique index ... ensured')` in `apps/backend/src/bootstrap/`.
- Log errors with the error object as the last argument, not string-concatenated.
- Do not log secrets, tokens, or the contents of `.env` values. Never log `Authorization` headers.

## Comments

**When to Comment:**

- Explain WHY and invariants, not WHAT. The codebase uses long docblocks to record the incident or issue that forced a constraint: see `apps/backend/src/index.test.ts`, `apps/web/src/lib/logger.ts` (the note on spread order and trace fields), `apps/web/src/components/auth/PendingActivationPage.tsx` (#898).
- Reference the issue number (`#NNN`) and the design doc under `docs/design/` when a rule is non-obvious.
- Inline `// eslint-disable-next-line` comments always name the rule and sit on the line before the suppression.

**JSDoc/TSDoc:**

- Use `/** ... */` block docs on exported functions, components, and modules that carry non-obvious contracts. Module headers such as `/** service name */` appear in generated Strapi `controllers/`, `routes/`, and `services/` files (for example `apps/backend/src/api/writinghomework/controllers/writinghomework.ts`).
- Do not add docblocks that only restate the function name.

## Function Design

**Size:** Keep route handlers and components small by extracting helpers into `apps/web/src/lib/<feature>/` modules (for example `apps/web/src/lib/private-media/`, `apps/web/src/lib/pdf-watermark/`). Large single-file pages exist under `apps/web/src/app/(protected)/`; do not grow them further when a `lib/` module fits.

**Parameters:**

- Prefer an options object for more than two parameters: `checkRateLimit(key, { limit, windowMs })` in `apps/web/src/lib/rate-limit.ts`.
- Pass dependencies explicitly (for example `createDocxEnricher(strapi, deps)` in `apps/backend/src/services/docx-test-import/`) so tests can inject fakes without `vi.mock`.

**Return Values:**

- Return discriminated objects for multi-outcome checks: `{ allowed: boolean, retryAfterSeconds?: number }` from `checkRateLimit`.
- Return `NextResponse.json(...)` from route handlers; return typed data from `lib/api` wrappers.

## Module Design

**Exports:**

- Named exports are the default for `lib/` modules and components.
- Strapi content-type controllers, routes, and services use the default export produced by `factories.create*` from `@strapi/strapi` (see `apps/backend/src/api/writinghomework/controllers/writinghomework.ts`). Do not hand-write CRUD controllers when the factory covers the use case; add custom methods on top of the factory.
- Next.js route modules export only HTTP method handlers (`GET`, `POST`, ...) and route config. Move helpers to `apps/web/src/lib/`.

**Barrel Files:**

- `apps/web/src/lib/api/index.ts` re-exports the API wrappers. `packages/*/src/index.ts` is the public surface of each workspace package. Import from the barrel for workspace packages; use direct file imports within `apps/web/src/lib/`.

## Client vs Server Components (apps/web)

- Add `'use client';` as the first line of any component that uses hooks, browser APIs, or event handlers. About 125 files under `apps/web/src` carry it.
- Keep data fetching in server components or route handlers where possible; the BFF is the only path to Strapi (`apps/web/src/app/api/strapi/**`). Browsers never call the Strapi origin directly.
- Access control is enforced in the BFF and the `(protected)` layout gate (`apps/web/src/components/auth/ProtectedPortalGate.tsx`), not only in components.

## Where to Put New Code (conventions summary)

- New web BFF endpoint: `apps/web/src/app/api/<area>/<route>/route.ts` with logic in `apps/web/src/lib/<area>/`.
- New Strapi content type: `apps/backend/src/api/<lowercase-name>/{content-types,controllers,routes,services}/`.
- New shared UI primitive: `apps/web/src/components/ui/` (kebab-case file name for shadcn primitives, PascalCase for app components).
- New shared workspace code: `packages/<name>/src/` with its own `package.json`, `tsconfig.json`, and `vitest.config.ts`.

---

_Convention analysis: 2026-11-26_
