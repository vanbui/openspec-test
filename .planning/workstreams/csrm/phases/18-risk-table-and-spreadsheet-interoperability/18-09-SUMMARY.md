---
phase: 18-risk-table-and-spreadsheet-interoperability
plan: 09
subsystem: backend (the risk import's four operations and the risk table export, served, granted and proven over HTTP; the contract chain) and web (the regenerated client and the copy guard's approved copy)
tags: [risk-import, risk-export, bulk-core, drift, served-operations, catalogue, authorization-matrix, lms-pins, tdd]
status: complete
requires: ["18-07", "18-08"]
provides:
  - "CSRM_RISK_TABLE_OPERATIONS.previewRiskImport, .commitRiskImport, .downloadRiskImportTemplate, .downloadRiskImportErrorReport, .exportRiskTable; their routes (routes/risk-table.ts, 6 routes) and handlers (controllers/risk-table.ts)"
  - "services/risk-import-workflow.ts: previewRiskImport, commitRiskImport, riskImportTemplate, riskImportErrorReport, riskImportStateOf, RISK_IMPORT_TABLE_SEGMENTS, RiskImportConfirmationError"
  - "services/risk-table-export-workflow.ts: exportRiskTableView, parseExportRequest"
  - "saveRiskChanges option assertBeforeWrite; response-rounds.ts loadUndecidedResponseCountsByRisk; eligible-person.ts findEligiblePeopleNamed"
  - "ImportSecurityEvent.subject (an assessment's import names it); administration-workflow.ts exports readImportUpload"
  - "Spec paths for the five operations; components RiskImportPreviewRequest, RiskImportCommitRequest, RiskImportPreviewResponse, RiskImportCommitResponse, RiskImportDriftedErrorResponse, RiskTableExportRequest"
  - "function.risk_table.import_api (.api.01 to .api.04) and function.risk_table.export_api (.api.01), API-only, role.security_analyst only, in both catalogue copies and design note 18"
  - "tests: risk-import.integration.test.ts (13), risk-table-export.integration.test.ts (5); five matrix rows with their variants"
affects: ["18-10", "18-13", "18-14", "18-19"]
tech-stack:
  added: []
  patterns:
    - "An import commit is 18-07's one bulk act with source import, its body built from Strapi's own preview record and its drift decided under the assessment's lock by a hook the core calls right after it reads the named risks"
    - "The preview's lookups are read before the rows are classified (each distinct name, record or control number the file's cells hold), so 18-08's classification stays pure"
    - "The export reads the analyst assessment read through the detail's own loaders and projection, so the file never holds what the analyst could not read there"
key-files:
  created:
    - apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts
    - apps/backend/src/api/csrm-assessment/services/risk-table-export-workflow.ts
    - apps/backend/tests/risk-import.integration.test.ts
    - apps/backend/tests/risk-table-export.integration.test.ts
  modified:
    - apps/backend/src/csrm/risk-table/risk-changes.ts
    - apps/backend/src/api/csrm-assessment/operations.ts
    - apps/backend/src/api/csrm-assessment/routes/risk-table.ts
    - apps/backend/src/api/csrm-assessment/controllers/risk-table.ts
    - apps/backend/src/api/csrm-assessment/services/response-rounds.ts
    - apps/backend/src/api/csrm-administration/services/administration-workflow.ts
    - apps/backend/src/csrm/audit/security-event-log.ts
    - apps/backend/src/csrm/people/eligible-person.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - docs/references/specification.json
    - docs/references/served-operations.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/lib/performance/approved-copy/18-UI-SPEC.md
    - apps/csrm/src/lib/performance/approved-copy/README.md
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/authorization-matrix.integration.test.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/lms-transport-identity.unit.test.ts
decisions:
  - "18-09: the import's refusals are served in the AssessmentWorkflowErrorResponse envelope with details.reason (INVALID_IMPORT_FILE, INVALID_IMPORT_CONFIRMATION, INVALID_IMPORT_ERROR_REPORT, IMPORT_PREVIEW_CHANGED, IMPORT_REVIEW_EXPIRED, RISK_IMPORT_DRIFTED, the file refusals), one envelope for every operation of the risk table, and no reason joins the closed vocabulary"
  - "18-09: the preview's people lookup admits eligible people only, by exact display name (findEligiblePeopleNamed, Strapi's $eqi, never a LIKE pattern); the owner-specific rules stay the bulk core's at the commit"
  - "18-09: the export reads the analyst assessment read through getAssessment's own loaders and projectAnalystAssessmentDetail, and its literal joins the analyst exports' human-only set (their refusal words) and SERVICE_IDENTITY_REFUSED_OPERATIONS, with the assessment read as underlyingRead"
  - "18-09: import.committed names the assessment as an optional subject, written only when present, so the reference-list lines are byte-identical; ambiguous and skipped are 0"
  - "18-09: the interface copy guard reads web modules only, so it does not cover the served files; the guard's checked-in 18-UI-SPEC copy is refreshed with amendments 16 and 17 under amendment 7's rule"
metrics:
  duration: 52min (2026-11-21T01:55:50Z to 02:47Z wall-clock, to this SUMMARY)
  completed: 2026-11-21
actuals:
  tokens: 137195
  tasks: 3
  commits: 5
---

# Phase 18 Plan 09: The risk import and the current-view export, served over HTTP Summary

**A human Security Analyst now previews a CSV or XLSX of an assessment's risks or mitigation controls, commits the valid rows as one act through 18-07's bulk core (source `import`, one batch id, drift refused under the lock, one `import.committed` line, a standing review withdrawn as `import-committed`), downloads the templates and error reports, and exports the table's current view at any stage; five operations, granted to `role.security_analyst` only, human-only, every caller stated in the matrix.**

## Commits (branch `csrm`)

| SHA | Gate | Subject |
| --- | --- | --- |
| `3465e044` | RED | test(18-09): pin a risks import over HTTP |
| `cfc351a2` | GREEN (tracer) | feat(18-09): import risks and mitigation controls through a preview and one commit |
| `59d15385` | RED (passed on Task 1's handlers) | test(18-09): pin every import refusal, drift and the round trip |
| `605bb702` | RED | test(18-09): pin the risk table export in the API |
| `01de0f3c` | GREEN | feat(18-09): export the risk table's current view |

- **Task 1's RED** failed as planned (`$S/18-09-T1-red.log`, 282 tests: 268 passed, 14 failed): the six import tests, the four unserved matrix rows, the two matrix checks that follow from them, and the delta's presence and note 18.
- **Task 2's tests passed on Task 1's handlers.** The first run (`-T2-red.log`) failed two cases, both test defects: a control fixture without its `framework`, and a CSV assertion that ignored the writer's quoted cells. Once fixed (`-T2-red3.log`, 13 of 13), every refusal, drift, cap, controls-sheet and round-trip case passed. So Task 2 has no `fix(18-09)` commit, as 18-07's Task 2 had none (`15f15a3a`).
- **Task 3's RED** failed as planned (`-T3-red.log`, 282 tests: 272 passed, 10 failed).

## What was built

**The core hook (D-23).** `saveRiskChanges` takes `assertBeforeWrite(loaded)`. The core calls it inside the transaction, right after step 3 reads the named risks (control implementations populated), before any other refusal. The import's drift check therefore runs under the lock, and a withdrawn or deleted target is drift, never `RISK_WITHDRAWN` or 404.

**The preview** (`POST …/risk_imports/{table}/preview`, multipart `file`, `timeZone?`):
- The analyst scope comes first, then the path's table (`risks` or `mitigation_controls`, else 404) and the assessment (404).
- The one guard runs for the actor, with both round facts and the risks' actor facts (409 with its reason).
- Then Phase 19's upload reader (`readImportUpload`, now exported, not copied) and `readImportFile` with the table's sheet name.
- Then the headers and the lookups. Each distinct person, record and control number in the file's cells is read once: eligible people by exact display name, Risk Types, Information Systems and Information Assets by name, controls by number, all case-insensitive, with two matches read as "many".
- Then 18-08's `classifyRiskImport`, and the record is kept with the upload's SHA-256.
- The response is 200 `{ data: { previewDigest, fileName, table, summary, rows, warnings, notes, limits } }`. Each row gives `rowNumber`, `state`, `riskId`, `riskNumber`, `controlNumber`, `changes` and `issues`; the record's facts (each `updatedAt`, the implementation id) stay in Strapi.

**The commit** (multipart `file`, `previewDigest`, `confirmed: "true"`):
- An unconfirmed commit is 400 `INVALID_IMPORT_CONFIRMATION`.
- The record, scoped to this actor, assessment and table, gives 409 `IMPORT_REVIEW_EXPIRED`. Its digest gives 409 `IMPORT_PREVIEW_CHANGED`, which leaves the record live.
- Then `saveRiskChanges` runs with `riskImportChangesBody(record)`, source `import` and the drift hook, so drift is 409 `RISK_IMPORT_DRIFTED` with `details.driftedRiskNumbers`. A `RISK_CHANGES_CONFLICT` from the core becomes `RISK_IMPORT_DRIFTED`, naming its risks' numbers.
- Then the result record, and one `import.committed` line: collection `assessment-risks` or `assessment-mitigation-controls`, the file's name and digest, the format, the counts, the subject `{ kind: "risk-assessment", documentId }`, and never a cell value.
- The response is 200 `{ data: { resultToken, batchId, counts: { created, updated, unchanged, rejected } } }`.
- The core's transition and descriptor are 18-07's. A commit that changes something withdraws a standing review as `import-committed`, naming its first changed risk. A commit that changes nothing withdraws nothing.

**The template and the error report:**
- The template takes `?format=csv|xlsx` and nothing else (400). It checks that the assessment exists (404), and serves 18-08's file with no event.
- The error report accepts only `previewDigest`, `resultToken` and `timeZone` (400 `INVALID_IMPORT_ERROR_REPORT`). It needs the assessment (404) and the upload, and serves 18-08's file with `X-CSRM-Row-Count` and no event.

**The export** (`POST …/risks/export`, JSON `RiskTableExportRequest`):
- The body is parsed first (18-08's closed parser); a refusal writes one `export.refused` line (`INVALID_QUERY`, subject the assessment), then 400.
- Then the analyst read of the assessment (404 when absent), through `getAssessment`'s own loaders: `ASSESSMENT_DETAIL_QUERY`, `loadAnalystAssessmentRiskDetails`, the owner labels, the AI lookups, the acceptance and response-stage facts, the contest points and the guard's mode. They pass into `projectAnalystAssessmentDetail`, whose `risks` are the rows.
- The markers (F-W8):
  - `contestByRisk`: `projectContestFacts({ points, riskIds })`'s `byRisk`, open plus answered;
  - `undecidedResponsesByRisk`: the new `loadUndecidedResponseCountsByRisk`, which shares `loadResponseDecisionFacts`'s one filter (now a private `loadUndecidedResponseItems` that both read);
  - `aiValuesToConfirm`: from each risk's `aiProvenance.outstanding` in the projection;
  - people's and records' names: from the populated relations the read loaded.
- Then `buildRiskTableExport` and `sendExportFile`. The route names `underlyingRead: "GET:/api/v1/risk_assessments/{assessmentId}"`.

**Grants:**
- The four import literals join `RISK_TABLE_OPERATIONS`, so they are human-only and refuse with 18-07's sentence.
- The export literal joins `HUMAN_ONLY_EXPORT_OPERATIONS`, so it is human-only and refuses in the analyst exports' words, and it joins `SERVICE_IDENTITY_REFUSED_OPERATIONS`.
- Both Functions are in the docs catalogue, then the byte-identical bootstrap copy (`cmp` clean in every verify). Design note 18 now reads `…: function.risk_table.changes_api, function.risk_table.import_api, function.risk_table.export_api.`
- The matrix's mirrors match the policy, and the count pin reads `61 + insightOperations.size`, with "18-09 to 60 (importing risk table rows) and to 61 (exporting the risk table view)".

**The matrix (F-W7).**
- Five rows, each stating all seven callers: `{ ...humanAnalystOnly(200), noToken: 401 }`. The analyst's success is cited (`provenBy`) to the test in which Bob and the second human analyst act.
- Each row has a refusal variant (Task 2 and Task 3): a multipart body without a file, a template without its format, an export body with an unknown key. Each is 400 for the analyst and 403 for everyone else.

## Verifies

Each `<automated>` was extracted byte for byte (`$S/18-09-make-verifies-e5.js`) into `$S/18-09-T<k>-verify.plan.sh`, copied to `-verify.sh`, and run detached on the committed tree.

| Run | Exit | Counts | Duration |
| --- | --- | --- | --- |
| `served-operations:write`, Task 1 (`$S/18-09-T1-served.log`) | 0 | 1 skipped (the writer's own) | 17.8 s |
| Task 1 verify (`$S/18-09-T1.log`) | 0 | 314 passed, 0 failed, 0 skipped (form 6's six files, the lms contract file on the committed tree) | 97.6 s (wall 1.7 min) |
| Task 1 tracer gate rerun (`-T1-tracer-gate.log`) | 0 | 314 passed, 0 failed, 0 skipped | 98.1 s |
| Task 2 verify (`-T2.log`) | 0 | 245 passed, 0 failed, 0 skipped | 67.9 s |
| `served-operations:write`, Task 3 (`-T3-served.log`) | 0 | 1 skipped (the writer's own) | 17.9 s |
| Task 3 verify (`-T3.log`) | 0 | Form 6's 18-09 list: 327 passed, 0 failed, 0 skipped | 121.4 s (wall 2.2 min) |

Task 1's checks also passed: the base, `api:check`, `cmp`, 5 strategy literals, `assertBeforeWrite` named 4 times, the count pin at 60 with its sentence, every delta key, the frozen pins, the earlier deltas unchanged, form 8 at served +5 and settings +0, and the clean tree. Task 3's checks passed too: 6 strategy literals, `risks/export` named 4 times, the pin at 61, form 8 at served +6 and settings +0.

The tracer gate: auto mode is off (`workflow.auto_advance` and `_auto_chain_active` both false), and the pilot's brief stops only at its own stops. So I reran the tracer's verify end to end, as 18-02 to 18-08 did, and continued.

**Ruling E-5's substitution.**
- Tasks 1 and 3 each carry form 5's tolerant `segments` text twice: one base read opens the verify and one opens the lms scope check. Each occurrence was replaced by an exact node string replace of `$S/merge3/old-segments.txt` (306 bytes) with `$S/merge3/new-segments.txt` (1,219 bytes), after a check that the new text is ruling E-5's quoted line.
  - Task 1: plan sha256 `9921f23c5d01456a`, copy `546eb606dde1eb37`.
  - Task 3: plan `26ff806b3f1bfef6`, copy `2c02eff8ca4845e7`.
- Task 2 reads no base and carries none, so it needed no substitution. Its split diff is empty, and its copy equals its plan (`bd9cdda2b70f2366`).
- The split diffs (`$S/18-09-T1-ruling-E5.diff`, `-T3-`) show only that change. Each holds the same hunk twice (at `19c19`, `21c21`, `22a23,44` and at `83c105`, `85c107`, `86a109,130`), proven equal by `cmp`, and Task 3's text is identical to Task 1's. The first occurrence, verbatim:

```diff
19c19
< MR="$(git rev-list --merges "$BASE"..HEAD)"
---
> PAUSE=$(grep -oE '^PHASE_18_PAUSE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
21c21
< ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P"
---
> test -n "$PAUSE"
22a23,44
> git cat-file -e "$PAUSE^{commit}"
> &&
> RESUME=$(grep -oE '^PHASE_18_RESUME_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-PLAN-CHECK.md | cut -d= -f2 | head -n 1)
> &&
> test -n "$RESUME"
> &&
> git cat-file -e "$RESUME^{commit}"
> &&
> git merge-base --is-ancestor "$BASE" "$PAUSE"
> &&
> test -z "$(git rev-list --merges "$BASE".."$PAUSE")"
> &&
> test "$(git rev-parse "$RESUME^1")" = "$(git rev-parse "$PAUSE")"
> &&
> test -z "$(git diff --name-only "$PAUSE" "$RESUME" -- | grep -v -E '^(\.planning/workstreams/lms/|apps/backend/src/middlewares/lms-video-upload-body\.ts$|apps/backend/tests/lms-video-upload-body\.unit\.test\.ts$)')"
> &&
> git merge-base --is-ancestor "$RESUME" HEAD
> &&
> MR="$(git rev-list --merges "$RESUME"..HEAD)"
> &&
> ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$RESUME" "$P"
> &&
```

## Suite runs

Mid-phase Strapi runs are form 6's targeted lists, `grading:build` first (`$S/18-09-targeted.sh`). No full Strapi suite and no full Playwright run (ruling 5; the plan runs none).

| Run | Passed | Failed | Skipped | Duration | Note |
| --- | --- | --- | --- | --- | --- |
| Task 1 RED (`risk-import`, `authorization-matrix`, `contract-catalogue`) | 268 | 14 | 0 | 78.4 s | as planned |
| Task 1 GREEN pre-commit, run 1 (the 18-09 list without `lms-transport-contract`) | 305 | 1 | 0 | 96.8 s | a test defect: the cited title held in a constant, which the matrix's provenance scan cannot read |
| Task 1 GREEN pre-commit, run 2 (`authorization-matrix`, `risk-import`) | 238 | 0 | 0 | 62.2 s | |
| Task 2 RED, run 1 (`risk-import`, `authorization-matrix`) | 243 | 2 | 0 | 66.8 s | two test defects (see Commits) |
| Task 2 RED, run 3 (`risk-import`) | 13 | 0 | 0 | 21.2 s | run 2 used the old file: my heredoc edit failed on its backslashes, so I made the fix with the Edit tool |
| Task 3 RED (`risk-table-export`, `authorization-matrix`, `contract-catalogue`) | 272 | 10 | 0 | 79.7 s | as planned |
| Task 3 GREEN pre-commit (the 18-09 list without `lms-transport-contract`) | 319 | 0 | 0 | 118.9 s | |
| Web, interface copy guard | 341 | 0 | 0 | 1.2 s | after the approved-copy refresh |
| Web typecheck and semantic-style check | clean | – | – | 8 s | 0 violations |
| Web, full | 8,685 | 0 | 0 | 36.1 s | 294 files |
| E-1 measurement, before Task 1's GREEN | 15 | 0 | 0 | 1.5 min | `performance.spec.ts`, desktop, on `7247d739` |
| E-1 measurement, before Task 3's GREEN | 15 | 0 | 0 | 1.5 min | on `59d15385` |
| Route measurement, final tree | 15 | 0 | 0 | 1.5 min | on `01de0f3c` |

## Route bytes

E-1 and E-6's measuring rule bound both GREENs: each regenerates `apps/csrm/src/lib/api/generated/schema.d.ts`, the typed client every route's API layer imports. I measured before each and again on the final tree (`$S/18-09-E1-T1-measure.log`, `-E1-T3-measure.log`, `-E1-after.log`). Task 2 changed tests only.

| Route | Limit | Before Task 1's GREEN | Before Task 3's GREEN | Final | Left |
| --- | --- | --- | --- | --- | --- |
| `/app/requests/{documentId}` | 300,000 | 282,557 | 282,554 | 282,557 | 17,443 |
| `/app/risks` | 300,000 | 294,882 | 294,881 | 294,882 | 5,118 |
| The Risks route | 300,000 | 277,787 | 277,786 | 277,787 | 22,213 |
| `/app` | 300,000 | 233,814 | 233,813 | 233,814 | 66,186 |
| The editor | 455,000 | 402,370 | 402,367 | 402,385 | 52,615 |
| `/app/assessments/{documentId}` | 300,000 | 280,883 | 280,888 | 280,888 | 19,112 |
| `/app/assessments/{documentId}/history` | 300,000 | 240,895 | 240,896 | 240,897 | 59,103 |
| `/app/risks/{documentId}` | 295,000 | 270,756 | 270,755 | 270,753 | 24,247 |

The generated client is types only, so no route moved by more than 18 bytes (build noise).

## The contract

- **Specification.**
  - Five paths, each with `security: [{ idamboxKeycloakBearer: [] }]`, and six components.
  - Inserted by text, so every existing byte stays (`git diff --patience`: 1,035 and 624 insertions, 0 deletions), and every earlier path and schema was checked deep-equal before writing.
  - The client was regenerated, and `api:check` is clean in both verifies.
- **The delta (form 7).**
  - Task 1's commit added the four import paths, `RiskImportPreviewRequest`, `RiskImportCommitRequest`, `RiskImportPreviewResponse`, `RiskImportCommitResponse`, `RiskImportDriftedErrorResponse`, `function.risk_table.import_api` with `.api.01` to `.api.04`, and its grant.
  - Task 3's commit added the export path, `RiskTableExportRequest`, `function.risk_table.export_api` with `.api.01`, and its grant.
  - Every key is new and no existing key changed, so `phase18-contract-before.json` is unchanged. **Before-image decision: none.**
  - `USER_BEARER_OPERATION_COUNT` 129 and both digests (`e8435422…`, `e3545476…`) are byte-identical, and the Phase 19.1, 17, 17.1 and 17.2 deltas are unchanged since the base (both verifies).
- **lms (form 8), for the pilot to carry: settings 133, non-SCIM served 167.**
  - Task 1 raised the served count 162 to 166 and Task 3 raised it 166 to 167; the settings line is unchanged.
  - Since the base, served is +6 and settings +0.
  - `lms-transport-contract.unit.test.ts` is unedited and ran only on the committed tree (X6).
- **Human-analyst-only count: 56 → 60 → 61.**
- **Generated Strapi types:** not regenerated; no `.d.ts` under `apps/backend/types/generated/` changed (form 10).

## Rulings carried

- **E-1 and E-6:** measured before each GREEN, Task 1's included, and on the final tree. See "Route bytes".
- **E-5:** see "Verifies".
- **E-8 (pilot amendment 17) and the interface copy guard.**
  - The guard (`apps/csrm/src/lib/performance/interface-copy-guard.test.ts`) reads the readable literals of the web modules it lists (`phase19CopyModules` and the earlier lists), against its checked-in approved copy of 19, 17, 10 and 06. It reads no Strapi module and no served file.
  - Amendment 17's strings are written by Strapi (`risk-import.ts`, `risk-table-export.ts`) into the files 18-09 serves, so no module the guard lists shows them, and there is nothing for it to admit or refuse.
  - Under amendment 7's rule ("the plan that first ships … adds it to the interface copy guard's approved copy in the same commit"), Task 3's GREEN (`01de0f3c`) refreshes `approved-copy/18-UI-SPEC.md` verbatim from the phase record. That adds amendments 16 and 17 and the approval line that names them, and the README's row and a paragraph say why.
  - The guard's 341 tests pass after it. The plans that show this copy in a web module (18-13, 18-14) list their modules against it.
- **G-6 decision 3:** `IMPORT_PREVIEW_CHANGED` is 409, as the approved record and 18-08 serve it.

## Decisions (executor decisions, pending the pilot's confirmation)

1. **One error envelope.**
   - Every refusal of the five operations is in the `AssessmentWorkflowErrorResponse` envelope with `details.reason`: `INVALID_IMPORT_FILE`, `INVALID_IMPORT_CONFIRMATION`, `INVALID_IMPORT_ERROR_REPORT`, `IMPORT_PREVIEW_CHANGED`, `IMPORT_REVIEW_EXPIRED`, `RISK_IMPORT_DRIFTED`, the guard's reasons, `ASSESSMENT_RISK_LIMIT`, `RISK_CHANGES_TOO_LARGE`, and the file refusals with `found`.
   - This is not Phase 19's administration envelope (`code`). The record names these as reused reasons, and none joins `conflict-reasons.ts`.
   - The spec describes them per operation, so `AssessmentWorkflowErrorResponse` (an existing key) is untouched.
2. **The people lookup.**
   - The preview admits eligible people only, by exact display name: the new `findEligiblePeopleNamed` in `eligible-person.ts`, beside the search, with the same exclusion (the agent role's holders, iam's registered source services) factored into `ineligibleActiveIds`, and Strapi's `$eqi`.
   - The owner-specific rules (the assigned analyst, the executive approver) stay the bulk core's at the commit, as for a save. A row naming such a person previews as an update, and its commit is 400 `RISK_CHANGES_INVALID` with the cell.
3. **Records and controls** are matched by exact name and number, case-insensitive, at most two read: two means "many", which the converters word as amendment 16 says.
4. **A stale cell at the commit is drift.** The plan maps `RISK_CHANGES_CONFLICT` to `RISK_IMPORT_DRIFTED`; the drifted numbers are the conflicting risks' numbers from the record. The `updatedAt` check almost always decides first.
5. **The import line's subject.** `ImportSecurityEvent` gains an optional `subject`, serialised only when present, so every reference-list line stays byte-identical. The risk import's counts carry `ambiguous: 0` and `skipped: 0` beside the record's four.
6. **The export's read.**
   - It composes the analyst assessment read through `getAssessment`'s own loaders and `projectAnalystAssessmentDetail`, the guard's mode included, rather than a narrower projection. That is more reads per export, but one source for every column (T-18-27).
   - The people's and records' names come from the relations that read populates.
7. **The export's refusal words.** Its literal is in `HUMAN_ONLY_EXPORT_OPERATIONS`, so a non-human holder reads "CSRM analyst exports require a human Security Analyst.", the analyst exports' existing sentence. The import's four are in `RISK_TABLE_OPERATIONS`, with 18-07's "CSRM risk table changes require a human Security Analyst.".
8. **The preview's shape.** `table` is the path's segment (`risks` or `mitigation_controls`). The rows leave out the record's facts (`riskUpdatedAt`, `implementationId`, `implementationUpdatedAt`), as Phase 19's preview leaves out `matchedUpdatedAt`.
9. **The commit's file format** comes from the upload's signature (`PK`: XLSX). The record keeps no format, and the matching digest proves the same bytes the reader accepted at the preview.
10. **The template** checks that the path's assessment exists (404), though the file names no record; a missing format is 400 with no reason, as Phase 19's.
11. **An unreadable assessment's export** is 404 with no export line, and a refused body writes one `export.refused` line (`INVALID_QUERY`, the assessment as subject), as 19-09's report export does.
12. **`readImportUpload` is exported** from `administration-workflow.ts` and reused, not copied, so the 5 MiB measure-before-read rule (BE3-06) has one home.
13. **The guard's approved copy** was refreshed as above. The served copy has no web module to guard yet.
14. **The tracer gate:** I reran the verify and continued, without a human checkpoint (see "Verifies").

## Deviations from Plan

1. **[G-6 decision 3; the approved record wins] `IMPORT_PREVIEW_CHANGED` is 409**, not the plan's 400 (Task 2's behaviour and "Handlers"). Task 2's test asserts 409.
2. **[Rule 3, maintainability] Files outside `files_modified`.**
   - New: `services/risk-import-workflow.ts` and `services/risk-table-export-workflow.ts`, so the controller stays thin (AGENTS.md: no business logic in handlers).
   - Changed:
     - `administration-workflow.ts`: one `export` each on `readImportUpload` and `ImportUpload`;
     - `security-event-log.ts`: the optional subject, which the Phase 19 record's Phase 18 amendment names;
     - `eligible-person.ts`: the exact-name read and the shared exclusion;
     - `approved-copy/18-UI-SPEC.md` and its README: E-8.
3. **[Rule 1, test defects, fixed inside their commits]**
   - The matrix's provenance scan reads a cited test's title literally and needs the cited actor's identity named in its body. Task 1's title is now written literally (`cfc351a2`), and Task 3's cited test names `h.identities.analyst` (`01de0f3c`).
   - Task 2's control fixture needed its `framework`, and its CSV assertions read the cells through `readExportCsv` (`59d15385`).
4. **No `fix(18-09)` commit for Task 2:** every case passed on Task 1's handlers (18-07's precedent).
5. **[Drift from the plan's anchors, followed by identifier]**
   - `ImportSecurityEvent` names the table in `collection`, not `kind` (the plan's "Handlers" says `kind:`); the amendment says `collection`.
   - `HUMAN_ANALYST_ONLY_OPERATIONS`'s count pin is in the test at :351.
   - lms's served count was 162 before this plan, as 18-07 left it.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register:
- **T-18-26:** the refusal set, its underlying read, the human-only literal and its count, and the matrix row.
- **T-18-27:** the analyst read's own rows, withdrawn only under the filter, 404 outside the read, and markers counting only what that read discloses.
- **T-18-28:** records bound to the actor, assessment and table; `IMPORT_REVIEW_EXPIRED` for anyone else; the digest compared.
- **T-18-68:** `import-committed` naming the first changed risk.

Each is implemented and asserted over HTTP. The preview's new reads are bounded: one per distinct name or number in a file of at most 5,000 rows, and each answers at most two rows.

## Self-Check: PASSED

- Created files exist: `risk-import-workflow.ts`, `risk-table-export-workflow.ts`, `risk-import.integration.test.ts`, `risk-table-export.integration.test.ts`.
- Commits `3465e044`, `cfc351a2`, `59d15385`, `605bb702` and `01de0f3c` are on `csrm`.
- The catalogue copies are identical (`cmp` in both verifies), and `served-operations.json` lists four `risk_imports` operations and the export.
- `git status --short` shows only ` M .planning/workstreams/csrm/.verification-ledger.json`.
