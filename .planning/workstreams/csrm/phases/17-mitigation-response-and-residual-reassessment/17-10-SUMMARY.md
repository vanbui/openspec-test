---
phase: 17-mitigation-response-and-residual-reassessment
plan: 10
subsystem: request-lifecycle
tags: [lifecycle, holder, my-requests, review-queue, home, contract, lms-conformance, route-budget, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-09's rounds and responses (csrm_assessment_rounds, csrm_round_responses, csrm_response_items) and loadOpenResponseRound; 17-07's PARTICIPATION_SQL_NAMES metadata-name pattern; PHASE17_CONTRACT_DELTA and phase17-contract-before.json as 17-03 to 17-09 left them; PHASE_17_BASE"
  - phase: 11-navigation-landing-and-list-clarity
    provides: "holderFor, the My requests SQL holder and its equivalence test, the Requestor Home sections and Your own requests"
  - phase: 13-request-assignment
    provides: "the named Requestor sentences (13 §12.1), the queue labels, the assign picker"
provides:
  - "request-lifecycle.ts: nine steps with released-for-response (step 7 of 9) and the skipped state; LifecycleRoundFacts, NO_RESPONSE_ROUNDS, loadLifecycleRoundFacts (batched, four reads), roundFactsOf; holderFor(lifecycle) with the participants holder; servedRequestLifecycle; the 17-UI-SPEC §14.4 sentences"
  - "My requests' participants holder in SQL, filter value and count (byHolder.participants); the review queue's round rule in selectReviewQueueBucket and applyBucket"
  - "review-queue-repository.ts: RESPONSE_ROUND_SQL_NAMES and openRoundResponseAwaited(requestor | others | any), the SQL twin of the round facts"
  - "the specification: skipped, participants in every holder enum and MyRequestHolderCounts, released-for-response in MyRequestItem.stage.key; six before-images"
  - "web: requestLifecycleStepKeys (nine), requestHolders (four), the stepper's Not used, With others on the Requestor Home, With other participants on the analyst Home and in My requests, Awaiting the business, the assign picker's line"
affects: [17-11, 17-12, 17-13, 17-15, 17-18, 17-19]

actuals:
  tokens: 37100  # chars/4 over the realised diff 1f5164db..ad18bb07 (148,302 bytes of changed lines, 49 files)
  tasks: 4
  commits: 8  # four RED, three GREEN, one deviation fix; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "A derived lifecycle that carries its holder for the server's own lists, served through servedRequestLifecycle so the holder and round facts never reach the wire"
    - "Round facts read once per page (loadLifecycleRoundFacts) and required by every served projection (roundFactsOf throws for a request the read did not cover), so no served lifecycle reads 'no round' by omission"
    - "One SQL fragment builder for the round predicate (openRoundResponseAwaited) composed by both the My requests holder and the review queue buckets, its names checked against Strapi's metadata"

key-files:
  created: []
  modified:
    - apps/backend/src/api/csrm-assessment-request/services/request-lifecycle.ts
    - apps/backend/src/api/csrm-assessment-request/services/my-requests.ts
    - apps/backend/src/api/csrm-assessment-request/services/request-status-summary.ts
    - apps/backend/src/api/csrm-assessment-request/services/collection-scope.ts
    - apps/backend/src/api/csrm-assessment-request/services/review-queue-repository.ts
    - apps/backend/src/api/csrm-assessment-request/controllers/csrm-assessment-request.ts
    - apps/backend/src/csrm/exports/export-views.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - docs/references/specification.json
    - apps/backend/tests/fixtures/phase17-contract-before.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/requests/request-domain.ts
    - apps/csrm/src/features/requests/request-schema.ts
    - apps/csrm/src/features/requests/request-lifecycle-stepper.tsx
    - apps/csrm/src/features/home/requestor-home-presentation.ts
    - apps/csrm/src/features/home/requestor-home.tsx
    - apps/csrm/src/features/home/requestor-home-service.ts
    - apps/csrm/e2e/design-system-conformance.spec.ts

key-decisions:
  - "holderFor(lifecycle) reads the holder the derivation decided; the served lifecycle is servedRequestLifecycle(lifecycle), the five published keys only"
  - "With a round closed and none open, the current step is at least Assessment reviewed (research §C), so exactly one step is current"
  - "LifecycleRoundFacts gains firstUndecidedRiskId, the anchor of the Decide sentence's link"
  - "The round SQL lives once in review-queue-repository.ts (RESPONSE_ROUND_SQL_NAMES, openRoundResponseAwaited); my-requests composes it"
  - "The Requestor Home's With others keeps its Phase 11 key withAnalyst and its partial selector; it reads holder=participants and holder=analyst and is unavailable when either read fails"

requirements-completed: []

duration: 79min
completed: 2026-11-07
---

# Phase 17 Plan 10: The response step, the participants holder and the queues Summary

**Every surface that says whose turn it is now follows the response round.** The request lifecycle has a ninth step, Released for response, with a `skipped` (Not used) state. The holder gains `participants`, decided in the pure rule and in SQL from the same round facts. My requests, its counts and the review queue follow it. The Requestor Home's With the Security Analyst becomes With others.

## Performance

- **Duration:** about 79 min
- **Started:** 2026-11-06T17:20:08Z (host clock)
- **Tasks:** 4 of 4. Tasks 1 to 3 were test-first (RED, then GREEN). Task 4 has a deviation fix.
- **Files modified:** 49

## Task commits

1. **Task 1: the response step and whose turn it is**
   - RED `e361080e` test(17-10): expect the response step and whose turn it is
   - GREEN `1e4c4c31` feat(17-10): show the response step and who holds it
2. **Task 2: lists and queues follow the round**
   - RED `ba89f348` test(17-10): expect lists and queues to follow the response round
   - GREEN `219613e8` feat(17-10): put requests with participants where the work waits
3. **Task 3: Homes and lists name other participants**
   - RED `ead7c43e` test(17-10): expect Homes and lists to name other participants
   - GREEN `887dc8fb` feat(17-10): say when work is with other participants
4. **Task 4: the journeys**
   - `29d4c1c2` test(17-10): follow the response step, holder and queue copy in the journeys
   - `ad18bb07` fix(17-10): park the pointer before the keyboard-only reassign journey (deviation, Rule 3)

## Verification

| Step | Result | Log (in the session scratchpad) |
| --- | --- | --- |
| Task 1 RED | Backend: 12 of 48 tests failing, as intended. Web: 13 of 385 failing, as intended. | `17-10-T1-red.log`, `17-10-T1-red-web.log` |
| Task 1 verify (run on the committed tree) | EXIT=0 in 72 s. Web: 634 of 634. Backend: 74 of 74. api:check, cmp, typecheck and the style check passed. Both digests and the 129 are unchanged. | `17-10-T1.log` |
| Early route bytes (after Task 1 GREEN) | All four routes within budget (see below) | `17-10-route-bytes-early.log` |
| Task 2 RED | 4 of 31 failing, as intended: 400 on `holder=participants`, and the round request in requires-attention | `17-10-T2-red.log` |
| Task 2 verify | EXIT=0 in 2,040 s. Five files: 46 of 46. **Full Strapi suite: 3,835 tests, 3,799 passed, 0 failed, 36 skipped, 1,986 s.** | `17-10-T2.log` |
| Task 3 RED | 24 of 1,562 failing, as intended | `17-10-T3-red.log` |
| Task 3 verify | EXIT=0. 1,572 of 1,572. typecheck, the style check and lint passed. | `17-10-T3.log` |
| Task 4 verify, attempt 1 | EXIT=1. 72 passed, 1 failed: `REQ08_REASSIGN_THROUGH_PICKER` [mobile] (deviation 7). | `17-10-T4-attempt1.log` |
| Task 4 verify (after `ad18bb07`) | EXIT=0 in 675 s. The five specs: 73 passed (7.7 min). Conformance, desktop: 10 passed (2.3 min). Performance, desktop: 12 passed (1.2 min). 0 failed, 0 flaky. The four-line conformance diff, the restricted search and the clean-tree check passed. | `17-10-T4.log` |

Plan-level verification:
- The plan's suites all passed: lifecycle unit, request workflow, contract catalogue, My requests, queue and summary files, the full Strapi suite, `api:check`, `cmp`, the web suites, the parity test, the figure audit, the sidebar-count test, the copy guard, typecheck, the style check, lint, the five specs, the conformance spec and the performance spec.
- Both contract digests and the bearer count 129 are unchanged.
- The tree is clean.

### Route bytes (desktop, `performance.spec.ts`, measured since T0)

| Route | Before (2026-10-25) | After 17-09 | Early (after Task 1) | Task 4 | Budget |
| --- | --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` (Requestor) | 291,977 | 292,769 | 292,947 | **292,949** (headroom 2,051) | 295,000 |
| `/app` (Requestor) | 232,629 | 232,652 | 232,653 | **232,655** | 300,000 |
| `/app/risks/{documentId}` (Security Analyst) | n/a | 266,826 | 266,827 | **266,836** | 295,000 |
| `/app/review/assessments/{documentId}` (Security Analyst) | n/a | 413,301 | 413,326 | **413,344** | 460,000 |

The stepper's skipped state and `SkipForward` icon added 180 bytes to `/app/requests/{documentId}`, so worker instruction 3's measures (a) and (b) were not needed.

### lms's conformance spec (ruling 3c): carry this to the operator

- `apps/csrm/e2e/design-system-conformance.spec.ts` changes in exactly its two UI-D14 assertions. The region `With the Security Analyst` becomes `With others`, and the alert `We couldn’t load requests with the Security Analyst` becomes `We couldn’t load requests with others`.
- `git diff --numstat` since the base reads `2 2`. Nothing else in the file changed, including the comment above them.
- **Before (frozen):**
  - SHA-256 `eda10a0b1dc6eb62d9efcf069b6aabf2323d4657352416ea2f36ddd6d336e9ed`, equal to its `kind: "fixed"` entry in `apps/csrm/e2e/phase2-visual.manifest.json`;
  - blob `af9bbaba5f03f30a2b8bdca46f09a52a81534c22`.
- **After:**
  - SHA-256 `b38ae9dff0af12b3bb3c5a3e2466c891150d42d117881f8c9d6dd1dca654fcf5` (`shasum -a 256`, the same bytes `verify-visual-evidence.mjs` hashes);
  - blob `416aa9d99c52e46cb0dcd62394fc125f75c4e5e9` (`git rev-parse HEAD:apps/csrm/e2e/design-system-conformance.spec.ts`).
- `phase2-visual.manifest.json` and `phase2-visual.exceptions.json` were not written. No other lms input changed (worker instruction 2). The restricted Home-region search found no other spec. `request-pick-up.spec.ts` is not in the manifest.

## What changed

### Spec and test copy changed
- **Backend tests:**
  - `request-lifecycle.unit.test.ts`: nine steps, the response step's states, the holder table's response row, and the round cases;
  - `my-requests.integration.test.ts`: `holderFor(lifecycle)`, the four-holder loop, the round cases, and the metadata names;
  - `request-status-summary.integration.test.ts` and `request-status-summary.unit.test.ts`: the four keys and `participants: 0`; the unit test's in-memory schema now has the empty round tables and `csrm_assessment_id` on the request link;
  - `request-workflow.integration.test.ts`: nine states;
  - `review-queue-buckets.integration.test.ts`: the round case test;
  - `contract-catalogue.integration.test.ts`: see the pins below.
- **Web tests:**
  - in `features/requests`: `request-lifecycle-stepper.test.tsx`, `request-table.test.tsx` and `request-service.test.ts`;
  - `contract-response-parity.test.ts`;
  - in `features/home`: `own-requests-panel.test.tsx` and `requestor-home.test.tsx`;
  - in `features/analyst-dashboard`: `analyst-dashboard.test.tsx` and `analyst-dashboard-presentation.test.ts`;
  - `assessment-list.test.tsx`, `assign-picker.test.tsx`, `figure-link-audit.test.ts` and `navigation-counts.test.ts`.
- **E2E specs:**
  - `request-relationship-states.spec.ts`: `Step 2 of 9` at four places, and `toHaveCount(9)` twice;
  - `navigation-and-home.spec.ts`: the region `With others`, the level-two headings, and the new `viewWithAnalystOf` link helper, which replaces `viewAllOf(withAnalyst, …)`;
  - `requestor-request-workflow.spec.ts`: the region, and the link `View {n} with the Security Analyst`;
  - `accessibility.spec.ts:255` and `request-pick-up.spec.ts:664`: the region;
  - `design-system-conformance.spec.ts`: its two UI-D14 assertions.

### The pins of the widened vocabularies

| Pin | Change |
| --- | --- |
| `PHASE68_LIFECYCLE_STEP_STATES` | `["completed", "current", "future", "skipped"]` |
| `PHASE11_HOLDER_COUNTS_KEYS`, the shape loop, `PHASE11_HOLDER_COUNTS_REQUIRED`, `PHASE11_MY_REQUESTS_HOLDER_VALUES`, `PHASE11_MY_REQUESTS_ITEM_HOLDER` | `["requestor", "participants", "analyst", "none"]` |
| `PHASE17_BEFORE_IMAGES_NOT_THIS_PLANS` | Six 17-10 entries added (deviation 2) |
| `request-workflow.integration.test.ts` | Nine states |
| `HOLDER_KEYS` and the expected summaries | `participants` added; the sum includes it; the holder loop covers it |
| `request-status-summary.unit.test.ts` | `participants: 0` |
| Web parity | Four holders, and `requestLifecycleStepKeys` (nine steps) |
| `request-table.test.tsx` | `With other participants` is the second `Show` option |
| `request-lifecycle-stepper.test.tsx` | `Step 2 of 9`, and nine items |
| `request-service.test.ts` | Four-key `byHolder`, plus one malformed case more (three keys) |
| `OwnRequestHolderCounts` | `Record<RequestHolder, number>`. The fixtures in `analyst-home.tsx`, `own-requests-panel.test.tsx` and `figure-link-audit.test.ts` carry `participants`; `navigation-counts.test.ts`'s helper adds it. |
| `request-schema.ts` | The state includes `skipped`; the length is `requestLifecycleStepKeys.length`; `byHolder` requires `participants`; the mapping copies four keys |

### Before-image fixture keys added (X1)

Each `before` was copied from `PHASE_17_BASE` with 17-08's script. Each `after` was checked against the base's key order.

- `/components/schemas/AssessmentRequestLifecycleStep` (after `QuestionnaireGovernanceResponse`)
- `/components/schemas/AssessmentRequestLifecycleNextAction` (after `AssessmentRequestLifecycleStep`)
- `/components/schemas/MyRequestItem` (after `MyRequestListResponse`)
- `/components/schemas/MyRequestHolderCounts` (after `MyRequestStatusSummary`)
- `/paths/~1v1~1my_requests` (after `/v1/assessment_requests/export`)
- `/paths/~1v1~1my_requests~1export` (after `/v1/my_requests`)

`PHASE17_CONTRACT_DELTA` is unchanged: this plan adds no path, schema, Function or grant. `AssessmentRequestLifecycleNextAction.actor` is unchanged (RB-I1).

### New copy (all verbatim from 17-UI-SPEC §14.2, §14.4, §14.5, §14.6 and U6)

- `Released for response`, `Not used`
- The round sentences
- `With others`, its description, its cleared copy and `requests with others`
- `View {a} with the Security Analyst`, `View {p} with other participants`
- `With other participants`, `Awaiting the business`
- The assign picker's line

The export's vocabulary label `With other participants` is the same in both copies (`cmp` is silent). The export's queue chip in `export-views.ts` now reads `Awaiting the business`.

## Worker instructions: how each was met

1. **Conformance spec:** exactly the two assertions, numstat `2 2`. Both digests are recorded above. The manifest and the exceptions file were not touched.
2. **No other lms input:** confirmed against `phase2-visual.manifest.json`. Its only spec inputs are `design-system-conformance.spec.ts` and `phase2-visual.spec.ts`, and the second is untouched. The deviation-7 fix is in `request-pick-up.spec.ts`, which is not an lms input.
3. **Route budget:**
   - measured early, after Task 1's GREEN (the stepper), with no Strapi suite running and the ports free;
   - every route stayed within budget, so no mitigation was needed;
   - Task 4's own measurement ran as the plan says;
   - every measurement is in the table above.
4. **Assignment-offer gap:** untouched. `collection-scope.ts` changed only in `selectReviewQueueBucket` and its step-key list. `projectAnalystReviewRequest`'s `pickUp`, `allowedAssignmentActions` and `pickUpState` are unchanged.
5. **Long runs:** the Strapi suite and every Playwright run ran in the background with their own logs. The polls lasted at most 9 minutes each. No suite overlapped another.

## Deviations from Plan

1. **[Rule 3, tooling] The RED compile.** `apps/backend/tsconfig.json` sets `noEmitOnError: true`, so a RED test that calls the new API emits nothing. Each RED script therefore ran `tsc -p tests/tsconfig.json --noEmitOnError false`, so the tests fail at runtime. The first Task 1 RED run without the flag tested stale JS, so it was discarded and re-run.
2. **[Rule 3] `PHASE17_BEFORE_IMAGES_NOT_THIS_PLANS`.** This pin in `contract-catalogue.integration.test.ts` lists every before-image pointer, so it gained this plan's six. The plan's pin list did not name it.
3. **[Rule 3, another caller] The My requests export.** It is a third caller of `projectRequestLifecycle`, through `projectMyRequest`. Its `hydrate` now reads `loadLifecycleRoundFacts` for each batch of up to 500, and `project` reads them through `roundFactsOf`. `export-views.ts` is in the plan's file list, but under Task 2; this change landed in Task 1's GREEN.
4. **[Rule 3] `apps/csrm/src/features/home/requestor-home-service.ts`.** It is not in the plan's file list. With others cannot list the participants' requests without reading them, so the service adds a third `listMyRequests` call (`holder=participants`).
5. **[Order] The metadata-name test.** The plan asks for names checked against `strapi.db.metadata` in `my-requests.integration.test.ts`. That test landed in Task 2's GREEN commit with the constants it checks, not in its RED commit.
6. **[Tooling] Generated Strapi types.** Two Playwright boots rewrote `apps/backend/types/generated/contentTypes.d.ts`: the early measurement and Task 4's runs. Each time the diff was 198 additions and 0 removals, all of them Phase 17's own round, response and item types. Each time the file was restored with `git checkout --` and never staged (pilot's ruling, worker decision 2).
7. **[Rule 3, a test race] `REQ08_REASSIGN_THROUGH_PICKER` [mobile]: commit `ad18bb07`.**
   - **Symptom.** It failed in the first Task 4 run, and three times in three on a re-run. It had passed at the base and in quick task 261106-j9v. No earlier Phase 17 plan ran `request-pick-up.spec.ts`.
   - **The trace.** The picker's chunks loaded straight after the keyboard press on Pick up, before the IN-306 script hold was set. The block preloads on `onPointerEnter`. At 375px the full-width Reassign button renders where sign-in's last click left the pointer, so the pointer was already over it.
   - **The fix (test-only).** `page.mouse.move(0, 0)` before the keyboard journey. The test then passed 6 of 6 (3 desktop, 3 mobile), and Task 4's verify was re-run in full.
   - The spec is in this plan's file list and is not lms-frozen. No product file changed.

## Executor decisions (pending the pilot's confirmation)

1. **The holder on the lifecycle.**
   - `deriveRequestLifecycle` and `projectRequestLifecycle` return the lifecycle with an internal `holder`. `holderFor(lifecycle)` reads it, and the rule itself is in `decideHolder`.
   - The request detail serves `servedRequestLifecycle(lifecycle)`, the five published keys. A unit test proves the served shape, and that no name appears outside the sentence (T-17-27).
   - Why: the published lifecycle is `additionalProperties: false`, so neither the holder nor the round facts may be served.
2. **The current step after a closed round** is the higher of the highest milestone and Assessment reviewed, as research §C says. So an assessment still in draft after a round closes reads Assessment reviewed, and exactly one step is current.
3. **`LifecycleRoundFacts`.**
   - It gains `firstUndecidedRiskId`, so `Decide {u} {proposal|proposals} from round {n}.` links to `#risk-{id}-responses` (17-09's anchor). Without it the link falls back to `#response-round`.
   - `{n}` in that sentence is `closedCount`: rounds are numbered from 1, so the last closed round is that number.
4. **The Requestor's `Respond to round {n}.` link** goes to `/app/assessments/{id}#your-response`. The id comes from the request's own assessment relation, not the relationship projection, which keeps an unreleased assessment unavailable to the Requestor. While the Requestor's response is awaited, they are a participant who may read the participant page (D-22). The sentence still names no record.
5. **`requestorSubmitted` means "not awaited".** It is true when the Requestor's response is submitted or the Requestor was not asked. `outstandingNames` lists the Requestor first, then the others by display name. A response with no responder link is counted by neither the pure rule nor the SQL.
6. **One SQL definition of the round fact.**
   - `RESPONSE_ROUND_SQL_NAMES` and `openRoundResponseAwaited(requestor | others | any)` live in `review-queue-repository.ts`. My requests' holder branches and the queue's two buckets compose them.
   - `my-requests.ts` names `csrm_round_responses` in its doc comment and checks its names through the shared constant, so the definition is written once instead of twice.
   - The SQL branches: requestor adds "the Requestor is awaited"; participants is "the Requestor not awaited and another awaited"; analyst excludes any awaited response. The queue's `awaiting-requestor` adds any awaited response; `requires-attention` excludes it.
7. **`selectReviewQueueBucket` takes the round facts as an optional fourth parameter**, defaulting to `NO_RESPONSE_ROUNDS`. The oracle is test-only, and its existing unit callers stay as they are.
8. **With others.**
   - It keeps the Phase 11 key `withAnalyst` and the frozen partial selector `requestor-home-with-analyst-error`.
   - It is unavailable when either of its two reads fails, and its first-use check needs both lists empty.
   - The footer's `Showing {shown} of {total}` counts both holders. Its links come in 17-UI-SPEC §14.2's order: analyst, then participants.
9. **The analyst's Your own requests** lists three rows: Needs your action, With other participants, With the Security Analyst. This follows `requestHolders`' order and the `Show` select.
10. **The stepper's skipped step** uses a future step's frame and `Circle` icon. Its state line reads `Not used`, with a 12px `SkipForward` (`size-3`), in `text-xs` and `text-muted-foreground`.

## Line drift from the plan's citations

- `contract-catalogue.integration.test.ts`: the holder pins moved two to three lines (now `:1283`, `:1340`, `:1371`).
- The export's queue label is `export-views.ts:338`, not `:330`.
- `my-requests.ts` had no `:252-253` table constants. Its owner join is at `:252-253`, written inline.
- Everything else was found by identifier, as cited.

## Known Stubs

None.

## Threat Flags

None. The round facts are read server-side, inside the routes' existing authorisation. The names reach only the next-action sentences of a request lifecycle the viewer may read (T-17-27). The SQL twins are held equal to the pure rules on every round case (T-17-28).

## Self-Check: PASSED

- All eight task commits exist on the branch: e361080e, 1e4c4c31, ba89f348, 219613e8, ead7c43e, 887dc8fb, 29d4c1c2 and ad18bb07.
- Every key file listed above exists.
- `git status --short` shows only ` M .planning/workstreams/csrm/.verification-ledger.json`.
