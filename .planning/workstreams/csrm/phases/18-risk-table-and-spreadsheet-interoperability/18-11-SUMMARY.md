---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 11
subsystem: web (the risk table's save path through the typed API layer and a Server Action, the X-54 bar, conflicts and invalid cells, the save's Undo, family X) and the served inventory (the web caller only)
tags: [risk-table, bulk-save, conflicts, invalid-cells, undo, unsaved-changes-bar, family-x, refusal-copy, transport, served-operations, tdd]
status: complete
requires: ["18-03", "18-05", "18-07", "18-10"]
provides:
  - "risk-table-schema.ts: riskChangesRequestSchema, riskChangesResultSchema (with riskChangesResponseSchema), riskCellConflictSchema, riskCellErrorSchema; types RiskChangesRequest, RiskChangesResult"
  - "risk-table-service.ts: saveRiskChanges (POST /v1/risk_assessments/{assessmentId}/risk_changes) and responseParserModule"
  - "risk-table-actions.ts: saveRiskChangesAction and RiskTableActionResult<T> (registered in parser-free-modules.ts)"
  - "TransportError.conflicts and .cells (ServedCellConflict, ServedCellError), each only beside its reason and as the contract bounds it"
  - "risk-table-domain.ts: changeSetToRequest, REQUEST_BYTE_LIMIT, projectedRequestBytes, exceedsRequestLimit, withoutSavedEdits, inverseOfSavedBatch, saveToastText, undoToastText, discardToastText, applyConflicts, applyCellErrors, keepMine, takeTheirs, keepAllMine, takeAllTheirs, conflictCount, errorCount, markedCells, storedValueOf, deriveStageRating, standingReview, RISK_CHANGE_FIELDS"
  - "unsaved-changes-bar.tsx: UnsavedChangesBar (the changes group and the review line)"
  - "lib/api/risk-table-refusal-copy.ts: riskTableSaveRefusal, riskCellReasonCopy, riskTablePasteCopy, riskImportRefusal, savedViewRefusal, conflictsAlert, invalidCellsAlert, conflictCellLine, overrideClearedLine, ALL_CONFLICTS_RESOLVED, UNDO_CONFLICT"
  - "tests: risk-table-actions.test.ts, risk-table-saving.test.tsx, risk-table-refusal-copy.test.ts; risk-table.spec.ts saving and saving: Undo and Discard changes"
affects: ["18-12 (the selection group, the Decision column, persistence, Add row's creates and ASSESSMENT_RISK_LIMIT's count)", "18-13 (X2 and exceedsRequestLimit at paste)", "18-14 (X4)", "18-18 (the paused table)", "18-19 (X3)"]
tech-stack:
  added: []
  patterns:
    - "Family X lives in its own zod-free module that imports no value from refusal-copy.ts, so no measured route that loads refusal-copy.ts grows (F-B20); where an earlier approved sentence applies it is repeated word for word"
    - "The rows a save answered with show over the served rows only until the page serves new rows (the save revalidates the route), so the read's own facts (the decision outlook, the review) always come from the server"
    - "Conflicts and invalid cells are marks inside the change set, so Keep mine and Take theirs are ordinary undo steps; Take theirs holds the stored value as a rebased value until the row is read again"
key-files:
  created:
    - apps/csrm/src/features/risk-table/risk-table-schema.ts
    - apps/csrm/src/features/risk-table/risk-table-service.ts
    - apps/csrm/src/features/risk-table/risk-table-actions.ts
    - apps/csrm/src/features/risk-table/risk-table-actions.test.ts
    - apps/csrm/src/features/risk-table/unsaved-changes-bar.tsx
    - apps/csrm/src/features/risk-table/risk-table-saving.test.tsx
    - apps/csrm/src/lib/api/risk-table-refusal-copy.ts
    - apps/csrm/src/lib/api/risk-table-refusal-copy.test.ts
  modified:
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-table-domain.ts
    - apps/csrm/src/features/risk-table/risk-table-domain.test.ts
    - apps/csrm/src/features/risk-table/risk-grid-cell.tsx
    - apps/csrm/src/features/risk-table/risk-table-keyboard.test.tsx
    - apps/csrm/src/lib/api/transport/server-client.ts
    - apps/csrm/src/lib/api/transport/server-client.test.ts
    - apps/csrm/src/components/ui/success-toast.ts
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx"
    - apps/csrm/src/features/parser-free-modules.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - docs/references/served-operations.json
    - apps/csrm/e2e/risk-table.spec.ts
decisions:
  - "18-11: family X takes closed case objects (X2 to X4) and the save's { status, reason } with a context (X1); X1's whole-save refusals with no row of their own (RISK_CHANGES_TOO_LARGE, 413, an unlisted 4xx, RISK_WITHDRAWN when the save names several risks, any sentence that needs an unknown assessment number) read Phase 16 R1's current-state fallback; the 403 reads the existing assessment edit sentence"
  - "18-11: cell reasons X1 has no row for reuse approved forms: VALUE_TOO_LONG `Use {n} characters or fewer.` (500 for override reasons, else 65,535), VALUE_NOT_ALLOWED and RECORD_NOT_FOUND `Choose {a} {column}.`, VALUE_REQUIRED beyond the statement `Enter {a} {column}.`, DECISION_FIELD_NOT_WRITABLE the save path's exemption sentence, CONTROL_ALREADY_ON_RISK the current-state fallback; `{derived}` comes from the served scale"
  - "18-11: the review line shows only while the review is current and its reviewer can be named, and goes at once after a save that changed something; a conflict's cell line with no recorded author ends at `Theirs: {value}`"
  - "18-11: the save's Undo reads §3.4's save sentence with no second Undo; an Undo that meets a newer save brings the inverse back as unsaved changes with the conflicts marked, §3.5's alert and UNDO_CONFLICT; the filters toggle with aria-pressed"
  - "18-11: the Decision column is 18-12's; this plan proves the refreshed read reaches it with a stand-in column, and the saved rows never carry the read's decision facts"
metrics:
  duration: 35min (2026-11-21T03:39:17Z to 04:14Z wall-clock, to this SUMMARY)
  completed: 2026-11-21
actuals:
  tokens: 39511
  tasks: 3
  commits: 6
---

# Phase 18 Plan 11: Saving the risk table: one request, conflicts in their cells and a safe Undo Summary

**A Security Analyst now saves every unsaved change of the risk table in one request (`Save changes` or Ctrl+S) through `saveRiskChangesAction` and the typed `saveRiskChanges`; the cells show the new values at once at the pending opacity, then the rows read as stored with the toast `Saved {n} {change|changes} to {r} {risk|risks}.` and its Undo, which saves the inverse with the saved values as bases; conflicts come back to their cells with `Keep mine` and `Take theirs`, invalid cells with their family X reason, and every other refusal keeps the change set with X1's sentence, while family X lives in its own zod-free module and `refusal-copy.ts` is untouched.**

## Commits (branch `csrm`)

| SHA | Gate | Subject |
| --- | --- | --- |
| `84c0d3ef` | GREEN (tracer, Task 1) | feat(18-11): save the risk table's changes in one request with Undo |
| `ac8dd7d5` | RED (Task 2) | test(18-11): pin conflicts, invalid cells and family X |
| `e67e6c3f` | RED, test correction (Task 2) | test(18-11): correct three test titles' apostrophes in the domain RED |
| `7839e01c` | GREEN (Task 2) | feat(18-11): return conflicts and invalid cells to their cells with a choice |
| `82bf31c9` | RED (Task 3) | test(18-11): pin Undo against newer saves, the review line and the round refusal |
| `de88c2fd` | GREEN (Task 3) | feat(18-11): undo a save without overwriting newer changes |

TDD gate compliance: Task 1 is the tracer (`type="tracer"`, one `feat` commit). Tasks 2 and 3 each have their `test(...)` commit before their `feat(...)` commit, and each RED run failed before its GREEN (see "Suite runs").

## What was built

- **The typed layer.**
  - `risk-table-schema.ts` (zod; imported by server code only, the client modules import its types): the closed request body with the contract's bounds (at most 1,000 updates plus creates, 1,000 control entries and 50 per row, distinct risk ids and keys, no empty save), and the result, response and cell parsers mirroring `RiskChangesResult`, `RiskCellConflict` and the invalid cell exactly, so the parity guard holds in every mode. `firstChangedRiskId` is parsed and never read for a decision.
  - `risk-table-service.ts` (`server-only`): `saveRiskChanges` on the generated client's literal path, its parser registered for the parity test.
  - `risk-table-actions.ts` (`'use server'`): `saveRiskChangesAction({ assessmentId, body, context? })` validates its input, calls the service once, revalidates the record's Overview, Risks and history, the review list, `/app/risks` and each changed risk's detail only when `changed` is true, and returns `{ ok: true; result }` or `{ ok: false; status?; reason?; kind; title?; message; action?; conflicts?; cells? }`, the message from family X, never the served one.
  - `server-client.ts`: `TransportError.conflicts` (beside a 409 `RISK_CHANGES_CONFLICT` only) and `.cells` (beside a 400 `RISK_CHANGES_INVALID` only), each read from the served details only when the whole list is the contract's closed one (1 to 5,000 entries, closed keys, ids and fields of 1 to 64 characters, primitive values, a reason from `RiskCellReason`, an author's name cleaned of controls); anything else drops the list.
- **The domain** (`risk-table-domain.ts`, zod-free).
  - `changeSetToRequest`: every edited field with its base, and for an edited rating stage whose override reason is stored, that stage's rating and reason bases (from a rebased value where a conflict settled one).
  - `inverseOfSavedBatch`: the batch's updates back to the values held before, with the saved values as bases; created risks stay.
  - `saveToastText` counts the cells the save changed of those it sent, with the created-risks line. `withoutSavedEdits` keeps an edit made while the save was in flight.
  - Conflicts and invalid cells are marks in the change set: `applyConflicts`, `applyCellErrors` (a re-edited cell drops its mark), `keepMine` (rebases the edit on the stored value; an edit equal to it leaves the set), `takeTheirs` (drops the edit and shows the stored value), `keepAllMine`, `takeAllTheirs`.
  - `deriveStageRating` (the served scale's band of likelihood times consequence) and `standingReview`.
- **The bar** (`unsaved-changes-bar.tsx`, X-54): a sticky footer that slides by a CSS transition (`translate` and `opacity`, `--duration-base`, no animation class; `inert` and `aria-hidden` while closed). It holds `PenLine` and `{n} unsaved {change|changes} to {r} {risk|risks}`, icon-only `Undo` and `Redo` with X-7 hints in shadcn tooltips, ghost `Discard changes`, and primary `Save changes` with its `Ctrl S` hint, pending as `Saving…` with the inline spinner. Ctrl+S in the bar saves, and the review line `Saving withdraws {name}’s review of {assessment number}.` (`Info` 14px, `--text-caption`) shows while a review stands. `Discard changes` asks nothing and toasts `Discarded {n} unsaved {change|changes}.` with Undo.
- **The table** (`risk-table.tsx`, `risk-grid-cell.tsx`).
  - The save path, the pending opacity (0.6) on the cells in flight, the stored rows shown at once until the page serves them again, and the toast with Undo (and its second line when the batch created risks).
  - `changed: false` only clears the markers: no toast, no Undo, and the review line stays.
  - Conflicts: `GitMerge` marks, the row header's worst state (`{k} conflicts`, `{k} errors`, `{k} unsaved changes`), the warning alert with its title focused, `Keep all mine`, `Take all theirs` and `Show conflicts`. The cell line reads `Yours: … · Theirs: …, saved by {name} {instant}` with `Keep mine` and `Take theirs`, each one undo step, and the alert reads `All conflicts resolved. Save changes when ready.` once none remain.
  - Invalid cells: `CircleAlert` marks with `aria-invalid`, the danger alert focused, `Show cells that need attention` (a toggle) and `Go to first`, and the cell's family X reason in the cell line.
  - Every other refusal is X1's danger toast, persisting until dismissed, with `Refresh page` or `Try again` where X1 gives one. The override line `Changing likelihood or consequence clears the override “{reason}”.` shows on a rating whose stage has an edited input.
  - The save's Undo; an Undo that meets a newer save marks the conflicts and toasts `Some changes were saved by someone else since. Choose what to keep.`.
- **The Risks route** passes `standingReview(assessment.review, …)` and `assessment.riskScale` to the table.
- **Family X** (`lib/api/risk-table-refusal-copy.ts`): X1 (whole-save refusals and the cell reasons), X2 with pilot amendment 16's linked-record lines, X3 with X1's round and release rows reading `imported` for `saved`, and X4, plus §3.4's and §3.5's alert, Undo and cell-line sentences. Every one is verbatim from 18-UI-SPEC §12 and its amendments. It is zod-free, with no directive, and imports only `type ConflictReason`. `refusal-copy.ts` is unchanged (`git diff cce57d70 de88c2fd -- apps/csrm/src/lib/api/refusal-copy.ts` is empty).

## Verifies

Each `<automated>` was extracted byte for byte (`$S/18-11-make-verifies-e5.js`) into `$S/18-11-T<k>-verify.plan.sh`, copied to `-verify.sh`, and run on the committed tree. Tasks 1 and 3 were run detached.

| Run | Exit | Counts | Duration |
| --- | --- | --- | --- |
| `served-operations:write`, Task 1 (`$S/18-11-T1-served.log`) | 0 | 15 tests: 14 passed, 0 failed, 1 skipped (the writer's own) | 18.6 s |
| Task 1 verify (`$S/18-11-T1.log`) | 0 | Vitest 308 passed (action, parity, operation chain); `SERVED_NON_SCIM 171 PIN 171 CALLERS src/features/risk-table/risk-table-service.ts`; no `fetch(` in `features/risk-table`; Playwright `saving` 1 passed, 0 failed; clean tree | about 1 min (Playwright 45.5 s) |
| Task 1 tracer gate rerun (`-T1-tracer-gate.log`) | 0 | the same: 308; 171 = 171; 1 passed | Playwright 44.7 s |
| Task 2 verify (`-T2.log`) | 0 | Vitest 587 passed, 0 failed (5 files); family X not a client module, no zod, no value import from `refusal-copy.ts`, which holds no family X function; clean tree | 3.3 s |
| Task 3 verify (`-T3.log`) | 0 | typecheck, style check (0 violations) and lint clean; web 297 files, 8,794 passed, 0 failed; `risk-table.spec.ts` desktop 7 passed, 0 failed; `performance.spec.ts` desktop 15 passed, 0 failed; every `ROUTE_BYTES` within its limit; clean tree | 3.2 min (web 37.1 s, spec 57.1 s, performance 1.5 min) |

The tracer gate: auto mode is off (`workflow.auto_advance` and `_auto_chain_active` both false), so, as 18-02 to 18-10 did, I reran the tracer's verify end to end before expanding, and continued.

**Ruling E-5's substitution: none needed.** No verify of this plan reads the base or carries form 5's `segments` text. The extraction script checked for `$S/merge3/old-segments.txt` in each command and found it absent (`segments check absent (no substitution)` for all three). Each copy is byte-identical to its plan extraction:
- Task 1: sha256 `8b44d27297a9b3d1`;
- Task 2: `7cc1e4d52dc7940f`;
- Task 3: `089dee449e3377d3`.

The split diffs `$S/18-11-T1-ruling-E5.diff`, `-T2-` and `-T3-` (split on ` && `) are empty, verbatim:

```diff
```

## Suite runs

No Strapi source changed, so no Strapi suite ran (the plan runs none). The served inventory's regeneration is the only backend run.

| Run | Passed | Failed | Skipped | Duration | Note |
| --- | --- | --- | --- | --- | --- |
| E-1 measurement before Task 1's GREEN (`-E1-T1-measure.log`, on `cce57d70`) | 15 | 0 | 0 | 1.5 min | `performance.spec.ts`, desktop |
| Task 1 pre-commit: risk-table, parity, chain, copy guard | 697 | 1 | 0 | about 3 s | the chain's `webCallers` case, as expected before the regeneration; then the keyboard test needed the action mocked (deviation 1) |
| Task 1 pre-commit after the regeneration: risk-table and parity | 353 | 0 | 0 | about 3 s | |
| Web, full, before Task 1's commit | 8,704 | 0 | 0 | 36.0 s | 295 files |
| E-1 measurement before Task 2 (`-E1-T2-measure.log`, on `84c0d3ef`) | 15 | 0 | 0 | 1.5 min | |
| Task 2 RED (6 files) | 476 | 6 | 0 | about 4 s | as planned: family X, the cell lists and the domain functions absent |
| Task 2 GREEN pre-commit, first run | 591 | 13 | 0 | about 4 s | the keyboard test needed `next/navigation` mocked, Task 1's network expectation gains X1's `Try again`, and two lookups in the saving test (deviation 6) |
| Task 2 GREEN pre-commit, `risk-table-saving.test.tsx` | 13 | 0 | 0 | 3.1 s | |
| Web, full, before Task 2's GREEN commit | 8,786 | 0 | 0 | 36.3 s | 297 files |
| E-1 measurement before Task 3 (`-E1-T3-measure.log`, on `7839e01c`) | 15 | 0 | 0 | 1.5 min | |
| Task 3 RED (`risk-table-saving.test.tsx`) | 17 | 4 | 0 | about 7 s | as planned: the Undo conflict, the created-risks line and the review line (twice) fail; the inverse body, the Decision refresh and the round refusal pass on Tasks 1 and 2's code |
| Task 3 GREEN pre-commit (risk-table, the route gate, `components/ui`) | 152 | 0 | 0 | about 4 s | |
| Web, full, before Task 3's GREEN commit | 8,794 | 0 | 0 | 36.6 s | |

## Route bytes

E-1 and E-6's measuring rule bound every GREEN.
- Task 1's touches the Risks route's table and adds a Server Action to every route's manifest.
- Task 2's touches the shared `server-client.ts`.
- Task 3's touches the shared `success-toast.ts`.

I measured the requests route, `/app/risks` and the Risks route, with every other key route, before each task. Each measurement was taken before the task's RED, on the committed tree of the task before. The REDs commit test files only, so those trees ship the same bundles as the trees just before each GREEN (deviation 7). The final figures are Task 3's verify, on `de88c2fd`.

| Route | Limit | Before Task 1 (`cce57d70`) | Before Task 2 (`84c0d3ef`) | Before Task 3 (`7839e01c`) | Final (`de88c2fd`) | Left |
| --- | --- | --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` | 300,000 | 282,553 | 282,645 | 282,642 | 282,661 | 17,339 |
| `/app/risks` | 300,000 | 294,881 | 294,973 | 294,971 | 294,973 | 5,027 |
| The Risks route (`/app/review/assessments/{documentId}/risks`) | 300,000 | 277,786 | 284,969 | 289,046 | 289,297 | 10,703 |
| `/app` (Requestor) | 300,000 | 233,813 | 233,905 | 233,903 | 233,905 | 66,095 |
| The editor | 455,000 | 402,373 | 402,456 | 402,471 | 402,477 | 52,523 |
| `/app/assessments/{documentId}` | 300,000 | 280,888 | 280,980 | 280,976 | 280,996 | 19,004 |
| `/app/assessments/{documentId}/history` | 300,000 | 240,895 | 240,989 | 240,985 | 240,988 | 59,012 |
| `/app/risks/{documentId}` | 295,000 | 270,753 | 270,846 | 270,845 | 270,847 | 24,153 |

- **The Risks route** grew by 11,511 bytes: Task 1's bar, its tooltips and the save path (+7,183), Task 2's alerts, marks and family X (+4,077), and Task 3 (+251).
- **Every other route** moved by about 92 bytes in Task 1, the new Server Action's id in the shared client manifest, and by at most 20 bytes after that (build noise).
- **For the pilot:** the Risks route has 10,703 bytes left for 18-12 to 18-19, and `/app/risks` 5,027.

## The served inventory and the contract

- `docs/references/served-operations.json`: the `risk-table/save-risk-changes` row gains `webCallers: ["src/features/risk-table/risk-table-service.ts"]`, and `generatedAt` changes. Nothing else changes: **settings +0, served +0**, and the non-SCIM served count is 171, equal to lms's pin (the regeneration's log ends `EXIT=0`).
- No specification key, catalogue entry, lms or matrix pin, or contract delta changed. No Strapi source changed. The generated Strapi types were not regenerated, and no `.d.ts` under `apps/backend/types/generated/` changed. No path containing `keycloak` changed.

## Rulings carried

- **E-1 and E-6:** measured before every GREEN. See "Route bytes".
- **E-5:** no verify carries the check. See "Verifies".
- **UI-SPEC amendments and the interface copy guard (amendment 7):**
  - `src/lib/api/risk-table-refusal-copy.ts` joins `guardedFiles`.
  - The bar and the table are read through 18-03's `src/features/risk-table` entry.
  - The guard's checked-in `approved-copy/18-UI-SPEC.md` is byte-identical to the phase record (`diff` empty), so it already holds every sentence this plan shows, and no refresh was due.
  - Every user-facing string is from 18-UI-SPEC (§3.2 to §3.5, §12, orchestrator amendment 3, pilot amendments 10 and 16) or an earlier approved contract (the U1 and V2 field reasons, the save path's exemption sentence, the assessment edit's 403, the shared validation forms, Phase 16 R1's fallback, 12's `Couldn’t undo`).

## Decisions (executor decisions, pending the pilot's confirmation)

1. **Task 1's refusal sentence.** Task 1's action read every refusal as X1's retryable sentence, so that Task 2's family X tests failed in their RED. Task 2 wired family X.
2. **Family X's signatures.**
   - X1 takes the save's `{ status, reason }` and a context: the assessment number, the risk number when the save names exactly one risk, the rows over the cap, the cell count, and `saved` or `imported`.
   - X2 to X4 take closed case objects (`{ case: 'several-people', value }`), because 18-13, 18-14 and 18-19 classify their own cases.
   - X4 names only its four rows. `SAVED_VIEW_LIMIT` and `SAVED_VIEW_INVALID` have no X4 row, and 18-14 owns their mapping.
3. **X1's whole-save refusals with no row of their own** read Phase 16 R1's and Phase 10's fallback, `This change can’t be made in the assessment’s current state.`, which never asks for a retry. This covers:
   - `RISK_CHANGES_TOO_LARGE`, a 413 and an unlisted 4xx;
   - `RISK_WITHDRAWN` when the save names several risks: 18-07's refusal names no risk, a contract gap for the pilot to note;
   - any sentence that needs an assessment number the action was not given.

   The 403 reads the assessment edit's existing sentence, `You do not have permission to change this assessment.` (10 §10.2 left the 400, 403 and 404 sentences of the existing actions unchanged).

   **For the pilot:** an over-limit batch might deserve its own sentence. `exceedsRequestLimit` exists for 18-13's paste refusal, and the save path does not pre-check it. The server's 413 or 400 refusal keeps the change set.
4. **Cell reasons X1 has no row for** reuse approved forms:
   - `VALUE_TOO_LONG`: `Use {n} characters or fewer.`, with 500 for the override reasons and 65,535 otherwise;
   - `VALUE_NOT_ALLOWED` and `RECORD_NOT_FOUND`: `Choose {a|an} {column header}.`, the shared relation form;
   - `VALUE_REQUIRED` beyond the statement: `Enter {a|an} {column header}.`;
   - `DECISION_FIELD_NOT_WRITABLE`: the save path's exemption sentence;
   - `CONTROL_ALREADY_ON_RISK`: the current-state fallback;
   - `EXECUTIVE_APPROVER_NOT_ELIGIBLE`: a cell carries no eligibility, so V2's own fallback, the `OWNER_NOT_ELIGIBLE` sentence;
   - `EXECUTIVE_APPROVER_NOT_NEEDED`: V2's sentence.

   `RATING_OVERRIDE_REASON_REQUIRED` names the rating the served scale derives (`deriveStageRating`). When the stage's inputs are off the scale, it reads `Set likelihood and consequence first.`.
5. **The review line** shows only while the review is `current` and its reviewer can be named. 18-UI-SPEC holds no nameless form, and I added no words. After a save that changed something, it goes at once, until the page serves the review again.
6. **A conflict's cell line with no recorded author** ends at `Theirs: {value}` (§3.5's words without the clause). The instant is X-3's date and time in the browser's zone.
7. **Take theirs** shows the stored value through the change set's `rebased` map until the row is read again. A conflict on a field sent only as a base (an edited stage's rating or override reason) takes the stored value as that base under either choice.
8. **The filters** (`Show conflicts`, `Show cells that need attention`) toggle with `aria-pressed`, because no approved `Show all` exists. `Go to first` clears the filter, then moves the active cell and focus.
9. **The save's Undo.**
   - Its success toast reads §3.4's save sentence (the Undo is a new recorded save, T-18-34), with no second Undo.
   - Its failure uses 12-UI-SPEC's `Couldn’t undo` with X1's sentence.
   - When it meets a newer save, the inverse comes back as unsaved changes with the conflicts marked, §3.5's alert and the `Some changes were saved by someone else since. Choose what to keep.` warning toast.
10. **The undo step names of the conflict choices** follow §3.3's naming rule, as 18-03's do: `keeping your {column} for {risk number}`, `taking their {column} for {risk number}`, `keeping all your changes` and `taking all their changes`.
11. **The cell marks' names** are `1 conflict` and `1 error`, the row header's written plurals (§2.4).
12. **The Decision column is 18-12's** (its plan's Columns). This plan proves that the refreshed read reaches it, with a stand-in column in Vitest. The rows a save answered with never carry the read's decision facts or review, and the save revalidates the route.
13. **The tooltips.** Undo and Redo use shadcn's Tooltip (Radix) for their X-7 tooltips. Their cost is inside the Risks route's Task 1 figure.
14. **The save toast's counts** are the cells the save changed of those it sent, plus created rows and control entries. A cell that already held its value is not counted.
15. **An edit made while a save is in flight** stays in the change set (`withoutSavedEdits`).
16. **The tracer gate.** Auto mode is off, so I reran the tracer's verify end to end and continued without a human-verify checkpoint, as 18-02 to 18-10 did.

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The keyboard test rendered the table, which now loads the Server Action and the router**
- **Found during:** Task 1 and Task 2's GREEN.
- **Issue:** `risk-table-keyboard.test.tsx` failed to load `server-only`, and then `useRouter`. Radix's tooltip needs `ResizeObserver`, which jsdom lacks. With the bar after the grid, Tab from the grid lands on the bar's `Undo`.
- **Fix:** mocks for `./risk-table-actions` and `next/navigation`, a `ResizeObserver` stub, and that Tab case's expectation now names the bar's `Undo` (still outside the grid, with one tab stop kept).
- **Files modified:** `apps/csrm/src/features/risk-table/risk-table-keyboard.test.tsx` (not in `files_modified`)
- **Commits:** `84c0d3ef`, `7839e01c`

**2. [Rule 3 - Blocking] The grid cell carries the new states**
- **Issue:** the pending opacity and the conflict and error marks are drawn by `risk-grid-cell.tsx`, which is not in `files_modified`.
- **Fix:** the cell gains `pending`, `conflict`, `invalid`, `rowConflicts` and `rowErrors`, and the row header's worst state.
- **Commits:** `84c0d3ef`, `7839e01c`

**3. [Rule 3 - Blocking] The created-risks line needs a toast's second line**
- **Issue:** `successToast` took one line.
- **Fix:** an optional `description`, backward compatible (59 callers unchanged), measured before Task 3's GREEN.
- **Files modified:** `apps/csrm/src/components/ui/success-toast.ts`
- **Commit:** `de88c2fd`

**4. [Rule 2 - Missing critical functionality] The route passes the review and the scale**
- **Issue:** the review line and the derived rating need the analyst read's facts, and the Risks route page is not in `files_modified`.
- **Fix:** the page passes `standingReview(assessment.review, …)` and `assessment.riskScale`.
- **Commit:** `de88c2fd`

**5. [Process] The domain RED did not parse**
- **Issue:** three titles held ASCII apostrophes inside single-quoted strings.
- **Fix:** they were corrected to typographic apostrophes in their own test commit (`e67e6c3f`), before the GREEN, with no assertion changed. The RED still failed for the right reason: its functions did not exist.

**6. [Process] Small test corrections inside Task 2's GREEN**
- Task 1's network refusal expectation gains X1's `Try again`, the behaviour family X defines.
- Two lookups in the saving test were corrected: the header `Risk category`, not `Category`, and the closed bar found by its `data-slot`, because Testing Library computes no name for an `aria-hidden` region.

**7. [Process] When E-1 measured**
- Each measurement was taken before its task's RED, not between the RED and the GREEN. Next's build type-checks the RED's tests, as 18-07 found, and the REDs commit test files only, so the measured bundles are the pre-GREEN ones.

### Other notes

- **Drift from the plan's anchors.**
  - `servedDetails` sits at `server-client.ts` :328 at `cce57d70`, as the plan says.
  - The copy guard's `guardedFiles` runs from :167 and is sorted at :327 at `cce57d70` (the plan's :165 and :316).
  - The plan's `UnsavedChangesBar({ selection, … })` has no selection prop yet: the selection group is 18-12's.
  - `DataTable` has no bulk-action bar to share a component with, so the bar takes its motion in the direction's tokens.
- **Task 3's RED.** Three of its Vitest cases (the inverse body, the Decision refresh and the round refusal) passed on Tasks 1 and 2's code, which already did those things. The spec's Undo and Discard steps first ran in Task 3's verify and passed. Discard was built with the bar's changes group in Task 1.

## Deferred Issues

None.

## Known Stubs

None that blocks the plan's goal:
- The bar's selection group, the Decision column and the change set's session persistence are 18-12's, as the plan states.
- The likelihood, consequence, rating, date, person and record cells still have no editor (18-12 and 18-13). Their save, conflict and reason paths work for any field, and Vitest proves them through a test column.

## Threat Flags

None beyond the plan's threat register:
- T-18-32: every edited cell carries its base, an edited stage carries its rating and reason bases, and the Undo sends the saved values as bases, so a newer save conflicts.
- T-18-33: the action validates input only. Strapi decides, every refusal is shown, and the change set is kept (asserted per reason).
- T-18-34: the Undo is a new save, and a `changed: false` save toasts nothing and keeps the review line.
- T-18-73: family X is in its own module, `refusal-copy.ts` is unchanged, and every key route is measured.
- No package was added.

## Self-Check: PASSED

- FOUND: `risk-table-schema.ts`, `risk-table-service.ts`, `risk-table-actions.ts`, `risk-table-actions.test.ts`, `unsaved-changes-bar.tsx`, `risk-table-saving.test.tsx`, `lib/api/risk-table-refusal-copy.ts` and `lib/api/risk-table-refusal-copy.test.ts`.
- FOUND: commits `84c0d3ef`, `ac8dd7d5`, `e67e6c3f`, `7839e01c`, `82bf31c9` and `de88c2fd`.
- `refusal-copy.ts` is unchanged since `cce57d70`. No module under `features/risk-table` calls `fetch(`. The inventory's save row names `risk-table-service.ts`, and the non-SCIM served count equals lms's pin (171).
