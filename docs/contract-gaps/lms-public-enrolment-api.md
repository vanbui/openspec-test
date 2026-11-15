# Phase 4 lms-public-enrolment-api: proposed delta

Status: pending whole-batch approval. No implementation is authorized.
Affected workstreams: **csrm, lms, iam**.

lms receives only the operations and changes specified here. csrm retains its routes, grants, identity and release behavior; its generated shared types gain additive LMS declarations in 04-02. iam retains identity ownership and existing provisioning callers; the only identity seam change is the explicitly reviewed create-only approval intent in 04-15. All other iam behavior is NO_CHANGE.

Compatibility: additive content routes with explicit security; no legacy access alias, generated CRUD, third application Role or source numeric identifiers. Existing platform schemas, accepted Phase 3 records/controls and CSRM catalogues remain byte-identical. Lists filter before count/page/aggregate. All denied requests leave domain records, audit events, jobs, provider calls and private bytes untouched (the public limiter may consume its own abuse budget).

Rollback: the orchestrator can restore the pre-plan code and reviewed shared-contract/generated-type pair together after stopping affected writes. Retain persisted attempts, submissions, profiles and audit history; never delete identity accounts or rewrite history as a rollback. Pause traffic before reversing a schema or uniqueness constraint and preserve a restricted backup. Recovery must reconcile committed domain/audit state and retry keys before resuming. Material amendments return to whole-batch review.

Tests: each task below owns its exact automated command. These are future required proofs, not results. Real HTTP exercises admission, grant, complete parent scope, recursive projection and refusal side effects; SQLite and PostgreSQL concurrency proofs are mandatory before completion. Every plan's backend suite is owned by the orchestrator; the full standing gate is owned by 04-17. Historical exceptions are not waivers.

## 04-13: exact path and task ownership

### Task 1: Register only the reviewed private infrastructure type

- `apps/backend/src/api/lms-public-rate-limit-bucket/content-types/lms-public-rate-limit-bucket/schema.json`
- `apps/backend/src/lms/model/uids.ts`
- `apps/backend/tests/lms-domain-model.unit.test.ts`

Proposed delta: Implement P4-02/P4-18/P4-20. Before limiter HTTP work, add exact private bucket schema and UID/schema path to frozen registry. Model test preserves exact historical30 domain types plus one separately approved infrastructure UID, total31; original two components unchanged. Assert bucket exact attributes/privacy/no CRUD/draftAndPublish:false and lms_ collection. Preserve existing JDL except approved requestKey; record infrastructure bucket's JDL exclusion, not a competing business entity. Extra UID/path/identity field still fails. Initial batch names all three paths and these exact amendments; accepted Phase3 records/controls stay unchanged.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-model.unit.test.js .tmp/tests-dist/tests/lms-domain-boot.integration.test.js
```

### Task 2: Rate-limit public campus reads through shared database storage

- `apps/backend/src/lms/public/limiter.ts`
- `apps/backend/src/api/lms-campus/routes/public-selection.ts`
- `apps/backend/src/api/lms-campus/controllers/public-selection.ts`
- `apps/backend/tests/lms-endpoints-public.integration.test.ts`

Proposed delta: Implement P4-05, P4-06, P4-18, P4-20. Lead with GET public/campuses and public/classes end to end using private infrastructure bucket (no generated CRUD) and generic selection projection. Use the exact schema from Task1 with bucketKey unique,count,windowStart,expiresAt; built-in HMAC of socket IP/route-window, never raw IP. Shared read budget60/min/IP; form budget5/15min/IP and normalized contact3/hour, atomically claimed across processes on both engines. Integer Retry-After, bounded cleanup expires+24h, fail-closed store errors. Server HMAC secret required outside test/dev, no persisted secrets. Default use TCP peer; only configured exact trusted-peer allowlist enables one-hop forwarded address, wildcard/leftmost trust denied. Create real read/limiter tests in this task; public selection handlers expose only labels/documentIds and no roster/link/contact/assessment. No public permissions beyond explicit routes.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-public.integration.test.js
```

### Task 3: Bound form bodies before parsing and prove shared limiter behavior

- `apps/backend/src/middlewares/lms-public-body.ts`
- `apps/backend/config/middlewares.ts`
- `apps/backend/tests/lms-endpoints-public.integration.test.ts`
- `apps/backend/src/lms/model/database-invariants.ts`
- `apps/backend/src/api/lms-campus/controllers/public-selection.ts`

Proposed delta: Implement P4-05, P4-06, P4-18, P4-20. Middleware matches only LMS public form routes, rejects body beyond16KiB before global parser; content-type/stream bounds enforced, unrelated CSRM body settings unchanged. Harden the existing public campus/class selection paths using only selectable class/campus labels and documentIds; assert no rosters/private links/contact/assessment. Use shared validators and limited query allowlists. Implement tests with two independent limiter instances and real database concurrent requests, restart retention/cleanup, IP spoof/trusted-peer cases, contact normalization, 429 headers and unavailable-store behavior. Verify the app-enabled gate added to all public routes in Task2 and verify zero identity/provider side effects. Selection query/projection functions remain in the public-selection controller module; no unlisted service file. Add explicit physical bucket uniqueness in existing invariant bootstrap.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-public.integration.test.js
```

## 04-14: exact path and task ownership

### Task 1: Create one pending public lead with supported stored fields

- `apps/backend/src/api/lms-enrolment/routes/public-enrolment.ts`
- `apps/backend/src/api/lms-enrolment/controllers/public-enrolment.ts`
- `apps/backend/src/lms/enrolment/pending.ts`
- `apps/backend/tests/lms-endpoints-enrolment.integration.test.ts`
- `apps/backend/src/lms/http/schemas.ts`

Proposed delta: Implement P4-07, P4-18, P4-20. POST /api/v1/lms/enrolments is explicit auth:false public exception with LMS app gate, shared limiter and body bound before write. Accept existing firstName/lastName/contactEmail/contactPhone/guardianName/guardianEmail/guardianPhone/campus only; validate normalized email, real selectable campus, names120,email254,phone40 and reject unknown personal data/status/provisionedUser/class preference. Derive PENDING; no user/profile/account/job is created. Accepted and duplicate leads return same generic acknowledgment with no account-existence clue. Resolve duplicate under transaction locking existing campus/contact budget rather than adding unapproved unique enrolment schema. Public reads remain labels only.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-enrolment.integration.test.js
```

### Task 2: Prove denial, duplicate and privacy behavior over HTTP

- `apps/backend/src/lms/enrolment/pending.ts`
- `apps/backend/tests/lms-endpoints-enrolment.integration.test.ts`

Proposed delta: Implement P4-07, P4-18, P4-20. Add malformed/oversized/unsupported input, campus absent/not selectable, disabled app, limiter denial and concurrent duplicate tests. Assert after every failure and duplicate that counts of users/profiles/remote calls/jobs remain unchanged and no contact/identifier leaks in response/log. Keep ordinary people guard pending-only; approval is not implemented by this route. Use disposable engine/runtime fixtures and deterministic time/contact budgets; schema has no silent dropped field.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-enrolment.integration.test.js
```

## 04-15: exact path and task ownership

### Task 1: Register a separately authenticated admin approval action

- `apps/backend/src/lms/enrolment/admin-routes.ts`
- `apps/backend/src/lms/enrolment/approve.ts`
- `apps/backend/src/lms/model/people.ts`
- `apps/backend/src/index.ts`
- `apps/backend/tests/lms-endpoints-approval.integration.test.ts`

Proposed delta: Implement P4-07, P4-19, P4-20. Installed framework forces src/api route exports into content-api; register directly in bootstrap with strapi.server.routes({type:admin,prefix:/lms,routes:[POST /enrolments/:enrolmentId/approve]}) and direct handler. External path is /lms/enrolments/{enrolmentId}/approve, no /api prefix. Register action uid lms.enrolment.approve (framework derives admin::lms.enrolment.approve) through admin::permission.actionProvider.registerMany with section settings/displayName/category and explicit uid; require admin::isAuthenticatedAdmin plus admin::hasPermissions actions:[admin::lms.enrolment.approve], auth scope matching same action. Gate LMS disabled and register permission before route use, no new application role or users-permissions grant. Approval locks pending lead; trusted private transition alone admits APPROVED+provisionedUser, creates one learner profile and audits within existing local transaction; no class enrolment/Tutor role. Assert Student/Tutor bearers and unauthorized admins deny.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-approval.integration.test.js
```

### Task 2: Provision a new identity without remote email adoption

- `apps/backend/src/keycloak/provision-idambox-user.ts`
- `apps/backend/src/keycloak/register-idambox-user-provisioning.ts`
- `apps/backend/src/iam/identity/write-context.ts`
- `apps/backend/src/lms/enrolment/approve.ts`
- `apps/backend/tests/lms-endpoints-approval.integration.test.ts`

Proposed delta: Implement P4-07, P4-19, P4-20. Add narrow trusted create-only enrolment intent through existing identity boundary (not arbitrary public callback/bypass) with exact allowed initial fields; preserve other provisioning callers. Existing remote email/username or conflict409 is admin-resolution conflict, never adopt/update/elevate matched person. Keep ADR0002 blocking-create and default-off config. Local user/profile/status/audit rollback together; successful retry returns linked result without another remote call. If remote create succeeds then local rollback, remote account cannot be rolled back by local transaction: record restricted reconciliation evidence/subject through existing structured server logging and return explicit admin-resolution conflict on retry, never email adoption. Test injected provisioning success/fail/409, local post-remote rollback, duplicate/concurrent approvals, identity guards and profile uniqueness on both engines with no live remote transport.

Required test command:

```sh
pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false && pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-approval.integration.test.js
```

## Exact private limiter schema and retention

New UID `api::lms-public-rate-limit-bucket.lms-public-rate-limit-bucket`, singularName lms-public-rate-limit-bucket, pluralName lms-public-rate-limit-buckets, collectionName lms_public_rate_limit_buckets, kind collectionType, options {draftAndPublish:false}, pluginOptions {content-manager:{visible:false},content-type-builder:{visible:false}}. Four attributes only:

```json
{"bucketKey":{"type":"string","required":true,"maxLength":64,"private":true,"column":{"notNullable":true},"pluginOptions":{"content-manager":{"visible":false}}},"count":{"type":"integer","required":true,"default":0,"min":0,"private":true},"windowStart":{"type":"datetime","required":true,"private":true},"expiresAt":{"type":"datetime","required":true,"private":true}}
```

Physical unique bucketKey on both engines; no CRUD router/controller, grant or public serialization. UID registry/model allowlist becomes the exact original30 domain types plus this one infrastructure type (31 total), retaining two components. Infrastructure state is excluded from business JDL; only requestKey changes JDL. All four values are server-owned, private and hidden from content manager; no raw IP/email, secret or full request is persisted. bucketKey = HMAC-SHA256(server secret, JSON.stringify([dimension,normalized IP or contact,routeGroup,windowStart])). Reads share60/min/IP; form5/15min/IP and normalized contact3/hour. Fixed UTC windows, integer count, atomic insert/increment with unique-race recovery and transaction rollback when denied. expiresAt is window end; bounded cleanup deletes expired buckets with a maximum24h expired retention. Refuse writes if cleanup/store failure would violate retention or enforcement. Secret required outside test/development; no new secret file.

TCP socket peer is default. Only an exact configured trusted-peer allowlist permits one forwarded hop; reject ambiguous multi-hop/wildcard trust. Public form middleware imposes16KiB before global parser for the enrolment route only. Normalized emails trim/lowercase; names<=120,email<=254,phone<=40. Exact supported fields: firstName,lastName,contactEmail,contactPhone,guardianName,guardianEmail,guardianPhone,campus. First/last/contactEmail/campus required; campus must exist and be selectable. No class preference, identity/status/role/source/points field is accepted. Store existing PENDING lead only; identical accepted/duplicate response {accepted:true}. Campus/contact budget locks serialize duplicates without adding an enrolment unique field.

Existing lead/profile contact fields remain private and retain their existing retention; public response/logs never include them. Approval does not add identity fields or automatic class membership. Local user/profile/status/audit writes are one transaction. Remote account creation remains blocking, default-off in tests; create-only intent passes through existing identity write-context, allowing only initial identity values derived from the locked lead, no Role elevation or adoption by email. Existing remote email/username or409 is an admin-resolution conflict. Remote success followed by local failure cannot be rolled back locally: restricted structured reconciliation evidence records remote subject and lead id through the existing logging policy; retries conflict until operator resolution. No claim of distributed rollback, no automatic remote deletion.

Admin registration: bootstrap calls strapi.server.routes({type:"admin",prefix:"/lms",routes:[{method:"POST",path:"/enrolments/:enrolmentId/approve",handler:directApprovalHandler,config:{policies:["admin::isAuthenticatedAdmin",{name:"admin::hasPermissions",config:{actions:["admin::lms.enrolment.approve"]}}],auth:{scope:["admin::lms.enrolment.approve"]}}}]}). Register action uid lms.enrolment.approve without pluginName through admin::permission.actionProvider.registerMany with section settings, displayName Approve LMS enrolment and category LMS before route use. Framework derives admin::lms.enrolment.approve. API-folder routes are forced to content-api; do not place approval there. External POST /lms/enrolments/{enrolmentId}/approve is documented here, outside user-bearer OpenAPI content operations. Require enabled LMS, admin session, action and auth scope. Student/Tutor bearer is refused. A private target/actor/transaction/field-bound approval transition alone sets APPROVED+provisionedUser and creates one ENROL learner profile; ordinary people guards stay pending-only. Successful retry returns the linked result without another remote call.

Sequencing decision: PHASES.md Phase4 explicitly includes publish and approval backend services. Phase7/8 provide later interfaces and journeys; earlier defer wording supplies no exemption. Existing identity ownership and human release rules remain binding.

## Exact operation delta in this record

Request/response schemas and source dispositions are the normative row objects in lms-endpoint-contract.md; these rows bind this record to that complete ledger. New protected routes compose idambox-keycloak, global::idambox-app-enabled(application:lms), global::idambox-function-api(exact operation) and global::lms-record-scope in that order. Public/admin rows use their separately specified security. No route exists solely because it appears in this proposal.

| Row | Method and external path | operationId | FunctionAPI / role | Scope rule(s) | Projection | Owner |
|---|---|---|---|---|---|---|
| 44 | `GET /api/v1/lms/public/campuses` | `lms/list-public-campuses` | none / public | Enabled app; selection labels/ids only; rate limited | selection labels and documentIds only | 04-13 |
| 45 | `GET /api/v1/lms/public/classes` | `lms/list-public-classes` | none / public | Enabled app; selectable class/campus summaries only; rate limited | selection labels and documentIds only | 04-13 |
| 46 | `POST /api/v1/lms/enrolments` | `lms/create-enrolment` | none / public | Bounded pending lead; supported stored fields; shared limiter | generic identical accepted/duplicate acknowledgment | 04-14 |
| 47 | `POST /lms/enrolments/{enrolmentId}/approve` | `lms/admin-approve-enrolment` | none / admin | Separate RBAC; serialized existing pending lead | authorized admin approval result; no raw contact/token/credential | 04-15 |
