---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 01
subsystem: contract-records
status: complete
tags: [contract-gap, g-6, risk-table, rating-override, risk-scale, saved-views, bulk-changes, import, export, design-direction, glossary, affected-workstreams]
requires:
  - "18-PLAN-CHECK.md 'The base' (the pilot's PHASE_18_BASE line)"
  - "Phase 17.2's direction entries X-48 to X-52 and its record form (Affected Workstreams before Approval)"
  - "the seven records amended: phase-16-risk-withdrawal-and-history, phase-19-import-tolerance, phase-19-exports-and-export-log, phase-17-participant-read, phase-17.1-acceptance-rounds-and-decisions, phase-17.1-review-and-peer-approval, phase-17.2-contest-points"
provides:
  - "docs/design/csrm-design-direction.md: X-53 to X-61 (CSRM extensions, 2026-10-01)"
  - "CONTEXT.md: Derived rating, Override (rating) and Saved view"
  - "docs/contract-gaps/phase-18-risk-scales-and-rating-override.md (approved by the pilot on 2026-11-19)"
  - "docs/contract-gaps/phase-18-saved-views.md (approved by the pilot on 2026-11-19)"
  - "docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md (approved by the pilot on 2026-11-19)"
  - "seven dated Phase 18 amendments, each approved by the pilot on 2026-11-19"
  - "the R-08-37 checklist line (SAVEPOINT if riskNumber gains a unique index)"
  - "the PHASE_18_BASE line plans 18-02 to 18-19 and the gate read from this summary (form 5)"
affects: ["18-02", "18-03", "18-04", "18-05", "18-06", "18-07", "18-08", "18-09", "18-10", "18-11", "18-12", "18-13", "18-14", "18-15", "18-16", "18-17", "18-18", "18-19", "Phase 20", "lms", "iam", "demo"]
tech-stack:
  added: []
  patterns:
    - "Record, then approval, then schema (D-01, G-6): the pilot writes every approval line; the executor only checks them (form 11)"
    - "Affected Workstreams in each record and in every amendment, with the day's three greps, counts and exit statuses"
key-files:
  created:
    - docs/contract-gaps/phase-18-risk-scales-and-rating-override.md
    - docs/contract-gaps/phase-18-saved-views.md
    - docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md
  modified:
    - docs/design/csrm-design-direction.md
    - CONTEXT.md
    - docs/contract-gaps/phase-16-risk-withdrawal-and-history.md
    - docs/contract-gaps/phase-19-import-tolerance.md
    - docs/contract-gaps/phase-19-exports-and-export-log.md
    - docs/contract-gaps/phase-17-participant-read.md
    - docs/contract-gaps/phase-17.1-acceptance-rounds-and-decisions.md
    - docs/contract-gaps/phase-17.1-review-and-peer-approval.md
    - docs/contract-gaps/phase-17.2-contest-points.md
    - docs/security/phase-08-residual-risks.md
decisions:
  - "The table save writes the history source `table` in place of the reserved `bulk`, which is never written (pilot-confirmed 2026-11-19)."
  - "The Phase 18 routes number ten (6 in routes/risk-table.ts, 4 in routes/csrm-saved-view.ts): lms's non-SCIM served count 161 to 171, the human-analyst-only count 55 to 65; where a plan's text says eleven, the approved record wins (pilot ruling, 2026-11-19)."
  - "IMPORT_PREVIEW_CHANGED keeps Phase 19's executed 409; the approved record binds 18-08 over its text at :110 (pilot ruling, 2026-11-19)."
  - "D-22's override reasons in the released-assessment export and the A4 report are placed in Phase 20; the pilot carries them to Phase 20's fresh plan check (pilot ruling, 2026-11-19)."
  - "The 35 default scale descriptions set no monetary thresholds; Critical is published as 20 to 25 (pilot-confirmed)."
  - "Two version-1 fingerprint limits are stated, not engineered around (pilot-confirmed)."
  - "lms's grep A at 148 (from 128 at planning) is not a stop: all 20 added files are lms's own records (pilot ruling)."
requirements-addressed: [ASSESS-15, ASSESS-16, ASSESS-17, ASSESS-18, ASSESS-19]
metrics:
  duration: 37min
  completed: 2026-11-19
  tasks: 3
  files: 13
actuals:
  tokens: 31951
  tasks: 3
  commits: 2
---

# Phase 18 Plan 01: The Risk Table Records, Their Seven Amendments and the Risk Table Extensions Summary

Three contract-gap records fix every stored shape, operation, bound, reason and rule that Phase 18 adds. They cover the two override-reason attributes on `csrm-risk` with closed likelihood and consequence scales, the derived rating with its override and its clearing, and the published scale with 35 default descriptions. They also cover the new `csrm-saved-view` type with its four operations, and the all-or-nothing `risk_changes` with per-cell compare-and-set, the two-table import and the view export (no schema change). Seven dated amendments carry the change into the Phase 16, 19 (both), 17, 17.1 (both) and 17.2 records. The design direction gains X-53 to X-61, the glossary gains three terms, and R-08-37 gains one checklist line. The pilot approved all ten at G-6 on 2026-11-19 (`bcd4564a`).

Requirements addressed: ASSESS-15 to ASSESS-19 (records only). They are ticked at the pilot's `phase complete`, not here.

## The base

Copied bare from "The base" at the end of `18-PLAN-CHECK.md` (form 5); this plan never derived it:

PHASE_18_BASE=b33e46cbeb01503035b4131b8be6169cb908099d

## The pilot's answer at Task 2 (verbatim)

The pilot approved in commit **`bcd4564a`** ("docs(18-01): the pilot approves the three Phase 18 records and the seven amendments (G-6)"), dated **2026-11-19**. The answer, verbatim:

> "Approved (G-6, 2026-11-19, bcd4564a): the three Phase 18 records and the seven amendments as written. Executor decisions 1 and 5 to 14 are confirmed. Decision 2: ten routes; lms's non-SCIM served count goes from 161 to 171 and 55 goes to 65, and where a plan's text says eleven, the approved record wins. Decision 3: IMPORT_PREVIEW_CHANGED keeps Phase 19's executed 409, and the approved record binds 18-08 over its text at :110. Decision 4: D-22's override reasons in the released export and the A4 report are placed in Phase 20; the pilot carries them to Phase 20's fresh plan check. lms's grep A at 148 is not a stop. The ruling is in 18-PLAN-CHECK.md, 'The pilot's G-6 ruling at 18-01 Task 2'."

The pilot wrote ten approval lines in `bcd4564a`, all dated 2026-11-19:
- each record's `Status: **approved by the pilot on 2026-11-19** (G-6).` line in its `## Approval`: `phase-18-risk-scales-and-rating-override.md` :194, `phase-18-saved-views.md` :123 and `phase-18-bulk-risk-changes-and-import.md` :234;
- each amendment's `Phase 18 amendment status: **approved by the pilot on 2026-11-19** (G-6).` line: Phase 16 :413, Phase 19 import :271, Phase 19 exports :421, Phase 17 participant read :256, 17.1 acceptance :403, 17.1 review :269 and 17.2 contest points :577.

The same commit added the ruling to `18-PLAN-CHECK.md` ("### The pilot's G-6 ruling at 18-01 Task 2 (2026-11-19)"). The commit touches 11 files, one line each in the ten records and 12 lines in the plan check. The executor wrote, completed and reworded none of the approval lines.

**Names changed at the pilot's request:** none. The ten were approved as written.

## What was built

- **The design direction** (`docs/design/csrm-design-direction.md`) gained nine entries, placed as the plan's "Recorded planning decisions" put them. Their wording is copied verbatim from 18-UI-SPEC, with orchestrator amendment 3's three substitutions (`a ghost Discard changes`, `Apply paste`, `Cancel paste`). X-53 already carried amendment 1's `(offset −2px)`. Nothing else in the file changed.

  | Entry | Label | Placement |
  | --- | --- | --- |
  | X-54 | Unsaved changes bar | `### DataTable`, after `- **Selection**:` (:366) |
  | X-56 | Edit conflicts | `### DataTable`, after `- **Selection**:` (:367) |
  | X-59 | Saved views | `### DataTable`, after `- **Selection**:` (:368) |
  | X-61 | Column chooser | `### DataTable`, after `- **Selection**:` (:369) |
  | X-60 | Unpaginated tables | `### DataTable`, after `- Row detail:` (:372) |
  | X-53 | Editable grid | `### DataTable`, after `- Row detail:` (:373) |
  | X-57 | Matrix picker | `### Forms`, after Person picker (:435) |
  | X-58 | Record local navigation | `### Page header`, as its last bullet (:458) |
  | X-55 | Paste preview | `### Dialogs`, after Export (X-30) (:491) |

- **The glossary** (`CONTEXT.md`) gained three entries in the three-line form, after `**Withdrawn (Risk)**:` and its `_Avoid_` line: `**Derived rating**:` (:97, _Avoid_ Calculated rating), `**Override (rating)**:` (:101, _Avoid_ Manual rating) and `**Saved view**:` (:105, _Avoid_ Filter preset).
- **Record 1, `phase-18-risk-scales-and-rating-override.md`:**
  - `inherentRatingOverrideReason` and `residualRatingOverrideReason` (text, optional, 500 characters) on `csrm-risk`;
  - the closed labels on the four existing string fields, on every write path, refused with 400 `SCALE_VALUE_INVALID`, `RATING_SCALE_VALUES_REQUIRED` or `RATING_OVERRIDE_REASON_REQUIRED`;
  - `resolveRatingWrite`'s order (derive; override with a reason; clear the override when an input changes; otherwise remove it);
  - the free-text rule (`readScaleValue`, and `Ratings follow the scale`);
  - `## The Published Scale` (`riskScale` v1; bands 1–4, 5–9, 10–16 and 20–25) and `## Default Scale Descriptions` (35 unique texts: 5 likelihood, 30 consequence).
- **Record 2, `phase-18-saved-views.md`:**
  - `csrm-saved-view` (`csrm_saved_views`, link table `csrm_saved_views_owner_lnk`) with owner, viewKey (`assessment-risks`), name, visibility (`personal` or `analysts`) and the versioned definition with its fail-safe parser;
  - the bounds (name 1 to 80 characters, unique per owner and key ignoring case; 50 views per owner and key; definition at most 16,384 bytes);
  - four operations under `function.saved_views.manage_api`;
  - the refusals (404 for another owner's personal view; 403 `NOT_VIEW_OWNER`; 409 `SAVED_VIEW_NAME_TAKEN` and `SAVED_VIEW_LIMIT`; 400 `SAVED_VIEW_INVALID`);
  - retention, and `savedViewSharePolicy` as Phase 22's seam. The five built-in views are defined in code.
- **Record 3, `phase-18-bulk-risk-changes-and-import.md`** (no schema change):
  - `risk_changes`: all or nothing in one transaction, with the guard and the transition each run once, and history rows with source `table` and one `batchId`;
  - per-cell compare-and-set (409 `RISK_CHANGES_CONFLICT`, naming who changed the cell and when), and `bases` on the single PATCH;
  - the bounds: 1,000 entries; 50 controls per row and 1,000 per call; the 1,000-risk cap (`ASSESSMENT_RISK_LIMIT`). No `jsonLimit` is pinned: koa-body's 1,048,576-byte default is the backstop (ruling 6);
  - risk numbers inside one transaction (Answer 4), and the review-log kinds `table-saved` and `import-committed` (ruling 11);
  - the two-table import (preview, commit, template, error report; `RISK_IMPORT_DRIFTED`), and the view export (CSV, or XLSX with the sheets `Risks`, `Mitigation controls` and `About`; `function.risk_table.export_api`);
  - four Functions, 10 human-only literals, 12 new reasons and 14 cell reasons, `riskTableMode`, and design note 18.
- **Seven amendments**, each one `## Phase 18 amendment (DATE): {title}` section appended after its file's last line, each with its own `### Affected Workstreams`:
  - `phase-16-risk-withdrawal-and-history.md` (2026-10-01), table and import sources: `table` in place of the reserved `bulk`, and `import`, each requiring `batchId` (the writer's rule restated); `analyst-agent` written at write time (ruling 9); the served fallback `unrecognised`, logged and never written (ruling 8); the reasons join `RISK_HISTORY_FIELDS`;
  - `phase-19-import-tolerance.md` (2026-10-01), risk-row and mitigation-control import;
  - `phase-19-exports-and-export-log.md` (2026-10-01), the risk-table view, with D-22's open item (now placed in Phase 20 by the pilot);
  - `phase-17-participant-read.md` (2026-10-01), override reasons;
  - `phase-17.1-acceptance-rounds-and-decisions.md` (2026-10-01), bulk edits, imports and the fingerprint: `ratingsFollowScale` and `DECISION_SCOPE_V2`;
  - `phase-17.1-review-and-peer-approval.md` (2026-11-17), bulk saves and imports in the review log: `table-saved`, `import-committed`, `REVIEW_EDIT_RISK_KINDS` and `REVIEW_SCOPE_V2`;
  - `phase-17.2-contest-points.md` (2026-11-17), override reasons in the participant field set, the history's review-log kind and its between groups: `FIELD_SETS[2]`, `FINGERPRINT_TO_FIELD_SET` `{1:1, 2:2}`, `CONTEST_FIELD_SET_VERSION` 2, `reviewEditKind`, and `HistoryWindowView.between` and `toRoundNumber` (ruling 7; re-check rulings 2 and 6).
- **R-08-37** (`docs/security/phase-08-residual-risks.md` :175, the row's checklist cell) gained: `<br>**Phase 18 (2026-11-19, plan 18-01):** If riskNumber gains a database unique index, move the create retry behind SAVEPOINT and ROLLBACK TO SAVEPOINT on the transaction (Phase 18, research Answer 4).`

**Affected Workstreams (each record).** csrm is the only reader of the new surface. The settings count stays 133, the non-SCIM served count goes from 161 to 171, `USER_BEARER_OPERATION_COUNT` stays 129, and both digests stay byte-identical. iam: no iam file or behaviour changes, with no `jsonLimit` pin and `middlewares.ts` and `iam-scim-boundary.unit.test.ts` untouched. demo: `apps/csrm/e2e/showcase/02-assessment.spec.ts` :125 breaks when 18-17 removes the Overview's cards, and stays frozen (ruling 19). lms's generated client (`apps/lms/src/lib/api/generated/schema.d.ts`) drifts until lms regenerates it.

## Affected Workstreams greps (2026-11-19, at `38560763`)

`38560763` is the base plus one planning-only commit: `git diff --name-only b33e46cb 38560763` names only `.planning/` files.

| Grep | iam | lms | demo |
| --- | --- | --- | --- |
| A (the shared files) | 36 files, exit 0 | 148 files, exit 0 | none, exit 1 |
| B (Phase 18's names) | none, exit 1 | none, exit 1 | none, exit 1 |

- **Grep A's pattern:** `csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|strapi-http-harness|contract-catalogue|lms-transport-identity|authorization-matrix|middlewares`.
- **Grep B's pattern:** `csrm-saved-view|CsrmSavedView|saved_views|risk_changes|risk_imports|risks/export|RatingOverrideReason|PHASE18_CONTRACT_DELTA|phase18-contract-before|phase-18-`.
- **Direct callers** of a Phase 18 path outside `apps/csrm` and `apps/backend/src/api/csrm-*`: none, exit 1.
- **The history vocabulary** (`RiskHistoryEvent|sourceKind|csrm-risk-history|risk-history-event|risks/\{riskId\}/history`), for the Phase 16 amendment, over iam, lms, demo and `apps/csrm/e2e/showcase`: none, exit 1 each.
- **Against planning time** (36, 128, none; none; none): only lms's grep A moved, from 128 to 148. All 20 added files are lms's own records from the upstream merges before the base:
  - 10 under lms phase 08 (`08-15`, `08-16`, `08-17` and `08-19` PLAN and SUMMARY, `08-20-PLAN`, `08-REVIEW`);
  - 8 under lms phase 09 (`09-04` and `09-05` PLAN and SUMMARY, `09-06-PLAN`, `09-CONTEXT`, `09-RESEARCH`, `09-SECURITY`);
  - 2 for lms quick task 261119-cxl (PLAN and SUMMARY).

  No file was removed. Grep B found nothing and no other workstream calls a Phase 18 path, so this is no stop, as the pilot ruled. Record 3 lists all 20 files.

## Verification

- **Precondition:** met. The base read passed, the three direction anchors (Round history, Export, Person picker) were present, and all seven amended records existed.
- **Task 1:**
  - The `<verify>`, extracted byte for byte by `$S/18-01-make-verify.js` into `$S/18-01-T1-verify.sh` (6,860 bytes), ran under bash from the root after `source "$S/node24.sh"`, on the committed tree at `5a7eced3`: **exit 0**, on the first run.
  - It read the base by form 5's first read (`b33e46cbeb01503035b4131b8be6169cb908099d`). Form 5's `segments` check found no merge since the base.
  - An unscored scratch copy without the clean-tree tail (`$S/18-01-T1-precheck.sh`) also exited 0 before the commit.
  - Every acceptance check passed (`$S/18-01-accept.sh`, exit 0):
    - the direction and the glossary gained lines only since the base;
    - the 35 default descriptions are unique;
    - each record and amendment held exactly one awaiting line before the pilot's commit;
    - the Phase 16 amendment restates the writer's rule (`nomination`, `table` and `import` require `batchId`).
- **Task 2:** a blocking-human `checkpoint:decision`, answered by the pilot as above. Its surface check (`$S/18-01-T2-surface.sh`: the base read, form 5's `segments` check, then `SURFACE=$(git diff --name-only "$BASE"..HEAD -- docs/references apps/backend/src/api apps/backend/src/bootstrap apps/backend/config apps/backend/types apps/csrm apps/lms packages docker) && test -z "$SURFACE"`):
  - **exit 0** at `5a7eced3`, before the checkpoint;
  - **exit 0** again at `bcd4564a`, after the pilot's commit.
- **Task 3:**
  - The `<verify>` (form 11's two checks, opened by form 1 and closed by form 4) was extracted byte for byte by `$S/18-01-make-verify-t3.js` into `$S/18-01-T3-verify.sh` (2,175 bytes plus a final newline). Its content is byte-identical to the pilot's own `$S/18-01-T3-pilot-check.sh`, which has no final newline.
  - It ran under bash from the root after `source "$S/node24.sh"` (Node v24.22.2, pnpm 11.24.0), at `bcd4564a`, on a clean tree: **exit 0**.
  - It read all ten pilot-written approval lines, and found no awaiting line in any of the ten sections.
  - Task 3 changed nothing and made no commit.
- **Plan-level:** the base line above equals the line in `18-PLAN-CHECK.md`. The plan's `B1`/`B2` check exited 0 on this file before its commit.
- **No file under `apps/`, `docs/references`, `packages/` or `docker/` changed** (the surface check above).
- **Suites:** none. The plan runs no tests, Strapi or Playwright, and measures no route. The baselines stay at the base's (web 8,500; Strapi 6,641 with 6,582 passed, 0 failed, 59 skipped; Playwright 355 with 315 passed, 0 failed, 0 flaky, 40 skipped; requests 297,943).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Factual] "Ten routes", not the plan's "eleven routes" or "eleven operations"**
- **Found during:** Task 1 (record 3, positions (2) and (3))
- **Issue:** The plan's text says eleven. Six routes in `routes/risk-table.ts` and four in `routes/csrm-saved-view.ts` make ten, which matches the served count's 161 to 171 and the matrix count's 55 to 65.
- **Fix:** The records say ten. The pilot ruled that the approved record wins wherever a plan's text says eleven (decision 2).
- **Committed in:** `5a7eced3`

**2. [Rule 1 - Consistency] R-08-37's scope**
- **Found during:** Task 1
- **Issue:** The residual cross-transaction race on risk numbers needs one home.
- **Fix:** Record 3 accepts the residual race in the record itself. R-08-37 gains only the one checklist line, as research Answer 4 says.
- **Committed in:** `5a7eced3`

**Process note.** The first run of the amendment-append script (`$S/18-01-append.js`) failed on a missing argument before it wrote anything, and it was rerun correctly. This was not a verify attempt.

**Line drift:** none that changed a placement. Text was located by heading and code by identifier. The cited anchors held at the base, and the 17.2 amendment follows that record's 2026-11-18 amendment, as the plan says.

---

**Total deviations:** 2 auto-fixed (2 Rule 1). **Impact on plan:** both keep the records true to the code and the counts. There is no scope change.

## Executor decisions (now ruled)

The pilot ruled on all fourteen on 2026-11-19 (18-PLAN-CHECK, "The pilot's G-6 ruling at 18-01 Task 2"):
1. **`table` replaces the reserved `bulk`.** `bulk` is never written, so no reserved source is left. *Confirmed.*
2. **The routes number ten, not eleven.** *Ruled:* ten. lms's non-SCIM served count goes from 161 to 171, and the human-analyst-only count from 55 to 65. Where a plan's text says eleven, the approved record wins.
3. **`IMPORT_PREVIEW_CHANGED` keeps Phase 19's executed 409** (`administration-workflow.ts`), against 18-08's text at :110 (400). *Ruled:* 409. The approved record binds 18-08, because a shared-backend refusal never changes status under an existing caller.
4. **D-22's open item** (the override reasons in the released export and its report). *Ruled:* placed in Phase 20, in the released-assessment export's `Risks` sheet and the A4 report. The pilot carries it to Phase 20's fresh plan check. Meanwhile Phase 18 shows the reasons beside their ratings to analysts and participants, and in the released record's read (18-06).
5. **The default descriptions** set no monetary thresholds. Likelihood carries indicative frequencies, Privacy at Major says "notifiable data breach", and the texts use the typographic apostrophe. All 35 are unique. *Confirmed.*
6. **The bands are published as Critical 20 to 25.** No product of two scores from 1 to 5 falls in 17 to 19, so the code's "above 16" gives the same result. *Confirmed.*
7. **The agent's edits made before this amendment keep the source `analyst`.** Stored rows are never rewritten. *Confirmed.*
8. **Two version-1 fingerprint limits are stated, not engineered around.** A reason-only change does not void an act recorded at version 1. After a version-1 review, a reason-only change is not marked "changed since review", but it still withdraws the review. *Confirmed.*
9. **`import.committed` for these tables:** `collection` holds the import kind, and the line adds the assessment as `subject`. *Confirmed.*
10. **Saved views:** a leaver's shared views wait for Phase 22's joiner-mover-leaver review, and deleting a view hard-deletes configuration. *Confirmed.*
11. **`riskTableMode` and the analyst read additions** sit under record 3's "The Bulk Change Operation". *Confirmed.*
12. **Records 1 and 2 cite the greps by reference to record 3,** and still name every file and workstream. *Confirmed.*
13. **R-08-37:** the plan's sentence verbatim, behind a bold lead-in. *Confirmed.*
14. **lms's grep A at 148** is not a stop. *Confirmed:* "lms's grep A at 148 is not a stop."

**New executor decisions in the continuation, pending the pilot's confirmation:**
1. The metrics' duration (37 min) runs from the first executor's precondition check (02:59Z) to this SUMMARY, and includes the pilot's six minutes at Task 2.

## Known Stubs

None. This plan writes records only.

## Threat Flags

None. The records are the governance record of the threat surface (T-18-01, T-18-02, T-18-61), and nothing outside the plan's `<threat_model>` was added.

## Commits

| Commit | Subject |
| --- | --- |
| `bbc81b1d` | docs(18-01): record the risk table extensions and glossary terms |
| `5a7eced3` | docs(18-01): record the Phase 18 contract-gap records and their amendments |
| `bcd4564a` | docs(18-01): the pilot approves the three Phase 18 records and the seven amendments (G-6), the pilot's commit |

This plan changes docs only, so it has no RED or GREEN commits.

## Next

18-02, the pure modules (the scale reading and the rating write rules, per-cell compare-and-set and the bulk core), with no schema, contract or route change. 18-04 onward may now run: form 11's two checks pass.

## Self-Check: PASSED

- FOUND: the three records, `docs/design/csrm-design-direction.md`, `CONTEXT.md`, the seven amended records and `docs/security/phase-08-residual-risks.md`.
- FOUND: commits `bbc81b1d`, `5a7eced3` and `bcd4564a`.
