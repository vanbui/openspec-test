---
phase: 22-admin-role-and-configurable-lists
plan: 26
subsystem: backend+web
status: complete
tags: [strapi, decision-review, risk-appetite, executive-approver, contract, node-test, vitest, copy]

requires:
  - phase: 22-03
    provides: "PHASE22_CONTRACT_DELTA, withoutPhase22Specification, phase22-contract-before.json"
  - phase: 22-06
    provides: "riskAppetite() and executiveApproverRequired(rating, appetite) on the store"
  - phase: 22-07
    provides: "explicit appetite arguments; decisionReviewers stays on the current appetite; PHASE22_CONTRACT_IMAGES"
provides:
  - "owner-risk-read.ts: OwnerDecisionReview.reviewerPart and reviewerName (DecisionReviewerPart); projectDecisionReview(strapi, loaded, risk, today, facts); decisionReviewDateAndState's reviewerMissing argument"
  - "assessment-scope.ts: AnalystAssessmentDetail.executiveApproverRatings"
  - "Spec: OwnerRiskDetail.decisionReview and RiskDetail.decisionReview require reviewerPart and reviewerName; AnalystAssessmentDetail requires executiveApproverRatings"
  - "Web: servedDecisionReviewer(review, treatmentAction); reviewAuthorityLine with a nullable part and `Name not available`; approverClearingLine(rating, approver, neededAt); the editor approver prop's neededAt; RiskCardRecord.executiveApproverRatings"
  - "Web copy: 22-UI-SPEC pilot amendment 9's five approver strings"
  - "Deleted: decisionReviewerOf, RISK_OWNER_REVIEWS, decision-reviewer-parity.test.ts, decision-reviewer-parity.json, Strapi's REVIEWER_PARITY case"
affects: [22-08, 22-09, 22-10, 22-18, 22-22, 22-25]

actuals:
  tokens: 44700
  tasks: 3
  commits: 6

tech-stack:
  added: []
  patterns:
    - "A read serves who may act, from the act's own facts computed once per read, so display and act cannot differ"
    - "The web reads an appetite-dependent fact from the server, never a copy of the rule"

key-files:
  created: []
  deleted:
    - apps/csrm/src/features/treatment/decision-reviewer-parity.test.ts
    - apps/backend/tests/fixtures/decision-reviewer-parity.json
  modified:
    - apps/backend/src/csrm/treatment/owner-risk-read.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-scope.ts
    - apps/backend/tests/my-risks.integration.test.ts
    - apps/backend/tests/decision-review.integration.test.ts
    - apps/backend/tests/decision-review.unit.test.ts
    - apps/backend/tests/risk-scale-rules.integration.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase22-contract-before.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/risks/risk-post-release-schema.ts
    - apps/csrm/src/features/treatment/treatment-domain.ts
    - apps/csrm/src/features/treatment/owner-risk-view.tsx
    - apps/csrm/src/features/treatment/decision-review.tsx
    - apps/csrm/src/features/risks/post-release/post-release-domain.ts
    - apps/csrm/src/features/risks/post-release/post-release-panel.tsx
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/csrm/src/features/assessments/assessment-server-schema.ts
    - apps/csrm/src/features/acceptance/acceptance-domain.ts
    - apps/csrm/src/features/acceptance/executive-approver-field.tsx
    - apps/csrm/src/features/acceptance/approver-coverage.tsx
    - apps/csrm/src/features/acceptance/executive-approver-sheet.tsx
    - apps/csrm/src/features/assessments/risk-editor.tsx
    - apps/csrm/src/features/assessments/risk-card.tsx
    - apps/csrm/src/features/risk-table/risk-detail-sheet.tsx
    - apps/csrm/e2e/review-and-acceptance.spec.ts

key-decisions:
  - "The served reviewer is the first person decisionReviewActFacts allows, and the part they hold on the risk; both null when nobody can (pending the pilot)"
  - "A rated risk nobody can review is served as reviewer-missing on both decision reviews; an unrated one keeps its date's state (pending the pilot)"
  - "The three new keys are properties of existing schemas: PHASE22_CONTRACT_DELTA gains comments, not keys, and the three base nodes are imaged in PHASE22_CONTRACT_IMAGES, as 22-06 and 22-07 did (pending the pilot)"
  - "executiveApproverRatings is served under the appetite in force (D-11), bounded at four items"

requirements-completed: [ADMIN-07]

duration: about 45 min
completed: 2026-12-06
---

# Phase 22 Plan 26: The served decision reviewer and approver ratings Summary

**The web no longer holds a copy of the risk appetite.** Strapi now serves who reviews a standing decision on both decision reviews (`reviewerPart`, `reviewerName`). It also serves which residual ratings need an executive approver (`executiveApproverRatings`) on the analyst's assessment detail. The owner page, the register detail and the risk editor read those served values.

The web's reviewer rule is deleted, together with its parity test, the shared fixture and Strapi's parity case. The approver coverage, the sheet and the hint now say "the risks that need an executive approver" in 22-UI-SPEC pilot amendment 9's words, not "High and Critical".

## Performance

- **Duration:** about 45 minutes of work, plus two background verify runs of about 16 and 15 minutes
- **Started:** 2026-12-06T11:20+11:00
- **Completed:** 2026-12-06T12:08+11:00
- **Tasks:** 3 of 3
- **Files:** 41 changed (2 deleted)

## Accomplishments

- **The served reviewer (Task 1).** `projectDecisionReview` takes the review act's facts (`decisionReviewActFacts`).
  - Both reads compute those facts once and share them with the served acts (`riskActStateOf`).
  - The read serves the first person `allowed` lists:
    - the part is `risk-owner` when that person is the risk's risk owner, else `executive-approver`;
    - the name is read with `fields: ["documentId", "displayName"]`.
  - Both values are null when nobody can review. A rated risk that nobody can review is now served as `reviewer-missing`.
  - Tests cover:
    - a Moderate acceptance that moves to its approver when the Admin's appetite gives Moderate `risk-owner-with-executive-approval`, with no write to the risk;
    - a Low risk whose risk owner is deactivated: the read names its approver, and that approver can confirm;
    - a High risk with no approver: no reviewer, and the state is `reviewer-missing`.
- **The web reads it.** `servedDecisionReviewer(review, treatmentAction)` replaces `decisionReviewerOf` on the owner page, and `registerDecisionReviewerOf` on the register detail.
  - A null part reads 20 §5's no-reviewer line.
  - A served part with no name reads `Name not available` (amendment 1).
- **The approver-needed fact (Task 2).** The analyst detail serves `executiveApproverRatings`: `RISK_RATINGS.filter((rating) => executiveApproverRequired(rating, riskAppetite()))`.
  - The participant read serves none, and the test proves it.
  - The value travels: parser → `risk-detail-sheet.tsx` record → `risk-card.tsx` → the editor's `approver.neededAt`.
  - The editor's `lowered` check and `approverClearingLine` read `neededAt`. The line ends with amendment 1's clause.
- **The approver copy (Task 3).** The five strings follow amendment 9 byte for byte; the two doc comments are reworded. The e2e spec's diff from the base is the one hint line.

## Task Commits

1. **Task 1 (tracer): the served decision reviewer.**
   - `507af4819`: test, RED.
   - `b604ac9f8`: feat, GREEN.
2. **Task 2: the served approver ratings and the clearing line.**
   - `791ef5440`: test, RED.
   - `469619d02`: feat, GREEN.
3. **Task 3: amendment 9's approver copy.**
   - `35997a45b`: test, RED.
   - `308a76328`: feat, GREEN.

The RED runs:
- **Task 1:** web 7 failed and 60 passed (5 files). Backend `my-risks` and `decision-review` integration: 4 failed and 20 passed; each failure is a missing key.
- **Task 2:** web 17 failed and 1,990 passed. The failures are the new cases plus the strict parser refusing the fixture's new key. Backend `risk-scale-rules`: 1 failed and 17 passed.
- **Task 3:** web 10 failed and 82 passed.

## Verification

| Verify | Recorded exit | Web checks | Targeted Strapi | Form 6b static guards | Duration | Log |
| --- | --- | --- | --- | --- | --- | --- |
| Task 1 | `EXIT=0` | vitest 36 files, 1,473 passed; `api:check`, typecheck, style check | 126 tests: 126 passed, 0 failed | 2,043 tests: 2,031 passed, 0 failed, 12 skipped | 16 min | exec26/verify-t1.log |
| Task 2 | `EXIT=0` | vitest 68 files, 2,636 passed; `api:check`, typecheck, style check | 100 tests: 100 passed, 0 failed | 2,043 tests: 2,031 passed, 0 failed, 12 skipped | 15 min | exec26/verify-t2.log |
| Task 3 | `EXIT=0` | vitest 13 files, 815 passed; typecheck, style check, lint | not run (not in the verify) | not run | 14 s | exec26/verify-t3.log |

Logs are under /private/tmp/claude-501/s/247669947511/scratchpad/worker22/exec26/.

The Task 2 and Task 3 verifies also ran form 17's `lms-fixed-inputs` and `e2e-helpers` groups. Each verify also checked:
- the specification keys;
- the contract pins: bearer 129 and both digests;
- the closed fixtures and closed deltas against the base;
- that no commit of this plan touched lms's counts, the matrix test or the served inventory;
- the clean tree.

Every Strapi run started with nothing listening on 1337 or 3000.

The guard count is 2,043, against 22-07's 2,062. `decision-review.unit` no longer reads a fixture with `readFileSync`, so form 6b's computed list no longer includes it. It still runs in Task 1's targeted list.

## Before-image decision

No earlier Phase 22 plan had imaged `OwnerRiskDetail`, `RiskDetail` or `AnalystAssessmentDetail`. Each matched its `PHASE_22_BASE` node before this plan.

A one-off script copied each base node whole from `PHASE_22_BASE`'s specification (`maxBuffer: 268435456`) into `phase22-contract-before.json`. It is 22-07's script, taking the schema names as an argument: /private/tmp/claude-501/s/247669947511/scratchpad/worker22/exec26/make-images.js. Each image records the key before it at the base:

| Schema | Key before it at the base | Task |
| --- | --- | --- |
| `OwnerRiskDetail` | `MyRisksSummaryResponse` | 1 |
| `RiskDetail` | `RiskDetailControlImplementation` | 1 |
| `AnalystAssessmentDetail` | `AnalystRiskDetail` | 2 |

All three are listed in `PHASE22_CONTRACT_IMAGES`. `PHASE22_CONTRACT_DELTA` gains a comment per task naming the keys; it gains no key, since all three keys are properties of existing schemas. Phase 22's strip restores Phase 20's after-images of the two decision reviews, so BX-13 holds. The fixture diff is insertions only.

## Web fixtures that gained the new keys

- **Task 1 (`reviewerPart`, `reviewerName`):**
  - `owner-risk-view.test.tsx`: the `accepted` review and the headings case;
  - `post-release-panel.test.tsx`: the standing-acceptance case, the analyst-control case and the three served-reviewer cases;
  - `residual-review-sheet.test.tsx`: both reviews.
  - `decision-review.test.tsx` passes the new props directly.
- **Task 2 (`executiveApproverRatings`):**
  - `src/test/analyst-acceptance-fixtures.ts`: `analystAcceptanceFacts`, so every analyst fixture that spreads it carries the list;
  - `assessment-service.test.ts`: the explicit analyst read;
  - `risk-card.test.tsx`: the record fixture (deviation 1);
  - `released-assessment-route.test.ts`: deletes the key from the participant fixture.
- **Task 2 (`neededAt`):** `analyst-acceptance.test.tsx`'s `approver()` builder, and `risk-editor.test.tsx`'s two approver props.

## Strings Task 3 replaced (amendment 9)

| Builder or constant | Was | Now |
| --- | --- | --- |
| `approverCoverageLine` | `{c} of {t} High and Critical risks have an executive approver` | `{c} of {t} risks that need an executive approver have one` |
| `ApproverAction` (`approver-coverage.tsx`) | `Set one executive approver for every High and Critical risk` | `Set one executive approver for every risk that needs one` |
| `everyApproverRiskOption` | `Every High and Critical risk ({t})` | `Every risk that needs an executive approver ({t})` |
| `APPROVER_SHEET_EMPTY.description` | `High and Critical risks need one.` | `The risk appetite doesn’t ask for one at these risks’ residual ratings.` |
| `EXECUTIVE_APPROVER_HINT` (and the e2e assertion) | `Approves the risk owner’s decision on a High risk, and decides a Critical risk. Type at least 2 letters of a name.` | `Approves the risk owner’s decision or decides the risk, as the risk appetite asks. Type at least 2 letters of a name.` |
| `approverClearingLine` (Task 2, amendment 1) | `… because only High and Critical risks need one.` | `… because the risk appetite doesn’t ask for one at {rating}.` |

The empty state's title, `withoutApproverFigure` and every other string are unchanged.

## Identifiers that differ from the written-ahead names

- `registerDecisionReviewerOf` now takes the detail alone, `(detail)` instead of `(detail, rating)`. It returns `DecisionReviewer | null` and delegates to `servedDecisionReviewer`.
- `DecisionReviewer.part` is `ReviewPart | null`.
- `ExecutiveApproverClearingLine` takes a `neededAt` prop.
- `RiskCardRecord` gains `executiveApproverRatings`.
- `OwnerDecisionReview`'s part type is exported as `DecisionReviewerPart`.

## Deviations from Plan

1. **[Rule 3] Two files outside the plan's list.**
   - `apps/csrm/src/features/assessments/assessment-schema.ts`: the `AnalystAssessmentDetail` type gains `executiveApproverRatings`. It is type-only, so the client module gains no runtime code.
   - `apps/csrm/src/features/assessments/risk-card.test.tsx`: the record fixture gains the new required key.
2. **[Rule 1] `reviewer-missing` now served.** Before this plan, `decisionReviewDateAndState` hard-coded `reviewerMissing: false`, so neither read ever served `reviewer-missing`. The page's no-reviewer line was therefore unreachable. The plan's behaviour requires the state.
   - `decisionReviewDateAndState` takes an optional `reviewerMissing`. `projectDecisionReview` passes the act's fact for a rated risk.
   - The My risks list passes none, unchanged.
3. **[Rule 3] Test call sites.**
   - The `my-risks` oracle passes the act's facts to `projectDecisionReview`.
   - A typecheck fix in Task 1's own RED panel case: the fixture is typed `Partial<RiskDetail>`.
4. **The risk editor's doc comment** for the on-demand approver field now reads "shown only on a risk whose served rating needs one" instead of "on a High or Critical risk".
5. **No `.env.example` change:** the plan adds no setting.

## Executor decisions pending the pilot's confirmation

1. A rated risk that nobody can review is served as `reviewer-missing` on both decision reviews. An unrated risk keeps its date's state, as the register's filters read it, with both reviewer values null.
2. `reviewerPart` is `risk-owner` when the first allowed person is the risk's risk owner, else `executive-approver`. A person holding both parts reads `risk-owner`.
3. `PHASE22_CONTRACT_DELTA` "holds the three keys" as comments. The schemas are imaged in `PHASE22_CONTRACT_IMAGES`, following 22-06 decision 6 and 22-07: the delta's lists hold whole schemas and paths, not properties.
4. `servedDecisionReviewer` returns null when the read serves no decision review. The section still renders only with a decision review and a residual rating, as before.
5. On a refusal naming the reviewer, a null served part sends no part, so `DECISION_NOT_PERMITTED` falls back to the not-in-current-state sentence.
6. `executiveApproverRatings` is served under the appetite in force, even while an acceptance round is open. The editor saves only while the risk table is editable, and the table is not editable during a round. The specification and the parser bound the list at 4 items.
7. The editor's `lowered` needs a non-empty rating not in `neededAt`, so clearing the rating field never shows the line.

## Notes for the verifier (outside this plan's files; not widened)

- **Residual review lines.** `post-release-domain.ts`'s `residualReviewLines` still decides two lines from fixed ratings:
  - the no-reviewer line, from `RAISED` (High and Critical);
  - the exception-ends line, from `!== 'Critical'`.

  `RiskDetail` serves no appetite fact for an unsaved rating, so following the appetite needs a served key on the register detail. The function is in this plan's file for `registerDecisionReviewerOf` only, and the residual review sheet is not a surface this plan renders.
- **My risks list.** The list's `decisionReview.state` reads the reviewer from the risk's links alone, as does the register's `reviewer-missing` filter. For a risk whose named reviewer is deactivated, a list row can therefore read a date state while the owner page reads `reviewer-missing`.
- **Comments.** These still quote the old action name "Set one executive approver for every High and Critical risk":
  - in Strapi: `csrm-assessment.ts` (controller), `operations.ts`, `executive-approvers.ts`, and a `contract-catalogue` test comment;
  - in the web: `participants-section.tsx`.

  They are comments only.
- **`rationaleRequired`.** It still keys on `authority.kind`. `RiskAuthority.treatmentExpected` is served (22-07) but no file of this plan reads it.

## Threat Flags

None. No new endpoint or reader: both reads already served the risk owner's and the approver's names to the same readers (T-22-26b).

## Known Stubs

None.

## Self-Check: PASSED

- The two deleted files are gone; `decisionReviewerOf`, `RISK_OWNER_REVIEWS` and `REVIEWER_PARITY` appear nowhere in `apps/csrm/src` or the unit test.
- Commits `507af4819`, `b604ac9f8`, `791ef5440`, `469619d02`, `35997a45b` and `308a76328` are on `csrm`.
- All three verify logs end `EXIT=0`. `git status --short` was empty after the last task commit, and nothing listened on 1337 or 3000.
