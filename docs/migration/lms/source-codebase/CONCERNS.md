---
last_mapped_commit: e1ca480b57442d4df54e0baf82848292f97a35b9
last_mapped_at: 2026-11-26
---

# Codebase Concerns

**Analysis Date:** 2026-11-26

## Tech Debt

**Dual package lockfiles (npm and yarn):**

- Issue: Both `package-lock.json` and `yarn.lock` are tracked. The root `package.json` sets `"packageManager": "yarn@1.22.22"` and `.tool-versions` pins yarn 1.22.22, so `yarn.lock` is the authoritative lock. `package-lock.json` (about 756 KB) is a second, drift-prone source of truth.
- Files: `package-lock.json`, `yarn.lock`, `package.json`, `.tool-versions`
- Impact: `npm install` and `yarn install` can resolve different versions. Either tool can silently change the dependency tree for `apps/web`, `apps/backend`, and `packages/*`.
- Fix approach: Confirm which lockfile CI uses (`.github/workflows/*.yml`), delete the unused one, and add a CI check that rejects the other.

**Oversized bootstrap and script modules:**

- Issue: A few modules have grown very large and mix several responsibilities.
- Files: `apps/backend/src/bootstrap/ensure-indexes.ts` (1342 lines), `apps/backend/src/scripts/verify-knowledge-point-model.ts` (1217 lines), `apps/backend/src/documents/effective-relation.ts` (890 lines), `apps/backend/src/services/openai.ts` (770 lines), `apps/web/src/app/api/strapi/writing-homework-submissions/route.ts` (756 lines), `apps/web/src/app/(protected)/submissions/page.tsx` (753 lines), `apps/backend/src/documents/required-relation-middleware.ts` (728 lines), `apps/backend/src/services/ai-job-queue.ts` (660 lines)
- Impact: Changes are hard to review and test in isolation. Several files contain near-duplicate drift-check logic (see below).
- Fix approach: Split by responsibility when touching these files. Extract shared helpers before adding behavior.

**Duplicated database SSL and connection-string logic:**

- Issue: The same SSL and connection-string resolution is copied across several files, and the copies disagree on defaults.
- Files: `apps/backend/config/database.ts` (lines 85-131), `apps/backend/src/lib/better-auth/index.ts` (lines 71-98), `apps/backend/src/scripts/boot-schema-guard.ts` (lines 44-61), `apps/backend/src/scripts/required-column-drift.ts` (lines 642-649), `apps/backend/src/scripts/required-relation-drift.ts` (lines 580-587), `apps/backend/src/scripts/verify-knowledge-point-model.ts` (line 1121)
- Impact: A fix in one copy does not reach the others. The `rejectUnauthorized` default is `false` in some copies and `true` in others (see Security).
- Fix approach: Move connection config into one shared module under `apps/backend/src/lib/` and import it from the config, auth, and scripts.

**Ad-hoc `console.log` in production service code:**

- Issue: Operational logging uses `console.log` with emoji prefixes and no level, correlation ID, or structured fields.
- Files: `apps/backend/src/services/vimeo-upload.ts` (about 12 calls, lines 48-219), plus 13 non-test `console.log` calls under `apps/backend/src`. `apps/backend/src/admin/app.example.tsx` line 35 also logs.
- Impact: Logs are hard to filter in Cloud Logging and may include file paths and video IDs. Volume is high for a per-upload path.
- Fix approach: Route through the shared logger in `packages/observability/src` (already a workspace package) and drop the emoji prefixes.

**Heavy reliance on lint suppression:**

- Issue: About 361 `eslint-disable` comments appear across `apps/` and `packages/`.
- Files: Use `git grep -n "eslint-disable" -- apps packages` to list them.
- Impact: Suppressed rules hide real problems. Adding more suppressions is the path of least resistance, so the count will keep growing.
- Fix approach: Audit the most-suppressed rules, remove suppressions that are no longer needed, and fix or narrow the rest.

## Known Bugs

Not detected. No `FIXME` or `BUG` markers were found in `apps/`, `packages/`, or `scripts/`. The one `TODO` reference, in `apps/backend/tests/integration/lmsuser-campus-guard.integration.test.ts` line 467, is a pointer to a comment, not an open defect.

## Security Considerations

**Database password falls back to a literal default:**

- Risk: If `DATABASE_PASSWORD` is unset, the code connects with the password `strapi`. A deployment that forgets to set the secret would still start and would use a known credential.
- Files: `apps/backend/config/database.ts` (lines 85, 117, 128), `apps/backend/src/lib/better-auth/index.ts` (default `strapi` for `DATABASE_USERNAME` and `DATABASE_NAME`, line 96-97)
- Current mitigation: Production secrets are managed through Cloud Run secrets (see `scripts/migrate-cloud-run-secrets.sh` and `scripts/deploy/check-prod-signing-secrets.sh`).
- Recommendations: Make `DATABASE_PASSWORD` required when `NODE_ENV=production`, and fail boot if it is missing. Keep the local default only for development.

**TLS certificate verification is off by default:**

- Risk: Database connections accept any server certificate unless the env var is set.
- Files: `apps/backend/config/database.ts` line 131 (`DATABASE_SSL_REJECT_UNAUTHORIZED`, default `false`), `apps/backend/src/lib/better-auth/index.ts` line 86 (default `'false'`), and the drift-check scripts `apps/backend/src/scripts/boot-schema-guard.ts`, `required-column-drift.ts`, `required-relation-drift.ts`, `verify-knowledge-point-model.ts` (all set `rejectUnauthorized: false` unconditionally when SSL is on). Note that `apps/backend/config/database.ts` line 92 defaults this flag to `true` in another branch, so the two defaults disagree.
- Current mitigation: Some deployments may terminate TLS on a trusted private network. Nothing in the repo documents that assumption.
- Recommendations: Default to `true` everywhere. Pass the CA via `DATABASE_SSL_CA`, which the config already supports. Document the one-time setup in `README.backend.md`.

**Client IP trust depends on a shared secret:**

- Risk: Better Auth's rate limiter keys on an IP header, so the header must only be trusted when the request is proven to come from the frontend. The gate trusts `x-edbright-client-ip` only when `x-edbright-bff-proof` matches `BETTER_AUTH_FORWARD_SECRET`. A weak or leaked secret would let an attacker pick a fresh bucket per attempt.
- Files: `apps/backend/src/lib/better-auth/client-ip-gate.ts`, `apps/web/src/lib/better-auth-upstream-headers.ts`, `scripts/edbright-proxy.js`
- Current mitigation: The gate fails closed with 503 when the secret is missing or mismatched, and the three header names are documented as coupled.
- Recommendations: Add a test that fails when the three header names drift apart. Confirm that the forward secret is rotated on a schedule.

**HTML rendered with `dangerouslySetInnerHTML`:**

- Risk: Math and submission content is rendered as raw HTML. Any gap in sanitization is an XSS path.
- Files: `apps/web/src/components/shared/MathMarkdown.tsx` (lines 81, 94), `apps/web/src/components/submissions/viewing/ReadOnlySubmissionViewer.tsx` (line 26, uses `sanitizeSubmissionHtml` from `apps/web/src/lib/sanitize-submission-html.ts`)
- Current mitigation: The submission viewer sanitizes before rendering. The `MathMarkdown` path relies on `renderMathMarkdownInline` from `packages/math-markdown`, and its sanitization was not verified in this pass.
- Recommendations: Confirm that `packages/math-markdown` escapes or sanitizes all author-supplied input. Add a test with script and attribute payloads for each render path.

**Random boundaries for prompt injection defence:**

- Risk: Submission text sent to OpenAI is wrapped in a random boundary string. The boundary is built from `Math.random()`, which is not cryptographic.
- Files: `apps/backend/src/services/openai.ts` (lines 422, 593, 755)
- Current mitigation: The boundary is random and unguessable in practice for a single request.
- Recommendations: Use `crypto.randomUUID()` or `crypto.randomBytes` for the boundary. This is a low-cost hardening step.

**Hardcoded production hostnames in config:**

- Risk: Production URLs and allowlists are stored in source, which makes environment mix-ups harder to spot.
- Files: `apps/backend/src/services/vimeo-upload.ts` (documents `FRONTEND_URL` and `VIMEO_WHITELIST_DOMAINS` examples), `apps/backend/src/index.ts` (default `STRAPI_AI_QUEUE_MODE` is `'inprocess'` at line 442)
- Current mitigation: Values are read from env vars.
- Recommendations: Fail boot when production-only variables are missing, rather than defaulting to in-process behavior.

## Performance Bottlenecks

Not measured in this pass. No load tests or profiling output were found in the repo. The following are structural risks only:

**AI marking runs in the backend process by default:**

- Problem: `STRAPI_AI_QUEUE_MODE` defaults to `'inprocess'`, so the marking worker can share CPU and memory with the Strapi HTTP server.
- Files: `apps/backend/src/index.ts` (line 442), `apps/backend/src/services/ai-job-queue.ts`
- Cause: The queue runs in the same Node process as request handling when the env var is unset.
- Improvement path: Production uses the Cloud Run Job described in `docs/design/ai-marking-queue.md`. Confirm that production always sets the mode explicitly, and document the default as dev-only.

**Heavy client bundles in submission and authoring pages:**

- Problem: Large page components are loaded in full.
- Files: `apps/web/src/app/(protected)/submissions/page.tsx` (753 lines), `apps/backend/src/admin/pages/online-test-authoring/AuthoringPage.tsx` (1297 lines)
- Cause: Large components with many states and effects.
- Improvement path: Split by tab or panel and lazy-load heavy panels. Measure with the Next.js bundle analyzer before and after.

## Fragile Areas

**Schema bootstrap and index DDL:**

- Files: `apps/backend/src/bootstrap/ensure-indexes.ts`, `apps/backend/database/migrations/*.js` (46 files)
- Why fragile: Strapi runs knex migrations before schema sync, so index DDL on Strapi-owned tables must run in bootstrap, after sync. Table names come from `collectionName`, which the file header notes is easy to get wrong (hyphenated names are quoted). Several migrations drop columns (`apps/backend/database/migrations/2026-06-17-remove-academic-period-dates.js`, `2026-06-17-remove-subject-code.js`, `2026-05-31-unify-time-window-columns.js`).
- Safe modification: Follow `docs/design/strapi-schema-migrations.md`. Every migration must be self-contained, idempotent, and exact-match. Test against a copy of a populated database before any change that drops or renames a column.
- Test coverage: `apps/backend/src/bootstrap/ensure-indexes.test.ts` exists. Migration-level tests were not found.

**Drift-check scripts with duplicated logic:**

- Files: `apps/backend/src/scripts/required-column-drift.ts` (713 lines), `apps/backend/src/scripts/required-relation-drift.ts` (651 lines), `apps/backend/src/scripts/boot-schema-guard.ts`
- Why fragile: The three scripts share connection and schema-reading code, and each exits with its own code scheme (0, 1, 2). A change to one can silently diverge from the others.
- Safe modification: Extract the shared connection and exit-code logic first, then change one check at a time.
- Test coverage: `apps/backend/src/scripts/script-teardown.test.ts` covers exit behavior. The check logic itself has less coverage.

**Required-relation enforcement middleware:**

- Files: `apps/backend/src/documents/required-relation-middleware.ts`, `apps/backend/src/documents/effective-relation.ts`
- Why fragile: The enforcement mode is read from `REQUIRED_RELATION_ENFORCEMENT` (line 68 of the middleware) and is case-normalized at read time. Relation rules interact with time-window visibility described in `docs/design/time-window-model.md`.
- Safe modification: Change one relation at a time. Re-run the resource model drift check (`yarn check:resource-model-drift`) after any relation change.
- Test coverage: Unit tests exist alongside the source. Behavior across the middleware and time-window filtering is not covered by a single integration test that was found.

**Better Auth and Strapi share one database:**

- Files: `apps/backend/src/lib/better-auth/index.ts`, `apps/backend/src/lib/better-auth/client-ip-gate.ts`
- Why fragile: Better Auth uses its own pool (`BETTER_AUTH_DB_POOL_MAX`, default 3) against the same database as Strapi. Pool sizing and SSL defaults are configured in two places.
- Safe modification: Change pool and SSL settings in one shared module (see Tech Debt), then verify both connections under load.

## Scaling Limits

**Database connection pool:**

- Current capacity: Better Auth pool max is 3 by default (`apps/backend/src/lib/better-auth/index.ts` line 71). The Strapi pool size is set in `apps/backend/config/database.ts`.
- Limit: Each Cloud Run instance opens its own pools, so total connections grow with instance count.
- Scaling path: Use a connection pooler, or cap `max` per instance and set Cloud Run max instances to match the database limit.

**Data volume assumptions:**

- Current capacity: `apps/backend/src/bootstrap/ensure-indexes.ts` states that production is small (about 38 students and 45 modules) and that its indexes are insurance for growth, not current-speed fixes.
- Limit: Queries that scan submissions, attempts, or answers without an index will degrade as those tables grow, and the repo has no measured thresholds.
- Scaling path: Add query timing to the existing observability package and review the indexes in `ensure-indexes.ts` against real query plans.

## Dependencies at Risk

**Pinned React and resolutions override:**

- Risk: The root `package.json` pins `react` and `react-dom` to `19.1.0` through `resolutions`, and pins several CodeMirror packages. Those pins hide any upstream security fixes unless someone bumps them by hand.
- Impact: Security patches in transitive dependencies may not be picked up.
- Migration plan: Review the `resolutions` block on each release and bump pins deliberately.

**Two-package-manager setup:**

- Risk: See Tech Debt. A version bump made with the wrong tool updates a different lockfile.
- Impact: Dependency drift between environments.
- Migration plan: Keep yarn as the only lockfile and remove `package-lock.json`.

## Missing Critical Features

**Automated rollback for production deploys:**

- Problem: The prod workflows (`.github/workflows/backoffice-prod.yml`, `.github/workflows/frontend-prod.yml`) deploy on push, and `frontend-prod.yml` also supports `workflow_dispatch` for a version tag. A rollback is a manual redeploy of an older tag.
- Blocks: Fast recovery from a bad release without manual intervention.

**Structured application logs:**

- Problem: Logging relies on `console.log` (see Tech Debt), so there is no consistent request or job correlation across services.
- Blocks: Tracing a single submission through the web BFF, Strapi, and the AI marking worker.

## Test Coverage Gaps

**Migrations:**

- What's not tested: The `apps/backend/database/migrations/*.js` files (46) have no dedicated test files found in this pass.
- Files: `apps/backend/database/migrations/`
- Risk: A migration that drops or renames a column can fail on an older database and block boot. Issue #339 is an example of this class of failure in `docs/design/strapi-schema-migrations.md`.
- Priority: High

**Math and submission rendering security:**

- What's not tested: No XSS payload tests were found for `MathMarkdown` or the submission viewer.
- Files: `apps/web/src/components/shared/MathMarkdown.tsx`, `apps/web/src/components/submissions/viewing/ReadOnlySubmissionViewer.tsx`
- Risk: A sanitization regression would go unnoticed.
- Priority: High

**Connection config defaults:**

- What's not tested: Nothing checks that production refuses the default `strapi` password or the `false` TLS default.
- Files: `apps/backend/config/database.ts`, `apps/backend/src/lib/better-auth/index.ts`
- Risk: A misconfigured production deploy would start with weak connection settings.
- Priority: High

**Overall test ratio:**

- What's not tested: Source files in `apps/` and `packages/` are about 729 and test files about 536, which looks high. Many of the test files are large characterization suites, and some integration suites (for example `apps/backend/tests/integration/`) need a live database and may not run in every CI pass.
- Files: `apps/backend/tests/integration/`, `.github/workflows/backend-integration-test.yml`
- Risk: Unit suites can pass while integration behavior regresses.
- Priority: Medium

---

_Concerns audit: 2026-11-26_
