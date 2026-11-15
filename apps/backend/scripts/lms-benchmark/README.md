# Disposable LMS go/no-go benchmark

The plan 01-01 harness. It measures the existing CSRM grant loader and three CSRM reads, with and without a
synthetic catalogue, in disposable backend copies, and appends evidence to
`docs/performance/lms-go-no-go.md`. It never records a decision: only an operator writes GO or NO-GO.
The exact phase commands are in `.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-RUNBOOK.md`.

Run every command from the repository root. It needs the installed workspace dependencies and nothing else:
no new package, no normal database, no environment file, no identity service and no network beyond loopback.

## Files

| File | Role |
|---|---|
| `cli.mjs` | `run`, `capture-web` and `report` commands; manifest, child lifecycle, admin build timing |
| `runtime.mjs` | Child process: `compile` step, then a separate `measure` step that boots, seeds, measures and destroys the backend |
| `catalogue.mjs` | Run roots, path guards, the allowlisted runtime copy and the synthetic catalogue |
| `query-counter.mjs` | Per-invocation SQL attribution and the compiled-loader seam |
| `measure.mjs` | Protocol, nearest-rank percentiles, frozen-read validation, loader workload adapter |
| `report.mjs` | Completeness rules, raw-evidence verification, web-record validation, report snapshots |
| `reads.json` | The three frozen reads: actors, operations, no query, assertions, fixture keys |
| `web-routes.json` | The ten frozen route/actor pairs and delivered-JS budgets of the web spec. Each must appear exactly once in a web record; pairs the spec measures beyond them are listed as measured outside the frozen set, never judged |

Tests: `apps/backend/tests/lms-benchmark.unit.test.ts`, compiled by the backend test harness and importing these
modules from this directory.

## Commands

```text
node apps/backend/scripts/lms-benchmark/cli.mjs --help
node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=smoke --run-id=ID
node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=full --run-id=ID --quiet-host=attested
node apps/backend/scripts/lms-benchmark/cli.mjs capture-web --run-id=ID --input=apps/csrm/.tmp/performance/baseline-desktop.json --exit-code=N
node apps/backend/scripts/lms-benchmark/cli.mjs report --before=ID [--after=ID] --output=docs/performance/lms-go-no-go.md
```

- `smoke`: one fresh backend per condition, no admin build, 2 warm-ups and 5 samples per series. It proves wiring,
  attribution and populated responses. It is never measurement evidence.
- `full`: 5 fresh boot/build repetitions per condition, 20 warm-ups and 200 measured calls per actor, operation and
  path. It refuses to start without `--quiet-host=attested`, which the operator gives only after stopping every
  competing dev server, build, test and planning job. The run also records CPU idle samples at start and end.
- `capture-web` needs `--exit-code`, the exit status of the unchanged web spec command, because the JSON record alone
  cannot show that the spec's own assertions passed. Each capture is kept as a numbered attempt and never overwritten.
- An existing run id is refused, failed runs included. Retry under a new id and keep the earlier evidence.

## Isolation

- Run roots live in `apps/backend/.tmp/lms-benchmark/{run-id}/`; `git check-ignore` must confirm the root before
  anything is written.
- Only `src`, `config`, `types`, `database`, `public` (without upload content), `favicon.png`, `package.json` and
  `tsconfig.json` are copied into each runtime. At any depth, `.env*`, `node_modules`, `.git`, `.tmp`, `dist`,
  `build`, `.strapi` and database files are excluded, and symlinks or junctions are refused.
- Dependencies resolve from the existing workspace installation above the runtime. Nothing is moved.
- The child environment is built from scratch: an operating-system allowlist, generated per-child secrets, a
  nonexistent `ENV_PATH`, and home, temporary and attachment directories inside the runtime. Keycloak
  provisioning, token verification and sync are off; seeds and the LMS flag are off. Before the database opens,
  the child refuses any client other than SQLite and any file outside its runtime.
- The child uses the existing administration boot mode, so no automatic seed or background worker runs. It
  listens on an ephemeral loopback port only, and it never calls `strapi.listen()`, which would send startup
  telemetry and could open a browser.
- Each child destroys its backend before exiting. The parent kills an unresponsive child after a bounded timeout
  and on SIGINT or SIGTERM.

## Fixtures

Both conditions run the same shared seeds, in the order `src/index.ts` uses: `seed-csrm-data`,
`seed-assessment-workflow` (RiskType reference data only), `seed-assessment-navigation-lifecycle` and
`seed-risk-register-workflow`. The child checks that `RAR-E2E-NAV-OWNER-001` is Jane's own request and that
`RSK-DEV-MUTABLE-001` is a populated Risk. Generated documentIds are resolved after seeding and kept in raw evidence
only. The fixture digest covers stable logical keys and must match across every repetition and condition.

The synthetic condition also generates exactly 50 content types (runtime copy only), one second application with 50
Functions and 500 FunctionAPIs, and one role. It uses only the existing `Role.functions` and `Function.application`
relations. Bob keeps his CSRM roles and also receives the second-application role. A separate cross-application
person holds both. The synthetic catalogue has its own digest.

## SQL attribution

`query-counter.mjs` listens to the knex `query` event on `strapi.db.connection`. That event fires once for every
statement dispatched to the driver, including nested population, source-service reads and transaction control.
Each measured call runs in its own AsyncLocalStorage context with a call id. Only query ids and two flags are kept,
never SQL text, bindings or tokens. Statements outside a measured context (seeding, setup) are not attributed;
their count is disclosed. A statement issued after its call settled is counted as late, never as a round trip.

The compiled CSRM policy calls `loadEffectiveGrants` through its module-local binding, so replacing the export alone
would miss those calls. The child therefore appends a small trailer to that one compiled file in the disposable
runtime. The trailer rebinds the function to a pass-through wrapper, and the original stays available as
`.original`. Direct loader series call `.original`. HTTP series use the wrapper to count each loader invocation
inside a request separately. Identity resolution, through the existing development identity middleware, is
counted separately via the middleware registry. Every other statement in the request is reported as outside-loader
(API-token authentication, record reads, projection). Because the server handles requests in its listener's async
context, a per-sample request header links each request to its sample.

## Measurement

`measure.mjs` holds the protocol: monotonic milliseconds, nearest-rank `sorted[ceil(p*n)-1]` p50/p95, compile time
(in its own child process), boot-to-health time (a fresh process booting the compiled dist, as `strapi start` does), clean admin build time, and backend RSS sampled every 50 ms inside the child
(descendants excluded, in-process HTTP client included). Steady RSS is the median after the first warm-up; peak
includes seeding; boot peak runs up to health. The admin build's root-process peak RSS is captured separately by
a preload, and is reported as incomplete when unavailable.

The loader has three series: fresh, warm and repeated in one request. The current two-argument loader has no cache,
so they are labelled `uncached-*`. No baseline series is called a hit. A later three-argument loader needs an explicit
`--adapter=path.mjs` exporting `resetCache(strapi)` and `withRequest(strapi, work)`, optionally
`admit(strapi, identity)` (counted separately as outside-loader admission), and optionally `seamModule` and
`seamExport` when the loader moves. Without the adapter the run is refused rather than guessed.

## Report

`report` reads each run's manifest and verifies every raw file against its recorded SHA-256 before using it. It
keeps the existing report text byte for byte, operator decision included, and appends one snapshot. An identical
snapshot is not appended twice. A snapshot never contains a decision line. Any of the following keeps a run
INCOMPLETE: smoke mode, a failed status, no quiet-host attestation, a dirty working tree, a protocol mismatch,
missing repetitions, builds or memory, altered raw files, or incomplete web evidence. Unmeasured values are printed
as INCOMPLETE or PENDING, never as zero.
