---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 19
subsystem: web (the spreadsheet round trip: the risk import route and flow, the view's Export, the keyboard shortcuts dialog) and the phase gate
tags: [risk-table, import, export, xlsx, csv, shortcuts, next-dynamic, budget, e2e, tdd, gate]
status: complete
requires: ["18-05", "18-08", "18-09", "18-11", "18-14", "18-17", "18-18"]
provides:
  - "route /app/review/assessments/{documentId}/risks/import (page.tsx gated before any read, loading.tsx with the server RiskTableSkeleton) and its KEY_ROUTES entry at the default 300,000"
  - "risk-import-flow.tsx: RiskImportFlow (Phase 19's five steps, the Table choice, drift back to Review rows), with risk-import-model.ts holding its rules and sentences"
  - "risk-table-export.tsx and risk-table-export-copy.ts: the view's Export through 19-06's ExportButton (openOnMount) on demand"
  - "keyboard-shortcuts-dialog.tsx: KeyboardShortcutsDialog (480px, §2.5's 18 rows, ⌘ on Apple devices), on demand"
  - "the five import and export operations in the typed layer: riskImportPreviewSchema, riskImportCommitSchema, riskTableExportRequestSchema; previewRiskImport, commitRiskImport, downloadRiskImportTemplate, downloadRiskImportErrorReport, exportRiskTable and their Server Actions"
  - "features/administration/import-file-field.tsx and import-flow-copy.ts: the X-19 pieces shared by both import flows"
  - "COVERAGE.md: Phase 18 integrates no external API"
  - "the phase gate's record (attempt 2, EXIT=0)"
affects: ["Phase 18's post-execution gates (code review, verify:post, the verifier); the Risks route has 785 bytes left"]
tech-stack:
  added: []
  patterns:
    - "An action whose code is heavy loads on its press: a same-looking placeholder fetches the module on hover or focus and opens it on press (openOnMount)"
    - "A static guard's new entries are made in the plan that adds the code they cover; a gate's full suite catches the ones a targeted list missed"
key-files:
  created:
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/import/page.tsx"
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/import/loading.tsx"
    - apps/csrm/src/features/risk-table/risk-import-flow.tsx
    - apps/csrm/src/features/risk-table/risk-import-flow.test.tsx
    - apps/csrm/src/features/risk-table/risk-import-model.ts
    - apps/csrm/src/features/risk-table/risk-table-export.tsx
    - apps/csrm/src/features/risk-table/risk-table-export-copy.ts
    - apps/csrm/src/features/risk-table/keyboard-shortcuts-dialog.tsx
    - apps/csrm/src/features/administration/import-file-field.tsx
    - apps/csrm/src/features/administration/import-flow-copy.ts
    - .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/COVERAGE.md
  modified:
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/src/features/risk-table/risk-table-schema.ts
    - apps/csrm/src/features/risk-table/risk-table-service.ts
    - apps/csrm/src/features/risk-table/risk-table-actions.ts
    - apps/csrm/src/features/risk-table/risk-table-actions.test.ts
    - apps/csrm/src/features/risk-table/risk-table-keyboard.test.tsx
    - apps/csrm/src/features/risk-table/risk-card-list.tsx
    - apps/csrm/src/features/risk-table/risk-phone-surfaces.tsx
    - apps/csrm/src/components/csrm/export/export-button.tsx
    - apps/csrm/src/components/csrm/export/export-dialog.tsx
    - apps/csrm/src/components/shell/capability-navigation.tsx
    - apps/csrm/src/components/shell/route-skip-links.test.tsx
    - apps/csrm/src/features/administration/csv-import-flow.tsx
    - apps/csrm/src/features/administration/import-flow-rules.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/lib/api/transport/server-client.ts
    - apps/csrm/src/lib/api/transport/server-client.test.ts
    - apps/csrm/src/lib/performance/approved-copy/README.md
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/list-boundary-scope.test.ts
    - apps/csrm/src/lib/performance/route-boundary-client-imports.test.ts
    - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
    - "apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx"
    - apps/csrm/e2e/helpers/risk-table-fixtures.ts
    - apps/csrm/e2e/performance.spec.ts
    - apps/csrm/e2e/risk-table.spec.ts
    - docs/references/served-operations.json
    - apps/backend/src/api/csrm-saved-view/services/saved-views.ts
    - apps/backend/tests/acceptance-rounds.integration.test.ts
    - apps/backend/tests/active-risk-readers.unit.test.ts
    - apps/backend/tests/assessment-workflow.unit.test.ts
    - apps/backend/tests/contest-points-static.unit.test.ts
key-decisions:
  - "18-19: Export loads on its press: the Risks header shows a same-looking placeholder whose press loads 19-06's ExportButton with openOnMount (the Risks route had 1,543 bytes for the whole plan)"
  - "18-19: the import route gates before any read, renders RiskTableSkeleton while loading, and shows X3's round or release line with Open risks when the table is read-only"
  - "18-19: the gate ran E-5's ruled copy of 18-gate-static.sh (segments substituted; owned-tests and protected-paths over segments 1 and 2); the frozen script and allow-list proven the base's copies first"
  - "18-19: the gate's full Strapi suite found six static guards that 18-06, 18-07, 18-09 and 18-10's targeted lists never ran; each was fixed at its source plan (a6066863, 34bc0fd1, ba588b72, 4163b5af) and the gate rerun from scratch"
  - "18-19: the import's preview and commit are classified as locked in their own suite (multipart, and a commit needs a pre-round preview), each naming the risk-import test that proves it, which the static test checks is still there"
metrics:
  duration: 236min
  completed: 2026-11-22
actuals:
  tokens: 37407  # chars/4 over the added lines under apps/ (3ef397e1..HEAD)
  tasks: 3
  commits: 9
---

# Phase 18 Plan 19: The spreadsheet round trip and the phase gate Summary

**A Security Analyst exports the risk table's current view to CSV or XLSX and imports a corrected file back through Phase 19's five steps on `/risks/import`. Mitigation controls are imported too, and a drifted commit returns to review. `?` opens the keymap. Phase 18 passes its full gate through E-5's ruled copy of the frozen script: four static-guard gaps from earlier plans were fixed at their source plans before the rerun.**

## Commits (branch `csrm`; base `3ef397e1`)

| # | SHA | Subject | Gate |
|---|-----|---------|------|
| 1 | `3c20a59e` | feat(18-19): export the risk table's view and import spreadsheets back through a preview | Task 1 (tracer) |
| 2 | `2d05cbec` | test(18-19): measure the risk import route | Task 1: the `KEY_ROUTES` entry alone |
| 3 | `37a4864b` | test(18-19): pin the import flow's states, refusals and the shortcuts dialog | RED (Task 2) |
| 4 | `dad48718` | feat(18-19): import mitigation controls and refuse drifted imports in the browser | GREEN (Task 2) |
| 5 | `d53523a5` | docs(18-19): record that Phase 18 integrates no external API | Task 3 (COVERAGE.md, before the gate) |
| 6 | `a6066863` | fix(18-06): read the Risk parser test's ratings at the scale rule D-20 moved them to | fix (gate attempt 1 as RED) |
| 7 | `34bc0fd1` | fix(18-07): classify the bulk save in the round lock, the active-risk guard and the wrapper's callers | fix (gate attempt 1 as RED) |
| 8 | `ba588b72` | fix(18-09): classify the risk import and export in the round lock, the active-risk guard and the contest pins | fix (gate attempt 1 as RED) |
| 9 | `4163b5af` | fix(18-10): lock the saved view owner's row with a plain SELECT FOR UPDATE that iam's write guard reads | fix (gate attempt 1 as RED) |

Tasks 1 and 2 ran in the first executor session and Task 3 in the second (the pilot's split). No tracked file was deleted.

## What was built

- **Typed layer.**
  - Five service functions in `risk-table-service.ts`. `previewRiskImport` and `commitRiskImport` send multipart. The template is checked by `exportFileRule`; the error report and the export by `checkExportResponse`.
  - Parsers `riskImportPreviewSchema`, `riskImportCommitSchema` and `riskTableExportRequestSchema`.
  - Five Server Actions. Refusals come from S2 or S3 (`import-refusal-copy.ts`) or from X3 and X1-with-`imported` (`risk-table-refusal-copy.ts`); none uses `refusal-copy.ts`.
  - The parity test registers two parsers and three file responses, and the export-operations list grows to eleven.
  - The served inventory: `webCallers: [risk-table-service.ts]` on the five 18-09 rows. Settings +0 and served +0; non-SCIM served stays at 171, equal to lms's pin (`served-operations:write` `EXIT=0`, `$S/18-19-T1-served.log`).
- **Import route.** `(record)/risks/import/page.tsx` is gated before any read. Its titles:
  - the static `Risk Assessment Review | IdamBox CSRM` for a viewer without `assessment:review`;
  - `{assessment number} import | IdamBox CSRM` for a read record.

  The heading is `Import risks into {n}`, with §9.1's description. While the table is read-only, the page shows X3's round or release line and `Open risks`, with no file field. `loading.tsx` renders `RiskTableSkeleton`. The guidance columns are built on the server, so the route carries no export vocabulary.
- **Flow (`risk-import-flow.tsx`, zod-free).** Phase 19's five steps, with:
  - the `Table` radio group, its two hints and per-table templates;
  - review rows that read `{label}: {old} → {new}`, and X3's line for `RISK_NOT_ACTIVE`;
  - the confirm sentence, plus the review line while a review stands;
  - results with `Open risks` before `Import another file`;
  - the error report;
  - a drifted commit returning to Review rows with X3's alert and `Preview again`.

  Rules and sentences live in `risk-import-model.ts`.
- **Export.** The Risks page passes `headerActions`. The table places `History`, then `Import` (editable mode only), then an `Export` placeholder in the record header. The placeholder's press loads `risk-table-export.tsx`, which renders 19-06's `ExportButton` with `openOnMount` and opens the dialog at once. The dialog gets:
  - the page's columns in view order;
  - `Export {n} risks`;
  - the scope sentence from `risk-table-export-copy.ts`;
  - the unsaved note.

  It sends the view's sort, filters, show, search and name, and the checked columns. On phones, `Export` sits in the toolbar row and `More` holds `Add risk` and `Import`. All of this loads on demand.
- **Shortcuts.** `keyboard-shortcuts-dialog.tsx` loads on demand: a 480px dialog with §2.5's 18 rows, row headers, and `⌘` for `Ctrl` on Apple devices. It opens from a ghost `Keyboard shortcuts` pill (`Keyboard` icon, `?` kbd hint, `aria-keyshortcuts="?"`) and from `?` on a grid cell.
- **Guards.**
  - The zod guard lists the import route, the route-boundary guard its `loading.tsx`, and the list-boundary guard `(record)/risks`.
  - The copy guard reads `18-UI-SPEC.md` as `phase18Contract`. `phase19CopyModules` gains the import route's `page.tsx` and `loading.tsx`, `risk-import-flow.tsx`, `risk-import-model.ts`, `risk-table-export-copy.ts`, `risk-table-export.tsx`, `import-file-field.tsx` and `import-flow-copy.ts`.
  - The approved copy matched the phase record byte for byte, so its table row is unchanged, and the README gains an 18-19 paragraph.
- **Spec describe `import and export`** (4 tests):
  - the XLSX and CSV export, with sheet names, columns, file names and the BOM;
  - the workbook imported back with every row `unchanged`;
  - two CSV cells edited, imported, then `Open risks` showing both values;
  - the unsaved note;
  - a drifted commit, then `Preview again`;
  - a written workbook with `Risks` and `Mitigation controls` sheets, imported as controls, adding a Planned `E8-PATCH_APPLICATIONS-003`, which the analyst detail confirms;
  - no overflow at 375 × 812 on Guidance, Select file, Review rows and Confirm.

  The helpers in `e2e/helpers/risk-table-fixtures.ts`, an allowed helper, read and write zips on node's `zlib`, parse and write CSV, and add `saveRiskComments` and `riskControlsOf`. No dependency was added.
- **COVERAGE.md** holds the plan's one line, committed before the gate (`d53523a5`).

## Verifies

E-5 binds every verify. Tasks 1 and 2's `<automated>` verifies carry no `segments` check: the extractor found 0 occurrences of each, so no substitution was made and no `-ruling-E5.diff` exists for them. Each `.sh` copy is byte-identical to its `.plan.sh` (`cmp` passed).

Task 3's `<automated>` verify was extracted byte for byte to `$S/18-19-T3-verify.plan.sh` (one line, 5,885 bytes, no entities) and copied to `$S/18-19-T3-verify.sh`. Two changes were made in the copy by exact string replace (`$S/18-19-make-t3.js`):
- E-5's substitution of the `segments` check;
- pointing `bash -c` at the ruled copy, as E-5 permits, in the form of 17.2-15's ruling-29 run.

The wrapper's own proof that the frozen `18-gate-static.sh` and `18-playwright-allow-list.json` are the base's copies, unchanged, stays as written. The split diff (`$S/18-19-T3-ruling-E5.diff`), verbatim:

```
10,11c10,22
< MR="$(git rev-list --merges "$BASE"..HEAD)"
< ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P"
---
> PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
> test -n "$PAUSE"
> git cat-file -e "$PAUSE^{commit}"
> RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
> test -n "$RESUME"
> git cat-file -e "$RESUME^{commit}"
> git merge-base --is-ancestor "$BASE" "$PAUSE"
> test -z "$(git rev-list --merges "$BASE".."$PAUSE")"
> test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")"
> test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')"
> git merge-base --is-ancestor "$RESUME" HEAD
> MR="$(git rev-list --merges "$RESUME"..HEAD)"
> ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P"
28c39,41
< bash -c "$GS"
---
> GR="$(tr -d '\r' < '/private/tmp/claude-501/-Users-dylanbui--claude-spares-spare-NnT831/64710e4c-b34c-43d3-a6c7-8ddd4da32bfd/scratchpad/18-gate-static.ruled.sh')"
> test -n "$GR"
> bash -c "$GR"
```

**The ruled copy of `18-gate-static.sh`** (`$S/18-gate-static.ruled.sh`, written by `$S/18-19-make-ruled.js` by exact string replace; the frozen file was never edited). It differs only in the three groups E-5 names:
- `segments` takes E-5's substitution, from `$S/merge3/old-segments.txt` to `$S/merge3/new-segments.txt`;
- `owned-tests` and `protected-paths` read the union of segment 1 (`"$BASE".."$PAUSE"`) and segment 2 (`"$RESUME"..HEAD`).

Both union groups first test that `PAUSE` and `RESUME` are set. `segments` sets them and must pass first, but the guard keeps an empty value from reading as `BASE..HEAD`. Every other group reads the whole span from `"$BASE"`. The diff against the frozen script (`$S/18-19-gate-ruled.diff`), verbatim:

```
12c12
< { git merge-base --is-ancestor "$BASE" HEAD && MR="$(git rev-list --merges "$BASE"..HEAD)" && ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P" && git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done ); } || fail segments &&
---
> { git merge-base --is-ancestor "$BASE" HEAD && PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1) && test -n "$PAUSE" && git cat-file -e "$PAUSE^{commit}" && RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1) && test -n "$RESUME" && git cat-file -e "$RESUME^{commit}" && git merge-base --is-ancestor "$BASE" "$PAUSE" && test -z "$(git rev-list --merges "$BASE".."$PAUSE")" && test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")" && test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')" && git merge-base --is-ancestor "$RESUME" HEAD && MR="$(git rev-list --merges "$RESUME"..HEAD)" && ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P" && git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done ); } || fail segments &&
53c53
< { O=$(git diff --name-only "$BASE"..HEAD -- 'apps/backend/tests/iam-*' 'apps/backend/tests/lms-*') && test "$O" = "apps/backend/tests/lms-transport-identity.unit.test.ts"; } || fail owned-tests &&
---
> { test -n "$PAUSE" && test -n "$RESUME" && O1=$(git diff --name-only "$BASE".."$PAUSE" -- 'apps/backend/tests/iam-*' 'apps/backend/tests/lms-*') && O2=$(git diff --name-only "$RESUME"..HEAD -- 'apps/backend/tests/iam-*' 'apps/backend/tests/lms-*') && O=$(printf '%s\n%s\n' "$O1" "$O2" | grep . | LC_ALL=C sort -u) && test "$O" = "apps/backend/tests/lms-transport-identity.unit.test.ts"; } || fail owned-tests &&
59c59
< git diff --quiet "$BASE"..HEAD -- docker/showcase scripts/lms apps/backend/scripts/lms-benchmark apps/lms packages/design-tokens .planning/workstreams/iam .planning/workstreams/lms .planning/workstreams/demo 'docs/contract-gaps/iam-*' 'docs/contract-gaps/lms-*' || fail protected-paths &&
---
> { test -n "$PAUSE" && test -n "$RESUME" && git diff --quiet "$BASE".."$PAUSE" -- docker/showcase scripts/lms apps/backend/scripts/lms-benchmark apps/lms packages/design-tokens .planning/workstreams/iam .planning/workstreams/lms .planning/workstreams/demo 'docs/contract-gaps/iam-*' 'docs/contract-gaps/lms-*' && git diff --quiet "$RESUME"..HEAD -- docker/showcase scripts/lms apps/backend/scripts/lms-benchmark apps/lms packages/design-tokens .planning/workstreams/iam .planning/workstreams/lms .planning/workstreams/demo 'docs/contract-gaps/iam-*' 'docs/contract-gaps/lms-*'; } || fail protected-paths &&
```

Why the ruled copy is needed, measured: the frozen script, run as written, fails `GATE_STATIC segments` on `SEGMENT_MERGE 8d4b00c4`, the content-bringing merge E-5 rules on (`$S/18-19-static-frozen.dry.log`). Over the whole span, `owned-tests` would see lms's `lms-video-upload-body.unit.test.ts` and `protected-paths` would see 19 lms files, all brought by that merge. Segment 2 holds only lms's transport pin, and segment 1 nothing. The ruled copy's dry runs print `GATE_STATIC_PASSED` (before attempt 1, and again before attempt 2). The only merge after the resume base is `e60eb20c`, a no-op (E-7).

| Run | Log | Exit | Result |
|-----|-----|------|--------|
| Task 1 verify | `$S/18-19-T1.log` | 0 | vitest 6 files, 864 passed (1.5 s); `SERVED_NON_SCIM 171 PIN 171 RISK_TABLE_CALLED 6`; `import and export` 3 passed (48.8 s); performance 16 passed (1.6 min); eight `ROUTE_BYTES` lines within limits; clean tree |
| Task 1 tracer gate (the same verify again) | `$S/18-19-T1-tracer-gate.log` | 0 | the same counts: 864; 3 passed (48.7 s); 16 passed (1.6 min) |
| Task 2 verify | `$S/18-19-T2.log` | 0 | vitest 2 files, 29 passed (1.3 s); typecheck and style check clean; `import and export` 4 passed (51.6 s); clean tree |
| Task 3 gate, attempt 1 | `$S/18-19-T3.attempt1.log` | 1 | `GATE_STATIC_PASSED`; api:check, typecheck, style, lint passed; web 322 files, 9,379 passed; **Strapi 6,920 tests: 6,855 passed, 6 failed, 0 cancelled, 59 skipped (62.8 min)**. The chain stopped there, so Playwright did not run |
| Task 3 gate, attempt 2 | `$S/18-19-T3.log` | **0** | `GATE_STATIC_PASSED`; api:check, typecheck, style, lint passed; web 9,379 passed; Strapi 6,920 tests: 6,861 passed, 0 failed, 59 skipped (62.7 min); Playwright `E2E expected=357 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (49.9 min); eight `ROUTE_BYTES` lines within their limits; clean tree |

## The gate record (attempt 2, `$S/18-19-T3.log`, 2026-11-22T01:28:32Z to 03:22:31Z, `EXIT=0`)

The wrapper ran as one detached background run, from 2026-11-22T01:28:32Z to 03:22:31Z (1 h 54 min). The probe printed nothing (no `LISTENING`). The base `b33e46cb` was read from `18-01-SUMMARY.md`, and E-5's two-segment check passed (`PAUSE` `d93bd118`, `RESUME` `8d4b00c4`; `e60eb20c` the only merge after it, a no-op). `COVERAGE.md` was committed (`d53523a5`). `18-gate-static.sh` and `18-playwright-allow-list.json` were each present at the base, unchanged in every commit since, and equal in the working tree with carriage returns removed. Then `bash -c` of the ruled copy printed **`GATE_STATIC_PASSED`**.

**Every static group passed**, in the script's order. A group that fails prints `GATE_STATIC <group>` and stops the script, and the log holds none:

| Group | Result | Group | Result |
|---|---|---|---|
| `node` | passed | `route-budgets` | passed (no override added or raised) |
| `base` | passed | `contract-pins` | passed (iam and lms digests, bearer count 129) |
| `segments` (E-5's two segments) | passed | `closed-deltas` | passed |
| `records` | passed | `before-images` | passed (no `PHASE18_FIXTURE_SHAPE`, `PHASE18_BEFORE_DRIFT` or `PHASE18_AFTER_DRIFT`) |
| `amendments` | passed | `lms-fixed-inputs` | passed |
| `ui-spec-amendments` | passed | `owned-tests` (segments 1 and 2) | passed (exactly `lms-transport-identity.unit.test.ts`) |
| `residual-risk` | passed | `lms-count-scope` | passed (settings 133, served 171) |
| `glossary` | passed | `iam-paths` | passed |
| `direction` | passed | `protected-paths` (segments 1 and 2) | passed |
| `coverage` | passed | `showcase` | passed |
| `freeze` | passed (exactly the two approved schema files) | `pinned-specs` | passed |
| `generated-types` | passed (only `contentTypes.d.ts`, committed) | `e2e-helpers` | passed |
| `catalogue` | passed (the two copies byte-identical) | `boundaries` | passed |
| `migrations` | passed | `allow-list` | passed (empty; no `ALLOW_LIST_NOT_EMPTY`) |
| `keycloak-paths` | passed | `new-css` | passed |
| `keycloak-flags` | passed | `strapi-helper` | passed |
| `development-identity` | passed | `dependencies` | passed (no manifest, lockfile or workspace change) |

**Then, in order:**

| Step | Result | Against the base (form 9) |
|---|---|---|
| `api:check` (form 16) | passed; `schema.d.ts` unchanged | passed |
| typecheck, then the semantic-style check | passed | passed |
| lint | passed | passed |
| Web suite | 322 files, **9,379 passed** (39.7 s) | 289 files, 8,500 passed |
| Strapi suite, in full | **6,920 tests: 6,861 passed, 0 failed, 0 cancelled, 59 skipped (62.7 min)** | 6,641 tests: 6,582 passed, 0 failed, 59 skipped (61.2 min) |
| Full Playwright run (form 12), both projects, against the empty list | **`E2E expected=357 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`**, 357 passed, 40 skipped (49.9 min) | 355 tests: 315 passed, 0 failed, 0 flaky, 40 skipped (42.9 min) |
| Form 14's eight routes | all within their limits (below) | |
| The schema file's `update-index`, then form 4's clean tree | clean apart from ` M .planning/workstreams/csrm/.verification-ledger.json` | empty |

- **The full run's count.** It holds 357 passing tests, against 18-18's 352/0/0/40. The difference is this plan's four `import and export` tests plus the import route's `KEY_ROUTES` measurement (performance 15 → 16). The skipped 40 are unchanged.
- **The comparison.** It printed no `NOT_ALLOWED`, `ALLOW_LIST_STALE`, `ALLOW_LIST_GREW`, `RUN_ERRORS` or `NO_TEST_PASSED`.
- **The lag at 150 risks** (`risk-table-performance.spec.ts`, `✓ 319 [desktop] … 150 risks at 1440 in comfortable density stay within the lag thresholds`, 7.6 s; `apps/csrm/.tmp/performance/risk-table-150.json`, measured 2026-11-22T03:12:36Z, chromium 145.0.7632.6, 1440 × 900, three samples):

  | Measure | Measured | Threshold |
  |---|---|---|
  | Interaction p75 | 24 ms | 100 |
  | Interaction max | 40 ms | 200 |
  | Longest frame | 0 ms | 100 |
  | Frames over 50 ms | 0 | at most 2 |

  It recorded no breach.

Every `ROUTE_BYTES` line of the gate, verbatim, and none reads `HEADROOM_FAIL`:

```
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 270623
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 283201
ROUTE_BYTES /app as the Requestor: 234361
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 412921
ROUTE_BYTES /app/assessments/{documentId} as the Requestor: 284394
ROUTE_BYTES /app/assessments/{documentId}/history as the Requestor: 241481
ROUTE_BYTES /app/review/assessments/{documentId}/risks as the Security Analyst: 299207
ROUTE_BYTES /app/review/assessments/{documentId}/risks/import as the Security Analyst: 259274
```

Headroom at the gate:
- the Risks route, 793 bytes (299,207 of 300,000);
- the import route, 40,726;
- the Overview, 42,079 of 455,000;
- `/app/requests/{documentId}`, 16,799;
- `/app/risks/{documentId}`, 24,377 of 295,000.

**lms's transport counts** at the base and at the end: settings 133 → 133, non-SCIM served 161 → 171. They are pinned in `lms-transport-identity.unit.test.ts`, the one lms-owned test that changed, and proved by the `owned-tests` and `lms-count-scope` groups.

**`git status --short` at the end of the gate:** ` M .planning/workstreams/csrm/.verification-ledger.json` only. The ledger was never staged.

The log holds none of the forbidden tokens, each counted at 0: `GATE_STATIC `, `SEGMENT_MERGE`, `PHASE18_FIXTURE_SHAPE`, `PHASE18_BEFORE_DRIFT`, `PHASE18_AFTER_DRIFT`, `ALLOW_LIST_NOT_EMPTY`, `HEADROOM_FAIL` and `LISTENING`.

## Gate attempt 1: six static guards, fixed at their source plans

The full Strapi suite ran six guards that 18-06, 18-07, 18-09 and 18-10's targeted lists (form 6) never reached. Each failed on Phase 18 code those plans added; none failed on 18-19's code. Each failing guard was read in full and reproduced read-only (a scratch copy in `$S/diag`, or the compiled `.tmp/tests-dist` filtered to its name) while attempt 1 was still running. Each fix was applied only after attempt 1's `EXIT=` line, through the guard's own reviewed mechanism, and each fix is the change its rule asks for, not a weakening:
1. **`assessment-workflow.unit`: "Risk parser rejects invalid ratings, …" (18-06).** Since `bf0f151b` (D-20) the parser passes the six scale fields as sent to the one rule. So `{ inherentRating: "Very High" }` and `{ residualRating: "low" }` no longer throw there. The test now asserts both the pass-through and the rule's `SCALE_VALUE_INVALID` for each (`validateWritableRiskFields`). The refusal stays proven: risk-scale-rules :85 also proves the 400 and that nothing is written. `a6066863`.
2. **`acceptance-rounds.integration`: "static: every served mutating handler … is in the lock's inventory or named with why it is not" (18-07, 18-09).** Five `csrm-assessment.risk-table.*` handlers were unclassified:
   - `saveRiskChanges` joins `LOCKED_ROUTES`. The round-1 loop proves it answers 409 `ACCEPTANCE_ROUND_OPEN` and writes nothing (`34bc0fd1`).
   - `previewRiskImport` and `commitRiskImport` go into a new `LOCKED_IN_THEIR_OWN_SUITE` (decision 11), each naming risk-import :303's acceptance-round test. The static test checks that this test still exists.
   - `downloadRiskImportErrorReport` (it neither consults the lock nor writes) and `exportRiskTable` (exports are allowed at any stage, D-24; risk-table-export :136) join `NOT_LOCKED_ROUTES` with their reasons (`ba588b72`).
3. **`active-risk-readers.unit`: "every Strapi reader of Risks applies the active-risk rule or is an exempt reader with a reason" (18-07, 18-09).** It flagged four unruled sites: `risk-changes.ts` :332, :387 and :403, and `risk-import-workflow.ts` :140. Each reads withdrawn Risks by design:
   - the named Risks are read so that a withdrawn one is `RISK_WITHDRAWN`, not missing;
   - the rows just written are projected;
   - the 1,000-risk bound counts every stored Risk, as the analyst detail's bounded read does;
   - the import marks each Risk withdrawn through `isActiveRisk`, so a row naming one is refused as not active.

   Applying the rule would change approved refusals. So both files are exempt readers, with written reasons and exact site counts (3 and 1); the guard's stale-exemption test keeps those counts exact.
4. **`assessment-workflow.unit`: "every caller of withMutableAssessmentMutation … passes editDescriptor" (18-07).** `csrm/risk-table/risk-changes.ts` is the wrapper's tenth caller. It passes `editDescriptor`, so the rule held, but the pinned caller map lacked it. `34bc0fd1`.
5. **`contest-points-static.unit`: "every file that names or imports a contest type is pinned …" (18-09).** `risk-table-export-workflow.ts` reads the points through `loadContestPointsForAssessment` for its `Contest points` column, with no operation of its own. It is now pinned with `[]`. `ba588b72`.
6. **`iam-write-discipline.unit`: "production src writes IdamBox users only through the Document Service" (18-10; iam-owned, so not editable).**
   - **The cause.** `saved-views.ts`'s owner lock used `strapi.db.queryBuilder(USER_UID)…forUpdate()`, a helper iam's guard cannot resolve.
   - **The fix.** The lock is now `SELECT id FROM idambox_users WHERE document_id = ? FOR UPDATE` through `trx.raw`, on PostgreSQL only. The guard strips `FOR UPDATE` before looking for write verbs, and csrm's `eligible-person.ts` already reads `idambox_users` through raw SQL.
   - **Why the behaviour is unchanged.** knex 3.0.1 compiles `forUpdate` to nothing on SQLite ("The locks are not applicable in SQLite3"), so the old code was a plain read there. Postgres takes the same row lock as before.
   - `4163b5af`; decision 12.

Verification of the fixes before attempt 2:
- `grading:build`, the maintenance-switch check, `tsc` and `tsc -p tests` passed (`$S/18-19-fix-build.log`).
- The four unit files: 98 tests, 98 passed, 0 failed (19.9 s; `$S/18-19-fix-unit.log`), iam's guard on the real tree among them.
- The three integration files (`acceptance-rounds`, `saved-views`, `risk-import`): 36 passed, 0 failed (58.2 s; `$S/18-19-fix-integration.log`). That run shows `POST …/risk_changes … 409` in the locked loop.
- The fixes were committed one per owning plan by replaying the same exact-replace scripts (`$S/18-19-fix-1806.js`, `-1807.js`, `-1809.js`) from HEAD.
- The committed test files compile byte-identically to the tested build's JS (`cmp` on all four), and `saved-views.ts` is byte-identical to its tested copy.

The ruled static script printed `GATE_STATIC_PASSED` again on the fixed tree before attempt 2.

## Assertion counts (base `3ef397e1` → now, `expect(` calls)

| File | Assertions | Tests |
|---|---|---|
| `e2e/risk-table.spec.ts` | 407 → 463 | 35 → 39 |
| `e2e/performance.spec.ts` | 10 → 10 | the `KEY_ROUTES` entry only |
| `risk-import-flow.test.tsx` (new) | 0 → 27 | 7 |
| `risk-table-actions.test.ts` | 53 → 68 | |
| `risk-table-keyboard.test.tsx` | 69 → 78 | |
| `server-client.test.ts` | 101 → 104 | |
| `contract-response-parity.test.ts` | 263 → 268 | |
| `route-skip-links.test.tsx` | 8 → 8 | one path moved between cases |

The four Strapi test files gain assertions only: the parser test keeps all ten of its other cases and adds four. The Playwright allow-list is untouched and stays empty. `18-gate-static.sh`, the allow-list and `playwright.config.ts` were not edited.

## Suite runs

| Run | Log | Result |
|---|---|---|
| Unit, Task 1's areas | `$S/18-19-T1-unit.log` | 2,773 passed, plus one suite that failed to load; fixed by a mock (deviation 4) |
| Full web suite before Task 1's commit | `$S/18-19-T1-web.log` | 322 files, 9,358 passed (39.4 s; base 9,322) |
| `served-operations:write` | `$S/18-19-T1-served.log` | `EXIT=0`, 0 failed, 1 skipped (19 s); only `webCallers` and `generatedAt` changed |
| E-1 scratch runs | `$S/18-19-E1-T1.attempt1.log`, `$S/18-19-E1-T1.log`, `$S/18-19-E1-T2.log` | bytes in the table below; the last passed 20 of 20 |
| Task 2 RED (4 files) | `$S/18-19-T2-red.log` | 8 failed, 163 passed |
| Task 2 GREEN (4 files) | `$S/18-19-T2-green.log` | 1 failed (a test query; deviation 5), then 12 of 12 |
| Full web suite after GREEN | `$S/18-19-T2-web.log` | 322 files, 9,379 passed (39.7 s); its first run (`.attempt1.log`) had 1 failure, the copy guard reading the review line as a template, fixed before the commit |
| Gate attempt 1, Strapi in full | `$S/18-19-T3.attempt1.log` | 6,920 tests: 6,855 passed, **6 failed**, 0 cancelled, 59 skipped; 62.8 min |
| Fixes: unit (4 files) | `$S/18-19-fix-unit.log` | 98 passed, 0 failed (19.9 s) |
| Fixes: integration (3 files) | `$S/18-19-fix-integration.log` | 36 passed, 0 failed (58.2 s) |
| Gate attempt 2 | `$S/18-19-T3.log` | see the gate record |

Against the base's 6,641 Strapi tests (6,582 passed, 59 skipped), attempt 1 ran 6,920: Phase 18's backend tests, plus the merges' lms tests in the merge segment.

## Route bytes (limit)

| Route | E-1 before T1 (attempt 1) | E-1 before T1 | T1 verify | Tracer gate | E-1 before T2 GREEN | Gate (attempt 2) |
|---|---|---|---|---|---|---|
| Risks (300,000) | 298,797 | 298,795 | 298,802 | 298,797 | 299,215 | **299,207** |
| **Import (300,000; new)** | 256,705 | 256,708 | 256,710 | 256,709 | 259,268 | **259,274** |
| Overview (455,000) | 412,227 | 412,222 | 412,235 | 412,226 | 412,928 | 412,921 |
| `/app/requests/{documentId}` (300,000) | 283,199 | 283,200 | 283,205 | 283,205 | 283,197 | 283,201 |
| `/app` (300,000) | 234,362 | 234,361 | 234,363 | 234,361 | 234,360 | 234,361 |
| `/app/assessments/{documentId}` (300,000) | 284,378 | 284,379 | 284,371 | 284,376 | 284,392 | 284,394 |
| `/history` (300,000) | 241,483 | 241,482 | 241,483 | 241,481 | 241,481 | 241,481 |
| `/app/risks/{documentId}` (295,000) | 270,624 | 270,619 | 270,625 | 270,621 | 270,622 | 270,623 |
| `/app/risks` (E-1) | 296,512 | 296,511 | — | — | 296,510 | — |

## Decisions (executor decisions, pending the pilot's confirmation)

1. **`openOnMount` on 19-06's `ExportButton`.** It is the on-demand path that fits the Risks route's 1,543 bytes. The header shows a same-looking placeholder whose press loads the real button and opens it; a hover or focus only fetches the code. If the code fails to load, S1's `We couldn’t create the file.` toast appears with `Try again`, as FE4-12 asks.
2. **`ExportDialog` gains `pageColumns`, `records` and `note`, and `scope` now applies to a list view too.** This is additive and loads on demand on every route.
3. **`viewName` is sent only while the view is unmodified,** so a changed view reads `Unsaved view` on the About sheet. The scope sentence still names the base view, `, with your changes to it`.
4. **Export's total is the saved risks the view shows,** with new rows left out (D-24).
5. **`History` in the Risks header.** The Risks route places `History`, `Import`, `Export`, so `History` still shows once there. On phones only `History` stays in the header; Export and Import move to the toolbar row and `More`.
6. **The import route's states.**
   - A read failure shows the shared error state with amendment 9's `the risks`, and its retry reloads the import route.
   - A read-only table shows X3's round or release line, or for the named-analyst reasons X1's line, with `Open risks`.
7. **The import measurement resolves from the seeded in-review `ASM-E2E-P7-MUTABLE-001`,** populated by the `Table` group.
8. **The flow's wording.**
   - The guidance table's `Also accepted as` lists the API name and the aliases.
   - Row keys read `{risk number} · {control number}`.
   - The table and preview names are `{Risk|Mitigation control} columns in the file` and `… import preview`.
   - `Return to {plural}` reads `Return to risks`, the approved template instantiated.
   - An empty value reads `Not set`.
9. **An import's `ASSESSMENT_RISK_LIMIT` refusal reads only X1's first sentence,** `An assessment holds at most 1,000 risks.`, since an import cannot count the rows to remove.
10. **The shortcuts dialog's cells are §2.5's words.** The doc references `(§3.6)` and `(§3.3)` are dropped, and the cell-menu and column-menu rows are shortened to `The cell menu` and `The column menu`. The dialog has no description.
11. **The import's preview and commit are "locked in their own suite"** in the acceptance round's lock inventory, not in its JSON loop:
    - Each takes a multipart file, and the commit checks its confirmation and preview record before the lock. A JSON request with a placeholder digest would therefore read `IMPORT_REVIEW_EXPIRED`, never reaching the lock.
    - risk-import :303 already proves both refused 409 `ACCEPTANCE_ROUND_OPEN`, deep-equal, with an acceptance round open.
    - The static test now checks that this test still exists, so the classification fails closed if the proof is removed.
    - Putting them under `NOT_LOCKED_ROUTES` would have been false.
12. **Saved views' owner lock is a raw `SELECT … FOR UPDATE` on PostgreSQL only.**
    - It takes the same row lock as before on Postgres. On SQLite knex never emitted a lock, so the plain read there is dropped.
    - It keeps `FOR UPDATE`, not lms's `FOR NO KEY UPDATE`: the iam guard reads `NO KEY UPDATE` as a write verb, and 18-10's lock mode stays unchanged.
    - The table name `idambox_users` is written literally, as `eligible-person.ts` does.
13. **The exemptions' reasons cite the analyst detail's bounded read** (`loadAnalystAssessmentRiskDetails`, already exempt) for the 1,000-risk bound counting withdrawn Risks: that is the existing reader that counts every stored Risk. The single-risk create's own count was not re-traced.

## Deviations from Plan

### Auto-fixed Issues

1. **[Rule 3 - Blocking] The shared X-19 pieces moved out of the Administration flow.** `ImportFileField` and `RefusalLines` moved to `features/administration/import-file-field.tsx`, and `VALUE_RULES`, `IMPORT_FILE_HINT`, `ERROR_REPORT_LINE` and `reportToastBody` to `import-flow-copy.ts`. `import-flow-rules.ts` re-exports them, and `csv-import-flow.tsx` imports the field. This keeps the risk flow from loading the Administration rules and the 48 KB vocabulary JSON. Neither file is in the plan's list.
2. **[Rule 2 - Critical] The drift count.** `lib/api/transport/server-client.ts` gains `driftedRiskNumbers`, closed and bounded at 1 to 1,000 strings of at most 255 characters, beside a 409 `RISK_IMPORT_DRIFTED` only. Its test is in `server-client.test.ts`. The module is server-only, so no route's bytes change. Neither file is in the plan's list.
3. **[Rule 1 - Bug] The spec, before the first commit.** The fixture first held 1 risk (`withdrawDraftRisks` without `add`); it now uses `add: 3`. Keyboard entry into the grid now retries until the grid answers (`toPass`). The unsaved marker is asserted on its cell, because the row carries a second marker.
4. **[Rule 3 - Blocking] A test mock.** `risk-table-actions.test.ts` mocks `lib/time/viewer-time-zone` (server-only), which the new actions import.
5. **[Rule 1 - Bug] The import route's skip link** (18-18 finding 6). `RouteSkipLinks` showed `Skip to risks` (to `#risks-grid`) on `/risks/import`, which has no grid. The regex is now `/risks/?$`, and the test moves `/risks/import` into "renders nothing elsewhere". This was test-first: the test failed, then passed, and both changes are in `3c20a59e`.
6. **[Rule 1 / Rule 3] The gate's six static-guard failures (attempt 1)**, fixed at their source plans in four commits and the gate rerun from scratch (see "Gate attempt 1" above). Each fix is a test-only reviewed entry, except 18-10's owner lock, the only source change. None touches an iam- or lms-owned test, the contract, a route, a content type or the frozen gate files.

### Other deviations

- **A test correction inside GREEN.** The `?` test reads the grid with `hidden: true` while the modal hides the page. What it proves is unchanged: the dialog opens and no cell editor opens.
- **The parity guard's generator ignores patterns and `format: uuid`.** So `previewDigest`, `resultToken` and `batchId` parse as strings (`batchId` as the save's own does), and an issue's `code` as a string of at most 80. The actions check the token's published `^sha256:[a-f0-9]{64}$` before sending it back.
- **`IMPORT_PREVIEW_CHANGED` is not a listed `ConflictReason`.** A commit's 409 for a changed file therefore reads `The selected file no longer matches the reviewed preview.` (19's approved line), and `IMPORT_REVIEW_EXPIRED` reads S3's `review-expired`.
- **The e2e RED was not run on its own.** The two new e2e steps (drift and the controls workbook) were first run against the GREEN tree in the E-1 scratch run, where they passed. Five of Task 2's unit RED tests passed at RED, because Task 1's tracer had already built those states:
  - the Table choice;
  - the controls table;
  - the confirm sentence without a review;
  - a round's refusal in place;
  - the round, 403/404, S2 and S3 action mappings.
- **The fix commits are `fix(18-0x)` commits on test files (and one source file),** named for the plan that owns the gap, as the plan's "fixed at its source in the plan that owns the file, in a following commit" asks. Their RED is the gate's attempt 1 log. Each intermediate commit was not verified alone, because the guards fail until all four land; the final tree was.

## Findings for the pilot

1. **The Risks route has 785 bytes left** (299,215 at Task 2; **299,207** at the gate). The shortcuts pill, its `?` handler and the `Keyboard` icon cost about 420 bytes. Every later addition to `risk-table.tsx` needs on-demand loading or an offsetting cut.
2. **The import route grew by 2,559 bytes at Task 2,** to 259,268, when the model began importing `risk-table-refusal-copy.ts` for X3's row line. It is well within 300,000.
3. **Approved copy reads awkwardly in two places.**
   - §9.2's note says `Your 1 unsaved change aren’t in the file.` with one change. It is verbatim from the UI-SPEC, and a singular form needs an amendment.
   - The unknown-outcome line reuses 06's `… Check the collection before trying again.`, since no risk-worded form is approved.
4. **The copy guard's strict list excludes `keyboard-shortcuts-dialog.tsx`,** because the plan doesn't list it. §2.5's cells are table text, not backticked, so the strict guard would not admit them. The dialog sits under `src/features/risk-table`, which the general guard reads.
5. **Form 6's targeted Strapi lists let six static guards drift through 18-06 to 18-10** (gate attempt 1). Phase 18's mid-phase lists always named `served-operations`, `authorization-matrix` and `contract-catalogue`, but not the repository-wide static guards. These were `acceptance-rounds`' handler inventory, `active-risk-readers`, the wrapper's caller pin, the contest pins and iam's write discipline. A later phase could add those five to every targeted list that touches `apps/backend/src`.
6. **lms's transport counts** at the base and at the end: settings 133 → 133, non-SCIM served 161 → 171 (the gate's `lms-count-scope` group, and Task 1's `SERVED_NON_SCIM 171 PIN 171`), for the pilot to carry to lms.
7. **18-10's lock mode.** `FOR UPDATE` on the IdamBox User row also blocks the `FOR KEY SHARE` locks that Postgres foreign-key checks take while the saved-view transaction is open. lms uses `FOR NO KEY UPDATE` for that reason. The transaction is short, and the mode is unchanged from 18-10. Moving to `NO KEY UPDATE` would need iam's guard to admit that phrase, which is an iam change.

## TDD Gate Compliance

- **Task 2** has its RED `test(18-19)` commit `37a4864b` before its GREEN `feat(18-19)` commit `dad48718`. The RED failed when run (8 failed; `$S/18-19-T2-red.log`).
- **Task 1** is the tracer: `feat(18-19)` `3c20a59e`, then `test(18-19)` `2d05cbec`, which commits the `KEY_ROUTES` entry alone, as the plan orders. The skip-link fix inside it was test-first.
- **The four fix commits' RED** is gate attempt 1 (`$S/18-19-T3.attempt1.log`: 6 failed). Their GREEN is the targeted runs (98 and 36 passed), then attempt 2.

## Deferred Issues

None.

## Known Stubs

None.

## Threat Flags

None new:
- The import route and Export call only 18-09's served operations through the typed layer (T-18-48, T-18-49).
- The import route is in `KEY_ROUTES` at 300,000 with no override (T-18-87).
- The gate's integrity proof ran as written before the ruled copy (T-18-86).
- 18-10's lock change keeps the same row lock on Postgres and adds no write path for users; iam's write discipline now passes.

## Self-Check: PASSED

Every created file listed under key-files exists, and every commit above (`3c20a59e`, `2d05cbec`, `37a4864b`, `dad48718`, `d53523a5`, `a6066863`, `34bc0fd1`, `ba588b72`, `4163b5af`) is in the history. Gate attempt 2 ended `EXIT=0` with the tree clean apart from the never-staged ledger.
