# LMS domain model: registrar, lifecycle services, invariants, indexes, boot order and phase evidence

Affected workstreams: **csrm, lms, iam**. Status: **PROPOSED; pending whole-batch approval** (batch `lms-phase3-03-01`, manifest `docs/contract-gaps/lms-domain-model-approval.md`). Prepared 2026-11-04 by plan 03-01. Nothing here is implemented or approved until the operator approves the whole batch.

## Scope

How the LMS model is wired into the shared backend (DOM-10, P3-07, P3-09, P3-16, P3-18): the registrar `apps/backend/src/lms/register.ts`, the shared rule types in `apps/backend/src/lms/model/rules.ts`, the UID list `apps/backend/src/lms/model/uids.ts`, the disposition of every source lifecycle and document middleware, the cross-engine unique keys in `apps/backend/src/lms/model/database-invariants.ts`, the PostgreSQL-only optional query indexes in `apps/backend/src/bootstrap/ensure-lms-indexes.ts`, the boot order in `apps/backend/src/index.ts`, generated types, the LMS test runtime and the phase-exit evidence.

## Effect per workstream

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | Every boot runs two more invariant steps over LMS tables only (before the administration-boot return, every boot mode). The LMS Document Service middleware passes every non-LMS UID straight to `next()`, so CSRM writes behave exactly as before. A boot can now be refused by an LMS invariant violation, which only LMS rows can cause. | Full backend suite, CSRM authorization matrix, CSRM typecheck, unit, E2E, api:check and the Phase 8 performance spec run at every shared-backend plan (D-21, P3-17). |
| lms | Domain rules in `src/lms/`, physical unique keys on both engines, optional query indexes on PostgreSQL. | New. |
| iam | Existing identity, job and Role invariants keep their order and run before the LMS ones; the identity-write middleware (`registerIdentityWrites`) and grant invalidation stay registered first; the LMS registrar never handles `api::idambox-user.idambox-user` or any platform UID. | Platform seams unchanged. |

## Registrar (`apps/backend/src/lms/register.ts`)

`registerLmsModel(strapi: Core.Strapi): void`, called once in `register()` of `apps/backend/src/index.ts` immediately after `registerGrantInvalidation(strapi);` and before `registerIdamboxUserProvisioning(strapi);`, unconditionally (never behind `IDAMBOX_APP_LMS_ENABLED` or `IDAMBOX_SEED_LMS`, D-02). It:

1. registers the two text custom fields first (03-07 Task 1; see `docs/contract-gaps/lms-domain-writing-tests.md`);
2. installs **one** `strapi.documents.use` middleware. It calls `next()` immediately unless `context.uid` has a registered rule and the action is a write (`create`, `update`, `delete`, `clone`, `publish`, `unpublish`, `discardDraft`); otherwise it loads the current row with its relations inside the call, runs the rule with the effective state, calls `next()`, and translates an `LmsDomainError` into the framework's `ValidationError` whose message starts with the stable code and whose details carry `{ code }`. A unique violation from either driver on an LMS index (PostgreSQL `23505` naming an `lms_` index, SQLite `UNIQUE constraint failed` on an `lms_` table) becomes `LMS_DUPLICATE_KEY`. Other errors propagate unchanged;
3. installs `strapi.db.lifecycles.subscribe` guards for the LMS models: `beforeCreateMany`, `beforeUpdateMany` and `beforeDeleteMany` are refused (`LMS_BULK_WRITE_FORBIDDEN`) unless their `where` pins exactly one existing row by a scalar `id` or `documentId` (single-row target, fail closed; any operator, extra key or array refuses), in which case the per-row rule applies; `beforeUpdate` and `beforeDelete` through `strapi.db.query` resolve the single row the same way and apply the release, token, enrolment and append-only guards of the record that owns the UID.

The document-rule and bulk-guard UID sets are derived from the rule tables that the family modules export (`reference.ts`, `class.ts`, `content.ts`, `writing.ts`, `online-test.ts`, `attempt.ts`, `practice.ts`, `people.ts`); wiring a new family module is an explicit edit of `register.ts` in that family's plan. Business rules never live in the registrar.

## Shared rule types (`apps/backend/src/lms/model/rules.ts`)

`LmsDomainError` (a stable `code` and a safe message without row data), `LmsDocumentRule` (`uid`, the handled actions, and `check(context, current)` receiving the Document Service context and the current persisted row with relations), the current-row loader, and the code catalogue:

| Code | Meaning |
|---|---|
| `LMS_REQUIRED_RELATION` | A required relation would be missing after the write, from either side |
| `LMS_IMMUTABLE_IDENTITY` | An identity field or identity relation would change after create |
| `LMS_FORGED_KEY` | A supplied server-derived value differs from the derived one |
| `LMS_DUPLICATE_KEY` | A physical unique key collided (both engines) |
| `LMS_RELATION_MISMATCH` | Related records disagree (other subject, other test, other owner, other set) |
| `LMS_RELATION_INPUT_INVALID` | A relation input shape is unknown or uses numeric ids |
| `LMS_MEMBERSHIP_CONFLICT` | One person in both `students` and `tutors` of a class |
| `LMS_FIELD_INVALID` | A scalar violates its rule (window order, enum outside the stored set, duration, score, status pairing) |
| `LMS_DEPENDANTS_EXIST` | A delete would orphan dependants |
| `LMS_BULK_WRITE_FORBIDDEN` | A bulk database write not pinned to one row |
| `LMS_RELEASE_WRITE_FORBIDDEN` | A write would release a writing mark |
| `LMS_SERVER_OWNED_FIELD` | Client input names a server-owned field |
| `LMS_EXAM_TOKEN_WRITE_FORBIDDEN` | Any write to the exam attempt token table |
| `LMS_ENROLMENT_TRANSITION_FORBIDDEN` | An enrolment status change or provisioning link |
| `LMS_EVENT_LOG_APPEND_ONLY` | A write to the event log outside `appendLmsEvent` |
| `LMS_DATABASE_INVARIANT_VIOLATION` | Boot found duplicate keys or a nullable key column; nothing is repaired |
| `LMS_INDEX_DEFINITION_MISMATCH` | An approved optional index name exists with another definition |

Seed, scope and test codes (`LMS_CATALOGUE_INVALID`, `LMS_REFERENCE_DATA_INVALID`, `LMS_REFERENCE_SEED_COLLISION`, `LMS_REFERENCE_SEED_CONFLICT`, `LMS_DEV_FIXTURE_PREREQUISITE_MISSING`, `LMS_DEV_FIXTURE_IDENTITY_CONFLICT`, `LMS_PROJECTION_DENIED`, `LMS_TEST_NETWORK_FORBIDDEN`) are defined by the modules that raise them; `CATALOGUE_ROLE_APPLICATION_CONFLICT` keeps the CSRM seeder's spelling.

## Source lifecycle and middleware dispositions (P3-09)

The source has 16 content-type lifecycle files and two document middlewares (plus their helpers `effective-relation` and `single-row-target`). Nothing is copied as a file; behaviour is ported by intent into tested services.

| Source | Target module and plan | Retained | Dropped or deferred |
|---|---|---|---|
| `level/lifecycles.ts` | `reference.ts`, 03-02 | Identity immutability, dependant-delete and bulk guards | Legacy repair |
| `subject/lifecycles.ts` | `reference.ts`, 03-02 | Name immutability, dependant-delete and bulk guards | Legacy repair |
| `subject-level/lifecycles.ts` | `reference.ts`, 03-02; `class.ts`, 03-04 | Derived key, effective parents, identity immutability, inverse unlink and delete guards | Null-key backfill, legacy repair |
| `strand/lifecycles.ts` | `reference.ts`, 03-03 | Derived key, subject immutability, delete guard | Reserved-id migration |
| `knowledgepoint/lifecycles.ts` | `reference.ts`, 03-03 | Code canonicalisation, immutability, same-subject and grade rules, delete and bulk guards | `LEGACY-` codes, backfills |
| `campus/lifecycles.ts` | `reference.ts`, 03-03 | Code uniqueness and immutability | Code auto-assignment, login-id prefix |
| `lmsuser/lifecycles.ts` | `people.ts`, 03-10 | Learner field validation | Auth0 and Better Auth synchronisation, passwords, login ids, activation mail (identity is platform-owned) |
| `eventlog/lifecycles.ts` | `audit/event-log.ts`, 03-10 | Append-only refusal of ORM and admin writes | Raw-insert bypass (replaced by a scoped trusted context) |
| `onlinetest/lifecycles.ts` | `online-test.ts`, 03-07 | Duration predicate, target rule, type and delivery immutability with dependants | Start, resume, submit, grading, import (Phases 4 and 8) |
| `onlinetestquestion/lifecycles.ts` | `online-test.ts`, 03-07 | Passage and KP consistency | Authoring and import |
| `onlinetestsubmission/lifecycles.ts` | `attempt.ts`, 03-08 | Derived key, immutable parents | Timer sweep, submit and grading handlers |
| `onlinetestanswer/lifecycles.ts` | `attempt.ts`, 03-08 | Derived key, answer-in-test rule | Grading |
| `onlinetestassignment/lifecycles.ts` | `attempt.ts`, 03-08 | Derived key, immutable parents, server-owned bookkeeping | Exam link issue, send, revoke, redemption (Phase 8) |
| `questionset/lifecycles.ts` | `practice.ts`, 03-09 | Derived key, immutable owner and subject-level | Materialisation endpoint |
| `questionsetitem/lifecycles.ts` | `practice.ts`, 03-09 | Derived key, sourceAnswer chain | none |
| `questionattempt/lifecycles.ts` | `practice.ts` and `practice/mastery.ts`, 03-09 | Mastery update, now in one transaction, idempotent and race-safe | Swallowed best-effort hook |
| `documents/required-relation-middleware.ts` | `class.ts` and `effective-relations.ts`, 03-04, reused by 03-05..03-10 | Required relations on owner and parent sides, on 5.51 input shapes, scoped to LMS UIDs | Any global bypass flag |
| `documents/onlinetestquestion-content-middleware.ts` | `online-test.ts`, 03-07 | Full effective option validation | Counting bare component pivots |

Video upload subscribers and provider actions, identity subscribers, remote mail, queue dispatch and marking worker registration are not Phase 3 lifecycle work; the platform job worker registry is unchanged.

## Cross-engine unique keys (`apps/backend/src/lms/model/database-invariants.ts`)

`ensureLmsDatabaseInvariants(strapi)` follows the identity invariants pattern: it resolves every table and column from `strapi.db.metadata` (never guessed names), checks existing rows for duplicates and for nulls in key columns and refuses with `LMS_DATABASE_INVARIANT_VIOLATION` without repairing anything, creates each missing unique index with its approved name (at most 63 bytes), and accepts an index created by a concurrent boot only after confirming its definition in the catalog (SQLite `sqlite_master` and `PRAGMA index_info`; PostgreSQL `pg_index`). Arbitrary errors propagate. It runs on **both** engines in every boot mode. Keys are a registry that each family plan extends:

| Index name | Table (collectionName) | Columns (attribute → metadata column) | Retained purpose | Plan |
|---|---|---|---|---|
| `lms_levels_name_uq` | `lms_levels` | `name` | Exact seeded level lookup | 03-02 |
| `lms_levels_value_uq` | `lms_levels` | `value` | Grade lookup, KP grade rule | 03-02 |
| `lms_subjects_name_uq` | `lms_subjects` | `name` | Curated subject lookup | 03-02 |
| `lms_subject_levels_unique_key_uq` | `lms_subject_levels` | `uniqueKey` | One subject-level per subject and level | 03-02 |
| `lms_academic_periods_identity_uq` | `lms_academic_periods` | `year`, `periodType`, `sequence` | One period per year, type and sequence | 03-03 |
| `lms_campuses_code_uq` | `lms_campuses` | `code` (nulls allowed) | Stable campus reference | 03-03 |
| `lms_strands_unique_key_uq` | `lms_strands` | `uniqueKey` | One strand per subject and normalised name | 03-03 |
| `lms_knowledge_points_code_uq` | `lms_knowledge_points` | `code` | Canonical KP code | 03-03 |
| `lms_online_test_attempts_student_test_key_uq` | `lms_online_test_attempts` | `studentTestKey` | One attempt per Student and test | 03-08 |
| `lms_online_test_answers_answer_key_uq` | `lms_online_test_answers` | `answerKey` | One answer per attempt and question | 03-08 |
| `lms_online_test_assignments_student_test_key_uq` | `lms_online_test_assignments` | `studentTestKey` | One assignment per Student and test | 03-08 |
| `lms_exam_attempt_tokens_token_hash_uq` | `lms_exam_attempt_tokens` | `tokenHash` | Token hash identity | 03-08 |
| `lms_question_sets_set_key_uq` | `lms_question_sets` | `setKey` | One set per owner and subject-level | 03-09 |
| `lms_question_set_items_item_key_uq` | `lms_question_set_items` | `itemKey` | One item per set and question | 03-09 |
| `lms_learner_profiles_user_uq` | the join table of `lms-learner-profile.idamboxUser` (from metadata `joinTable.name`) | its IdamBox User join column (`joinTable.inverseJoinColumn.name`) | One profile per IdamBox User | 03-10 |
| `lms_event_logs_dedupe_key_uq` | `lms_event_logs` | `dedupeKey` | Idempotent append | 03-10 |

The same step verifies that every attribute declared with `column.notNullable` is physically NOT NULL on both engines; if the framework did not materialise it, boot refuses (no ALTER), and the executor returns to this checkpoint as a material finding. Key derivation and forged-key refusal happen in the rule modules; the index is the atomic backstop, never replaced by a find-before-create check. Concurrency tests use independent connections on PostgreSQL and serialized writes on SQLite.

## PostgreSQL-only optional query indexes (`apps/backend/src/bootstrap/ensure-lms-indexes.ts`)

`LMS_QUERY_INDEXES` declares each index with its UID, attribute names (resolved to the physical table and columns through `strapi.db.metadata`), approved name and the retained query it serves, written beside the definition. `ensureLmsIndexes(strapi)` returns immediately, issuing no SQL at all, unless the dialect is PostgreSQL. On PostgreSQL, within the configured schema, it reads each existing definition from `pg_index`, `pg_class`, `pg_namespace` and `pg_attribute` (not by name alone), creates the index when absent (`CREATE INDEX` on the resolved schema, table and columns; non-unique, no predicate, no expression), accepts an existing index only when its table, columns, order and uniqueness match, and otherwise refuses the boot with `LMS_INDEX_DEFINITION_MISMATCH`, leaving the index in place. A duplicate-name failure from a concurrent boot is accepted only after re-reading and matching the catalog definition; every other error propagates. It runs whatever `IDAMBOX_APP_LMS_ENABLED` says (the tables are always registered).

Retained (exactly six):

| Index name | Table | Columns | Retained query | Source index |
|---|---|---|---|---|
| `lms_writing_submissions_submitted_at_idx` | `lms_writing_submissions` | `submitted_at` | Marking queue ordering: submitted work oldest first for tutored classes (registry rows 17, 30) | `whs_submitted_at_idx` |
| `lms_writing_homeworks_window_idx` | `lms_writing_homeworks` | `start_date`, `end_date` | Current homework feed (row 13) | `writinghomework_time_window_idx` |
| `lms_classes_window_idx` | `lms_classes` | `start_date`, `end_date` | Active member classes (row 4) | `class_time_window_idx` |
| `lms_modules_window_idx` | `lms_modules` | `start_date`, `end_date` | Current member modules (class detail) | `module_time_window_idx` |
| `lms_announcements_window_idx` | `lms_announcements` | `start_date`, `end_date` | Visible announcement windows (row 6) | `announcement_time_window_idx` |
| `lms_question_set_items_next_review_at_idx` | `lms_question_set_items` | `next_review_at` | Due practice review (row 25) | `questionsetitem_next_review_at_idx` |

Column names shown are the expected metadata columns for the camelCase attributes; the implementation reads them from metadata and the test asserts the resolved names.

Dropped source indexes (flagged F-07 for the dropped optional ones):

| Source index | Reason |
|---|---|
| `whs_cron_scan_idx` (`status`, `ai_job_status`, `marked_at`) | The cron queue scan and its state columns are replaced by the platform job runner |
| `questionattempt_student_question_attempted_idx` (`attempted_at`) | The mastery update reads stored item state; no retained latest-attempt query exists (its name never matched its single column) |
| `eventlog_user_id_id_idx`, `eventlog_event_type_occurred_at_idx`, `eventlog_source_type_source_id_idx` | The event log has no human or HTTP read in the retained operations (administrator only; no capture or analytics endpoint); add back only with a retained query and evidence |
| `lmsuser_email_unique`, `lmsuser_username_lower_unique`, `lmsuser_auth_0_user_id_unique` | Identity uniqueness is owned by IdamBox User's platform invariants |
| `subject-level_unique_key_unique`, `academic-period_year_type_sequence_unique`, `onlinetestsubmission_student_test_key_unique`, `onlinetestanswer_answer_key_unique`, `questionset_set_key_unique`, `questionsetitem_item_key_unique`, `level_name_unique`, `level_value_unique`, `subject_name_unique`, `campus_code_unique`, `eventlog_dedupe_key_unique`, `knowledgepoint_code_unique`, `strand_unique_key_unique`, `onlinetestassignment_student_test_key_unique` | Not optional indexes: each becomes the cross-engine unique key in the table above |

The 43 source migrations, legacy dedupe and backfill steps are not ported: LMS tables start empty (D-07, D-24).

## Boot order in `apps/backend/src/index.ts`

```ts
  register({ strapi }) {
    ...
    registerIdentityWrites(strapi);
    registerGrantInvalidation(strapi);
    registerLmsModel(strapi);            // 03-02 (custom fields added inside it by 03-07)
    registerIdamboxUserProvisioning(strapi);
    ...
  },
  async bootstrap({ strapi }) {
    ...
    await backfillGrantsGeneration(strapi);
    await ensureLmsDatabaseInvariants(strapi);   // 03-02, every boot mode
    await ensureLmsIndexes(strapi);              // 03-15, every boot mode, no SQL on SQLite
    await disableUsersPermissionsRegistration(strapi);
    if (isAdministrationBoot()) return;
    ...
    await seedRiskRegisterWorkflow(strapi);
    await seedLmsData(strapi);                   // 03-11
    await seedLmsReferenceData(strapi);          // 03-12 Task 1
    await seedLmsDevelopmentData(strapi);        // 03-12 Task 2
    await reconcileDevelopmentPublicPermissions(strapi);
    ...
  },
```

Each call appears exactly once with its import. Existing calls keep their order; the job worker eligibility, attachment rescans and destroy hooks are unchanged.

## Generated types

`apps/backend/types/generated/contentTypes.d.ts` and `apps/backend/types/generated/components.d.ts` are regenerated with `pnpm --dir apps/backend strapi ts:generate-types` after each landing (tool output only; LF endings per `.gitattributes`). If the executor environment cannot run it, the regeneration is handed to the orchestrator; no plan hand-edits generated types.

## LMS test runtime (`apps/backend/tests/helpers/lms-domain-runtime.ts`)

Created by 03-02 Task 3; `apps/backend/tests/helpers/lms-disposable-database.ts` stays unchanged. Exports:

- `bootLmsDomainRuntime(label, options)`: wraps `bootDisposableStrapi`; saves and restores, on success and failure, `IDAMBOX_APP_LMS_ENABLED`, `IDAMBOX_APP_CSRM_ENABLED`, `IDAMBOX_SEED_LMS`, `NODE_ENV`, `CSRM_ENVIRONMENT` and `CSRM_DEV_IDENTITY` in addition to the helper's own list; forces `IDAMBOX_KEYCLOAK_PROVISIONING` and `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION` to `"false"`; replaces `globalThis.fetch` during the boot with a trap that throws `LMS_TEST_NETWORK_FORBIDDEN`; accepts a caller-owned disposable database for second-boot tests.
- `bothEngines(label, fn)`: runs SQLite always and PostgreSQL when the existing disposable gate is configured (`IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD`, `IAM_PG_GATE_DB`, `LMS_PG_GATE_DISPOSABLE_DATABASE`); when `LMS_PG_GATE_REQUIRED` is `"true"` and the gate is absent it **fails** instead of skipping. A skipped or SQLite-only run is never PostgreSQL evidence.

Test files owned by this record: `apps/backend/tests/lms-domain-invariants.integration.test.ts` (03-02, extended by 03-03, 03-08, 03-09, 03-10), `apps/backend/tests/lms-domain-indexes.integration.test.ts` and `apps/backend/tests/lms-domain-indexes.unit.test.ts` (03-15), `apps/backend/tests/lms-domain-boot.integration.test.ts` (03-16).

## Phase exit (03-16, 03-17) and the P3-18 remeasure

- `apps/backend/tests/lms-domain-boot.integration.test.ts`: for each combination of `IDAMBOX_APP_LMS_ENABLED` and `IDAMBOX_SEED_LMS` (true, false), through `bothEngines` with a fresh database each: all 30 UIDs and both components registered, both custom fields resolve, the registered `api::` UID set is identical across combinations, no route handler belongs to an `lms-` API, the users-permissions public and authenticated roles hold no permission naming an `lms-` UID; seed off with the core seed on leaves Application `lms` and nothing else LMS; seed on with `NODE_ENV` test yields 2 LMS Roles, 15 Functions, 38 FunctionAPIs, 266 knowledge points, two development classes and four development people.
- `.planning/workstreams/lms/phases/03-lms-domain-model/03-EVIDENCE.md` (03-16 Task 1, results recorded by the orchestrator in Task 2, decision by the operator in Task 3, cross-referenced by 03-17 Task 2): one row per DOM-01..DOM-10, ROADMAP SC1..SC4, P3-01..P3-19, edge item, flagged assumption A1..A7 and prohibition; the standing gate; the real-type remeasure; the "ADR 0010 decision" section with `Operator: pending`, `Date: pending`, `Decision: pending` until the operator writes it.
- `docs/performance/lms-go-no-go.md`: a `p3-after` snapshot written only by `node apps/backend/scripts/lms-benchmark/cli.mjs report --before=p1-before --after=p3-after --output=docs/performance/lms-go-no-go.md` after the full quiet-host run with all real LMS types registered; the existing operator decision block is unchanged. Boot to health, admin build, memory and base and synthetic `/api/v1/my_requests` p50/p95 are recorded against `p1-before` and `p1-after-3` as observations: no invented limit, no relaxed budget, no waiver; a noisy run is repeated under a new run id and both are kept (P3-18, ADR 0007).
- `docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md` (03-17): the status becomes Accepted with date and operator **only** after an attributed, dated ACCEPT in the evidence; an appended Acceptance section cites the evidence and lists the work still to come (Phase 4 routes and delivery, Phase 5 development identity adapter, Phase 7 publish, Phase 8 enrolment approval and exam-token issue and redemption, the impersonation contract gap). Context, Decision and Consequences stay as they are. On HOLD, 03-17 changes nothing.

## Compatibility, restart and rollback

- Compatibility: CSRM and IAM boots gain two LMS-only steps; their behaviour and data are unchanged. The optional index step executes no SQL on SQLite.
- Restart: invariants and indexes are idempotent; a second boot changes nothing.
- Rollback: before LMS rows exist, revert the plan commits and restart; dropping an approved optional index by hand is safe (the next boot recreates it). Unique keys are never relaxed once LMS rows exist; a violated invariant stops the boot for an operator decision rather than being repaired automatically.

## Tests that prove this record

| Test | Plan | Proves |
|---|---|---|
| `apps/backend/tests/lms-domain-reference.integration.test.ts` | 03-02 | The registrar passes a CSRM write through untouched; no LMS route exists; rules run on real Document Service writes |
| `apps/backend/tests/lms-domain-invariants.integration.test.ts` | 03-02, 03-03, 03-08, 03-09, 03-10 | Every key above on both engines; duplicate boot refused without repair; second boot unchanged; race cases; environment restored; network trapped; required PostgreSQL gate fails when absent |
| `apps/backend/tests/lms-domain-indexes.integration.test.ts` | 03-15 | Zero SQL on SQLite; first boot creates and second boot changes nothing on PostgreSQL; mismatch refused; concurrent boots |
| `apps/backend/tests/lms-domain-indexes.unit.test.ts` | 03-15 | Declaration equals the six retained indexes; names at most 63 bytes and unique; retained query text present; dropped ones absent |
| `apps/backend/tests/lms-domain-boot.integration.test.ts` | 03-16 | Whole model on and off, seed on and off, both engines |
| Standing gate | every shared-backend plan | `pnpm --dir apps/backend test`, CSRM typecheck, unit (`--maxWorkers=6`), api:check, E2E, Phase 8 performance spec |
