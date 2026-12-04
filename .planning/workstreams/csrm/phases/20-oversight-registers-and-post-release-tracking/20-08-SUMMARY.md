---
phase: 20-oversight-registers-and-post-release-tracking
plan: 08
subsystem: backend analyst acts, decision review, contract chain
tags: [analyst-acts, decision-review, D-14, D-15, D-16, D-17, D-19, contract-delta]
status: complete
requires:
  - 20-05 withReleasedRiskMutation, loadRiskPeople
  - 20-06 TreatmentActError, projectTreatmentTracking, routes/risk-tracking.ts
provides:
  - "analyst-acts.ts: takeAnalystAct (close, reopen, residual review, control delivery), projectRiskReviewState, completingActFacts"
  - "decision-review-act.ts: reviewDecision"
  - "CSRM_POST_RELEASE_OPERATIONS; five routes; function.risk_register.post_release_api (Close Risk moved from risk_details.api.05) and function.risk_register.decision_review_api"
affects: [20-10, 20-13, 20-14, 20-23]
metrics:
  duration: 170min
  completed: 2026-11-29
actuals:
  tasks: 3
  commits: 3
---

# 20-08 Summary: the analyst acts and the decision review

## What now exists

- **Close and reopen.** Close records the closure date, who closed and the reason, as a `risk-closed` row, and closing a closed risk is 409 `RISK_CLOSED`. Reopen clears those three facts as a `risk-reopened` row and re-derives the status, so a reopened overdue treatment reads Overdue. Reopening an open risk is 409 `RISK_NOT_CLOSED`.
- **The residual review** goes through Phase 18's `resolveRatingWrite` and `overlayStageWrite`. It records the rationale, and a rating below Critical ends an exception. It writes one `residual-reviewed` row, which always lists the rating.
- **Control delivery** allows Planned → Implemented or Retired, and Existing → Retired. Any other move is 409 `CONTROL_DELIVERY_NOT_ALLOWED`, and an implementation not on the risk is 404. It writes a `control-implementation-updated` row with `post-release` as the source.
- **All four analyst acts** are human analyst only (by grant, and `HUMAN_ANALYST_ONLY_OPERATIONS` 65 → 69). Through `decideRiskAct` they are withheld for the analyst's own request (403 `OWN_REQUEST`) and for a part held (409 `ACTOR_IS_*`). They are decided before the lock and again under it.
- **The decision review** is for the reviewer from `decisionReviewers`. Confirming moves the review date by the appetite's interval for the current rating, and an exception's `exemptionReviewDate` with it. Not confirming records `not-confirmed`. It writes one `decision-reviewed` row with the outcome, the dates and the rationale. Its refusals are `DECISION_NOT_PERMITTED`, `REVIEW_AUTHORITY_MISSING`, `REVIEW_NOT_APPLICABLE`, `REVIEW_NOT_DUE`, `RISK_CLOSED` and `TREATMENT_CHANGED`.
- **Every act answers `RiskReviewStateResponse`**: closure, residual, exception, decision review and tracking.
- **The contract chain:**
  - five paths and six components;
  - Close Risk moved to `function.risk_register.post_release_api.api.01`, with its new description; `.api.02` to `.api.04` added;
  - `function.risk_register.decision_review_api` (granted to Requestor and Security Analyst);
  - design note 8's close clause corrected and note 19 extended;
  - the close's unserved reason removed from `served-operations.integration`;
  - the inventory regenerated;
  - lms's served count 180 → 185 (settings 133).

  The strip learned to restore three catalogue before-images: the moved FunctionApi at its base index, `risk_details`' API list, and note 8. They are recorded in `phase20-contract-before.json`. The earlier phases' note-removal pins, and Phase 20's own, read through the 20 strip. `USER_BEARER_OPERATION_COUNT` stays 129 and both digests are unchanged.
- **The denial wording:** the four acts refuse automation as `CSRM post-release risk review requires a human Security Analyst.`. The export wording test now reads export operations only.
- **The matrix:** five rows. The analyst acts follow `humanAnalystOnly`. The decision review runs on the tracking fixture's Accept risk (the risk owner 200; Jane and Bob 403 `DECISION_NOT_PERMITTED`; Maya 404). The acceptance round's lock inventory names the five handlers.

## Commits

- `c270c805` feat(20-08): serve the analyst acts and the decision review on a released risk
- `254c993a` fix(20-08): word the post-release refusal and read note 8 through the Phase 20 strip
- `107c9012` test(20-08): expect the moved Close Risk FunctionApi back in the Phase 20 strip

## Validation (targeted)

- **Strapi, targeted, at `c270c805`:** 465 tests, 461 passed, 4 failed.
  - The selection: analyst-acts.integration, decision-review.integration, treatment-acts.integration, risk-scale-derivation.unit, decision-write-scan.unit, lms-transport-identity.unit, lms-transport-contract.unit, authorization-policy.unit, served-operations.integration, contract-catalogue.integration, authorization-matrix.integration and acceptance-rounds.integration.
  - The failures were the export wording test and three note-removal pins. They were fixed in `254c993a` and `107c9012`, and the reruns at `107c9012` pass: contract-catalogue 45/45, authorization-policy 46/46.
- **Strapi, guard list, at `c270c805`:** 1,927 tests, 1,912 passed, 3 failed (the same three pins, fixed since), 12 skipped, 35.1 min.
- **Form 17:** `FORM17_OK`.
- **No web module changed** apart from the regenerated client, so no route was measured.
- **Not run in full:** the Strapi suite and Playwright.

## Deviations

1. **The decision review state's SQL twin is deferred** to the first plan that reads it, 20-10's registers or 20-14's reminders, with its parity test there. These are `DECISION_REVIEW_DATE_SQL` and `applyDecisionReviewStatePredicate` in `decision-review.ts`. Nothing in 20-08 reads them, and the function form (`decisionReviewDate`, `decisionReviewState`) is the one the act uses.
2. **The export wording test changed:** `authorization-policy.unit`'s test now reads export operations only, because Phase 20 is the first to put non-export literals in both refusal sets.
3. **Three commits,** and no RED commits.

## Decisions (pending the pilot's confirmation)

1. **The act's part** for every analyst act is `security-analyst`. For the decision review it is `risk-owner` when the reviewer is the risk owner, else `executive-approver`.
2. **A control delivery that changes nothing** is 400.
3. **An eligible reviewer** is `isEligiblePerson` with the source-service exclusion.
