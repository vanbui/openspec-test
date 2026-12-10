---
phase: 22-admin-role-and-configurable-lists
plan: 01
subsystem: governance-records
status: complete
tags: [contract-gaps, design-direction, glossary, residual-risks, G-6]

requires:
  - phase: 21
    provides: "the stage-history and AI job history records, R-08-37, the deferred MD-04, LW-06 and LW-08"
provides:
  - "four Phase 22 contract-gap records, each with ## Affected Workstreams before ## Approval, approved by the pilot (G-6)"
  - "eighteen dated `## Phase 22 amendment (2026-12-06)` sections, approved by the pilot (G-6)"
  - "five pointers (no approval line), residual rows R-08-47 to R-08-50 and R-08-48 narrowed, STATE deferred items"
  - "design direction X-74 to X-80, two glossary entries, a dated brief note"
affects: [22-03, 22-04, 22-05, 22-06, 22-09, 22-10, 22-11, 22-12, 22-13, 22-14, 22-15, 22-17, 22-18, 22-23, 22-24, 22-25]

actuals:
  tasks: 4
  commits: 4

key-files:
  created:
    - docs/contract-gaps/phase-22-admin-role-and-access-review.md
    - docs/contract-gaps/phase-22-configuration-and-change-log.md
    - docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md
    - docs/contract-gaps/phase-22-manual-start.md
  modified:
    - docs/design/csrm-design-direction.md
    - CONTEXT.md
    - docs/CSRM-PROJECT-BRIEF.md
    - docs/security/phase-08-residual-risks.md
    - eighteen amended and five pointed docs/contract-gaps records
    - .planning/workstreams/csrm/STATE.md

requirements-completed: []

completed: 2026-12-06
---

# Phase 22 Plan 01: The Phase 22 records Summary

**Every Phase 22 schema, grant, stored-format and contract change is recorded before any code makes it, and the pilot has approved all of it (G-6).**
- Four new contract-gap records: the Admin role and access review, configuration and the change log, lists with Risk Type state and the asset owner, and the manual start.
- Eighteen dated amendments to earlier records, five pointers, four new residual rows (R-08-47 to R-08-50) with R-08-48 narrowed, and STATE's deferred items.
- The design direction gains X-74 to X-80, the glossary two entries and the brief a dated note.

## Pilot's answer (Task 3, G-6)

- **First stop:** changes requested, P22-E1 (items 1 to 9; `9d8b89380`). Applied to the records in `f79a8d906`, with the plan revision `97b597022` and 22-02's follow-up deviation (`d91706c8e`, `ba581b75b`, `55d63358c`).
- **Second stop, verbatim:** `approved` (P22-E2, 2026-12-06). The pilot's approval commit is **`5cf5c9193`**. It wrote every `Status:` line, every `Phase 22 amendment status:` line and the 22-UI-SPEC `Pilot amendments status:` line (amendments 1 to 11). Item 6 is option (a): the additive step `questionnaire-started` / "Questionnaire started" (built in 22-15 Task 3).
- **Approval date:** 2026-12-06.

## Task Commits

1. **Task 1 (tracer): design direction, glossary and brief note**: `1996b77bf`
2. **Task 2: records, amendments, pointers, residuals and deferrals**: `cd7a10daf`, correction `1af1ec50c`
3. **Task 3 (G-6 checkpoint):** no executor commit. The pilot's rulings and approval are `9d8b89380` (P22-E1) and `5cf5c9193` (P22-E2). P22-E1's record changes are `f79a8d906`.
4. **Task 4: check the approvals**: checks only, no commit.

## Verification

| Verify | Recorded exit | Notes |
| --- | --- | --- |
| Task 1 | `EXIT=0` | Re-run after Task 2 and after P22-E1: `EXIT=0` |
| Task 2 | `EXIT=0` | Re-run after P22-E1 (`f79a8d906`): `EXIT=0` |
| Task 3 acceptance | `SURFACE` empty | No file under docs/references, apps/backend/src/{api,bootstrap,platform}, apps/backend/config, apps/backend/types, apps/csrm, apps/lms, packages or docker changed since the base |
| Task 4 | `EXIT=0` | Form 11 (22): four records' `## Approval` and eighteen amendment sections carry the pilot's dated line, no pending line remains; the 22-UI-SPEC pilot amendments' status line is approved; the clean-tree filter (form 4) passed |

Form 17 (22)'s `lms-fixed-inputs` and `e2e-helpers` groups ran before the last commit of Task 2 and of P22-E1's revision (`EXIT=0` each).

## The four greps (record 1's Affected Workstreams)

| Grep | Workstream | Files | Exit |
| --- | --- | --- | --- |
| A (shared names) | iam | 47 | 0 |
| A (shared names) | lms | 217 | 0 |
| A (shared names) | demo | 2 | 0 |
| B (moved operations or reasons used) | iam | 0 | 1 |
| B (moved operations or reasons used) | lms | 0 | 1 |
| B (moved operations or reasons used) | demo | 0 | 1 |
| Direct callers | all | 5 | 0 |
| Showcase scenarios | demo | 2 | 0 |

Grep B found nothing in any workstream, so there was no stop. The five direct callers are:
- csrm's own catalogue and authorisation policy;
- lms's generated `schema.d.ts`, which types the unchanged reference URLs and no lms source calls;
- iam's `journey-access.mjs` and its test, which read only the kept `GET /api/v1/risk_types` as a Requestor 403.

## Decisions

The pilot confirmed executor decisions 1 to 12 (P22-E1, then P22-E2):
1. The five direct callers above are not a stop.
2. The grep counts as recorded above.
3. Record 1 tells demo that, from 22-18, a showcase step that creates or imports reference data acts as the Admin.
4. Record 3 carries an extra `## Seeds and Demo` section for ruling 8.
5. X-75 follows the plan's placement (after "Risk matrix").
6. Record 1 excludes iam's `role.identity_provisioning` (ruling 19).
7. The Phase 19 exports amendment notes its own record's FunctionApi numbering against the built ids (G-B5: `.api.05` template, `.api.06` error report, `.api.07` export).
8. Record 1 notes what an agent-role holder keeps through the Requestor birthright.
9. One shared Affected Workstreams form for every amendment.
10. The correction `1af1ec50c`, and the executor-written cells of R-08-47 to R-08-50.
11. Continuing past the Task 1 tracer.
12. The plan's recorded planning decisions, as written.

There are no open executor decisions for this plan.

## Deviations from Plan

None beyond the correction commit `1af1ec50c` (decision 10) and P22-E1's revision, which Task 4's action prescribes.

## Next Phase Readiness

22-03 may change the schema, contract and routes. Form 11 (22)'s section-scoped check is its precondition, and the phase gate (22-25) re-checks it.

## Self-Check: PASSED

- The four records exist, each with `## Affected Workstreams` before `## Approval`.
- Commits `1996b77bf`, `cd7a10daf`, `1af1ec50c`, `f79a8d906` and `5cf5c9193` are in `git log`.
