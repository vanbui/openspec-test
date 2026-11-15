# Phase 04 plan index and source coverage

## R4 prerequisite wiring revision — 2026-11-06

04-02 task1 now implements and directly tests every new module/playback/materialise branch rule, retry submit predicate and policy projector before descriptors reference them. Task2 adds named contract/validators; task3 activates catalogue43/resource union/descriptors and all existing count checks atomically. Exact scope files and policies/lms-record-scope.ts are initial-batch paths. No production route opens in04-02. Module rule/filter/projector support therefore exists before04-03 task2 positive HTTP proof;04-03 task3 expands deep coverage only. Public/admin operations never borrow grant rules. Task count remains3 and the full backend suite remains once per plan; final gate ownership is unchanged.

Exact new rules: student-modules/tutor-modules (module-row lmsClass filters),student-module/tutor-module (moduleId),student-class-recording/tutor-class-recording (recordingId, exact UID),student-homework-video/tutor-homework-video (videoId, exact UID),materialize-owned-attempt (Student-only body.attemptId),own-submittable-submission/own-submittable-attempt (dedicated retry-aware submit). Policy projections map module/class-recording/homework-video to their existing explicit constructors; materialise uses question-set. Catalogue activation's six exact files are a bounded atomic transition so count/registry checks never require a later task.

## Review revision 2026-11-06

R1: Exact amendments are inventoried in04-02 boot/seed/scope count43;04-03 model/boot/reference custom-route assertions before route introduction;04-11 model JDL composition for requestKey;04-13 frozen UID/schema set of30 historical domain types plus one private infrastructure type. Accepted Phase3 records/controls and unrelated checks remain unchanged. Amendment-aware tests reject extra path/UID/JDL deltas, generic CRUD and missing policies. The analogous reference integration empty-route assertion is included.

R2:04-11 has explicit route/controller/service/test retry ownership after storage;04-13 body/projection task lists its controller. R3:04-16 task2 runs node --test scripts/lms/check-phase4-contract.test.mjs after final mutation fixtures change. Seventeen plans and once-per-plan backend schedule remain unchanged; added tasks have targeted checks only.

**Prepared:** 2026-11-06. **Status:** Planned proposal; operator approval pending. Planning only; no implementation, test execution, contract-gap creation or execution advance occurred. D-01..D-30 remain fixed. All choices below were made unattended within the captured implementation discretion.

## Dependency and execution schedule

Seventeen sequential waves preserve shared-file and database-harness ordering. The scope is one roadmap phase; this decomposition does not move any feature to another phase. Each plan owns its exact files_modified list. The approval plan owns proposals and controls only; every later plan verifies approved and implementation modes before its first mutation and again at each task boundary.

| Wave | Plan | Outcome | Ledger rows |
|---|---|---|---|
| 1 | [04-01](04-01-PLAN.md) | Prepare the complete endpoint contract batch and stop for approval | all 47 |
| 2 | [04-02](04-02-PLAN.md) | Adopt the reviewed shared contract and reconcile grants | 01..47 contract; 01 existing platform |
| 3 | [04-03](04-03-PLAN.md) | Serve own profile and scoped classes and modules | 02..05,39..40 |
| 4 | [04-04](04-04-PLAN.md) | Serve class announcements and materials | 06..09 |
| 5 | [04-05](04-05-PLAN.md) | Deliver authorized private files and resolve scoped playback | 10,41..42 |
| 6 | [04-06](04-06-PLAN.md) | Serve writing homework and the Student submission lifecycle | 11..18 |
| 7 | [04-07](04-07-PLAN.md) | Authorize marking, publish-only release, reset and advisory status | 30..35 |
| 8 | [04-08](04-08-PLAN.md) | Port pure grading and freeze persisted attempt interpretation | grading prerequisite for 19..23,36 |
| 9 | [04-09](04-09-PLAN.md) | Start and save one owned online-test attempt | 19..21 |
| 10 | [04-10](04-10-PLAN.md) | Grade submission atomically and serve owned result or scoped preview | 22..23,36 |
| 11 | [04-11](04-11-PLAN.md) | Materialise wrong answers and record idempotent practice | 24..26,43 |
| 12 | [04-12](04-12-PLAN.md) | Serve own progress and linked-class Tutor aggregates | 27..29,37..38 |
| 13 | [04-13](04-13-PLAN.md) | Enforce shared-store public limits and serve selection data | 44..45 and limiter prerequisite 46 |
| 14 | [04-14](04-14-PLAN.md) | Create only bounded pending enrolment leads | 46 |
| 15 | [04-15](04-15-PLAN.md) | Approve pending enrolment through admin RBAC and create-only identity | 47 |
| 16 | [04-16](04-16-PLAN.md) | Prove every operation, actor and contract projection over HTTP | 01..47 plus nonserved |
| 17 | [04-17](04-17-PLAN.md) | Run the complete standing gate and record fresh evidence | all |

The explicit operator checkpoint at the end of 04-01 remains binding during unattended execution. No operator means stop with a complete pending batch. Earlier decisions, planning acceptance and successful tests supply no approval.

## Concrete selected proposals

- The complete review batch contains seven records: lms-endpoint-contract, lms-endpoint-scope-media, lms-writing-transitions, lms-attempt-grading, lms-practice-progress-api, lms-public-enrolment-api and lms-endpoint-verification, all Markdown under docs/contract-gaps/. The manifest is docs/contract-gaps/lms-endpoints-approval.md. Controls are scripts/lms/verify-phase4-contract-batch.mjs and its .test.mjs sibling. These are future execution outputs, not files created by planning.
- The manifest binds every exact plan/record/control byte, all affected paths and the complete operation ledger, including every source-handler disposition. Reconcile shared-backend changes and finalize plans before digest freeze. Baseline evidence and approved append-only progress use the Phase3 protocol; no mutable bookkeeping exemption permits arbitrary contract changes. Summary/evidence paths and any generated test artifacts must have exact declared bookkeeping dispositions. Historical Phase3 approval controls/manifests and unrelated CSRM behavior are NO_CHANGE.
- Operation total is43 FunctionAPIs:38 seeded with the stale access entry corrected and5 additions. This yields42 protected LMS operations,3 public content operations,1 separate admin operation and1 already-existing platform access operation;47 ledger rows total. Counts are reconciliation evidence, never a reason to omit retained capability. The existing platform router/policy is preserved.
- Shared schema validators live in src/lms/http/schemas.ts; feature controllers call domain services and copy allowlisted input only. No validation package is added by assumption. Operation-specific schemas name body/query/path and explicit output shapes. Defaults: page1/pageSize25,max100, deterministic documentId tie-breaker; scope before list/count/page/aggregate.
- Pure grading package is curated into a strict CommonJS-compatible workspace build. A backend workspace dependency is linked offline using installed artifacts. No registry download/new service is needed. Freeze ordered test/question/option/passage/duration definitions once the first attempt exists, using the same stable parent locks as attempt start; cover direct/bulk/component and inverse relation paths. No snapshot storage is proposed. Timed attempts use initial server start plus durationSeconds, resume never extends; late saves deny and late submit grades the last accepted answers.
- Practice requestId is a bounded opaque client retry identifier; admitted owner plus it derive private persisted requestKey on lms-question-attempt, physically unique on both engines. Identical payload retry returns the same stored attempt; changed canonical answer/item/question payload conflicts. Existing transactional mastery is the sole effect applicator.
- Public limiter is private infrastructure state lms-public-rate-limit-bucket, without public CRUD/grants. Unique bucketKey, count, windowStart and expiresAt are reviewed in batch; document JDL infrastructure exclusion and retention. HMAC derives keys from normalized socket IP/route group/window, never raw stored IP. Reads60/min/IP, form5/15min/IP and normalized contact3/hour; atomic shared database budget with insert-race recovery, integer Retry-After, fail closed on store error, cleanup bounded with at most24h expired retention. Secret stays in server configuration, required outside test/development. TCP peer is default; exact configured proxy-peer allowlist permits one forwarded hop only. Body cap16KiB runs before global parsing only for these forms. Names120,email254,phone40; reject unsupported fields.
- Public enrolment stores only existing supported PENDING fields, normalizes email and checks selectable campus. No class preference or extra source personal data is accepted; no identity/profile/remote write is made. Duplicate and accepted forms receive identical generic acknowledgment. Transactions serialize duplicate handling through existing campus/budget locks; no new enrolment unique field is assumed.
- Admin route is POST /lms/enrolments/{enrolmentId}/approve. Register direct type-admin router with prefix /lms in bootstrap; the installed framework coerces API-folder routers to content-api and admin API itself has no prefix. Register uid lms.enrolment.approve without pluginName; framework produces admin::lms.enrolment.approve. Require admin session, explicit hasPermissions action and matching auth scope. This is a confirmed refinement of the provisional research spelling, not a reopened fixed decision. No application administrator Role or Student/Tutor approval FunctionAPI.
- Enrolment approval gains narrow trusted business transition authority; people guards still reject ordinary nonpending/linked writes. Create-only provisioning intent passes through the existing identity boundary; remote email/username collision or409 requires admin resolution and never adopts/elevates a person. Blocking remote creation remains ADR0002 behavior and default-off in tests. Local status/user/profile/audit rollback is atomic; remote success followed by local rollback requires restricted reconciliation evidence and operator recovery, never an unsupported distributed rollback claim.
- Writing publish/mark/reset use private target/actor/transaction/field-bound authority, never a public bypass flag. Submit/publish retries are recognized without duplicate audit; reset keeps submitted text and fences existing jobs. Request/latest feedback endpoints remain served scope-checked contracts with unavailable/no-job outcomes until the later eligible worker exists. No worker/provider execution is implemented in this phase.
- HTTP fixture uses admitted locally verified bearer credentials and substituted remote transports, not a trusted-header shortcut. SQLite and PostgreSQL are both required before final completion; LMS_PG_GATE_REQUIRED=true must reach the actual node test process. Missing disposable configuration blocks rather than skips. No GNU timeout is assumed on macOS.

## Multi-source coverage audit

| Source | Item | Plans | Status |
|---|---|---|---|
| GOAL | Every retained operation replaces source BFF behavior through Strapi contract, grants and scope | 04-02..04-16; exit04-17 | COVERED |
| REQ | API-01 | 04-01, 04-02, 04-16, 04-17 | COVERED |
| REQ | API-02 | 04-01, 04-03, 04-04, 04-16, 04-17 | COVERED |
| REQ | API-03 | 04-01, 04-06, 04-07, 04-16, 04-17 | COVERED |
| REQ | API-04 | 04-01, 04-08, 04-09, 04-10, 04-16, 04-17 | COVERED |
| REQ | API-05 | 04-01, 04-11, 04-16, 04-17 | COVERED |
| REQ | API-06 | 04-01, 04-12, 04-16, 04-17 | COVERED |
| REQ | API-07 | 04-01, 04-13, 04-14, 04-15, 04-16, 04-17 | COVERED |
| REQ | API-08 | 04-01, 04-05, 04-16, 04-17 | COVERED |
| REQ | API-09 | 04-01, 04-02, 04-03, 04-04, 04-05, 04-06, 04-07, 04-08, 04-09, 04-10, 04-11, 04-12, 04-13, 04-14, 04-15, 04-16, 04-17 | COVERED |
| CONTEXT | P4-01 | 04-01 | COVERED |
| CONTEXT | P4-02 | 04-01, 04-02, 04-17 | COVERED |
| CONTEXT | P4-03 | 04-01, 04-02, 04-16 | COVERED |
| CONTEXT | P4-04 | 04-01, 04-02 | COVERED |
| CONTEXT | P4-05 | 04-01, 04-02, 04-03, 04-13 | COVERED |
| CONTEXT | P4-06 | 04-01, 04-02, 04-03, 04-04, 04-06, 04-13, 04-16 | COVERED |
| CONTEXT | P4-07 | 04-03, 04-04, 04-05, 04-06, 04-07, 04-09, 04-10, 04-11, 04-12, 04-14, 04-15, 04-16 | COVERED |
| CONTEXT | P4-08 | 04-03, 04-04, 04-05, 04-06, 04-07, 04-09, 04-10, 04-11, 04-12, 04-16 | COVERED |
| CONTEXT | P4-09 | 04-04, 04-05 | COVERED |
| CONTEXT | P4-10 | 04-05 | COVERED |
| CONTEXT | P4-11 | 04-06, 04-07 | COVERED |
| CONTEXT | P4-12 | 04-07 | COVERED |
| CONTEXT | P4-13 | 04-07 | COVERED |
| CONTEXT | P4-14 | 04-08, 04-09, 04-10 | COVERED |
| CONTEXT | P4-15 | 04-08, 04-09, 04-10 | COVERED |
| CONTEXT | P4-16 | 04-11 | COVERED |
| CONTEXT | P4-17 | 04-12 | COVERED |
| CONTEXT | P4-18 | 04-13, 04-14 | COVERED |
| CONTEXT | P4-19 | 04-15 | COVERED |
| CONTEXT | P4-20 | 04-13, 04-14, 04-15 | COVERED |
| CONTEXT | P4-21 | 04-01, 04-16, 04-17 | COVERED |
| CONTEXT | P4-22 | 04-16, 04-17 | COVERED |
| CONTEXT | P4-23 | 04-01, 04-16, 04-17 | COVERED |
| RESEARCH | Operation reconciliation and additive schema compatibility | 04-01,04-02,04-16 | COVERED |
| RESEARCH | Trusted lifecycle authority, retry predicates and scoped writes | 04-06,04-07,04-09,04-10,04-15 | COVERED |
| RESEARCH | Private media owner chains and provider boundary | 04-05 | COVERED |
| RESEARCH | Pure grading, frozen definitions and server deadlines | 04-08..04-10 | COVERED |
| RESEARCH | Practice dedupe/mastery and scope-before-aggregation | 04-11,04-12 | COVERED |
| RESEARCH | Shared public limiter/body/proxy and pending leads | 04-13,04-14 | COVERED |
| RESEARCH | Direct admin router/action and create-only identity recovery | 04-15 | COVERED |
| RESEARCH | Both engines, HTTP matrix, drift deletion proofs and fresh standing evidence | 04-16,04-17 | COVERED |

Deferred items remain deferred: frontend shell/screens, feedback worker, exam token lifecycle, admin authoring/import extensions, new roles, impersonation, production ETL and deployment. Backend release and approval services are explicitly Phase4 per PHASES; later interfaces do not remove them here.

## Verification cost and evidence

Every plan runs the full backend suite once, approximately100min each:17 runs ≈1700min (28h20min) before targeted checks and web/performance gates. This is scheduling evidence, not a claim of actual runtime. Do not repeat backend inside per-task verifies. Complete CSRM typecheck, unit, E2E, api:check and explicit Phase8 performance run occur once in04-17; every earlier plan carries that pending blocking obligation. The backend portion of04-17 is its single once-per-plan suite, not an additional duplicate. Actual failures require fixes and fresh relevant proof; do not invent successful evidence or reuse D1..D3 as waivers.

Generated CSRM schema is regenerated in04-02. api:check relies on the orchestrator committing the reviewed schema before final comparison; this planning/execution prompt never authorizes a commit. No API requirement is marked implemented merely because planning passed.

