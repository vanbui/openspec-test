---
phase: 06-student-journeys
plan: "11"
workstream: lms
status: verified
requirements: ["STU-04", "STU-05"]
completed: null
---

# 06-11: Student test definition endpoint

Implemented only plan 06-11 as groundwork for STU-04/STU-05. Plan 06-12 was not started; no Student test pages were added. All changes remain uncommitted. ROADMAP.md, STATE.md and REQUIREMENTS.md were not changed, and requirements are not marked complete. Runtime verification and the CSRM declaration-check conflict below prevent declaring this plan verified.

## Approval and scope

Read `docs/contract-gaps/lms-student-test-detail.md` before implementation. It records `Operator approval: approved`, vanbui (operator), 2026-11-12. No approval record was modified. The locally available `git log HEAD..main -- apps/backend` comparison was empty. No fetch, merge, branch change, staging or commit was performed.

The shared contract delta is exactly:

- `GET /api/v1/lms/online_tests/{testId}`, operationId `lms/get-online-test`.
- `functionApi.tests.getOnlineTest`, attached only to `function.tests.tests` through the existing Student birthright.
- One `online-test` entity descriptor, parameter `testId`, Student rule `student-test`, with no Tutor branch.
- `{ data: LmsOnlineTestSafe }` through the new `LmsGetOnlineTestResponse` envelope.
- One LMS served-operation inventory row.

A semantic comparison against the starting files removed only these additions and asserted equality of the entire remaining specification, catalogue and inventory. Existing operations, schemas, grants and CSRM inventory values were identical. The JDL, approval record, CSRM generated declarations and progress documents were also checked against their starting bytes. No content type, dependency, lockfile or workspace configuration changed.

## Behaviour

The route retains the exact ordered policies: app-enabled → application-specific FunctionAPI → record scope, with `idambox-keycloak` authentication. The reader also requires matching request-local grant/scope decisions and identity, resolves current membership and entrance assignments again, delegates to `studentReadsTest`, and composes the existing Student catalogue filter with a direct documentId lookup. It performs no catalogue pagination or attempt/answer writes.

The lookup applies the shared inclusive `openWindow` filter, requires online delivery and the same valid sole parent shapes used by attempt start, and uses only `online-test-player`. Questions are ordered by `order`, then `documentId`; passages have stable documentId ordering. The existing projection supplies passages, option text and private file metadata while withholding correctness, explanations, solutions, knowledge points, scores, attempt state, other learners and marking fields, regardless of submission or dual-role status. The response is validated against the unchanged safe schema inside its new envelope; an invalid projected response is 503.

Successful reads use `Cache-Control: private, no-store` and `Pragma: no-cache`. Unknown query keys, repeated query keys and any presented body, including an empty object, are refused. Authenticated malformed ids are 400; absent credentials are 401; foreign, revoked, unassigned, unenrolled, Tutor-only, wrong-application, closed-window and offline reads are 403. Existing rate-limit mechanisms were not changed. Result access continues through the existing owned submitted-attempt gate, and definition freezing is unchanged.

There is no publication attribute or draft/publish lifecycle on the current test content type (`draftAndPublish: false`), and list/start have no separate publication gate. No competing publication state was invented. Existing list/start filtering and responses were left unchanged; the new read uses the shared window filter to enforce the requested closed-window refusal.

## Changed files

| File | Change |
| --- | --- |
| `apps/backend/src/lms/attempts/student-detail.ts` | New prepared definition reader and admitted private read handler. |
| `apps/backend/src/api/lms-online-test/routes/attempts.ts` | Exact new route and ordered admission configuration. |
| `apps/backend/src/api/lms-online-test/controllers/attempts.ts` | Delegates the new action to the reader. |
| `apps/backend/src/lms/scope/operations.ts` | New Student-only descriptor; registry comment reflects approved additions. |
| `apps/backend/src/lms/scope/predicates.ts` | New rule delegates to `studentReadsTest`. |
| `apps/backend/src/policies/lms-record-scope.ts` | Validates ids for this operation after grant admission, yielding its approved 400 before the generic malformed-id refusal. Existing operations retain their previous branch. |
| `apps/backend/src/lms/http/schemas.ts` | Strict new no-query/no-body input and named safe response envelope. |
| `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json` | One Student FunctionAPI and its existing Function relation. |
| `docs/references/specification.json` | One operation and one envelope; original content formatting retained. |
| `docs/references/served-operations.json` | One correctly ordered LMS inventory row. |
| `apps/lms/src/lib/api/generated/schema.d.ts` | Regenerated LMS declarations for the additive operation and envelope. |
| `apps/backend/tests/lms-endpoints-test-detail.integration.test.ts` | Prepared-reader projection/refusal assertions and signed-identity HTTP proof: cold id beyond 100 rows, ordering, assignment and enrolment revocation, malformed input/body/query, caller refusals, closed window, enrolled Tutor, no read-created attempt, identical safe definition before/after submit, result gate, invalid service response and disabled application. |
| `apps/backend/tests/helpers/lms-endpoint-runtime.ts` | Composes the approved addition into the test ledger, using the existing checked operation reader. |
| `apps/backend/tests/lms-authorization-matrix.integration.test.ts` | One literal row with all 17 actor cells and recursive withheld-key assertions. Includes seed-disabled denial. |
| `apps/backend/tests/lms-endpoints-contract.integration.test.ts` | Exact route inventory counts include the approved additive operation. |
| `apps/backend/tests/lms-record-scope.unit.test.ts` | Exact registry count and Student-only rule coverage. |
| `apps/backend/tests/helpers/lms-journey-runtime.ts` | Process-only cold definition fixture and assertion that a GET creates no attempt. |
| `apps/lms/e2e/real-backend.ts` | Typed fixture control and bounded preparation timeout. |
| `apps/lms/e2e/student-real-backend.spec.ts` | One selected test-detail real-server request/browser proof; wrong-application session waits for visible Access unavailable state. Uses existing generous boot/test timeouts. |
| `scripts/lms/check-phase4-contract.mjs` | Complete matrix verification composes exactly the approved addition with the historical ledger. |
| `scripts/lms/check-phase4-contract.test.mjs` | Historical inactive snapshots and synthetic activation remain tested; adds installed activation proof with exact operation/schema counts. |
| `.planning/workstreams/lms/phases/06-student-journeys/06-11-SUMMARY.md` | This review and verification handoff. |

Compatibility preparation from 06-10 already handles the new operation in `served-operations.integration.test.ts` and `contract-catalogue.integration.test.ts`; those files remain unchanged. Small scope-policy and fixed-count test changes beyond the initial file list were necessary to implement the approved malformed-id status and keep inventories exact. Browser fixture helpers were extended to supply the required actual-server cold-id proof. No shared grant loader, token verifier, CSRM route or CSRM policy algorithm changed; measured CSRM performance specifications were not selected.

## Verification performed here

| Command/check | Result |
| --- | --- |
| `node scripts/lms/check-phase4-contract.mjs --contract` | `status: "contract verified"`, non-null `testDetail`, 49 operations, 95 schemas, no pending operations. |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 95 passed, 0 failed, 0 skipped, 0 cancelled. |
| `pnpm --dir apps/backend exec tsc --pretty false --noEmit` | Passed. |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false --noEmit` | Passed. |
| `pnpm --dir apps/lms api:generate` | Passed, offline local specification input. |
| `pnpm --dir apps/lms api:check` | Passed. |
| `pnpm --dir apps/lms typecheck` | Passed. |
| `pnpm --dir apps/lms lint` | Passed; semantic scan: 648 files, 0 violations. |
| `pnpm --dir apps/csrm typecheck` | Passed. |
| `pnpm --dir apps/csrm api:check` | Failed: the command regenerates all shared declarations and requires zero diff; it detects the approved LMS-only addition. Its generated file was restored to its starting bytes. |
| Semantic compatibility comparison and `git diff --check` | Passed. |

The new endpoint proof file contains 2 top-level tests, including 10 HTTP subtests. The matrix adds 14 applicable actor cases across normal and seed-disabled boots. One new scope unit test and one browser test are prepared. These runtime/unit proofs were not executed here, so their passed count is zero and none is represented as a skip or success. LMS typecheck excludes `e2e`; browser compilation remains part of host verification.

The CSRM check conflict is reproducible on the host: its existing script is `pnpm api:generate && git diff --exit-code -- src/lib/api/generated/schema.d.ts`. A whole-spec generator necessarily adds the new LMS operation/envelope to that file. Keeping both that file and the existing script unchanged cannot yield a zero-diff check for this approved addition. No CSRM product or check-script change was made to bypass the conflict. Review must resolve the declaration-check policy or permit regeneration before requiring that command to pass.

## Not run here

The environment cannot bind sockets or reach the network. No Strapi boot, dev server or browser was started. Emitting backend build prerequisites are outside this run's allowed non-emitting checks. Run these commands from the repository root on the host, with the backend tests serially after compilation:

```sh
pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false

pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-test-detail.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js .tmp/tests-dist/tests/lms-endpoints-attempt-submit.integration.test.js .tmp/tests-dist/tests/lms-endpoints-attempt-start.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/lms-record-scope.unit.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js

IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'test detail'

IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'test detail'
```

The additional backend selections cover unchanged list/start behaviour, the shared test-ledger consumer and the new-operation-only scope-policy validation. Browser themes run serially using the existing isolated theme build directories; the selected test must run rather than silently skip. Full backend, web and performance suites were not selected or run. No external services or packages were installed. Stop here: reviewer records progress after verification; plan 06-12 remains unstarted.

## Orchestrator verification (2026-11-13, macOS host)

`git log HEAD..main -- apps/backend` was empty before this backend-touching plan. The commands under "Not run here" were run serially on the host.

| Check | First run | Final code |
| --- | --- | --- |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 95 passed | 95 passed |
| `node scripts/lms/check-phase4-contract.mjs --contract` | contract verified, `testDetail` active | same, on the committed tree |
| Backend build prerequisites | clean | clean |
| Backend integration, compiled, serial: test-detail, both authorization matrices, served-operations, contract-catalogue, attempt start and submit, endpoint contract, record-scope unit and integration | 352 tests: 344 passed, **7 failed**, 1 skipped | second run with the two seed files added: 1105 tests, 1094 passed, **7 failed**, 4 skipped; after the fixes below the three affected files: **44 passed, 0 failed, 3 skipped** |
| Real Strapi browser (`LMS_E2E_REAL_BACKEND=1`): writing, media, test detail, private media | **8 failed** (Strapi did not boot) | **8 passed** (four cases, desktop and mobile) |
| `pnpm --dir apps/lms api:check`, LMS typecheck, LMS lint, CSRM typecheck | clean | clean |
| `pnpm --dir apps/csrm api:check` | failed (see decision) | passes on the committed tree |

The skips are the disposable-PostgreSQL cases, which are not configured on this host; everything else ran.

Failures and their causes:

- Product: Strapi refused to boot with `LMS_CATALOGUE_INVALID: counts`. The catalogue validator in `apps/backend/src/bootstrap/seed-lms-data.ts` fixes the number of grants at 44; the approved addition makes 45. The validator now expects 45. This caused every first-run failure, including all eight browser cases.
- Tests: `lms-domain-seeds` and `lms-domain-boot` assert the exact catalogue (counts, the list of additions since Phase 3, and the upgrade path). They now name the approved test-detail grant alongside the membership one.
- Test fixture: the new test revoked an entrance assignment through the document API, which correctly refuses `revokedAt` as a server-owned field. It now writes the disposable row directly, as the attempt-start test does.

Decision recorded for the operator: the approval record says CSRM's generated client stays unchanged and also lists `pnpm --dir apps/csrm api:check` as a required check. That check regenerates the types from the shared specification and requires no difference from the committed file, so the two cannot both hold. Following the precedent of the Phase 5 membership addition, CSRM's `schema.d.ts` was regenerated. The change is 91 added lines, no removals, and is line-for-line identical to the LMS addition; no CSRM product code changed and CSRM typecheck is clean.

Review of the reader (`apps/backend/src/lms/attempts/student-detail.ts`): it uses the existing `studentReadsTest` predicate, the `student-tests` filter with the open-window rule and the `online-test-player` projection that attempt start uses; it re-resolves the caller's membership per request and compares the admitted id with the requested one; it validates its own response against the schema and fails closed. The record-scope policy gains one line that validates the id for this operation only.

Remaining limits:

- No Student test page exists yet; STU-04 and STU-05 stay Pending until 06-12 onward.
- PostgreSQL variants of the seed and boot tests were skipped (no disposable PostgreSQL configured here); the SQLite variants ran.
- Full backend, CSRM browser and performance suites were not run.

Delegated token use for this plan: 6.11M input (5.97M cached), 27K output.
