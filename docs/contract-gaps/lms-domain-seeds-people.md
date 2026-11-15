# LMS domain model: catalogue, reference and knowledge-point seeds, development people

Affected workstreams: **csrm, lms, iam**. Status: **PROPOSED; pending whole-batch approval** (batch `lms-phase3-03-01`, manifest `docs/contract-gaps/lms-domain-model-approval.md`). Prepared 2026-11-04 by plan 03-01. Nothing here is implemented or approved until the operator approves the whole batch.

## Scope

The LMS Role, Function and FunctionAPI catalogue seed (DOM-07, P3-10), the curated reference and knowledge-point seed (DOM-08, P3-11), the four D-27 development people with fixed Keycloak subjects and their realm fixture (DOM-08, P3-12), the new seed flag in `apps/backend/.env.example`, and the boot order of all three seeds in `apps/backend/src/index.ts`.

## Effect per workstream

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | CSRM Roles, Functions, FunctionAPIs, user Role links, Jane and Bob, their subjects and every CSRM fixture are untouched. The LMS seeds run after every CSRM seed and fixture and before `reconcileDevelopmentPublicPermissions`, so CSRM fixture ordering is unchanged. One development person (the dual Tutor and Security Analyst) is granted the **existing** CSRM Role Security Analyst, resolved by application `csrm` and name, merged with any Roles the person already holds (flagged F-06). | CSRM authorization matrix unchanged; snapshot equality is tested. |
| lms | Application `lms` (resolved by slug; created only if absent), Student (birthright) and Tutor (explicit) Roles, 15 Functions and 38 FunctionAPIs; curated levels, subjects, subject-levels, strands and 266 knowledge points; development classes and people for development and test only. | New. |
| iam | Four new development IdamBox Users are created through the Document Service so the ADR 0002 identity-write invariants apply; their `externalSubject` is written only through `developmentFixtureSubject` (development identity on, provisioning off). The local realm import `docker/keycloak/import/idambox-realm.json` gains four users whose ids equal those subjects. IAM Roles, Functions, FunctionAPIs, Identity Sources and SCIM are untouched. The iam workstream's midPoint journey check pins a digest of the realm import; 03-12 refreshes that single pin in `docker/midpoint/e2e/journey-seed.test.mjs` (F-10). | Realm clients, roles and settings unchanged; tracked provisioning and token-verification flags stay false. |

## Catalogue seed (03-11)

### Bootstrap catalogue file

`apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json` is a **byte-identical copy** of `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` at the baseline revision: 2 Roles, 15 Functions, 38 FunctionAPIs with 38 distinct operation URLs. Operation spelling is preserved exactly (for example `GET:/api/v1/current_user/effective_access`) pending Phase 4's reconciliation against the specification; this seed creates catalogue rows, not HTTP operations. Student references 11 Functions; Tutor references 10, six of them shared with Student. The CSRM catalogue copies are NO_CHANGE.

### seedLmsData(strapi) in `apps/backend/src/bootstrap/seed-lms-data.ts`

1. Return before any read or write unless `process.env.IDAMBOX_SEED_LMS === "true"` exactly; unset, empty, `TRUE`, `1` and `yes` all perform zero LMS seed writes.
2. Validate the bootstrap catalogue fully before the first write: exactly 2 Roles, 15 Functions, 38 FunctionAPIs; every `functionIds`, `functionApiIds` and `functionId` reference resolves; every URL is `METHOD:/path` and unique per owning Function; Role application is `lms`; exactly one birthright Role. A malformed or empty catalogue refuses with `LMS_CATALOGUE_INVALID` before any write.
3. In one transaction, in catalogue array order:
   - Application `lms`: find by slug `lms`; create (name `IdamBox LMS`, status ACTIVE) only if absent. An Application created by the core seed is reused and never deleted or renamed.
   - Functions: find by application `lms` plus `name` plus `menuPath` (`{ $null: true }` for the API-only Function `Publish Mark API`, as the CSRM seeder does); create if absent; update `description` only.
   - FunctionAPIs: find by `url` plus owning Function; create if absent; update `name` and `description` only. The same URL owned by a CSRM Function is a different row and is never touched.
   - Roles: find by `name` among Roles of application `lms`. If a Role named `Student` or `Tutor` exists that belongs to another application, refuse with `CATALOGUE_ROLE_APPLICATION_CONFLICT` and write nothing. Create if absent with `birthright` true for Student and false for Tutor; set the Role's Function set to the catalogue's set (compared as a set, so reordering causes no rewrite).
4. Never assign any user to Student (the birthright admits every active user); never read or write any row of another application; delete nothing (no orphan cleanup in Phase 3).
5. A repeat boot reconciles to the same 2 Roles, 15 Functions and 38 FunctionAPIs with the same documentIds and no duplicates.

### Seed flag in `apps/backend/.env.example`

Insert directly after the line `IDAMBOX_SEED_CSRM=true`:

```text
# LMS catalogue, reference and knowledge-point seed; exactly "true" enables it, and also loads the example classes and learners.
IDAMBOX_SEED_LMS=false
```

No other line changes. `IDAMBOX_APP_LMS_ENABLED=false` stays as it is.

## Reference and knowledge-point seed (03-12 Task 1)

### `apps/backend/src/bootstrap/lms-reference-data.json`

```json
{
  "levels": [
    { "name": "Grade 2", "value": 2 },
    { "name": "Grade 3", "value": 3 },
    { "name": "Grade 4", "value": 4 },
    { "name": "Grade 5", "value": 5 },
    { "name": "Grade 6", "value": 6 },
    { "name": "Grade 7", "value": 7 }
  ],
  "subjects": [
    { "name": "Maths", "displayOrder": 1 },
    { "name": "GA", "displayOrder": 2 },
    { "name": "English", "displayOrder": 3 }
  ],
  "subjectLevels": [
    { "subject": "English", "level": 2 },
    { "subject": "English", "level": 3 },
    { "subject": "English", "level": 4 },
    { "subject": "English", "level": 5 },
    { "subject": "English", "level": 6 },
    { "subject": "English", "level": 7 },
    { "subject": "GA", "level": 3 },
    { "subject": "GA", "level": 4 },
    { "subject": "GA", "level": 5 },
    { "subject": "GA", "level": 6 },
    { "subject": "GA", "level": 7 },
    { "subject": "Maths", "level": 3 },
    { "subject": "Maths", "level": 4 },
    { "subject": "Maths", "level": 5 },
    { "subject": "Maths", "level": 6 },
    { "subject": "Maths", "level": 7 }
  ],
  "strands": [
    { "subject": "Maths", "name": "Number and Algebra", "sourceId": "strandseedmathsnumalg001" },
    { "subject": "Maths", "name": "Measurement and Geometry", "sourceId": "strandseedmathsmeasgeo01" },
    { "subject": "Maths", "name": "Statistics and Probability", "sourceId": "strandseedmathsstatprob1" },
    { "subject": "GA", "name": "NR", "sourceId": "strandseedganr0000000001" },
    { "subject": "GA", "name": "VR", "sourceId": "strandseedgavr0000000001" },
    { "subject": "English", "name": "Language Foundations", "sourceId": "strandseedenglangfound01" },
    { "subject": "English", "name": "Reading", "sourceId": "strandseedengreading0001" },
    { "subject": "English", "name": "Writing", "sourceId": "strandseedengwriting0001" },
    { "subject": "English", "name": "Speaking", "sourceId": "strandseedengspeaking001" }
  ]
}
```

Six levels (Grade 2..Grade 7), three subjects, 16 subject-levels (English Grade 2..7 from the source reference seed; English, GA and Maths Grade 3..7 from the source knowledge-point model seed) and nine strands (the source reserved strands). `sourceId` is provenance only: target strands get framework documentIds and are found by their derived `uniqueKey`. Subject-level `displayName` is set on create to `"<subject> <level name>"` (for example `English Grade 2`).

### `apps/backend/src/bootstrap/lms-knowledge-point-catalogue.json`

Derived from `$LMS_SOURCE/apps/backend/src/data/knowledge-point-catalogue.json` (SHA-256 `d38691b8a92f86f81ee1057d9f4ff86d1de26d9d8a747ecab40a5757b425d3d7`), read-only, no other source file:

```json
{
  "provenance": {
    "source": "apps/backend/src/data/knowledge-point-catalogue.json",
    "sourceSha256": "d38691b8a92f86f81ee1057d9f4ff86d1de26d9d8a747ecab40a5757b425d3d7",
    "sourceWorkbooks": [
      { "file": "Maths Knowledge points.xlsx", "sha256": "22d95dc3cf992f99d6d34d43a1d343535f004295fb3fcef7b718971bbfa5f069" },
      { "file": "GA Knowledge points.xlsx", "sha256": "16a7fe44f929d2140f42a1c48d74cd585d5e52a12c14ff9e2aaa6aa30c452e76" },
      { "file": "ENGLISH Knowlege Points.xlsx", "sha256": "5de510da1f65f0e376a899f7cb893a5a771a98a3ed49af6e838b2ae54a4159d2" }
    ]
  },
  "knowledgePoints": [
    { "code": "G3-E-01", "subject": "English", "grade": 3, "title": "Spelling, Phonics and Word Study", "description": "...", "strand": "Language Foundations" }
  ]
}
```

The `knowledgePoints` array holds all 266 source rows in source order (English 81, GA 83, Maths 102; grades 3 to 7), each with `code`, `subject`, `grade`, `title` and `description` copied exactly and the source `strandDocumentId` replaced by the strand `name` it denotes in the strand table above (the only transformation). The example row shows the shape; its description is abbreviated here only.

### seedLmsReferenceData(strapi) in `apps/backend/src/bootstrap/seed-lms-reference-data.ts`

1. Return before any read unless `IDAMBOX_SEED_LMS === "true"` exactly.
2. Validate both files fully before writing: counts (6, 3, 16, 9, 266), unique level names and values, unique subject names, unique pairs, unique strand subject and name, unique canonical KP codes, every KP subject and grade resolving to a listed subject-level, every KP strand resolving to a strand of the same subject, grade-in-code equal to `grade`. An empty or missing file refuses with `LMS_REFERENCE_DATA_INVALID` before any write.
3. Collision preflight before any write: an existing row with the same identity but different structure (a level name with another value, a subject-level pair, a strand subject and name, or a KP code whose title, strand or subject-level differs) aborts with `LMS_REFERENCE_SEED_COLLISION` and writes nothing.
4. In one transaction and in dependency order (levels, subjects, subject-levels, strands, knowledge points in manifest order), create missing rows through the Document Service, so the 03-02 and 03-03 rules derive and check every key. Existing rows that match are left alone.
5. Create-only fields (set on create, never overwritten, so operator edits survive): `lms-subject.displayOrder`, `lms-subject-level.displayName`, `lms-knowledge-point.description`. Structural fields are compared, never rewritten.
6. Cross-engine concurrency replaces the source's PostgreSQL advisory lock: two booting instances may race; the physical unique keys make the loser's transaction fail with `LMS_DUPLICATE_KEY`, it rolls back completely, re-reads and retries once (the second pass finds every row and creates nothing). A second failure stops the boot with `LMS_REFERENCE_SEED_CONFLICT`.
7. No source database snapshot, migration history, legacy backfill or source-data ETL is used (D-07).

## Development people and realm fixture

D-27 requires four development people that prove Student and Tutor isolation without touching the CSRM fixtures. This is a **proposal for the operator to approve or change** (flagged F-11); 03-12 implements exactly what is approved here, and any difference is a material amendment that returns to the 03-01 checkpoint. The iam workstream is affected: the realm import and the identity writes below are shared identity state.

### People

| Person | Email | Username | Fixed Keycloak subject | LMS Role | CSRM Role | Class |
|---|---|---|---|---|---|---|
| Student one | `lms.student.one@idambox.com` | `lms.student.one` | `5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e11` | Student (birthright only; no explicit Role) | none | Class A, `students` |
| Student two | `lms.student.two@idambox.com` | `lms.student.two` | `5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e12` | Student (birthright only; no explicit Role) | none | Class B, `students` |
| Tutor | `lms.tutor@idambox.com` | `lms.tutor` | `5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e13` | Tutor (explicit) | none | Class A, `tutors` |
| Tutor and analyst | `lms.tutor.analyst@idambox.com` | `lms.tutor.analyst` | `5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e14` | Tutor (explicit) | Security Analyst | Class B, `tutors` |

IdamBox User fields: `firstName` and `lastName` as in the realm users below, `displayName` `"<firstName> <lastName>"`, `accountStatus` ACTIVE. No administrator Role is added and no person holds an explicit Student Role.

### `apps/backend/src/keycloak/development-fixture-subjects.ts`

Append four entries to `DEVELOPMENT_FIXTURE_SUBJECTS` after the Bob entry; the Jane and Bob entries are unchanged:

```ts
  "lms.student.one@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e11",
  "lms.student.two@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e12",
  "lms.tutor@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e13",
  "lms.tutor.analyst@idambox.com": "5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e14",
```

The comment's phrase "the two local fixture people" becomes "the local fixture people (Jane and Bob for CSRM, four LMS people for D-27)". `developmentFixtureSubject` is unchanged: it returns a subject only when development identity is enabled (`NODE_ENV`, `CSRM_ENVIRONMENT` development and `CSRM_DEV_IDENTITY` true) and Keycloak provisioning is off.

### `docker/keycloak/import/idambox-realm.json`

Insert these four objects into the `users` array after the `bob.doe` user and before the `service-account-idambox-strapi-admin` user. Ids equal the subjects above. No client, role, realm setting or other user changes; the array then holds seven users (Jane, Bob, four LMS people, the service account).

```json
{"id":"5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e11","username":"lms.student.one","email":"lms.student.one@idambox.com","emailVerified":true,"enabled":true,"firstName":"Student","lastName":"One","requiredActions":[],"credentials":[{"type":"password","value":"student.one","temporary":false}]}
{"id":"5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e12","username":"lms.student.two","email":"lms.student.two@idambox.com","emailVerified":true,"enabled":true,"firstName":"Student","lastName":"Two","requiredActions":[],"credentials":[{"type":"password","value":"student.two","temporary":false}]}
{"id":"5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e13","username":"lms.tutor","email":"lms.tutor@idambox.com","emailVerified":true,"enabled":true,"firstName":"Tutor","lastName":"One","requiredActions":[],"credentials":[{"type":"password","value":"tutor","temporary":false}]}
{"id":"5d0f1c3a-6b1e-4c2a-9f0e-1a2b3c4d5e14","username":"lms.tutor.analyst","email":"lms.tutor.analyst@idambox.com","emailVerified":true,"enabled":true,"firstName":"Tutor","lastName":"Analyst","requiredActions":[],"credentials":[{"type":"password","value":"tutor.analyst","temporary":false}]}
```

The objects are formatted like the existing Jane and Bob entries in the file (same key order and indentation); the development passwords follow the existing fixture form and are local development credentials only. The showcase renderer (`renderRealm` in `docker/showcase/lib.mjs`) keeps only service-account users and replaces people with its personas, so the showcase is unaffected (confirmed by reading it). The existing unit test "the fixture ids match the local realm import" in `apps/backend/tests/keycloak-identity.unit.test.ts` iterates `DEVELOPMENT_FIXTURE_SUBJECTS` and covers all six people without edits.

**Flagged F-10 (iam), resolved in the plan:** `docker/midpoint/e2e/journey-seed.test.mjs` (iam's midPoint journey gate) asserts a fixed SHA-256 of the whole realm import apart from `smtpServer`. That pin has been stale since 01-09b added the `idambox-lms` client, so the test already fails before Phase 3. Plan 03-12 Task 2 includes this file: after adding the four realm users it refreshes exactly that one pinned digest to the value the test's own `digest()` computes, changes no other line, and must leave the test passing (`fail 0`). No other iam file changes.

### seedLmsDevelopmentData(strapi) in `apps/backend/src/bootstrap/seed-lms-development-data.ts`

- `lmsDevelopmentFixturesEnabled()` is true exactly when `IDAMBOX_SEED_LMS === "true"`, whatever `NODE_ENV` says, as the CSRM example people load behind `IDAMBOX_SEED_CSRM` (amended 2026-11-13 at the operator's request; before that it also required `NODE_ENV` `development` or `test`). Any other flag value seeds no person, class or period. The fixed Keycloak subjects are still written only under the development identity (`developmentFixtureSubject`).
- Requires the catalogue and reference seeds (it runs after them); a missing Tutor Role or subject-level refuses with `LMS_DEV_FIXTURE_PREREQUISITE_MISSING`.
- People: look each person up by email, by username and by fixed subject; more than one distinct match refuses (`LMS_DEV_FIXTURE_IDENTITY_CONFLICT`); a missing person is created through the Document Service (`api::idambox-user.idambox-user`) with `...developmentFixtureSubject(email)`, so ADR 0002 invariants and the always-on identity middleware apply. Never a raw insert; never a live realm call.
- Roles are **merged**, never replaced: connect Tutor (resolved by application `lms` and name `Tutor`) for the two Tutors; connect Security Analyst (resolved by application `csrm` and name `Security Analyst`) for the dual person; existing Role links stay.
- When the CSRM Security Analyst Role does not exist (CSRM seed off), the dual person receives Tutor only and the seed logs exactly `lms.dev_fixture: the CSRM Security Analyst Role is absent; the dual person's CSRM grant was skipped.`; it never creates a CSRM Role (F-06).
- Academic period: year 2026, `TERM`, sequence 1 (identity key), dates empty.
- Classes, found by `className` within that period (more than one match refuses): `LMS Development Class A` on subject-level English Grade 3 and `LMS Development Class B` on subject-level Maths Grade 3. `students` and `tutors` are set exactly as the people table lists; reseeding sets them to exactly those members (development fixtures only).
- Jane and Bob rows, their Roles and subjects are byte-identical before and after. A repeat boot changes nothing.
- Tracked provisioning and verification switches stay off; tests run with `NODE_ENV` `test`, the network trap active and development identity variables saved and restored by the LMS test runtime.

## Boot order in `apps/backend/src/index.ts`

In `bootstrap()`, after `if (isAdministrationBoot()) return;` (administration boots never seed), after `seedRiskRegisterWorkflow(strapi)` and before `reconcileDevelopmentPublicPermissions(strapi)`:

```ts
    await seedLmsData(strapi);
    await seedLmsReferenceData(strapi);
    await seedLmsDevelopmentData(strapi);
```

03-11 adds the first line, 03-12 Task 1 the second, 03-12 Task 2 the third, each with its import. The registrar and invariant calls in the same file are specified in `docs/contract-gaps/lms-domain-invariants-indexes.md`.

## Compatibility, restart and rollback

- Compatibility: with the flag off (the committed default) nothing LMS is seeded; the core seed may still create Application `lms`, which the LMS seed never deletes. With the flag on, CSRM and IAM catalogue rows and user Role links are snapshot-equal before and after.
- Restart: seeds run at every non-administration boot and are idempotent.
- Rollback: set `IDAMBOX_SEED_LMS=false`; seeded rows stay (no destructive cleanup). The example people and classes exist in any database booted with the flag on; removing them is a manual reset, never automatic. The realm users can be removed from the import by reverting 03-12 Task 2; a running Keycloak keeps imported users until its development volume is reset.

## Tests that prove this record

| Test file | Plan | Proves |
|---|---|---|
| `apps/backend/tests/lms-domain-seeds.integration.test.ts` | 03-11 | 2/15/38 seeded; Student birthright admits a Student operation through the real gate with an lms-bound client; Tutor-only operation refused for Student-only and for a CSRM analyst without an LMS Role; repeat, exact-flag and off behaviour; CSRM and IAM snapshot equality; conflict and corrupted-catalogue refusal before any write; bootstrap catalogue equals the draft |
| `apps/backend/tests/lms-domain-reference-seed.integration.test.ts` | 03-12 Task 1 | 266 knowledge points (81/83/102); nine strands and 16 subject-levels; repeat keeps documentIds; flag off writes nothing; code collision and empty catalogue refuse before any write |
| `apps/backend/tests/lms-domain-development-people.integration.test.ts` | 03-12 Task 2 | Development and test only; the four people, classes and Roles exactly as above; subjects only with development identity on; merge not replace; Jane and Bob unchanged; Security Analyst absent behaviour; realm users match the subjects; showcase unaffected |
| `apps/backend/tests/keycloak-identity.unit.test.ts` (existing, unchanged) | 03-12 | Realm ids equal `DEVELOPMENT_FIXTURE_SUBJECTS` for all six people |
