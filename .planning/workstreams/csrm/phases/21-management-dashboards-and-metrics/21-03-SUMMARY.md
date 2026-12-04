---
phase: 21-management-dashboards-and-metrics
plan: 03
subsystem: backend-stage-history
status: complete
tags: [stage-history, content-type, generated-types, recorder, request-lock, append-only, delete-refusal, conflict-reasons, list-filter, contract-delta, tdd]
requires:
  - "21-01: the approved record docs/contract-gaps/phase-21-stage-history.md and the fourteen amendments (G-6, c3977132)"
  - "21-02: deriveRequestStage, StageFacts, RequestStage, STAGE_CAUSES, isStageCause (apps/backend/src/csrm/stage-history/)"
  - "apps/backend/src/api/csrm-assessment-request/services/request-lock.ts (withRequestLock; Phase 13)"
  - "apps/backend/src/api/csrm-notification/services/notification-service.ts (19.1's lockRequestRow shape and inTransaction guard)"
  - "questionnaireState, isReleased, loadOpenResponseRound, loadOpenAcceptanceRound, RELEASED_REQUEST_STATUSES"
  - "apps/backend/tests/contract-catalogue.integration.test.ts (PHASE20_CONTRACT_DELTA's form)"
provides:
  - "content type api::csrm-stage-transition.csrm-stage-transition (csrm_stage_transitions), content-types folder only, with its committed contentTypes.d.ts"
  - "stage-facts.ts: loadStageFacts(strapi, requestDocumentId): Promise<StageFacts | null>, StageFactsStrapi"
  - "stage-recorder.ts: withStageRecording(strapi, input, work), createStageRecorder(dependencies), StageRecordingError, StageRecordingInput, StageRecordingStrapi, StageRecorderDependencies, LatestStageRow, StageRowData, STAGE_TRANSITION_UID"
  - "acts 1 and 2 recorded: the request PUT (under withRequestLock, cause request-submitted) and revertRequestToDraft (cause request-returned-to-draft)"
  - "DELETE /api/csrm-assessment-requests/{id}: 409 REQUEST_HAS_STAGE_HISTORY, last of the four refusals"
  - "closed reasons REQUEST_HAS_STAGE_HISTORY, REPORT_RECORDS_QUERY_INVALID, LIST_FILTER_INVALID in both lists and both specification enums"
  - "RiskRegisterQueryError.reason and AssessmentRequestQueryError.reason (default LIST_FILTER_INVALID); denyBadRequest(ctx, message, reason?)"
  - "PHASE21_CONTRACT_DELTA, phase21BeforeImages, phase21DeltaMissing, withoutPhase21Specification, withoutPhase21Catalogue, phase21Operations, PHASE21_CONTRACT_DELTA_PRESENT; tests/fixtures/phase21-contract-before.json (empty)"
  - "harness: CsrmFixtureUid gains the stage-transition UID; stageRows(harness, requestDocumentId) and StageRow"
affects: ["21-05", "21-06", "21-07", "21-08", "21-09", "21-11", "21-12", "21-14", "21-15", "21-16", "21-18"]
tech-stack:
  added: []
  patterns:
    - "One recorder over injected dependencies (createStageRecorder) so its rules test without Strapi; withStageRecording builds it from Strapi"
    - "Append-on-change against the latest row or, with none, the stage before the act (D-08)"
    - "The act reads the clock once and passes the instant to both its fact and its stage row"
    - "A contract change committed alone before any Strapi run reads it (X6), the code after its pre-commit run"
key-files:
  created:
    - apps/backend/src/api/csrm-stage-transition/content-types/csrm-stage-transition/schema.json
    - apps/backend/src/csrm/stage-history/stage-facts.ts
    - apps/backend/src/csrm/stage-history/stage-recorder.ts
    - apps/backend/tests/stage-history.integration.test.ts
    - apps/backend/tests/stage-recorder.unit.test.ts
    - apps/backend/tests/list-filter-reason.integration.test.ts
    - apps/backend/tests/fixtures/phase21-contract-before.json
  modified:
    - apps/backend/types/generated/contentTypes.d.ts
    - apps/backend/src/api/csrm-assessment-request/controllers/csrm-assessment-request.ts
    - apps/backend/src/api/csrm-assessment-request/services/request-workflow.ts
    - apps/backend/src/api/csrm-assessment-request/services/collection-scope.ts
    - apps/backend/src/api/csrm-risk/services/risk-register-query.ts
    - apps/backend/src/api/csrm-risk/controllers/csrm-risk.ts
    - apps/backend/src/csrm/conflict-reasons.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/lib/api/conflict-reasons.ts
    - apps/csrm/src/lib/api/conflict-reasons.test.ts
    - apps/backend/tests/helpers/strapi-http-harness.ts
    - apps/backend/tests/conflict-reasons.unit.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
decisions:
  - "21-03: the boot proof accepts 404 or 405 for the unmounted type's five probes, as acceptance-schema.integration's decision-type probe does, and also proves no router, route or Koa layer names the type (executor decision 1, pending the pilot)."
  - "21-03: loadStageFacts returns null for a request that does not exist, and the recorder reads null facts as no stage, so a PUT on a missing request keeps its 400 and writes nothing (executor decision 2, pending the pilot)."
  - "21-03: the request PUT records with cause request-submitted for every update; an update that moves no stage (an analyst's field edit) writes no row (executor decision 3, pending the pilot)."
  - "21-03: LIST_FILTER_INVALID is carried by every refusal of the two error classes, so the Administration lists (/v1/risk_types, /v1/controls, refused through RiskRegisterQueryError) and the Requestor's core collection (GET /api/csrm-assessment-requests, through the request controller's find) name it too (executor decision 4, pending the pilot)."
  - "21-03: Task 3's GREEN is two commits, the contract change (specification, client, both reason lists, the delta and its fixture) before any Strapi run (X6), then the code after its pre-commit run (executor decision 5, pending the pilot)."
  - "21-03: Task 3's verify as written cannot pass (ENOBUFS: its node check reads the base's 2.6 MB specification through execFileSync's 1 MiB default maxBuffer); it ran byte for byte (EXIT=1, every test and earlier check passed) and then with the one token {maxBuffer:1<<28} added (EXIT=0) (executor decision 7, pending the pilot)."
metrics:
  duration: 125min
  completed: 2026-12-03
  tasks: 3
  files: 21
estimate:
  tokens: 150000
  tasks: 3
actuals:
  tokens: 35600
  tasks: 3
  commits: 8
---

# Phase 21 Plan 03: The Stage History Table, Its Recorder, the First Two Acts, the Delete Refusal and the List Reason Summary

The approved `CsrmStageTransition` now exists on a fresh boot as a content-types-only type no route reaches, with its generated types committed; one recorder (`withStageRecording`) appends a request's stage rows inside the act's own transaction, under a re-taken request row lock, at the act's own instant and only on a true change; the request `PUT` (now under `withRequestLock`, re-reading the request inside it) records the entry to intake and the return to draft records its return; a request with history answers 409 `REQUEST_HAS_STAGE_HISTORY` to a delete; every Risk Register and review queue query refusal names 400 `LIST_FILTER_INVALID`; and `PHASE21_CONTRACT_DELTA` is open with bearer 129 and both digests unchanged.

## The base

Read by form 5 (21) from `21-PLAN-CHECK.md` "### The base" in every verify (`PHASE_21_BASE=4d34e541`; never copied from a summary; ruling 1). Every verify's base read and first-parent segment walk passed: no merge since the base.

## The approvals (form 11)

The precondition's two section-scoped checks were written byte for byte to `$S/precondition.sh` and run before any schema change: both exited 0 (`CHECK1_OK`, `CHECK2_OK`): both records and the fourteen amendments carry the pilot's dated approval lines (G-6, `c3977132`).

## What was built

### Task 1 (tracer): a submission records its entry to intake
- **The type** (D-01; F-W4): `apps/backend/src/api/csrm-stage-transition/content-types/csrm-stage-transition/schema.json` and nothing else in the folder: `csrm_stage_transitions`, displayName `CSRM Stage Transition`, `draftAndPublish: false`; `request`, `enteredBy`, `round` unidirectional `manyToOne` (no `inversedBy`); `stage` string required maxLength 32; `enteredAt` datetime required; `cause` string required maxLength 64; `sequence` integer required min 1. `apps/backend/database/migrations/` stays empty.
- **Generated types (form 10).** `pnpm exec strapi ts:generate-types` changed only `apps/backend/types/generated/contentTypes.d.ts`: exactly `ApiCsrmStageTransitionCsrmStageTransition` (+60 lines) and its registry entry (+1); `components.d.ts` did not change. Committed with the schema; `git update-index -q --refresh && git diff --quiet -- apps/backend/types/generated/` passed in the verify.
- **Executed link tables** (read from `strapi.db.metadata` on a fresh boot; the record's expected names, no difference): `csrm_stage_transitions_request_lnk` (`csrm_stage_transition_id`, `csrm_assessment_request_id`), `csrm_stage_transitions_entered_by_lnk` (`csrm_stage_transition_id`, `idambox_user_id`), `csrm_stage_transitions_round_lnk` (`csrm_stage_transition_id`, `csrm_assessment_round_id`). No stage column on `csrm_assessment_requests`, `idambox_users` or `csrm_assessment_rounds`.
- **`stage-facts.ts`**: `loadStageFacts` reads the request with its questionnaire's questions and its assessment (`approvedBy` populated, no fields list, so the private gate `sharedWithParticipantsAt` is read) inside the caller's transaction; `released` is `RELEASED_REQUEST_STATUSES` (read at call time) or `isReleased`; `openRoundKind` from `loadOpenResponseRound`, then `loadOpenAcceptanceRound`; null for a missing request.
- **`stage-recorder.ts`**: `createStageRecorder({ inTransaction, lockRequest, loadFacts, readLatest, append })` and `withStageRecording(strapi, input, work)`: refuses outside a transaction, with a cause outside `STAGE_CAUSES`, an invalid `at` or no request; locks (a nested `strapi.db.transaction` joining the act's, then `SELECT id … FOR UPDATE` bound to it, never the per-request tail); before, work, after, latest; appends `{ request, stage, enteredAt: at.toISOString(), enteredBy, cause, round, sequence: latest + 1 }` when `after !== null && after !== (latest?.stage ?? before)`. No clock read, sequential awaits. `readLatest` is the Query Engine's `findOne` by `sequence desc`, failing closed on a malformed row; `append` is the Document Service's `create`.
- **Act 1** (`update(ctx)`): the clock is read once before the lock; the actor check stays outside; the re-read, `prepareRequestorUpdate`/`prepareAnalystUpdate` (both now given the same `submittedAt`) and the update run in `withRequestLock(… withStageRecording(… "request-submitted" …))`. The response, the refusals and their order are unchanged (a missing request still answers 400).

### Task 2: the recorder's rules and the return to draft
- `stage-recorder.unit.test.ts` (10 tests) proves every rule over fake dependencies.
- **Act 2** (`revertRequestToDraft`): `revertedAt = input.now ?? new Date()` once, before the lock; the reads and update run in `withStageRecording(… "request-returned-to-draft" …, at: revertedAt)` inside its `withRequestLock`; the stored `revertedAt` is that instant.

### Task 3: the delete refusal, the list reason and the contract delta
- **Delete** (ruling 4): inside the existing `withRequestLock`, after `REQUEST_HAS_ATTACHMENTS`: `strapi.db.query(STAGE_TRANSITION_UID).count({ where: { request: { documentId } } }) > 0` → 409 `REQUEST_HAS_STAGE_HISTORY` ("CSRM assessment request has stage history."). The specification's core `DELETE` description is byte-identical to the base.
- **Reasons** (ruling 13): `REQUEST_HAS_STAGE_HISTORY`, `REPORT_RECORDS_QUERY_INVALID`, `LIST_FILTER_INVALID` close `CONFLICT_REASONS` in both lists (each list's comment names Phase 21 and each code's status) and both specification enums; each schema's reason description gains the plan's sentence after Phase 20's. No other specification key changed (4 lines; text edit, never re-serialised). No insight-scope reason anywhere.
- **The list refusal** (F-B13): both error classes take `readonly reason: ConflictReason = "LIST_FILTER_INVALID"`; the risk controller's mapper passes it to `safeError`, whose 400 admits `LIST_BAD_REQUEST_REASONS` beside `RATING_BAD_REQUEST_REASONS`; the request controller's `find` passes it to `denyBadRequest`, which gains an optional reason written through `conflictDetails`. `export-views.ts` is unchanged: both exports keep their reasonless 400.
- **The contract delta** (form 7; ruling 4): `PHASE21_CONTRACT_DELTA` (all lists empty, `roleGrants: { "role.security_analyst": [] }`, `designNoteIndex: 20`, `designNotePrefix: "Phase 21 "`) directly after Phase 20's strip functions, with `phase21BeforeImages`, `phase21DeltaMissing` (note 20 checked only once `functionIds` is non-empty), `withoutPhase21Specification` and `withoutPhase21Catalogue` innermost in both chains, `PHASE21_CONTRACT_DELTA_PRESENT`, the `PHASE21_USER_BEARER_${method}_${key}` loop into `phase21Operations`, which `servedHuman` leaves out, and the removal test ("Phase 21's delta removal strips exactly its own keys …"), which also pins the three reasons positively in both schemas and the core delete's text. `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged; the 19.1, 17, 17.1, 17.2, 18 and 20 deltas and fixtures unchanged since the base (the verify's loop). BX-13 is not rewired (21-07's).
- **Before-image decision, per modified key** (form 7's rule): `components.schemas.AssessmentWorkflowErrorResponse` and `components.schemas.QuestionnaireWorkflowErrorResponse` (their reason `enum` and `description`) are restored whole by `phase17-contract-before.json`, so neither is imaged here; no other key changed. `phase21-contract-before.json` is `{ "schemaVersion": 1, "specification": [], "catalogue": [] }` (Phase 20's empty layout).

## Verification

Each verify was extracted byte for byte from the plan's `<automated>` blocks (`$S/21-03-T<k>-verify.sh`, `bash -n` clean) and run detached from the repository root on the committed tree, passing only on its log's last line. Every pre-commit run used `$S/targeted.sh` (the probe, `grading:build`, the tests' `tsc`, the named files, then the computed guard list). `$S` is this worker's scratchpad `worker21/exec03`. The listener probe printed nothing in every run.

| Run | Log | EXIT | Targeted files (tests/pass/fail/skip) | Guards (files; tests/pass/fail/skip) | Duration |
|---|---|---|---|---|---|
| Task 1 RED | `T1-red.log` | 1 (4 of 4 fail: no table, model not found) | 4/0/4/0 | n/a | ~30 s |
| Task 1 GREEN pre-commit (first) | `T1-green.log` | 1 (the POST probe answered 405) | 90/89/1/0 | not reached | 81 s |
| Task 1 GREEN pre-commit | `T1-green2.log` | 0 | 90/90/0/0 | 84; 1,979/1,967/0/12 | 715 s + 81 s |
| Task 1 verify | `21-03-T1.log` | **0** | 90/90/0/0 | 84; 1,979/1,967/0/12 | 802 s |
| Task 2 RED | `T2-red.log` | 1 (2 integration cases: no revert row) | 17/15/2/0 | n/a | ~60 s |
| Task 2 GREEN pre-commit | `T2-green.log` | 0 | 30/30/0/0 | 84; 1,979/1,967/0/12 | 718 s + 39 s |
| Task 2 verify | `21-03-T2.log` | **0** | 30/30/0/0 | 84; 1,979/1,967/0/12 | 762 s |
| Task 3 RED (web) | `T3-red-web.log` | 1 | web 377/366/11 fail | n/a | 1 s |
| Task 3 RED (Strapi) | `T3-red.log` | 1 (10 fail: 7 order cases, 2 list reasons, 1 delete) | 32/22/10/0 | n/a | ~90 s |
| Task 3 web, typecheck, style, tsc | `T3-web.log` | 0 | web 733/733 (2 files) | n/a | ~60 s |
| Task 3 GREEN pre-commit | `T3-green.log` | 0 | 248/248/0/0 | 84; 1,981/1,969/0/12 | 719 s + 164 s |
| Form 17 before the last commit | `T3-form17.log` | 0 (`FORM17_OK`) | n/a | n/a | seconds |
| Task 3 verify, byte for byte | `21-03-T3.log` | 1 (ENOBUFS in the specification check, after everything above it passed: `api:check`, web 733/733, typecheck, style check, `grading:build`, tsc) | 248/248/0/0 | 84; 1,981/1,969/0/12 | 899 s |
| Task 3 verify, `maxBuffer` added (deviation 7) | `21-03-T3-fixed.log` | **0** | 248/248/0/0; web 733/733 (2 files) | 84; 1,981/1,969/0/12 | 896 s |

- **The guards moved (form 6b).** The list was computed at run time every time: 84 files before and after (`iam-write-discipline.unit` and `.integration` appended as the form says). None of the new tests reads `src` from disk, so none joined it. The guard tests rose from 1,979 to 1,981 in Task 3 because two guards gained a case: `conflict-reasons.unit` (Phase 21's reasons) and `contract-catalogue.integration` (Phase 21's removal test). No guard changed state; `active-risk-readers.unit` and both `iam-write-discipline` files passed in every run (the new type touches no `csrm_risks` reader and no IdamBox User write).
- **No Playwright run** (the plan runs none); no route bytes measured (the web change is three strings in the closed list and the regenerated client; first measured by 21-05's full run, form 12 with form 14).

**Earlier-phase identifiers at HEAD**: every name in the reliance list matched the built code (`withRequestLock`, the controller's `update`/`delete`/`find`/`denyConflict`/`denyBadRequest`, `AssessmentRequestQueryError`, `RELEASED_REQUEST_STATUSES`, `RiskRegisterQueryError`, `safeError`, `RATING_BAD_REQUEST_REASONS`, `lockRequestRow`, `notify`'s guard, `questionnaireState`, `isReleased`, `loadOpenResponseRound`, `loadOpenAcceptanceRound` in `acceptance-round-fact.ts`, `withDocumentWriteFailure` as a harness method, `createFixtureDocument`, `CsrmFixtureUid`, `PHASE20_CONTRACT_DELTA` and its helpers, 21-02's names). The Phase 20 removal test's catalogue before-images are typed `Phase20CatalogueBeforeImage`, which Phase 21 reuses.

## Deviations from Plan

**1. [Rule 1 - Test conformance] The five 404 probes accept 405.** `POST /api/csrm-stage-transitions` answered 405 (Koa's router where another type's method set covers the path shape), although no route is mounted. The probe now accepts 404 or 405, exactly as `acceptance-schema.integration`'s probe of the decision type does, and the test adds that probe's mounted-route checks (no router, route or layer names `csrm-stage-transition`). Commit `b1836d19`.

**2. [Rule 1 - Correctness] `loadStageFacts` returns `StageFacts | null`.** The plan types it `Promise<StageFacts>`. A PUT on a missing request must keep its 400, and the recorder loads facts before the act; null facts derive no stage, so nothing is written. Commit `b1836d19`.

**3. [Rule 1 - Robustness] `RELEASED_REQUEST_STATUSES` is read at call time.** A module-load `new Set(...)` over an import that the request module graph imports back could be read before its definition and silently be empty. Commit `b1836d19`.

**4. [Process - X6] Task 3's GREEN is two commits.** The brief's X6 ("commit a contract change before any Strapi run") and the plan's single GREEN commit conflict; the contract change (specification, client, both reason lists, the delta and its empty fixture, which form 7 puts in the commit that first changes the specification) was committed first (`b4c601f8`), the Strapi pre-commit run then ran on it, and the code followed (`c37b79b8`, the plan's commit message).

**5. [Process] The tracer gate.** Both auto-mode flags are false. Task 1's verify ran end to end on the committed tracer (EXIT=0, `21-03-T1.log`) before Task 2's first file entered the tree, as 21-02 did; no checkpoint was returned, since the orchestrator asked for the plan in full.

**6. [Rule 3 - Test compile] One RED assertion compares as a string.** `CONFLICT_REASONS.filter((reason: string) => reason === code)`, so the RED compiled and failed at run time rather than in `tsc`.

**7. [Rule 3 - Plan-text defect] Task 3's verify cannot pass as written.** Its specification check is `cp.execFileSync("git",["show",process.argv[1]+":"+f])` with no `maxBuffer`; `docs/references/specification.json` is 2,605,668 bytes at the base, over Node's 1 MiB default, so `git show` fails with `ENOBUFS` on any tree. The byte-for-byte run (`21-03-T3.log`) passed every check before it (all 248 targeted tests, the 1,981 guard tests, `api:check`, the web tests, typecheck, the style check) and stopped there with EXIT=1. `$S/21-03-T3-verify.fixed.sh` is the plan's command with exactly one change, `{maxBuffer:1<<28}` as the third argument of that call (the `diff` of the two files is that one token); it ran in full on the committed tree to EXIT=0 (`21-03-T3-fixed.log`), so the check's assertions (core delete, both exports' 400s, both list 400 components byte-identical to the base; the three codes in both descriptions) hold. No source changed for this. **For later plans:** 21-17 carries the same call on the specification (`execFileSync("git",["show",process.argv[1]+":"+f])`) and will fail the same way; 21-05, 21-07, 21-10, 21-13, 21-15, 21-17 and 21-18 call `execFileSync("git",["show",base+":"+lp])`, which fails the same way if `lp` is over 1 MiB.

## Executor decisions (pending the pilot's confirmation)

1. **404 or 405** for the unmounted type (deviation 1).
2. **A missing request has no facts** (deviation 2).
3. **Every request PUT runs the recorder** with cause `request-submitted`: the controller cannot know before the re-read whether the body submits; a field edit derives the same stage after as before and writes nothing.
4. **`LIST_FILTER_INVALID` reaches two more lists.** `RiskRegisterQueryError` also refuses the Administration lists (`/v1/risk_types`, `/v1/controls`, `assertCanonicalAdministrationQuery`), whose 400 is `AssessmentBadRequest` (`AssessmentWorkflowErrorResponse`, whose enum holds the reason), and `AssessmentRequestQueryError` also refuses the Requestor's core collection (`GET /api/csrm-assessment-requests`, generic 400) through the same `find`. Both now name `LIST_FILTER_INVALID`: one shape per error class, as the plan says ("every refusal they carry"). My Requests and the request status summary refuse through their own errors (`my-requests.ts`, `my-request-status-summary.ts`) and still name no reason.
5. **The contract commit first** (deviation 4).
6. **The stage row's actor** is the resolved IdamBox User's documentId from `ctx.state`, or null when absent (never a body value).
7. **Task 3's verify with `maxBuffer`** (deviation 7): the pilot may prefer to amend the plan text (and 21-17's) rather than accept the one-token copy.

## For later plans

- **21-05**: call `withStageRecording(strapi as StageRecordingStrapi, { requestDocumentId, cause, actorDocumentId, at, roundDocumentId? }, work)` inside each act's transaction after its request-first lock; `at` must be the `Date` the act writes. The recorder's lock is a nested `strapi.db.transaction`, so it must be called inside the act's open transaction (it refuses otherwise). `STAGE_TRANSITION_UID` is exported; `stageRows(harness, id)` is in the harness.
- **Reason tests**: both reason tests now subtract `phase21Reasons`/`PHASE_21_REASONS` everywhere the tail was Phase 20's; a later reason belongs after Phase 21's and needs the same treatment.
- **Contract delta**: each extending plan adds its keys to `PHASE21_CONTRACT_DELTA` and copies before-images by script into `phase21-contract-before.json`; the removal test's `PHASE21_BEFORE_IMAGES_NOT_THIS_PLANS` lists must grow with them. BX-13 is untouched (21-07 rewires it).
- `denyBadRequest(ctx, message, reason?)` in the request controller now writes a reason when given one.

## Known Stubs

None.

## Threat Flags

None beyond the plan's threat register: T-21-05 (no route, five probes plus the mounted-route check; only the recorder appends, inside the act's transaction; delete refused 409), T-21-06 (`enteredAt` is the act's instant; `enteredBy` from `ctx.state`; the before rule), T-21-07 (the PUT under `withRequestLock`, re-read inside it; the concurrent-submit test), T-21-A1 (129 and both digests unchanged; closed deltas and fixtures unchanged), T-21-SC (no package).

## Commits

| Commit | Kind | Subject |
|---|---|---|
| `6a4143f4` | RED | test(21-03): expect a submission to record entry to intake |
| `b1836d19` | GREEN (tracer) | feat(21-03): record a request's entry to intake when it is submitted |
| `a364e529` | RED | test(21-03): expect append-on-change against the latest row or the stage before the act |
| `b3c360c5` | GREEN | feat(21-03): record a return to draft at its own instant |
| `d1b995d2` | RED | test(21-03): expect stage history to refuse deletion and every list refusal to name its reason |
| `b4c601f8` | GREEN (contract) | feat(21-03): publish Phase 21's three closed reasons and open its contract delta |
| `c37b79b8` | GREEN | feat(21-03): refuse deleting a request with stage history, name every list refusal, and open Phase 21's contract delta |
| (this file) | docs | docs(21-03): complete the stage history, recorder and list reason plan |

## TDD Gate Compliance

Each task has a `test(21-03)` RED commit that failed for its stated reason, followed by its `feat(21-03)` GREEN commit(s) whose pre-commit run and verify passed. Task 1's GREEN also widened one RED assertion (deviation 1). No refactor commit was needed.

## Self-Check: PASSED

Every created file exists; the seven task commits exist; `apps/backend/src/api/csrm-stage-transition/` holds only `content-types`; the tree was clean after each commit.
