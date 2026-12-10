---
phase: 21-management-dashboards-and-metrics
plan: 18
subsystem: phase-gate
status: complete
tags: [fixture, seed, time-relative, stage-history, risk-trend, heat-map, cycle-times, ai-runs, e2e, phase-spec, axe, phase-gate, coverage, f-w24, p21-e9, tdd, tracer]
requires:
  - "21-05: the stage history, its oracle and stage-history-guards.unit (the seed path is a named writer)"
  - "21-06 to 21-17: every Phase 21 read, report, drill-down, the heat map, the queue's In stage, Home's units and the leadership view"
  - "Phase 16: recordRiskHistory, readRiskHistory, ACTIVE_RISK_FILTER; Phase 12: ai-run-record.ts's createRunningAiRun, failAiRun, completeAiRun"
  - "e2e helpers (read only): signInAs, signInAsPersona, strapiRequest"
provides:
  - "backend: seedManagementMetrics (seed-management-metrics.ts), MANAGEMENT_METRICS_FIXTURE and MANAGEMENT_METRICS_DAY_OFFSETS, gated on csrmUatFixturesEnabled(), called in bootstrap after seedTreatmentReminders"
  - "backend: describeSeedPlan's CSRM UAT fixtures line names the management metrics records"
  - "e2e: management-metrics.spec.ts, SC1 to SC4 and the refusals at 1440 and 375 in the desktop project"
  - "e2e: analyst-insights.spec.ts reads the Phase 21 tiles' figure links; navigation-and-home.spec.ts reads the analyst Home's order at 375"
  - "COVERAGE.md: no external API integration"
  - "the full Phase 21 gate: EXIT=0"
affects: ["21-VERIFICATION"]
tech-stack:
  added: []
  patterns:
    - "A time-relative fixture keeps every ordering key another spec's first page reads (updatedAt, generatedDate, the feed's event dates) older than the fixtures those specs look for"
    - "A fixture writes a guarded value only through the guarded writer, or not at all; the guard is never widened"
    - "A browser figure that reads the whole team is compared with the list it opens; a fixture-specific value is asserted only inside the fixture's own division"
key-files:
  created:
    - apps/backend/src/bootstrap/seed-management-metrics.ts
    - apps/backend/tests/management-metrics-seed.integration.test.ts
    - apps/csrm/e2e/management-metrics.spec.ts
    - .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/COVERAGE.md
  modified:
    - apps/backend/src/index.ts
    - apps/backend/src/bootstrap/seed-plan.ts
    - apps/backend/tests/seed-plan.unit.test.ts
    - apps/csrm/e2e/analyst-insights.spec.ts
    - apps/csrm/e2e/navigation-and-home.spec.ts
decisions:
  - "21-18: decisions 1 to 14 below, each an executor decision, pending the pilot's confirmation."
metrics:
  duration: 369min
  completed: 2026-12-05
  tasks: 4
  files: 9
estimate:
  tokens: 190000
  tasks: 4
actuals:
  tokens: 27750
  tasks: 4
  commits: 8
---

# Phase 21 Plan 18: The Management Metrics Fixture and the Phase Gate Summary

A time-relative fixture, `seedManagementMetrics`, gives every Phase 21 figure known records in the fresh E2E database and in development. It holds 12 released requests with stage episodes of known lengths, 8 open requests (one per open stage and band, one older than the history and one returned to draft), Risk history in past months, and AI runs inside and outside the 7-day window. Everything sits in its own division, `Phase 21 Metrics`. The phase spec proves SC1 to SC4 on that division at 1440 and 375, with axe on every page it opens, and proves Maya's and Riley's refusals in the browser and from Strapi. The existing specs now read the Phase 21 tiles' figure links and the analyst Home's order at 375.

The full Phase 21 gate passed on its second run (`EXIT=0`): `GATE_STATIC_PASSED`, web 10,525, Strapi 7,852/7,789/0/63, Playwright 381/0/0/40 against the empty allow-list, and every route within its limit. The first gate run found that the fixture took first-page places that two existing specs read. `baa870e4f` fixed this in the seed.

## The base

Every verify read the base from `21-PLAN-CHECK.md` by form 5 (21): `PHASE_21_BASE=4d34e541`. Each base read and first-parent segment walk passed, and the gate excluded two merges (below). Form 17 read `PHASE_21_GATE` (`028aa800`) from its single line. Its `lms-fixed-inputs` and `e2e-helpers` groups passed before Task 3's commit (`form17.sh`, sliced verbatim from Task 3's verify) and again inside Task 3's verify.

## What was built

### Task 1 (tracer, TDD): the time-relative fixture
- RED `b83078713`: `management-metrics-seed.integration.test.ts` (9 tests at a fixed `NOW` of 2026-06-17T12:00Z) and the `seed-plan.unit` line assertion. tsc failed with TS2307 (no seed module): that is the RED evidence.
- GREEN `f6d739bfd`: `seed-management-metrics.ts`, its bootstrap call after `seedTreatmentReminders`, and the seed-plan line `…risk register records, and the management metrics records (${csrmFixtures})`. The fixture holds:
  - **Released requests.** `RAR-E2E-P21-REL-01` to `REL-12` are Jane's, each with its `ASM-E2E-P21-REL-nn` assessment and `RSK-E2E-P21-REL-nn` Risk. They were released at -12 to -90 days, with two more at -230 and -290 for the trend. Their stage rows run intake, questionnaire, drafting, response, rework, acceptance and released, at known lengths. Each round's `openedAt` and `closedAt` and each `approvalDate` equal the row instants, so 21-05's oracle holds.
  - **Open requests.** One per open stage and band: intake, questionnaire, drafting (unassigned), response, rework and acceptance. `PREDATING-001` has no stage row, so it reads Not recorded. `RETURNED-001` was returned to draft.
  - **Risk history.** History rows are created once with their `occurredAt`, through `recordRiskHistory`, and never updated: `REL-11` reviewed Critical to High, `REL-03` reviewed High to Moderate, `REL-12` closed then reopened, and `REL-06` closed. `REL-10`'s closure has no row, and `REL-04`'s analyst-written `closureDate` lies 10 days ahead. `REL-08` has no residual position.
  - **AI runs.** All are created through `ai-run-record.ts`. Inside the 7-day window: attempt 1 of one job failed and attempt 2 completed, so attempt 1 reads `completed-on-retry`. A failed run has no `jobId`, so it has no recovery. One run is interrupted, and another failed on the request returned to draft. One failed run lies outside the window, at -20 days.
  - **Ordering keys.** The fixture requests' `updatedAt` and, after `baa870e4f`, their assessments' `generatedDate` are set to -400 days.
- Fix `09a99c14f` (deviation 1): every fixture acceptance round completes.
- Fix `baa870e4f` (deviation 2): the 0-2 band moves to the acceptance round's opening, and assessments' `generatedDate` moves to -400 days. Two new tests prove both orders: no fixture feed event is newer than the Phase 7 release, and the fixture's assessments sort after Jane's others.

### Task 2: the phase spec (`1c007654c`)
`apps/csrm/e2e/management-metrics.spec.ts` runs in the desktop project. Each test loops over 1440 × 900 and 375 × 812 through `page.setViewportSize`.
- **SC1.** At 1440 the risk trend, scoped to the division, draws the four panels, each with its `{n} now: {Rating} {Risk|Risks}, released and open` link (pilot amendment 12). At 375 it draws the phone tiles. A past cell's link opens `{Rating} at the end of {Month Year}`, whose `make up this figure.` total equals the cell. A `now` figure opens the register with an equal total.
- **SC2.** The leadership view's two matrices name every linked cell `{n} {Risk|Risks}: likelihood …, consequence …, {band}`, with the band's icon and label in the cell. At 375 they show the compact `Consequence: 1 … · 5 …` and `Bands` keys, and at 1440 neither key shows. A residual cell opens an equal register list. On the register's heat map (division, released and open), the matched total equals the table's. The `Likely × Severe, Critical` cell lists `RSK-E2E-P21-REL-01`. The residual off-scale line and its likelihood link list `RSK-E2E-P21-REL-08`, with equal totals.
- **SC3.** The intake median `… median in Intake: view {k} episodes, slowest first` opens `Intake: time in stage`, whose total is {k} and whose rows are slowest first, read from the Days column at 1440 and from the cards at 375. The slowest intake item, `RAR-E2E-P21-REL-08 · Phase 21 metrics contact centre telephony`, opens its request. The ageing cell `… in Response round, Over 10 working days` opens the queue (`stage=response&ageBand=over-10`, division kept) with an equal total, `RAR-E2E-P21-RESPONSE-001`, and the `In stage` column at 1440 or the card's `… working days in stage` at 375.
- **SC4 (`@journey`).** Home's `Failed in the last 7 days: {n} AI runs` opens `AI runs`, whose total is {n}. `RAR-E2E-P21-DRAFTING-001`'s failed attempt shows `Completed on retry`. Bob picks up `RAR-E2E-P21-DRAFTING-001`, and Jane's Home then reads `RAR-E2E-P21-DRAFTING-001 · With the Security Analyst for {n} days` at both widths.
- **Negatives.** Maya (`Secondary Requestor`) and Riley (`signInAsPersona(page, 'Payroll Manager')`) see `You don’t have access to reports` at `/app/reports`, `/app/reports/cycle-times` and `/app/reports/risk-trend/records?point=…&rating=High`, with no table, figure or fixture record. Their Home holds no Review queue, Queue ageing, Reviews due, Leadership view or failed-runs figure. Strapi answers both of them 403 on `/v1/reports/{risk-trend,cycle-times,ai-assistance}`, two records reads, `/v1/risk_heat_map` and `/v1/dashboard/summary`, with no `RSK-E2E-P21` in the body. Bob reads all seven with 200.
- Axe (`AxeBuilder`, WCAG 2.2 AA, no serious or critical violation) and a no-page-scroll check run on every page the spec opens, at each width.

### Task 3: the existing specs (`75f42455c`)
- `analyst-insights.spec.ts` (the per-report test):
  - The `reports` table already held `key: 'cycle-times'`, `'risk-trend'` and `'ai-assistance'` (21-08, 21-11, 21-14), so no row was added.
  - Added figure links, each equal to the list it opens:
    - `90th percentile days to release` on assessment throughput and on cycle times;
    - cycle times' `Median days to release`;
    - `Over 10 working days in stage`;
    - the risk trend's `Released open Risks`;
    - AI assistance's `Failed in the last 7 days`, against the drill-down's total line.
  - A days tile's list is compared with the `Across {k} releases` its supporting line names.
- `navigation-and-home.spec.ts` (`UX08_ANALYST_PHONE_FIRST_SCREEN`, in the `@journey` describe):
  - `Queue ageing` follows `Review queue`, and `Reviews due` follows `Treatments due`.
  - At 375 the four widgets are full width and stacked in that order, run by the mobile project.
- Nothing else changed.

### Task 4: coverage and the gate (`bbc00f1a6`)
`COVERAGE.md` holds exactly: `No external API integration: Phase 21 adds Strapi reads over CSRM's own records (stage history, reports, drill-downs, the heat map) and calls no external service.` The gate wrapper ran byte for byte, twice (see Gate record).

## Verification

`$S` is `worker21/exec18`. Each verify was extracted byte for byte from the plan (all four pass `bash -n`) and run detached on the committed tree.

| Run | Log | EXIT | Counts |
|---|---|---|---|
| Task 1 RED (seed moved out) | `pre-green.log` | 2 (tsc) | TS2307: the seed module is missing |
| Task 1 pre-GREEN targeted | (inline) | 0 | 36/36 |
| Task 1 verify, run 1 (`f6d739bfd`) | `21-18-T1.log` | **1** | targeted 33/33. Guards: 86 files, 2,029 tests, 2,016 passed, **1 failed** (`acceptance-round-close.unit`: `outcome "recalled"` and `"returned"` outside `closeAcceptanceRoundAndReopen`), 12 skipped |
| Task 1 verify, run 2 (`09a99c14f`) | `21-18-T1-run2.log` | **1** | targeted 33/33; guards 2,029/2,017/0/12; the greps pass. The clean-tree check failed on my own untracked `management-metrics.spec.ts` (written while it ran) |
| **Task 1 verify, run 3** (`1c007654c`) | `21-18-T1-run3.log` | **0** | targeted 33/33 (45.7 s); guards 86 files, 2,029/2,017/0/12 (12.0 min); greps; clean tree |
| **Task 2 verify** (`1c007654c`) | `21-18-T2.log` | **0** | `PHASE_SPEC expected=5 unexpected=0 flaky=0 skipped=0` (1.2 min) |
| Form 17, before Task 3's commit | (inline, `form17.sh`) | 0 | `lms-fixed-inputs`, `e2e-helpers` |
| **Task 3 verify** (`75f42455c`) | `21-18-T3.log` | **0** | form 17 passed; `SPECS expected=37 unexpected=0 flaky=0 skipped=0`; performance 25 passed; 18 `ROUTE_BYTES` within limits; clean tree |
| Gate, run 1 (`bbc00f1a6`) | `21-18-gate-1.log` | **1** | `GATE_STATIC_PASSED`; api:check, typecheck, style, lint; web 374 files, 10,525; Strapi 7,851/7,788/0/63 (82.9 min); `E2E expected=375 unexpected=6 flaky=0 skipped=40 allowed=0 listed=0` (six `NOT_ALLOWED`, deviation 2) |
| Fix check (`baa870e4f`, before commit) | `fix2-check.log` | 0 | the five affected specs in both projects: 67 passed |
| **Gate, run 2** (`baa870e4f`) | `21-18-gate-2.log` | **0** | see Gate record |

The P21-E9 test (`a Security Analyst goes from the dashboard to an alert to its source record, and from a tile to its equal list`) passed in Task 3's verify, where `analyst-insights.spec.ts` runs without the other specs, and in both full runs. No `--grep-invert` was needed: the fixture now records the stage transitions the test needed from other specs.

After `baa870e4f` the Task 1 verify was not run again. Gate run 2's full Strapi suite holds its targeted set and every guard file, and all passed.

## Gate record

- **Base:** `4d34e541` (from `21-PLAN-CHECK.md`). `PHASE_21_GATE=028aa800`. `21-gate-static.sh` matches that copy, and `21-playwright-allow-list.json` matches the base's (empty).
- **Static:** `GATE_STATIC_PASSED`, with `EXCLUDED_MERGE 85e411ec Merge pull request #75 from vanbui/lms` and `EXCLUDED_MERGE 2ac5a7e4 Merge pull request #74 from vanbui/lms`. The log holds none of `GATE_STATIC `, `SEGMENT_MERGE`, `FOREIGN_CSRM_CHANGE`, `PHASE21_FIXTURE_SHAPE`, `PHASE21_BEFORE_DRIFT`, `PHASE21_AFTER_DRIFT`, `ALLOW_LIST_NOT_EMPTY`, `HEADROOM_FAIL` and `LISTENING`.
- **api:check** passed (the generated schema is unchanged). **typecheck** passed. **Style:** 1,022 files scanned (csrm 717, lms 305), 0 violations. **lint** passed.
- **Web:** vitest 374 files, 10,525 passed, 0 flaky (48.7 s).
- **Strapi full suite:** 7,852 tests, 7,789 passed, 0 failed, 63 skipped, 101 suites, 0 cancelled, 84.9 min.
- **Playwright full run:** `E2E expected=381 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (54.5 min).
- **lms and contract:** the static groups `lms-count-scope` (served 197, settings 133), `contract-pins` (the bearer count 129 and both iam/lms digests unchanged) and `closed-deltas` / `before-images` (`PHASE21_CONTRACT_DELTA` at design note 20) passed. `contract-catalogue.integration` (the human-only count 74 with its history line) passed in the Strapi suite.
- **375 and 1440:**

  | Persona | What passed at both widths |
  |---|---|
  | Bob | SC1, SC2, SC3 and SC4 |
  | Jane | `With the Security Analyst for {n} days` on Home |
  | Maya | the refusals and her personal Home |
  | Riley (`Payroll Manager`) | the refusals and his personal Home |

  All ran in the phase spec in the desktop project. The analyst Home's 375 order also ran in the mobile project.
- `risk-owner-journey.spec.ts` passed unchanged, at 1440 and at 375. `playwright.config.ts`, the helpers and the journey spec show no diff since the base.
- **Clean tree:** `git status --short` was empty after the gate.

## Route bytes (forms 14 and 15)

| Route | Task 3 verify | Gate run 2 | Limit |
|---|---|---|---|
| `/app` (Requestor and Security Analyst) | 239,215 | 239,214 | 300,000 |
| `/app/requests` | 272,433 | 272,432 | 300,000 |
| `/app/requests/{documentId}` | 283,383 | 283,394 | 300,000 |
| `/app/review/assessments/{documentId}` | 414,050 | 414,057 | 460,000 |
| `/app/review/assessments/{documentId}/risks` | 300,300 | 300,293 | 460,000 |
| `/app/risks` and `?display=heat-map` | 285,982 | 285,981 | 300,000 |
| `/app/risks/{documentId}` | 274,182 | 274,183 | 295,000 |
| `/app/reports/risk-exposure`, `cycle-times`, `risk-trend`, `ai-assistance` | 276,146 | 276,147 | 300,000 |
| `/app/assessments/{documentId}` | 284,898 | 284,894 | 300,000 |
| `/app/my-risks` | 279,395 | 279,394 | 300,000 |
| `/app/my-risks/{documentId}` | 286,195 | 286,197 | 300,000 |
| `/app/reports/{reportKey}/records` | 269,125 | 269,124 | 300,000 |
| `/app/reports` | 267,174 | 267,173 | 300,000 |

The plan changes no web source, so no route moved beyond build noise.

## Decisions (each an executor decision, pending the pilot's confirmation)

1. **AI run times.** The fixture creates each run through `ai-run-record.ts`'s functions, which stamp the clock. It then moves `startedAt` and `completedAt` (start + 2 min) to the run's day offset by a document update on the seed path. The interrupted run's status is set by a document update, as the boot reconciliation would set it, instead of calling `reconcileInterruptedAiRuns`, which reads every run.
2. **Isolation by division.** The fixture's requests carry `division: "Phase 21 Metrics"` and `businessUnit: "Metrics Office"`, so the reports, register and heat map scoped to the division read the fixture alone (F-W24).
3. **DRAFTING-001 starts unassigned.** The phase spec's Bob picks it up, which makes it Jane's newest analyst-held request, inside the Home's bound of five. Until then the team has one more request waiting for pick-up.
4. **Quiet Risks.** The fixture's Risks are `Treat` and `In Progress` with no dates, so they raise no treatment or untreated alert.
5. **Requests' `updatedAt` at -400 days**, set by a raw update after the writes at each start.
6. **Assessments' `generatedDate` at -400 days** (`baa870e4f`). My risk assessments sorts by it, newest first, so the fixture never takes another spec's first-page place. Phase 21 times drafting from the stage history, and only the Recent activity feed reads this date.
7. **The 0-2 band is held by `ACCEPTANCE-001`'s acceptance round, opened today.** Opening a round is no feed event. `INTAKE-001` was submitted 11 days ago (band 6-10), so the feed's eight newest events keep the Phase 7 release.
8. **No early-closed round in the fixture.** Only `closeAcceptanceRoundAndReopen` may write `recalled` or `returned` (acceptance-round-close.unit), and calling it would also write notifications and a recorder row. Over the fixture, `REL-03` and `REL-05` keep their time to release in one completed round (4 and 7 days), and the recalled and returned figures read 0.
9. **Open requests' `submittedDate`** equals their intake rows, which are newer than some Phase 7 fixtures in the queue's submitted-date order. This is accepted per F-W24, and no spec read it after the fix.
10. **Interface.** `seedManagementMetrics(strapi, { now? })` takes an options object, as `seedAnalystInsights` does, and serialises concurrent runs through a queue.
11. **The completed attempt** uses a version 1 context summary and an empty proposal (`{schemaVersion: 2, proposal: {}, adjustments: []}`).
12. **Global figures are compared, never counted.** Home's failed-runs figure, the leadership view's matrix cells and the trend's `now` are compared with the lists they open. Fixture-specific values are asserted only inside the division. §13's `Failed in the last 7 days: 2` is therefore proved as "equal to its list, holding the fixture's retried job", because other specs add failed runs to the shared database.
13. **A days tile's list.** The 90th percentile and median days to release are days, not counts. Their list equals the `Across {k} releases` the tile's supporting line names.
14. **The Home order at 375** went into `UX08_ANALYST_PHONE_FIRST_SCREEN`, the `@journey` test the mobile project already runs, rather than into a new test.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The fixture wrote `recalled` and `returned` round outcomes outside the shared close**
- **Found during:** Task 1 (its verify's guard list, `acceptance-round-close.unit`)
- **Issue:** `REL-03` and `REL-05` had early-closed acceptance rounds written by the seed. Only `closeAcceptanceRoundAndReopen` may write either outcome.
- **Fix:** Fixed in the seed, never by widening the guard, as the plan requires. Both requests now have one completed acceptance round of the same total length, and the fixture test expects 28 rounds, 107 stage rows and no early close.
- **Files modified:** `seed-management-metrics.ts`, `management-metrics-seed.integration.test.ts`
- **Commit:** `09a99c14f`

**2. [Rule 1 - Bug] The fixture took first-page places two existing specs read (gate run 1, 6 unexpected)**
- **Found during:** Task 4 (gate run 1)
- **Issue:**
  - **Analyst Home's Recent activity.** `INTAKE-001`, submitted today, took one of the feed's eight places. The Phase 7 release (-5 days) fell out, failing `analyst-insights.spec.ts` "analyst dashboard shows what needs attention…".
  - **Jane's My risk assessments.** The 17 fixture assessments, newest by `generatedDate`, moved `ASM-E2E-NAV-OWNER-001` to page 2 once the desktop run had added releases. That failed five mobile `@journey` tests: `assessment-navigation-lifecycle`, three in `exports-and-imports` and one in `request-notes`.
- **Fix:** In the seed (decisions 6 and 7). Two new tests in the fixture test prove both orders.
- **Files modified:** `seed-management-metrics.ts`, `management-metrics-seed.integration.test.ts`
- **Commit:** `baa870e4f`. Gate run 2 passed: this was the first of three allowed fix attempts.

### Other deviations

3. **Pilot amendment 12's copy.** The plan names the trend's current figure `{n} now`. The spec asserts the amended name, `{n} now: {Rating} {Risk|Risks}, released and open` (P21-E10). Amendments 13 and 14 name copy no 21-18 spec reads.
4. **Task 1 verify run 2's EXIT=1** came from my own untracked spec, written while it ran. Run 3 on the committed tree passed. No source changed between runs 2 and 3 apart from the spec's commit.
5. **P21-E9's narrowing was not used.** `analyst-insights.spec.ts` passed whole on its own in Task 3's verify.

## Known Stubs

None. Every figure the spec reads comes from served data.

## Threat Flags

None. The plan adds a development fixture behind `csrmUatFixturesEnabled()` and test code. The spec's Strapi calls only prove refusals, through the existing helper.

## For later plans
- Any new fixture of Jane's must keep its ordering keys older than the fixtures other specs find on first pages: `updatedAt` (Home, My requests), `generatedDate` (My risk assessments), and the feed's dates (`submittedDate`, questionnaire `releasedAt`/`generatedDate`, assessment `generatedDate`/`approvalDate`). Otherwise those specs need to page.
- A fixture that needs an early-closed acceptance round must close it through `closeAcceptanceRoundAndReopen`, or hold none.

## Self-Check: PASSED
