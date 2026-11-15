---
phase: 17-mitigation-response-and-residual-reassessment
plan: 08
subsystem: participant-lists-and-exports
tags: [my-risk-assessments, participation-repository, sql-twin, exports, status-mapping, contract, catalogue, authorization-matrix, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-07's whereViewerMayReadAssessment / whereViewerParticipates (PARTICIPATION_SQL_NAMES), findReadableAssessment, isReleasedAssessment, whereAssessmentReleased, whereAssessmentReadable, PARTICIPATION_POPULATE, AssessmentStage, ParticipantPart, fixtures.participant and the seventh caller; 17-03's participationOf, participationFactsFrom, deriveAssessmentStage and the round and response types; PHASE17_CONTRACT_DELTA and phase17-contract-before.json; PHASE_17_BASE"
  - phase: 19-csv-export-and-import-hardening
    provides: "19-10's My and analyst assessment export views, the released export and the ownership scan; 19-04's label vocabulary and its parity test"
provides:
  - "assessment-participation-repository.ts: parseMyRiskAssessmentFilters, myRiskAssessmentViewer, countMyRiskAssessments, selectMyRiskAssessmentIds, listMyRiskAssessments, myRiskAssessmentRatingSummary, loadAssessmentRoundFacts, assessmentStagesFor, riskSummariesFor (moved from the controller)"
  - "GET /v1/my_risk_assessments: every participation the viewer may read now, for every actor, with stage, parts, ownRiskCount, roundNumber, awaitingYourResponse, roundOpenedAt and yourResponseDraft; filters[part], filters[stage], filters[awaiting]=me with exact totals; the rating summary over released participations"
  - "AssessmentSummary.stage on the analyst list (D-06); MyRiskAssessmentSummary and MyRiskAssessmentListResponse"
  - "the released export open to every participant: 404 for a non-reader (no event), 409 ASSESSMENT_NOT_RELEASED before release, the same tables once released"
  - "the My export through the repository; the web's interim filters[stage]=released on listMyReleasedAssessments and exportMyRiskAssessments until 17-18"
  - "statusPresentation families stage, response, proposal, aiCitation; the vocabulary's stage label family and hidden Stage / Your part columns"
  - "web: myRiskAssessmentListResponseSchema (contract bounds only) and the released-only releasedAssessmentSummarySchema, both server-only; assessmentSummarySchema and the Risk register picker parse stage"
  - "catalogue: six restated FunctionApi descriptions; matrix: the participant export variant and the seventh caller's list and summary outcomes"
affects: [17-09, 17-10, 17-15, 17-16, 17-17, 17-18, 17-19, 17.1]

actuals:
  tokens: 47200  # chars/4 over the realised diff 24c69bac..80a9733e (188,737 bytes of changed lines, 36 files)
  tasks: 3
  commits: 7  # three RED, three GREEN, one deviation fix; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "A participation repository in the review-queue pattern: SQL selects and counts ids under one criteria builder (the record-read check's SQL twin plus the closed filters), the Document Service hydrates the window, and participationOf re-checks each item in memory and gives its parts"
    - "Round and response link tables resolved from Strapi's metadata at run time, checked as plain identifiers before any query names them"
    - "A list export's hydrate re-reads its batch through the list's own repository under the same scope and filters (BE1-06)"
    - "Server-only parsers in assessment-server-schema.ts; the client module carries only the type"

key-files:
  created:
    - apps/backend/src/api/csrm-assessment/services/assessment-participation-repository.ts
  modified:
    - apps/backend/src/api/csrm-assessment/services/assessment-scope.ts
    - apps/backend/src/api/csrm-assessment/services/released-assessment-read.ts
    - apps/backend/src/api/csrm-assessment/controllers/csrm-assessment.ts
    - apps/backend/src/csrm/exports/export-views.ts
    - apps/backend/src/csrm/exports/export-vocabulary.json
    - apps/csrm/src/features/exports/export-vocabulary.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - apps/csrm/src/features/assessments/assessment-schema.ts
    - apps/csrm/src/features/assessments/assessment-server-schema.ts
    - apps/csrm/src/features/assessments/assessment-service.ts
    - apps/csrm/src/features/risks/risk-schema.ts
    - apps/csrm/src/components/csrm/status-badge.tsx
    - apps/backend/tests/participant-read.integration.test.ts
    - apps/backend/tests/exports.integration.test.ts
    - apps/backend/tests/fixtures/authorization-matrix.ts
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/backend/tests/fixtures/phase17-contract-before.json

key-decisions:
  - "My risk assessments reads one repository over whereAssessmentReadable; parts and owned Risks come from participationOf over the hydrated facts, which also re-checks each item"
  - "roundNumber is the open response round's number, else the latest response round's; awaitingYourResponse is the viewer's response in the open round being requested or draft, and filters[awaiting]=me reads the same fact in SQL"
  - "The full My parser and the released-only parser live in the server-only assessment-server-schema.ts; ReleasedAssessmentSummary is a type in assessment-schema.ts, so no client path gains a parser"
  - "The hidden Stage and Your part columns follow Released, because the vocabulary refuses a visible column after a hidden one; 17-18 orders them when it shows them"
  - "Your part is written as the parts joined by a middle dot, the risk owner part with its count (Risk owner · 2 risks)"
---

# Phase 17 Plan 08: Participant Lists and Exports Summary

My risk assessments now lists every assessment a person takes part in and may read now, through one repository over the participant SQL predicate. Each item carries its stage, the person's parts and owned Risks, the response round and whether a response is awaited. Its filters give exact totals. The analyst list carries the stage. The released export opens to every participant (409 before release, 404 for anyone else), the My export reads the list's own repository, and the stage family is in the one status mapping and Phase 19's vocabulary.

## Performance

- **Duration:** 65 min (14:37Z to 15:42Z on 2026-11-06, host clock)
- **Tasks:** 3 of 3, each test-first
- **Files:** 36 changed (1 created)

## Accomplishments

- **Task 1 (D-06, D-28; RD-B1, RD-W4, RB-W1):**
  - New repository `assessment-participation-repository.ts`: the closed parser, the count, the ordered ids, the hydrated window and the rating summary, all through `whereAssessmentReadable` (which delegates to 17-07's `whereViewerMayReadAssessment`). It writes no requestor compare or link of its own; Phase 19's ownership scan still finds the rule only in its two modules.
  - The analyst list items carry `stage`, from `assessmentStagesFor`: one batched round read per page.
  - `readableAssessmentFilters` and the owner branch of `buildAssessmentCollectionQuery` are deleted, with the unit case.
  - The My export reads the repository.
  - The specification gains `AssessmentSummary.stage`, `MyRiskAssessmentSummary`, `MyRiskAssessmentListResponse` and the three filters, and the My operations' text is restated.
  - On the web: the two My parsers, the stage on both list parsers and on the Risk register picker, and the interim `filters[stage]=released`.
- **Task 2 (D-06, D-29; RB-W2):**
  - The released export's participant path answers 404 for a non-reader (no event), 409 `ASSESSMENT_NOT_RELEASED` with one `export.refused` line before release, and the same tables once released. The specification's description and 409 text say so.
  - `statusPresentation` gains the ten rows of 17-UI-SPEC §1.
  - The vocabulary gains `labels.stage` and hidden `stage` / `yourPart` columns, in both byte-identical copies.
- **Task 3 (D-65, D-75):**
  - Six catalogue descriptions are restated, both copies byte-identical, and Phase 19's export table pins the My export's.
  - The matrix states the participant export variant and the seventh caller's list and summary outcomes.

## Task Commits

1. **Task 1 RED:** `7c53ad0a` test(17-08): expect My risk assessments to list every participation
2. **Task 1 GREEN:** `49668492` feat(17-08): list every assessment a person takes part in
3. **Task 2 RED:** `f76a2a1f` test(17-08): expect participants to export what they read
4. **Task 2 GREEN:** `775b7cba` feat(17-08): open the released export to every participant
5. **Deviation fix:** `9e54441c` fix(17-08): list the hidden Stage and Your part columns after the visible ones (deviation, Rule 1)
6. **Task 3 RED:** `6b2ae15d` test(17-08): expect lists and exports to disclose nothing beyond participation
7. **Task 3 GREEN:** `80a9733e` docs(17-08): describe the participant reads in the catalogue

## Verification

Each `<automated>` verify was written byte for byte to a file in `$S` and run under bash after `source node24.sh`, on the committed tree, because `api:check` compares the working tree with the index.

- **Task 1** (`17-08-T1-verify.sh`, log `17-08-T1.log`): exit 0.
  - `api:check` clean. Web: 1,157/1,157 in 32 files. Typecheck and the style check (0 violations) clean. Strapi `tsc` clean.
  - The six Strapi files: 144/144. Both digests and the bearer count 129 unchanged.
  - RED (`17-08-T1-red.log`, `17-08-T1-red-strapi.log`): 7 web cases and 3 Strapi cases failed.
  - Acceptance (`17-08-T1-accept.sh`): all 10 checks pass, the shared-schema check against the base among them.
- **Task 2** (`17-08-T2-verify.sh`, log `17-08-T2.log`): exit 0.
  - Web 272/272 in 6 files. The five Strapi files 106/106.
  - The first run (`17-08-T2-attempt1.log`) failed at vocabulary load: deviation 4, fixed in `9e54441c`.
  - RED (`17-08-T2-red.log`): 23 web cases and 3 Strapi cases failed.
  - Acceptance (`17-08-T2-accept.sh`): all 15 checks pass.
- **Task 3** (`17-08-T3-verify.sh`, log `17-08-T3.log`): exit 0.
  - The contract-catalogue file: 35/35.
  - **Full Strapi suite:** 3,765 passed, 0 failed, 36 skipped of 3,801 (1,990.5 s). That is 4 more passed than 17-07's 3,761.
  - RED (`17-08-T3-red.log`): the matrix and provenance files already passed (207/207), since Task 2 was in. The plan allows this; it is recorded here.
  - Acceptance (`17-08-T3-accept.sh`): all 5 checks pass.
- **Also run:** the full web suite, 6,866/6,866 in 257 files (`17-08-web-full.log`).
- **Not run:** Playwright, as the plan says. Route bytes were not measured (see "Route budget").

## What the pilot asked to be recorded

- **Link tables the repository resolves.** They are read from Strapi's metadata at run time (`resolveSqlNames`) and checked as plain identifiers:
  - the round's `assessment` link: `csrm_assessment_rounds_assessment_lnk`, `csrm_assessment_round_id` to `csrm_assessment_id`;
  - the response's `round` link: `csrm_round_responses_round_lnk`, `csrm_round_response_id` to `csrm_assessment_round_id`;
  - the response's `responder` link: `csrm_round_responses_responder_lnk`, `csrm_round_response_id` to `idambox_user_id`;
  - the columns `kind`, `number`, `opened_at`, `closed_at` and `status`.

  The assessment-to-request link and the gate column come from 17-07's `PARTICIPATION_SQL_NAMES`, which its oracle checks against the metadata. The mounted tests pass with these names.
- **How `roundOpenedAt` and `yourResponseDraft` are read.** `loadAssessmentRoundFacts` runs one batched read of the page's response rounds (`kind = response`). From it:
  - the open round is the one with no `closedAt`;
  - `roundNumber` is the open round's number, else the latest round's;
  - `roundOpenedAt` is the open round's `openedAt`, normalised to ISO, else null.

  A second read takes the viewer's responses in those open rounds. `awaitingYourResponse` is their status being `requested` or `draft`. `yourResponseDraft` is it being `draft`; it is false when no round is open or the status is anything else. `stage` comes from the same round facts.
- **Keys entered (X1).**
  - `PHASE17_CONTRACT_DELTA.schemas` gains `MyRiskAssessmentSummary` and `MyRiskAssessmentListResponse`.
  - The before-image fixture's `specification` list gains, each copied from `PHASE_17_BASE`:
    - `/components/schemas/AssessmentSummary` (after `AssessmentAiProvenance`);
    - `/paths/~1v1~1my_risk_assessments` (after `/v1/my_risk_assessments/export`);
    - `/paths/~1v1~1my_risk_assessments~1export` (after `/v1/risk_assessments/{assessmentId}/release`);
    - `/paths/~1v1~1risk_assessments~1{assessmentId}~1export` (after `/v1/risk_assessments/export`; the released export's restated description and 409 text, RB-W2).
  - Its `catalogue` list gains the six FunctionApis below.
  - Nothing else: no path, Function, FunctionApi or grant was added. Both digests and the 129 are unchanged.
- **The released export's restated text.** Its description and its 409 text are exactly "The operation's text" in the plan, and the acceptance check passes.
- **The My operations' restated text (decision 12, extended):**
  - the list's summary and its 200 text: `List the risk assessments the signed-in person takes part in, with their part and stage` (the 200 text without "List");
  - the export's summary: `Export the risk assessments the signed-in person takes part in as a CSV or XLSX file`;
  - the export's two description passages and its 200 opening, exactly as the plan words them.
- **Catalogue descriptions.**
  - The five widened reads now read as the plan words them (`… takes part in …`).
  - `function.my_exports.list_export_api.api.03` reads `Exports the current view of the risk assessments the signed-in person takes part in.`, and Phase 19's `phase19ExportRoutes` entry for `/v1/my_risk_assessments/export` carries the same text.
  - Names, URLs, Functions, `sourceEntities` and grants are unchanged.
- **Client-only bounds.**
  - None was removed from an existing parser. `boundedString` and `activeUserSchema` are unchanged since the base; the check passes.
  - The full My parser (`myRiskAssessmentListResponseSchema`) is written fresh, with no client bound on `documentId`, `assessmentNumber`, `summary` or `generatedBy`'s two strings.
  - The released-only parser keeps the analyst item's client-only bounds, so the grandfathered parity label still rejects a boundary payload.
- **The My export's columns.** `stage` and `yourPart` are hidden (`visible: false`) until 17-18 shows them in the list. They can be selected now through `columns`.
- **The My export's switch and the interim filter.** The My export moved onto the repository in Task 1's GREEN commit (`49668492`). The web's `exportMyRiskAssessments` and `listMyReleasedAssessments` send `filters[stage]=released` until 17-18 removes it.

## Deviations from Plan

### Auto-fixed issues

1. **[Rule 1] A pin the sweep missed: `assessment-workflow.unit.test.ts`.** Two tests built the owner scope of `buildAssessmentCollectionQuery` (`"owner"`) and asserted its Document Service owner filter. The owner branch is deleted with `readableAssessmentFilters`, so:
   - the query takes no scope argument;
   - the test now asserts that an owner state is refused there;
   - My risk assessments' parser accepts each status.

   Commit `49668492`.
2. **[Rule 1] A pin the sweep missed: `assessment-export-views.unit.test.ts`.** Its BE1-06 owner case asserted the owner filter in the hydrate. It now proves BE1-06 through the repository: the SQL lets three ids through, and the in-memory participant rule drops the two the rule refuses. The analyst case also proves the item's stage. The fake Strapi gains a chainable knex builder and the metadata. Commit `49668492`.
3. **[Rule 1] A second count pin in `status-badge.test.tsx`:** `toHaveLength(28)` for the rendered badges became 38. Commit `775b7cba`.
4. **[Rule 1] Vocabulary column order.** The plan placed the hidden columns after Request title. The vocabulary refuses, at load, a visible column after a hidden one (D-06), which failed the first Task 2 verify. They now follow Released in both views. Commit `9e54441c`.
5. **[Rule 1] My own RED test's transport mock.** A refused payload goes through `normalizeTransportError`, which the test had reset, so the test now sets its return value. I also moved the RED test's import of `myRiskAssessmentListResponseSchema` to `assessment-server-schema.ts`; see executor decision 1. Commit `49668492`.
6. **[Rule 1] The digest test's closed before-image lists** gained 17-08's four specification and six catalogue entries, as 17-04, 17-05 and 17-07 did (`49668492`, `775b7cba`, `80a9733e`).

**Tooling, no product effect.** No Strapi boot rewrote `apps/backend/types/generated`, so nothing was restored.

## Executor decisions (pending the pilot's confirmation)

1. **Parser placement for the route budgets.** `myRiskAssessmentListResponseSchema` and the released-only `releasedAssessmentSummarySchema` live in the server-only `assessment-server-schema.ts`. `ReleasedAssessmentSummary` is now a type in `assessment-schema.ts`, so the client modules that load that file carry no new parser, and lose the old one.
2. **Rounds.** `roundNumber` counts response rounds only (`kind = response`): the open one, else the latest.
3. **The awaited flag.** It is the viewer's response in the open response round having status `requested` or `draft`, in memory and in the `filters[awaiting]=me` SQL alike.
4. **List order.**
   - NULL sorts as the smallest value in both directions, kept on PostgreSQL by a CASE term, as the review queue does; the row id is the final tiebreak.
   - The search term is matched literally (escaped LIKE), not with Strapi's `$containsi` wildcards.
5. **The `status` parameter's text is now stale.** On the My operations it still says the list holds only completely released assessments. The filter now narrows every participation. The plan keeps every parameter other than the three filters unchanged, so 17-18, or the pilot, should restate it.
6. **No transaction.** The repository's raw reads run on the connection: no list, summary or export read opens a transaction.
7. **Your part text.** The parts are joined by a middle dot, and the risk owner part carries its count (`Risk owner · 1 risk`, `Requestor · Risk owner · 2 risks`), per 17-UI-SPEC's "Parts" rule and §11.
8. **About-sheet chips.** The My export's About sheet names the three filters as 17-UI-SPEC §11's filter labels give them: `Part`, `Stage` (the vocabulary's words) and `Response: Awaiting your response`.
9. **Repository signatures.** The repository takes a viewer `{ documentId, rowId }`, with the row id from the policy's `csrmAuthorization.viewerId`. `listMyRiskAssessments` takes a `start`/`limit` window and optional `documentIds` (the export's BE1-06 re-read), not `page`/`pageSize`. `riskSummariesFor` moved into the repository; the controller re-exports it.
10. **The rating summary** is one SQL read, no longer capped at 1,000 rows.
11. **The matrix's participant export variant** issues its denials (409 and 404). The mounted success proofs are cited as `seeAlso` and as the risk owner's `provenBy` on the My export.

## The assignment-offer gap

Untouched. No change reaches `allowedAssignmentActions`, `pickUpState`, the view's `actions` or `request-summary-facts.ts`.

## Route budget (for 17-10)

`status-badge.tsx` is a client module, and nearly every route renders a badge. It gains four families and five lucide icons: `EyeOff`, `MessageSquareReply`, `Hourglass`, `CircleSlash` and `Scale`.

`assessment-schema.ts` loses `releasedAssessmentSummarySchema` and its refinement, and gains one `stage` key.

`/app/requests/{documentId}` had 3,023 bytes of headroom on 2026-10-25. This plan runs no Playwright, so 17-10's measurement is the check; the icons are the likely cost. If it breaches, the attachment family's named-icon pattern (IN-506) would move the stage icons off routes that do not render a stage.

## Nothing to pass to lms

No change to `globals.css` or `served-operations.json`.

## Known Stubs

None.

## Threat Flags

None beyond the plan's register.
- T-17-20: rows and totals come from one predicate. Maya, before-gate and matrix `mustNotDisclose` cases cover it.
- T-17-21: 409 for a reader before release, 404 with no event otherwise, and the matrix variant.
- T-17-22: the closed parser, with 400 cases.

## Self-Check: PASSED

- `apps/backend/src/api/csrm-assessment/services/assessment-participation-repository.ts` exists.
- Commits `7c53ad0a`, `49668492`, `f76a2a1f`, `775b7cba`, `9e54441c`, `6b2ae15d` and `80a9733e` are in `git log`.
