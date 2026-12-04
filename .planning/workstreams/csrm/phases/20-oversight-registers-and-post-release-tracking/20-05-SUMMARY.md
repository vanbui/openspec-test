---
phase: 20-oversight-registers-and-post-release-tracking
plan: 05
subsystem: backend treatment tracking, released reads, released export, A4 report
tags: [release-baseline, D-05, D-06, D-13, D-21, D-25, D-30, BB-03, ruling-11]
status: complete
requires:
  - 20-02 risk-people.ts (riskPartsOf, RiskPeopleFacts)
  - 20-03 recordRiskHistory's release-baseline entry, buildReleaseBaselineChanges, parseReleaseBaseline
  - 20-04 the switched due-state rule
provides:
  - "release-baseline.ts: withReleasedRiskMutation (BB-03's order), ensureReleaseBaseline, ReleasedRiskMutationError (RISK_NOT_RELEASED), and the re-exported overlay"
  - "release-baseline-overlay.ts: RELEASE_TRACKED_RISK_FIELDS, RELEASE_TRACKED_CONTROL_FIELDS, overlayReleaseBaseline, overlayReleaseBaselineControls, loadReleaseBaselines, loadReleaseBaselineOfRisk, overlayReleaseBaselines"
  - "risk-people-repository.ts: viewerFromState, loadRiskPeople, assignedAnalystOf, canReadRisk, applyRiskPersonPredicate"
  - "the released Risks sheet's two override-reason columns (both vocabulary copies) and the A4 report's two rows"
  - "harness: seedReleasedTrackedAssessment (with a beforeRelease hook)"
affects: [20-06, 20-07, 20-08, 20-09, 20-10, 20-14, 20-16, 20-23]
key-files:
  created:
    - apps/backend/src/csrm/treatment/release-baseline.ts
    - apps/backend/src/csrm/treatment/release-baseline-overlay.ts
    - apps/backend/src/csrm/treatment/risk-people-repository.ts
    - apps/backend/tests/release-baseline.unit.test.ts
    - apps/backend/tests/release-baseline.integration.test.ts
    - apps/backend/tests/risk-people.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-risk/services/risk-workflow.ts
    - apps/backend/src/api/csrm-assessment/services/released-assessment-read.ts
    - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
    - apps/backend/src/api/csrm-assessment/services/acceptance-rounds.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-review.ts
    - apps/backend/src/csrm/exports/released-assessment-export.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - apps/csrm/src/features/exports/export-vocabulary.json
    - apps/csrm/src/features/assessments/assessment-report.tsx
    - apps/csrm/src/features/assessments/assessment-report-model.ts
    - apps/csrm/src/features/assessments/assessment-report.test.tsx
    - apps/backend/tests/export-vocabulary.unit.test.ts
    - apps/backend/tests/exports.integration.test.ts
    - apps/backend/tests/helpers/strapi-http-harness.ts
metrics:
  duration: 170min
  completed: 2026-11-29
actuals:
  tasks: 4
  commits: 3
---

# 20-05 Summary: the released record kept as released, and the risk's people

## What now exists

- **One post-release write path.** `withReleasedRiskMutation` does the following, in BB-03's order:
  1. Reads the risk's assessment and request before any lock. A missing risk is a 404, and a broken record is a 409 `ASSESSMENT_RECORD_UNAVAILABLE`.
  2. Takes `withRequestLock`, then `withAssessmentLock`'s queue and row lock, then `forUpdate` on the risk row in the same transaction. Under `requestLock: "held"`, the caller already holds the request lock and passes its own `afterCommit` queue.
  3. Refuses a moved request or a moved risk with 409 `ASSESSMENT_CHANGED`.
  4. Refuses an unreleased assessment with `ReleasedRiskMutationError` (`RISK_NOT_RELEASED`). This is the last guard: each act decides its own refusals first, from 20-06 on.
  5. Writes one `release-baseline` row through `recordRiskHistory`, and only for the risk's first change.
  6. Runs `mutate`.

  `afterCommit` work runs only after `withRequestLock` returns. Source and actor must agree: a null actor exactly when the source is `scheduled-run`.
- **The overlay, in every released read.**
  - The tracked fields of the risk are overlaid. So are each control implementation's delivery facts, matched by documentId.
  - An unchanged field keeps the exact form the store returned.
  - A changed person reads as the released person: the stored user record when the read loads one, else the name recorded at release.
  - It costs one baseline query per assessment, plus at most one people read.

  The readers that carry it:
  - `loadAnalystAssessmentRiskDetails`: the analyst detail, Phase 18's table read and its export.
  - `findReadableAssessment`, given `releasedValues`: the participant detail.
  - The controller's `readAssessmentRisks` and `readRiskControlImplementations`: the participant and analyst risk lists, the participant controls read, and the released export's risks and mitigation tables. The A4 report reads these too.
  - `loadAcceptanceReadFacts`: 17.1 D-51's decision block.
  - `loadReviewContext`: the analyst detail's submission readiness.
- **The risk's people.** `loadRiskPeople` answers in one bounded read:
  - the parts, from `riskPartsOf`'s facts;
  - released, closed, withdrawn and `treatmentAction`;
  - the requestor;
  - D-25's assigned analyst: the assignee, else `approvedBy` while an eligible human analyst (eligible person and holding the human role's `listAnalystReviewRequests`);
  - the assessment's participation facts.

  `canReadRisk` is pure. It allows a human analyst, a part on the released, active risk, or a participant who may read the assessment now (`participationOf(...).mayReadNow`). It never allows the service identity. `viewerFromState` reads `idamboxUser` and the policy's `assessmentRequestActor`, `humanAnalyst` and `eligibleHumanAnalyst`. `applyRiskPersonPredicate(strapi, query, viewerDocumentId)` reads its link tables and the user table from `strapi.db.metadata`. It applies `applyReleasedParent` and `applyActiveRisk`, and binds the viewer's documentId.
- **Override reasons.** The released Risks sheet carries `Reason for overriding the inherent rating` after `Inherent rating`, and `Reason for overriding the residual rating` after `Residual rating`. Both vocabulary copies change, and `cmp` shows them identical. The row builder reads the overlaid released risk. The A4 report prints a labelled row for each overridden rating, and none for a rating that wasn't overridden.

## Commits

- `a6a4e316` feat(20-05): keep released reads as released through a one-time baseline (Tasks 1 and 2's source, the unit test, the harness helper)
- `5fe8c67a` feat(20-05): add the risk's-people repository (Task 3)
- `812dd2ec` feat(20-05): show each override's reason in the released export and the A4 report (Task 4, with `release-baseline.integration.test.ts`, which holds Tasks 1, 2 and 4's integration proofs)

## Validation (targeted; form 6 and 6b)

The change set runs from `a10e2200` to `812dd2ec`. Every run was on the final tree, which was committed straight after with no edit between, with dev servers stopped.

- **Strapi, targeted (253 tests, 253 passed, 13.8 min).** The selection:
  - release-baseline.unit, release-baseline.integration, risk-people.integration;
  - released-assessment-read.unit, exports.integration, export-pipeline.unit, export-vocabulary.unit, risk-table-export.unit and risk-table-export.integration;
  - for the overlaid loaders: acceptance-reads.integration, acceptance-rounds.integration, assessment-review.integration, release-and-close.integration, participant-read.integration, contest-reads.integration, contest-points.integration and released-predicate.integration.
- **Strapi, form 6b's computed guard list:** 82 files, 1,912 tests: 1,900 passed, 0 failed, 12 skipped, 34.9 min. That is longer than the earlier plans' 11 min, because the lms merges added guard files. No guard moved.
- **Web:**
  - vitest on `assessment-report.test.tsx`, `src/features/exports` and the copy guard: 636 tests, 635 passed, 1 failed. The failure is the known export vocabulary `treatmentDueState` label parity (`not-tracked` has no label). It is owned by 20-20 and was already red in the full CI runs of 2026-11-28 and 2026-11-29.
  - Typecheck, the semantic-style check and lint: clean.
- **E-1, after GREEN, from Playwright's `performance.spec.ts` on desktop (16 passed, 3.8 min).** All 13 measured routes are within their limits:
  - the Risks route: 299,406 (floor 299,850);
  - `/app/risks/{id}`: 270,666;
  - requests: 283,059;
  - `/app`: 234,364;
  - the editor: 412,773;
  - the import route: 259,379;
  - the participant detail: 283,659, and its history 241,483;
  - `/app/risks`: 296,552;
  - risk-exposure: 272,522;
  - controls: 264,855;
  - notifications: 245,393.
- **Form 17** (`lms-fixed-inputs`, `e2e-helpers`, from the base's frozen gate script): `FORM17_OK`. The tree was clean afterwards.
- **Not run in full:** the Strapi suite, the web suite and Playwright. 20-23's gate covers them.

## Deviations

1. **Form 5's merge walk** follows ruling P20-E3 (`--first-parent`) because of the lms merges after 20-04. All ten merges on the first-parent line pass.
2. **Test-first was not kept commit by commit.** The tests and source of each task landed together in one commit per unit. Each proof's failure mode was seen during development before it passed:
   - the deep-equal test failed until the acceptance read facts and the review context carried the overlay;
   - the import commit case failed until it used a real pre-release preview.

   No RED commit exists.
3. **The released readers beyond the plan's list.** The overlay also went into `acceptance-rounds.ts` (`loadAcceptanceReadFacts`) and `assessment-review.ts` (`loadReviewContext`). The deep-equal proof showed that both read live ratings into the released views: the decision block's authority and the readiness rows. This is the pilot's ruling under the plan's "where a released risk is loaded anywhere else" clause.
4. **A cycle-free split.** The pure overlay and its loader live in `release-baseline-overlay.ts`, and `release-baseline.ts` re-exports them. Otherwise the released read would import the wrapper, which itself imports the released read.
5. **Shape changes from the plan's sketch:**
   - `ensureReleaseBaseline(strapi, { risk, assessmentDocumentId, actor, source })` takes no `trx`. The Document Service joins the transaction.
   - `canReadRisk(viewer, loaded)` is pure, because `loadRiskPeople` carries the participation facts.
   - `applyRiskPersonPredicate` takes `strapi` first, for the metadata.
6. **The A4 report's type.** The report model's risk type widens to `AssessmentRiskListItem & Partial<RatingOverrideReasons>`, in `assessment-report-model.ts`, a file the plan does not list. Both released list schemas already parse the reasons.
7. **E-1 was measured once, after GREEN,** not before it as well. The before figures are Phase 18's at the base (the Risks route 299,398), so Task 4 moved the Risks route by +8 bytes.

## Decisions (pending the pilot's confirmation at the phase's close)

1. **The SQL twin excludes withdrawn risks.** So does `canReadRisk`'s part branch. A withdrawn risk is never tracked (D-07), so it reaches no "my risks" list. A participant still reads it through the assessment.
2. **An empty text can come back as null.** A field that was `""` at release and later changed reads back as `null` through the overlay, because the history normalises empty text to null. Projections show both the same.
3. **The A4 report's override rows** are a `dl` of `Fact` rows after `ReleasedRiskDetails`. The text keeps its line breaks.
4. **`seedReleasedTrackedAssessment`** sets the Treat risk's treatment owner and resolve date after release, by a direct document write. Its `beforeRelease` hook lets a test act while the assessment can still change.

## For later plans

- The `RISK_NOT_RELEASED` refusal is `ReleasedRiskMutationError`, not an `AssessmentWorkflowError`, because the contract has no such conflict reason yet. The plan that publishes it maps it.
- `loadLifecycleReviewFacts` (My requests' review facts) still reads live residual ratings. A released request's lifecycle shows the released stage, so the code review should confirm that nothing there reads the review requirement after release.
