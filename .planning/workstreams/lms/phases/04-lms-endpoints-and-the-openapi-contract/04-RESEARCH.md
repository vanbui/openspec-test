# Phase 04: LMS endpoints and the OpenAPI contract — Research

**Researched:** 2026-11-06
**Domain:** Shared Strapi application boundary, scoped LMS operations and compatibility
**Confidence:** HIGH for inspected repository behavior; proposed changes require the complete approval batch

<user_constraints>
## User Constraints

The complete locked wording is `04-CONTEXT.md`, P4-01..P4-23. It remains authoritative; this research does not amend it. D-01..D-30 remain fixed. No product question requires an unattended prompt.

- P4-01..P4-06: prepare a complete digest-bound proposal batch in plan 04-01; obtain attributable operator approval before implementing any contract; reconcile every retained source capability, correct the stale platform-access operation, add the missing module/playback/materialize operations, and preserve the shared contract conventions.
- P4-07..P4-10: trusted app admission, branch-specific record scope and explicit recursive projections precede all reads, writes, byte delivery and provider resolution.
- P4-11..P4-13: separate draft, submission, marking, release and reset; publish is the sole human Tutor release service; advisory jobs remain unavailable until the later handler exists.
- P4-14..P4-17: one owned online attempt, server grading, immutable interpretation of persisted selections, idempotent practice/mastery and scope before aggregation.
- P4-18..P4-20: anonymous creation writes only a bounded pending lead; approval is a separate Strapi admin action using the existing identity boundary and blocking remote provisioning, never email-based automatic adoption or elevation.
- P4-21..P4-23: fresh complete verification, HTTP operation/actor coverage, both database engines and honest evidence. The current request refines scheduling: targeted checks per task, backend full suite once per plan, complete standing gate once in the final gate plan. Every plan must state this schedule and its blocking obligations.
- This session writes only the Phase 04 planning directory and permitted LMS workstream tracking files. No implementation, source writes, network, commits, branch operations or execution advance. Source references use `$LMS_SOURCE`, never a checkout path.

Implementation discretion covers internal boundaries, fixture names, thresholds, query plans and test filenames. All exact persistent additions and contract changes must be included before approval. Deferred: shell/screens, marking worker, exam-token lifecycle, authoring/import extensions, production data migration, new application roles and impersonation.
</user_constraints>

## Project Constraints (from AGENTS.md)

Use strict TypeScript, feature-oriented reusable modules and shared input schemas. Strapi remains the production API boundary; Keycloak authenticates and Strapi enforces application-bound FunctionAPI plus record scope. Navigation is not security. Preserve JDL terminology and document contract gaps instead of inventing competing domain concepts. Add tests for every material workflow. A dependency needs a concrete reason. Frontend work, when later authorized, uses App Router, Server Components, typed transport, semantic design tokens, accessible responsive patterns and existing primitives. Never copy source dependencies, environment secrets or history. Advisory assistance never releases a mark. [VERIFIED: AGENTS.md:18-56; directives read in this session.]

<phase_requirements>
## Phase Requirements

| ID | Required behavior | Research support |
|---|---|---|
| API-01 | Shared specification and catalogue drift proof | Whole-batch approval; operation ledger; bidirectional route/grant/scope/security comparison |
| API-02 | Member-only class/module/announcement/material reads | Existing branch filters, parent-chain predicates and recursive constructors |
| API-03 | Own writing workflow; scoped Tutor marking; publish-only release | Trusted transition context, serialized lifecycle and fresh response projections |
| API-04 | Start/save/submit/result with server grading and pre-submit secrecy | Curated pure grading package; persisted timers; test-definition freeze |
| API-05 | Materialise/read/practice attempts with spaced repetition | Existing set/item keys and transactional mastery; approved request dedupe storage |
| API-06 | Own progress and linked-class Tutor aggregates | Source pure fixtures; metadata-resolved joins; apply scope before aggregation |
| API-07 | Rate-limited pending enrolment and admin provisioning | Shared database limiter, admin RBAC, create-only identity intent |
| API-08 | Private files and provider playback | Platform private storage plus complete upload-owner chain resolution |
| API-09 | Every operation and actor in authorization matrix | Live HTTP matrix, explicit public/admin/prerequisite dispositions, side-effect assertions |
</phase_requirements>

Descriptions are summarized from `.planning/workstreams/lms/REQUIREMENTS.md:51-59`; those requirements remain pending until execution and verification.

## Summary

The shipped model is a secure starting point, not an HTTP implementation. The operation registry contains 38 descriptors, and its access descriptor is stale. Its exact stale key is `GET:/api/v1/current_user/effective_access`; the real router declares `path: "/v1/me/access"`. [VERIFIED: apps/backend/src/lms/scope/operations.ts:30-68; apps/backend/src/api/csrm-current-user/routes/access.ts:10-22.]

Two guards deliberately block this phase's workflows. Writing refuses `published`, `releasedAt` and `publishedBy`, including an effective released state; people refuses non-pending or linked enrolment. Ordinary controller additions cannot pass these guards. [VERIFIED: apps/backend/src/lms/model/writing.ts:35-53,104-114, with exact fields `published`, `releasedAt`, `publishedBy`; apps/backend/src/lms/model/people.ts:34-38,63-68, with exact status `PENDING`.]

**Recommendation:** use a sequential series of independently verifiable slices. First prepare all reviewed changes and controls; stop at whole-batch approval. Then implement contract/scoped reads, files/playback, writing transitions, grading/attempts, practice/progress and public/admin enrolment; finish with complete HTTP drift and standing gates. Shared specification, scope files, catalogue and seed changes make concurrent implementation plans expensive to reconcile, so sequential waves are the safe default.

## Architectural Responsibility Map

| Capability | Primary tier | Secondary tier | Reason |
|---|---|---|---|
| Credential and application admission | Existing platform middleware/policies | Keycloak | Preserve the accepted token/client binding |
| Grants and record visibility | Strapi policies and domain services | Database | Filters and complete parent chains run before pagination and aggregation |
| Lifecycle mutations and dedupe | Strapi domain service | Database transaction/physical keys | HTTP/controller state cannot establish authority |
| Grading and numerical aggregation | Pure package/domain functions | Scoped database inputs | Deterministic fixtures, no remote dependency |
| Public abuse budget | Strapi middleware | Shared application database | Budget must survive multiple processes and restarts |
| Admin approval | Strapi admin RBAC and identity services | Blocking remote provisioning | No human application-role escalation |
| Private bytes and playback | Platform file port / server provider | Private storage / playback service | Authorize owner first, then resolve delivery |
| Frontend | Later phases | Existing typed transport | No facade is created here |

## Standard Stack

Reuse installed dependencies and workspace conventions. The backend declares `@strapi/strapi: "5.51.0"`, `better-sqlite3: "12.8.0"`, `pg: "8.23.1"`; its test script compiles TypeScript and executes `node --test --test-concurrency=1 --test-timeout=600000`. [VERIFIED: apps/backend/package.json:9-18,31-43; exact values quoted here.]

Strict compilation is already declared by `"strict": true`, `"module": "CommonJS"` and `"moduleResolution": "Node"`. [VERIFIED: apps/backend/tsconfig.json:2-10.] The grading workspace port must expose a CommonJS-compatible built entry, not require runtime loading of uncompiled TypeScript. The source package has `"main": "./dist/index.js"`, `"types": "./dist/index.d.ts"` and a TypeScript build. [VERIFIED: $LMS_SOURCE/packages/online-test-grading/package.json:1-20.]

Do not install a queue, limiter service, alternate ORM or new provisioning stack. Existing strict validators may be factored into shared LMS schema modules with inferred request types and centralized contract constraints; do not assume the web application's validation dependency is directly declared by the backend. A new direct dependency, if chosen during batch preparation, must have an explicit reason and be included in affected-path coverage. No package registry check was made: network is prohibited and no external package is recommended.

## Architecture Patterns

### Explicit routes, trusted scope and projection

Use explicit content routers under the approved `api/lms-*` owners and domain code under `src/lms/`. Route paths omit the framework `/api` prefix; specification paths follow the existing root server convention, normalized once by the drift checker. Keep ordinary generated CRUD closed. Every protected router names exact application/operation policy configuration. Public and admin routes carry explicit dispositions and separate admission.

Keep the platform-access operation in the ledger but preserve its existing router and policy chain; it is not another LMS content router. The existing platform route chooses `application: "requested"` and invokes `global::csrm-authorization`; do not mechanically replace its chain with the LMS route chain. [VERIFIED: apps/backend/src/api/csrm-current-user/routes/access.ts:14-22.]

The current projection fields are explicit. The release constructor uses `SUBMISSION_RELEASE = ["tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt", "releasedAt"]`; owner detection forces the Student projection even for a Tutor owner. [VERIFIED: apps/backend/src/lms/scope/projection.ts:59-75.] Preserve this rule for all nested forms. Never expose an advisory draft to its Student owner after release.

### Trusted lifecycle transitions

Pattern precedent: event append owns `const appendContext = new AsyncLocalStorage<symbol>()` and `const APPENDING = Symbol("lms-event-append")`; consumers can test the trusted context but callers cannot construct its capability. [VERIFIED: apps/backend/src/lms/audit/event-log.ts:28-35.] Use equivalent private, short-lived, transaction-bound capabilities for writing transitions and enrolment approval. Bind permitted transition, exact target, caller, expected revision and field set; never export a generic bypass callback or accept a context flag from HTTP/admin data.

Lock and re-read membership and lifecycle state inside the write transaction. Define a consistent order: mutable class/membership parent, workflow parent, then affected children; use the same order in relation-changing services. PostgreSQL row locks and SQLite writer serialization must be verified on the real engines. Return a documented conflict for stale versions. An explicit request revision is recommended for marking/reset/publish; it must be in approved request schemas. A retry of an already completed submit/publish returns its stored result. The initial policy cannot require an in-progress state so strictly that it rejects valid idempotent retries before the service sees them: existing `own-in-progress-attempt` and `own-draft-submission` descriptors need reviewed action-specific retry predicates.

### Online attempt interpretation: choose freeze rather than snapshots

**Selected proposal, not existing behavior:** freeze test duration, ordered question content/options/points/explanations/knowledge-point links and passage content/relations after the first attempt exists. Serialize attempt start and every definition mutation using the same test-parent lock; guard Document Service, database lifecycle/bulk and component mutation paths. Forbid adding/removing/reordering questions and modifying option components beneath a frozen test. No new snapshot column is needed with this option. This is a contract/guard amendment in 04-01; do not pretend the current guard already freezes definitions.

The present guard only preserves `testType` and `deliveryMode` once attempts exist. [VERIFIED: apps/backend/src/lms/model/attempt.ts:95-110; exact fields `testType`, `deliveryMode`.] Timers already have `startedAt`, `elapsedSeconds`, `lastResumedAt`, `submittedAt`. [VERIFIED: apps/backend/src/api/lms-online-test-attempt/content-types/lms-online-test-attempt/schema.json:10-16; field names quoted.] Select a wall-clock deadline from the first server start plus frozen duration; resume never moves it. Untimed tests have no deadline. Reject late save and grade the last accepted answers on submit; define elapsed time using server time and cap a timed attempt at its duration. Explicitly document these choices in the batch.

Port the pure package and meaningful fixtures; preserve strict all-or-nothing multi-option grading. Its source computes `score: totalPoints === 0 ? 0 : round2((totalAwarded / totalPoints) * 100)` and derives correctness from option metadata. [VERIFIED: $LMS_SOURCE/packages/online-test-grading/src/grading.ts:20-48; exact expression quoted.] Map target documentIds to server-resolved package numeric question IDs internally; numeric source identifiers never become client identity inputs.

### Practice request identity

Materialization reuses existing owner/set and set/question keys and rereads the winner after a unique race. For a practice attempt, the existing `masteryAppliedAt` prevents reapplying one stored attempt, but it does not deduplicate two HTTP creations of that attempt. [VERIFIED: apps/backend/src/lms/model/practice.ts:189-225; exact field `masteryAppliedAt`.]

**Selected proposal:** add a private, server-derived `requestKey` on the existing practice-attempt type, constructed from admitted Student plus bounded opaque request id. Add physical uniqueness on both engines, reject a replay whose canonical payload differs, and return the stored attempt for an identical retry. Include schema, JDL, privacy and database invariant paths in the approval batch. Keep the existing transactional mastery middleware as the sole application of effects.

Spaced repetition is already `MASTERY_INTERVALS_DAYS = { 1: 7, 2: 14, 3: 30, 4: 60, 5: 90 }` and `RESOLVED_STREAK = 2`; a wrong answer resets the streak and review time. [VERIFIED: apps/backend/src/lms/practice/mastery.ts:11-17,41-49; exact values quoted.]

### Public limiter and body boundary

The existing SCIM limiter uses `const ips = new Map` and `const sources = new Map`; it is not a shared-store limiter. [VERIFIED: apps/backend/src/iam/scim/limiter.ts:7-9.] **Selected proposal:** use a private infrastructure collection `lms-public-rate-limit-bucket`, no public CRUD or application FunctionAPI, with unique `bucketKey`, nonnegative `count`, `windowStart`, `expiresAt`. Derive `bucketKey` using built-in HMAC over normalized socket IP, route group and window; never persist a raw IP. Keep the HMAC secret in server configuration and out of logs. Exact schema/JDL exclusion rationale, physical uniqueness and retention belong in the approval batch; this is infrastructure state, not a new competing business entity.

Selected thresholds: public reads share 60 requests per minute per socket IP; public form POSTs share 5 requests per 15 minutes per socket IP and a separate normalized-contact digest budget of 3 per hour. Apply budgets before lead writes/provider calls; generic response does not reveal duplicate/account status. Lock/update the bucket atomically on both engines, handle insert races, expire and clean in bounded batches; retain expired buckets at most 24 hours. Fail closed with unavailable response on store failure. A 429 includes integer `Retry-After` seconds to the exhausted window boundary. Bound the form body to 16 KiB before the global body parser allocates it; middleware should match only these public form routes so CSRM limits do not change. Bound first/last/guardian names to 120 characters, email to 254, phone to 40; reject unsupported fields.

Default proxy handling uses the TCP peer address and ignores forwarded headers. A deployment needing a reverse proxy must configure an exact trusted peer allowlist and one-hop extraction; no wildcard trust, no arbitrary leftmost `X-Forwarded-For`. This choice must be represented explicitly in the batch and tested against spoofing. No new service dependency is needed.

### Admin approval and remote identity conflict

**Selected admin contract proposal, refined during planning 2026-11-06:** `POST /lms/enrolments/{enrolmentId}/approve`, mounted directly with `strapi.server.routes` using type `admin` and prefix `/lms`, with authenticated admin session and registered permission action `admin::lms.enrolment.approve`. Register uid `lms.enrolment.approve` without pluginName through `admin::permission.actionProvider.registerMany`; require `admin::isAuthenticatedAdmin`, `admin::hasPermissions` and that exact auth scope. Installed framework evidence: core `services/server/register-routes.js` forces API-folder routers to content-api; `services/server/admin-api.js` uses an empty admin API prefix; admin `validation/action-provider.js` disallows colons in uid and `domain/action/index.js` prefixes an application action with `admin::`. This corrects the earlier provisional permission spelling before batch review and reopens no fixed decision. Document the separate admin operation and its authentication in the served-operation disposition and the approval record, never as a Student/Tutor FunctionAPI.

Use the existing enrolment fields only; the model stores `firstName`, `lastName`, `contactEmail`, `contactPhone`, `guardianName`, `guardianEmail`, `guardianPhone`, `enrolmentStatus`, `campus`, `provisionedUser`. [VERIFIED: apps/backend/src/api/lms-enrolment/content-types/lms-enrolment/schema.json:8-19; exact fields quoted.] Do not accept class preference or unsupported source personal data. Requested campus does not establish class membership.

**Critical compatibility seam:** the existing provisioning function searches by `externalSubject` and then email, and also adopts the email winner after conflict. [VERIFIED: apps/backend/src/keycloak/provision-idambox-user.ts:34-53; exact field `externalSubject`.] P4-19 forbids using that email fallback for public-lead approval. Propose a narrow create-only enrolment provisioning intent through the trusted identity write boundary: existing remote email/username or ambiguous conflict returns admin-resolution conflict before updating a remote person. Preserve existing callers' accepted behavior. User creation, profile creation, enrolment status and audit share one local transaction; provisioning stays inside the current blocking middleware. Existing configuration is default-off: `IDAMBOX_KEYCLOAK_PROVISIONING=true` activates it. [VERIFIED: apps/backend/src/keycloak/register-idambox-user-provisioning.ts:23-37,71-99.]

Remote creation cannot be rolled back by a local database transaction. For remote success followed by local rollback, preserve the remote subject in restricted failure evidence and require admin reconciliation before retry; do not silently adopt it by email. Successful duplicate approval returns the already linked user/profile without another remote mutation. This is a documented recovery limit, not a distributed atomicity claim. The whole batch must name `iam`, `csrm`, `lms` for this shared identity seam.

## Approval Batch Shape

Plan 04-01 prepares, but does not implement, proposed records for: operation/spec/catalogue reconciliation; admission/scope/projection/private media; writing lifecycle; grading/attempt freeze; practice/progress/invariants; public limiter and enrolment/admin approval; compatibility and verification evidence. Use distinct `lms-` filenames, a whole-batch manifest, a verifier script and its test. The planner must choose the final exact filenames and list every affected path.

The accepted precedent exports `MANIFEST = 'docs/contract-gaps/lms-domain-model-approval.md'`, `CONTROLS`, plan digests and exact path coverage; its verifier has `pending`, `approved`, `implementation` modes. [VERIFIED: scripts/lms/verify-phase3-contract-batch.mjs:8-17,69-132; exact mode names quoted.] Reuse the mechanisms, not its Phase 3 fixed plan counts or no-change list: Phase 4 deliberately changes the specification and generated CSRM type artifact.

Require record/control/plan hashes, reviewed revision, affected-path coverage, complete operation ledger digest, attributable operator/date/whole-batch decision and amendment/integration drift handling. A no-commit executor records its observations for orchestrator commit; it cannot manufacture a reviewed revision or approve its own proposals. Pending passes must prove no live contract mutation. Every later plan's first mutation requires an approved implementation-surface verification for that plan. New paths or material behavior amendments return to approval.

## Don't Hand-Roll

| Problem | Reuse |
|---|---|
| Grants, token verification, identity status | Accepted platform policies and identity write boundary |
| Branch visibility and nested secrecy | Existing scope filters/predicates and explicit projection constructors |
| Private storage | Existing platform file namespace/storage/send port and current configuration |
| Practice scheduling | Existing pure mastery plus transaction middleware |
| Grading | Curated source pure package |
| Audit append and dedupe | Existing append-only event log |
| Disposable databases and lock evidence | Existing LMS/IAM harnesses |

## Common Pitfalls

1. The registry is not a served route. Verify booted HTTP routes and policy metadata, not just helper membership.
2. Hard-coded 38 rejects the expanded catalogue: `validateLmsCatalogue` currently checks `roles.length !== 2 || functions.length !== 15 || functionApis.length !== 38`. [VERIFIED: apps/backend/src/bootstrap/seed-lms-data.ts:20-25.] Preserve two roles/15 Functions; update the approved exact operation total and upgrade behavior. Seed only reconciles within the LMS application and currently matches APIs by URL, so stale access replacement needs explicit removal/detachment semantics without changing CSRM grants.
3. Submit predicates requiring only a draft/in-progress row block retries. Use reviewed action-specific admission that checks owner/parent first and lets the service return an already committed result.
4. A global Tutor branch can expose answers on the Tutor's own in-progress attempt. Apply owner-first secrecy to test/attempt/question projections, not just writing submissions.
5. Current file projection includes stored provider metadata; direct media responses should return bounded provider-resolved playback data after authorization, never remote credentials or storage internals.
6. A one-process concurrency test proves neither database uniqueness nor cross-process serialization. Use the disposable database and two-worker barriers with actual lock observation where available.
7. Source mastery/score trend code contains portable arithmetic and useful fixtures, but broader source cohort population must be reduced to approved records before aggregation. Preserve empty/null semantics explicitly and return target documentIds.
8. The generated CSRM schema is a necessary additive contract artifact. Its `api:check` regenerates then runs `git diff --exit-code`; orchestrator commit must include the approved generated bytes before the final check. [VERIFIED: apps/csrm/package.json:12-13; exact command `pnpm api:generate && git diff --exit-code -- src/lib/api/generated/schema.d.ts`.]

## Runtime State Inventory

| Category | Observed/planned state | Required action |
|---|---|---|
| Stored data | Existing LMS catalogue and model; proposed limiter buckets and practice request key | Approved idempotent schema/invariant changes and catalogue upgrade; no production ETL |
| Live service configuration | Remote systems not queried because network is prohibited | Preserve Keycloak client/application binding and private storage; separately configure playback and limiter HMAC/proxy inputs |
| OS registered state | Not queried; no OS migration requested | No service registration or host change is planned |
| Secrets/environment | Only configuration names inspected, never values | No source environment copy; keep remote/provider secrets server-side |
| Build artifacts | Backend compiled tests and generated web contract types | Targeted compile during execution; regenerate approved CSRM schema and include it in orchestrator commit |

## Validation Architecture

### Framework and commands

Use existing backend `node:test`, strict source and test compilation, serial disposable boots, and workspace grading fixtures. Targeted command template:

```sh
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/CHOSEN.test.js
```

`CHOSEN.test.js` is a planner-selected future file, not an existing test claim. Use separate commands/portable shell sequencing; no GNU `timeout` assumption on macOS. Most integration boots are not a sub-30-second check; state the true latency rather than promise a fast unit-test budget.

### Requirements-to-tests

| Requirement | Needed future suite | Scope |
|---|---|---|
| API-01 | contract drift unit + real route inventory | Remove/alter route, grant, security, parameter or projection requirement and prove failure |
| API-02 | scoped reads HTTP integration | Every operation, both branches, cross-class denial, nested projection and count/pagination leakage |
| API-03 | writing HTTP/lifecycle integration | Draft/submit/retry; Tutor marking; publish/reset/edit races; direct/database/admin bypass denial |
| API-04 | package fixtures + attempt HTTP/concurrency | Freeze races, start uniqueness, save deadline, submit rollback/retry, pre-submit nested secrecy |
| API-05 | practice HTTP/concurrency | Wrong-only materialization, retry/concurrency uniqueness, request replay and single mastery update |
| API-06 | pure aggregate fixtures + scoped HTTP integration | Empty/null, filter validation, both-engine numeric parity, foreign-class invariance |
| API-07 | public/admin HTTP + identity compatibility | Multi-process limiter, spoofed forwarding, duplicate acknowledgment, admin RBAC, remote/local rollback and conflict |
| API-08 | real upload/media HTTP integration | All owner chains including option components, unknown/orphan/foreign deny, provider spy untouched on refusal |
| API-09 | complete operation/actor HTTP matrix | Row completeness and negative mutation fixtures; public/admin/prerequisite outcomes explicit |

### Sampling and standing gate schedule

- Each task: its targeted tests only. Verifier controls use `node --test scripts/lms/verify-phase4-contract-batch.test.mjs` once implemented; pending/approved/implementation modes are tested separately.
- Each plan: one `pnpm --dir apps/backend test` run after its tasks, including unchanged CSRM authorization matrix. Approximate known duration: 100 minutes; do not repeat per task.
- Final gate plan: its one backend suite plus `pnpm --dir apps/csrm typecheck`, `pnpm --dir apps/csrm test`, `pnpm --dir apps/csrm test:e2e`, `pnpm --dir apps/csrm api:check`, and `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` with unchanged budgets. The final plan may cite the performance test result from the full E2E invocation only if exact selection/output proves that required spec ran; otherwise invoke the explicit performance command once and record it.
- Every plan includes the complete standing-gate obligation and clearly identifies where its CSRM/performance portion is scheduled. No earlier plan claims phase completion before the final gate passes. Approval preparation can report baseline evidence; it cannot claim approval-dependent implementation proof.
- Require `LMS_PG_GATE_REQUIRED=true` for the final concurrency proof. The current helper throws `LMS_PG_GATE_REQUIRED: disposable PostgreSQL gate is not configured` instead of skipping when that flag is set. [VERIFIED: apps/backend/tests/helpers/lms-domain-runtime.ts:9-20.]
- Existing disposable PostgreSQL uses `127.0.0.1:15432`, database name matching `iam_pg_gate`, and `LMS_PG_GATE_DISPOSABLE_DATABASE` confirmation; otherwise tests use disposable SQLite. [VERIFIED: apps/backend/tests/helpers/lms-disposable-database.ts:19-42; exact values quoted.] No connection was attempted during research.
- D1..D3 historical exceptions are not current waivers. Missing credentials/runtime/baseline evidence blocks completion and is recorded honestly. Never alter budgets or unrelated behavior to get a green report.

### Missing test infrastructure work

The planner must name future HTTP fixtures/helpers and test files in its exact affected paths. Reuse existing disposable runtime cleanup, remote transport replacements and process harnesses. Add operation-completeness checks that fail when a matrix row or required negative projection assertion is deleted. No backend, CSRM or PostgreSQL suite was run during this planning research.

## Security Domain

Authentication, session binding, access control, input validation, private delivery and audit are applicable control areas. Existing platform code owns credentials and grant loading; LMS owns parent-chain scope, mutation authority and projections. Threats to test: forged server fields/parents, cross-application client reuse, ID enumeration through counts/errors, nested answer/mark leakage, duplicate/reordered writes, stale results after reset, ambiguous remote email takeover, forwarded-IP spoofing and private-media owner confusion. These are engineering mappings to the inspected system, not a claim of external standards certification.

## Environment Availability

Research observed `node --version` → `v24.20.0` and `pnpm --version` → `11.24.0`. No database/network availability probe was performed. Native PostgreSQL CLI lookup returned no path; use the existing disposable harness rather than assuming host CLI availability. Required remote transports are substituted in tests. Playback live credentials are not necessary for deterministic contract verification. Full web/performance environment availability remains an execution preflight, not fabricated research evidence.

## Assumptions and Selected Proposals

No training-memory claim is used to establish a locked implementation fact. The limiter schema/thresholds, practice request key, grading freeze, admin route/action and narrow create-only identity intent above are explicit unattended planning proposals under P4 implementation discretion, requiring the 04-01 operator-reviewed batch before mutation. Framework-specific admin route registration must be checked against installed framework code during preparation. No D-01..D-30 change is proposed.

## Sources

Primary local sources opened during this research: `AGENTS.md`; `04-CONTEXT.md`; migration brief, phases, source inventory and content-type map; LMS requirements; accepted model/scope/projection/mastery/seed files cited above; private storage configuration; identity/provisioning middleware; disposable database/runtime helpers; Phase 3 approval manifest/verifier; package scripts; source grading and materialisation/aggregate helpers. External references were not fetched because network access is explicitly prohibited.

**Evidence limit:** This is repository/source inspection and proposed planning detail, not test execution or contract approval.
