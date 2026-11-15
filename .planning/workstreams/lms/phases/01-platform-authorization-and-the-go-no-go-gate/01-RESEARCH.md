# Phase 1 implementation research

Researched 2026-10-20 against repository sources. Scope: PLAT-01..PLAT-10.
This is static research; no benchmark, live schema probe or application test ran.
P1-01..P1-27 and D-01..D-30 remain binding. All execution approvals remain pending.

## Evidence and implementation seams

| Evidence | Consequence for execution |
|---|---|
| `apps/backend/src/policies/csrm-authorization.ts:363` exports the existing two-argument loader; it populates User.roles.functions.functionApis globally, checks source-service registration, and finds Requestor by name | Benchmark this implementation first. The harness directly invokes it and counts actual driver queries per invocation. Do not require the future loader to build plan 01-01. |
| `apps/backend/src/api/role/content-types/role/schema.json` has neither application nor birthright | Synthetic baseline uses existing Role.functions and Function.application; extra production fields must wait for approval. |
| `apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json` has active/inactive status but no grantsGeneration | Durable generation storage belongs in the complete approval batch, JDL and post-approval migration. |
| `apps/backend/src/iam/identity/register-identity-writes.ts:161` already guards document writes under a shared identity lock/transaction and preserves deactivation outbox work | Extend this boundary for atomic disable/generation writes. A separate after-update hook would leave a revocation window and risk interfering with IAM. |
| `apps/backend/src/bootstrap/seed-csrm-data.ts` uses application slugs idambox-csrm and idambox-iam | Record a separate application-slug proposal before implementation. Proposed canonical csrm/iam migration preserves Application documentIds and Function relations; preserve IAM service ownership. A nonexistent csrm slug would silently strip grants. |
| `apps/backend/src/api/csrm-current-user/routes/access.ts` serves `/v1/me/access`; `controllers/access.ts` rejects every query key | The existing full public URL is `/api/v1/me/access`. Add query support there only after contract approval. The migration source's current_user/effective_access is a logical-name mismatch. |
| `apps/backend/src/keycloak/token-verification-config.ts` reads a single clientId; the verifier and identity middleware enforce ADR 0004 | Multiple accepted audiences and the authorized-party application map change a shared configuration contract; include both in the approval batch. Preserve existing verification and transport. |
| `apps/backend/src/middlewares/csrm-development-identity.ts` resolves `x-csrm-dev-identity` by email when the guarded development mode is enabled | Benchmark with disposable local credentials and fixed seeded people; no live identity deployment is necessary. |
| `apps/backend/tests/tsconfig.json`, backend package scripts, and `tests/helpers/strapi-http-harness.ts` compile node:test tests and use disposable state | Reuse these patterns; import maintained `.mjs` scripts by repository file URL from compiled tests. No new dependency is needed. |
| `apps/csrm/playwright.config.ts` builds/starts the production web runtime and isolates its backend/database; `e2e/performance.spec.ts` is the established measurement | Preserve this configuration and spec unchanged. Run after all competing jobs stop. Its existing temporary attestation mechanism remains owned by that runtime. |
| `.gitignore` ignores `apps/backend/.tmp/` | Synthetic schemas, backend runtime copies, DB files, builds and raw samples belong below `.tmp/lms-benchmark/{run-id}`. Only reusable harness code, tests and summarized report are committed. |

## Frozen benchmark reads

| Operation | Actor | Fixture/assertion before timing |
|---|---|---|
| `GET:/api/v1/me/access` with no query | Jane Doe, jane.doe@idambox.com, active implicit Requestor | Successful populated access projection, expected own display name and operations; preserve sorting. |
| `GET:/api/v1/my_requests` with no query | Jane Doe | Successful populated own-request list containing `RAR-E2E-NAV-OWNER-001`; every returned request belongs to Jane. |
| `GET:/api/v1/risks` with no query | Bob Doe, bob.doe@idambox.com, explicit Security Analyst | Successful populated Risk Register including `RSK-DEV-MUTABLE-001`. |

Routes are defined in `csrm-current-user/routes/access.ts`,
`csrm-assessment-request/routes/my-requests.ts` and `csrm-risk/routes/csrm-risk.ts`.
The shared specification contains those operations. Resolve generated documentIds from
stable fixture keys once per disposable run and freeze the logical fixture manifest.
`seed-csrm-data.ts` supplies Jane and Bob; the existing navigation fixture seed supplies
the named request and Risk. Reuse its minimal dependencies in isolation. Reject missing
or empty fixtures rather than measuring a cheap error response. In the synthetic
condition, attach second-application roles to a separate fixed test person and to Bob
where required to expose cross-application population cost; keep Bob's CSRM role and
content identical across conditions. No Student/Tutor production seed is required.

## Selected implementation choices

- Measurement CLI: dependency-free `.mjs` under backend scripts, with disposable backend
  build/runtime. Use an explicit source/config allowlist and existing workspace module
  resolution; generated secrets in memory, external services/workers disabled. Refuse
  databases outside the current run root. The current source schemas are copied unchanged.
- Driver attribution: a per-invocation AsyncLocalStorage context and actual Knex query
  events, with unique query/call ids and explicit listener teardown. A real SQLite
  overlap test must prove propagation on the installed driver. If emitted async context
  loses attribution, bind the execution seam at dispatch and correlate query ids;
  fail the test rather than substituting document-service-call counts.
- Counts: include executed statements, with transaction-control statements consistently
  identified in both stages. Exclude seeding, setup and unrelated HTTP. Disclose identity
  work outside the loader separately. Never present the brief's estimated 8–10 as measured.
- Full protocol: five fresh boot and clean-admin-build repetitions per condition;
  20 warmups then 200 samples per read and loader path. Nearest-rank percentiles, ms.
  Memory is steady backend RSS after warmup and sampled peak RSS in MiB; capture child
  inclusion and build-process memory separately. No invented boot/build/memory budget.
- Cache: capacity 1000, exact 60-second TTL, request context memoization, instance-local
  caches. The bounded default avoids an extra dependency; benchmark informs later tuning.
- Generation: propose a private integer on existing IdamBoxUser, atomic active-to-inactive
  bump at the identity write boundary. Recheck persistent state on admission, including
  cache/memo hits, and again after an in-flight fill. Never rely on TTL for disable.
- Birthright uniqueness: application locking plus approved persistent enforcement on
  actual relation storage. A lifecycle lookup alone is not concurrency-safe. Exact
  physical DDL must be derived from installed Strapi metadata and reviewed in 01-02,
  then exercised against real disposable SQLite and PostgreSQL before rollout.
- Multiple clients: propose comma-separated KEYCLOAK_TOKEN_CLIENT_IDS and JSON object
  KEYCLOAK_TOKEN_CLIENT_APPLICATIONS. Explicit list takes precedence; safe single-client
  CSRM fallback remains. Verified azp must be an allowed client, be in aud and map to
  the protected route application. No query or unsigned claim can establish this binding.
- Query: application defaults to csrm; only approved applications are allowed. Invalid
  scalar form/duplicates/unknown keys return 400; disabled or mismatched applications
  are refused. Preserve the existing shape and ordering, and outer auth transport.

## Complete approval inventory

01-02 prepares eight `lms-` proposals plus a digest-bound approval manifest:
Role.application, Role.birthright, one-birthright invariant, Requestor and existing-role
migration, persistent grantsGeneration and IAM write discipline, effective-access query,
multiple token audiences/application mapping, and canonical application slugs. Every
record names csrm/lms and affected IAM dependencies. Any additional discovered shared
delta joins that same batch before approval. GO and contract approval are independent.
No production schema, JDL, specification or shared config edit occurs before approval.

## Validation Architecture

Existing backend node:test, strict compilation, CSRM Vitest/typecheck and Playwright
are sufficient. Plan 01-01 creates unit tests for fixture safety, actual SQL attribution,
percentiles and report completeness, plus one smoke pair. Subsequent plans add real
database migration/concurrency, population isolation, lifecycle invalidation, two-cache
revocation race, signed-token binding and effective-access contract tests. The unchanged
CSRM authorization matrix remains the regression oracle. See 01-VALIDATION.md for the
task map and 01-RUNBOOK.md for exact commands and evidence ownership.

## Boundaries and unresolved measured facts

Installed package manifests pin backend 5.51.0, but table/data behavior after unregistering
a type is deliberately unclaimed until the disposable step-2 probe. Query counts, startup,
build, memory and latency remain unmeasured. Phase 8 web figures are historical context,
not proof this revision passes. An unavailable PostgreSQL concurrency check remains an
execution prerequisite; do not infer it from SQLite. No external lookup is necessary to
plan these local probes and no third-party source has been treated as measured evidence.

Phase ordering is deliberately gate-first: benchmark, complete contract batch, then the
nine remaining numbered steps. Eleven plans preserve the adopted phase boundary. The
default tracer is the existing loader → driver-query counter → generated pending report;
it does not justify introducing production migration code before GO.
