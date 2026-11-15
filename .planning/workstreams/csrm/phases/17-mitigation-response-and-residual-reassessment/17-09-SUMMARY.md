---
phase: 17-mitigation-response-and-residual-reassessment
plan: 09
subsystem: response-rounds
tags: [response-rounds, release-for-response, readiness, editable-guard, gate, contract, catalogue, authorization-matrix, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-03's participationOf, participationFactsFrom, deriveAssessmentStage and ReleaseForResponseNotReadyErrorResponse; 17-05's isEligiblePerson owner rule and design note 15; 17-06's assertActorNotRiskOwner and guard order; 17-07's participantsOf, ParticipantRoundSummary and projectParticipantAssessmentDetail; 17-08's server-only assessment-server-schema.ts; PHASE17_CONTRACT_DELTA and phase17-contract-before.json; PHASE_17_BASE"
  - phase: 13-request-assignment
    provides: "assertAssignedAnalyst, AssignedAnalystRefusal, withRequestLock"
  - phase: 16-risk-curation-and-ai-proposals
    provides: "assertAssessmentEditable, withAssessmentLock, projectReleaseReadiness, validateReleaseReadiness, openRiskProposalSummary, activeRiskProposalJobs"
provides:
  - "response-rounds.ts: RESPONSE_ROUND_MAX (20), ROUND_MESSAGE_MAX_LENGTH (2000), loadOpenResponseRound, projectReleaseForResponseReadiness (pure, the eleven keys), openResponseRound, closeResponseRound, loadResponseDecisionFacts, loadAnalystResponseStage, loadParticipantRoundSummary"
  - "POST /v1/risk_assessments/{assessmentId}/response_rounds (201) and POST …/response_rounds/{roundNumber}/close (200), assignee only, human Security Analyst only, in routes/response-rounds.ts on the shared bearer"
  - "the one guard's round check (409 RESPONSE_ROUND_OPEN) between the record and owner checks, with a fail-closed round fact, and the named variant assertAssessmentEditableForRoundClose"
  - "v1 release readiness's noResponseRoundOpen and responsesDecided; v1 release refused while a round is open or a response item is undecided"
  - "the analyst detail's stage, participants, responseRounds, releaseForResponseReadiness, releaseForResponse and viewerParticipation; the participant detail's responseRound filled"
  - "function.response_rounds.manage_api (.api.01 open, .api.02 close) granted to role.security_analyst only; RESPONSE_ROUND_CONTROL_OPERATIONS with its sentence; matrix rows"
affects: [17-10, 17-11, 17-12, 17-13, 17-15, 17-16, 17-18, 17-19, 17.1]

actuals:
  tokens: 49700  # chars/4 over the realised diff f24149ce..0b129e72 (198,706 bytes of changed lines, 36 files)
  tasks: 3
  commits: 6  # three RED, three GREEN; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "A fail-closed loader fact: every guard loader attaches `openResponseRound` (null or the open round) inside its transaction; a record without the key throws a plain error, so no path reads 'no round open' by omission"
    - "The guard's steps in one private function holding the one record check, with a named variant that skips exactly one step (B-I1)"
    - "A pure readiness projection over facts the caller reads under its locks, the same projection served on the detail and enforced by the operation"
    - "Server-only parsers for detail fields in assessment-server-schema.ts, typed for client modules through a type-only import (route budgets)"

key-files:
  created:
    - apps/backend/src/api/csrm-assessment/services/response-rounds.ts
    - apps/backend/src/api/csrm-assessment/routes/response-rounds.ts
    - apps/backend/tests/response-rounds.unit.test.ts
    - apps/backend/tests/response-rounds.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-scope.ts
    - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
    - apps/backend/src/api/csrm-assessment/operations.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/csrm/ai/risk-proposals/risk-proposal-workflow.ts
    - apps/backend/src/csrm/ai/risk-proposals/risk-proposals-read.ts
    - docs/references/specification.json
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/assessments/assessment-server-schema.ts
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts

key-decisions:
  - "The catalogue Function and its grant land with each route (open in Task 1, close in Task 2), not in Task 3: the mounted proof needs Bob to hold the grant the bootstrap seeds from the catalogue (deviation 1)"
  - "The analyst detail's six fields are parsed only in server-only assessment-server-schema.ts and typed in assessment-schema.ts through a type-only import, so no client route gains bytes"
  - "Readiness destinations are bare anchors (risk-{id}, identified-risks, assessment-details, ai-proposals, response-round, assignment), as release readiness's are"
  - "ResponseRound publishes number, openedAt, openedBy, message, closedAt, closedBy, askedCount and submittedCount; latest is the newest round open or closed, current the open one, earlier the rounds before latest"
  - "viewerMayAct is the assignee holding the eligible human analyst fact and owning no active Risk of the assessment; it does not depend on readiness"

requirements-completed: []

duration: 75min
completed: 2026-11-06
---

# Phase 17 Plan 09: Release for response and response rounds Summary

**The assigned human Security Analyst releases a ready assessment for response in a numbered round (at most 20, one open at a time), which asks every participant, writes the never-cleared gate on the first round and pauses every analyst edit through the one guard until "Close round {n}"; v1 release waits for no open round and every response decided, and both detail shapes show the stage.**

## Performance

- **Duration:** about 75 minutes (2026-11-06T15:49:55Z to 17:05Z)
- **Tasks:** 3 of 3, each test-first (RED then GREEN)
- **Files:** 36 changed (+2,794 −69)

## Task Commits

1. **Task 1 (tracer): Release for response end to end**
   - RED `b2901344` test(17-09): expect release for response to open a round and pause editing
   - GREEN `51c9eabe` feat(17-09): release an assessment for response in a numbered round
   - Tracer feedback gate: the verify passed end to end before the GREEN commit, on the same content (exit 0, 192/192); expanded.
2. **Task 2: Close, repeat, and the v1 release refusals**
   - RED `b282a9df` test(17-09): expect close, repeat rounds and the release refusals
   - GREEN `8f39ec3d` feat(17-09): close response rounds and gate release on them
3. **Task 3: The detail shapes, published, granted and proven**
   - RED `8daed2b2` test(17-09): expect the response stage on both detail shapes and its grants
   - GREEN `0b129e72` feat(17-09): publish response rounds and show the stage. Committed before the full suite, and the verify ran on the committed tree (contract-digest rule).

## Verification

| Verify | Result | Log (in the session scratchpad) |
| --- | --- | --- |
| Task 1 RED | 17 failing of 108 as intended (405 for the unmounted route, missing exports) | `17-09-T1-red.log` |
| Task 1 `<automated>` | exit 0; 192 tests, 192 pass, 0 fail, 0 skipped; 96.7 s | `17-09-T1.log` |
| Task 1 acceptance | exit 0 (RB-W3 rerun after the commit: `git grep` reads tracked files only) | `17-09-T1-accept.sh` |
| Task 2 RED | 5 failing of 57 as intended | `17-09-T2-red.log` |
| Task 2 `<automated>` | exit 0; 205 tests, 205 pass, 0 fail, 0 skipped; 82.1 s | `17-09-T2.log` |
| Task 2 acceptance | exit 0 | `17-09-T2-accept.sh` |
| Task 3 RED | backend 3 failing of 46, web 1 failing of 58, as intended | `17-09-T3-red.log` |
| `served-operations:write` (write, then drift check) | exit 0; 12 pass then 13 pass, 0 fail | `17-09-served-write.log`, `17-09-served-drift.log` |
| Task 3 `<automated>` (on the committed tree) | exit 0. `api:check` clean; `cmp` identical; web vitest 21 files, 889 tests, 889 pass; typecheck and the style check clean; both bearers present; digests and the 129 kept; the four targeted backend files 92 pass, 0 fail; **full Strapi suite 3,828 tests, 3,792 pass, 0 fail, 36 skipped, 1,973 s** | `17-09-T3.log` |
| Task 3 acceptance | exit 0 | `17-09-T3-accept.sh` |
| Route bytes (worker instruction 2) | Playwright `performance.spec.ts` desktop: 12 passed, exit 0; every route within budget | `17-09-route-bytes.log` |

Plan-level verification: the rounds unit and integration files, both guard unit files, owner rules, nomination, assignment, policy, assessment-workflow, risk-curation, risk-proposals, ownership scan, lms route count and contract-catalogue files, the full Strapi suite, `api:check`, `cmp`, the web assessment, parity and chain tests, typecheck and the style check all pass; both contract digests (`e8435422…`, `e3545476…`) and the bearer count 129 are unchanged.

## What the plan asked the summary to record

- **Refusal reasons for the two v1 requirements.** v1 release refuses an open round first through the guard, 409 `RESPONSE_ROUND_OPEN`; once no round is open, an undecided item makes readiness outstanding and release answers Phase 4's 409 `CSRM assessment is not ready for release.` with no reason, as every other readiness gap does. `RESPONSES_UNDECIDED` stays reserved for Phase 17.1.
- **Every loader that attaches the round fact:** `withAssessmentLock` (inside its transaction, after its `findOne`), which covers `withMutableAssessmentMutation`, `releaseAssessment`, nomination, the AI enqueue (`risk-proposal-workflow.ts` `assertEditable`, reached through the start at :393 and the retry at :503) and the run's completion (:350-352); the job's execution loader (`executeRiskProposalJob`, :260-263, outside any lock); the proposals read (`readRiskAiProposals`, :386). `openResponseRound` and `closeResponseRound` read it through `withAssessmentLock` under their locks. No other caller of the guard exists (`git grep "assertAssessmentEditable(\|isAssessmentEditable("`).
- **The guard unit tests (RB-B1):** `assessment-workflow.unit.test.ts`'s guard case gives every literal `openResponseRound: null` (the three refused, the two editable and the blank-actor draft); its two mocked-lock cases answer the round read (`findMany` on the round document service returns `[]`); an added case expects the plain error for a literal without the key. `assessment-guard.unit.test.ts`'s `assessment()` builder gives both branches `openResponseRound: null`, plus one absent-fact case.
- **The gate pair's one write site (RB-W3):** `openResponseRound` in `response-rounds.ts`, `data: { sharedWithParticipantsAt: openedAt, sharedWithParticipantsBy: actor.documentId }`, on the first round only. The RB-W3 `git grep` prints that one line.
- **`PHASE17_CONTRACT_DELTA`:** paths `/v1/risk_assessments/{assessmentId}/response_rounds` and `…/response_rounds/{roundNumber}/close`; schemas `ResponseRoundOpenRequest`, `ResponseRound`, `ResponseRoundResponse`, `AssessmentParticipant`, `ResponseRoundsSummary`, `ReleaseForResponseReadiness`, `ViewerParticipation`; `functionIds` `function.response_rounds.manage_api`; `functionApiIds` `.api.01`, `.api.02`; `roleGrants["role.security_analyst"]` `function.response_rounds.manage_api`; `parameters` unchanged (both reuse `AssessmentId`; `roundNumber` inline). Before-image fixture: `/components/schemas/AnalystAssessmentDetail` (after `AnalystRiskDetail`), copied from `PHASE_17_BASE` (`8a284be9`). No other existing key was edited.
- **`served-operations.json` for lms:** exactly two new rows, `POST /api/v1/risk_assessments/:assessmentId/response_rounds` (`function.response_rounds.manage_api.api.01`, `response-rounds/open-response-round`) and `POST /api/v1/risk_assessments/:assessmentId/response_rounds/:roundNumber/close` (`.api.02`, `response-rounds/close-response-round`), both `routerFile` `csrm-assessment/routes/response-rounds.ts`, `authStrategies` `["idambox-keycloak"]`, `roleIds` `["role.security_analyst"]`; and `generatedAt`.
- **The new router and lms's counts (rulings 13 and 15; worker instruction 3).** Both routes are in the new `routes/response-rounds.ts`, outside lms 02-07's 20 counted files; `routes/csrm-assessment.ts` gains no route. `lms-transport-identity.unit.test.ts`: the settings count stays **115** (base 114; 17-05 made it 115); the non-SCIM served count goes **133 → 135** (base 132). Its only changed lines since the base are those two assertions (the Task 3 acceptance proves it).
- **Each pin the sweep named, and how it changed:** `assessment-workflow.integration.test.ts`'s server-owned PATCH list gains `sharedWithParticipantsAt` and `sharedWithParticipantsBy` (Task 1; they already answer 400, so this pins it); `risk-curation.integration.test.ts`'s `ASSESSMENT_READINESS_KEYS` gains `noResponseRoundOpen` and `responsesDecided` (Task 2); `assessment-workflow.unit.test.ts`'s `requirements.at(-1)` stays `risks` unchanged (the two rows sit with the assessment rows, before the Risks); `assessment-workflow.integration.test.ts`'s `ANALYST_DETAIL_READINESS_MUST_BE_SERVER_OWNED` re-projects with `responseRounds: { openRoundNumber: null, undecidedCount: 0, firstUndecidedRiskId: null }` (Task 2); its analyst detail key list gains the six keys, sorted in (Task 3); `lms-transport-identity.unit.test.ts` as above; the web analyst-detail fixtures in `analyst-assessment-route.test.tsx`, `assessment-editor.test.tsx`, `assessment-report.test.tsx`, `risk-editor.test.tsx` and `released-assessment-route.test.ts` carry the six fields (typed fixtures spread into the others at :121 and :173), and `assessment-service.test.ts` adds a `responseStage` fixture to every read-schema parse (decision 1 below). The ones the plan said stay green stayed green.
- **Identifiers and lines that differed from the plan (drift at HEAD `f24149ce`):** `assessment-workflow.ts` `assertAssessmentEditable` :185 (cited :170), `isAssessmentEditable` :198 (:178), `ReleaseReadinessFacts` :307 (:290), `projectReleaseReadiness` :375 (:358), `validateReleaseReadiness` :435 (:418), `withAssessmentLock` :582 (:565), `withMutableAssessmentMutation` :609 (:592), `releaseAssessment` :694 (:677); `assessment-workflow.unit.test.ts` guard case :649-673 (:664-688), mocked-lock cases :566 and :675 (:581, :690); `assessment-workflow.integration.test.ts` server-owned list :613-617 (:611-614), key list :530 (:528-533), readiness pin :839-848 (:839-844); `authorization-policy.unit.test.ts` sentence tests :690 and :711 (:674); `authorization-matrix.integration.test.ts` count :290 (:287); `risk-proposal-workflow.ts` `assertEditable` :189-196 (:192). The plan's `#risk-{id}` destination is written as the bare `risk-{id}` (decision 3).

## Worker instructions, and how each was met

1. **The AI review row covers assessment-level values (D-10).** `projectReleaseForResponseReadiness`'s `aiValuesConfirmed` ("Review of AI proposals") is outstanding when the assessment's own provenance or any active Risk's holds an AI-proposed value awaiting review, through the same `aiReviewOf` rule v1 release readiness uses (exported as `aiValuesAwaitingReview`; an unreadable record fails closed). Proven by the unit case "an assessment whose only unreviewed AI value is assessment-level is not ready: aiValuesConfirmed is outstanding (D-10)" and the mounted case "an assessment whose only unreviewed AI value is assessment-level is refused with aiValuesConfirmed outstanding (D-10)" (409 `RELEASE_FOR_RESPONSE_NOT_READY`, `outstanding: ["aiValuesConfirmed"]`, nothing written).
2. **The route budget (ruling 9).** No parser or schema went on a client path: the six analyst-detail fields are parsed in server-only `assessment-server-schema.ts` (`analystAssessmentReadSchema`), and `assessment-schema.ts` gains only a type-only import and the type. Measured on the committed tree (HEAD `0b129e72`), with no Strapi suite running and ports free, by `w-route-bytes.sh` (T0 `1793984595621`):

   | Route | Bytes | Budget | Headroom | Before (17-08) |
   | --- | --- | --- | --- | --- |
   | `/app/requests/{documentId}` (Requestor) | 292,769 | 295,000 | 2,231 | 292,765 |
   | `/app/risks/{documentId}` | 266,826 | 295,000 | 28,174 | 266,822 |
   | `/app` | 232,652 | 300,000 | 67,348 | 232,650 |
   | `/app/review/assessments/{documentId}` | 413,301 | 460,000 | 46,699 | 413,303 |

   The Playwright boot rewrote `apps/backend/types/generated/contentTypes.d.ts` (+198 −0: only Phase 17's round, response and item types and the assessment's gate attributes); restored with `git checkout`, never staged.
3. **lms's count pins.** Only the served count assertion changed: 133 → 135 (base 132). The settings count stays 115 (base 114). `served-operations.json` gained only the two rows above and its `generatedAt`.
4. **The assignment-offer gap.** `request-assignment.unit.test.ts` changes only in its Phase 13 source assertion, narrowed to allow exactly `response-rounds.ts` (B-I6 kept: every other file still may not name the module). `allowedAssignmentActions`, `pickUpState`, `projectAnalystRequest`'s `pickUp`, the assignment view's actions and `request-summary-facts.ts` are untouched, so the gap stays for the post-execution pass.

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 3 - Blocking] The response round Function lands with its routes, not in Task 3**
- **Found during:** Task 1 GREEN (the mounted open answered 403 `Policy Failed`).
- **Issue:** the plan adds `function.response_rounds.manage_api` in Task 3, but Task 1's mounted proof needs Bob to hold the grant, which the bootstrap seeds from the catalogue.
- **Fix:** Task 1 adds the Function with `.api.01`, its role grant and note 15's sentence to both catalogue copies (byte-identical), and the delta's `functionIds`, `functionApiIds` and `roleGrants` in `contract-catalogue.integration.test.ts`, in the same commit (the contract-digest rule); Task 2 adds `.api.02` and the note's close clause. Task 3 then publishes the spec and the inventory.
- **Commits:** `51c9eabe`, `8f39ec3d`.

**2. [Rule 3 - Blocking] A mocked Strapi the sweep missed**
- **Found during:** Task 1 verify. `assessment-workflow.integration.test.ts` "direct ControlImplementation descendants reject every partial and complete release fact" runs the control implementation update over a mocked Strapi whose document services had no `findMany`, so the lock's round read threw.
- **Fix:** its mock answers `findMany` with `[]` (no open round). A `forUpdate` search found no other mocked lock outside iam, lms and platform tests. **Commit:** `51c9eabe`.

**3. [Rule 1 - Bug] 17-07's placeholder pin on the participant round**
- **Found during:** Task 3 GREEN. `participant-read.integration.test.ts` asserted `responseRound === null` (label `ROUND_BEFORE_17_09`), which 17-09 now fills when a round exists.
- **Fix:** the pin now checks the closed `ParticipantRoundSummary` key list when a round exists, and still allows null. **Commit:** `0b129e72`.

**4. [Scope] `authorization-policy.unit.test.ts` in Task 2** — its round constant gains the close literal (one line), so the sentence case covers both members; the file is in Task 1's list, not Task 2's. **Commit:** `b282a9df`.

**5. [Order] Parts of Task 2 built in Task 1** — the plan's guard design moves the steps into one private function with the named variant, so `assertAssessmentEditableForRoundClose` exists from Task 1, and the W13 loaders make the AI lapse work from Task 1. Task 2's RED cases for the variant and the two AI cases therefore passed at RED; the close, repeat, limit and release cases failed as intended.

**6. [Order] Task 1's RED did not run `assessment-workflow.integration.test.js`** — its one change (the gate pair as server-owned PATCH fields) already passes, since the closed PATCH refuses unknown keys; the file ran green in Task 1's verify.

**7. [Tooling] Generated Strapi types restored** — the Playwright boot's `contentTypes.d.ts` rewrite (additions only, Phase 17's types) was restored with `git checkout` and never staged (the pilot's ruling, 19.1-02 and 17-06 precedent).

### Findings left for later (no change made)

- **The proposals read's action reason during a round.** `readRiskAiProposals` answers `allowed: false` with reason `ASSESSMENT_NOT_MUTABLE` while a round is open (it derives every not-editable case from `isAssessmentEditable`). The published `RiskAiAction.reason` description lists only `ASSESSMENT_NOT_MUTABLE`, the run cap and the AI data policy, so naming `RESPONSE_ROUND_OPEN` there is a contract edit this plan does not cover (rules, "Stop and return" item 1). The mutation itself answers `RESPONSE_ROUND_OPEN`. For 17-15 or the post-execution pass.

## Executor decisions, pending the pilot's confirmation

1. **Server-only parsing of the six analyst-detail fields** (worker instruction 2; 17-08 decision 1's pattern). `assessment-service.test.ts` keeps its base `analystDetail` for the client schema's cases and spreads a `responseStage` fixture into every read-schema parse; the plan assumed one fixture carrying the fields.
2. **`loadOpenResponseRound(strapi, assessmentId)` takes no transaction argument:** the Document Service joins the transaction its caller opened (`strapi.db.transaction`), as `requestAssessmentOwnership` already relies on.
3. **Destinations are bare anchors:** `risk-{id}` per Risk (the plan wrote `#risk-{id}`), `identified-risks`, `assessment-details` (editable; and AI values when the assessment's own await review, else the first such Risk's anchor), `ai-proposals` (proposals and jobs), `response-round`, `assignment`. v1's `responsesDecided` carries `risk-{id}-responses` only while outstanding.
4. **The `ResponseRound` shape and the summary's semantics:** `{ number, openedAt, openedBy, message, closedAt, closedBy, askedCount, submittedCount }` (the stored `outcome` is not published); `current` is the open round, `latest` the newest round open or closed, `earlier` every round before `latest`, newest first (at most 19); `undecidedCount` and `undecidedFromEarlierRounds` count undecided items of submitted responses in closed rounds, on active Risks.
5. **`viewerMayAct`:** the viewer is the assignee, holds the eligible human analyst fact (WR-101) and owns no active Risk of the assessment. It does not depend on readiness, which the card shows beside it.
6. **The message's plain-text rule:** trimmed, at most 2,000 characters, no C0 control character but tab, line feed and carriage return, and no DEL; an empty message is stored as null. The close body is absent or `{}`; `roundNumber` is `^[1-9][0-9]{0,8}$`.
7. **Owner eligibility for readiness** reads 17-05's rule as a boolean: not a registered source service, and `isEligiblePerson` (active, not the Security Analyst Agent).
8. **`AssessmentWorkflowError` gains an optional `outstanding`** (RELEASE_FOR_RESPONSE_NOT_READY's keys) instead of a subclass, because a subclass in `response-rounds.ts` would extend a class across the `assessment-workflow.ts` ↔ `response-rounds.ts` import cycle at module load.
9. **The caller's user for `assertAssignedAnalyst`** is read in `response-rounds.ts` with its own copy of the eligibility roles populate (`request-assignment.ts`'s is private, and that file is outside the plan).
10. **Bounds in the spec:** `ReleaseForResponseReadiness.requirements` at most 4,007 (one, four per Risk for 1,000 Risks, six), `participants` at most 1,001, `ResponseRound.number` 1 to 20.

## Known Stubs

None. The participant detail's `responseRound` placeholder from 17-07 is now filled.

## Self-Check: PASSED

- Created files exist: `apps/backend/src/api/csrm-assessment/services/response-rounds.ts`, `apps/backend/src/api/csrm-assessment/routes/response-rounds.ts`, `apps/backend/tests/response-rounds.unit.test.ts`, `apps/backend/tests/response-rounds.integration.test.ts`.
- Commits exist: `b2901344`, `51c9eabe`, `b282a9df`, `8f39ec3d`, `8daed2b2`, `0b129e72`.
