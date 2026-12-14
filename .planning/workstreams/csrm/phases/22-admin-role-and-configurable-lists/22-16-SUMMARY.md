---
phase: 22-admin-role-and-configurable-lists
plan: 16
subsystem: backend
status: complete
tags: [strapi, authorization, catalogue, least-privilege, access-review, contract, node-test]

requires:
  - phase: 22-03
    provides: "PHASE22_CONTRACT_DELTA, phase22-contract-before.json and withoutPhase22Catalogue (with role images)"
  - phase: 22-04
    provides: "the matrix's admin caller and design note 21"
  - phase: 22-12
    provides: "GET /api/v1/role_holders and its holds-agent-role note"
  - phase: 19.1
    provides: "isEligiblePerson, which keeps refusing the service identity"
provides:
  - "role.security_analyst_agent with no Function in both catalogue copies, and its new description"
  - "PHASE22_CONTRACT_DELTA's 22-16 line; base images of the 14 withdrawn Functions and the role"
  - "the matrix's serviceAgent column per the outcome rule; analystAndAgent and AGENT_ASSESSMENT_WRITES_PROOF removed"
  - "apps/backend/tests/agent-role-withdrawal.integration.test.ts"
  - "R-08-42 closed by Phase 22 D-09"
affects: [22-25]

actuals:
  tasks: 2
  commits: 7

tech-stack:
  added: []
  patterns:
    - "A role withdrawn to no grant keeps its row (the access review still flags holders); the explicit refusals stay as defence in depth"

key-files:
  created:
    - apps/backend/tests/agent-role-withdrawal.integration.test.ts
    - apps/backend/tests/helpers/role-function-grant.ts
  modified:
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase22-contract-before.json
    - apps/backend/tests/analyst-insight-catalogue-seed.integration.test.ts
    - docs/security/phase-08-residual-risks.md
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/authorization.integration.test.ts
    - apps/backend/tests/assessment-workflow.integration.test.ts
    - apps/backend/tests/executive-approvers.integration.test.ts
    - apps/backend/tests/risk-changes.integration.test.ts
    - apps/backend/tests/risk-curation.integration.test.ts
    - apps/backend/tests/reference-usage.integration.test.ts
    - apps/backend/tests/ai-proposal-decisions.integration.test.ts
    - apps/backend/tests/questionnaire-workflow.integration.test.ts
    - apps/backend/tests/review-queue-ageing.integration.test.ts
    - apps/backend/tests/risk-scale-rules.integration.test.ts

key-decisions:
  - "The matrix outcome rule is applied as planned (pending the pilot's confirmation); every observed agent status agreed with it"
  - "Role images use 22-03's existing { roleId, before } kind; no type change was needed"

requirements-completed: [ADMIN-08]

completed: 2026-12-12
---

# Phase 22 Plan 16: The service agent's role review Summary

**The Security Analyst Agent role holds no CSRM grant (D-09).** Both catalogue copies drop `role.security_analyst_agent` from the 14 Functions it held; its `functionIds` is empty and its description reads "Reserved for an approved automation workflow. Holds no CSRM grant until that workflow defines its own Functions; a holder keeps only the Requestor birthright, less every operation Strapi refuses the service identity." A holder keeps only the Requestor birthright, less every service-identity refusal. The explicit refusals (`HUMAN_ANALYST_ONLY_OPERATIONS`, `SERVICE_IDENTITY_REFUSED_OPERATIONS`, `isEligiblePerson`) are byte-identical; only `HUMAN_ANALYST_ONLY_OPERATIONS`'s header comment changed. The Admin's role holders read still flags the agent identity (`holds-agent-role`). R-08-42 is closed.

## Accomplishments

- **Task 1.** `agent-role-withdrawal.integration.test.ts`: the seeded agent is refused `GET /api/v1/risks` and the review queue (403, persistence deep-equal, no data). Its `/me/access` equals the Requestor's less `SERVICE_IDENTITY_REFUSED_OPERATIONS`. It still raises and reads its own request. The Admin's role holders read flags it. The catalogue test pins the Reports menu Function to `role.security_analyst` alone, the agent's empty `functionIds` and no Function listing it. The seed test pins the seeded role with no Function.
  - Catalogue: design note 21 gains one 22-16 sentence. `PHASE22_CONTRACT_DELTA` gains a comment line naming 22-16 Task 1. The fixture gains `functionId` images of the 14 Functions (none was imaged before) and a `roleId` image of the role, copied by script from `PHASE_22_BASE`. Bearer 129 and both digests are unchanged; no closed delta or fixture was touched.
  - Served inventory regenerated (`EXIT=0`): the diff is `generatedAt` plus the 23 removed agent entries; the `lms` key is byte-identical.
- **Task 2.** The matrix and every former success proof turn to refusals (lists below).

## Matrix rows whose `serviceAgent` changed

| Row | Old | New |
| --- | --- | --- |
| `GET:/api/v1/assessment_requests` | 200 | 403 |
| `GET:/api/v1/questionnaires` | 200 | 403 |
| `GET:/api/v1/questionnaires/review_summary` | 200 | 403 |
| `GET:/api/v1/questionnaires/{questionnaireId}` and its participant variant (`OWNER_READ_OTHER_DENIED_403`) | 200 | 403 |
| `GET:/api/v1/questionnaires/{questionnaireId}/questions` and its participant variant (`OWNER_READ_OTHER_DENIED_403`) | 200 | 403 |
| `GET:/api/v1/risk_assessments` | 200 | 403 |
| `GET:/api/v1/risk_assessments/status_summary` | 200 | 403 |
| `GET:/api/v1/risk_assessments/{assessmentId}` | 200 | 404 (Maya's) |
| its participant variant (`PARTICIPANT_READERS`) | 200 | 404 |
| `GET:/api/v1/risk_assessments/{assessmentId}/risks` | 200 | 404 (Maya's) |
| its participant variant (`PARTICIPANT_READERS`) | 200 | 404 |
| `PATCH:/api/v1/risk_assessments/{assessmentId}` (stated, not issued) | 200 | 403 |
| `POST:/api/v1/risk_assessments/{assessmentId}/risks` (stated, not issued) | 201 | 403 |
| `GET:/api/v1/risks/{riskId}/control_implementations` | 200 | 404 (Maya's) |
| its participant variant (`PARTICIPANT_READERS`) and its withdrawn-risk variant | 200 | 404 |
| `PATCH:/api/v1/risks/{riskId}` | 409 | 403 |
| `GET:/api/v1/risk_types` | 200 | 403 |
| `GET:/api/v1/controls` | 200 | 403 |
| `POST:/api/v1/risks/{riskId}/control_implementations` | 409 | 403 |
| `PATCH:/api/v1/control_implementations/{implementationId}` | 409 | 403 |
| `DELETE:/api/v1/control_implementations/{implementationId}` | 409 | 403 |

Every `analystAndAgent(s)` became `humanAnalystOnly(s)`; `AGENT_ASSESSMENT_WRITES_PROOF` and its two `provenBy.serviceAgent` entries are gone. Kept: both `my_risk_assessments` birthright rows (200) and the request create's `provenBy.serviceAgent`. The disclosure checks of the changed read rows now name the agent (`requestOutsider`). The Task 1 verify's guard run, with the old matrix, observed exactly these 16 failing rows, each at the rule's value.

## Changed proofs (Task 2)

- `assessment-workflow.integration.test.ts`: "mounted assessment writes refuse the service agent, which holds no explicit grant" (was "…admit the service agent's exact grants"). The PATCH and the risk create are 403, with the assessment and its risk count deep-equal. `AI_INPUTS_AGENT_ASSESSMENT_READ` now equals the other Requestor's refusal and discloses neither the note nor the signal.
- `executive-approvers.integration.test.ts`: the BA-01 test is renamed "the service identity is refused the risk update and the risk create by grant, naming an executive approver or not, and nothing changes (BA-01; D-15, D-59; Phase 22 D-09)". Both agents are refused by grant before the field's own sentence. The plain PATCH and create are 403, with persistence deep-equal.
- `risk-changes.integration.test.ts`: the ruling 9 test now refuses the agent's risk and control PATCH (403, deep-equal, implementation row included). The human analyst's edits keep source `analyst`. `analyst-agent` stays in source.
- `risk-curation.integration.test.ts`: `SERVICE_AGENT_ACTIVE_RISK` is 403, deep-equal. The `SERVICE_AGENT_PATCH` refusal is 403 in both withdrawn-risk loops, and its reason is not read. The withdrawal-fact PATCH is 403 exactly (was 400 or 403).
- `authorization.integration.test.ts`: the picker test proves the legacy envelope through the human analyst and the agent's 403 on both pickers and the canonical lists.
- `reference-usage.integration.test.ts`: the bare `GET /api/v1/controls` picker is proven through the analyst; the agent's is 403, no rows.
- Matrix citations `PICKER_PROOF` and `EXECUTIVE_APPROVER_FIELD_DENIAL_PROOF` follow the renamed tests.

## Task Commits

1. Task 1: `669932ca3` (test, RED), `38d23d138` (feat, GREEN), `8bbffe7fb` (test: the strip test's image list)
2. Task 2: `9be9d0609` (test, GREEN), `c95c335b5` (test: the refusal message), `0b1abcab8` (test: the proofs the extra run found)

The Task 1 RED (`red1.log`) ran 70 tests: 65 passed and 5 failed, all on the new pins (the register and queue refusal, `/me/access`, the seed, the Reports menu roles and the agent's `functionIds`). The Task 2 RED is the Task 1 verify's guard run on `38d23d138` (`t1b.log`): 16 matrix rows and the picker test failed, as the inventory predicted.

## Verification

| Run | Result | Tests | Pass | Fail | Skipped |
| --- | --- | --- | --- | --- | --- |
| Task 1 RED (targeted new pins, `669932ca3`) | EXIT=1 as intended | 70 | 65 | 5 | 0 |
| Task 1 verify (`38d23d138`) | EXIT=1 (strip test's image list) | 100 | 99 | 1 | 0 |
| Task 1 verify (`8bbffe7fb`): targeted / form 6b guards | EXIT=1 (guards: Task 2's 16 rows + picker; plan defect 3) | 100 / 2106 | 100 / 2076 | 0 / 17 | 0 / 13 |
| `served-operations:write` | EXIT=0; diff `generatedAt` + 23 agent entries, `lms` identical | 16 | 15 | 0 | 0 |
| Task 2 verify (`9be9d0609`) | EXIT=1 (refusal text) | 741 | 740 | 1 | 0 |
| Task 2 verify (`c95c335b5`, final tree) | EXIT=0 | 741 | 741 | 0 | 0 |
| Task 1 verify re-run (`c95c335b5`): targeted / form 6b guards (90) | EXIT=0 | 100 / 2106 | 100 / 2093 | 0 / 0 | 0 / 13 |
| Form 17 standalone (`22-gate-static.sh` at PHASE_22_GATE) | F17=0 before each Task 2 commit and after `0b1abcab8` | | | | |

- **Counts.** lms settings 133 and non-SCIM served 223 (form 8 (22) in Task 2's verify). The human-only literal and `USER_BEARER_OPERATION_COUNT` 129 are unchanged. Neither `lms-transport-identity.unit.test.ts` nor `authorization-matrix.integration.test.ts` was edited.
- **Form 17.** `lms-fixed-inputs` and `e2e-helpers` passed before each Task 2 commit and inside the Task 2 verify.
- **`csrm-authorization.ts`.** The diff is comment lines only.

## Deviations from Plan

1. **[Rule 1] `contract-catalogue.integration.test.ts`'s Phase 12 test asserted that the agent held two Functions** (`PHASE12_AGENT_LOST_ASSESSMENT_DETAILS`, `PHASE12_AGENT_LOST_ACCESS`), so it is not absence-only as planned. Both lines became the plan's new pins: the agent's empty `functionIds`, and no Function listing it.
2. **[Rule 3] The form 7 (22) strip test pins the fixture's catalogue image list exactly** (`PHASE22_CATALOGUE_BEFORE_IMAGES_NOT_THIS_PLANS`). It gains the 15 new images, in `8bbffe7fb`.
3. **[Plan defect] Task 1's verify cannot pass until Task 2 lands.** Form 6b's computed guard list includes `authorization-matrix.integration` and `authorization.integration`, which read `src`, so the plan's note that Task 1's list leaves them out does not hold. The Task 1 verify was run again after Task 2 on the final tree (below).
4. **The birthright create answers 200, not 201.** Strapi's core `POST /api/csrm-assessment-requests` answers 200, so the new test pins 200 and then the 200 read.
5. **The refusal text on the risk update and create is Strapi's generic "Policy Failed".** The executive-approvers case therefore asserts only that the field's own sentence is not what refuses, not the gate's wording (`c95c335b5`).
6. **Beyond the inventory:** `risk-curation`'s withdrawal-fact test was tightened from 400 or 403 to 403. The changed read rows' `mustNotDisclose` checks and some matrix comments now name the agent as refused.

## Closures

- **12 S20 (F-I3):** the agent's `reviewedBy` question is moot; the agent holds no grant, so it can review nothing.
- **R-08-42:** closed by Phase 22 D-09 (2026-12-12).

## Executor decisions pending the pilot's confirmation

1. The matrix outcome rule as planned: an agent-only operation reads 403; a birthright read scoped to records reads the other Requestor's outcome. Observed statuses agreed on every row.
2. The new test compares the agent's `/me/access` with Jane's less `SERVICE_IDENTITY_REFUSED_OPERATIONS` (an exact equality, not a subset).

## Extra run (beyond the plan)

The 68 other backend test files that name the service agent and are in neither verify list ran on `c95c335b5`: 1019 tests, 1009 passed, 7 failed, 3 skipped (EXIT=1).

- **Four csrm proofs still read the withdrawn grants; fixed in `0b1abcab8`.** `questionnaire-workflow` (D-29: the agent's analyst questionnaire read is now 403 and discloses neither the note nor `aiInputsChanged`). `review-queue-ageing` (the agent's queue read, filtered or not, is 403 with no rows). `ai-proposal-decisions` (W-3) and `risk-scale-rules` (BS-03) first prove the refusal by grant with nothing written. Each then keeps the human-only rule as defence in depth while the role is mis-granted its two base edit Functions (Risk Assessment Details, Risk Details) through the new `tests/helpers/role-function-grant.ts`. Re-run of those four plus `role-holders`: 68 tests, 66 passed, 2 failed (the `role-holders` pair below), 0 skipped.
- **LMS-owned, caused by 22-16, not fixed (the operator's LMS ruling):** `lms-role-migration.integration` "a normal boot of this release upgrades a previous-release database in the release order, and a restart changes nothing" fails `IDS_MEMBERS_OR_FUNCTIONS_CHANGED`. The previous release seeds the agent with its Functions, and this release's catalogue seed reconciles the role to `functions: []`. The test pins that the upgrade keeps every previous grant, which D-09 deliberately breaks for this one role. It needs the pilot's ruling (an LMS-owned test edit, or an LMS owner change).
- **Not 22-16's, not fixed:** `role-holders.integration` "ruling 19 (P22-E1 item 3) ..." and "a role granted before recording ... (C-W7)" time out at 60 s with `KnexTimeoutError` (pool full). The stack ends in LMS's `dist/src/lms/model/tutor-authority.js` guard on a Document Service user create. The failure reproduced in the isolated re-run. 22-16 changed no `src` logic. LMS changed `tutor-authority.ts` after 22-12 (`b23ca596c`, 21-17), so this is most likely an LMS regression of a csrm test. That is unconfirmed, because no base checkout was run.

## Self-Check

- All seven commits are on `csrm` (`git log`): FOUND.
- `agent-role-withdrawal.integration.test.ts`, `tests/helpers/role-function-grant.ts` and this SUMMARY exist: FOUND.
- Both catalogue copies are `cmp`-equal; `csrm-authorization.ts` diff is comment-only: PASSED.
- No LMS test, LMS code, `apps/lms` or `.planning/workstreams/lms` file was edited: PASSED.
- `git status --short` is clean after the SUMMARY commit.
