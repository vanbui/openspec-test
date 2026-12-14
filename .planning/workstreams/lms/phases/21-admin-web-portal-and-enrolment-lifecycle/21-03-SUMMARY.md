---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "03"
workstream: lms
status: complete
completed_tasks: [1, 2, 3]
acceptance: host-verified
---

# 21-03 execution evidence

Scope: only Tasks 1–3 of 21-03, in order, without commits or dependency changes. Phase acceptance and later plans remain pending. The explicit local/host split applies to each task: local implementation and available tests precede the next task; missing host evidence is never a pass.

Preflight: `git status --short` was clean. `git log --oneline HEAD..main -- apps/backend` returned no divergent backend commits; no history or branch was changed. Read 21-01/21-02 summaries and the handoff. Preserve the contactPending growing-id-list warning for 21-23 and avoid double counting served rows already joined into lmsLedger. The prior host results are historical evidence, not this plan's acceptance.

## Task 1 — implemented; local checks passed; host acceptance pending

Added admitted IdamBox actors captured from the existing private grant and record-scope decisions, bound to the host. Administrative append capabilities bind exact data, operation, target, host and transaction, expire on return, and consume once. The stored actor must remain active. The writer derives time, role, source/target and bounded stored labels; only named scalar summaries, counts and delivery outcomes are accepted. Direct v2 append without a capability is refused. Existing legacy appends and approval keys retain their meaning; transaction failures propagate rather than querying inside an aborted PostgreSQL transaction. Added the reusable stored-person/email/guardian-party self-administration check for later locked services. Existing Document Service, database, bulk and relation guards remain in force; no operational domain-write bypass was added.

Files: `lms/audit/admin-context.ts`, `lms/audit/event-log.ts`, focused audit tests and policy-driven test admission helper; updated the earlier administrative model fixture to use admitted append. The helper drives real private policy slots through an isolated grant reader; it never forges an actor or bypasses the production writer.

Commands from repository root:

| Command | Result |
|---|---|
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | final pass; corrected the new private UID's generated-type mismatch |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | final pass; added the fixture's required grantsGeneration |
| `pnpm --dir apps/csrm typecheck` | passed |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js` | 7 passed, 0 failed, 1 PostgreSQL skip; SQLite loaded without an HTTP listener |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-people.integration.test.js .tmp/tests-dist/tests/lms-family-model.integration.test.js .tmp/tests-dist/tests/lms-admin-model.integration.test.js .tmp/tests-dist/tests/lms-domain-people.unit.test.js` | 43 passed, 0 failed, 5 PostgreSQL skips; serial files |
| `node scripts/lms/check-phase4-contract.mjs --contract` | staged pass, 1 served / 48 pending administrative operations |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | 142 passed |
| `git diff --check` | passed |

Host-pending Task 1 socket check:

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/iam-ownership.integration.test.js
```

Host-pending Task 1 PostgreSQL checks, each run serially after disposable gate configuration:

```sh
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-people.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-model.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-model.integration.test.js
```

Host configuration: set throwaway `IAM_PG_GATE_USER` and `IAM_PG_GATE_PASSWORD` without printing credentials; export `IAM_PG_GATE_DB=iam_pg_gate` and `LMS_PG_GATE_DISPOSABLE_DATABASE=iam_pg_gate`. Start `docker compose -f docker/docker-compose.yaml --profile iam-pg-gate up -d iam_pg_gate`; stop with `docker compose -f docker/docker-compose.yaml --profile iam-pg-gate stop iam_pg_gate` afterwards. Never use a normal database. Skips above are missing PostgreSQL evidence.

CSRM boundary: only LMS audit/model code changed, with no shared request transport, grants, bootstrap writer or measured CSRM path change. Mandatory CSRM typecheck passed; no CSRM browser/performance selection is reached. No full suite, browser layout, delivery service or export download probe ran. The export probe belongs to 21-22. No legacy surface retired.

Next: Task 2 only, persistent replay and safe outcomes; retain all host acceptance above as pending.

## Task 2 — implemented; local checks passed; host acceptance pending

Added `lms/audit/replay.ts` and focused dual-dialect replay tests. Canonical JSON digests bind actor/operation/requestId and target/body; no raw request is persisted. Existing event dedupe storage holds private request metadata with a bounded allowlist of reference/count/status outcomes. Created records/import results and export recipes can be reconstructed from references by later services. The actor-row no-op lock reserves SQLite's writer and serializes PostgreSQL contenders before reads. Services must recheck stored admission/self eligibility on every call, including replay, then perform version checks only when no replay exists. Unique-conflict recovery occurs outside the aborted transaction. Existing legacy approval keys and identity provisioning are unchanged; later approval services must retain that migration-aware lookup rather than treating a request key as permission to provision again.

Replay metadata attaches through a host/transaction/exact-event/single-use context and an issued-object marker. There is no metadata update bypass. Post-commit delivery executes only on the first committed request; an uncertain delivery stays unknown and cannot be resent on retry. Delivery results append a separate event and never overwrite the action. A crash between commit and send also cannot cause automatic resend. Later services own explicit fresh-request resend and export regeneration with current eligibility/release projection.

Commands:

| Command | Result |
|---|---|
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | final pass after adding the second actor fixture's displayName |
| `pnpm --dir apps/csrm typecheck` | passed |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-replay.integration.test.js .tmp/tests-dist/tests/lms-admin-audit.integration.test.js` | 13 passed, 0 failed, 2 PostgreSQL skips; genuine parallel SQLite requests, restart persistence, changed digest, actor/operation separation, admission-before-replay, replay-before-version, rollback and unknown delivery retry |
| `git diff --check` | passed |

Host-pending socket/concurrency regression and PostgreSQL proof:

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
```

Task 1 host gates remain pending. No new route/contract/grant or measured CSRM path changed during Task 2; the staged ledger remains 1 served / 48 pending. No full suites ran.

Next: Task 3 only, admitted safe audit/history reads, exact grant matrix rows, retained legacy read hook and retention boundaries.

## Task 3 — implemented; local checks passed; host acceptance pending

Installed `GET /api/v1/lms/admin/audit_events` through `function.admin.audit` and `GET /api/v1/lms/admin/people/{personId}/history` through `function.admin.people`, each with the existing app/authentication/grant/scope chain. New `lms/audit/reads.ts` validates exact queries, defaults to the last 30 days, caps ranges at 366 days, orders by occurredAt/documentId descending, and pages before learner-label lookups. History resolves a stored learner profile, selects its subject and explicitly linked enrolment targets, and refuses caller subject overrides. Admitted malformed/missing/foreign history targets have uniform 404 behavior; grant negatives remain refusals before target lookup.

Both responses use an explicit scalar AuditEvent projector, with no payload, dedupe key, replay digest/outcome, token or work fields. Archived target labels survive through the stored snapshot. Legacy actors display Strapi admin #id or System without inventing an identity. Unmapped legacy source targets use the existing event-log event identity in the DTO. Audit-list reads do not append; learner opens reuse the Phase 20 actor/learner/resource/centre-hour dedupe. The legacy read hook and all administration registrations remain installed for 21-23. Retention tests prove the strict 24-month boundary, repeat cleanup, non-open history preservation and subjectless centre-event preservation. Updated the privacy policy's table and Function visibility notes under the existing §9 approval.

Added the two 23-actor matrix rows, learner id fixtures and disabled-app administrator token selection. Staged implementation metadata now lists 3 served / 46 pending administrative operations. **The checked-in runtime inventory still lists 1 served / 48 pending until the host regeneration succeeds.** No inventory was hand-edited.

Regeneration dependency correction: test metadata helpers formerly loaded `--contract`, making regeneration impossible whenever a newly served row still appeared pending in the old inventory. Added explicit `--register` metadata loading. It validates the operation/schema/route/policy/catalogue register while explicitly reporting that served inventory is unverified. Normal `--contract` and `--complete` continue to enforce inventory drift; the latter remains reserved for 21-23. Added two focused tests showing that register mode still rejects route-policy and schema mutations, and strict mode still refuses missing inventory. This is metadata bootstrap, not runtime route evidence.

Commands:

| Command | Result |
|---|---|
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | final pass |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | final pass |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms api:generate` | passed; generated declaration has no diff |
| `pnpm --dir apps/lms api:check` | passed |
| `pnpm --dir apps/lms typecheck` | passed |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-skip-pattern='HTTP audit' .tmp/tests-dist/tests/lms-admin-audit.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js` | final: 17 passed, 0 failed, 2 PostgreSQL skips; the named HTTP test is explicitly excluded |
| `node --test scripts/lms/phase21-register.test.mjs` | 2 passed |
| `node --test --test-skip-pattern='Phase 21' scripts/lms/check-phase4-contract.test.mjs` | 118 passed; historical contract coverage only |
| `node scripts/lms/check-phase4-contract.mjs --register` | register loaded, 3 implemented / 46 pending; inventory explicitly unverified |
| `node scripts/lms/check-phase4-contract.mjs --contract` | refused stale inventory: Phase 21 served row still pending admin-get-learner-history; host-pending until regeneration, not a pass |
| `IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write` | attempted prescribed script; Strapi boot reached listen EPERM on 127.0.0.1. No inventory rewrite. Stopped the failed process; host-pending |

An initial audit selection stopped at module import because two metadata helper calls still used `--contract`; corrected both and recompiled before the passing final selection. The failed inventory run's socket-dependent failures are environmental missing evidence, not product passes. Its two non-socket checks passed, but do not establish inventory acceptance.

### Host continuation — exact commands

Run source/test compilation above first. Use the handoff's disposable PostgreSQL setup from Task 1; never print credentials or use a normal database. Run each file serially.

First regenerate and verify the inventory (required before the strict checker and contract-dependent tests):

```sh
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs
```

Then the socket/HTTP selections, all **host-pending**:

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-endpoints.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/contract-catalogue.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
pnpm --dir apps/csrm api:check
```

The focused HTTP test covers exact filters and date refusals, safe legacy actors, no recursion, hourly dedupe, malformed/missing/wrong-type/non-learner targets, secret absence and people-versus-audit grant separation. The full matrix adds both Admin personas, ordinary Student/Tutor/Parent, copied grants, wrong-app and source principals, anonymous/inactive and disabled-app negatives. The CSRM API check belongs to its owning workflow; review any generated diff, never silently accept it.

Task 3 PostgreSQL retention/audit and reached scope checks, also **host-pending**:

```sh
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.integration.test.js
```

Task 1/2 host checks remain required as listed above. Earlier Phase 20 failures retain their historical attribution; no unexecuted HTTP/PostgreSQL checks have been relabelled as passes.

Scope notes: no page/style/token change, legacy retirement, real-browser portal proof or configured external delivery is reached. No CSRM endpoint, shared grant query, transport, writer, bootstrap or measured request path changed; no new CSRM unit/browser/performance selection is reached beyond mandatory typecheck, CSRM HTTP matrix and owning API check. The policy adjustment is only in the LMS record-scope policy. No full backend/LMS/CSRM suite ran. The export production-download probe remains owned by 21-22.

Next: finish only 21-03 host acceptance and review its uncommitted diff. Do not execute 21-04 or mark Phase 21 complete.

## Final local close-out

All three tasks were implemented and locally checked in order; this SUMMARY was saved after each task before the next task started. Host acceptance remains pending. No commits, dependencies/lockfiles, generated declaration changes or 21-04 execution. No phase/requirement completion or plan-progress increment is claimed. The inventory regeneration script was used and could not bind its listener; `docs/references/served-operations.json` is unchanged and must be regenerated on the host before acceptance.

Additional final reached checks:

| Command | Result |
|---|---|
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js` | 1 passed; exact ledger/scope/projection/order and actor-row cardinality, no HTTP boot |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.unit.test.js .tmp/tests-dist/tests/lms-record-scope.integration.test.js` | 43 passed, 0 failed, 2 PostgreSQL skips; existing Student/Tutor/Parent admission/projection, both flag states and scope predicates retained |
| `git diff --check` | passed |

The last source/test compiles preceded the final audit/replay, matrix and scope selections; no backend source changed during or after those runs. All runs have exited, including the stopped socket-refused inventory process. New HTTP tests are compiled, not executed. The existing Phase 20 family hook is retained and awaits its named host regression. Review and host verification of this uncommitted plan is the sole next action.

## Host verification (orchestrator, 2026-12-07)

Review: the event writer, capability, replay and read modules match the approved record (§9 AuditEvent projection, P21-23/24/28/29/31). The two routes carry `idambox-app-enabled`, `idambox-function-api` with `{ application: 'lms', operation }` and `lms-record-scope`. The policy's 404 for admitted history targets applies only to a holder of the explicit LMS Administrator Role; every other caller keeps the ordinary refusal. Behaviour note: `appendLmsEvent` no longer re-reads a unique-key winner inside a transaction (PostgreSQL aborts it); inside a transaction the error now propagates and the caller's transaction rolls back. The concurrency selection below covers it on both dialects.

Orchestrator fixes (test fixtures only; no source change):
- `lms-admin-audit.integration.test.ts`: the HTTP fixture's learner had no learner profile in this runtime, so the history scope correctly refused them as not a learner (404). The fixture now ensures a profile, as the authorization-matrix fixture does.
- Same file: the grant-narrowing step updated the Role through `db.query`, which bypasses the grant-generation lifecycle, so cached grants still admitted the audit list. It now uses the Document Service, as other grant tests do; the audit list is then refused with 403.

All runs host, serial, compiled, `--test-reporter=tap`, `IDAMBOX_SEED_LMS=false` in the shell. PostgreSQL runs used a disposable tmpfs `iam_pg_gate` container with throwaway shell credentials and `LMS_PG_GATE_REQUIRED=true`; the container was removed afterwards.

| Check | SQLite | PostgreSQL gate |
|---|---|---|
| grading build, maintenance-switch refusal, backend `tsc` (src, tests) | passed | |
| `served-operations:write` (regenerated; diff: the two new rows served, their pending rows removed) | written | |
| `check-phase4-contract.mjs --contract` / checker tests | contract verified (3 served, 46 pending) / 142 passed | |
| `served-operations.integration` | 15/15 | |
| `lms-admin-audit.integration` | 13 passed, 1 skipped (PG) | 19/19 |
| `lms-admin-replay.integration` | 6 passed, 1 skipped (PG) | 11/11 |
| `lms-endpoints-concurrency.integration` | 7 passed, 1 skipped (PG) | 14/14 (second run; see below) |
| `iam-ownership.integration` | 11/11 | |
| `lms-domain-people.integration` | 16 passed, 2 skipped (PG) | 32/32 |
| `lms-family-model.integration` | 14 passed, 2 skipped (PG) | 28/28 |
| `lms-admin-model.integration` | 5 passed, 1 skipped (PG) | 6/6 |
| `lms-family-endpoints.integration` | 9/9 | |
| `lms-record-scope.integration` / `.unit` | 16 passed, 2 skipped (PG) / 27/27 | 32/32 |
| `lms-effective-grants.integration` | 1/1 | |
| `lms-authorization-matrix.integration` | 958/958 | |
| `authorization-matrix.integration` (CSRM, unchanged) | 263/263 | |
| `contract-catalogue.integration` | 55/55 | |
| `lms-endpoints-contract.integration` | 97/97 | |
| `pnpm --dir apps/lms api:check`, `pnpm --dir apps/csrm api:check` | clean, clean (no generated diff) | |

Intermittent, not caused by this plan: the first PostgreSQL run of `lms-endpoints-concurrency` failed 12/14. Its subtest "materialise and same/altered practice replays apply mastery once" found two question-set items after three parallel `POST /question_sets/materialize` calls (expected one). The rerun passed 14/14. The practice materialise path (`lms/practice/operations`) does not use the event log or any 21-03 module. This is a pre-existing intermittent PostgreSQL race in question-set materialisation, recorded for follow-up rather than fixed here.

CSRM performance: not re-run. The diff changes LMS-only modules and the LMS record-scope policy; no CSRM request path, grant query, transport, writer or bootstrap step that the Phase 8 spec measures changed. 21-01's run (25/25) remains the current evidence.

Not run: full backend and CSRM E2E suites (milestone close). No browser work is reached.
