---
phase: 22-admin-role-and-configurable-lists
plan: 08
subsystem: backend
status: complete
tags: [strapi, administration, change-log, information-asset-owner, risk-type-active, csv-import, export, seeds, node-test, vitest]

requires:
  - phase: 22-05
    provides: "writeConfigurationChanges (the change log's one guarded writer) and its vocabularies"
  - phase: 22-04
    provides: "role.admin and the four Admin-only manage Functions; the 16 imaged export, template, error report and Used in reads"
  - phase: 22-03
    provides: "isEligiblePerson"
  - phase: 19
    provides: "the CSV import contracts, the export vocabulary and the reference export views"
provides:
  - "referenceChangeEntries(kind, before, after, { imported?, batchId? }) in administration-workflow.ts: the change entries of one reference write"
  - "every Admin create, update and import apply of a Risk Type, Control, Information System or Information Asset writes its change rows in the write's own transaction; one UUID batchId per import apply"
  - "Information Asset owner (any eligible person) on create, update, detail, list and the assets export (Owner after Name, read-only)"
  - "Risk Type isActive on Administration reads; the Active column in Risk Type import and export (No retires, Yes reinstates, blank keeps, a new type is active)"
  - "create-only seedCsrmControls; reconcileAssessmentRiskTypes(strapi, { createOnly? }) with seedAssessmentWorkflow passing createOnly: true"
  - "InformationAssetOwner schema and four before-images in phase22-contract-before.json"
affects: [22-09, 22-10, 22-11, 22-12, 22-20]

actuals:
  tokens: 25100
  tasks: 3
  commits: 8

tech-stack:
  added: []
  patterns:
    - "A reference write reads the record before and after inside its transaction and records the field differences through writeConfigurationChanges"
    - "Create-only seeds: a seed creates what is missing and never reads a stored value to decide an update"

key-files:
  created:
    - .planning/workstreams/csrm/phases/22-admin-role-and-configurable-lists/22-08-SUMMARY.md
  modified:
    - apps/backend/src/api/csrm-administration/services/administration-workflow.ts
    - apps/backend/src/api/csrm-administration/services/administration-config.ts
    - apps/backend/src/api/csrm-administration/services/administration-query.ts
    - apps/backend/src/api/csrm-administration/services/administration-repository.ts
    - apps/backend/src/api/csrm-administration/services/csv-import.ts
    - apps/backend/src/csrm/exports/export-views.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - apps/csrm/src/features/exports/export-vocabulary.json
    - apps/backend/src/bootstrap/seed-csrm-data.ts
    - apps/backend/src/bootstrap/seed-assessment-workflow.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/administration/administration-schema.ts
    - apps/csrm/src/features/administration/administration-form.tsx
    - apps/csrm/src/features/administration/administration-workspace.tsx
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase22-contract-before.json
    - apps/backend/tests/administration-admin-role.integration.test.ts
    - apps/backend/tests/administration.integration.test.ts
    - apps/backend/tests/administration.unit.test.ts
    - apps/backend/tests/export-vocabulary.unit.test.ts
    - apps/backend/tests/assessment-seed.integration.test.ts
    - apps/csrm/src/features/administration/administration-schema.test.ts
    - apps/csrm/src/features/administration/administration-service.test.ts

key-decisions:
  - "An owner's change value is the display name (documentId fallback); applicable controls are recorded as control numbers in numeric en-AU order (pending the pilot)"
  - "The assets export puts Owner after Name (22-UI-SPEC §4.3), departing from D-33's import-then-read-only order; the export-vocabulary D-33 test admits that one positioned read-only column (pending the pilot)"
  - "A blank or #CLEAR Active cell keeps the stored state; a new Risk Type imported with Active No gets one imported row with isActive false and no separate retired row (pending the pilot)"
  - "The title file's supersededTitles is still read and checked (control-titles.unit reads it), and is no longer an input to the seed (pending the pilot)"

requirements-completed: [ADMIN-07]

duration: 75min
completed: 2026-12-06
---

# Phase 22 Plan 08: Reference change rows, asset owner, Risk Type Active and create-only seeds Summary

**Every Admin create, update and import apply of reference data now writes its change rows in its own transaction, with one UUID batch id per import apply. Other changes:**
- the Information Asset has an eligible-person owner, end to end;
- the Risk Type `Active` flag is read, imported and exported;
- csrm's control and Risk Type seeds are create-only, while demo's reconcile keeps its update behaviour.

## Performance

- **Duration:** about 75 minutes, most of it the four background verify runs (about 14 minutes each)
- **Started:** 2026-12-06T01:00Z (first commit 12:14 +11:00)
- **Completed:** 2026-12-06
- **Tasks:** 3 of 3
- **Files modified:** 24 (1,309 insertions, 349 deletions)

## Accomplishments

- `referenceChangeEntries(kind, before, after, options)` is the one diff, over `administrationConfig(kind).writableFields`:
  - a create gives `created` (or `imported`) with every non-null field, plus `isActive` for a Risk Type;
  - an update gives `updated` (or `imported`) with exactly the changed fields, plus a separate `retired` or `reinstated` row when a Risk Type's active state changes;
  - an unchanged update writes no row.
- `createAdministration` and `updateAdministration` write their entries inside the repository transaction, after the reload. `commitAdministrationImport` draws one `randomUUID()` per apply and, inside each row's transaction, reads before and after and writes the `imported` entries. A refused row rolls back with its entry, and an expired apply writes nothing.
- The Information Asset `owner` is resolved through `resolveEligiblePerson` (`isEligiblePerson` over a populated user). Anyone else is a 400 `INVALID_ADMINISTRATION_DATA` with `field: "owner"`. It is served as `{ documentId, displayName, accountStatus }` or `null` on the detail and the list, and the assets export names it after Name. The template and import have no Owner column (`readOnlyLabels: ["Owner"]`).
- Risk Type reads carry `isActive`. `ADMINISTRATION_CSV_CONTRACTS["risk-types"]` gains `boolean("isActive")`, and the template's blank-cell note says a new Risk Type gets Yes. The Risk Types export carries `Active` and imports back with no create and no update.
- `seedCsrmControls` only creates. It logs `2646 controls (0 created, 2646 existing)` on a rerun. `controlNeedsUpdate`, `reconciledControlSeed`, `operatorValue`, `operatorName`, `SEED_WRITTEN_VALUE`, `stableJson`, the stored-entry readers and `CONTROL_SEED_FIELDS` are removed (about 230 lines). `reconcileAssessmentRiskTypes(strapi, options = {})` keeps its name, first parameter and return, and skips updates under `createOnly`. `bootstrap-cli.ts` and `demo-reference-data.unit.test.ts` are unchanged since the base.

## Task Commits

1. **Task 1 (tracer): asset owner, Risk Type isActive, change rows for create and update**: `f1012244a` (test, RED), `0cbf59045` (test, stale 22-04 grants count), `9351fc17c` (feat, GREEN), `1597530ee` (test, verify run 1 fix)
2. **Task 2: import change rows, the Active column, the asset export owner**: `b840d5cd6` (test, RED), `c84996593` (feat, GREEN)
3. **Task 3: create-only seeds**: `197feca96` (test, RED), `f2cdf2c31` (fix, GREEN)

The RED runs:
- **Task 1:** web 1 failed, 19 passed; backend `A_NEW_ASSET_HAS_NO_OWNER` and `A_NEW_RISK_TYPE_IS_ACTIVE` failed.
- **Task 2:** 5 of 77 failed: the three integration cases and the two vocabulary unit cases.
- **Task 3:** the committed RED fails at `tsc` (TS2554, the new `createOnly` argument). With a temporary cast, not committed, 9 of 21 failed at runtime, each on its intended assertion.

## Verification

| Verify | Recorded exit | Log | Web | Targeted node --test | Static guards |
| --- | --- | --- | --- | --- | --- |
| Task 1, run 1 | `EXIT=1` | exec08/verify-t1-run1.log | 13 files, 1,147 passed | 103 passed, 0 failed | 2,045: 2,032 passed, 1 failed, 12 skipped |
| Task 1, run 2 | `EXIT=0` | exec08/verify-t1.log | 13 files, 1,147 passed | 103 passed, 0 failed | 2,045: 2,033 passed, 0 failed, 12 skipped |
| Task 2 | `EXIT=0` | exec08/verify-t2.log | 17 files, 1,003 passed | 141 passed, 0 failed | 2,053: 2,041 passed, 0 failed, 12 skipped |
| Task 3 | `EXIT=0` | exec08/verify-t3.log | n/a | 54 passed, 0 failed | 2,053: 2,041 passed, 0 failed, 12 skipped |

The logs are under `/private/tmp/claude-501/s/247669947511/scratchpad/worker22/exec08/`.

- **Run 1's failure** was `administration.integration`'s "ADMIN-03 Systems and Assets" deepEqual, which lacked the newly served `owner: null`. `1597530ee` fixed it (fix attempt 1 of 3).
- **Task 3's verify** ran form 17's `lms-fixed-inputs` and `e2e-helpers` groups from the frozen gate. Both passed.
- **Before every run,** the probes found nothing listening on 1337 or 3000.

## Before-image decision

The four base nodes were imaged whole from `PHASE_22_BASE` into `phase22-contract-before.json` and listed in `PHASE22_CONTRACT_IMAGES`:
- `InformationAssetsAdministrationRecord`;
- `InformationAssetsAdministrationCreateInput`;
- `InformationAssetsAdministrationUpdateInput`;
- `RiskTypesAdministrationRecord`.

`InformationAssetOwner` is a new delta schema in `PHASE22_CONTRACT_DELTA.schemas`. Unchanged: bearer 129, both digests, and every closed delta. Task 2 also appended one sentence to the `/v1/information_assets/export` description, an operation 22-04 already imaged whole, so no new image was needed.

## Repair tests rewritten (assessment-seed.integration.test.ts)

Each repair test now proves that a seeded start leaves the stored record unchanged:
- every stored field and `updatedAt` are unchanged;
- the count stays 2,646;
- the test restores the record afterwards.

The tests:
1. "corrects a Privacy Principle an earlier seed stored truncated" became "leaves a Privacy Principle an earlier seed stored truncated as stored (create-only)".
2. "replaces the over-long APP-13 text an earlier seed stored" became "leaves the over-long APP-13 text … as stored".
3. "replaces a stored description beyond the bound, whoever stored it" became "leaves a stored description beyond the bound as stored".
4. WR-101 "still replaces a reference and framework version an earlier seed wrote" became "leaves … as stored".
5. D-46 "titles a control an earlier seed stored by its number" became "leaves a control … stored by its number as stored".
6. D-46 fix 3 "renames a control stored under any earlier seeded title" became "leaves a control stored under any earlier seeded title as stored".
7. "assessment workflow rerun repairs managed fields and applicable-Control relations" became "rerun leaves a stored Risk Type's description and applicable controls as stored". It then proves that `reconcileAssessmentRiskTypes(strapi)` with no option still repairs (demo).

The operator-edit tests are kept unchanged (APP-13 description, WR-101 cleared description, WR-101 reference and framework edits, fix 3 operator name). Three tests are added:
- in-process reruns of both seeds keep the Admin's 5.23 title and a Risk Type description;
- a deleted 5.30 is created again;
- `createOnly` returns 3 and changes nothing, while no option updates.

Each added test asserts that the change-row count is unchanged.

## Deviations from Plan

**[Rule 3] Files outside `files_modified`:**
- `administration.unit.test.ts`: the fake repository gains `resolveEligiblePerson` and `changeLog`, and the projection keys include `isActive`.
- `administration-form.tsx` and `administration-workspace.tsx`: the asset owner object conflicted with the string owner type (`ownerIdOf`, `formValuesOf`, `Omit`).
- `administration-service.test.ts`: it had expected 8 Functions since 22-04; it now counts 8 + 4 with the manage Functions `role.admin`-only. This was its own commit.

**[Rule 1] Two test fixes:**
- `administration.integration.test.ts` "ADMIN-03 Systems and Assets" expects `owner: null` (verify-t1 run 1).
- The Task 2 Active-column test filters its export by `q`. The whole list exceeded one import's row limit (`IMPORT_TOO_MANY_ROWS`, 5,017 rows). This change is in the GREEN commit.

**Spec in Task 2:** one sentence was appended to the assets export description, so `schema.d.ts` was regenerated in the GREEN commit.

## Executor decisions pending the pilot's confirmation

1. On the web, `isActive` and the asset `owner` are optional in zod, so picker-shaped and older payloads still parse. The contract requires `isActive` on the record.
2. `InformationAssetOwner.displayName` is nullable: a blank or over-bound name gives null. Any `accountStatus` other than active projects as `inactive`.
3. A `created` row lists every non-null field, including booleans and `isActive`. An empty list or empty text counts as null.
4. An owner's change value is the display name, falling back to the documentId. Applicable controls are recorded as control numbers, sorted numerically in en-AU order.
5. The repository carries a required `changeLog`. The workflow calls `writeConfigurationChanges` itself.
6. An ineligible asset owner gets a 400 with `field: "owner"`. The Information System owner keeps D-37's rule and the generic 400.
7. The picker branch of GET /v1/risk_types does not serve `isActive`. This is within R-08-18; 22-09 adds the status filter.
8. A new Risk Type imported with Active No gets one `imported` row with `isActive: false`, and no separate `retired` row.
9. The assets export puts Owner after Name. The D-33 unit test admits one positioned read-only column (`READ_ONLY_POSITIONS`).
10. A blank or `#CLEAR` Active cell keeps the stored state. The template's blank-cell note for Active says a new Risk Type gets Yes.
11. An import update row reads the record before and after inside its transaction. It skips the update call when only a kept Active value was given.
12. The title file's `supersededTitles` is still parsed and checked, because `control-titles.unit` reads it. It is no longer an input to `seedCsrmControls`.
13. The added seed tests use controls 5.23 (rename) and 5.30 (delete and recreate), which no seeded Risk Type links.

## Identifiers that differ from the plan

None. `referenceChangeEntries`, `createOnly`, `seedCsrmControls` and `reconcileAssessmentRiskTypes` match the plan. The log line reads `IdamBox CSRM control seed complete: {n} controls ({created} created, {existing} existing)`.

## Next Phase Readiness

- 22-09 can build retire and reinstate on `referenceChangeEntries`, which already emits `retired` and `reinstated` rows for Risk Types.
- The picker's `isActive` and status filter remain for 22-09.
- Not edited: STATE.md, ROADMAP.md, REQUIREMENTS.md, `.env.example`, `22-gate-static.sh` and the allow-list.

## Self-Check: PASSED

- The eight commits `f1012244a`, `0cbf59045`, `9351fc17c`, `1597530ee`, `b840d5cd6`, `c84996593`, `197feca96` and `f2cdf2c31` are on `csrm`.
- The verify logs end `EXIT=0` for Task 1 run 2, Task 2 and Task 3.
- `seed-csrm-data.ts` has no `controlNeedsUpdate`, and `seed-assessment-workflow.ts` contains `createOnly: true`.
- The two vocabulary copies pass `cmp`.
