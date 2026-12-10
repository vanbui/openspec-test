---
phase: 22-admin-role-and-configurable-lists
plan: 02
subsystem: backend
status: complete
tags: [strapi, configuration, settings, round-criteria, lists, role-assignment, change-log, node-test]

requires:
  - phase: 17.1
    provides: "risk-scale.ts appetite configuration point (DEFAULT_RISK_APPETITE, AcceptanceAuthority) and review-policy.ts thresholds"
  - phase: 18
    provides: "RISK_SCALE_DESCRIPTIONS and deriveRating's bands"
  - phase: 12
    provides: "DATA_CLASSIFICATIONS (ai/data-policy.ts)"
  - phase: 14
    provides: "ATTACHMENT_RETENTION_YEARS_AFTER_CLOSURE"
provides:
  - "configuration-settings.ts: five closed setting envelopes, parseSettingValue (every problem with path and code), defaultSettingValue, settingFieldChanges, bandForScore, SCALE_PRODUCTS, SETTING_BOUNDS, SETTING_PROBLEM_CODES"
  - "round-criteria.ts: RoundCriteriaV1, parseRoundCriteria (fails closed), buildRoundCriteria, DEFAULT_ROUND_CRITERIA, criteriaDiffer"
  - "request-lists.ts: label rules, checkRequestListValues, the division retire/reinstate cascade, movePosition"
  - "role-assignments.ts: diffRoleAssignments over csrm roles only, ROLE_HOLDER_KEYS, roleReviewNotes"
  - "change-entry.ts: change log vocabularies, boundChangeValue, buildChangesEnvelope, parseChangeRow, projectChangedBy"
affects: [22-03, 22-05, 22-06, 22-07, 22-10, 22-11, 22-12, 22-20]

actuals:
  tokens: 26300
  tasks: 3
  commits: 7

tech-stack:
  added: []
  patterns:
    - "Pure rule modules under apps/backend/src/csrm/configuration/ with no Strapi import, proven by node:test unit files"
    - "Closed parsers that collect every problem as { path, code } instead of failing on the first"

key-files:
  created:
    - apps/backend/src/csrm/configuration/configuration-settings.ts
    - apps/backend/src/csrm/configuration/round-criteria.ts
    - apps/backend/src/csrm/configuration/request-lists.ts
    - apps/backend/src/csrm/configuration/role-assignments.ts
    - apps/backend/src/csrm/configuration/change-entry.ts
    - apps/backend/tests/configuration-settings.unit.test.ts
    - apps/backend/tests/configuration-lists.unit.test.ts
    - apps/backend/tests/role-change-diff.unit.test.ts
  modified: []

key-decisions:
  - "The appetite stores authority, treatmentExpected and reviewIntervalMonths only; exception and executiveApproverRequired stay derived (ruling 7), and the test pins that the derivation reproduces DEFAULT_RISK_APPETITE for every rating"
  - "No derivation helper is exported from configuration/, so risk-scale.ts (22-06) never imports from it (no import cycle)"
  - "A changed division re-checks the business unit the request carries (pending the pilot)"
  - "A csrm-origin change row without its actor reads null and is skipped (pending the pilot)"

requirements-completed: [ADMIN-07, ADMIN-08]

duration: 70min
completed: 2026-12-06
---

# Phase 22 Plan 02: Configuration, list, role-change and change-log rules Summary

**Five pure modules under `apps/backend/src/csrm/configuration/` now hold Phase 22's rules, each written test-first, with no Strapi import:**
- closed parsers and code defaults for the five Admin settings, including the appetite with `treatmentExpected` from ruling 7;
- the round criteria snapshot;
- the division and business unit list rules with their cascade;
- the role-change diff over csrm roles only, with the access review notes;
- the change log's vocabularies, value bound and closed row parser.

## Performance

- **Duration:** about 70 minutes, most of it the three background verify runs (about 13 minutes each)
- **Started:** 2026-12-05T13:39:38Z
- **Completed:** 2026-12-06
- **Tasks:** 3 of 3
- **Files created:** 8 (5 modules, 3 unit test files); no existing file changed

## Accomplishments

- `parseSettingValue` reports every problem as `{ path, code }` (for example `bands.High.reviewIntervalMonths` `interval-lengthens`). Every one of 22-01's ten codes is asserted at least once. The scale is checked over every triple of the fourteen products (2,744 cases).
- The defaults are built from the code constants: decision 8's appetite with `treatmentExpected` false, false, true, true; the bands 4, 9 and 16; `DEFAULT_REVIEW_POLICY`; the Internal default; and `ATTACHMENT_RETENTION_YEARS_AFTER_CLOSURE`. Every default parses back to itself unchanged. At the default bands, `bandForScore` equals the built `deriveRating` for all 25 cells.
- `parseRoundCriteria` is closed and throws `RoundCriteriaError` on any malformed snapshot. `buildRoundCriteria` checks its result with that same parser. `DEFAULT_ROUND_CRITERIA` is deep-frozen with versions 0 and a 1970 `takenAt`. `criteriaDiffer` ignores versions and `takenAt`.
- The list rules:
  - labels compare by `listLabelKey` (collapsed whitespace, `toLowerCase()`);
  - a request value that is unchanged by key is kept as recorded;
  - a new value is returned as the list's label;
  - a division's retirement cascades only to its active units, and its reinstatement only to the units marked `retiredWithDivision`.
- `diffRoleAssignments` filters by `APPLICATION_SLUGS.CSRM` itself. The ruling 19 cases record nothing: an lms or iam role change, a role with no application, and a status change without a csrm role. A mixed change records only the csrm names.

## Task Commits

1. **Task 1 (tracer): setting parsers, defaults and round criteria**: `dd7c1ce80` (test, RED), `77ca08aec` (feat, GREEN)
2. **Task 2: list rules and request field rule**: `e69ad246b` (test, RED), `6bc70b6bb` (feat, GREEN)
3. **Task 3: role-change diff, review notes and change rows**: `c1f54b8e5` (test, RED), `64ee8caec` (feat, GREEN)

Each RED failed at `tsc -p tests/tsconfig.json` (EXIT=1, module not found) before its GREEN.

## Verification

| Verify | Recorded exit | Targeted file(s) | Form 6b static guards |
| --- | --- | --- | --- |
| Task 1 | `EXIT=0` | configuration-settings.unit: 13 passed, 0 failed | 2,031 tests: 2,019 passed, 0 failed, 12 skipped |
| Task 2 | `EXIT=0` | configuration-lists.unit: 8 passed, 0 failed | 2,031 tests: 2,019 passed, 0 failed, 12 skipped |
| Task 3 | `EXIT=0` | the three files: 32 passed, 0 failed | 2,031 tests: 2,019 passed, 0 failed, 12 skipped |

Form 17's `lms-fixed-inputs` and `e2e-helpers` groups ran before the last commit (`EXIT=0`) and again inside Task 3's verify. Each run started with both dev-server probes (`lsof` and the Node probe) reporting nothing listening. Since the base:
- no configuration point, Strapi API folder, reference file, generated type or web file changed;
- the source changes outside `apps/backend/tests` are exactly the five modules.

## Decisions Made

The plan's recorded planning decisions were followed: no derivation helper is exported, and the diff filters by application itself. The executor's choices where the plan was silent are listed under "Executor decisions pending the pilot's confirmation" below.

## Deviations from Plan

**Additive exports.** These are beyond the frontmatter's minimum list:
- `readScaleBands` and `readAppetiteBands`, so the round parser reuses the setting rules;
- `ACCEPTANCE_AUTHORITY_ORDER`, `UNCLASSIFIED_DEFAULTS` and `CHANGES_SCHEMA_VERSION`;
- the value and result types;
- `RoundCriteriaError.problems`.

No name the plan fixes changed. Otherwise the plan was executed as written.

**Tracer gate.** Auto mode is off (`workflow.auto_advance` false). After the Task 1 tracer, the executor continued to Task 2 instead of returning a `checkpoint:human-verify`, because:
- the caller asked for the whole plan;
- the plan is `autonomous: true`;
- the tracer's verify recorded `EXIT=0`.

## Executor decisions pending the pilot's confirmation

1. A value that is not an object reports `{ path: "", code: "required" }`.
2. An absent or null member is `required`. A review interval or retention value that is not a number is `not-integer`. A description that is not text is `required`. A `treatmentExpected` that is not boolean, or a band value that is not a number, is `not-allowed`.
3. In the AI data policy, a stored `ceiling: null` parses, so the default round-trips. A missing `ceiling` key is `required`.
4. The appetite's monotonicity compares each rating with the rating directly below it, only where both values are valid.
5. `not-increasing` is reported on the higher band. `band-empty` is reported on `bands.highMax` when it is 25.
6. Descriptions are stored trimmed.
7. `takenAt` must be exactly a `toISOString()` instant, and each round criteria version must be a non-negative integer.
8. **A changed division re-checks the business unit the request carries, even when the body does not send one.** For example, Customer and Digital/Digital Services with only `division: "Technology"` is refused `BUSINESS_UNIT_NOT_ON_LIST`. A stricter reading of D-19's "a unit outside its division" was chosen over "an unchanged stored value is always accepted". The web clears the unit when the division changes, so the web is unaffected.
9. `findLabelClash` counts retired entries, so a retired label stays taken.
10. A division or business unit value that is not text is refused as not on the list. Blank text clears the value.
11. `movePosition` returns null for an unknown or retired id, or for a negative or fractional position. A position past the end is moved to the end. Entries with equal positions keep their input order.
12. `reinstateDivisionCascade` selects on `retiredWithDivision` alone, as the plan wrote it.
13. The role diff lists users in the order read (the before list, then users only in the after list). It takes the display name from the after state. It de-duplicates role names and sorts them by code unit. A role whose `applicationSlug` is null is not a csrm role.
14. `roleReviewNotes` gives `admin-and-security-analyst` only to an active holder (D-07). Any status other than `active` counts as inactive for `inactive-with-role`.
15. `boundChangeValue` keeps a list's leading items within 1,000 characters (joined with `, `) and ends the list with `…`. A cut never splits a surrogate pair.
16. **`parseChangeRow` takes the entry's `id` from the row's `documentId`. A `csrm`-origin row whose `actor` is missing reads null, so the read skips it.** If an Admin's user record is later deleted, the log would therefore hide that Admin's rows. The alternative is to project such a row as a person with a null documentId, which would change 22-05's `ConfigurationChange` contract.
17. `projectChangedBy` reads an absent operator email as null.

## Issues Encountered

None. The tree stayed clean after each commit.

## Next Phase Readiness

22-03 onward can import these modules. 22-06 must keep the derivation that ruling 7's test pins: `exception = authority === "executive-exception"` and `executiveApproverRequired = authority !== "risk-owner"`.

## Self-Check: PASSED

- All eight created files exist.
- Commits `dd7c1ce80`, `77ca08aec`, `e69ad246b`, `6bc70b6bb`, `c1f54b8e5` and `64ee8caec` are in `git log`.

## Deviation after completion (P22-E1 item 2)

**2026-12-06.** The pilot's ruling P22-E1 item 2 ("the change log never hides a row") reverses executor decision 16. The plan's "Follow-up after completion" section was executed test-first in this plan's module, before 22-03 freezes the schema. It changes no schema, catalogue, specification or Strapi route.

- **RED** `d91706c8e` `test(22-02): expect a departed actor and an unreadable row to stay visible (P22-E1)`, in `apps/backend/tests/role-change-diff.unit.test.ts`:
  - the fixture row gains `actorLabel: "Ana Admin"`;
  - a `csrm` row with `actor: null` projects `{ kind: "person", documentId: null, displayName: "Ana Admin" }`;
  - with no usable `actorLabel` (absent, null, empty, blank or not text) it is still null;
  - a live `actor` keeps its live `displayName` over the snapshot;
  - `readChangeRow` reads each unreadable case with its exact `problems`, collects several problems in one row, and never throws on `null`, `undefined`, text, a number or an array;
  - `parseChangeRow` is checked to equal `readChangeRow`'s entry or null.
  The run failed at `tsc -p tests/tsconfig.json`: the three new names were not yet exported (TS2305, TS2724).
- **GREEN** `ba581b75b` `fix(22-02): keep a departed actor's change readable and surface unreadable rows (P22-E1)`, in `apps/backend/src/csrm/configuration/change-entry.ts`:
  - `ChangedBy`'s person member reads `documentId: string | null`;
  - `projectChangedBy` falls back to the row's `actorLabel` when the `csrm` actor link is gone;
  - new exports: `CHANGE_ROW_PROBLEMS` (the plan's eleven, in its order), `ChangeRowProblem`, `ChangeRowRead` and `readChangeRow`;
  - `parseChangeRow` stays, as `readChangeRow(row).readable ? entry : null`.
- **Verify.** 22-02 Task 3's `<automated>` command, run byte for byte under bash on the committed tree, with the dev servers stopped (the listener probe printed nothing). It covers the follow-up's verify (`grading:build`, `tsc -p tests/tsconfig.json`, the three 22-02 unit files, form 6b's guards, form 17 (22)'s `lms-fixed-inputs` and `e2e-helpers` groups and the form 4 clean tree). The three unit files passed 35 of 35. The guards passed 2,019 of 2,031, with 0 failed and 12 skipped. The run recorded `EXIT=0`.

Executor decisions pending the pilot's confirmation. They replace decision 16, and are numbered F1 to F4 so they cannot be confused with the numbered decisions above:

- **F1.** An unknown `origin` reports `origin` alone. `changedBy` is reported only for a known origin without its facts.
- **F2.** Anything that is not a plain object reads as an empty row: `id` and `createdAt` are null, and the problems are those of the empty row.
- **F3.** An `actorLabel` that is blank after trimming is not usable. A populated `actor` without a `documentId` or a text `displayName` counts as gone, so the label is used.
- **F4.** `problems` are listed in `CHANGE_ROW_PROBLEMS` order. `subject` covers both `subjectRef` and `subjectLabel`.
