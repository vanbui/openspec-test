---
phase: 17-mitigation-response-and-residual-reassessment
plan: 01
subsystem: contract-records
tags: [contract-gap, G-6, design-direction, glossary, response-rounds, participant-read, people-search, shared-backend]

requires:
  - phase: 19.1-in-app-notification-centre
    provides: "X-33 to X-35 in the direction; the approved notifications record (kinds, parts, facts envelope, readability, destinations, PHASE19_1_CONTRACT_DELTA); isEligiblePerson reused unchanged"
  - phase: 19-csv-export-and-import-hardening
    provides: "the one released-assessment record-read check (findReadableReleasedAssessment); SERVICE_IDENTITY_REFUSED_OPERATIONS and serviceIdentityDenialMessage; the security event log"
  - phase: 16-risk-curation-and-targeted-ai-re-runs
    provides: "the risk history and its source vocabulary; the editable guard; the risk proposal job family and run-scoped units"
  - phase: 13-request-pick-up-and-notes
    provides: "the assignment record (isEligibleAssignee, assertAssignedAnalyst, withRequestLock) and the notes record (the AI-input mark)"
  - phase: 12-ai-assisted-assessment-drafting
    provides: "the AI run record, AI_RUN_OPERATIONS, the decision operation"
provides:
  - "X-36 Round panel, X-37 Response form, X-38 Response items, X-39 Participation, X-40 Person picker and X-41 Not used step in docs/design/csrm-design-direction.md"
  - "the Response round and Participant glossary entries in CONTEXT.md"
  - "the approved record docs/contract-gaps/phase-17-response-rounds.md (CsrmAssessmentRound, CsrmRoundResponse with its draft attribute, CsrmResponseItem, the never-cleared gate pair, the derived stage, step, holder and queue, rounds, responses, decisions, readiness, the guard, the residual reassessment, every operation, Function, reason and bound, Affected Workstreams for csrm, iam, lms and demo)"
  - "the approved record docs/contract-gaps/phase-17-participant-read.md (participants, the gate and legacy rule, refusals, the projection and the beingPrepared mask, routes, My risk assessments, exports and print, separation of duties, the hardened people search and people.search, Affected Workstreams for csrm, iam, lms and demo)"
  - "the approved Phase 17 amendments (2026-11-06) to the Phase 04, 12, 13 (assignment), 13 (notes), 16, 19 and 19.1 records"
  - "PHASE_17_BASE=8a284be969f8505790bb71857417561aab00dfcd for every later base-relative check and the 17-19 gate"
affects: [17-02, 17-03, 17-04, 17-05, 17-06, 17-07, 17-08, 17-09, 17-10, 17-11, 17-12, 17-13, 17-14, 17-15, 17-16, 17-17, 17-18, 17-19, phase-17.1, phase-17.2, phase-18, phase-20]

actuals:
  tokens: 41000  # chars/4 over the realised diff since PHASE_17_BASE (165,423 bytes of git diff over docs/ and CONTEXT.md)
  tasks: 3
  commits: 3  # the executor's cb42e433, 188938e1 and e4cd09bb; the pilot's 8a055920 and the worker's bae09ce5 and 0053e3e1 are not counted; this summary and the STATE commit follow

plan_head_before: bae09ce59418396271ea296e05672fb86db0d0d8
plan_head_after: 8a055920d9072db0986001a8c149732e68e7d7e0

tech-stack:
  added: []
  patterns:
    - "A derived stage (not-shared, released-for-response, with-security-analyst, released) read from a never-cleared gate pair, the open round and the release facts; no stored status value"
    - "Response drafts as one JSON attribute; items materialised only at submission, so a submitted response is immutable by construction"
    - "One participant predicate module with SQL forms proven equal to it by an oracle; Phase 19's record-read check split in place into readable now and released"
    - "Phase 17's non-export members of SERVICE_IDENTITY_REFUSED_OPERATIONS refuse in their own sentences, ahead of the export fallback"

key-files:
  created:
    - docs/contract-gaps/phase-17-response-rounds.md
    - docs/contract-gaps/phase-17-participant-read.md
  modified:
    - docs/design/csrm-design-direction.md
    - CONTEXT.md
    - docs/contract-gaps/phase-04-composite-release-fact.md
    - docs/contract-gaps/phase-16-risk-withdrawal-and-history.md
    - docs/contract-gaps/phase-12-ai-run-record-and-provenance.md
    - docs/contract-gaps/phase-13-request-assignment.md
    - docs/contract-gaps/phase-13-request-notes.md
    - docs/contract-gaps/phase-19-exports-and-export-log.md
    - docs/contract-gaps/phase-19.1-notifications.md

key-decisions:
  - "Both Phase 17 records and the seven Phase 17 amendments approved by the pilot on 2026-11-06 (G-6, 8a055920), after one revision (e4cd09bb: demo named in both records' Affected Workstreams, the showcase and demo's rendered realm carried to the operator)"
  - "D-01's draft shape confirmed by the pilot: the draft JSON attribute on CsrmRoundResponse, items created only at submission"
  - "The executor's 13 decisions confirmed by the pilot as stated (record titles, direction spacing, the two plan-drift corrections, the 19.1, 16, 13, 04 and 12 amendment details, RESPONSES_UNDECIDED reserved for 17.1, the code anchors)"
  - "PHASE_17_BASE=8a284be969f8505790bb71857417561aab00dfcd, copied from 17-PLAN-CHECK.md"

patterns-established:
  - "Each Phase 17 record carries Affected Workstreams naming csrm, iam, lms and demo, with grep A and grep B over each workstream directory and the direct-callers grep over apps/, each with its count and exit status, and every shared-file change's backward-compatibility position"

requirements-completed: []

coverage:
  - id: D1
    description: "X-36 to X-41 recorded verbatim from 17-UI-SPEC at the planned places in the design direction, before any implementing task (D-71)"
    requirement: ASSESS-11
    verification:
      - kind: other
        ref: "Task 1 <automated> verify, exit 0 (six direction labels); git diff PHASE_17_BASE..HEAD -- docs/design/csrm-design-direction.md removes no line"
        status: pass
    human_judgment: false
  - id: D2
    description: "The Response round and Participant glossary entries in the three-line form at the planned places (D-73)"
    requirement: ASSESS-22
    verification:
      - kind: other
        ref: "Task 1 <automated> verify (^**Response round**: and ^**Participant**: in CONTEXT.md); git diff PHASE_17_BASE..HEAD -- CONTEXT.md removes no line"
        status: pass
    human_judgment: false
  - id: D3
    description: "The two Phase 17 records and seven dated amendments, each with Affected Workstreams, approved by the pilot (G-6)"
    requirement: ASSESS-12
    verification:
      - kind: other
        ref: "Task 1 <automated> verify, exit 0 before approval; Task 3 <automated> verify (nine pilot-written approval lines, no awaiting line), exit 0"
        status: pass
    human_judgment: false
  - id: D4
    description: "No application source, reference file or content type changed since PHASE_17_BASE"
    requirement: ASSESS-13
    verification:
      - kind: other
        ref: "SURFACE=$(git diff --name-only BASE..HEAD -- docs/references 'apps/backend/src/api/*/content-types/*' apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json) empty at bae09ce5, 188938e1, e4cd09bb and 8a055920; git diff --name-only BASE..HEAD -- apps docs/references packages docker empty"
        status: pass
    human_judgment: false

duration: 55min
completed: 2026-11-06
status: complete
---

# Phase 17 Plan 01: Response-Stage Contract Records and Direction Entries Summary

**The approved Phase 17 contract: three new types (`CsrmAssessmentRound`, `CsrmRoundResponse` with its private `draft`, `CsrmResponseItem`) and a never-cleared gate pair on `CsrmAssessment`; a derived response stage, lifecycle step, holder and queue; rounds, responses, decisions, readiness and the guard; the residual reassessment on Phase 12 and 16's machinery; the participant read through one predicate with a closed projection; separation of duties both ways; and a hardened, logged people search. These are recorded in two records and seven dated amendments, each with its Affected Workstreams for csrm, iam, lms and demo. The direction gains X-36 to X-41, and the glossary gains Response round and Participant.**

PHASE_17_BASE=8a284be969f8505790bb71857417561aab00dfcd

## Performance

- **Duration:** about 55 min (16:50 to 17:45 +11:00, 2026-11-06).
  - Task 1, by the executor, ran from 16:50 to 17:10.
  - The pause state is `0053e3e1`.
  - The pilot's revision was committed by the executor at 17:24 (`e4cd09bb`).
  - The pilot's approval is `8a055920`, at 17:30.
  - Task 3 and this summary followed.
- **Started:** 2026-11-06T05:50:00Z
- **Completed:** 2026-11-06T06:45:00Z
- **Tasks:** 3 (Task 1 executed; Task 2 the pilot's review, a revision, then approval; Task 3 the revise path once, then check-only)
- **Files modified:** 11 (2 created, 9 modified)

## Accomplishments

- **Direction (D-71).** Each entry is the 17-UI-SPEC wording verbatim, copied by script from its table. Only lines were added.
  - X-38 Response items (:379) and X-39 Participation (:381) sit in `### Status & risk badges`, after X-28.
  - X-40 Person picker (:408) and X-37 Response form (:409) sit in `### Forms`, after X-2.
  - X-41 Not used step (:434) sits in `### Lifecycle stepper`, after X-9.
  - X-36 Round panel (:448) sits in `### Dialogs`, after X-35.
- **Glossary (D-73).** `**Response round**:` is at `CONTEXT.md:17`, after the Released for response entry, and `**Participant**:` is at :25, after the Risk owner entry, each with the plan's definition.
- **Record 1, `docs/contract-gaps/phase-17-response-rounds.md`.** It holds its 16 planned sections, `## Gap` to `## Approval`:
  - the three types, their attributes, envelopes and link tables, and the gate pair;
  - the stage, step (`skipped` labelled `Not used`, `m` 9), holder (`participants`) and queue (`Awaiting the business`);
  - open and close under the request lock then the assessment serialisation;
  - autosave with `expectedSavedAt`, submission and carry-forward;
  - accept, reject, restore and lapse decisions;
  - release-for-response readiness and the guard in its fixed order;
  - the residual reassessment;
  - every operation, Function, reason and bound;
  - Affected Workstreams with positions (4) to (9), lms's notes and lms's two count pins (ruling 15).
- **Record 2, `docs/contract-gaps/phase-17-participant-read.md`.** It holds its 13 planned sections:
  - participants, the gate and the legacy rule;
  - 404 for everyone else and 403 `NOT_A_PARTICIPANT`;
  - the closed projection and the `beingPrepared` mask;
  - `ParticipantAssessmentDetail` replacing `RequestorReleasedAssessmentDetail`;
  - My risk assessments;
  - the record-read check split into readable now and released;
  - separation of duties;
  - the hardened people search and `people.search`;
  - Affected Workstreams with iam's positions (1) to (4) and (10) to (12), decision 14's disclosed iam test edit in (2), and decision 18's lms count edit in (10).
- **Seven amendments.** Each is dated 2026-11-06 and carries its own `### Affected Workstreams`:
  - **Phase 04:** participants read the assessment.
  - **Phase 16:** the sources `nomination` (with `batchId`) and `response` (with `proposalItem`), and the lapse on withdrawal.
  - **Phase 12:** `residual-reassessment` in `AI_RUN_OPERATIONS` and `RISK_PROPOSAL_OPERATIONS`, the fourteenth code `residual-above-inherent-dropped`, and `plannedControlsCounted`.
  - **Phase 13 assignment:** named owners are never assignees and take no assignment action; no unassignment after the gate.
  - **Phase 13 notes:** the AI-input mark is refused to a named owner.
  - **Phase 19:** the split check, the participant 409, five refused-set members with their own sentences, and `people.search`.
  - **Phase 19.1:** the two response kinds, the `risk-owner` part, `actor-round`, readability, destinations, the analyst-participant exception, the read order, and both specification changes inside `PHASE19_1_CONTRACT_DELTA`.

## The greps over the workstreams

Each was run from the repository root under bash, from files written with the Write tool, with the backslashes checked with `od -c`.

At `bae09ce5`, 2026-11-06 (both records quote them; they match the planning-time results at `a3695eb9`):

- **Grep A** iam: `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|eligible-person|isEligiblePerson|released-assessment-read|assessment-scope|strapi-http-harness|development-fixture-subjects|idambox-realm|seed-assessment-navigation-lifecycle|users\?search|/v1/users" .planning/workstreams/iam/` printed **42 files, exit 0**. By IAM phase: phase 01 4, phase 02 16, phase 03 15, phase 04 1, phase 05 5, and the milestone audit.
- **Grep A** lms (the same pattern): **51 files, exit 0**. By LMS phase: phase 01 20, phase 02 9, phase 03 18, and `PROJECT.md`, `REQUIREMENTS.md`, `ROADMAP.md` and `STATE.md`.
- **Grep B** iam: `grep -rlE "csrm-assessment-round|CsrmAssessmentRound|csrm-round-response|CsrmRoundResponse|csrm-response-item|CsrmResponseItem|sharedWithParticipants|response_rounds|my_response|risk_owners|ParticipantAssessmentDetail|assessment-participation|residual_reassessment|residual-reassessment|people\.search|findEligiblePeopleByName|PHASE17_CONTRACT_DELTA|phase-17-response-rounds|phase-17-participant-read" .planning/workstreams/iam/` printed **nothing, exit 1**.
- **Grep B** lms (the same pattern): **nothing, exit 1**.
- **Direct callers:** `git grep -lE "api/v1/users" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend/src/api/csrm-*'` printed **4 files, exit 0**:
  - the Strapi catalogue copy;
  - `apps/backend/tests/assessment-workflow.integration.test.ts`;
  - `apps/backend/tests/fixtures/authorization-matrix.ts`;
  - iam's `apps/backend/tests/iam-human-selectors.integration.test.ts`, the only caller another workstream owns.

At `0053e3e1`, 2026-11-06 (the pilot's revision; both records' `demo` bullets quote them):

- **Grep A** over `.planning/workstreams/demo/` printed **2 files, exit 0**: demo phase 02's `02-CONTEXT.md` and `02-REVIEW.md`, each matching only `idambox-realm`.
- **Grep B** over `.planning/workstreams/demo/` printed **nothing, exit 1**.

Supplementary greps, each quoted in its amendment (2026-11-06):

| Amendment | Pattern | iam | lms |
| --- | --- | --- | --- |
| Phase 16 | `"RiskHistoryEvent\|sourceKind\|csrm-risk-history\|risk-history-event\|risks/\{riskId\}/history"` | nothing, exit 1 | nothing, exit 1 |
| Phase 12 | `"AI_RUN_OPERATIONS\|RISK_PROPOSAL_OPERATIONS\|RISK_PROPOSAL_ADJUSTMENT_CODES\|plannedControlsCounted\|ai-run-record\|risk-proposal-envelope"` | nothing, exit 1 | nothing, exit 1 |
| Phase 13 assignment | `"isEligibleAssignee\|assignable_analysts\|ASSIGNMENT_REQUIRED\|services/request-assignment"` | 5 files, exit 0 | nothing, exit 1 |
| Phase 13 notes | `"changesAiInputs\|ai_input\|note-ai-input"` | 1 file, exit 0 | nothing, exit 1 |
| Phase 19.1 | `"NOTIFICATION_REVERSAL_READS\|NotificationKind\|notifications-domain\|PHASE19_1_CONTRACT_DELTA\|Notification\.destination\|recipientPart"` | nothing, exit 1 | nothing, exit 1 |
| Record 2, position (12) | `"eligible-person\|isEligiblePerson"` | 8 files, exit 0 | nothing, exit 1 |

## The surface check

`BASE` is read from `17-PLAN-CHECK.md`, and it is a commit. `SURFACE=$(git diff --name-only "$BASE"..HEAD -- docs/references 'apps/backend/src/api/*/content-types/*' apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json)` exited 0 and was **empty** at `bae09ce5`, `188938e1`, `e4cd09bb` and `8a055920`, so it held when the pilot approved. No file under `apps/`, `docs/references`, `packages/` or `docker/` changed since the base.

## The pilot's answer (Task 2), verbatim in substance

1. **First review: revise.** "(a) revise, then return to the checkpoint. The schema, operations, refusals, separation of duties, people search and the seven amendments are otherwise sound; I read both records and the Phase 04 amendment against G-11, G-12, G-17, AGENTS.md and the JDL."
   - The executor's 13 decisions were all confirmed as stated (1 to 13).
   - D-01's draft shape was confirmed: keep the `draft` attribute on round responses (immutability by construction, stable item ids).
   - The three changes, made in `e4cd09bb` and touching only the two records:
     1. Both records' Affected Workstreams name the four workstreams `.planning/PROJECT.md` lists, adding `demo` (added to that table in `85a7fed6`, which `PHASE_17_BASE` holds), with a `demo` bullet and its grep A (2 files, exit 0) and grep B (nothing, exit 1) over `.planning/workstreams/demo/`.
     2. In participant-read position (10), demo's D-05 renders its realm from `docker/keycloak/import/idambox-realm.json` plus `docker/showcase/personas.json`. So `riley.chen`, with its local-only password, enters demo's rendered realm, and D-05 replaces secrets and redirect URIs but not fixture users' passwords. The pilot carries this to the operator for demo.
     3. In the response-rounds record's `demo` bullet: demo's showcase scenarios (`apps/csrm/e2e/showcase/`, `apps/csrm/playwright.showcase.config.ts`) run outside CSRM's gate (`testIgnore`), and Phase 17's UI changes (17-10's `With others`, 17-15's release for response, 17-18's landing surfaces) can change what they walk. The pilot carries the affected showcase steps to the operator for demo at the phase's end.
2. **Then: "approved".** The pilot wrote the nine approval lines in `8a055920`.

## Approval lines (approval written by the pilot, dated 2026-11-06, commit `8a055920`)

`docs/contract-gaps/phase-17-response-rounds.md`:

Status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: the three new types and the gate pair against the JDL (no competing entity, CSRM naming, unidirectional relations, no core route, controller or service), with D-01's `draft` attribute confirmed; the operations, Functions (no new IdamBox Role, never the agent or provisioning roles), closed reasons and bounds against the specification's and the catalogue's conventions; residual reassessment only through Phase 12's decision operation, so AI output stays advisory; the write discipline and the one-way reversibility; and the Affected Workstreams for csrm, iam, lms and demo (revised in `e4cd09bb`), with the digest strategy (ruling 4) and lms's two count pins (ruling 15).

`docs/contract-gaps/phase-17-participant-read.md`:

Status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: the participants and the never-cleared gate (G-12); the missing-record refusal for everyone else, an unrelated Requestor included, at every stage (AGENTS.md); 403 `NOT_A_PARTICIPANT`, so no analyst responds for a participant; the closed projection and the `beingPrepared` mask, so first-line people never see unreviewed AI output; separation of duties both ways (G-11, D-18, D-20); the hardened, logged people search (G-17); no new IdamBox Role; and the Affected Workstreams for csrm, iam, lms and demo (revised in `e4cd09bb`), with rulings 2, 7, 14 and 18.

`docs/contract-gaps/phase-04-composite-release-fact.md`:

Phase 17 amendment status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: the composite release fact, its transitions and the released aggregate's immutability stand; a legacy assessment keeps v1's read and partial-release rules; participants read only from the gate; and no mutation grant is added.

`docs/contract-gaps/phase-12-ai-run-record-and-provenance.md`:

Phase 17 amendment status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: the residual-reassessment run operation, its fourteenth adjustment code and its run-scoped units stay inside Phase 12's decision operation, so AI output stays advisory and never releases or accepts.

`docs/contract-gaps/phase-13-request-assignment.md`:

Phase 17 amendment status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: a named risk owner is never an assignee (`ASSIGNEE_NOT_ELIGIBLE`) and acts as no analyst on that assessment (`ACTOR_IS_RISK_OWNER`), and the existing refusals keep their order.

`docs/contract-gaps/phase-13-request-notes.md`:

Phase 17 amendment status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: the AI-input mark is refused on note create and to a named owner, and notes stay with the Requestor and the analysts.

`docs/contract-gaps/phase-16-risk-withdrawal-and-history.md`:

Phase 17 amendment status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: the new history sources `nomination` and `response`, the writer's rule, and the lapse of undecided items in the withdrawal's transaction; the history stays analyst-only.

`docs/contract-gaps/phase-19-exports-and-export-log.md`:

Phase 17 amendment status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: participants export and print a released assessment; a participant who can read gets 409 `ASSESSMENT_NOT_RELEASED` before release and everyone else 404; and the event name is corrected to `people.search`.

`docs/contract-gaps/phase-19.1-notifications.md`:

Phase 17 amendment status: **approved by the pilot on 2026-11-06** (G-6). What the pilot checked: the two response kinds and the `risk-owner` part are readable only through the participant predicate, and the analyst-participant destination is the exception approved by ruling 10.

## Verification

- **Task 1 `<automated>` verify:** **exit 0**, run under bash after `node24.sh` (node v24.22.2, pnpm 11.24.0).
  - It was written with the Write tool and proven byte-identical to the plan's text (5,693 bytes).
  - It passed before and after `188938e1`, and again after `e4cd09bb`.
  - Since the pilot's approval it exits 1 by design, because it requires the awaiting lines that the approval replaced.
- **Task 3 `<automated>` verify:** **exit 0** at `8a055920`. It was written with the Write tool and proven byte-identical to the plan's text (1,711 bytes).
- **Acceptance:**
  - every planned section heading is present once, and every listed term is present;
  - the direction and glossary diff since the base removes no line;
  - the seven amended files show 0 deleted lines since the base, apart from the pilot's nine one-line replacements;
  - the revision commit touches only the two records.
- **Plan-level check:** the `PHASE_17_BASE` line in this summary equals the one in `17-PLAN-CHECK.md`.
- **Suites:** none ran (the plan runs no tests and no Playwright), and no route bytes were measured.

## Task Commits

1. **Task 1: direction entries and glossary entries.** `cb42e433` (docs)
2. **Task 1: the two records and the seven amendments.** `188938e1` (docs)
3. **Pause state at the checkpoint.** `0053e3e1` (docs, the worker's STATE.md handoff; `bae09ce5` recorded the phase start before Task 1)
4. **Task 3, revise path: the pilot's three changes.** `e4cd09bb` (docs)
5. **Task 2: the pilot's nine approval lines.** `8a055920` (docs, written and committed by the pilot)
6. **Task 3, approve path:** no commit (check-only)

**Plan metadata:** this summary's `docs(17-01)` commit, then the STATE and ROADMAP commit.

## Files Created/Modified

- `docs/design/csrm-design-direction.md`: X-36 to X-41
- `CONTEXT.md`: the Response round and Participant entries
- `docs/contract-gaps/phase-17-response-rounds.md`: the new record
- `docs/contract-gaps/phase-17-participant-read.md`: the new record
- `docs/contract-gaps/phase-04-composite-release-fact.md`, `phase-16-risk-withdrawal-and-history.md`, `phase-12-ai-run-record-and-provenance.md`, `phase-13-request-assignment.md`, `phase-13-request-notes.md`, `phase-19-exports-and-export-log.md` and `phase-19.1-notifications.md`: the Phase 17 amendments

## Decisions Made

The executor's 13 decisions were all **confirmed by the pilot as stated** on 2026-11-06:

1. **Titles.** The records are titled `# Phase 17: Response Rounds and Residual Reassessment` and `# Phase 17: The Participant Read`, and each amendment carries the plan's title.
2. **Direction bullet spacing** follows each section's neighbours: blank-separated in Dialogs and in Status & risk badges, tight in Forms and in Lifecycle stepper.
3. **Plan drift on the "csrm only" counts.** The plan expected iam and lms to have 0 `risk-history` references.
   - In fact iam has 24 files, but each names `risk-history-changes.unit.test.ts` only as a csrm test file excluded from one of its runs. The precise grep printed nothing.
   - Assignment: iam 5 files, all IAM phase 02's registered-service exclusion, which the amendment keeps.
   - Notes: iam 1 file.
   - lms names `routes/request-assignment.ts` and `notification-kinds.unit` only as route files and test results.

   Each amendment records its exact grep. Readers stay csrm only.
4. **Plan drift on `isEligiblePerson`.** The plan's "8 iam planning files reference it" is accurate only for `eligible-person|isEligiblePerson`. Just 1 file names `isEligiblePerson` itself, and position (12) records the precise result.
5. **The `risk-owner` part** is a stored `recipientPart` value, closed in the registry. The specification's `Notification` has no part property.
6. **`assessment-released` in the `risk-owner` part** opens `/app/assessments/{assessmentId}`, as in the requestor part.
7. **`actor-round`:** for `response-requested`, the actor is the analyst who opened the round.
8. **Phase 16 `response` source:** it covers the rows an accepted item writes and the rows its Undo writes.
9. **Refusal order in the Phase 13 amendments.** `ACTOR_IS_RISK_OWNER` (409) follows the existing `OWN_REQUEST`, `eligibleHumanAnalyst` and `NOTES_CLOSED` checks. Assignee eligibility gains a fifth condition.
10. **Phase 04 amendment:** a legacy assessment keeps v1's partial-release rules word for word.
11. **The Phase 12 amendment follows 17-14 exactly.**
    - `plannedControlsCounted` sits on `u-residual-rating-rationale` only, as `[{ controlImplementationId, label }]`.
    - The fourteenth code is recorded on the run facts, never on an item.
    - The residual branch admits only the two units, on at most 50 target risks.
    - Supersession keeps the cause `newer-rewrite`.
    - A run that completes while the assessment is not editable records its units lapsed.
12. **`RESPONSES_UNDECIDED`** is published now and reserved for Phase 17.1's submission readiness (17-09).
13. **Code anchors.** There was no drift:
    - `NOTIFICATION_REVERSAL_READS` begins at :168, with `change-assignee` at :174 to :179;
    - the adjustment codes' comment is at envelope :27, with the list at :28;
    - the assumption-delta test begins at `notification-kinds.unit.test.ts:449`.

**The pilot's own decisions recorded in the records:**
- D-01's `draft` attribute is confirmed.
- 17-PLAN-CHECK decisions 1 to 21 are ruled. Decision 14's iam test edit is in participant-read position (2), decision 15's lms count pins are in response-rounds Affected Workstreams, and decision 18's lms realm count is in participant-read position (10).
- The worker's demo finding, relayed by the pilot, adds demo to both records and carries the showcase and demo's rendered realm to the operator.

## Deviations from Plan

None from Rules 1 to 4.
- The two plan-drift corrections (decisions 3 and 4) are accuracy fixes inside this plan's own records.
- The pilot's demo revision went through Task 3's revise path as the plan provides.
- One helper of mine, an acceptance script that diffed against `HEAD`, read the empty diff after a commit as a failure. Against the base, every file shows 0 deletions, so there was no repository effect.

## Issues Encountered

None.

## User Setup Required

None.

## Next Phase Readiness

- **Plan 17-02** can run: it changes development fixtures and its reviewed Keycloak-path exception only.
- **Plan 17-03's first task** has its precondition: the nine pilot-written approval lines hold (Task 3 verify exit 0), and the surface since `PHASE_17_BASE` is empty.
- **The base line.** Plans 17-03 to 17-19 read `PHASE_17_BASE` from this summary with `grep -oE '^PHASE_17_BASE=[0-9a-f]+'`.
- **For the operator.** The pilot carries iam's owner test edit (decision 14), lms's count pins (decisions 15 and 18), iam's stale realm digest (decision 13), and demo's rendered realm and showcase steps.

## Self-Check: PASSED

- Files present: both new records and the nine modified files.
- Commits present: `cb42e433`, `188938e1`, `e4cd09bb`, `8a055920`, `0053e3e1` and `bae09ce5`.
- Task 3's verify exits 0, and the surface since `PHASE_17_BASE` is empty.

---
*Phase: 17-mitigation-response-and-residual-reassessment*
*Completed: 2026-11-06*
