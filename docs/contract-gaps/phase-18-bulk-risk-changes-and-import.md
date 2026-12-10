# Phase 18: Bulk Risk Changes, Import and the Risk Table Export

## Gap

ASSESS-16 to ASSESS-19 ask that a Security Analyst edits an assessment's risks in a table, as in Excel or a SharePoint list: many cells in one save, pasted ranges, a value filled down a selection, rows added, a spreadsheet of risks or mitigation controls imported, and the current view exported. Today every write is one risk at a time (`PATCH /api/v1/risks/{riskId}`, `POST /api/v1/risk_assessments/{assessmentId}/risks`, and the control implementation routes), so a ten-risk change is ten requests, each passing the guard, taking the review transition and writing history on its own, and a failure half-way leaves half a change. Nothing tells an analyst that a colleague changed a cell since they read it: the last save silently wins.

The missing pieces are a contract, not stored facts:

1. **No bulk write.** No operation applies many risks' cell changes, new risks and new mitigation controls as one act, all or nothing.
2. **No concurrency rule.** No write compares what the editor saw with what is stored, so a stale edit overwrites a newer one.
3. **No import or export for an assessment's own risks.** Phase 19's import covers the four reference lists, and its released-assessment export covers only the released record.

This record adds operations, reasons and rules only. **It changes no schema**: the history's sources and its reserved `batchId` come from the Phase 18 amendment to `phase-16-risk-withdrawal-and-history.md`, the two override reasons from `phase-18-risk-scales-and-rating-override.md`, and the saved views from `phase-18-saved-views.md`.

## The Bulk Change Operation

`saveRiskChanges`, `POST /api/v1/risk_assessments/{assessmentId}/risk_changes` (D-13), in `apps/backend/src/api/csrm-assessment/operations.ts` (`CSRM_RISK_TABLE_OPERATIONS`), served by the new route file `apps/backend/src/api/csrm-assessment/routes/risk-table.ts`, whose every route names `strategies: ["idambox-keycloak"]`.

**The body**, parsed closed (`parseRiskChangesBody`, 18-02):

```text
{
  updates:  [{ riskId, fields, bases }],                        // existing risks of this assessment
  creates:  [{ key, fields }],                                   // new risks; key 1 to 64 characters, unique in the body
  controls: [{ riskId? | newRowKey?, controlId, fields?, bases? }] // planned mitigation controls, by control
}
```

- `fields` take the analyst's writable risk fields (`RISK_WRITABLE_FIELDS`, the two override reasons included) or a control implementation's writable fields; `bases` hold, per changed field, the value the editor changed it from (below).
- A `controls` entry names its risk by `riskId` (an existing risk) or `newRowKey` (a create's `key` in the same body). With no implementation of that control on the risk, it creates one, with status `Planned` unless its `fields` set one; with one, it updates that implementation under its `bases`. Nothing in the body removes an implementation or a risk.

**One transaction, all or nothing.** The core (`saveRiskChanges` in the service, shared with the import commit) runs inside one `withMutableAssessmentMutation`, under the assessment's serialisation and row lock, and decides every refusal before any write:

1. The body parses, within the bounds below (400).
2. The caller is in the analyst's assessment scope (404 otherwise), and the one guard runs once with the actor, in 17.1 D-23's order: `ASSESSMENT_NOT_MUTABLE`, `RESPONSE_ROUND_OPEN`, `ACCEPTANCE_ROUND_OPEN`, `ACTOR_IS_RISK_OWNER`, `ACTOR_IS_EXECUTIVE_APPROVER` (409 with its reason).
3. Every named risk is read once, with its control implementations, on the transaction. A risk that is absent or of another assessment fails the whole batch with 404 `CSRM Risk was not found.`; a withdrawn risk fails it with 409 `RISK_WITHDRAWN`.
4. Creates beyond the assessment's room (`MAX_ASSESSMENT_RISKS`, 1,000, minus its risks) fail it with 409 `ASSESSMENT_RISK_LIMIT`.
5. Every base is compared (409 `RISK_CHANGES_CONFLICT` with every conflicting cell; "Per-Cell Compare-and-Set").
6. Every cell is validated against its risk's current values: the scales, the derived rating and its override (record 1), dates, required and bounded text, unknown records, owner and executive approver eligibility (17 D-16, D-17; 17.1 D-15 to D-17), the exception fields (17.1 D-44) and duplicate controls. Any invalid cell fails the batch with 400 `RISK_CHANGES_INVALID`, listing every invalid cell with its closed reason.
7. Only then are the entries applied, sequentially, in this order: updates, then creates, then control entries, each through Phase 16's inner functions (`updateRiskWithinMutation`, `createRiskWithinMutation`, `createControlImplementationWithinMutation`, `updateControlImplementationWithinMutation`). So the risk history (16 D-19), Phase 12's `edited` marking (its D-21), the withdrawn guard, the eligibility rules, the clearing of an executive approver when the residual rating falls below High (17.1 D-17) and record 1's rating rule all apply unchanged, through no second code path.

- **The transition once, only when something changed** (17.1 D-06, D-07). The core calls `withMutableAssessmentMutation` with `transition: (r) => r.changed ? "accepted-edit" : "none"`. A batch whose every cell equals its current value writes nothing, takes no transition and withdraws no review.
- **One act in the history.** Every history row the batch writes carries the source `table` and one `batchId` (`crypto.randomUUID()`), so the history reads the save as one act (the Phase 16 amendment).
- **The response** names each changed risk, each created risk's `key` with its documentId and number, each created or updated implementation, and each override the save cleared (`overridesCleared`), so the table shows the saved state at once (D-15).
- **Undo** of a save sends the inverse of its updates through the same operation, with the saved values as bases, so it conflicts rather than overwrites a newer change. The risks and implementations the save created stay: no persisted risk is deleted (decision 6), and they can be withdrawn or removed in the detail sheet.
- **Bulk withdrawal and reinstatement** are Phase 16's batch operations, unchanged (its D-09, D-10).

**The table's mode** (the analyst read, 18-04). The analyst assessment detail gains `riskTableMode` `{ editable, reason, roundNumber }`: `editable` true when the guard admits the reader, else `reason`, one of the guard's five codes in 17.1 D-23's order, with the open round's number where the reason is a round. It is the guard's own answer, served so the web never derives it; the write still re-runs the guard. The read also gains each risk's `controlImplementations` summary `[{ documentId, controlNumber, title, status }]` and both override reasons (18-06), so the table needs no per-risk control read.

## Per-Cell Compare-and-Set

Conflicts are detected per cell (D-14; ASSESS-16 criterion 3), inside the transaction:

- **Bases are full values,** never hashes, because a conflict returns the current values anyway, normalised as stored (`normaliseBaseValue`, 18-02): text as stored, an empty string as null, relations by documentId, dates as `YYYY-MM-DD`. A cell conflicts when its base differs from the stored value.
- **Different cells merge.** Edits to different cells of one risk never conflict. A base may be sent for a field the row does not change, and is compared the same way: an edit that changes a likelihood or consequence sends the stage's rating and reason as bases, so it never clears an override its author did not see (record 1).
- **Derived ratings are never compared.** They derive at apply time.
- **Every conflict at once.** A mismatch refuses the whole batch with 409 `RISK_CHANGES_CONFLICT` and `details.conflicts` `[{ riskId, field, base, current, changedBy: { documentId, displayName } | null, changedAt | null }]`. Who changed the cell and when are read from the risk history, newest first (`latestFieldChangeAuthors`): a narrative read, never a gate, null when the history names no change of that field.
- **The person decides.** The table offers `Keep mine` (rebase on the current value, then save again) and `Take theirs` (drop the edit) per cell and for all (X-56). Nothing is merged on the server, and there is no polling: other analysts' changes appear on save or reload.

## Bounds

Research Answer 3, with 18-PLAN-CHECK ruling 6 as the pilot corrected its figures on 2026-11-17:

| Bound | Value | Refusal |
| --- | --- | --- |
| Updates plus creates per call | at most 1,000, with no duplicate `riskId` and no duplicate `key` | 400 `RISK_CHANGES_TOO_LARGE` (a duplicate is 400 `RISK_CHANGES_INVALID`) |
| Control entries | at most 50 per row and 1,000 per call | 400 `RISK_CHANGES_TOO_LARGE` |
| Creates | at most 1,000 minus the assessment's risks (`MAX_ASSESSMENT_RISKS`) | 409 `ASSESSMENT_RISK_LIMIT` |
| `key` and `newRowKey` | 1 to 64 characters, unique in the body | 400 `RISK_CHANGES_INVALID` |
| The serialised request | at most 1,000,000 UTF-8 bytes, checked by the web before it grows the change set (a paste, fill or import of edits refuses with `Save your changes first, then paste the rest`) | the backstop below |

**The backstop: koa-body's default, not a pin.** Phase 18 does not pin Strapi's `jsonLimit`. `apps/backend/config/middlewares.ts` stays unchanged: its `strapi::body` entry (:27 to :36 at the base) sets only `formLimit` and `formidable`, so koa-body 6.0.1's default `jsonLimit` of `'1mb'` applies, which `bytes` 3.1.2 reads as `1 << 20`, 1,048,576 bytes, and `raw-body` 2.5.3 refuses a longer body with 413 before any handler runs. That default is the control. 18-07's integration test proves it both ways on `risk_changes`: a JSON body of 1,048,577 bytes is refused 413 before the handler, with persistence unchanged, and bodies of 1,000,000 and 1,048,576 bytes are parsed and reach the handler. The test fails if an upgrade moves the default. The web maps an unreasoned 413 to the same words as its own bound (the 14-05 precedent).

- **Why not raise or pin it.** The setting is global, so raising it widens every JSON route's denial-of-service surface, and pinning it would change the body parser's configuration, which iam's `apps/backend/tests/iam-scim-boundary.unit.test.ts` (:70, :81) holds "without changing CSRM limits". Imports never post rows as JSON (the commit re-sends the file and the preview's digest), so a large change already has its own route.
- This supersedes 18-CONTEXT's Orchestrator Confirmation that pinned `'1mb'`, and Answer 3's recommendation to pin it.

## The Single-Risk Update's Bases

`PATCH /api/v1/risks/{riskId}` takes optional `bases` (D-14): one more top-level key of its flat body (`RiskMutationRequest`), never a wrapper, an object of base values keyed by the body's own field keys. A key of `bases` that the body does not carry is 400. A mismatch is 409 `RISK_CHANGES_CONFLICT` with `details.conflicts` as above (`riskId` is the path's). The create (`POST …/risks`) shares the schema and refuses `bases` with 400. A caller without `bases` keeps today's behaviour; every web form sends them, so neither the detail sheet nor the Risk Register's form can silently overwrite another analyst's change. Both routes enforce record 1's rules.

## Risk Numbers in One Transaction

Research Answer 4, verified against the code:

- **Uniqueness is validator-level.** `riskNumber` is declared `unique: true`, but `@strapi/database` creates no unique index for it, so uniqueness is the entity validator's `findOne`, which joins the open transaction. A collision is a `ValidationError` thrown in JavaScript after a successful `SELECT`, never a failed statement, so PostgreSQL's transaction is not aborted, and `createWithRiskNumber`'s retry (five attempts) is safe.
- **Inside one batch,** the validator sees the batch's own earlier inserts through the shared transaction, so two creates in one batch never share a number.
- **The rules:** the core and the import commit call `createRiskWithinMutation` sequentially, one create at a time, never with `Promise.all`; no database error is caught and continued inside the transaction, because every refusal is decided before the writes and any thrown error rolls the whole batch back.
- **The residual race.** Across transactions, under PostgreSQL's READ COMMITTED, the validator cannot see another transaction's uncommitted insert and no index catches it: two concurrent creates on different assessments could, in theory, commit the same number (about one in 10^9 per concurrent pair; 32^6 numbers a year). The per-assessment lock does not cover it, and it holds today for every create path, not only Phase 18's. This record names it as accepted, and R-08-37's PostgreSQL checklist (`docs/security/phase-08-residual-risks.md`) gains one line: if `riskNumber` gains a database unique index, move the create retry behind `SAVEPOINT` and `ROLLBACK TO SAVEPOINT` on the transaction.
- **No unique index is added here.** That would be a third schema change, outside D-01's two.

## The Review Log After a Bulk Save or Import

18-PLAN-CHECK ruling 11: an attestation log must say truthfully what withdrew the review.

- **Two new edit kinds,** `table-saved` and `import-committed`, join `REVIEW_EDIT_RISK_KINDS` (`apps/backend/src/csrm/acceptance/review-currency.ts`) and the `reviewLog` envelope v1's kind list.
- **The descriptor names the first changed risk.** The core passes `withMutableAssessmentMutation` an `editDescriptor` `{ target: "risk", riskId, riskNumber, kind }` naming the first risk the act changed, in the order the core applies its entries (updates, then creates, then control entries), with kind `table-saved` for a save and `import-committed` for an import commit. A batch that changed nothing writes no descriptor, because it takes no transition.
- **The envelope's shape is unchanged.** Only the kind list grows; every stored entry parses as before.
- **Who reads it.** The review panel's withdrawn line (18-UI-SPEC pilot amendment 4) and the analyst history's review event (pilot amendment 13, through the `reviewEditKind` of the Phase 18 amendment to `phase-17.2-contest-points.md`) word the two kinds as a save in the risk table and an import from a spreadsheet, naming the first changed risk.
- The rule is in the Phase 18 amendment to `phase-17.1-review-and-peer-approval.md`.

## Import of an Assessment's Risks and Mitigation Controls

Phase 19's five-step flow and machinery (19 D-26 to D-33), for one assessment's two tables (D-23), human Security Analysts only:

| Operation | Literal |
| --- | --- |
| `previewRiskImport` | `POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/preview` |
| `commitRiskImport` | `POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/commit` |
| `downloadRiskImportTemplate` | `GET:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/template` |
| `downloadRiskImportErrorReport` | `POST:/api/v1/risk_assessments/{assessmentId}/risk_imports/{table}/error_report` |

`{table}` is `risks` or `mitigation_controls`; any other segment is 404. The routes are in `routes/risk-table.ts`.

- **Two tables, their keys.** **Risks** are matched by risk number: a blank number creates a risk (its statement required); an unknown number, a withdrawn risk or another assessment's risk is a rejected row. **Mitigation controls** are matched by risk number and control number: a row creates or updates that control's implementation on that risk, and never removes one. The analyst chooses the table.
- **Reading.** Phase 19's reader, bounds and refusals unchanged (5 MiB, 5,000 data rows, the archive bounds, the encoding refusals, `IMPORT_CSV_MALFORMED`). An XLSX file is read from the sheet named for the table (`Risks` or `Mitigation controls`, case-insensitively), else its first sheet. Headers match by label or API name; values convert with D-19's converters (the scales' other spellings, case and scores; local dates; people, systems, assets and controls by name), with `#CLEAR` and the stripped mark as in Phase 19. The template's example row is skipped.
- **The preview** (multipart `file`, optional `timeZone`) runs the assessment scope and the guard for the actor first, so an import is refused like a save while editing is paused or once the assessment is released. It classifies each row as `create`, `update`, `unchanged` or `rejected`, with each update's field changes from old to new and each rejected row's closed reasons. Strapi retains the preview record, bound to the actor, the assessment and the table, with the file's digest, each target risk's and implementation's `updatedAt`, and the changes: a five-minute lifetime, single use, at most 256 records globally and 16 per actor, assessment and table, process-local within Phase 06's single-process boundary.
- **The commit** (multipart: the same `file`, `previewDigest`, `confirmed`) applies the valid rows, all together, through the bulk core in one transaction, with source `import` and one `batchId`. An absent, expired or another actor's, assessment's or table's preview is 409 `IMPORT_REVIEW_EXPIRED`; a file whose digest differs from the previewed one is `IMPORT_PREVIEW_CHANGED`, with the status Phase 19 serves it (409). **Drift:** if any target risk or implementation changed after the preview (its `updatedAt`), or a target risk was withdrawn, the commit is refused with 409 `RISK_IMPORT_DRIFTED` and `details.driftedRiskNumbers`, decided under the lock, and the analyst previews again. The creates count against the 1,000-risk cap (`ASSESSMENT_RISK_LIMIT`). Rejected and unchanged rows are never applied; the confirm step says how many rows apply and that the rejected ones will not.
- **Templates** per table and format, generated from the import vocabulary on request: display-label headers, an example row the import skips, text columns in the text format, and in XLSX a `Notes` sheet with each column's rules followed by the published scale (each likelihood and consequence label, score and description, and the bands; record 1). File `{table slug}-import-template.{csv|xlsx}`, with `risks` or `mitigation-controls` as the slug.
- **Error reports** are built from the uploaded file and Strapi's own preview or result record, never from client-supplied issues, as Phase 19's are: the original rows not imported, neutralised, with an `Issues` column. File `{assessment number}-{table slug}-import-issues-{local date}.{ext}`.
- **The event.** Each commit writes one `import.committed` line through Phase 14's security event log, with the actor, the assessment, the table, the file name and digest, the format and the counts (created, updated, unchanged, rejected). Never a cell value. Previews, templates and error reports write no event.

## The Risk Table Export

`exportRiskTable`, `POST /api/v1/risk_assessments/{assessmentId}/risks/export` (D-24), writes the table's current view through Phase 19's export module unchanged:

- **The body** names the view: `{ format: "csv" | "xlsx", timeZone, columns, sort, filters, show: "active" | "withdrawn", search?, viewName? }`, with `columns`, `sort` and `filters` in the saved-view definition's terms (`phase-18-saved-views.md`), parsed by the same closed parser and refused rather than dropped on write (400 for an unknown key or kind). It is a POST because a view does not fit a query string.
- **The rows** are the analyst read's risks with D-08's filter, sort and search semantics, from the one pure module the web uses, held equal to the web's by a parity test over fixtures (the 19 D-29 pattern). Withdrawn risks are exported only under the Withdrawn filter (`show: "withdrawn"`; Phase 16 seam S-8). Unsaved changes are never exported: the file holds saved records only (19 D-07).
- **The files.** CSV holds the risks with the view's columns in order. XLSX holds the sheets `Risks` (the view's columns), `Mitigation controls` (one row per control implementation of the exported risks, keyed by risk number) and `About` (the assessment, the view's name, its filters and search in words, the time zone and the export time). File name `{assessment number}-risks-{local date}`. Phase 19's cap, neutraliser and typed cells apply unchanged.
- **Who and when.** Human Security Analysts in the analyst's assessment scope, at any stage (19 D-15). Participants export only the released record, through Phase 19's released-assessment export as Phases 17 and 17.1 widened it (17 D-29); before release they copy (D-18).
- **The log.** One `export.completed` line (or `export.refused`) per export through Phase 19's event log, with the view `assessment-risks`, the format, the column keys, the parsed filters, search and sort, the row count and the subject `{ kind: "risk-assessment", documentId }`. Never an exported value.

## Functions, Grants and Reasons

**Functions** (D-25), each API-only in both catalogue copies (`docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`, byte-identical), granted to `role.security_analyst` only, never to `role.security_analyst_agent` or the Requestor birthright, and no new IdamBox Role:

| Function | FunctionApis | Plan |
| --- | --- | --- |
| `function.risk_table.changes_api` (`Save Risk Table Changes`) | `.api.01` `POST /api/v1/risk_assessments/{assessmentId}/risk_changes` | 18-07 |
| `function.risk_table.import_api` (`Import Risk Table Rows`) | `.api.01` preview, `.api.02` commit, `.api.03` template, `.api.04` error report | 18-09 |
| `function.risk_table.export_api` (`Export Risk Table View`) | `.api.01` `POST /api/v1/risk_assessments/{assessmentId}/risks/export` | 18-09 |
| `function.saved_views.manage_api` (`Manage Saved Views`) | `.api.01` list, `.api.02` create, `.api.03` update, `.api.04` delete (`phase-18-saved-views.md`) | 18-10 |

- **Human-only.** Every one of the ten literals is in `HUMAN_ANALYST_ONLY_OPERATIONS` (`apps/backend/src/policies/csrm-authorization.ts`), so the service identity and the Security Analyst Agent are refused 403 by the grant. The export is also in `SERVICE_IDENTITY_REFUSED_OPERATIONS`, with the analyst assessment read `GET:/api/v1/risk_assessments/{assessmentId}` as its `underlyingRead` (19 D-13).
- **The record rules,** enforced in Strapi against the resolved IdamBox User: the analyst's assessment scope; every risk resolved to the path's assessment; the one guard for every write; view changes by their owner only. Editing stays non-exclusive (decision 10), and the analyst who raised the request may edit (17.1 D-57: every edit withdraws the review). The read-only table needs no new grant: it reads through the existing analyst and participant reads.
- **Design note 18.** One catalogue design note, at index 18, starting `Phase 18 ` (18-PLAN-CHECK form 7's prefix), names every Phase 18 Function as API-only and human-only (D-25). 18-07 adds it with the first Function: `Phase 18 (D-25): the risk table's Functions are API-only and human-only: function.risk_table.changes_api.`; 18-09 and 18-10 add theirs to it.

**New reasons**, appended to Phase 10's closed conflict-reason vocabulary (`conflict-reasons.ts`) and the specification's enums:

| Reason | Status | When |
| --- | --- | --- |
| `RISK_CHANGES_CONFLICT` | 409 | A base differs from the stored value; `details.conflicts` as above |
| `RISK_CHANGES_INVALID` | 400 | Any invalid cell; `details.cells` `[{ riskId? \| newRowKey?, field, reason }]` with a cell reason below |
| `RISK_CHANGES_TOO_LARGE` | 400 | A row or control bound is exceeded |
| `ASSESSMENT_RISK_LIMIT` | 409 | Creates beyond the assessment's 1,000-risk cap |
| `SCALE_VALUE_INVALID` | 400 | A likelihood, consequence or rating that is not a canonical label (record 1) |
| `RATING_SCALE_VALUES_REQUIRED` | 400 | A rating without both scale values (record 1) |
| `RATING_OVERRIDE_REASON_REQUIRED` | 400 | A rating that differs from the derived one without a reason (record 1) |
| `RISK_IMPORT_DRIFTED` | 409 | A target risk changed or was withdrawn after the import preview; `details.driftedRiskNumbers` |
| `NOT_VIEW_OWNER` | 403 | A shared view changed or deleted by someone other than its owner (record 2) |
| `SAVED_VIEW_NAME_TAKEN` | 409 | A duplicate view name for the owner and key (record 2) |
| `SAVED_VIEW_LIMIT` | 409 | A 51st view for the owner and key (record 2) |
| `SAVED_VIEW_INVALID` | 400 | An invalid view name, visibility or definition (record 2) |

**Cell reasons** (closed `RISK_CELL_REASONS`, the `reason` of each `details.cells` entry; 17.1's and 17's executed names where they differ): `SCALE_VALUE_INVALID`, `RATING_SCALE_VALUES_REQUIRED`, `RATING_OVERRIDE_REASON_REQUIRED`, `DATE_INVALID`, `VALUE_REQUIRED`, `VALUE_TOO_LONG`, `VALUE_NOT_ALLOWED`, `RECORD_NOT_FOUND`, `OWNER_NOT_ELIGIBLE`, `OWNER_IS_ASSIGNED_ANALYST`, `EXECUTIVE_APPROVER_NOT_ELIGIBLE`, `EXECUTIVE_APPROVER_NOT_NEEDED`, `DECISION_FIELD_NOT_WRITABLE`, `CONTROL_ALREADY_ON_RISK`.

**Reused reasons:** `ASSESSMENT_NOT_MUTABLE`, `RESPONSE_ROUND_OPEN`, `ACCEPTANCE_ROUND_OPEN`, `ACTOR_IS_RISK_OWNER`, `ACTOR_IS_EXECUTIVE_APPROVER`, `RISK_WITHDRAWN`, Phase 19's import and file refusals, `IMPORT_PREVIEW_CHANGED` and `IMPORT_REVIEW_EXPIRED`, each with its existing status.

**The specification's new components** (18-04 onward): `RiskCellReason`, `RiskCellConflict`, `RiskChangesConflictErrorResponse`, `RiskChangesInvalidErrorResponse` and `RiskTableMode`, then each serving plan's request and response schemas.

## Write Discipline

- **One write path for the table and the import.** The bulk core is the only writer for a save and an import commit, and it writes only through Phase 16's inner functions inside one `withMutableAssessmentMutation`. No Phase 18 module writes a risk, an implementation or a history row any other way, and a static test proves it.
- **Every refusal before any write.** Parse, scope, guard, load, cap, bases and cells are decided first; any later error rolls back the whole batch, and no database error is caught and continued.
- **No hard delete.** No operation here removes a risk or an implementation; `Delete` in the table clears editable cells (decision 6; Phase 16 D-16).
- **AI never saves or imports.** The operations are human-only; AI output stays a proposal an analyst confirms (Phase 12 D-10), and no AI path calls the bulk core. Nothing here can release an assessment.
- **Server-built files.** Templates, error reports and exports are built from Strapi's own records and reads; no client-supplied issue, row or count is trusted.

## What This Record Does Not Add

- No schema change: no attribute, type, relation or index (the two reasons and the saved view are records 1 and 2).
- No `jsonLimit` pin and no change to `apps/backend/config/middlewares.ts`.
- No database unique index on `riskNumber`.
- No delete operation, and no bulk withdrawal of its own (Phase 16's stands).
- No server-side merge of conflicting edits, and no polling or presence.
- No import or export for participants, and no import of the assessment's own fields.
- No new IdamBox Role, and no grant to the Security Analyst Agent or the Requestor birthright.

## Audit Semantics and Limitation

A save or an import commit is one act: one transaction, one `batchId` on every history row it writes, one review-log entry naming its first changed risk, and, for an import, one `import.committed` line. The conflict list's who and when are read from the history as narrative and decide nothing. The preview record is process-local and lives five minutes, within Phase 06's single-process boundary, so an import cannot be committed from another process or after a restart; the analyst previews again. The residual cross-transaction number race is accepted in "Risk Numbers in One Transaction", and R-08-37's checklist carries the one change that would alter it. The import's event log line is a log, not a persisted audit view (19's "Deferred").

## Dated Amendments

Written on 2026-11-19 by plan 18-01 with this record, each in its own record with its own `### Affected Workstreams` and its own approval line:

- **`phase-16-risk-withdrawal-and-history.md`**, "Phase 18 amendment (2026-10-01): table and import sources": the sources `table` and `import` (in place of the reserved `bulk` and `import`), each requiring `batchId`; the Security Analyst Agent's own source `analyst-agent`, written at write time; the served read's closed fallback `unrecognised`, logged, so no row is hidden; the override reasons in change lists.
- **`phase-19-import-tolerance.md`**, "Phase 18 amendment (2026-10-01): risk-row and mitigation-control import": the assessment's two tables, their keys, the named-sheet read, the scale in the template's `Notes`, drift and the commit through the bulk core.
- **`phase-19-exports-and-export-log.md`**, "Phase 18 amendment (2026-10-01): the risk-table view": the analyst's current-view export of an unreleased or released assessment, its view vocabulary and its log line; the override reasons in the released export.
- **`phase-17.1-review-and-peer-approval.md`**, "Phase 18 amendment (2026-11-17): bulk saves and imports in the review log": `table-saved` and `import-committed`, the first changed risk, and review scope v2.

`phase-18-risk-scales-and-rating-override.md` carries the amendments to the Phase 17, 17.1 acceptance and 17.2 records.

Written on 2026-11-22 by Phase 18's post-execution pass (18-PLAN-CHECK E-11), in this record after "Approval", each with its own `### Affected Workstreams` and its own status line:

- **"Phase 18 code review amendment (2026-11-22, proposed): text bounds on the bulk save (R2)"**: `risk_changes` refuses `riskCategory` and `riskSubCategory` over 255 characters and the long text fields over 65,535 with a `VALUE_TOO_LONG` cell.
- **"Phase 18 code review amendment (2026-11-22, proposed): names beside ids in the import preview (R3)"**: optional `oldText` and `newText` beside `old` and `new` on the preview's changes, for relation and date fields.
- **"Phase 18 code review amendment (2026-11-22, proposed): the 1,000-risk bound on every create (R4)"**: the single create and the AI risk-suggestion accept return 409 `ASSESSMENT_RISK_LIMIT` past 1,000 stored risks.
- **"Phase 18 code review amendment (2026-11-22, proposed): the first 5,000 cells and conflicts (R5)"**: `RISK_CHANGES_INVALID`'s cells and `RISK_CHANGES_CONFLICT`'s conflicts are served up to their first 5,000.

`phase-18-risk-scales-and-rating-override.md` carries the code review amendment R1.

## Affected Workstreams

`apps/backend` is shared by every workstream (`.planning/PROJECT.md`, "GSD Workstreams", "The shared backend"): `csrm` (`apps/csrm`), `lms` (`apps/lms`), `iam` (a platform workstream with no application: the midPoint identity engine and Strapi SCIM) and `demo` (a platform workstream; its showcase scenarios under `apps/csrm/e2e/showcase/`).

The three greps, each run on 2026-11-19 from the repository root at `38560763` (the pilot's `PHASE_18_BASE` `b33e46cb` plus one planning-only commit, so its code equals the base's):

- **Grep A**, the shared files Phase 18 changes:
  - `grep -rlE "csrm-authorization|idambox-csrm-role-function-api-catalogue|served-operations|specification\.json|conflict-reasons|strapi-http-harness|contract-catalogue|lms-transport-identity|authorization-matrix|middlewares" .planning/workstreams/iam/` printed 36 files (exit status 0).
  - The same pattern over `.planning/workstreams/lms/` printed 148 files (exit status 0).
  - The same pattern over `.planning/workstreams/demo/` printed nothing (exit status 1).
- **Grep B**, Phase 18's own names: `grep -rlE "csrm-saved-view|CsrmSavedView|saved_views|risk_changes|risk_imports|risks/export|RatingOverrideReason|PHASE18_CONTRACT_DELTA|phase18-contract-before|phase-18-" .planning/workstreams/iam/` printed nothing (exit status 1), and the same pattern over `.planning/workstreams/lms/` and `.planning/workstreams/demo/` printed nothing (exit status 1 each).
- **The direct callers** over `apps/` outside `apps/csrm` and `apps/backend/src/api/csrm-*`: `git grep -lE "api/v1/(saved_views|risk_assessments/[^ ]*/(risk_changes|risk_imports|risks/export))" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend/src/api/csrm-*'` printed nothing (exit status 1).
- **The history's vocabulary**, for the Phase 16 amendment: `grep -rlE "RiskHistoryEvent|sourceKind|csrm-risk-history|risk-history-event|risks/\{riskId\}/history"` printed nothing over each of the three directories (exit status 1 each), and `git grep -lE` of the same pattern over `apps/csrm/e2e/showcase` printed nothing (exit status 1).

Against the planning-time results (2026-11-17, at `5ea089f7`, whose `apps/` tree equals `48fd2a42`'s): iam's 36, demo's none, grep B's none and the direct callers' none are unchanged. lms's grep A rose from 128 to 148 files. The 20 added files are lms's own records, brought in by the operator's merges of `origin/csrm` before the base (lms Phases 8 and 9, and quick task 261119-cxl): under `.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/`, `08-15-PLAN.md`, `08-15-SUMMARY.md`, `08-16-PLAN.md`, `08-16-SUMMARY.md`, `08-17-PLAN.md`, `08-17-SUMMARY.md`, `08-19-PLAN.md`, `08-19-SUMMARY.md`, `08-20-PLAN.md` and `08-REVIEW.md`; under `.planning/workstreams/lms/phases/09-hardening-and-uat/`, `09-04-PLAN.md`, `09-04-SUMMARY.md`, `09-05-PLAN.md`, `09-05-SUMMARY.md`, `09-06-PLAN.md`, `09-CONTEXT.md`, `09-RESEARCH.md` and `09-SECURITY.md`; and `.planning/workstreams/lms/quick/261119-cxl-implement-the-vimeo-video-upload-functio/261119-cxl-PLAN.md` and `261119-cxl-SUMMARY.md`. None was removed. No file names a Phase 18 name and no other workstream calls a Phase 18 path, so nothing here is a stop.

Each position, for the pilot's approval:

1. **Who reads what.** `csrm` is the only workstream whose application reads the risk table, the saved views, the imports and exports, the override reasons, the published scale or `riskTableMode`, and the only caller of this record's operations. `lms` reads the shared contract through its transport tests, the catalogue digests and its generated client (positions (3) to (5)). `iam` reads the catalogue's roles, the SCIM paths and the `strapi::body` configuration (`apps/backend/tests/iam-scim-boundary.unit.test.ts` :70, :81, which deep-equals that entry); Phase 18 changes none of them: it pins no `jsonLimit`, `apps/backend/config/middlewares.ts` stays unchanged, and no iam file or behaviour changes (18-PLAN-CHECK ruling 6). `demo`'s `apps/csrm/e2e/showcase/02-assessment.spec.ts` :125 drives the Overview's `Identified Risks` forms (`getByRole('region', { name: 'Identified Risks' }).locator('form')`), which 18-17 removes when the risks move to the Risks route and its sheet. The spec stays frozen and, being `testIgnore`d by `apps/csrm/playwright.config.ts`, breaks silently, so the breakage is disclosed here for demo to update in its own workstream (ruling 19); the pilot carries it to the operator's report.
2. **The shared files Phase 18 changes:** `apps/backend/src/policies/csrm-authorization.ts` (the ten literals in `HUMAN_ANALYST_ONLY_OPERATIONS`, the export in `SERVICE_IDENTITY_REFUSED_OPERATIONS`); both catalogue copies, `docs/references/idambox-csrm-role-function-api-catalogue.json` and `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`, byte-identical (the four Functions, their ten FunctionApis, their grants and design note 18); `docs/references/specification.json` (the ten new operations, their schemas, the reasons, the read additions and the PATCH's `bases`); `docs/references/served-operations.json` (regenerated); the harness `apps/backend/tests/helpers/strapi-http-harness.ts` (the saved-view UID, additive); `apps/backend/tests/authorization-matrix.integration.test.ts` (the human-analyst-only count at :351 from `55 + insightOperations.size` to 65: 18-07 to 56, 18-09 to 61, 18-10 to 65, each with its sentence in the comment); `apps/backend/tests/contract-catalogue.integration.test.ts` (position (4)); and `apps/backend/tests/lms-transport-identity.unit.test.ts` (position (3)). The conflict reasons in `conflict-reasons.ts` are appended values only, and no other workstream's test is edited.
3. **lms's raise** (18-PLAN-CHECK form 8). In `apps/backend/tests/lms-transport-identity.unit.test.ts` the settings count stays 133 (:187): Phase 18's ten new routes (six in the first file, four in the second) sit in the two new route files, `apps/backend/src/api/csrm-assessment/routes/risk-table.ts` and `apps/backend/src/api/csrm-saved-view/routes/csrm-saved-view.ts`, which lms's 02-07 does not count, and each names `strategies: ["idambox-keycloak"]`, so the unbound check holds. The non-SCIM served count rises from 161 to 171 (:192): 18-07 by 1 (162, `saveRiskChanges`), 18-09 by 5 (167, the import preview, commit, template and error report and the export) and 18-10 by 4 (171, the four saved-view operations), each in the task that regenerates `served-operations.json`, with no other line changed. In short, the settings count stays 133 and the non-SCIM served count from 161 to 171. `apps/backend/tests/lms-transport-contract.unit.test.ts` is never edited. Each raising plan's summary records both new values for the pilot to carry to lms.
4. **The contract delta** (form 7). One closed `PHASE18_CONTRACT_DELTA` (`designNoteIndex: 18`, prefix `Phase 18 `) and its before-image `apps/backend/tests/fixtures/phase18-contract-before.json` (`/components/schemas/AssessmentRiskListItem`, the released projection 18-06 widens with the two reasons) in `apps/backend/tests/contract-catalogue.integration.test.ts`, the test that holds iam's and lms's digests. 18-04 creates them, each later contract plan extends them in the same commit as its change, and Phase 18's restoration runs innermost, before the earlier deltas'. From 18-07, eight earlier-phase pins (Phase 17's five design-note length pins, `PHASE17_1_CATALOGUE_REMOVAL_NOTES`, `PHASE17_2_NOTE_17_IS_LAST` and `PHASE17_2_CATALOGUE_REMOVAL_NOTES`) read through the 18 strip with their expected values unchanged. `USER_BEARER_OPERATION_COUNT` stays 129 (:4273 at the base) and both digests stay byte-identical (`e8435422…`, iam's specification digest, :4284; `e35454762…`, lms's catalogue digest, :4295); every Phase 18 operation's id goes into `phase18Operations`, which the served-human count leaves out as it does 19.1's, 17's, 17.1's and 17.2's. The Phase 19.1, 17, 17.1 and 17.2 deltas, their fixtures and their strips are never reopened.
5. **lms's generated client.** `apps/lms/src/lib/api/generated/schema.d.ts` is generated from the whole specification and compared byte for byte by lms's `api:check`; every Phase 18 specification change adds to its drift until lms regenerates it in its own workstream (`.planning/PROJECT.md`: each application's typed client is regenerated by its own workstream). Phase 18 never edits `apps/lms`; the pilot carries the regeneration to lms.
6. **The generated Strapi types** (form 10). `apps/backend/types/generated/contentTypes.d.ts` is regenerated and committed with 18-04's schema change, and with no other plan's. Its diff adds the two reasons to `csrm-risk` and the `csrm-saved-view` type; no attribute type changes. `components.d.ts` does not change.

**Phase 18 code review addition (2026-11-22; R12, ruled by the pilot in 18-PLAN-CHECK E-11).** Position 1's disclosure to `demo` also names `apps/csrm/e2e/showcase/02-assessment.spec.ts` :138 to :151, the step that confirms each AI proposal: it presses each `Confirm remaining (n)` on the Overview, then expects `every requirement is met but the review`. Since 18-17 each risk's `Confirm remaining` is in its own detail sheet on the Risks route, so that step breaks too, even once :125 is updated. For demo's update, `confirmRiskAiValuesInSheets` in `apps/csrm/e2e/helpers/assessment-release.ts` already confirms each risk's remaining AI-proposed fields in its sheet. The showcase itself stays frozen and unchanged (ruling 19). Found by Phase 18's code review (`18-REVIEW.md`, TE-09).

**Backward compatibility.** Every change is additive for every existing caller: new operations, new optional read fields, new enum values on csrm's own reads and errors, and one optional key on the risk PATCH that a caller without it never sees. The closed scales refuse new off-scale input on csrm's own write paths only, and never rewrite or refuse a stored value. No existing operation, grant, role, reason or response shape is removed or narrowed.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi route change for Phase 18 lands before the pilot's dated approval of the three Phase 18 records (`phase-18-risk-scales-and-rating-override.md`, `phase-18-saved-views.md` and this one) and the seven Phase 18 amendments, to the Phase 16, 19 (import tolerance; exports), 17, 17.1 (acceptance; review) and 17.2 records (D-01, G-6). Plan 18-02 adds pure modules only, and plan 18-03 changes the web only.

Status: **approved by the pilot on 2026-11-19** (G-6). The pilot checked the all-or-nothing `risk_changes` with the one guard and the transition once, the per-cell compare-and-set, the bounds with koa-body's 1,048,576-byte backstop, the import and the view export, and that every Function is API-only and human-only, with no grant to the Security Analyst Agent, the service identity or the Requestor birthright. Executor decisions 2 (ten routes: lms's non-SCIM served count goes from 161 to 171) and 3 (`IMPORT_PREVIEW_CHANGED` keeps Phase 19's executed 409, which binds 18-08) are confirmed.

## Phase 18 code review amendment (2026-11-22, proposed): text bounds on the bulk save (R2)

Found by Phase 18's code review (`.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-REVIEW.md`, BB-02, Warning) and approved in principle by the pilot's execution ruling E-11 (18-PLAN-CHECK, R2), which asks for this text before anything is built. It amends "Bounds" (one new row) and step 6 of "The Bulk Change Operation", whose "required and bounded text" names no value.
- Today `risk_changes` checks a text field's type only. On PostgreSQL a `riskCategory` over 255 characters overflows its `varchar(255)` column (a Strapi `string`), and the save is answered 500, with no cell named. SQLite has no such limit, so the suite can't see it.
- The web's paste and cell editor already bound long text at 65,535 (`SAVE_TEXT_MAX_LENGTH`, with X1's `Use {n} characters or fewer.`), a bound Strapi does not hold.

| Bound | Value | Refusal |
| --- | --- | --- |
| A risk entry's `riskCategory` and `riskSubCategory` | at most 255 characters | 400 `RISK_CHANGES_INVALID`, the cell's reason `VALUE_TOO_LONG` |
| A risk entry's `issueStatement`, `riskStatement`, `riskCause`, `potentialImpact`, `inherentRatingRationale`, `residualRatingRationale`, `comments` and `treatmentPlan`, and a control entry's `evidence` | at most 65,535 characters | 400 `RISK_CHANGES_INVALID`, the cell's reason `VALUE_TOO_LONG` |

- **How it counts.** The bounds apply to the value as stored, after the parser's trim, and count UTF-16 code units (JavaScript's `String.length`), as the web counts its bound. So a value within 255 always fits the column.
- **When.** Each longer value is one invalid cell. It is decided with the other cells in step 6, before any write, and listed with every other invalid cell (up to R5's 5,000). No new reason: `VALUE_TOO_LONG` is already a cell reason.
- **What it doesn't change.** The two override reasons keep record 1's 500. `escalationDetails` stays a decision-only field, refused as before.
- **The import commit** reaches the same core, so its rows meet the same bounds. The import's own column bounds (255, and 10,000 for long text, `export-vocabulary.json`) are stricter and are checked first at the preview, so no import changes.
- **The single update and the create are unchanged.** `PATCH /api/v1/risks/{riskId}` and `POST /api/v1/risk_assessments/{assessmentId}/risks` keep today's checks. Bounding them would narrow existing operations, which is a separate decision.
- **Where the values come from.** The 255 is the database's own bound, which step 6's "bounded text" with this reason already promised, so the record now states it. The 65,535 is the value this amendment adds, and it is the web's existing bound, so nothing the web sends today is narrowed.
- **The web.** The paste and the cell editor take 255 for the two category columns, with X1's approved `Use {n} characters or fewer.` and `n` = 255 (no new words). `SAVE_TEXT_MAX_LENGTH`'s comment then names a real bound. W1 builds it.
- **The specification is unchanged.** `RiskCellReason` already lists `VALUE_TOO_LONG`, and `RiskChangesInvalidErrorResponse` already carries the cells. `USER_BEARER_OPERATION_COUNT`, both digests and lms's counts are unchanged.

**The proof, test-first.** In `apps/backend/tests/risk-changes.integration.test.ts`, one save sends risk A's `riskCategory` at 256 characters, a create's `riskSubCategory` at 256, and (once approved) risk B's `riskStatement` at 65,536. It must be 400 `RISK_CHANGES_INVALID` with exactly those `VALUE_TOO_LONG` cells, and persistence must be deep-equal before and after. Values at 255 and 65,535 are saved.

### Affected Workstreams

- **`csrm`** is the only caller of `risk_changes` and of the import commit (this record's "Affected Workstreams", position (1)).
- **The greps.** On 2026-11-22, at `444b5dba`, from the repository root:
  - `git grep -lE "api/v1/(saved_views|risk_assessments/[^ ]*/(risk_changes|risk_imports|risks/export))" -- apps packages docker scripts ':!apps/csrm' ':!apps/backend'` printed nothing (exit status 1).
  - Inside `apps/backend` the only files it names are csrm's own Phase 18 policy, catalogue and tests.
  - Grep B over `.planning/workstreams/iam/`, `.planning/workstreams/lms/` and `.planning/workstreams/demo/` printed nothing (exit status 1 each).
  - The showcase calls no Phase 18 path (exit status 1).
- **Backward compatibility:** csrm only. Its web already refuses text over 65,535 before a save. A category over 255 was a PostgreSQL 500 and becomes a named cell. No stored value is rewritten or re-checked.

**Approved by the pilot on 2026-11-22 (G-6; execution ruling E-12)**, as written. The pilot checked it against the JDL (`CsrmRisk`'s ratings, reasons and relations), `specification.json` (the operations and responses named, with no operation, route, Function, FunctionAPI or grant added and `USER_BEARER_OPERATION_COUNT` at 129), the role-function catalogue (unchanged), AGENTS.md (AI stays advisory, Strapi enforces, strict schemas), the shared-backend rule (the quoted greps find only csrm callers, lms's counts stay 133 and 171, and the change is backward compatible) and 18-CONTEXT's D-04, D-14 and D-15. Build it test-first as its proof says.

## Phase 18 code review amendment (2026-11-22, proposed): names beside ids in the import preview (R3)

Found by Phase 18's code review (BI-02, Warning) and approved in principle by E-11 (R3). It amends "Import of an Assessment's Risks and Mitigation Controls", the preview's "each update's field changes from old to new". Today a person's or a linked record's change carries only document ids, and a date its ISO form. So Review shows `Risk owner: Not set → kq3…`, and the analyst can't check who or what the commit will link. Review is the maker-checker control the import rests on: "review every row before anything is created or updated".

- **Two optional properties.** Each item of `RiskImportPreviewResponse.data.rows[].changes[]` gains `oldText` and `newText`, each `string | null` with `maxLength: 255`, beside `old` and `new`.
- **For relation and date fields only.** For any other field both are absent.
  - The people: `riskOwner`, `treatmentOwner`, `executiveApprover`, and a mitigation control's `controlOwner`.
  - The records: `riskType`, `informationSystemImpacted` and `informationAssetImpacted`.
  - The dates: `identifiedDate`, `targetDate`, `closureDate`, `riskCommunicationDate`, `treatmentResolveDate`, `implementationDueDate`, `implementedDate` and `reviewDate`.
- **Their values.**
  - A person is their `displayName`, and a record its `name`. `oldText` is the stored relation's name, which the preview's risk read now populates. `newText` is the name the import's lookup matched, which the lookup already reads.
  - A date is `dd/mm/yyyy`, the form the file, the export and the grid use.
  - A side that is empty is null.
  - Every name is a Strapi `string` attribute, so it fits 255 on PostgreSQL. A longer one, possible only on SQLite, is served cut to its first 255 characters.
- **`old` and `new` are unchanged.** They keep the values the commit writes (document ids and `YYYY-MM-DD`). So the preview record, its digest binding, drift, the commit and `RiskImportCommitResponse` are unchanged.
- **Narrative, never a gate.** The texts are read at the preview for the person reviewing. No check reads them, and the commit re-applies the owner and approver rules as before. The error report is built from the file and Strapi's record as before and doesn't carry them.
- **The specification.** The two properties join the change item's `properties` as optional. Its `required` list and its `additionalProperties: false` stay. `RiskImportPreviewResponse` is a Phase 18 schema that `PHASE18_CONTRACT_DELTA` strips whole, so it needs no before-image. `USER_BEARER_OPERATION_COUNT` and both digests are unchanged.
- **The web.** It parses the preview with a `.strict()` object (`apps/csrm/src/features/risk-table/risk-table-schema.ts`). So its parser accepts the two optional keys in the same commit that makes Strapi serve them, never later. Review prefers them, and its line keeps `{field}: {old} → {new}`, with no new words. The web half is W1's.

**The proof, test-first.** In `apps/backend/tests/risk-import.unit.test.ts`, a row whose Treatment owner reads `Jane Citizen` previews with a change whose `newText` is `Jane Citizen`, while `new` is her documentId. A stored owner's change carries their name as `oldText`, and a changed date carries `dd/mm/yyyy` on both sides.

### Affected Workstreams

- **`csrm`** is the only caller of the import preview (position (1)). The greps are those quoted under R2: no caller outside csrm, and nothing in iam's, lms's or demo's planning.
- **lms's generated client** drifts with the schema until lms regenerates it (position (5)). lms's counts are unchanged.
- **Backward compatibility:** csrm only. The properties are optional and additive. The one existing reader, csrm's web, is widened in the same commit that serves them, because its parser is strict.

**Approved by the pilot on 2026-11-22 (G-6; execution ruling E-12)**, as written. The pilot checked it against the JDL (`CsrmRisk`'s ratings, reasons and relations), `specification.json` (the operations and responses named, with no operation, route, Function, FunctionAPI or grant added and `USER_BEARER_OPERATION_COUNT` at 129), the role-function catalogue (unchanged), AGENTS.md (AI stays advisory, Strapi enforces, strict schemas), the shared-backend rule (the quoted greps find only csrm callers, lms's counts stay 133 and 171, and the change is backward compatible) and 18-CONTEXT's D-04, D-14 and D-15. Build it test-first as its proof says.

## Phase 18 code review amendment (2026-11-22, proposed): the 1,000-risk bound on every create (R4)

Found by Phase 18's code review (TS-01, Warning) and approved in principle by E-11 (R4). It amends "Bounds" (the creates row) and step 4 of "The Bulk Change Operation", which state the 1,000-risk cap (D-04) for the bulk save and the import only.
- Today the single risk create and the AI risk-suggestion accept count no risks, so an assessment can pass 1,000.
- From then on the analyst read (and so the Risks route), the risk table export and every import refuse that assessment.
- Nothing deletes a risk (D-16), and a withdrawn risk keeps its row and its number (D-06). So the assessment stays unreadable to every analyst until a database edit.

- **The two creates.** Each refuses a create when the assessment already stores 1,000 risks (`MAX_ASSESSMENT_RISKS`), with 409 `ASSESSMENT_RISK_LIMIT`, the existing reason, and the message the bulk save uses (`CSRM assessment Risk limit is exceeded.`). Nothing is written.
  - The single create is `POST /api/v1/risk_assessments/{assessmentId}/risks`.
  - The AI accept is an `accepted` decision on a `risk-suggestions` item ("Add to assessment") through `POST /api/v1/risk_assessments/{assessmentId}/ai_proposal_decisions`.
- **How it counts.** Every stored risk of the assessment counts, withdrawn ones included, as the bulk save counts them (`risk-changes.ts`).
- **When.** The count is taken inside the assessment's lock, on the transaction, before the create, so two concurrent creates can't both pass.
- **The AI accept rolls back whole.** Its decisions run in one `withMutableAssessmentMutation`, so the refusal rolls back every decision of the call, as its other refusals do.
- **What doesn't change.** The bulk save's and the import's own checks and the reads' bounds. The two exemption reasons in `apps/backend/tests/active-risk-readers.unit.test.ts` ("the 1,000-risk bound counts every stored Risk") become true for every create path.
- **The specification.** The reason is already in the published vocabulary (`409 ASSESSMENT_RISK_LIMIT (the new risks would take the assessment past its 1,000 risks)`), and both operations' 409 already serve `AssessmentWorkflowErrorResponse`.
  - The create's 409 description gains ", or (Phase 18 code review R4) ASSESSMENT_RISK_LIMIT when the assessment already stores 1,000 risks, withdrawn ones included". Its path is restored whole by `phase17-1-contract-before.json`, so it needs no before-image.
  - The AI decisions' 409, today `$ref: #/components/responses/AssessmentConflict`, becomes an inline response with the same schema and the description "The assessment aggregate is not in the required mutable workflow state, or (Phase 18 code review R4) ASSESSMENT_RISK_LIMIT: accepting a suggested risk would take the assessment past 1,000 stored risks, withdrawn ones included". Its path is restored by no earlier delta, so that 409's pointer joins `apps/backend/tests/fixtures/phase18-contract-before.json` as a before-image, copied from `PHASE_18_BASE`.
  - `USER_BEARER_OPERATION_COUNT` stays 129, and the iam- and lms-owned digests stay byte-identical. The shared `AssessmentConflict` response is unchanged.
- **The web.** Where it reads the create's refusal, it shows X1's approved `An assessment holds at most 1,000 risks.`. The AI accept shows 16-UI-SPEC :798's fallback, as its other refusals do. No new words. W1 builds it.

**The proof, test-first.** In `apps/backend/tests/risk-changes.integration.test.ts`, an assessment is filled to 1,000 risks with one of them withdrawn. Then:
- the single create is 409 `ASSESSMENT_RISK_LIMIT`, and persistence is deep-equal;
- an AI risk suggestion's accept is refused the same way;
- the bulk save's one create is refused, which proves that the withdrawn risk counts.

### Affected Workstreams

- **`csrm`** is the only workstream whose application creates a risk or decides an AI proposal.
- **The greps** are those quoted under R1 in `phase-18-risk-scales-and-rating-override.md`: no caller outside `apps/csrm` and `apps/backend`, and nothing in iam's, lms's or demo's planning. iam's `apps/backend/tests/iam-human-selectors.integration.test.ts` creates one risk on a fresh assessment, far below the bound, so it is unchanged.
- **lms's generated client** drifts with the two descriptions until lms regenerates it (position (5)). lms's counts are unchanged.
- **Backward compatibility:** csrm only. Every caller that stays under 1,000 sees no change. The refusal's schema and reason are already served by both operations, and no stored risk is rewritten.

**Approved by the pilot on 2026-11-22 (G-6; execution ruling E-12)**, as written. The pilot checked it against the JDL (`CsrmRisk`'s ratings, reasons and relations), `specification.json` (the operations and responses named, with no operation, route, Function, FunctionAPI or grant added and `USER_BEARER_OPERATION_COUNT` at 129), the role-function catalogue (unchanged), AGENTS.md (AI stays advisory, Strapi enforces, strict schemas), the shared-backend rule (the quoted greps find only csrm callers, lms's counts stay 133 and 171, and the change is backward compatible) and 18-CONTEXT's D-04, D-14 and D-15. Build it test-first as its proof says.

## Phase 18 code review amendment (2026-11-22, proposed): the first 5,000 cells and conflicts (R5)

Found by Phase 18's code review (TS-06, Warning) and approved in principle by E-11 (R5). It amends "Bounds" (one new row), steps 5 and 6 of "The Bulk Change Operation" ("with every conflicting cell", "listing every invalid cell") and "Per-Cell Compare-and-Set" ("Every conflict at once").
- The specification publishes `details.cells` and `details.conflicts` as 1 to 5,000 items, but the core lists every one.
- A body within the bounds can produce more. For example, 1,000 rows each naming six unknown records give 6,000 cells. That is a refusal the contract doesn't allow, and one the web's parser (`max(5_000)`) can't read, so the person gets a generic failure in place of the cell marks or the conflict resolver.

| Bound | Value | Refusal |
| --- | --- | --- |
| Cells listed in a `RISK_CHANGES_INVALID` refusal, and conflicts in a `RISK_CHANGES_CONFLICT` refusal | at most the first 5,000 | the same refusal, with the list cut there |

- **Which 5,000.** The first in the order the core checks them: updates, then creates, then control entries, each in the body's order. The status, the reason and the message are the same. No `details` property is added, and no total is served.
- **The rest are found on the next save,** once the person has fixed or resolved these. The grid's marks and the resolver already work through a refusal in passes.
- **Nothing else changes.** Every refusal is still decided before any write, and nothing is saved.
- **Where it applies.** It covers the bulk save and the import commit's `RISK_CHANGES_INVALID`. The single update's `RISK_CHANGES_CONFLICT` lists at most one conflict per field it carries, far below the bound. An import commit's stale cell is still `RISK_IMPORT_DRIFTED` and is unaffected.
- **The specification.** The bounds (1 to 5,000) stay. Only the words "every invalid cell" and "every stale cell" change, to "the first 5,000 invalid cells, in the order checked" and "the first 5,000 stale cells, in the order checked", in these places:
  - `RiskChangesInvalidErrorResponse`'s description and its `cells` description;
  - `RiskChangesConflictErrorResponse`'s description and its `conflicts` description;
  - the `risk_changes` 400 and 409 descriptions;
  - the import commit's 400 description.

  All of them are Phase 18 keys that `PHASE18_CONTRACT_DELTA` strips whole, so they need no before-image. `USER_BEARER_OPERATION_COUNT` and both digests are unchanged.
- **No new copy.** The web's parser now always holds the list it receives.

**The proof, test-first.** In `apps/backend/tests/risk-changes.integration.test.ts`, a save of 1,000 updates each naming six unknown records is 400 `RISK_CHANGES_INVALID` with exactly 5,000 cells, the first 5,000 in that order, and persistence is deep-equal. A conflict twin sends more than 5,000 stale bases and gets exactly 5,000 conflicts.

### Affected Workstreams

- **`csrm`** is the only caller of `risk_changes` and the import commit (position (1)). The greps are those quoted under R2.
- **lms's generated client** drifts with the descriptions until lms regenerates it (position (5)). lms's counts are unchanged.
- **Backward compatibility:** csrm only. Every refusal that lists 5,000 or fewer is unchanged. A longer one, which no caller can parse today, is cut to the published bound.

**Approved by the pilot on 2026-11-22 (G-6; execution ruling E-12)**, as written. The pilot checked it against the JDL (`CsrmRisk`'s ratings, reasons and relations), `specification.json` (the operations and responses named, with no operation, route, Function, FunctionAPI or grant added and `USER_BEARER_OPERATION_COUNT` at 129), the role-function catalogue (unchanged), AGENTS.md (AI stays advisory, Strapi enforces, strict schemas), the shared-backend rule (the quoted greps find only csrm callers, lms's counts stay 133 and 171, and the change is backward compatible) and 18-CONTEXT's D-04, D-14 and D-15. Build it test-first as its proof says.

## Phase 22 amendment (2026-12-06): retired Risk Types

Decided in Phase 22 (22-CONTEXT; 22-PLAN-CHECK iteration 2, rulings 1 to 35) and written on 2026-12-06 by plan 22-01, before any code changes it. Risk Type retirement is in `docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md` (record 3), "Active Risk Types". This record's own text above is unchanged except as this section states.

- **Bulk edits and the risk import** refuse a change to a retired Risk Type with 409 `RISK_TYPE_RETIRED`, per row in an import and per risk in a bulk save, through the one inner risk update; an unchanged stored type is always accepted.
- **Accepting an AI proposal** whose Risk Type was retired after it was proposed is refused 409 `RISK_TYPE_RETIRED` (ruling 12).
- **What does not change:** this record's bounds, the acceptance-round lock and the review log.
- **The Security Analyst Agent** (D-09): the agent's explicit grants this record names are withdrawn by 22-16 (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "The Service Agent's Role Review"); the Requestor birthright and every refusal of the service identity stand.

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the operations this amendment changes.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-06, at `1996b77b` (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"): grep B, Phase 22's own names, printed nothing over any of the three (exit status 1 each); the direct callers another workstream owns name no Phase 22 path or moved write; the showcase grep printed two demo scenarios, which record 1's position (1) covers.
- **This amendment's reach:** one reason on existing operations; no schema change, and no other workstream calls bulk edits or the risk import.

Phase 22 amendment status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
