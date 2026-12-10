---
phase: 21-management-dashboards-and-metrics
plan: 16
subsystem: analyst-reports
status: complete
tags: [reports, risk-exposure, risk-matrix, heat-map, information-assets, risk-types, accepted-risks-and-exceptions, confirmed-acceptances, treatment-owner, p90-days-to-release, control-effectiveness, under-assessment, report-export, export-vocabulary, contract-delta, before-images, route-budget, p21-e9, dash-04, dash-05, tdd]
requires:
  - "21-12: riskHeatMapCounts({ repository, filters, today }), createStrapiRiskRegisterRepository(strapi).count(filters, today), RISK_REGISTER_DECISION_REVIEWS, applyReleasedParent, applyUnderAssessmentParent, applyActiveRisk"
  - "21-04: RiskMatrixPair"
  - "21-06/21-08: timeToReleaseSample (medianDays, p90Days, sampleSize, truncated, submissionFallbackCount); REPORT_PARAMETERS"
  - "Phase 20 (G-16): applyTreatmentDueStatePredicate in treatment-due-state.ts"
  - "Phase 19: the report export (report-tables.ts, both export-vocabulary.json copies)"
provides:
  - "GET /api/v1/reports/risk-exposure: heatMap (21-12's aggregate over stage=released&state=open with the report's scope), exposedInformationAssets, riskTypes, acceptedReviews; acceptedByResidualRating counts confirmed acceptances (decisionReview=confirmed)"
  - "GET /api/v1/reports/treatment-performance: dueByTreatmentOwner (released open Risks overdue and due soon per treatment owner, top 10, through the one due rule)"
  - "GET /api/v1/reports/assessment-throughput: p90DaysToRelease { value, submissionFallbackCount } from the median's one sample"
  - "GET /api/v1/reports/control-effectiveness: released open Risks by default, and underAssessment { implementationStatus } apart"
  - "specification: RiskHeatMap on RiskExposureReport; ExposedInformationAsset(s), RiskTypeExposure(Row), ReviewStateCounts, AcceptedReviews, DueByTreatmentOwner(Row), P90DaysToRelease, ControlEffectivenessUnderAssessment; the four report schemas and the report operation's description modified under four before-images"
  - "export: six new tables in both vocabulary copies (risk-matrix, exposed-information-assets, risk-types, accepted-risks-and-exceptions, due-by-treatment-owner, control-effectiveness under-assessment)"
  - "web: Risk matrix, Most exposed Information Assets, Risk Types, Accepted risks and exceptions, Overdue and due soon by treatment owner, the 90th percentile tile, control effectiveness's Released Risks only copy and its Under assessment section; analyst-insights.spec.ts's report sections"
affects: ["21-17", "21-18"]
tech-stack:
  added: []
  patterns:
    - "A report figure that opens a register list is the register's own count (or its heat-map aggregate) with the link's filters, never a parallel query"
    - "A control figure follows the register stage its row header opens: released by default, under assessment apart, never added together"
    - "A report table's export rows are mapped in report-tables.ts; headings and column labels live only in the vocabulary"
key-files:
  created: []
  modified:
    - apps/backend/src/api/csrm-analyst-insight/services/report-repository.ts
    - apps/backend/src/api/csrm-analyst-insight/services/report-definitions.ts
    - apps/backend/src/csrm/exports/report-tables.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - apps/csrm/src/features/exports/export-vocabulary.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase21-contract-before.json
    - apps/backend/tests/analyst-reports.integration.test.ts
    - apps/backend/tests/exports.integration.test.ts
    - apps/backend/tests/helpers/strapi-http-harness.ts
    - apps/csrm/src/features/reports/report-schema.ts
    - apps/csrm/src/features/reports/report-presentation.ts
    - apps/csrm/src/features/reports/report-copy.json
    - apps/csrm/src/features/reports/risk-exposure-report.tsx
    - apps/csrm/src/features/reports/treatment-performance-report.tsx
    - apps/csrm/src/features/reports/control-effectiveness-report.tsx
    - apps/csrm/src/features/reports/test-fixtures.ts
    - apps/csrm/src/features/reports/report-views.test.tsx
    - apps/csrm/src/features/reports/report-presentation.test.ts
    - apps/csrm/src/features/reports/report-schema.test.ts
    - apps/csrm/src/features/reports/report-service.test.ts
    - apps/csrm/src/features/reports/reports-pages.test.tsx
    - apps/csrm/src/features/reports/figure-link-audit.test.ts
    - apps/csrm/src/features/exports/export-vocabulary.test.ts
    - apps/csrm/src/lib/testing/e2e-ui-state-route-authorization.test.tsx
    - apps/csrm/e2e/analyst-insights.spec.ts
decisions:
  - "21-16: decisions 1, 3, 6 to 15 and 17 to 19 and deviations 1 to 9 confirmed by the pilot (P21-E10); decisions 5 and 16 reversed by the pilot (P21-E10) and fixed (see Fixes after P21-E10); decisions 2 and 4's copy approved as pilot amendment 14 (P21-E10)."
metrics:
  duration: 170min
  completed: 2026-12-05
  tasks: 4
  files: 28
estimate:
  tokens: 180000
  tasks: 4
actuals:
  tokens: 45300
  tasks: 4
  commits: 9
---

# Phase 21 Plan 16: The Existing Reports' Additions Summary

The four existing reports carry D-20's figures, each opening its records. Risk exposure serves `heatMap`, 21-12's one heat-map aggregate (`riskHeatMapCounts` over the register's `stage=released&state=open` with the report's scope), shown as `Risk matrix` after the ratings; `Most exposed Information Assets`, `Risk Types` and `Accepted risks and exceptions` (by review state, with an Exceptions column), each cell the register's own count; and its Accepted figures now count confirmed acceptances only (`decisionReview=confirmed`, the amendment's report half). Treatment performance lists `Overdue and due soon by treatment owner` through `applyTreatmentDueStatePredicate`. Assessment throughput gains the `90th percentile days to release` tile from the median's one sample. Control effectiveness counts released open Risks' mitigation controls by default (`Released Risks only.`) and those under assessment apart in a last `Under assessment` section. All six new tables export with the page's headings. Report routes measure 275,947 of 300,000.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` in every verify (`PHASE_21_BASE=4d34e541`). Each verify's base read and first-parent segment walk passed: no merge since the base. Form 17 read `PHASE_21_GATE` from its single line.

## What was built

### Task 1 (tracer): the risk matrix
- `riskExposure.heatMap` is `riskHeatMapCounts({ repository: createStrapiRiskRegisterRepository(strapi), filters: releasedOpenFilters(scope), today })`. It is never a parallel query, and above the cap it serves `available: false`. `underAssessment` is unchanged.
- Spec: `RiskExposureReport.heatMap` (`RiskHeatMap`). `RiskExposureReport` is imaged after `RiskExposureUnderAssessment`.
- Web: `Risk matrix` after the ratings, drawn with `RiskMatrixPair`. Each cell and off-scale count opens its released open list with the report's filters. The section reads `Not available` above the cap. The Under assessment section carries the matrix's link row.

### Task 2: assets, Risk Types, review states, confirmed acceptances
- `exposedInformationAssets` is the systems query's twin over the Risk's Information Asset (top 10, with `total` and `truncated`).
- `riskTypes` is `{ rows: { riskTypeDocumentId, name, critical, high, all }, total }`: top 10 by all, then critical, high, name.
- `acceptedReviews` holds four register counts per column, with the Exceptions column adding `exception: "yes"`.
- `acceptedByResidualRating` is five register counts with `decisionReview: "confirmed"`. `acceptedRisks()` and its WA-05 interim are gone.
- Spec: six closed schemas, and the `RiskExposureReport` description now names the confirmed acceptances.
- Web: three sections after the Information Systems. The Accepted tile and the ratings table's Accepted links carry `decisionReview=confirmed`.

### Task 3: due by treatment owner, and the 90th percentile
- `dueByTreatmentOwner` reads `applyTreatmentDueStatePredicate(openReleasedRisks(connection), state, …)` for overdue and for due soon. It joins the treatment owner link and groups by owner.
- Owner names come from a separate `idambox_users` read. Owners are ordered overdue, then due soon, then name, then documentId; top 10 with a total.
- `p90DaysToRelease` is `{ value: sample.p90Days, submissionFallbackCount }` from the same sample and scope as the median.
- Spec: `DueByTreatmentOwner`, `DueByTreatmentOwnerRow` (its owner reuses `RiskRegisterUser`) and `P90DaysToRelease`. `TreatmentPerformanceReport` is imaged.
- Web: the owners' section, last on the page. Each Overdue and Due soon cell opens `stage=released&state=open&treatmentOwner=…&dueState=…`. The 90th percentile tile follows the median, with the shortfall line (`{n} of 10 needed`) or the sample lines.

### Task 4: controls by stage, and the export
- **Controls.** `implementationsOnOpenRisksIn(connection, "released" | "under-assessment")` replaces the both-stage reader.
  - `implementationStatus` and `effectivenessRating` read the released branch (`applyReleasedParent`).
  - `underAssessment.implementationStatus` reads the other branch (`applyUnderAssessmentParent`).
  - Spec: `ControlEffectivenessUnderAssessment`. The report operation's description says control effectiveness counts released Risks with those under assessment apart.
- **Web.**
  - Copy: both control sections and the report description read `Released Risks only.`. The new last section is `Under assessment`, described as `Mitigation controls on open Risks not yet released, by implementation status.`
  - Links: row headers carry `stage=released&state=open`, or `stage=under-assessment&state=open` in the new section. The Mitigation controls tile opens `mitigationStatus=any&stage=released&state=open`.
- **Export.**
  - Both vocabulary copies (byte-identical, `cmp`) gain the six tables in page order:
    - `risk-exposure`: `ratings, risk-matrix, residual-by-treatment-status, residual-rating-by-assessment-type, exposed-systems, exposed-information-assets, risk-types, accepted-risks-and-exceptions, under-assessment`
    - `treatment-performance`: `due-state, treatment-status, due-by-treatment-owner`
    - `control-effectiveness`: `implementation-status, effectiveness-rating, under-assessment`
  - `report-tables.ts` maps values only and names no heading.
  - The matrix exports in long form: one row per position, highest likelihood first, each position `{label} ({score})` from the served scale. A last row reads `Not on the scale` with each side's off-scale count.
  - A risk-exposure export with `assessmentType=Project` holds the page's Project figures.
- **analyst-insights.spec.ts.** The `reports` table follows the four reports' new sections and the throughput's third tile. `DASH03_REPORT_SCOPE` reads the exposure page's nine headings. `UX09_FIGURE_CONTROL_ROW_HEADER` proves the row header in Under assessment (`fcb870d8`).

## Contract delta and before-images (form 7 (21); F-B4)

- `PHASE21_CONTRACT_DELTA.schemas` gained these keys. No path, parameter, response, Function or grant was added.
  - Task 1: none; `heatMap` references 21-12's `RiskHeatMap`.
  - Task 2: `ExposedInformationAssets`, `ExposedInformationAsset`, `RiskTypeExposure`, `RiskTypeExposureRow`, `AcceptedReviews`, `ReviewStateCounts`.
  - Task 3: `DueByTreatmentOwner`, `DueByTreatmentOwnerRow`, `P90DaysToRelease`.
  - Task 4: `ControlEffectivenessUnderAssessment`.
- **Before-images** (`PHASE21_REPORT_ADDITION_IMAGES`, each copied by script from the base with its key-before checked):

  | Node | After | Task |
  |---|---|---|
  | `/components/schemas/RiskExposureReport` | `RiskExposureUnderAssessment` | 1 (Task 2 modifies it again) |
  | `/components/schemas/TreatmentPerformanceReport` | `RiskExposureReport` | 3 |
  | `/components/schemas/ControlEffectivenessReport` | `AssessmentThroughputReport` | 4 |
  | `/paths/~1v1~1reports~1{reportKey}/get/description` | `summary` | 4 |

  `AssessmentThroughputReport` keeps 21-08's one image (decision 9). The removal test proves the 21 strip restores each node.
- **Pins that moved:** Phase 7's report contract test, covering the closed components' keys, the new components' properties, the count-shape loop (`ReviewStateCounts`) and positive pins on the confirmed-acceptance and released-controls wording. `USER_BEARER_OPERATION_COUNT` 129 and both digests are unchanged. The closed delta blocks and fixtures are unchanged since the base (each verify's check). No route changed.

## Verification

`$S` is `worker21/exec16`. Each verify was extracted byte for byte from the plan into `$S/21-16-T<k>-verify.sh` (`bash -n` clean) and run detached on the committed tree.

| Run | Log | EXIT | Counts |
|---|---|---|---|
| Task 1 verify (`54117ac1`) | `21-16-T1.log` | **0** | vitest 27 files, 1,486; targeted 163/163; guards 86 files 2,025/2,013/0/12; performance 24 passed |
| Task 2 verify (`24f72903`) | `21-16-T2.log` | **0** | vitest 1,492; targeted 164/164; guards 2,026/2,014/0/12; performance 24 passed |
| Task 3 GREEN pre-commit (Strapi) | `T3-green-pre.log` | 1 | targeted 166/166; guards 2,028/2,014/2/12: the G-16 comment guard (fixed, deviation 6) and the lms HEAD comparison (deviation 5) |
| Task 3 verify (`a00d1fec`) | `21-16-T3.log` | **0** | vitest 1,497; targeted 166/166; guards 2,028/2,016/0/12; performance 24 passed |
| Task 4 RED (Strapi) (`185da082`) | `T4-red.log` | 1 | 140/133/7: the control test, three export tests, three contract tests |
| Task 4 GREEN pre-commit | `T4-green-pre.log` | 0 | web suite 372 files, 10,467/1 (the export header test, updated before the commit); `FORM17_OK`; targeted 167/167; guards 2,028/2,015/1/12 (the lms HEAD comparison only); api:check after staging |
| Task 4 verify as extracted (`563f00dd`) | `21-16-T4-attempt1.log` | **1** | api:check; vitest 1,499; web suite 10,468; typecheck, style, lint; targeted 167/167; guards 2,028/2,016/0/12; vocabulary and file checks; form 17. Then `analyst-insights.spec.ts`: 15 passed, 3 failed: `DASH03_REPORT_SCOPE` (the old five headings), `UX09_FIGURE_CONTROL_ROW_HEADER` (no released control in the seeded database) and `:1046`, the P21-E9 test, at cycle-times' `Time in each stage` after the four reports' rows had passed |
| **Task 4 verify, P21-E9 form** (`fcb870d8`) | `21-16-T4-p21e9.log` | **0** | api:check; vitest 27 files, 1,499; web suite 372 files, 10,468; typecheck, style, lint; targeted 167/167/0/0; guards 86 files 2,028/2,016/0/12; vocabulary order and labels; form 17 `lms-fixed-inputs` and `e2e-helpers`; `SPEC expected=17 unexpected=0 flaky=0 skipped=0` (1.3 min); performance 24 passed, no `HEADROOM_FAIL`; the closed delta blocks; clean tree |

The P21-E9 form is the extracted script with one change: its `analyst-insights.spec.ts` run takes `--grep-invert "a Security Analyst goes from the dashboard to an alert to its source record, and from a tile to its equal list"` (`$S/21-16-T4-verify-p21e9.sh`; word diff `$S/21-16-T4-verify-p21e9.diff`). The test sits at `:1046` after this plan's edits (`:1038` before). In the first run it passed through risk exposure, treatment performance, throughput and control effectiveness, and failed only at cycle-times, the order dependence P21-E9 names.

**Guards (form 6b).** The computed list has 86 files throughout. Its tests went 2,025 (Task 1) → 2,026 (Task 2) → 2,028 (Task 3) → 2,028 (Task 4). `active-risk-readers.unit` and `released-read-ownership-scan.unit` hold without an exemption: the new `csrm_risks` reads start from `activeRiskTable` or call `applyActiveRisk`, and the rest are the register's own count. No guard source changed.

## Route bytes (forms 14 and 15; E-1; F-B23)

The four report routes measure the same at every point.

| Point | `/app/reports/*` | `/app/reports/{reportKey}/records` | `/app/risks` |
|---|---|---|---|
| Before Task 1 GREEN | 275,369 | 269,031 | 285,985 |
| After Task 1 (T1 verify) = before Task 2 GREEN | 275,942 (+573) | 269,031 | 285,985 |
| After Task 2 (T2 verify) = before Task 3 GREEN | 275,945 (+3) | 269,032 | 285,986 |
| After Task 3 (T3 verify) = before Task 4 GREEN | 275,942 (−3) | 269,032 | 285,986 |
| After Task 4 (P21-E9 T4 verify) | 275,947 (+5) | 269,034 | 285,988 |

Every form 14 route after Task 4:

| Route | Bytes | Limit |
|---|---|---|
| `/app` (Requestor and Security Analyst) | 239,217 | 300,000 |
| `/app/requests` | 280,698 | 300,000 |
| `/app/requests/{documentId}` | 283,386 | 300,000 |
| `/app/review/assessments/{documentId}` | 414,049 | 460,000 |
| `/app/review/assessments/{documentId}/risks` | 300,300 | 460,000 |
| `/app/risks` | 285,988 | 300,000 |
| `/app/risks/{documentId}` | 274,184 | 295,000 |
| `/app/reports/risk-exposure` | 275,947 | 300,000 |
| `/app/assessments/{documentId}` | 284,899 | 300,000 |
| `/app/my-risks` | 279,397 | 300,000 |
| `/app/my-risks/{documentId}` | 286,197 | 300,000 |
| `/app/risks?display=heat-map` | 285,988 | 300,000 |
| `/app/reports/cycle-times` | 275,947 | 300,000 |
| `/app/reports/{reportKey}/records` | 269,034 | 300,000 |
| `/app/reports/risk-trend` | 275,947 | 300,000 |
| `/app/reports/ai-assistance` | 275,947 | 300,000 |

No route was over its limit. No budget, override or shared first-load module changed.

## Deviations from Plan

1. **[Rule 3, the 20-22 and 21-15 precedent] E-1's before figures come from the bundle-identical tree.** (confirmed by the pilot, P21-E10) Next's build type-checks the RED tests, so the measurement cannot run on a RED commit (the first attempt before Task 2 ended "Failed to type check"). Each before figure is the previous verify's, because the RED commits change only tests:
   - Task 1: the measurement run before T1 GREEN. One unrelated import-route title flake; the bytes were recorded.
   - Task 2: from Task 1's verify.
   - Task 3: from Task 2's verify.
   - Task 4: from Task 3's verify.
2. **[Process] RED T2 (`1780669b`) left the replaced WA-05 test half-removed**, so the tests did not compile. The repair is folded into GREEN T2 (`24f72903`) and is test-only. Confirmed by the pilot (P21-E10).
3. **[Rule 3] `strapi-http-harness.ts`'s `CsrmFixtureUid` gains `api::csrm-risk-type.csrm-risk-type`** (`24f72903`), so the tests can create Risk Types. The file is not in the plan's list. Confirmed by the pilot (P21-E10).
4. **Tests outside the plan's file list were updated where the new required fields or copy reach them:** (confirmed by the pilot, P21-E10) `test-fixtures.ts`, `report-schema.test.ts`, `report-service.test.ts`, `reports-pages.test.tsx` (the cleared-heading count, the control description and the export header's nine tables), `figure-link-audit.test.ts` and `e2e-ui-state-route-authorization.test.tsx`.
5. **[Process] The pre-commit `lms-transport-contract.unit` guard compares the working spec with `HEAD:`'s.** (confirmed by the pilot, P21-E10) It fails before every spec commit and passes after it (each verify's guards: 0 failed). As in 21-15.
6. **[Rule 1] Task 3's owner query needed the G-16 comment at its `applyTreatmentDueStatePredicate` call.** (confirmed by the pilot, P21-E10) `analyst-insights.unit` counts the comments against the calls; it was added before the commit (`a00d1fec`).
7. **[Rule 2, the plan's behaviour] The control report's description lives in `report-definitions.ts` and `report-copy.json`.** (confirmed by the pilot, P21-E10) Neither is in the plan's list. Both now read `Released Risks only.`, as the plan's behaviour and 21-UI-SPEC §4.4 require.
8. **[P21-E9] Task 4's verify was rerun in the ruled form** after `fcb870d8` updated `DASH03_REPORT_SCOPE`'s headings and moved `UX09_FIGURE_CONTROL_ROW_HEADER` to the Under assessment table. The seeded Playwright database holds mitigation controls only on Risks under assessment, so the released table shows its cleared state. The `:1046` test is unchanged, and the verifier's gap closure fixes its order dependence. Confirmed by the pilot (P21-E10).
9. **[Contract text] The report operation's description still says only assessment-throughput takes a query parameter.** (confirmed by the pilot, P21-E10) That sentence predates 21-08's scope parameters and is out of this plan's scope; only the control-effectiveness clause changed. The pilot sent the sentence to the follow-up amendment as **item 12** (documentation only, for Phase 22's plan check; P21-E10).

## Executor decisions

Decisions 1, 3, 6 to 15 and 17 to 19 are **confirmed by the pilot (P21-E10)**. Decisions 5 and 16 are **reversed by the pilot (P21-E10)** and fixed test-first (see "Fixes after P21-E10"). Decision 2's and decision 4's copy is **approved as pilot amendment 14 (P21-E10)**.

1. Most exposed Information Assets uses the systems' anatomy (bar chart and table, top 10 with the `Showing the top {n} of {total}` note) without a "without an asset" coverage note.
2. The Risk Types and Accepted risks and exceptions section descriptions are new copy (approved as pilot amendment 14, P21-E10):
   - Risk Types: `Risk Types with the most released open Risks, with their Critical and High residual Risks. Select a Risk Type to view its released open Risks.`
   - Accepted risks and exceptions: `Decision reviews by state, with the exceptions among them. Accepted risks and exceptions on released open Risks.`
3. Review-state and Risk Type row labels are plain text, not badges.
4. New cleared-state nouns (approved as pilot amendment 14, P21-E10):
   - `Information Assets with High or Critical residual Risks`
   - `Risk Types on released open Risks`
   - `treatments overdue or due soon`
   - `mitigation controls on Risks under assessment`, with `Mitigation controls appear here while their risk assessment is a draft or in review.`
5. ~~The Accepted tile keeps its supporting text `Released Risks with the treatment action Accept` while its figure and link now count confirmed acceptances.~~ **Reversed by the pilot (P21-E10):** copy that no longer matches its figure is a defect. The tile now reads `Released Risks with an acceptance in force` (pilot amendment 13; `72b4a5366`).
6. `p90DaysToRelease` is `{ value, submissionFallbackCount }`; the tile's sample line reads the median's `sampleSize` and `truncated`.
7. Owner rows carry no row-header link; only their Overdue and Due soon cells link, and Total stays plain.
8. `DueByTreatmentOwnerRow.treatmentOwner` reuses `RiskRegisterUser`.
9. `AssessmentThroughputReport` keeps 21-08's one before-image; only `TreatmentPerformanceReport`, `ControlEffectivenessReport` and the operation description are newly imaged.
10. Owners order by overdue, then due soon, then display name, then documentId.
11. The figure-link audit treats the 90th percentile tile as plain at zero (it links only when it has a value).
12. Both control sections append `Released Risks only.` to their existing descriptions. The report description replaces `Includes Risks under assessment.` with `Released Risks only.`
13. Under assessment's row-header names read `{status}: view the Risks under assessment with {status} mitigation controls`, so they differ from the released rows' names.
14. The control Under assessment section has an ink bar chart beside its table, as the other two control sections do.
15. The Mitigation controls tile opens `mitigationStatus=any&stage=released&state=open`.
16. ~~The Rated Ineffective tile keeps its link to the ineffective-control alerts, which still span both stages (alerts are unchanged, per the plan). Its figure now counts released controls only, so the two can differ when an ineffective control sits on a Risk under assessment.~~ **Reversed by the pilot (P21-E10):** D-26 holds, a figure equals the list it opens. The figure is now the ineffective-control alerts' own count, both stages, with `Includes Risks under assessment` (`f4875ab57`).
17. The released control sections keep their existing cleared state `Mitigation controls appear here when they are added to open Risks.`
18. The matrix export's consequence order within each likelihood is lowest first, as the matrix's columns read. A matrix above the cap exports no row.
19. `reportSectionCopy.riskMatrix` gains `rowHeader: 'Likelihood'` and `columns: ['Consequence', 'Inherent', 'Residual']`, the export's long-form headers, so the web parity test covers the matrix table. The test maps `acceptedReviews` → `accepted-risks-and-exceptions` and `controlsUnderAssessment` → `under-assessment`.

## Fixes after P21-E10

The pilot's ruling P21-E10 (2026-12-05) reversed decisions 5 and 16, approved decisions 2 and 4's copy as pilot amendment 14, and sent deviation 9's stale sentence to the follow-up amendment as item 12. 21-17's executor made the two fixes test-first, after 21-17's own commits:

| Commit | Kind | Subject |
|---|---|---|
| `207c40188` | RED | test(21-16): expect the Accepted tile to say the acceptance is in force |
| `72b4a5366` | fix | fix(21-16): say the Accepted tile counts the acceptances in force |
| `3a7af73dd` | RED | test(21-16): expect Rated Ineffective to equal the alert list it opens |
| `f4875ab57` | fix | fix(21-16): count Rated Ineffective as the ineffective-control alerts it opens |
| `2f6cd6703` | fix (21-17) | records pilot amendments 13 and 14 in 21-UI-SPEC, with the approved-copy snapshot, beside 21-17's amendment 12 |

**Decision 5 (pilot amendment 13).** The risk-exposure `Accepted` tile now reads `Released Risks with an acceptance in force`. The old text was on the tile only (`report-presentation.ts`), so the presentation, view and `analyst-insights.spec.ts` expectations changed with it. The export carries no tile text: its tables and both vocabulary copies are unchanged and still byte-identical (`cmp` in the re-verify).

**Decision 16: the second option, the figure back on both stages.**
- No existing list counts the released-only figure exactly. The register's `mitigationEffectiveness=Ineffective&stage=released&state=open` counts Risks, not mitigation controls, so a Risk with two ineffective controls counts once. The alert list (`GET /v1/alerts`) takes only `kind` and `urgency`, with no stage. A stage filter on the alerts, or a both-stage count in the closed `ControlEffectivenessReport`, would each be a contract change.
- So the tile reads the alert summary beside the report (`GET /v1/alerts/summary`, `byKind['ineffective-control']`, which the contract defines over the same predicate as the list). The alerts link stays. The supporting line reads `Includes Risks under assessment`, 11-UI-SPEC's approved scope line, written without the full stop as the tile's other supporting lines are. The released-only `Effectiveness rating` table keeps its own Ineffective row.
- Only the control-effectiveness page makes the read. A failed read leaves that one tile `Not available` and plain while the rest of the report renders.
- No Strapi source, contract, schema or grant changed. The Security Analyst already reads the summary (Home and the navigation counts).

**Evidence (figure equals list).**
- Strapi, `analyst-reports.integration`'s new test, "Rated Ineffective's figure equals the ineffective-control alert list it opens, in both stages":
  - At first, the tile's figure is 1, the alert list's total is 1 and the released row is 1.
  - With CA, on A (open, under assessment), rated Ineffective, the tile's figure is 2 and the list's total is 2, while the released row stays 1.
  - The rating is then restored. The test passes beside `analyst-alerts`' existing "the summary counts the same predicate" (34 tests, 0 failed, `B-strapi.log`).
- Web: the presentation, view, page and figure-audit tests (Rated Ineffective `3`/`7` from the summary against a released row of `1`; Not available on a failed read; no summary read on any other report).

**Re-verify.** 21-16 Task 4's verify in its P21-E9 form, rerun at `2f6cd6703` (`exec17/21-16-T4-refix.log`, about 18 minutes): **EXIT=0**.
- api:check; vitest 29 files, 1,550; web suite 374 files, 10,525; typecheck, style check and lint.
- Strapi targeted 168/168/0/0; guards 2,029/2,017/0/12.
- The vocabulary checks; form 17's `lms-fixed-inputs` and `e2e-helpers`.
- `SPEC expected=17 unexpected=0 flaky=0 skipped=0`; performance 25 passed, no `HEADROOM_FAIL` (the report routes at 276,146).
- The closed delta blocks, and a clean tree.

21-17 Task 3's full detached Playwright run at the same commit (`exec17/21-17-T3-rerun.log`) also passed, `E2E expected=376 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`, EXIT=0.

## Known Stubs

None. The Risk matrix's `Not available` above the cap is the planned display (21-13's), not a stub.

## Threat Flags

None. No route, parameter, Function or grant was added. Every new read stays inside the report's existing analyst-only scope and the register's own filters.

## For later plans

- 21-17's leadership view can reuse `riskMatrixRows`'s long-form shape, `acceptedReviewRows`, and the `Under assessment` matrix row (it shows the row after the matrices, as the plan says).
- The report operation's description sentence `Only assessment-throughput takes a query parameter` is stale since 21-08 (deviation 9). The pilot sent it to the follow-up amendment as **item 12** (documentation only, for Phase 22's plan check; P21-E10).
- `analyst-insights.spec.ts:1046` (was `:1038`) is still order-dependent (P21-E9). It passed the four reports and failed at cycle-times in the isolated run.

## Self-Check: PASSED
