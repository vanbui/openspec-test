---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "04"
workstream: lms
status: complete
completed_tasks: [1, 2, 3]
host_acceptance: verified
---

# 21-04 execution evidence

Scope: only this plan, Tasks 1–3 in order. No commits, dependency changes, later-plan work or legacy retirement. `git log HEAD..main -- apps/backend` returned no missing backend commits; the initial tree was clean. Existing 21-01..03 host evidence and carried-forward warnings remain authoritative. This run cannot bind sockets or reach PostgreSQL. Local implementation/check completion is separate from host acceptance; no phase progress or requirement completion is claimed.

## Task 1 — implemented and locally checked; host acceptance pending

Added actor-aware approval through the existing identity creation boundary and family workflow, target locks, exact-data transaction-bound lifecycle write and relation capabilities, CLASS membership versus WAITLIST without membership, self guards before replay, destination/version/duplicate checks, v2 decision audit and atomic pending contact. Added an `afterAppend` hook to `runAdminRequest` so the stored contact can reference the actual immutable decision event in the same transaction; failures roll back the entire request. Password delivery remains post-commit and replay does not resend. Family siblings serialize their guardian lookup on the family row. Legacy wrappers remain registered with real Strapi administrator identities; no fabricated admin id is used. Historical already-approved records refuse a fresh approval with 409 rather than provisioning again.

Added dedicated class/reference selectors with the existing exact policy chain, typed filters, safe Class/Ref projection and paging; added compiled HTTP coverage and three authorization matrix rows. Metadata now lists 6 implemented administrative rows / 43 pending. The runtime served inventory remains at its last host-verified 3 rows; it has not been edited by hand. New rows await real HTTP proof and host inventory regeneration.

Local commands/results:

| Command | Result |
|---|---|
| `pnpm --dir apps/backend grading:build` | passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | passed |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms api:generate` | passed, no declaration diff |
| `pnpm --dir apps/lms api:check` | passed |
| `pnpm --dir apps/lms typecheck` | passed |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js` | 7 passed, 0 failed, 1 PostgreSQL skip; parallel replay, CLASS/WAITLIST, both self actors by applicant email and stored linkage, changed request, historical refusal, append rollback, sibling/family approval and response schema |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js` | 1 passed; metadata only, no HTTP boot |
| `node --test scripts/lms/phase21-register.test.mjs` | 2 passed |
| `git diff --check` | passed |

Initial fixture failures corrected before the passing run: level.value was missing, whitespace made the stored email invalid, and new matrix rows needed ledger ordering. No product failure was relabelled as an environmental skip.

Host-pending socket checks (each exact command, serial):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-classes.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-enrolment.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/iam-ownership.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/contract-catalogue.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
```

Host-pending inventory regeneration, then strict contract and owning application checks:

```sh
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
node scripts/lms/check-phase4-contract.mjs --contract
node --test scripts/lms/check-phase4-contract.test.mjs
pnpm --dir apps/csrm api:check
```

PostgreSQL host configuration: export throwaway `IAM_PG_GATE_USER` and `IAM_PG_GATE_PASSWORD` without printing them, `IAM_PG_GATE_DB=iam_pg_gate`, `LMS_PG_GATE_DISPOSABLE_DATABASE=iam_pg_gate`; run:

```sh
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate up -d iam_pg_gate
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-people.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-family-enrolment.integration.test.js
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate down
```

All PostgreSQL checks are host-pending, including real parallel approval and sibling/family/consent exactly-once, identity collisions, self refusal and rollback. The prior intermittent PostgreSQL materialisation race remains attributed to its existing path. HTTP fixtures retain learner profiles; grant narrowing uses the Document Service. No full suite was run. No page or visual change, browser layout check or export production-download probe is reached (export remains 21-22). The IAM writer, SCIM, shared grant evaluator, CSRM endpoints/transport and measured CSRM request paths are unchanged; no additional CSRM unit/browser/performance selection is reached beyond its mandatory typecheck, authorization matrix and owning API check. Real configured delivery remains host UAT.

Additional local regressions (after Task 1 changes):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-domain-people.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-record-scope.unit.test.js
```

Results: 22 passed / 3 PostgreSQL skips, then 27 passed / no failures. Final source and test compiles passed after making admitted administrative malformed/foreign ids uniformly 404, with ordinary no-grant refusals unchanged. Class/reference ownership metadata names 21-04; later class writes remain pending. The sibling test also validates the complete approval response against the shared schema. No backend run is in flight.

Resume: Task 2 only, rejection, detail and shared contact builder. Host acceptance remains pending throughout this restricted run.


## Task 2 — implemented and locally checked; host acceptance pending

Added reject and enrolment-detail routes, safe detail/action projections and two authorization matrix rows. Rejection accepts only a pending applicant, provisions nothing, records a subjectless v2 decision plus bounded contact atomically, and uses the same persistent replay and locked self/version checks. Extracted the shared contact builder into `lms/enrolment/contacts.ts`; task time comes from the immutable decision event. Trusted database writes explicitly advance `updatedAt` so W protects subsequent mutations. Backlog 49→50 is allowed; 50/51 refuse before a decision. Existing unprocessed items remain intact.

Source compilation passed. The first test compile caught the missing explicit PENDING status in a typed HTTP fixture; corrected. The initial local run found a self-fixture counter problem (its applicant email no longer matched the stored administrator); corrected to read the stored email. Its rejection/replay/backlog/rollback cases and approval regression passed. Final src/tests compilation passed. The final service selection passed, as recorded below.

Metadata: 8 implemented / 41 pending; register mutation tests 2 passed. `node scripts/lms/check-phase4-contract.mjs --contract` refused the expected stale inventory (`admin-get-enrolment` still pending), not a pass. Inventory remains unchanged pending host regeneration.

Task 2 host-pending additions, after the Task 1 inventory recipe and source/test compiles:

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-contact.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-contact.integration.test.js
```

The contact file contains both non-socket service tests and a named HTTP test. The restricted run excludes `HTTP administrative`; the full file above is host-pending. PostgreSQL skips remain missing evidence. All Task 1 socket, catalogue, inventory and owning API checks remain pending. No page/UI change or shared measured CSRM path is reached by this task.

Final local commands/results:

```sh
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-skip-pattern='HTTP administrative' .tmp/tests-dist/tests/lms-admin-contact.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
```

Both compiles passed; services 14 passed, 0 failed, 2 PostgreSQL skips; HTTP explicitly excluded. Matrix metadata 1 passed. The write-version test proves a decision advances `updatedAt`. Rejection tests cover both self personas by stored applicant email and provisioned-user linkage, no identity creation, fresh versus replayed/stale requests, trimmed/bounded reason, 49/50/51 backlog and append rollback. Approval/family response regressions remain green after the builder extraction. No backend run is in flight.

Resume: Task 3 only, contact acknowledgement and password setup. All host acceptance remains pending.


## Task 3 — implemented and locally checked; host acceptance pending

Installed family-contact and password-setup routes, exact FunctionAPI/scope chains and two matrix rows. Both use `admittedAdminActor`, locked stored target/self checks and `runAdminRequest`. Contact checks the exact enrolment decision, current eligible guardian/adult/submitting contact, W and decision≤contactedAt≤now. Empty/known unsuccessful outcomes refuse without clearing a task. PHONE and IN_PERSON remove only their decision item and append immutable `FAMILY_CONTACT_RECORDED` evidence atomically. Contact-specific safe change fields retain decision id, channel, time and bounded outcome in the audit view. A revoked guardian cannot acknowledge a task or replay an earlier acknowledgement. Other pending items and earlier history remain intact.

EMAIL fails closed with CONTACT_SEND_NOT_VERIFIED: no existing delivery service issues a verifiable enrolment-decision email receipt. Stub, queued, password and exam mail cannot satisfy it. No sender, receipt type or notification system was invented. The supported completion paths are successful phone/in-person acknowledgement, as the approved record and UI contract specify. Configured decision-mail evidence remains unavailable, not a successful delivery claim.

Password setup retains existing eligibility, safe outcomes and one-minute throttle. It records a request before post-commit delivery, records a separate delivery outcome, and never clears contact. Availability does not reserve a send before commit, so append rollback leaves retry possible. A missing/unknown delivery outcome maps conservatively to the existing safe failed response and same-id retry never sends again. Legacy approval/password wrappers remain registered. No tokens or external subjects enter new events or responses. Action event ids are filtered to the admitted actor and operation to avoid mixing separate requests that reuse a UUID.

Initial Task 3 local selection:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-skip-pattern='HTTP administrative' .tmp/tests-dist/tests/lms-admin-contact.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/lms-enrolment-password-setup.unit.test.js
```

Build/refusal/compiles passed; 27 tests passed, 0 failed, 2 PostgreSQL skips; HTTP excluded. This includes both actors for contact/password self targets by applicant email and stored learner, successful other-person actions, single-item removal and unchanged other tasks, real decision/time checks, unverified email refusals, guardian revocation before action and replay, append rollback, throttle and an unknown post-commit delivery outcome with no duplicate transport invocation. The transport is deterministic test evidence, not real mail UAT.

Additional local checks:

| Command | Result |
|---|---|
| `node --test scripts/lms/phase21-register.test.mjs` | 2 passed |
| `IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-name-pattern='matrix is exactly' .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js` | 1 passed |
| `node --test --test-skip-pattern='Phase 21' scripts/lms/check-phase4-contract.test.mjs` | 118 passed; historical checker only |
| `pnpm --dir apps/csrm typecheck` | passed |
| `pnpm --dir apps/lms api:check` | passed |

Metadata now lists 10 implemented administrative rows / 39 pending. The runtime inventory still lists the last host-verified 3 / 46. No inventory row was manually rewritten; metadata/register validation is not HTTP acceptance. Never run the all-49 `--complete` gate for this partial phase.

Final regression selection (after final response/replay-code review corrections and explicit different-administrator races):

```sh
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap --test-skip-pattern='HTTP administrative|HTTP audit' .tmp/tests-dist/tests/lms-admin-contact.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/lms-enrolment-password-setup.unit.test.js .tmp/tests-dist/tests/lms-admin-audit.integration.test.js .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
```

Additional host-pending socket/PostgreSQL commands (in addition to every Task 1/2 host command):

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-endpoints-enrolment.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/authorization-matrix.integration.test.js
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/served-operations.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-audit.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-contact.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
IDAMBOX_SEED_LMS=false LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-replay.integration.test.js
```

All new HTTP handlers are compiled but unexecuted here. Real configured password delivery and the operational contact UAT remain host-pending; transport mocks do not establish them. The named full HTTP files exercise call/in-person completion, bad references/times, stale and self refusals. Host review must also confirm actual configured delivery; no decision-email service is available to prove EMAIL acknowledgement. Reuse the disposable database recipe above; never treat skips as PostgreSQL proof.

Result: final source/tests compiles passed; **45 passed, 0 failed, 4 PostgreSQL skips**. Both named HTTP groups were excluded. Different administrators race on one applicant with one provisioning/decision; different administrators approving siblings reuse one guardian. Password setup preserves an existing outstanding contact task, and a successful test transport whose outcome append fails is never invoked again on same-id retry. Audit capability/append/projection and persistent replay regressions passed.

Final review correction: approval audit changes now retain class, academic period, subject-level, campus and learner references, so placement is traceable in the event rather than relying on the current enrolment. The actor/operation-filtered action projection is also exercised locally. After this last source/test edit, both compiles and the targeted lifecycle file were run again:

```sh
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
```

Result: both compiles passed; 8 passed, 0 failed, 1 PostgreSQL skip. No source or tests changed afterwards. No backend test, compiler or server remains in flight.

## Close-out and host continuation

All three tasks were implemented and locally checked in order, with this SUMMARY saved before advancing from each task. **Plan/phase acceptance is pending**, not a complete gate. No commit, dependency/lockfile change, generated declaration diff, runtime inventory rewrite, operational retirement, UI work or 21-05 execution. Progress totals and requirement completion remain unchanged.

Created: `src/lms/enrolment/lifecycle.ts`, `contacts.ts`, `src/lms/admin/classes/reads.ts`, class admin routes/controllers, and `lms-admin-lifecycle`, `lms-admin-contact`, `lms-admin-classes` integration tests (all under `apps/backend`). Adapted existing approval/family/password helpers, enrolment admin reads/routes/controllers, people/relation guards, LMS target refusal policy, audit capability/payload/replay seams, matrix fixtures/rows, password unit tests and the staged register/checker tests. The existing IAM writer, Strapi boundary and legacy wrappers remain authoritative.

The sole next action is review and host verification of this uncommitted 21-04 change set. Run the exact host commands above, with **inventory regeneration before strict inventory/contract checks**:

```sh
IDAMBOX_SEED_LMS=false SERVED_OPERATIONS_WRITE=1 pnpm --dir apps/backend served-operations:write
```

This regeneration is **host-pending and was not attempted in this run** because its Strapi listener cannot bind here. Socket selections, real configured delivery and PostgreSQL acceptance remain pending. For the reached queue/contact regression, also run on the host:

```sh
IDAMBOX_SEED_LMS=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 --test-reporter=tap .tmp/tests-dist/tests/lms-admin-enrolments.integration.test.js
```

Run real configured password delivery only against a host-owned test learner, then verify its inbox and repeat the identical request to establish no duplicate delivery. A concrete host HTTP recipe follows; the host supplies `LMS_BASE_URL`, `LMS_ADMIN_BEARER` and `LMS_ENROLMENT_ID` for that test learner. Do not substitute mocked transport results for inbox evidence.

```sh
curl --fail-with-body --silent --show-error -H "Authorization: Bearer ${LMS_ADMIN_BEARER}" "${LMS_BASE_URL}/api/v1/lms/admin/enrolments/${LMS_ENROLMENT_ID}" -o /tmp/lms-enrolment-before.json
node -e 'const fs=require("node:fs"),crypto=require("node:crypto"),value=JSON.parse(fs.readFileSync("/tmp/lms-enrolment-before.json","utf8"));fs.writeFileSync("/tmp/lms-password-setup-request.json",JSON.stringify({data:{expectedUpdatedAt:value.data.updatedAt,requestId:crypto.randomUUID()}}));'
curl --fail-with-body --silent --show-error -X POST -H "Authorization: Bearer ${LMS_ADMIN_BEARER}" -H "Content-Type: application/json" --data-binary @/tmp/lms-password-setup-request.json "${LMS_BASE_URL}/api/v1/lms/admin/enrolments/${LMS_ENROLMENT_ID}/password_setup"
curl --fail-with-body --silent --show-error -X POST -H "Authorization: Bearer ${LMS_ADMIN_BEARER}" -H "Content-Type: application/json" --data-binary @/tmp/lms-password-setup-request.json "${LMS_BASE_URL}/api/v1/lms/admin/enrolments/${LMS_ENROLMENT_ID}/password_setup"
```

This live recipe is host-pending. Actual successful phone/in-person communication and recorded acknowledgement remain operational host UAT; the compiled HTTP/service tests establish request behavior only. EMAIL acknowledgement remains refused without a verified decision-email service receipt. No export download probe or browser layout proof is claimed.

Final local `git diff --check` passed. Only 21-04 host acceptance is next; do not start 21-05 or mark Phase 21 complete.

## Host verification (orchestrator, 2026-12-07)

Review: the seven routes (`lms/admin-get-enrolment`, `-approve-enrolment`, `-reject-enrolment`, `-record-family-contact`, `-resend-password-setup`, `-list-classes`, `-get-references`) carry `idambox-app-enabled`, `idambox-function-api` with `{ application: 'lms', operation }` and `lms-record-scope`. The lifecycle write capability (`lms/enrolment/lifecycle.ts`) is bound to one actor, operation allowlist, row id, exact data object and transaction, and is consumed once; its relation pass needs the consumed capability in the same transaction. Mutations go through `runAdminRequest`, so replay precedes the version check and the audit append shares the domain transaction. The record-scope 404 for admitted administrative targets now covers every Admin descriptor, still only for the explicit LMS Administrator Role. No orchestrator code changes were needed.

All runs host, serial, compiled, `--test-reporter=tap`, `IDAMBOX_SEED_LMS=false` in the shell; PostgreSQL on a disposable tmpfs `iam_pg_gate` container with throwaway shell credentials and `LMS_PG_GATE_REQUIRED=true`, removed afterwards.

| Check | SQLite | PostgreSQL gate |
|---|---|---|
| grading build, maintenance-switch refusal, backend `tsc` (src, tests), `apps/csrm typecheck` | passed | |
| `served-operations:write` (seven rows served, their pending rows removed) | written | |
| `check-phase4-contract.mjs --contract` / checker and register tests | contract verified (10 served, 39 pending) / 144 passed | |
| `served-operations.integration` | 15/15 | |
| `lms-admin-lifecycle.integration` | 8 passed, 1 skipped (PG) | 16/16 |
| `lms-admin-contact.integration` | 18 passed, 1 skipped (PG) | 35/35 |
| `lms-admin-classes.integration` | 1/1 | |
| `lms-admin-enrolments.integration` | 5/5 | |
| `lms-admin-audit.integration` | 13 passed, 1 skipped (PG) | 19/19 |
| `lms-admin-replay.integration` | 6 passed, 1 skipped (PG) | 11/11 |
| `lms-endpoints-enrolment.integration` | 31/31 | |
| `lms-family-enrolment.integration` | 7/7 | |
| `lms-enrolment-password-setup.unit` | 3/3 | |
| `iam-ownership.integration` | 11/11 | |
| `lms-domain-people.integration` | 16 passed, 2 skipped (PG) | 32/32 |
| `lms-endpoints-concurrency.integration` | 7 passed, 1 skipped (PG) | 14/14 |
| `lms-endpoints-public.integration` | 27 passed, 3 skipped (PG) | 32/32 |
| `lms-record-scope.unit` / `.integration` | 27/27 / | 32/32 |
| `lms-authorization-matrix.integration` | 1119/1119 | |
| `authorization-matrix.integration` (CSRM, unchanged) | 263/263 | |
| `contract-catalogue.integration` | 55/55 | |
| `lms-endpoints-contract.integration` | 97/97 | |
| `pnpm --dir apps/lms api:check`, `pnpm --dir apps/csrm api:check` | clean, clean (no generated diff) | |

Not run, by rule: the live password-setup delivery to a real inbox. The brief forbids real delivery-provider calls; delivery is proven against the stubbed provider in the compiled tests (one send per request identity, unknown outcomes never resent). Live inbox evidence and phone/in-person acknowledgement belong to the operator's Phase 21 UAT.

CSRM performance: not re-run. The diff reaches LMS-only modules, LMS routes and the LMS record-scope policy; no CSRM request path, grant query, transport, writer or bootstrap step that the Phase 8 spec measures changed. 21-01's run (25/25) remains the current evidence. Not run: full backend and CSRM E2E suites (milestone close). No browser work is reached.
