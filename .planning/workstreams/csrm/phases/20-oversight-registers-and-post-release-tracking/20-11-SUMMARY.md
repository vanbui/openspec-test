---
phase: 20-oversight-registers-and-post-release-tracking
plan: 11
subsystem: backend reports and Home, report export, contract chain, web parsers
tags: [reports, dashboard, assessment-type, D-17, D-22, F-B8, contract-delta]
status: complete
requires:
  - 20-10 the register's assessmentType, division and businessUnit filters
provides:
  - "risk-register.ts: applyRiskRequestScope and RiskRequestScope, shared by the register, the reports and the Home"
  - "report-query.ts: ReportScope; risk-exposure and assessment-throughput take assessmentType, division, businessUnit"
  - "report-repository.ts: residualRatingByAssessmentType, releasedByAssessmentType, REPORT_ASSESSMENT_TYPE_ROWS"
  - "dashboard-summary.ts: exposureByAssessmentType"
  - "two report export tables in both vocabulary copies; reportSectionCopy's two sections; zeroResidualRatingByAssessmentType and zeroReleasedByAssessmentType"
affects: [20-19, 20-21, 20-23]
metrics:
  completed: 2026-11-30
actuals:
  tasks: 2
  commits: 4
---

# 20-11 Summary: exposure, throughput and the Home by assessment type

## What now exists

- **`risk-exposure.residualRatingByAssessmentType`** has four rows: Project, BAU, Other, and Not set as `null`. Each row holds Critical, High, Moderate, Low, Not rated and its total.
  - Each row's population is the released open risks through `applyRiskRequestScope`, the register's own type filter (`none` for Not set). A cell therefore equals the register's total for that type, that rating, `stage=released` and `state=open`, by construction.
  - The section's total equals `byResidualRating.total`.
- **`assessment-throughput.releasedByAssessmentType`** gives, per type, the releases in the period and the median days to release. The median comes from the same capped sample rule as the report's own median, read per type, and is `null` when there is none.
- **The scope filters.** Both reports take `assessmentType` (`Project`, `BAU`, `Other`, `none`), `division` and `businessUnit` (1 to 200 characters, trimmed), and each only narrows:
  - the risk figures, through the request;
  - the released assessments, through `EXISTS` over the assessment's request;
  - the request status counts, through `applyRequestScopeFilters`.

  Control effectiveness and treatment performance refuse them with a 400. The report export passes them through its `query`, unchanged.
- **The Home's `exposureByAssessmentType`** gives Critical, High and all for each of the four types, each through the register's type filter.
- **The accepted counts** in the risk-exposure report and in the Home's `releasedAccepted` exclude `decisionReviewOutcome = not-confirmed`, as 20-10's marker does (D-17).
- **The export.** Two tables, in both copies, `cmp` identical:
  - `residual-rating-by-assessment-type`, directly after `residual-by-treatment-status`;
  - `released-by-assessment-type`, directly after `released-per-month`.

  Their captions and headers are 20-UI-SPEC §10's. `report-tables.ts` maps values only, and `Not set` is its one word. The web's `reportSectionCopy` holds the same captions and columns, and the vocabulary parity test lists the sections in page order.
- **The contract:**
  - `RiskExposureReport`, `AssessmentThroughputReport` and `DashboardSummary` gain their sections;
  - the report operation gains the three filter parameters;
  - four before-images restore them, and the strip's pin lists them;
  - no path or component was added, so `PHASE20_CONTRACT_DELTA`'s keys are unchanged. 129 and both digests hold.

  The web's `report-schema.ts` and `analyst-dashboard-schema.ts` parse the sections closed, at most four rows each.

## Commits

- `0b6b2868` feat(20-11): break the exposure, throughput and Home figures down by assessment type, and narrow both reports by request scope
- `90378c6b` test(20-11): move the report parameter, dashboard key and report workbook pins for the type sections
- `86e04ee9` test(20-11): move the Phase 7 report and dashboard component pins for the type sections
- `5108213a` test(20-11): move the Phase 7 report property pins for the type sections

## Validation (targeted)

- **E-1 at `0b6b2868`** (this run also covers 20-10's changes): the performance spec passed 16, and all 13 routes are within their limits:
  - the Risks route: 299,400 (floor 299,850);
  - `/app/risks`: 296,741;
  - `/app/risks/{id}`: 270,661;
  - requests: 283,052;
  - `/app`: 234,360;
  - the editor: 412,772;
  - import: 259,377;
  - the participant detail: 283,654, and its history 241,480;
  - risk-exposure: 272,518;
  - controls: 264,851;
  - notifications: 245,387.
- **Form 17:** `FORM17_OK`.
- **Web:**
  - typecheck clean, style check clean (0 violations);
  - reports, analyst-dashboard, exports, contract-response-parity, risks and assessments: all pass apart from the known pre-existing `not-tracked` export label (20-20).
- **Strapi, targeted, at `0b6b2868`:** 261 tests, 257 passed, 4 failed. The selection: analyst-reports.integration, analyst-dashboard.integration, analyst-insights.unit, analyst-insight-routes.unit, active-risk-readers.unit, export-vocabulary.unit, export-pipeline.unit, exports.integration, contract-catalogue.integration, lms-transport-contract.unit, risk-register.integration and review-queue-buckets.integration.
  - The failures were two Phase 7 pins (the report parameters, the dashboard keys) and the two report workbooks' row counts.
  - All four moved in `90378c6b`. The Phase 7 component and property pins they reached moved in `86e04ee9` and `5108213a`.
  - The reruns: exports.integration and contract-catalogue.integration 93 of 95 at `90378c6b` (the two Phase 7 pins), then contract-catalogue.integration 45/45 at `5108213a`.
- **Strapi, guard list, at `0b6b2868`:** 1,936 tests, 1,922 passed, 2 failed (the same two Phase 7 pins, since moved), 12 skipped, 35.7 min.
- **Not run in full:** the Strapi suite and Playwright.

## Deviations

1. **One feature commit for the two tasks.** There are no RED commits, and the web's parsers and fixtures landed with the backend.
2. **The web's parsers bound the type rows with `max(4)`, not `length(4)`.** The contract-response parity generator builds one-row arrays, and the server always answers four.
3. **Each type cell reads its own grouped query** (four per section) through the register's type filter, rather than one grouped join. This keeps the equality with the register by construction.
4. **The register's figure links for the accepted counts** still read `treatmentAction=Accept`. A risk whose review was not confirmed leaves the count but not that list, and no register filter excludes it. The register lists it under `decisionReview=not-confirmed` (D-17).
