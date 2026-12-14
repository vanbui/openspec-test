---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "15"
workstream: lms
status: complete
local_tasks: [1, "2a", "2b", 3]
completed_tasks: [1, "2a", "2b", 3]
remaining_tasks: []
host_verification: complete
updated: 2026-12-10
next: "plan 21-16"
---

# 21-15 execution record

Current scope: plan complete. Task 3 is host-verified (final section). The operator confirms Tasks 1, 2a and 2b are host-verified and committed as `b18a476e4`, `fa9e1c7f0`, `87e0c88cd`. Earlier pending statements below are historical. This run makes no commit and does not advance the phase or start plan 21-16.

Historical Task 1 record: Create safe candidates and enrolment-bound placement assignments. Implemented and locally checked; acceptance remains pending the host evidence below. Tasks 2 and 3 have not started. No commits, phase completion, requirement completion or plan-progress increment. Starting working tree was clean; `git log HEAD..main --oneline -- apps/backend` returned no missing shared-backend commits. No branch or dependency changes.

Read the plan's execution rules, constraints, operation ownership, approved operations record and the 21-05/21-03 summaries, including their host findings. No contract mismatch was found. The approved request/response shapes, content-type schemas, generated declaration and runtime served inventory are unchanged.

## Task 1 implementation

Files created:

- `apps/backend/src/lms/admin/placement/reads.ts`: paginated placement tests and assignments, with ENTRANCE/ONLINE, no module and valid subject-level restrictions in the database predicate before count/offset/limit. Typed filter references are resolved before reads; admitted malformed or missing/foreign references refuse uniformly with 404. Explicit projections omit questions, answers, scores, private person email, capability secrets and delivery actors. An unassociated historical null-purpose ENTRANCE assignment projects as ENTRANCE with null enrolment; it is never guessed to be PLACEMENT.
- `apps/backend/src/lms/admin/placement/service.ts`: exact-operation admitted actor, existing replay/version and enrolment/learner locks, transaction-bound self checks through `lockedLead`, matching test lock/recheck, approved active provisioned WAITLIST eligibility and own sign-in, unfinished-trial refusal, duplicate assignment/any-attempt refusal. Ordinary Document Service creation preserves the derived unique studentTestKey; one exact existing-row capability then binds purpose/enrolment in the same transaction. The enrolment's PLACEMENT transition, assignment relation and actor-attributed PLACEMENT_ASSIGNED event commit together. The event targets the request's enrolment. No submitted work is reset and no existing assignment is reassigned.
- `apps/backend/src/api/lms-online-test-assignment/routes/admin.ts` and `controllers/admin.ts`: exactly the three operations in the register's declared owner, with app-enabled → exact FunctionAPI → explicit administrative record scope. The enrolment-shaped POST lives with this API's controller because that is its existing operation ownership; no enrolment API route alias was added.
- `apps/backend/tests/lms-admin-placement.integration.test.ts`: dual-dialect candidates/assignment projections, exclusion before pagination, mismatched subject, unprovisioned/no-own-email/inactive learner, duplicate legacy assignment/submitted attempt, both self comparisons for both Admin personas and other-person successes, concurrent same-request replay and different-Admin assignment, no automatic send or contact claim, trusted event identity, append-failure rollback and raw database/relation-manager bypass probes. Boot and fixture setup are inside try/finally.

Files extended:

- `apps/backend/src/lms/enrolment/lifecycle.ts`: admit the placement assignment operation and placementAssignment relation through the existing exact-write lifecycle capability and association validation.
- `apps/backend/src/lms/register.ts`: admit only the exact transaction-bound assignment binding update and its relation persistence. Unmanaged single/bulk purpose/enrolment writes remain refused; array input is checked as well. The existing cached inverse lookup and unregistered-plugin behavior are retained. This uses an update capability after ordinary creation, so it does not bind a new row's documentId in beforeCreate.
- `apps/backend/tests/helpers/lms-endpoint-runtime.ts`: prepare a fresh approved waitlist and matching ENTRANCE/ONLINE test for the real matrix POST.
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts`: the three rows, before the existing ledger sort, with all 23 Admin-row actors. Includes ordinary Student/Tutor/Parent, anonymous, inactive, wrong-app CSRM bearer, disabled LMS, copied Role/source principal, explicit removal of the placement Function using the Document Service, and admitted malformed/missing/foreign path/filter/test references.
- `apps/backend/tests/lms-enrolment-association.unit.test.ts`: placement relation sides and declared inverse metadata, null/nested attach/update/delete refusal, plus unchanged unregistered plugin and CSRM passthrough.
- `scripts/lms/phase21-contract.mjs`: only list-placement-tests, list-placement-assignments and assign-placement advance to served. Phase 21 now has 40 implemented / 9 pending operations. Send-exam-link, revoke-placement and complete-placement stay pending.
- `scripts/lms/phase21-register.test.mjs`: updated staged counts and dedicated three-operation/exact-policy/remaining-pending assertions.

The model seams proposed in the plan already derive studentTestKey, forbid ordinary purpose/enrolment Document Service writes and declare PLACEMENT as an ENTRANCE purpose; `model/online-test.ts` and `model/attempt.ts` needed no change. Creation uses those existing rules. No testType or content-type change was introduced.

Contact interpretation follows approved §4: assignment records the lifecycle/audit decision, but send is separate and owns the placement operational contact evidence. Assignment retains existing pendingContacts and waitlistedAt and creates no token, send or fabricated family-contact result.

## Local evidence

Backend source edits and compilers were kept serial; no Strapi boot, socket test, inventory regeneration or PostgreSQL command was attempted. Local passing tests below do not establish runtime acceptance.

| Command | Result |
|---|---|
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | final pass |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | final pass, including new service/HTTP probes |
| `node --test scripts/lms/phase21-register.test.mjs` | 12 passed |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 142 passed; checker mutation tests, not live inventory evidence |
| `node scripts/lms/check-phase4-contract.mjs --register` | register loaded: 40 implemented / 9 pending; served inventory explicitly unverified |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms api:generate` | passed; no declaration diff |
| `pnpm --dir apps/lms api:check` | passed |
| `pnpm --dir apps/lms typecheck` | passed |
| `git diff --check` | passed |

Compiled pure guard/model selection (19 passed, no skips):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-enrolment-association.unit.test.js .tmp/tests-dist/tests/lms-enrolment-membership.unit.test.js .tmp/tests-dist/tests/lms-domain-online-test.unit.test.js .tmp/tests-dist/tests/lms-domain-attempt.unit.test.js .tmp/tests-dist/tests/lms-placement-cleanup.unit.test.js
```

Matrix metadata only (2 passed; neither HTTP test selected):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly|matrix ledger includes' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
```

Intermediate local failures were corrected: a missing closing route brace, the new query-index TypeScript type and the register test's previous 37/12 counts. Final source/test compilation and the 40/9 register assertions pass. No integration failure has been relabelled as a pass.

## Task 1 host continuation — all pending

Use the current exact diff. Compile before boot, stop all boots before any source edits, and run selected files serially. The inventory still reflects the prior 37 Admin operations; regenerate through the prescribed command, never by hand.

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
```

Review the regenerated inventory: exactly these three operations move from pending to served; preserve every prior operation and both catalogue histories. Do not run the all-49 `--complete` gate.

Required Task 1 integration and reached shared-guard/lifecycle/token regressions (all host-pending):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-admin-model.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-admin-withdrawal.integration.test.js .tmp/tests-dist/tests/lms-domain-online-test.integration.test.js .tmp/tests-dist/tests/lms-domain-attempt.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js .tmp/tests-dist/tests/lms-exam-link-mail.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
pnpm --dir apps/csrm api:check
pnpm --dir apps/lms api:check
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
```

CSRM matrix and Phase 8 performance proof are reached because the existing shared entity-manager relation guard is modified; keep its budget unchanged. The risk-table measured path, web layouts, player, real delivery/private-media carry-in and export production-download probe are not changed by Task 1. No full suite is required or claimed. The CSRM API check belongs on the host through its owning workflow; review any generated diff.

PostgreSQL: provision only the existing disposable gate, set `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD`, and matching `LMS_PG_GATE_DISPOSABLE_DATABASE` privately. Do not print credentials or use a normal database. With that environment configured, run:

```sh
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-admin-model.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-admin-withdrawal.integration.test.js .tmp/tests-dist/tests/lms-domain-online-test.integration.test.js .tmp/tests-dist/tests/lms-domain-attempt.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
```

The new dual-dialect placement file includes actual concurrent same-request and different-Admin assignment calls and append rollback. It holds no transaction open while a second asynchronous SQLite context waits for a query. Required PostgreSQL results cannot be replaced by SQLite success or an unconfigured-gate skip.

Next = "Task 1 host verification, then Task 2".

## Task 1 host verification (2026-12-10)

Host review made no source changes. It confirmed that the §13 self refusal runs in `lockedLead` under the row and learner locks, before any write, and that the shared entity-manager guard only gained a uid comparison evaluated for LMS models.

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, backend `tsc` (src and tests) | clean |
| Served inventory regenerated (`IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1`) | exactly `lms/admin-list-placement-tests`, `lms/admin-list-placement-assignments` and `lms/admin-assign-placement` move from pending to served |
| Unit: enrolment association 1, membership 5, online-test 7, attempt 3, placement cleanup 3 | all pass |
| `authorization-matrix.integration` (CSRM matrix, unchanged) | 289/289 |
| `lms-authorization-matrix.integration` | 1796/1796 |
| `lms-admin-placement.integration` (SQLite) | 10 pass, 1 PostgreSQL-only skip |
| `lms-exam-links` / `lms-admin-model` / `lms-admin-lifecycle` / `lms-admin-trial` / `lms-admin-withdrawal` | all pass (PostgreSQL-only cases skip on SQLite) |
| `lms-domain-online-test` / `lms-domain-attempt` / `lms-exam-redemption` / `lms-exam-link-mail` / `lms-record-scope` | all pass (PostgreSQL-only cases skip) |
| `lms-endpoints-contract` 96/96, `contract-catalogue` 61/61, `served-operations` 15/15, `lms-endpoints-concurrency` 9 pass, 3 PostgreSQL-only skips | pass |
| Disposable PostgreSQL gate (`LMS_PG_GATE_REQUIRED=true`, tmpfs container removed afterwards): `lms-admin-placement` (simultaneous assignment included), `lms-admin-withdrawal`, `lms-admin-trial` | 20/20 each, no skips |

Not run, with reasons: CSRM `performance.spec.ts`, because the guard change is a constant-time uid comparison reached only for LMS models, so no measured CSRM path changes, and the CSRM matrix is unchanged and green. `lms-endpoints-concurrency` on PostgreSQL was not run, because Task 1 adds no concurrency path to it; its placement race is proved in `lms-admin-placement` on PostgreSQL.

**Task 1 complete. Next: Task 2 (issuance, delivery and private media for authenticated Admin actors).**

## Task 2 split decision (2026-12-10)

Task 1 is complete, host-verified and committed (`b18a476e4`). The orchestrator split Task 2 at the contract gate: implement/test only **2a**, the already-approved `lms/admin-send-exam-link`; **2b** private exam-image runtime work waits for explicit operator approval of `docs/contract-gaps/lms-phase-21-exam-images.md`. Approved operations record §11 requires image evidence but does not approve a new operation. No contract, generated declaration, content-type schema, exam-token policy or image-send refusal changes are authorized in this run. Task 3 has not started. No commits are made and no phase/plan completion is claimed.

## Task 2a implementation

- `apps/backend/src/lms/admin/placement/service.ts`: assignment-versioned W send through the existing durable actor/request serialization. The primary event targets `placement` and the exact request assignment. Under enrolment/learner, assignment and test locks, recheck the stored reciprocal PLACEMENT association, APPROVED/PLACEMENT state, active own-email learner, ENTRANCE/ONLINE and matching subject; `lockedLead` applies both §13 self comparisons for both Administrator personas before issuance. Request append failure rolls back token issuance and send bookkeeping. Delivery happens only after commit; the durable primary unknown outcome never causes a replay to send again. A durable delivery event is the only evidence used to return `sent`; missing/unknown outcome projects safely as `failed`.
- `apps/backend/src/lms/exam/token-service.ts`: shared issuance preparation retains the clear token only in a mail closure. Placement preparation requires an exact authenticated operation and the existing transaction-bound Admin mutation admission. Legacy Strapi-admin issuance/revoke refuse any PLACEMENT or enrolment-bound assignment; existing unbound MODULE and historical ENTRANCE calls retain their behavior. Placement uses a locked assignment cooldown of 60 seconds (no existing send cooldown was implemented in the shared service); a new request inside that interval gets 429, while same-request replay bypasses issuance. Prior live capabilities expire on replacement, submitted attempts still refuse and the independent expiry/redemption rules remain unchanged. **The existing `testHasMedia` refusal is unchanged.**
- `apps/backend/src/lms/exam/capability.ts`: exact single-assignment `assignment-placement-send` write for `sentAt`/`sendCount`, with the existing host/transaction/object/one-use lifecycle checks. Strapi supplies framework `updatedAt`. IdamBox actor attribution belongs to the safe audit event; no IdamBox id is written into legacy Strapi-admin `lastSentBy`.
- `apps/backend/src/api/lms-online-test-assignment/{routes,controllers}/admin.ts`: mount only the approved POST with app-enabled → exact FunctionAPI → Admin record scope and strict existing envelope validation.
- `scripts/lms/phase21-contract.mjs` and `phase21-register.test.mjs`: only send-exam-link advances; register is 41 served / 8 pending Admin rows. Revoke/completion remain pending. Existing checker mutations already use export-results (still pending), so no checker mutation is tied to a newly served operation.
- Tests: extend `lms-admin-placement.integration`, `lms-exam-links.integration`, `lms-exam-redemption.integration`, `lms-exam-link-mail.integration`, `lms-exam-token.unit` and `lms-authorization-matrix.integration`. New `tests/helpers/lms-admin-exam-fixture.ts` creates decided states through admitted lifecycle/assignment services; matrix setup extends the existing lifecycle fixture path. Cover actual tokens, expiry, replacement/resume and withdrawal revocation, both sender personas and both self comparisons, stale assignment version, throttle, concurrent same-request replay/no second send, changed digest, unknown delivery/missing outcome append, request append rollback, stub/unconfigured/provider failure, safe events and response secrecy, MODULE caller compatibility and purpose crossing refusal, unchanged image refusal. New boots sit inside try/finally; no held-transaction SQLite probes are added.

Stub success projects as `not-configured` and produces a safe PLACEMENT_LINK_FAILED outcome, never a family-contact claim. Neither actual nor simulated exam delivery clears pending decision-contact tasks; password/exam sends are not verified enrolment-decision contact receipts under the existing contacts service.

### Task 2a local checks

Source edits, backend compilers and any selected compiled tests are serial. No Strapi integration boot, socket probe, served-inventory regeneration or PostgreSQL gate is attempted locally.

| Command | Result |
|---|---|
| Backend source `pnpm --dir apps/backend exec tsc --pretty false` | final pass |
| Backend tests `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | final pass |
| `node --test scripts/lms/phase21-register.test.mjs` | 12 passed |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 142 passed |
| `node scripts/lms/check-phase4-contract.mjs --register` | passed: 41 served / 8 pending; inventory explicitly unverified |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms api:check` | passed; declarations match specification |
| `git diff --check` | final pass |

An intermediate route-copy syntax error and a weak-type TypeScript diagnostic were corrected. Review caught Strapi's beforeUpdate timestamp replacement before runtime acceptance: the new capability now owns only send fields, leaving framework timestamps to Strapi. Final results below supersede intermediate compiler runs; no integration acceptance is inferred from compilation.

Pure token tests (10 passed, no skips; no Strapi boot):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-exam-token.unit.test.js
```

### Task 2a host continuation — pending

All integration tests below remain **host-pending**, as does served-operations regeneration. Build before boot; stop boots before editing source. Run the selected files serially. Do not run the all-49 `--complete` gate. The current checked-in inventory still records Task 1's 40 Admin operations; never edit it manually.

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js .tmp/tests-dist/tests/lms-exam-link-mail.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-admin-withdrawal.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/lms-domain-online-test.integration.test.js .tmp/tests-dist/tests/lms-domain-attempt.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
pnpm --dir apps/csrm api:check
pnpm --dir apps/lms api:check
```

Inventory review must show exactly `lms/admin-send-exam-link` moving from pending to served; preserve all prior operations and catalogue histories. The CSRM API check remains host-pending through its owning workflow. The scoped change does not modify any measured CSRM path, shared relation guard, web screen, export or private file transport, so no CSRM performance/browser run is added here.

PostgreSQL: privately configure the existing disposable gate variables `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE`; never print credentials or use an ordinary database. Required command:

```sh
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js .tmp/tests-dist/tests/lms-admin-withdrawal.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/lms-domain-online-test.integration.test.js .tmp/tests-dist/tests/lms-domain-attempt.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js
```

Required PostgreSQL evidence includes the new placement-send concurrent request replay and existing shared token/redemption locks. SQLite success and unconfigured PostgreSQL skips cannot replace it. No real provider delivery is attempted: the Resend integration exercises the platform wiring using a deterministic HTTP double.

Matrix metadata selection only (2 passed, no HTTP boot):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly|matrix ledger includes' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
```

## Task 2b approval record — documentation only

Created `docs/contract-gaps/lms-phase-21-exam-images.md`, status **Pending operator approval**, naming `csrm` and `lms`. It records the concrete absent route/policy/refusal gap, the exact proposed additive OpenAPI path item, header-only admission, exact documentId matcher, private ownership/expiry/revocation rechecks, MIME/no-store/error constraints, closed checker composition outside the 49 Admin rows, required tests and the condition for removing the image-send refusal after approval. Its Operator decision section is blank. No runtime image implementation or contract/generated/schema/policy edits were made.

**Task 2a local implementation/checks complete; runtime acceptance remains host-pending. Task 3 has not started. Changes remain uncommitted.**

Next = "Task 2a host verification; then stop at the lms-phase-21-exam-images operator gate; after approval, part 2b, then Task 3".

## Task 2a host verification (2026-12-10)

Host review found one test-only defect and fixed it in `tests/helpers/lms-admin-admission.ts`. The isolated admission reader returned a bare row for every target. The real record-scope rule needs a placement assignment's stored test to be online ENTRANCE with a student, so it correctly refused every send admission ("LMS record was not found."). The reader now gives placement-assignment targets that shape, following the existing guardian-link case. The services still recheck the stored assignment, enrolment, test and self target under the locks. No source change.

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, backend `tsc` (src and tests) | clean |
| Served inventory regenerated | exactly `lms/admin-send-exam-link` moves from pending to served |
| `lms-exam-token.unit` | 10/10 |
| `authorization-matrix.integration` (CSRM matrix, unchanged) | 289/289 |
| `lms-authorization-matrix.integration` | 1819/1819 |
| SQLite after the helper fix: `lms-admin-placement` 19, `lms-exam-links` 16, `lms-exam-redemption` 10, `lms-exam-link-mail` 2 | all pass (PostgreSQL-only cases skip) |
| `lms-admin-withdrawal` 10, `lms-endpoints-contract` 96, `contract-catalogue` 61, `served-operations` 15 | all pass |
| Disposable PostgreSQL gate, no skips: `lms-admin-placement` 38/38, `lms-exam-links` 31/31, `lms-exam-redemption` 20/20 | pass; container removed |

Not run, with reasons: CSRM `performance.spec.ts`, because no shared transport, policy, bootstrap or writer path changed (the exam capability and token service are LMS-only) and the CSRM matrix is unchanged and green.

**Task 2a complete. Stopped at the operator contract gate:** `docs/contract-gaps/lms-phase-21-exam-images.md` (Pending operator approval) proposes the token-scoped exam-image read `GET /v1/lms/exam/files/{fileId}` (`lms/get-exam-file`). After approval: Task 2b exactly as the record says (contract, declarations, checker, policy matcher, handler, media tests, then removal of the image-send refusal), then Task 3.

## Task 2b — local implementation; host verification pending (2026-12-10)

Operator approval is recorded in `docs/contract-gaps/lms-phase-21-exam-images.md` (878bb4773). Scope is Task 2b only; no commits or Task 3 work. Starting tree clean; shared-backend divergence check `git log HEAD..main --oneline -- apps/backend` returned no missing commits.

1. Added the approved OpenAPI path item verbatim as JSON. JSON comparison against HEAD after removing only `/v1/lms/exam/files/{fileId}` passes, including unchanged components, original exam operations and Admin rows. Both owning `api:generate` commands succeeded. CSRM `api:check` returns 1 solely for the expected uncommitted generated path/operation addition; both declaration regenerations were later confirmed byte-identical to their reviewed generated outputs. No generated diff has been staged or committed to make this HEAD-based check green.
2. Added `scripts/lms/exam-media-contract.mjs`, composed/subtracted this closed non-Admin delta in `check-phase4-contract.mjs`, and exposed its independent identity in the Phase 21 register. Added approval/transport/policy/spec and compatibility mutations in `check-phase4-contract.test.mjs`: 29 targeted tests passed. All 49 Admin rows remain unchanged (41 served / 8 pending). Full checker checks will be rerun against the final runtime sources.

Next = "Task 2b host verification, then Task 3". Strapi boots and PostgreSQL evidence remain host-pending.

### Task 2b implementation

- `docs/references/specification.json`: exactly the approved GET path item, no component, security-scheme, Admin-row or original exam change. Preserved existing file formatting. Both generated declarations (`apps/lms/src/lib/api/generated/schema.d.ts`, `apps/csrm/src/lib/api/generated/schema.d.ts`) contain only the added path and operation.
- `scripts/lms/exam-media-contract.mjs`: closed approved path, input, policy matcher and non-Admin row; validates approval, exact path item, binary MIME/error/cache headers, narrow route and admission, absence of FunctionAPI, and required live inventory. Subtracts only its path/input/route/inventory entries for historical comparisons. `check-phase4-contract.mjs` composes it separately and propagates the staged inventory flag; `phase21-contract.mjs` exposes the separate capability identity without altering the 49 rows. Checker and register tests cover approval, second/wrong path, methods, query/body/login/FunctionAPI/Admin additions, matcher, binding, MIME, binary schema, no-store/nosniff/errors/Retry-After and original envelope preservation.
- `apps/backend/src/policies/lms-exam-token.ts`: exact GET matcher with static case/single trailing slash behavior and a separately validated raw lowercase 24-character fileId. All four original entries and their normalization remain intact. Media query/nonempty-body transport validation precedes token lookup; repeated headers refuse and existing token/address limiting is reused. Shared strict input definition added in `http/schemas.ts`.
- `apps/backend/src/api/lms-online-test-attempt/routes/exam.ts`, `controllers/exam.ts`, new `lms/exam/files.ts`: app-enabled then header-only exam policy; assignment lock and stored token/assignment/student/test/window/expiry/revocation/submission recheck, followed by persisted question/passage/component ownership. Shared files require one eligible bound-test owner. Only PNG/JPEG/GIF/WebP MIME values reach a response. Existing namespace-bound local/signed private reader and byte limit feed a Koa stream; no URL redirect, original filename or storage metadata is returned. Fixed 404/503 errors suppress storage diagnostics. Cache-Control no-store and nosniff apply to media refusals and successes.
- `apps/backend/src/lms/exam/admission.ts`: adds the media operation type and samples the implicit current time after waiting for the assignment lock; explicit existing caller timestamps remain explicit.
- `apps/backend/src/middlewares/scim-request-logger.ts`: narrowly skips raw URL logging for the exam-media namespace (a rejected query may itself contain a credential) and retains no-store/nosniff even on router/app/transport refusals. All other request logging remains delegated as before. The new pure boundary test verifies this selection and exception headers.
- New `apps/backend/tests/lms-exam-media.integration.test.ts`: `bothEngines`, boot inside try/finally, local private storage in mkdtemp, real Admin-issued capabilities and exact bytes, shared and cross-test question/passage/component owners, unrelated/missing ids, inconsistent stored passage chain, MIME/SVG/header/key/provider/config/missing/oversized-storage refusals, exact case/slash/encoded-path/method behavior, anonymous/bearer/foreign tokens, actual query token, actual repeated headers and raw GET-body transport plus shared-schema body validation, expiry/replacement/revocation/submission/test binding/window checks, limiter unavailability/token/address budgets/Retry-After and response/event/log secrecy. PostgreSQL-only tests observe a real lock wait before changing ownership or token expiry, then prove the admitted read rechecks after release. These HTTP/lock tests are written and typechecked, **not executed here**.
- Only after writing the media tests, removed `testHasMedia`/`EXAM_HAS_MEDIA_MESSAGE` from the shared sender in `token-service.ts`; both placement and legacy issuance now permit image-bearing tests. All other guards remain. `lms-exam-links.integration.test.ts` changes only the two former refusal assertions to successful issuance.
- `tests/helpers/lms-endpoint-runtime.ts`, `lms-endpoints-contract.integration.test.ts`, `served-operations.integration.test.ts`, `contract-catalogue.integration.test.ts`, `lms-transport-contract.unit.test.ts`: consume the independently checked media row separately from the original four envelopes and 49 Admin rows. Catalogue compatibility removes just the new path before the historical digest. No live inventory was edited by hand. `tests/helpers/lms-admin-admission.ts` is unchanged.

The source/test edits and backend compilers were kept serial. No Strapi boot, sockets, live inventory regeneration or PostgreSQL command was attempted. The operator's explicit step 5 authorizes removing the image-send refusal after tests are written; runtime acceptance remains pending below, and Task 3 has not started.

### Task 2b local evidence

| Command | Result |
|---|---|
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed, including the new dual-engine media tests |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 201 passed, no skips |
| `node scripts/lms/check-phase4-contract.mjs --register` | passed; original four exam operations plus one separate media operation; 41 served / 8 pending Admin operations; live inventory explicitly unverified |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms typecheck` | passed |
| `pnpm --dir apps/lms api:generate` and `pnpm --dir apps/csrm api:generate` | passed; both declarations have only the new path and operation (82 added lines each) |
| `pnpm --dir apps/lms api:check` | passed; matches the local specification |
| `pnpm --dir apps/csrm api:check` | returns 1 for the expected uncommitted declaration addition only; its script regenerates then runs `git diff --exit-code`. Both regenerated files compare byte-for-byte with copies taken before running the checks. This is not reported as a clean HEAD-diff pass and was not hidden by staging/committing or modifying the check. |
| JSON comparison of current spec with HEAD after removing only the new path | passed; exact approved fragment, no other JSON delta; textual diff is 133 added lines only |
| `git diff --check` | passed |

Pure compiled tests (no Strapi boot):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-exam-token.unit.test.js .tmp/tests-dist/tests/lms-transport-contract.unit.test.js .tmp/tests-dist/tests/iam-scim-request-logger.unit.test.js
```

Final result: **22 passed, 0 failed, 0 skipped** (token/capability, exact media matcher/shared validation, media logging boundary, shared bearer/public contract and existing SCIM logger regression). Intermediate implementation failures were corrected: a schema object written with non-JSON property syntax (the checker extracts JSON), an accidental text replacement inside a storage error literal, the typed logger argument spread, and strict-inventory checking before Phase 21 mutation diagnostics. No integration result is inferred from these local passes.

### Task 2b host continuation — all pending

Build before boot and stop all boots before any source edits. Use this exact diff, serial selected files and the existing timeout. No dependency or lockfile change requires installation. First regenerate the inventory from a real boot, never by editing JSON:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
```

Review inventory changes: exactly `GET:/api/v1/lms/exam/files/{fileId}` / `lms/get-exam-file`, with no FunctionAPI, bearer auth strategy or user roles, added separately from the four original exam operations and 49 Admin rows. Preserve every previous operation, both catalogue histories and the 41/8 Admin stage. Do not run the all-49 `--complete` gate. A stale inventory is expected to fail strict validation until the real generator runs.

Required Strapi HTTP/contract/regression selection:

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-exam-media.integration.test.js .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js .tmp/tests-dist/tests/lms-exam-link-mail.integration.test.js .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js .tmp/tests-dist/tests/lms-endpoints-media.integration.test.js .tmp/tests-dist/tests/lms-domain-online-test.integration.test.js .tmp/tests-dist/tests/lms-domain-attempt.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm api:check
pnpm --dir apps/lms api:check
pnpm --dir apps/lms typecheck
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
```

The shared request logger is reached, so keep the CSRM matrix, existing logger regression and standard Phase 8 performance budget. No risk-register query, risk-table rendering, web page, player consumption, export or production download code changed; no risk-table-specific or export production probe is added. Plan 21-16 owns browser/player media support. Real delivery is not claimed by the deterministic mailer fixture.

PostgreSQL: privately configure the existing disposable gate's `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE`. Do not print credentials or target a normal database. With that environment configured, run:

```sh
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-exam-media.integration.test.js .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js .tmp/tests-dist/tests/lms-exam-link-mail.integration.test.js .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-domain-online-test.integration.test.js .tmp/tests-dist/tests/lms-domain-attempt.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
```

Require both SQLite and PostgreSQL media cases and the PostgreSQL ownership/token lock-wait probes to pass without skips. Host failures must be fixed and rechecked before Task 3. Preserve Task 1/2a host evidence above; this run makes no new runtime acceptance claim, no phase/requirement completion or progress increment, and no commit.

**Next: Task 2b host verification, then Task 3.**

## Task 2b host verification (2026-12-10)

The operator approved `docs/contract-gaps/lms-phase-21-exam-images.md` as written (`878bb4773`). The specification delta is exactly the one path, and both generated declarations are purely additive (82 lines each).

Host review made three test-only fixes and no source changes:
- `lms-endpoints-contract`: the route-count literal was raised from 70 to 71 for the one approved media read (the expected list already named it).
- `lms-exam-media`: the header disclosure check exempts the global `Content-Security-Policy` from the URL pattern (its directives legitimately list `https:` sources) and still checks every header, CSP included, for private identifiers.
- `lms-exam-media`: the raw-wire requests now send `Host` and an explicit `Content-Length`. Raw-array headers get neither automatically, and Node 24 refuses a request without `Host` before the application, so the "body refused" and "repeated header refused" cases were being answered by Node, not the exam policy.

The request logger change (`src/middlewares/scim-request-logger.ts`) was kept after review. On `/api/v1/lms/exam/files…` only, it sets `no-store`/`nosniff` around every outcome and does not log the raw URL, so a refused query token is never written to the request log. Every other path is unchanged apart from one regex test, so the CSRM performance spec was re-run.

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, backend `tsc` (src and tests) | clean |
| Checker `check-phase4-contract.test.mjs` + `phase21-register.test.mjs` | 201/201 |
| LMS `api:check` | clean |
| CSRM `api:check` | clean once the regenerated declaration is committed (it compares with the committed file) |
| Served inventory regenerated | exactly `lms/get-exam-file` added |
| `lms-exam-token.unit` 12/12 | pass |
| `authorization-matrix.integration` (CSRM matrix, unchanged) | 289/289 |
| `lms-authorization-matrix.integration` | 1819/1819 |
| `lms-exam-media.integration` (SQLite, after the test fixes) | 9 pass, 1 PostgreSQL-only skip |
| `lms-exam-links` 16, `lms-exam-redemption` 10, `lms-exam-link-mail` 2, `lms-admin-placement` 19, `lms-endpoints-contract` 96, `contract-catalogue` 61, `served-operations` 15 | pass |
| Disposable PostgreSQL gate, no skips: `lms-exam-media` 19/19, `lms-exam-redemption` 20/20, `lms-exam-links` 31/31 | pass; container removed |
| CSRM `e2e/performance.spec.ts` (shared request logger reached) | 25/25, no Phase 8 budget breach (5.5 min) |
| `lms-transport-contract.unit` | its HEAD-pinned inventory check passes only after commit; rerun after commit |

**Task 2b complete. Next: Task 3 (complete or revoke placement and integrate concrete lifecycle cleanup).**

## Task 3 — complete/revoke and concrete lifecycle cleanup (2026-12-10)

Implemented locally; runtime acceptance is **host-pending**. Starting working tree was clean. `git log HEAD..main --oneline -- apps/backend` returned no missing shared-backend commits. No commit, branch change, dependency change, contract change, generated declaration change, schema change, inventory write or phase-completion claim. The operator's Task 1/2a/2b host acceptance is the starting authority for this run.

### Files and behavior

- `apps/backend/src/lms/admin/placement/service.ts`: exact-operation revoke/complete services validate the existing shared request shapes. `runAdminRequest` retains the request target as the primary event target: revoke targets the placement assignment; complete targets the enrolment. `lockedLead` applies both §13 comparisons under enrolment/learner locks, including replays; any affected class is locked after the learner, then the current assignment. Recheck both relation directions, purpose, learner, active own sign-in and matching ENTRANCE/ONLINE subject-level. Complete requires the associated SUBMITTED attempt. Both decisions return PLACEMENT to WAITLIST, preserve the association/history and pending contacts, and never grant membership or select a class by score. Fresh duplicate decisions refuse; identical request replay returns its recorded outcome. Revoke expires that assignment's live tokens and records revocation in the same transaction as lifecycle/event writes; submitted attempts and results remain untouched.
- `apps/backend/src/lms/exam/capability.ts`: adds only the exact `assignment-placement-revoke` write capability (`revokedAt`), bound to host/transaction/assignment and consumed once. No fabricated Strapi-admin `revokedBy`; the trusted event attributes the IdamBox actor.
- `apps/backend/src/lms/enrolment/lifecycle.ts`: extends `writeLifecycle`'s operation allowlist only with these two existing operations. Existing association validators and Document Service, raw single/bulk database and entity-manager/inverse guards remain in force.
- `apps/backend/src/api/lms-online-test-assignment/routes/admin.ts` and `controllers/admin.ts`: both declared routes use app-enabled → exact FunctionAPI → record scope, strict input validation and existing safe DTOs. Complete remains in the assignment API owner declared by the register, despite its enrolment-shaped URL.
- `apps/backend/src/lms/admin/enrolments/reads.ts`: includes PLACEMENT_COMPLETED in action-response event selection, so complete returns only its actor/request-scoped event ids.
- `apps/backend/tests/helpers/lms-admin-exam-fixture.ts`: extends the existing admitted fixture with real issuance, start/submit, decision admission and row-bound state snapshots; can prepare a second enrolment for the same learner before assigning its separate test. No new target uid or isolated-admission-reader change is required.
- `apps/backend/tests/lms-admin-placement.integration.test.ts`: both decisions' optimistic versions, same-request concurrent replay, changed digest, duplicate transition, correct event target, no membership/contact changes, unchanged submitted work/tokens on completion, revocation after submission, append-failure rollback, none/in-progress/foreign/mismatched/revoked/inactive/offline eligibility, both Administrator personas × provisionedUser/normalized stored email self comparisons, and another-person success for every self case. Existing bypass probes now include scalar revocation and lifecycle writes through Document Service and raw update/updateMany, alongside assignment/enrolment relation-manager sides. Submitted placement DTOs expose status only and omit all score/maxScore/answer/token fields; no provisional or additional result projection was introduced.
- `apps/backend/tests/lms-admin-withdrawal.integration.test.ts`: reuses production `cleanupEnrolmentPlacement`/`revokeEnrolmentPlacement`, already integrated into withdrawal and transfer since 21-05. Tests both operations with unfinished and submitted issued capabilities, append rollback and a second enrolment for the **same learner**. Its assignment/token remain unchanged and its issued token actually starts/redeems after cleanup. Historical ENROLLED-with-unfinished-placement state is fixture-injected using metadata column names for the transfer cleanup case.
- `apps/backend/tests/lms-endpoints-concurrency.integration.test.ts`: dual-engine parallel HTTP duplicate completion and competing administrators; submit/send raced against revoke, withdrawal and transfer. Asserts version winners, final lifecycle, one attempt, submitted status, send bookkeeping, primary event count, contact effects and unaffected other-row token redemption. Every new boot is inside try/finally; no hold-a-transaction SQLite probe or raw-wire request was added.
- `apps/backend/tests/lms-authorization-matrix.integration.test.ts` and `tests/helpers/lms-endpoint-runtime.ts`: both operation rows with all existing actor expectations, admitted malformed/missing/foreign path refusals, exact Placement Function removal across all six routes and fresh eligible targets. Matrix decided attempt status uses the fixture's direct connection and metadata column names, not guarded operational writes.
- `apps/backend/tests/lms-record-scope.integration.test.ts`: completed/revoked placement retains no ordinary class/homework access.
- `scripts/lms/phase21-contract.mjs`, `phase21-register.test.mjs`, `check-phase4-contract.test.mjs`: only revoke-placement and complete-placement advance to served; all six placement rows now register. Total **43 served / 6 pending** Admin rows. The checker mutation tests retain `admin-export-results` as the pending operation. Served inventory/contract tests consume the register dynamically and need no hand-edited inventory or fixed-count changes.

The production 21-05 cleanup itself needs no modification: it already locks and rechecks the exact row association, expires/revokes only unfinished associated placement capability, and preserves submitted work. Contacts also need no production change: complete/revoke do not manufacture contact evidence or discard the existing backlog.

### Task 3 local evidence

Backend source/test compilation ran serially with edits stopped. No Strapi boot, HTTP integration test, live inventory regeneration or PostgreSQL gate was attempted here.

| Command | Result |
|---|---|
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed |
| `node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs` | 201 passed, no skips |
| `node scripts/lms/check-phase4-contract.mjs --register` | passed: 43 served / 6 pending; live inventory explicitly unverified |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms api:check` | passed; declarations match local specification |
| `git diff --check` | passed |

Pure guard/capability tests (21 passed, no skips):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-enrolment-association.unit.test.js .tmp/tests-dist/tests/lms-enrolment-membership.unit.test.js .tmp/tests-dist/tests/lms-placement-cleanup.unit.test.js .tmp/tests-dist/tests/lms-exam-token.unit.test.js
```

Matrix metadata only (2 passed; HTTP cases excluded by name):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly|matrix ledger includes' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
```

Intermediate typecheck failures were fixture-only: the exam controller context needed get/set/method/path, and an existing fixture uid needed the typed Document Service cast. Corrected before the final passing source/test compiles. No integration failure is relabelled as a pass.

### Task 3 host continuation — all pending

Run from the repository root with source edits stopped; compile before boot. Preserve the exact diff and run files serially. No dependency setup change is required.

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs scripts/lms/phase21-register.test.mjs
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-admin-withdrawal.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-admin-successors.integration.test.js .tmp/tests-dist/tests/lms-admin-model.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js .tmp/tests-dist/tests/lms-admin-audit.integration.test.js .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js .tmp/tests-dist/tests/lms-exam-link-mail.integration.test.js .tmp/tests-dist/tests/lms-exam-media.integration.test.js .tmp/tests-dist/tests/lms-domain-online-test.integration.test.js .tmp/tests-dist/tests/lms-domain-attempt.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm api:check
pnpm --dir apps/lms api:check
```

Review regeneration: exactly `lms/admin-revoke-placement` and `lms/admin-complete-placement` move from pending to served relative to the operator's accepted Task 2b inventory, with 43 Admin operations served. Preserve every prior operation, the separate exam-media operation and both catalogue histories. Do not hand-edit inventory or run the all-49 `--complete` gate. CSRM API check remains with its owning host workflow; review any unexpected declaration diff.

The exact Task 3 production diff changes LMS services, operation-specific routing/controllers, lifecycle admission and exam capability fields; it does not alter shared bootstrap/transport/policy/writer/entity-manager wrappers or the measured CSRM performance paths. CSRM authorization matrix is host-pending because routes/admission are reached. CSRM performance/risk-table E2E, web layouts/player proof, real delivery/private-storage production proof and the export production-download probe are not newly reached by Task 3. Plan 21-16 still owns the placement portal/player and operational retirement; prior accepted Task 2b media/delivery host evidence is retained.

Configure the existing disposable PostgreSQL gate privately with `IAM_PG_GATE_DB`, `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD` and matching `LMS_PG_GATE_DISPOSABLE_DATABASE`; never print credentials or use a normal database. Then run:

```sh
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-placement.integration.test.js .tmp/tests-dist/tests/lms-admin-withdrawal.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js .tmp/tests-dist/tests/lms-admin-model.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/lms-admin-trial.integration.test.js .tmp/tests-dist/tests/lms-admin-successors.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js .tmp/tests-dist/tests/lms-exam-links.integration.test.js .tmp/tests-dist/tests/lms-exam-redemption.integration.test.js .tmp/tests-dist/tests/lms-exam-link-mail.integration.test.js .tmp/tests-dist/tests/lms-exam-media.integration.test.js .tmp/tests-dist/tests/lms-domain-online-test.integration.test.js .tmp/tests-dist/tests/lms-domain-attempt.integration.test.js
```

SQLite success or an unconfigured PostgreSQL skip cannot satisfy the PostgreSQL concurrency gate. New dual-engine cases exercise actual parallel requests, replay, rollback and token isolation without holding SQLite's only connection while another context waits.

Next = "Task 3 host verification; then plan 21-16".

## Task 3 host verification (2026-12-10)

Host review made three test-only fixes and no source changes:
- `tests/helpers/lms-admin-exam-fixture.ts`: the `snapshot` helper populated the assignment's student, enrolment and test rows in full, so "assignment unchanged" also compared the lead's lifecycle, which completion (to WAITLIST), withdrawal and transfer are meant to change. It now keeps the assignment's own columns plus relation identities; the lead is still compared on its own as `lead`. This fixed the completion, withdrawal/transfer `submitted=true` and duplicate-completion failures.
- `lms-authorization-matrix`: the `admin-list-enrolments` campus-visibility check read only the default first page (25, newest first). The new placement rows prepare fresh leads, which pushed both fixture leads past it. The check now pages through the list with the same admitted request.

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, backend `tsc` (src and tests) | clean |
| Checker `check-phase4-contract.test.mjs` + `phase21-register.test.mjs`; `check-phase4-contract.mjs --register` | 201/201; clean |
| LMS and CSRM `api:check`; `git diff --check` | clean |
| Served inventory regenerated | changes only `lms/admin-revoke-placement` and `lms/admin-complete-placement`; all six placement rows now served |
| `authorization-matrix.integration` (CSRM) | 289/289 |
| `lms-authorization-matrix.integration` | 1865/1865 |
| SQLite: `lms-admin-placement` 34 (3 PostgreSQL-only skips), `lms-admin-withdrawal` 15 (2), `lms-endpoints-concurrency` 14 (4), `lms-record-scope` 18 (4), `lms-admin-lifecycle` 10, `lms-exam-links` 16, `lms-exam-redemption` 10, `lms-endpoints-contract` 96, `contract-catalogue` 61, `served-operations` 15 | pass |
| Disposable PostgreSQL gate, no skips: `lms-admin-placement` 68/68, `lms-admin-withdrawal` 30/30, `lms-endpoints-concurrency` 28/28, `lms-record-scope` 36/36 | pass; container removed |

**Plan 21-15 complete. Next: plan 21-16 (placement portal and ENTRANCE retirement with MODULE-only authoring).**
