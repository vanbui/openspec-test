---
last_mapped_commit: 9fb528b72f969161ff0c7fd6715e1e594358ad0a
last_mapped_at: 2026-10-20
---

# Codebase Concerns

**Analysis Date:** 2026-10-20

## Tech Debt

**Oversized modules with mixed responsibilities:**

- Issue: Several backend and frontend files exceed 500 lines and combine parsing, persistence, and presentation logic, making changes risky.
- Files: `apps/backend/src/bootstrap/ensure-indexes.ts` (1342 lines), `apps/backend/src/scripts/verify-knowledge-point-model.ts` (1217), `apps/backend/src/documents/effective-relation.ts` (890), `apps/backend/src/services/openai.ts` (767), `apps/backend/src/documents/required-relation-middleware.ts` (728), `apps/backend/src/scripts/required-column-drift.ts` (713), `apps/backend/src/lib/better-auth/admin-exam-magic-link.ts` (697), `apps/backend/src/subscribers/lmsuser.ts` (654), `apps/web/src/app/api/strapi/writing-homework-submissions/route.ts` (544), `apps/web/src/app/api/pdf-proxy/handler.ts` (529)
- Impact: Hard to review; behaviour changes in one concern can silently affect others.
- Fix approach: Split by responsibility (validation, data access, HTTP/UI) when next touched; add tests before extracting.

**Duplicated DB connection-config logic in scripts:**

- Issue: Each CLI guard/drift script re-implements the same `DATABASE_URL` / `DATABASE_SSL` parsing instead of sharing one helper.
- Files: `apps/backend/src/scripts/boot-schema-guard.ts` (lines ~40-61), `apps/backend/src/scripts/required-relation-drift.ts` (~580-587), `apps/backend/src/scripts/verify-knowledge-point-model.ts` (~1121)
- Impact: SSL policy drifts between scripts (see Security below). A fix in one place does not reach the others.
- Fix approach: Extract one `resolvePgConfig()` helper used by all scripts, and reuse the canonical `apps/backend/config/database.ts` settings where possible.

**Lint and type suppressions:**

- Issue: About 80 `eslint-disable` directives and about 200 `@ts-ignore` / `@ts-expect-error` / `as any` occurrences across `apps/backend/src` and `apps/web/src`.
- Files: Concentrated in admin pages and scripts; enumerate with `grep -rn "eslint-disable" apps/backend/src apps/web/src`.
- Impact: Type errors and lint rules are masked locally; regressions are not caught by tooling.
- Fix approach: Triage per directory; remove suppressions when touching a file; prefer narrowed types over `as any`.

**Generated type file checked in at large size:**

- Issue: `apps/web/src/types/openapi-strapi.d.ts` (21342 lines) and `apps/backend/types/generated/contentTypes.d.ts` (1824 lines) are generated but tracked in git.
- Impact: Large diffs on every schema change; merge conflicts.
- Fix approach: Confirm regeneration step (`gen:types` / OpenAPI) runs in CI as a drift check and keep them generated-only.

**Console logging in application code:**

- Issue: About 28 `console.log` calls remain in `apps/backend/src` and `apps/web/src`, bypassing the structured logger in `apps/backend/config/logger.ts`.
- Impact: Inconsistent log levels and fields in production logs (Cloud Run).
- Fix approach: Route runtime logging through the logger; keep `console` only in CLI scripts.

## Known Bugs

No confirmed defects were reproduced during this analysis. Items below are open risks verified only by reading code.

**Sanitization of rendered math/markdown relies on a comment:**

- Symptoms: Untrusted submission or content HTML is injected via `dangerouslySetInnerHTML`.
- Files: `apps/web/src/components/shared/MathMarkdown.tsx` (lines ~81, ~94), `apps/web/src/components/submissions/viewing/ReadOnlySubmissionViewer.tsx`
- Trigger: Any content path where markdown-it `html` option or KaTeX `trust` setting is changed.
- Workaround: None in code; the safety rests on the comment "html is escaped by markdown-it (html:false) and KaTeX trust:false".

## Security Considerations

**Database TLS verification can be disabled:**

- Risk: `rejectUnauthorized: false` is set in CLI scripts whenever `DATABASE_SSL=true`, enabling man-in-the-middle on DB connections.
- Files: `apps/backend/src/scripts/boot-schema-guard.ts` (lines 44, 61), `apps/backend/src/scripts/required-relation-drift.ts` (580, 587), `apps/backend/src/scripts/verify-knowledge-point-model.ts` (1121)
- Current mitigation: Only active when `DATABASE_SSL` is set; the server path in `apps/backend/config/database.ts` defaults `DATABASE_SSL_REJECT_UNAUTHORIZED` to `true`.
- Recommendations: Honour `DATABASE_SSL_REJECT_UNAUTHORIZED` (default true) in the scripts too, matching `config/database.ts`.

**Hard-coded default database credentials:**

- Risk: `apps/backend/config/database.ts` falls back to literal defaults for the database username and password when env vars are unset.
- Files: `apps/backend/config/database.ts` (lines ~84-85)
- Current mitigation: Values are overridden in deployed environments via environment variables.
- Recommendations: Remove literal password default; fail fast when `DATABASE_PASSWORD` is missing outside local development.

**Proxy endpoints fetch URLs and IDs derived from request input:**

- Risk: `pdf-proxy` and `video-proxy` accept `documentId`, `videoId`, and a `referer` header, then fetch upstream resources. Without a strict allowlist of hosts and ID formats, these can be abused for SSRF or to access resources outside the caller's authorization.
- Files: `apps/web/src/app/api/pdf-proxy/handler.ts` (lines ~335, 352, 429-435), `apps/web/src/app/api/video-proxy/route.ts` (lines ~70-88, 135, 152)
- Current mitigation: Lookups go through the Strapi API with `STRAPI_API_TOKEN`; the handler performs document lookup before fetching the file URL.
- Recommendations: Confirm the file URL host is restricted to known storage hosts before `fetch`; validate `documentId` / `videoId` format; do not trust the `referer` header for authorization.

**Secrets handling:**

- Risk: Server-side `STRAPI_API_TOKEN` is read in many web route handlers; any accidental client-side import would expose it.
- Files: Usage across `apps/web/src/app/api/**`
- Current mitigation: Values are read from `process.env` on the server only.
- Recommendations: Add a lint rule or `server-only` import guard to route helpers that read the token.

## Performance Bottlenecks

**Very large generated files in the web bundle path:**

- Problem: `apps/web/src/types/openapi-strapi.d.ts` is 21k lines.
- Files: `apps/web/src/types/openapi-strapi.d.ts`
- Cause: Full OpenAPI type surface is emitted.
- Improvement path: Keep it type-only (it is `.d.ts`, so no runtime cost) and avoid importing it from client components to keep editor and type-check time down.

**Proxy streaming without size or timeout controls:**

- Problem: PDF and video proxies stream upstream bodies with `cache: 'no-store'` and no explicit size limit or timeout beyond the abort signal.
- Files: `apps/web/src/app/api/pdf-proxy/handler.ts` (lines ~429-435)
- Cause: Each request opens a new upstream fetch.
- Improvement path: Add a per-request timeout and a maximum content length check; consider caching signed URLs.

## Fragile Areas

**Schema migrations and drift scripts:**

- Files: `apps/backend/database/migrations/2026-08-03-add-strand-schema.js` (750 lines), `apps/backend/src/scripts/required-column-drift.ts`, `apps/backend/src/scripts/boot-schema-guard.ts`
- Why fragile: Migrations must be idempotent and self-contained; large auto-sync deltas have crashed cold or behind databases (see `docs/design/strapi-schema-migrations.md`).
- Safe modification: Follow the rules in `docs/design/strapi-schema-migrations.md`; run `boot-schema-guard` locally before merging.
- Test coverage: Integration coverage exists under `apps/backend/tests/integration/`; migration paths are not exhaustively tested.

**Relation population and time-window visibility:**

- Files: `apps/backend/src/documents/effective-relation.ts`, `apps/backend/src/documents/required-relation-middleware.ts`
- Why fragile: Visibility depends on populate-read-back order and date windows (see `docs/design/time-window-model.md`); list filters and populated relations can disagree.
- Safe modification: Change via the rules in `docs/design/time-window-model.md`; add integration tests for each new date field.
- Test coverage: Partial; one integration suite covers the LMS user campus guard.

**AI marking queue:**

- Files: `apps/backend/src/services/ai-job-queue.ts` (501 lines), `apps/backend/src/services/openai.ts` (767 lines)
- Why fragile: Scale-to-zero Cloud Run Job, pg-boss queue, and the `STRAPI_AI_QUEUE_MODE` tri-state interact; the Cloud Scheduler `oauthToken` requirement is easy to miss.
- Safe modification: Read `docs/design/ai-marking-queue.md` first; test each mode of `STRAPI_AI_QUEUE_MODE`.
- Test coverage: No dedicated unit tests for the queue state machine were found.

## Scaling Limits

**Single Strapi instance with pg-boss queue:**

- Current capacity: One Strapi service plus one scale-to-zero Cloud Run Job for AI marking.
- Limit: Queue throughput is bounded by Job concurrency and the upstream OpenAI rate limits.
- Scaling path: Raise Job concurrency per the infra in `terraform/`; add backoff for OpenAI 429 responses.

## Dependencies at Risk

Not assessed in depth; no dependency audit output was available during this analysis. Run `npm audit` / `yarn npm audit` and review `package-lock.json` and `yarn.lock` (both present, which indicates two lockfiles to keep in sync).

## Missing Critical Features

**Automated enforcement of the system test plan:**

- Problem: `docs/system-test-plan.md` must be updated in the same PR as any behaviour change, but this is a convention, not a check.
- Blocks: Reliable detection of untested behaviour (cf. the `Submitted` + `Overdue` bug noted in `AGENTS.md`).

## Test Coverage Gaps

**Web application tests are sparse relative to code size:**

- What's not tested: Most of `apps/web/src` (about 484 source files) has no co-located tests; the located tests are concentrated in `apps/web/src/app/api/pdf-proxy/`.
- Files: `apps/web/src/app/api/strapi/writing-homework-submissions/route.ts`, `apps/web/src/app/api/video-proxy/route.ts`
- Risk: Authorization and proxy regressions go unnoticed.
- Priority: High

**Backend unit tests are absent under `apps/backend/src`:**

- What's not tested: Services and lifecycles (`apps/backend/src/services/ai-job-queue.ts`, `apps/backend/src/subscribers/lmsuser.ts`, `apps/backend/src/api/knowledgepoint/content-types/knowledgepoint/lifecycles.ts`).
- Files: `apps/backend/tests/integration/` is the only backend test directory.
- Risk: Lifecycle and queue logic regress silently.
- Priority: High

---

_Concerns audit: 2026-10-20_
