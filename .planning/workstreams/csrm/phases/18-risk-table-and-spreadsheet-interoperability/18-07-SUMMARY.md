---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 07
subsystem: backend (the bulk risk change core, its operation and grants, the history and review-log vocabularies) and web (the history parse, the review panel's and the analyst history's withdrawal lines)
tags: [bulk-save, risk-table, compare-and-set, all-or-nothing, review-log, risk-history, contract, matrix]
status: complete
requires: ["18-02", "18-04", "18-06"]
provides:
  - saveRiskChanges (apps/backend/src/csrm/risk-table/risk-changes.ts), RiskChangesError, RiskChangesResult, RiskChangesSource
  - POST /api/v1/risk_assessments/{assessmentId}/risk_changes (routes/risk-table.ts, controllers/risk-table.ts), CSRM_RISK_TABLE_OPERATIONS.saveRiskChanges
  - function.risk_table.changes_api and .api.01, granted to role.security_analyst only, human-only (56), design note 18
  - RiskChangesRequest, RiskChangesResult, RiskChangesResponse in PHASE18_CONTRACT_DELTA, with the eight design-note pins moved through the 18 strip
  - the history sources table, import (each with its batch id) and analyst-agent, and the read's closed unrecognised fallback
  - REVIEW_EDIT_RISK_KINDS table-saved and import-committed; the analyst history's reviewEditKind
  - the review panel's and the analyst history's table-saved and import-committed lines (18-UI-SPEC pilot amendments 4 and 13)
affects: ["18-08", "18-09", "18-10", "18-11", "18-13", "18-15", "18-19"]
tech-stack:
  added: []
  patterns:
    - "A bulk act is one withMutableAssessmentMutation: every refusal decided before any write, then the inner functions applied sequentially with one source and one batch id"
    - "Pre-validation collects every cell by the inner functions' own rules; the inner functions still apply each rule at write time"
    - "A history source is fixed when written from the resolved caller (isHumanSecurityAnalyst), never inferred later"
    - "A read serves only closed values; an off-contract stored value is served as unrecognised and logged by count and record only"
key-files:
  created:
    - apps/backend/src/csrm/risk-table/risk-changes.ts
    - apps/backend/src/api/csrm-assessment/routes/risk-table.ts
    - apps/backend/src/api/csrm-assessment/controllers/risk-table.ts
    - apps/backend/tests/risk-changes.integration.test.ts
  modified:
    - apps/backend/src/csrm/risk-history-changes.ts
    - apps/backend/src/api/csrm-risk-history-event/services/risk-history.ts
    - apps/backend/src/api/csrm-risk/services/risk-workflow.ts
    - apps/backend/src/api/csrm-control-implementation/services/control-implementation-workflow.ts
    - apps/backend/src/api/csrm-control-implementation/controllers/csrm-control-implementation.ts
    - apps/backend/src/csrm/acceptance/review-currency.ts
    - apps/backend/src/api/csrm-assessment/operations.ts
    - apps/backend/src/api/csrm-assessment/services/assessment-history.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/authorization-matrix.integration.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
    - apps/backend/tests/risk-history-changes.unit.test.ts
    - apps/backend/tests/review-currency.unit.test.ts
    - apps/backend/tests/assessment-history.unit.test.ts
    - apps/backend/tests/assessment-history.integration.test.ts
    - apps/backend/tests/assessment-workflow.integration.test.ts
    - apps/csrm/src/features/risk-curation/risk-curation-domain.ts
    - apps/csrm/src/features/risk-curation/risk-curation-schema.ts
    - apps/csrm/src/features/review/review-schema.ts
    - apps/csrm/src/features/review/review-domain.ts
    - apps/csrm/src/features/review/review-panel.tsx
    - apps/csrm/src/features/assessment-history/history-schema.ts
    - apps/csrm/src/features/assessment-history/history-domain.ts
decisions:
  - "18-07: the save's response risks are each named or created risk's own analyst fields, withdrawal and control summary; its AI provenance and acceptance facts stay with the analyst assessment read"
  - "18-07: a control entry's fields exclude control, which its controlId names"
  - "18-07: the operation refuses automation in its own sentence, CSRM risk table changes require a human Security Analyst."
  - "18-07: the bulk save takes the request lock first when a row names a risk owner or an executive approver, the single write's lock order"
  - "18-07: reviewEditKind is null on every other review-logged event, as riskId and riskNumber are"
metrics:
  duration: 53min (2026-11-21T00:12:00Z to 01:05Z wall-clock, to this SUMMARY)
  completed: 2026-11-21
actuals:
  tokens: 52300
  tasks: 3
  commits: 5
---

# Phase 18 Plan 07: One all-or-nothing risk table save, its grants, and truthful history and review-log reads Summary

Every unsaved change of the risk table now reaches Strapi in one call, `POST /api/v1/risk_assessments/{assessmentId}/risk_changes`. It applies every update, new risk and planned control in one transaction under the assessment's lock and one guard, all or nothing. Every refusal is decided before any write: a foreign or absent risk (404), a withdrawn one (`RISK_WITHDRAWN`), creates past 1,000 risks (`ASSESSMENT_RISK_LIMIT`), every stale cell with who changed it and when (`RISK_CHANGES_CONFLICT`), and every invalid cell with its reason (`RISK_CHANGES_INVALID`). The save is one act in each risk's history: source `table` and one `batchId` on every row. When it changes something it withdraws a standing review under the kind `table-saved`, naming its first changed risk. A save that changes nothing writes nothing.

Only a human Security Analyst may call it: `function.risk_table.changes_api`, human-only (the count is now 56), with a matrix row for all seven callers. The history read now serves only closed values: an off-contract stored row reads as `unrecognised` and is logged by count, and the web parses each row on its own. The Security Analyst Agent's risk and control edits are recorded as `analyst-agent` when written. The review panel and the analyst history word a table save and an import commit in 18-UI-SPEC pilot amendments 4 and 13.

Plan: `.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-07-PLAN.md`. Started 2026-11-21T00:12:00Z. The base: `b33e46cbeb01503035b4131b8be6169cb908099d`, read from 18-01-SUMMARY (form 5).

## Commits (branch `csrm`)

| Commit | Task | Gate | Subject |
| --- | --- | --- | --- |
| `aacb861b` | Task 1 | RED | test(18-07): pin one bulk risk save as one recorded act |
| `d29405d0` | Task 1 (tracer) | GREEN | feat(18-07): save every risk table change in one all-or-nothing call |
| `15f15a3a` | Task 2 | RED (passed on Task 1's core; see deviation 2) | test(18-07): pin every refusal of the bulk save |
| `1f870fd1` | Task 3 | RED | test(18-07): pin control entries, no-op saves, voids and the history and review-log vocabularies |
| `f080ce99` | Task 3 | GREEN | feat(18-07): add and update planned controls in the same save, and read every history row and review withdrawal truthfully |

Task 2's `fix(18-07): refuse every invalid, stale, locked or foreign bulk save before writing` was not made: no code was left to write (deviation 2).

## What was built

- **Task 1 (tracer).** `saveRiskChanges(strapi, { assessmentDocumentId, actor, body, source, generateRiskNumber? })` in the plan's seven steps:
  1. `parseRiskChangesBody` (18-02) with `RISK_WRITABLE_FIELDS` and the control fields without `control`;
  2. one `withMutableAssessmentMutation` with `transition: (result) => result.changed ? "accepted-edit" : "none"` and an `editDescriptor` that loads the first changed risk with `table-saved` (or `import-committed` for 18-09's source);
  3. every named risk read once on the transaction (404 `CSRM Risk was not found.` for the whole batch, `assertRiskActive` for `RISK_WITHDRAWN`);
  4. the 1,000-risk room;
  5. `compareCellBases` on every update's and existing control's bases, conflicts enriched by `latestFieldChangeAuthors`;
  6. every cell, by the inner functions' own rules: each field's shape (`DATE_INVALID`, `VALUE_NOT_ALLOWED`, `VALUE_REQUIRED`), the scales and override (`validateWritableRiskFields`), `DECISION_FIELD_NOT_WRITABLE`, `RECORD_NOT_FOUND`, owner, treatment and control owner eligibility (`OWNER_NOT_ELIGIBLE`, `OWNER_IS_ASSIGNED_ANALYST`), the executive approver (`EXECUTIVE_APPROVER_NOT_ELIGIBLE`, `EXECUTIVE_APPROVER_NOT_NEEDED`), an unknown control and a second entry for the same control and row (`CONTROL_ALREADY_ON_RISK`);
  7. the updates, then the creates, then the control entries, each through `updateRiskWithinMutation`, `createRiskWithinMutation` (with the seam), `createControlImplementationWithinMutation` (status `Planned` unless set) or `updateControlImplementationWithinMutation`, sequentially, with `{ kind: "table", batchId }`.

  Also in Task 1:
  - `routes/risk-table.ts` (one route, `strategies: ["idambox-keycloak"]`, the CSRM policy chain) and `controllers/risk-table.ts` (the analyst scope, the actor from `ctx.state.idamboxUser`, closed details with `cells` or `conflicts`).
  - The `table` and `import` sources, and the writer requiring a UUID `batchId` on `nomination`, `table` and `import` and refusing one elsewhere.
  - `table-saved` and `import-committed` in `REVIEW_EDIT_RISK_KINDS`, the specification's `AssessmentReviewState` edit kinds and the web's `reviewEditSchema`.
  - The web's `RISK_HISTORY_SOURCES`.
  - The specification's path and three schemas.
  - The Function, its FunctionApi, the grant and design note 18 in both catalogue copies (`cmp` identical).
  - The human-only literal and its sentence.
  - The regenerated served inventory and lms's served pin.
- **Task 2.** The refusals the core already decides, pinned on a mounted Strapi:
  - every non-human caller refused before the body is read;
  - the guard's five reasons;
  - 404 and `RISK_WITHDRAWN`;
  - the three bounds;
  - koa-body's default both ways;
  - a stale cell and a merge;
  - seven invalid cells at once;
  - research Answer 4's three risk-number cases.

  The matrix row states all seven callers, `noToken` included.
- **Task 3.**
  - **The agent's source.** `HistorySource` `{ kind: "analyst-agent" }` and `analystEditSource(humanAnalyst)`. The risk create and update take the risk controller's existing `humanAnalyst` fact. The control implementation controller now computes the fact with `isHumanSecurityAnalyst` for its create, update and delete, and the three services choose the source the same way.
  - **The read's closed values.** `readRiskHistory` serves `kind` and `sourceKind` only from the closed lists, `unrecognised` (`RISK_HISTORY_UNRECOGNISED`, never written) otherwise. It logs `CSRM risk history: {n} event(s) with an off-contract kind or source served as unrecognised (risk {riskDocumentId}).` once per read.
  - **The web parse.** The web lists gain `analyst-agent` and `unrecognised` (`RISK_HISTORY_KINDS` gains `unrecognised`), and the history schema reads an off-list value as `unrecognised` per row (`.catch`), so no row fails the page or is hidden. An `unrecognised` kind presents through the existing `Change recorded` default.
  - **The review panel.** `bulkWithdrawnLine` in `review-domain.ts` gives the panel a `withdrawn-act` line in pilot amendment 4's words, named and nameless.
  - **The analyst history.** `assessment-history.ts` serves `reviewEditKind` on a withdrawn review-logged event whose descriptor names a risk (null otherwise). `history-schema.ts` parses it, and `reviewSentence` words `table-saved` and `import-committed` in pilot amendment 13's words; every other kind keeps 17.2's line.
  - **The specification.** The `RiskHistoryEvent` enums and `HistoryEventView.reviewEditKind`.
  - **Control entries and voids.** Control entries and the no-op save needed no further code. The voids needed none either: a bulk save goes through the inner functions, so 17.1's fingerprints void exactly the changed risk's decisions at resubmission.

## Each writer and the source it now writes

| Writer | Source |
| --- | --- |
| `createAssessmentRisk` (POST `…/risks`) | `analyst` for a human Security Analyst, `analyst-agent` otherwise (`isHumanSecurityAnalyst`, the risk controller) |
| `updateRisk` (PATCH `/risks/{riskId}`) | the same |
| `createRiskControlImplementation`, `updateControlImplementation`, `deleteControlImplementation` | the same, the control implementation controller computing the fact |
| `saveRiskChanges` (this plan) | `table` with the save's `batchId` (18-09's import commit will pass `import`) |
| Risk curation (withdraw, reinstate) | `analyst` (human-only) |
| AI proposal decisions | `ai-run` (human-only), unchanged |
| Owner nomination, response decisions, release and close | `nomination`, `response`, `decision`, unchanged |

## Verifies

How they were run:
- each `<automated>` was extracted byte for byte by `$S/18-07-make-verifies-e5.js` into `$S/18-07-T<k>-verify.plan.sh`, copied to `-verify.sh`, checked with `bash -n`, and run detached through setsid from the root after `source "$S/node24.sh"`;
- each ran on the committed tree;
- the listener probe was empty before every Strapi, served-operations and Playwright run.

| Run | Log | Window (UTC, 2026-11-21) | Exit | What it showed |
| --- | --- | --- | --- | --- |
| `served-operations:write` | `18-07-T1-served.log` | 00:29 | **0** | 15 tests, 14 passed, 1 skipped (the check skips while it writes), 18.5 s; the inventory gains the one route |
| Task 1 | `18-07-T1.log` | 00:33:48 to about 00:35:30 | **0** | two-segment base checks; `api:check` clean; `cmp` identical; the route's strategy, no core router; no `Promise.all` or `appliesEdit`, one wrapper call; the review kinds; vitest 301 passed (16 files); typecheck; style 0; Strapi **329 passed, 0 failed, 0 skipped (95.9 s)**, 8 files; the count 56 and its sentence; the delta's keys; the five length pins and the three others; 129 and both digests; earlier deltas and fixtures unchanged; form 8's served +1 and settings +0; tree clean |
| Task 1 tracer gate | `18-07-T1-tracer-gate.log` | 00:35:55 to about 00:37:40 | **0** | the same, vitest 301, Strapi 329 (95.3 s) |
| Task 2 | `18-07-T2.log` | 00:40:22 to about 00:41:35 | **0** | two-segment base check; Strapi **254 passed, 0 failed (63.5 s)**, 3 files; `config/middlewares.ts` and iam's test unchanged since the base; the 1,048,577 case present; tree clean |
| Task 3 | `18-07-T3.log` | 00:59:48 to about 01:02:05 | **0** | two-segment base checks; `api:check`; the `RiskHistoryEvent` enums; vitest 357 passed (18 files); typecheck; style; Strapi **388 passed, 0 failed, 0 skipped (122.3 s)**, form 6's 11 files; 129 and both digests; earlier deltas unchanged; form 8's served +1 and settings +0; tree clean |

**Ruling E-5's substitution.**
- All three verifies carry form 5's tolerant `segments` text. Tasks 1 and 3 read the base twice (before the checks, and again before form 8's scope check), so the text appears twice in each.
- Every occurrence was substituted with the two-segment check: an exact node string replace (`split`/`join`) of `$S/merge3/old-segments.txt` (306 bytes) by `$S/merge3/new-segments.txt` (1,219 bytes), after a check that the new text is ruling E-5's quoted line.
- Task 1: plan sha256 `ff9fa9489aa01b3f…`, copy `b506c5cb15d2c237…`, 2 substitutions. Task 2: plan `741912878b258622…`, copy `310a50ab15e16e7d…`, 1. Task 3: plan `d3516288e957148c…`, copy `c40704b01f5009b1…`, 2.
- The diffs of each copy against its plan text, split on ` && ` (`$S/18-07-T1-ruling-E5.diff`, `-T2-`, `-T3-`), show only that change. Tasks 1 and 3 have two hunks and Task 2 one, and every hunk's changed lines are the same lines.
- Task 1's diff, verbatim:

```diff
--- 18-07-T1-verify.plan.sh.split	2026-11-21 11:33:37
+++ 18-07-T1-verify.sh.split	2026-11-21 11:33:37
@@ -7,8 +7,19 @@
 git merge-base --is-ancestor 48fd2a42aee28f495b83cc0bcb71da6086beff27 "$BASE"
 git cat-file -e "$BASE:.planning/workstreams/csrm/phases/17.2-contest-points-and-rework-rounds/17.2-15-SUMMARY.md"
 git merge-base --is-ancestor "$BASE" HEAD
-MR="$(git rev-list --merges "$BASE"..HEAD)"
-( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P"
+PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
+test -n "$PAUSE"
+git cat-file -e "$PAUSE^{commit}"
+RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
+test -n "$RESUME"
+git cat-file -e "$RESUME^{commit}"
+git merge-base --is-ancestor "$BASE" "$PAUSE"
+test -z "$(git rev-list --merges "$BASE".."$PAUSE")"
+test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")"
+test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')"
+git merge-base --is-ancestor "$RESUME" HEAD
+MR="$(git rev-list --merges "$RESUME"..HEAD)"
+( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P"
 git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done )
 pnpm --dir apps/csrm api:check
 { git update-index --refresh -- apps/csrm/src/lib/api/generated/schema.d.ts >/dev/null || true; }
@@ -50,8 +61,19 @@
 git merge-base --is-ancestor 48fd2a42aee28f495b83cc0bcb71da6086beff27 "$BASE"
 git cat-file -e "$BASE:.planning/workstreams/csrm/phases/17.2-contest-points-and-rework-rounds/17.2-15-SUMMARY.md"
 git merge-base --is-ancestor "$BASE" HEAD
-MR="$(git rev-list --merges "$BASE"..HEAD)"
-( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P"
+PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
+test -n "$PAUSE"
+git cat-file -e "$PAUSE^{commit}"
+RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
+test -n "$RESUME"
+git cat-file -e "$RESUME^{commit}"
+git merge-base --is-ancestor "$BASE" "$PAUSE"
+test -z "$(git rev-list --merges "$BASE".."$PAUSE")"
+test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")"
+test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')"
+git merge-base --is-ancestor "$RESUME" HEAD
+MR="$(git rev-list --merges "$RESUME"..HEAD)"
+( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P"
 git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done )
 test -f apps/backend/tests/lms-transport-identity.unit.test.ts
 D="$(git diff "$BASE"..HEAD -- apps/backend/tests/lms-transport-identity.unit.test.ts)"
```

Task 2's header lines read `--- 18-07-T2-verify.plan.sh.split	2026-11-21 11:33:37` and `+++ 18-07-T2-verify.sh.split	2026-11-21 11:33:37`, with one hunk. Task 3's read `--- 18-07-T3-verify.plan.sh.split	2026-11-21 11:33:37` and `+++ 18-07-T3-verify.sh.split	2026-11-21 11:33:37`, with two.

## Suite runs

| Run | Log | Passed | Failed | Skipped | Duration | Note |
| --- | --- | --- | --- | --- | --- | --- |
| T1 RED (5 files) | `18-07-T1-red.log` | – | – | – | 4 s | tsc refused the missing `risk-changes` module |
| T1 RED without the integration file | `18-07-T1-red2.log` | 60 | 5 | 0 | 17.4 s | the sources, the writer, the review kinds, the delta's presence (twice) |
| T1 GREEN pre-commit (9 files) | `18-07-T1-green-pre.log` | 374 | 1 | 0 | 134.1 s | the test read the treatment owner from a list that does not populate it; corrected |
| T1 GREEN pre-commit 2 | `18-07-T1-green-pre2.log` | 4 | 0 | 0 | – | risk-changes.integration |
| `served-operations:write` | `18-07-T1-served.log` | 14 | 0 | 1 | 18.5 s | the skip is the check while writing |
| Task 1 verify (vitest, 16 files) | `18-07-T1.log` | 301 | 0 | 0 | – | |
| Task 1 verify (Strapi, 8 files) | `18-07-T1.log` | 329 | 0 | 0 | 95.9 s | |
| Task 1 tracer gate (vitest; Strapi) | `18-07-T1-tracer-gate.log` | 301; 329 | 0 | 0 | 95.3 s | |
| T2 RED (3 files) | `18-07-T2-red.log` | 254 | 0 | 0 | 66.8 s | every case passes on Task 1's core (deviation 2) |
| T2 mutation (cell and conflict refusals disabled) | `18-07-T2-mutation.log` | 10 | 2 | 0 | 19.6 s | the two cases that read them fail; source restored |
| Task 2 verify (Strapi, 3 files) | `18-07-T2.log` | 254 | 0 | 0 | 63.5 s | |
| T3 RED (web, 3 dirs) | `18-07-T3-red-web.log` | 347 | 10 | 0 | 3.4 s | |
| T3 RED (Strapi, 4 files) | `18-07-T3-red.log` | – | – | – | – | tsc refused the missing `reviewEditKind` |
| E-1 measurement, runs 1 and 2 | `18-07-E1-T3-measure.run1.log`, `.run2.log` | – | – | – | – | Next's build type check refused the committed RED web tests (deviation 4) |
| E-1 measurement, run 3 | `18-07-E1-T3-measure.log` | 15 | 0 | 0 | 1.5 min | `performance.spec.ts`, desktop |
| T3 GREEN pre-commit 1 | `18-07-T3-green-pre.run1.log` | – | – | – | 7 s | tsc: a test's direct control update call lacked `humanAnalyst` |
| T3 GREEN pre-commit 2 (13 files) | `18-07-T3-green-pre.run2.log` | 476 | 3 | 0 | 183.5 s | three test-side corrections (deviation 3) |
| T3 GREEN pre-commit 3 (3 files) | `18-07-T3-green-pre.log` | 34 | 0 | 0 | 39.2 s | |
| Task 3 verify (vitest, 18 files) | `18-07-T3.log` | 357 | 0 | 0 | – | |
| Task 3 verify (Strapi, 11 files) | `18-07-T3.log` | 388 | 0 | 0 | 122.3 s | |
| Web, full | `18-07-web-full.log` | 8,685 | 0 | 0 | 35.7 s | 294 files |

Form 6's targeted runs replace the old full Strapi suite (ruling 5). The pre-commit runs added the suites these changes reach:
- `review-withdrawal.integration` and `risk-curation.integration`: the history writer and read, and the review log;
- `assessment-workflow.integration`: the risk and control implementation routes.

Each passed in its last run.

## Route bytes

**E-1, measured on the working tree before Task 3's GREEN** (`performance.spec.ts`, desktop, run 3, with the five RED web test files parked; deviation 4). Every route was fresh since `T0`:

| Route | Limit | Bytes | Left |
| --- | --- | --- | --- |
| `/app/requests/{documentId}` (Requestor) | 300,000 | 282,548 | 17,452 |
| `/app/risks` (Security Analyst) | 300,000 | 294,882 | 5,118 |
| The Risks route `/app/review/assessments/{documentId}/risks` | 300,000 | 277,787 | 22,213 |
| The editor `/app/review/assessments/{documentId}` | 455,000 | 402,102 | 52,898 |
| `/app/assessments/{documentId}/history` (Requestor) | 300,000 | 240,895 | 59,105 |

This tree already held Task 1's GREEN (the two web modules it changed), so it is Task 1's measurement too (deviation 1). Task 3's GREEN changed the review panel and the history and history-schema modules; every new runtime parse is in modules these routes already load, and the plan runs no Playwright, so form 14 is next measured at 18-15's full run.

## The contract

- **Delta** (`PHASE18_CONTRACT_DELTA`):
  - the path `/v1/risk_assessments/{assessmentId}/risk_changes`;
  - the schemas `RiskChangesRequest`, `RiskChangesResult` and `RiskChangesResponse`;
  - `functionIds` `function.risk_table.changes_api` and `functionApiIds` `function.risk_table.changes_api.api.01`;
  - the grant `{ "role.security_analyst": ["function.risk_table.changes_api"] }`.

  The presence check asserts note 18 at index 18: it starts `Phase 18 `, is the only Phase 18 note and the last, and names every delta Function. The bearer loop covers the new operation, and `phase18Operations` keeps it out of `servedHuman`.
- **The eight earlier-phase pins**, moved in the GREEN commit that adds note 18, each through the 18 strip with its value unchanged:
  - the five Phase 17 length pins (`PHASE17_DESIGN_NOTE_LENGTH`, `_ROUNDS_`, `_RESPONSES_`, `_DECISIONS_`, `_RESIDUAL_`), each now `withoutPhase17_1Catalogue(withoutPhase17_2Catalogue(withoutPhase18Catalogue(catalogue))).designNotes.length, 16`;
  - `PHASE17_1_CATALOGUE_REMOVAL_NOTES`;
  - `PHASE17_2_NOTE_17_IS_LAST`;
  - `PHASE17_2_CATALOGUE_REMOVAL_NOTES`.

  The `strippedCatalogue` of the 17.2 test is unchanged. No other earlier-phase assertion broke.
- **`USER_BEARER_OPERATION_COUNT` 129 and both digests** (`e8435422…`, `e3545476…`) are byte-identical. The 19.1, 17, 17.1 and 17.2 deltas, fixtures and strips are unchanged since the base (the verifies of Tasks 1 and 3).
- **lms's transport counts:** settings **133** (unchanged), non-SCIM served **162** (161 + 1). Form 8's check passes in Tasks 1 and 3. **For the pilot to carry to lms: 133 and 162.**
- **The human-analyst-only count:** `56 + insightOperations.size`, with "18-07 to 56 (saving risk table changes)" in its comment.
- **Before-image decision for every key this plan modifies.** `phase18-contract-before.json` is unchanged:

| Key | Decision |
| --- | --- |
| `RiskHistoryEvent` (its `sourceKind` and `kind` enums) | None: `phase17-contract-before.json` restores it whole |
| `AssessmentReviewState` (its withdrawal edit kind enum) | None: a `PHASE17_1_CONTRACT_DELTA` schema, stripped whole |
| `HistoryEventView` (`reviewEditKind`, its description) | None: a `PHASE17_2_CONTRACT_DELTA` schema, stripped whole |
| The new path and three schemas | Delta keys (above) |

- **Generated Strapi types:** no content type changed and no regeneration appeared.
- **`apps/backend/config/middlewares.ts`** and iam's `iam-scim-boundary.unit.test.ts` are unchanged since the base (Task 2's verify). Koa-body's default is the control, proven both ways on this route.

## Decisions (executor decisions, pending the pilot's confirmation)

1. **The response's `risks`.** Each risk the save named or created, after it, in the order applied. Each carries its own analyst fields (`documentId`, `riskNumber`, the writable fields but the executive approver, which the analyst projection carries with the acceptance facts), its withdrawal and its control summary.
   - **Why:** the full `AnalystRiskDetail` needs the assessment's acceptance facts, and a save need not rebuild them.
   - The AI provenance and acceptance facts stay with the analyst assessment read. The schema is inline in `RiskChangesResult`, copied from `AnalystRiskDetail`'s properties by the edit script, so the delta holds exactly the plan's three schemas.
2. **A control entry's `fields` exclude `control`**, which `controlId` names, so the two can never disagree.
3. **The 401 and 413 responses** in the path use `AssessmentWorkflowErrorResponse`, the envelope Strapi answers both in.
4. **The automation refusal's sentence** `CSRM risk table changes require a human Security Analyst.` is in the form of the other human-only operations. It is an API refusal to automation, not web copy, and without it the operation would fall to the questionnaire-governance sentence.
5. **The matrix row.**
   - Its probe is a valid save that changes nothing. The analyst's success is cited (`provenBy`, the second-analyst test, which also sends as the analyst), not issued, so the shared curation fixture keeps its review facts.
   - The plan's empty-body variant is a body of `[]`: refused 403 to every other caller and answered 400 for the analyst. That proves the grant is decided before the body is read, which an empty body cannot (it parses as an empty change set).
6. **The request lock.** The save takes Phase 13's request lock first when any row names a risk owner or an executive approver, in the single write's lock order (T-17-11).
7. **Every cell is collected by the inner functions' own rules before any write.** The inner functions still apply every rule at write time, so a rule the collection missed still refuses the whole act through the rollback.
8. **The cell mapping for people and records.**
   - A registered source service user named as an owner is `OWNER_NOT_ELIGIBLE`.
   - An unknown person or record is `RECORD_NOT_FOUND`.
   - A relation value that is not an id is `VALUE_NOT_ALLOWED`.
9. **A conflict on a control entry's base** names its risk and the implementation's field (`RiskCellConflict` has no control id).
10. **An update entry with empty `fields`** applies nothing, and its risk is still read, scoped and returned.
11. **The guard states in Task 2 are fixtures.** Round documents, the release facts and a named owner or approver, as `risk-table-schema.integration` builds them. "Submit final assessment" is not run there. Task 3's void case submits, recalls and resubmits through the routes.
12. **`reviewEditKind` is null on every other review-logged event.** The projector serves its closed keys that way, as it serves `riskId` and `riskNumber`, so the specification and the web parser take `null`.
13. **Ruling 9's "Security Analyst Agent" in the integration case** is the identity the analyst risk and control routes admit without the human role: the matrix's `serviceAgent` on their `analystAndAgent` rows. The person holding the agent role is refused the bulk save (403) in Task 2's caller case.
14. **E-5 on a twice-read base.** Both `segments` checks in Tasks 1 and 3 took the substitution, each after its own form 5 base read.

## Deviations from Plan

1. **[Rule 3] E-1's measurement was not taken before Task 1's GREEN.** That GREEN touched `review-schema.ts` (two enum values) and `risk-curation-domain.ts` (two source values). The measurement before Task 3's GREEN ran on a tree that already held Task 1's change, and every route was within its limit, `/app/risks` at 294,882 (5,118 left).
2. **Task 2's RED had no failing case, so no fix commit was made.** The plan's Task 1 "Core" already holds steps 1 to 7, the ordered refusals included, so Task 1's GREEN built them.
   - Following the fail-fast rule, a mutation run disabled the cell and conflict refusals, and the two cases that read them failed (`18-07-T2-mutation.log`). The source was restored byte for byte.
   - Task 2's verify then passed on the committed tree.
3. **Test corrections inside the GREEN commits**, each recorded in its commit body:
   - Task 1: read the treatment owner from the stored risk.
   - Task 3: absent history keys are served null. The agent case uses the service agent identity. `assessment-workflow.integration`'s direct `updateControlImplementation` call passes `humanAnalyst` (a file outside `files_modified`). `review-domain.test.ts` takes an optional step.
4. **E-1's measurement, runs 1 and 2, exited 1 before measuring.** Next's build type check refused the committed RED web tests (`reviewEditKind` did not yet exist). For run 3, the five RED web test files were copied to `$S/18-07-T3-park/`, their pre-RED versions were put in the tree, and the measurement ran. The RED versions were then copied back, and the tree matched HEAD. Test files reach no bundle, so the bytes are the source's.
5. **The approved record wins over the plan's text** (as E-4 accepted for 18-02): a duplicate `riskId` is 400 `RISK_CHANGES_INVALID` naming the cell, not `RISK_CHANGES_TOO_LARGE`.
6. **`risk-curation-domain.test.ts` changed in Task 1.** Its pin that `import` is refused had to change with the `import` source, so it was edited in Task 1, not Task 3.

## Known Stubs

None. The `Source:` lines for `table`, `import`, `analyst-agent` and `unrecognised` are 18-15's (18-UI-SPEC pilot amendments 1 to 3), as the plan states; this plan adds no label.

## Threat Flags

None beyond the plan's register:
- **T-18-17:** the human-only Function and literal, the seven callers' row and the analyst scope.
- **T-18-18:** every named risk resolved to the path's assessment inside the transaction; 404 deep-equal.
- **T-18-19:** per-cell bases under the lock; every conflict; nothing applies.
- **T-18-20:** the parser's bounds, the 1,000-risk cap and koa-body's default, proven both ways.
- **T-18-21:** one batch id on every row, required by the writer.
- **T-18-22:** one guard call, five reasons proven.
- **T-18-64:** `table-saved` naming the first changed risk; a no-op withdraws nothing.
- **T-18-65:** `analyst-agent` fixed at write time.
- **T-18-66:** `unrecognised` with a count-only log, and the web's per-row parse.

The control implementation controller's new `isHumanSecurityAnalyst` reads only the resolved IdamBox User, as the risk controller's does.

## Self-Check: PASSED

- `apps/backend/src/csrm/risk-table/risk-changes.ts`, `apps/backend/src/api/csrm-assessment/routes/risk-table.ts`, `apps/backend/src/api/csrm-assessment/controllers/risk-table.ts` and `apps/backend/tests/risk-changes.integration.test.ts` exist.
- All five commits exist on `csrm` with the subjects above (`git log`).
- `18-07-T1.log`, `18-07-T1-tracer-gate.log`, `18-07-T2.log`, `18-07-T3.log` and `18-07-T1-served.log` end `EXIT=0`.
