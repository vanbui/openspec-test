# Phase 3: LMS domain model - Research

**Researched:** 2026-11-04
**Domain:** Shared Strapi model, reference seeds, record scope and database invariants
**Confidence:** MEDIUM for implementation recommendations; source observations are cited individually

<user_constraints>
## User Constraints (from CONTEXT.md)

The following decisions and discretion area are copied verbatim from the phase context. Their provenance is the context, not independent implementation evidence. [VERIFIED: .planning/workstreams/lms/phases/03-lms-domain-model/03-CONTEXT.md]

## Implementation Decisions

### Complete approval batch first

- **P3-01 — Plan 03-01 prepares proposals only and ends at an operator checkpoint.** Prepare the whole Phase 3 batch under `docs/contract-gaps/` with `lms-` prefixes, its approval record and verifier. No production schema, component, JDL, specification, seed, policy or bootstrap implementation in 03-01. Reason: one reviewable batch must precede the shared-backend transition, following Phases 1/2.
- **P3-02 — Enumerate the complete surface.** Cover the JDL merge, every `lms-*` type, both components, identity/profile relations, catalogue, reference/KP seeds, development people and fixed subjects, `lms-record-scope`, index bootstrap, lifecycle services and registration. Every record names `csrm` and `lms`; name `iam` where shared identity/provisioning is affected. Specify exact paths, attributes, ownership, constraints, defaults, privacy, compatibility, migration/restart/rollback and tests. Reason: indirect shared effects also require review.
- **P3-03 — Approval is digest-bound and fail-closed.** Follow the existing batch verifier/manifest precedent: canonical file coverage, SHA-256 record and control/plan digests, reviewed revision/tree, attributable operator/date/decision and whole-batch approval. Provide pending and approved verification modes, negative tests for missing records, partial approval, drift, path escapes and material amendments. Keep approval pending until independently supplied. Every downstream plan checks approved evidence before its first mutation; changed or uncovered surface returns to the checkpoint. Reason: wave ordering alone cannot enforce approval.
- **P3-04 — Planning stops before execution.** This session writes planning artifacts only, does not prepare the actual 03-01 batch, execute a plan, commit, push, switch branches, reset, rewrite history or call remote services. Source reads through `$LMS_SOURCE` are allowed; all writes stay inside this repository. Never copy source dependencies, environment files or Git history. Planning paths remain portable and files contain no attribution to automated assistance. Reason: explicit session limits override workflow defaults.

### Model fidelity and compatibility

- **P3-05 — Reconcile fields before proposing the batch.** Produce a source-to-target attribute/relation disposition matrix from source schemas, components and lifecycle consumers. Preserve target names from CONTENT-TYPE-MAP and draft JDL; record justified retained, renamed, replaced and dropped fields. Document gaps instead of silently discarding source behavior. Merge only LMS additions: do not overwrite the already implemented Role, grants-generation or IdamBoxJob definitions with stale platform draft sections. Reason: the draft is a terminology starting point, not an exact current shared model.
- **P3-06 — Separate class relations.** Use `lms-class.students` and `.tutors` as separate many-to-many relations to IdamBox User; no membership entity or history subsystem. Use the 1:1 learner profile for learner details, without an identity clone or role enum. Drop source credential/provider ids and passwordSet; account status and subjects remain platform-owned. Reason: DOM-02 and the draft already choose separate relations; v1 needs no membership history.
- **P3-07 — Registration stays unconditional; exposure stays closed.** All LMS types remain registered when LMS is disabled, with `lms_` tables and draft/publish disabled unless a reviewed necessity is recorded. Do not generate public/core CRUD routes as scaffolding. No permissions or API tokens bypass the generic grant gate. Any eventual HTTP consumer must compose application enablement, verified client binding, FunctionAPI and record scope. Reason: D-02 prevents schema-sync loss and Phase 4 owns endpoints.
- **P3-08 — Components and custom field are explicit dependencies.** Include `lms.rubric-tier`, `lms.test-option`, private upload relations and the question/passage rich-text storage in the batch. Reconcile the source math-markdown registration requirement against the existing backend before schema boot; use the smallest storage-compatible registration needed now and leave authoring/import UI and package expansion in their assigned phases. Flag any necessary deviation before implementation. Reason: referencing an unregistered custom field would make the model unbootable.
- **P3-09 — Lifecycle adapters remain thin.** Inventory all source lifecycle/document middleware behavior; retain applicable validation, required/effective relations, consistency and domain transformations in tested `src/lms/` services. Drop identity synchronizers and remote side effects; defer endpoint workflows, queue dispatch, grading and video provider operations to their phases. Specify transaction/concurrency protections where uniqueness or ownership depends on them. Reason: a bulk source copy would reintroduce obsolete authentication and infrastructure.

### Seeds and people

- **P3-10 — Idempotent app-owned catalogue seed.** Behind exact `IDAMBOX_SEED_LMS=true`, seed/reconcile Application `lms`, Student birthright, explicit Tutor, 15 Functions and 38 FunctionAPIs from the draft catalogue. Preserve operation spelling pending Phase 4 reconciliation and do not grant Student all Tutor operations. Resolve by stable keys, preserve existing CSRM/IAM grants and avoid duplicates on repeat boot. With the flag off, the LMS seed writes nothing; an existing Application from the core seed is not deleted. Reason: core seeding already knows the application and application grants must stay independent.
- **P3-11 — Curated reference/KP data only.** Port reference and KP catalogue inputs with deterministic keys, explicit provenance and relation ordering; tests prove clean seed, repeat seed and seed-off behavior. Do not bring source database snapshots or migration history. Reason: D-07 starts data empty with reference data only.
- **P3-12 — Fixed development identities, isolated fixtures.** Specify two Students in different classes, one Tutor assigned to one class and one Tutor/Security Analyst person, with deterministic distinct subjects matching the development realm. Add no administrator role and no explicit Student grants where birthright suffices. Scope people/class fixtures to development/test in addition to LMS seeding; keep tracked remote provisioning and verification switches off, use existing identity-write invariants and never call a live realm during tests. Record any realm fixture changes in the batch. Reason: D-27 proves isolation without modifying existing CSRM test actors or leaking development people to production.

### Record scope and release boundary

- **P3-13 — Grant admission and scope remain separate.** Implement `lms-record-scope` over trusted admitted LMS identity/grants, with active-user/application checks and operation-specific allowlists. Deny missing identity, malformed identifiers, unknown scope/operation and unbound records; never trust client owner/class fields. Student access derives from enrolment and ownership; Tutor access derives from explicit Tutor capability plus class assignment, not the Student birthright. Reason: roles do not convey access to every class.
- **P3-14 — Scope both collections and individual records.** Establish reusable server-side filters, relation traversal and response projection for class/module/content, profiles, submissions, tests/answers and practice records. Validate consistency along ownership/class/test parent chains, audience restrictions and member-only zoom links. Admin-only enrolment/event/settings records get no human content access by default. Tests cover two Students, linked/unlinked Tutors, dual-role person, no enrolment, anonymous, inactive and cross-application identities, forged owners and cross-class parent links. Reason: filtering one detail read cannot secure list, nested or mutation paths.
- **P3-15 — Release uses explicit safe projection.** Students never receive unpublished `ai*`, `tutor*`, `finalScore` or job internals, including nested populated data; published content exposes only reviewed release fields. Tutor visibility is still class-scoped. Treat Strapi's reserved publishedAt separately from business release state: specify a safe persisted release timestamp mapping in the batch. Keep answer keys, option correctness and attempt answers out of pre-submit Student projections. No path in this phase may publish marks or redeem an exam token. Reason: source client-side hiding is inadequate and generic privacy flags cannot implement conditional release.

### Indexes, evidence and completion

- **P3-16 — Query-backed PostgreSQL indexes only.** Inventory source ensure-indexes entries against retained queries, name each retained index's exact table/columns/query and uniqueness reason, and drop obsolete identity/vendor/migration indexes. Use one idempotent PostgreSQL-only bootstrap, tested for first/second boot and skipped without SQL on SQLite. Read Strapi metadata for physical relation tables rather than guessing names. Do not confuse optional query indexes with cross-engine identity/required uniqueness invariants. Reason: D-24 forbids porting all 43 migrations or speculative indexes.
- **P3-17 — Standing gate belongs in every plan.** Explicitly include backend `pnpm --dir apps/backend test` including unchanged CSRM authorization matrix, CSRM `typecheck`, `test`, `test:e2e` and `api:check`, plus unchanged Phase 8 performance spec whenever shared backend code changes and approved gap evidence for contracts. Plan 03-01 may run existing baseline gates but marks approval-dependent implementation proofs blocked, not passed. Use existing runtime/evidence procedures and quiet-host performance measurement without weakening budgets. Reason: D-21 is per-plan, not merely a final reminder.
- **P3-18 — Measure actual model impact.** Final verification boots all real LMS types with flag on/off, tests seed idempotency/isolation and both database behaviors, reruns Phase 8, and remeasures the disclosed Phase 1 base my_requests latency using the frozen harness and comparable conditions. Report observations without inventing limits or waiving regression. Accept ADR 0010 only with DOM evidence and standing gates. No requirements are marked implemented by planning. Reason: ADR 0007 explicitly reserves the real-type latency remeasurement for Phase 3.
- **P3-19 — Refresh shared baseline before implementation.** Reconcile other workstreams' current backend changes through the existing repository workflow and rerun the plan check before future execution; do not fetch or merge during this planning session. Preserve existing identity invariants, one-user-bearer strategy and platform jobs. Reason: Phase 2 precedent and shared-backend rules remain binding.

### Implementation discretion

Exact internal module boundaries, fixture keys, index names and test filenames may be chosen during research/planning, with concrete coverage in the approval batch. No new dependency without a concrete reason. New persistent fields or changes to fixed D-01..D-30 require explicit flagging and renewed approval, never silent inference.

### Deferred Ideas (OUT OF SCOPE)

## Deferred Ideas

Phase 4 HTTP operations/specification and authorization matrix expansion; Phase 5 shell; Phase 7 marking worker and publish workflow; Phase 8 enrolment approval, exam redemption and authoring UI; source-data ETL and additional roles remain outside Phase 3. No new scope added.
</user_constraints>

## Summary

Prepare the complete approval batch in 03-01, then stop at the operator checkpoint. Subsequent plans must verify approved whole-batch evidence before their first mutation. Phase 1/2 approval does not approve LMS schemas; ADR 0010 remains Proposed until actual domain and standing-gate evidence exists. [VERIFIED: .planning/workstreams/lms/phases/03-lms-domain-model/03-CONTEXT.md:24-36; docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md:1-6]

The inspected source contains 29 content types and two components, with 248 explicit attributes. Replacing its identity type with a learner profile and adding exam tokens yields **30 LMS types**, plus the two components. The draft is substantially incomplete: preserve the reconciliation in [03-SOURCE-DISPOSITIONS.md](03-SOURCE-DISPOSITIONS.md), which names every source field and its proposed disposition. That companion is required planning input; it does not constitute approval. [VERIFIED: source schema inventory and literal definitions in 03-SOURCE-DISPOSITIONS.md]

**Primary recommendation:** Use the existing backend and identity/grant/job/private-file seams; approve the full field-by-field matrix before adding the 30 schemas. Register both text-backed custom fields unconditionally, retain explicit business release state, and expose no generated content-API routes in this phase. [ASSUMED]

## Architectural Responsibility Map

| Capability | Primary tier | Secondary tier | Rationale |
|---|---|---|---|
| Schema/component registration and invariants | API / Backend | Database / Storage | Always registered, independent of application exposure. [VERIFIED: 03-CONTEXT.md, P3-07] |
| Catalogue/reference/people reconciliation | API / Backend | Database / Storage | Stable app-owned keys and platform identity writes; development fixtures separately gated. [VERIFIED: 03-CONTEXT.md, P3-10..12] |
| Admission, operation scope, safe projection | API / Backend | Database / Storage | Trusted grants plus owner/class joins; client input never selects identity. [VERIFIED: apps/backend/src/platform/function-api-gate.ts:15-63] |
| Business release and attempt/token workflow | API / Backend, future phases | Database / Storage | Persist necessary fields now; no publish, queue, approval or redemption handler here. [VERIFIED: 03-CONTEXT.md, Phase Boundary/P3-09/P3-15] |
| Authoring/rendering | Future admin/client phase | API / Backend storage | Register storage now; full editor/import packages deferred. [VERIFIED: 03-CONTEXT.md, P3-08] |

## Project Constraints (from AGENTS.md)

All directives below remain applicable; frontend-only items constrain later consumers rather than authorize frontend work. [VERIFIED: AGENTS.md:1-68]

- Use App Router and strict TypeScript; prefer Server Components and shadcn/ui; use semantic tokens, responsive accessible layouts and no feature hard-coded brand colors.
- Keep business/domain logic out of JSX. Use the typed API layer and shared external-input schemas.
- Strapi remains the production API boundary; no frontend facade or raw page fetch.
- Authenticate through the platform identity provider; enforce Role → Function → FunctionAPI and record scope server-side; navigation visibility confers no authority.
- Preserve Requestor isolation and the implicit Requestor/explicit Security Analyst distinction. Advisory output cannot release assessments.
- Preserve JDL terminology and record contract/model gaps.
- Add automated tests to every material workflow; no dependency without a concrete reason; favor clear maintainable modules.
- Never commit secrets, move dependencies, or merge nested backend history silently.
- Use the applicable application workstream and shared-backend workflow; portable repository-relative paths, no branch names; maintain single root domain context plus ADRs.
- Issue tracker/triage guidance lives in the referenced project agent documents; this research opens no issue or remote service.

<phase_requirements>
## Phase Requirements

Descriptions below preserve the requirement's concrete behavior; source values are quoted where their exact spelling matters. [VERIFIED: .planning/workstreams/lms/REQUIREMENTS.md:38-47]

| ID | Behavior | Research support |
|---|---|---|
| DOM-01 | Merge LMS JDL additions under shared contract approval | Additive JDL mapping; retain approved platform block |
| DOM-02 | Nine academic types, separate students/tutors | Complete type inventory and source matrix |
| DOM-03 | Announcement/material/two video types | Private media and time-window fields |
| DOM-04 | Writing types, rubric-tier and settings single type | Release timestamp and queue-state replacement |
| DOM-05 | Seven test types and option component | Timed-attempt, question content, assignment/token fields |
| DOM-06 | Practice/audit/profile/enrolment types | Ownership chains, append-only audit, identity separation |
| DOM-07 | Application `lms`, Student, Tutor, 15 Functions, 38 APIs | Counted draft catalogue and seed ownership |
| DOM-08 | Reference/KP and four deterministic development people | 266-row catalogue, nine strands, realm/helper changes |
| DOM-09 | Owner/class scope and unpublished mark filtering | Admission/filter/projection architecture and adversarial tests |
| DOM-10 | Idempotent PostgreSQL index boot, services, ADR evidence | Index dispositions, cross-engine guards, standing gates |
</phase_requirements>

## Standard Stack

Use existing installed versions; this phase needs no new external package. Registry calls and upgrades are outside this read-only source research. Published dates/current-registry claims were not collected. [ASSUMED]

| Existing dependency | Declared version | Purpose | Provenance |
|---|---|---|---|
| `@strapi/strapi`, `@strapi/database` | `5.51.0` | Registration, documents, metadata, transactions | [VERIFIED: apps/backend/package.json:25-29] |
| `better-sqlite3` | `12.8.0` | Default disposable engine | [VERIFIED: apps/backend/package.json:30-34] |
| `pg` | `8.23.1` | Disposable PostgreSQL proof | [VERIFIED: apps/backend/package.json:34] |
| `knex` | `3.0.1` | Existing metadata-aware database invariants | [VERIFIED: apps/backend/package.json:43-48] |
| `node:test` plus TypeScript compilation | Existing runtime | Backend tests | [VERIFIED: apps/backend/package.json:14] |

**Installation:** none proposed. No package legitimacy audit is required when nothing is installed. Reopen the audit if any authoring/editor package is pulled into this phase. [ASSUMED]

## Complete Model Surface and Contract Conflicts

The proposed path template is `apps/backend/src/api/<type>/content-types/<type>/schema.json`; components are `apps/backend/src/components/lms/rubric-tier.json` and `apps/backend/src/components/lms/test-option.json`. These paths do not exist by virtue of this document; enumerate each concrete output in 03-01 and the implementing plan. Every table row is a proposal based on the map and opened source definitions. [ASSUMED]

| Target type | Kind | Source |
|---|---|---|
| `lms-academic-period` | collectionType | `academic-period` |
| `lms-announcement` | collectionType | `announcement` |
| `lms-campus` | collectionType | `campus` |
| `lms-class` | collectionType | `class` |
| `lms-class-recording` | collectionType | `classrecording` |
| `lms-criterion` | collectionType | `criterion` |
| `lms-enrolment` | collectionType | `enrolment` |
| `lms-event-log` | collectionType | `eventlog` |
| `lms-homework-video` | collectionType | `homeworkvideo` |
| `lms-knowledge-point` | collectionType | `knowledgepoint` |
| `lms-level` | collectionType | `level` |
| `lms-learner-profile` | collectionType | `lmsuser` |
| `lms-material` | collectionType | `material` |
| `lms-module` | collectionType | `module` |
| `lms-online-test` | collectionType | `onlinetest` |
| `lms-online-test-answer` | collectionType | `onlinetestanswer` |
| `lms-online-test-assignment` | collectionType | `onlinetestassignment` |
| `lms-online-test-passage` | collectionType | `onlinetestpassage` |
| `lms-online-test-question` | collectionType | `onlinetestquestion` |
| `lms-online-test-attempt` | collectionType | `onlinetestsubmission` |
| `lms-question-attempt` | collectionType | `questionattempt` |
| `lms-question-set` | collectionType | `questionset` |
| `lms-question-set-item` | collectionType | `questionsetitem` |
| `lms-strand` | collectionType | `strand` |
| `lms-subject` | collectionType | `subject` |
| `lms-subject-level` | collectionType | `subject-level` |
| `lms-writing-homework` | collectionType | `writinghomework` |
| `lms-writing-ai-settings` | singleType | `writinghomeworkai` |
| `lms-writing-submission` | collectionType | `writinghomeworksubmission` |
| `lms-exam-attempt-token` | collectionType | New hashed token; assignment-bound |


All 30 types use explicit `lms_` collection names and `draftAndPublish: false`; the single type remains registered too. Components use explicit app-owned collection names. No core CRUD routers/controllers/services are needed merely to register schemas. Any scaffolded route would create an unreviewed exposure surface. [VERIFIED: docs/migration/lms/CONTENT-TYPE-MAP.md:5-10; 03-CONTEXT.md, P3-07] Exact plural collection and component table names are reviewable proposals, never inferred physical relation-table names. [ASSUMED]

Critical corrections to resolve in the complete batch:

1. **Platform draft is stale.** Current JDL defines `IdamboxJob` and `IdamboxJobStatus { PENDING, PROCESSING, COMPLETED, CANCELLED, DEAD_LETTER }`; draft instead defines `IdamBoxJob` with `JobStatus { PENDING, PROCESSING, COMPLETED, FAILED, DEAD_LETTERED, CANCELLED }`. Merge only LMS additions, retarget the LMS relation to the existing `IdamboxJob`, and keep the existing Role/application/birthright and grantsGeneration model intact. [VERIFIED: docs/references/idambox-datamodel.jdl:18-74; docs/migration/lms/lms-datamodel.draft.jdl:14-31,299] Actual job storage is `"type"`, `"status"`, `"scopedDedupeKey"`, `"payloadVersion"`, `"generation"` with `["pending","processing","completed","cancelled","dead-letter"]`; never copy draft fields `jobType`/`jobStatus` over it. [VERIFIED: apps/backend/src/api/idambox-job/content-types/idambox-job/schema.json:12-28]
2. **Business release timestamp must change.** Installed Strapi 5.51 creates `publishedAt` for every type, including draft/publish disabled, and its Document Service writes a current timestamp for that mode. The inspected implementation says `"Published at is added regardless of draft and publish being enabled"` and uses `fp.assoc(['data', 'publishedAt'], new Date(), params)`. Thus source/draft `publishedAt` cannot be the business release gate. [VERIFIED: installed @strapi/core@5.51.0/dist/domain/content-type/index.js:33-36,62-74; installed @strapi/core@5.51.0/dist/services/document-service/draft-and-publish.js:38-46,75-80] Propose persisted `releasedAt`, keep `published` default false and `publishedBy`; document the mapping in JDL/gap records and reserve future wire naming to Phase 4. Enforce coherence and block release writes outside the future trusted publish service. [ASSUMED]
3. **Draft loses source behavior.** Retain academic `sequence`; learner `gender/dateOfBirth/homeAddress/daySchool/contactNumber` on profile; class descriptions/time windows; announcement time windows; level `value`; subject display ordering; KP title and required scope links; writing `submittedAt/markedAt/aiRequestedAt/endDate`; test `dueDate/subjectLevel/answerKeyConfirmedAt`; question `explanation/points/order/images`; attempt `elapsedSeconds/lastResumedAt`; all answer snapshots; assignment bookkeeping; practice keys/order/resolution/provenance; and event audit fields unless a reviewed replacement is named. [VERIFIED: literal field definitions and per-field disposition rows in 03-SOURCE-DISPOSITIONS.md]
4. **Avoid silent narrowing.** Source test `score` is `"decimal"`, academic dates are `"datetime"`, question/passage `images` have `"multiple":true`; draft respectively says Integer, LocalDate, singular image. Keep lossless storage in the proposal or explicitly approve the changed semantics. Source option text is custom `"global::math-markdown-inline"`, not plain varchar. [VERIFIED: source onlinetestsubmission/schema.json:28-30; source academic-period/schema.json:27-32; source onlinetestquestion/schema.json:18-24; source onlinetestpassage/schema.json:16-22; source components/onlinetest/option.json:8-12; complete literal definitions in companion]
5. **Make enum translation explicit.** Source lower-case and mixed-case storage differs from draft uppercase enums. The companion specifies translations; approve target storage/defaults and update all service comparisons together. Do not assume JDL names are automatically database enum values. [VERIFIED: source enum definitions in companion; docs/migration/lms/lms-datamodel.draft.jdl:45-51,65-79,116-132,181-183,201-237] Uppercase LMS storage is a proposed coherent convention, requiring approval. [ASSUMED]

## Architecture Patterns

### System Architecture Diagram

```mermaid
flowchart TD
  Boot[Backend register] --> Text[Register both text custom fields]
  Text --> Schemas[Always registered LMS schemas and components]
  Schemas --> Sync[Framework schema synchronization]
  Sync --> Invariants[Metadata-based required identity and unique-key guards]
  Invariants --> Admin{Administration boot?}
  Admin -->|yes| Stop[No seed or workers]
  Admin -->|no| Seed{Exact LMS seed flag?}
  Seed -->|yes| Refs[Catalogue, reference and KP reconciliation]
  Refs --> Dev{Development/test fixture boundary?}
  Dev -->|yes| People[Four platform identities and two classes]
  Dev -->|no| Idle[No development people]
  Seed -->|no| Idle
  Future[Future protected request] --> Admission[Application and verified client admission]
  Admission --> Grant[Exact FunctionAPI grant]
  Grant --> Scope[Operation-specific class and owner scope]
  Scope --> Project[Explicit safe response projection]
  Project --> Output[Authorized fields only]
```

This is a proposed responsibility/data-flow structure, not a claim that LMS code exists. Preserve existing unconditional identity/job/role invariants and administration-boot ordering; add LMS-specific invariants without moving existing seams. [ASSUMED] Current boot performs invariants before `isAdministrationBoot()`, then seeds, then worker eligibility. [VERIFIED: apps/backend/src/index.ts:67-108]

### Component Responsibilities

| Proposed module boundary | Responsibility |
|---|---|
| `src/lms/register.ts` | Storage custom fields and LMS-only Document Service middleware |
| `src/lms/model/` | Required/effective relations, canonical keys, consistency and delete guards |
| `src/lms/scope/` | Fixed operation registry, collection filters, entity predicates and field projections |
| `src/lms/practice/` | Pure mastery transformation and transactional persistence adapter |
| `src/lms/audit/` | Validated append-only event persistence |
| `src/bootstrap/seed-lms-*.ts` | Catalogue, reference/KP, isolated development fixtures |
| `src/bootstrap/ensure-lms-indexes.ts` | PostgreSQL optional query indexes only |
| `src/policies/lms-record-scope.ts` | Thin trusted-admission adapter into scope services |
| Per-type `lifecycles.ts` | Thin delegation; no copied identity synchronizer or provider work |

All new module paths above are proposals [ASSUMED]; include exact individual files in batch/plan inventories rather than authorizing arbitrary directories.

### Storage custom fields before schema conversion

Source register uses `{ name: 'math-markdown', type: 'text' }` and `{ name: 'math-markdown-inline', type: 'text' }`; source schemas reference both. Installed registry throws `Could not find Custom Field: ${customField}` when absent. [VERIFIED: $LMS_SOURCE/apps/backend/src/index.ts:89-98; source component definitions in companion; installed @strapi/core@5.51.0/dist/registries/custom-fields.js:29-34]

Register both server-side definitions **unconditionally**, before content-type conversion. Import no editor, renderer, parser, DOCX extension or package in this phase. Keep admin authoring input registration/UI work in its assigned phase; prove schema boot with LMS on/off and long text roundtrips now. No package expansion is needed for text storage. [ASSUMED]

### Effective relations and concurrency

Compute the final persisted relation state, not truthiness of the incoming object. Distinguish omitted fields, empty connect/disconnect no-ops, explicit disconnect/set-empty, id/documentId references and inverse parent edits. Source `effective-relation.ts` and required-relation middleware describe the parent-side unlink hole and partial-update semantics; re-check against 5.51 rather than importing globally over CSRM. Scope adapted middleware to LMS UIDs. [VERIFIED: $LMS_SOURCE/apps/backend/src/api/subject-level/content-types/subject-level/lifecycles.ts:17-30; $LMS_SOURCE/apps/backend/src/documents/required-relation-middleware.ts:1-42] Enforce mandatory relations and inverse unlink guards through tested services/middleware on 5.51; tests must exercise real Document Service calls, not only mocked payloads. [ASSUMED]

Use required, nonnull, private canonical scalar keys for relation-pair uniqueness where needed, backed by unique constraints on **both** supported test engines. Recompute from effective trusted relations, reject forged keys, translate duplicate conflicts, and test concurrent create/update. Candidate keys: subject/level, academic year/type/sequence, student/test attempt, attempt/question answer, student/test assignment, owner/subjectLevel set, set/question item, subject/name strand, canonical KP code and profile/user. Exact new key fields absent in source/draft require explicit batch coverage. Never replace atomic constraints with find-before-create. [ASSUMED]

## Lifecycle and Future-Phase Partition

There are 16 source lifecycle files. The source module names below are verbatim; retain validations behind thin target adapters, not whole-file copies. [VERIFIED: $LMS_SOURCE/apps/backend/src/api/*/content-types/*/lifecycles.ts inventory read this session]

| Source lifecycle / middleware | Phase 3 service behavior | Deferred or dropped |
|---|---|---|
| `campus` | Validate retained unique stable reference code; serialize/retry assignment if retained | Campus-derived identity/login-id generator dropped |
| `eventlog` | Append-only validated service; reject create/update/delete/bulk bypasses | HTTP capture/analytics endpoints Phase 4 |
| `knowledgepoint` | Canonical code, immutable identity, grade/subject/strand consistency, title/code collision and dependant delete/bulk guards | Legacy code/backfill migrations dropped |
| `level`, `subject`, `strand`, `subject-level` | Immutable identity, canonical keys, effective relation and inverse transfer/unlink/delete guards | Source data repair and legacy backfill dropped |
| `lmsuser` | Learner-specific profile validation only | All source auth synchronization, password and provider identity logic dropped; platform writes remain authoritative |
| `onlinetest` | Duration predicate; module versus entrance target invariant; type/delivery changes blocked with dependants | Start/resume/submit/grading/import endpoints future |
| `onlinetestquestion` | KP matches effective test subject-level; passage belongs to same test | Grading, authoring UI and import future |
| Question-content middleware | Full effective options: SINGLE exactly one correct, MULTIPLE at least one; partial updates load missing side | No db-hook counting bare component pivot stubs |
| Required-relation middleware | LMS owner/inverse required-link guards | Do not enable a source global bypass flag over platform |
| `onlinetestanswer`, `onlinetestsubmission`, `onlinetestassignment` | Trusted effective pair keys, immutable source/provenance, assignment protected metadata and target consistency | Exam issue/revoke/send/redemption, attempt submit/grading deferred |
| `questionset`, `questionsetitem` | Owner/subject-level and set/question keys; source-answer chain consistency | Materialization endpoint deferred |
| `questionattempt` | Pure mastery update plus serialized atomic persistence; owner/item chain checked | Practice endpoint deferred |

Observed source validation details: duration accepts null as deliberately untimed; module test requires module and no direct subject-level, entrance requires subject-level and no module. Option validation lives above database lifecycle because it needs inline components. Source practice hook logs/swallow failures and mutates mastery after attempt creation: do **not** inherit a lost-update or replay hazard; test atomic attempt-plus-state application or a reviewed idempotent update strategy. [VERIFIED: $LMS_SOURCE/apps/backend/src/api/onlinetest/content-types/onlinetest/lifecycles.ts:1-13,180-222; $LMS_SOURCE/apps/backend/src/documents/onlinetestquestion-content-middleware.ts:1-16; $LMS_SOURCE/apps/backend/src/api/questionattempt/content-types/questionattempt/lifecycles.ts:1-24] Exact target transaction/idempotency implementation is a batch proposal. [ASSUMED]

Video upload subscribers/provider actions, identity subscribers, remote mail, queue dispatch and marking worker registration are not Phase 3 lifecycle work. The existing worker registry stays unchanged; only persist `aiDraftJob` relation and advisory draft storage now. [VERIFIED: 03-CONTEXT.md, P3-08/P3-09; docs/adr/0008-platform-job-runner-instead-of-pg-boss.md, Acceptance]

## Catalogue, Reference Data and Development People

Actual parsed catalogue counts are **2 Roles, 15 Functions, 38 FunctionAPIs, 38 distinct operation URLs**. Student references eleven Functions; Tutor references ten, including six shared Functions. Student's union has 29 operations; explicit Tutor adds nine restricted operations, yielding 38 for a human with both. The first URL is `GET:/api/v1/current_user/effective_access`; preserve this draft spelling pending Phase 4 reconciliation rather than silently replacing it with the platform's existing route. [VERIFIED: docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json: roles/functions/functionApis arrays, read and counted this session] These are seed catalogue rows, not permission to implement HTTP operations. [VERIFIED: 03-CONTEXT.md, P3-10]

Seed behind exact `IDAMBOX_SEED_LMS === "true"`: app by slug, Role by stable app/name ownership, Function by app/catalogue key and menu identity, FunctionAPI by exact operation plus owning function. Reconcile only LMS-owned relations; preserve IAM/CSRM grants and source fixture identities. No Student explicit grant is needed. Existing general seed helper must be reviewed before reuse because it seeds all partitions, not assumed LMS-only. [ASSUMED] Core seed already seeds applications independently, so seed-off tests assert **zero LMS seed writes**, never absence/deletion of Application lms. [VERIFIED: apps/backend/src/bootstrap/seed-core-data.ts:48-55; 03-CONTEXT.md, P3-10]

Source reference seed creates `'English'` and `'Grade 2'` through `'Grade 7'`; KP-model seed instead requires `['Maths', 'GA', 'English']` and `[3, 4, 5, 6, 7]`, then nine reserved strands. The catalogue contains **266** knowledge points: English 81, GA 83, Maths 102, all grades 3–7. The manifest includes source-workbook hashes; preserve provenance. [VERIFIED: $LMS_SOURCE/apps/backend/src/scripts/seed-reference-data.ts:24-33; $LMS_SOURCE/apps/backend/src/scripts/seed-knowledge-point-model.ts:44-49; $LMS_SOURCE/apps/backend/src/services/strand-reserved-ids.ts:16-26; $LMS_SOURCE/apps/backend/src/data/knowledge-point-catalogue.json, entire manifest read/parsed and counted]

Propose ordered atomic/reference steps: levels 2–7 → three named subjects → all fifteen grade3–7 subject-levels plus English grade2 → nine stable strands → validated 266 KP rows. Do not run old legacy-five-KP backfills or infer missing source database rows. Load create-only descriptions while refusing structural identity collision, preserving renamed reference content where the source's stable id contract requires it. Source loader compares canonical code/title/strand/subjectLevel, aborts before writes on collision, and assumes curated writes quiesced; replace PostgreSQL-only advisory-lock dependence with an explicit cross-engine transactional seed strategy. [ASSUMED] Original loader behavior is documented in its opened first 57 lines. [VERIFIED: $LMS_SOURCE/apps/backend/src/scripts/load-kp-catalogue.ts:14-57]

Current development-subject helper contains exactly the two existing people:
`"jane.doe@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e01"`,
`"bob.doe@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e02"`.
The helper writes subjects only when development identity is enabled and provisioning is off. [VERIFIED: apps/backend/src/keycloak/development-fixture-subjects.ts:14-21] Realm import mirrors those ids, has the service-account person and the LMS client, but supplies no four-person LMS fixture set in the inspected users array. [VERIFIED: docker/keycloak/import/idambox-realm.json:19-74,122-169]

03-01 must specify four new distinct people, four fixed subjects and usernames, both helper and realm import changes, two deterministic class keys, two Students in different classes, Tutor A assigned only class A, and a separate Tutor/Security Analyst person assigned one reviewed class. Do not repurpose Jane/Bob, mutate CSRM fixtures, add administrator or explicitly grant Student. Gate people/classes to development/test plus the LMS seed switch; use platform Document Service writes and trusted fixture-subject seam with remote provisioning/verification off. Tests use isolated mock realm/token verification only; no live realm. Exact fixture names/subjects are chosen in the batch, never approved by this research. [ASSUMED]

## Record Scope and Release Projection

Use `admittedFunctionApiGrants(state, "lms", operation)` rather than reconstituting grants from headers, parsed JSON or role display names. It returns only a symbol-bound admission matching identity documentId, application, operation and client binding; the gate refuses unbound non-CSRM calls and registered service users. [VERIFIED: apps/backend/src/platform/function-api-gate.ts:15-33,49-63] Current grant shape has `explicitRoles`, `requestorRoles` (the legacy name for app birthright), `requestorId`, and `registeredSourceService`; use actual types, not an invented `birthrightRoles` property. [VERIFIED: apps/backend/src/platform/effective-grants.ts:13-24]

Propose a fixed operation-to-scope registry, list filter builder, entity predicate and response projector. Unknown scope, unknown operation, missing/malformed id, missing admission, missing parent or disagreement between parent chains all deny. Numeric ids versus documentIds must be explicit per internal boundary; do not accept permissive coercion or trust request owner/class data. [ASSUMED]

| Resource | Student branch | Tutor branch |
|---|---|---|
| Academic references | Active admitted LMS caller, safe reference fields | Same |
| Class/module/material/video/homework/criterion | Student enrolment through class parent | Explicit Tutor capability AND tutor assignment |
| Announcement | Membership AND audience AND time-window | Tutor assignment AND audience AND time-window |
| Learner profile | Own profile | Owner enrolled in a Tutor-linked class; approved safe profile fields only |
| Writing submission | Own plus consistent homework/module/class; draft or reviewed released projection | Explicit marking/read capability plus linked class |
| Online test/question/passage | Module-class enrolment or own valid entrance assignment | Assigned module class; entrance Tutor scope requires reviewed explicit binding |
| Attempt/answer | Own attempt and matching test/question/subject chain | Test/class scope; no global Tutor read |
| Practice set/item/attempt | Own complete set/item/question chain; sourceAnswer same owner | No human Tutor access unless explicitly catalogued |
| Enrolment/event/settings/token internals | Deny default human content access | Deny default; admin/internal service boundary |

The table is a proposed scope specification [ASSUMED], implementing the map/context constraints [VERIFIED: docs/migration/lms/CONTENT-TYPE-MAP.md:14-75; 03-CONTEXT.md, P3-13..15]. **Entrance tests have no module/class by design; assignment alone binds Student scope, not a Tutor's class authority.** Do not broaden every Tutor to every entrance record. The batch must choose explicit same-class student assignment traversal or deny human Tutor operations until an explicit relationship exists. This is an unresolved contract detail, not a reason to add an LMS admin role. [ASSUMED]

Use allowlist output constructors for each use case. An unpublished Student submission must never contain any `ai*`, `tutor*`, `finalScore` or populated job internals. A released Student response exposes only reviewed release fields, never raw advisory drafts by wildcard. Protect nested populated submissions, learner relations, answer keys, option correctness, explanations and attempt answer snapshots before submission; Tutor population remains scoped. Private flags protect always-secret fields but cannot represent conditional disclosure. Resolve every private file to its owning authorized record before byte delivery; signed provider URLs and zoomLink are not generic reference fields. [VERIFIED: 03-CONTEXT.md, P3-14/P3-15; docs/migration/lms/CONTENT-TYPE-MAP.md:31-61] Exact allowlists and release predicates belong in the batch and tests. [ASSUMED]

## Query-Backed Index Dispositions

Read the source ensure-indexes implementation rather than porting migrations. The following source index names/table/columns are quoted from that file; target table and index names must be explicitly proposed and reviewed. Use metadata to resolve physical tables, scalar column names and join columns. Do not invent a combined relation foreign-key column on the base row. [VERIFIED: $LMS_SOURCE/apps/backend/src/bootstrap/ensure-indexes.ts:15-26,118-156,207-212,377-382,426-471,689-794,826-966,1169-1172,1223-1226,1276-1279]

| Source index/table(columns) | Decision and retained query |
|---|---|
| `subject-level_unique_key_unique` / `subject-level(unique_key)` | Retain invariant: canonical subject+level pair lookup |
| `academic-period_year_type_sequence_unique` / `academic-period(year,type,sequence)` | Retain invariant; target periodType column mapping explicit |
| `onlinetestsubmission_student_test_key_unique` / `onlinetestsubmission(student_test_key)` | Retain invariant: start/resume one Student/test attempt |
| `onlinetestanswer_answer_key_unique` / `onlinetestanswer(answer_key)` | Retain invariant: one answer per attempt/question |
| `questionset_set_key_unique` / `questionset(set_key)` | Retain invariant: one owner/subjectLevel set |
| `questionsetitem_item_key_unique` / `questionsetitem(item_key)` | Retain invariant: one question per set |
| `lmsuser_email_unique`, `lmsuser_username_lower_unique`, `lmsuser_auth_0_user_id_unique` | Drop all LMS identity indexes; platform identity owns guarantees |
| `level_name_unique` / `level(name)`; `level_value_unique` / `level(value)` | Retain invariant: exact seeded name and grade lookup |
| `subject_name_unique` / `subject(name)` | Retain invariant: curated subject lookup |
| `campus_code_unique` / `campus(code)` | Retain only with retained stable reference code; no old identity prefix need |
| `eventlog_dedupe_key_unique` / `eventlog(dedupe_key)` | Retain invariant: idempotent append |
| `eventlog_user_id_id_idx` / `eventlog(user_id,id)` | Retain only for retained per-person cursor audit query |
| `eventlog_event_type_occurred_at_idx` / `eventlog(event_type,occurred_at)` | Retain only for retained event/time query |
| `eventlog_source_type_source_id_idx` / `eventlog(source_type,source_id)` | Retain only for retained source-record history query |
| `whs_cron_scan_idx` / `writinghomeworksubmission(status,ai_job_status,marked_at)` | DROP: replaced queue scan/job state |
| `whs_submitted_at_idx` / `writinghomeworksubmission(submitted_at)` | Retain: marking queue ordering |
| `writinghomework_time_window_idx` / `writinghomework(start_date,end_date)` | Retain: current homework feed |
| `class_time_window_idx` / `class(start_date,end_date)` | Retain: active member classes |
| `module_time_window_idx` / `module(start_date,end_date)` | Retain: current member modules |
| `announcement_time_window_idx` / `announcement(start_date,end_date)` | Retain: visible announcement windows |
| `questionattempt_student_question_attempted_idx` / `questionattempt(attempted_at)` | Re-evaluate: source mastery hook now uses stored state; retain only if latest-attempt history query remains. Name is misleading; no student/question scalar columns |
| `questionsetitem_next_review_at_idx` / `questionsetitem(next_review_at)` | Retain: due review scan |
| `knowledgepoint_code_unique` / `knowledgepoint(code)` | Retain invariant: canonical catalogue code |
| `strand_unique_key_unique` / `strand(unique_key)` | Retain invariant: subject/name strand |
| `onlinetestassignment_student_test_key_unique` / `onlinetestassignment(student_test_key)` | Retain invariant: idempotent assignment pair |

Target examples such as `lms_writing_submissions(submitted_at)` and `lms_question_set_items(next_review_at)` are **[ASSUMED]** until their schema collection names and metadata mapping are approved. 03-01 must convert every retained row to exact target table/column/query/index/uniqueness rationale; conditional rows with no retained query are dropped explicitly. No legacy SQL dedupe/backfill is needed for empty new LMS data. Required uniqueness is a cross-engine invariant, separated from the one PostgreSQL-only optional query bootstrap. That optional bootstrap must execute **zero SQL on SQLite** and prove first/second boot and wrong-definition handling; do not adopt source name-only checks or swallowed invariant failures. [ASSUMED]

## Don't Hand-Roll

| Problem | Use instead | Reason |
|---|---|---|
| Identity provisioning/subject ownership | Existing platform identity writes | Preserve blocking creates, ownership and job-backed deactivation |
| Authentication/grant cache/client binding | Existing user bearer strategy and admitted grants | Avoid duplicate admission or cross-app trust |
| Queue state and worker | Existing platform jobs; Phase 7 handler | Source cron state and queue dependency are obsolete |
| Private upload bytes | Existing platform private storage | One private provider, scoped delivery |
| Rich text storage | Two existing text-backed custom field declarations | No editor dependency for persistence |
| Component content and relation validation | Small tested domain services plus document middleware | Correct layer has full effective data |

Table recommendations [ASSUMED], grounded in [VERIFIED: apps/backend/src/index.ts:42-59,67-108; docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md:23-29,64-68; docs/adr/0004-strapi-verifies-keycloak-access-tokens.md:59-67; source custom-field/middleware definitions cited above].

## Code Examples

Minimal storage-compatible registration; literals below come from source registration, not a proposed editor implementation. [VERIFIED: $LMS_SOURCE/apps/backend/src/index.ts:95-98]

```ts
strapi.customFields.register([
  { name: 'math-markdown', type: 'text' },
  { name: 'math-markdown-inline', type: 'text' },
]);
```

Trusted-admission pattern: the current function is `admittedFunctionApiGrants(state, application, operation)` and returns null unless the exact prior gate matches. The route supplies a fixed operation; the record policy must not derive it from request input. [VERIFIED: apps/backend/src/platform/function-api-gate.ts:26-33] Proposed adapter behavior: obtain that admission, apply the registry's collection filter/entity predicate and construct its explicit projection; otherwise deny. [ASSUMED]

## Runtime State Inventory

| Category | Observation and action |
|---|---|
| Stored data | New LMS tables start empty; source-data ETL and 43 source migrations are excluded. No source database was read. Preserve current platform data; no development reset is authorized. [VERIFIED: 03-CONTEXT.md, Phase Boundary/P3-11/P3-19] |
| Live service configuration | No remote service inspected or changed. Realm import needs four reviewed LMS users; importing source UI/runtime settings is excluded. This is unobserved remote state, not evidence that none exists. [VERIFIED: task constraints; realm import users array] |
| OS registrations | Not inspected; phase plans introduce no OS service rename or registration. Do not claim a machine-wide negative. [ASSUMED] |
| Secrets/environment | No secret files read/copied. LMS seed flag gates seed only; tracked remote identity provisioning and verification remain off. Existing shared private-file names supersede historical storage variables. [VERIFIED: 03-CONTEXT.md, P3-04/P3-12; docs/contract-gaps/lms-platform-packages-approval.md, operator direction 4] |
| Build artifacts | Existing installed dependencies resolved locally; never copy source dependencies. Generated backend types require approved regeneration after real schemas, and stale dist artifacts must not count as model evidence. [ASSUMED] |

## Common Pitfalls

- **Partial schema approval:** preparing records per implementation wave leaves indirect shared effects uncovered. Approve the entire schema/component/JDL/identity/seed/scope/index/registration batch first. [VERIFIED: 03-CONTEXT.md, P3-01..03]
- **Source field loss:** relying on the short draft removes active behavior. Gate completeness against all 248 companion rows and additions. [VERIFIED: 03-SOURCE-DISPOSITIONS.md]
- **Release timestamp collision:** normal framework timestamps are populated even when the mark is unreleased. Test releasedAt independently and project reviewed fields only. [VERIFIED: installed Strapi implementation cited above] Target name remains [ASSUMED].
- **Tutor birthright escalation:** all active Tutors also receive Student birthright; class relation and operation branch determine authority, not the mere presence of Student or Tutor. [VERIFIED: docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md, Tutor scope; apps/backend/src/platform/effective-grants.ts:82-95]
- **Required relation false confidence:** source middleware comments describe older Strapi behavior; prove adapted guards on real 5.51 owner/inverse writes before asserting compatibility. [VERIFIED: source required-relation-middleware.ts:5-21] No compatibility claim rests on missing metadata.
- **Environment leakage in tests:** current disposable helper restores only its enumerated flags; add LMS seed/enablement and all new fixture flags to capture/restore, isolate ENV_PATH, disable telemetry/remote behavior. [VERIFIED: apps/backend/tests/helpers/lms-disposable-database.ts:74-80,123-145; apps/backend/tests/helpers/platform-job-runtime.ts:35-48] Changes are [ASSUMED] proposals.
- **SQLite green mislabeled PostgreSQL proof:** optional gates skip if unconfigured. Require explicit PostgreSQL availability and zero skipped required proofs before accepting DOM-10. [VERIFIED: apps/backend/tests/helpers/lms-disposable-database.ts:19-29; platform-job-runtime.ts:28-33]

## Approval Batch Design

03-01 prepares proposed records, manifest and verifier only. Group review records by academic/people, content/writing, tests/practice/audit, seeds/scope/invariants/registration as convenient, but require one indivisible decision. Every record names csrm/lms and shared identity records also iam. Include concrete schema/component paths, JDL mapping, source-field matrix, ownership/inverses, privacy, persisted constraints/defaults, compatibility, restart, rollback and validation. No production mutation or synthetic approval. [VERIFIED: 03-CONTEXT.md, P3-01..05] Proposed grouping is [ASSUMED].

Reuse the Phase 2 manifest/verifier semantics, including exact-byte SHA-256 records/control/plan digests, canonical path coverage, baseline revision/tree, reviewed revision ancestry, wholeBatch, attributable date/operator/decision, pending placeholders, material-amendment refusal and sequenced overlap-aware implementation drift checks. Quote precedent constants accurately: `"PENDING_REVIEW_COMMIT"`, `"APPROVE"`, modes `"pending"`, `"approved"`, `"implementation"`. Reject path escapes, symlinks/non-files, missing records, partial decisions, changed plans/controls, uncovered schema/component/generated files and source drift. [VERIFIED: scripts/lms/verify-phase2-contract-batch.mjs:7-39,55-114,217-240]

Phase 2's accepted amendments and completed status supersede its historical pending prose; do not resurrect outbox migration, static API token transport, old private-storage names, old fonts or acceptance exceptions as new Phase 3 permission. Existing approved behavior remains baseline. [VERIFIED: docs/contract-gaps/lms-platform-packages-approval.md:1-44; docs/adr/0008-platform-job-runner-instead-of-pg-boss.md, Acceptance; docs/adr/0009-swappable-design-tokens.md, Acceptance]

## Environment Availability

Observed this session without starting the application or containers. [VERIFIED: local read-only CLI/module-resolution probes, 2026-11-04]

| Dependency | Availability | Version/evidence | Planning consequence |
|---|---|---|---|
| Node | Available | `v24.21.0` | Existing backend tooling |
| pnpm | Available | `11.24.0` | Existing scripts |
| Backend runtime/database packages | Installed, resolved | Strapi `5.51.0`, sqlite driver `12.8.0`, pg `8.23.1` | No installation proposed |
| Docker client/server | Available | `28.4.0 / 28.4.0` | Does not establish disposable database availability |
| psql/pg_isready | Not on inspected PATH | Get-Command returned no entries | Node pg-based existing gate can be used |
| Disposable PostgreSQL gate | Not configured by complete required environment tuple | No credential values read/output | Execution must provision/resolve dedicated gate before required PostgreSQL proof |

No current PostgreSQL version or running gate is asserted. Existing dedicated gate uses `127.0.0.1:15432`, database matching `/^iam_pg_gate(?:_[a-z0-9_]+)?$/`; it requires `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD`, `IAM_PG_GATE_DB` and `LMS_PG_GATE_DISPOSABLE_DATABASE === IAM_PG_GATE_DB`. Helpers create/drop only their owned disposable schema/database. [VERIFIED: apps/backend/tests/helpers/lms-disposable-database.ts:19-25,32-68; apps/backend/tests/helpers/lms-birthright-postgres-gate.ts:23-29,35-59]

## Validation Architecture

### Test Framework

| Property | Value |
|---|---|
| Framework | Existing `node:test` with compiled strict TypeScript |
| Test config | `apps/backend/tests/tsconfig.json` |
| Existing supported full backend command | `pnpm --dir apps/backend test` |
| Compile changed source | `pnpm --dir apps/backend exec tsc --pretty false` |
| Compile tests | `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` |
| Proposed quick unit command, after file creation | `pnpm --dir apps/backend exec node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-domain-scope.unit.test.js .tmp/tests-dist/tests/lms-domain-model.unit.test.js` |
| Existing disposable runtime | `bootDisposableStrapi`; explicit both-engine wrappers modeled on `bootPlatformJobRuntime` |

Existing command/config/output facts: `"outDir": "../.tmp/tests-dist"`, `"rootDir": ".."`, test script compiles both source and tests then runs serialized `*.test.js` with `--test-timeout=600000`. [VERIFIED: apps/backend/package.json:14; apps/backend/tests/tsconfig.json:2-16] New filenames and quick command are [ASSUMED] proposals; check expected compiled files exist before invoking them and fail if missing. Unit quick target is under 30 seconds; no measured duration is claimed.

### Phase Requirements → Test Map

Every new test below is a Wave 0 gap and a proposed file. No passing proof is asserted. [ASSUMED]

| Req | Behavior | Test type | Proposed test |
|---|---|---|---|
| DOM-01 | Batch coverage, JDL completeness, approved-platform preservation | Static/unit | `lms-domain-model.unit.test.ts`; contract-batch verifier tests |
| DOM-02 | Nine academic types, membership separation, effective parent guards | Real boot/integration | `lms-domain-schema.integration.test.ts`; `lms-domain-relations.integration.test.ts` |
| DOM-03 | Four content types, private uploads, access windows | Integration/unit | Schema, relation and scope suites |
| DOM-04 | Components/settings, unreleased writes and text storage | Integration/unit | Schema, release and scope suites |
| DOM-05 | Seven test types, inline option storage, attempt/answer/assignment/token constraints | Integration/concurrency | Schema, relation and uniqueness suites |
| DOM-06 | Profile 1:1, practice chains, append-only events | Integration | Relations, audit, practice suites |
| DOM-07 | Exact catalogue count/grants, repeat/off and CSRM/IAM preservation | Real boot/integration | `lms-domain-seeds.integration.test.ts` |
| DOM-08 | Ordered 266-row KP seed, nine strands, four subjects, fixture production exclusion | Real boot/integration | Seed suite and realm/subject static parity |
| DOM-09 | List/detail/mutation/population scope and safe release projection | Unit plus real document integration | `lms-domain-scope.unit.test.ts`; `lms-domain-scope.integration.test.ts` |
| DOM-10 | No SQLite query-index SQL; PostgreSQL first/second boot; uniqueness races; thin lifecycle behavior | Unit plus both-engine integration | `lms-domain-indexes.unit.test.ts`; indexes/relations/uniqueness suites |

**Wave 0 gaps:** exact test files and compiled selectors, source-field completeness check, isolated LMS runtime wrapper, all new environment save/restore guards, no-network traps, concurrent-connection fixtures and required PostgreSQL runner. Include paired-adversarial identities: Student A/B, assigned/unassigned Tutor, dual-role person, no-enrolment caller, inactive/anonymous/source-service/cross-app caller, forged owner, cross-test answer, mismatched passage/KP/sourceAnswer, nested populations and unknown operation/id. [ASSUMED]

### Supported Database Commands and Sampling

Run from repository root. Existing scripts support:

```powershell
pnpm --dir apps/backend test
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm test
pnpm --dir apps/csrm test:e2e
pnpm --dir apps/csrm api:check
```

Backend scripts are verified above; CSRM commands are the standing context/roadmap gate, not newly executed evidence. [VERIFIED: apps/backend/package.json:14; 03-CONTEXT.md, P3-17] PostgreSQL tests use the same compiled integration test commands with the four guarded variables configured and explicit dialect assertion; SQLite runs separately with PostgreSQL variables removed/restored and a fresh owned file. Do not give a DATABASE_URL pointing at an existing application database. A required PostgreSQL gate that skips or falls back to SQLite is blocked evidence, not pass. [ASSUMED]

Per task: fresh compilation and focused tests; per shared-backend plan: full standing gate including unchanged CSRM authorization matrix, CSRM typecheck/unit/E2E/api:check and unchanged Phase 8 performance spec. At phase exit: all real types on/off, seed repeat/off, both engines, negative scope/release cases, comparable frozen Phase 1 base my_requests latency and boot/model impact. Reuse the frozen performance procedures and quiet-host conditions; no invented latency threshold or budget changes. ADR 0010 acceptance only follows implementation evidence. 03-01 may show existing baselines but marks every implementation-dependent proof blocked pending approval. [VERIFIED: 03-CONTEXT.md, P3-17/P3-18; docs/adr/0007-app-scoped-grants-and-grant-cache.md, Acceptance; docs/performance/lms-go-no-go.md:3-15]

## Security Domain

Security enforcement is not disabled in the inspected planning config, so include these applicable control families in plans. This is a threat/control mapping, not a standards-compliance certification. [VERIFIED: .planning/config.json, workflow object] Exact ASVS edition/control identifiers were not looked up during this network-restricted research; do not claim verified ASVS numbered compliance. [ASSUMED]

| Control family | Applicable surface | Required pattern |
|---|---|---|
| Authentication/session | Platform-owned only | Existing user bearer and trusted client binding; no identity clone or exam-login session |
| Access control | Every future human LMS operation | Grant admission + class/owner scope + list/detail consistency |
| Input validation | Admin and internal writes now | Effective relation checks, canonical keys, strict schemas, bulk guards |
| Cryptography/secrets | Exam token storage | Standard digest/secure token generation in future issue workflow; hash private/unique now |
| Data protection/file access | Learner details, marks, answers, attachments | Explicit allowlists, private provider, server-authorized delivery |
| Business logic/concurrency | Release, attempt uniqueness, mastery | No release path now; atomic invariants and transaction tests |

Controls are proposed planning requirements [ASSUMED], grounded in the current context and existing grant/identity/storage seams.

Threat tests: owner/class forgery (Tampering/Elevation), nested marks/keys leak (Information disclosure), cross-application bearer confusion (Spoofing/Elevation), duplicate attempt/answer races (Tampering), source-side effect port (Tampering), and seeded development people in production (Elevation). Standard mitigations are trusted admitted identity, fixed operation allowlists, metadata-aware unique constraints/transactions, explicit response constructors, no copied synchronizers and double fixture gating. [ASSUMED]

## State of the Art

| Historical source/draft | Current verified target baseline | Impact |
|---|---|---|
| Separate source identity and role enum | One IdamBox User, application-scoped roles and birthright | Profile-only learner data |
| Source queue/cron fields | Existing platform jobs and bounded runner | Persist draft relation now; handler Phase 7 |
| Dual human credentials | One user bearer | Do not copy older ADR transport paragraphs |
| Source provider storage config | Shared private provider | No new LMS storage subsystem |
| Draft platform job block | Accepted 17-field current model | Merge LMS additions only |

[VERIFIED: docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md, 2026-10-24 amendment; docs/adr/0004-strapi-verifies-keycloak-access-tokens.md:59-67; docs/adr/0008-platform-job-runner-instead-of-pg-boss.md, Acceptance; docs/contract-gaps/lms-platform-packages-approval.md, operator direction 4]

## Assumptions Log

Every proposal is subject to complete batch review; assumed details are not locked decisions. The companion's 248 disposition proposals are covered collectively below, not silently promoted to verified target state.

| # | Assumed claim / choice | Section | Risk if wrong |
|---|---|---|---|
| A1 | Exact target field names, enum storage/translations, strictness and retained source fields (all companion rows) | Model and companion | Lossy/incompatible schema |
| A2 | releasedAt mapping, release coherence and approved output allowlists | Model/scope | Mark disclosure or false release |
| A3 | Exact module/test paths, fixture keys/subjects, target table/index names | Architecture/seeds/indexes/validation | Uncovered file or identity mismatch |
| A4 | Cross-engine keys/constraints, transaction/seed/mastery serialization design | Architecture/lifecycles/seeds | Duplicate or inconsistent state |
| A5 | Three subjects, levels2–7, fifteen grade3–7 pairs plus English grade2 | Seeds | Reference mismatch; resolve in batch |
| A6 | Entrance Tutor binding and practice attempt/source-answer ownership details | Scope | Over-broad or denied access |
| A7 | Query-index conditional retention and no extra package needed | Stack/indexes | Speculative index/package expansion |
| A8 | Threat/control mapping and unit timing target | Security/validation | Unverified standard/duration claim |
| A9 | Uninspected OS/live state requires no migration in this code-only model milestone | Runtime inventory | Hidden state not addressed |

## Open Questions / Concrete Gaps

These are proposal gaps for 03-01, not questions to the operator during planning.

1. Freeze exact target schema attributes/enum defaults/privacy/inverses from all 248 dispositions and additions; include JDL enum/storage mapping and canonical existing `IdamboxJob` relation.
2. Choose and explicitly cover the business release field and projections; full source ai drafts are not automatically safe released fields.
3. Freeze four new people/subjects and matching realm/helper fixtures without modifying existing actors.
4. Specify cross-engine reference seed concurrency and required unique-key enforcement; no PostgreSQL advisory-lock-only SQLite path.
5. Decide entrance-test Tutor scope within the fixed class-assignment boundary, default deny until bound.
6. For each optional index, freeze exact target metadata-resolved table/columns and retained query; drop unneeded event/latest-attempt rows.
7. Prove real 5.51 required/inverse/component middleware behavior, both-engine uniqueness and new helper environment isolation.
8. Supply future execution PostgreSQL proof and comparable performance observations; no runtime test was performed by this research.

Items 1–8 are unresolved implementation proposals [ASSUMED]; approval itself remains pending by locked context.

## Sources and Metadata

**Primary:** opened phase context, project/workstream guides and requirements; migration brief/map/phases/inventory; current JDL and catalogue; ADR 0002/0004/0007–0010 and accepted Phase 2 amendments; Phase 2 batch verifier/manifest; backend register/bootstrap/identity/grant/policy/test helpers; all 29 source schemas/two components, 16 source lifecycle files, source index/bootstrap/seed/manifest and middleware; installed framework source. Individual source values and paths are cited alongside claims and exhaustively in the companion. [VERIFIED: reads recorded in this research session]

No source data, secret files, dependencies or history were copied; no remote calls, application boots, commits or source writes were made. The graph status reported graph integration disabled; no graph relationships were treated as evidence. The external research/cache seam was not used because this task is installed-source research with a network restriction and only the two owned output files may be written. The confidence helper classifies an unknown local provider as LOW; it does not model direct repository-definition authority. Consequently source observations retain explicit file provenance, while all implementation recommendations remain assumptions requiring batch review. [VERIFIED: local read-only tool results; confidence classifier result/provider mapping read this session]

**Confidence breakdown:** model inventory HIGH from opened definitions and counted manifest; implementation architecture MEDIUM from existing seams plus explicit assumptions; compatibility/runtime/performance not yet proven. No package currency/registry/ASVS compliance claim is made. **Valid until:** re-check source and shared backend before execution; source/draft drift invalidates exact dispositions. [ASSUMED]

