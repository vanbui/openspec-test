---
phase: 21-management-dashboards-and-metrics
plan: 05
subsystem: backend-stage-history
status: complete
tags: [stage-history, recorder, lock-order, send-back, response-rounds, acceptance-rounds, release-and-close, draft-persist, contract-delta, oracle, static-guards, playwright-full-run, tdd]
requires:
  - "21-02: STAGE_CAUSES (thirteen), STAGE_CAUSE_ACTS, deriveRequestStage, StageFacts (apps/backend/src/csrm/stage-history/)"
  - "21-03: withStageRecording(strapi, { requestDocumentId, cause, actorDocumentId, at, roundDocumentId? }, work), StageRecordingStrapi, STAGE_TRANSITION_UID, loadStageFacts; the harness's stageRows; PHASE21_CONTRACT_DELTA, phase21BeforeImages and the Phase 21 removal test"
  - "lockQuestionnaireAndRequest (questionnaire-row-locks.ts), lockAssessmentRequest, withRequestLock (request-lock.ts), withAssessmentLock, withAssignedAnalystAct (assessment-review.ts), closeAcceptanceRoundAndReopen"
  - "the harness: withDocumentWriteFailure, runAssessmentDraftJobFixture, withAssessmentDraftProviderOutput, runQuestionnaireGenerationJobFixture, replaceQuestionnaireFixture, withHeldRequestLock, releaseThroughAcceptance, seedUatALikeRequest; tests/helpers/assessment-move.ts"
provides:
  - "stage-facts.ts: requestDocumentIdOfQuestionnaire(strapi, id) and requestDocumentIdOfAssessment(strapi, id) -> string | null (never refuse)"
  - "stage-recorder.ts: StageRecordingInput.roundDocumentId accepts a getter (() => string | null), read after work"
  - "acts 3 to 13 recorded: releaseQuestionnaire, returnQuestionnaireToAnalystReview, submitQuestionnaire, revertQuestionnaireToDraft, persistAssessmentDraft, openResponseRound, closeResponseRound, submitFinalAssessment, recallAcceptanceRound and returnAcceptanceRound (through closeAcceptanceRoundAndReopen), releaseAssessment"
  - "returnAcceptanceRound under withRequestLock then withAssessmentLock, 409 ASSESSMENT_CHANGED on a moved request (ruling 9)"
  - "specification: send back's description states the lock order and 409 ASSESSMENT_CHANGED; its base image is phase21-contract-before.json's first entry; PHASE21_SEND_BACK_LOCK_ORDER pin"
  - "tests: stage-history-acts.integration (13-cause coverage), stage-history-oracle.integration, stage-history-guards.unit; send back's lock and moved-request cases"
affects: ["21-06", "21-07", "21-08", "21-11", "21-12", "21-14", "21-18"]
tech-stack:
  added: []
  patterns:
    - "Each act reads its clock once, before the recorder, and passes that Date to its write and to withStageRecording"
    - "An act whose request is unknown (null resolver) runs without the recorder, so its own refusal answers as before"
    - "Assessment-side services read the recorder at call time (await import), because the fact reader imports them"
    - "A round created inside the work reaches its row through a getter the recorder reads after the work"
key-files:
  created:
    - apps/backend/tests/stage-history-acts.integration.test.ts
    - apps/backend/tests/stage-history-oracle.integration.test.ts
    - apps/backend/tests/stage-history-guards.unit.test.ts
  modified:
    - apps/backend/src/csrm/stage-history/stage-facts.ts
    - apps/backend/src/csrm/stage-history/stage-recorder.ts
    - apps/backend/src/api/csrm-questionnaire/services/questionnaire-governance-workflow.ts
    - apps/backend/src/api/csrm-questionnaire/services/questionnaire-workflow.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts
    - apps/backend/src/api/csrm-assessment/services/response-rounds.ts
    - apps/backend/src/api/csrm-assessment/services/acceptance-rounds.ts
    - apps/backend/tests/send-back.integration.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase21-contract-before.json
    - apps/backend/tests/questionnaire-generation.integration.test.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
decisions:
  - "21-05: the CR-101 lock-order test reads the first taking of each row per transaction, because the recorder re-takes the held request row after both locks (executor decision 1, pending the pilot)."
  - "21-05: send back's lock case holds the request lock's door (withHeldRequestLock) rather than a second writer's real lock, which on SQLite would block the send back on the one connection with or without the request lock (executor decision 2, pending the pilot)."
  - "21-05: send back also refuses 409 ASSESSMENT_CHANGED when its assessment had no request at the read and has one under the locks (executor decision 3, pending the pilot)."
  - "21-05: the questionnaire acts resolve their request inside the locked transaction, after lockQuestionnaireAndRequest, not before it (executor decision 4, pending the pilot)."
  - "21-05: the assessment-side acts read the recorder and the resolver at call time (await import), the questionnaire acts statically (executor decision 5, pending the pilot)."
metrics:
  duration: 330min
  completed: 2026-12-03
  tasks: 4
  files: 16
estimate:
  tokens: 160000
  tasks: 4
actuals:
  tokens: 39200
  tasks: 4
  commits: 10
---

# Phase 21 Plan 05: Every Stage-Changing Act Records Its Stage, in One Request-First Lock Order Summary

The eleven remaining stage-changing acts now record through the one recorder, inside their own transactions and at their own instants: the questionnaire's release and return to review, the answers' submission and return to draft, the draft persist (`assessment-drafted`, ruling 10), the response round's opening and close, Submit final assessment, recall and send back (through the shared early close) and release and close (at `approvalDate`), every round act with its round. Send back now takes the request lock before the assessment's and refuses a moved request 409 `ASSESSMENT_CHANGED`, which its published description states, with its base image and a positive pin. A coverage test drives all thirteen causes through their acts, an oracle holds after every step of five paths, the append-only, no-gate and lock-order guards pass with their self-tests, and the full Playwright run is clean against the empty allow-list with every route within its limit.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary; ruling 1). Every verify's base read and first-parent segment walk passed: no merge since the base.

## What was built

### Task 1 (tracer): the questionnaire's release and return to review
- `stage-facts.ts`: `requestDocumentIdOfQuestionnaire` and `requestDocumentIdOfAssessment` read the request link (fields `documentId` only) and return null for a missing record or link; neither refuses.
- `releaseQuestionnaire` and `returnQuestionnaireToAnalystReview`: inside the governance lock (in-process tail, transaction, `lockQuestionnaireAndRequest`: the request row, then the questionnaire row), the act reads its clock once, resolves its request, and runs its reads and writes (now `releaseWithinLock` and `returnToReviewWithinLock`, unchanged) as `withStageRecording`'s work with `questionnaire-released` at `releasedAt` and `questionnaire-returned-to-review` at the act's `now`. A questionnaire without its request runs the act without the recorder, so its 404/409 answer as before.
- The tracer gate: both auto-mode flags false; Task 1's verify ran end to end on the committed tracer (EXIT=0) before Task 2's first file entered the tree.

### Task 2: the answers and the draft persist
- `submitQuestionnaire` (`answers-submitted`, the batch's one instant) and `revertQuestionnaireToDraft` (`answers-returned-to-draft`, `revertedAt`) run their bodies as the recorder's work after the runner's request-then-questionnaire locks.
- `persistAssessmentDraft`: after `lockAssessmentRequest`, the rest of the transaction runs as `withStageRecording(… "assessment-drafted", the initiating analyst, new Date(generatedAt) …)`. A persist on submitted answers writes no row (drafting to drafting); one after the answers were returned while the job ran writes `drafting` (proved through `withAssessmentDraftProviderOutput`, whose transform returns Jane's answers over HTTP before the persist).

### Task 3: the round acts, send back's lock and its published description
- `openResponseRound` (`response-round-opened`, `openedAt`, the new round through a getter), `closeResponseRound` (`response-round-closed`, `closedAt`, the round), `submitFinalAssessment` (`final-assessment-submitted`, `openedAt`, the new round through a getter), `closeAcceptanceRoundAndReopen` (`acceptance-round-recalled` or `acceptance-round-returned` from its `outcome`, its `now` written as `closedAt`, its `actor`, the round) and `releaseAssessment` (`released-and-closed`, `now` written as `approvalDate`, the completed round) wrap their writes. `StageRecordingInput.roundDocumentId` accepts `() => string | null`, read after `work`.
- `returnAcceptanceRound` (ruling 9): parse, caller check and `isHumanSecurityAnalyst` first; then `requestDocumentIdOfAssessment`; its one `withAssessmentLock` call goes through a local wrapper that is `withRequestLock(strapi, readRequestDocumentId, …)` when the read found a request and a direct call otherwise; under the lock, after the null-request branch (404 or 409 `ASSESSMENT_RECORD_UNAVAILABLE`, unchanged), a request that differs from the one read is 409 `ASSESSMENT_CHANGED`. Both doc comments corrected. `contest-points-static.unit` and `acceptance-round-close.unit` pass unchanged.
- **Contract (X6; 21-PLAN-CHECK ruling 21)**, its own commit before any Strapi run read it: the specification's send-back `description` changed in exactly the two places (text edit on its one line, `$S/edit-spec.py`; 1 line changed); `schema.d.ts` regenerated (a doc comment); `phase21-contract-before.json` gained its first entry, `{ pointer: "/paths/~1v1~1risk_assessments~1{assessmentId}~1acceptance_rounds~1{roundNumber}~1return/post/description", before: <base text, 1,495 chars>, after: "summary" }`, written by `$S/write-before-image.sh` from `git show "$BASE":docs/references/specification.json`; `PHASE21_CONTRACT_DELTA` gained the `21-05 Task 3` comment and no key; the Phase 21 removal test lists the entry (`PHASE21_BEFORE_IMAGES_NOT_THIS_PLANS`) and its strip-restore loop restores the base text; `PHASE21_SEND_BACK_LOCK_ORDER` pins both new phrases, the absent old clause and the 409's `AssessmentWorkflowErrorResponse`.
- **Before-image decision** (form 7's rule): the node exists at the base, Phase 21 modifies it, and no earlier delta's image restores it (17.2's strip removes the whole path as its own key; no 17.2, 18 or 20 fixture holds it), so it is imaged here. **BX-13** is left to 21-07 Task 1: `phase20-contract-after.json` pins no `acceptance_rounds` node. `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; the 19.1, 17, 17.1, 17.2, 18 and 20 deltas and fixtures unchanged since the base (the verify's loop).

### Task 4: coverage, oracle, guards and the full run
- `stage-history-acts.integration` (15 tests): one case per act with its instant, actor and round; the coverage case asserts `new Set(casesRun)` equals `new Set(STAGE_CAUSES)` (13) and `STAGE_CAUSE_ACTS` names one act per cause; rollback cases (`withDocumentWriteFailure` on the stage-transition UID: an answer submission and a response round opening) leave facts deep-equal and no row; refusals (Maya's release 403, a recall of a closed round 409) write nothing; the release-versus-regeneration race completes both.
- `stage-history-oracle.integration` (5 paths): after every step the latest row's stage equals `deriveRequestStage(loadStageFacts(…))` from the instance's dist build, sequences are 1..n, and the gate is set exactly when the assessment has a round; each response and acceptance round's episode starts at `openedAt` and ends at `closedAt`; the released row equals `approvalDate`.
- `stage-history-guards.unit` (8 tests): append-only (the UID literal file rule and a statement rule over the UID, `STAGE_TRANSITION_UID` and `csrm_stage_transitions`; allowed writers `csrm/stage-history/stage-recorder.ts` and `bootstrap/seed-management-metrics.ts`), no gate (no file under `policies/` or named `*-policy`, `*-guard` or `*readiness` imports `stage-history/`), every act's declaration reaches `withStageRecording(` with its cause (recall and send back through the shared close), and send back names `withRequestLock(` before `withAssessmentLock(` and `ASSESSMENT_CHANGED`; each with an in-memory self-test.
- No act needed a fix: the oracle held on its first run.

## STAGE_CAUSE_ACTS

Every executed site matched the table (no change to `stage-causes.ts`); the recall and send back acts record through `closeAcceptanceRoundAndReopen`, as F-I4 says.

## Verification

Each verify was extracted byte for byte from the plan's `<automated>` blocks (`$S/21-05-T<k>-verify.sh`, `bash -n` clean) and run detached from the repository root on the committed tree, passing only on its log's last line. Pre-commit runs used `$S/targeted.sh` (the probe, `grading:build`, the tests' `tsc`, the named files, then with `GUARDS=1` the computed guard list). `$S` is this worker's scratchpad `worker21/exec05`. The listener probe printed nothing in every run.

| Run | Log | EXIT | Targeted files (tests/pass/fail/skip) | Guards (files; tests/pass/fail/skip) | Duration |
|---|---|---|---|---|---|
| Task 1 RED | `T1-red.log` | 1 (release and race: no row) | 3/1/2/0 | n/a | ~40 s |
| Task 1 GREEN pre-commit | `T1-green.log` | 1 (CR-101 lock-order test, deviation 1) | 49/49/0/0 | 84; 1,981/1,968/1/12 | ~13 min |
| Task 1 GREEN, the fixed test | `T1-green2.log` | 0 | 31/31/0/0 (questionnaire-generation.integration) | n/a | ~1 min |
| Task 1 verify | `21-05-T1.log` | **0** | 49/49/0/0 | 84; 1,981/1,969/0/12 | 760 s |
| Task 2 RED | `T2-red.log` | 1 (3 answer and persist cases) | 7/4/3/0 | n/a | ~40 s |
| Task 2 GREEN pre-commit | `T2-green.log` | 0 | 113/113/0/0 | 84; 1,981/1,969/0/12 | ~13 min |
| Task 2 verify | `21-05-T2.log` | **0** | 113/113/0/0 | 84; 1,981/1,969/0/12 | 796 s |
| Task 3 RED | `T3-red.log` | 1 (7: four round cases, two send-back cases, the removal test) | 77/70/7/0 | n/a | ~1.5 min |
| Task 3 contract (web) | `T3-web.log`, `T3-apicheck.log` | 0 (typecheck, style check; `api:check` after the commit) | n/a | n/a | ~1 min |
| Task 3 GREEN pre-commit | `T3-green.log` | 0 | 139/139/0/0 | 84; 1,981/1,969/0/12 | ~14 min |
| Task 3 verify | `21-05-T3.log` | **0** (`api:check`, typecheck, style, every contract check) | 139/139/0/0 | 84; 1,981/1,969/0/12 | 886 s |
| Task 4 RED | `T4-red.log` | 1 (coverage: acts 1 and 2 had no case) | 25/24/1/0 | n/a | ~1 min |
| Task 4 GREEN pre-commit + form 17 | `T4-green.log`, `T4-form17.log` | 0, 0 (`FORM17_OK`) | 306/306/0/0 | 85; 1,989/1,977/0/12 | ~16 min |
| Task 4 verify (targeted, guards, full Playwright, form 14, form 17) | `21-05-T4.log` | **0** | 306/306/0/0 | 85; 1,989/1,977/0/12 | 4,151 s |

**The full run (form 12; ruling 20):** `E2E expected=370 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (410 tests, 53.0 min), against the empty `21-playwright-allow-list.json`; no `NOT_ALLOWED`, `ALLOW_LIST_*`, `RUN_ERRORS` or `NO_TEST_PASSED`. `risk-owner-journey.spec.ts` unchanged since the base. The tree was clean after the run.

**Form 14 (21) route bytes** (all measured after the run's start, none over its limit):

```
ROUTE_BYTES /app as the Requestor: 234657
ROUTE_BYTES /app as the Security Analyst: 234657
ROUTE_BYTES /app/requests as the Requestor: 279849
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 283358
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 415239
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 299733
ROUTE_BYTES /app/risks as the Security Analyst: 289867
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 274160
ROUTE_BYTES /app/reports/risk-exposure as the Security Analyst: 280232
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 284809
ROUTE_BYTES /app/my-risks as the Secondary Requestor: 278796
ROUTE_BYTES /app/my-risks/{documentId} as the Secondary Requestor: 286290
```

- **The guards moved (form 6b).** The list was computed at run time every time: 84 files through Task 3, 85 from Task 4 (`stage-history-guards.unit` joined: it reads `src` with `readFileSync`); the guard tests rose from 1,981 to 1,989 by its 8 tests. `questionnaire-generation.integration`'s CR-101 lock-order case changed (deviation 1) and passed in every later run; `contest-points-static.unit`, `acceptance-round-close.unit`, `active-risk-readers.unit` and both `iam-write-discipline` files passed in every run.
- **Form 17**: the frozen `21-gate-static.sh` equals the base's copy and its `lms-fixed-inputs` and `e2e-helpers` groups pass (before the last code commit and in Task 4's verify).
- The web changed only by the regenerated `schema.d.ts` doc comment.

**Earlier-phase identifiers at HEAD**: every name in the reliance list matched the built code (the acts and their files, `lockQuestionnaireAndRequest`, `lockAssessmentRequest`, `withRequestLock`, `withAssessmentLock`, `withAssignedAnalystAct`'s `ASSESSMENT_CHANGED` check, `closeAcceptanceRoundAndReopen`, `isReleased`, `loadOpenResponseRound`, `loadOpenAcceptanceRound`, the static guards' `LOCKED_CALLS` and `returnAcceptanceRound_TAKES_THE_LOCK_ONCE`, the harness methods, 21-02's and 21-03's names). 21-03's executed `withStageRecording` signature and `stageRows` were used as recorded.

## Deviations from Plan

**1. [Rule 1 - Test conformance] The CR-101 lock-order test reads the first taking of each row.** `questionnaire-generation.integration`'s "every questionnaire mutation locks the request row before the questionnaire row" recorded `[request, questionnaire, request]` for the release and the return to review, because the recorder re-takes the held request row after both locks (the plan's F-I2 design, as 19.1's `notify` does). The assertion now compares the first taking of each row, `[request, questionnaire]`, and that each transaction starts request then questionnaire; the CR-101 invariant (request first, no inversion) is unchanged. File not in the plan's list. Commit `f88d54f7`.

**2. [Rule 3 - Test design] Send back's lock case holds the request lock's door.** The plan's "while another writer holds the request's `withRequestLock`" cannot fail its RED on SQLite: a real held transaction holds the one connection, so the send back's HTTP reads wait for it whether or not send back asks for the request lock. The case uses the harness's `withHeldRequestLock` (which requires `request-lock.js` from the mounted dist build and holds the first call for the request at the lock's door): RED failed `SEND_BACK_NEVER_ASKED_FOR_THE_REQUEST_LOCK`; GREEN reaches the door, does not settle and leaves the round open while held, and once let in answers 200 `returned`. A second case (not in the plan) proves 409 `ASSESSMENT_CHANGED` with persistence deep-equal when the assessment moves under the lock (`withAssessmentMovedUnderTheLock`). Commit `176394ff`.

**3. [Rule 3 - Module cycle] Assessment-side acts read the recorder at call time.** `stage-facts.ts` imports `assessment-workflow.ts`, `response-rounds.ts` and `acceptance-round-fact.ts`, so `assessment-workflow.ts`, `response-rounds.ts` and `acceptance-rounds.ts` read `withStageRecording` (and send back the resolver) with `await import(…)`, as `releaseAssessment` already reads `assessment-review` and the contest service; type imports stay static. The questionnaire files import statically (no cycle; their boots passed).

**4. [Refactor, no behaviour change] The governance acts' bodies moved into `releaseWithinLock` and `returnToReviewWithinLock`.** The exported acts keep their guards and the recorder call; the release reads its clock at the start of the locked work rather than after its readiness checks (the same transaction).

**5. [Process] Task 3's contract commit** (`091eb666`) is its own commit before any Strapi run read it, then the code (`64edc23c`), as the plan's action orders.

**6. [Process - TDD] Task 4's RED failed only on coverage.** The oracle and the guards passed on their first run because Tasks 1 to 3 had built the behaviour; the coverage case failed `EVERY_CAUSE_HAS_A_CASE` because 21-03's acts 1 and 2 had no case in the acts test. GREEN added that case (`55b5b625`); no act needed a fix.

## Executor decisions (pending the pilot's confirmation)

1. **The CR-101 lock-order test's reading** (deviation 1): first taking per row, with each transaction starting request then questionnaire.
2. **The door, not a held writer** (deviation 2), for send back's lock case; plus the moved-request case.
3. **The inverse move refuses too.** Send back refuses 409 `ASSESSMENT_CHANGED` whenever the locked assessment's request differs from the one read, including an assessment that had no request at the read and has one under the locks (otherwise the recorder would take the request row after the assessment's).
4. **The questionnaire acts resolve their request inside the locked transaction** (after `lockQuestionnaireAndRequest`), not before it; the link never changes, so the plan's "read before" and this read agree.
5. **Call-time imports on the assessment side** (deviation 3).
6. **A null resolver runs the act without the recorder** (all acts with a resolver), so every existing refusal (404, 409 `ASSESSMENT_RECORD_UNAVAILABLE`, `REQUEST_NOT_ELIGIBLE`) answers as before and nothing is written.
7. **The no-gate scan's reach**: `policies/` and any file named `*-policy`, `*-guard` or `*readiness` (`.ts`/`.js`), matching any string literal naming `stage-history/`; the append-only scan also refuses raw knex writes to `csrm_stage_transitions`.

## For later plans

- `withStageRecording` input: `roundDocumentId` may be a getter. Assessment-side services must read the recorder at call time.
- The management metrics seed must live at `apps/backend/src/bootstrap/seed-management-metrics.ts` to pass the append-only guard; no report, policy, guard or readiness module named `*-policy`, `*-guard` or `*readiness` may import `csrm/stage-history/`.
- `phase21-contract-before.json`'s first specification entry is send back's description; later images follow it, and `PHASE21_BEFORE_IMAGES_NOT_THIS_PLANS` must list them after it. BX-13 remains 21-07 Task 1's.
- Every stage-changing act now locks the request row first; a new act must too, and must call the recorder inside its transaction.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register: T-21-10 (append-only guard, coverage, oracle), T-21-11 (request-first order kept, the race test), T-21-12 (`enteredBy` is the sender), T-21-A2 (send back under `withRequestLock`, the door case, the moved-request case, the lock-order guard), T-21-A3 (the persist's `assessment-drafted` case and oracle path), T-21-A7 (description, before-image, pin), T-21-SC (no package).

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `71e31511` | RED | test(21-05): expect questionnaire release and return to record their stages |
| `f88d54f7` | GREEN (tracer) | feat(21-05): record questionnaire release and return in the request-first order |
| `1a912974` | RED | test(21-05): expect answers and the draft persist to record their stages |
| `0575e048` | GREEN | feat(21-05): record answer submission, its return and the draft persist |
| `176394ff` | RED | test(21-05): expect every round act to record its stage and send back to take the request lock first |
| `091eb666` | contract | docs(21-05): send back's description states the request-then-assessment lock order and 409 ASSESSMENT_CHANGED |
| `64edc23c` | GREEN | feat(21-05): record response, acceptance and rework rounds and release, with send back under the request lock |
| `32f3d178` | RED | test(21-05): pin act coverage, the stage oracle and the append-only, no-gate and lock-order guards |
| `55b5b625` | GREEN | test(21-05): prove the stage history over every act and path |
| (this file) | docs | docs(21-05): complete the stage recording in every act plan |

## TDD Gate Compliance

Each task has a `test(21-05)` RED commit that failed for its stated reason, followed by its GREEN commit(s) whose pre-commit run and verify passed. Task 4's GREEN is a `test(...)` commit, as the plan names it (deviation 6).

## Self-Check: PASSED

Every created file exists; the nine task commits exist; every verify log ends `EXIT=0`; the tree was clean after each commit and after the full run.
