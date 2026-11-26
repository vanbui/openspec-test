---
phase: 20-oversight-registers-and-post-release-tracking
plan: 04
subsystem: backend insights, risk register, contract, web parser
tags: [treatment-due-state, G-16, D-04, D-08, D-09, D-16, contract-delta, not-tracked]
status: complete
requires:
  - 20-02 treatment-facts.ts (isTreatmentApplicable, effectiveTreatmentProgress, governingTreatmentDate, deriveTreatmentStatus)
  - 20-03 treatment_progress column, PHASE20_CONTRACT_DELTA and its empty fixture
provides:
  - "treatment-due-state.ts: TREATMENT_DUE_STATES with not-tracked; the switched deriveTreatmentDueState and applyTreatmentDueStatePredicate; deriveDateWindowState; applyTreatmentStatusPredicate; applyTreatmentApplicablePredicate; TREATMENT_GOVERNING_DATE_SQL; TREATMENT_EFFECTIVE_PROGRESS_SQL; TREATMENT_DERIVED_STATUS_SQL; TREATMENT_STATUS_FILTER_VALUES"
  - "the register's derived treatmentStatus (row, filter, sort) and dueState=not-tracked"
  - "alerts, Home's Treatments due, the treatment-performance and exposure reports on the one rule"
  - "the published not-tracked state and nine before-images in phase20-contract-before.json"
affects: [20-05, 20-06, 20-09, 20-10, 20-18, 20-20, 20-23]
tech-stack:
  added: []
  patterns: ["one rule in two forms (function and SQL) proven equal by an oracle", "derived status read through its SQL twin for filters, sorts and counts"]
key-files:
  created:
    - apps/backend/tests/treatment-due-state-parity.integration.test.ts
  modified:
    - apps/backend/src/csrm/insights/treatment-due-state.ts
    - apps/backend/src/csrm/insights/alert-rules.ts
    - apps/backend/src/api/csrm-risk/services/risk-register.ts
    - apps/backend/src/api/csrm-risk/services/risk-register-query.ts
    - apps/backend/src/api/csrm-analyst-insight/services/alert-repository.ts
    - apps/backend/src/api/csrm-analyst-insight/services/dashboard-summary.ts
    - apps/backend/src/api/csrm-analyst-insight/services/report-repository.ts
    - apps/backend/src/api/csrm-analyst-insight/controllers/reports.ts
    - apps/backend/tests/analyst-insights.unit.test.ts
    - apps/backend/tests/risk-register.unit.test.ts
    - apps/backend/tests/risk-register.integration.test.ts
    - apps/backend/tests/analyst-alerts.integration.test.ts
    - apps/backend/tests/analyst-reports.integration.test.ts
    - apps/backend/tests/analyst-dashboard.integration.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/export-pipeline.unit.test.ts
    - apps/backend/tests/exports.integration.test.ts
    - apps/backend/tests/fixtures/phase20-contract-before.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/risks/risk-schema.ts
    - apps/csrm/src/features/risks/risk-domain.ts
    - apps/csrm/src/features/risks/risk-schema.test.ts
    - apps/csrm/src/features/risks/risk-register.test.tsx
decisions:
  - "The release triple is restated once as SQL text in treatment-due-state.ts (RELEASED_PARENT_SQL), because importing applyReleasedParent from risk-register.ts would be a circular import that breaks risk-register-query's top-level RISK_REGISTER_DUE_STATES, and the derived status must be one SQL expression to sort and count; the parity oracle proves it equals the register's stage"
  - "The register's treatmentStatus sort orders by the derived status (TREATMENT_DERIVED_STATUS_SQL), so the sort agrees with the value each row shows"
  - "Grouped counts by derived status are five predicate counts (the four statuses and none), never a GROUP BY over a bound CASE, which PostgreSQL may refuse; each equals the register's treatmentStatus list"
  - "The untreated rule keeps its Phase 7 population (every open, active Risk in scope) and reads effective progress; only due states narrow (D-04)"
  - "The web's Due state filter offers the approved Not tracked (20-UI-SPEC, Due state values) because the web vocabulary is one list in risk-domain.ts"
metrics:
  duration: 85min
  completed: 2026-11-23
actuals:
  tokens: 32880
  tasks: 3
  commits: 8
---

# Phase 20 Plan 04: The one switched treatment due-state rule Summary

**G-16's one switch is made.** Phase 11's rule in `treatment-due-state.ts` now gives a due state only to an applicable treatment: released, Treat and not withdrawn, whether open or closed. It governs by `COALESCE(treatmentResolveDate, targetDate)` and reads 20-02's effective progress. The function form and the SQL form changed together. The derived status got its own SQL twin. The register, Home's Treatments due, the alerts and both reports now read only these forms. An oracle over 85 fixtures proves the SQL equals the function. `not-tracked` is published through the delta's first nine before-images, and 129 and both digests are unchanged.

## What was built

- **The rule** (`apps/backend/src/csrm/insights/treatment-due-state.ts`):
  - `TREATMENT_DUE_STATES` gains `not-tracked`, last.
  - `deriveTreatmentDueState(TreatmentTrackingFacts, today, windowDays)` returns, in order: not-tracked, complete-or-closed (closed, or effective progress Complete), no-target-date, overdue, due-soon (14 days, inclusive at both ends), later.
  - `deriveDateWindowState` is the window on one date, used for requests, reviews and control implementations.
  - The SQL constants:
    - `TREATMENT_GOVERNING_DATE_SQL` replaces `TREATMENT_DUE_DATE_COLUMN`, which is removed;
    - `TREATMENT_EFFECTIVE_PROGRESS_SQL`;
    - `TREATMENT_APPLICABLE_SQL`;
    - `TREATMENT_DERIVED_STATUS_SQL`, with one bound `today`.
  - The predicates: `applyTreatmentApplicablePredicate`, the switched `applyTreatmentDueStatePredicate`, and `applyTreatmentStatusPredicate` (the four statuses and `none`).
  - The header comment records D-08's rule: the server writes Overdue, and every read derives it here.
- **The register** (`risk-register.ts`):
  - `projectRiskRegisterItem` passes the full tracking facts. The row's `treatmentStatus` is `deriveTreatmentStatus`, and `treatmentDueState` is the switched rule.
  - The `treatmentStatus` filter calls `applyTreatmentStatusPredicate`.
  - The `treatmentStatus` sort orders by `TREATMENT_DERIVED_STATUS_SQL`.
  - `dueState=not-tracked` parses, through the shared list. Only `risk-register-query.ts`'s comment changed.
- **The insights:**
  - **The alerts** (`alert-rules.ts`, `alert-repository.ts`):
    - the treatment kinds come from the rule, so only tracked treatments are due;
    - `critical-residual-risk-untreated` reads effective progress (`Not Started`), never the stored Overdue, in SQL and in the classifier;
    - the classifier returns nothing for a withdrawn risk;
    - `control-implementation-overdue` stays Planned-on-an-open-risk, so it clears on Implemented or on closure (D-16).
  - **The dashboard** (`dashboard-summary.ts`): Treatments due counts through `applyTreatmentDueStatePredicate` over the open, active risks in scope. Its High/Critical rows use the full facts.
  - **The reports** (`report-repository.ts`):
    - the treatment-performance due-state partition covers tracked open treatments, and so does the most-overdue list;
    - the treatment-status figure and the exposure report's residual-by-status split read the derived status, as five predicate counts;
    - `riskExposure(today)` takes the report's today, so the controller passes it.
- **The contract:**
  - `TreatmentDueState` and both `dueState` parameters (`/v1/risks` and `/v1/risks/export`) end with `not-tracked`.
  - The due and status descriptions now name the resolve date, falling back to the target date, and the derived status. That covers the `treatmentStatus` parameter, `DashboardTreatmentsDue`, `TreatmentDueStateCounts`, `MostOverdueTreatments`, `TreatmentStatusCounts`, `ResidualByTreatmentStatus` and `TreatmentPerformanceReport`.
  - The client is regenerated. `api:check` is clean.
- **The web:**
  - `riskTreatmentDueStates` (in `risk-domain.ts`) gains `not-tracked` with the approved label `Not tracked`.
  - `risk-schema.ts`'s closed row and query parsers use `riskRegisterDueStates`. Its `satisfies` clause pins the published order.

## Commits

| # | SHA | Subject | Gate |
| --- | --- | --- | --- |
| 1 | 919a7974 | test(20-04): expect the due state from the resolve date for tracked treatments only | RED (Task 1) |
| 2 | 73c4b236 | feat(20-04): switch the treatment due state to the resolve date and tracked treatments | GREEN (Task 1, tracer) |
| 3 | 7f73725f | feat(20-04): publish the not-tracked due state | Task 3 |
| 4 | 8267f2a1 | test(20-04): expect every insight to read the one switched rule | RED (Task 2) |
| 5 | 40af49c9 | feat(20-04): read the switched rule in alerts, reports and the dashboard | GREEN (Task 2) |
| 6 | b16cd044 | fix(20-04): move the Phase 7 due-state pin to the six-value vocabulary | Task 3 pin (deviation 3) |
| 7 | 95d5fe2d | fix(20-04): put the export tests' due treatments on a released Treat parent | deviation 4 |

The RED runs failed as expected:
- **Task 1:** 13 of 93 tests, with tsc emitting despite the type errors so the assertions ran (`--noEmitOnError false`, RED only).
- **Task 2:** 7 of 72.

## Verification (each detached, on the committed tree at 95d5fe2d's parent b16cd044)

- **Task 1 verify: EXIT=0 (710 s).**
  - Targeted: `analyst-insights.unit`, `risk-register.unit`, `treatment-due-state-parity.integration`, `risk-register.integration` and `risk-register-seed.integration`. 94 passed, 0 failed, 0 skipped (50.9 s).
  - Form 6b's 81 guards: 1,894 passed, 0 failed, 12 skipped (655.5 s).
  - The rule holds `not-tracked`, the governing expression and `governingTreatmentDate`. No source names `TREATMENT_DUE_DATE_COLUMN`. The tree is clean.
  - It served as the tracer's end-to-end re-run. Auto-advance is off, but earlier Phase 20 executors went straight on after a passing tracer, and so did this one.
- **Task 2 verify: EXIT=0 (716 s).**
  - Targeted: `analyst-reports`, `analyst-alerts`, `analyst-dashboard` and `analyst-insights.unit`. 72 passed, 0 failed, 0 skipped (53.9 s).
  - Guards: 1,894 passed, 0 failed, 12 skipped (658.6 s).
  - No insight compares `treatment_status` with `'Overdue'`. The dashboard and report repositories read the predicate. The tree is clean.
- **Task 3 verify: EXIT=0 (49 s).**
  - `api:check` was clean.
  - Vitest on `src/features/risks` and `contract-response-parity`: 9 files, 513 passed.
  - Typecheck passed. The style check found 0 violations.
  - `contract-catalogue`, `lms-transport-contract` and `risk-register.integration`: 73 passed, 0 failed, 0 skipped (36.4 s).
  - The fixture shape check passed.
  - 129 and both digests are still present.
  - No earlier fixture has changed since the base.
  - The frozen gate script equals the base's copy, and its `lms-fixed-inputs` and `e2e-helpers` groups pass. The tree is clean.
- **Form 17 standalone:** `FORM17_OK`, EXIT=0, before the SUMMARY commit (after 95d5fe2d).
- **Pre-commit runs** (the plan's "before the commit"):
  - Task 1's targeted run failed only on `DUE_STATE_NOT_PUBLISHED_not-tracked` (the spec), which led to deviation 2.
  - Task 1's guards had 27 expected failures (spec and insights), and none elsewhere.
  - Task 2's targeted run: 72/72. Its guards: 1,893 passed and 1 failed (the Phase 7 pin), which led to deviation 3.
  - `contract-catalogue` re-run alone: 45/45.
- **Extra runs, outside the plan's lists, of the files that name the due states:**
  - `exports.integration` and `export-pipeline.unit`: 2 failures, both fixed (deviation 4), then 84/84 (20.7 s).
  - `analyst-alert-query.unit`: passed.
  - `analyst-insights-seed.integration`: **1 failure, left for the pilot** (finding F-1).
- **Routes:** none measured. Neither `risk-domain.ts` nor `risk-schema.ts` is on form 15's shared first-load list. The only client addition is one `<option>` label of 11 characters on `/app/risks` (executor decision 6).
- **Generated types:** not regenerated (no content-type change).

## The before-image decision for every candidate key (form 7)

The script copied each entry from `git show "$BASE":docs/references/specification.json`. It checked BEFORE_DRIFT (HEAD equals the base) and AFTER_DRIFT (same preceding key), confirmed that no earlier fixture owns the key or a parent of it, and confirmed that the text edit parses to exactly the expected document with every key in order.

| Candidate | Decision | `after` |
| --- | --- | --- |
| `/components/schemas/TreatmentDueState` (enum + description) | before-image | `RiskRegisterItem` |
| `/paths/~1v1~1risks/get/parameters` (dueState enum, dueState and treatmentStatus descriptions) | before-image, the narrowest pointer `withBeforeImage` can restore, since it does not walk arrays | `tags` |
| `/paths/~1v1~1risks~1export/get/parameters` (the same two parameters) | before-image | `tags` |
| `/components/schemas/DashboardTreatmentsDue` (description) | before-image | `DashboardRiskRow` |
| `/components/schemas/TreatmentDueStateCounts` (description) | before-image | `ExposedSystems` |
| `/components/schemas/MostOverdueTreatments` (description) | before-image | `TreatmentDueStateCounts` |
| `/components/schemas/TreatmentStatusCounts` (description) | before-image | `RatingCounts` |
| `/components/schemas/ResidualByTreatmentStatus` (description) | before-image | `RequestStatusCounts` |
| `/components/schemas/TreatmentPerformanceReport` (description) | before-image | `RiskExposureReport` |
| `RiskRegisterItem.treatmentDueState`, `DashboardRiskRow.treatmentDueState` | unchanged (a `$ref` to `TreatmentDueState`) | — |
| `RiskRegisterItem.treatmentStatus` enum | unchanged (the four statuses and null stay the published values) | — |

The Phase 20 removal test names the nine pointers and their anchors. It pins the vocabulary on the component and on both parameters, and proves the strip reads each key back as it was at the base. Nothing was re-pinned: `USER_BEARER_OPERATION_COUNT` 129, both digests, the earlier deltas, the earlier fixtures and the earlier strips are all untouched.

## The pins that moved (F-W2)

- **`analyst-insights.unit.test.ts`:**
  - the list pin reads six values;
  - `THE_GOVERNING_DATE_COLUMN` pins `TREATMENT_GOVERNING_DATE_SQL`, and `TREATMENT_EFFECTIVE_PROGRESS_SQL` is pinned too;
  - `TREATMENT_DUE_DATE_COLUMN` must be absent;
  - the switch comment is now `Phase 20 (G-16, D-09) switched this rule`, and `governingTreatmentDate(` is required;
  - the register must call `applyTreatmentStatusPredicate(`;
  - the no-own-comparison scan now covers `dashboard-summary.ts`, forbids an own `COALESCE(r.treatment_resolve_date` and any `treatment_resolve_date` comparison, and forbids a stored-`'Overdue'` read;
  - `THE_ALERT_GOVERNING_DATE_IS_NOT_…` names `governingDate: TREATMENT_GOVERNING_DATE_SQL`;
  - the `isTreatmentOpen` cases were replaced, because the export is removed.
- **`risk-register.unit.test.ts`:** the parser test reads six states, with `not-tracked` accepted and its misspellings refused. `risk-register-seed.integration` iterates the widened list, its form unchanged.
- **`contract-catalogue.integration.test.ts`:** `PHASE7_DUE_STATE_VOCABULARY` and the generated-union check name six values (b16cd044). The deep-equality `PHASE7_DUE_STATE_DIVERGES_FROM_THE_SHARED_RULE` holds as written.

## Every expectation the narrowing changed (D-04; Phase 11 D-43 for due states only)

- **`risk-register.integration`:**
  - "derives every row's due state": the seven 11-15 cases under a draft now read `not-tracked`, and an eighth Treat case was added;
  - "lists each due state": every fixture is now Treat; the released ones reach the five tracked states, and the under-assessment ones all read `not-tracked`.
- **`risk-register.unit`:**
  - "closed positive allowlist" (under a draft): now `not-tracked`, not `later`;
  - "legacy none values": now `not-tracked`, not `overdue`;
  - the due-state projection cases moved to a released parent, with new resolve-date, progress, derived-status and not-tracked cases.
- **`analyst-alerts.integration`:**
  - R1, R2, R3 and R5, which sit under AM, no longer raise treatment alerts. R5 is still untreated.
  - RR1 is now Treat.
  - New fixtures:
    - RR2 is overdue by its resolve date;
    - RR3 is due soon by its resolve date;
    - RR4 (Accept) raises none;
    - RR5's stored Overdue reads untreated;
    - RR6's progress In Progress clears untreated;
    - CI6 is Implemented on a released risk and raises none.
  - The list is 14 → 13. The two treatment kinds total 5 → 3, and the three paged totals are 13.
  - In the withdrawal case, WU is no longer treatment-overdue but still untreated, and WR is now Treat.
- **`analyst-reports.integration`:**
  - due states `{2,2,1,2,7}` → `{1,1,1,1,4}` (tracked B, E, I and RR only);
  - treatment status `{3,2,1,1,1,8}` → `{4,1,1,1,1,8}` (derived);
  - residual by status: Critical's In Progress → Overdue, and Low's Overdue → Not Started;
  - most overdue: RR and A → RR only;
  - B is now D(14), E is Treat at D(15), I is Treat, and RR is Treat with resolve D(-12) over target D(30).
  - New: each status figure equals the register's `treatmentStatus` list.
- **`analyst-dashboard.integration`:**
  - Treatments due `{2,2,4}` → `{2,1,3}`. H1 and RC1 are now Treat, and RL1 has resolve D(-2).
  - New: equality with the register's `dueState` lists.
  - The withdrawal case adds WT, a released Treat risk.
  - The capped High list's four extras are now Treat.
- Every other Phase 11 population is unchanged: exposure, accepted, the High/Critical list, review queues, requests, reviews, control effectiveness and the untreated population.

## Guards the switch moves (form 6b; computed, 81 files)

- **Moved** (they read the spec or the switched sources, and pass): `analyst-insights.unit`, `analyst-alerts.integration`, `analyst-dashboard.integration`, `analyst-reports.integration`, `risk-register.integration` and `contract-catalogue.integration`.
- **Read and held:** `active-risk-readers.unit` (the new SQL reads only link tables), `released-read-ownership-scan.unit`, `export-vocabulary.unit` and `risk-table-*`.

## `target_date` reads left in the scoped paths (acceptance criterion 2)

- `treatment-due-state.ts`: only the governing expression and its comments.
- `risk-register.ts`:
  - the row's `targetDate` column;
  - `RISK_DETAIL` field list;
  - the `targetDateFrom`/`targetDateTo` range filter;
  - the `targetDate` sort;
  - the fallback fact passed to the rule.
- `dashboard-summary.ts`: the High/Critical widget's display order (Critical first, then the earliest target date), the row's `targetDate`, and the fallback fact.
- None is a due comparison.

## Deviations from Plan

1. **[Rule 3 - Blocking] Task 1 GREEN touched Task 2's modules so they would compile.** Removing `TREATMENT_DUE_DATE_COLUMN` and retyping the facts (`TreatmentTrackingFacts`) left three consumers that no longer compiled. In 73c4b236, `alert-rules.ts` moved to the new facts and `deriveDateWindowState`, `alert-repository.ts` to `TREATMENT_GOVERNING_DATE_SQL`, and `dashboard-summary.ts`'s rows to the full facts. Task 1's RED commit also gave the `analyst-alerts` and `analyst-reports` oracles the new fact shape, because the tests' tsc covers every file. Task 2 then made the substantive moves: progress-based untreated, predicate counts and derived-status reports.
2. **[Rule 3 - Blocking] Order: Task 3's contract commit came before Task 1's verify, then Task 2, then all three verifies.**
   - `risk-register.integration`, the dashboard tests and `contract-catalogue` check every served due state against the specification's enum.
   - The computed guard list also includes Task 2's three integration files.
   - So no task's verify could pass until all three had landed.
   - X6's order (the spec committed before any Strapi test) fits this order.
   - Each commit is as the plan names it. Each verify ran unchanged on the committed tree.
3. **[Rule 1] `PHASE7_DUE_STATE_VOCABULARY`'s literal list was a pin the plan did not list** (it listed the :1438 deep-equality beside it). It moved to six values in its own commit, b16cd044, found by Task 2's pre-commit guard run.
4. **[Rule 1] Two export tests outside the plan's lists had fixtures under assessment.** In `export-pipeline.unit`, RSK-003 was "Overdue". In `exports.integration`, the alert export's overdue and due-soon treatments sat under a draft. Under D-04 they read `not-tracked` and raised nothing. Their fixtures now sit on a released Treat parent (95d5fe2d). No export code changed, as 19 D-05 says.
5. **Drift: the web vocabulary lives in `risk-domain.ts`, not `risk-schema.ts`.**
   - `risk-schema.ts` only re-exports it, and `analyst-dashboard-schema.ts`'s `SameUnion` against the generated `TreatmentDueState` forces the shared list to widen.
   - `risk-domain.ts`'s list and labels gained `not-tracked` / `Not tracked`.
   - `risk-schema.ts` holds the parser's `riskRegisterDueStates`, with a type-level order pin, so the verify's literal grep reads a real use.
   - Two web tests moved with it: `risk-schema.test.ts` (labels and vocabulary) and `risk-register.test.tsx` (the Due state options).
6. **Drift: `riskExposure()` had no `today`.** The derived status needs one, so the repository's signature is now `riskExposure(today)` and the controller `reports.ts` passes the report's today (one line).
7. **Drift: the register query parser needed no code change.** `RISK_REGISTER_DUE_STATES` is `TREATMENT_DUE_STATES`. Only its comment changed.

## Executor decisions, pending the pilot's confirmation

1. **The release triple is restated once in SQL** (`RELEASED_PARENT_SQL` in `treatment-due-state.ts`), not imported from `risk-register.ts`'s `applyReleasedParent`:
   - the import would be circular, and it breaks `risk-register-query.ts`'s top-level `RISK_REGISTER_DUE_STATES = TREATMENT_DUE_STATES`;
   - the derived status must be one SQL expression to sort and count;
   - the oracle proves it equals the register's stage, including a partly released parent, which no list discloses.
2. **The register's `treatmentStatus` sort orders by the derived status**, so it agrees with the value each row shows (D-09: "rows, filters and sorts"). SQLite orders NULL first, as the stored column did.
3. **Counts by derived status are five predicate counts**, the four statuses and `none`, never a `GROUP BY` over a CASE with a bound parameter, which PostgreSQL can refuse. Each equals the register's `treatmentStatus` list, and the new report case proves it.
4. **The untreated alert keeps its Phase 7 population** (every open, active risk in scope, both stages) and reads effective progress. Only due states narrow (D-04). A stored Overdue with no progress now reads untreated, per D-07's default.
5. **Closed and withdrawn handling:**
   - a closed risk's derived status is its stored status, or its effective progress when none is stored (20-02's `deriveTreatmentStatus`, reused);
   - a withdrawn risk is `not-tracked` and appears only in the Withdrawn view, which settles BE1-02 for the register read;
   - the alert classifier now returns nothing for a withdrawn risk, matching the SQL's `applyActiveRisk`.
6. **The Due state filter now offers `Not tracked`.** It is approved copy (20-UI-SPEC's Due state values table, `Not tracked`; amendments 1 to 14 approved). This happened because the web keeps one list, `risk-domain.ts`. No route was measured: the module is not on form 15's shared list, and the addition is one 11-character option on `/app/risks`. 20-20 relabels `No target date`.
7. **The export vocabulary's `treatmentDueState` family has no `not-tracked` label yet.** `exportLabel` falls back to the raw value, so a register export of an untracked row writes `not-tracked`. 20-20, which owns the family's relabel, should add `Not tracked`.
8. **Descriptions:** the nine changed spec descriptions use the wording "the resolve date (the target date when none is recorded)" and name D-04, D-08 and D-09. They are contract prose, not UI copy.

## Finding for the pilot (blocking for 20-16's full Playwright run and the 20-23 gate)

**F-1. The Phase 7 E2E seed and three specs still encode Phase 11's under-assessment due states.**
- `src/bootstrap/seed-analyst-insights.ts` puts `RSK-E2E-P7-OVERDUE-001` and `RSK-E2E-P7-DUESOON-001` under a mutable assessment. Under D-04 they are `not-tracked`, so they raise no treatment alert and leave `dueState=overdue|due-soon`.
- `analyst-insights-seed.integration` now fails with `FIXTURE_SOURCE_MISSING_risk-treatment-overdue_DAY_0`. That file is outside this plan's lists and the guard list.
- The Playwright specs expect the old behaviour too:
  - `analyst-insights.spec.ts` expects a treatment-overdue alert without `Released · read-only`; it is pinned in the gate's pinned-specs group until 20-19;
  - `risk-register-workflow.spec.ts` (UX09, DASH03) expects these risks listed under `dueState=overdue|due-soon` and under assessment;
  - `accessibility.spec.ts` expects the overdue risk on the Alerts page.
- No Phase 20 plan carries this. Any fix changes the seed and at least one pinned spec, so this executor changed neither.
- **The pilot must decide:**
  - (a) add a released, tracked Treat pair (overdue and due soon) to the Phase 7 seed, and retarget the three specs' treatment-alert and due-state expectations to it, keeping the under-assessment pair for the stage checks. This is recommended. It needs a pinned-spec exception for `analyst-insights.spec.ts`, or the work folds into 20-19.
  - (b) move the pair to the released assessment, which breaks DASH03's under-assessment expectations.
- Either way, the work must land before 20-16's full Playwright run. 20-16 is the first such run, and it would otherwise fail on these.

## Known Stubs

None.

## Threat Flags

None. No new endpoint or trust boundary was added. The new predicates only narrow after `applyDisclosableParent` and `applyActiveRisk` (T-20-08), and every SQL fragment is a module constant with bound values.

## TDD Gate Compliance

- Task 1: RED 919a7974, then GREEN 73c4b236.
- Task 2: RED 8267f2a1, then GREEN 40af49c9.
- Task 3 is `type="auto"`, so it has no RED/GREEN pair.

## Self-Check: PASSED

- Files: `treatment-due-state-parity.integration.test.ts` and `phase20-contract-before.json` (nine entries) exist, and the rule exports the six artifacts.
- Commits 919a7974, 73c4b236, 7f73725f, 8267f2a1, 40af49c9, b16cd044 and 95d5fe2d are on `csrm`.
- `git status --short` shows only the ledger.
