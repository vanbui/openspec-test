---
phase: 17-mitigation-response-and-residual-reassessment
plan: 07
subsystem: participant-read
tags: [participant-read, record-read-check, sql-twin, oracle, contract, authorization-matrix, being-prepared, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-01's approved records (phase-17-participant-read.md) and PHASE_17_BASE; 17-02's identities.riskOwner; 17-03's participationOf, participationFactsFrom, deriveAssessmentStage, the gate pair and the round types, PHASE17_CONTRACT_DELTA and phase17-contract-before.json; 17-05's nomination; 17-06's G-11 guard"
  - phase: 19-csv-export-and-import-hardening
    provides: "19-10's one record-read check (released-assessment-read.ts) and its ownership scan (released-read-ownership-scan.unit.test.ts)"
  - phase: 19.1-notifications
    provides: "19.1-03's SQL twin whereReleasedAssessmentReadable, its readability oracle and parity test"
provides:
  - "released-assessment-read.ts: AssessmentViewer kind participant; PARTICIPATION_POPULATE; withParticipationFacts; findReadableAssessment ({ document, participation, stage }); isReleasedAssessment; whereAssessmentReleased; whereAssessmentReadable; findReadableReleasedAssessment and whereReleasedAssessmentReadable recomposed from both halves"
  - "assessment-participation.ts: participantsOf (the one participant enumeration); the SQL twin whereViewerMayReadAssessment and whereViewerParticipates over PARTICIPATION_SQL_NAMES (no Strapi handle)"
  - "assessment-scope.ts: projectParticipantAssessmentDetail, PARTICIPANT_DETAIL_POPULATE, projectParticipantRisk, isRiskBeingPrepared"
  - "the detail, risks and control-implementation routes serve participants from the gate on through findReadableAssessment; everyone else gets the missing record's 404"
  - "contract: AssessmentStage, ParticipantPart, ParticipantRequestSummary, ParticipantRoundSummary, ParticipantAssessmentDetail, ParticipantRiskListItem; AssessmentDetailGetResponse's participant branch; AssessmentRiskListResponse's two item branches; RequestorReleasedAssessmentDetail removed"
  - "web: participantAssessmentDetailSchema, participantRiskListResponseSchema, getParticipantAssessment, listReleasedAssessmentRisks on the participant list, the Risk assessment title, header actions only once released, the being-prepared card, the loader's stage check and risk narrowing"
  - "matrix: the seventh caller riskOwner on every row, seedParticipantFixtures / fixtures.participant, the participant variants on the detail, risks and control-implementation rows"
affects: [17-08, 17-09, 17-10, 17-11, 17-13, 17-15, 17-17, 17-18, 17-19, 17.1]

actuals:
  tokens: 45600  # chars/4 over the realised diff a17834e0..0c4f23cc (182,504 bytes of changed lines, 37 files)
  tasks: 3
  commits: 7  # three RED, three GREEN, one deviation fix; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "One record read with the participation facts merged into the caller's populate (withParticipationFacts), then the pure rule in memory; facts not loaded fail closed"
    - "The SQL twin takes a knex builder, server-constant column names and a numeric viewer row id, and is held equal to the pure rule by an oracle over 17-03's ten cases, with every link-table name checked against Strapi's metadata"
    - "A masked participant item carries every key of its closed shape, null, so one closed parser reads both"

key-files:
  created:
    - apps/backend/tests/participant-read.integration.test.ts
    - apps/backend/tests/assessment-participation.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-assessment/services/released-assessment-read.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-participation.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-scope.ts
    - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
    - apps/backend/src/csrm/exports/export-views.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/csrm/src/features/assessments/assessment-server-schema.ts
    - apps/csrm/src/features/assessments/assessment-service.ts
    - apps/csrm/src/features/assessments/released-assessment.tsx
    - apps/csrm/src/features/assessments/released-assessment-report.ts
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/helpers/strapi-http-harness.ts
    - apps/backend/tests/helpers/matrix-provenance.ts

key-decisions:
  - "findReadableReleasedAssessment filters the released half only and decides the participant half in memory over the loaded facts (the participant rule spans current Risk ownership, which the Document Service filter form would restate)"
  - "The participant detail serves approvalDate, approvedBy, releasedAt and releasedByName only once released, so a partial legacy release fact never shows early"
  - "The participant variants on the three read rows are issued by the matrix itself (exercisesAllowed), since the reads have no side effect; participant-read.integration.test.ts is cited as seeAlso, because the provenance rule refuses provenBy on an issued probe"
  - "PARTICIPATION_POPULATE reads the Risks in risk-number order, so ownRiskIds and participantsOf follow the assessment's order"
  - "The risk owner's four birthright successes the matrix does not issue (request create, the three My exports) cite one new mounted proof in participant-read.integration.test.ts"
---

# Phase 17 Plan 07: The Participant Read Summary

From the gate on, a Requestor or a nominated risk owner reads the whole assessment through the three existing routes, as one closed participant projection. A Risk the Security Analyst is still preparing is masked. Everyone else gets the missing record's 404. Phase 19's one record-read check is now split in place into "readable now" and "released". Its SQL twin is held equal to the pure rule by an oracle. The matrix proves every route for a seventh caller, `riskOwner`.

## Performance

- **Duration:** 112 min (2026-11-06T12:33:40Z to 2026-11-06T14:25:41Z)
- **Tasks:** 3, each RED then GREEN, plus one deviation fix
- **Files:** 37 (2 created, 35 modified)

## Accomplishments

- **The check, split (D-29, D-30).** `released-assessment-read.ts` now holds:
  - `AssessmentViewer` with kind `participant`;
  - `PARTICIPATION_POPULATE` and `withParticipationFacts`;
  - `findReadableAssessment`, which makes one read and returns `{ document, participation, stage }`, with the stage taken from the open `response` round;
  - `isReleasedAssessment`, `whereAssessmentReleased` and `whereAssessmentReadable`;
  - `findReadableReleasedAssessment` and `whereReleasedAssessmentReadable`, rebuilt from the two halves.

  Every caller of the renamed viewer kind changed in the same commit: the controller, `assessment-scope.ts`, `export-views.ts` and the 19.1 readability tests (W7).
- **The SQL twin and the participant list.** `assessment-participation.ts` gains:
  - `participantsOf`, the one list of an assessment's participants;
  - `whereViewerMayReadAssessment` and `whereViewerParticipates`. They use `EXISTS` subqueries over `PARTICIPATION_SQL_NAMES`, take a knex builder and a numeric viewer row id, and never touch a Strapi handle (C-I2).
- **Routes (D-22 to D-27).**
  - The detail serves `projectParticipantAssessmentDetail`.
  - The risks route lists active Risks only, through `projectParticipantRisk`. `isRiskBeingPrepared` masks a Risk that holds an unconfirmed AI value or an open proposal item, or whose provenance cannot be read.
  - The control-implementation route answers 404 for a withdrawn Risk or an unreadable assessment, and an empty list for a masked Risk.
  - Analyst branches are unchanged.
- **Contract (W9, X1).**
  - Six new components. `AssessmentDetailGetResponse` now offers `AnalystAssessmentDetail` or `ParticipantAssessmentDetail` (mapping `participant`).
  - `AssessmentRiskListResponse.data.items` is a `oneOf` of the unchanged `AssessmentRiskListItem` and `ParticipantRiskListItem`.
  - `RequestorReleasedAssessmentDetail` is removed.
  - The digest delta and three before-images are in place. Both digests and the bearer count 129 are unchanged.
- **Web.**
  - Closed participant parsers and `getParticipantAssessment`, with every caller switched (W8).
  - `listReleasedAssessmentRisks` parses the participant list; `listAssessmentRisks` keeps the analyst parser.
  - The page is titled `Risk assessment`. Print and Export show only once released. The release date and releaser show only when present. A being-prepared card shows the number and the preparing line.
  - The loader serves `stage === "released"` only and narrows participant items to the report's `AssessmentRiskListItem`.
  - The page heading changed in five specs (W11).
- **Matrix (D-66, D-75).**
  - `riskOwner` is on every row.
  - `seedParticipantFixtures()` provides `fixtures.participant`.
  - The detail, risks and control-implementation rows gain the participant variants, and the controls row a withdrawn-Risk variant.
  - The released export row keeps only its legacy probe (W10).

## Task Commits

| Task | RED | GREEN |
| --- | --- | --- |
| 1: participant detail, split check, contract, web | `f0474ff7` test(17-07): expect participants to read the assessment from the gate and nobody else | `c64479c5` feat(17-07): participants read the assessment through the one record-read check |
| 2: risks, controls, SQL twin, participantsOf | `94327403` test(17-07): expect one predicate for risks, controls and the SQL twin | `31464812` feat(17-07): one participant predicate for risks, controls and lists |
| 3: the seventh matrix caller | `2e444780` test(17-07): expect a seventh matrix caller on every row | `18429784` test(17-07): prove every route for a risk owner who is not the Requestor |
| Deviation fix | | `0c4f23cc` fix(17-07): load the participation facts in the My export hydrate's unit fixture (deviation, Rule 1) |

## Verification

Every `<automated>` verify was written byte for byte to a file in the scratchpad and run under bash with `source node24.sh`.

**Task 1** (`17-07-T1-verify.sh`, log `17-07-T1.log`): exit 0, run on the committed tree after GREEN `c64479c5`.
- `api:check`: no drift.
- Web assessments and parity tests: 20 files, 875/875.
- `typecheck`, the style check (0 violations) and Strapi `tsc` all passed.
- The seven Strapi files: 150/150.
- Both digests and the 129 are present, and no spec asserts the old heading.

RED was `17-07-T1-red.log`: tsc refused the missing exports, and 15 web cases failed. The acceptance checks (`17-07-T1-accept.sh`) all pass, the W9 deep-equal included.

**Task 2** (`17-07-T2-verify.sh`, log `17-07-T2.log`): exit 0, 30/30 in 46 s.
- An earlier run was void: my uncommitted Task 3 RED edits were in the tree, and a test build type-checked them. I set the edits aside and re-ran on the committed tree.
- RED (`17-07-T2-red.log`): tsc refused the new exports.
- Extra checks before GREEN: exports, assessment-workflow and response-schema, 98 tests. They found the Phase 10 pin (deviation 3); after the fix, assessment-workflow passed 45/45.

**Task 3** (`17-07-T3-verify.sh`, log `17-07-T3.log`): exit 0.
- Matrix and provenance: 207/207.
- **Full Strapi suite: 3,761 passed, 0 failed, 36 skipped of 3,797, in 1,972 s.** That is 14 more passed than 17-06's 3,747.
- The first run (`17-07-T3-attempt1.log`) had 3,760 passed and 1 failed: the BE1-06 unit fixture, fixed in `0c4f23cc` (deviation 4).
- RED (`17-07-T3-red.log`): tsc refused 43 places plus `callerOf`.

**Also run:**
- The full web suite: 257 files, 6,842/6,842, in 32 s.
- The Task 2 and Task 3 acceptance checks (`17-07-T23-accept.sh`): all pass.

**Not run:** Playwright, as the plan specifies. Route bytes were not measured; this plan names no budget measurement (see Deferred).

## What the Plan Asked the Summary to Record

**Matrix rows given a `riskOwner` outcome by hand.** The mechanical pass covered 25 expectations, each set to the `other` caller's outcome:
- 6 helpers: `everyIdentity`, `everyPerson`, `humanAnalystOnly`, `analystAndAgent`, `unmountedRoute`, `pluginRoute`;
- 4 shared constants: `OWNER_READ_OTHER_DENIED_403`, `OWNER_REQUEST_AGENT_DENIED_403`, `REQUEST_NOTES_READERS` and the users-permissions `refused` set;
- 15 literal rows.

On top of that, two new expectations were written by hand: `PARTICIPANT_READERS` and the withdrawn-Risk variant. `outsider()` now counts `riskOwner`. The full matrix agreed with "the other caller's outcome" on every row without exception.

**Link-table constants and their metadata names.** Each constant is checked by the oracle's last case, "every link-table and column name the twin writes is the name Strapi's metadata resolves", which passed.

| Constant | Relation | Value |
| --- | --- | --- |
| `assessmentRequestLink` | `CsrmAssessment.assessmentRequest` | `csrm_assessments_assessment_request_lnk` (`csrm_assessment_id` → `csrm_assessment_request_id`) |
| `requestorLink` | `CsrmAssessmentRequest.requestor` | `csrm_assessment_requests_requestor_lnk` (`csrm_assessment_request_id` → `idambox_user_id`) |
| `riskAssessmentLink` | `CsrmRisk.assessment` | `csrm_risks_assessment_lnk` (`csrm_risk_id` → `csrm_assessment_id`) |
| `riskOwnerLink` | `CsrmRisk.riskOwner` | `csrm_risks_risk_owner_lnk` (`csrm_risk_id` → `idambox_user_id`) |

The test also checks the tables `csrm_assessments`, `csrm_assessment_requests` and `csrm_risks`, and the columns `shared_with_participants_at` and `withdrawn_at`.

**Requestor-ownership lines the widened scan finds (RB-B2).**
- `released-assessment-read.ts:222`: the filter form, `readableAssessmentFilters`' `{ assessmentRequest: { requestor: { documentId: { $eq: viewer.documentId } } } }`.
- `assessment-participation.ts:80`: the in-memory form, `participationOf`'s `facts.requestorId === viewerId`.
- `assessment-participation.ts:194`: the SQL form, the `requestorLink` constant.

No other file under `src/api/csrm-assessment` or `src/csrm/exports` matches. The old in-memory compare and the hand-written requestor link in `released-assessment-read.ts` are gone.

**Keys added to `PHASE17_CONTRACT_DELTA.schemas`:**
- `AssessmentStage`
- `ParticipantPart`
- `ParticipantRequestSummary`
- `ParticipantRoundSummary`
- `ParticipantAssessmentDetail`
- `ParticipantRiskListItem`

**Before-images in `phase17-contract-before.json`.** Each is copied from `PHASE_17_BASE`'s specification by `17-07-before.cjs`:
- `/components/schemas/AssessmentDetailGetResponse`, after `AssessmentDetailResponse`;
- `/components/schemas/AssessmentRiskListResponse`, after `AssessmentRiskListItem`;
- `/components/schemas/RequestorReleasedAssessmentDetail`, after `AnalystAssessmentDetail`.

The test's closed list of before-images was extended with the same three (see Deviations).

**The six spec lines whose page heading changed (W11), with the plan that first runs each.**

| Line | Change | First run in |
| --- | --- | --- |
| `accessibility.spec.ts:390` | `heading: 'Risk assessment'` | 17-10 Task 4 |
| `accessibility.spec.ts:786` | `heading: 'Risk assessment'` | 17-10 Task 4 |
| `assessment-navigation-lifecycle.spec.ts:136` | `{ name: 'Risk assessment', exact: true }` | 17-19's full run |
| `assessment-release-workflow.spec.ts:386` | `{ name: 'Risk assessment', exact: true }` | 17-15 |
| `exports-and-imports.spec.ts:279` | `{ level: 1, name: 'Risk assessment', exact: true }` | 17-19's full run |
| `production-hardening.spec.ts:515` | `heading: 'Risk assessment'` | 17-18 |

The document title `Released Risk Assessment | IdamBox CSRM` and the article name `Released risk assessment {number}` are unchanged, as W11 says, so `page.tsx` needed no edit.

## Identifiers and Lines That Differed From the Plan

| What | Plan | Now |
| --- | --- | --- |
| Controller `listAssessmentRisks` | `:482` | `:500` |
| Controller control implementations | `:503` | `:515` (the withdrawn 404 at `:531`) |
| Controller export | `:527-539` | `:550-600` |
| `assessment-scope.ts` My list | `:182` | `:183` |
| `assessment-scope.ts` analyst `released` flag | `:525` | `:526` |
| `assessment-workflow.integration.test.ts` pin | `:1988` | `:1990` |
| Matrix detail row | `:1530` | `:1546` |
| Matrix export row | `:1546` | `:1562` |
| Matrix risks row | `:1578` | `:1594` |
| Matrix controls row | `:1734` | `:1750` |

- **`released-assessment-read.ts`:** every cited line matched before the split.
- **The ten cases:** 17-03 writes them as unit cases in `assessment-participation.unit.test.ts`, which the oracle mirrors as nine fixtures × four viewers.
- **`page.tsx`:** listed in the plan's files, but unchanged (W11).
- **Changed but not listed:** `response-schema.integration.test.ts` and `assessment-export-views.unit.test.ts` (Deviations 1 and 4).

## Deviations from Plan

1. **[Rule 1] A 17-03 pin the sweep missed.** `response-schema.integration.test.ts` asserted that Jane's legacy read has `actor` `requestor` and keys within `RequestorReleasedAssessmentDetail`. It now expects `participant` and `ParticipantAssessmentDetail`. Fixed in `c64479c5`.
2. **[Rule 1] The digest test's closed list of before-images.** The test "Phase 17's delta removal strips exactly its own keys …" pins each plan's before-image entries. I added 17-07's three, as 17-04 and 17-05 did (`c64479c5`).
3. **[Rule 1] A Phase 10 pin contrary to D-25.** The test "mounted released risk list carries each Risk's treatment and ownership …" asserted that the Requestor never reads the issue statement, cause or rationales. D-25's Orchestrator Confirmation now gives participants exactly those. The Requestor's expected rows gain the five facts and `beingPrepared: false`. Escalation, comments and classification are still refused, and the analyst case is unchanged (`31464812`).
4. **[Rule 1] The BE1-06 export-view unit fixture** (`assessment-export-views.unit.test.ts`). Its fake store returned assessments without their Risks, so the participant rule (correctly) failed closed. The fixture now models what `PARTICIPATION_POPULATE` loads, and the test asserts the hydrate loads it (`0c4f23cc`).
5. **[Rule 3] The risk owner's birthright proofs.** The provenance test requires a mounted citation for each success the matrix does not issue. Four rows now need one for `riskOwner`: the request create and the three My exports. I added one mounted test to `participant-read.integration.test.ts`, "the risk owner holds the Requestor birthright …", which the four rows cite. The create row's persistence snapshot also counts the risk owner's requests (`18429784`).
6. **Commit split for Task 1.** The RED commit holds the parser and page cases in `assessment-service.test.ts` and `released-assessment.test.tsx`, which are themselves the plan's pins for those files. The other pins (report, route, parity, workflow) went into GREEN.
7. **Tooling, no product effect.**
   - My Task 3 RED edits, uncommitted, were in the tree during a Task 2 verify; I discarded that run and re-ran clean.
   - Setting them aside, zsh did not word-split `$FILES`, so the saved patch was empty. I re-applied the edits from a script file (`17-07-T3-red-edit.cjs`).
   - No Strapi boot rewrote `apps/backend/types/generated/*.d.ts`: the tree was clean after every suite.
8. **The human-only count stays 42.** This plan adds no operation, so the plan's "update the human-only literal count" had nothing to change.

## Executor Decisions Pending the Pilot's Confirmation

1. **The released read filters the released half only.** `findReadableReleasedAssessment` filters `RELEASED_ASSESSMENT_FILTERS` and decides the participant half in memory over the loaded facts. A Document Service filter form of "current owner of an active Risk, or legacy Requestor" would restate the rule outside the participation module.
2. **Release facts show only once released.** The participant detail serves `approvalDate`, `approvedBy`, `releasedAt` and `releasedByName` only when `stage` is `released`, so a partial legacy fact never reaches a participant early.
3. **The participant variants are issued.** The matrix issues them itself (`exercisesAllowed`, so owner, risk owner and both analysts are proven by the matrix's own mounted requests). Participant-read is cited in `seeAlso`. The provenance rule refuses `provenBy` on an issued probe, so "a mounted proof cited from participant-read" is met as `seeAlso` plus the issued requests.
4. **What `PARTICIPATION_POPULATE` loads.** It reads Risks in `riskNumber:asc` order (`participantsOf` orders other owners by their first Risk's number), and it does not load `sharedWithParticipantsBy` (audit only; the gate is the time).
5. **What the mask covers.** It reads Phase 12's per-field `proposed` state and the open change items of Phase 15's fold (`openRiskProposalSummary().openByRisk`). A provenance that cannot be read masks (fails closed). Proposed control suggestions do not mask, because a participant never sees suggestions.
6. **Assessment-level AI fields are not masked.** If the summary, overall rating or rationales are still `proposed` when the gate opens, a participant reads them. D-26 names Risks only, so I followed it; the pilot may want 17-09's release-for-response readiness to require them confirmed.
7. **The released export follows the widened check.** A gated assessment's owner who is not the Requestor can now export it once released. Before release they still get 404; 17-08 makes that 409 and adds the participant variant (W10).
8. **The request link in the view.** It still links to the request page for every non-analyst. A risk owner who is not the Requestor would get 403 there. This is unreachable until 17-09 opens gates in production, and 17-17's stage-aware page renders `Request` as plain text for them (17-UI-SPEC §6.1 item 4).
9. **The participant stage uses the shared four-value `AssessmentStage`.** `not-shared` is never served to a participant, but the shared component keeps one vocabulary.
10. **Where the new components sit.** The detail components take the retired schema's place after `AnalystAssessmentDetail`, and `ParticipantRiskListItem` follows `AssessmentRiskListItem`, so the before-images re-insert in the base order.

## The Open Assignment-Offer Gap

Untouched. No 17-07 change reaches `allowedAssignmentActions`, `pickUpState`, `projectAnalystReviewRequest`'s `pickUp`, the view's `actions` in `request-assignment.ts` or `request-summary-facts.ts`'s `pickUp`.

## Deferred (for the pilot, to 17-10 or a later plan)

- **Route bytes.** `assessment-schema.ts` gains the participant detail and risk-list parsers and loses the Requestor parser. The client modules of `/app/risks/{documentId}` and `/app/requests/{documentId}` load it, so 17-10's Playwright measures the net change against ruling 9's 295,000.
- **Files to pass to lms.** No change to `globals.css` or `served-operations.json`.
- **Rounds.** `responseRound` is `null` until 17-09.

## TDD Gate Compliance

| Task | RED (`test(17-07)`) | GREEN (`feat(17-07)`) |
| --- | --- | --- |
| 1 | `f0474ff7` | `c64479c5` |
| 2 | `94327403` | `31464812` |
| 3 | `2e444780` | `18429784`* |

\* Task 3 changes tests only, so its GREEN takes the plan's own `test(17-07)` subject. Each RED failed (tsc refusals plus the failing web cases) before its GREEN.

## Known Stubs

`responseRound: null` on the participant detail is an intentional placeholder. It is published as nullable, and plan 17-09 fills it. Nothing else is a stub.

## Threat Flags

None. No new endpoint, auth path or schema change at a trust boundary. The plan's threat model covers T-17-16 to T-17-19:
- T-17-16 (IDOR): the predicate, the 404s with persistence unchanged, and the seventh matrix caller;
- T-17-17 (unconfirmed AI): the mask, proven mounted and by unit test;
- T-17-18 (over-sharing): the closed allowlist, the absent-key checks and the closed parsers;
- T-17-19 (twin divergence): the oracle and the re-run 19.1 readability tests.

## Self-Check: PASSED

- Created files found: `apps/backend/tests/participant-read.integration.test.ts`, `apps/backend/tests/assessment-participation.integration.test.ts`.
- Commits found: `f0474ff7`, `c64479c5`, `94327403`, `31464812`, `2e444780`, `18429784`, `0c4f23cc`.
