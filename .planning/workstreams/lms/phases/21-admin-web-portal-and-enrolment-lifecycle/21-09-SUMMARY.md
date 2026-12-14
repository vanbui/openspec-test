---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "09"
workstream: lms
status: in-progress
implemented_tasks: [1, 2, 3]
completed_tasks: [1, 2]
acceptance: tasks-1-2-host-verified-task-3-host-pending
date: "2026-12-08"
---

# 21-09 execution evidence

Tasks 1 and 2 are complete, host-verified and committed, as recorded in their acceptance sections below. Task 3 is implemented with backend tests written and static/pure validation; its host runtime acceptance remains pending. This run executes only Task 3. No commit, network call, socket bind, dependency/specification/generated declaration change, phase completion or requirement/progress increment was made. Do not start 21-10 from this handoff.

Preflight: the working tree was clean; the handoff, plan and 21-03 through 21-06 summaries were read before implementation. The local comparison `git log --oneline HEAD..main -- apps/backend` showed no divergent backend commits. Network reconciliation was unavailable under the operator's explicit restriction; no pull or history changes were attempted.

## Task 1 implementation

- Mounted `GET /api/v1/lms/admin/people`, `GET /api/v1/lms/admin/people/{personId}` and `PUT /api/v1/lms/admin/people/{personId}/learner_profile` through the exact application, FunctionAPI and Admin People scope policies. Existing learner history stays mounted.
- People eligibility is a learner profile, ACTIVE guardian link, or explicit LMS Tutor/Parent/Administrator Role. Registered source service accounts are excluded, including a service accidentally holding a learner profile. Search, Role and campus filters apply before both count and page; ordering is displayName then documentId. An exact normalized email with role=Tutor alone may return an active, unprotected, manual ordinary human candidate. Fuzzy/non-Tutor searches cannot search the shared directory; campus still narrows candidates.
- Explicit Person/PersonDetail constructors return only the approved identity summaries, named LMS Roles and allowed profile fields. Credentials, external subjects, source keys, arbitrary Role names, points and enrolment source do not escape. Learner detail opens use the retained centre-hour access-event hook.
- Profile updates validate the existing closed schema and explicitly refuse an empty profile; empty outer data also fails validation. The service locks and re-resolves the User and profile, rechecks source ownership/protection/status/service binding and both self personas, then checks the profile version. It updates only named profile fields through the Document Service. Campus changes touch no enrolment or family relation; legacy guardian strings grant no access.
- The existing request ledger binds replay to the stored profile target and canonical request. Admission/self/ownership checks run on replay before version checks. `LEARNER_PROFILE_UPDATED` and the change commit atomically; the event contains a resource summary and the trusted writer's target label, without copies of contact or other sensitive profile values.
- Added three 23-actor matrix rows before the ledger sort and a versioned profile-write fixture. Updated register expectations to 20 implemented / 29 pending Admin operations, plus a pending-operation mutation that still targets unimplemented work. Family and Tutor operations stay pending. No runtime inventory was hand-edited.

Files created: `apps/backend/src/lms/admin/people/reads.ts`, `apps/backend/src/lms/admin/people/profile.ts`, `apps/backend/tests/lms-admin-people.integration.test.ts`.

Files extended: `apps/backend/src/api/lms-learner-profile/{controllers,routes}/admin.ts`, `apps/backend/src/lms/scope/predicates.ts`, `apps/backend/tests/helpers/lms-endpoint-runtime.ts`, `apps/backend/tests/lms-authorization-matrix.integration.test.ts`, `scripts/lms/phase21-contract.mjs`, `scripts/lms/phase21-register.test.mjs`, `scripts/lms/check-phase4-contract.test.mjs`.

The existing descriptors, filters and raw-projection refusal already supply the required seams; no new generic projection or entity-manager guard was needed. No metadata lookup was added to the shared entity manager. Its existing unregistered-model handling and per-model caches remain intact; the CSRM matrix is still required on the host.

## Local checks

Commands are from the repository root. These results do not establish HTTP, database workflow, concurrency or PostgreSQL acceptance.

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | final pass |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | final pass |
| `pnpm --dir apps/csrm typecheck` | passed |
| `node scripts/lms/check-phase4-contract.mjs --register` | register loaded: 20 implemented / 29 pending; inventory explicitly unverified |
| `node scripts/lms/check-phase4-contract.mjs --contract` | **not passed**: `Phase 21 served row still pending admin-list-people`; strict acceptance awaits host inventory regeneration |
| `node --test scripts/lms/phase21-register.test.mjs` | 4 passed; includes each new route's policy mutation and later-task pending checks |
| `node --test --test-skip-pattern='Phase 21' scripts/lms/check-phase4-contract.test.mjs` | 118 passed; historical contract checks only, Phase 21 checks excluded |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='profile contract rejects' .tmp/tests-dist/tests/lms-admin-people.integration.test.js` | 1 passed; pure schema test only, no runtime boot |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js` | 1 passed; exact ledger/order/scope/actor metadata only, no HTTP boot |
| `git diff --check` | passed |

Initial compiles found a state identity type, list/detail return-union typing, a fixture's required grantsGeneration and an optional timestamp; these were corrected. The register test initially retained the old 17-operation count; corrected to 20 before its passing run. These failures were local implementation issues, not runtime evidence.

No specification or schema contract changed, so `pnpm --dir apps/csrm api:check` and `pnpm --dir apps/lms api:check` were not required or run. No socket-dependent test, Strapi boot, PostgreSQL test, inventory regeneration, full suite, browser test or configured delivery ran. The two named backend selections above execute only pure tests.

## Tests written; runtime proof pending

The new test file contains dual-dialect service coverage for eligibility/search/count/page ordering; exact email versus fuzzy/non-Tutor queries; profile DTO secrecy; both actual stored Administrator Role compositions refusing self with 409 and no state/event effects; other-person success; identity/family/enrolment preservation; replay and changed-body/target conflicts; stale versions; empty updates; missing campus; inactive/protected/source-owned targets; registered services; append rollback; and genuine parallel cross-actor profile writes.

Its HTTP tests cover safe wire schemas, cache policy, strict inputs and uniform target refusals, the candidate exception, protected/inactive/source-owned targets, both self actors, successful writes and exact grant narrowing through the Document Service. LMS-disabled requests use a separate disabled boot. The matrix adds ordinary Student/Tutor/Parent, copied grants, wrong-app, anonymous/inactive/source, absent grant and disabled cases. These are written and compiled, **not run**.

## Exact host continuation — Task 1 acceptance only

Stop other backend boots before source compilation, then compile once and run files serially. Dependencies are already present; no install or lockfile change is required.

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/csrm typecheck
```

First regenerate the served inventory through the prescribed runtime writer. Review its diff; it should add only these three mounted operations and preserve earlier operations and catalogue histories. Never hand-edit `served-operations.json`.

```sh
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs
node --test scripts/lms/phase21-register.test.mjs
```

Then run the exact reached backend selections, each command serially:

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-people.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-people.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/iam-ownership.integration.test.js
env -u IDAMBOX_SEED_LMS pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
env -u IDAMBOX_SEED_LMS pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.unit.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
env -u IDAMBOX_SEED_LMS pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-academic.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/contract-catalogue.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
```

PostgreSQL proof is also pending. Configure throwaway `IAM_PG_GATE_USER` and `IAM_PG_GATE_PASSWORD` securely without printing them. The named database must be disposable, never a normal database. Run these commands serially after the compilation above; skips are missing evidence.

```sh
export IAM_PG_GATE_DB=iam_pg_gate
export LMS_PG_GATE_DISPOSABLE_DATABASE=iam_pg_gate
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate up -d iam_pg_gate
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-people.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-people.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate stop iam_pg_gate
```

Review pending host results and update this summary before calling Task 1 accepted. The backend test helper already joins served Phase 21 rows into lmsLedger; no count assertion adds those rows a second time.

## Task 1 host verification (orchestrator)

Review: the People filter now excludes registered source service users (fails closed); the exact-email Tutor candidate exception admits only active, manual, unprotected human accounts and is still narrowed by campus, as the approved record says. One test-fixture fix: the source-owned user created in the HTTP People test no longer sets the server-owned `grantsGeneration` (the IAM identity guard refused it with `IAM_IDENTITY_FORBIDDEN`).

- Rebuild and compile; served inventory regenerated on the host (the three People operations plus the profile write now served); `check-phase4-contract.mjs --contract` verified; checker tests 146/146.
- SQLite, serial, TAP: CSRM `authorization-matrix` 289/289; `lms-authorization-matrix` 1333/1333; `lms-admin-people` 9 + 1 PostgreSQL skip (after the fixture fix); `lms-domain-people` 16 + 2 skips; `iam-ownership` 11/11; `lms-record-scope.unit` 27/27; `lms-record-scope` 17 + 3 skips; `lms-admin-audit` 13 + 1 skip; `lms-endpoints-academic` 13/13; `served-operations` 15/15; `contract-catalogue` 61/61; `lms-endpoints-contract` 96/96.
- PostgreSQL gate (disposable, throwaway credentials, container removed): `lms-admin-people` 15/15, `lms-domain-people` 32/32, `lms-record-scope` 34/34, `lms-admin-audit` 19/19; no skips.

Not reached: CSRM unit, E2E and performance (the change is LMS Admin People routes, services and the LMS People predicate; no shared writer, bootstrap or measured path). No suite ran in full.

## Boundaries and resume point

Task 1 is complete. Next: 21-09 Task 2 (guardian and centre consent operations under learner locks), then Task 3 (Tutor grant and revoke, Role/class inverse bypasses).


## Task 2 — guardian and centre consent operations

Scope: only “Adapt guardian and centre consent operations under learner locks”. Read the handoff, 21-09 plan and 21-03..21-06 summaries first. The initial working tree was clean; `git log --oneline HEAD..main -- apps/backend` found no divergent backend commits. No network reconciliation was attempted under the explicit network restriction. Task 1's host acceptance remains complete. Task 3 is not started, and no commit is made.

### Implementation and decisions

- Added `lms/admin/people/family.ts` and mounted get-family/link-guardian/revoke-guardian/record-consent in the existing learner-profile Admin router/controller, with the exact application, FunctionAPI and record-scope policies. Family uses an explicit approved DTO, all Phase 20 consent kinds, NOT_GIVEN for absent consent, named LMS Roles only and the existing hourly-open dedupe/retention hook. The legacy Strapi family wrappers remain registered for 21-10.
- The write service uses `runAdminRequest`, learner User/profile locks and re-resolves stored parties. Both self personas refuse as learner or resolved guardian before replay/version/mutation. Link resolves one exact normalized email to an active manual unprotected human, rechecks email under the guardian lock, conflicts uniformly for missing/ineligible identities, refuses student=guardian and duplicates, and creates no identity. Revoke resolves linkId back to its learner and guardian; consent checks the active guardians as well as the learner. Guardian identity locks are sorted.
- Parent is connected additively through the existing Document Service helper; other Roles survive. Revoke retains Parent and closes only its ACTIVE row; relink creates a fresh documentId. Revoked rows are never reactivated.
- Link/consent W is `learnerProfile.updatedAt` (available through get-person); revoke W is the stored link's `updatedAt` (available in Family.links). Portal changes advance the profile version. Legacy/Parent link/revoke/consent changes also advance that profile version, preventing a stale portal consent from overwriting a change made through another family surface. Revoke explicitly advances its link version. Parent consent recording takes the learner lock before version checks and rechecks current child admission inside it.
- Reused the existing family mutation services. A transaction-bound request-mutation context in `audit/replay.ts` lets them defer their legacy event only while the enclosing audited request is mutating; an admitted actor alone cannot suppress an append. The wrapper appends one v2 event with the actual IdamBox actor, LMS Administrator actorRole, stored target, reason/paper evidence, correlation and bounded safe changes, atomically with the domain mutation and Parent grant. Consent events preserve the before/after kind and status. CENTRE is server-selected; a fresh same-status centre verification updates the current recorder/via and appends its paper evidence, while legacy/Parent no-op behavior stays unchanged. No sensitive form/profile dump is added to events.
- Replay saves a bounded `guardianId` reference so a changed email owner cannot silently retarget admission. Stored eligibility/self checks run on retry before versions; digest conflicts remain enforced. No delivery is performed.
- Replaced the host-global family capability set with async-context authority bound to host, learner and transaction. Added database lifecycle and relation-manager guards for family/consent scalar, nested and inverse writes. The shared manager tolerates unregistered models (including plugin::upload.file) and caches per-model metadata, including misses. Existing provisioning/seed/family service capabilities continue through the same narrow learner scope.
- Added four 23-actor matrix rows before the ledger sort, with fresh versioned write fixtures. The helper already joins served Phase 21 rows into lmsLedger; counts do not add them twice. Register metadata is now 24 implemented / 25 pending Admin operations. The runtime inventory is unchanged and must be generated on the host; never hand-edit it. Specification and generated API declarations are unchanged.

Files added: `apps/backend/src/lms/admin/people/family.ts`, `apps/backend/tests/lms-admin-family.integration.test.ts`.

Files extended: learner-profile Admin routes/controllers; `lms/family/{links,consents}.ts`; `lms/model/family.ts`; `lms/register.ts`; `lms/audit/replay.ts`; `tests/helpers/{lms-admin-admission,lms-endpoint-runtime}.ts`; family-model and authorization-matrix tests; Phase 21 register metadata/tests and contract mutation test. Family reads are projected in the new Admin module; no changes to Parent read DTOs or legacy retirement are needed.

### Tests written

Dual-dialect service tests cover each of link/revoke/consent for both actual Administrator Role compositions as learner and guardian, asserting 409 SELF_ADMINISTRATION_REFUSED and unchanged Users/Roles/profiles/links/consents/events; corresponding other-person successes; additive Parent with another application's Role; fresh relink id; source-owned/inactive/protected/service/unknown identities; duplicates; stale versions; replay and changed body; admission on retry; safe DTOs; hourly open dedupe; refusal to suppress legacy evidence outside the request transaction; append rollback of all three writes; and genuinely parallel link, consent, revoke and mixed-operation requests. Existing model tests now also cover raw query, bulk, nested and entity-manager writes. A pure metadata test checks inverse set/connect/disconnect/null/deletion refusals and unregistered-model caching.

HTTP tests cover both self parties/personas, safe schemas/cache policy, malformed/missing targets, exact grants and Document Service grant narrowing, ordinary/source/wrong-app/copied-grant negatives, strict consent inputs, successful link/consent/revoke and a previously working guardian child API returning 404 after revocation. Disabled cases use their own boot. All runtime tests are written and compiled, not executed here. No source-owned fixture sets grantsGeneration or other server-owned identity fields.

### Local validation

Only static and explicitly selected pure tests run in this restricted session. No Strapi boot, HTTP/database workflow, socket-dependent test, PostgreSQL test, browser, inventory regeneration or configured delivery ran. No full suite ran. The exact final check results are recorded in the close-out below.

### Exact host continuation — Task 2 acceptance only

Stop backend boots before compilation, then compile once and run all backend files serially. Dependencies are already present; no install is needed. From the repository root:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/csrm typecheck
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/phase21-register.test.mjs scripts/lms/check-phase4-contract.test.mjs
```

Review the generated inventory diff: only these four newly mounted operations should move from specOnly to served, preserving prior operations/catalogue histories. Do not hand-edit `served-operations.json`.

Run the reached backend selections, one command at a time (matrix seed mode is deliberately unset):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-family.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-model.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/iam-ownership.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-people.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-people.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.unit.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/contract-catalogue.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
env -u IDAMBOX_SEED_LMS pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
env -u IDAMBOX_SEED_LMS pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
```

PostgreSQL remains mandatory. Configure throwaway IAM_PG_GATE_USER and IAM_PG_GATE_PASSWORD securely without printing them. Only the disposable named database may be used; skips are missing evidence. Run serially:

```sh
export IAM_PG_GATE_DB=iam_pg_gate
export LMS_PG_GATE_DISPOSABLE_DATABASE=iam_pg_gate
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate up -d iam_pg_gate
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-family.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-model.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-people.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-people.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate down
```

The shared entity-manager wrapper reaches every workstream's relation writes. Conservatively repeat the CSRM Phase 8 performance gate on the host with its unchanged budget:

```sh
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
```

Risk-table performance and other CSRM unit/E2E tests are not selected: no table/page/transport/result projection or role/grant evaluator changed. No LMS page/token/layout changes, portal retirement or export production-download probe are reached (21-22 owns the export probe). No specification change means `pnpm --dir apps/csrm api:check` and `pnpm --dir apps/lms api:check` are not required for this diff.

Resume: review this uncommitted Task 2 diff, regenerate inventory and obtain the host evidence above, then update this summary before accepting Task 2. Do not start Task 3 in this run. No Phase 21 completion or requirement/progress increment is claimed.


### Task 2 local close-out

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | final pass |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | final pass |
| `pnpm --dir apps/csrm typecheck` | passed |
| `node scripts/lms/check-phase4-contract.mjs --register` | register loaded: 24 implemented / 25 pending Admin operations; served inventory explicitly unverified |
| `node scripts/lms/check-phase4-contract.mjs --contract` | **not passed**: `Phase 21 served row still pending admin-get-family`; awaiting prescribed host inventory regeneration |
| `node --test scripts/lms/phase21-register.test.mjs` | 5 passed, including all four new routes' policy mutations |
| `node --test --test-skip-pattern='Phase 21' scripts/lms/check-phase4-contract.test.mjs` | 118 passed; historical checker only; Phase 21 checks deliberately excluded until inventory regeneration |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='family contract rejects|family relation guard skips' .tmp/tests-dist/tests/lms-admin-family.integration.test.js .tmp/tests-dist/tests/lms-family-model.integration.test.js` | final: 2 passed; schema and fake-host metadata/inverse guard only, no runtime boot |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js` | 1 passed; ledger/order/scope/actor metadata only, no HTTP boot |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='canonical digest input' .tmp/tests-dist/tests/lms-admin-replay.integration.test.js` | 1 passed; pure digest/reference validation only |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/role-change-recording-guard.unit.test.js` | 2 passed; static source scan and checker mutation only |
| `git diff --check` | passed |

Initial compiles caught a typed operation lookup, a never-return annotation, an unknown fixture timestamp and a generated User input type requiring grantsGeneration. These were corrected; the manual HTTP fixture omits server-owned fields and uses the existing typed boundary cast. The first pure inverse-guard test expected a framework-prefixed message while its fake translator intentionally returned the domain error; its assertion now checks the domain code, and the final selection passes. These are corrected local failures, not runtime evidence. Process-list inspection was denied by the sandbox; no process was killed and no socket-dependent command was attempted.

`iam-ownership.integration` uses its own explicit SQLite fixture; the PostgreSQL gate does not turn that test into PostgreSQL coverage. The family endpoint helper selects the configured disposable dialect, so its PostgreSQL command is included above. Required PostgreSQL family workflow and concurrency evidence remains pending.

No socket-dependent test, Strapi boot, served-inventory writer, network request, PostgreSQL test, browser run or full suite ran in Task 2. No specification/API declaration/inventory was hand-edited. Task 2 stays host-pending; Task 3 remains unstarted. Review the exact host checklist above before accepting this task.

## Task 2 host verification (orchestrator)

Review: family links and consents now change only under a transaction-bound capability with the learner locked, and a database guard refuses guardian-link and consent writes (deletes included) and inverse relation writes made without it, its inverse lookup cached per model. Admin requests record through the audited request transaction instead of the legacy append; Parent and legacy paths keep their own events and bump the learner profile's family version.

Fixes at review:
- Source (regression found on the host): the Parent consent handler re-admitted the Parent inside its transaction through membership resolution, which reads outside the transaction and deadlocked SQLite's single connection (knex pool timeout, 500 on `PUT` child consents). It now re-checks the caller's ACTIVE guardian link through the transaction, which keeps the "revoked link ends access" guarantee.
- Tests: `lms-endpoints-concurrency` still drove the legacy approval route retired in 21-08 (missed by 21-08's selection). That subtest now proves concurrent calls to the retired route are refused with no state change; portal approval concurrency, replay and rollback are proved in `lms-admin-lifecycle` and `lms-admin-replay`. `lms-admin-family` expected 404 after revoking a guardian's last link; Phase 20 behaviour is 403, because the Parent Role is removed and the function policy refuses first.

Host results, after the fixes where noted:
- Rebuild, compile, served inventory regenerated; contract verified; checker tests 147/147.
- SQLite, serial, TAP: CSRM `authorization-matrix` 289/289; `lms-authorization-matrix` 1425/1425; `lms-admin-family` 23 + 1 skip; `lms-family-endpoints` 9/9; `lms-endpoints-concurrency` 7 + 1 skip; `lms-family-model` 17 + 2 skips; `lms-family-enrolment` 7/7; `lms-family-admin` 7/7; `lms-domain-development-people` 16 + 3 skips; `lms-admin-contact` 18 + 1; `lms-admin-lifecycle` 10 + 1; `lms-admin-extensions` 3/3; `lms-admin-upgrade` 2 + 1; `lms-domain-model.unit` 14 + 1; `lms-admin-replay` 6 + 1; `lms-endpoints-contract` 96/96; `role-change-recording-guard.unit` 2/2; `lms-admin-people` 9 + 1; `lms-admin-audit` 13 + 1; `lms-domain-people` 16 + 2; `iam-ownership` 11/11; `lms-record-scope.unit` 27/27; `lms-record-scope` 17 + 3; `served-operations` 15/15; `contract-catalogue` 61/61; `lms-endpoints-academic` 13/13. Skips are the PostgreSQL cases.
- PostgreSQL gate (disposable, throwaway credentials, removed afterwards): admin family 43/43, family model 33/33, family endpoints 9/9, family enrolment 7/7, admin people 15/15, replay 11/11, audit 19/19, domain people 32/32, record scope 34/34, concurrency 14/14; no skips.
- CSRM `e2e/performance.spec.ts` (desktop): 25/25 within the Phase 8 budget (a second guard now wraps shared relation writes).
- Real-backend `admin-enrolment-decisions.spec.ts` (edbright, desktop and mobile) as the approval-time guardian-linking regression: 4/4.

Next: 21-09 Task 3 (grant and revoke only Tutor; close Role/class inverse bypasses).



## Task 3 implementation — host acceptance pending (2026-12-08)

Scope: only 21-09 Task 3. The handoff and 21-09 plan and 21-03 through 21-06 summaries supplied the Admin admission/audit/replay, inventory and matrix conventions. The working tree started clean. `git log HEAD..main --oneline -- apps/backend` found no local shared-backend divergence; remote reconciliation was unavailable under the explicit no-network restriction. No commit was made and 21-10 was not started.

- Mounted `POST /api/v1/lms/admin/people/{personId}/tutor_role` and its `/revoke` route with the exact application, FunctionAPI and Admin scope policies. Both accept only the existing closed W/reason schema and return the explicit safe Person DTO. No arbitrary Role id, roles array, identity edit or new API contract is exposed.
- `admin/people/tutor-role.ts` uses the request ledger and locks the stored target User before resolving the one non-birthright LMS Tutor Role and locking affected classes in documentId order. It rechecks active/manual/unprotected human eligibility, source-service ownership, both self personas and the stored version. Deciding reads use `host.db.query` in the transaction; no membership resolver is called there. Grant/revoke connects/disconnects exactly Tutor through the identity-owner Document Service boundary, preserving all other Roles and identity fields, the existing grant invalidation/60-second cache contract and Role change recording. User version advances monotonically. Replay re-admits the target before version handling.
- Revoke disconnects every current class Tutor link and appends one `TUTOR_ROLE_REVOKED` plus one correlated `CLASS_TUTORS_CHANGED` event per class, in the same transaction. A failure at a per-class append rolls back the User Role, all assignments, version and events. Regrant restores no class assignment. Audit payloads contain approved bounded scalar changes only.
- `model/tutor-authority.ts` closes raw query/bulk and entity-manager User.roles, Role.idamboxUsers, class.tutors and declared class inverse set/connect/disconnect/null/delete bypasses. It also checks a raw Role create/owner change that could otherwise attach Users before its LMS owner exists. Metadata lookup results, including unregistered-model misses (`plugin::upload.file`), are cached per model. Unrelated model writes take the cached no-op path. The existing seed class capability is reused for Tutor fixture/bootstrap links.
- Identity-owner validation still runs first. Only its accepted Document Service write receives the transaction-bound per-record Role persistence capability. Internal IAM/bootstrap/fixture calls retain their existing Document Service path. A request cannot receive that capability from Content Manager: an actual stored platform superuser may change Administrator standing, but ordinary Content Manager Tutor/Parent edits remain refused. The portal issues only the exact Tutor delta during its audited mutation. The family service issues only an additive, server-resolved Parent delta through a separate narrow writer; this preserves existing provisioning and family callers that grant Parent before creating the link. It adds no source-ownership override.
- The two exact Tutor write operations may target an existing candidate outside LMS standing. A server-selected operation in scope input restricts this exception to those writes; People reads retain their eligibility filter. The service performs its independent locked eligibility check. No request-body field selects this exception.
- Two 23-actor matrix rows were inserted before the final ledger sort. Their helper creates fresh targets and versioned request bodies. Served Phase 21 operations already join `lmsLedger`; no count adds them twice. Register expectations are now 26 implemented / 23 pending Admin operations. The strict inventory check remains pending until the host writer runs. No hand edit was made to `served-operations.json`.

New files: `apps/backend/src/lms/admin/people/tutor-role.ts`, `apps/backend/src/lms/model/tutor-authority.ts`, `apps/backend/tests/lms-admin-tutor-role.integration.test.ts`.

Extended: learner-profile Admin controllers/routes; identity write boundary; class seed membership capability; family additive Parent assignment; LMS model registration; scope predicates and policy; endpoint fixture helper; authorization matrix; Phase 21 register/status and checker mutation tests. The existing people/class domain rules remain in place; persistence authority is isolated in the new shared guard module instead of duplicating their checks.

### Task 3 tests written

The new dual-dialect test covers actual Administrator-only and combined Administrator/Tutor/Parent self-refusal for both operations with unchanged full snapshots and successful other-person counterparts; additive Roles and identity preservation; replay, changed digest, stale version and missing target; inactive/protected/source-owned/source-service refusals; raw/bulk/inverse/nested Role and class bypasses; CSRM and internal IAM positive controls; per-class append rollback; correlated cleanup events; regrant without assignments; cached effective grant admission before/after revoke; genuinely parallel same-request replay, competing versions and revoke versus an unmanaged class assignment. A future class assignment workflow must acquire the same User-before-class locks; no class assignment route is implemented in this task.

HTTP tests are written for ordinary Parent/copied-Admin/source-service/wrong-application/anonymous negatives, both self personas, closed inputs, foreign ids, exact FunctionAPI narrowing through the Document Service, safe Person schemas/cache headers, successful grant/revoke and a separately booted disabled-LMS case. Pure tests cover closed schemas, cached unregistered-model handling and inverse deltas, the operation-bound candidate exception and Content Manager versus internal IAM/platform-superuser Administrator authority. HTTP/database/SQLite/PostgreSQL tests are compiled only, not run here.

### Task 3 local validation

| Command | Result |
| --- | --- |
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | final pass |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | final pass |
| `pnpm --dir apps/csrm typecheck` | passed |
| `node scripts/lms/check-phase4-contract.mjs --contract` | **not passed**: `Phase 21 served row still pending admin-grant-tutor`; the host inventory regeneration below is required |
| `node --test scripts/lms/phase21-register.test.mjs` | 6 passed; exact-policy mutations for both new operations included; inventory expressly unverified |
| `node --test --test-skip-pattern='Phase 21' scripts/lms/check-phase4-contract.test.mjs` | 118 passed; historical checker only; full Phase 21 inventory acceptance is pending |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='Tutor contract\|Tutor relation guard\|Tutor candidate exception\|Role boundary keeps' .tmp/tests-dist/tests/lms-admin-tutor-role.integration.test.js` | 4 passed; schema/fake-host/scope tests only; no runtime boot |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/iam-write-discipline.unit.test.js .tmp/tests-dist/tests/role-change-recording-guard.unit.test.js .tmp/tests-dist/tests/lms-record-scope.unit.test.js` | 71 passed / 1 failed: only the production write-inventory 60-second timing assertion; forbidden-write inventory is empty; all Role recording and scope cases passed |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='production src writes' .tmp/tests-dist/tests/iam-write-discipline.unit.test.js` | isolated repeat: empty forbidden-write inventory, timing assertion failed at 82,698 ms |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js` | 1 passed; metadata/ledger only, no HTTP boot |
| `git diff --check` | passed |

The IAM write-discipline timing failure was compared with an isolated copy of committed HEAD production sources, restoring every modified source file and omitting the two new source modules, using the same compiled checker and existing dependencies. HEAD also produced an empty forbidden-write inventory and took 81,356 ms, already above the unchanged 60,000 ms budget. The temporary comparison source tree was removed after measurement; no dependency directory was moved. This is a reproduced pre-existing source-inventory performance failure, not a forbidden-write finding or a pass. Repeat the unchanged-budget unit test on the host and retain this baseline attribution if it remains over budget.

Initial compiles caught middleware union inference, the recursive Parent helper return annotation, the schema assertion call shape and the typed effective-grants reader boundary. These were corrected before the final compiler passes. No socket-dependent failure or pass is inferred from static validation.

### Exact Task 3 host continuation

Stop all backend boots before compiling, finish any review edits, and execute commands serially from the repository root. Dependencies are already installed; there is no dependency or lockfile change. Do not overlap source edits, compilers or backend test boots.

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/iam-write-discipline.unit.test.js
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/phase21-register.test.mjs scripts/lms/check-phase4-contract.test.mjs
```

Review the generated inventory diff: exactly `lms/admin-grant-tutor` and `lms/admin-revoke-tutor` should move from specOnly to served; preserve all prior rows and both catalogue histories. Never hand-edit `served-operations.json`. The 23 later Admin operations remain pending; do not run or claim the all-49 completion gate.

SQLite/real HTTP selections, each in a fresh serial process (the two effective-grant files explicitly disable LMS seeding):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-tutor-role.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/iam-ownership.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-effective-grants.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-effective-access.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-model.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-family.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-people.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-people.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-upgrade.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-class.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-development-people.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-membership.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-timetable-model.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-tutor-workspace.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-academic.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/contract-catalogue.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
env -u IDAMBOX_SEED_LMS pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
env -u IDAMBOX_SEED_LMS pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
```

PostgreSQL is required for the reached dual-dialect domain, workflow, rollback and concurrency tests. Configure throwaway `IAM_PG_GATE_USER` and `IAM_PG_GATE_PASSWORD` securely without printing them. Use only the disposable named database; skips are missing evidence. Run serially:

```sh
export IAM_PG_GATE_DB=iam_pg_gate
export LMS_PG_GATE_DISPOSABLE_DATABASE=iam_pg_gate
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate up -d iam_pg_gate
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-tutor-role.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-model.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-family.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-people.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-people.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-upgrade.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-class.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-development-people.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-timetable-model.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate down
```

`iam-ownership` remains its own SQLite-only fixture; setting a PostgreSQL environment flag would not make it PostgreSQL proof. Endpoint tests that select the configured disposable dialect are listed above. Preserve the source-owned-user fixture rule: no caller-supplied grantsGeneration or other server-owned identity fields.

The shared entity-manager and identity boundary changes reach CSRM authorization and measured shared writes. The CSRM matrix above and the unchanged Phase 8 performance gate are required:

```sh
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
```

Risk-table performance is not selected: no risk table, table API or risk projection changed. No page, token, layout, portal retirement, export/download or configured delivery path changed, so those browser/provider probes are not reached. The specification and generated declarations are unchanged: `pnpm --dir apps/csrm api:check` and `pnpm --dir apps/lms api:check` are not required for this diff. No backend/full CSRM/LMS suite ran, and no socket-dependent test, Strapi boot, network request, PostgreSQL test, browser run or served-inventory writer ran locally.

Resume only with review and the host verification above against this uncommitted Task 3 diff, then record acceptance here. Tasks 1 and 2 retain their accepted status; Task 3 remains host-pending. Do not start 21-10, advance phase/requirement totals or commit in this run.

## Task 3 host verification (orchestrator)

Review: the Tutor grant and revoke run as audited admin requests. They lock the target, then its classes in stable order, and recheck eligibility and self. They connect or disconnect only the one explicit LMS Tutor Role, and revoke detaches every class link with one linked `CLASS_TUTORS_CHANGED` event per class. The identity owner's Document Service path admits internal, bootstrap and fixture LMS Role writes. Content Manager requests get only platform-superuser Administrator changes. Raw query, bulk, nested and inverse `roles`, `idamboxUsers` and class `tutors` writes are refused without the bound capability. The family Parent grant goes through its own trusted write.

Fixes at review:
- Source (security, found by probing on the host): `registerLmsModel` runs in Strapi's `register()` phase, before database metadata loads. The new guard built its lifecycle model list from database metadata at that point and cached the empty result. It subscribed to no model and its relation wrapper returned early, so a raw `db.query(User).update({ data: { roles: null } })` stripped the Tutor Role while the whole first test selection passed. The subscription now reads the content-type schemas, and the runtime lookup keeps its per-model cache (misses included). A direct probe confirmed all four raw deltas are refused afterwards, and the guard's caching unit test passes.
- Source: linked admin event suffixes were letters-only (`^[a-z-]{1,40}$`), so the Tutor revoke's `class:<documentId>` suffix refused every revoke (`LMS_REPLAY_APPEND_FORBIDDEN`). The pattern is now `^[a-z0-9-]{1,64}$` (dedupe keys stay well under 255), and the suffix is `class-<documentId>`.
- Source: deleting a whole IdamBox User is the identity owner's decision and only removes access, so the Role guard no longer refuses it. Role deletion, class deletion with tutors, and raw relation edits stay refused.
- Tests: the guard, now live, refused direct class `tutors` fixture writes in `lms-endpoints-attempt-submit`, `lms-endpoints-progress`, `lms-endpoints-writing-tutor`, `lms-writing-queue` and `lms-writing-feedback-coordination`. They now use the seed membership capability, as their `students` writes already did. `role-change-recording` ruling 19 used an admin-panel Parent connect described as "the same call `assignParentRole` makes"; it now calls `assignParentRole`'s trusted path, because Content Manager may not grant LMS Roles other than Administrator.

Host results, after the fixes:
- Rebuild, compile, served inventory regenerated (two Tutor operations now served); contract verified; checker tests pass.
- SQLite, serial, TAP: CSRM `authorization-matrix` 289/289; `lms-authorization-matrix` 1471/1471; `lms-admin-tutor-role` 15 + 1 skip; `lms-admin-people` 9 + 1; `lms-admin-family` 23 + 1; `lms-family-model` 17 + 2; `lms-family-endpoints` 9/9; `lms-family-enrolment` 7/7; `lms-domain-people` 16 + 2; `iam-ownership` 11/11; `role-change-recording-guard.unit` 2/2; `role-change-recording` 10/10; `lms-record-scope` 17 + 3; `lms-record-scope.unit` 27/27; `served-operations` 15/15; `contract-catalogue` 61/61; `lms-endpoints-contract` 96/96; `lms-endpoints-concurrency` 7 + 1; `iam-scim-patch` 6/6; `iam-scim-lifecycle` 9/9; `iam-write-discipline` 13/13; tutors-fixture sweep: `lms-domain-class` 24 + 2, `lms-domain-development-people` 16 + 3, `lms-endpoints-attempt-submit` 11/11, `lms-endpoints-progress` 25/25, `lms-endpoints-writing-tutor` 14/14, `lms-membership` 9/9, `lms-timetable-admin` 8/8, `lms-timetable-model` 16 + 2, `lms-writing-feedback-coordination` 17 + 1, `lms-writing-queue` 6/6, `lms-enrolment-membership.unit` 5/5, `lms-release-projection.unit` 10/10, `lms-uat2-term.unit` 3/3, `lms-admin-lifecycle` 10 + 1, `lms-endpoints-enrolment` 32/32. Skips are the PostgreSQL cases.
- `iam-write-discipline.unit`: 42/43. The only failure is the production write-inventory 60-second timing assertion (88 s under host load), which also fails on committed HEAD; the forbidden-write inventory is empty.
- PostgreSQL gate (disposable, throwaway credentials, removed afterwards): Tutor role 24/24, admin family 43/43, family model 33/33, admin people 15/15, domain people 32/32, record scope 34/34, domain class 48/48, writing feedback coordination 34/34, timetable model 32/32, concurrency 14/14; no skips.
- CSRM `e2e/performance.spec.ts` (desktop): 25/25 within the Phase 8 budget, with the third shared relation-write guard live.

Plan 21-09 is complete. Next: 21-10 Task 1 (People list, Overview, profile and Tutor forms).
