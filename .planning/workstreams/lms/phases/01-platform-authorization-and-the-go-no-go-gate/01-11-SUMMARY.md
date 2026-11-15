---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "11"
workstream: lms
status: complete (operator decision A, 2026-10-22)
standing_gate: passed at 8f53cfdb (see "Standing gate")
adr_0007: Accepted 2026-10-22 (operator decision A; see "Operator decision")
revision: 8f53cfdb0a9245713bc20ef0804a404388fe43df
---

# Plan 01-11: step 10 re-measure, standing gate and ADR 0007

Run on 2026-10-22 on the measured host (12th Gen Intel i7-1265U, 31.8 GiB, Windows 11), each long run sequential with no dev server, build or other job running and idle sleep blocked for its whole duration.

## Benchmark (frozen harness, both catalogue conditions, full mode, quiet host attested)

Three after-runs were made. The report snapshots for `p1-after` and `p1-after-3` are appended to `docs/performance/lms-go-no-go.md`; the operator decision block is unchanged. Raw evidence: `apps/backend/.tmp/lms-benchmark/<run-id>/` (git-ignored, digest-bound manifests).

| Run | Revision | Purpose | Outcome |
| --- | --- | --- | --- |
| `p1-after` | `a5032d3e` | first re-measure | cold miss 23/25 statements (12/14 before); `/me/access` two loader evaluations per request; condition 1 not met |
| `p1-after-2` | `8f53cfdb` | after the loader optimisation | counts met; base-catalogue latency inverted against synthetic (Jane 8.88 ms base vs 5.70 ms synthetic) right after a 98-minute backend suite, judged noisy and repeated |
| `p1-after-3` | `8f53cfdb` | repeat on a quiet host | the evidence below |

The optimisation (`8f53cfdb`): grant reads moved from the document service (BEGIN/SELECT/COMMIT per read on SQLite) to the query engine (all five grant types have draft and publish and i18n off, so the rows are the same); the admission's account row feeds the fill, so the user is no longer read twice; the `/me/access` handler reuses the matching policy admission held on symbol-keyed server request state. Every admission still reads the account, and a miss still re-reads it after loading. Its root-cause notes are in `01-11-LOADER-OPTIMISATION.md`.

### `admitEffectiveGrants`, `p1-before` (uncached loader) against `p1-after-3`

| Condition | Actor | Path | SQL before → after | ms p50 before → after | ms p95 before → after |
| --- | --- | --- | ---: | ---: | ---: |
| base | Jane | fresh / cold miss | 12 → 10 | 4.92 → 6.15 | 9.05 → 9.78 |
| base | Jane | warm / warm hit | 12 → 1 | 4.65 → 0.18 | 8.56 → 0.63 |
| base | Bob | fresh / cold miss | 14 → 12 | 9.89 → 10.04 | 16.51 → 18.46 |
| base | Bob | warm / warm hit | 14 → 1 | 9.94 → 0.17 | 17.12 → 0.61 |
| synthetic | Jane | fresh / cold miss | 12 → 10 | 5.77 → 4.80 | 10.53 → 9.81 |
| synthetic | Jane | warm / warm hit | 12 → 1 | 5.32 → 0.19 | 9.35 → 0.60 |
| synthetic | Bob | fresh / cold miss | 14 → 12 | 23.13 → 9.54 | 36.51 → 19.49 |
| synthetic | Bob | warm / warm hit | 14 → 1 | 22.76 → 0.17 | 34.58 → 0.56 |

Repeated-in-request matches warm hit (1 statement, under 0.3 ms p50) in both conditions.

### HTTP frozen reads, `p1-after-3`

| Condition | Operation | ms p50 (before) | ms p95 (before) | loader calls per request | loader SQL p50 (before) |
| --- | --- | ---: | ---: | ---: | ---: |
| base | `GET /api/v1/me/access` | 15.24 (16.40) | 20.69 (33.63) | 1 (2) | 1 (24) |
| base | `GET /api/v1/my_requests` | 23.85 (16.57) | 36.50 (35.33) | 1 | 1 (12) |
| base | `GET /api/v1/risks` | 15.86 (28.23) | 28.93 (40.55) | 1 | 1 (14) |
| synthetic | `GET /api/v1/me/access` | 15.04 (16.63) | 20.64 (34.49) | 1 (2) | 1 (24) |
| synthetic | `GET /api/v1/my_requests` | 18.65 (26.04) | 39.81 (38.13) | 1 | 1 (12) |
| synthetic | `GET /api/v1/risks` | 16.05 (33.61) | 31.12 (55.66) | 1 | 1 (14) |

### Against the operator's GO conditions (`docs/performance/lms-go-no-go.md`)

1. **Not fully met.** Fewer loader statements per call on every path: met (cold 10/12 against 12/14; warm 1). `/me/access` at one loader evaluation per request: met. Bob's loader cost at or below p50 9.89 ms and p95 16.51 ms: met on the warm and repeated paths (0.17 ms / 0.61 ms), **not met on the cold-miss path**: 10.04 / 18.46 ms (base) and 9.54 / 19.49 ms (synthetic). A cold miss happens on the first protected call per user and application on each node, after any catalogue write (which clears the cache) and after the 60 s TTL.
2. **Met for the synthetic catalogue:** `/my_requests` falls from 26.04 to 18.65 ms p50, explained by the cache and the scoped loader (loader SQL 12 → 1). **Disclosed, not explained:** under the base catalogue `/my_requests` p50 is 23.85 ms against 16.57 before and 16.60 at `p1-after`, with its non-loader SQL unchanged (20 statements) and p95 about flat (36.50 against 35.33). It did not reproduce at `p1-after`; it is reported for the operator, not claimed as noise.
3. **Recorded:** boot to health with 50 synthetic types is in the snapshot tables; boot growth is re-measured with the real LMS types in Phase 3.
4. **Met** (Step 0 attempt 4, before 01-03).

## Standing gate at `8f53cfdb`

| Check | Command | Exit | Result |
| --- | --- | ---: | --- |
| Backend suite | `pnpm --dir apps/backend test` | 0 | full suite green, CSRM authorization matrix unchanged |
| CSRM typecheck | `pnpm --dir apps/csrm typecheck` | 0 | clean |
| CSRM unit | `pnpm --dir apps/csrm test --maxWorkers=6` | 0 | 6,461 / 6,461 in 248 files |
| Contract | `pnpm --dir apps/csrm api:check` | 0 | clean |
| CSRM E2E | `pnpm --dir apps/csrm test:e2e` | 1 | 264 passed, 2 failed, 2 did not run, 4 skipped: `design-system-conformance.spec.ts:821` (desktop) and `request-attachments.spec.ts:1068` (mobile; the known first-use condition in STATE.md) |
| CSRM E2E rerun of both | `pnpm --dir apps/csrm exec playwright test e2e/design-system-conformance.spec.ts:821 e2e/request-attachments.spec.ts:1068` | 0 | 3 passed |
| Phase 8 performance | `pnpm --filter @csrm/web test:e2e --project=desktop e2e/performance.spec.ts` | 0 | 11 / 11 within budget (attempt after `p1-after-3`; two earlier attempts at this revision missed the harness's 600 s web-server start, recorded as INCOMPLETE web evidence for `p1-after-2`) |
| PostgreSQL 16 proofs | see "PostgreSQL" | 0 | 15 / 15 |

Also at `a5032d3e`: backend 2,658 passed / 1 failed (the pinned-contract digest, fixed in `98dc3bbc` to admit exactly the record 6 delta), Phase 8 11/11, CSRM unit 6,461/6,461, E2E 268 passed.

## PostgreSQL

At `8f53cfdb`, against the `iam_pg_gate` service (PostgreSQL 16, tmpfs, compose profile `iam-pg-gate`) started for the run with throwaway credentials held only in the shell, in a newly created `iam_pg_gate_lms_<hex>` database, the container removed afterwards and the credentials absent from the log:

`node --test --test-concurrency=1 --test-timeout=900000` over `lms-grant-revocation.integration`, `lms-birthright-postgres.integration`, `lms-role-migration*`, `lms-application-slugs*` and `lms-effective-grants.integration`: 15 passed, 0 failed, 0 skipped, exit 0. This covers the 01-07 two-instance disable and admission proof (owed since 01-07), both 01-05i birthright races and the boot refusals, the record 1/2/4/5 migrations and the record 8 slug cases, on the optimised loader.

## Fixes made during this plan

- `a5032d3e` (test harness): `bootDisposableStrapi` waits for the pool to go idle before destroying an instance. Strapi emits each document event from an un-awaited post-commit callback that reloads the entry; destroying right after a seeded boot stranded that query on PostgreSQL, failing `lms-role-migration` and `lms-birthright-postgres` with an unhandled `KnexTimeoutError` after their assertions had passed.
- `98dc3bbc` (test): the existing-contract digest admits exactly the approved record 6 delta to `GET /me/access`.
- `8f53cfdb` (loader): above.
- Local only: 49 kept Playwright harness directories and 31 kept harness databases (git-ignored debugging leftovers of failed runs) were deleted after the Phase 8 harness twice missed its start limit; the next attempt started normally.

## Live token check (development realm)

On 2026-10-22 the local `idp` Keycloak (26.6.1) was restarted on a fresh `keycloak_data` volume so that `docker/keycloak/import/idambox-realm.json` imported with the `idambox-lms` client, then stopped again. A real authorization-code sign-in with S256 PKCE as the fixture user `jane.doe`, for each client, followed by the compiled `createApplicationAccessTokenVerifier` against the realm's live JWKS (secrets and tokens were never printed):

| Client | Access-token claims | Multi-client binding (`idambox-csrm,idambox-lms`) | Legacy single-client (`idambox-csrm`) |
| --- | --- | --- | --- |
| `idambox-lms` | `aud` and `azp` `idambox-lms`, `typ` Bearer, `sub` 5d0f…5e01 | `{ clientId: idambox-lms, application: lms }` | refused (`JWTClaimValidationFailed`) |
| `idambox-csrm` | `aud` and `azp` `idambox-csrm`, `typ` Bearer, `sub` 5d0f…5e01 | `{ clientId: idambox-csrm, application: csrm }` | `{ application: csrm }` |

The cross-application refusals that follow from this binding (an LMS-bound caller on a CSRM route, a CSRM-bound caller on an LMS route) are covered by `lms-token-binding.integration` and `lms-effective-access.integration`.

## Operator decision

**Decision A, by operator vanbui on 2026-10-22:** accept ADR 0007 now, judging GO condition 1 by the per-request cost, with the cold-miss latency recorded in the ADR as an accepted limit, and close Phase 1. ADR 0007 is Accepted on that basis; implementation acceptance is recorded separately from the baseline GO in `docs/performance/lms-go-no-go.md`.

The options as they were put:

Before the decision, ADR 0007 stayed **Proposed**. GO condition 1's latency figures are met on the warm and repeated paths and missed on the cold-miss path (p50 10.04 against 9.89 ms base; p95 18.46 and 19.49 against 16.51 ms), and the base-catalogue `/my_requests` p50 rise is unexplained. Options:

- **A. Accept with the cold path disclosed.** Treat condition 1 as met by the per-request cost (one loader call, 1 statement, under 1 ms on a hit) and record the cold-miss cost and the TTL/catalogue-write conditions that produce it as accepted limits in ADR 0007.
- **B. Hold for another optimisation round** on the cold path (the remaining two transaction-control statements come from the unchanged registered-source-service read) and re-examine base `/my_requests`, then re-measure.
- **C. Re-measure only**, on the assumption that the base `/my_requests` figure and the cold p95 are host variance, before deciding.

Recommendation: **B then A.** The source-service read is the clearest remaining cost and can move to the query engine like the others; re-measuring after it tells noise from regression for `/my_requests` at the same time.
