# Phase 17 plan check, iteration 2, re-check round 1: lane B (17-06 to 17-10)

- **Lane:** B (re-check), read-only `gsd-plan-checker`, `--ws csrm`
- **Plans:** 17-06, 17-07, 17-08, 17-09, 17-10
- **HEAD:** `8efb6ac8` (code at `861b3010`)
- **Date:** 2026-10-26
- **Verdict: ISSUES FOUND.** 3 blockers, 3 warnings and 2 info. All are new: the revision introduced them, or exposed them by widening the scope. Every iteration-2 finding against these plans is resolved.

## Probes

- **`verify plan-structure --ws csrm`:** valid, 0 errors and 0 warnings, for all five plans (tasks 3/3/3/3/4).
- **`frontmatter validate --schema plan --ws csrm`:** valid for all five.
- **`bash -n`:** passes on all 16 `<automated>` commands, re-extracted with `17-extract-automated.cjs` to `$S/rcB/auto`.
- **`check verify-failure-directions 17`:** ok. **`check verify-command-paths 17`:** not_applicable.
- **Markers:** no `ProgramData`, no `e7d0620`, no "Written ahead", and no literal `PHASE_17_BASE` passed to git. No `grep -F` is combined with `-i`. The only `! grep` is the hard-rule text.
- **`17-VALIDATION.md`:** rows 17-06-01 to 17-10-04 (lines 146 to 161) match the plans' commands and behaviours.

## Resolution of the iteration-2 findings

| Finding (merged / lane) | Status | Evidence |
| --- | --- | --- |
| X1 / B-B1 (contract digest) | RESOLVED, except one missed key | 17-07, 17-08, 17-09 and 17-10 each extend the delta and the fixture in the commit that changes the contract, and run `contract-catalogue.integration.test.js` by file with the pin greps. Every fixture pointer exists at HEAD, and every `after` is right (dry run 1). One key that 17-10 must modify is neither in its contract list nor changed: see RB-B3. |
| X2 / B-B2 (long commands) | RESOLVED | Each suite or Playwright verify says it runs in the background, and the hard rule says the same (17-06 T3, 17-07 T3, 17-08 T3, 17-09 T3, 17-10 T2 and T4). |
| M1 / B-B3 (host Node path) | RESOLVED | The canonical preamble is in all 16 commands. |
| B7 / B-B4 (17-10's specs) | RESOLVED | The specs now named hold the copy at HEAD: `request-relationship-states.spec.ts:245`, `:261`, `:271`, `:273`, `:290`, `:297`; `navigation-and-home.spec.ts:229`, `:231`; `requestor-request-workflow.spec.ts:361`, `:370`; `accessibility.spec.ts:255`; `request-pick-up.spec.ts:664`; `design-system-conformance.spec.ts:207`, `:209`. `review-lists.spec.ts` holds only holder labels (`:212-296`). The analyst panel spec (`navigation-and-home.spec.ts:272-276`) iterates its own two rows, so a third row does not break it. |
| B8 / B-B5 (export holder parity) | RESOLVED | 17-10 Task 1 adds the label to both vocabulary copies, runs `cmp`, and runs `src/features/exports`. |
| X3 / B-B6 (literal base) | RESOLVED | 17-08 Task 3's acceptance reads `BASE` from `17-01-SUMMARY.md`, captures the base file first, and checks the five FunctionApis directly. |
| W7 / B-W1 | RESOLVED | `export-views.ts:920` and `notification-readability.integration.test.ts:149` and `:490` are in Task 1 (dry run 2). |
| W8 / B-W2 | RESOLVED | The four web files are listed. |
| W9 / B-W3 | RESOLVED | `AssessmentRiskListItem` is unchanged. `ParticipantRiskListItem` is added, as a `oneOf` branch. The deep-equal acceptance check passes with `BASE=HEAD`. |
| W10 / B-W4 | RESOLVED | The variant goes on the detail, risks and control-implementation rows only. The export row's variant is 17-08's. |
| W11 / B-W5 | RESOLVED | The six heading lines exist at HEAD. The negative grep matches the old heading today, so it is not vacuous. |
| W12 / B-W6 | RESOLVED | `FAMILY_PARITY.stage` is added. The two My export columns stay hidden until 17-18. |
| W13 / B-W7 | PARTIAL | Every `src` loader is covered (dry run 4). The fail-closed fact breaks two unit tests the plan does not list: see RB-B1. |
| X5 / B-W8 (17-09 bearer) | RESOLVED | The route form, the spec `security` check and the route-count equality (15/15 today). |
| W14, W15, W16 / B-W9, B-W13, B-W10 | RESOLVED | The copy modules are listed, Task 2 runs the full suite, and Task 4 runs the decision-9 route check verbatim. |
| M2, M3, M7 / B-W11, B-W12, B-W9 | RESOLVED | The canonical clean-tree filter, the header restated at `861b3010`, the style check after `typecheck`, and the stepper on `text-xs` and `text-muted-foreground`. |
| B-I1, B-I2, B-I3 | RESOLVED | The two-line `assertMutableAssessment(` grep passes today (`assessment-workflow.ts:151`, `:174`). The close variant is named. `namedOwnerDocumentIds` is optional. Both mark paths refuse a named owner. |
| C-I2 | RESOLVED | The SQL forms take only knex. `notification-repository.ts:237` keeps its call. |

## New findings

### Blockers

**RB-B1. 17-09's fail-closed round fact breaks two guard unit tests, and the plan lists neither (17-09 Task 1; Task 3's full suite).**

- **Required property:** every test that calls `assertAssessmentEditable` or `isAssessmentEditable` on an assessment literal passes once the missing fact throws.
- **Evidence:**
  - `apps/backend/tests/assessment-workflow.unit.test.ts:664-688` calls the guard on literals that have no `openResponseRound`.
  - Its draft and in-review cases (`:677-681`) assert `doesNotThrow` and `true`. Under 17-09 they throw `Error("CSRM assessment round state was not loaded.")`.
  - The same holds for 17-06's new `assessment-guard.unit.test.ts` (17-06 Task 1), whose mutable-assessment cases build such literals.
  - Neither file is in 17-09's `files_modified`. No Phase 17 plan names `assessment-workflow.unit.test.ts` (grep over the plans: 0 hits).
  - Task 1's quick run does not run either file, so the break first shows in Task 3's 50-minute suite.
  - The plan's catch-all (a guard caller that the `git grep` over `apps/backend/src` shows) covers source callers only, not test literals.
- **Minimal fix:** add both files to 17-09 Task 1's `<files>` and `files_modified`. Their literals gain `openResponseRound: null`, plus one absent-fact case each. Add `assessment-workflow.unit.test.js` and `assessment-guard.unit.test.js` to Task 1's quick run.

**RB-B2. Phase 19's released-read ownership scan fails after 17-07 and 17-08 recompose the check, and no plan names it (17-07 Task 1, 17-08 Task 1; both Task 3 suites).**

- **Required property:** `apps/backend/tests/released-read-ownership-scan.unit.test.ts` passes at the end of every plan.
- **Evidence:**
  - The scan's first test requires `released-assessment-read.ts` (`THE_ONE_MODULE`, `:16`) to hold at least two requestor-ownership lines (`:42-45`).
  - Today those are `:139` (`readableAssessmentFilters`' `$eq` filter) and `:167` (`isReadableReleasedAssessment`'s in-memory compare).
  - 17-07 replaces `:167` with `participationOf(...).mayReadNow`, which leaves one line. 17-08 deletes `readableAssessmentFilters`, which leaves none.
  - The ownership rule moves to 17-03's `assessment-participation.ts`, which sits under the scanned `src/api/csrm-assessment`. The scan's second test flags any in-memory requestor-documentId comparison there.
  - A `git grep` for `released-read-ownership-scan` over the Phase 17 plans finds 0 hits.
- **Minimal fix:** 17-07 Task 1 lists the scan test and restates its rule for the split check:
  - the module set is `released-assessment-read.ts` plus `assessment-participation.ts`;
  - the found-count is asserted over that set, in a form that survives 17-08's deletion;
  - the comment names Phase 17.

  Both plans run it by file. It is a csrm-owned Phase 19 test, so this is no cross-workstream change.

**RB-B3. 17-10 serves `released-for-response` as the current step key, but `MyRequestItem.stage.key` is a closed eight-value enum that its contract list does not widen (17-10 Task 1).**

- **Required property:** every value the server serves is admitted by the specification and the closed web parser.
- **Evidence:**
  - At HEAD, `components.schemas.MyRequestItem.properties.stage.properties.key` has the enum `draft` to `assessment-released`, eight values, with `additionalProperties: false`.
  - `my-requests.ts:302` serves `stage: { key: lifecycle.currentKey, ... }`.
  - 17-10 says that with a round open the current step is `released-for-response`. So every request with an open round answers a key the spec refuses, and the closed web parser of My requests fails for the Requestor's whole list.
  - 17-10's "Contract" bullet widens only `state`, the `holder` enums and `MyRequestHolderCounts`.
  - The digest stays safe, because `MyRequestItem` is already in the fixture. The failure is in behaviour.
- **Minimal fix:** in 17-10's "Contract" bullet and Task 1:
  - `MyRequestItem.stage.key` gains `released-for-response`;
  - the web My requests parser's stage key follows;
  - Task 2's mounted My requests case with an open round asserts the served item parses.

### Warnings

**RB-W1. 17-08's `filters[stage]=released` breaks two exact-query assertions in a test the plan does not list (17-08 Task 1).**

- **Evidence:** `apps/csrm/src/features/assessments/assessment-service.test.ts:787-789` asserts the exact `query` object of `listMyReleasedAssessments`, and `:799` asserts its exact key list (`approvedTo`, `page`, `pageSize`, `sort`). Both fail once the read sends `filters[stage]`. The file is not in Task 1's files, and Task 1's vitest (`src/features/assessments`) runs it.
- **Fix:** list `assessment-service.test.ts` in Task 1's files and `files_modified`, with the two assertions gaining `filters[stage]: 'released'`.

**RB-W2. The released export's contract text stays Requestor-only after 17-08 widens it, and the plan does not say whether it changes (17-08 Task 2).**

- **Evidence:** the description of `/v1/risk_assessments/{assessmentId}/export` (spec line 27353) says a Requestor exports only a released assessment of a request they raised, and its 409 (line 27379) speaks of the analyst only. 17-08 makes both apply to every participant. The path is not in the fixture.
- **Risk:** if the executor restates the text (the contract chain invites that), the digest test fails until a before-image is added. The plan's "another existing key" clause covers that, but only by improvisation.
- **Fix:** say in "Contract" whether the description and the 409 text change. If they do, add the path's before-image (pointer `/paths/~1v1~1risk_assessments~1{assessmentId}~1export`, with its HEAD predecessor as `after`).

**RB-W3. 17-09 Task 1's "gate pair written only in `response-rounds.ts`" acceptance can fail on a correct implementation.**

- **Evidence:** the acceptance requires that `git grep -l` for `sharedWithParticipantsBy:` over `apps/backend/src` lists exactly `response-rounds.ts`. `sharedWithParticipantsBy` is a relation (17-03-PLAN line 34). 17-07's `PARTICIPATION_POPULATE` loads the gate pair, so a populate entry for it in `released-assessment-read.ts` (or a projection naming the key) also matches.
- **Fix:** match only writes, for example the `data` object of an update in `response-rounds.ts`. Or have 17-07 load `sharedWithParticipantsAt` only, and say so.

### Info

- **RB-I1 (17-10).** `AssessmentRequestLifecycleNextAction.properties.actor` carries the same `requestor`, `analyst`, `none` enum as `holder`. The plan widens every holder enum but does not say whether `actor` gains `participants`. The digest is unaffected, because the schema is in the fixture. State it.
- **RB-I2 (17-09).** `HUMAN_ANALYST_ONLY_COUNT` goes 41 (HEAD, `authorization-matrix.integration.test.ts:287`), then 42 (17-05), then 44 (17-09). That is consistent with lane X and `17-VALIDATION.md:157`. 17-09 says only "rises by two", and no acceptance greps the figure. A count grep, as in 17-13 and 17-14, would make it exact.

## Dry runs (in `$S/rcB`, on copies only)

1. **Fixture pointers and their `after` keys**, from the key order of `git show HEAD:docs/references/specification.json`:

   | Plan | Pointer | Its `after` at HEAD |
   | --- | --- | --- |
   | 17-07 | `AssessmentDetailGetResponse` | `AssessmentDetailResponse` |
   | 17-07 | `AssessmentRiskListResponse` | `AssessmentRiskListItem` |
   | 17-07 | `RequestorReleasedAssessmentDetail` | `AnalystAssessmentDetail` |
   | 17-08 | `AssessmentSummary` | `AssessmentAiProvenance` |
   | 17-08 | `/v1/my_risk_assessments` | `/v1/my_risk_assessments/export` |
   | 17-08 | `/v1/my_risk_assessments/export` | `/v1/risk_assessments/{assessmentId}/release` |
   | 17-09 | `AnalystAssessmentDetail` | `AnalystRiskDetail` |
   | 17-10 | `AssessmentRequestLifecycleStep` | `QuestionnaireGovernanceResponse` |
   | 17-10 | `AssessmentRequestLifecycleNextAction` | `AssessmentRequestLifecycleStep` |
   | 17-10 | `MyRequestItem` | `MyRequestListResponse` |
   | 17-10 | `MyRequestHolderCounts` | `MyRequestStatusSummary` |
   | 17-10 | `/v1/my_requests` | `/v1/assessment_requests/export` |
   | 17-10 | `/v1/my_requests/export` | `/v1/my_requests` |

   - Every pointer exists, and every `after` matches.
   - **Added keys are absent today:** the six 17-07 schemas, `MyRiskAssessmentSummary`, `MyRiskAssessmentListResponse`, the seven 17-09 schemas and the two 17-09 paths.
   - **Every reference to `RequestorReleasedAssessmentDetail` is inside `AssessmentDetailGetResponse`** (the `oneOf` and the discriminator), which has a before-image.
   - **The My list operations** carry their parameters inline, so the path before-images cover the new filters. Their `columns` is a pattern.
   - **The holder enum appears in exactly five places,** all inside fixture keys: the two path parameters, `NextAction.holder`, `NextAction.actor` (RB-I1) and `MyRequestItem.holder`.
   - **The readiness `key` is an unconstrained string.**
   - **The one enum the plans miss** is `MyRequestItem.stage.key` (RB-B3).
2. **17-07's callers.** `git grep` over `apps/backend` for the module's exports and the requestor viewer kind found:
   - the controller: `:197`, `:361`, `:463-471`, `:482`, `:503`, `:539`;
   - `assessment-scope.ts:1`, `:182`, `:525`;
   - `export-views.ts:920`;
   - `notification-repository.ts:3`, `:237`;
   - `notification-readability.integration.test.ts:8-13`, `:149`, `:461-490`;
   - `released-assessment-read.unit.test.ts:23-24`, `:65-67`.

   Every one is in 17-07 or 17-08. 19.1's `requestor` part ANDs the requestor link and calls `whereReleasedAssessmentReadable`, so the recomposition keeps it Requestor-only. `findReadableAssessment` and `isReleasedAssessment` keep the names 17.1 cites. The one missed reader is the ownership scan (RB-B2).
3. **17-08 against 17-18.** They agree:
   - `listMyReleasedAssessments` is released-only, for Home's Released assessments (`requestor-home-service.ts:51`).
   - 17-18 adds `listMyRiskAssessments` with its own parity entry (17-08 adds none).
   - 17-18 moves the page (`page.tsx:20`) and quick find (`quick-find-actions.ts:143`, under D-28).
   - 17-18 sets the two columns visible.

   Between the two plans, the page and quick find get released-only rows, as today. The only break is RB-W1.
4. **17-09's loaders.** `git grep` for the guard in `src` finds exactly these:
   - `assessment-workflow.ts:607` and `:688`, both inside `withAssessmentLock` (`:565`, whose `findOne` is at `:576-580`);
   - `risk-proposal-workflow.ts:192`, reached through `:395` and `:506` inside the lock;
   - `risk-proposal-workflow.ts:263`, a bare `findOne` at `:260`;
   - `risk-proposal-workflow.ts:352`, inside the lock at `:350`;
   - `risk-proposals-read.ts:386`.

   All are attached in Task 1. No source path is left that would throw on a correct path. The test literals are left (RB-B1).
5. **17-10's conformance check.** I ran it on `git diff --no-index` of a copy of the conformance spec:

   | Copy | Result |
   | --- | --- |
   | `:207` and `:209` changed | PASS |
   | the same plus an extra line | FAIL |
   | unchanged | FAIL |

   At HEAD, `:207` holds the region name and `:209` holds the alert text, and both name "with the Security Analyst", so each changed line matches. The negative greps of 17-07 Task 1 and 17-10 Task 4 match today, so neither is vacuous.

## What holds

- The plans keep their scope, waves and the names 17.1 cites.
- The bearer form matches `notifications.ts`.
- `served-operations.json` is regenerated in the background.
- The base is read from `17-01-SUMMARY.md`, capture-first.
- The decision-9 route check is verbatim.
- 17-10 is the only plan that touches a fixed input, in its four lines.
- No plan adds a CSS file.
