---
phase: 22-admin-role-and-configurable-lists
plan: 03
subsystem: backend
status: complete
tags: [strapi, content-types, generated-types, content-manager, conflict-reasons, specification, contract-delta, node-test, vitest]

requires:
  - phase: 22-01
    provides: "the four approved Phase 22 records and the follow-up amendment's placement of items 10 to 12 (P22-E2)"
  - phase: 22-02
    provides: "change-entry.ts with readChangeRow and the nullable person documentId (P22-E1 item 2), which actorLabel stores for"
  - phase: 21
    provides: "PHASE21_CONTRACT_DELTA, its strips, withBeforeImage, the closed fixtures, bearer 129 and both digests"
provides:
  - "api::csrm-configuration-setting, api::csrm-configuration-change (with actorLabel), api::csrm-division and api::csrm-business-unit: hidden, content-types-only, draftAndPublish false"
  - "CsrmRiskType.isActive (default true), CsrmInformationAsset.owner (unidirectional manyToOne idambox-user), CsrmAssessmentRound.criteria (json)"
  - "apps/backend/types/generated/contentTypes.d.ts regenerated and committed with the schemas (form 10 (22))"
  - "the ten Phase 22 reasons in CONFLICT_REASONS (Strapi), both specification reason enums and the web mirror"
  - "PHASE22_CONTRACT_DELTA (designNoteIndex 21, prefix 'Phase 22 ', roleIds), Phase22BeforeImages, phase22BeforeImages, phase22DeltaMissing, withoutPhase22Specification, withoutPhase22Catalogue, phase22Operations, PHASE22_CONTRACT_DELTA_PRESENT, PHASE22_CORE_DELETE_409S"
  - "apps/backend/tests/fixtures/phase22-contract-before.json: five base specification images, no catalogue image"
  - "follow-up items 10, 11 and 12 published in the specification"
affects: [22-04, 22-05, 22-06, 22-09, 22-10, 22-11, 22-12, 22-13, 22-14, 22-25]

actuals:
  tokens: 31000
  tasks: 2
  commits: 5

tech-stack:
  added: []
  patterns:
    - "Hidden Strapi types: pluginOptions content-manager and content-type-builder visible false withholds explorer.create, update, delete and publish; explorer.read still lists them"
    - "Contract text edits made textually on specification.json (its mixed indentation is not JSON.stringify's), each change counted exactly"

key-files:
  created:
    - apps/backend/src/api/csrm-configuration-setting/content-types/csrm-configuration-setting/schema.json
    - apps/backend/src/api/csrm-configuration-change/content-types/csrm-configuration-change/schema.json
    - apps/backend/src/api/csrm-division/content-types/csrm-division/schema.json
    - apps/backend/src/api/csrm-business-unit/content-types/csrm-business-unit/schema.json
    - apps/backend/tests/configuration-schema.integration.test.ts
    - apps/backend/tests/fixtures/phase22-contract-before.json
  modified:
    - apps/backend/src/api/csrm-risk-type/content-types/csrm-risk-type/schema.json
    - apps/backend/src/api/csrm-information-asset/content-types/csrm-information-asset/schema.json
    - apps/backend/src/api/csrm-assessment-round/content-types/csrm-assessment-round/schema.json
    - apps/backend/types/generated/contentTypes.d.ts
    - apps/backend/src/csrm/conflict-reasons.ts
    - apps/backend/tests/conflict-reasons.unit.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/lib/api/conflict-reasons.ts
    - apps/csrm/src/lib/api/conflict-reasons.test.ts

key-decisions:
  - "The no-route probe accepts 404 or 405, as stage-history.integration does: POST to a bare plural already answers 405 before the types exist (pending the pilot)"
  - "Every earlier phase's reason order pin (21, 20, 19, 18, 17.2, 17.1, 17) measures from the start of Phase 22's tail, not only 21's, 20's and 18's (pending the pilot)"
  - "Item 12 names the parameters per report key from REPORT_PARAMETERS and REPORT_DEFAULT_PERIODS (pending the pilot)"

requirements-completed: []

duration: 95min
completed: 2026-12-06
---

# Phase 22 Plan 03: The Phase 22 schema, refusal reasons and contract delta Summary

**The approved Phase 22 storage now exists on a fresh boot, hidden from the admin panel, with its generated types committed. The ten Phase 22 refusal reasons are published on both sides of the contract, and `PHASE22_CONTRACT_DELTA` is open. Follow-up items 10 to 12 are published, and bearer 129 and both digests are unmoved.**

## Performance

- **Duration:** about 95 minutes, most of it the two background verify runs (about 13 and 15 minutes)
- **Started:** 2026-12-06T02:40Z (host time)
- **Completed:** 2026-12-06
- **Tasks:** 2 of 2
- **Files:** 6 created, 11 modified (17, as the plan lists)

## Accomplishments

- **Schema (D-01; records 2 and 3; ruling 3).** Four new types, each `content-types/<name>/schema.json` alone, with `draftAndPublish: false` and hidden from both admin plugins. Their attributes are exactly the records' tables, and `actorLabel` (string, required, maxLength 255) is included per P22-E1 item 2. The three existing schemas each gain only their one attribute, appended last. No index, migration or required link was added.
- **Fresh boot (`configuration-schema.integration.test.ts`).** `PRAGMA table_info` confirms each new table's columns, `is_active` on `csrm_risk_types` and `criteria` on `csrm_assessment_rounds`. The four link tables carry the records' names, read from the booted metadata and confirmed by PRAGMA:
  - `csrm_configuration_settings_changed_by_lnk`;
  - `csrm_configuration_changes_actor_lnk`;
  - `csrm_business_units_division_lnk`;
  - `csrm_information_assets_owner_lnk`.
  Neither `idambox_users` nor `csrm_divisions` gains an inverse column. On the boot, no setting row exists, every Risk Type (the seed's and the workflow fixtures') reads `isActive: true` with no null column, no asset has an owner (link table empty), and a harness-created round reads `criteria: null`.
- **Hidden types (D-12; A-W3).** The registry accessor is `strapi.service("admin::permission").actionProvider.get("plugin::content-manager.explorer.<action>").subjects`, the one `src/lms/admin/extensions.ts` uses. `create`, `update`, `delete` and `publish` exclude the four UIDs. `read` includes all four: Strapi's content-manager registers `explorer.read` over every content type, so the residual R-08-47 stays as recorded and does not narrow. `api::csrm-risk-type` and `api::csrm-information-asset` stay in `explorer.update`. No route is mounted for any of the four (probes, router and Koa layers).
- **Generated types (form 10 (22)).** `strapi ts:generate-types` changed only `contentTypes.d.ts`: the four interfaces, their four registry entries and the three attributes (268 inserted lines). It was committed with the schemas. `components.d.ts` was not touched.
- **Reasons (D-03 item 9).** The ten codes close Strapi's `CONFLICT_REASONS`, both specification enums and the web mirror, in 22-01's order, after Phase 21's three. Each is described as `{status} {code} (…)` in one "Phase 22 adds …" sentence placed before "Closed list;" in both descriptions. Both reason tests gain `phase22Statuses` / `PHASE_22_REASON_STATUSES` closing the list.
- **The contract delta (form 7 (22); ruling 5).** `PHASE22_CONTRACT_DELTA` sits after Phase 21's functions, with every list empty, `roleGrants: {}`, `designNoteIndex: 21` and `designNotePrefix: "Phase 22 "`. Its functions:
  - `phase22DeltaMissing`, in 21's form plus `role <id>`, design note 21 and `PHASE22_NOTE_21_IS_LAST` once a Function lands;
  - `withoutPhase22Specification`, in 21's form;
  - `withoutPhase22Catalogue`: 21's form, plus roles in `roleIds` removed, those ids removed from every Function's `roleIds`, Role images put back by id, and FunctionApi images re-inserted in ascending base-index order.
  Both chains run the 22 strip innermost. `phase22Operations` is built from the delta's paths (each with the user bearer) and is left out of `servedHuman`. `PHASE22_CONTRACT_DELTA_PRESENT` sits in the bearer test beside Phase 21's.
- **Fixture.** `phase22-contract-before.json` was written by `make-fixture.js`, which reads `PHASE_22_BASE` by form 5's regular expression and `git show`s the base's specification. It holds five images (`after` in brackets) and no catalogue image:
  - `AssessmentWorkflowErrorResponse` (`AiProposalDecisionResponse`);
  - `QuestionnaireWorkflowErrorResponse` (`AssessmentRatingSummaryResponse`);
  - the core delete's 409 description (`null`, the first key);
  - the records read description (`summary`);
  - the report read description (`summary`).
- **Items 10 to 12 (ruling 14).**
  - **Item 10:** the core delete's 409 now lists `REQUEST_HAS_ASSESSMENT` (Phase 16), `REQUEST_HAS_NOTES` (Phase 13 D-21), `REQUEST_HAS_ATTACHMENTS` (Phase 14 D-04 item 11) and `REQUEST_HAS_STAGE_HISTORY` (Phase 21 D-05), the first that applies returned and nothing deleted. `PHASE22_CORE_DELETE_409S` checks that order against the description and against the controller's source.
  - **Item 11:** the records read says "a human Security Analyst reads every request but another person's draft, so no record comes from another person's draft".
  - **Item 12:** the report read names the parameters each report key takes, as `REPORT_PARAMETERS` and `REPORT_DEFAULT_PERIODS` read them:
    - `risk-exposure`: the request scope (`assessmentType`, `division`, `businessUnit`);
    - `assessment-throughput`, `cycle-times` and `risk-trend`: `period` and the scope;
    - `ai-assistance`: `period` alone;
    - `treatment-performance` and `control-effectiveness`: none.
    `period` is 6 or 12, by default 12 for `risk-trend` and 6 otherwise. The old "Only assessment-throughput takes a query parameter" clause is gone.
- **Phase 21 pins rewired through the 22 strip:**
  - BX-13 now reads `withoutPhase21Specification(withoutPhase22Specification(…))` and `withoutPhase21Catalogue(withoutPhase22Catalogue(…))`;
  - `PHASE21_CORE_DELETE_DESCRIPTION_CHANGED` reads `withoutPhase22Specification(specification)`;
  - Phase 21's removal test reads its `PHASE21_REASONS_NOT_THE_TAIL_*` enum tail through `withoutPhase22Specification`.
  No Phase 21 pin read the records or report descriptions' changed words.

## Task Commits

1. **Task 1 (tracer): the approved tables and columns, hidden, with their generated types**: `04faef327` (test, RED), `1b76e6363` (feat, GREEN)
2. **Task 2: the ten reasons, the Phase 22 delta and items 10 to 12**: `eb1106b9c` (test, RED), `a6b6ff282` (feat, GREEN)

The REDs:
- **Task 1's RED** failed 3 of 4: `TABLE_MISSING_csrm_configuration_settings`, a `SQLITE_ERROR`, and `HIDDEN_TYPE_NOT_READ_REGISTERED`. The no-route test passed, as expected before the types exist.
- **Task 2's RED** failed 10 Strapi tests (the eight reason order pins, the Phase 22 removal test without its fixture, and `PHASE22_CORE_DELETE_409S`) and 19 web tests. The web typecheck passed.

## Verification

| Verify | Recorded exit | Targeted file(s) | Form 6b static guards |
| --- | --- | --- | --- |
| Task 1 | `EXIT=0` | configuration-schema.integration, assessment-seed.integration, iam-schema-contract.unit: 26 tests, 26 passed, 0 failed, 0 skipped | 2,031 tests: 2,019 passed, 0 failed, 12 skipped |
| Task 2 | `EXIT=0` | conflict-reasons.unit, contract-catalogue.integration, lms-transport-contract.unit: 86 tests, 86 passed, 0 failed, 0 skipped; web vitest (conflict-reasons, contract-response-parity): 766 passed of 766; `api:check` clean; web typecheck passed; semantic styles 0 violations over 1,022 files | 2,034 tests: 2,022 passed, 0 failed, 12 skipped |

Form 17 (22)'s `lms-fixed-inputs` and `e2e-helpers` groups ran before the last commit (`EXIT=0`) and again inside Task 2's verify. Each verify started with the listener probe printing nothing. Logs: `$S/worker22/exec03/verify-t1.log` and `verify-t2.log`.

Other checks:
- The content-type freeze since the base lists exactly the seven schema files, and the generated types exactly `contentTypes.d.ts`, committed.
- `apps/backend/database/migrations/` holds no file.
- Bearer stays 129 and both digests are unchanged; the seven closed deltas and their fixtures are unchanged since the base.

## Deviations from Plan

1. **[Rule 1 - plan text versus built behaviour] The no-route probe accepts 404 or 405.** The plan's behaviour says each probe answers 404. Before the types existed (Task 1's first RED run), `POST /api/csrm-configuration-settings` already answered 405, because another type's method set covers the bare path shape. The test therefore accepts 404 or 405, as `stage-history.integration` and `acceptance-schema.integration` do. It also asserts that no router, route or Koa layer names any of the four types.
2. **Reason order pins.** The plan names Phase 21's, 20's and 18's pins. Phase 19's, 17's, 17.1's and 17.2's pins (Strapi and web) also measured from the list's end, so all of them now measure from `PHASE_22_START` / `phase22Start`. The Phase 21 test titles now say "directly before Phase 22's".
3. **Extra positive pins** in the Phase 22 removal test:
   - the ten reasons close each enum with their statuses;
   - item 11's and item 12's wording;
   - an unlisted role survives the catalogue strip.
   `PHASE22_CORE_DELETE_409S` also reads the controller's source order.

## Executor decisions pending the pilot's confirmation

1. The four new schemas' `info.description` sentences, which also say each type is hidden from the admin panel and who writes it.
2. Division and business-unit `label` carry only the records' `maxLength: 100` (the 1-character minimum stays in code, `request-lists.ts`), and `position` carries `min: 0`. No `unique` is added: uniqueness is case-insensitive and scoped, so 22-10 enforces it under the parent's lock.
3. The Phase 22 reason descriptions' wording (one sentence, "Phase 22 adds …", before "Closed list;"). The wording comes from the records' rules: `details.current`, `details.problems`, `details.because`.
4. Item 10's wording names each reason with its originating phase and decision, as the old text did.
5. Item 11's wording adds "so no record comes from another person's draft" after the suggestions read's words.
6. Item 12's wording follows the served `REPORT_PARAMETERS` and `REPORT_DEFAULT_PERIODS`, and keeps the description's 404 and "Human Security Analyst only" sentences.
7. The no-route probe accepts 405 (deviation 1).
8. `withoutPhase22Catalogue` re-inserts FunctionApi images only for those with a numeric `index` (as 21's does), and applies role images after the grant strip.

## Issues Encountered

- The `lms-transport-contract.unit` test compares the specification's components with `HEAD`, and `api:check` diffs against the index. Both therefore fail on an uncommitted contract change and pass on the committed tree, which is how the verify runs them. This is by design; nothing was changed.
- `assert.deepEqual(x, [])` narrows `x` to `never[]` under strict assert typings. The catalogue-images check uses `.length` instead.

## Next Phase Readiness

- **22-04:**
  - extends `PHASE22_CONTRACT_DELTA` with `role.admin` in `roleIds`, its Functions and design note 21, and adds the first catalogue images (Function, FunctionApi or Role kinds) to `phase22-contract-before.json`;
  - every node it modifies that 22-03 already imaged keeps 22-03's image;
  - `phase21DeltaMissing` checks `PHASE21_NOTE_20_IS_LAST`, and the 17.x/18/20 note-length pins read through chains that end at `withoutPhase21Catalogue`. Once note 21 exists, those reads need `withoutPhase22Catalogue` innermost.
- **Later plans:** they write `csrm_configuration_changes.actor_label` on every row (22-05's writer) and can rely on `CsrmRiskType.isActive`, `CsrmInformationAsset.owner` and `CsrmAssessmentRound.criteria` existing with their defaults.
- **lms:** its generated client drifts until lms regenerates it, as record 2's Affected Workstreams states.

## Self-Check: PASSED

- The six created files exist.
- Commits `04faef327`, `1b76e6363`, `eb1106b9c` and `a6b6ff282` are in `git log`.
