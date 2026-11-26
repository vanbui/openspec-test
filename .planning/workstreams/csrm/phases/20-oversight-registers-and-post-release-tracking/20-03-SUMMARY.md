---
phase: 20-oversight-registers-and-post-release-tracking
plan: 03
subsystem: backend-schema-and-history-contract
status: complete
tags: [content-types, generated-types, unique-index, on-conflict-claim, risk-history, system-actor, release-baseline, contract-delta, history-labels, tdd]
requires:
  - "20-01's records R1 (phase-20-treatment-tracking.md) and R2 (phase-20-reminders-and-email.md) and the Phase 16 amendment, approved by the pilot at G-6 (precondition re-checked: form 11's two checks exit 0)"
  - "Phase 16's risk history (risk-history-changes.ts, risk-history.ts) and Phase 18 ruling 8's unrecognised fallback"
  - "contract-catalogue.integration.test.ts as Phase 18 left it (PHASE18_CONTRACT_DELTA, its strips, servedHuman, 129 and both digests)"
provides:
  - "CsrmRisk: treatmentProgress, treatmentCompletedAt, treatmentCompletedBy, treatmentEvidence, closedBy, closureReason, decisionReviewDate, decisionReviewOutcome"
  - "api::csrm-treatment-evidence.csrm-treatment-evidence (csrm_treatment_evidence) and api::csrm-reminder-delivery.csrm-reminder-delivery (csrm_reminder_deliveries, unique reminder_key), each core router only: []"
  - "risk-history-changes.ts: the fourteen kinds, post-release and scheduled-run, POST_RELEASE_KINDS, ACTOR_PARTS, RELEASE_BASELINE_CONTROL_FIELDS, buildReleaseBaselineChanges, parseReleaseBaseline"
  - "risk-history.ts: RiskHistoryEntry.actorDocumentId string | null, RiskHistoryBaselineEntry, RISK_HISTORY_TEXT_MAX_LENGTH, the per-kind rules"
  - "specification RiskHistoryEvent.kind and .sourceKind widened; the regenerated client; the web's lists, §12 labels and icons, historyEntryPresentation(event, { statusLabelOf })"
  - "PHASE20_CONTRACT_DELTA, phase20BeforeImages, phase20DeltaMissing, withoutPhase20Specification, withoutPhase20Catalogue, phase20Operations, PHASE20_CONTRACT_DELTA_PRESENT; tests/fixtures/phase20-contract-before.json (empty)"
affects: ["20-04", "20-05", "20-06", "20-07", "20-08", "20-09", "20-13", "20-14", "20-17"]
tech-stack:
  added: []
  patterns:
    - "Schema change and its regenerated contentTypes.d.ts in one commit, the diff checked to name only the approved attributes (form 10)"
    - "A column-level unique index (\"column\": { \"unique\": true }) and an INSERT … ON CONFLICT DO NOTHING RETURNING claim proven inside one transaction"
    - "History vocabulary widened on both sides of the contract in one commit; the read keeps serving unrecognised for an off-contract value (ruling 5, Phase 18 ruling 8's form)"
    - "Status labels passed into the zod-free domain by the on-demand sheet, so the measured routes' module graph gains no import"
key-files:
  created:
    - apps/backend/src/api/csrm-treatment-evidence/content-types/csrm-treatment-evidence/schema.json
    - apps/backend/src/api/csrm-treatment-evidence/controllers/csrm-treatment-evidence.ts
    - apps/backend/src/api/csrm-treatment-evidence/routes/csrm-treatment-evidence.ts
    - apps/backend/src/api/csrm-treatment-evidence/services/csrm-treatment-evidence.ts
    - apps/backend/src/api/csrm-reminder-delivery/content-types/csrm-reminder-delivery/schema.json
    - apps/backend/src/api/csrm-reminder-delivery/controllers/csrm-reminder-delivery.ts
    - apps/backend/src/api/csrm-reminder-delivery/routes/csrm-reminder-delivery.ts
    - apps/backend/src/api/csrm-reminder-delivery/services/csrm-reminder-delivery.ts
    - apps/backend/tests/treatment-schema.integration.test.ts
    - apps/backend/tests/risk-history-actor.unit.test.ts
    - apps/backend/tests/fixtures/phase20-contract-before.json
  modified:
    - apps/backend/src/api/csrm-risk/content-types/csrm-risk/schema.json
    - apps/backend/types/generated/contentTypes.d.ts
    - apps/backend/src/csrm/risk-history-changes.ts
    - apps/backend/src/api/csrm-risk-history-event/services/risk-history.ts
    - apps/backend/tests/risk-history-changes.unit.test.ts
    - apps/backend/tests/helpers/strapi-http-harness.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/risk-curation/risk-curation-domain.ts
    - apps/csrm/src/features/risk-curation/risk-curation-domain.test.ts
    - apps/csrm/src/features/risk-curation/risk-history-sheet.tsx
decisions:
  - "20-03: actorPart is required on every post-release row except release-baseline, whose closed envelope carries no part (20-05's ensureReleaseBaseline passes none), and refused on every other source, scheduled-run included (executor decision 4, pending the pilot)."
  - "20-03: The history read serves the contract's closed RiskHistoryChanges, so a post-release row's stored actorPart is not served until a read publishes it; a readable release baseline is served with changes null and is not counted as malformed (executor decisions 7 and 8, pending the pilot)."
  - "20-03: The web names a post-release row from its own fields (the decision outcome, exemptionReviewDate, isExempted, the treatment field changed, the evidence label) and leaves a line out when the row does not carry its value; the Became overdue line reads the row's treatmentResolveDate (executor decisions 11 and 12, pending the pilot)."
  - "20-03: progress-set takes §1's treatment icons (CircleDashed, Clock3, CircleCheck), as 20-UI-SPEC §12 says the label's icon, two icons beyond the plan's list (executor decision 10, pending the pilot)."
  - "20-03: phase20-contract-before.json stays empty: RiskHistoryEvent, the only key 20-03 modifies, is restored whole by phase17-contract-before.json (form 7's rule; the before-image decision)."
metrics:
  duration: 94min
  completed: 2026-11-23
  tasks: 3
  files: 23
estimate:
  tokens: 130000
  tasks: 3
actuals:
  tokens: 38000
  tasks: 3
  commits: 7
---

# Phase 20 Plan 03: Approved stored shapes and the post-release history contract Summary

The approved Phase 20 stored shapes now exist on a fresh boot, with their generated types committed: CsrmRisk's eight tracking, completion, closure and review facts, CsrmTreatmentEvidence, and CsrmReminderDelivery with a real unique `reminder_key` index, whose `ON CONFLICT DO NOTHING` claim returns one id and then none inside one transaction without aborting it. Phase 16's history now accepts the fourteen post-release kinds and the `post-release` and `scheduled-run` sources, a null actor for the scheduled run only, `actorPart` on post-release rows, per-kind reason bounds and the release-baseline envelope. The specification, the generated client and the web carry the same lists in one commit, so every Phase 20 row reads by name (20-UI-SPEC §12 and amendment 4) and never as "Change recorded". `PHASE20_CONTRACT_DELTA` is in place with 129 and both digests unchanged.

## Commits

| Task | Commit | Kind | Subject |
| --- | --- | --- | --- |
| 1 | `cf117d19` | RED | test(20-03): expect the approved risk tracking facts on a fresh boot |
| 1 | `25c7db73` | GREEN (tracer) | feat(20-03): add the risk's tracking, completion, closure and review facts |
| 2 | `55f562bf` | RED | test(20-03): expect the evidence and delivery tables and an exactly-once claim |
| 2 | `cfba9b3c` | RED, test correction | test(20-03): correct the evidence digest's column name to the boot's sha_256 |
| 2 | `3bd94a73` | GREEN | feat(20-03): add the treatment evidence and reminder delivery types |
| 3 | `ac07e674` | RED | test(20-03): expect post-release history kinds on both sides of the contract, the system actor and the baseline envelope |
| 3 | `f62d62ca` | GREEN | feat(20-03): publish the post-release history kinds and sources, with the system actor and the baseline envelope |

## Verifies (each extracted byte for byte, run detached on the committed tree)

| Task | Log | Result | Counts | Duration |
| --- | --- | --- | --- | --- |
| 1 | `$S/phase20/20-03-T1-verify.log` | `EXIT=0` | targeted 23 passed, 0 failed (treatment-schema 3, risk-register 20); guards 1,902 tests, 1,890 passed, 0 failed, 12 skipped | guards 830.1 s |
| 2 | `$S/phase20/20-03-T2-verify.log` | `EXIT=0` | treatment-schema 7 passed; guards 1,902 tests, 1,890 passed, 0 failed, 12 skipped | guards 656.5 s |
| 3 | `$S/phase20/20-03-T3-verify.log` | `EXIT=0` | `api:check` clean; vitest 15 files, 577 passed; typecheck and the style check pass; targeted 119 passed, 0 failed; guards 1,903 tests, 1,891 passed, 0 failed, 12 skipped; performance spec 16 passed; form 17's two groups pass; clean tree | targeted 56.1 s; guards 655.3 s; Playwright 1.6 min |

Pre-commit runs (form 6, `grading:build` first, form 6b's computed guards):
- Task 1 GREEN: 23 passed; guards 1,890 passed, 0 failed, 12 skipped (684 s).
- Task 2 GREEN: the first run found the test's wrong column name (`sha256`; the boot names it `sha_256`), corrected in `cfba9b3c`; then 7 passed; guards 1,890 passed, 0 failed, 12 skipped (676 s).
- Task 3 GREEN: 118 of 119 targeted passed and the guards 1,890 passed with 1 failure, both the same test: `lms-transport-contract.unit` compares the working tree's specification with `git show HEAD:`, so it can only pass once the specification is committed (X6's order). It passed on the committed tree straight after the commit (9 of 9 with `risk-history-authors.unit`) and in the verify.
- RED runs: Task 1 3 of 3 failed (`Invalid key treatmentProgress`, missing columns); Task 2 3 of 7 failed (the route probe passes before and after, as a guard); Task 3 actor unit 4 of 4, changes unit 1 of 13, treatment-schema 1 of 9 (`RISK_HISTORY_ENTRY_INVALID: kind`), contract 1 of 44 (`phase20DeltaMissing is not defined`), web 8 of 56 failed.

The targeted lists are the plan's own `<automated>` lists (form 6). The change set reaches the history writer, the content-type schemas and the contract, so the verify's list holds `contract-catalogue`, `risk-curation.integration` and `lms-transport-contract.unit`; `served-operations` and `authorization-matrix` are unchanged because no route, grant or catalogue entry changed.

## Route bytes (form 14; E-1)

| Route | Base (Phase 18 gate) | Before GREEN (E-1, candidate tree) | After GREEN (verify, committed tree) | Limit |
| --- | --- | --- | --- | --- |
| The Risks route `/app/review/assessments/{documentId}/risks` | 299,398 | 299,401 | 299,400 | `FLOOR_STOP` 299,850 |
| `/app/requests/{documentId}` | 283,198 | 283,060 | 283,061 | 300,000 |
| `/app/risks` | (3,491 left) | 296,538 | 296,539 | 300,000 |
| `/app/risks/{documentId}` | 270,621 | 270,665 | 270,663 | 295,000 |
| `/app` (both actors) | 234,359 | 234,361 | 234,362 | 300,000 |
| the editor | 411,645 | 412,773 | 412,770 | 455,000 |
| import | 259,369 | 259,375 | 259,377 | 300,000 |
| `/app/assessments/{documentId}` | 283,615 | 283,656 | 283,655 | 300,000 |
| its history | 241,479 | 241,481 | 241,483 | 300,000 |
| `/app/reports/risk-exposure` | — | 272,519 | 272,520 | 300,000 |
| `/app/admin/controls` | — | 264,852 | 264,853 | 300,000 |
| `/app/notifications` | — | 245,384 | 245,393 | 300,000 |

The Risks route spends 2 bytes (450 left above the floor). The sheet's new icons and its `statusLabel` import stay in the on-demand history chunk, and `risk-curation-domain.ts` gained no import.

## Form 17

`$S/phase20/20-01-form17.sh`, unchanged: `FORM17_OK`, `EXIT=0` before the GREEN commit (`$S/phase20/20-03-form17-pre.log`), and Task 3's verify ran the same two groups (`lms-fixed-inputs`, `e2e-helpers`) from the base's frozen gate script on the committed tree and passed. No lms fixed input, frozen helper, `playwright.config.ts` or path containing `keycloak` changed.

## What was built

**Task 1 (tracer).** `csrm-risk/schema.json` gains the eight attributes, in order, after `acceptanceState`; `closureDate` and `treatmentStatus` are unchanged. `contentTypes.d.ts`'s diff holds exactly those eight. A fresh boot has the six columns and the link tables `csrm_risks_treatment_completed_by_lnk` and `csrm_risks_closed_by_lnk` (read from `strapi.db.metadata`, as the record names them), both unidirectional. The seeded released risk reads all eight as null. Its analyst detail (`GET /api/v1/risks/{id}`) and the released assessment (`GET /api/v1/risk_assessments/{id}` as its requestor) project none of them, and read deep-equal before and after all eight are written. The Document Service refuses `treatmentProgress: "Overdue"` and `decisionReviewOutcome: "pending"`.
- **The type's readers outside the API** are the four csrm seeds: `bootstrap/reconcile-development-public-permissions.ts`, `seed-analyst-insights.ts`, `seed-assessment-workflow.ts` and `seed-risk-register-workflow.ts`. Every boot in these runs loads them, and the seeded workflow fixtures this plan's tests use load through them.

**Task 2.** Both type folders copy 16-03's minimal form, with the core router `only: []` and `draftAndPublish: false`. The executed link-table names are exactly the plan's: `csrm_treatment_evidence_risk_lnk`, `_assessment_lnk`, `_progress_note_lnk`, `_uploaded_by_lnk`, `_removed_by_lnk`, and `csrm_reminder_deliveries_recipient_lnk`, `_notification_lnk`, `_risk_lnk`, `_assessment_lnk`. One difference: the evidence digest's column is `sha_256` (Strapi's snake case), not `sha256`.
- **The index.** `PRAGMA index_list` shows exactly one unique index whose only column (`PRAGMA index_info`) is `reminder_key`. Its name comes from Strapi's `getUniqueIndexName([table, column])`, which gives `csrm_reminder_deliveries_reminder_key_unique`. That name is derived from the naming code, because the test asserts the index's column, not its name.
- **The claim.** Inside one `strapi.db.transaction`, the claim (`insert … onConflict("reminder_key").ignore().returning("id").transacting(trx)`) returns one id and then none. A count in the same transaction still runs, and one row commits.
- **The columns.** The raw insert's eight columns match `strapi.db.metadata`.
- **No route.** `GET /api/csrm-treatment-evidences` and `GET /api/csrm-reminder-deliveries`, and their id paths, answer 404 for every harness identity.
- **The harness.** `CsrmFixtureUid` gains the two UIDs, and nothing else in the harness changed.

**Task 3.**
- **The vocabulary.** `RISK_HISTORY_KINDS` and `RISK_HISTORY_SOURCES` gain the fourteen kinds and two sources. `POST_RELEASE_KINDS` (the fourteen plus `control-implementation-updated`) and `ACTOR_PARTS` are exported. `buildRiskHistoryChanges` takes an optional `actorPart`, which the parser accepts only from the closed list.
- **The baseline.** `buildReleaseBaselineChanges({ risk, controlImplementations, fields })` builds `{ schemaVersion: 1, baseline: { risk, controlImplementations } }`: every listed field, normalised as the history normalises it, and each implementation's `RELEASE_BASELINE_CONTROL_FIELDS` by its documentId. `parseReleaseBaseline` returns that frozen envelope, or null on any deviation. `parseRiskHistoryChanges` returns null for a baseline.
- **The writer.** `recordRiskHistory` refuses, and writes nothing, for each of these: a null actor off `scheduled-run`; a person on it; `scheduled-run` on any kind but `status-derived` and `release-baseline`; a post-release kind from another source; `post-release` on a pre-release kind; a post-release row without its part; a part on any other row; and a reason outside its kind's bound. `treatment-reopened` is undoable, and its reason is optional only on an Undo.
- **The read.** `readRiskHistory` serves the new values by name. A stored value off the contract still reads `unrecognised`.
- **The contract and the web.** The specification's two enums gain the values before `unrecognised`, and `api:generate` regenerated the client. The web's lists equal the specification's enums, a test proves it, and `entryBase` presents each kind with §12's label, icon and lines, and amendment 4's `Treatment status set to {label}`. The sheet passes `statusLabel('treatment', …)` and gains the new icons.
- **The contract delta.** `PHASE20_CONTRACT_DELTA` (`designNoteIndex: 19`, `designNotePrefix: "Phase 20 "`, every list empty) is in place, with its helpers. Its strips run innermost in both chains, `phase20Operations` is left out of `servedHuman`, and a removal test follows Phase 18's form. That test also pins the widened enums positively, because the edit sits inside a key phase17's fixture restores and so moves no digest. The earlier deltas and fixtures are byte-identical to the base (the verify proves it).

## The before-image decision for `RiskHistoryEvent`

`RiskHistoryEvent` is the only existing key 20-03 modifies, and `phase17-contract-before.json` restores it whole (pointer `/components/schemas/RiskHistoryEvent`), as it did for Phase 18's `sourceKind` widening. So by form 7's rule `phase20-contract-before.json` holds no entry: `{ "schemaVersion": 1, "specification": [], "catalogue": [] }`. The Phase 16 record's Phase 20 amendment says the widened enums have "their before-image in apps/backend/tests/fixtures/phase20-contract-before.json". The plan's explicit decision and form 7's rule win, and that sentence is carried to the pilot (finding 5).

## Guards (form 6b)

The computed list holds 79 files plus `iam-write-discipline.unit` and `.integration` (81). The new schemas, the writer rules and the vocabulary reach these guards, all passing unchanged: `active-risk-readers.unit`, `released-read-ownership-scan.unit`, `risk-table-write-scan.unit`, `risk-no-delete.unit`, `iam-schema-contract.unit`, `analyst-insights.unit`, `iam-write-discipline.unit` and `.integration`, `lms-transport-contract.unit` and `contract-catalogue.integration`, which gained one test. No guard needed an edit. `risk-history-authors.unit` reads `parseRiskHistoryChanges` but is not in the computed list, so it was run separately on the committed tree (passed).

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 1 - Bug] The evidence test named the digest column `sha256`**
- **Found during:** Task 2's GREEN pre-commit run.
- **Issue:** Strapi snake-cases `sha256` as `sha_256`, so the RED expectation was wrong, not the schema.
- **Fix:** The test expects `sha_256`.
- **Files modified:** `apps/backend/tests/treatment-schema.integration.test.ts`
- **Commit:** `cfba9b3c` (its own test correction, before the GREEN).

**2. [Rule 3 - Blocking] A widened union broke an existing caller's type**
- **Found during:** Task 3's GREEN typecheck.
- **Issue:** `control-implementation-workflow.ts` types its fields as `RiskHistoryEntry["changes"]["fields"]`. Widening `changes` to a union with the baseline envelope broke that type.
- **Fix:** The baseline row is its own `RiskHistoryBaselineEntry` type, which `recordRiskHistory` and `validEntry` accept beside `RiskHistoryEntry`, so the caller is unchanged.
- **Files modified:** `apps/backend/src/api/csrm-risk-history-event/services/risk-history.ts`
- **Commit:** `f62d62ca`

**3. [Rule 3 - Blocking] Task 3's RED needed an ambient declaration to compile**
- **Found during:** Task 3's first RED run.
- **Issue:** The backend's `noEmitOnError` meant the RED assertion `PHASE20_CONTRACT_DELTA_PRESENT`, which calls the not-yet-written `phase20DeltaMissing`, stopped every RED file from compiling.
- **Fix:** The RED commit declares the function ambiently, so the suite compiles and fails at run time with `phase20DeltaMissing is not defined`. The GREEN commit replaces the declaration with the definition and the delta, in the commit that first changes the specification (form 7).
- **Commits:** `ac07e674`, `f62d62ca`

### Other deviations

**4. The pre-commit run could not pass `lms-transport-contract.unit`.** The test compares the working tree's specification with `HEAD`'s, so it fails until the specification is committed (X6's order). It passed on the committed tree and in the verify.

**5. The tracer gate.** Task 1 is a `tracer`. With auto mode off, the GSD default would stop for a human check after it. The plan is `autonomous: true`, and the common rules list no tracer stop, so the executor did not stop. The gate was the tracer's verify re-run end to end on the committed tree (`EXIT=0`), after the pre-commit run of the same checks. 20-02 ran a third, separate run for this gate. (Executor decision 3.)

**6. Something staged the regenerated client.** After `pnpm --dir apps/csrm api:generate`, `apps/csrm/src/lib/api/generated/schema.d.ts` showed as staged (`M `) before any `git add`. The cause wasn't found, and nothing else was staged. The file was committed in the GREEN as the contract chain requires.

## Executor decisions (pending the pilot's confirmation)

1. **The evidence schema's required facts** copy Phase 14's attachment: `fileName`, `fileType`, `byteSize`, `sha256`, `uploaderPart`, `uploadedAt` and `scanStatus` are required, and the relations are optional. `sha256` keeps Phase 14's 64-character length bounds, and its lowercase-hex form is left to the writer (20-07), as Phase 14 does.
2. **The delivery's required facts** are `reminderKey`, `kind` and `emailStatus` (record 2). `emailAttempts` has default 0 and minimum 0.
3. **The tracer gate** is the committed-tree verify (deviation 5).
4. **`actorPart`** is required on every `post-release` row except `release-baseline` (its closed envelope carries no part, and 20-05's `ensureReleaseBaseline` passes none). It is refused on every other source, `scheduled-run` included.
5. **The kind and source rules, both ways.** `post-release` writes only `POST_RELEASE_KINDS`, so a `created`, `updated` or `withdrawn` row cannot claim it, and `scheduled-run` writes only `status-derived` and `release-baseline`.
6. **`treatment-reopened` is undoable** (20-06's completion Undo). On an Undo its reason is optional, but still at most 500 characters when given.
7. **The analyst history read serves the contract's closed `RiskHistoryChanges`** (`additionalProperties: false`, and the web's parser is strict). A post-release row's stored `actorPart` is therefore stripped from the served envelope until a read publishes it (finding 2).
8. **A readable `release-baseline` row** is served with `changes: null` and not counted as malformed (no warning). The web reads it as `Values at release recorded` (`ShieldCheck`), never as unreadable. `How this risk stood at release:` and its value list show only once a read serves the values, and no read does yet.
9. **`RiskHistoryBaselineEntry`** is a separate entry type (deviation 2).
10. **`progress-set`'s icon** is §1's treatment-family icon for the new value (`CircleDashed`, `Clock3`, `CircleCheck`), because 20-UI-SPEC §12 gives "the label's icon". That adds `CircleDashed` and `CircleCheck` beyond the plan's icon list. An unknown value falls back to `Clock3`, and with no value the label is `Progress set`.
11. **`Became overdue`'s line** reads the resolve date from a `treatmentResolveDate` change in the row's own fields, and is left out when the row has none (finding 3). The date reads as X-3's `20 November 2026`, through a local `Intl` formatter, so the domain gains no import.
12. **Labels from a row's own fields:**
    - `Acceptance not confirmed` when `decisionReviewOutcome` changes to `not-confirmed`;
    - otherwise `Exception renewed` when `exemptionReviewDate` changed, else `Acceptance confirmed`, with `Next review by {date}` from `decisionReviewDate`;
    - `Time-limited exception ended.` when `isExempted` goes from true to false;
    - `treatment-changed` named by the first of the resolve date, the plan and the owner, falling back to `Treatment plan changed`;
    - the file name from the `evidence` field's label (20-07's form);
    - `Mitigation control delivery recorded` only with the source `post-release`.

    20-06 to 20-08 write these fields, as their plans describe.
13. **No source line for the new sources.** `historySourceLine` returns null for `post-release` and `scheduled-run`, because the attribution names them (20-17).
14. **The sheet imports `statusLabel` from `status-badge.tsx`** (measured: the Risks route spends +2).

## Findings for the pilot

1. **The history reason bound is 500 on both sides of the contract, but Phase 20's notes and rationales run to 2,000.** `RiskHistoryEvent.reason` has `maxLength: 500` in the specification, and the web's `riskHistoryEventSchema` reads it with `.max(500)`. A `progress-noted`, `residual-reviewed` or `decision-reviewed` row longer than 500 characters (20-06, 20-08) would break the contract. On the analyst history it would also fail the web's whole page parse, because the page schema is strict. The reason sits inside `RiskHistoryEvent`, which phase17's fixture restores whole, so widening it to 2,000 needs no before-image. It is still a contract change no plan names yet. **The pilot decides which plan widens it** (20-06, which writes the first 2,000-character note, is the natural owner).
2. **`actorPart` is not in the specification.** 20-09's plan says the owner history "reuses 16's history event schema with 20-03's `actorPart`". 20-03 changes only the two enums, as its plan says, so `RiskHistoryChanges` (closed) has no `actorPart`. No earlier fixture restores `RiskHistoryChanges`, so adding it in 20-09 needs a before-image entry in `phase20-contract-before.json` (form 7). 20-09's plan treats that as a stop ("if a base key turns out to need changing, the executor stops and reports it"). **The pilot may wish to rule this before 20-09.**
3. **`Became overdue` needs the resolve date in the row.** 20-UI-SPEC §12's `The resolve date, {date}, passed.` needs the date, and no plan says the `status-derived` row records it. For the line to show, 20-06's and 20-14's writers should record a `treatmentResolveDate` field change in the row, for example `{ from: date, to: date }`. Without one, the row reads `Became overdue` with no line.
4. **Scheduled-run rows read "by a Security Analyst" until 20-17.** The sheet's attribution falls back to `a Security Analyst` for a null actor. The plan leaves the `by CSRM` attribution to 20-17, and no plan before 20-14 writes a `scheduled-run` row, so nothing shows it before then.
5. **The Phase 16 record's Phase 20 amendment** says the widened enums' before-image is in `phase20-contract-before.json`. By form 7's rule and this plan's decision, `phase17-contract-before.json` holds it and the Phase 20 fixture is empty. The sentence may want the pilot's correction.

## Known Stubs

None. `phase20-contract-before.json` is empty by decision (form 7). `PHASE20_CONTRACT_DELTA`'s empty lists are by design until 20-06 adds the first keys. The `release-baseline` value list waits for a read that serves the values (decision 8). None of these is a stub.

## Threat Flags

None. No route, grant or read was added: both new types mount no route (`only: []`, proven by the 404 probe), and the history read serves no new field.

## Self-Check: PASSED

- Every created file listed above exists, and every commit listed above is on `csrm` (checked after writing).
- `git status --short` shows only ` M .planning/workstreams/csrm/.verification-ledger.json`.
