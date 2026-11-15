# Phase 2 batch amendment 2: corrective coverage for plan 02-07

**Status: APPROVED 2026-10-23 by operator vanbui (all six rows, and the three off-surface companion edits).** Prepared 2026-10-23 for workstream lms, after the 02-07 standing gate failed. Affected workstreams: **csrm, lms, iam**. Amends the approved batch in `docs/contract-gaps/lms-platform-packages-approval.md` (amended reviewed revision `f1784b03`). Decisions D-01..D-30 and P2-01..P2-25, the four records and amendment 1 are unchanged. No content type, JDL, `specification.json` or authorization behaviour change is proposed.

## Why execution stopped

The standing gate for 02-06 and 02-07 ran at `275d2df2`. The full backend suite had 5 failures out of 2,682. The CSRM E2E run had 68 failures (180 passed, 40 skipped, 20 did not run), against a Step 0 baseline of 268 passed and none failed.

Root cause: 26 human routes were never moved onto `idambox-keycloak`. They are 24 in `csrm-questionnaire/routes/csrm-questionnaire.ts` (questionnaire lists, reads, answers, submit, release and generation jobs) and 2 custom routes in `csrm-assessment-request/routes/csrm-assessment-request.ts` (`GET /v1/assessment_requests`, `POST /v1/assessment_requests/:requestId/revert_to_draft`). They never carried `content-api-token`, so they were not among the record's 88 settings. They had no `auth` block and took their identity from the global middleware that 02-07 removed. The policies now see no IdamBox User, and every caller gets a 403. In CSRM, an analyst opening Questionnaires gets "You don't have access to questionnaire reviews", and the job and queue flows built on these routes fail.

`specification.json` already gives all 129 served human operations the bearer, including these 26. Only the route settings and the generated inventory are behind. The targeted 02-07 suites passed because none of them reaches these routes.

The fix is in two files that 02-07 Task 1 covers. The verifier records progress in rank order, and Task 2 is already recorded, so it refuses a further Task 1 event. A corrective event under Task 2 needs those files in Task 2's list.

## Proposed coverage additions

Each row adds a file to 02-07 Task 2's `<files>` list. The last row also adds a file to the plan's `files_modified` and to the batch coverage for 02-07. The approved behaviour (every human route selects `idambox-keycloak`; refusal semantics as settled in amendment 1) is unchanged. The rows only let the correction be recorded.

| Plan / task | File to admit | Change | Record |
|---|---|---|---|
| 02-07 / 2 | `apps/backend/src/api/csrm-questionnaire/routes/csrm-questionnaire.ts` (02-07 / 1) | The 24 routes without `auth` select `idambox-keycloak`; policies unchanged. | keycloak-transition |
| 02-07 / 2 | `apps/backend/src/api/csrm-assessment-request/routes/csrm-assessment-request.ts` (02-07 / 1) | The review queue and revert-to-draft routes select `idambox-keycloak`; policies unchanged. | keycloak-transition |
| 02-07 / 2 | `docs/references/served-operations.json` (02-07 / 1) | Regenerated: 129 human routes on `idambox-keycloak`, 21 SCIM routes on `source-bearer`, none on the Strapi default. | keycloak-transition |
| 02-07 / 2 | `apps/backend/tests/lms-transport-identity.unit.test.ts` (02-07 / 1) | The hand count (88) becomes 114 settings. A new assertion fails if any served non-SCIM route in the inventory lacks the strategy, and requires 129 of them. | keycloak-transition |
| 02-07 / 2 | `apps/backend/tests/helpers/strapi-http-harness.ts` (02-07 / 1, 02-16) | The test identity's `externalSubject` is written through the query layer. The identity write guard rightly refuses that write through the Document Service for a source-owned user, which failed the SCIM lifecycle test. | keycloak-transition |
| 02-07 / 2 | `apps/backend/tests/iam-scim-lifecycle.integration.test.ts` (02-13 / 2) | After the harness binds the bearer subject, the test re-reads the row and asserts that only `externalSubject` changed. The private-field write probes are then compared against that row. | keycloak-transition |

### Not requiring approval (companion edits, off the contract surface)

These files are not covered by any plan and are not under a surface prefix. They change in a separate commit, made first, which the 02-07 summary lists:

- `apps/backend/tests/ai-run-boot.unit.test.ts`, `apps/backend/tests/keycloak-provisioning.unit.test.ts`: their fake Strapi gains `get('auth').register`, because `register()` now registers the content-API strategy first.
- `apps/backend/tests/contract-catalogue.integration.test.ts`: the pinned hash of the existing contract stays `e8435422…`. Following the test's own pattern for LMS record 6, the 02-07 delta is asserted exactly and then removed: the `idamboxKeycloakBearer` scheme, the info wording, one security requirement on exactly the 129 served human operations (cross-checked against the inventory, with none on unserved operations), and the `/v1/me/access` wording.

## Evidence

With the correction in the working tree:

- The five failing backend suites pass: 42/42 unit and 45/45 integration, including `lms-transport-contract`.
- The served-operations check passes (12/12).
- E2E re-check of ten of the failed spec files (request-pick-up, review-lists, navigation-and-home, accessibility, questionnaire-workflow, production-hardening, exports-and-imports, risk-curation, design-contract, assessment-release-workflow): 114 passed, 0 failed.

The full gate (backend suite, CSRM E2E, Phase 8) is re-run after the correction is committed and recorded.

## What the operator is asked to decide

1. **APPROVE** the six coverage additions to 02-07 Task 2 (or strike rows), and confirm that the three off-surface companion edits may proceed in a separate commit.
2. On approval, the 02-07 plan's Task 2 `<files>` and `files_modified`, the batch coverage for 02-07 and the 02-07 plan digest are updated and committed as the amended batch. The operator is then asked to confirm the new reviewed revision and digests in one pass, as for amendment 1. The correction is recorded as observation 13 (02-07 Task 2). Observations 1–12 stay valid and are not rewritten.

## Operator decision: APPROVED

- Operator: **vanbui**, 2026-10-23, choosing "Approve as written".
- Applied to plan 02-07 (Task 2 `<files>` gains the six paths; `files_modified` gains `apps/backend/tests/iam-scim-lifecycle.integration.test.ts`) and to the batch manifest (02-07 coverage gains that path under the keycloak-transition record, which already names it; 02-07 plan digest). Records, controls and baseline digests are unchanged. The amended batch's reviewed revision is confirmed in `lms-platform-packages-approval.md`, "Amendment 2".
