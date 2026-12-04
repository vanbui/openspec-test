---
phase: 20-oversight-registers-and-post-release-tracking
plan: 10
subsystem: backend register, saved views, queue and list filters, export columns, contract chain, web parsers
tags: [risk-register, saved-views, decision-review-sql, D-13, D-17, D-22, D-23, D-24, ruling-14, F-B8, F-B25, F-W9]
status: complete
requires:
  - 20-04 the switched due-state rule
  - 20-08 the decision review rule (decision-review.ts)
  - 20-09 projectTrackingFacts and projectDecisionReview
provides:
  - "risk-register-query.ts: assessmentType, division, businessUnit, control, riskType, progress, decisionReview; treatmentAction none; mitigationStatus not-provided; sorts assessmentType, resolveDate, reviewBy"
  - "risk-register.ts: the row's assessmentType, division, businessUnit, treatmentProgress, resolveDate, decisionReview, closedOn, decision; rowFacts; the detail's post-release block"
  - "decision-review.ts: decisionReviewDateSql, decisionReviewApplicableSql, applyDecisionReviewStatePredicate (20-08's deferred SQL twin)"
  - "owner-risk-read.ts: readAnalystPostRelease, riskActStateOf, NO_POST_RELEASE"
  - "the risk-register saved-view key; seven hidden register export columns; the queue's and the analyst list's request scope filters"
affects: [20-11, 20-14, 20-16, 20-19, 20-21, 20-22, 20-23]
metrics:
  completed: 2026-11-30
actuals:
  tasks: 3
  commits: 3
---

# 20-10 Summary: the register by assessment type, its view filters, saved register views and the post-release detail

## What now exists

- **The register's closed query** adds the following, and every one runs after `applyDisclosableParent`, so it only narrows:
  - `assessmentType` (`Project`, `BAU`, `Other`, `none`), `division` and `businessUnit`, joined through the risk's assessment's request. Division and business unit are matched after trim and case-fold;
  - `control`, an `EXISTS` over the risk's mitigation controls;
  - `riskType`;
  - `progress`, the effective progress of an applicable treatment;
  - `decisionReview`, where `due-soon` holds the states due-soon and due;
  - `treatmentAction=none` and `mitigationStatus=not-provided` (ruling 14: a mitigation control whose status is null or off the JDL vocabulary);
  - the sorts `assessmentType`, `resolveDate` (the governing date of an applicable treatment, empty last) and `reviewBy` (the decision review date, empty last).
- **The register row** adds:
  - `assessmentType`, `division` and `businessUnit`;
  - `treatmentProgress` and `resolveDate`, both for an applicable treatment only;
  - `decisionReview { date, state }`, or null when none applies;
  - `closedOn`;
  - `decision { decidedBy, authority }`, from the standing completing act.

  These read one extra query per page (`rowFacts`), never one per row.
- **The accepted marker** now excludes `decisionReviewOutcome = not-confirmed` (D-17).
- **The register detail** of a released risk adds `tracking`, `decisionReview`, `residualReview`, `closure`, `allowedActs` and `withheldReason` (`readAnalystPostRelease`). They are null, or the acts empty, under assessment.
- **The decision review's SQL twin** (20-08's deferral) is `applyDecisionReviewStatePredicate` in `decision-review.ts`. Its date is `COALESCE(decision_review_date, the latest completing act's review_date, the v1 exception's date)`. The exception instant is read per dialect: epoch milliseconds on SQLite, a timestamp on PostgreSQL.
- **Saved views** accept `risk-register`:
  - its columns are the register view's vocabulary columns;
  - its one sort key is a register sort field;
  - each filter is `{ key, kind: "contains", value }` naming one register query parameter, accepted only when `parseRiskRegisterExportQuery` accepts it;
  - writes are strict, and reads drop what fails to parse;
  - `savedViewSharePolicy` is unchanged.
- **The export.** `views["risk-register"]` (both copies, `cmp` identical) gains seven hidden columns: Division, Business unit, Progress, Resolve by, Review by, Closed on and Decided by. Their chip words cover every new filter.
- **The review queue** filters by `filters[assessmentType|division|businessUnit|informationSystem|informationAsset]` (`applyRequestScopeFilters`).
- **The analyst Risk assessments list** filters by `assessmentType`, `division` and `businessUnit`, and its item carries the three. Its export logs and describes them.
- **The contract:**
  - the register's seven parameters are appended after `pageSize`, and after `sort` on the export;
  - the widened enums, the six sort values, the row's eight fields and the detail's six;
  - the queue's five parameters and the list's three, with the summary's three optional fields;
  - `SavedView.viewKey` at its three sites.

  The register's parameters are restored by 20-04's two images. Ten new before-images cover the other modified keys, and the strip's pin lists them. No path or component was added, so `PHASE20_CONTRACT_DELTA`'s keys are unchanged. 129 and both digests hold.
- **The web.** These follow the contract:
  - `risk-schema.ts`: the query, the row, the detail (through the new `risk-post-release-schema.ts`) and the picker's list item;
  - `risk-domain.ts`: `not-provided` reads `Not provided`, plus the new filter vocabularies and sorts;
  - `saved-views-schema.ts` (`'risk-register'`);
  - `assessment-schema.ts`.

## Commits

- `f07ea97f` feat(20-10): filter, sort and save the risk register by assessment type, and serve its post-release state
- `22da0e77` fix(20-10): keep an unrated risk out of reviewer-missing in SQL, append the register filters, and move the pins they reach
- `598dc6e9` fix(20-10): close the detail's last confirmation, accept the list item's request scope in the picker, and re-point the matrix's unknown table

## Validation (targeted)

- **Strapi, targeted, at `f07ea97f`:** 304 tests, 297 passed, 7 failed. The failures:
  - the active-risk guard (the new `rowFacts` read);
  - the Phase 5 and Phase 7 register pins (parameter placement, the `mitigationStatus` enum);
  - the register export column pin;
  - the register's row-key pin;
  - Phase 18's strict-write test, which used `risk-register` as its unknown table;
  - the new view test, whose overdue filter returned nothing. With a null residual rating, `NULL IN (…)` made `NOT reviewer-missing` NULL.

  All seven were fixed in `22da0e77`: the guard's register exemption names the `rowFacts` site, the filters move after `pageSize`, the pins move with Phase 20 comments, and the rating tests gain `IS NOT NULL`.
- **Strapi at `22da0e77`:**
  - the reruns (risk-register.integration, saved-views.integration, contract-catalogue.integration, active-risk-readers.unit, export-vocabulary.unit, lms-transport-contract.unit, specification-patterns.unit): 106/106;
  - the guard list: 1,934 tests, 1,921 passed, 1 failed, 12 skipped, 35.3 min. The failure was the matrix's saved-views row, which also used `risk-register` as its unknown table. It was re-pointed in `598dc6e9`.
- **Strapi at `598dc6e9`:** authorization-matrix.integration, contract-catalogue.integration, lms-transport-contract.unit and risk-register.integration: 331/331.
- **Web:**
  - typecheck clean, style check clean;
  - risks, saved-views, exports, assessments and api: 2,323 passed, plus the one known pre-existing failure, the `not-tracked` export label owned by 20-20;
  - contract-response-parity at `598dc6e9`: the 20-10 items pass, after the picker's item and the detail's `lastConfirmation` were closed.
- **Not run in full:** the Strapi suite and Playwright.

## Deviations

1. **One feature commit for the three tasks, and no RED commits,** as in 20-05 to 20-09.
2. **The reviewer is "missing" when the risk names nobody its rating's authority allows,** read from the risk's links, as 20-09's my risks reads it (`eligible: () => true`). It does not use `isEligiblePerson`, which would need a read of `idambox_users`, which iam's write guard refuses.
3. **The analyst list's division and business unit** match with `$eqi` on the trimmed value. A stored value with surrounding spaces matches only through the register and the queue, which trim both sides in SQL.
4. **The accepted marker's exclusion** is in the register row. The reports' and the Home's accepted counts follow in 20-11, as that plan says.
5. **Register views store filters as `contains` entries** of Phase 18's envelope, so `SavedViewDefinition` is unchanged.
6. **`Decision review` (the state) and `Authority` export columns** are left to 20-16, which adds their label families. The two D-36 `Mitigation controls` exceptions in `figure-link-audit.test.ts` stay permanently (ruling 14).
7. **E-1 for 20-10** is measured with 20-11's, in one run (see 20-11-SUMMARY).
