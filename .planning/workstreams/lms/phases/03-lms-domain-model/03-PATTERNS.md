# Phase 3: LMS domain model — Pattern Map

**Mapped:** 2026-11-04  
**Scope:** DOM-01..DOM-10; planning only. Approval remains pending.  
**Inputs:** `03-CONTEXT.md`, LMS roadmap Phase 3, `docs/migration/lms/PHASES.md`, `CONTENT-TYPE-MAP.md`, migration brief and draft JDL. Research was being prepared concurrently; this map records current repository evidence rather than assuming future research conclusions.

## File Classification

All paths below are repository-relative. **New/proposed** paths are planning assignments, not existing implementations. Expand each listed schema name into `apps/backend/src/api/<name>/content-types/<name>/schema.json`. The table deliberately groups files that share an implementation pattern; each named type remains a separate approval-batch entry.

| New/modified file or explicit family | Status | Role | Data flow | Closest tracked analog | Match |
|---|---|---|---|---|---|
| `docs/references/idambox-datamodel.jdl` | existing, modify LMS additions only | model | transform | current JDL plus LMS draft terminology | role |
| `docs/contract-gaps/lms-domain-*.md`, `lms-domain-model-approval.md` | proposed | config | batch | `docs/contract-gaps/lms-platform-packages-approval.md` | exact process |
| `scripts/lms/verify-phase3-contract-batch.mjs`, `.test.mjs` | proposed | utility/test | batch/file-I/O | `scripts/lms/verify-phase2-contract-batch.mjs`, `.test.mjs` | exact process |
| `lms-academic-period`, `lms-subject`, `lms-level`, `lms-subject-level`, `lms-strand`, `lms-knowledge-point`, `lms-campus`, `lms-class`, `lms-module` schemas | proposed | model | CRUD | `apps/backend/src/api/csrm-question/content-types/csrm-question/schema.json` | role |
| `lms-announcement`, `lms-material`, `lms-class-recording`, `lms-homework-video` schemas | proposed | model | CRUD/file-I/O | same schema analog; existing private storage registration | role |
| `lms-writing-homework`, `lms-criterion`, `lms-writing-submission`, `lms-writing-ai-settings` schemas | proposed | model | CRUD | same schema analog; single-type settings need an explicit kind difference | role |
| `lms-online-test`, `lms-online-test-question`, `lms-online-test-passage`, `lms-online-test-attempt`, `lms-online-test-answer`, `lms-online-test-assignment`, `lms-exam-attempt-token` schemas | proposed | model | CRUD | same schema analog | role |
| `lms-question-set`, `lms-question-set-item`, `lms-question-attempt`, `lms-event-log`, `lms-learner-profile`, `lms-enrolment` schemas | proposed | model | CRUD/event-driven | same schema analog | role |
| `apps/backend/src/components/lms/rubric-tier.json`, `test-option.json` | proposed | component | transform | no target component directory exists | none |
| `apps/backend/src/lms/register-lifecycles.ts`, domain validation/normalization services under `src/lms/` | proposed | middleware/service | event-driven/transform | `src/platform/register-grant-invalidation.ts`, `src/iam/identity/register-identity-writes.ts` beneath backend | role/data-flow |
| `apps/backend/src/index.ts` | existing, modify | config | event-driven/batch | its existing register/bootstrap ordering | exact |
| `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json`, `seed-lms-data.ts` | proposed | config/service | batch | `src/bootstrap/seed-csrm-data.ts` beneath backend | exact role/data-flow |
| `apps/backend/src/bootstrap/lms-reference-data.json`, `seed-lms-reference-data.ts`, `seed-lms-development-data.ts` | proposed | config/service | batch | core and CSRM seeders | role/data-flow |
| `apps/backend/src/keycloak/development-fixture-subjects.ts`, `docker/keycloak/import/idambox-realm.json` | existing, modify | config | batch | current fixed-subject pairing | exact |
| `apps/backend/src/policies/lms-record-scope.ts`, `src/lms/authorization.ts`, `record-scope.ts`, `projection.ts` beneath backend | proposed | middleware/service/utility | request-response/transform | generic gate, CSRM record-scope, collection-scope and released read services | role/data-flow |
| `apps/backend/src/bootstrap/ensure-lms-indexes.ts` | proposed | service | batch | `src/iam/identity/database-invariants.ts` beneath backend | partial: metadata/idempotence, not PostgreSQL-only |
| `apps/backend/tests/lms-domain-schema.integration.test.ts`, `lms-domain-seed.integration.test.ts`, `lms-domain-lifecycle.unit.test.ts`, `lms-domain-lifecycle.integration.test.ts`, `lms-record-scope.unit.test.ts`, `lms-record-scope.integration.test.ts`, `lms-domain-indexes.integration.test.ts` | proposed | test | batch/request-response/event-driven | disposable database helper and policy-isolation integration test | role/data-flow |
| `apps/backend/tests/helpers/lms-disposable-database.ts`, `apps/backend/tests/tsconfig.json` | existing, extend if needed | utility/config | batch | their current test boot/compilation contracts | exact |
| Phase 3 verification/runbook artifacts and `docs/performance/lms-go-no-go.md` evidence addition | proposed/modify | config | batch | frozen LMS benchmark and Phase 8 performance spec | exact process |

No `lms-class-membership` entity: the locked decision selects separate `students` and `tutors` relations. No Phase 4 routes/controllers, specification edits, frontend files, marking dispatch, public enrolment approval or token redemption belong in this inventory.

## Pattern Assignments

### Schema families and components

**Tracked analog:** `apps/backend/src/api/csrm-question/content-types/csrm-question/schema.json`, lines 1–14 and 47–52:

```json
{
  "kind": "collectionType",
  "collectionName": "csrm_questions",
  "info": {
    "singularName": "csrm-question",
    "pluralName": "csrm-questions",
    "displayName": "CSRM Question",
    "description": "Question and answer within a CSRM questionnaire"
  },
  "options": { "draftAndPublish": false },
  "pluginOptions": {}
}
```

```json
"questionnaire": {
  "type": "relation",
  "relation": "manyToOne",
  "target": "api::csrm-questionnaire.csrm-questionnaire",
  "inversedBy": "questions"
}
```

Copy the UID, namespace, options and explicit inverse-relation structure, substituting approved LMS attributes. Keep `lms_` physical collection prefixes. Register all schemas regardless of application flags. Components are persisted model components, not interface components; the target currently has no component analog. Source component shapes require a reviewed transformation into `lms.rubric-tier` and `lms.test-option`. Resolve rich-text custom-field registration before schema boot. Default Strapi `publishedAt` must not be reused without an approved mapping for business release time.

For every family, test real boot and metadata registration with LMS enabled and disabled, component resolution, inverse relations and defaults. Do not generate core CRUD routes along with schemas.

### Lifecycle registration and domain services

**Tracked analog:** `apps/backend/src/platform/register-grant-invalidation.ts`, lines 20–25:

```typescript
export function registerGrantInvalidation(strapi: Core.Strapi): void {
  const cache = grantCacheFor(strapi);
  strapi.documents.use(async (context, next) => {
    const catalogue = CATALOGUE.has(context.uid);
    if ((!catalogue && context.uid !== USER) || READS.has(context.action)) return next();
```

The LMS registrar should filter exact UIDs/actions and call tested services; unrelated documents must immediately pass through. Keep business rules out of the registrar. Select either thin content-type lifecycle adapters or a Document Service adapter deliberately, and prove the retained write paths are covered; registering both indiscriminately risks duplicate transformations.

**Identity boundary to preserve:** `apps/backend/src/iam/identity/register-identity-writes.ts`, lines 165–183:

```typescript
export function registerIdentityWrites(strapi: Core.Strapi): void {
  strapi.documents.use(async (context, next) => {
    if (![USER, SOURCE, ROLE, FUNCTION, APPLICATION].includes(context.uid) || READS.has(context.action)) return next();
```

Its user branch uses `withIdentityUserLock` before deciding reads and refreshes copied caller input for whole-transaction retries. Use that transaction/lock discipline for ownership or uniqueness rules; a lifecycle read followed by a write alone does not prevent races. Preserve effective existing relations on partial updates, including connect/disconnect/set semantics. Document required validation for create/update/bulk or inverse-relation paths. Never replace the identity guard or write shared people directly through raw database queries to bypass it.

### Bootstrap order

**Tracked analog:** `apps/backend/src/index.ts`, lines 42–58, 67–82 and 89–108. Existing registration calls identity writes before grant invalidation and provisioning. Existing bootstrap performs:

```typescript
await ensureJobDatabaseInvariants(strapi);
await ensureIdentityDatabaseInvariants(strapi);
await migrateApplicationSlugs(strapi);
await ensureRoleDatabaseInvariants(strapi);
await migrateApplicationRoles(strapi);
await backfillGrantsGeneration(strapi);
await disableUsersPermissionsRegistration(strapi);
if (isAdministrationBoot()) return;
```

Attach LMS invariant/index work after schema sync, deliberately relative to this administration return. Keep optional seeds after shared invariants; catalogue before references requiring catalogue entries, reference parents before child rows, and people before class memberships. Preserve existing CSRM fixture order and existing worker eligibility. Model registration cannot sit behind `IDAMBOX_SEED_LMS` or `IDAMBOX_APP_LMS_ENABLED`.

### Catalogue, reference and development seeds

**Tracked analog:** `apps/backend/src/bootstrap/seed-csrm-data.ts`, `seedCapabilityCatalogue` lines 866–1099; `seedCsrmData` lines 1101–1189. Imports use `Core.Strapi` and explicit relative modules. The exact flag pattern is:

```typescript
if (process.env.IDAMBOX_SEED_CSRM !== "true") {
  return;
}
```

Use the equivalent LMS flag before any LMS writes. Application lookup is by stable slug; Functions match application plus name/menu path; API-only Functions use `{ $null: true }` for absent `menuPath` (lines 921–927), avoiding repeat-boot duplicates. Resolve catalogue logical IDs to persisted document IDs before assigning relations. Roles require application ownership, birthright and explicit function relations. Existing ownership conflicts fail closed:

```typescript
if (existingRoles[0].application?.documentId !== owner.documentId) throw new Error("CATALOGUE_ROLE_APPLICATION_CONFLICT");
```

Do not copy CSRM-wide orphan cleanup without limiting it to LMS-owned catalogue rows. Student gets its listed birthright capabilities only; Tutor assignments remain explicit. Reference/KP data needs deterministic natural keys, provenance and dependency ordering, not production snapshots. Specify which fields a reseed owns and which operator edits it preserves.

`apps/backend/src/bootstrap/seed-core-data.ts`, lines 29–33 and 48–76, already creates Application `lms` when the core seed runs. Therefore LMS seed-off means no LMS seed writes, not deletion or guaranteed absence of this Application under core seeding.

**Tests:** `apps/backend/tests/catalogue-reseed.integration.test.ts` demonstrates exercising the actual seeder and inspecting persisted catalogue rows. Prefer the newer disposable helper below to its hand-built older environment setup. New proofs must cover fresh seed, repeat seed, off flag, app isolation, distinct catalogue counts (15 Functions/38 FunctionAPIs), no explicit Student role links, preserved CSRM/IAM grants, and development-only people.

### Development identity subjects

**Tracked analog:** `apps/backend/src/keycloak/development-fixture-subjects.ts`, lines 14–23:

```typescript
export function developmentFixtureSubject(email: keyof typeof DEVELOPMENT_FIXTURE_SUBJECTS): { externalSubject?: string } {
  if (!developmentIdentityEnabled() || isKeycloakProvisioningEnabled()) return {};
  return { externalSubject: DEVELOPMENT_FIXTURE_SUBJECTS[email] };
}
```

Extend the fixed map and `docker/keycloak/import/idambox-realm.json` together, with four distinct subjects for two Students, one Tutor and one Tutor/Security Analyst. Existing Jane/Bob subjects must not change. The realm already has the `idambox-lms` client but currently only the two established fixed human fixtures. People seeding must also require development/test mode. Search conflicts across email, username and subject, reject multiple matches, and preserve source-owned identities as the CSRM seeder does (lines 1127–1157). Do not overwrite an existing person's role array with just Tutor: preserve their CSRM grants. Remote provisioning/verification stays off in fixtures. Identity uniqueness is a cross-engine invariant, separate from optional LMS query indexes.

### Trusted grant admission, collections, details and projections

**Primary tracked analog:** `apps/backend/src/platform/function-api-gate.ts`, lines 16–32:

```typescript
const admittedGrantSlot: unique symbol = Symbol("idambox.admittedFunctionApiGrants");
export function admittedFunctionApiGrants(state: GateState, application: string, operation: string): EffectiveGrants | null {
  const admitted = state[admittedGrantSlot];
  if (!admitted || !isIdentity(state.idamboxUser) || admitted.documentId !== state.idamboxUser.documentId
    || admitted.application !== application || admitted.operation !== operation
    || admitted.bindingApplication !== state.idamboxClient?.application) return null;
  return admitted.grants;
}
```

Prefer this existing symbol-backed admission seam for LMS rather than a client-supplied authorization object. Gate evaluation (lines 49–63) checks client binding, app-scoped grants and operation before storing admission. `apps/backend/src/policies/csrm-record-scope.ts` lines 14–23 demonstrates a thin policy adapter; its admission reload is an existing CSRM compatibility behavior, not a reason to duplicate grant loading in the new LMS stack. `apps/backend/src/platform/effective-grants.ts` lines 133–169 still checks fresh account state and generation even when grants are cached. An empty grant result from disabled application state is not access permission.

Use `explicitRoles` for Tutor capability and class assignment, and the application birthright path for Student operations. Never infer Tutor privilege from the Student birthright or a CSRM analyst grant. Require known operation/scope and valid IDs; anonymous, missing admission, inactive, unbound, wrong-app and unknown operations fail closed.

**Collection analog:** `apps/backend/src/api/csrm-assessment-request/services/collection-scope.ts`, lines 109–123 and 527–542: reads policy-produced scope, rejects missing scope, adds server-owned owner filters. LMS needs equivalent class/owner constraints composed with `$and` so caller filters cannot widen them. Apply scope before pagination and counting, and use the same constraints in mutation predicates.

**Detail/release analog:** `apps/backend/src/api/csrm-assessment/services/released-assessment-read.ts`, `readableAssessmentFilters`, `composeAssessmentFilters`, `isReadableReleasedAssessment`, `findReadableReleasedAssessment` (lines 137–194). Reuse the design of one shared predicate for collection/detail/export consumers. The CSRM predicate is not an LMS release predicate: LMS must traverse actual class/module/homework/test/attempt parent chains.

New LMS projection must explicitly construct allowlisted responses and recursively handle nested relations. Unpublished writing excludes `ai*`, `tutor*`, `finalScore` and job internals; published writing includes only reviewed release fields. Pre-submit tests exclude correctness, keys and attempt answers. Membership controls zoom links and announcement audience. Enrolment, event log and settings are admin-only by default. No HTTP operation is added here; tests can call service/policy seams directly.

**Test analog:** `apps/backend/tests/lms-policy-isolation.integration.test.ts` lines 29–98 boots real Strapi, resolves registered policies, composes identity/client state, asserts cross-app and disabled-app denial, and closes in `finally`. Expand with two Students in different classes, linked/unlinked Tutors, dual-role person, no membership, forged owner fields, mismatched parent chains, list/count/detail and nested projection paths.

### Metadata-derived PostgreSQL index bootstrap

**Tracked analog:** `apps/backend/src/iam/identity/database-invariants.ts`, lines 10–28:

```typescript
const value = strapi.db.metadata.get(uid).attributes[attribute];
const name = value && "columnName" in value ? value.columnName : undefined;
if (!name) throw new Error("IAM_DATABASE_COLUMN_METADATA_MISSING");
```

Its `relation` helper validates `joinTable` and `inverseJoinColumn`; `identityDatabaseLayout` obtains table names and join columns from metadata. `hasUniqueColumn` uses the schema inspector; `ensureIdentityDatabaseInvariants` verifies existing data and handles simultaneous creation by rechecking actual state, not swallowing arbitrary failures. Keep identifier lengths bounded (PostgreSQL has a 63-byte limit).

The analog's identity invariants run on both engines. New optional LMS query indexes must instead return before SQL on SQLite, use metadata-derived physical names/schema, and document each index's retained query, columns/order and uniqueness justification. Test first/second boot against the same disposable database and inspect actual PostgreSQL metadata. Do not assume a relation named `students` maps to a guessed `_links` table. Do not port the source migration directory or obsolete identity indexes.

### Disposable database tests and compilation

**Tracked analog:** `apps/backend/tests/helpers/lms-disposable-database.ts`, `createDisposableDatabase` lines 19–78, `bootDisposableStrapi` lines 123–166. Reuse it rather than opening the normal configured database:

```typescript
const booted = await bootDisposableStrapi<RunningStrapi>(backendDir, "policy_isolation", {
  IDAMBOX_SEED_CSRM: "true", IDAMBOX_SEED_CORE: "true", csrmAppIsEnabled: "true", IDAMBOX_APP_LMS_ENABLED: "true",
});
try {
  // Exercise the actual registered boundary and persisted records.
} finally {
  await booted.close();
}
```

The excerpt is from `apps/backend/tests/lms-policy-isolation.integration.test.ts`, lines 30–33 and 90–94 (middle omitted). A caller-owned `DisposableDatabase` passed through `options.database` survives one boot for second-boot tests; caller must clean it up. PostgreSQL requires explicit disposable-database confirmation and creates a random owned schema. Missing PostgreSQL configuration means PostgreSQL evidence is absent, even when SQLite succeeds.

Extend environment isolation deliberately: the helper's `BOOT_VARIABLES` currently lacks `IDAMBOX_SEED_LMS`; new test flags must be restored on success/failure, including application enablement and development switches. Provisioning/verification defaults are already false. Preserve scheduled-job cleanup and settle-before-destroy behavior. Do not run environment-mutating boots concurrently in one process.

`apps/backend/tests/tsconfig.json` includes `**/*.test.ts` and helpers; source imported by tests is compiled transitively. Add explicit compilation coverage if an adapter is otherwise only discovered dynamically. A test selector that matches nothing is not success. Use existing `node:test`/strict assertions with no new dependency.

### Digest-bound proposal and approval verifier

**Tracked analog:** `scripts/lms/verify-phase2-contract-batch.mjs`: canonical hashing/path validation lines 22–40; exact records, controls and plan coverage lines 55–90; pending/approved modes lines 92–114; material drift and progress checks lines 177–214; safe repository I/O lines 217–240. Concrete fail-closed checks include:

```javascript
need(bytes !== null && sha256(bytes) === batch.records[path], `Missing or changed record: ${path}`);
need(same(immutable(batch), immutable(reviewed)), 'Material contract/baseline amendment requires renewed review');
```

Plan 03-01 proposes its own complete record inventory, verifier and manifest, then stops at an operator checkpoint. Replace Phase 2 constants, plan coverage and protected surface with complete Phase 3 paths: JDL, schemas/components, custom-field registration, identity fixtures/realm, catalogue/reference/development seeds, policies/services, indexes and bootstrap, tests and verifier controls. Never re-use Phase 2 approval as authorization. New paths need canonical coverage even when baseline bytes are absent. Preserve realpath/symlink/path-escape checks and binding to reviewed bytes/revision/tree. Each later plan must verify approved evidence before its first mutation and reject uncovered/materially changed behavior.

**Negative-test analog:** `scripts/lms/verify-phase2-contract-batch.test.mjs`, lines 104–140: pending authorizes nothing, synthetic/partial attribution rejected, missing/changed proposal, material amendment despite refreshed live hashes, reviewed-byte mismatch, wrong ancestry, incomplete path coverage and production drift. Add explicit escape and Phase 3 whole-batch coverage tests. `docs/contract-gaps/lms-platform-packages-approval.md` supplies the manifest format, not current approval. Actual batch preparation is future 03-01 work; this map creates none of it.

### Frozen performance and standing gates

**Tracked analogs:** `apps/backend/scripts/lms-benchmark/README.md`, `cli.mjs`, `runtime.mjs`, `measure.mjs`, `reads.json`, `report.mjs`; `apps/csrm/e2e/performance.spec.ts`. The README defines full versus smoke runs, quiet-host attestation, fresh repetitions, nearest-rank percentiles, raw evidence, immutable run IDs and loopback isolation. The runtime currently forces LMS flag/seeds off and administration boot; simply rerunning it without demonstrating real LMS registration and the intended on/off scenarios does not prove seed/model impact. Document any required integration seam and keep the frozen workload/protocol unchanged; obtain renewed approval if the contract surface changes.

Remeasure disclosed base `my_requests` latency with actual registered types under comparable conditions, retaining the original three-read actors/assertions. Smoke proves wiring only. Missing quiet-host evidence or missing PostgreSQL proof is blocked evidence, not a passing observation. Preserve Phase 8 budgets and its unchanged production-build spec; report observed startup/memory/admin-build values without inventing ceilings.

Every implementation plan retains backend test suite (including unchanged CSRM authorization matrix), CSRM typecheck/unit/E2E/api-check, and unchanged Phase 8 performance checks for shared backend changes. Preparation plan may record baseline results but cannot mark approval-dependent implementation proofs passed. No requirements or ADR acceptance is earned by this document.

## Shared Patterns and Link Pitfalls

1. Strapi document IDs identify public domain records; metadata joins use physical numeric IDs. Do not mix them in filters or relation tables.
2. Many-to-many `students` and `tutors` are different relations with different authority; inverse relation writes and partial updates must preserve consistency.
3. Validate complete chains: class → module → homework/test → submission/attempt → answer; an owned leaf with a cross-class parent must still fail.
4. A 1:1 learner profile extends IdamBox User; it must not clone identity, password, provider IDs or role enums.
5. Birthright access means capability admission, not enrolment. No-enrolment Student sees no class records; an explicit Tutor grant still requires assignment.
6. Raw population and generic serialization can disclose protected nested fields. Safe projection must run on every applicable read surface and never depend on a client hiding marks.
7. Single-type settings, private uploads and custom-field schemas have registration/storage prerequisites even though their workflows are deferred.
8. Reserved `publishedAt`, business `published`, release timestamp and draft/publish mode are different facts. Approve their mapping before model writes.
9. Existing shared jobs, Role ownership and grants generation definitions supersede stale platform blocks in the draft JDL; merge only approved LMS additions.
10. Seed order, transaction commit, cache invalidation and subject assignment interact. Never bypass always-on identity middleware or replace another application's role links.
11. Application-off does not unregister models; seed-off does not remove core-seeded Application `lms` or existing rows.
12. Source lifecycle behavior is a disposition inventory, not a copy target. Drop remote identity synchronizers and defer dispatch/grading/video/authoring workflows.

## No Analog Found

| Proposed area | Reason and planning response |
|---|---|
| LMS components and math-markdown storage registration | No target component directory or established equivalent identified. Reconcile source storage shape, pin registration and test actual boot. |
| LMS class-scoped policy, nested release and pre-submit projection | CSRM supplies admission/filter seams, not LMS ownership semantics. Implement operation-specific services with adversarial tests. |
| Curated LMS reference/KP data and retained source lifecycles | Current seeders supply mechanics only. Attribute/relation and behavior disposition matrices must establish exact content before approval. |
| PostgreSQL-only LMS query indexes | Existing cross-engine invariant code supplies metadata mechanics only. Query-to-index inventory must justify the LMS set. |

## Metadata

**Analog tracking:** Every target analog named above was checked with `git ls-files -- <path>` and returned a tracked path. No install/runtime mirror is an analog. Strong implementation families were selected early; additional files are boundary/test evidence rather than a broad analog search.  
**Search scope:** tracked backend schemas, bootstrap, policies, platform, identity, test helpers, LMS verifier/benchmark and CSRM performance spec; migration inputs. External source inspection was read-only and limited to locating component/lifecycle/index inventory paths; no external implementation is prescribed as a tracked target analog.  
**Source writes:** only this pattern map. No implementation, batch records, approval, execution, network activity or commits performed.  
**Planning coverage:** all schema families, components, lifecycle/registration, seeds/subjects, policy/filter/projection, metadata indexes, verification controls and test/evidence seams have assignments. Proposed internal filenames remain subject to the final plan and whole-batch coverage.
