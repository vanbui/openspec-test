# LMS go/no-go evidence

Decision: GO

- Operator: vanbui
- Decision date: 2026-10-21
- Approved conditions:
  1. Step 10 shows Bob's CSRM loader cost at or below the base figure (p50 ≤ 9.89 ms, p95 ≤ 16.51 ms, on
     comparable hardware) with fewer loader statements per call, and `/me/access` at one loader evaluation or
     fewer per request.
  2. Step 10 re-examines the `/api/v1/my_requests` rise under the synthetic catalogue. An unexplained
     regression there blocks ADR 0007 acceptance.
  3. The boot-time growth is accepted for this milestone and re-measured in step 10 and Phase 3 with the real
     LMS types. If real LMS adds more than about 10 s to boot, it is recorded as a concern for the operator.
  4. The Step 0 CSRM E2E baseline is green on a quiet, awake host before any plan changes shared backend code
     (01-03 onward).
- Measured revision: d50b7dd39a476e0000e327e5b9d820fcdca5cc8f
- Evidence digest: 96e0d30f5f75541ccffa8e6327b000d6a52b203ec21c546e84813639cc9e8e83

Only an operator edits the decision fields above. The generator appends evidence snapshots below and never
records GO, NO-GO or implementation acceptance. Only an explicit operator GO on the decision line, naming
operator, date, conditions, measured revision and evidence digest, unlocks plan 01-02 (01-RUNBOOK.md,
"Blocking approvals"). NO-GO, PENDING, missing or ambiguous entries stop the migration. A passing budget is
not a decision.

## Evidence snapshot 2026-10-20T11:36:28.012Z

Snapshot key: 661141ca8730b555a93d2c2c19d527181776e6b8ac2561f2fbe8afd59cab5705
Before run: p1-smoke; after run: PENDING. Operator decision: not assigned by the report generator.

### Frozen reads and fixtures

- `GET:/api/v1/me/access` as jane.doe@idambox.com, no query; assertion access
- `GET:/api/v1/my_requests` as jane.doe@idambox.com, no query; assertion own-requests, fixture RAR-E2E-NAV-OWNER-001
- `GET:/api/v1/risks` as bob.doe@idambox.com, no query; assertion risks, fixture RSK-DEV-MUTABLE-001
- Seeds (identical in both conditions): seed-csrm-data, seed-assessment-workflow (RiskType reference data), seed-assessment-navigation-lifecycle, seed-risk-register-workflow; generated documentIds are resolved per run from stable keys.

### Protocol

- units: latency and wall time in milliseconds (performance.now, monotonic); memory in MiB (1 MiB = 1048576 bytes)
- percentile: nearest rank: sorted ascending, p-th value is sorted[ceil(p * n) - 1]; p50 and p95
- compile: compileMs: TypeScript server compilation of the fresh runtime copy (compileStrapi) in its own child process, reported separately
- boot: bootMs: in a fresh process booting the compiled dist (as strapi start does): createStrapi -> register -> bootstrap -> loopback listen -> first successful GET /_health; administration boot mode (no automatic seeds or workers); fixture seeding excluded
- build: buildMs: clean admin build (strapi build) of the fresh runtime copy, wall time of the build command
- memory: backend child process RSS via process.memoryUsage.rss() sampled every 50 ms from createStrapi; excludes descendant processes; includes the in-process HTTP client; steadyRssMiB = median of samples taken after the first warm-up phase finished; peakRssMiB = maximum sample (seeding included); bootPeakRssMiB = maximum up to and including a sample taken at health; the measuring process never runs the TypeScript compiler
- buildMemory: peak RSS of the admin build root process only (descendants excluded), sampled every 50 ms by a preload; null when unavailable (reported INCOMPLETE)
- loader: direct calls of the compiled loadEffectiveGrants exported by the disposable backend, with SQL counted per invocation
- loaderPaths: cold/miss (cache reset before each call), warm/hit (cache primed by a previous request) and repeated-in-one-request (primed earlier in the same request); the baseline has no cache so the three are labelled uncached-*
- http: client wall time from fetch start to fully read body over loopback (validation outside the timed interval); per request: each loader invocation counted separately, identity resolution counted separately, and all other statements as outside-loader
- full: 5 fresh boot/build repetitions per condition, 20 warm-ups, 200 measured calls per actor/operation/path
- smoke: 1 boot per condition, no admin build, 2 warm-ups, 5 samples (never evidence)
- SQL rule: source: knex "query" event on strapi.db.connection: one event per statement dispatched to the driver; includes: nested population, source-service reads, generation reads and transaction-control statements (flagged transactionControl); excludes: statements outside a measured context (seeding, setup) and statements of nested measured contexts; retained: query id (knex __knexQueryUid, or a generated id when knex supplies none), transactionControl, inTransaction; late: statements issued in a measured context after its call settled are counted in "late", never in roundTrips
- The brief's estimated 8-10 round trips is an estimate, never a measurement.

### Before (baseline): p1-smoke

> **SMOKE RUN: NOT MEASUREMENT EVIDENCE.** These figures prove wiring, attribution and populated responses only.
> They cannot satisfy the go/no-go gate and must not be quoted as baseline measurements.

Evidence status: INCOMPLETE

- INCOMPLETE: Smoke run: correctness evidence only, never measurement evidence
- INCOMPLETE: Quiet host not attested (busy or unattested host)
- INCOMPLETE: Unchanged web performance evidence missing or incomplete
- INCOMPLETE: base: 1 of 5 fresh repetitions
- INCOMPLETE: base: clean admin build missing or failed
- INCOMPLETE: base: admin build root-process peak RSS unavailable
- INCOMPLETE: base: loader samples incomplete
- INCOMPLETE: base: HTTP samples incomplete
- INCOMPLETE: synthetic: 1 of 5 fresh repetitions
- INCOMPLETE: synthetic: clean admin build missing or failed
- INCOMPLETE: synthetic: admin build root-process peak RSS unavailable
- INCOMPLETE: synthetic: loader samples incomplete
- INCOMPLETE: synthetic: HTTP samples incomplete

- Stage/mode/catalogue: before / smoke / both; status success
- Revision: c660eaca921efa8ebcdf3ec29c8cc73a01c64d2b; source tree digest 47b9722ca681cdf94ff42b9219158a61dc75dcb47b211a0b05f5c88a24de1d6d
- Started 2026-10-20T11:33:00.447Z; finished 2026-10-20T11:36:19.780Z
- Host: 12th Gen Intel(R) Core(TM) i7-1265U x12, 31.8 GiB RAM, Windows_NT 10.0.26200 (x64)
- Quiet host attested: NO; idle CPU samples: 74.8% at 2026-10-20T11:33:01.563Z, 88.1% at 2026-10-20T11:36:19.780Z
- Versions: Node v24.21.0; pnpm@11.24.0 (packageManager field); @strapi/strapi 5.51.0; SQLite via better-sqlite3 (runtime sqlite_version() recorded per repetition); SQLite 3.51.3
- Flags: NODE_ENV=development, CSRM_ENVIRONMENT=development, CSRM_DEV_IDENTITY=true, DATABASE_CLIENT=sqlite, IDAMBOX_KEYCLOAK_PROVISIONING=false, IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=false, IDAMBOX_KEYCLOAK_SYNC_ENABLED=false, IDAMBOX_SEED_CORE=false, IDAMBOX_SEED_IAM=false, IDAMBOX_SEED_CSRM=false, IDAMBOX_SEED_LMS=false, IDAMBOX_APP_LMS_ENABLED=false, identityTransport=full-access API token plus x-csrm-dev-identity header (development identity middleware)
- Fixture digest (logical CSRM fixtures): f55bb7ada8ba5583c65277229ae851b32d12fd261ece3d8361cbabd4ef30aebf; synthetic catalogue digest: 12566d4ca755f0d0b1159018fbf9859c1bb9db95acdc4173f25d334f13f9ac0f
- Synthetic catalogue: 50 generated content types, 50 Functions, 500 FunctionAPIs on lms-benchmark-second-application; second-application role holders bob.doe@idambox.com, cross.application@example.test
- Adapter: none (current two-argument loader, uncached)
- Commands: `node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=smoke --run-id=p1-smoke` exit 0
- Raw evidence: `apps/backend/.tmp/lms-benchmark/p1-smoke/` (manifest.json and 8 digest-bound raw files)

#### base

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 1 | 20731.15 | 20731.15 | 20731.15–20731.15 |
| Boot to health, ms | 1 | 13982.38 | 13982.38 | 13982.38–13982.38 |
| Clean admin build, ms | 0 | INCOMPLETE | INCOMPLETE | INCOMPLETE |
| Admin build root-process peak RSS, MiB | 0 | INCOMPLETE | INCOMPLETE | INCOMPLETE |
| Backend steady RSS, MiB | 1 | 614.6 | 614.6 | 614.6–614.6 |
| Backend peak RSS (seeding included), MiB | 1 | 617.3 | 617.3 | 617.3–617.3 |
| Backend boot peak RSS, MiB | 1 | 415.0 | 415.0 | 415.0–415.0 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | uncached-fresh | 5 | 4.03 | 4.21 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-warm | 5 | 3.94 | 4.56 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-repeated-in-request | 5 | 4.64 | 7.03 | 12 | 12 | 12–12 | 6 |
| bob.doe@idambox.com | uncached-fresh | 5 | 11.43 | 12.66 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-warm | 5 | 12.11 | 17.47 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-repeated-in-request | 5 | 13.16 | 17.04 | 14 | 14 | 14–14 | 6 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 5 | 16.34 | 28.50 | 2 | 24 | 24 | 3 | 4 | 4 | 31 |
| GET:/api/v1/my_requests | 5 | 16.19 | 30.40 | 1 | 12 | 12 | 3 | 20 | 20 | 35 |
| GET:/api/v1/risks | 5 | 30.28 | 40.15 | 1 | 14 | 14 | 3 | 13 | 13 | 30 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

#### synthetic

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 1 | 20748.96 | 20748.96 | 20748.96–20748.96 |
| Boot to health, ms | 1 | 30990.76 | 30990.76 | 30990.76–30990.76 |
| Clean admin build, ms | 0 | INCOMPLETE | INCOMPLETE | INCOMPLETE |
| Admin build root-process peak RSS, MiB | 0 | INCOMPLETE | INCOMPLETE | INCOMPLETE |
| Backend steady RSS, MiB | 1 | 498.6 | 498.6 | 498.6–498.6 |
| Backend peak RSS (seeding included), MiB | 1 | 501.2 | 501.2 | 501.2–501.2 |
| Backend boot peak RSS, MiB | 1 | 456.1 | 456.1 | 456.1–456.1 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | uncached-fresh | 5 | 4.95 | 7.46 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-warm | 5 | 5.33 | 6.79 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-repeated-in-request | 5 | 5.33 | 5.65 | 12 | 12 | 12–12 | 6 |
| bob.doe@idambox.com | uncached-fresh | 5 | 24.87 | 25.93 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-warm | 5 | 24.15 | 26.62 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-repeated-in-request | 5 | 23.88 | 25.21 | 14 | 14 | 14–14 | 6 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 5 | 17.04 | 20.80 | 2 | 24 | 24 | 3 | 4 | 4 | 31 |
| GET:/api/v1/my_requests | 5 | 19.17 | 21.64 | 1 | 12 | 12 | 3 | 20 | 20 | 35 |
| GET:/api/v1/risks | 5 | 33.57 | 43.94 | 1 | 14 | 14 | 3 | 13 | 13 | 30 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

### After (implementation)

PENDING: no run supplied.

### Web standing gate

Unchanged `apps/csrm/e2e/performance.spec.ts` on its production-build runtime; five samples per route; median budgets 300000 delivered JS bytes (route overrides 500000 questionnaire, 460000 review), 500 ms TTFB, 2500 ms LCP. A breach blocks completion.

- p1-smoke: PENDING. No web record captured. Command: `pnpm --filter @idambox/csrm test:e2e --project=desktop e2e/performance.spec.ts`, then capture-web.

### Boot, build and memory tradeoffs

Reported for operator judgment only; no numeric startup, build or memory ceiling is set. Compare the base and synthetic tables above.

### Deltas and implementation acceptance

PENDING: no after-implementation run supplied. Deltas and implementation acceptance remain PENDING.


## Evidence snapshot 2026-10-20T12:17:02.213Z

Snapshot key: 96e0d30f5f75541ccffa8e6327b000d6a52b203ec21c546e84813639cc9e8e83
Before run: p1-before; after run: PENDING. Operator decision: not assigned by the report generator.

### Frozen reads and fixtures

- `GET:/api/v1/me/access` as jane.doe@idambox.com, no query; assertion access
- `GET:/api/v1/my_requests` as jane.doe@idambox.com, no query; assertion own-requests, fixture RAR-E2E-NAV-OWNER-001
- `GET:/api/v1/risks` as bob.doe@idambox.com, no query; assertion risks, fixture RSK-DEV-MUTABLE-001
- Seeds (identical in both conditions): seed-csrm-data, seed-assessment-workflow (RiskType reference data), seed-assessment-navigation-lifecycle, seed-risk-register-workflow; generated documentIds are resolved per run from stable keys.

### Protocol

- units: latency and wall time in milliseconds (performance.now, monotonic); memory in MiB (1 MiB = 1048576 bytes)
- percentile: nearest rank: sorted ascending, p-th value is sorted[ceil(p * n) - 1]; p50 and p95
- compile: compileMs: TypeScript server compilation of the fresh runtime copy (compileStrapi) in its own child process, reported separately
- boot: bootMs: in a fresh process booting the compiled dist (as strapi start does): createStrapi -> register -> bootstrap -> loopback listen -> first successful GET /_health; administration boot mode (no automatic seeds or workers); fixture seeding excluded
- build: buildMs: clean admin build (strapi build) of the fresh runtime copy, wall time of the build command
- memory: backend child process RSS via process.memoryUsage.rss() sampled every 50 ms from createStrapi; excludes descendant processes; includes the in-process HTTP client; steadyRssMiB = median of samples taken after the first warm-up phase finished; peakRssMiB = maximum sample (seeding included); bootPeakRssMiB = maximum up to and including a sample taken at health; the measuring process never runs the TypeScript compiler
- buildMemory: peak RSS of the admin build root process only (descendants excluded), sampled every 50 ms by a preload; null when unavailable (reported INCOMPLETE)
- loader: direct calls of the compiled loadEffectiveGrants exported by the disposable backend, with SQL counted per invocation
- loaderPaths: cold/miss (cache reset before each call), warm/hit (cache primed by a previous request) and repeated-in-one-request (primed earlier in the same request); the baseline has no cache so the three are labelled uncached-*
- http: client wall time from fetch start to fully read body over loopback (validation outside the timed interval); per request: each loader invocation counted separately, identity resolution counted separately, and all other statements as outside-loader
- full: 5 fresh boot/build repetitions per condition, 20 warm-ups, 200 measured calls per actor/operation/path
- smoke: 1 boot per condition, no admin build, 2 warm-ups, 5 samples (never evidence)
- SQL rule: source: knex "query" event on strapi.db.connection: one event per statement dispatched to the driver; includes: nested population, source-service reads, generation reads and transaction-control statements (flagged transactionControl); excludes: statements outside a measured context (seeding, setup) and statements of nested measured contexts; retained: query id (knex __knexQueryUid, or a generated id when knex supplies none), transactionControl, inTransaction; late: statements issued in a measured context after its call settled are counted in "late", never in roundTrips
- The brief's estimated 8-10 round trips is an estimate, never a measurement.

### Before (baseline): p1-before

Evidence status: COMPLETE (subject to operator review)


- Stage/mode/catalogue: before / full / both; status success
- Revision: d50b7dd39a476e0000e327e5b9d820fcdca5cc8f; source tree digest 47b9722ca681cdf94ff42b9219158a61dc75dcb47b211a0b05f5c88a24de1d6d
- Started 2026-10-20T11:40:23.461Z; finished 2026-10-20T12:12:40.897Z
- Host: 12th Gen Intel(R) Core(TM) i7-1265U x12, 31.8 GiB RAM, Windows_NT 10.0.26200 (x64)
- Quiet host attested: yes; idle CPU samples: 73.2% at 2026-10-20T11:40:24.590Z, 55.1% at 2026-10-20T12:12:40.896Z
- Versions: Node v24.21.0; pnpm@11.24.0 (packageManager field); @strapi/strapi 5.51.0; SQLite via better-sqlite3 (runtime sqlite_version() recorded per repetition); SQLite 3.51.3
- Flags: NODE_ENV=development, CSRM_ENVIRONMENT=development, CSRM_DEV_IDENTITY=true, DATABASE_CLIENT=sqlite, IDAMBOX_KEYCLOAK_PROVISIONING=false, IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=false, IDAMBOX_KEYCLOAK_SYNC_ENABLED=false, IDAMBOX_SEED_CORE=false, IDAMBOX_SEED_IAM=false, IDAMBOX_SEED_CSRM=false, IDAMBOX_SEED_LMS=false, IDAMBOX_APP_LMS_ENABLED=false, identityTransport=full-access API token plus x-csrm-dev-identity header (development identity middleware)
- Fixture digest (logical CSRM fixtures): f55bb7ada8ba5583c65277229ae851b32d12fd261ece3d8361cbabd4ef30aebf; synthetic catalogue digest: 12566d4ca755f0d0b1159018fbf9859c1bb9db95acdc4173f25d334f13f9ac0f
- Synthetic catalogue: 50 generated content types, 50 Functions, 500 FunctionAPIs on lms-benchmark-second-application; second-application role holders bob.doe@idambox.com, cross.application@example.test
- Adapter: none (current two-argument loader, uncached)
- Commands: `node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=full --run-id=p1-before --quiet-host=attested` exit 0
- Raw evidence: `apps/backend/.tmp/lms-benchmark/p1-before/` (manifest.json and 40 digest-bound raw files)

#### base

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 5 | 20402.69 | 25376.46 | 19661.82–25376.46 |
| Boot to health, ms | 5 | 13776.36 | 15757.53 | 13580.64–15757.53 |
| Clean admin build, ms | 5 | 47128.43 | 86253.51 | 44949.54–86253.51 |
| Admin build root-process peak RSS, MiB | 5 | 1908.3 | 1949.4 | 1825.9–1949.4 |
| Backend steady RSS, MiB | 5 | 773.6 | 858.0 | 566.9–858.0 |
| Backend peak RSS (seeding included), MiB | 5 | 774.7 | 860.2 | 578.1–860.2 |
| Backend boot peak RSS, MiB | 5 | 413.2 | 417.4 | 401.2–417.4 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | uncached-fresh | 1000 | 4.92 | 9.05 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-warm | 1000 | 4.65 | 8.56 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-repeated-in-request | 1000 | 4.59 | 9.06 | 12 | 12 | 12–12 | 6 |
| bob.doe@idambox.com | uncached-fresh | 1000 | 9.89 | 16.51 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-warm | 1000 | 9.94 | 17.12 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-repeated-in-request | 1000 | 9.79 | 16.41 | 14 | 14 | 14–14 | 6 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 1000 | 16.40 | 33.63 | 2 | 24 | 24 | 3 | 4 | 4 | 31 |
| GET:/api/v1/my_requests | 1000 | 16.57 | 35.33 | 1 | 12 | 12 | 3 | 20 | 20 | 35 |
| GET:/api/v1/risks | 1000 | 28.23 | 40.55 | 1 | 14 | 14 | 3 | 13 | 13 | 30 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

#### synthetic

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 5 | 20441.71 | 20797.83 | 19489.11–20797.83 |
| Boot to health, ms | 5 | 31604.00 | 34549.91 | 31552.47–34549.91 |
| Clean admin build, ms | 5 | 48598.07 | 49836.24 | 47216.70–49836.24 |
| Admin build root-process peak RSS, MiB | 5 | 1879.1 | 2009.6 | 1774.4–2009.6 |
| Backend steady RSS, MiB | 5 | 671.9 | 830.0 | 551.8–830.0 |
| Backend peak RSS (seeding included), MiB | 5 | 683.1 | 831.5 | 553.3–831.5 |
| Backend boot peak RSS, MiB | 5 | 454.5 | 457.8 | 449.3–457.8 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | uncached-fresh | 1000 | 5.77 | 10.53 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-warm | 1000 | 5.32 | 9.35 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-repeated-in-request | 1000 | 5.37 | 9.58 | 12 | 12 | 12–12 | 6 |
| bob.doe@idambox.com | uncached-fresh | 1000 | 23.13 | 36.51 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-warm | 1000 | 22.76 | 34.58 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-repeated-in-request | 1000 | 22.69 | 34.45 | 14 | 14 | 14–14 | 6 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 1000 | 16.63 | 34.49 | 2 | 24 | 24 | 3 | 4 | 4 | 31 |
| GET:/api/v1/my_requests | 1000 | 26.04 | 38.13 | 1 | 12 | 12 | 3 | 20 | 20 | 35 |
| GET:/api/v1/risks | 1000 | 33.61 | 55.66 | 1 | 14 | 14 | 3 | 13 | 13 | 30 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

### After (implementation)

PENDING: no run supplied.

### Web standing gate

Unchanged `apps/csrm/e2e/performance.spec.ts` on its production-build runtime; five samples per route; median budgets 300000 delivered JS bytes (route overrides 500000 questionnaire, 460000 review), 500 ms TTFB, 2500 ms LCP. A breach blocks completion.

- p1-before: COMPLETE (attempt 1, exit 0, revision d50b7dd39a476e0000e327e5b9d820fcdca5cc8f, record b261773fa0c1d593e4c84cf653d9a6acfb7c7263877e2a990de889bf0f1996f6, spec 62f3a18434c4beba36f91c5375364a0426516e0745f26751d831b7563a45d863, copy `apps/backend/.tmp/lms-benchmark/p1-before/web/attempt-1-baseline-desktop.json`)

### Boot, build and memory tradeoffs

Reported for operator judgment only; no numeric startup, build or memory ceiling is set. Compare the base and synthetic tables above.

### Deltas and implementation acceptance

PENDING: no after-implementation run supplied. Deltas and implementation acceptance remain PENDING.


## Evidence snapshot 2026-10-22T04:21:05.094Z

Snapshot key: d77c31e7b7b99bfeffa0335cd44c27fafc6f7d50563856d72cc59c79e228fbad
Before run: p1-before; after run: p1-after. Operator decision: not assigned by the report generator.

### Frozen reads and fixtures

- `GET:/api/v1/me/access` as jane.doe@idambox.com, no query; assertion access
- `GET:/api/v1/my_requests` as jane.doe@idambox.com, no query; assertion own-requests, fixture RAR-E2E-NAV-OWNER-001
- `GET:/api/v1/risks` as bob.doe@idambox.com, no query; assertion risks, fixture RSK-DEV-MUTABLE-001
- Seeds (identical in both conditions): seed-csrm-data, seed-assessment-workflow (RiskType reference data), seed-assessment-navigation-lifecycle, seed-risk-register-workflow; generated documentIds are resolved per run from stable keys.

### Protocol

- units: latency and wall time in milliseconds (performance.now, monotonic); memory in MiB (1 MiB = 1048576 bytes)
- percentile: nearest rank: sorted ascending, p-th value is sorted[ceil(p * n) - 1]; p50 and p95
- compile: compileMs: TypeScript server compilation of the fresh runtime copy (compileStrapi) in its own child process, reported separately
- boot: bootMs: in a fresh process booting the compiled dist (as strapi start does): createStrapi -> register -> bootstrap -> loopback listen -> first successful GET /_health; administration boot mode (no automatic seeds or workers); fixture seeding excluded
- build: buildMs: clean admin build (strapi build) of the fresh runtime copy, wall time of the build command
- memory: backend child process RSS via process.memoryUsage.rss() sampled every 50 ms from createStrapi; excludes descendant processes; includes the in-process HTTP client; steadyRssMiB = median of samples taken after the first warm-up phase finished; peakRssMiB = maximum sample (seeding included); bootPeakRssMiB = maximum up to and including a sample taken at health; the measuring process never runs the TypeScript compiler
- buildMemory: peak RSS of the admin build root process only (descendants excluded), sampled every 50 ms by a preload; null when unavailable (reported INCOMPLETE)
- loader: direct calls of the compiled loadEffectiveGrants exported by the disposable backend, with SQL counted per invocation
- loaderPaths: cold/miss (cache reset before each call), warm/hit (cache primed by a previous request) and repeated-in-one-request (primed earlier in the same request); the baseline has no cache so the three are labelled uncached-*
- http: client wall time from fetch start to fully read body over loopback (validation outside the timed interval); per request: each loader invocation counted separately, identity resolution counted separately, and all other statements as outside-loader
- full: 5 fresh boot/build repetitions per condition, 20 warm-ups, 200 measured calls per actor/operation/path
- smoke: 1 boot per condition, no admin build, 2 warm-ups, 5 samples (never evidence)
- SQL rule: source: knex "query" event on strapi.db.connection: one event per statement dispatched to the driver; includes: nested population, source-service reads, generation reads and transaction-control statements (flagged transactionControl); excludes: statements outside a measured context (seeding, setup) and statements of nested measured contexts; retained: query id (knex __knexQueryUid, or a generated id when knex supplies none), transactionControl, inTransaction; late: statements issued in a measured context after its call settled are counted in "late", never in roundTrips
- The brief's estimated 8-10 round trips is an estimate, never a measurement.

### Before (baseline): p1-before

Evidence status: COMPLETE (subject to operator review)


- Stage/mode/catalogue: before / full / both; status success
- Revision: d50b7dd39a476e0000e327e5b9d820fcdca5cc8f; source tree digest 47b9722ca681cdf94ff42b9219158a61dc75dcb47b211a0b05f5c88a24de1d6d
- Started 2026-10-20T11:40:23.461Z; finished 2026-10-20T12:12:40.897Z
- Host: 12th Gen Intel(R) Core(TM) i7-1265U x12, 31.8 GiB RAM, Windows_NT 10.0.26200 (x64)
- Quiet host attested: yes; idle CPU samples: 73.2% at 2026-10-20T11:40:24.590Z, 55.1% at 2026-10-20T12:12:40.896Z
- Versions: Node v24.21.0; pnpm@11.24.0 (packageManager field); @strapi/strapi 5.51.0; SQLite via better-sqlite3 (runtime sqlite_version() recorded per repetition); SQLite 3.51.3
- Flags: NODE_ENV=development, CSRM_ENVIRONMENT=development, CSRM_DEV_IDENTITY=true, DATABASE_CLIENT=sqlite, IDAMBOX_KEYCLOAK_PROVISIONING=false, IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=false, IDAMBOX_KEYCLOAK_SYNC_ENABLED=false, IDAMBOX_SEED_CORE=false, IDAMBOX_SEED_IAM=false, IDAMBOX_SEED_CSRM=false, IDAMBOX_SEED_LMS=false, IDAMBOX_APP_LMS_ENABLED=false, identityTransport=full-access API token plus x-csrm-dev-identity header (development identity middleware)
- Fixture digest (logical CSRM fixtures): f55bb7ada8ba5583c65277229ae851b32d12fd261ece3d8361cbabd4ef30aebf; synthetic catalogue digest: 12566d4ca755f0d0b1159018fbf9859c1bb9db95acdc4173f25d334f13f9ac0f
- Synthetic catalogue: 50 generated content types, 50 Functions, 500 FunctionAPIs on lms-benchmark-second-application; second-application role holders bob.doe@idambox.com, cross.application@example.test
- Adapter: none (current two-argument loader, uncached)
- Commands: `node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=full --run-id=p1-before --quiet-host=attested` exit 0
- Raw evidence: `apps/backend/.tmp/lms-benchmark/p1-before/` (manifest.json and 40 digest-bound raw files)

#### base

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 5 | 20402.69 | 25376.46 | 19661.82–25376.46 |
| Boot to health, ms | 5 | 13776.36 | 15757.53 | 13580.64–15757.53 |
| Clean admin build, ms | 5 | 47128.43 | 86253.51 | 44949.54–86253.51 |
| Admin build root-process peak RSS, MiB | 5 | 1908.3 | 1949.4 | 1825.9–1949.4 |
| Backend steady RSS, MiB | 5 | 773.6 | 858.0 | 566.9–858.0 |
| Backend peak RSS (seeding included), MiB | 5 | 774.7 | 860.2 | 578.1–860.2 |
| Backend boot peak RSS, MiB | 5 | 413.2 | 417.4 | 401.2–417.4 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | uncached-fresh | 1000 | 4.92 | 9.05 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-warm | 1000 | 4.65 | 8.56 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-repeated-in-request | 1000 | 4.59 | 9.06 | 12 | 12 | 12–12 | 6 |
| bob.doe@idambox.com | uncached-fresh | 1000 | 9.89 | 16.51 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-warm | 1000 | 9.94 | 17.12 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-repeated-in-request | 1000 | 9.79 | 16.41 | 14 | 14 | 14–14 | 6 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 1000 | 16.40 | 33.63 | 2 | 24 | 24 | 3 | 4 | 4 | 31 |
| GET:/api/v1/my_requests | 1000 | 16.57 | 35.33 | 1 | 12 | 12 | 3 | 20 | 20 | 35 |
| GET:/api/v1/risks | 1000 | 28.23 | 40.55 | 1 | 14 | 14 | 3 | 13 | 13 | 30 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

#### synthetic

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 5 | 20441.71 | 20797.83 | 19489.11–20797.83 |
| Boot to health, ms | 5 | 31604.00 | 34549.91 | 31552.47–34549.91 |
| Clean admin build, ms | 5 | 48598.07 | 49836.24 | 47216.70–49836.24 |
| Admin build root-process peak RSS, MiB | 5 | 1879.1 | 2009.6 | 1774.4–2009.6 |
| Backend steady RSS, MiB | 5 | 671.9 | 830.0 | 551.8–830.0 |
| Backend peak RSS (seeding included), MiB | 5 | 683.1 | 831.5 | 553.3–831.5 |
| Backend boot peak RSS, MiB | 5 | 454.5 | 457.8 | 449.3–457.8 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | uncached-fresh | 1000 | 5.77 | 10.53 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-warm | 1000 | 5.32 | 9.35 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-repeated-in-request | 1000 | 5.37 | 9.58 | 12 | 12 | 12–12 | 6 |
| bob.doe@idambox.com | uncached-fresh | 1000 | 23.13 | 36.51 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-warm | 1000 | 22.76 | 34.58 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-repeated-in-request | 1000 | 22.69 | 34.45 | 14 | 14 | 14–14 | 6 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 1000 | 16.63 | 34.49 | 2 | 24 | 24 | 3 | 4 | 4 | 31 |
| GET:/api/v1/my_requests | 1000 | 26.04 | 38.13 | 1 | 12 | 12 | 3 | 20 | 20 | 35 |
| GET:/api/v1/risks | 1000 | 33.61 | 55.66 | 1 | 14 | 14 | 3 | 13 | 13 | 30 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

### After (implementation): p1-after

Evidence status: COMPLETE (subject to operator review)


- Stage/mode/catalogue: after / full / both; status success
- Revision: a5032d3eb8924b6df4447d901b52f19910f1fbcc; source tree digest d1d82bc4ccac68cd796f9b825988cce32e39595a177e9df5d1d2964f479578e2
- Started 2026-10-22T02:33:14.612Z; finished 2026-10-22T02:59:31.354Z
- Host: 12th Gen Intel(R) Core(TM) i7-1265U x12, 31.8 GiB RAM, Windows_NT 10.0.26200 (x64)
- Quiet host attested: yes; idle CPU samples: 69.5% at 2026-10-22T02:33:15.741Z, 64% at 2026-10-22T02:59:31.354Z
- Versions: Node v24.21.0; pnpm@11.24.0 (packageManager field); @strapi/strapi 5.51.0; SQLite via better-sqlite3 (runtime sqlite_version() recorded per repetition); SQLite 3.51.3
- Flags: NODE_ENV=development, CSRM_ENVIRONMENT=development, CSRM_DEV_IDENTITY=true, DATABASE_CLIENT=sqlite, IDAMBOX_KEYCLOAK_PROVISIONING=false, IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=false, IDAMBOX_KEYCLOAK_SYNC_ENABLED=false, IDAMBOX_SEED_CORE=false, IDAMBOX_SEED_IAM=false, IDAMBOX_SEED_CSRM=false, IDAMBOX_SEED_LMS=false, IDAMBOX_APP_LMS_ENABLED=false, identityTransport=full-access API token plus x-csrm-dev-identity header (development identity middleware)
- Fixture digest (logical CSRM fixtures): f55bb7ada8ba5583c65277229ae851b32d12fd261ece3d8361cbabd4ef30aebf; synthetic catalogue digest: 12566d4ca755f0d0b1159018fbf9859c1bb9db95acdc4173f25d334f13f9ac0f
- Synthetic catalogue: 50 generated content types, 50 Functions, 500 FunctionAPIs on lms-benchmark-second-application; second-application role holders bob.doe@idambox.com, cross.application@example.test
- Adapter: apps/backend/scripts/lms-benchmark/grant-cache-adapter.mjs (9c082a03177391240cefce5b057e5cfc7ec50dd5dc9985ca1e047a1ccca1fb88)
- Commands: `node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=after --catalogue=both --mode=full --run-id=p1-after --quiet-host=attested --adapter=apps/backend/scripts/lms-benchmark/grant-cache-adapter.mjs` exit 0
- Raw evidence: `apps/backend/.tmp/lms-benchmark/p1-after/` (manifest.json and 40 digest-bound raw files)

#### base

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 5 | 19277.24 | 25477.45 | 17124.39–25477.45 |
| Boot to health, ms | 5 | 13551.60 | 15648.64 | 11819.98–15648.64 |
| Clean admin build, ms | 5 | 47716.13 | 109405.36 | 36025.52–109405.36 |
| Admin build root-process peak RSS, MiB | 5 | 1888.1 | 1990.7 | 1804.1–1990.7 |
| Backend steady RSS, MiB | 5 | 786.7 | 835.6 | 658.2–835.6 |
| Backend peak RSS (seeding included), MiB | 5 | 790.1 | 838.8 | 661.2–838.8 |
| Backend boot peak RSS, MiB | 5 | 420.9 | 421.5 | 399.5–421.5 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | cold-miss | 1000 | 7.10 | 12.61 | 23 | 23 | 23–23 | 14 |
| jane.doe@idambox.com | warm-hit | 1000 | 0.44 | 1.00 | 3 | 3 | 3–3 | 2 |
| jane.doe@idambox.com | repeated-in-request | 1000 | 0.42 | 0.98 | 3 | 3 | 3–3 | 2 |
| bob.doe@idambox.com | cold-miss | 1000 | 11.99 | 22.22 | 25 | 25 | 25–25 | 14 |
| bob.doe@idambox.com | warm-hit | 1000 | 0.43 | 0.93 | 3 | 3 | 3–3 | 2 |
| bob.doe@idambox.com | repeated-in-request | 1000 | 0.43 | 0.99 | 3 | 3 | 3–3 | 2 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 1000 | 15.64 | 21.82 | 2 | 6 | 6 | 3 | 4 | 4 | 13 |
| GET:/api/v1/my_requests | 1000 | 16.60 | 38.70 | 1 | 3 | 3 | 3 | 20 | 20 | 26 |
| GET:/api/v1/risks | 1000 | 15.86 | 22.84 | 1 | 3 | 3 | 3 | 13 | 13 | 19 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

#### synthetic

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 5 | 19729.33 | 21313.93 | 12077.16–21313.93 |
| Boot to health, ms | 5 | 26810.39 | 34368.40 | 25101.04–34368.40 |
| Clean admin build, ms | 5 | 43030.81 | 49735.90 | 38856.96–49735.90 |
| Admin build root-process peak RSS, MiB | 5 | 1841.2 | 2109.2 | 1776.0–2109.2 |
| Backend steady RSS, MiB | 5 | 591.0 | 736.3 | 544.6–736.3 |
| Backend peak RSS (seeding included), MiB | 5 | 598.5 | 761.0 | 576.3–761.0 |
| Backend boot peak RSS, MiB | 5 | 457.0 | 458.8 | 433.3–458.8 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | cold-miss | 1000 | 9.08 | 18.37 | 23 | 23 | 23–23 | 14 |
| jane.doe@idambox.com | warm-hit | 1000 | 0.53 | 1.45 | 3 | 3 | 3–3 | 2 |
| jane.doe@idambox.com | repeated-in-request | 1000 | 0.50 | 1.39 | 3 | 3 | 3–3 | 2 |
| bob.doe@idambox.com | cold-miss | 1000 | 15.16 | 27.93 | 25 | 25 | 25–25 | 14 |
| bob.doe@idambox.com | warm-hit | 1000 | 0.49 | 1.12 | 3 | 3 | 3–3 | 2 |
| bob.doe@idambox.com | repeated-in-request | 1000 | 0.47 | 1.07 | 3 | 3 | 3–3 | 2 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 1000 | 15.70 | 21.62 | 2 | 6 | 6 | 3 | 4 | 4 | 13 |
| GET:/api/v1/my_requests | 1000 | 16.67 | 35.13 | 1 | 3 | 3 | 3 | 20 | 20 | 26 |
| GET:/api/v1/risks | 1000 | 16.08 | 29.91 | 1 | 3 | 3 | 3 | 13 | 13 | 19 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

### Web standing gate

Unchanged `apps/csrm/e2e/performance.spec.ts` on its production-build runtime; five samples per route; median budgets 300000 delivered JS bytes (route overrides 500000 questionnaire, 460000 review), 500 ms TTFB, 2500 ms LCP. A breach blocks completion.

- p1-before: COMPLETE (attempt 1, exit 0, revision d50b7dd39a476e0000e327e5b9d820fcdca5cc8f, record b261773fa0c1d593e4c84cf653d9a6acfb7c7263877e2a990de889bf0f1996f6, spec 62f3a18434c4beba36f91c5375364a0426516e0745f26751d831b7563a45d863, copy `apps/backend/.tmp/lms-benchmark/p1-before/web/attempt-1-baseline-desktop.json`)
- p1-after: COMPLETE (attempt 1, exit 0, revision a5032d3eb8924b6df4447d901b52f19910f1fbcc, record 8945c884c0c24d0379b4c88eccbdfe86644b82ade6814bd66d62cc5fca60edcf, spec 62f3a18434c4beba36f91c5375364a0426516e0745f26751d831b7563a45d863, copy `apps/backend/.tmp/lms-benchmark/p1-after/web/attempt-1-baseline-desktop.json`)

### Boot, build and memory tradeoffs

Reported for operator judgment only; no numeric startup, build or memory ceiling is set. Compare the base and synthetic tables above.

### Deltas and implementation acceptance

Equivalent workloads only; a warm comparison never stands in for a cold one.

| Condition | Actor | Before path | After path | SQL p50 before | SQL p50 after | ms p50 before | ms p50 after |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| base | jane.doe@idambox.com | uncached-fresh | cold-miss | 12 | 23 | 4.92 | 7.10 |
| base | jane.doe@idambox.com | uncached-warm | warm-hit | 12 | 3 | 4.65 | 0.44 |
| base | jane.doe@idambox.com | uncached-repeated-in-request | repeated-in-request | 12 | 3 | 4.59 | 0.42 |
| base | bob.doe@idambox.com | uncached-fresh | cold-miss | 14 | 25 | 9.89 | 11.99 |
| base | bob.doe@idambox.com | uncached-warm | warm-hit | 14 | 3 | 9.94 | 0.43 |
| base | bob.doe@idambox.com | uncached-repeated-in-request | repeated-in-request | 14 | 3 | 9.79 | 0.43 |
| synthetic | jane.doe@idambox.com | uncached-fresh | cold-miss | 12 | 23 | 5.77 | 9.08 |
| synthetic | jane.doe@idambox.com | uncached-warm | warm-hit | 12 | 3 | 5.32 | 0.53 |
| synthetic | jane.doe@idambox.com | uncached-repeated-in-request | repeated-in-request | 12 | 3 | 5.37 | 0.50 |
| synthetic | bob.doe@idambox.com | uncached-fresh | cold-miss | 14 | 25 | 23.13 | 15.16 |
| synthetic | bob.doe@idambox.com | uncached-warm | warm-hit | 14 | 3 | 22.76 | 0.49 |
| synthetic | bob.doe@idambox.com | uncached-repeated-in-request | repeated-in-request | 14 | 3 | 22.69 | 0.47 |

Implementation acceptance: PENDING operator review. The generator does not accept ADR 0007.


## Evidence snapshot 2026-10-22T09:11:24.981Z

Snapshot key: 71e6cbf2f132cf44c6f9cde66a0138a9fe683d50d639ff7629d965b718e7518f
Before run: p1-before; after run: p1-after-3. Operator decision: not assigned by the report generator.

### Frozen reads and fixtures

- `GET:/api/v1/me/access` as jane.doe@idambox.com, no query; assertion access
- `GET:/api/v1/my_requests` as jane.doe@idambox.com, no query; assertion own-requests, fixture RAR-E2E-NAV-OWNER-001
- `GET:/api/v1/risks` as bob.doe@idambox.com, no query; assertion risks, fixture RSK-DEV-MUTABLE-001
- Seeds (identical in both conditions): seed-csrm-data, seed-assessment-workflow (RiskType reference data), seed-assessment-navigation-lifecycle, seed-risk-register-workflow; generated documentIds are resolved per run from stable keys.

### Protocol

- units: latency and wall time in milliseconds (performance.now, monotonic); memory in MiB (1 MiB = 1048576 bytes)
- percentile: nearest rank: sorted ascending, p-th value is sorted[ceil(p * n) - 1]; p50 and p95
- compile: compileMs: TypeScript server compilation of the fresh runtime copy (compileStrapi) in its own child process, reported separately
- boot: bootMs: in a fresh process booting the compiled dist (as strapi start does): createStrapi -> register -> bootstrap -> loopback listen -> first successful GET /_health; administration boot mode (no automatic seeds or workers); fixture seeding excluded
- build: buildMs: clean admin build (strapi build) of the fresh runtime copy, wall time of the build command
- memory: backend child process RSS via process.memoryUsage.rss() sampled every 50 ms from createStrapi; excludes descendant processes; includes the in-process HTTP client; steadyRssMiB = median of samples taken after the first warm-up phase finished; peakRssMiB = maximum sample (seeding included); bootPeakRssMiB = maximum up to and including a sample taken at health; the measuring process never runs the TypeScript compiler
- buildMemory: peak RSS of the admin build root process only (descendants excluded), sampled every 50 ms by a preload; null when unavailable (reported INCOMPLETE)
- loader: direct calls of the compiled loadEffectiveGrants exported by the disposable backend, with SQL counted per invocation
- loaderPaths: cold/miss (cache reset before each call), warm/hit (cache primed by a previous request) and repeated-in-one-request (primed earlier in the same request); the baseline has no cache so the three are labelled uncached-*
- http: client wall time from fetch start to fully read body over loopback (validation outside the timed interval); per request: each loader invocation counted separately, identity resolution counted separately, and all other statements as outside-loader
- full: 5 fresh boot/build repetitions per condition, 20 warm-ups, 200 measured calls per actor/operation/path
- smoke: 1 boot per condition, no admin build, 2 warm-ups, 5 samples (never evidence)
- SQL rule: source: knex "query" event on strapi.db.connection: one event per statement dispatched to the driver; includes: nested population, source-service reads, generation reads and transaction-control statements (flagged transactionControl); excludes: statements outside a measured context (seeding, setup) and statements of nested measured contexts; retained: query id (knex __knexQueryUid, or a generated id when knex supplies none), transactionControl, inTransaction; late: statements issued in a measured context after its call settled are counted in "late", never in roundTrips
- The brief's estimated 8-10 round trips is an estimate, never a measurement.

### Before (baseline): p1-before

Evidence status: COMPLETE (subject to operator review)


- Stage/mode/catalogue: before / full / both; status success
- Revision: d50b7dd39a476e0000e327e5b9d820fcdca5cc8f; source tree digest 47b9722ca681cdf94ff42b9219158a61dc75dcb47b211a0b05f5c88a24de1d6d
- Started 2026-10-20T11:40:23.461Z; finished 2026-10-20T12:12:40.897Z
- Host: 12th Gen Intel(R) Core(TM) i7-1265U x12, 31.8 GiB RAM, Windows_NT 10.0.26200 (x64)
- Quiet host attested: yes; idle CPU samples: 73.2% at 2026-10-20T11:40:24.590Z, 55.1% at 2026-10-20T12:12:40.896Z
- Versions: Node v24.21.0; pnpm@11.24.0 (packageManager field); @strapi/strapi 5.51.0; SQLite via better-sqlite3 (runtime sqlite_version() recorded per repetition); SQLite 3.51.3
- Flags: NODE_ENV=development, CSRM_ENVIRONMENT=development, CSRM_DEV_IDENTITY=true, DATABASE_CLIENT=sqlite, IDAMBOX_KEYCLOAK_PROVISIONING=false, IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=false, IDAMBOX_KEYCLOAK_SYNC_ENABLED=false, IDAMBOX_SEED_CORE=false, IDAMBOX_SEED_IAM=false, IDAMBOX_SEED_CSRM=false, IDAMBOX_SEED_LMS=false, IDAMBOX_APP_LMS_ENABLED=false, identityTransport=full-access API token plus x-csrm-dev-identity header (development identity middleware)
- Fixture digest (logical CSRM fixtures): f55bb7ada8ba5583c65277229ae851b32d12fd261ece3d8361cbabd4ef30aebf; synthetic catalogue digest: 12566d4ca755f0d0b1159018fbf9859c1bb9db95acdc4173f25d334f13f9ac0f
- Synthetic catalogue: 50 generated content types, 50 Functions, 500 FunctionAPIs on lms-benchmark-second-application; second-application role holders bob.doe@idambox.com, cross.application@example.test
- Adapter: none (current two-argument loader, uncached)
- Commands: `node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=full --run-id=p1-before --quiet-host=attested` exit 0
- Raw evidence: `apps/backend/.tmp/lms-benchmark/p1-before/` (manifest.json and 40 digest-bound raw files)

#### base

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 5 | 20402.69 | 25376.46 | 19661.82–25376.46 |
| Boot to health, ms | 5 | 13776.36 | 15757.53 | 13580.64–15757.53 |
| Clean admin build, ms | 5 | 47128.43 | 86253.51 | 44949.54–86253.51 |
| Admin build root-process peak RSS, MiB | 5 | 1908.3 | 1949.4 | 1825.9–1949.4 |
| Backend steady RSS, MiB | 5 | 773.6 | 858.0 | 566.9–858.0 |
| Backend peak RSS (seeding included), MiB | 5 | 774.7 | 860.2 | 578.1–860.2 |
| Backend boot peak RSS, MiB | 5 | 413.2 | 417.4 | 401.2–417.4 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | uncached-fresh | 1000 | 4.92 | 9.05 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-warm | 1000 | 4.65 | 8.56 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-repeated-in-request | 1000 | 4.59 | 9.06 | 12 | 12 | 12–12 | 6 |
| bob.doe@idambox.com | uncached-fresh | 1000 | 9.89 | 16.51 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-warm | 1000 | 9.94 | 17.12 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-repeated-in-request | 1000 | 9.79 | 16.41 | 14 | 14 | 14–14 | 6 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 1000 | 16.40 | 33.63 | 2 | 24 | 24 | 3 | 4 | 4 | 31 |
| GET:/api/v1/my_requests | 1000 | 16.57 | 35.33 | 1 | 12 | 12 | 3 | 20 | 20 | 35 |
| GET:/api/v1/risks | 1000 | 28.23 | 40.55 | 1 | 14 | 14 | 3 | 13 | 13 | 30 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

#### synthetic

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 5 | 20441.71 | 20797.83 | 19489.11–20797.83 |
| Boot to health, ms | 5 | 31604.00 | 34549.91 | 31552.47–34549.91 |
| Clean admin build, ms | 5 | 48598.07 | 49836.24 | 47216.70–49836.24 |
| Admin build root-process peak RSS, MiB | 5 | 1879.1 | 2009.6 | 1774.4–2009.6 |
| Backend steady RSS, MiB | 5 | 671.9 | 830.0 | 551.8–830.0 |
| Backend peak RSS (seeding included), MiB | 5 | 683.1 | 831.5 | 553.3–831.5 |
| Backend boot peak RSS, MiB | 5 | 454.5 | 457.8 | 449.3–457.8 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | uncached-fresh | 1000 | 5.77 | 10.53 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-warm | 1000 | 5.32 | 9.35 | 12 | 12 | 12–12 | 6 |
| jane.doe@idambox.com | uncached-repeated-in-request | 1000 | 5.37 | 9.58 | 12 | 12 | 12–12 | 6 |
| bob.doe@idambox.com | uncached-fresh | 1000 | 23.13 | 36.51 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-warm | 1000 | 22.76 | 34.58 | 14 | 14 | 14–14 | 6 |
| bob.doe@idambox.com | uncached-repeated-in-request | 1000 | 22.69 | 34.45 | 14 | 14 | 14–14 | 6 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 1000 | 16.63 | 34.49 | 2 | 24 | 24 | 3 | 4 | 4 | 31 |
| GET:/api/v1/my_requests | 1000 | 26.04 | 38.13 | 1 | 12 | 12 | 3 | 20 | 20 | 35 |
| GET:/api/v1/risks | 1000 | 33.61 | 55.66 | 1 | 14 | 14 | 3 | 13 | 13 | 30 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

### After (implementation): p1-after-3

Evidence status: COMPLETE (subject to operator review)


- Stage/mode/catalogue: after / full / both; status success
- Revision: 8f53cfdb0a9245713bc20ef0804a404388fe43df; source tree digest 6055bdb0686a504c81c1ffcaa085a54b1d2bab1ff60a5a103030bee2f4d22177
- Started 2026-10-22T08:29:19.436Z; finished 2026-10-22T09:00:33.300Z
- Host: 12th Gen Intel(R) Core(TM) i7-1265U x12, 31.8 GiB RAM, Windows_NT 10.0.26200 (x64)
- Quiet host attested: yes; idle CPU samples: 55.5% at 2026-10-22T08:29:20.613Z, 24.3% at 2026-10-22T09:00:33.299Z
- Versions: Node v24.21.0; pnpm@11.24.0 (packageManager field); @strapi/strapi 5.51.0; SQLite via better-sqlite3 (runtime sqlite_version() recorded per repetition); SQLite 3.51.3
- Flags: NODE_ENV=development, CSRM_ENVIRONMENT=development, CSRM_DEV_IDENTITY=true, DATABASE_CLIENT=sqlite, IDAMBOX_KEYCLOAK_PROVISIONING=false, IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION=false, IDAMBOX_KEYCLOAK_SYNC_ENABLED=false, IDAMBOX_SEED_CORE=false, IDAMBOX_SEED_IAM=false, IDAMBOX_SEED_CSRM=false, IDAMBOX_SEED_LMS=false, IDAMBOX_APP_LMS_ENABLED=false, identityTransport=full-access API token plus x-csrm-dev-identity header (development identity middleware)
- Fixture digest (logical CSRM fixtures): f55bb7ada8ba5583c65277229ae851b32d12fd261ece3d8361cbabd4ef30aebf; synthetic catalogue digest: 12566d4ca755f0d0b1159018fbf9859c1bb9db95acdc4173f25d334f13f9ac0f
- Synthetic catalogue: 50 generated content types, 50 Functions, 500 FunctionAPIs on lms-benchmark-second-application; second-application role holders bob.doe@idambox.com, cross.application@example.test
- Adapter: apps/backend/scripts/lms-benchmark/grant-cache-adapter.mjs (9c082a03177391240cefce5b057e5cfc7ec50dd5dc9985ca1e047a1ccca1fb88)
- Commands: `node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=after --catalogue=both --mode=full --run-id=p1-after-3 --quiet-host=attested --adapter=apps/backend/scripts/lms-benchmark/grant-cache-adapter.mjs` exit 0
- Raw evidence: `apps/backend/.tmp/lms-benchmark/p1-after-3/` (manifest.json and 40 digest-bound raw files)

#### base

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 5 | 33801.97 | 34714.95 | 31243.73–34714.95 |
| Boot to health, ms | 5 | 12958.45 | 15533.37 | 12755.02–15533.37 |
| Clean admin build, ms | 5 | 60003.37 | 60855.51 | 56934.25–60855.51 |
| Admin build root-process peak RSS, MiB | 5 | 1816.5 | 1855.4 | 1774.0–1855.4 |
| Backend steady RSS, MiB | 5 | 737.7 | 789.3 | 631.8–789.3 |
| Backend peak RSS (seeding included), MiB | 5 | 743.0 | 808.3 | 663.3–808.3 |
| Backend boot peak RSS, MiB | 5 | 435.1 | 445.4 | 403.9–445.4 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | cold-miss | 1000 | 6.15 | 9.78 | 10 | 10 | 10–10 | 2 |
| jane.doe@idambox.com | warm-hit | 1000 | 0.18 | 0.63 | 1 | 1 | 1–1 | 0 |
| jane.doe@idambox.com | repeated-in-request | 1000 | 0.19 | 0.58 | 1 | 1 | 1–1 | 0 |
| bob.doe@idambox.com | cold-miss | 1000 | 10.04 | 18.46 | 12 | 12 | 12–12 | 2 |
| bob.doe@idambox.com | warm-hit | 1000 | 0.17 | 0.61 | 1 | 1 | 1–1 | 0 |
| bob.doe@idambox.com | repeated-in-request | 1000 | 0.27 | 0.66 | 1 | 1 | 1–1 | 0 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 1000 | 15.24 | 20.69 | 1 | 1 | 1 | 3 | 4 | 4 | 8 |
| GET:/api/v1/my_requests | 1000 | 23.85 | 36.50 | 1 | 1 | 1 | 3 | 20 | 20 | 24 |
| GET:/api/v1/risks | 1000 | 15.86 | 28.93 | 1 | 1 | 1 | 3 | 13 | 13 | 17 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

#### synthetic

Boot, build and memory (per fresh repetition):

| Metric | n | p50 | p95 | range |
| --- | ---: | ---: | ---: | ---: |
| Compile, ms | 5 | 28509.77 | 34856.59 | 22728.92–34856.59 |
| Boot to health, ms | 5 | 29551.86 | 39913.25 | 25448.80–39913.25 |
| Clean admin build, ms | 5 | 56587.90 | 88389.92 | 46518.58–88389.92 |
| Admin build root-process peak RSS, MiB | 5 | 1856.3 | 1956.6 | 1761.8–1956.6 |
| Backend steady RSS, MiB | 5 | 596.9 | 668.8 | 507.9–668.8 |
| Backend peak RSS (seeding included), MiB | 5 | 599.9 | 672.2 | 512.8–672.2 |
| Backend boot peak RSS, MiB | 5 | 456.8 | 460.0 | 425.9–460.0 |

Direct `loadEffectiveGrants` invocations (SQL = executed driver statements per invocation):

| Actor | Path | n | ms p50 | ms p95 | SQL p50 | SQL p95 | SQL range | of which transaction control (max) |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| jane.doe@idambox.com | cold-miss | 1000 | 4.80 | 9.81 | 10 | 10 | 10–10 | 2 |
| jane.doe@idambox.com | warm-hit | 1000 | 0.19 | 0.60 | 1 | 1 | 1–1 | 0 |
| jane.doe@idambox.com | repeated-in-request | 1000 | 0.17 | 0.60 | 1 | 1 | 1–1 | 0 |
| bob.doe@idambox.com | cold-miss | 1000 | 9.54 | 19.49 | 12 | 12 | 12–12 | 2 |
| bob.doe@idambox.com | warm-hit | 1000 | 0.17 | 0.56 | 1 | 1 | 1–1 | 0 |
| bob.doe@idambox.com | repeated-in-request | 1000 | 0.16 | 0.52 | 1 | 1 | 1–1 | 0 |

Outside-loader identity/revocation admission: not applicable: the baseline loader performs its account-status check inside the loader.

HTTP reads (latency is client wall time over loopback; each loader invocation counted separately):

| Operation | n | ms p50 | ms p95 | loader calls/request p50 | loader SQL p50 | loader SQL p95 | identity SQL p50 | other SQL p50 | other SQL p95 | total SQL p50 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| GET:/api/v1/me/access | 1000 | 15.04 | 20.64 | 1 | 1 | 1 | 3 | 4 | 4 | 8 |
| GET:/api/v1/my_requests | 1000 | 18.65 | 39.81 | 1 | 1 | 1 | 3 | 20 | 20 | 24 |
| GET:/api/v1/risks | 1000 | 16.05 | 31.12 | 1 | 1 | 1 | 3 | 13 | 13 | 17 |

Other SQL covers API-token authentication, record reads and projection; identity SQL is the development identity lookup only.

### Web standing gate

Unchanged `apps/csrm/e2e/performance.spec.ts` on its production-build runtime; five samples per route; median budgets 300000 delivered JS bytes (route overrides 500000 questionnaire, 460000 review), 500 ms TTFB, 2500 ms LCP. A breach blocks completion.

- p1-before: COMPLETE (attempt 1, exit 0, revision d50b7dd39a476e0000e327e5b9d820fcdca5cc8f, record b261773fa0c1d593e4c84cf653d9a6acfb7c7263877e2a990de889bf0f1996f6, spec 62f3a18434c4beba36f91c5375364a0426516e0745f26751d831b7563a45d863, copy `apps/backend/.tmp/lms-benchmark/p1-before/web/attempt-1-baseline-desktop.json`)
- p1-after-3: COMPLETE (attempt 1, exit 0, revision 8f53cfdb0a9245713bc20ef0804a404388fe43df, record 439d73d823d1f5b701613414e4bd0ce72c4a053701358400121b3919a019cebe, spec 62f3a18434c4beba36f91c5375364a0426516e0745f26751d831b7563a45d863, copy `apps/backend/.tmp/lms-benchmark/p1-after-3/web/attempt-1-baseline-desktop.json`)

### Boot, build and memory tradeoffs

Reported for operator judgment only; no numeric startup, build or memory ceiling is set. Compare the base and synthetic tables above.

### Deltas and implementation acceptance

Equivalent workloads only; a warm comparison never stands in for a cold one.

| Condition | Actor | Before path | After path | SQL p50 before | SQL p50 after | ms p50 before | ms p50 after |
| --- | --- | --- | --- | ---: | ---: | ---: | ---: |
| base | jane.doe@idambox.com | uncached-fresh | cold-miss | 12 | 10 | 4.92 | 6.15 |
| base | jane.doe@idambox.com | uncached-warm | warm-hit | 12 | 1 | 4.65 | 0.18 |
| base | jane.doe@idambox.com | uncached-repeated-in-request | repeated-in-request | 12 | 1 | 4.59 | 0.19 |
| base | bob.doe@idambox.com | uncached-fresh | cold-miss | 14 | 12 | 9.89 | 10.04 |
| base | bob.doe@idambox.com | uncached-warm | warm-hit | 14 | 1 | 9.94 | 0.17 |
| base | bob.doe@idambox.com | uncached-repeated-in-request | repeated-in-request | 14 | 1 | 9.79 | 0.27 |
| synthetic | jane.doe@idambox.com | uncached-fresh | cold-miss | 12 | 10 | 5.77 | 4.80 |
| synthetic | jane.doe@idambox.com | uncached-warm | warm-hit | 12 | 1 | 5.32 | 0.19 |
| synthetic | jane.doe@idambox.com | uncached-repeated-in-request | repeated-in-request | 12 | 1 | 5.37 | 0.17 |
| synthetic | bob.doe@idambox.com | uncached-fresh | cold-miss | 14 | 12 | 23.13 | 9.54 |
| synthetic | bob.doe@idambox.com | uncached-warm | warm-hit | 14 | 1 | 22.76 | 0.17 |
| synthetic | bob.doe@idambox.com | uncached-repeated-in-request | repeated-in-request | 14 | 1 | 22.69 | 0.16 |

Implementation acceptance: PENDING operator review. The generator does not accept ADR 0007.

## Implementation acceptance (operator)

- Operator: vanbui
- Date: 2026-10-22
- Accepted: ADR 0007 at revision `8f53cfdb0a9245713bc20ef0804a404388fe43df`, on the `p1-before` → `p1-after-3` snapshot above.
- Basis: GO condition 1 is judged by the per-request cost (one loader evaluation per request; one statement and under 1 ms p50 on a cache hit; fewer statements than the baseline on every path). The cold-miss latency (Bob 10.04 / 18.46 ms base, 9.54 / 19.49 ms synthetic, against 9.89 / 16.51 ms) is recorded in ADR 0007 as an accepted limit, together with the unexplained base `/my_requests` p50 at `p1-after-3`.
- This acceptance does not change the baseline GO decision recorded at the top of this file.
