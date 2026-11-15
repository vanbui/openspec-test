---
phase: 17-mitigation-response-and-residual-reassessment
plan: 11
subsystem: responses
tags: [responses, rounds, carry-forward, authorization, contract, catalogue, lms-conformance, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-09's openResponseRound, closeResponseRound, loadOpenResponseRound and projectResponseRound; 17-07's findReadableAssessment, participantsOf and the participant fixture; 17-05's assertEligiblePersonOwner and assertEligibleRiskOwner; 17-03's mayRespondOn, the reasons, ResponseIncompleteErrorResponse and PHASE17_CONTRACT_DELTA"
  - phase: 13-request-assignment
    provides: "withRequestLock, resolvePeople and the ASSIGNMENT_CHANGED compare-and-set pattern"
provides:
  - "response-drafts.ts (pure): the bound constants, parseResponseDraft (the closed draft v1 envelope), responseCompletenessIssues, responseDraftToItems (item v1), carryForwardDraft, emptyResponseDraft, utcCalendarDate, latestPlannedDueDate, responseDraftOwnerIds"
  - "round-responses.ts: getMyResponse, saveMyResponse, submitMyResponse, listResponseRounds, projectResponseRoundsView, projectMyResponse, permittedRiskIdsOf, ResponseIncompleteError"
  - "openResponseRound seeds each new response from the person's not-submitted draft of the previous round and records carriedFromRound"
  - "GET /v1/risk_assessments/{assessmentId}/response_rounds and GET, PUT, POST /v1/risk_assessments/{assessmentId}/my_response[/submit] on the shared bearer, with CSRM_RESPONSE_OPERATIONS.listResponseRounds, getMyResponse, saveMyResponse and submitMyResponse"
  - "RESPONSE_READ_OPERATIONS (four literals) spread into SERVICE_IDENTITY_REFUSED_OPERATIONS, refused in 'CSRM responses are refused to automation identities.'"
  - "function.response_rounds.read_api (role.security_analyst, role.requestor) and function.response_rounds.my_response_api (role.requestor), both sides, in both catalogue copies and note 15"
  - "the specification's four operations and twelve components; the inventory's four rows; four matrix rows"
affects: [17-12, 17-13, 17-15, 17-16, 17-18, 17-19]

actuals:
  tokens: 46000  # chars/4 over the realised diff 11e8745a..5cad041b (183,978 bytes of added lines, 18 files)
  tasks: 3
  commits: 6  # three RED, three GREEN; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "A closed, normalising envelope parser (trimmed text, empty optional text absent) that checks shape and bounds only, with completeness a separate pure step at submission"
    - "Compare-and-set of the stored savedAt inside the request lock then the assessment serialisation, before any write (the ASSIGNMENT_CHANGED pattern)"
    - "The caller resolved through the one record-read check and the participation module; the human-analyst refusal decided from a fixed analyst read, never the route's own operation"
    - "Mounted refusal sentences read through each route's own registered policy configuration (the people search's pattern)"

key-files:
  created:
    - apps/backend/src/api/csrm-assessment/services/response-drafts.ts
    - apps/backend/src/api/csrm-assessment/services/round-responses.ts
    - apps/backend/tests/response-drafts.unit.test.ts
    - apps/backend/tests/responses.integration.test.ts
  modified:
    - apps/backend/src/api/csrm-assessment/services/response-rounds.ts
    - apps/backend/src/api/csrm-assessment/routes/csrm-assessment.ts
    - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
    - apps/backend/src/api/csrm-assessment/operations.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/authorization-policy.unit.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts

key-decisions:
  - "The two Functions land in the catalogue with their routes (Tasks 1 and 2), not in Task 3: the mounted proofs need the grants the bootstrap seeds (17-09 deviation 1's precedent)"
  - "MyResponse: the caller's response in the open round, else the latest; round null when the caller has no response there; draft always a ResponseDraft; permittedRiskIds the rule's answer in the assessment's order"
  - "The rounds read answers { data: ResponseRoundsView }, { rounds: [{ round: ResponseRound, responses: SubmittedResponse[] }] }, newest round first, responses in submission order; ResponseItemView is flat with nulls by kind; ResponseItemDecisionView is { decision, reason, decidedBy, decidedAt } for 17-13 to complete"
  - "A submission re-checks the save's Risk and owner rules before completeness, so a carried or stale draft never submits a Risk or owner the caller may not name"
  - "Carry-forward reads the immediately preceding round's not-submitted drafts, resets Nothing to add, clears ineligible control owners, drops a proposed owner who is ineligible or now the assigned analyst, and sets carriedFromRound only when something carries"

requirements-completed: []

duration: 68min
completed: 2026-11-07
---

# Phase 17 Plan 11: Participants' responses, the rounds read and carry-forward Summary

**In an open round each participant now reads, saves and submits their own response, and everyone taking part reads the submitted ones.** A save keeps whatever shape-valid input it is given under a compare-and-set of `savedAt` and never creates an item. A submission checks completeness, creates the items once and freezes the response. Who may respond on which Risk is the participation module's rule. A human Security Analyst who takes no part is refused 403 `NOT_A_PARTICIPANT`, anyone else who takes no part 404, and the service identity 403 in the responses' own sentence. The next round starts each person from the draft they left unsubmitted. The four operations are published on the shared bearer, granted to participants only, inventoried and proven for seven callers.

## Performance

- **Duration:** about 68 minutes (2026-11-06T18:46Z to 19:54Z), of which the full Strapi suite took 33 minutes.
- **Tasks:** 3 of 3, each test-first (RED then GREEN).
- **Files:** 18 changed (4 created, 14 modified). Two files in the plan's list are unchanged, as the plan allows: `apps/backend/tests/response-rounds.integration.test.ts` (no 17-09 case pins a blank next-round response) and `apps/backend/tests/fixtures/phase17-contract-before.json` (no existing key is modified).

## Commits

| Task | Gate | Commit | Subject |
| --- | --- | --- | --- |
| 1 | RED | `6c5339ae` | test(17-11): expect a participant to save and submit their response |
| 1 | GREEN | `623ffc50` | feat(17-11): let participants respond per risk in a round |
| 2 | RED | `479eb75e` | test(17-11): expect response permissions, the rounds read and carry-forward |
| 2 | GREEN | `d215b175` | feat(17-11): show submitted responses and carry drafts forward |
| 3 | RED | `3ed6191a` | test(17-11): expect the response operations granted to participants only |
| 3 | GREEN | `5cad041b` | feat(17-11): publish and grant the response operations |

## Verification

Every `<automated>` verify was run byte for byte from a file in the session scratchpad under bash. Ports 1337 and 3000 were free before every Strapi run.

| Step | Result | Log |
| --- | --- | --- |
| Task 1 RED | 10 failing of 47, as intended (the missing module, the unmounted routes, the refusal set) | `17-11-T1-red.log` |
| Task 1 `<automated>` | exit 0; 60 tests, 60 pass, 0 fail, 0 skipped; 33.0 s | `17-11-T1.log` |
| Task 1 acceptance | exit 0 | `17-11-T1-accept.sh` |
| Task 2 RED | 4 failing of 7, as intended (see deviation 2) | `17-11-T2-red.log` |
| Task 2 `<automated>` | exit 0; 59 tests, 59 pass, 0 fail, 0 skipped; 34.6 s | `17-11-T2.log` |
| Task 2 acceptance | exit 0 | `17-11-T2-accept.sh` |
| Task 3 RED | 8 failing of 241, as intended (the four rows and the catalogue table unserved and unpublished) | `17-11-T3-red.log` |
| `served-operations:write`, then the drift check | write exit 0 (12 pass, 0 fail); drift exit 0 (13 pass, 0 fail) | `17-11-served.log` |
| Task 3 targeted run before the commit | backend 256 pass, 0 fail; web 236 pass | `17-11-T3-pre.log` |
| Task 3 `<automated>` (on the committed tree) | exit 0. `api:check` clean; `cmp` identical; web vitest 2 files, 236 tests, 236 pass; catalogue and lms identity files 45 pass, 0 fail; **full Strapi suite 3,854 tests, 3,818 pass, 0 fail, 36 skipped, 1,977 s** | `17-11-T3.log` |
| Task 3 acceptance (the plan's bearer and lms commands byte for byte) | exit 0; four `BEARER_OK` lines | `17-11-T3-accept.log` |

Informational runs: after Task 1, `contract-catalogue.integration.test.js` 36 of 36 and `lms-transport-identity.unit.test.js` failing only its count test, which the plan leaves to Task 3 (`17-11-T1-extra.log`); after Task 2, the drafts and rounds unit files, the catalogue, participant-read and response-schema files 68 of 68 (`17-11-T2-extra.log`).

Plan-level verification: the draft unit file, the responses and rounds integration files, the policy unit file, Phase 19's ownership scan, the matrix, catalogue and inventory, the contract digest file with this plan's keys, lms's counts, the full Strapi suite, `api:check`, `cmp` and the web chain and parity guards all pass. Both contract digests and the bearer count 129 are unchanged: the contract digest test passes with them as pinned, and nothing re-pins them.

## What the plan asked the summary to record

- **`served-operations.json` for lms:** exactly four new rows and `generatedAt` (`2026-11-06T16:27:29.509Z` → `2026-11-06T19:17:38.291Z`); 156 → 160 served rows, no row removed or changed. Each row has `routerFile` `csrm-assessment/routes/csrm-assessment.ts` and `authStrategies` `["idambox-keycloak"]`:

  | Method | Path | Handler | FunctionApi | Roles |
  | --- | --- | --- | --- | --- |
  | GET | `/api/v1/risk_assessments/:assessmentId/response_rounds` | `api::csrm-assessment.csrm-assessment.listResponseRounds` | `function.response_rounds.read_api.api.01` | `role.requestor`, `role.security_analyst` |
  | GET | `/api/v1/risk_assessments/:assessmentId/my_response` | `api::csrm-assessment.csrm-assessment.getMyResponse` | `function.response_rounds.my_response_api.api.01` | `role.requestor` |
  | PUT | `/api/v1/risk_assessments/:assessmentId/my_response` | `api::csrm-assessment.csrm-assessment.saveMyResponse` | `function.response_rounds.my_response_api.api.02` | `role.requestor` |
  | POST | `/api/v1/risk_assessments/:assessmentId/my_response/submit` | `api::csrm-assessment.csrm-assessment.submitMyResponse` | `function.response_rounds.my_response_api.api.03` | `role.requestor` |

- **lms's two new counts** in `apps/backend/tests/lms-transport-identity.unit.test.ts`: `assert.equal(settings, …)` **115 → 119** (base 114) and the non-SCIM served count **135 → 139** (base 132). Each rose by exactly four, for this plan's four routes in `routes/csrm-assessment.ts`. The file's only changed lines since the base are those two assertions (the plan's acceptance command exits 0).
- **17-09 assertions restated for carry-forward:** none. No case of `response-rounds.integration.test.ts` pins a blank next-round response after a `not-submitted` draft. The repeat case's round 1 responses were never saved, so nothing carries and round 2's drafts stay null. The file is unchanged and passes in both task verifies and the full suite.
- **`PHASE17_CONTRACT_DELTA`:** paths `/v1/risk_assessments/{assessmentId}/my_response` and `…/my_response/submit` (the rounds read's `GET` sits on 17-09's path); the twelve schemas; `functionIds` `function.response_rounds.read_api` and `function.response_rounds.my_response_api`; `functionApiIds` `read_api.api.01` and `my_response_api.api.01` to `.api.03`; `roleGrants` `role.security_analyst` gains `read_api`, `role.requestor` gains `read_api` and `my_response_api`. No `parameters` (all four operations reuse `#/components/parameters/AssessmentId`) and no `responses`. No before-image: the plan changes no key that exists at the base. Note 15's text is Phase 17's own.
- **Identifiers and lines that differed from the plan** (measured at `11e8745a`): `withAssessmentLock` `assessment-workflow.ts:677` (cited :565); `isEligiblePerson` `eligible-person.ts:27` (:24); `viewerId: grants.requestorId` `csrm-authorization.ts:616` (:587); `isHumanSecurityAnalyst` :474 (:445); `SERVICE_IDENTITY_REFUSED_OPERATIONS` :197 (:177); `serviceIdentityDenialMessage` :247 (:221); the actor decision :579 (:577); the matrix mirror `authorization-matrix.ts:160` (:151); the policy oracle `serviceIdentityRefusal` `authorization-policy.unit.test.ts:929` (:854) and its test :934 (:858); `ASSIGNMENT_CHANGED` thrown at `request-assignment.ts:305` (:253), its table row :37 (:35); `PHASE19_1_CONTRACT_DELTA` `contract-catalogue.integration.test.ts:2955` (:2951) and the digest test :3368 (:3058); `MATRIX_SERVED_ROW_COUNT` `authorization-matrix.integration.test.ts:262` (:258), `SERVICE_IDENTITY_MIRROR_DRIFT` :315 (:309), the served-row test :324 (:318). As cited: `withRequestLock` :49, `resolvePeople` :37, `CSRM_ASSESSMENT_OPERATIONS.findOne` `operations.ts:9`, the `policies(...)` helper :13-25, and lms's counts :160 and :165 in the test at :143.

## Worker instructions, and how each was met

1. **lms's count pins (rulings 13 and 15).** Only the two count assertions changed: settings 115 → 119 (base 114) and non-SCIM served 135 → 139 (base 132). Neither falls below its base value. `served-operations.json` gained only the four rows in the table above and its `generatedAt`.
2. **Route bytes.** The only file this plan changed under `apps/csrm/src` is the generated `apps/csrm/src/lib/api/generated/schema.d.ts`, which holds types only, so nothing was measured. No client module changed (`git diff --stat 11e8745a..HEAD -- apps/csrm` lists that one file).
3. **The assignment-offer gap.** `allowedAssignmentActions`, `pickUpState`, `projectAnalystReviewRequest`'s `pickUp`, the assignment view's actions and `request-summary-facts.ts`'s `pickUp` are untouched: `git diff 11e8745a..HEAD` over `request-assignment-policy.ts`, `request-assignment.ts`, `collection-scope.ts` and `request-summary-facts.ts` is empty. The gap stays for the post-execution pass.

## Deviations from Plan

### Auto-fixed issues

**1. [Rule 3 - Blocking] The two Functions land with their routes, not in Task 3**
- **Found during:** Task 1 GREEN design. The mounted proofs need Jane, the risk owner and the second analyst to hold `my_response_api` through the Requestor birthright, and Bob `read_api`, and the bootstrap seeds those grants from the catalogue.
- **Fix:** Task 1 adds `function.response_rounds.my_response_api` with its three FunctionApis, the Requestor grant on both sides and note 15's sentence to both catalogue copies (byte-identical), and its keys to `PHASE17_CONTRACT_DELTA`, in the same commit, as the contract-digest rule requires. Task 2 adds `read_api` with its grants and rewrites the sentence into one that names both Functions. Task 3 publishes the specification and the inventory. This is 17-09's deviation 1 again; the catalogue copies and `contract-catalogue.integration.test.ts` are outside Task 1's and Task 2's file lists.
- **Commits:** `623ffc50`, `d215b175`.

**2. [Order] The Risk and owner checks are built in Task 1**
- A save must never write a Risk the caller may not respond on or an ineligible owner, even in an intermediate commit (T-17-30). So Task 1's GREEN refuses unknown, foreign and withdrawn Risks (404), Risks the caller may not respond on (403 `RESPONSE_NOT_PERMITTED`) and ineligible owners (409). Task 2's RED case "the risk owner responds only on their own Risk …" therefore passed at RED. The other four Task 2 cases failed as intended: Bob 404 instead of 403 `NOT_A_PARTICIPANT`, the rounds read unmounted, and no carry-forward.

### No change needed

- No Strapi boot rewrote `apps/backend/types/generated/*.d.ts`; `git status --short` stayed clean after every run. No Playwright run was needed, and none was made.

## Executor decisions, pending the pilot's confirmation

1. **The draft envelope's details:**
   - a control's `key` is `^[A-Za-z0-9_-]{1,64}$`;
   - every text is trimmed plain text (no control character but tab, line feed and carriage return), and a title is one line;
   - an optional text that is empty after trimming, or null, is absent, so the stored draft is normalised;
   - `controls` is required on a Risk, and `proposedOwner` needs its `ownerId` (its reason may wait until submission);
   - at most 500 Risk entries and 500 items;
   - the 262,144-byte bound is measured on the normalised envelope;
   - a due date must be a real calendar date at save, and its range is checked only at submission. Five years ahead is UTC date arithmetic, so 29 February rolls to 1 March.
2. **Completeness:**
   - issues are listed only for permitted Risks (others were refused first);
   - the Nothing-to-add issue is `{ riskId: null, field: "nothingToAdd" }`, because the published schema makes `riskId` required and nullable;
   - the list is capped at the published `maxItems` 500;
   - the stored `nothingToAdd` is true exactly when the submission creates no item.
3. **A submission re-checks the save's rules** (404, 403 `RESPONSE_NOT_PERMITTED`, 409 owners) before completeness, so a carried draft, or one whose owner became ineligible, cannot submit what a save would refuse.
4. **Owner eligibility:** control owners pass `assertEligiblePersonOwner`, as the record says Risk, treatment and control owners all do: an unknown id or a registered source service is the save's 400, and an inactive person or the agent-role holder 409 `OWNER_NOT_ELIGIBLE`. Proposed risk owners pass `assertEligibleRiskOwner`, which adds 409 `OWNER_IS_ASSIGNED_ANALYST`.
5. **Refusal order:** the caller is resolved before the body is parsed, so a non-participant learns nothing from a 400. `NOT_A_PARTICIPANT` is answered only for an assessment that exists; a missing one is 404 for everyone. Under the locks the order is: participation still held (404), a round open (409 `RESPONSE_ROUND_NOT_OPEN`), asked in it (404), not submitted (409 `RESPONSE_ALREADY_SUBMITTED`), `savedAt` unchanged (409 `RESPONSE_CHANGED`), then the Risks and the owners.
6. **MyResponse:**
   - it reads the open round, else the latest; `round` is null when the caller has no response there;
   - `draft` is always a `ResponseDraft` (the empty draft before the first save);
   - `permittedRiskIds` is the participation rule's answer in the assessment's Risk order, whatever the round's state;
   - a stored draft that does not parse fails closed (500), never a guess.
7. **The rounds read's shape:**
   - it answers `{ data: ResponseRoundsView }`, the wrapper inline in the operation, because the plan names no wrapper component;
   - `ResponseRoundsView` is `{ rounds: [{ round: ResponseRound, responses: SubmittedResponse[] }] }`, rounds newest first, responses in submission order;
   - `SubmittedResponse` carries its `documentId` for 17-13's and 17-16's keys;
   - `ResponseItemView` is flat, with `controlKey`, `title`, `description`, `controlStatus`, `owner`, `dueDate`, `evidence`, `reason` and `text`, each null where its kind has none;
   - `ResponseItemDecisionView` is `{ decision: accepted | rejected | lapsed, reason, decidedBy, decidedAt }`, for 17-13 to complete.
8. **Who sees what in the rounds read:** a human Security Analyst (from the fixed analyst read) gets the analyst view of any assessment, with items on withdrawn Risks, even when they also take part. A participant never receives an item on a withdrawn Risk or a lapsed item (UI-D23, which 17-13 exercises).
9. **Carry-forward:**
   - it reads the immediately preceding round's `not-submitted` drafts;
   - it resets Nothing to add, because a new round asks again;
   - it clears a control owner who is no longer eligible and drops a proposed owner who is ineligible or is now the assigned analyst;
   - it sets `carriedFromRound` only when something carries;
   - who may respond on what is asked with the gate treated as set by the round being opened.
   - `carryForwardDraft` takes an optional `assignedAnalystId` beside the plan's two inputs.
10. **New developer-facing API messages** (17-05's ruling: the web maps the reasons and never shows these):
    - `CSRM responses are limited to the assessment's participants.` (403 `NOT_A_PARTICIPANT`);
    - `CSRM response is not permitted on this Risk.` (403 `RESPONSE_NOT_PERMITTED`);
    - `CSRM response has changed since it was read.` (409 `RESPONSE_CHANGED`);
    - `CSRM response has already been submitted.` (409 `RESPONSE_ALREADY_SUBMITTED`);
    - `CSRM assessment has no response round open.` (409 `RESPONSE_ROUND_NOT_OPEN`);
    - `CSRM response is not complete.` (409 `RESPONSE_INCOMPLETE`);
    - `CSRM response was not found.` (404);
    - `CSRM response data is invalid.` (400).

    The service identity's sentence `CSRM responses are refused to automation identities.` is the approved one (17-PLAN-CHECK decision 5).

## Known Stubs

None that blocks this plan's goal. `ResponseItemDecisionView` carries the decision fields this plan can read; every item reads `decision: null` until 17-13 writes decisions and completes the view. Submission writes no notification: `response-submitted` is 17-12's.

## Threat Flags

None beyond the plan's threat model. The four new endpoints are T-17-29 to T-17-32's, mitigated as planned: the participant predicate on every call, 404 or 403 `NOT_A_PARTICIPANT`, drafts only through their author's own response, the closed envelope with server-owned ids, statuses and items, `mayRespondOn` per item, owners re-checked, `RESPONSE_READ_OPERATIONS` in the refusal set, the shared bearer, and the compare-and-set under both locks.

## Self-Check: PASSED

- Created files exist: `apps/backend/src/api/csrm-assessment/services/response-drafts.ts`, `apps/backend/src/api/csrm-assessment/services/round-responses.ts`, `apps/backend/tests/response-drafts.unit.test.ts`, `apps/backend/tests/responses.integration.test.ts`.
- Commits exist: `6c5339ae`, `623ffc50`, `479eb75e`, `d215b175`, `3ed6191a`, `5cad041b`.
