---
phase: "01-platform-authorization-and-the-go-no-go-gate"
plan: "01"
status: complete
completed: "2026-10-21"
decision: "GO on four conditions, recorded by operator vanbui on 2026-10-21 (revision d50b7dd3, evidence digest 96e0d30f…)"
subsystem: "backend benchmark harness"
tags: [lms, benchmark, go-no-go, authorization, sql-attribution]
requires: []
provides:
  - "apps/backend/scripts/lms-benchmark CLI: run, capture-web, report"
  - "Per-invocation SQL attribution for the existing two-argument loadEffectiveGrants"
  - "docs/performance/lms-go-no-go.md with Decision: PENDING and a smoke snapshot"
affects:
  - "01-01 Task 3 (orchestrator full baseline), Task 4 (operator GO decision)"
  - "01-11 step-10 remeasurement (needs a loader adapter for the three-argument loader)"
tech-stack:
  added: []
  patterns:
    - "AsyncLocalStorage per measured call over knex query events"
    - "Compiled-module seam that rebinds the module-local loader in a disposable runtime only"
    - "Two-step child (compile, then measure from dist) so RSS excludes the compiler"
key-files:
  created:
    - apps/backend/scripts/lms-benchmark/cli.mjs
    - apps/backend/scripts/lms-benchmark/runtime.mjs
    - apps/backend/scripts/lms-benchmark/catalogue.mjs
    - apps/backend/scripts/lms-benchmark/query-counter.mjs
    - apps/backend/scripts/lms-benchmark/measure.mjs
    - apps/backend/scripts/lms-benchmark/report.mjs
    - apps/backend/scripts/lms-benchmark/reads.json
    - apps/backend/scripts/lms-benchmark/web-routes.json
    - apps/backend/scripts/lms-benchmark/README.md
    - apps/backend/tests/lms-benchmark.unit.test.ts
    - docs/performance/lms-go-no-go.md
  modified: []
decisions:
  - "A full run refuses to start without --quiet-host=attested, and capture-web requires --exit-code; both fail fast before any state is written."
  - "Identity resolution is counted separately by wrapping global::csrm-development-identity through the middleware registry; all other non-loader statements are reported as outside-loader."
  - "The measured child boots from compiled dist in a fresh process; compilation runs in its own child and is reported as compileMs."
  - "seed-assessment-workflow joins the fixture seeds because the Risk Register fixture needs its RiskType reference data."
  - "A dirty working tree keeps a run INCOMPLETE; generated report text can never contain a GO or NO-GO decision string."
metrics:
  started: "2026-10-20T11:09:13Z"
  paused: "2026-10-20T11:37:11Z"
  duration: "28 min (executor portion only)"
  tasks_completed: "4 of 4 (Tasks 1-2 executor; Task 3 orchestrator 2026-10-20; Task 4 operator GO 2026-10-21)"
actuals:
  tasks: 2
  commits: 3
plan_head_before: e3411ec837bb8f94c41a7be1d377e50a2913b56d
plan_head_after: fecd80b3ff460f1fdc903e41b99913ce775a2059
---

# Phase 1 Plan 01: Benchmark harness and go/no-go gate Summary

A dependency-free benchmark CLI is built and tested. It boots disposable backend copies, counts the real
executed SQL statements of every call to the existing two-argument `loadEffectiveGrants` (including the CSRM
policy's own internal calls), times three frozen CSRM reads with and without a 50-type/500-FunctionAPI synthetic
catalogue, and appends evidence to `docs/performance/lms-go-no-go.md`. That report says `Decision: PENDING`.

**This plan is complete.** The executor built the harness (Tasks 1–2), the orchestrator measured `p1-before` (Task 3,
below), and the operator recorded GO on conditions (Task 4, below). The sections up to "Remaining orchestrator work"
describe the executor portion as it stood when it paused.

## Completed tasks

| Task | Name | Commit | Files |
|---|---|---|---|
| 1 | Build the isolated benchmark tracer and tests | `68bd93c0` | catalogue, cli, measure, query-counter, report, runtime .mjs; reads.json; web-routes.json; tests/lms-benchmark.unit.test.ts |
| 2 | Implement metrics, pending report and short smoke | `c660eaca`, `fecd80b3` | runtime/cli/measure/report fixes, README.md; docs/performance/lms-go-no-go.md |

## Verification actually run (revision noted where relevant)

| Command (repository root) | Exit | Result |
|---|---|---|
| `pnpm --dir apps/backend exec tsc --noEmit` | 0 | pass |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | 0 | pass. An earlier attempt exited 1 because `String.replaceAll` is outside the ES2020 lib; fixed before commit. |
| `node --test apps/backend/.tmp/tests-dist/tests/lms-benchmark.unit.test.js` | 0 | 13/13 pass. The first run failed 2 tests: `escape` awaited a lazy knex builder in the wrong context, and the header contained a literal decision string. Both were fixed (see Deviations). Final pass was rerun after the last harness change. |
| `node --check` on cli, catalogue, query-counter, measure, report and runtime `.mjs` | 0 each | pass |
| `node apps/backend/scripts/lms-benchmark/cli.mjs --help` | 0 | pass |
| `node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=smoke --run-id=p1-smoke` | 0 | pass at `c660eaca`, clean tree (`dirty=false`), 11:33:00Z to 11:36:19Z. Earlier attempts are listed below. |
| `node apps/backend/scripts/lms-benchmark/cli.mjs report --before=p1-smoke --output=docs/performance/lms-go-no-go.md` | 0 | report written: `Decision: PENDING`, smoke banner, all gaps INCOMPLETE |
| `git check-ignore apps/backend/.tmp/lms-benchmark/p1-smoke/manifest.json` | 0 | ignored |
| `git diff --check` | 0 | clean |
| Process check (node processes whose command line mentions idambox, strapi or lms-benchmark) | n/a | none running before, between or after the smoke runs |

Not run, by design: `--mode=full`, `pnpm --filter @csrm/web test:e2e ... performance.spec.ts`, `pnpm --dir apps/csrm test:e2e`,
`pnpm --dir apps/backend test`, and `capture-web`. The admin build path (`strapi build` inside a runtime) has
**never executed**, because smoke skips it.

## Smoke results (p1-smoke, correctness evidence only)

None of these figures is baseline evidence. They show that the wiring, attribution and populated responses work.

- Both conditions returned authorized, populated 200 responses for all three reads. `RAR-E2E-NAV-OWNER-001` is
  Jane's own request, and `RSK-DEV-MUTABLE-001` is a populated Risk. The fixture digest `f55bb7ad…` matched across
  conditions. The synthetic catalogue (digest `12566d4c…`) has 50 types, 50 Functions, 500 FunctionAPIs and 2
  second-application role holders.
- Direct loader statements per invocation, identical across the three uncached paths and both conditions: Jane 12,
  Bob 14 (each including 6 transaction-control statements). No late statements were seen.
- Per-request statements: `/me/access` 2 loader calls (24) + identity 3 + other 4 = 31; `/my_requests` 12 + 3 + 20 = 35;
  `/risks` 14 + 3 + 13 = 30.
- Boot to health was 14.0 s for base and 31.0 s for synthetic. Compile took about 20.7 s in each condition. Backend
  boot-peak RSS was 415 MiB for base and 456 MiB for synthetic. With n=1 and no warm-up discipline, these are not
  measurements.

## Evidence paths (git-ignored)

- `apps/backend/.tmp/lms-benchmark/p1-smoke/` holds the manifest, `base|synthetic/samples-0/*.json` (digest-bound raw
  samples) and `base|synthetic/runtime-0/` (runtime copy, `benchmark.sqlite`, `compile.log`, `measure.log`).
- These superseded runs are preserved and renamed, never deleted. Paths inside their manifests still name the
  pre-rename id, so they are history only and cannot be reported:
  - `superseded-draft-p1-smoke`, `superseded-draft-p1-smoke-2`: failed runs of the earlier unreviewed draft (revision `f6d773df`).
  - `superseded-p1-smoke-attempt-1`: failed. The Risk Register seed lacked RiskType data.
  - `superseded-p1-smoke-attempt-2`: passed, but measured RSS with the TypeScript compiler in-process (about 1057 MiB). Invalid.
  - `superseded-p1-smoke-attempt-3`: passed on a dirty tree. It was replaced so that smoke binds to committed revision `c660eaca`.

## Deviations from plan

### Draft review: rewritten, not kept

The untracked draft had these defects:

1. **[Rule 1] The HTTP counting middleware was added after the first request.** Strapi composes Koa middleware
   lazily on the first request (`http-server.js`), so the draft's middleware never ran, and every HTTP sample
   would have thrown. It is now installed before the health check.
2. **[Rule 1] `await strapi.server.listen(0, …)` did not wait for the listener.** The draft did not wait for the
   `listening` event, so `address()` could be null. The fix waits for `listening`, following the existing
   harness. It deliberately avoids `strapi.listen()`, whose `postListen` sends telemetry and can open a browser.
3. **[Rule 1] Loader attribution misattributed statements.** The draft patched `exports.loadEffectiveGrants`, but the
   compiled policy calls the loader through its module-local binding (dist lines 317 and 361). Those statements
   would have been counted as outside-loader. A disposable-runtime compile seam now rebinds the local function to a
   pass-through wrapper. Direct series call the unmodified `.original`.
4. **[Rule 1] Requests were correlated through a client-side async context.** The server handles requests in its
   listener's context, so a per-sample header now links each request to its record.
5. **[Rule 1] `assertInside` walked above the root.** It would have rejected a repository located under a junction.
   It now checks only from the target up to the root.
6. **[Rule 2] The runtime was not faithful to production.** It now copies `database/`, `public/` (without upload
   content) and `favicon.png`, and keeps the production `config/database.ts` unchanged. Instead of the draft's
   rewrite, the child refuses a non-SQLite database or a file outside the runtime before the database opens.
7. **[Rule 2] Raw evidence lived only inside the manifest.** Per-repetition raw files are now digest-bound, and the
   report verifies them before use. A dirty working tree and digest mismatches keep a run INCOMPLETE.

### Found during execution

8. **[Rule 1] `escape()` ran in the wrong context.** It returned a lazy knex builder, which was then awaited in the
   identity context, so downstream statements were counted as identity. It now awaits inside the parent context.
   A test covers this.
9. **[Rule 2] The report header contained the literal string "`Decision: GO`".** A later gate check could match it.
   The header is reworded, and a guard now refuses any generated GO or NO-GO decision string.
10. **[Rule 3] The fixture seeds were incomplete.** The Risk Register seed needs RiskType "Internet Exposure" from
    `seed-assessment-workflow` (reference data only). That seed is added, in the `src/index.ts` order. The plan
    named only seed-csrm-data and the navigation/risk seeds.
11. **[Rule 1] Memory was measured with the compiler in-process.** `compileStrapi` ran in the measured process,
    which inflated RSS from about 415 to about 1057 MiB. Compilation now runs in its own child, and the measured
    child boots from `dist`. Boot peak now includes a health-time sample, so it can no longer exceed overall peak.
12. **The plan says one smoke run; four executor attempts ran.** One failed and two were superseded by the fixes
    above. All are preserved and listed under evidence paths.
13. **Two flags were added beyond the runbook's command text.** `run --mode=full` refuses to start without
    `--quiet-host=attested`, and `capture-web` refuses to run without `--exit-code=N`. The JSON record cannot show
    that the spec's own assertions passed, and both checks fail before any state is written. This changes the
    exact orchestrator commands (below).
14. **Files beyond `files_modified`.** `runtime.mjs` (child process) and `web-routes.json` (the unchanged spec's ten
    route budgets) are needed by the CLI.

No production code, committed content type, normal database, `.env*` file or authorization code was changed.
Keycloak flags stay off. No dependency was added.

## Remaining orchestrator work (Task 3, exact commands)

Preconditions:

- Stop all dev servers, builds, tests and planning jobs, and disable host sleep.
- Commit any `.planning` edits first: an uncommitted or untracked file anywhere marks the run dirty, and a dirty
  run stays INCOMPLETE.
- Rerun the standing-gate CSRM E2E re-check first, as `01-STEP0-BASELINE.md` requires.

Then run, in this order:

```text
node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=full --run-id=p1-before --quiet-host=attested
pnpm --filter @csrm/web test:e2e --project=desktop e2e/performance.spec.ts
node apps/backend/scripts/lms-benchmark/cli.mjs capture-web --run-id=p1-before --input=apps/csrm/.tmp/performance/baseline-desktop.json --exit-code=<exit status of the previous command>
node apps/backend/scripts/lms-benchmark/cli.mjs report --before=p1-before --output=docs/performance/lms-go-no-go.md
```

Notes for the quiet-machine run:

- **Expected runtime: roughly 60–90 min for the benchmark.** This is an estimate, not a measurement. Each of the
  10 repetitions takes about 20 s to compile, 14 s (base) or 31 s (synthetic) to boot, about 40 s to seed, about
  1 min of measurement, plus an admin build of unknown length. Add the web spec separately.
- **The admin build has never run.** It executes right after the first repetition's measurement, about 2–3 min in.
  Watch for `Admin build failed; log: …/build.log`. A failure aborts the run and leaves it recorded as failed.
- **Ports:** the backend listens only on an ephemeral `127.0.0.1` port (`PORT=0`), so it does not conflict with 1337.
  The web spec owns its own ports and runtime through `apps/csrm/playwright.config.ts`.
- **Disk:** about 22 MB per runtime before the admin build, so expect several hundred MB to over 1 GB for p1-before.
- **Fresh ids:** run ids are never reused. If a run fails, keep it and retry under a new id such as `p1-before-2`.
- **Report:** the report appends a new snapshot below the smoke snapshot. Task 4 (the GO decision) remains an
  operator-only edit of the decision fields.

## Task 3 result (orchestrator, 2026-10-20)

Run on a quiet, awake host after committing the tree (revision `d50b7dd3`):

| Step | Command | Exit | Window (UTC) |
|---|---|---|---|
| Full benchmark | `node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=before --catalogue=both --mode=full --run-id=p1-before --quiet-host=attested` | 0 | 11:40–12:12 |
| Phase 8 web spec, unchanged | `pnpm --filter @csrm/web test:e2e --project=desktop e2e/performance.spec.ts` | 0 (no budget breach) | 12:12–12:17 |
| Web capture | `node apps/backend/scripts/lms-benchmark/cli.mjs capture-web --run-id=p1-before --input=apps/csrm/.tmp/performance/baseline-desktop.json --exit-code=0` | 0 | 12:17 |
| Report | `node apps/backend/scripts/lms-benchmark/cli.mjs report --before=p1-before --output=docs/performance/lms-go-no-go.md` | 0 | 12:17 |
| Step 0 E2E re-check | `pnpm --dir apps/csrm test:e2e` | 1 (255 pass, 5 fail; see `01-STEP0-BASELINE.md`) | 12:17–13:24 |

- The report's `p1-before` snapshot is COMPLETE: 5 repetitions per condition, 1,000 samples per path, and the web record captured. The decision stays PENDING.
- Raw evidence: `apps/backend/.tmp/lms-benchmark/p1-before/` (git-ignored, 40 digest-bound files).
- The orchestrator's review and recommendation (GO on conditions) is in `01-01-GO-NO-GO-REVIEW.md`. Task 4, the operator decision, is open; plan 01-02 stays blocked until GO is recorded in the report.

## Task 4 result (operator, 2026-10-21)

The operator, vanbui, recorded **`Decision: GO`** in `docs/performance/lms-go-no-go.md` on 2026-10-21, naming measured
revision `d50b7dd39a476e0000e327e5b9d820fcdca5cc8f` and evidence digest `96e0d30f5f75541ccffa8e6327b000d6a52b203ec21c546e84813639cc9e8e83`.
The approved conditions are the four in `01-01-GO-NO-GO-REVIEW.md`:

1. Step 10: Bob's CSRM loader cost at or below base (p50 ≤ 9.89 ms, p95 ≤ 16.51 ms) with fewer statements per call; `/me/access` at most one loader evaluation per request.
2. Step 10 re-examines the `/api/v1/my_requests` rise; an unexplained regression blocks ADR 0007 acceptance.
3. Boot growth accepted for this milestone; re-measured at step 10 and in Phase 3, and more than about 10 s from real LMS is raised with the operator.
4. The Step 0 CSRM E2E baseline is green on a quiet, awake host before 01-03 or any later plan changes shared backend code.

01-02 is unlocked. Condition 4 is a new gate on 01-03.

## Known stubs

None.

## Threat flags

None. The harness listens on loopback only and runs in ignored disposable runtimes. The full-access API token it
creates lives only in each runtime's disposable SQLite file and is never logged or recorded.

## Self-Check: PASSED

- All created files listed above exist on disk.
- Commits `68bd93c0`, `c660eaca` and `fecd80b3` exist on the `lms` branch, measured from the ledger (`e3411ec8..HEAD` = 3).
- `docs/performance/lms-go-no-go.md` contains exactly one decision line: `Decision: PENDING` at executor pause, `Decision: GO` after the operator's Task 4 entry.
