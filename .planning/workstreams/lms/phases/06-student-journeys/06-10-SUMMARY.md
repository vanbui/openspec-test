---
phase: 06-student-journeys
plan: "10"
workstream: lms
status: verified
requirements: ["STU-04"]
completed: null
---

# 06-10: Approved test-detail compatibility preparation

Only plan 06-10 was implemented. Plan 06-11 was not started. Changes remain uncommitted for review, and ROADMAP.md, STATE.md and REQUIREMENTS.md remain unchanged. STU-04 remains pending.

## Approval and scope

Read `docs/contract-gaps/lms-student-test-detail.md` before writing: `Operator approval: approved`, approved by vanbui (operator), dated 2026-11-12. That record and every other file under `docs/contract-gaps/` remain unchanged. No historical approval, digest or signature was modified.

No backend product code, route registration, specification entry, served-operation entry, grant, client schema, dependency, lockfile or workspace configuration changed. The locally available default-branch comparison showed pre-existing backend test changes only; no backend product-code divergence was found. Fetching and merging were excluded by the run's network and repository-mutation constraints.

## Changed files and behaviour

| File | Change |
| --- | --- |
| `scripts/lms/check-phase4-contract.mjs` | Reads the plain approval and composes exactly one optional test-detail operation with the existing ledger. Requires all nine activation surfaces together: route, specification operation, specification envelope, runtime envelope, input validator, FunctionAPI row, Function relation, scope descriptor and served inventory. Checks the exact handler, documentId parameter, empty query/body, Student grant, Student-only scope, ordered policy chain and safe response envelope. Rejects extra LMS inventory and registry operations. |
| `scripts/lms/check-phase4-contract.test.mjs` | Retains all 39 existing tests and adds 55 controls for coherent activation, isolated/missing surfaces, malformed or unrelated approvals, unsafe projections, legacy drift and route admission. Synthetic activation modifies in-memory snapshots only. |
| `apps/backend/tests/helpers/lms-endpoint-runtime.ts` | Reuses the existing checker through a read-only Node subprocess. Adds the optional operation to route admission only after the full compatibility check succeeds; retains exact mounted/unmounted authentication and policy expectations and existing public exceptions. |
| `apps/backend/tests/served-operations.integration.test.ts` | Composes the same independently checked optional row into its operation map. The optional operation receives no pending/spec-only exemption. |
| `apps/backend/tests/contract-catalogue.integration.test.ts` | Removes only the independently validated optional operation path and response-envelope key from the historical compatibility view, when active. Existing schema equality and historical hashes remain in force. |
| `.planning/workstreams/lms/phases/06-student-journeys/06-10-SUMMARY.md` | Records this bounded implementation and verification handoff. |

With no active addition, the checker reports `testDetail: null`, 48 operations, 94 schemas and no pending implementations. Its positive activation fixture reports 49 operations and 95 schemas without modifying either historical ledger. The response envelope must reference the unchanged `LmsOnlineTestSafe`. The prepared descriptor expects `student-test`, entity resource `online-test` and parameter `testId`; both a literal parameter array and the existing correctly valued `TEST` constant are accepted. No predicate is registered by this plan.

## Verification

All commands below exited 0:

| Command | Result |
| --- | --- |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 94 tests passed; 0 failed, skipped, cancelled or todo. Includes all historical private/public and shell route declarations through the runtime reader, and mounted/unmounted synthetic detail admission. |
| `node scripts/lms/check-phase4-contract.mjs --contract` | Contract verified: 48 operations, 94 schemas, no addition, no pending implementations. |
| `pnpm --dir apps/backend exec tsc --pretty false --noEmit` | Passed. |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false --noEmit` | Passed. |
| `pnpm --dir apps/lms typecheck` | Passed. |
| `pnpm --dir apps/csrm typecheck` | Passed. |
| `pnpm --dir apps/lms lint` | Passed; semantic-style scan covered 648 files with 0 violations. |
| `git diff --check` | Passed. |

Targeted verification covers the changed compatibility reader and test-helper admission declarations. No server was started, no socket was bound and no network request was attempted. No full backend, LMS or CSRM unit/browser suite or performance suite ran. Backend has no lint script; its source and test typechecks are recorded above.

## Limitations

The implementation is ready for review, with live verification pending. Pure declaration checks do not prove actual Strapi boot, HTTP admission, writing release behaviour or signed-token application isolation. The selected integration and browser tests must run on the host before accepting the plan. Their absence is not recorded as a pass or a skipped critical test.

Backend compatibility tests now invoke the existing checker from the repository root; they require the checker source, the installed backend TypeScript package and the historical Git baseline already used by that checker. No new verifier, approval manifest or digest machinery was added. Historical schema comparisons are retained in full.

## Not run here

The environment cannot bind sockets or reach the network, and this run permits only non-emitting typechecks rather than backend build prerequisites. Run these selected commands from the repository root on the host. Run backend prerequisites before the serial integration selection. Run browser themes serially using their existing isolated build directories.

```sh
pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false

pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-student.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js

IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/scope-isolation.spec.ts --grep 'another application'

IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/scope-isolation.spec.ts --grep 'another application'
```

Do not start 06-11 as part of this verification handoff. Progress and completion remain for the reviewer to record after verification.

## Orchestrator verification (2026-11-13, macOS host)

`git log HEAD..main -- apps/backend` was empty before this backend-touching plan, so no merge was needed. The commands under "Not run here" were run serially on the host.

| Check | Result |
| --- | --- |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 94 passed, 0 failed, 0 skipped |
| `node scripts/lms/check-phase4-contract.mjs --contract` | contract verified; 48 operations, 94 schemas, `testDetail: null` (the approved addition is recognised but not active) |
| Backend build prerequisites (grading build, maintenance-switch refusal, source and test compilation) | clean |
| Backend integration, compiled, serial: `lms-endpoints-writing-student`, `authorization-matrix`, `served-operations`, `contract-catalogue` | 285 passed, 0 failed, 0 skipped |
| LMS typecheck, LMS lint, CSRM typecheck | clean |
| `scope-isolation.spec.ts --grep 'another application'`, OIDC journey fixture | edbright 2 passed; bproton 2 passed |

Nothing failed and nothing was changed in review. The diff was read: the checker accepts exactly one optional operation (`GET /api/v1/lms/online_tests/{testId}`, `lms/get-online-test`, `functionApi.tests.getOnlineTest` under `function.tests.tests`, Student only), requires all of its surfaces together once any appears, and reads the approval line, operator and date from the unmodified record. No file under `apps/backend/src`, no specification, catalogue or approval record changed.

Remaining limits:

- This plan activates nothing; the endpoint, specification entry, grant and Student pages arrive in 06-11 onward. STU-04 stays Pending.
- Full backend, CSRM and performance suites were not run; the selection above is the plan's targeted gate.

Delegated token use for this plan: 2.07M input (1.97M cached), 16K output.
