---
phase: 18-risk-table-and-spreadsheet-interoperability
reviewed: 2026-11-22
depth: deep
diff_ranges: b33e46cb 6a5b9f1f -- apps docs ':!apps/backend/src/middlewares/lms-video-upload-body.ts' ':!apps/backend/tests/lms-video-upload-body.unit.test.ts' (PHASE_18_BASE to the gate commit; the merge segment d93bd118..8d4b00c4 is lms's own and its only apps files are the two exclusions, E-5; e60eb20c is a no-op merge, E-7; apps and docs are byte-identical between 6a5b9f1f and HEAD 6d7000a9)
gate_commit: 6a5b9f1f
files_reviewed: 342
findings:
  critical: 2
  warning: 49
  info: 59
  total: 110
status: issues_found
---

# Phase 18 code review

Eight independent, read-only `gsd-code-reviewer` lanes reviewed Phase 18's own change at deep depth, after 18-19's phase gate passed on attempt 2 (`EXIT=0`: web 9,379; Strapi 6,861 passed, 59 skipped; Playwright 357 passed, 40 skipped, 0 failed, 0 flaky). They read `git diff b33e46cb 6a5b9f1f -- apps docs`, without the lms merge segment's two `apps` files (342 files, +65,443 −14,973). `apps` and `docs` are byte-identical between `6a5b9f1f` and HEAD `6d7000a9`. Phase 17.2's review is the precedent: the lanes, the ids, the severities and the "Checked and sound" sections.

Every lane read the same brief (`$S/18-post/lane-common.md`):
- AGENTS.md and `.planning/PROJECT.md` "GSD Workstreams";
- the three approved Phase 18 records (`phase-18-risk-scales-and-rating-override.md`, `phase-18-bulk-risk-changes-and-import.md`, `phase-18-saved-views.md`) and the Phase 18 amendments to the 16, 17, 17.1, 17.2 and 19 records;
- `18-CONTEXT.md` and `18-UI-SPEC.md` by grep, with orchestrator amendments 1 to 5 and pilot amendments 1 to 19 (the amendments win);
- `docs/design/csrm-design-direction.md`;
- the plan check's canonical forms and execution rulings E-1 to E-10;
- the plans' threat registers;
- the executor decisions of 18-12 to 18-19, each given to the lane whose files it touches.

Every lane also made the same cross-cutting checks where its files reach:
- refusal parity;
- requestor isolation;
- AI staying advisory (the bulk save, the import and saved views are human-only);
- authorisation in Strapi;
- the shared backend;
- E-10's rulings and product gaps;
- the Risks route's 793 bytes.

Lane bodies are preserved verbatim below. Each finding's severity is its reviewer's own. Nothing is fixed here; the disposition comes after the pilot's rulings. No file is in two lanes, but lanes read each other's files for context, so some findings overlap (below). The worker's re-check of the lanes' key claims is at the end.

**Two process disclosures.** Lane BS wrote two temporary copies of `served-operations.json` (base and gate) to its own session scratchpad to diff them, outside the repository. Lane BB ran one `node -e` that read `csrm-risk/schema.json` and printed attribute names, which the brief's "no `node`" rule forbids. Neither ran project code or wrote to the repository; `git status --short` showed only the verification ledger throughout.

| Lane | Files | Critical | Warning | Info | Total |
|------|-------|----------|---------|------|-------|
| Backend scales and reads (BS) | 21 | 1 | 2 | 4 | 7 |
| Backend bulk save and saved views (BB) | 13 | 0 | 3 | 5 | 8 |
| Backend import and export (BI) | 17 | 0 | 5 | 6 | 11 |
| Strapi tests (TS) | 42 | 0 | 6 | 7 | 13 |
| Web data layer (WD) | 84 | 0 | 8 | 9 | 17 |
| Web grid (WG) | 26 | 0 | 10 | 11 | 21 |
| Web routes and surfaces (WR) | 106 | 1 | 11 | 10 | 22 |
| End-to-end tests and docs (TE) | 33 | 0 | 4 | 7 | 11 |
| **All lanes** | **342** | **2** | **49** | **59** | **110** |

**The two Criticals are data-integrity defects, not authorisation holes.**
- **BS-01:** a scale value that equals the stored one after trimming is "not sent" to the rating rule, but the untrimmed value is still written. A resent `"High "` is stored verbatim, and a High risk's executive approver is silently cleared. It is reachable through `PATCH /risks/{riskId}` and `risk_changes` by a direct API call; the shipped web sends exact labels.
- **WR-01:** the detail sheet's Risk form moves a dirty field's compare-and-set base to the newest page read. A save can then silently overwrite another analyst's newer value, which defeats D-14's bases on the sheet. Every page re-read reaches it, and since 18-16 the Risks route re-reads on every sheet open, Previous/Next and act.

No lane found an authorisation or record-scope hole. Every Phase 18 route refuses every caller who is not a human Security Analyst at the policy, before the body or any read. A missing assessment and a refused one read the same. Another analyst's personal saved view and an unknown id give the same 404. No count, export, preview, error report or history row crosses requestors. The bulk save, the import, the export and saved views are human-only. No authorisation branches on the auth mode or on navigation. The remaining gaps are in proof rather than in code (TS-02 to TS-05), plus one advisory-AI gap (BS-03: the agent can write an override reason).

## Overlaps between lanes

- **The executive approver column (E-10):** WR-04 (the grid has no `Executive approver` column; the built-in views drop it) and WD-02 (the grid's people lookups leave approvers out, so the grid's search and the export disagree) are one gap. BS confirms that the analyst read already serves `AnalystRiskDetail.executiveApprover` (`assessment-scope.ts:1200`; `assessment-server-schema.ts:372`), so closing it is web-only and needs no contract change. 18-14 decision 11's premise is refuted by three lanes. WD-12 (the save's Undo skips the approver) and BS's caveat (the bulk save's result does not carry the approver) are its edges.
- **`Not on the scale` (18-12 decision 32):** BI-05 (the export's `notOnScale` also counts an override without a reason) and WD-08 (no parity test holds the web's row projection to Strapi's) describe one divergence. BI and WD agree the grid's rule is right under D-21; the fix is the export's one line, plus a projection parity case in the shared fixture.
- **§9.2's singular (E-10, amendment 19):** WD-07 (the site, `risk-table-export-copy.ts:21-23`, and the approved copy, which lacks amendment 19) and TE-03 (`risk-table.spec.ts:1728` pins the wrong singular) are one test-first fix in one commit.
- **Edits typed while a save is in flight:** WD-05 (the domain: a new row's later cells become orphans keyed `new-N`; a re-edited cell keeps its pre-save base) and WG-03 (the grid: cells stay editable while a save is in flight). One fix: `withoutSavedEdits` re-keys and rebases from the result, and the grid guards a sent cell.
- **Text bounds:** BB-02 (`risk_changes` bounds no text; a category over 255 characters is a 500 on PostgreSQL) and WD-01 (the single-risk save's bases cap text at 10,000, so a long stored text can't be saved from the sheet). The web's `SAVE_TEXT_MAX_LENGTH = 65_535` names a Strapi bound that does not exist (BB-02).
- **The saved-view owner lock (E-10):** BB-01 is the defect and its fix. TS-03 (no race test; the PostgreSQL branch runs in no test) and TE-10 (R-08-37 does not record the PostgreSQL-only lock) are its proof and its record.
- **Human-only, by construction:** BS-03 (the agent can write an override reason, so a departing rating), BB-04 (the bulk core hard-codes `humanAnalyst: true` and never reads the policy's fact), TS-02 (no mis-granted-agent test of the nine human-only literals' sentences) and TS-04 (the record's "a static test proves" the bulk core is the only writer and no AI path calls it; no such test exists).
- **Refusal parity, proven by status only:** TS-05 (the Strapi suites) and TE-05 (the e2e probes reach none of Phase 18's endpoints). The code holds on every path.
- **One scale reading:** BS-01 (the write-through of an untrimmed value), BS-02 (readiness's rating keys and the approver requirement compare labels exactly) and BI-04 (the import re-checks an unchanged legacy off-scale value and rejects the row) all depart from the record's "one reading function; unchanged values are not re-checked".
- **"Exact" matching:** BI-01 (the import's people, record and control lookups use Strapi's `$eqi`, an unescaped LIKE) and WD-03 (the paste matches records and controls only among a search's first 25). Both dispute that the paste and the import match exactly and alike (18-09 decisions 2 and 3, 18-13 decision 3).
- **The 1,000-risk bound:** TS-01 (the single create and the AI accept count nothing, so an assessment can pass 1,000 and become unreadable to every analyst) and WD's note on 18-13 decision 12's words.
- **Unsaved input lost in the sheet:** WR-05 (Previous/Next and Alt+Arrow), WR-06 (a contest marker navigates away) and WR-11 (the phone `Add risk` sheet's close). One rule: route each through amendment 12's leave choice.
- **The sheet's conflicts:** WR-01 (the base moves on a re-read), WR-07 (`Take theirs` on the approver keeps the analyst's own) and WR-08 (raw ids in conflict lines). One fix in `risk-editor.tsx`, with WR-08's re-read made safe by WR-01's.
- **Focus dropped to the page:** WR-10 (dialogs and sheets with no trigger), WG-06 (the bar's Save, Discard, Undo and Redo) and WG-20 (the bulk reason popover).
- **The change set across views and re-reads:** WG-02 (a Discard, Save or Undo under `Show: Withdrawn` comes back on `Active`) and TE-04 (two of W-4's retired cases, FE3-01 and the refresh case, name covers that don't switch `Show` or re-read with a change held).
- **The Risks route's budget:** WR-02, WR-04, WD-05 and WG-01, WG-03 to WG-08, WG-10 and WG-17 each touch the Risks route's first load. WG estimates its own fixes could together exceed the 793 bytes. Each names an on-demand route.

## E-10's items and the executor decisions the lanes answered

| Item | Lane | Answer |
|---|---|---|
| 18-10's owner lock (`4163b5af`) | BB | A finding, BB-01, with E-10's transaction-scoped advisory lock as the fix, a RED unit test with a stub PostgreSQL dialect, the SQLite invariant test and its limits, and a PostgreSQL two-connection case. 18-19 decision 12 is disputed; finding 7 holds as fact. |
| The four gate-fix guard-test edits | TS | All four stand. Every exempt reader's reason and site count match the code. The one "locked in its own suite" claim is backed by a test that exists (`risk-import.integration:303`), pinned by title only (TS-07). No exemption can admit a write: the active-risk guard counts reads only and iam's guard still sees every write verb. The per-file counts can be swapped (TS-10). |
| Standard drops `Decision` during a round (§7.1 :442) | WR | Confirmed, WR-02: the views menu, the phone sheet, a delete and a not-found all resolve the bare built-in. 18-12 decision 34 and 18-18 decision 5 do not hold. |
| `?risks=withdrawn#risk-{id}` | WR (WD notes) | Confirmed, WR-03: the redirect runs inside the Suspense boundary, so it is streamed and the client router never sees the fragment. 18-17 decision 25 does not hold. |
| The missing `Executive approver` column (§5.2 :400, :401) | WR, BS, WD | A web-only gap, WR-04 with WD-02. The analyst read already serves the approver, so no contract change is needed. 18-14 decision 11 is disputed. |
| The sheet's History has no `Show in AI proposals` | WR | WR-15: recommend adding it (on demand, no new words). |
| Phones' assessment-wide AI acts (§11) | WR | WR-16: recommend against (§11 lists `More` as `Add risk` and `Import`; the Overview offers all four on phones), with a trigger fix. |
| Amendment 19's §9.2 singular | WD (TE, WR note) | Not built, WD-07 with TE-03. The approved copy file does not hold amendment 19 yet. |
| 18-12 decision 28 (E-9's `oneOf` bound) | BI | Holds. |
| 18-12 decision 32 (`notOnScale`) | BI, WD | Disputed on the export side, BI-05; the grid is right. |
| 18-09 decisions 2 and 3 (exact matching) | BI | Disputed, BI-01. |
| 18-13 decision 3 (the paste matches as the import does) | WD | Disputed, WD-03. |
| 18-15 decision 1 (T-18-76, the sheet's narrowed reads) | WD | Holds, with WD-09's residue (an assessment-wide run's totals). |
| 18-15 decisions 7 and 10 | WR | Disputed, WR-05, WR-07 and WR-08. |
| 18-18 decision 1 ("no behaviour changed") | WG | Disputed in part, WG-08. |
| 18-19 decision 11 ("locked in their own suite") | TS | Holds. |
| 18-19 decision 13 (the exemptions' 1,000-risk bound) | TS | Disputed in part, TS-01. |
| 18-19 finding 5 and E-10's process rule | TS | Holds; the list of five is incomplete (TS-13). |
| 18-19 finding 6 (lms's counts 133, and 161 → 171) | BS, TS | Holds: exactly ten non-SCIM routes added, none changed; `lms` block unchanged. |
| W-1 items 1 and 2 | TE | Hold. |
| W-4 | TE | Every named cover exists; three retirements name covers that don't assert the retired behaviour (TE-04). FE3-07's landing is gone, not covered (WR-15). |
| The other executor decisions of 18-12 to 18-19 | all | Hold, as each lane lists. |

## Backend scales and reads lane (BS)

Scope: the scale rules, the derived and overridden ratings, the PATCH bases and stale-edit refusals, the reads at fingerprint and field set version 2, the readiness item (18-06), the policy and refusal reasons; `docs/references/*`, `served-operations`, the role-function catalogue, `apps/backend/types/generated` and the lms transport counts.

### Phase 18 code review, lane BS: backend scales and reads

Scope: the 21 lane files, `git diff b33e46cb 6a5b9f1f -- <file>`. I read these in full at HEAD: `risk-scale.ts`, `risk-table/compare-and-set.ts`, the changed regions of `risk-workflow.ts` (`applyRatingRules`, `splitRiskBases`, `createRiskWithinMutation`, `updateRiskWithinMutation`, `createAssessmentRisk`, `updateRisk`), `csrm-risk.ts` (the error paths and the update handler), `assessment-workflow.ts` (`validateWritableRiskFields`, `ratingRefusal`, `assessmentEditability`, `parseWritableRiskFields`), `decision-fingerprint.ts`, `contest-snapshot.ts` (version handling), `contest-targets.ts`, `snapshot-comparison.ts`, `readiness.ts` (submission readiness), the riskTableMode block in the analyst detail controller, the `assessment-scope.ts` projections and the Phase 18 policy sets. Commits: `ccfd6d35`, `3418ef2c` (18-02); `40eef637`, `e1d37940`, `823c91bc` (18-04); `bf0f151b`, `c408473b`, `48ad435f` (18-06); `d29405d0`, `f080ce99` (18-07); `cfc351a2`, `01de0f3c` (18-09); `56d02e63` (18-10); `84c0d3ef` (18-11); `33c24476` (18-14); `3c20a59e` (18-19). The contract checks were structural. `specification.json` at the base and at the gate: 8 paths added, none removed, one existing operation changed (`PATCH /v1/risks/{riskId}`), 23 schemas added, 12 changed, none removed. `served-operations.json`: 10 routes added, no existing entry changed, the `lms` key unchanged. Both catalogue copies are byte-identical. `contentTypes.d.ts` matches both schemas. I cross-checked the record "Phase 18: Risk Scales and Rating Override" in full, the bulk record's "Per-Cell Compare-and-Set", "Bounds" and "The Single-Risk Update's Bases" sections, the threat rows T-18-10, T-18-13 to T-18-16 and T-18-63, E-10, and the web's risk-table schema for the E-10 item. One disclosure: to diff `served-operations.json` I wrote two temporary copies of it (base and gate) to my own session scratchpad, outside the repository. I wrote nothing in the repository.

Verdict: the scale rule, the derivation, the published scale, the bases compare and the versioned fingerprints and field sets are mostly sound. The bases compare runs inside the assessment lock, after the guard, with every stale cell. Stored version-1 decisions, reviews and contest snapshots compare under their own version, and the contract additions are backward compatible for existing callers. Three defects stand:

1. **(Critical)** The update path writes a scale value that rule 0 judged "not sent", untrimmed. A resent `"High "` is stored verbatim, against the API's exact-label rule, and the High risk's executive approver is silently cleared.
2. **(Warning)** Submission readiness's own rating keys, and the executive-approver test, still compare labels exactly, unlike the record's "one reading function".
3. **(Warning)** The Security Analyst Agent, the automation identity, can now write override reasons, and so set a rating that departs from the matrix, through the PATCH and the create.

For E-10: the analyst read already serves each risk's `executiveApprover`, so no contract change is needed. 18-14 decision 11's premise is disputed.

## Findings index

| ID | Severity | File:line | Title |
| --- | --- | --- | --- |
| BS-01 | Critical | `apps/backend/src/api/csrm-risk/services/risk-workflow.ts:272-284` (with `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts:1269-1275`) | A scale value equal to the stored one after trimming is "not sent" to the rule but still written verbatim: `"High "` is persisted, and a High risk's executive approver is silently cleared |
| BS-02 | Warning | `apps/backend/src/csrm/acceptance/readiness.ts:220-225`; `apps/backend/src/api/csrm-risk/services/risk-workflow.ts:259-261` | Readiness's `inherentRating` and `residualRating` keys and the approver requirement compare labels exactly, not through `readScaleValue`, so they disagree with `ratingsFollowScale` and with the grid |
| BS-03 | Warning | `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts:84-86`; `apps/backend/src/api/csrm-risk/services/risk-workflow.ts:528-530, 579-587` | The Security Analyst Agent can write an override reason, and a departing rating, through `PATCH /risks/{riskId}` and the risk create |
| BS-04 | Info | `apps/backend/src/csrm/risk-scale.ts:327-338` | With no input change, a rating changed to another departing value keeps the reason written for the previous one ("or already stored") |
| BS-05 | Info | `apps/backend/src/csrm/decision-fingerprint.ts:236-254`; `apps/backend/src/api/csrm-assessment/services/assessment-review.ts:647-649` | After a pre-Phase-18 (v1) review, a reason-only edit withdraws the review naming the risk, but the risk's section reads unchanged |
| BS-06 | Info | `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts:337-340` vs `:241-258` | `assessmentEditability` re-implements the owner and approver rules that `assertActorNotRiskOwner` and `assertActorNotExecutiveApprover` still hold for `acceptance-rounds.ts:977-978` |
| BS-07 | Info | `apps/backend/src/csrm/snapshot-comparison.ts:41-45`; `apps/backend/src/csrm/contest-targets.ts:5-6` | `FIELD_SETS[2]` is derived live from the vocabulary, the hazard Phase 18 had to fix for v1; the header comment still names `DECISION_SCOPE_V1` |

## Critical

### BS-01 (Critical): a scale value that rule 0 judged "not sent" is still written verbatim, and it can clear a High risk's executive approver

- **File:** `apps/backend/src/api/csrm-risk/services/risk-workflow.ts:272-284`. Related: `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts:1269-1275` (this lane); the same copy-then-assign pattern in `apps/backend/src/csrm/risk-table/risk-changes.ts:217-221` and its approver check at `:229-230` (lane BB). The bulk path's write still goes through `updateRiskWithinMutation`, so it is reachable there too.
- **Commit:** `bf0f151b` (18-06) for `applyRatingRules`; `ccfd6d35` (18-02) for the parser no longer trimming the scale fields.
- **Evidence:**
  - Since 18-02, the parser leaves the six scale fields untrimmed and unchecked:
    - `typeof value === "string" && !RISK_SCALE_FIELDS.includes(field) ? value.trim() : value`
    - `if (RISK_SCALE_FIELDS.includes(field)) continue;` (`assessment-workflow.ts:1270-1275`).
  - Rule 0 compares trimmed values: `carried = hasOwn(incoming, field) && !sameStored(storedValue(incoming[field]), storedValue(current[field]))` (`risk-scale.ts:287`). So for a stored `"High"`, an incoming `"High "` is not carried, and a stage that carries nothing returns `{ ok: true, write: {} }` (`:304`). When something else is carried, `write` holds only the carried likelihood or consequence and the rating and reason (`:307-308, 341-342`).
  - `applyRatingRules` starts from the parsed body and only overlays the resolution: `const fields: RecordValue = { ...parsed }; ... Object.assign(fields, resolution.write);` (`risk-workflow.ts:274-280`). The uncarried `"High "` therefore stays in `fields` and is written.
  - The approver logic then reads that raw value: `needsExecutiveApprover("residualRating" in parsed ? parsed.residualRating : before.residualRating)` (`:431`). `isRiskRating("High ")` is false, so `needsApprover` is false, and `if (approverAfter !== null && !needsApprover) { ... data.executiveApprover = null; }` (`:436-443`) clears the stored approver.
  - The history hides the rating change. `riskChanges` normalises by trimming, so the row lists only `executiveApprover -> null`, not the rating.
  - Before Phase 18 the parser trimmed every string and checked `isAssessmentRating`, so this could not happen. It is a regression.
  - The stored `"High "` then breaks the published contract and the readers that compare exactly:
    - `AnalystRiskDetail.residualRating` and `AssessmentRiskListItem.residualRating` are `AssessmentRating | null` enums (`specification.json:48724`).
    - The web parses them with `z.enum(assessmentRatings)` (`apps/csrm/src/features/assessments/assessment-schema.ts:23, 447-448, 473-476`; `risk-table-schema.ts:30, 38`). The assessment's web reads would probably fail to parse (unconfirmed: I did not trace the loader's failure handling).
    - The readiness item `residualRating` (`readiness.ts:221`, exact) is outstanding, while `ratingsFollowScale` and the grid read the value as on the scale, so no cell shows what is wrong.
    - A new approver can't be named afterwards: the naming path sees `!needsApprover` (`risk-workflow.ts:436-441`).
  - The likelihood and consequence fields leak the same way. `"Rare "` resent beside another change is stored as `"Rare "`, which the record's "Exact labels only on the API" (`` ` Rare ` ... is refused``) forbids. Threat T-18-14 ("One closed rule on every write path") is therefore not fully mitigated.
  - No test sends a whitespace variant equal to the stored value (`grep` over `apps/backend/tests` finds none).
- **Impact:** a human Security Analyst or the Security Analyst Agent can reach it with a direct API call (`PATCH /api/v1/risks/{riskId}`, or the bulk `risk_changes`). The shipped web sends exact labels, so it does not trigger this. On a High or Critical risk, the named executive approver, a decision 8 acceptance-authority fact, is removed without the caller asking. A non-canonical label is persisted against the API rule and the published enum, and later readers disagree about the risk.
- **Fix:**
  - In `applyRatingRules`, drop every one of a stage's four keys that the resolution did not write before overlaying it, so a value judged "not sent" is never written:
    ```ts
    for (const stage of RATING_STAGES) {
      const resolution = resolveRatingWrite({ stage, current, incoming: parsed });
      if (!resolution.ok) throw ratingRefusal({ field: resolution.field, reason: resolution.reason });
      for (const key of Object.values(RATING_FIELDS[stage])) if (!(key in resolution.write)) delete fields[key];
      Object.assign(fields, resolution.write);
      ...
    }
    ```
  - Lane BB applies the same drop to `risk-changes.ts:217-221`, so its pre-check reads the residual rating the write will store.
  - This changes no contract (it enforces the record as written), no content type, no copy, no pinned spec, no lms input, no `playwright.config.ts`, no other workstream's file and nothing the Risks route loads.
- **Test that proves it:** in `apps/backend/tests/risk-scale-rules.integration.test.ts`, start from a risk with residual `Likely`/`Major`/`High` and a named executive approver. PATCH `{ residualRating: "High ", comments: "x" }`. Expect 200, the stored `residualRating` still exactly `"High"`, the executive approver kept, and a history row listing only `comments`. Add a twin for `inherentLikelihood: "Rare "` beside a changed field, and a unit case in `risk-scale-derivation.unit.test.ts` for `applyRatingRules`, through an exported seam or the integration test.

## Warnings

### BS-02 (Warning): submission readiness's rating keys and the approver requirement don't read through `readScaleValue`

- **File:** `apps/backend/src/csrm/acceptance/readiness.ts:220-221` and `:225`; `apps/backend/src/api/csrm-risk/services/risk-workflow.ts:259-261`. Related: `apps/backend/src/csrm/risk-table/risk-changes.ts:230` (BB); `peerApprovalRequirement`'s exact read at `assessment-review.ts:371-374`.
- **Commit:** `48ad435f` (18-06) added `ratingsFollowScale` beside these keys without bringing them to the one reader.
- **Evidence:**
  - The record, "The Recorded Rule for Existing Free Text", says: "Every reader uses it: the risk table, submission readiness, the exports and Phase 21's heat map. No reader has its own comparison."
  - The adjacent keys still compare exactly:
    - `item("inherentRating", isLikelihood(risk.inherentLikelihood) && isConsequence(risk.highestInherentConsequence) && isRiskRating(risk.inherentRating))` and the same for residual (`:220-221`);
    - `if (isRiskRating(risk.residualRating) && executiveApproverRequired(...))` (`:225`);
    - `needsExecutiveApprover` (`risk-workflow.ts:259-261`).
  - `ratingsFollowScale` (`risk-scale.ts:362-382`) and the web's mirror (`risk-scale-domain.ts` `readServedScale`) read `"rare"`, `" Rare"` or `"High "` as on the scale.
  - A stored case or space variant, from legacy free text or from BS-01, therefore reads three ways:
    - the grid shows it on the scale, with no `Not on the scale` marker;
    - `ratingsFollowScale` is met;
    - `Inherent risk rating` or `Residual risk rating` is outstanding, and a High variant needs no executive approver on the write path.
  - Today the exact `residualRating` item blocks submission, so this fails closed by accident. Fixing only one reader would let a High risk through without an approver.
- **Impact:** an analyst sees an outstanding readiness item whose destination cell looks complete, and the write path and readiness disagree about whether the risk needs an approver. It is reachable with legacy case-variant data, and today through BS-01.
- **Fix:** read every rating fact for these rules through one helper over `readScaleValue` (for example `scaleLabel(kind, stored)`, returning the canonical label or null), at `readiness.ts:220-221, 225`, `needsExecutiveApprover` and lane BB's `risk-changes.ts:230` (and the peer approval requirement), so all agree. This aligns the code with record 1 and changes no contract or copy. Readiness changes only for legacy variant rows; write the test first. No Risks route load.
- **Test that proves it:** in `apps/backend/tests/submission-readiness.unit.test.ts` (or the readiness unit suite), a risk stored with `residualLikelihood: "likely"`, `highestResidualConsequence: "Major"` and `residualRating: "high"` must yield the same met or unmet state for `residualRating` and `ratingsFollowScale`, and must list `executiveApprover`.

### BS-03 (Warning): the Security Analyst Agent can write an override reason, and so a rating that departs from the matrix

- **File:** `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts:84-86` (the reasons join `RISK_WRITABLE_FIELDS`); `apps/backend/src/api/csrm-risk/services/risk-workflow.ts:528-530` (the human-only precedent) and `:579-587` and `:549-551` (the update and create paths). Related: the catalogue grants `function.risk_register.risk_details` (`PATCH:/api/v1/risks/{riskId}`) and `function.risk_assessments.risk_assessment_details` (the create) to `role.security_analyst_agent`, in both catalogue copies.
- **Commit:** `bf0f151b` (18-06), `40eef637` (18-04).
- **Evidence:**
  - The record's Write Discipline says: "The AI never writes an override (Phase 12 D-10)". The audit section calls the reason "the analyst's own text".
  - The PATCH and the create stay granted to the Security Analyst Agent; `HUMAN_ANALYST_ONLY_OPERATIONS` lists neither.
  - `updateRisk` refuses only `executiveApprover` to a non-human caller: `if ("executiveApprover" in parsed && humanAnalyst !== true) throw ...403` (`:528-530`). The comment there names the pattern: "the risk update and the risk create stay granted to the service identity for its other edits, so here the field is refused, not the route".
  - No such check exists for `inherentRatingOverrideReason` or `residualRatingOverrideReason`. With a reason, `resolveRatingWrite` accepts a rating that differs from the derived one (`risk-scale.ts:332-342`).
  - With no input change, the agent can also move a human's override to another departing rating while reusing the human's stored reason (BS-04).
  - The edit is recorded only as `sourceKind: "analyst-agent"` (`risk-workflow.ts:245-247`).
  - No test covers an agent writing a reason (`grep -il agent` over the tests that mention `OverrideReason` finds only the contract catalogue and the workflow field lists).
- **Impact:** an automation identity records a departure from the matrix with its own justification. Deciders rely on that judgement (17.1 D-47), and AGENTS.md says AI output is advisory only.
- **Fix:** beside `assertHumanExecutiveApproverNaming`, refuse a non-human caller's `inherentRatingOverrideReason` or `residualRatingOverrideReason` in the body, and its rating write whose resolved rating differs from the derived one. Use 403, in a sentence such as "CSRM rating overrides require a human Security Analyst.", before any lock or read, on both the PATCH and the create. Clearing an override back to the matrix (a changed input, or the derived rating) stays allowed. This adds a refusal to two existing operations, so it is a dated amendment to record 1 (`phase-18-risk-scales-and-rating-override.md`, Write Discipline) and the spec's 403 description for those operations, stopping at the pilot's approval. No catalogue, content type, lms input or Risks route change.
- **Test that proves it:** in `apps/backend/tests/risk-scale-rules.integration.test.ts`, as `harness.identities.serviceAnalystAgent`:
  - PATCH `{ inherentRating: "Critical", inherentRatingOverrideReason: "x" }` on a derived-High risk; expect 403 and persistence unchanged;
  - the same on the create;
  - an agent PATCH that changes only the likelihood still succeeds and clears the override.

## Info

### BS-04 (Info): with no input change, a different departing rating keeps the reason written for the previous one

- **File:** `apps/backend/src/csrm/risk-scale.ts:327, 337-342`. **Commit:** `ccfd6d35` (18-02).
- `const reason = carriesReason ? reasonText : inputChanged ? null : currentReason;`. A stored High-derived risk with `Critical` and reason R, PATCHed to `inherentRating: "Low"` alone, stores `Low` with R.
- Record 1 rule 5 permits this ("sent in the same write or already stored"). T-18-15 ("needs a 1–500 character reason in the same write") reads stricter.
- For the pilot: either clarify the record or treat a changed departing rating as needing a new reason, the way rule 6 treats a changed input.

### BS-05 (Info): after a v1 review, a reason-only edit reads as an unchanged section

- **File:** `apps/backend/src/csrm/decision-fingerprint.ts:236-254`; `apps/backend/src/api/csrm-assessment/services/assessment-review.ts:647-649`. **Commit:** `c408473b` (18-06).
- The design is deliberate: per section, "the version-1 fingerprint when it equals the stored one".
- The likely first post-deploy act is adding a reason to clear `Ratings follow the scale`. That act withdraws the review naming the risk (the accepted-edit transition), yet `changed` shows the risk unchanged. This is transitional, for reviews taken before deployment only. Ruling 11 asks the attestation log to say truthfully what withdrew the review; the named edit does, the section list does not.
- Option: compare v2 when the stored review predates the latest edit of that risk, or note it in the record.

### BS-06 (Info): two copies of the actor rules

- **File:** `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts:337-340` (`namesActiveRiskRelation`, used by `assessmentEditability`) vs `:241-258` (`assertActorNotRiskOwner`, `assertActorNotExecutiveApprover`, still called at `acceptance-rounds.ts:977-978`). **Commit:** `823c91bc` (18-04).
- The two copies are identical today. A later change to one would split the guard from the acceptance acts.
- Make the asserts call `namesActiveRiskRelation`.

### BS-07 (Info): field set 2 is derived live from the vocabulary; a stale header comment

- **File:** `apps/backend/src/csrm/snapshot-comparison.ts:41-45`; `apps/backend/src/csrm/contest-targets.ts:5-6`. **Commit:** `c408473b` (18-06).
- `2: { risk: Object.freeze([...coveredKeys("risk")]) }` follows `RISK_TARGET_FIELDS`. That is the drift Phase 18 had to fix for v1 by freezing a literal (`:31-39`).
- The contest-targets unit test pins the vocabulary to `DECISION_SCOPE_V2`, which mitigates it. Freezing v2 as a literal would make the next version change explicit.
- The header comment of `contest-targets.ts` still says the test asserts equality with "17.1's DECISION_SCOPE_V1"; the test now uses V2 (`contest-targets.unit.test.ts:183-208`).

## Review notes and rulings

- **E-10, `Executive approver` (WR and BS): the analyst read already serves it, so no contract change is needed.**
  - Each analyst risk carries `executiveApprover` as `ActiveUserSummary | null`. In the spec it is required on `AnalystRiskDetail` (`docs/references/specification.json:48724`, required list `:48725`).
  - It is served from `projectAnalystRiskAcceptance` (`apps/backend/src/api/csrm-assessment/services/assessment-scope.ts:1200`, `executiveApprover: block.executiveApprover`), spread into every risk of the detail at `:1241-1244`.
  - It is read from the acceptance facts, or from the risk detail loaded with `executiveApprover: { fields: ["documentId", "displayName"] }` (`apps/backend/src/api/csrm-risk/services/risk-workflow.ts:166-167`) for a risk outside those facts.
  - 18-14 decision 11's premise ("the analyst read the grid uses does not serve it yet") is therefore **disputed**. The gap is the web's: `riskValuesShape` (`apps/csrm/src/features/risk-table/risk-table-schema.ts:31-44`) does not parse `executiveApprover`, so the column is unoffered (lane WR).
  - Caveat for WR: the bulk save's `RiskChangesResult.risks` items do not carry `executiveApprover` (`additionalProperties: false`). After a save that drops a residual rating below High, which clears the approver, the column must be refreshed from a re-read of the analyst detail. Adding the field to the save result would be a contract change.
  - Taking the column from the analyst read the page already loads costs the backend nothing. Any growth of the Risks route's first load is WR's to state.
- **18-19 finding 6 (lms's transport counts): holds.**
  - Settings 133 are unchanged. Phase 18's two route files (`csrm-assessment/routes/risk-table.ts`, `csrm-saved-view/routes/csrm-saved-view.ts`) are not among the 20 router files the 02-07 plan lists, and no listed file changed (`git diff --name-only b33e46cb 6a5b9f1f -- 'apps/backend/src/api/*/routes/*'`).
  - Non-SCIM served routes go from 161 to 171: 182 → 192 served in total, 10 added, none removed, no existing entry changed. Every new route names `strategies: ["idambox-keycloak"]`, and `served-operations.json`'s `lms` block is unchanged.
  - `apps/backend/tests/lms-transport-identity.unit.test.ts:187, 192` pins 133 and 171.
- **Refusal parity:**
  - `PATCH /risks/{riskId}` with malformed `bases` is a 400 before any read (`splitRiskBases`, `risk-workflow.ts:298-306`), exactly as a malformed body was before.
  - The stale-base compare and its history read run only inside `withMutableAssessmentMutation`, after the guard (`:410-425`), so no lock or extra query reveals a risk to a caller who would be refused.
  - The rating 400s moved from before the risk read (the old `isAssessmentRating` check) to after it, which is stricter.
  - The analyst scope is role-wide (`assessmentRequestActor === "analyst"`), so analysts never see an "unrelated assessment"; everyone else is refused 403 at the policy.
- **Requestor isolation:**
  - The two reasons reach participants only through `projectAssessmentRiskListItem` (`assessment-scope.ts:1422-1425`) and `projectParticipantRisk`, whose "being prepared" mask nulls every key, the reasons included (`:1451-1458`), as T-18-16 requires.
  - `riskScale`, `riskTableMode` and `controlImplementations` are analyst-only.
- **AI advisory:** the risk table, import, export and saved views are human-only (`csrm-authorization.ts` `RISK_TABLE_OPERATIONS`, `SAVED_VIEW_OPERATIONS`, `HUMAN_ONLY_EXPORT_OPERATIONS`, `SERVICE_IDENTITY_REFUSED_OPERATIONS`), each refused in its own sentence. BS-03 is the remaining gap.
- **Authorisation in Strapi:** no lane file reads `CSRM_AUTH_OIDC_ENABLED` or `CSRM_DEV_IDENTITY` (`grep` exit 1). Every new route names its policy and operation, and every operation maps to a FunctionAPI of `role.security_analyst` only.
- **Shared backend:**
  - Changed in this lane: the catalogue (4 Functions, 10 FunctionApis, the role's function list, one design note; docs and bootstrap copies identical), `served-operations.json` (additions only), the spec (additions; one existing operation's 200 schema widened to `RiskUpdateResponse` with `overridesCleared`), and `contentTypes.d.ts` (two optional reasons, the new saved-view type).
  - No iam table or guard file is in this lane.
  - The response enum widenings (`RiskHistoryEvent.sourceKind` and `kind` gain `table`, `import`, `analyst-agent`, `unrecognised`; the readiness key enum gains `ratingsFollowScale`) affect only csrm readers.
- **Backward compatibility:**
  - A PATCH without `bases` behaves as before, apart from the closed scales the record mandates on every path. The 400s keep their status and now name their reason (`csrm-risk.ts:51-56`).
  - The create now refuses a rating without both inputs (`RATING_SCALE_VALUES_REQUIRED`), as record 1 requires; no other workstream calls it.
  - Version-1 decision fingerprints, review fingerprints and contest snapshots stay computable and compare under their own version (T-18-63).
- **Risks route budget:** every fix above is backend-only and grows nothing the Risks route loads.

## Checked and sound

- `deriveRating` and `RATING_BANDS` agree: Low 1-4, Moderate 5-9, High 10-16, Critical 20-25, nothing at 17-19 (`risk-scale.ts:37-43, 121-126`). `publishedRiskScale()` returns `schemaVersion: 1`, five and five levels in score order and four bands (`:132-139`). The 35 descriptions match the record's "Default Scale Descriptions" verbatim (`:60-110`), and the spec's `RiskScale` (`specification.json:45275`) matches the shape.
- `readScaleValue` (`risk-scale.ts:179-187`): null, undefined and blank are empty; trimming and `toLowerCase()` folding give the canonical label and score; anything else is off the scale verbatim. It never writes.
- `resolveRatingWrite` (`:284-344`) follows the record's order:
  - exact labels only for carried values; a number, `" Rare "` or `"rare"` that differs from the stored value is `SCALE_VALUE_INVALID`;
  - nothing carried writes nothing;
  - an empty or off-scale input refuses an incoming rating (`RATING_SCALE_VALUES_REQUIRED`) and otherwise nulls the rating and reason;
  - a changed input drops and reports the stored reason, unless a rating and a new reason are sent (`:328-333`);
  - clearing the reason derives the rating;
  - a departing rating needs a reason of 1 to 500 characters after trimming (`VALUE_TOO_LONG` on the reason);
  - the derived rating writes the reason null. Apart from BS-01's write-through, I traced the edge cases (a resent unchanged legacy value, a reason-only write over a stored departure, a canonicalising re-read of a legacy `"high"`) and they behave as the record says.
- `ratingsFollowScale` (`:362-382`) flags off-scale values and an unexplained departure only, and empty values are left to 17.1's keys. In readiness it is evaluated only while `assessmentEditable` (`readiness.ts:222-224`), so released risks are never outstanding (decision 9). `loadReviewContext` supplies both reasons (`assessment-review.ts:406-408`), and the submit act re-reads the same facts inside its transaction (`acceptance-rounds.ts:300`).
- `compareCellBases` and `normaliseBaseValue` (`compare-and-set.ts:56-87`): bases are full values; null, undefined and blank are null; text is trimmed; relations compare by `documentId`; date fields by `YYYY-MM-DD`; only the fields sent are compared. Every relation the PATCH can carry is populated in `before` (`RISK_HISTORY_RELATIONS_POPULATE`), so a relation base never conflicts spuriously.
- Stale single edits (T-18-13): the compare runs on the risk loaded inside the assessment lock, after `assertRiskActive` and before the rating rule. Every stale field is refused at once with 409 `RISK_CHANGES_CONFLICT`, `details.conflicts` and the narrative author (`risk-workflow.ts:410-425`). The controller serves it with the reason and the conflicts (`csrm-risk.ts:132-138`). The create refuses `bases` with 400 (`risk-workflow.ts:545-548`). A `bases` key the body does not carry is 400 (`:302`).
- The update's response adds `overridesCleared` and keeps `data` as `projectRiskSummary` (`csrm-risk.ts:241-243`), matching `RiskUpdateResponse` (`specification.json:48944`). `withoutChanged` keeps `overridesCleared` (`risk-workflow.ts:532-535`).
- `assessmentEditability` (`assessment-workflow.ts:350-370`) keeps the guard's order (`ASSESSMENT_NOT_MUTABLE`, response round, acceptance round, owner, approver), still fails closed on a missing round fact, and is the thrower's own source (`:373-378`). The detail's `riskTableMode` attaches both round facts and the risks with owner, approver and `withdrawnAt` (`controllers/csrm-assessment.ts:537-546`). It matches `RiskTableMode` (T-18-10); every write re-runs the guard.
- Decision and review fingerprints:
  - v2 adds exactly the two reasons, sorted (`decision-fingerprint.ts:68-79`);
  - `requireScope` throws `RangeError` for an unknown version, and `currentDecisionFingerprintOf` maps that to `""` (never matches);
  - stored acts compare under `row.fingerprintVersion` (`decision-sequence.ts:171-172`, `acceptance-rounds.ts:209, 754`, `acceptance-projection.ts:323, 521-522`);
  - the loaders select every scalar of the risk, so v2 sees the reasons (`REVIEW_POPULATE`, `assessment-review.ts:258-276`).
- Contest snapshots: `parseContestSnapshot` accepts field sets 1 and 2 and keeps the stored version (`contest-snapshot.ts:287-300`). `FIELD_SETS[1]`'s literal equals the base vocabulary's covered keys (checked against `git show b33e46cb:apps/backend/src/csrm/contest-targets.ts`). `compareSnapshot` restricts both sides to the stored version's keys (`snapshot-comparison.ts:177-183`). `FINGERPRINT_TO_FIELD_SET` maps 2 to 2.
- `projectRiskControlSummary` (`assessment-scope.ts:976-985`) narrows to id, number, title and status, with null for a control outside the summary bounds, matching `RiskControlSummary` (status enum equals the content type's `controlStatus`).
- The schema's two `text` reasons with `maxLength: 500` match record 1's table and the generated types. The saved-view schema matches its generated interface.
- The policy: the export's `underlyingRead` is the analyst assessment read, held through the same grant path (`csrm-authorization.ts:771-778`). The service identity is refused before the human-only check, and each family has its own denial sentence (`:449-455`).
- `conflict-reasons.ts`: the 12 Phase 18 reasons are appended in the record's order and the existing list is unchanged.

---

_Reviewed: 2026-11-22_
_Reviewer: Claude (gsd-code-reviewer), lane BS_
_Depth: deep_

## Backend bulk save and saved views lane (BB)

Scope: `risk_changes` (18-07): atomicity, locks, refusals, history and review-log vocabularies, the human-only rule; saved views (18-10): ownership, sharing, limits, ordering, and the owner lock (E-10).

### Phase 18 code review, lane BB: backend bulk save and saved views

Scope: the 13 lane files, `git diff b33e46cb 6a5b9f1f`. Seven are new: `risk-table/risk-changes.ts` (531 lines), `risk-table/risk-changes-body.ts` (208) and the five `api/csrm-saved-view/*` files (schema, controller, operations, routes, `services/saved-views.ts`, 376 lines). Six are changed: `risk-history.ts` (+80 −5), `risk-history-changes.ts` (+14 −3), `review-currency.ts` (+6 −1), `assessment-history.ts` (+5 −2), and the control implementation controller (+14) and workflow (+10 −4).

The commits are `3418ef2c` (18-02), `40eef637` (18-04), `bf0f151b` (18-06, `latestFieldChangeAuthors`), `d29405d0` and `f080ce99` (18-07), `cfc351a2` (18-09, `assertBeforeWrite`), and `56d02e63`, `6bb4fe2f`, `e162f298` and `4163b5af` (18-10).

I read every new file in full, and every changed file's diff with its surrounding functions. For context I traced:
- `withMutableAssessmentMutation`, `withAssessmentLock`, `serializeAssessmentMutation` and `transitionForAcceptedEdit` (`assessment-workflow.ts:501-521, 676-700, 803-890`);
- `parseWritableRiskFields` and `parseWritableControlImplementationFields` (`:1267-1305`);
- `withRequestLock` (`request-lock.ts:49-74`), `withOwnerRequestLock` and `historySourceFields` (`risk-workflow.ts:221-247, 505-517`);
- `assertEligibleExecutiveApprover`;
- the control implementation inner functions;
- the policy's human-only gate and `isHumanSecurityAnalyst` (`csrm-authorization.ts:636-651, 765-790`);
- iam's `lockIdentityUser` (`iam/identity/user-lock.ts:26-35`) and write guard (`scripts/idambox-user-write-guard.ts:303-310`);
- the BI-lane controller and routes for `risk_changes`;
- the import's `riskImportChanges` and its vocabulary (`export-vocabulary.json:602-660, 928`);
- the web's paste bound and cell copy (`risk-value-convert.ts:222-231`, `risk-table-refusal-copy.ts:142`);
- Strapi 5.51's `db.transaction` nesting and `string` column mapping in `node_modules/@strapi/database`.

I checked the code against the bulk record ("The Bulk Change Operation" to "Audit Semantics"), the saved-views record (whole), the Phase 16 record's Phase 18 amendment, E-10, 18-07 and 18-10's SUMMARY decisions, 18-19's decision 12 and finding 7, the T-18-17 to -22, -29 to -31, -64 to -66 and -69 threat rows, and the two integration suites (`risk-changes.integration.test.ts`, `saved-views.integration.test.ts`).

Verdict: the core of both features holds.
- A `risk_changes` call is one act. It runs one `withMutableAssessmentMutation`, one guard and at most one transition, and its descriptor names the first changed risk (`table-saved` or `import-committed`).
- Every refusal is decided before any write, in the record's order: 400 body, 409 guard, 404 then `RISK_WITHDRAWN`, `ASSESSMENT_RISK_LIMIT`, `RISK_CHANGES_CONFLICT` with every stale cell, then `RISK_CHANGES_INVALID` with every invalid cell. Entries apply one at a time through Phase 16's inner functions, with source `table` or `import` and one `batchId`. A forced failure after the writes rolls everything back, and that is tested.
- Saved views keep ownership in Strapi. The owner is always the resolved user, another analyst's personal view and an unknown id give the same 404, a shared view is 403 `NOT_VIEW_OWNER` to anyone but its owner, and the 50-view limit, the case-insensitive name rule, the strict write and the fail-safe read all match the record.

I found nothing Critical. There are three Warnings:
1. **The saved-view owner lock reaches into iam's `idambox_users`.** E-10 rules it be replaced. I give the exact fix, the RED test, and what the SQLite harness can and cannot prove.
2. **`risk_changes` bounds no text.** On PostgreSQL a `riskCategory` or `riskSubCategory` over 255 characters overflows its `varchar(255)` and fails the save with a 500, not 400 `RISK_CHANGES_INVALID` `VALUE_TOO_LONG`. No other text field has a bound, although the record promises "bounded text" and the import enforces 255 and 10,000.
3. **The bulk save copies a lock-order inversion.** It holds the request's database row lock while it waits for the in-process assessment queue. A non-person mutation that holds that queue writes the request row on a drafted assessment's first accepted edit, so on PostgreSQL the two requests can deadlock permanently, and PostgreSQL cannot detect it. The inversion is inherited from Phase 17's single path, and the bulk save is now the longest holder.

## Findings index

| ID | Severity | File:line | Title |
| --- | --- | --- | --- |
| BB-01 | Warning | `apps/backend/src/api/csrm-saved-view/services/saved-views.ts:93-125` | The owner lock is a raw `SELECT … FOR UPDATE` on iam's `idambox_users` row. It blocks foreign-key checks and iam's identity lock on that user, and no test proves the serialisation (E-10: replace it with a transaction-scoped advisory lock) |
| BB-02 | Warning | `apps/backend/src/csrm/risk-table/risk-changes.ts:184-202, 270-289` | No text bound: on PostgreSQL a category over 255 characters is a 500, not a `VALUE_TOO_LONG` cell, and other text is unbounded while the import bounds it |
| BB-03 | Warning | `apps/backend/src/csrm/risk-table/risk-changes.ts:295-311` | The request row lock is held while waiting on the assessment queue. A first edit of a drafted assessment writes that row from inside the queue, so the two can deadlock on PostgreSQL |
| BB-04 | Info | `apps/backend/src/csrm/risk-table/risk-changes.ts:470-471` | `humanAnalyst: true` is hard-coded. Nothing in the handler re-reads the policy's fact, and the single path's `isHumanSecurityAnalyst` also excludes registered source services |
| BB-05 | Info | `apps/backend/src/csrm/risk-table/risk-changes.ts:412-424`; `apps/backend/src/api/csrm-risk-history-event/services/risk-history.ts:368-410` | A control conflict names no control, and its `changedBy`/`changedAt` can be another implementation's change. The author scan can read a risk's whole history inside the lock |
| BB-06 | Info | `apps/backend/src/csrm/risk-table/risk-changes.ts:515-519` | `controlStatus: null` in a control entry overrides the `Planned` default and creates an implementation with no status |
| BB-07 | Info | `apps/backend/src/api/csrm-saved-view/services/saved-views.ts:32-36, 255-260` | The shared list keeps the 1,000 most recently updated views, then sorts by owner and name. An older shared view silently drops out with no signal |
| BB-08 | Info | `apps/backend/src/csrm/risk-table/risk-changes.ts:307-309` | The same broken record (an assessment with no request) gets two different messages, depending on whether the body names a person |

## Critical

None.

## Warnings

### BB-01 (Warning): The saved-view owner lock is a raw `SELECT … FOR UPDATE` on iam's `idambox_users` row (E-10)
- **File:** `apps/backend/src/api/csrm-saved-view/services/saved-views.ts:93-125`.
  - Related: iam's `apps/backend/src/iam/identity/user-lock.ts:26-35` (`lockIdentityUser`, the same `FOR UPDATE` on the same row) and `apps/backend/scripts/idambox-user-write-guard.ts:303-310`.
  - Related: lane TS (the gate-fix guard edits of `4163b5af`).
- **Commit:** `4163b5af` (18-10's gate fix in 18-19), on `6bb4fe2f`'s queue (18-10).
- **Evidence:**
  - The lock is `const OWNER_ROW_LOCK_SQL = "SELECT id FROM idambox_users WHERE document_id = ? FOR UPDATE";`, issued as `if (strapi.db.dialect.client === "postgres") await trx.raw(OWNER_ROW_LOCK_SQL, [ownerDocumentId]);` (:98, :118). It is held for the whole create, update or delete transaction.
  - Strapi 5 link tables carry foreign keys to `idambox_users(id)`. That covers the view's own `csrm_saved_views_owner_lnk`, and also risk owners, history actors, assignment, notifications and lms's enrolments.
  - PostgreSQL's foreign-key check takes `FOR KEY SHARE` on the referenced row, and `FOR KEY SHARE` conflicts with `FOR UPDATE`. While one analyst's view write is open, any other transaction that inserts a link to that analyst waits. That includes the analyst's own risk table save, whose history rows link the actor.
  - iam's identity writes take exactly this lock: `lockIdentityUser` runs `trx(layout.userTable).select(layout.userId).where(layout.userDocumentId, documentId).forUpdate()`.
    - So a csrm configuration write now joins iam's identity lock on a person.
    - SCIM updates and the Keycloak deactivation worker (`keycloak-sync/job-handler.ts:31`, which runs under a bounded `lock_timeout`) wait on a saved view. The reverse also happens.
    - I found no deadlock cycle, because the view transaction takes nothing else of iam's. The defect is the reach into another workstream's table and the blocking that comes with it, which the shared-backend rule asks to minimise.
  - The comment at :93-97 says knex "compiles FOR UPDATE to nothing" on SQLite. That held for the builder of `6bb4fe2f`. A raw statement is never compiled: it is the dialect check that keeps the clause off SQLite. The comment at :102-106 ("holding the owner's IdamBox User row lock") becomes false with the fix.
  - Decision 4 says "a double save cannot pass the name or count check twice", but no test exercises it. `saved-views.integration.test.ts` tests the name and limit refusals only one after another (:233-254), and no test names `withOwnerLock` or the lock statement.
- **Impact:**
  - Every saved-view write by an analyst briefly blocks every write elsewhere (csrm, lms, iam) that links to that analyst, and blocks iam's identity lock on them, across processes.
  - Each wait is short, so it is a coupling and latency defect, not a data defect. E-10 rules the gate-fix form unacceptable.
- **Fix (E-10's, PostgreSQL only, in-process queue unchanged, test-first):**
  ```ts
  /*
   * The owner's write lock (E-10): a transaction-scoped PostgreSQL advisory lock keyed on the owner, so the name and count
   * checks and the write they guard are one step across processes. It names no table: iam's idambox_users row, iam's
   * identity lock and every foreign-key check on the owner are untouched, and iam's write guard has nothing to read.
   * PostgreSQL only; SQLite runs one write transaction at a time, and the queue below serialises this process.
   */
  const OWNER_LOCK_SQL = "SELECT pg_advisory_xact_lock(hashtextextended('csrm.saved-view-owner:' || ?::text, 0))";
  …
  if (strapi.db.dialect.client === "postgres") await trx.raw(OWNER_LOCK_SQL, [ownerDocumentId]);
  ```
  - The explicit `::text` is optional: PostgreSQL resolves `unknown || unknown` to text, so E-10's literal form also works.
  - `hashtextextended` needs PostgreSQL 11 or later, and the compose file runs `postgres:16-alpine`.
  - The lock is released at commit or rollback.
  - A 64-bit hash collision between two owners only adds serialisation, never a wrong answer.
  - No other advisory lock exists in `apps/backend/src` (`grep pg_advisory` prints nothing), so the `csrm.saved-view-owner:` prefix is the namespace.
  - Rewrite the two comments as above.
  - What the fix changes: no contract (the saved-views record says only that changes are the owner's), no content type, no copy, no specification, no lms fixed input, no `playwright.config.ts`, and no iam file (iam's guard is unchanged and simply has nothing to report). It removes csrm's reach into iam's table. It is backend only, so the Risks route's first load is unaffected.
- **Test that proves it (RED first):**
  1. **A unit test that is RED today:** a new `apps/backend/tests/saved-views-owner-lock.unit.test.ts`.
     - Use a stub `SavedViewStrapi` with `db.dialect.client = "postgres"`, a `db.transaction` that hands `work` a `trx` with a recording `raw`, and a `documents()` whose `findMany`, `findOne`, `create`, `update` and `delete` write to the same log.
     - Run `createSavedView`, `updateSavedView` and `deleteSavedView`, with a stubbed own view for the last two.
     - Assert that the first logged call inside each transaction is exactly the `OWNER_LOCK_SQL` above with bindings `[actor.documentId]`, and that it comes before every document call.
     - Assert that no logged SQL matches `/idambox_users|for\s+(no\s+key\s+)?update|for\s+(key\s+)?share/i`.
     - Assert that with `client = "sqlite"` no `raw` is issued at all.
     - It is RED today because the statement is the `FOR UPDATE`.
  2. **A static check:** `saved-views.ts` contains no `idambox_users`. Run `iam-write-discipline.unit.test.ts` and `iam-write-discipline.integration.test.ts` beside it (E-10's process rule).
  3. **The invariant on the SQLite harness**, in `saved-views.integration.test.ts`:
     - `Promise.all` of two creates with the same name by one owner gives exactly one 201 and one 409 `SAVED_VIEW_NAME_TAKEN`.
     - With 49 views stored, `Promise.all` of two creates gives one 201 and one 409 `SAVED_VIEW_LIMIT`, leaving 50 stored.
     - **What it can and cannot prove:** it proves the invariant end to end for one process. It cannot fail on the lock.
       - On SQLite the advisory statement is skipped.
       - Knex's SQLite pool holds one connection, so the two transactions serialise on that connection even without the in-process queue. Removing the queue would not turn this test red either.
       - It is a regression test of the outcome, not a proof of either lock.
  4. **The PostgreSQL proof the harness cannot give:**
     - Run two or three independent connections on a dedicated gate database, in the pattern of iam's `tests/helpers/lms-birthright-postgres-gate.ts`. A SKIP there is missing evidence, never a pass.
     - Transaction A takes the lock for owner X and holds it.
     - Transaction B's lock for X waits: `pg_locks` shows an `advisory` lock with `granted = false`. B's lock for owner Y is granted at once.
     - While A holds, transaction C inserts a row that references X's `idambox_users.id` (a `csrm_saved_views_owner_lnk` row, or any link table), and iam's `lockIdentityUser(X)` also runs. Both complete without waiting. The current `FOR UPDATE` fails this case.
     - If csrm keeps no PostgreSQL gate of its own, record the case in R-08-37's checklist (`docs/security/phase-08-residual-risks.md`), as record 3 did for the risk-number race.

### BB-02 (Warning): `risk_changes` bounds no text: a category over 255 characters is a 500 on PostgreSQL, not a `VALUE_TOO_LONG` cell
- **File:** `apps/backend/src/csrm/risk-table/risk-changes.ts:184-202` (`riskRowCells`) and `:270-289` (`controlEntryCells`).
  - Related: lane BS's `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts:189-191, 1267-1293` (`nullableString` takes any length; the single routes share this gap).
  - Related: lane WD's `apps/csrm/src/features/risk-table/risk-value-convert.ts:221-231` and `apps/csrm/src/lib/api/risk-table-refusal-copy.ts:142`.
  - Related: lane BI's `risk-import.ts` (the import enforces its vocabulary's `maxLength`).
- **Commit:** `d29405d0` (18-07).
- **Evidence:**
  - The record's step 6: "Every cell is validated against its risk's current values: … dates, required and bounded text, …". `VALUE_TOO_LONG` is a closed cell reason (`risk-changes-body.ts:31`).
  - `riskRowCells` checks each field's shape only: `parseWritableRiskFields({ [field]: fields[field] })`, whose text rule is `value === null || typeof value === "string"`. An error maps to `VALUE_REQUIRED`, `DATE_INVALID` or `VALUE_NOT_ALLOWED` (:194-202). Nothing yields `VALUE_TOO_LONG` for a risk text field, apart from the override reasons through `resolveRatingWrite`.
  - `riskCategory` and `riskSubCategory` are `"type": "string"` with no `maxLength` in `csrm-risk/schema.json`. Strapi 5.51 maps `string` to knex `string()` (`@strapi/database/dist/schema/schema.js:144-149`), which is `varchar(255)`.
    - On PostgreSQL a longer value fails the `UPDATE` or `INSERT` with SQLSTATE 22001.
    - Strapi's PostgreSQL `transformErrors` maps only 23502 (`dialects/postgresql/index.js:41-53`), and `handleError` in the BI-lane controller re-throws unknown errors. The save is answered 500.
    - The transaction rolls back, so no data is lost. SQLite has no such limit, so the suite stores the value and cannot see the failure.
  - The import bounds the same columns: `riskCategory` and `riskSubCategory` at 255, statements, cause, impact and `evidence` at 10,000 (`export-vocabulary.json:631-646, 928`). The table path enforces none of them, so one record gets two different bounds.
  - The web believes Strapi has a bound: `const SAVE_TEXT_MAX_LENGTH = 65_535;` is documented as "The save's own bound on a long text field". It even replaces the import's 255 with 65,535 for text columns (`risk-value-convert.ts:230`), and the copy says `Use 65,535 characters or fewer.`.
    - So a pasted 300-character category passes the web, reaches Strapi and is a 500 on PostgreSQL.
    - No 65,535 bound exists in `apps/backend/src` for risks.
- **Impact:** any analyst who pastes or types a long category, which spreadsheet pastes make likely, gets a failed save with no cell named, on production's database only. The same text passes in development and in the suite.
- **Fix:**
  - In `riskRowCells`, after the shape check, refuse each text field longer than its bound with a `VALUE_TOO_LONG` cell. Do the same for `evidence` in `controlEntryCells`.
  - Take the bounds from the one vocabulary the import reads (`riskImportSpec("assessment-risks")` and `riskImportSpec("mitigation-controls")` column `maxLength`), so the table and the import share one rule. At minimum, enforce the database's own 255 on the two `string` fields.
  - Contract and copy:
    - The 255 bound changes no contract, because the record already promises bounded text with this reason.
    - Applying 10,000 to the long text fields is a value the record does not state. Add it to the bulk record with a dated amendment, for the pilot.
    - Extending the bound to the single PATCH and create narrows existing operations, so it is a separate contract decision (lane BS).
    - The web's 65,535 constant and its copy number must follow (lane WD). `Use {n} characters or fewer.` is unchanged in form, and only `n` changes. The constant already loads with the paste path, so the Risks route's first load does not grow.
- **Test that proves it (RED first):** in `apps/backend/tests/risk-changes.integration.test.ts`, send a save with:
  - risk A's `riskCategory` at 256 characters;
  - risk B's `riskStatement` at 10,001 characters (if the amendment is approved);
  - a create whose `riskSubCategory` is 256 characters.

  Expect 400 `RISK_CHANGES_INVALID` with exactly those three `VALUE_TOO_LONG` cells, and `persisted(…)` deep-equal before and after. It is RED on the SQLite harness today, which answers 200 and stores the values.

### BB-03 (Warning): The bulk save holds the request's row lock while it waits on the assessment queue, so it can deadlock with a first edit of a drafted assessment on PostgreSQL
- **File:** `apps/backend/src/csrm/risk-table/risk-changes.ts:295-311` (`withActRequestLock`).
  - Related: lane BS's `apps/backend/src/api/csrm-assessment/services/assessment-workflow.ts:676-691, 852, 883-888` and `apps/backend/src/api/csrm-risk/services/risk-workflow.ts:505-517` (`withOwnerRequestLock`, the single path this copies).
  - Related: `apps/backend/src/api/csrm-assessment-request/services/request-lock.ts:61-68`.
- **Commit:** `d29405d0` (18-07), copying Phase 17's lock order (17-RESEARCH §G, T-17-11).
- **Evidence:**
  - **The person path:** a save that names an owner or approver calls `withRequestLock`, which opens a transaction and takes `SELECT id … WHERE documentId = ? FOR UPDATE` on the request row (`request-lock.ts:61-67`). Only then, inside that open transaction, does it call `withMutableAssessmentMutation`. That function first waits on the in-process assessment queue: `await previous` in `serializeAssessmentMutation` (`assessment-workflow.ts:684`).
  - **The other path:** any mutation that names no person goes straight into the assessment queue, with no request lock. This includes a bulk save without people, and a single PATCH. Its accepted-edit transition then writes the request row inside that queue:
    `if (captured.requestStatus !== transition.requestStatus) { await input.strapi.documents("api::csrm-assessment-request.csrm-assessment-request").update(…) }` (:883-888).
    `transitionForAcceptedEdit` always returns `requestStatus: "under-review"`, so the write happens exactly when the request reads `risk-assessment-drafted`. That is the first accepted edit of an AI-drafted assessment (`:508-516`, `:1536-1538`).
  - **The deadlock:**
    - T2 is that first edit, for example a 1,000-row table save that names nobody. It holds the assessment queue and its own transaction.
    - T1 is a save or a risk PATCH that names an owner. It takes the request row lock and then waits for T2's queue promise.
    - T2's `UPDATE` of the request row then waits for T1's row lock.
    - T1 is idle in its transaction, waiting on a JavaScript promise, so PostgreSQL sees only T2 waiting on T1 and detects no deadlock. No `lock_timeout` or `idle_in_transaction_session_timeout` is set on these paths.
    - Both requests hang. The assessment's queue and the request's tail then block every later write to that assessment and request until the process restarts.
  - 17-RESEARCH §G reasons that "Phase 13's lock and the assessment queue are separate in-process tails, so a fixed order cannot deadlock". That misses that the request lock is also a database row lock, and that the queue's holders write that row.
  - On SQLite the same race only stalls: the queue holder waits for the one connection until `acquireConnectionTimeout` (60 s), then fails.
- **Impact:**
  - The window is narrow: the first edit of a drafted assessment, while someone names an owner or approver.
  - The cost is a permanent hang of that assessment's writes on production's database.
  - Phase 18 makes T2 longer (a whole table save) and adds a second T1 (the bulk save).
- **Fix:**
  - On this lane's side, take the request lock for every bulk act: drop the `namesPerson` condition at :301. Then the bulk save never holds the queue without the request lock, and it is never the T2 above.
  - The root fix is lane BS's. No path may write the request row from inside the assessment queue unless it took the request lock first. Either `withMutableAssessmentMutation` takes `withRequestLock` before the queue for every caller, with an option for callers that already hold it, since nesting deadlocks on its own tail. Or the draft-to-first-edit request status write moves under that order.
  - No contract, copy or web change. Backend only.
- **Test that proves it:**
  - A unit test with a stub Strapi that records lock events in order: request tail, request row, assessment queue, assessment row, request `UPDATE`. It drives a single PATCH and a bulk save on a drafted assessment, and asserts that no request `UPDATE` is ever issued by a caller that did not take the request row lock before the assessment queue. It is RED today for the no-person paths.
  - The deadlock itself is a PostgreSQL two-connection case, gated as in BB-01, item 4.

## Info

### BB-04 (Info): `humanAnalyst: true` is hard-coded; the handler never re-reads the policy's fact
- **File:** `apps/backend/src/csrm/risk-table/risk-changes.ts:470-471`. Related: lane BI's `controllers/risk-table.ts:127-138`, and lane BS's `csrm-authorization.ts:765-767, 648-651`.
- **Commit:** `d29405d0` (18-07).
- **Evidence:**
  - The bulk core always passes `humanAnalyst: true`, so every AI field it changes is marked reviewed by a human. It relies on `HUMAN_ANALYST_ONLY_OPERATIONS` alone.
  - The handler passes no fact and does not check `ctx.state.csrmAuthorization.humanAnalyst`. The saved-views controller does check it (`csrm-saved-view.ts:44`, 18-10's decision 10, defence in depth).
  - The policy's gate is `hasHumanAnalystOperation(grants.explicitRoles, operation)`. It does not exclude a registered source service user. The single path's `isHumanSecurityAnalyst` does exclude one (`!grants.registeredSourceService`), so the two paths disagree for such a user.
- **Impact:** none for a correctly provisioned deployment, since the matrix proves the agent and service identity are refused. A mis-provisioned registered source service holding `role.security_analyst` would confirm AI values as human through the bulk save, which the single PATCH would not.
- **Fix:** have the handler refuse 403 unless `csrmAuthorization.humanAnalyst === true`, and pass `isHumanSecurityAnalyst(...)` into `saveRiskChanges` for its `updateRiskWithinMutation` calls, as the single path does. No contract change.

### BB-05 (Info): A control conflict names no control, and its author can be another implementation's change
- **File:** `apps/backend/src/csrm/risk-table/risk-changes.ts:412-424`; `apps/backend/src/api/csrm-risk-history-event/services/risk-history.ts:368-410`.
- **Commit:** `d29405d0` (18-07); `bf0f151b` (18-06).
- **Evidence:**
  - `stale.push({ riskId, ...conflict })` for a control base carries only `{ riskId, field, base, current }`. Two stale `controlStatus` cells on one risk's two controls cannot be told apart. 18-07's decision 9 records this.
  - `latestFieldChangeAuthors` searches `changes.fields` for the field name and ignores `changes.control`. So the `changedBy` and `changedAt` of a control cell are those of the newest `controlStatus` change on any implementation of the risk.
  - `complete()` requires every risk to have every asked field (`wanted` is the union across risks, :374-377). With different stale fields per risk, the loop pages through each risk's whole history inside the locked transaction.
- **Impact:** narrative only, and decides nothing. The web sends no control bases today, and the import's drift check (`updatedAt`) usually refuses first. A direct API caller can get a wrong "changed by". The unbounded scan lengthens the lock.
- **Fix:** add `controlId` to a control conflict (a specification change to `RiskCellConflict`, additive), and filter the author search by `changes.control.documentId` for control cells. Track wanted fields per risk, and cap the scan, for example at 10 pages, falling back to null.

### BB-06 (Info): `controlStatus: null` overrides the `Planned` default
- **File:** `apps/backend/src/csrm/risk-table/risk-changes.ts:515-519`.
- **Commit:** `f080ce99` (18-07).
- **Evidence:** `body: { controlStatus: "Planned", ...entry.fields, control: entry.controlId }`. An entry with `fields: { controlStatus: null }` creates an implementation with no status, because the attribute is not required. The record says a new implementation is `Planned` "unless its `fields` set one".
- **Fix:** `controlStatus: entry.fields.controlStatus ?? "Planned"`, or refuse a null status on a create with a `VALUE_REQUIRED` cell.

### BB-07 (Info): The shared list silently drops older shared views beyond 1,000
- **File:** `apps/backend/src/api/csrm-saved-view/services/saved-views.ts:32-36, 255-260`.
- **Commit:** `56d02e63` (18-10, decision 6).
- **Evidence:** `sort: ["updatedAt:desc", "id:desc"], limit: SAVED_VIEW_SHARED_LIST_MAX`, then sorted by owner and name. Which views are listed depends on recency, but the order the user sees is alphabetical. When the team shares more than 1,000 views, editing one view pushes another, unseen, out of everyone's list, and nothing says so.
- **Fix:** keep the bound, but serve a `truncated: true` flag, or bound per owner (50 × owners) in the read. This is a contract addition, so take it to the pilot or Phase 22.

### BB-08 (Info): The same broken record reads two messages
- **File:** `apps/backend/src/csrm/risk-table/risk-changes.ts:307-309`.
- **Commit:** `d29405d0` (18-07).
- **Evidence:** an assessment with no request is 409 `ASSESSMENT_RECORD_UNAVAILABLE`. It reads "CSRM Risk ancestor is invalid." when the body names a person (here) and "CSRM assessment edit transition is invalid." otherwise (`assessment-workflow.ts:858`). It is not an oracle, because analysts read every assessment and the record is broken. The text is copied from `withOwnerRequestLock`.
- **Fix:** use the wrapper's message here.

## Review notes and rulings

- **E-10, BB's item (the owner lock):** this is **BB-01**, with E-10's advisory lock as the exact fix, the RED unit test, the SQLite invariant test and its limits, and the PostgreSQL case.
- **18-19 decision 12 is disputed (E-10).** Its sub-claims hold:
  - On SQLite no lock ran before either, so dropping the read there changes nothing.
  - iam's guard does read `FOR NO KEY UPDATE` as a write: `idambox-user-write-guard.ts:307` strips only `for\s+update` before it searches for `update`.
  
  But keeping `FOR UPDATE` on iam's row is the defect. The advisory lock makes the lock-mode question moot.
- **18-19 finding 7 holds as a statement of fact**: `FOR UPDATE` blocks `FOR KEY SHARE`. Its conclusion, "the transaction is short, and the mode is unchanged", is disputed under E-10. BB-01 adds that the same lock also joins iam's own identity lock (`user-lock.ts:33`).
- **18-10's decisions:**
  - Decision 4 (serialised owner writes) holds in code, but has no test (BB-01, items 3 and 4).
  - Decision 6 holds, with BB-07's note.
  - Decision 10 (the controller's own human check) holds (`csrm-saved-view.ts:44`). The bulk handler lacks the same check (BB-04).
  - Decisions 1, 3, 5 and 11 hold against the code.
- **18-07's decisions:**
  - Decision 6 (the request lock only when a person is named) holds as the single path's order, but that order is BB-03's hazard.
  - Decision 9 holds, with BB-05's attribution defect.
  - Decisions 7, 8, 10 and 12 hold.
- **Cross-cutting check 1, refusal parity:**
  - Every caller who is not a human analyst is refused 403 by the policy before the handler or the body (`risk-changes.integration.test.ts:215`; saved views `:341`).
  - Analysts read every assessment, so `risk_changes` has no cross-analyst oracle. A missing assessment reads the same 404, `CSRM assessment was not found.`, whether `withActRequestLock` (:307) or `withAssessmentLock` (`assessment-workflow.ts:819`) decides it.
  - For saved views, another analyst's personal view and an unknown id both run one `findOne` and give the same 404 at update and delete, before the body is parsed and before any policy question (`saved-views.ts:322-328, 356-375`). The list never reads them (`:255-263`).
  - A shared view's 403 `NOT_VIEW_OWNER` discloses only a view the caller can already list. It holds.
- **Check 2, requestor isolation:** holds. No requestor reaches `risk_changes`, the saved views, the analyst history or the risk history read through my files. The review-log events are analyst only (`assessment-history.ts:915`).
- **Check 3, AI stays advisory:** holds through the grant. The bulk save and the views are human-only, no AI path calls the core, and the agent's single-path edits are recorded `analyst-agent` (`control-implementation-workflow.ts:372, 402, 452`; test `:536`). BB-04 is defence in depth.
- **Check 4, authorisation in Strapi:** holds.
  - Each saved-view route names `strategies: ["idambox-keycloak"]`, `global::csrm-app-enabled` and `global::csrm-authorization` with its literal (`routes/csrm-saved-view.ts:11-43`).
  - The four literals are in `HUMAN_ANALYST_ONLY_OPERATIONS` (`csrm-authorization.ts:51-54`), and `risk_changes` is at `:39`.
  - No lane file reads `CSRM_AUTH_OIDC_ENABLED` or `CSRM_DEV_IDENTITY` (grep).
- **Check 5, the shared backend:**
  - BB-01 is the one reach into another workstream's table.
  - Everything else is csrm's own and additive: the history sources `table`, `import` and `analyst-agent`, the served `unrecognised`, the override reasons in `RISK_HISTORY_FIELDS` (37 of the 40-field envelope's room), the two review edit kinds, and `reviewEditKind`, null-filled by `projectEvent` (`assessment-history.ts:212-215`).
  - The control implementation service functions gained a required `humanAnalyst`, and their only callers are the csrm controller's three handlers (grep).
  - The saved-view routes sit in their own router file and name the strategy, so lms's settings count (133) is unaffected.
- **Check 7, the Risks route's budget:** every fix here is backend only. BB-02's web counterpart (lane WD) changes a constant that already loads with the paste path, so the first load does not grow.

## Checked and sound

- **The body** (`risk-changes-body.ts:135-208`):
  - It is parsed closed before any read. It accepts only plain records (prototype checked, so `__proto__` keys are refused) and unknown keys at every level are 400.
  - The bounds are counted before any entry is read (1,000 updates plus creates and 1,000 controls, `:141-142`); the 50-per-row bound is counted after the shapes (`:176-182`).
  - A duplicate `riskId`, a duplicate `key`, or a `key` outside 1 to 64 characters is 400 `RISK_CHANGES_INVALID` with each cell once (`:184-205`). A `newRowKey` must name a create in the body (`:170`).
- **One act** (`risk-changes.ts:373-380`): one `withMutableAssessmentMutation`, `transition: result.changed ? "accepted-edit" : "none"`, and the descriptor is loaded only when the transition is taken. Strapi 5's nested `db.transaction` reuses the outer transaction (`@strapi/database/dist/index.js:60-62`), so the request lock and the assessment lock form one transaction.
- **The refusal order** follows the record:
  - the named risks are read once on the transaction, with their implementations (`:383-391`);
  - 404 for an absent risk or one of another assessment, then `RISK_WITHDRAWN` (`:395-399`);
  - the 1,000-risk room (`:402-405`);
  - every base compared under the lock, with every conflict returned at once (`:408-425`);
  - every cell collected (`:427-450`).

  Nothing is written before `:452`, and no error is caught and continued.
- **The apply step** (`:460-526`): entries apply sequentially (updates, then creates, then controls) through `updateRiskWithinMutation`, `createRiskWithinMutation` and the two control functions, with `historySource = { kind, batchId }` and one `randomUUID()` per act. Creates are sequential with no `Promise.all`, so risk numbers in one transaction stay distinct (record 3's "Risk Numbers"; test `:359`).
- **Rollback:** a failure after the writes leaves the risks, their history, the count and the assessment deep-equal (test `:137`).
- **A no-op save** writes no history and withdraws no review (test `:432`). A save after a review withdraws it once, naming the first changed risk with `table-saved` (test `:155`).
- **Compare-and-set** normalises both sides the same way and compares only the bases sent. Different cells merge (test `:313`).
- **The history writer** requires a UUID `batchId` for `nomination`, `table` and `import` and refuses one elsewhere (`risk-history.ts:46, 156-157`).
- **The history read** serves only closed kinds and sources, with `unrecognised` in their place, and logs a count and the risk id, never a value or a person (`:270-301`; test `:556`).
- **The review edit kinds** add only the two values (`review-currency.ts:27-31`), so old logs parse unchanged. `reviewEditKind` is set only on withdrawn risk entries (`assessment-history.ts:808-812`), and its specification enum lists all 13 kinds plus null.
- **Saved views, ownership and limits:**
  - The owner is always `actor.documentId` (`saved-views.ts:300`). The body may not name it (`CREATE_KEYS`, `CHANGE_KEYS`), and an update never changes it.
  - The 50-view limit is `own.length >= 50` under the lock (`:298`), and the name rule is trimmed, NFC and lower-case, excluding the view itself on rename (`:161-163, 310-315, 361`).
  - Visibility defaults to `personal`, and only a change to `analysts` asks `savedViewSharePolicy` (`:290, 294, 341`), so the owner can always unshare.
- **Saved views, definitions and the list:**
  - A write is strict by deep equality with the canonical form, with `oneOf` items limited to 1 to 200 characters (`:195-201`).
  - A read is fail safe through the same parser and never drops the view (`:231`).
  - The list returns the caller's own views by name, then others' shared views by owner and name (`:249-269`).
  - The delete is a hard delete under the lock, as the retention section says (`:370-375`).
- **The saved-view controller** takes the actor only from `ctx.state.idamboxUser` with `csrmAuthorization.humanAnalyst === true` (`csrm-saved-view.ts:39-46`). The list query is closed to `viewKey` (`:69`). The schema is `draftAndPublish: false` with a unidirectional `owner`, and there is no core router.
- **The control implementation controller and workflow** compute `humanAnalyst` through `isHumanSecurityAnalyst` per operation, after the scope checks and before the service, so `analyst-agent` is fixed at write time (ruling 9).

- **Process note:** to list the `string` attributes of `csrm-risk/schema.json`, I ran one `node -e` that `require`d that JSON file and printed attribute names. It executed no project code and wrote nothing, but it departs from the brief's "no `node`" rule, so I record it here.

---

_Reviewed: 2026-11-22_
_Reviewer: Claude (gsd-code-reviewer), lane BB_
_Depth: deep_

## Backend import and export lane (BI)

Scope: `spreadsheets/*` and `value-convert.ts`, `risk-import.ts`, `risk-table-export.ts`, `risk-table-view.ts`, the import and export workflows, the HTTP routes and controllers (18-08, 18-09), preview binding and drift, `IMPORT_PREVIEW_CHANGED`, the size caps, CSV injection, and E-9's `oneOf` bound.

### Phase 18 code review, lane BI: backend import and export

Scope: I reviewed the lane's 17 files, using `git diff b33e46cb 6a5b9f1f`. Nine are new or mostly new: `risk-import.ts` (975 lines), `risk-table-export.ts`, `risk-table-view.ts`, `risk-import-workflow.ts`, `risk-table-export-workflow.ts`, `controllers/risk-table.ts`, `routes/risk-table.ts`, `export-vocabulary.json` and the Phase 18 half of `value-convert.ts`. I read each of those in full at HEAD. The other files have small diffs, and I read the diff plus the code around it: `import-file.ts`, `xlsx-reader.ts`, `eligible-person.ts`, `export-vocabulary.ts`, `security-event-log.ts`, `response-rounds.ts`, `operations.ts` and `administration-workflow.ts`.

The lane's commits are:
- 18-02: `df4fd1d6`
- 18-07: `d29405d0`
- 18-08: `ba34e41e`, `884dde42`, `2e6fe165`
- 18-09: `cfc351a2`, `01de0f3c`
- 18-09's E-9 fix: `a625923d`

I cross-checked these, outside the lane:
- **Bulk core and body:** the bulk core's order and cell rules (`risk-changes.ts:180-215, 313-420`) and the body bounds (`risk-changes-body.ts:19-21, 135-142`).
- **Writable fields and comparison:** `RISK_WRITABLE_FIELDS` (`assessment-workflow.ts:75-87`) and `normaliseBaseValue` (`compare-and-set.ts:56-73`).
- **Scales:** `ratingsFollowScale` (`risk-scale.ts:357-382`).
- **Spreadsheet writers:** the neutraliser, both writers' header and cell paths, and `run-export.ts`'s `typedCell`.
- **Policy:** the policy sets and their order (`csrm-authorization.ts:38-45, 113-136, 239-282, 337-386, 750-790`).
- **Middleware:** `config/middlewares.ts` and the LMS path-scoped body parsers.
- **Strapi's `$eqi`:** its implementation, `@strapi/database` 5.51.0 `dist/query/helpers/where.js:178-184`, and iam's note on it (`identity-service.ts:70-79`).
- **Web:** the web's import review copy (`risk-import-model.ts:35-49`) and its `notOnScale` cell (`apps/csrm/src/features/risk-table/risk-table-view.ts:414-415`).
- **Tests:** `risk-import.unit/integration` and `risk-table-export.unit`.
- **Contract and spec:** the contract's import and export sections (`phase-18-bulk-risk-changes-and-import.md:105-135`) and the scale record (`phase-18-risk-scales-and-rating-override.md:30-50`); the specification's import and export operations and schemas.
- **Plan records:** 18-09's SUMMARY decisions, E-3, E-8, E-9 and E-10, and T-18-23 to T-18-28.

Verdict: authorisation and record scope hold.
- **The guard runs first.** Every import, template, error report and export route requires the human-analyst grant and the analyst scope before anything of the target is read. The agent and the service identity are refused 403 by the grant, and the integration test checks the 403 against every operation.
- **Records are bound and the commit is checked early.** Preview and result records are bound to the actor, the assessment and the table. The commit checks the confirmation, the record and the file's digest before the lock, and drift is decided under the lock.
- **Exports cannot leak or inject.** The export reads only the analyst read's rows, and every exported or reported text cell goes through the neutraliser.
- **E-9's bound holds.** A `oneOf` value over 200 characters, or empty, is refused with the same 400.

I found nothing Critical. There are five Warnings:
1. **The "exact" lookups are not exact.** People, linked records and controls are matched with Strapi's `$eqi`, which is `LOWER(col) LIKE LOWER(?)` with no escape. `%` and `_` act as wildcards, and on PostgreSQL a trailing `\` makes the query fail with a 500. This disputes 18-09 decisions 2 and 3.
2. **The import's Review step shows document IDs** in place of names for every person and linked-record change.
3. **A Risk statement row can pass review and then sink the whole import.** `#CLEAR` in Risk statement previews as an update, and then the whole commit is refused 400 after review has used up the preview.
4. **Re-importing an exported row with an unchanged legacy off-scale value rejects that row.** This breaks the scale record's "Unchanged values are not re-checked".
5. **The export's `Not on the scale` counts something the grid's doesn't.** It also marks a rating overridden without a reason, so an export of a `notOnScale` view can hold rows the grid doesn't show. This disputes 18-12 decision 32's export side; the grid is right.

## Findings index

| ID | Severity | File:line | Title |
| --- | --- | --- | --- |
| BI-01 | Warning | `apps/backend/src/csrm/people/eligible-person.ts:116-145`; `apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts:216, 223` | `$eqi` is a LIKE: the "exact" people, record and control lookups treat `%` and `_` as wildcards, and a trailing `\` is a 500 on PostgreSQL |
| BI-02 | Warning | `apps/backend/src/csrm/risk-table/risk-import.ts:290-292`; `apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts:271-279` | The preview's changes carry only document IDs for people and linked records, so Review shows `Risk owner: Not set → kq3…` |
| BI-03 | Warning | `apps/backend/src/csrm/risk-table/risk-import.ts:338-348` | `#CLEAR` in Risk statement on an update previews as a valid update; the commit then refuses the whole import with 400 `RISK_CHANGES_INVALID` |
| BI-04 | Warning | `apps/backend/src/csrm/risk-table/risk-import.ts:224-251, 340, 346` | An unchanged legacy off-scale value is re-checked and rejects the row, against the scale record's "Unchanged values are not re-checked" |
| BI-05 | Warning | `apps/backend/src/csrm/risk-table/risk-table-export.ts:233, 39` | The export's `notOnScale` uses `ratingsFollowScale(...).follows`, which also counts an override without a reason; the grid counts off-scale values only (decision 32 disputed) |
| BI-06 | Info | `apps/backend/src/csrm/risk-table/risk-import.ts:574-579, 668, 708-714` | The preview record's 8 MiB bound (UTF-16 length) allows about 2 GiB across the 256-record store, plus the result store; a small CSV can be refused as `IMPORT_WORKBOOK_TOO_LARGE` |
| BI-07 | Info | `apps/backend/src/csrm/risk-table/risk-import.ts:501-518, 696-705` | `readRiskImportFile` and `riskImportPreviewForReport` are test-only exports; the workflow repeats `readRiskImportFile`'s steps |
| BI-08 | Info | `apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts:233-236, 331` | The commit's format is read from a 2-byte `PK`, but the reader's ZIP signature is 4 bytes, so a CSV starting with `PK` is logged and recorded as `xlsx` |
| BI-09 | Info | `apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts:311-313` | A commit on a missing assessment answers 409 `IMPORT_REVIEW_EXPIRED`, not the spec's 404 (no oracle) |
| BI-10 | Info | `apps/backend/src/csrm/risk-table/risk-table-export.ts:124-129`; `apps/backend/src/csrm/risk-table/risk-table-view.ts:224` | The 200-character bounds count UTF-16 code units, while the contract's `maxLength` counts characters |
| BI-11 | Info | `apps/backend/src/api/csrm-assessment/routes/risk-table.ts:27-50` | The 5 MiB import cap is enforced after `strapi::body` has written up to 50 MiB per file to disk, before any auth (Phase 19's configuration, unchanged; three more multipart routes) |

## Critical

None.

## Warnings

### BI-01 (Warning): `$eqi` is a LIKE, so the "exact" people, record and control lookups treat `%` and `_` as wildcards, and a trailing `\` is a 500 on PostgreSQL
- **File:** `apps/backend/src/csrm/people/eligible-person.ts:116-145` (`findEligiblePeopleNamed`) and `apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts:216` and `:223` (`loadLookups`, records and controls). Related: iam's own note `apps/backend/src/iam/identity/identity-service.ts:70-79`. Lane TS owns `iam-write-discipline.unit.test.ts`, which would read the fix's raw SELECT.
- **Commit:** `cfc351a2` (18-09).
- **Evidence:**
  - The comment says the match is "Strapi's `$eqi` (an equality, never a LIKE pattern, so no wildcard widens it)" (`eligible-person.ts:120-121`), and the query is `displayName: { $eqi: name }` with `limit: 2` (`:131-139`).
  - Strapi 5.51.0 implements `$eqi` as `qb.whereRaw(\`${fieldLowerFn(qb)} LIKE LOWER(?)\`, [value])` (`node_modules/.pnpm/@strapi+database@5.51.0…/dist/query/helpers/where.js:178-184`). It has no ESCAPE clause, and the value is not escaped.
  - iam documents the same trap: "Strapi's $eqi uses LIKE, so wildcard-bearing literals need exact refinement", and "A backslash has dialect-dependent LIKE escape semantics" (`identity-service.ts:70-75`).
  - The records and controls use the same operator: `filters: { name: { $eqi: name } }, … limit: 2` (`risk-import-workflow.ts:216`) and `filters: { controlNumber: { $eqi: number } }, … limit: 2` (`:223`).
  - The rows are never compared again in JS. The answer is keyed on the typed text (`found.set(key, rows…)`, `eligible-person.ts:140-142`; `found.set(lookupKey(name), rows.map…)`, `risk-import-workflow.ts:217, 224`). Exactly one LIKE hit is a `match` (`lookupResult`, `:181-184`).
  - 18-09 decision 2 ("by exact display name") and decision 3 ("matched by exact name and number"), which E-9 confirmed, do not hold.
- **Impact (any human analyst importing a file):**
  - A person cell `Jo_n Smith` sets the one eligible person whose name LIKE-matches it, say `John Smith`, as risk owner, treatment owner, executive approver or control owner. The intended name might exist only as `Jo_n Smith` with an underscore.
  - Conversely, an exact name containing `_` or `%` that also LIKE-matches another person reads as "More than one person is called …", so a real person can't be imported by name.
  - Control numbers like `AC_2` match `AC-2` or `AC.2`, so the wrong control is implemented or the row is refused.
  - Review can't reveal the substitution, because it shows only the document ID (BI-02).
  - On PostgreSQL (and MySQL), a cell ending in `\` makes `LIKE` fail ("LIKE pattern must not end with escape character"). That error is not a `RiskImportError`, so `handleError` rethrows it and the preview is a 500 in place of a row issue. The commit later re-applies the owner and approver rules, but not "is this the person the file named".
- **Fix:** match by equality, not LIKE.
  - For people, add a constant raw SELECT beside `PEOPLE_BY_NAME_SQL`: `SELECT document_id, display_name FROM idambox_users WHERE account_status = ? AND LOWER(display_name) = LOWER(?) ORDER BY display_name ASC LIMIT ?`. Over-fetch by the excluded count, apply the exclusion in JS as `findEligiblePeopleByName` does, then keep at most 2. Keep it in the literal-SELECT form iam's write guard reads as a read.
  - For records and controls (csrm's own tables), use `whereRaw('LOWER(??) = LOWER(?)')` through a raw statement, or the iam pattern: fetch without the limit when the literal contains `%`, `_` or `\`, then refine exactly in JS (`trim().toLocaleLowerCase()` equality) before counting to 2.
  - Correct the comment at `eligible-person.ts:116-122`.
  - This changes no contract, content type or copy, and it doesn't touch the Risks route. It adds a new raw read of iam's table, so lane TS's `iam-write-discipline` run must include it (E-10's process rule).
- **Test that proves it:** two tests, written RED first.
  - In `apps/backend/tests/risk-import.integration.test.ts`, seed an eligible `JohnXSmith` and no `John_Smith`. A risks file whose Risk owner cell reads `John_Smith` must preview as rejected with `PERSON_NOT_FOUND`; today it previews as an update to `JohnXSmith`. Do the same for a risk type `Fra_d` against a stored `Fraud`, and for a control `CTL_02` against `CTL-02`.
  - A second case with Risk owner `Ops\`, run where the suite has PostgreSQL, must be a 200 preview with a rejected row, not a 500.

### BI-02 (Warning): the preview's changes carry only document IDs for people and linked records, so Review shows `Risk owner: Not set → kq3…`
- **File:** `apps/backend/src/csrm/risk-table/risk-import.ts:290-292` (`changesOf`) and `:224-231` (`readCell` drops the lookup's `label`); `apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts:271-279`. Related: the web's `apps/csrm/src/features/risk-table/risk-import-model.ts:35-49` (`shownValue` prints the value as is), in the web lane.
- **Commit:** `ba34e41e` (18-08); `cfc351a2` (18-09).
- **Evidence:**
  - `convertPerson` and `convertRecord` return `{ kind: "value", value: found.id }`. The lookup's `label` is discarded (`value-convert.ts:194, 212`). `changesOf` sets `old: shown(current[field], field)`, and for a populated relation `normaliseBaseValue` returns its `documentId` (`compare-and-set.ts:71`), so `new` is the ID too.
  - `IMPORT_RISK_POPULATE` populates only `documentId` for every relation (`risk-import-workflow.ts:104-112`), so the backend has no old name to serve.
  - The web renders `${change.label}: ${shownValue(change.old)} → ${shownValue(change.new)}` with `shownValue` returning the raw string (`risk-import-model.ts:35-39, 49`).
  - 18-UI-SPEC §9.1 says "Review rows shows each update's field changes as `{field}: {old} → {new}`", and the whole point of review (19 §5) is that the analyst checks what will be written before anything is.
  - Dates are also shown in ISO form (`2026-12-31`), not the `dd/mm/yyyy` form the file and the grid use.
- **Impact:** every import that sets or changes a risk owner, treatment owner, executive approver, risk type, information system or asset, or a control owner shows opaque IDs at Review. The analyst can't confirm who or what will be linked, which hides BI-01 and makes "review every row before anything is created or updated" (§9.1's description) untrue for those columns.
- **Fix:** keep `new` and `old` as the values the commit writes (the spec says "as the commit writes it") and serve their display text beside them.
  - Change `readCell` to keep the converter's `label` for person and record kinds.
  - Populate `displayName` and `name` in `IMPORT_RISK_POPULATE`.
  - Have `changesOf` emit `oldText` and `newText` (each `string | null`, max 255) for relation and date fields.
  - In the web, `importRowDetails` prefers `oldText` and `newText`.
  - This is a contract change: two additive properties on `RiskImportPreviewResponse.data.rows[].changes[]`, with a dated G-6 amendment, stopping at the pilot's approval. It touches the web lane's model file on the import route, not the Risks route, so the Risks route's first load doesn't change (confirm with E-1's measure).
- **Test that proves it:** in `apps/backend/tests/risk-import.unit.test.ts`, a row whose Treatment owner reads `Jane Citizen` previews with a change whose `newText` is `Jane Citizen`. In `apps/csrm/src/features/risk-table/risk-import-flow.test.tsx`, that row reads `Treatment owner: Not set → Jane Citizen`.

### BI-03 (Warning): `#CLEAR` in Risk statement on an update previews as a valid update; the commit then refuses the whole import with 400 `RISK_CHANGES_INVALID`
- **File:** `apps/backend/src/csrm/risk-table/risk-import.ts:338-348` and `:173-187` (`convertColumn`). Related: `apps/backend/src/csrm/risk-table/risk-changes.ts:200-208` (lane BB), which refuses it.
- **Commit:** `ba34e41e` (18-08).
- **Evidence:**
  - The vocabulary's `riskStatement` import column has `required: false` (export-vocabulary.json, `imports.assessment-risks`), and `convertColumn` sets `required: spec.required || kind === "flag"`. `convertCell` therefore turns `#CLEAR` on an update into `{ kind: "clear" }` (`value-convert.ts:262-264`), and `readCell` turns that into the value `null`.
  - `classifyRisks` checks the statement only when creating: `if (creating && (typeof incoming.riskStatement !== "string" || …))` (`:341`). On an update, `changedFields` keeps `riskStatement: null` as a change (`:257`), and the row is `update`.
  - The bulk core refuses it: `cells.push(cell(ref, field, field === "riskStatement" ? "VALUE_REQUIRED" : …))`, or `statementMissing` ("an update never empties it", `risk-changes.ts:200-208`).
  - The commit has already used up the preview record (`riskImportPreviewForCommit` deletes it, `risk-import.ts:692`), so the analyst must preview again. Nothing tells them which row of the file caused it: the 400's cell names `riskId`, not the file row.
  - The template's rule says `#CLEAR on its own empties an optional value` (`risk-import.ts:776`), and the Notes sheet calls Risk statement "Keeps the current value when a row updates" (`:789`). So the file a person builds from the template's rules is accepted by Review and refused by Confirm. No test covers `#CLEAR` in Risk statement (`risk-import.unit.test.ts:226-231` covers Target date only).
- **Impact:** one stray `#CLEAR` in a statement cell makes an otherwise valid import of up to 1,000 rows fail at Confirm, after Review showed every row valid. It contradicts "rejected rows are never applied; the confirm step says how many rows apply".
- **Fix:** make the statement required for the converter's `#CLEAR` rule: in `convertColumn`, `required: spec.required || kind === "flag" || spec.field === "riskStatement"`. The row is then rejected at Review with Phase 19's existing `CLEAR_REQUIRED` sentence (`Risk statement is required, so #CLEAR can’t empty it.`), and a blank cell still keeps the value. This changes no contract, content type or new copy, and it doesn't touch the Risks route.
- **Test that proves it:** in `apps/backend/tests/risk-import.unit.test.ts`, `Risk number,Risk statement` / `RSK-2026-000001,#CLEAR` previews as `rejected` with `[{ column: "Risk statement", code: "CLEAR_REQUIRED", … }]`. In the integration suite, a file holding that row plus one valid update commits the valid row.

### BI-04 (Warning): an unchanged legacy off-scale value is re-checked and rejects the row, against the scale record's "Unchanged values are not re-checked"
- **File:** `apps/backend/src/csrm/risk-table/risk-import.ts:224-251` (`readCell` and `readRowCells` convert every mapped cell), `:340` and `:346` (the comparison with the stored value only after conversion).
- **Commit:** `ba34e41e` (18-08).
- **Evidence:**
  - The scale record lists "the import commit" among the write paths. For all of them it says: "**Unchanged values are not re-checked.** An incoming value equal to the stored one (after trimming, an empty string read as null) counts as not sent, so a form that resends a legacy off-scale value it did not change is never refused for it" (`phase-18-risk-scales-and-rating-override.md:36, 40`).
  - D-21 keeps legacy free text stored and exports it verbatim. The export's scale cells write `reading.raw` for an off-scale value (`risk-table-export.ts:169`).
  - On import, `readRowCells` runs `convertCell` on every mapped column before `changedFields` compares with `current`. `scaleConverter` returns `SCALE_VALUE_INVALID` for any off-scale text (`value-convert.ts:178-183`), so the row is `rejected` (`risk-import.ts:345`) before the "equal to the stored value is no change" rule (`:257`) is reached.
  - The same mechanism rejects an unchanged person or record cell that no longer resolves: an owner who has since become inactive, or a display name now shared by two eligible people.
  - No test covers an unchanged off-scale value (`risk-import.unit.test.ts:208-224` covers a changed one only).
- **Impact:** the round trip the phase is built for (export the view, edit some cells, import) rejects every row of a risk that still holds a legacy likelihood, consequence or rating, together with the analyst's real edits on that row. Fixing the legacy value first is the only way through, which the record says is never forced.
- **Fix:** in `readRowCells` (update mode only), compare before converting. When the cell's trimmed, mark-stripped text equals the stored value's trimmed text (`normaliseBaseValue`'s string form) for a scale field, treat the cell as not sent and skip `convertCell`.
  - For people and records the same rule needs the stored names, which BI-02's populate supplies. Treating an unchanged display name as not sent is a recommended follow-on, not a contract requirement.
  - This changes no contract, content type or copy (it implements the record), and it doesn't touch the Risks route.
- **Test that proves it:** in `apps/backend/tests/risk-import.unit.test.ts`, the fixture risk stores `residualLikelihood: "Med"`. The file `Risk number,Residual likelihood,Risk statement` / `RSK-2026-000001,Med,New statement` previews as `update` with the single change `riskStatement`. The same row with `Medium` (changed) is still rejected `SCALE_VALUE_INVALID`.

### BI-05 (Warning): the export's `notOnScale` uses `ratingsFollowScale(...).follows`, which also counts an override without a reason; the grid counts off-scale values only (18-12 decision 32 disputed)
- **File:** `apps/backend/src/csrm/risk-table/risk-table-export.ts:233` and its module comment `:39`. Related: the web's `apps/csrm/src/features/risk-table/risk-table-view.ts:414-415` (lane WR or WG), which is right.
- **Commit:** `2e6fe165` (18-08).
- **Evidence:**
  - Export: `values.notOnScale = ratingsFollowScale(risk).follows ? ABSENT : { text: "Yes", sortKey: 1, present: true };`.
  - `ratingsFollowScale` is false when a stage has `offScale.length > 0` or `overriddenWithoutReason` (`risk-scale.ts:378-381`).
  - Web: `const offScale = Object.keys(SCALE_FIELDS).some((key) => values[key]!.tags?.[0] === OFF_SCALE_TAG); values.notOnScale = offScale ? … : ABSENT;`.
  - D-21 (`18-CONTEXT.md:194`) defines "not on the scale" as a stored value that does not equal a label after trimming and case-folding. The rating that departs from the derived one without a reason is a second, separate readiness condition (`:195`, "Ratings follow the scale"). The column and the Overview figure are both labelled `Not on the scale` (§1, :145; X-57).
  - The contract requires the export's rows to be "the analyst read's risks with D-08's filter, sort and search semantics, … held equal to the web's" (`phase-18-bulk-risk-changes-and-import.md:125`). The parity fixture compares built rows only, never `riskTableRowFromProjection` against the web's row builder, so nothing catches the drift.
- **Impact:**
  - A saved view, or the Overview's `Not on the scale` link (`filter: { key: 'notOnScale', kind: 'present' }`), exports rows the grid does not list: a risk whose values are all on the scale but whose rating was set without a reason.
  - The export's `Not on the scale` cell reads `Yes` for such a risk. That is false by D-21's definition.
- **Fix:** one line, mirroring the web: `values.notOnScale = Object.keys(SCALE_FIELDS).some((key) => values[key]?.tags?.[0] === OFF_SCALE_TAG) ? { text: "Yes", sortKey: 1, present: true } : ABSENT;`. The equivalent `ratingsFollowScale(risk).stages.some((stage) => stage.offScale.length > 0)` also works. Correct the comment at `:39`. This changes no contract, content type or copy, and it doesn't touch the Risks route (backend only).
- **Test that proves it:** in `apps/backend/tests/risk-table-export.unit.test.ts`, a projection with `residualLikelihood: "Possible"`, `highestResidualConsequence: "Moderate"`, `residualRating: "Critical"` and no override reason gives `values.notOnScale.present === false`. With the filter `notOnScale:present`, it is not exported. Add the same risk to a parity case that runs the web's row builder and `riskTableRowFromProjection` over one projection.

## Info

### BI-06 (Info): the preview record's 8 MiB bound (UTF-16 length) allows about 2 GiB across the 256-record store, plus the result store; a small CSV can be refused as `IMPORT_WORKBOOK_TOO_LARGE`
- **File:** `apps/backend/src/csrm/risk-table/risk-import.ts:574-579, 668, 708-714`. **Commit:** `884dde42` (18-08).
- **Evidence:**
  - The bound is `const MAX_RETAINED_LENGTH = 8 * 1_048_576;`, checked as `if (JSON.stringify(rows).length > MAX_RETAINED_LENGTH) throw new ImportFileRefusal("IMPORT_WORKBOOK_TOO_LARGE");`.
  - Its comment cites T-18-24 and Phase 19's 1 MiB. With 256 records globally, the store's bound is about 2 Gi UTF-16 units, while Phase 19's is 256 MiB. `issueRiskImportResult` keeps a second store of up to 256 records with no size check of its own.
  - The retained text includes each change's stored `old` value, which can be far larger than the upload. A 40 KB CSV that clears five 10,000-character text fields on 1,000 risks retains about 50 M characters and is refused "workbook too large", a reason that names neither a CSV nor the true cause.
- **Fix:**
  - Measure with `Buffer.byteLength`.
  - Lower the per-record bound toward Phase 19's figure, or add a global byte budget across both stores that evicts the oldest records.
  - Consider whether `IMPORT_TOO_MANY_ROWS` with a `found` detail, or a new reason, better fits a file whose changes are too large to review.

  A new reason would be a contract change.

### BI-07 (Info): `readRiskImportFile` and `riskImportPreviewForReport` are test-only exports; the workflow repeats `readRiskImportFile`'s steps
- **File:** `apps/backend/src/csrm/risk-table/risk-import.ts:501-518, 696-705`; `apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts:253-257`. **Commit:** `ba34e41e`, `884dde42` (18-08).
- **Evidence:** a grep of `apps/backend/src` finds no production caller of either function. Only `risk-import.unit.test.ts` uses them. `buildRiskImportErrorReport` calls `liveRecord` directly (`:939`). The preview repeats `readImportFile`, `matchRiskImportHeaders` and `classifyRiskImport` itself, because it loads the lookups in between. The tests therefore exercise a composition that production does not use.
- **Fix:** have the workflow call one exported function, for example `readRiskImportFile` with a lookup loader callback, and use `riskImportPreviewForReport` in the error report, or remove both.

### BI-08 (Info): the commit's format is read from a 2-byte `PK`, but the reader's ZIP signature is 4 bytes, so a CSV starting with `PK` is logged and recorded as `xlsx`
- **File:** `apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts:233-236, 331, 338, 348`. **Commit:** `cfc351a2` (18-09).
- **Evidence:**
  - `uploadFormat` reads `upload.bytes[0] === 0x50 && upload.bytes[1] === 0x4b ? "xlsx" : "csv"`, but `readImportFile` requires `ZIP_SIGNATURE = [0x50, 0x4b, 0x03, 0x04]` (`import-file.ts:186`).
  - A CSV whose first header begins `PK` (an unknown column, which the import ignores with a warning) previews as CSV. At the commit it is recorded and logged as `format: "xlsx"` in the `import.committed` line.
  - The error report re-reads the file, so it is unaffected.
  - 18-09 decision 9 ("the matching digest proves the same bytes the reader accepted") holds for the bytes, not for the format decision.
- **Fix:** keep `file.format` in the preview record and read it back at the commit, or test the same 4 bytes.

### BI-09 (Info): a commit on a missing assessment answers 409 `IMPORT_REVIEW_EXPIRED`, not the spec's 404 (no oracle)
- **File:** `apps/backend/src/api/csrm-assessment/services/risk-import-workflow.ts:311-313`. **Commit:** `cfc351a2` (18-09).
- **Evidence:**
  - The commit checks the confirmation, reads the upload and looks up the record before anything reads the assessment. For an unknown assessment no record can exist, so the answer is 409 `IMPORT_REVIEW_EXPIRED`, while the spec's commit 404 reads "The assessment is not one the analyst may read".
  - Every human analyst reads every assessment (`assertAnalystAssessmentScope` checks only the actor kind), and every other caller is refused 403 by the grant first, so this is not an existence oracle.
- **Fix:** none needed for security. Either note in the spec that a commit for an unknown assessment reads as an expired review, or add `loadImportContext`'s 404 before `readImportUpload`.

### BI-10 (Info): the 200-character bounds count UTF-16 code units, while the contract's `maxLength` counts characters
- **File:** `apps/backend/src/csrm/risk-table/risk-table-export.ts:124-129`; `apps/backend/src/csrm/risk-table/risk-table-view.ts:224`. **Commit:** `a625923d` (18-09's E-9 fix), `df4fd1d6` (18-02).
- **Evidence:** `value.length <= ONE_OF_VALUE_MAX_LENGTH`, `body.search.length > RISK_TABLE_CONTAINS_MAX_LENGTH` and the `contains` parser all use `String.length`. JSON Schema's `maxLength` (`RiskTableExportRequest`) counts code points, so a 150-emoji value is valid by the contract and refused 400. The web presumably applies the same `.length`, so the web and Strapi agree with each other.
- **Fix:** use `[...value].length` in both copies, kept equal through the parity fixture, or record UTF-16 units as the contract's unit.

### BI-11 (Info): the 5 MiB import cap is enforced after `strapi::body` has written up to 50 MiB per file to disk, before any auth (Phase 19's configuration, unchanged; three more multipart routes)
- **File:** `apps/backend/src/api/csrm-assessment/routes/risk-table.ts:27-50` (preview, commit and error report take multipart). Related: `apps/backend/config/middlewares.ts:27-36` (no lane file, unchanged by Phase 18) and `administration-workflow.ts:180-185`.
- **Evidence:**
  - `strapi::body` is global, with `formidable.maxFileSize: 52_428_800` and `maxTotalFileSize: 262_144_000`. The route's Keycloak auth and policies run after it.
  - `readImportUpload` measures the file on disk (`stat`) and refuses anything over 5 MiB unread (BE3-06), and `csrm-multipart-cleanup` deletes the temporary files after every request.
  - So the cap is right for what the handler reads, but an anonymous caller can still make Strapi stream up to 250 MiB to disk per request. This is the platform's existing exposure, not new with Phase 18.
  - There is no 8 MiB upload cap in this lane: the import's upload cap is the contract's 5 MiB. 8 MiB is BI-06's retained-record bound, and `OOXML_PACKAGE_INSPECTION_MAX` belongs to file inspection.
- **Fix:** none in Phase 18. Phase 19's owner (or a platform task) could add a path-scoped body bound for the import routes, in the LMS middlewares' pattern. That would be another workstream's configuration file.

## Review notes and rulings

- **18-12 decision 28 (E-9's `oneOf` fix and the empty value): holds.**
  - `parseRiskTableExportBody` refuses any `oneOf` value whose length is outside 1 to 200, with the same `ExportQueryError` 400, after the canonical check (`risk-table-export.ts:124-126`).
  - `parseExportRequest` logs it once as `export.refused` (`risk-table-export-workflow.ts:69-84`).
  - The test `risk-table-export.unit.test.ts:183-188` proves 201 characters, a mixed list and `""`, with 200 accepted.
  - The bound's unit is BI-10.
- **18-12 decision 32's note (export `notOnScale` against the grid's off-scale-only rule): disputed. The grid is right; the export is wrong** (BI-05).
  - D-21 and the scale record define "not on the scale" as a stored value that is not a label. An override without a reason is the readiness condition "Ratings follow the scale", reported by `firstScaleCell` and refused by the save.
  - The fix is the export's one line, not the grid's.
- **18-09 decisions 2 and 3 ("exact" display-name, record-name and control-number matching), confirmed by E-9: disputed** (BI-01). The code uses Strapi's `$eqi`, which is a LIKE. The owner and approver rules re-applied at the commit hold (`risk-changes.ts:163-174, 262`). Their consequence, a reviewed row refused 400 at the commit with its cell, is by design (decision 2's last sentence), and so is the record being used up.
- **18-09 decision 9 (format from the signature): holds for the bytes; the format is BI-08.**
- **G-6 decision 3 (`IMPORT_PREVIEW_CHANGED` is 409): holds.**
  - `riskImportPreviewForCommit` checks the scope first, so another actor's, assessment's or table's token is `IMPORT_REVIEW_EXPIRED`, never "changed" (no cross-actor oracle).
  - It then compares the digest and throws 409 without deleting the record (`risk-import.ts:690-692`).
  - The integration suite proves both.
- **The commit's confirmation and record are checked before the lock: holds.** `confirmed === "true"` and the token pattern (`risk-import-workflow.ts:311`), the upload (`:312`) and the record and digest (`:313`) all run before `saveRiskChanges`. `saveRiskChanges` parses the body, then takes `withActRequestLock` and `withMutableAssessmentMutation` (`risk-changes.ts:368-373`). Drift is decided inside, on the rows read on the transaction, before any write or refusal (`:394`).
- **The size cap and the body parser:**
  - The import cap is 5 MiB, per the contract and spec. It is enforced after the global parser, by `stat` before read (BI-11).
  - The export's JSON body falls under koa-body's default 1,048,576-byte `jsonLimit`, the backstop the contract records for `risk_changes`, and then the definition's 16,384-byte bound (`risk-table-view.ts:265-266`).
  - The LMS parsers are path-scoped to `/api/v1/lms/enrolments`, the authoring paths and `POST /upload`, so none of them reaches a CSRM route.
- **XLSX hazards: hold.**
  - The named-sheet read (`readNamedSheet`, `xlsx-reader.ts:218-234`; `importSheetPart`, `import-file.ts:443-467`) keeps Phase 19's bounds: 512 entries, a 50 MiB declared total, each part inflated to exactly its declared size and CRC, no DTD or ENTITY.
  - The caps of 1,024 columns and 5,000 rows apply to the sheet actually read (`import-file.ts:660-663`).
  - Every other sheet the library would read is replaced by an empty worksheet (`otherSheets: "blank"`), so the library reads only the bounded sheet.
  - Shared strings stay under the 50 MiB declared bound.
  - A name that resolves differently in the library is refused `IMPORT_FILE_TYPE` (`import-file.ts:669`), never read unbounded.
- **CSV injection: holds** on every exported and reported cell.
  - The template's header and cells go through `writeCsv` and `writeWorkbook`.
  - The error report's header (raw, then re-marked once), its cells (`reportCell` strips the mark so the writer adds it back once) and its `Issues` column go through the same writers.
  - The export's Risks and Mitigation controls cells and its About text (the view's name and the filters in words) go through `run-export.ts`'s `textCell`, which the writers neutralise. Numbers and dates are typed cells.
  - `fitXlsxText` counts the mark (`risk-import.ts:871-877`).
- **Amendment 16 / E-3 (`RECORD_NOT_FOUND` messages): holds.** `value-convert.ts:204-218` writes `No {kind} is called “{value}”.` and the paste and import forms of "More than one …", with the noun taken from `recordKind` (`risk type`, `information system`, `information asset`), which matches the columns' labels. The unit test asserts `No risk type is called “Unknown type”.`.
- **Human-only import and export: holds.**
  - The four import literals are in `RISK_TABLE_OPERATIONS`, spread into `HUMAN_ANALYST_ONLY_OPERATIONS` (`csrm-authorization.ts:38-45, 278`).
  - The export is in `HUMAN_ONLY_EXPORT_OPERATIONS` and `SERVICE_IDENTITY_REFUSED_OPERATIONS` (`:135, :385`), with `underlyingRead` set to the analyst `findOne` (`routes/risk-table.ts:58`).
  - Both catalogue copies are byte-identical (`cmp`).
  - `risk-import.integration.test.ts:275-299` refuses the owner, the other requestor, the risk owner, both agents and no identity with 403 at all four operations, then proves the analyst's record was not used up.
- **Refusal parity on every import and export route: holds.**
  - The policy refuses every non-analyst before the handler. The handler's checks of the path, the table segment (404 "not available", from the path alone), the query (400) and the body (400) all run before any read of the assessment.
  - The analyst scope has no per-record restriction, so a 404 for a missing assessment reveals nothing an analyst can't read.
  - Preview, template and error report read the assessment (404) before the upload. The commit is BI-09.
- **Requestor isolation of exported rows: holds.**
  - The export is analyst-only. Its rows are `projectAnalystAssessmentDetail`'s risks for the path's assessment, through `getAssessment`'s own loaders, and `applyRiskTableView` only narrows and orders them.
  - Withdrawn risks appear only with `show: "withdrawn"`.
  - The Mitigation controls sheet lists only the exported rows' implementations (`risk-table-export.ts:339`).
  - Error reports read only the caller's own record, bound to the actor, the assessment and the table.
- **AI stays advisory: holds.**
  - The import cannot write the decision-only fields: Exempted, Exemption review date and Escalation details are `readOnlyLabels`, as is Decision. The bulk core refuses them again (`risk-changes.ts:209-213`).
  - No import or export path accepts, confirms or releases anything.
  - The `AI proposed` column only counts `aiProvenance.outstanding`.
- **Authorisation in Strapi: holds.** None of the 17 files reads `CSRM_AUTH_OIDC_ENABLED`, `CSRM_DEV_IDENTITY` or `process.env`, and every route names `idambox-keycloak`, `global::csrm-app-enabled` and `global::csrm-authorization` with its operation.
- **The shared backend and Phase 19's code, backward compatibility: holds.**
  - `administration-workflow.ts` only adds `export` to `ImportUpload` and `readImportUpload`, with no behaviour change for the four reference-list imports.
  - `security-event-log.ts` adds an optional `subject`, serialised only when present, so reference-list `import.committed` lines are byte-identical.
  - `import-file.ts`'s `sheetName` is optional, and `readFirstSheet` and the withholding path are unchanged when it is absent.
  - `export-vocabulary.ts` admits the risk column kinds, aliases and `recordKind` only for the two risk import kinds. `importColumns` refuses those two kinds, but no Phase 19 caller ever named them.
  - `response-rounds.ts` extracts the shared filter, and `loadResponseDecisionFacts`'s result is unchanged.
  - `eligible-person.ts` adds a new document-service read of iam's `idambox_users` (no write). BI-01's fix makes it a literal raw SELECT, which must stay in the form iam's write guard reads.
- **The Risks route's budget:**
  - BI-01, BI-03, BI-04, BI-05, BI-06, BI-08 and BI-10 are backend only.
  - BI-02's web part lives in `risk-import-model.ts` on the import route. The Risks route does not load it on its first load, which needs confirming with E-1's measure before the GREEN.
  - None of my fixes grows the Risks route.
- **E-10's listed items:** none is assigned to BI.

## Checked and sound

- **Route order.** `importTarget` runs `assertAnalystAssessmentScope` before the path, the actor and the table segment (`controllers/risk-table.ts:117-123`). The table segment is resolved with `hasOwnProperty` on a frozen map (`risk-import.ts:94-97`).
- **Template query.** `parseRiskImportTemplateQuery` takes exactly `{ format }` (`risk-import-workflow.ts:357-362`).
- **Preview order.** The preview reads the assessment (404), then the one guard with both round facts and the risks attached (`:159-169`), then the upload and the file. A released or paused assessment refuses the preview and the commit "like a save" (integration test at :302-322).
- **The preview record.** It holds the scope, the file digest and each target's `updatedAt` and implementation id. Five minutes, single use, 256 globally and 16 per scope (`risk-import.ts:570-674`), with 32 random bytes per token (`:625-630`).
- **The drift check.** It covers gone, withdrawn and saved-since risks and moved, gone or newly appearing implementations (`:733-757`). The commit's `NAMED_RISK_POPULATE` populates `controlImplementations.control`, so `riskImportStateOf` sees the same shape at the preview and the commit (`risk-changes.ts:313-317`). A stale-cell conflict maps to `RISK_IMPORT_DRIFTED` with the record's numbers (`risk-import-workflow.ts:295-299, 326`).
- **Bulk core bounds.** At most 1,000 updates plus creates and 1,000 control entries, 50 per row. The risks table cannot exceed them, since updates are at most the active risks and creates at most 1,000 minus all risks. The controls table is refused at the preview (`risk-import.ts:489-497`). Create keys `row-{n}` stay within 64 characters, and every import field is in `RISK_WRITABLE_FIELDS`.
- **Duplicate keys.** A risk number or a risk-and-control pair appearing twice rejects every row naming it. The duplicate key (raw trimmed text through `numberKey`) and the match key (the converted text) agree, because a risk number never carries the mark (`risk-import.ts:365-381, 443-455`).
- **The `import.committed` line.** It names the resolved IdamBox User, resolved before the commit, plus the assessment subject, the collection, the file name, the SHA-256, the format and the counts. It never carries a cell value (`risk-import-workflow.ts:342-352`). Previews, templates and error reports write no event.
- **The error report.** It takes only `previewDigest`, `resultToken` and `timeZone`, exactly one token. It checks the scope and the digest, rebuilds the rows from the upload and Strapi's record, replaces an earlier `Issues` column and never takes client issues (`risk-import.ts:914-975`, `risk-import-workflow.ts:372-394`).
- **The export body.** It is parsed closed: unknown keys, a duplicate or unoffered column, sort or filter key, and a non-canonical definition are all refused, as are a `show` other than active or withdrawn, a `search` over 200 characters and a `viewName` over 100 (`risk-table-export.ts:111-141`). An unreadable assessment is 404 with no export line, after the body's 400 (`risk-table-export-workflow.ts:101-103`).
- **The one filter-and-sort module.** NFC and `toLowerCase` folding, code-unit order, empties last, numbers before text, and ties by risk number then id, with no locale (`risk-table-view.ts:85-160`). Its parser fails safe on stored views (`:263-273`).
- **The new `responsesAwaitingDecision` source.** `loadUndecidedResponseCountsByRisk` counts with `loadResponseDecisionFacts`'s own filter (submitted responses, undecided non-comment items, active risks), grouped by risk (`response-rounds.ts:262-292`).
- **The `controls` converter.** It splits on `;` and line breaks, reads the number before ` · `, and never guesses between two matches (`value-convert.ts:221-237`). Dates refuse Excel's serial 60 and impossible days (`:149-174`).

---

_Reviewed: 2026-11-22_
_Reviewer: Claude (gsd-code-reviewer), lane BI_
_Depth: deep_

## Strapi tests lane (TS)

Scope: the Strapi tests' coverage of every refusal and record-scope rule, the static guards, and E-10's four gate-fix guard-test edits.

### Phase 18 code review, lane TS: the Strapi tests

Scope: the 42 files under `apps/backend/tests/` in `lane-TS-files.txt`, at deep depth, against `git diff b33e46cb 6a5b9f1f`. I read these new suites in full: `risk-changes.integration`, `risk-import.integration`, `risk-table-export.integration` and `saved-views.integration`. I read these by test: `risk-scale-rules.integration`, `risk-table-schema.integration`, `risk-import.unit`, `risk-table-view.unit`, `risk-changes-body.unit` and the other unit suites. I read the whole Phase 18 diff of `fixtures/authorization-matrix.ts`, `authorization-matrix.integration`, `contract-catalogue.integration`, `conflict-reasons.unit`, `acceptance-rounds.integration`, `active-risk-readers.unit`, `assessment-workflow.unit`, `contest-points-static.unit`, `lms-transport-identity.unit` and the small edits to existing suites. I sampled `fixtures/risk-table-parity.json` (rows, the 20-odd view cases, their use by the backend's and the web's parity tests), and I checked `fixtures/phase18-contract-before.json` against `b33e46cb`'s specification (it matches).

For the brief's guard-test items I cross-read this code: `csrm/risk-table/risk-changes.ts`, `api/csrm-assessment/services/risk-import-workflow.ts`, `csrm/risk-table/risk-import.ts` (the preview record), `api/csrm-risk/services/risk-workflow.ts` (the single create and the analyst detail's bounded read), `csrm/ai/risk-proposals/risk-proposal-decisions.ts`, `api/csrm-saved-view/services/saved-views.ts`, `policies/csrm-authorization.ts`, `scripts/idambox-user-write-guard.ts`, and `served-operations.json` at the base and at the gate.

The commits are the four gate fixes (`a6066863`, `34bc0fd1`, `ba588b72`, and the guard side of `4163b5af`) and the test commits of 18-02 to 18-10.

Verdict: the suites prove most of Phase 18's refusals one at a time, deep-equal on persistence. I found no authorisation hole and no test that passes falsely today, so there is no Critical finding. Four coverage gaps are real:
- No test can fail if a lock-protected check moves outside the lock. There is no concurrency test at all, and the saved-view owner lock's PostgreSQL branch runs in no test.
- The nine new human-only literals have no test of their automation sentence when an agent holds the grant by mistake.
- The record's "a static test proves it" write discipline has no static test.
- Refusal parity is mostly proven by status only.

Tracing decision 13 found a real defect: the single-risk create and the AI accept count nothing. The 1,000-risk bound that the two new exemptions cite therefore holds only for the bulk save and the import. A 1,001st risk makes the assessment's analyst detail, its export and every import refuse it for good. Withdrawn risks keep counting, and nothing is deleted.

All four gate-fix edits stand. Each exempt reader's reason and site count match the code. The one "locked in its own suite" claim is backed by a test that exists and proves it, though it is pinned by title only.

## Findings index

| ID | Severity | File:line | Title |
| --- | --- | --- | --- |
| TS-01 | Warning | `apps/backend/tests/risk-changes.integration.test.ts:271-288`, `apps/backend/tests/active-risk-readers.unit.test.ts:63-70` | The 1,000-risk bound the exemptions cite holds only for the bulk save and the import. The single create and the AI accept count nothing, and no test sends a 1,001st risk. |
| TS-02 | Warning | `apps/backend/tests/fixtures/authorization-matrix.ts:171-181` (no test in `authorization-policy.unit.test.ts`) | No test covers a mis-granted agent on the risk table's and saved views' nine human-only literals. Their sentences and their enforcement beyond the grant are unproven. |
| TS-03 | Warning | `apps/backend/tests/risk-changes.integration.test.ts:313`, `risk-import.integration.test.ts:346`, `saved-views.integration.test.ts:233` | No test can fail if a lock-protected check moves outside the lock. There is no race test anywhere in Phase 18, and the saved-view owner lock's PostgreSQL branch is never executed. |
| TS-04 | Warning | (missing) beside `apps/backend/tests/risk-changes.integration.test.ts` | The record says the bulk core is the only Phase 18 writer and that no AI path calls it, and that "a static test proves it". No such test exists. |
| TS-05 | Warning | `apps/backend/tests/risk-changes.integration.test.ts:264-266`, `risk-table-export.integration.test.ts:170-171`, `saved-views.integration.test.ts:190-198` | Refusal parity is asserted by status, not body. There is no fabricated-id probe for the save, the import or the PATCH, and the export's "outside the analyst's read" case is only a fabricated string. |
| TS-06 | Warning | `apps/backend/tests/conflict-reasons.unit.test.ts` (the `1 to 5000` pin); no mounted test | `RISK_CHANGES_INVALID` cells and `RISK_CHANGES_CONFLICT` conflicts are published as at most 5,000 items, but nothing caps or tests them. The web's schema then refuses the refusal. |
| TS-07 | Info | `apps/backend/tests/acceptance-rounds.integration.test.ts:376-401` | The "locked in its own suite" pin checks only the test's title. A gutted body still passes, and the `mitigation_controls` segment is not covered. |
| TS-08 | Info | `apps/backend/tests/acceptance-rounds.integration.test.ts:366-367` | The `NOT_LOCKED_ROUTES` reasons say the error report writes nothing and the export writes no analyst content. No test checks persistence around either. |
| TS-09 | Info | `apps/backend/tests/risk-changes.integration.test.ts:137-153` | The forced-failure test does not prove the updates were written before the failure, and no failure is forced in the control step. |
| TS-10 | Info | `apps/backend/tests/active-risk-readers.unit.test.ts:63-70, 223-229` | The exemptions are per-file counts, so one reviewed site can be swapped for an unreviewed default list without the guard noticing. |
| TS-11 | Info | `apps/backend/tests/risk-import.unit.test.ts:371-393` | Error-report records are tested as bound to their actor only for the commit. Another analyst's token on `error_report` is untested (T-18-28). |
| TS-12 | Info | `apps/backend/tests/contract-catalogue.integration.test.ts:3835` | `PHASE18_GRANTS_BEYOND_THE_ANALYST` compares a constant with itself and cannot fail. |
| TS-13 | Info | E-10's binding process list (form 6) | The list names five repository-wide static guards, but at least seven more tests walk `apps/backend/src`. |

## Critical

None.

## Warnings

### TS-01 (Warning): the 1,000-risk bound the exemptions cite holds only for the bulk save and the import; the single create and the AI accept count nothing, and no test sends a 1,001st risk
- **File:** `apps/backend/tests/risk-changes.integration.test.ts:271-288` and `apps/backend/tests/risk-import.integration.test.ts:365-379` (the only cap tests); `apps/backend/tests/active-risk-readers.unit.test.ts:63-70` (the exemption reasons). Related: lane BS `apps/backend/src/api/csrm-risk/services/risk-workflow.ts:327-372, 537-566`; `apps/backend/src/csrm/ai/risk-proposals/risk-proposal-decisions.ts:164-190` (no lane: not changed by Phase 18); lane BB `csrm/risk-table/risk-changes.ts:402-405`; lane BI `risk-import-workflow.ts:140-146`.
- **Commit:** `34bc0fd1` and `ba588b72` (the exemption reasons, gate fixes of 18-07 and 18-09); 18-19 decision 13 ("The single-risk create's own count was not re-traced").
- **Evidence:**
  - Both new exemptions justify their unruled count by "the 1,000-risk bound counts every stored Risk … as the analyst detail's bounded read does". That holds for the two Phase 18 readers:
    - `risk-changes.ts:403`: `documents(strapi, RISK_UID).count({ filters: { assessment: … } })`, inside `mutate`;
    - `risk-import-workflow.ts:140-146`: `limit: MAX_ASSESSMENT_RISKS + 1` and `if (risks.length > MAX_ASSESSMENT_RISKS) throw … "ASSESSMENT_RISK_LIMIT"`.
  - I traced the single-risk create. `createAssessmentRisk` (`risk-workflow.ts:537-566`) runs `withMutableAssessmentMutation` (`assessment-workflow.ts:839-880`, which reads no risk count). It then calls `createRiskWithinMutation` (`:327-372`), which parses, rules, resolves and calls `createWithRiskNumber`. There is no count anywhere. The AI accept `addSuggestedRisk` (`risk-proposal-decisions.ts:164`) calls the same inner function, also with no count.
  - Past 1,000 risks, the reads refuse:
    - `loadAnalystAssessmentRiskDetails` (`risk-workflow.ts:148-173`) throws `400 "CSRM assessment Risk limit is exceeded."`. It serves the analyst detail (`controllers/csrm-assessment.ts:522`) and the export (`risk-table-export-workflow.ts:105`).
    - `projectAnalystAssessmentDetail` refuses the same at `assessment-scope.ts:1229`.
    - The import's `loadImportContext` refuses every preview with 409 `ASSESSMENT_RISK_LIMIT`.
  - No test creates a risk through `POST …/risks` or an AI accept on a full assessment. The two cap tests fill the assessment with active risks only, so neither proves that withdrawn risks count.
- **Impact:** a human analyst, or an AI suggestion an analyst accepts, can take an assessment past 1,000 risks through the single create.
  - From then on the analyst detail (and so the Risks route), the risk table export and every import refuse that assessment.
  - Withdrawing risks does not help, because a withdrawn risk keeps its row and its number (D-06), and nothing deletes a risk (D-16). The assessment stays unreadable to every analyst until a database edit.
  - The gap predates Phase 18. Phase 18 makes the 1,000 cap a stated invariant ("an assessment holds at most 1,000 risks", D-04), and the gate-fix exemptions rest on it.
- **Fix:**
  - Refuse a create past `MAX_ASSESSMENT_RISKS` inside the lock with 409 `ASSESSMENT_RISK_LIMIT`. Do it either in `createAssessmentRisk`'s `mutate` and in `addSuggestedRisk`, or once in `createRiskWithinMutation`, counting every stored risk as `risk-changes.ts:403` does.
  - This is a contract change: the single create's and the AI proposal decision's 409 gain a reason. It needs a dated amendment to `phase-18-bulk-risk-changes-and-import.md` "Bounds" and the specification's `oneOf`, and it stops at the pilot's approval.
  - The web needs the X1 line already approved for the bulk save. It does not touch the Risks route's first load, because the refusal is read where the create is.
  - Until then, amend the exemption reasons to say that the bound is the bulk save's and the import's, not the assessment's.
- **Test that proves it:** in `risk-changes.integration.test.ts` (or a new `risk-limit.integration.test.ts`), fill an assessment to 1,000 risks with one of them withdrawn. Then:
  - `POST /api/v1/risk_assessments/{id}/risks` is refused with 409 `ASSESSMENT_RISK_LIMIT` and persistence is deep-equal;
  - an AI risk suggestion's accept is refused the same way;
  - the bulk save's one create is refused (this proves that the withdrawn risk counts).

### TS-02 (Warning): no mis-granted-agent test for the risk table's and saved views' nine human-only literals
- **File:** `apps/backend/tests/fixtures/authorization-matrix.ts:171-181` (the literals), `apps/backend/tests/authorization-matrix.integration.test.ts:364-378`. The test to add goes in `apps/backend/tests/authorization-policy.unit.test.ts` (unchanged in Phase 18). Related: `apps/backend/src/policies/csrm-authorization.ts:38-55, 453-455`.
- **Commit:** `d29405d0` and `15f15a3a` (18-07), `cfc351a2` (18-09), `56d02e63` (18-10).
- **Evidence:**
  - The policy refuses automation on these routes in two new sentences:
    - `if (RISK_TABLE_OPERATIONS.has(operation)) return "CSRM risk table changes require a human Security Analyst.";` (`:453`)
    - `if (SAVED_VIEW_OPERATIONS.has(operation)) return "CSRM saved views require a human Security Analyst.";` (`:455`)
  - Neither sentence appears in any test: `grep -rn 'risk table changes require\|saved views require' apps/backend/tests` finds nothing.
  - Every earlier human-only set has a "Strapi tells a mis-granted Security Analyst Agent that …" unit test (`authorization-policy.unit.test.ts:752-915`). Each test grants the operation to the agent and deep-equals `forbiddenMessages`.
  - In the mounted suites, the two agent identities hold none of the four Phase 18 Functions. `serviceAnalystAgent` holds `Security Analyst Agent` (`strapi-http-harness.ts:1112-1117`), and the catalogue grants the Functions to `role.security_analyst` only. So every agent 403 in `risk-changes:215`, `risk-import:276`, `risk-table-export:153` and `saved-views:341` comes from the missing grant, never from the human-only literal.
  - The matrix checks only that each literal is in the policy source (`policySource.includes`). It does not check that the literal is enforced or worded.
  - The export alone is covered, by the loop at `authorization-policy.unit.test.ts:1261`.
- **Impact:** if the agent role were granted `function.risk_table.changes_api`, `import_api` or `saved_views.manage_api` by a catalogue slip, nothing would prove that the human-only check still refuses it. A message-branch regression would also go unseen, for example the governance fallback served on these routes. AGENTS.md's "AI output … cannot automatically release an assessment" depends on the bulk save and the import staying human-only.
- **Fix:** two unit tests on 17.2's pattern (`:894-900`). One covers the five risk-table literals, the other the four saved-view literals. Each gives a mis-granted agent identity the operation, asserts `allowed: false` with the exact sentence and `decision: undefined`, and asserts that the same grant held by a Security Analyst passes. This needs no contract, copy or web change.
- **Test that proves it:** the two tests above. Each first fails if the `RISK_TABLE_OPERATIONS` or `SAVED_VIEW_OPERATIONS` line is removed from `HUMAN_ANALYST_ONLY_OPERATIONS` while the matrix's mirror is updated with it.

### TS-03 (Warning): no test can fail if a lock-protected check moves outside the lock, and the owner lock's PostgreSQL branch never runs
- **File:** `apps/backend/tests/risk-changes.integration.test.ts:313-336` (stale cell), `:271-288` (cap); `apps/backend/tests/risk-scale-rules.integration.test.ts:154-188` (PATCH bases); `apps/backend/tests/risk-import.integration.test.ts:346-363` (drift); `apps/backend/tests/saved-views.integration.test.ts:233-254` (name and limit). Related: lane BB `apps/backend/src/api/csrm-saved-view/services/saved-views.ts:98-125` (E-10's owner-lock ruling).
- **Commit:** `15f15a3a` (18-07), `59d15385` (18-09), `9280b907` and `33842450` (18-10), `4163b5af` (the gate fix).
- **Evidence:**
  - These mitigations each say the check happens under the lock:
    - T-18-13 "Bases compared inside the transaction under the assessment lock";
    - T-18-19 "Per-cell bases compared under the lock";
    - T-18-25 drift "decided under the lock";
    - T-18-20, the cap;
    - T-18-31, 50 views per owner, with the name check, under `withOwnerLock` "so the name and count checks and the write they guard are one step".
  - Every test of them is sequential. The second analyst saves, then Bob's stale save is refused; the view count is filled one at a time. A sequential test passes the same whether the comparison sits inside `mutate` or before `withMutableAssessmentMutation`. `grep -n 'Promise.all\|race\|interleav' risk-changes.integration risk-import.integration saved-views.integration risk-scale-rules.integration` finds only a history read.
  - What the SQLite harness can prove: one connection runs one transaction at a time. Two requests can still interleave a read taken outside a transaction between the two transactions. A race test on 17.2's `withParkedRead` pattern (`contest-points.integration.test.ts:1108-1128`, TS-05 of 17.2) can therefore prove:
    - that each check runs inside the serialised step: a check moved outside lets both acts pass;
    - that the in-process queues order the acts: `serializeAssessmentMutation`, and `ownerQueues` in `saved-views.ts:100-125`.
  - What it cannot prove:
    - any database lock: the assessment row lock, 18-10's `SELECT … FOR UPDATE` on `idambox_users`, or E-10's replacement advisory lock;
    - that the lock's SQL is even valid. `if (strapi.db.dialect.client === "postgres") await trx.raw(OWNER_ROW_LOCK_SQL, [ownerDocumentId]);` (`saved-views.ts:117`) is skipped on SQLite, so no Strapi test executes that statement.
  - The repository already runs PostgreSQL-gated suites (`lms-birthright-postgres.integration.test.ts`).
- **Impact:** a refactor that moves the bases comparison, the drift check, the cap count or the saved-view name and count check outside the lock would pass every test and ship last-write-wins, which T-18-13, T-18-19 and T-18-25 exist to prevent. E-10's advisory lock is to be "test-first", but no test today reaches the line it replaces.
- **Fix (tests only):**
  - Add race tests on the `withParkedRead` seam:
    - two bulk saves with the same base: one 200, one 409 `RISK_CHANGES_CONFLICT`, and the second must wait;
    - a bulk save racing a single PATCH with bases;
    - an import commit racing a save: `RISK_IMPORT_DRIFTED`;
    - two one-create saves at 999 risks: one 200, one 409 `ASSESSMENT_RISK_LIMIT`;
    - two saved-view creates at 49 views, and two at the same name.
  - Add a unit test of `withOwnerLock` with a stub `{ db: { dialect: { client: "postgres" }, transaction } }` that captures the raw SQL and its bindings, and that asserts nothing is issued on `sqlite`. Under E-10, write it first against the advisory lock's statement (`pg_advisory_xact_lock(hashtextextended('csrm.saved-view-owner:' || ?, 0))`).
  - Optionally add a PostgreSQL-gated mounted test like lms's.
  - No contract, copy or web change.
- **Test that proves it:** the race tests above, each RED against a copy of the service with its check hoisted out of the lock. The unit test is RED against today's `FOR UPDATE` statement once E-10's statement is pinned.

### TS-04 (Warning): the record's "a static test proves it" write discipline has no static test
- **File:** missing; it belongs beside `apps/backend/tests/risk-changes.integration.test.ts` (or as `risk-table-write-scan.unit.test.ts`). Related: `docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md` "Write Discipline", lane BB `csrm/risk-table/risk-changes.ts`, lane BI `risk-import-workflow.ts`.
- **Commit:** 18-07 (`d29405d0`, `f080ce99`) and 18-09 (`cfc351a2`).
- **Evidence:**
  - The approved record says: "The bulk core is the only writer for a save and an import commit, and it writes only through Phase 16's inner functions inside one `withMutableAssessmentMutation`. No Phase 18 module writes a risk, an implementation or a history row any other way, and a static test proves it." It also says "no AI path calls the bulk core".
  - No Phase 18 test reads `src/csrm/risk-table/risk-changes.ts`, `risk-import-workflow.ts` or `risk-table-export-workflow.ts` for writes. The only Phase 18 source read is `risk-changes-body.unit.test.ts:221-227`, which checks that the body and compare-and-set modules import nothing from Strapi.
  - The existing guards do not cover it:
    - `risk-no-delete.unit` covers only deletes;
    - `assessment-workflow.unit:1139-1167` counts `withMutableAssessmentMutation` callers;
    - `active-risk-readers.unit` counts reads.
  - None of them would catch a direct `documents(RISK_UID).update(…)` or a history write added to `risk-changes.ts`, or a `saveRiskChanges` call from `src/csrm/ai`.
  - Today the code complies. `saveRiskChanges`'s only callers are `controllers/risk-table.ts:134` and `risk-import-workflow.ts:316`, and the core writes only through `updateRiskWithinMutation`, `createRiskWithinMutation` and the two control-implementation inner functions (`risk-changes.ts:458-529`).
- **Impact:** a mitigation that the approved contract record states is proven is not proven. A later change could add a second write path, or an AI caller of the bulk core, and stay green. That would breach the AGENTS.md non-negotiable that AI output is reviewable assistance only.
- **Fix:** a static test on `contest-points-static.unit.test.ts:527`'s pattern:
  - no `.create(`, `.update(` or `.delete(` on the risk, control-implementation or risk-history UIDs in `src/csrm/risk-table/**` and the two import and export workflow files;
  - `saveRiskChanges` imported only by `controllers/risk-table.ts` and `services/risk-import-workflow.ts`;
  - no file under `src/csrm/ai` imports `risk-table/risk-changes`.
  - Add a synthetic snippet per pattern to prove that the scan flags it.
- **Test that proves it:** the scan, RED against a synthetic source that adds `strapi.documents("api::csrm-risk.csrm-risk").update(…)` to the core.

### TS-05 (Warning): refusal parity is asserted by status, not body; no fabricated-id probe on the save, the import or the PATCH
- **File:**
  - `apps/backend/tests/risk-changes.integration.test.ts:259-269` (`FOREIGN_RISK` at `:264` and `ABSENT_RISK` at `:265`, each `refused(…, 404, null, …)`, which checks status and persistence only);
  - `apps/backend/tests/risk-table-export.integration.test.ts:153-177` (`:170`: `exportView(h, "no-such-assessment", …)` with `assert.equal(missing.status, 404, …)`);
  - `apps/backend/tests/saved-views.integration.test.ts:190-198` (body compared for DELETE only);
  - `risk-import.integration.test.ts:276-301` and `risk-changes.integration.test.ts:215-234` (403 by status only).
- **Commit:** `15f15a3a` (18-07), `605bb702` (18-09), `9280b907` (18-10).
- **Evidence:**
  - The record says "A risk that is absent or of another assessment fails the whole batch with 404 `CSRM Risk was not found.`". The test proves both are 404, but not that their bodies are equal.
  - The export's title claims "an assessment outside the analyst's read is 404", but the probe is a non-documentId string and asserts only the status.
  - No Phase 18 suite sends a well-formed fabricated assessment id to `risk_changes`, the import's four operations or `PATCH /risks/{id}` with bases.
  - No suite compares a non-grant caller's 403 body on a real id with the same caller's 403 on a fabricated id.
  - For saved views, `PERSONAL_404_DIFFERS_FROM_UNKNOWN_404` covers DELETE, while PATCH by a non-owner is checked by status only.
  - The code is right today:
    - `risk-changes.ts:394-397` throws one `RiskChangesError(404, RISK_NOT_FOUND)` for both cases, and checks existence before withdrawal (`:398`), so a withdrawn foreign risk is 404, not `RISK_WITHDRAWN`;
    - `saved-views.ts:322-328` answers `notFound()` for both;
    - the Phase 18 routes refuse non-grant callers at the policy, before any read.
  - None of this is pinned, and the ordering a foreign withdrawn risk depends on is not tested either.
- **Impact:** a later change that words one of the 404s differently, or that reads the target before the policy decides, would add an existence oracle without a red test. That is cross-cutting check 1. Today there is none.
- **Fix:**
  - Deep-equal the `FOREIGN_RISK` and `ABSENT_RISK` bodies, add a foreign withdrawn risk, and expect it to give the same body.
  - Deep-equal PATCH-by-non-owner against the unknown-id 404.
  - In each Phase 18 suite, add for `OWNER` and `OTHER_REQUESTOR` that the 403 body on the fixture's assessment deep-equals the 403 body on a well-formed fabricated id.
  - Give the export's 404 probe a well-formed id and compare its body with the analyst detail's 404, or retitle the test.
  - No contract change.
- **Test that proves it:** the assertions above, added to the cited tests.

### TS-06 (Warning): the published 5,000-item bound on cells and conflicts is enforced nowhere and tested nowhere
- **File:** `apps/backend/tests/conflict-reasons.unit.test.ts` (`assert.deepEqual([list?.type, list?.minItems, list?.maxItems], ["array", 1, 5000], …)`); no mounted test sends more. Related: lane BB `apps/backend/src/csrm/risk-table/risk-changes.ts:407-454`; lanes WD and WG `apps/csrm/src/features/risk-table/risk-table-schema.ts:168-169`.
- **Commit:** 18-04 (the schemas); 18-07 `d29405d0` (the core).
- **Evidence:**
  - The specification publishes `RiskChangesInvalidErrorResponse.error.details.cells` and `RiskChangesConflictErrorResponse.error.details.conflicts` as 1 to 5,000 items, and the unit test pins those schemas.
  - The core pushes every invalid cell with no cap: `for (const entry of parsed.updates) cells.push(...await riskRowCells(…))` and then `throw new RiskChangesError(400, CELLS_INVALID, "RISK_CHANGES_INVALID", cells)`. `riskRowCells` adds one cell per invalid field. It does the same for `stale` conflicts (`:407-420`).
  - The body bounds allow 1,000 entries, each with any of the writable fields, inside 1 MiB. For example, 1,000 rows each with six ineligible people or unknown records give more than 6,000 cells, and 1,000 rows each with six stale bases give more than 6,000 conflicts.
  - The web parses these lists with `z.array(…).min(1).max(5_000)`.
  - `grep -rn '5000\|5_000' src/csrm/risk-table` finds nothing.
- **Impact:** a large save can produce a refusal its own contract does not allow. One example is an analyst who fills six people columns over 1,000 rows while another analyst imports the same columns. The web then cannot parse that refusal, so the analyst gets a generic failure instead of the per-cell list or the conflict resolver.
- **Fix:** decide it in the record and the core. Either cap the served list at 5,000, with the total in `details`, or refuse an act that would list more than 5,000 with 400 `RISK_CHANGES_TOO_LARGE`. Either way it is a contract change, because it changes the record's "Bounds" and the refusal's details, so it needs a dated amendment. The web side loads with the refusal parser, not on the Risks route's first load.
- **Test that proves it:** in `risk-changes.integration.test.ts`, 1,000 updates each naming six unknown records. The refusal's `details.cells.length` must be ≤ 5,000 (or the reason must be `RISK_CHANGES_TOO_LARGE`), with persistence deep-equal.

## Info

### TS-07 (Info): the "locked in its own suite" pin checks only a title, and covers the `risks` table only
- **File:** `apps/backend/tests/acceptance-rounds.integration.test.ts:376-401`; `apps/backend/tests/risk-import.integration.test.ts:303-324`. **Commit:** `ba588b72`.
- **Evidence:** `assert.ok(suite.includes(\`test(${JSON.stringify(proof.test)}, async\`), …)` fails if the test is removed, renamed or skipped. It passes if the test's body is emptied or stops sending a commit during an acceptance round. The proof sends `risks` only, so the `mitigation_controls` segment's lock, which runs the same handler, is unproven when mounted.
- **Fix:** read the cited body with the matrix's `citedTestBody` helper and require `commit(`, `preview(` and `"ACCEPTANCE_ROUND_OPEN"` in it. Add one `mitigation_controls` case to the cited test.

### TS-08 (Info): two `NOT_LOCKED_ROUTES` reasons claim no writes, and no test checks persistence
- **File:** `apps/backend/tests/acceptance-rounds.integration.test.ts:366-367`. **Commit:** `ba588b72`.
- **Evidence:** "an import's error report … which writes nothing" and the export "which writes no analyst content". `risk-import.integration.test.ts:191-223` and `:413-443` download error reports, and `risk-table-export.integration.test.ts:136-151` exports during an acceptance round. None of them snapshots persistence around the call. The code is read-only today.
- **Fix:** wrap one analyst error report and one analyst export (round open) in the suites' `persisted` or `importPersistence` snapshot.

### TS-09 (Info): the forced-failure test does not prove the writes it rolls back happened
- **File:** `apps/backend/tests/risk-changes.integration.test.ts:137-153`. **Commit:** `aacb861b` (18-07).
- **Evidence:** the comment says "The updates apply first; the create's number generator then fails", but nothing asserts that risk A held "Written, then rolled back" before the throw. If the core ever moved creates, or number generation, ahead of the updates, the test would still pass while proving nothing. No failure is forced in the control-entry step, which is the last write step (`risk-changes.ts:497-528`).
- **Fix:** inside `generateRiskNumber`, read risk A through the backend, which shares the transaction context, and assert the new statement before throwing. Add a second case whose control-implementation create fails, with persistence including the implementation count.

### TS-10 (Info): per-file exemption counts let one reviewed site be swapped for an unreviewed one
- **File:** `apps/backend/tests/active-risk-readers.unit.test.ts:223-229` (`if (exemption && exemption.sites === open.length) return [];`), `:63-70`. **Commit:** `34bc0fd1`, `ba588b72`.
- **Evidence:** `risk-changes.ts` is exempt for three unruled sites, and today they are the three the reason describes (`:332` projection, `:387` named read, `:403` count). A fourth default list in that file fails the guard. Replacing the `:332` by-id projection with an assessment-wide list without the rule keeps the count at 3 and passes. No exemption can admit a write, because the guard counts only `findMany`, `findFirst` and `count` and raw reads, and writes are other guards' concern (see TS-04).
- **Fix:** pin each exempt site by its enclosing function or a source fragment, for example `sites: ["projectedRisks", "saveRiskChanges:named", "saveRiskChanges:count"]`, not by a number.

### TS-11 (Info): the error report's record binding to the actor is untested
- **File:** `apps/backend/tests/risk-import.unit.test.ts:371-393`; `apps/backend/tests/risk-import.integration.test.ts:191-223`. **Commit:** `59d15385`.
- **Evidence:** the unit test proves `riskImportPreviewForCommit` refuses another actor, assessment or table. `riskImportPreviewForReport` and the result record are only shown answering their own actor (`assert.ok(riskImportPreviewForReport(token, ANALYST, …))`). No mounted test sends the second analyst's `error_report` with Bob's digest or result token (T-18-28: "Records bound to actor, assessment and table").
- **Fix:** add `assert.equal(riskImportPreviewForReport(token, "analyst-2", ASSESSMENT, "risks", T0 + 1), null)` and the same for the result record. Add a mounted second-analyst error report with Bob's token, refused, with persistence deep-equal.

### TS-12 (Info): one contract-catalogue assertion cannot fail
- **File:** `apps/backend/tests/contract-catalogue.integration.test.ts:3835`. **Commit:** 18-07 (`d29405d0`).
- **Evidence:** `assert.deepEqual(Object.keys(PHASE18_CONTRACT_DELTA.roleGrants), ["role.security_analyst"], …)` compares the test's own constant. The real proof that no other role holds the four Functions is the loop at `:3829-3831` over the stripped catalogue's roles, which is sound.
- **Fix:** assert on `catalogue.roles` directly: `role.security_analyst_agent` and `role.requestor` hold none of the four.

### TS-13 (Info): E-10's binding list of repository-wide static guards is incomplete
- **File:** E-10's process paragraph (`18-PLAN-CHECK.md`) and 18-19 finding 5.
- **Evidence:** the list names `active-risk-readers`, `acceptance-rounds`' classification, `assessment-workflow`'s pins, `contest-points-static` and `iam-write-discipline`. These tests also read `apps/backend/src` and can drift the same way: `risk-no-delete.unit`, `acceptance-round-close.unit`, `contest-rules.unit`, `decision-write-scan.unit`, `request-assignment.unit`, `analyst-insight-routes.unit` and `served-operations.integration` (`grep -l 'readdirSync' tests/*.test.ts`, with `"src"` read).
- **Fix:** define the list as every test that walks `apps/backend/src`, computed by that grep in the plan-check, not hand-named.

## Review notes and rulings

- **E-10, the four gate-fix guard-test edits (TS): they stand.**
  - **`a6066863`** (`assessment-workflow.unit.test.ts:1039-1052`). Holds. The parser now passes `inherentRating: "Very High"` and `residualRating: "low"` as sent, and `validateWritableRiskFields(input, {})` refuses each with `SCALE_VALUE_INVALID`. The cited mounted proof exists: `risk-scale-rules.integration.test.ts:85-98` refuses `residualRating: "Severe"` with `SCALE_VALUE_INVALID`, persistence deep-equal. No refusal was lost; it moved to the one rule (D-20).
  - **`34bc0fd1`.** Holds.
    - `LOCKED_ROUTES` gains `saveRiskChanges` (`acceptance-rounds.integration.test.ts:343-344`), proven in the round-1 loop (`:405-417`) with persistence deep-equal.
    - The `risk-changes.ts` exemption's reason matches the code, and its count of 3 is exact: `:332` (`projectedRisks`, by documentId), `:387` (the named risks, by documentId, then `assertRiskActive` at `:398`) and `:403` (the count of every stored risk). No rule name falls within 25 lines of any of them.
    - The wrapper's caller pin `"csrm/risk-table/risk-changes.ts": 1` is exact (`:373`, with `editDescriptor`).
    - The reason's cited analogue is accurate for the analyst detail. Its wider claim about the bound is TS-01.
  - **`ba588b72`.** Holds.
    - The `risk-import-workflow.ts` exemption's count of 1 is exact: `:140`'s `findMany`, with `isActiveRisk` at `:124`, outside the window. The reason matches, since each row's `withdrawn` comes from `isActiveRisk`, and the unit test `risk-import.unit.test.ts:147-166` proves a withdrawn risk's row is `RISK_NOT_ACTIVE`.
    - The contest pin `risk-table-export-workflow.ts: []` is exact: it imports `loadContestPointsForAssessment` and `contestFactPointsOf`, and its only Document Service call is the assessment's `findOne` (`:101`).
    - The `NOT_LOCKED_ROUTES` entries are true, with TS-08's caveat.
  - **`4163b5af`, the guard side.** Holds as a reading of iam's guard. `idambox-user-write-guard.ts:303-311` strips `\bfor\s+update\b` before its write-verb test, sees a statement that begins `select`, and so reports nothing for `OWNER_ROW_LOCK_SQL`. `FOR NO KEY UPDATE` would keep `update` and be reported, as decision 12 says.
    - The exemption cannot admit a write: any `insert`, `update`, `delete`, `replace`, `truncate` or `merge` left after the strip still reports.
    - E-10's advisory lock names no iam table, so the guard has nothing to read. Its test-first proof needs TS-03's unit test, because the branch never runs on SQLite.
  - **Whether any exemption can admit a write:** no. The active-risk guard counts reads only, and iam's guard still sees every write verb. The read-swap weakness is TS-10.
- **18-19 decision 11 (the import's preview and commit "locked in their own suite"): holds.**
  - The commit checks its confirmation, digest and preview record before the lock (`risk-import-workflow.ts:309-311`) and consumes the record there (`risk-import.ts:692`). A JSON placeholder would therefore read `IMPORT_REVIEW_EXPIRED`, and `NOT_LOCKED_ROUTES` would be false.
  - `risk-import.integration.test.ts:303-324` previews before the lock, applies a release, a response round or an acceptance round, and proves both the preview and the commit refused 409 with the reason, persistence deep-equal. The commit's refusal comes from the guard inside `saveRiskChanges`'s wrapper, so it is the same lock.
  - The static pin exists (`acceptance-rounds.integration.test.ts:397-402`) but checks only the title (TS-07).
- **18-19 decision 13: disputed in part.** The exemptions do cite the analyst detail's bounded read correctly, since `loadAnalystAssessmentRiskDetails` counts every stored risk with a `+1` probe. When I traced the single-risk create, there is no count at all, and neither is there on the AI accept. So "the 1,000-risk bound" is enforced only by the bulk save and the import, and an assessment can be pushed past it into a state no analyst read accepts (TS-01).
- **18-19 finding 5 (form 6's targeted lists missed the repository-wide guards): holds.** E-10's process ruling answers it, but its list of five is incomplete (TS-13).
- **Cross-cutting checks in this lane's reach:**
  1. *Parity.* Correct in code; pinned by status only (TS-05).
  2. *Requestor isolation.*
     - The participant risk keys are closed (`participant-read.integration.test.ts:250-258, 313`) and gain only the two reasons.
     - The participant detail's keys are closed (`:30, 139`), so `riskTableMode` and `riskScale` stay analyst-only.
     - A risk being prepared discloses no reason (`risk-scale-rules.integration.test.ts:282-318`).
     - `reviewEditKind` is analyst-only, both mounted (`assessment-history.integration.test.ts:250-262`) and in the unit test.
     - An unrelated Requestor is 403 at every new operation.
     - Former participants: Phase 18 adds no participant route, and `participant-read:211` (pre-existing) still covers losing the read.
  3. *AI advisory.* The agent identities are refused at all ten new human-only literals by status, but the human-only sentence is untested (TS-02). The static "no AI path calls the bulk core" proof is missing (TS-04).
  4. *Authorisation in Strapi.* No test branches on the auth mode. The matrix rows state all seven callers for the ten operations, and their "before the body is read" variants prove the grant comes first (`fixtures/authorization-matrix.ts`, the `risk_changes`, export, import and saved-view rows).
  5. *The shared backend.*
     - `lms-transport-identity.unit.test.ts:192` (lms's pin) moves 161 → 171, in commits `d29405d0`, `cfc351a2`, `01de0f3c` and `56d02e63`. I diffed `served-operations.json` from `b33e46cb` to `6a5b9f1f`: exactly ten non-SCIM routes were added (1 save, 4 import, 1 export, 4 saved views), and the totals go 182/161 → 192/171. The pin is exact.
     - iam's `iam-write-discipline.unit` is unchanged; it reads the new raw SQL as a read.
  6. *E-10's lane items.* See above.
  7. *The Risks route's budget.* No fix here touches the Risks route's first load. TS-01's and TS-06's web sides read where the refusal is parsed, and TS-02 to TS-05 and TS-07 to TS-13 are tests only.

### Coverage table: Phase 18 refusals and record-scope rules → the proving test

| Rule | Proving test | Status |
| --- | --- | --- |
| `risk_changes`: the owner, an unrelated Requestor, a risk owner, the service agent, the role-less agent and no identity are 403; no token is 401 | `risk-changes.integration:215`; matrix row `POST …/risk_changes` | Proven (status) |
| `risk_changes`: the grant is decided before the body | matrix variant "a body that is not a change set" | Proven |
| `risk_changes`: the agent's human-only sentence | none | MISSING (TS-02) |
| `risk_changes`: 409 `ASSESSMENT_NOT_MUTABLE`, `RESPONSE_ROUND_OPEN`, `ACCEPTANCE_ROUND_OPEN`, `ACTOR_IS_RISK_OWNER`, `ACTOR_IS_EXECUTIVE_APPROVER` | `risk-changes.integration:236`; `acceptance-rounds.integration:405` (`LOCKED_ROUTES`) | Proven |
| `risk_changes`: a foreign or absent risk is 404 with the same body; a foreign withdrawn risk is 404 | `risk-changes.integration:259` | Status only; body and ordering MISSING (TS-05) |
| `risk_changes`: a withdrawn risk is 409 `RISK_WITHDRAWN` | `risk-changes.integration:259` | Proven |
| `risk_changes`: 1,001 entries, a duplicate, 51 controls on a row, 1,001 controls, a key out of bounds | `risk-changes.integration:271`; `risk-changes-body.unit:152, 167` | Proven |
| `risk_changes`: creates past 1,000 are 409 `ASSESSMENT_RISK_LIMIT` | `risk-changes.integration:271` | Proven (active risks only; withdrawn counting pinned statically by the exemption count) |
| `risk_changes`: 1 MiB is 413 before the handler | `risk-changes.integration:290` | Proven |
| `risk_changes`: a stale cell is 409 with every conflict, decided under the lock | `risk-changes.integration:313` | Sequential only; under-lock MISSING (TS-03) |
| `risk_changes`: every invalid cell is listed; the list stays within 5,000 | `risk-changes.integration:337` | Listing proven; bound MISSING (TS-06) |
| `risk_changes`: all or nothing on a forced failure | `risk-changes.integration:137` | Proven, weakly (TS-09) |
| `risk_changes`: a no-op writes nothing and withdraws no review | `risk-changes.integration:432` | Proven |
| `risk_changes`: the review withdrawal names `table-saved` and the first risk | `risk-changes.integration:155` | Proven |
| `risk_changes`: the second human analyst may save (non-exclusive) | `risk-changes.integration:174` | Proven |
| `risk_changes`: the only writer, and no AI caller | none | MISSING (TS-04) |
| PATCH bases: a stale base is 409 `RISK_CHANGES_CONFLICT` with who and when, nothing written | `risk-scale-rules.integration:154` | Proven (sequential; TS-03) |
| PATCH bases: an orphan or array base is 400; a create with bases is 400 | `risk-scale-rules.integration:190` | Proven |
| PATCH and create: off-scale labels, values required, override reason required | `risk-scale-rules.integration:85, 100, 135, 206` | Proven |
| Import, all four operations: every non-analyst is 403; no token is 401 | `risk-import.integration:276`; matrix import rows | Proven (status) |
| Import: the agent's human-only sentence | none | MISSING (TS-02) |
| Import: preview and commit refused while released or a round is open | `risk-import.integration:303` | Proven (`risks` only; TS-07) |
| Import: another analyst's preview is `IMPORT_REVIEW_EXPIRED`; a different file is `IMPORT_PREVIEW_CHANGED`; a preview is single use; an unconfirmed commit is refused | `risk-import.integration:326`; `risk-import.unit:371` | Proven |
| Import: drift (saved or withdrawn) is `RISK_IMPORT_DRIFTED` | `risk-import.integration:346`; `risk-import.unit:406` | Sequential only (TS-03) |
| Import: the cap at preview and commit | `risk-import.integration:365`; `risk-import.unit:240` | Proven |
| Import: an override without a reason is rejected, never written | `risk-import.integration:225` | Proven |
| Import: a bad `{table}` segment is 404 | `risk-import.unit:137` | Proven (unit) |
| Error report: bound to the actor (another analyst's token refused) | none | MISSING (TS-11) |
| Error report: writes nothing | none | MISSING (TS-08) |
| Export: every non-analyst is 403, nothing disclosed, no `export.completed`; no token is 401 | `risk-table-export.integration:153`; matrix row | Proven (status) |
| Export: service identity refused, and the human-only sentence | matrix mirrors; `authorization-policy.unit:1261` | Proven |
| Export: an assessment outside the analyst's read is 404 | `risk-table-export.integration:170` | Fabricated string only (TS-05) |
| Export: any stage, a round included; withdrawn only under `show: withdrawn`; the closed body; formula neutralised | `risk-table-export.integration:114, 136, 153`; `risk-table-export.unit:137, 150, 157, 183` | Proven |
| Saved views, all four operations: non-analysts 403, no token 401, nothing stored or disclosed | `saved-views.integration:341`; matrix saved-view rows | Proven |
| Saved views: the agent's human-only sentence | none | MISSING (TS-02) |
| Saved views: another analyst's personal view is 404 at PATCH and DELETE with the unknown-id body, and absent from lists | `saved-views.integration:102, 184` | DELETE body proven; PATCH by status (TS-05) |
| Saved views: a shared view changed by a non-owner is 403 `NOT_VIEW_OWNER`; Save as makes the caller's own copy | `saved-views.integration:184` | Proven |
| Saved views: name taken; at most 50 views; strict parse; fail-safe read; a view grants no data | `saved-views.integration:233, 256, 305, 374` | Proven (sequential; concurrency MISSING, TS-03) |
| Saved views: the owner lock on PostgreSQL | none | MISSING (TS-03) |
| Participant read: both reasons, masked while being prepared; no `riskScale`, `riskTableMode` or controls summary | `risk-scale-rules.integration:282`; `participant-read.integration:30, 250, 313` | Proven |
| Former participant and another Requestor | `participant-read.integration:157, 211` (pre-existing; Phase 18 adds no participant route) | Proven |
| History: `reviewEditKind` is analyst-only | `assessment-history.integration:250-262`; `assessment-history.unit` (Phase 18 test) | Proven |
| A single create or AI accept past 1,000 risks | none | MISSING (TS-01) |
| Human-only count 65; refusal-set mirrors; served-row count | `authorization-matrix.integration:364, 384` | Proven |
| Contract delta (paths, schemas, Functions, grants, note 18) and its before-image | `contract-catalogue.integration` (Phase 18 delta test); `phase18-contract-before.json` (matches base) | Proven |
| lms non-SCIM served count 171 | `lms-transport-identity.unit:192` | Proven (exact against the inventory diff) |

## Checked and sound

- `fixtures/phase18-contract-before.json`: one entry, `/components/schemas/AssessmentRiskListItem`, whose `before` equals `b33e46cb`'s schema exactly. The catalogue images are empty, as the 18-04 to 18-10 comment says.
- `contract-catalogue.integration`: the 18 strip runs innermost, and every 17, 17.1 and 17.2 design-note length now reads through `withoutPhase18Catalogue`. The loop at `:3829-3831` proves no role but the analyst holds a Phase 18 Function.
- `authorization-matrix`:
  - the ten literals are in `HUMAN_ANALYST_ONLY_OPERATIONS`, and the export is in `SERVICE_IDENTITY_REFUSED_OPERATIONS`;
  - each cited proof title is read by `readCitedTest`;
  - the saved-view rows probe Bob's real shared view, so a wrongly admitted caller would reach it and `savedViewPersistence` would see the change.
- `served-operations.json`: exactly the ten Phase 18 routes were added between base and gate.
- `acceptance-rounds.integration` static test: `servedContentMutations()`' regex catches `api::csrm-assessment.risk-table.*` and leaves `csrm-saved-view` out, correctly, because views are not assessment content.
- `contest-points-static.unit`: the export workflow's pin of `[]` is exact.
- `iam`'s guard reads `SELECT id FROM idambox_users WHERE document_id = ? FOR UPDATE` as a read, and would read `FOR NO KEY UPDATE` as a write.
- The saved-view service (lane BB) orders its checks correctly: the ownership check (`viewToChange`) runs before the body (`changeOf`) and before the name check, so a non-owner's invalid or colliding PATCH on a personal view is 404, never 400 or 409.
- The import commit consumes its preview before the lock (`risk-import.ts:692`). That is the record's "single use", so a commit refused by a round or by drift needs a new preview, as the record says.
- `risk-table-view.unit` and the web's `risk-table-view.test.ts` read the same `fixtures/risk-table-parity.json`, with 12 or more rows, 12 or more views, a withdrawn row and an empty row. Each view's definition parses to itself.
- The updated fixtures in `assessment-review`, `contest-points`, `notification-events`, `risk-curation` and `assessment-workflow.integration` now derive their stored rating from their scale inputs (D-29). No refusal assertion was weakened to make them pass.
- `risk-history-changes.unit`: `table`, `import` and `analyst-agent` are admitted with the right companions. A batch source without a UUID, with a run or with an item is refused, and `unrecognised` is never written.
- `conflict-reasons.unit`: the 12 Phase 18 reasons close the list with their statuses, and the reused codes appear once each.

---

_Reviewed: 2026-11-22_
_Reviewer: Claude (gsd-code-reviewer), lane TS_
_Depth: deep_

## Web data layer lane (WD)

Scope: `src/lib` (the API layer, schemas, refusal copy and family X's module), the server actions, the risk table domain, the change set, session persistence, Undo and Redo, the paste and import models, and the parity tests.

### Phase 18 code review, lane WD: the web data layer

Scope: the 84 lane files, `git diff b33e46cb 6a5b9f1f` (+19,543 −7,823, of which `generated/schema.d.ts` is +9,187 −7,600 and the approved copy is +906). Plans 18-03 to 18-19; the main commits are `d1288e17` (18-05), `14204f5f` and `3eee86ca` (18-15), `84c0d3ef` (18-11), `88cf9198` (18-13), `33c24476` (18-14), `f19cf8ac` (18-17), `3c20a59e` (18-19) and `7a11b2aa` (18-16).

I read these in full at HEAD: `risk-table-actions.ts`, `risk-table-service.ts`, `risk-table-schema.ts`, `risk-table-domain.ts`, `risk-table-view.ts`, `risk-table-columns.ts`, `risk-table-arrival.ts`, `risk-table-session.tsx`, `risk-table-clipboard.ts`, `paste-preview-model.ts`, `risk-value-convert.ts`, `risk-import-model.ts`, `risk-table-export-copy.ts`, `risk-table-refusal-copy.ts`, the saved views' actions, schema and service, `neutralise.ts` and `session-drafts.ts`. I read the Phase 18 diffs of the rest: `server-client.ts`, `conflict-reasons.ts`, the assessment schemas, service and actions, `risk-actions.ts`, the readiness summary, the review, history and curation domains and schemas, and the guards.

I cross-checked them against:
- the backend mirrors: `risk-table-view.ts`, `risk-table-export.ts` and `risk-table-export-workflow.ts`, `value-convert.ts`, `risk-scale.ts`, `neutralise.ts`, and `risk-changes.ts`'s cap and foreign-risk refusal;
- `specification.json`'s Phase 18 schemas;
- the export vocabulary JSON, which is byte-identical in both apps;
- the parity fixture's sections;
- the callers in lanes WG and WR: `risk-table.tsx`, `risk-table-save.tsx`, `paste-preview-dialog.tsx`, `risk-editor.tsx`, `risk-detail-sheet.tsx` and the Risks page;
- the T-18 threat rows;
- 18-UI-SPEC §3 and amendment 19, and CONTEXT D-15 and D-21;
- the decisions the brief assigns to WD.

Verdict: the typed API layer holds.
- No page calls fetch.
- Every Server Action validates its input with a closed schema before the one typed service call.
- Every refusal crosses only as a status, a closed reason and family X's copy.
- The transport's cell lists are parsed to the contract's exact bounds.
- The filter and sort module is Strapi's line for line, and so are the converters and the neutraliser.
- Session keys use the opaque draft owner key only.
- `loadRiskSheetAction` narrows other people's data to the risk.
- Nothing here authorises, branches on the auth mode or lets AI decide.

I found nothing Critical. The eight Warnings are user-reachable data-layer defects:
- the change set mishandles edits typed while a save is in flight (WD-05);
- the grid's people lookups leave out executive approvers, so the grid's search and the export disagree (WD-02);
- a single-risk save refuses any risk whose stored long text exceeds 10,000 characters (WD-01);
- the paste's record lookups read only a search's first page (WD-03);
- a paste by risk number calls a filtered-out risk "not in this assessment" (WD-04);
- Undo's toast does not say that created controls stay (WD-06);
- E-10's §9.2 singular is unbuilt, and the approved copy lacks amendment 19 (WD-07);
- no test holds the web's row projection to Strapi's (WD-08).

None of the fixes touches the Risks route's first load, and none needs a contract change. Two need copy approved first (WD-06, and WD-04's alternative).

## Findings index

| ID | Severity | File:line | Title |
| --- | --- | --- | --- |
| WD-01 | Warning | `apps/csrm/src/features/assessments/assessment-actions.ts:73-74`; `apps/csrm/src/features/risks/risk-actions.ts:50` | A single-risk save's bases cap text at 10,000 characters, against an unbounded contract and 65,535-character fields: a risk with a long stored text can't be saved from its sheet |
| WD-02 | Warning | `apps/csrm/src/features/risk-table/assessment-record.ts:33-47` | Executive approvers are missing from the grid's people lookups, so the grid's search and the export's disagree; the analyst read already serves the approver, which answers E-10's column gap with no contract change |
| WD-03 | Warning | `apps/csrm/src/features/risk-table/risk-table-actions.ts:159-169` | The paste matches records and controls only among a `containsi` search's first 25, sorted by name: an exact name past page 1 reads "No … is called", unlike the import (disputes 18-13 decision 3) |
| WD-04 | Warning | `apps/csrm/src/features/risk-table/risk-table-clipboard.ts:255-267` | A paste by risk number reads a risk hidden by the view's filter or search as `{n} isn’t a risk in this assessment.` |
| WD-05 | Warning | `apps/csrm/src/features/risk-table/risk-table-domain.ts:584-605` | Edits typed while a save is in flight: a new row's cells and controls become orphans that the next save sends as an update of `new-N` (404, "no longer available to you"), and a re-edited cell keeps its pre-save base and conflicts with the person's own save |
| WD-06 | Warning | `apps/csrm/src/features/risk-table/risk-table-domain.ts:611-628, 662-672` | Undo leaves the mitigation controls the batch created, and the toast says nothing of them, against D-15 ("the risks and mitigation controls the batch created stay, and the toast says so") |
| WD-07 | Warning | `apps/csrm/src/features/risk-table/risk-table-export-copy.ts:21-23` | E-10: §9.2's singular (amendment 19) is not built; one change reads `Your 1 unsaved change aren’t in the file.`, and the guard's approved copy does not hold amendment 19 yet |
| WD-08 | Warning | `apps/csrm/src/features/risk-table/risk-table-view.ts:367-421` | No parity test holds `riskTableRowFromRisk` to Strapi's `riskTableRowFromProjection`; they already diverge on `notOnScale` and on approver names |
| WD-09 | Info | `apps/csrm/src/features/risk-table/risk-table-actions.ts:225-237` | T-18-76: an assessment-wide run kept for its item on this risk still carries the whole run's `counts` and `adjustments`; the test fixture omits both, so the `not.toMatch(/risk-2/)` assertion can't see them |
| WD-10 | Info | `apps/csrm/src/features/risk-table/risk-table-view.ts:548` | The address parser admits `oneOf` values that are empty or over 200 characters, which the export's schema and the saved-view write refuse, so the refusal goes unexplained |
| WD-11 | Info | `apps/csrm/src/features/risk-table/risk-table-domain.ts:94-100, 635-656` | The bar counts a new row's controls as no change, but the save toast counts each one, so `{n} unsaved changes` and `Saved {n} changes` disagree |
| WD-12 | Info | `apps/csrm/src/features/risk-table/risk-table-domain.ts:622` | The save's Undo skips `executiveApprover` silently, with no comment and no test (unconfirmed reachability) |
| WD-13 | Info | `apps/csrm/src/features/risk-table/risk-table-actions.ts:129-130`; `apps/csrm/src/lib/api/risk-table-refusal-copy.ts:102` | A save whose answer is lost after Strapi committed reads "We couldn’t save your changes … Try again", and the retry then conflicts with the person's own save; the import commit handles this case, the save does not |
| WD-14 | Info | `apps/csrm/src/features/assessments/assessment-service.ts:109-112` | The new strict `riskUpdateResponseSchema` (required `overridesCleared`) is not in the contract parity registry |
| WD-15 | Info | `apps/csrm/src/features/assessment-history/history-domain.ts:77-83` | A `table-saved` or `import-committed` withdrawal with no risk number falls through to "changed the assessment details" |
| WD-16 | Info | `apps/csrm/src/lib/performance/interface-copy-guard.test.ts:908-913` | 18-19 finding 4 holds, but §2.5's shortcut words are checked by no guard, and `admittedBy` matches unanchored, so a substring of approved copy passes |
| WD-17 | Info | `apps/csrm/src/features/risk-curation/use-risk-withdrawal.ts:85-109` | `landOnRestoredCard` pulls focus back on any `focusin` for 4 s, which can fight a screen reader's own focus moves (unconfirmed) |

## Critical

None.

## Warnings

### WD-01 (Warning): A single-risk save's bases cap text at 10,000 characters, so a risk with long stored text can't be saved from its sheet
- **File:** `apps/csrm/src/features/assessments/assessment-actions.ts:73-74, 105`; `apps/csrm/src/features/risks/risk-actions.ts:50, 54`. Related: lane WR's `apps/csrm/src/features/assessments/risk-editor.tsx:497-503`, which builds the bases.
- **Commit:** `14204f5f` and `3eee86ca` (18-15).
- **Evidence:**
  - `const riskFieldBasesSchema = z.record(z.string().trim().min(1).max(64), z.union([z.string().max(10_000), z.number(), z.boolean(), z.null()]))`. The contract's `RiskMutationRequest.bases` is `additionalProperties: {"type": ["string","number","boolean","null"]}` with `maxProperties: 64`, so it sets no length bound.
  - The risk's text fields take 65,535 characters (`assessment-schema.ts:16`, `boundedString … max(65_535)`). The grid's save allows 65,535 too, and so does X1's `Use 65,535 characters or fewer.`.
  - `risk-editor.tsx:497-503` sends every changed field's base, which is the stored value trimmed. So a statement, cause or plan stored at 10,001 or more characters (by the grid, the paste or the old editor) makes the action's `safeParse` fail. `validationFailure` then answers `Check the assessment details and try again.`, and its only field error is `bases.riskStatement`, which no field shows.
  - The two copies also differ. `assessment-actions.ts` bounds the keys to 64 and doesn't check that each base names a sent field. `risk-actions.ts` checks that but has no 64-key bound.
- **Impact:** a Security Analyst can't save an edit, in the detail sheet or on the Risk Register's risk page, to any field of a risk whose stored long text exceeds 10,000 characters. The refusal names nothing.
- **Fix:** bound the base string to 65,535 characters, the fields' own bound. Move one shared `riskFieldBasesSchema` (64 keys, each key a sent field) into `assessment-schema.ts` and import it into both actions. No contract, copy or route load change: both actions are server modules.
- **Test that proves it:** in `assessment-actions` tests (`apps/csrm/src/features/assessments/assessment-service.test.ts` or a new `assessment-actions.test.ts`), `updateRiskAction` with `bases.riskStatement` of 12,000 characters reaches `updateRisk` with those bases. Add the same case to `apps/csrm/src/features/risks/risk-actions.test.ts`.

### WD-02 (Warning): Executive approvers are missing from the grid's people lookups, so the grid's search and the export's disagree
- **File:** `apps/csrm/src/features/risk-table/assessment-record.ts:33-47`. Also `apps/csrm/src/features/risk-table/risk-table-view.ts:312, 357-360, 398, 419`. Related: lane BI's `apps/backend/src/api/csrm-assessment/services/risk-table-export-workflow.ts:52-65`; lanes WR and BS for E-10's `Executive approver` column.
- **Commit:** `d1288e17` (18-05, the lookups); `33c24476` (18-14, the row projection).
- **Evidence:**
  - The web's people names come only from `assessment.ownerLabels` and `participants` (:40) and from the risk list's `riskOwner` and `treatmentOwner` (:43). In Strapi, `ownerLabels` is risk owners and treatment owners only (`risk-workflow.ts:184`, `["riskOwner", "treatmentOwner"]`). Participants are the Requestor and the risk owners.
  - `riskTableRowFromRisk` reads `executiveApprover` through `namedCell(lookups.people, …)` (:398). The id comes from the served object, but its name is looked up in the map above, so an approver who owns nothing reads `EMPTY`, and `row.people` (:419) never holds their name.
  - Strapi's export takes names from the populated relations, `executiveApprover` included (`namesOf`: `for (const field of ["riskOwner", "treatmentOwner", "executiveApprover"])`).
  - The two therefore disagree. A search for an approver's name matches in the export's rows but not in the grid's, and the export dialog's total (`{n} risks in the view`, the grid's count per 18-19 decision 4) understates what the file holds.
  - **E-10 (with WR and BS):** the analyst detail already serves each risk's approver as a person. In `assessment-server-schema.ts:372`, `analystRiskAcceptanceShape` holds `executiveApprover: reviewPersonSchema.nullable()`, which `analystRiskReadSchema` parses for `assessment.risks`, the rows the Risks page projects. 18-14 decision 11's premise, "the analyst read the grid uses does not serve it yet", is therefore wrong. The column needs no contract change.
  - What the web lacks:
    - a `FIELD_SPECS` entry in `risk-table-columns.ts:136`, whose `display` reads `row.executiveApprover?.displayName`, because `textOf` returns null for an object;
    - the header `Executive approver`, which `RISK_FIELD_LABELS` lacks, but which `risk-card-facts.ts` and the export vocabulary already use;
    - an editability decision for the cell, or read-only in the grid, which is WR's call.
- **Impact:** a Security Analyst who searches the grid for an executive approver sees fewer risks than the export writes. Both claim to be "the view".
- **Fix:** in `riskTableLookups`, take `assessment: Pick<AnalystAssessmentDetail, 'ownerLabels' | 'participants' | 'risks'>` and add `for (const risk of assessment.risks) if (risk.executiveApprover) people[risk.executiveApprover.documentId] = risk.executiveApprover.displayName;`. Alternatively, have `namedCell` fall back to a served object's own `displayName`. Both run on the server: `assessment-record.ts` is `server-only`, and the page projects the rows, so the Risks route's first load is unchanged. No contract or copy change.
- **Test that proves it:** add to `apps/csrm/src/features/risk-table/risk-table-view.test.ts` a risk whose `executiveApprover` is `{ documentId: 'user-eve', displayName: 'Eve Approver' }`, where Eve owns nothing. Project it with `riskTableLookups(...)`, then assert that `applyRiskTableView(..., { search: 'eve' })` returns it (RED today) and that `values.executiveApprover.text === 'Eve Approver'`.

### WD-03 (Warning): The paste matches records and controls only among a search's first 25 results
- **File:** `apps/csrm/src/features/risk-table/risk-table-actions.ts:159-169, 188-192`. Related: lane WG's `apps/csrm/src/features/risk-table/paste-preview-dialog.tsx`, whose people lookup goes through the hardened search, 20 results.
- **Commit:** `88cf9198` (18-13).
- **Evidence:**
  - `candidatesFor` calls `searchInformationSystems({ search: value })` and `searchInformationAssets`. Both use `searchInventory`, which sends `{ q, page: 1, pageSize: selectorPageSize }` with `selectorPageSize = 25` (`request-service.ts:111, 128`). Controls are read through `listAdministrationControls(... { q: value, page: 1, pageSize: 25 })`.
  - Strapi answers the systems search with `name: { $containsi: q }`, `sort: ["name:asc", ...]` (`csrm-information-system.ts:33`). `exactly(value, found)` then looks for the exact name only in those 25 rows.
  - A short or common name (`HR`, `Payroll`, `CTL-1`) whose exact record sorts after 25 others containing it reads `none`. The preview then says `No information system is called “HR”.` or `CTL-1 isn’t a control in the library.`, which is false. The import matches the whole table.
  - 18-13 decision 3 says the paste matches "as 18-09's import matches". That does not hold past the first page, so I **dispute** decision 3.
- **Impact:** an analyst pasting from a sheet that names an existing system, asset or control is told it doesn't exist, and has to choose it by hand, cell by cell.
- **Fix:** page until an exact match is found, or until `total` is reached, bounded by the action's existing 200 values and a page cap. Alternatively, ask Strapi for an exact-name filter if the search contract offers one (I found none). Server Action only, so the route's load is unchanged and no contract change is needed.
- **Test that proves it:** add to `apps/csrm/src/features/risk-table/risk-table-actions.test.ts` a case where `searchInformationSystems` answers 25 `…hr…` names on page 1 and `HR` on page 2. `resolvePasteValuesAction({ kind: 'system', values: ['HR'] })` must answer `match` (RED today).

### WD-04 (Warning): A paste by risk number calls a filtered-out risk "not a risk in this assessment"
- **File:** `apps/csrm/src/features/risk-table/risk-table-clipboard.ts:255-267`. Related: lane WG's `apps/csrm/src/features/risk-table/paste-preview-dialog.tsx:198`, which passes `current.rows` (the shown rows), and `paste-preview-model.ts:162-176`.
- **Commit:** `88cf9198` (18-13).
- **Evidence:**
  - `const byNumber = new Map(rows.map((row) => [row.riskNumber.trim().toLocaleLowerCase('en-AU'), row.id]));`. The rows are "A shown row, in display order" (:186). A number missing from them goes into `unknown`, and the preview reads it as X2's `${paste.value} isn’t a risk in this assessment.`
  - A risk that the view's filter, search or `changes=1` hides is in the assessment. The sentence is false for it.
- **Impact:** an analyst who pastes a sheet keyed by risk number into a filtered view is told that real risks don't exist.
- **Fix:** resolve risk numbers against every active served row (`current.props.rows` with `withdrawal === null`), so a hidden row still takes its pasted cells and shows in the preview as `{risk number} · {column}`. If the pilot prefers to skip hidden rows instead, that needs an approved sentence (copy change). This is a pure module that loads on demand, so the first load is unchanged.
- **Test that proves it:** add to `apps/csrm/src/features/risk-table/risk-table-clipboard.test.ts` a headed paste with a `Risk number` column that names a served active risk which is not shown. It must place that risk's cells, or (with the alternative) not read `isn’t a risk in this assessment`.

### WD-05 (Warning): Edits typed while a save is in flight become orphans or self-conflicts
- **File:** `apps/csrm/src/features/risk-table/risk-table-domain.ts:584-605` (`withoutSavedEdits`), with `:94-100` (`changedCellCount`) and `:513-541` (`changeSetToRequest`). Related: lane WG's `risk-table-save.tsx:173` (`ctx.setChangeSet((current) => withoutSavedEdits(current, sent))`) and `risk-table.tsx:908, 1085`. Cells stay editable while saving and only show `pending`.
- **Commit:** `84c0d3ef` (18-11).
- **Evidence:**
  - **New rows.** `withoutSavedEdits` drops each sent new row (`newRows: current.newRows.filter((row) => !sentKeys.has(row.key))`) but keeps `current.edits[key]` for any field not sent with the same value. It also keeps every control whose `rowId` is that key. The created risk's id is in `result.created`, but nothing re-keys these entries.
  - `changedCellCount` still counts the orphans, because `newKeys` no longer holds the key. The next `changeSetToRequest` sends them as `{ riskId: 'new-1', … }` (the skip at :519 tests `newKeys` only), or as a control with `riskId: 'new-1'`.
  - Strapi refuses a foreign risk with 404 for the whole batch (T-18-18). X1 then reads `{ASM-…} is no longer available to you.` with `Refresh page`. On refresh, `restoreChangeSet` drops the orphan as "no longer in this assessment", so the typed value is lost.
  - `nextRowKey` restarts at `new-1` once `newRows` is empty, so the next `Add row` reuses the orphan's key and inherits its stray edits.
  - **Same cell re-edited.** A cell edited again during the save keeps its first base (`applyCellEdits`: `const base = row[edit.field]?.base ?? edit.current`), which is the value from before the save. After the save, the stored value is the person's own saved value, so the next save is 409 `RISK_CHANGES_CONFLICT` "saved by" the person themself.
  - The domain test (`risk-table-domain.test.ts:311-315`) covers only a different field on an existing row.
- **Impact:** a fast typist who keeps editing a new row, or the same cell, while `Saving…` shows can have the next save refused for the whole batch with a false "no longer available" alert, or meet a conflict with themself. Recovering loses the in-flight typing.
- **Fix:** give `withoutSavedEdits` the result.
  1. Re-key the edits and controls of each `result.created` key to its `riskId`, as edits on an existing row whose base is the saved value.
  2. For any kept edit of a field the save sent, set `base` to the saved (sent and normalised) value.
  3. Drop `rebased` entries for saved fields.

  This is a pure domain change. `risk-table-domain.ts` is on the grid's first load, so the change is bytes on the Risks route (793 left). It is tens of bytes at most. If it doesn't fit, the function can move into `risk-table-save.tsx`, which already loads on the first change (18-18 decision 1); its only caller is there. No contract or copy change.
- **Test that proves it:** add to `apps/csrm/src/features/risk-table/risk-table-domain.test.ts`:
  - (a) `sent` holds new row `new-1` with `riskStatement`. `later` adds `edits['new-1'].riskCause` and a control on `new-1`. `withoutSavedEdits(later, sent, { created: [{ key: 'new-1', riskId: 'r-9', … }] })` yields no `new-1` key, and `changeSetToRequest` sends `riskId: 'r-9'`.
  - (b) A re-edit of a sent cell has `base` equal to the sent value.

### WD-06 (Warning): Undo leaves the mitigation controls the batch created, and the toast does not say so
- **File:** `apps/csrm/src/features/risk-table/risk-table-domain.ts:611-628` (`inverseOfSavedBatch`), `:662-672` (`saveToastText`).
- **Commit:** `84c0d3ef` (18-11).
- **Evidence:**
  - D-15 (18-CONTEXT :159) says: "The risks and mitigation controls the batch created stay, and the toast says so".
  - `inverseOfSavedBatch` returns `{ updates, creates: [], controls: [] }`, so planned controls added to existing risks (D-11, the control picker and the paste) stay after Undo. That is correct, since nothing removes an implementation.
  - `saveToastText.detail` names only `result.created` (risks). A batch that added three planned controls to existing risks shows `Saved 3 changes to 2 risks.` with `Undo`, and nothing says they stay. The Undo's own toast then counts zero updates for them.
  - 18-UI-SPEC §3.4's approved second line covers only risks (`{c} new {risk stays|risks stay} if you undo…`). So the copy D-15 asks for has never been approved.
- **Impact:** after Undo, an analyst believes the batch was reversed while new planned controls remain on the risks. Each one later counts in readiness and the export.
- **Fix:** have the pilot approve a control line, for example `{k} new {control stays|controls stay} if you undo. Remove {it|them} from the risk’s detail sheet if needed.`, as a UI-SPEC amendment (copy change, which stops at the pilot). Then add it to `saveToastText` from `result.controls.filter((c) => c.created)`. `saveToastText` sits in `risk-table-domain.ts` on the first load, but it is only called from `risk-table-save.tsx`, which loads on demand, so move it there with the line.
- **Test that proves it:** in `apps/csrm/src/features/risk-table/risk-table-domain.test.ts`, a result with `controls: [{ riskId: 'risk-1', created: true, … }]` gives a `detail` that names the control (RED today: `null`).

### WD-07 (Warning): E-10: §9.2's singular (amendment 19) is not built
- **File:** `apps/csrm/src/features/risk-table/risk-table-export-copy.ts:21-23` (the site). Also `apps/csrm/src/lib/performance/approved-copy/18-UI-SPEC.md` and its `README.md` row. Related: lane WR's `risk-table-export.tsx:51`, the one caller; lane TE's `apps/csrm/e2e/risk-table.spec.ts:1728`, which pins today's wrong text.
- **Commit:** `3c20a59e` (18-19).
- **Evidence:**
  - The code is `return \`Your ${countFormat.format(unsaved)} unsaved ${unsaved === 1 ? 'change' : 'changes'} aren’t in the file. Save them first to include them.\`;`. For one change it reads `Your 1 unsaved change aren’t in the file. Save them first to include them.`
  - Amendment 19 (18-UI-SPEC :903-905, added in `6d7000a9` after the gate) approves `Your unsaved change isn’t in the file. Save it first to include it.` for one change, and leaves the plural unchanged.
  - The approved copy is byte-identical to the phase record at the gate `6a5b9f1f` (I diffed it). Against HEAD's record it lacks amendment 19's block (:903-906) and its status line's "amendment 19 by execution ruling E-10". It **does not hold** amendment 19.
  - `risk-table-export-copy.ts` is on the strict list (`phase19CopyModules`, `interface-copy-guard.test.ts:787`). So the singular literal is refused (`copy outside the contract`) until the copy is refreshed in the same commit, as the README's rule asks.
  - No unit test of `riskTableUnsavedExportNote` exists. The only assertion is the e2e pin at `risk-table.spec.ts:1728`.
- **Impact:** every analyst with exactly one unsaved change sees an ungrammatical sentence in the Export dialog.
- **Fix (test-first, one commit):**
  1. Add the RED unit test below.
  2. Code it as `unsaved === 1 ? 'Your unsaved change isn’t in the file. Save it first to include it.' : \`Your ${countFormat.format(unsaved)} unsaved changes aren’t in the file. Save them first to include them.\``.
  3. Refresh `approved-copy/18-UI-SPEC.md` from the phase record, and its README row to `6d7000a9`, amendment 19, E-10.
  4. Change `risk-table.spec.ts:1728` to the singular.

  This changes copy (already approved) and a pinned e2e spec (TE). The Risks route's first load is unchanged: `risk-table-export.tsx` loads through `import('./risk-table-export')` (`risk-table.tsx:174`). No contract, `playwright.config.ts` or lms change.
- **Test that proves it:** a new `apps/csrm/src/features/risk-table/risk-table-export-copy.test.ts`: `expect(riskTableUnsavedExportNote(1)).toBe('Your unsaved change isn’t in the file. Save it first to include it.')`, and `riskTableUnsavedExportNote(2)` is unchanged. The interface copy guard goes RED for the singular until the copy refresh lands.

### WD-08 (Warning): No parity test holds the web's row projection to Strapi's
- **File:** `apps/csrm/src/features/risk-table/risk-table-view.ts:367-421` (`riskTableRowFromRisk`). Related: lane BI's `apps/backend/src/csrm/risk-table/risk-table-export.ts:210-238` (`riskTableRowFromProjection`, `notOnScale` at :231); `apps/backend/tests/fixtures/risk-table-parity.json`.
- **Commit:** `33c24476` (18-14).
- **Evidence:**
  - The module claims "the view the analyst sees is the view the export writes" (:4-7). But the fixture's `rows` are already projected (`{"id": "r01", … "values": {…}}`), and its sections are `rows`, `views`, `conversions` and `derivations`. The two projections are never run on one input.
  - They already diverge in two places.
    - **`notOnScale`.** The web marks only off-scale values: `values.notOnScale = offScale ? … : ABSENT` (:414-415). The export uses `ratingsFollowScale(risk).follows ? ABSENT : …`, which is also false for a rating that departs from its derivation without a reason.
    - **Approver names** (WD-02).
  - On 18-12 decision 32 (BI decides the fix): the web's rule is the right one. D-21 defines "not on the scale" as a stored value that matches no label after trimming and case-folding, with the marker `Not on the scale` (record, :48). A rating overridden without a reason is a readiness item ("Ratings follow the scale"), not that marker. The export's rule is the one to change.
- **Impact:** a saved view filtered by `Not on the scale` exports rows the grid does not show. The parity test is green while the two disagree.
- **Fix:** add a `projections` section to the shared fixture: analyst-detail-shaped risks with their names and markers, each with its expected `RiskTableRow`. Assert it in `risk-table-view.test.ts` and in Strapi's `risk-table-view` unit test, with an off-scale value, an unexplained override and an approver who owns nothing. Then change the export's `notOnScale` (BI) and `riskTableLookups` (WD-02). This touches tests and the fixture only on the web side. No route load change.
- **Test that proves it:** the new fixture cases. The "rating overridden without a reason is not `notOnScale:present`" case goes RED against Strapi's projection, and the approver-search case goes RED against the web's.

## Info

### WD-09 (Info): The narrowed sheet data still carries an assessment-wide run's totals
- **File:** `apps/csrm/src/features/risk-table/risk-table-actions.ts:225-237`; test `risk-table-actions.test.ts:228-279`. **Commit:** `14204f5f` (18-15).
- `runs: view.runs.filter((run) => run.riskId === riskId || itemRuns.has(run.runId))` keeps a `residual-reassessment` or `risk-suggestions` run for its item on this risk. `RiskAiRunFacts.counts` (`{ items, open }`) and `adjustments` still describe every risk of that run.
- The fixture's runs have no `counts` or `adjustments`, so `expect(JSON.stringify({ ...data, myResponse: null })).not.toMatch(/risk-2/)` can't catch them. The leak is aggregate counts to the same analyst, who reads the whole view on the Overview, so it is not a scope hole.
- **Fix:** recompute `counts` from the kept items (or drop them for assessment-wide runs), and put a populated `counts` in the fixture.

### WD-10 (Info): The address admits `oneOf` values the export and the saved-view write refuse
- **File:** `apps/csrm/src/features/risk-table/risk-table-view.ts:548` with `parseFilter` :225-228. **Commit:** `33c24476` (18-14).
- `filter=riskCategory:oneOf:` gives `['']`, and `parseFilter` accepts any string. `exportInputSchema`'s `exportFilterText` (`min(1).max(200)`) then fails, and S1's generic refusal shows. A saved-view write is refused `SAVED_VIEW_INVALID` (18-12 decision 28), which reads X4's "Try again" and can never succeed.
- **Fix:** drop empty values and values over 200 characters in `filterFromAddress` only. That part is web-only, so parity is unaffected.

### WD-11 (Info): The bar's count and the save toast's count disagree for a new row's controls
- **File:** `apps/csrm/src/features/risk-table/risk-table-domain.ts:94-100, 635-656`. **Commit:** `84c0d3ef` (18-11).
- `changedCellCount` excludes controls whose `rowId` is a new row (decision 22: a new row is one change). `savedCounts` adds one per `result.controls` entry, new rows' included. A new row with two controls reads `1 unsaved change`, then `Saved 3 changes to 1 risk.`
- **Fix:** count the new row's controls the same way in both.

### WD-12 (Info): The save's Undo skips the executive approver silently
- **File:** `apps/csrm/src/features/risk-table/risk-table-domain.ts:622`. **Commit:** `84c0d3ef` (18-11).
- `if (!CHANGE_FIELDS.has(field) || field === 'executiveApprover') continue;` has no comment and no test. The likely reason is that `savedRiskSchema` (`risk-table-schema.ts:100-108`) carries no `executiveApprover`, so no base can be built.
- If Strapi's `updated.fields` names the approver it cleared when the residual rating fell below High (`risk-changes.ts:230`), Undo restores the rating but not the approver. I did not confirm whether the served `updated` list includes it.
- **Fix:** document the exclusion and test it, or include the approver once the result serves it.

### WD-13 (Info): A save whose answer is lost reads as not saved
- **File:** `apps/csrm/src/features/risk-table/risk-table-actions.ts:129-130`; `apps/csrm/src/lib/api/risk-table-refusal-copy.ts:102`. **Commit:** `84c0d3ef` (18-11).
- A parser mismatch (`normalizeResponseParserError`, no status) or a network failure after Strapi committed becomes `We couldn’t save your changes. They’re kept. Try again.`. Retrying sends the old bases, so the person conflicts with their own save.
- `commitRiskImportAction` treats the same case as an unknown outcome (:387-389). The CAS keeps the data safe. Only the message misleads.
- **Fix:** read the record again before the retry, or reuse the import's unknown-outcome handling (copy for the pilot).

### WD-14 (Info): The risk update's new response parser is not in the parity registry
- **File:** `apps/csrm/src/features/assessments/assessment-service.ts:109-112, 641`. **Commit:** `bf0f151b` (18-06).
- `riskUpdateResponseSchema` is strict and requires `overridesCleared`, which matches `RiskUpdateResponse` today. It isn't in `contractResponseParsers`, so a contract drift would fail every risk save with no guard. Earlier phases also left `updateRisk`'s parser out.
- **Fix:** register `{ label: 'updateRisk', component: 'RiskUpdateResponse', parser: riskUpdateResponseSchema }`.

### WD-15 (Info): A bulk withdrawal without a risk number reads as a change to the assessment details
- **File:** `apps/csrm/src/features/assessment-history/history-domain.ts:77-83`. **Commit:** `f080ce99` (18-07).
- Both new branches require `what`. Without a number, `table-saved` and `import-committed` fall through to `changed the assessment details`, which is false (T-18-64's "names the act").
- **Fix:** give each act a numberless form, or confirm that Strapi always serves the number for these kinds.

### WD-16 (Info): 18-19 finding 4, and the strict guard's matching
- **File:** `apps/csrm/src/lib/performance/interface-copy-guard.test.ts:908-913`.
- Finding 4 holds: `keyboard-shortcuts-dialog.tsx` is guarded only for internal terms. So §2.5's cells, which are table text and not backticked, are checked against no approved string.
- Separately, `asPattern(sentence).test(entry)` is unanchored and `{}` becomes `[\s\S]*`. A literal that is any substring of an approved string passes. This is Phase 19's matcher, unchanged here.
- **Fix:** have the guard read §2.5's table cells as approved strings and add the dialog to the strict list. Anchor the pattern (`^…$`).

### WD-17 (Info): The restored card's focus hold can fight assistive technology (unconfirmed)
- **File:** `apps/csrm/src/features/risk-curation/use-risk-withdrawal.ts:85-109`. **Commit:** `7a11b2aa` (18-16).
- `keep` runs on every `focusin` and body mutation for 4 s, and only `keydown` or `pointerdown` stops it. A screen reader's browse-mode focus move dispatches `focusin` with no page `keydown`, so focus can be pulled back to the card.
- **Fix:** stop on any `focusin` whose target is outside the card and was not caused by a re-render (for example, compare against the card's previous element), or test it with NVDA and VoiceOver.

## Review notes and rulings

- **E-10 §9.2's singular (WD's item):** the site is `risk-table-export-copy.ts:21-23`, and the RED test is the new `risk-table-export-copy.test.ts`. The approved copy must be refreshed and the e2e at `risk-table.spec.ts:1728` changed in the same commit. The copy holds the gate's record exactly, **not** amendment 19 (WD-07).
- **E-10 executive approver column (for WR and BS):** the analyst read serves `executiveApprover` on every risk (`assessment-server-schema.ts:372`), so closing the gap is web-only, not a contract change (WD-02).
- **E-10 `?risks=withdrawn#risk-{id}` (WR):** `risksForwardHref` (`risk-table-arrival.ts:112-118`) runs on the server, so it can never see a fragment. The fix belongs to the Overview's client side (WR's), not to this module.
- **18-12:**
  - decision 18: holds (`risk-table-bulk.tsx:123` keys several risks by the assessment's draft id);
  - decision 21: holds (`undoLabels`);
  - decision 22: holds, but see WD-11;
  - decision 23: holds (`risk-table.tsx:1218` passes the column fields and `DUPLICATED_REASONS`, never the number, controls or provenance);
  - decision 25: holds. A kept set applies only when `changedCellCount(current) === 0` (`risk-table.tsx:592-595`). The persist effect's first run writes the empty set before the restored one re-persists, which is harmless;
  - decisions 29 to 31: hold (the headers match `export-vocabulary.json`, which is byte-identical to Strapi's);
  - decision 32: the web holds and the export is wrong (WD-08; BI);
  - decision 33: holds (`computedColumns` offers each column only with its facts);
  - decision 35: holds (`DECISION_LABELS` equal the vocabulary's `decisionState`).
- **18-13:**
  - decision 1: holds; amendment 19 now approves `PASTE_BYTES_REFUSAL`;
  - decision 2: holds;
  - decision 3: **disputed** (WD-03);
  - decisions 4 to 11: hold;
  - decision 12: the code is right, but the words are not. `riskCount = current.props.rows.length` counts withdrawn risks too, as Strapi's cap does (`risk-changes.ts:403`, a count over every risk of the assessment), not "the served active risks".
- **18-14:**
  - decision 3: holds (both read X4's retryable row);
  - decision 5: holds (`searchParamsFromView`);
  - decision 6: holds, and T-13-32 holds. The key is `csrm:risk-table-view:${draftOwnerKey(session)}` (`risks/page.tsx:206`), and the participant's is `csrm:participant-risk-table:{draftOwnerKey}`. The value is a view id or a definition and no person's id. It sits in localStorage, so sign-out doesn't clear it, but it holds nothing personal;
  - decision 10: holds;
  - decision 12: holds.
- **18-15:**
  - decision 1 (T-18-76): **holds.** The proposals, jobs, runs and response entries are narrowed to the risk, and a response with nothing on the risk is dropped. Only the viewer's own `MyResponse` (a caller-scoped read) is returned whole, and Strapi authorises every read. A mismatched `riskId` and `assessmentId` returns only what Strapi grants for each. The one residue is WD-09.
  - decision 6: holds (`risk-curation-domain.test.ts:526-530` proves the labels equal).
- **18-17:**
  - decision 11: holds (`readinessHref`; `recommendation` maps to the plan or the action);
  - decision 17: holds (`viewFromSearchParams.addressed` counts `cell` and `changes`);
  - decision 18: holds (`arrivalCell`);
  - decision 19: holds (`changedRowIds`);
  - decision 20: belongs to the grid (WG).
- **18-19:** finding 3: confirmed (WD-07). Finding 4: holds, with WD-16.
- **Cross-cutting checks:**
  - refusal parity: the web only renders what Strapi serves. 404 reads "no longer available", whatever the cause;
  - requestor isolation: no WD module widens a read, and the participant's links stay on the card (`participantRiskCardHref`);
  - AI advisory: no action confirms or decides for a human;
  - authorisation: nothing branches on the auth mode;
  - shared backend: none in these files;
  - budget: every fix above is server-side, on demand, or movable into `risk-table-save.tsx` (WD-05, WD-06).

## Checked and sound

- `server-client.ts:378-429`: `servedCellConflicts`, `servedCellErrors` and `servedDriftedRiskNumbers` match `RiskCellConflict`, `RiskChangesInvalidErrorResponse` and `RiskImportDriftedErrorResponse` exactly. That covers the closed keys, 1 to 5,000 entries, ids of 1 to 64 characters, exactly one of `riskId` and `newRowKey`, the closed reason list, display names cleaned of controls, and any bad entry dropping the whole list. They are read only beside their status and reason (:238-240).
- `risk-table-schema.ts`: the request's, result's, preview's, commit's and export's bounds equal `RiskChangesRequest`, `RiskChangesResult`, `RiskTableExportRequest` and the import schemas I checked. `RISK_CELL_REASONS` equals the contract's enum.
- `risk-table-service.ts`: each call names its generated literal path, and every path exists in `schema.d.ts` and `specification.json`. Files pass `validateFileResponse` or `checkExportResponse` before any byte reaches the browser. ZodErrors become a parser error and never a raw message.
- `schema.d.ts` was generated in the same commit as the spec's last Phase 18 change (`56d02e63`). `RiskTableMode`, `RiskUpdateResponse` and the PATCH `bases?` match the spec.
- `risk-table-actions.ts`: every action parses first. The commit needs `confirmed === 'true'`, a token of the published `sha256:` pattern, and the file check again. The error report needs exactly one of the two tokens. The context only fills copy. Revalidation runs only when `changed`. The import's lost outcome reads `unknownOutcome`.
- `saved-views-*`: the owner is never a body field. Ids, names and definitions are bounded, including the 16,384 bytes. A 404 reads X4's `not-found`. Views are read fail safe (`savedViewSummary` and `parseViewDefinition`).
- `risk-table-view.ts:84-158` equals the backend's `risk-table-view.ts:94-159` line for line, and the vocabularies' columns equal the web's field groups (all 45 keys). The 18 fixture views pass.
- `risk-value-convert.ts` equals `value-convert.ts` for dates, Excel serials, flags, enums, levels, people, records and controls. The intended exceptions are the 65,535 text bound (decision 8) and the served scale. `risk-scale-domain.ts`'s `readServedScale` equals `readScaleValue`, and ratings are scored 1 to 4 as Strapi scores them.
- `neutralise.ts` is Strapi's byte for byte (only the quote style differs). The clipboard neutralises every text cell in both flavours, escapes HTML, marks text `\@`, and reads pasted HTML only through an inert `DOMParser` and `textContent` (T-18-37, T-18-38, with tests at `risk-table-clipboard.test.ts:55-82`).
- `risk-table-session.tsx`: the key is `csrm-draft:risk-table-changes:{ownerKey}:{assessmentId}`, and the owner key is the opaque one (T-13-32). The kept value is parsed closed, and another assessment's or a malformed set is ignored. Rows that are gone are dropped and announced once. Sign-out's `clearAllSessionDrafts` clears the set.
- `risk-table-refusal-copy.ts`: X1 to X4 match §12. No served message reaches copy.
- `conflict-reasons.ts`: the 12 Phase 18 reasons are in 18-01's order.
- `release-readiness-summary.ts`: a requirement's link goes to the cell, the sheet (under Withdrawn for a withdrawn risk) or Risks. `AI_VALUES_FILTER` matches readiness's AI destination (`readiness.ts:196`).
- `risk-curation-schema.ts`: an off-list kind or source reads `unrecognised` (ruling 8). `historySourceLine` names `table`, `import`, `analyst-agent` and `unrecognised`.
- The performance and zod guards add the Phase 18 routes and boundaries, and none of the list edits widens an exemption.

---

_Reviewed: 2026-11-22_
_Reviewer: Claude (gsd-code-reviewer), lane WD_
_Depth: deep_

## Web grid lane (WG)

Scope: `data-grid.tsx`, `data-table.tsx` and the cells, the editors and the matrix picker, paste (18-13), the bulk bar and amendment 18's copy, conflicts and invalid cells (18-11), keyboard and APG, live regions, the shared Toaster and the `next/dynamic` boundaries.

### Phase 18 code review, lane WG: the web grid

Scope: the 26 lane files at HEAD `6d7000a9` (byte-identical to the gate `6a5b9f1f` under `apps`), against `b33e46cb`. 23 files are new; `data-table.tsx`, `horizontal-scroll-region.tsx`, `sonner.tsx` and `success-toast.ts` changed (and `data-table.test.tsx`, `horizontal-scroll-region.test.tsx`). I read every source file in full, `risk-table.tsx` (1,831 lines) included, plus the tests' case lists and the cases that bear on findings. Commits: `735a840a`, `77568834`, `ee7d2519` (18-03); `d3331973`, `be7ddd52` (18-05); `84c0d3ef`, `7839e01c`, `de88c2fd` (18-11); `74765e42`, `f3bb7c84`, `e295a4f6`, `4039c19f` (18-12); `88cf9198` (18-13); `33c24476`, `7d9cfab4`, `f5f89dc6` (18-14); `14204f5f`, `30babb79`, `3eee86ca` (18-15); `ea6e47a5`, `2f250391`, `bc936a78`, `8b510d3b` (18-16); `8e881b81`, `94ab42e4` (18-17); `3666a5b9`, `68296b5c`, `88e2b21e`, `d6de88d8`, `76006fbb` (18-18); `3c20a59e`, `dad48718` (18-19). For context I read, without reporting against them: `risk-table-domain.ts`, `risk-table-session.tsx`, `withdraw-risk-form.tsx`, `column-choice.tsx`, `risk-table-view.ts` (parts), Radix's `useEscapeKeydown`, `e2e/helpers/focus.ts` and `e2e/risk-table.spec.ts` :170-195, against 18-UI-SPEC §2 to §5, §12, §13, the Accessibility contract, orchestrator amendments 1 to 5 and pilot amendments 1 to 19, 18-PLAN-CHECK E-1, E-2 and E-10, and the decisions file.

Verdict: no Critical. Authority stays in Strapi: every mode the grid shows comes from the server's `riskTableMode`, nothing branches on the auth mode, no raw fetch appears, and AI values are confirmed only by a person's press (`Confirm AI values ({a})`, `Confirm AI value`), never by a paste, fill, duplicate or save. The APG core holds: one tab stop, roving focus, arrows, Home/End, Page keys, Enter/F2, Escape, Ctrl+Enter fill, Alt+ArrowDown, the cell menu and the `?` dialog. Tokens are semantic throughout, and nothing reads "1 risks". The defects are in state and accessibility edges a person can reach: after `Show conflicts` and `Take all theirs` the grid becomes the first-use empty state and only a reload recovers (WG-01); changes discarded or saved while `Show: Withdrawn` is chosen come back from session storage (WG-02); an edit made while a save is in flight can be lost to that save (WG-03); `Ctrl+S` does nothing while editing (WG-04); the grid's own scroller has no scroll padding for its sticky header, column or the bar, against the Accessibility contract's 2.4.11 row (WG-05); the bar's Save, Discard, Undo and Redo drop focus to the page (WG-06); the live region misses repeated sentences and the footer's `output`s announce a second time (WG-07); and most on-demand boundaries have no loading or error state, including the save path (WG-08). Every fix below names its cost to the Risks route's 793 bytes.

## Findings index

| ID | Severity | File:line | Title |
| --- | --- | --- | --- |
| WG-01 | Warning | `apps/csrm/src/features/risk-table/risk-table.tsx:1100-1103, 1578-1587, 931-941`; `risk-table-save.tsx:203-214` | `Show conflicts` then `Take all theirs` leaves the grid as `No risks yet` with an `Add row` whose rows never show, and nothing but a reload turns the filter off |
| WG-02 | Warning | `apps/csrm/src/features/risk-table/risk-table.tsx:438, 1776-1784` | The kept change set is persisted only while the *view* is editable, so a Discard, Save or Undo made under `Show: Withdrawn` is undone on return to `Active` |
| WG-03 | Warning | `apps/csrm/src/features/risk-table/risk-table.tsx:725-733, 907-928`; `risk-table-save.tsx:172-174` | Cells stay editable while a save is in flight: an edit of a sent cell is lost to the save, or kept on a stale base that conflicts with the person's own save |
| WG-04 | Warning | `apps/csrm/src/features/risk-table/cell-editors/basic-cell-editors.tsx:50-58`; `picker-cell-editors.tsx:28-36`; `matrix-picker.tsx:152-158` | `Ctrl+S` while editing neither commits nor saves (§2.5 "Commit, then save"); the browser's own Save Page opens |
| WG-05 | Warning | `apps/csrm/src/components/csrm/data-grid.tsx:344-349, 374, 429` | The grid's scroller has no scroll padding for its sticky header row, its sticky `Risk number` column or the sticky bar, so arrow keys can put the active cell under them (Accessibility contract 2.4.11) |
| WG-06 | Warning | `apps/csrm/src/features/risk-table/unsaved-changes-bar.tsx:95, 184-198`; `risk-table.tsx:931-941` | `Save changes`, `Discard changes`, `Undo` and `Redo` disable or unmount under focus, and nothing hands focus back: it falls to the page (WCAG 2.4.3) |
| WG-07 | Warning | `apps/csrm/src/features/risk-table/risk-table.tsx:569, 1633, 1664-1669, 1828`; `risk-table-save.tsx:110-111, 118-119, 200, 221` | Live regions: a repeated sentence is never announced again, and the footer's `output`s, the alert and the polite region announce the same event two or three times, with no debounce on selection |
| WG-08 | Warning | `apps/csrm/src/features/risk-table/risk-table.tsx:139, 162, 924, 1246-1270, 1382, 1463-1464`; `risk-table-clipboard-ui.tsx:76, 185-188` | On-demand boundaries: the detail sheet, paste preview and bulk popover have no loading state, and no boundary but Export has an error state. A failed save-module load leaves the save in flight for good |
| WG-09 | Warning | `apps/csrm/src/features/risk-table/risk-table.tsx:1197-1205`; `risk-table-bulk.tsx:168-198`; `unsaved-changes-bar.tsx:162-167` | `Confirm AI values ({a})` has no pending state and no in-flight guard: a second press sends the decisions again and ends in a danger toast after the success toast |
| WG-10 | Warning | `apps/csrm/src/components/csrm/data-grid.tsx:414-441`; `risk-table.tsx:479-485` | No `aria-readonly` on a read-only cell in an editable grid (Accessibility contract 1.3.1) |
| WG-11 | Info | `apps/csrm/src/features/risk-table/matrix-picker.tsx:268-269` | `Apply rating` and `Cancel rating` are plan-level copy that no approved UI-SPEC holds (the Copywriting Contract has `Apply` (matrix)) |
| WG-12 | Info | `apps/csrm/src/features/risk-table/risk-table.tsx:1538-1551` | Under `Show: Withdrawn` the chooser always reads modified and offers a `Reset to view` that does nothing |
| WG-13 | Info | `apps/csrm/src/features/risk-table/column-filter-popover.tsx:108-122, 176-181` | Unchecking `Is empty` leaves the earlier `Contains`, dates or checks on screen but not applied; a checklist past 50 values is cut silently |
| WG-14 | Info | `apps/csrm/src/features/risk-table/risk-table.tsx:972-981` | `Shift+Space` and `Ctrl+Space` move the active cell to the row's start or the column's first row |
| WG-15 | Info | `apps/csrm/src/features/risk-table/cell-editors/picker-cell-editors.tsx:31-36` | In the person, record and control pickers `Tab` cancels the edit; §2.5 says `Tab` commits and moves |
| WG-16 | Info | `apps/csrm/src/features/risk-table/risk-table.tsx:997-1006` | Enter on a read-only cell in an editable grid announces `These risks are read-only, so nothing changed.` and shows no reason in the cell line (§2.4) |
| WG-17 | Info | `apps/csrm/src/components/csrm/data-grid.tsx:344-349` | The grid has no end-edge fade (§2.1: "The end-edge fade (§4 DataTable scroll cues) applies") |
| WG-18 | Info | `apps/csrm/src/features/risk-table/risk-table.tsx:828, 1394, 1401` | Dead code: an identical ternary, `const at = null`, and side effects inside a state updater |
| WG-19 | Info | `apps/csrm/src/components/ui/success-toast.ts:44-69` | 18-17 finding 5's toast flake is unfixed: `successToast`'s timers and document listeners outlive a test's teardown |
| WG-20 | Info | `apps/csrm/src/features/risk-table/risk-table-bulk.tsx:53-60`; `risk-table.tsx:1160-1171, 1187` | The bulk reason popover can close with focus on the page: Escape (unconfirmed), and the refusal reopen, whose opener and selection are gone |
| WG-21 | Info | `apps/csrm/src/features/risk-table/risk-table-clipboard-ui.tsx:174-178` | `The clipboard holds no cells to paste.` is a danger toast that auto-dismisses, and it is also announced in the polite region |

## Critical

None.

## Warnings

### WG-01 (Warning): `Show conflicts` then `Take all theirs` leaves the grid as `No risks yet`, and only a reload recovers
- **File:** `apps/csrm/src/features/risk-table/risk-table.tsx:1100-1103, 1578-1587, 1731, 931-941`; `apps/csrm/src/features/risk-table/risk-table-save.tsx:203-214`. Related: WD's `risk-table-domain.ts` (`withoutMarks`, which returns `{}` once the last mark goes).
- **Commit:** `7839e01c` (18-11, the filter), `f5f89dc6` (18-14, the empty states), `3666a5b9` (18-18, the alert moved).
- **Evidence:**
  - `const filterMarks = rowFilter === 'conflicts' ? changeSet.conflicts : rowFilter === 'invalid' ? changeSet.errors : undefined;` then `const filteredRowIds = filterMarks ? new Set(Object.keys(filterMarks)) : …`. Once every conflict is settled, `conflicts` is `{}`. That is truthy, so `filteredRowIds` is an empty set and `shownRows` is `[]`.
  - `state={shownRows.length === 0 ? 'empty' : 'populated'}` then picks `emptyState`. With no filter or search, `narrowed` is false, so it renders the first-use `No risks yet` · `Add a row, paste from Excel or import a file.` with `Add row`, for an assessment that has risks.
  - The only toggle is in the alert. `SaveAlert` shows `ALL_CONFLICTS_RESOLVED` with no buttons once `conflicts` is 0 (`{conflicts > 0 ? (… Show conflicts …) : null}`), so `rowFilter` can no longer be turned off. A view change does not reset it, and nor does `discard()`.
  - `Add row` adds a row whose key is not in `filteredRowIds`, so it never shows, and its `focusTarget` never renders.
  - After `Take all theirs` the change set can be empty, so the bar offers no `Save changes` (the only other reset, `save()`'s `setRowFilter(null)`). Only a reload recovers.
  - The `invalid` filter does the same: each fixed cell's row leaves the grid as you fix it, and with the last fix the grid empties while the alert returns `null`. Here a remaining change still offers Save.
  - `discard()` also leaves `saveAlert` set. After Discard, the conflicts alert reads `All conflicts resolved. Save changes when ready.` with nothing to save.
- **Impact:** any analyst who resolves conflicts with the filter on. That is §3.5's intended flow: `Show conflicts`, then `Take all theirs`. They see an empty "first use" table with an action that does nothing visible.
- **Fix:** treat an empty mark set as no filter, and turn the filter and alert off where they can no longer act. To cost the Risks route nothing, do it in the on-demand save module: in `SaveAlert`, an effect that calls `onToggle(rowFilter)` when `rowFilter` is set and its count is 0. Then add `setSaveAlert(null); setRowFilter(null);` to `discard()`, about 40 bytes on the first load. If the module route is not taken, the guard `filterMarks && Object.keys(filterMarks).length > 0` costs about 35 bytes. No contract, content type, copy or pinned spec change.
- **Test that proves it:** `risk-table-saving.test.tsx`: after a conflict refusal, press `Show conflicts`, then `Take all theirs`. Expect every row header back, no `No risks yet`, and `Add row`'s row visible. A second case: Discard with the conflicts alert up shows no `All conflicts resolved`.

### WG-02 (Warning): changes discarded, saved or undone under `Show: Withdrawn` come back on return to `Active`
- **File:** `apps/csrm/src/features/risk-table/risk-table.tsx:438, 1776-1784`. Related: WD's `risk-table-session.tsx` (`RiskTableSession` restores once per mount).
- **Commit:** `4039c19f` (18-12), with `f5f89dc6` (18-14, Withdrawn makes `mode` read-only).
- **Evidence:**
  - `const mode = useMemo(() => (showWithdrawn ? { editable: false, … } : servedMode), …)`, and the session is mounted only on `{mode.editable && draftOwnerKey ? <RiskTableSession … /> : null}`. Choosing `Withdrawn` unmounts it, and the stored set stays as it was.
  - The bar still offers the changes group there. It mounts on `servedMode.editable && (barWanted || unsaved > 0)`, and `hasChanges` shows `Discard changes`, `Save changes`, `Undo` and `Redo`. None of these acts is persisted while the session is unmounted.
  - Back on `Active`, `RiskTableSession` mounts again with a fresh `restored` ref and calls `onRestore`. `restoreKept` applies the kept set whenever `changedCellCount(current) === 0`.
  - So after a Discard (or a Save) under Withdrawn, the discarded (or already saved) edits return as unsaved changes. They carry their marks and their old bases, and no announcement says so.
- **Impact:** an analyst who discards under Withdrawn and later saves another edit also writes the discarded value, unless a base conflicts. Saved edits come back as unsaved and then conflict with the person's own save.
- **Fix:** mount the session on `servedMode.editable && draftOwnerKey` (about zero bytes on the first load). Its persist effect then follows every change in every view. No contract or copy change.
- **Test that proves it:** `risk-table-saving.test.tsx` (or a session case): edit a cell, choose `Withdrawn (n)`, press `Discard changes`, choose `Active`. Expect no unsaved change and no `PenLine`. Repeat with `Save changes`.

### WG-03 (Warning): cells stay editable while a save is in flight; an edit of a sent cell is lost or conflicts with the person's own save
- **File:** `apps/csrm/src/features/risk-table/risk-table.tsx:725-733, 907-928`; `apps/csrm/src/features/risk-table/risk-table-save.tsx:172-174`. Related: WD's `risk-table-domain.ts:62-77` (`applyCellEdits`) and `:584-604` (`withoutSavedEdits`).
- **Commit:** `84c0d3ef` (18-11), `3666a5b9` (18-18).
- **Evidence:**
  - `save()` sets `inFlight` and sends `sent`. `startEdit` does not look at `inFlight`, so the cells (shown at 0.6 opacity) still take edits.
  - Case 1, the revert is lost. A cell stored as `x`, edited to `y`, then saved. During the flight the person types `x` back. `applyCellEdits` keeps the base `x`, finds `sameValue(x, x)` and deletes the entry. The save writes `y`, `withoutSavedEdits` finds no current edit, and `showStored` shows `y`. The person's last intent is gone, with no marker and no message.
  - Case 2, a self-conflict. The person types `z` instead. `withoutSavedEdits` keeps `{ value: z, base: x }`. The next save sends base `x` against the stored `y` and is refused `RISK_CHANGES_CONFLICT`, "saved by" the person themselves.
  - In both cases `ctx.setUndoStack(EMPTY_UNDO_STACK)` also drops the undo step of the in-flight edit.
- **Impact:** a keyboard user who presses `Ctrl+S` and keeps typing. Nothing another person stored is overwritten, which is why this is a Warning, but the person's own newer edit can lose to their older one.
- **Fix:** while `inFlight` holds a pending edit for a cell, refuse to edit it. Have `startEdit` return false and announce §2.5's read-only line, or open no editor until the save answers (about 40 bytes on the first load). Alternatively, rebase on the sent value in `withoutSavedEdits` (WD) and record the in-flight edit after the answer. No contract or copy change.
- **Test that proves it:** `risk-table-saving.test.tsx` with a deferred `saveRiskChangesAction`: edit a cell, press `Save changes`, retype the original value, then resolve. Expect either no editor to open during the flight, or the cell to end unsaved with the typed value.

### WG-04 (Warning): `Ctrl+S` while editing neither commits nor saves
- **File:** `apps/csrm/src/features/risk-table/cell-editors/basic-cell-editors.tsx:50-58` (and each editor's `onKeyDown`); `picker-cell-editors.tsx:28-36`; `matrix-picker.tsx:152-158`.
- **Commit:** `74765e42`, `f3bb7c84` (18-12).
- **Evidence:**
  - `gridKeyAction` returns `'save'` for `Ctrl+S` while editing (`risk-table-domain.ts:375`). `leavingKey` maps only `cancel` and the `commit-*` actions, so `'save'` returns `null`, and the editor neither calls `preventDefault` nor commits.
  - The grid ignores keys from inside an editor (`data-grid.tsx:308`). The matrix panel stops every key (`event.stopPropagation()`) without handling `s`.
  - The only `case 'save'` is the grid's own, for a key on a cell (`risk-table.tsx:986`). So the browser's Save Page dialog opens, and the edit stays open and unsaved.
  - §2.5's row reads "`Ctrl+S` | Save changes (in the grid and the bar only) | Commit, then save", and the shortcuts dialog lists it. No test covers `Ctrl+S` in an editor.
- **Impact:** every keyboard user who saves from an open editor. SC1's own path ends with a save.
- **Fix:** map `'save'` in `leavingKey` to a commit with a `save` flag. The table commits, then saves the committed set: for example `commitEdit(value, move, label, { thenSave: true })`, with a `pendingSave` ref consumed by an effect after the commit renders, because `save()` reads the change set from state. Do the same for the matrix (`Apply`, then save) and for the pickers (no value yet: just save). The editors load on demand; `risk-table.tsx` grows by about 60 to 80 bytes. No contract or copy change.
- **Test that proves it:** `risk-table-keyboard.test.tsx`: type into a cell, press `Control+s`. Expect `saveRiskChangesAction` called once with the typed value, and the default prevented.

### WG-05 (Warning): the grid's scroller has no scroll padding for its sticky header, its sticky column or the bar (2.4.11)
- **File:** `apps/csrm/src/components/csrm/data-grid.tsx:344-349` (the scroller), `:374` (`thead … sticky top-0`), `:429` (`sticky left-0` on `Risk number`). Related: TE's `apps/csrm/e2e/helpers/focus.ts:110-140` (`expectActiveElementNotObscured` checks the sticky column only under `[data-slot="data-table-desktop"]`) and `e2e/risk-table.spec.ts:188-194`.
- **Commit:** `735a840a`, `ee7d2519` (18-03), `d3331973` (18-05).
- **Evidence:**
  - The scroller's classes are `relative hidden max-h-[80dvh] min-h-80 scroll-mt-header-h-sm overflow-auto … md:scroll-mt-header-h-md`. It has no `scroll-pt-*` for its 40px sticky header row, no `scroll-padding-inline-start` for the pinned column, and no `data-overflow`, so `globals.css:146-149`'s `[data-overflow="true"] { scroll-padding-inline-start: … }` never applies. The DataTable it extends has `scroll-pt-10` (`data-table.tsx`) and that rule.
  - The bar is `sticky bottom-0` on the page (`unsaved-changes-bar.tsx:128`), and the page has only `scroll-padding-top` (`globals.css:38-42`).
  - Roving focus calls `target.focus()` (`data-grid.tsx:303`). A cell in the scrollport's top 40px, or behind the pinned column, counts as in view, so the browser does not scroll it.
  - At compact density a row is 36px under the 40px header row, so the cell is entirely hidden: ArrowUp from the first visible row, or PageUp. A short cell can also hide wholly behind `Risk number` on ArrowLeft, and a bottom row behind the bar.
  - The Accessibility contract's row says: "2.4.3, 2.4.11 | … `scroll-padding` keeps the active cell clear of the sticky header, column and bar".
  - The e2e check reads only the first cell after Tab against the application header (`risk-table.spec.ts:191`), and the helper skips the grid's sticky column.
- **Impact:** keyboard and screen-magnifier users moving up or left lose the active cell under the grid's chrome. WCAG 2.2 2.4.11 fails where the cell is wholly covered (compact rows, narrow columns, the bar).
- **Fix:** give the scroller `scroll-pt-10` (the header row's `h-10`). Measure the pinned column into `--table-sticky-inline-start` with the existing `writeStickyInlineStart` and apply `scroll-padding-inline-start` (or add `horizontalOverflowAttributes`, which also brings WG-17's fade). While the bar is open, set the page's `scroll-padding-bottom` to its height. `data-grid.tsx` is on the Risks route's first load: the classes add about 20 bytes of JavaScript, and the measuring hook about 150 to 250 bytes if imported. Prefer the CSS-only form: `scroll-pt-10` plus a `[data-slot=data-grid-scroller]` rule reading a width the header writes. No contract change.
- **Test that proves it:** `e2e/risk-table.spec.ts` at 1440, compact density: scroll the grid down, press ArrowUp past the top visible row, and assert the focused cell's top is at or below the header row's bottom. ArrowLeft to the second column after scrolling right: its left is at or beyond the pinned column's right. Extend `expectActiveElementNotObscured` to `[data-slot="data-grid-scroller"]` (TE's file).

### WG-06 (Warning): the bar's Save, Discard, Undo and Redo drop focus to the page
- **File:** `apps/csrm/src/features/risk-table/unsaved-changes-bar.tsx:95, 184-198`; `apps/csrm/src/features/risk-table/risk-table.tsx:931-941`; `risk-table-save.tsx:164-183`.
- **Commit:** `84c0d3ef` (18-11), `4039c19f` (18-12).
- **Evidence:**
  - `Save changes` is `disabled={changes.saving}`, so pressing it disables the focused button and the browser's focus fixup moves focus to `body`. On success `hasChanges` turns false and the whole changes group unmounts. On an X1 toast refusal, focus stays on `body`.
  - `Discard changes` empties the set, so the group unmounts under focus.
  - `IconAction` is `disabled={!changes.canUndo || changes.saving}`. The last Undo disables the focused button, or unmounts the group.
  - No path calls `focusActiveCell()` after these acts. Only the invalid and conflict refusals move focus, to the alert.
  - `column-choice.tsx`'s own comment records the product's rule ("no control is disabled under the focus", 19-UI-REVIEW UI-01, WCAG 2.4.3), and §13's G-4 row names the bar on the keyboard path.
- **Impact:** a keyboard or screen-reader user who saves or discards from the bar loses their place. The next Tab starts at the top of the document.
- **Fix:** use `aria-disabled` with a guarded handler for `Saving…`, `Undo` and `Redo`, as `ColumnChoice` does. After a save settles, a discard, or an undo that empties the set, call `focusActiveCell()` when `document.activeElement` is `body` or inside the bar. The bar loads on demand, and the save module can make the call through its context, so the Risks route's first load grows by about 30 bytes (the context entry). No copy change.
- **Test that proves it:** `risk-table-saving.test.tsx`: focus `Save changes`, press Enter, resolve. Expect the active cell (`[tabindex="0"]`) focused. The same for `Discard changes` and for the last `Undo`.

### WG-07 (Warning): repeated announcements are lost; one event is announced two or three times
- **File:** `apps/csrm/src/features/risk-table/risk-table.tsx:569, 1633, 1664-1669, 1828`; `apps/csrm/src/features/risk-table/risk-table-save.tsx:110-111, 118-119, 200, 221`.
- **Commit:** `735a840a` (18-03), `7839e01c` (18-11), `88cf9198` (18-13).
- **Evidence:**
  - The one region is `<div … role="status" aria-live="polite">{liveText}</div>`, set by `setLiveText(announcement(event))` (and `announce: setLiveText` for the clipboard).
  - An identical string is not a state change, so React writes nothing and nothing is announced. A second `Copied 1 row by 1 column.` on another cell, a second `Cleared 1 cell.`, or a second Enter on a read-only cell (`These risks are read-only, so nothing changed.`) is silent. These are 4.1.3 status messages the person needs, and they get no feedback.
  - The footer renders three `<output>`s (implicit `role="status"`, so polite live regions): `{n} risks`, `{k} selected` and `{n} unsaved changes`.
    - `{k} selected` re-announces on every `Shift+Arrow`, which bypasses §2.5's debounced range sentence (`SELECTION_ANNOUNCEMENT_DELAY_MS`).
    - `{n} unsaved changes` repeats the count that every edit's sentence already ends with (`… 1 unsaved change.`). That third output is not in §2.1's footer ("`{n} {risk|risks}` and … `{k} selected`").
  - A conflict or invalid refusal is announced three times: the alert is `role="alert"`, focus then moves to its title (`ctx.focusAlert()`), and `ctx.announce({ kind: 'conflicts' … })` speaks again in the polite region. §2.5 says "one polite live region".
- **Impact:** screen-reader users get no confirmation of repeated acts, and get chatter on selection, edits and refusals.
- **Fix:**
  - Make each announcement a new node: clear the region, then set it in the next frame, or key the text node by a counter.
  - Mark the footer's outputs `aria-live="off"`, as the cell line already is (`risk-table.tsx:1286`), keeping `output` for §2.2's semantics.
  - Drop either the alert's `role="alert"` or the polite announcement for `conflicts` and `attention`, since focus already lands on the title.

  About 60 to 90 bytes on the first load: the region and footer sit in `risk-table.tsx`, and the alert change is in the on-demand module. No copy change.
- **Test that proves it:** `risk-table-keyboard.test.tsx`: press Ctrl+C on two cells and assert two announcements, for example a mutation counter on the announcer. The footer outputs have `aria-live="off"`. A conflict refusal sets the polite region once at most.

### WG-08 (Warning): on-demand boundaries without loading or error states; a failed save-module load strands the save
- **File:** `apps/csrm/src/features/risk-table/risk-table.tsx:139` (`BulkCurationPopover`, no `loading`), `:162` (`RiskDetailSheet`, no `loading`), `:924` (`saveModule ?? await loadSaveModule()` inside `startSave`), `:1246-1270` (cell lines `''` until `saveMod`), `:1360`, `:1382`, `:1463-1464` (`void import(...).then(...)` with no rejection path); `apps/csrm/src/features/risk-table/risk-table-clipboard-ui.tsx:76` (`PastePreviewDialog`, no `loading`), `:185-188` (`withClip`).
- **Commit:** `84c0d3ef` (18-11), `4039c19f` (18-12), `88cf9198` (18-13), `33c24476` (18-14), `14204f5f` (18-15), `3666a5b9` (18-18).
- **Evidence:**
  - §13's row: "Editors, matrix, chooser, views, preview, sheet | Loaded on demand; a skeleton of the surface after 300ms | — | X1 to X4". The editors and the matrix have `EditorLoading`. The sheet, the paste preview and the bulk popover render nothing while their code loads. The first Enter on a `Risk number` shows no response until the sheet's chunk arrives (it is not prefetched by `prefetchEditors`).
  - Only Export handles a failed load (`risk-table.tsx:1474-1478`). `next/dynamic`'s rejected import throws to the route's error boundary. The views menu, chooser, column menu, filter, clipboard and shortcuts imports reject unhandled, and the press does nothing.
  - The save: `setInFlight(sent)` happens first. If `loadSaveModule()` rejects (the effect at `:1360` failed earlier, so `saveModule` is null), the async transition throws. React 19 sends it to the error boundary. `inFlight` is never cleared, and `if (inFlight || …) return` blocks every later save.
  - Until the module is in, `errorLine` and `conflictLine` return `''` and `overrideLine` returns `null`. A failed load leaves D-22's "never a silent loss" line (`Changing likelihood or consequence clears the override …`) permanently absent.
  - This disputes 18-18 decision 1's "No behaviour changed", in part.
- **Impact:** no feedback for the sheet, preview and popover on a slow network, and a dead press or a crashed route on a failed chunk. The change set survives in session storage.
- **Fix:**
  - Give `RiskDetailSheet`, `PastePreviewDialog` and `BulkCurationPopover` a `loading` that shows the surface's skeleton after 300ms (reuse the `EditorLoading` timer pattern).
  - In `save()`, catch the module load: `setInFlight(null)` and X1's approved retryable toast `We couldn’t save your changes. They’re kept. Try again.` with `Try again`.
  - Give every other `import()` a rejection path. The X families have no approved sentence for a surface whose code fails to load, so a sentence for that needs a UI-SPEC amendment; until one exists, reuse X1's retryable save line only for the save.
  - Prefetch the sheet with the editors.

  This grows `risk-table.tsx`, which is on the first load, by an estimated 200 to 300 bytes. Put the loaders and their catch in one small on-demand helper, or move the save catch into `risk-table-save.tsx` behind a tiny loader, and measure before the GREEN (D-24 stop at the limit). It changes user-facing copy only if a new sentence is approved.
- **Test that proves it:** `risk-table-saving.test.tsx` with `vi.doMock('./risk-table-save', () => { throw … })`: Save shows X1's retryable toast, the bar leaves `Saving…`, and a second Save sends. A sheet case: with a deferred import, the sheet skeleton shows after 300ms.

### WG-09 (Warning): `Confirm AI values ({a})` has no pending state or in-flight guard
- **File:** `apps/csrm/src/features/risk-table/risk-table.tsx:1197-1205`; `apps/csrm/src/features/risk-table/risk-table-bulk.tsx:168-198`; `apps/csrm/src/features/risk-table/unsaved-changes-bar.tsx:162-167`.
- **Commit:** `4039c19f` (18-12).
- **Evidence:**
  - `confirmAi` sends `decideAiProposalsAction` and marks nothing. The button stays offered until `onChanged`'s `router.refresh()` serves the new provenance, which takes two round trips.
  - A second press sends the same `accept` decisions again. Strapi refuses them, since they are already decided, and `toast.error(decisionRefusal(…))` shows a danger toast beside the success toast.
  - §13's G-4 row: "Saves, view changes, withdrawals and AI confirmations apply at once and roll back with the reason". Amendment 18: "the confirmed cells' markers turn to Phase 12's `Confirmed`".
  - The cell menu's `Confirm AI value` (`risk-table-clipboard-ui.tsx:296-305`) has the same gap.
- **Impact:** a double press, or an impatient second press, gives the person a contradictory danger toast about AI values they have just confirmed. It is still a human act, so AI stays advisory.
- **Fix:** a module-level in-flight set in `risk-table-bulk.tsx`, keyed by risk and field, which `confirmAiValues` checks and clears. It sits on the on-demand module, so it costs the first load nothing. Optionally, show the markers as `Confirmed` at once and roll back on refusal. No copy change.
- **Test that proves it:** a bulk case: press `Confirm AI values (2)` twice with a deferred action. Expect one `decideAiProposalsAction` call and one toast.

### WG-10 (Warning): no `aria-readonly` on a read-only cell in an editable grid
- **File:** `apps/csrm/src/components/csrm/data-grid.tsx:414-441`; `apps/csrm/src/features/risk-table/risk-table.tsx:479-485`.
- **Commit:** `735a840a` (18-03).
- **Evidence:**
  - The cells' `shared` props carry `aria-selected` and `aria-describedby`, but never `aria-readonly`. `aria-readonly` is set only on the whole grid in read-only mode (`:369`).
  - A computed column (`Decision`, `Contest points`, `AI proposed`, …), the identifier, and any cell whose `column.editable(row)` is false (decision fields, a withdrawn row) read as editable to assistive technology. The only cue is the header's 12px `Lock` named `read-only`, and that only for `kind === 'computed'`.
  - Accessibility contract 1.3.1: "`aria-readonly` on a read-only grid or cell".
- **Impact:** a screen-reader user learns a cell is read-only only by pressing Enter.
- **Fix:** add an `isReadOnly?: (row, columnId) => boolean` prop to `DataGrid` and set `aria-readonly` on the cell. The risk table passes `!column.field || !column.editable(row)`. About 50 bytes on the first load. No contract change.
- **Test that proves it:** `risk-table-keyboard.test.tsx`: in an editable grid, a `Decision` cell and the `Risk number` cell have `aria-readonly="true"`, and a `Risk statement` cell has none.

## Info

### WG-11 (Info): `Apply rating` and `Cancel rating` are copy outside the approved UI-SPEC
- **File:** `apps/csrm/src/features/risk-table/matrix-picker.tsx:268-269`. **Commit:** `f3bb7c84` (18-12).
- **Evidence:** §4.1 and the Copywriting Contract name `Apply` (matrix) and `Cancel`. Orchestrator amendment 3 forbids a plain `Apply` or `Cancel`, but gives replacements only for the paste preview and the bar. `Apply rating` and `Cancel rating` come from 18-01-PLAN :128 and 18-12-PLAN :120, not from an amendment. Amendment 19 entered 18-13's sentence for the same reason ("so that the UI-SPEC holds every string the table shows").
- **Fix:** enter both labels as a pilot amendment (no code change), or the pilot rules otherwise.

### WG-12 (Info): under `Show: Withdrawn` the chooser always offers a `Reset to view` that does nothing
- **File:** `apps/csrm/src/features/risk-table/risk-table.tsx:1538-1551` (with `:496-501`). **Commit:** `33c24476` (18-14).
- **Evidence:** under Withdrawn, `viewKeys` inserts `status` after `Risk number`, but `baseKeys` (a built-in definition) holds no `status`. So `modified={viewKeys?.join() !== baseKeys.join()}` is true for an untouched view. The reset writes the same columns and stays "modified".
- **Fix:** compare without `status` (`viewKeys.filter((key) => key !== 'status')`), about 25 bytes.

### WG-13 (Info): the filter popover keeps inputs it no longer applies
- **File:** `apps/csrm/src/features/risk-table/column-filter-popover.tsx:108-122, 176-181`. **Commit:** `33c24476` (18-14).
- **Evidence:** checking `Is empty` replaces the column's filter (decision 13). Unchecking sends `onChange(null)`, but `text`, `from`, `to` and `chosen` keep their earlier values, so the fields show a filter that is not applied. `toggle` sends `next.slice(0, 50)` while `chosen` keeps every check, so a 51st check shows as checked without filtering.
- **Fix:** on unchecking `Is empty`, re-send the kept filter (or clear the fields). Bound the checklist at 50 checks, or say nothing and keep `chosen` equal to what is sent. The module loads on demand.

### WG-14 (Info): `Shift+Space` and `Ctrl+Space` move the active cell
- **File:** `apps/csrm/src/features/risk-table/risk-table.tsx:972-981`. **Commit:** `77568834` (18-03).
- **Evidence:** `select-row` anchors at `columnIds[0]`, and `select-column` at `rowIds[0]`. The active cell is the last range's anchor (`:661-663`), so focus jumps to the row's `Risk number`, or to the column's first row, scrolling the grid to the top.
- **Fix:** select with the focused cell as the anchor: two ranges, or a range whose anchor is the focused cell, extended both ways. No test pins the current behaviour.

### WG-15 (Info): `Tab` cancels in the person, record and control pickers
- **File:** `apps/csrm/src/features/risk-table/cell-editors/picker-cell-editors.tsx:31-36`. **Commit:** `74765e42` (18-12).
- **Evidence:** `if (event.key !== 'Escape' && event.key !== 'Tab') return; … onCancel();`. §2.5's editing column: "`Tab`, `Shift+Tab` | Commit and move right or left". A picker has no committed value until a choice, so cancel-and-stay is defensible, but it is undocumented.
- **Fix:** move right or left without a commit (`finishEdit('right')`), or record the deviation for the pilot.

### WG-16 (Info): Enter on a read-only cell in an editable grid says the wrong thing
- **File:** `apps/csrm/src/features/risk-table/risk-table.tsx:997-1006`. **Commit:** `e295a4f6` (18-12).
- **Evidence:** in editable mode, Enter on a computed or non-writable cell announces `These risks are read-only, so nothing changed.`, which is untrue of the risks. `setReasonShown` is not set and the cell line shows no reason. §2.4: "Read-only (in editable mode) | … `Enter` on the cell shows the reason in the cell line". No approved per-cell reason sentence exists.
- **Fix:** for the pilot, approve a per-cell reason (or confirm the §2.5 sentence for this case).

### WG-17 (Info): the grid has no end-edge fade
- **File:** `apps/csrm/src/components/csrm/data-grid.tsx:344-349`. **Commit:** `735a840a` (18-03).
- **Evidence:** §2.1 (1440 row): "The end-edge fade (§4 DataTable scroll cues) applies". The scroller never renders `data-overflow` or `data-overflow-end`, which `globals.css:156-` keys the fade on.
- **Fix:** with WG-05, spread `horizontalOverflowAttributes(useHorizontalOverflow(scrollerRef, [state]))` on the scroller and make it a one-cell grid. Measure the first-load cost.

### WG-18 (Info): dead code and impure updaters
- **File:** `apps/csrm/src/features/risk-table/risk-table.tsx:828, 1394, 1401`. **Commit:** `f3bb7c84`, `33c24476`.
- **Evidence:**
  - `const shown = column.kind === 'rating' ? write[…] ?? null : write[…] ?? null;` has identical branches.
  - `const at = null;` is passed as `at={at}` twice.
  - `setFloating((open) => (open?.kind === 'menu' ? (closeFloating(restore, opener), null) : open))` calls `setFloating` and `focus()` inside an updater, which React may run twice.
- **Fix:** delete the ternary and `at`, and compute the branch outside the updater. Removing code saves first-load bytes.

### WG-19 (Info): 18-17 finding 5's toast flake is unfixed
- **File:** `apps/csrm/src/components/ui/success-toast.ts:44-69`. **Commit:** `de88c2fd` (18-11; the module predates it).
- **Evidence:** each `successToast` registers five `document` listeners and a 5,000 ms `setTimeout`. `syncAfterFocusMove` adds `setTimeout(sync, 0)` timers. All of these end only on `end()` (dismiss or timeout). A test that finishes inside the 5 s leaves them armed after jsdom's teardown, which matches the recorded `ReferenceError: window is not defined`. Sonner's own timers are `Infinity` here.
- **Fix:** test-side, an `afterEach` in the web setup that calls `toast.dismiss()`, so `onDismiss` reaches `end()`, and runs pending timers. Product-side nothing is wrong.

### WG-20 (Info): the bulk reason popover can close with focus on the page
- **File:** `apps/csrm/src/features/risk-table/risk-table-bulk.tsx:53-60`; `apps/csrm/src/features/risk-table/risk-table.tsx:1160-1171, 1187`. **Commit:** `4039c19f` (18-12).
- **Evidence:**
  - Radix's Escape listener runs in the capture phase on `document` (`@radix-ui/react-use-escape-keydown`). It calls `onOpenChange(false)`, which calls `onKeep` (`setCuration(null)`), with `onCloseAutoFocus` prevented. Whether the form's own `keyDown → keep()` (which returns focus) still runs after the unmount commits is **unconfirmed**.
  - Confirmed: after a submit, the selection collapses to one cell, so the bar's `Withdraw` button (the `opener`) unmounts. A refusal then reopens the popover with that detached opener, and with no selection, so `Keep risks` returns focus nowhere.
- **Fix:** in `onOpenChange(false)`, return focus as `keep()` does. On a refusal, restore the selection, or fall back to `focusActiveCell()`.

### WG-21 (Info): `The clipboard holds no cells to paste.` auto-dismisses and is announced twice
- **File:** `apps/csrm/src/features/risk-table/risk-table-clipboard-ui.tsx:174-178`. **Commit:** `88cf9198` (18-13).
- **Evidence:** `bridge.announce(copy); toast.error(copy);`. The toast is a danger toast with Sonner's default duration, while the shared Toaster's comment says danger toasts persist until dismissed, and every other `toast.error` in the table passes `duration: Infinity`. It is also spoken twice: once by the polite region, once by the toast.
- **Fix:** `toast.error(copy, { duration: Infinity })`, and drop the polite announcement or the toast (decision 15 chose both).

## Review notes and rulings

**E-10 and the budget.** E-10 names no item for WG, and none of its product gaps sits in my files. The binding rule is the 793 bytes. My fixes on the Risks route's first load are WG-01 (about 40, or 0 by the save-module route), WG-02 (about 0), WG-03 (about 40), WG-04 (60 to 80), WG-05 (20 by CSS), WG-06 (about 30), WG-07 (60 to 90), WG-08 (200 to 300 unless moved behind one on-demand helper) and WG-10 (about 50). Together they could exceed 793 bytes. Order them by severity, take every on-demand route the fix names, and measure each GREEN. At the limit it is a D-24 stop. The deletions in WG-18 give a little back.

**Executor decisions (WG):**
- 18-12 decision 14 (several risks: submit disabled until a reason is typed): holds (`withdraw-risk-form.tsx:242`, `disabled={several && reason.trim().length === 0}`).
- 18-12 decision 15 (refusals of several risks): holds. `onRefused(message, risksMoved(result))` gives a danger toast and a fresh read for 404, `RISK_WITHDRAWN` and `RISK_NOT_WITHDRAWN` (`risk-table-bulk.tsx:82-83, 111-114`; `risk-table.tsx:1180-1188`).
- 18-12 decision 16 (Confirm AI values): holds as written. Refusals read `riskDecisionRefusal` for one risk and the fallback for several (`risk-table-bulk.tsx:161-165`). It counts only `proposed` cells with no unsaved edit (`aiProposedCells`), and is offered only when `mode.editable && aiReview?.mayConfirm`. WG-09 adds the missing in-flight guard.
- 18-12 decision 17 (optimistic withdrawal): holds (`risk-table.tsx:1162-1171`, refusal `unhide` and reopen with the reason). See WG-20 for the reopen's focus.
- 18-12 decision 19 (popover only; no bottom sheet below 768px): holds. Phones show cards, and nothing is selectable there.
- 18-12 decision 20 (Remove new row in the cell line until the menu): superseded by 18-13 decision 18. Holds: it is in the cell menu only (`risk-table-clipboard-ui.tsx:293`).
- 18-12 decision 24 (`Intl.ListFormat`): holds (`risk-table-domain.ts:219`, `en-AU`, long conjunction).
- 18-12 decision 26 (bar opens for selection too; changes group and review line only with changes): holds (`unsaved-changes-bar.tsx:107-108, 140, 177`).
- 18-12 decision 27 (`Leaving page…`): holds (`risk-table-domain.ts:253`).
- 18-13 decision 13 (copy before the module loads waits, then writes asynchronously): holds (`risk-table.tsx:607-622`, `late`; `risk-table-clipboard-ui.tsx:214-220`).
- 18-13 decision 14 (`Paste (press Ctrl+V)` without `clipboard-read`): holds (`:227-235, 284-286`).
- 18-13 decision 15 (nothing to paste: announcement and toast): holds, with WG-21.
- 18-13 decision 16 (read-only: copy works, cut and paste announce, menu offers Copy only): holds with a note. The read-only menu also offers `Open {risk number}` where the sheet exists (`:292`). §2.5 lists it, so the code is right and the decision's "Copy only" is loose.
- 18-13 decision 17 (menu named `{risk number} · {column}`; opens at the pointer or the cell's lower corner): holds (`:333`; `risk-table.tsx:1021-1022`).
- 18-13 decision 18 (Remove new row in the menu; Keep mine and Take theirs in the menu and the line): holds (`risk-table-clipboard-ui.tsx:293, 307-313`; `risk-table.tsx:1316-1337`).
- 18-13 decision 19 (no corner close in the preview): holds (`paste-preview-dialog.tsx:272`, `showCloseButton={false}`). Escape and `Cancel paste` apply nothing.
- 18-14 decision 2 (the bar loads on the editable grid's first focus or content): holds (`risk-table.tsx:532-540, 1738`).
- 18-14 decision 7 (Alt+ArrowDown on a cell opens the column menu; `Resize {header}` focuses the separator): holds (`risk-table.tsx:950-955, 1404`). It adapts §2.5's "on a header", since headers are outside the one tab stop.
- 18-14 decision 8 (the menu button and the menu named by the header): holds for the menu (`column-filter-popover.tsx:72-74`). The button is in WD/WR's `risk-table-header.tsx`.
- 18-14 decision 13 (filters apply at once; one per column; `Is empty` replaces): holds, with WG-13.
- 18-14 decision 14 (`Clear filters` in the filtered empty state also clears the search): holds (`risk-table.tsx:1573-1576`). The chip row's `Clear filters` (`:1598`) clears filters only, as the decision limits it.
- 18-14 decision 15 (counts in the footer): holds. WG-07 asks that the footer's outputs stop being live regions.
- 18-16 decision 5 (the one Toaster portals into the open sheet's host): holds (`sonner.tsx:55-79, 116`). `toastHostRef`'s cleanup restores the root position, and `success-toast.ts`'s pause reads `[data-sonner-toaster]` wherever it renders.
- 18-16 decision 6 (a pending focus request yields to a person's move outside the grid): holds (`data-grid.tsx:295-296`), and `data-grid.test.tsx` proves both directions.
- 18-16 decision 14 (the tall region's correction is synchronous and keyboard-only): holds for `HorizontalScrollRegion` (`horizontal-scroll-region.tsx:103-109`, `:focus-visible`, `behavior: 'instant'`). The grid's own scroller is not such a region and has no correction or padding (WG-05).
- 18-17 decision 21 (the arrival's first arrow key, through a native listener in the on-demand module; `data-grid.tsx` unchanged): holds. `data-grid.tsx` keeps only `onCaptionKeyDown` (`:312-317`).
- 18-17 finding 5 (the toast flake): not fixed. WG-19 names the cause and the test-side fix.
- 18-18 decision 1 (the save path moved to `risk-table-save.tsx`, "no behaviour changed"): **disputed in part.** Until the module loads, the error, conflict and override-cleared lines are blank, and a failed load strands the save (WG-08). Otherwise the move holds.
- 18-18 decision 6 (a read-only bar for a range in every read-only mode, `{k} selected` and `Clear selection` only; Withdrawn keeps `Reinstate`): holds (`risk-table.tsx:1130-1137`: `duplicate` and `confirmAi` need `mode.editable`; `reinstate` needs `servedMode.editable`).

**E-1 and E-6 (the TanStack chunk and `next/dynamic`).** `data-grid.tsx` still imports eight features from `@tanstack/react-table`'s barrel (`:14-34`). T-b measured unclean and was reverted, and T-a moved the request Files table behind `next/dynamic` (`be7ddd52`, with `data-table-skeleton.tsx` split out so its loading state needs no TanStack). Every remaining DataTable route therefore carries the larger shared chunk (22,413 bytes gzip against 15,694), within its limits, as E-1 accepted. `data-table.tsx` loads `ColumnChooser` through `next/dynamic` only for a list that passes `columnChoice`, with no `loading`. The pill is simply absent until the chunk arrives, and a failed chunk reaches the route's error boundary (this is part of WG-08's pattern; on the review lists it is cosmetic).

**Cross-cutting checks.**
- AI stays advisory: confirmed. Only a press confirms (`unsaved-changes-bar.tsx:162-167`, `risk-table-clipboard-ui.tsx:296-305`). `Duplicate` copies no AI provenance (`risk-table.tsx:1218`; `DUPLICATED_REASONS` only). A paste, fill or save never sets a provenance state.
- Authorisation lives in Strapi: no file in the lane reads `CSRM_AUTH_*`, `CSRM_DEV_*` or `process.env`, and none calls `fetch`. Every write goes through the Server Actions (`saveRiskChangesAction`, `withdrawRisksAction`, `decideAiProposalsAction`, `resolvePasteValuesAction`). The grid presents `mode` and hides nothing it relies on for security.
- Requestor isolation: the participant grid's rows are the page's (`participant` prop), there is no `aiReview` (so no confirm), and copy reads only the shown rows (`bridge.rows`).
- Semantic tokens only: no hex, `rgb`, `hsl` or arbitrary colour class in any lane file. The matrix tints are `bg-risk-*-subtle text-risk-*`, and `bg-selection` maps to `--color-selection`.
- Copy: everything I checked is in 18-UI-SPEC, its amendments or an earlier approved phase (`Couldn’t undo` is 13 §7.1 and 14's; `Remove {header} filter` follows §4 DataTable's chip, as `data-table.tsx:356` already did). The exceptions are WG-11's two labels. Nothing reads "1 risks": the bar, footer, paste title, `Apply the {k} valid {change|changes}` and the toasts all pluralise (`counted`, `plural`).

## Checked and sound

- APG grid: one `tabindex="0"` cell at all times (`data-grid.tsx:250-252, 418`). `role="grid"`, `aria-labelledby` from the focusable caption beside it (axe `aria-required-children`, `d3331973`), `aria-rowcount` counting the header row, `aria-rowindex` from 2, `aria-colcount`, `columnheader` with `aria-sort`, `rowheader` for `Risk number`, `aria-selected` per cell, and `aria-readonly` on a read-only grid.
- The keymap (`risk-table-domain.ts:366-407`): arrows, Shift+arrows, Home/End, Ctrl+Home/End, PageUp/Down by `visibleRowCount`, Enter/F2 (the sheet on `Risk number`), printable replace, Escape (range collapse), Tab leaves, Delete/Backspace clear, Ctrl+Z/Y and Ctrl+Shift+Z, Ctrl+A, Shift+F10 and the ContextMenu key, `?` (never typed into a cell), Alt+ArrowDown. Read-only modes keep navigation, selection and copy (`EDIT_ACTIONS` mapped to `read-only`).
- The editors: each commits on Enter (down), Tab (across) and Ctrl+Enter (fill), and cancels on Escape (`basic-cell-editors.tsx:50-58`). `Shift+Enter` breaks a line in long text. Popover editors stop presses reaching the cell beneath. Dates read `30/11/2026`, `30/1/2026` and `2026-11-30` through `parseTypedDate`, with the calendar on Alt+ArrowDown, refocusing the field on close. The pickers use 17's hardened search and X-2's picker unchanged. The fill reads the selected cells of the edited column only (`risk-table.tsx:794-804`).
- The matrix picker (`matrix-picker.tsx`): 25 radios with §4.1's exact names, roving `tabIndex`, two-dimensional arrows that check, Enter applies, Escape cancels, descriptions of the focused cell from the served scale only, and `resolveRatingEdit` (the save's rule) deciding the write and X1's override sentence. A typed departing rating opens the picker with the override shown (`risk-table.tsx:780-789`), never a silent write.
- §4.3's readings in cells: `Set likelihood and consequence`, `Overridden` (`Scale`), `Not on the scale` (`CircleSlash`), released as stored. Markers never replace a value (`risk-grid-cell.tsx:59-75`).
- Row header worst state in the order conflict, error, changed, with `{k} conflicts` / `{k} errors` / `{k} unsaved changes` and the singular forms (`risk-grid-cell.tsx:42-48`).
- The paste preview (`paste-preview-dialog.tsx`):
  - title, mapping line, summary (`aria-live="polite"`), `Show` with counts that stack below md, and `Cell`/`Current`/`New` with row headers;
  - `Pasted as “{raw}”`;
  - the override reason row (1 to 500 by the model);
  - `Nothing is applied until you choose.` with the outline `Apply the {k} valid {change|changes}` and no primary, or `Apply paste`;
  - `Cancel paste` and Escape apply nothing;
  - applying is one undo step and focuses the first changed cell;
  - `Matching names…` and skeleton rows after a 300 ms timer;
  - the cap and byte refusals (amendment 19's sentence) shown with no table;
  - people looked up one at a time, and other lookups batched at 200, each catching to "no match".
- Copy and cut (`risk-table-clipboard-ui.tsx:89-162`): display values only, dates as dates, controls as `{number} · {title}` joined by `; `, a header row only for whole columns, the new row's `New` never copied, cut as copy then one clear step.
- Conflicts (`risk-table-save.tsx:105-126`; `risk-table.tsx:1243-1252, 1316-1337`): every change stays unsaved, each cell is marked, the alert takes focus, `Keep mine`/`Take theirs` (line and menu) and `Keep all mine`/`Take all theirs` are each one undo step, and `All conflicts resolved. Save changes when ready.` shows once none remain. The save's Undo sends the inverse with saved values as bases and returns conflicts rather than overwriting (`undoSave`).
- Invalid cells: nothing applied, every change kept, each cell marked with its X1 reason, `Show cells that need attention` and `Go to first` (focus on the cell), and the title focused.
- A thrown Server Action reads as X1's retryable line with `Try again` (`sendSave`). Refusals for the whole batch are danger toasts with `duration: Infinity` and their action.
- The bar: `Unsaved changes` is an approved term (§1 Terms). `{n} unsaved {change|changes} to {r} {risk|risks}`, the review line only with changes, Undo and Redo as icon-only circles with tooltips and X-7 hints decided after mount, `Discard changes` with an Undo toast (amendment 3), `Save changes` with `Saving…`, Ctrl+S inside the bar, and `inert` with `aria-hidden` while closed. Withdraw is withheld while a selected row holds changes, with `Save or discard the changes to {risk numbers} first.`
- Column chooser and storage: the stored choice is parsed in try/catch, bounded (100 ids of 100 characters), filtered to the offered columns, with the identifier first and fixed (T-18-70). The Export reads the same keys (`storedExportColumns`). `Move {header} up/down` keep focus while moving (keyed rows, `aria-disabled` at the ends), with a pointer handle as 2.5.7's alternative.
- `data-table.tsx`: the density read and write are now wrapped in try/catch (a privacy-mode store no longer throws). `DataTableDensityToggle` and `DataTableMobileCards` are extracted without a change to their output. A list without `columnChoice` renders exactly as before and loads no chooser. `data-table.test.tsx` covers the chooser's order, visibility, reset and storage.
- `horizontal-scroll-region.tsx`: the 2.4.11 correction acts only on the region's own keyboard focus. A pointer press and focus on an inner control never move the page, and `horizontal-scroll-region.test.tsx` covers both.
- `sonner.tsx`: one Toaster. While a modal names a host, it portals there through `useSyncExternalStore` (server snapshot `null`), so Undo, Alt+T and Tab work over the sheet. Cleanup returns it to the root only if the host is still the current one.
- `success-toast.ts`: the second line (`description`) is additive. Every existing call keeps its single-line form.
- The withdrawn view: `Status` shows only under `Withdrawn`, after `Risk number` (`risk-table.tsx:496-501`), and the grid is read-only there with `Reinstate` the only act.
- Unsaved new rows always show at the end, whatever the view (`risk-table.tsx:472-475`), and are never sent to Export (`:1492`).
- The leave guard arms only for the served editable mode with changes (`risk-table.tsx:600`), with §1.1's approved copy.
- `next/dynamic` boundaries on the Risks route's first load: the editors, matrix, bar, session, bulk popover, sheet, actions menu, export, shortcuts, clipboard and menu, views module, column menu and filter, views menu, chooser, phone cards and arrival all load on demand. The first load carries the grid, the toolbar pills, the header and the state (consistent with 18-14 and 18-18 decisions 1 and 18).

---

_Reviewed: 2026-11-22_
_Reviewer: Claude (gsd-code-reviewer), lane WG_
_Depth: deep_

## Web routes and surfaces lane (WR)

Scope: the record routes and their gate, views and finding (18-14), the detail sheet (18-15), the Overview and Risks layout (18-17), read-only modes, the participant grid and phones (18-18), the import route, export and shortcuts (18-19), and the route budgets.

### Phase 18 code review, lane WR: web routes and surfaces

Scope: 106 files, about 53 of them product modules, the rest tests. I read the change to each one with `git diff b33e46cb 6a5b9f1f`, and read in full at HEAD every product file that is new or heavily changed:
- the record routes: the `(record)` layout, the Overview, Risks, import, the loading boundaries, and the history pages' `paths` change;
- the risk-table surfaces: `risk-detail-sheet.tsx`, `risk-card.tsx` (the Phase 18 parts), `risk-editor.tsx` (the 18-15 diff and its baseline and sync code), `views-menu.tsx`, `risks-summary.tsx`, `participant-risk-table.tsx`, `risk-card-list.tsx`, `risk-phone-surfaces.tsx`, `risk-table-actions-menu.tsx`, `risk-table-banner.tsx`, `risk-table-export.tsx`, `risk-table-header.tsx`, `risk-import-flow.tsx`, `keyboard-shortcuts-dialog.tsx` and `risk-table-skeleton.tsx`;
- the record header and local navigation, and `use-hash-landing.ts`;
- the export component diffs, the review-list column-chooser diffs, `files-list.tsx` (E-6), `released-assessment.tsx` (`Show as table`), `risk-detail-editor.tsx`, `contest-marker.tsx` and the other small diffs.

Commits: 18-12, then 18-14 to 18-19 (`33c24476`, `14204f5f`, `30babb79`, `3eee86ca`, `87c9f6b8`, `3f1d98ea`, `d58381b4`, `f19cf8ac`, `94ab42e4`, `88e2b21e`, `d6de88d8`, `3c20a59e`, `dad48718`).

I cross-checked against other files:
- other lanes' modules: `risk-table.tsx` (address writes, sheet wiring, remembered view), `risk-table-view.ts` (`BUILT_IN_VIEWS`, `withRoundDefaults`), `risk-table-columns.ts`, `risk-table-arrival.ts`, `assessment-server-schema.ts` and `assessment-record.ts`;
- the analyst detail schema in `docs/references/specification.json` (`AnalystRiskDetail.executiveApprover`);
- Radix Dialog 1.1.23's `onCloseAutoFocus` in `node_modules`;
- 18-UI-SPEC §1, §5 to §9, §11 and the amendments, E-10, and `decisions-12-19.md`.

For the test files I judged what they prove, not the W-4 mapping, which is lane TE's.

**Verdict:**
- The route gates are sound. A refused viewer is refused before any read on the Overview, Risks and the import route, the `?risks=` forwards come after the gate, and a missing id and a refused one cannot be told apart from the web. The participant grid stays inside the participant projection, and every AI act stays a human request.
- One defect is Critical. The detail sheet's Risk form computes a dirty field's compare-and-set base from the newest page read rather than from the value the analyst edited. Every page re-read moves it (and the Risks route re-reads on every sheet open, Previous/Next and act), so a save can silently overwrite another analyst's newer value that the analyst never saw. That defeats D-14's bases on the sheet.
- The E-10 items are confirmed and have fixes: Decision dropped from Standard, the withdrawn fragment lost, `Executive approver` missing. The approver one needs no contract change, because the analyst read already serves the field.
- I also found input-loss paths in the sheet (Previous/Next, the contest marker), a `Take theirs` on the approver that keeps the analyst's own value, raw ids in conflict lines, a stale `Risks ({n})` after an import, focus lost to the page body when several dialogs close, and an import route whose gate no test proves.

## Findings index

| ID | Severity | File:line | Title |
| --- | --- | --- | --- |
| WR-01 | Critical | `apps/csrm/src/features/assessments/risk-editor.tsx:319-342, 442-455, 496-502` | A newer page read moves a dirty field's base, so the sheet's save silently overwrites another analyst's newer value (and resets the override reasons) |
| WR-02 | Warning | `apps/csrm/src/features/risk-table/views-menu.tsx:96-103, 91, 108, 187, 307-311`; `risk-phone-surfaces.tsx:150-153` | E-10: choosing Standard during a round drops `Decision` (§7.1 :442) |
| WR-03 | Warning | `apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/page.tsx:69-70, 225` | E-10: `?risks=withdrawn#risk-{id}` lands on Withdrawn without opening the sheet |
| WR-04 | Warning | `apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx:139-145`; `views-menu.tsx:217-219` | E-10: `Owners and dates` and `Acceptance` show no `Executive approver`, though the analyst read already serves it |
| WR-05 | Warning | `apps/csrm/src/features/risk-table/risk-detail-sheet.tsx:167-178, 488-499, 590-597` | Previous/Next and Alt+Arrow discard the form's unsaved input with no choice, and an open leave choice carries over to the next risk |
| WR-06 | Warning | `apps/csrm/src/features/contest-points/contest-marker.tsx:55-58` (used at `risk-detail-sheet.tsx:300`) | A contest marker in the sheet navigates to the Overview and silently drops the form's unsaved input |
| WR-07 | Warning | `apps/csrm/src/features/assessments/risk-editor.tsx:575-580` | `Take theirs` on the executive approver keeps the analyst's own approver, then saves it over theirs |
| WR-08 | Warning | `apps/csrm/src/features/assessments/risk-editor.tsx:553-560`; `apps/csrm/src/features/risks/risk-detail-editor.tsx:247-254` | A conflict line names a person or record it cannot resolve by its raw documentId |
| WR-09 | Warning | `apps/csrm/src/features/risk-table/risk-import-flow.tsx:219-227, 342` | After an import the record layout's `Risks ({n})` and header stay stale |
| WR-10 | Warning | `views-menu.tsx:267-302`; `risk-phone-surfaces.tsx:30-48`; `risk-table-actions-menu.tsx:102-117` | Dialogs and sheets with no Radix trigger drop focus to the page body on close (WCAG 2.4.3) |
| WR-11 | Warning | `apps/csrm/src/features/risk-table/risk-phone-surfaces.tsx:229-256` | Closing the phone `Add risk` sheet discards a typed new risk with no choice |
| WR-12 | Warning | `apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/import/page.tsx:33-59`; `(record)/layout.tsx:24-27` | No test proves the import route's gate and refusal parity, or the layout's gate before its read |
| WR-13 | Info | `apps/csrm/src/features/risk-table/risk-card-list.tsx:93-96` | `text-caption` is not a utility in this theme, so the phone card's lines 3 and 4 are not at caption size (unconfirmed by build) |
| WR-14 | Info | `apps/csrm/src/features/risk-table/risk-detail-sheet.tsx:591` | `aria-modal="true"` on the in-sheet leave choice, which is not modal |
| WR-15 | Info | `apps/csrm/src/features/risk-table/risk-detail-sheet.tsx:613-621`; `risk-card.tsx:400` | E-10: the sheet's History has no `Show in AI proposals`. Recommend adding it (on demand, no budget) |
| WR-16 | Info | `apps/csrm/src/features/risk-table/risk-table-actions-menu.tsx:93` | E-10: phones' assessment-wide AI acts. Recommend against adding them, but the loaded menu's trigger lacks `max-md:hidden` |
| WR-17 | Info | `apps/csrm/src/features/risk-table/risks-summary.tsx:126-128` | From 768px the residual figures are labelled in plain text, not with §1.2's §3.6 badge |
| WR-18 | Info | `apps/csrm/src/components/shell/capability-navigation.tsx:275-286` | `Skip to risks`: the comment says sub-routes, the code excludes them; it also shows on Risks states with no `#risks-grid` |
| WR-19 | Info | `apps/csrm/src/features/risk-table/views-menu.tsx:189-198` | Delete's Undo has no rejection handler |
| WR-20 | Info | `apps/csrm/src/features/assessments/released-assessment.tsx:952-961` | The participant grid shows a risk that is being prepared as blank cells, without the card's "still preparing" line |
| WR-21 | Info | `apps/csrm/src/features/risk-table/risk-table-header.tsx:54-66` | A resize drag never removes its listeners on `pointercancel` |
| WR-22 | Info | `apps/csrm/src/components/csrm/record-local-nav.tsx:22-37`; `(record)/page.tsx:65-70` | Comments and states that mislead: `Risks` is `aria-current="page"` on Import; "before any read" while the layout has read |

## Critical

### WR-01 (Critical): a newer page read moves a dirty field's base, so the sheet's save silently overwrites another analyst's newer value
- **File:** `apps/csrm/src/features/assessments/risk-editor.tsx:335-342, 442-455, 496-502, 319-328`. Related:
  - `apps/csrm/src/features/risk-table/risk-detail-sheet.tsx:179-182` (WR), which hands every new served risk to the card;
  - `apps/csrm/src/features/risk-table/risk-table.tsx:364-368, 1603-1614` (WG), which writes the address through `router.replace` on every sheet open and every Previous/Next, so the page re-reads each time.
- **Commit:** `30babb79` (18-15), the bases. It is made routine by `87c9f6b8` (18-16, the sheet re-reads on refresh) and by 18-16 decision 7 (address writes through the router).
- **Evidence:**
  - A newer served risk replaces the baseline outright:
    ```
    if (risk !== pageRisk) { setPageRisk(risk); setSavedRisk(risk); setReasons(reasonsOf(risk)); }
    const initial = savedRisk || mode === 'edit' ? selectedValues(savedRisk) : …
    ```
  - The in-place sync keeps a dirty field's typed value (`if (Object.is(next[field], previous[field]) || !Object.is(current[field], previous[field])) continue;`, :447-448), but `initial` has already moved to the newer value.
  - The base sent is that moved `initial`:
    ```
    const baseOf = (field) => { if (field in rebased) return rebased[field] ?? null;
      const value = field === 'executiveApprover' ? savedApprover?.documentId ?? null : field in initial ? initial[field] : savedFacts?.[field]; …
    ```
  - Sequence:
    1. Analyst A types into `Risk statement` (stored value S0).
    2. Analyst B saves S1.
    3. Any re-read reaches A's sheet: opening it, Next, adding a control, a decision, a contest act or a suggestion (`refresh` → `onChanged` → `router.refresh()`).
    4. A's field still shows A's text, but its base is now S1. A saves.
    5. Strapi's compare-and-set sees base S1 equal to the stored S1, accepts, and overwrites B's value. No `Keep mine` / `Take theirs` ever shows, and A never saw S1.
  - The executive approver has the same defect. `setSavedApprover(servedApprover)` (:324) moves the base, while `chosenApprover` keeps A's pick.
  - The same rerender resets the matrix picker's unsaved override reasons (`setReasons(reasonsOf(risk))`, :340). A typed reason is lost, and the save then sends the overridden rating without it.
  - No test covers a newer served risk arriving while a field is dirty. `risk-editor.test.tsx` :288 to :331 only test a conflict Strapi returns.
- **Impact:** Two analysts work on one assessment: a reviewer and the assigned analyst, or two analysts on one request. The sheet silently loses the newer write that D-14's bases exist to protect. That is data loss.
- **Fix:**
  - Keep each field's edited-from value apart from the last served value. When the sync skips a dirty field whose served value moved, record `editedFrom[field] = previous[field]` (once, at the first move). `baseOf` reads `rebased`, then `editedFrom`, then `initial`. A save then meets Strapi's per-field 409, and §3.5's `Keep mine` / `Take theirs` show.
  - Do the same for the approver: keep the approver the pick was made from.
  - Keep `reasons` for a stage whose reason differs from the last saved one; reset only the untouched ones.
  - This changes no contract, copy or pinned spec. `risk-editor.tsx` reaches the Risks route only through the sheet's `next/dynamic` chunk, so the route's first load does not grow. On the Overview it is form 15's editor budget; the change is a few lines.
- **Test that proves it:** in `apps/csrm/src/features/assessments/risk-editor.test.tsx`:
  1. Render edit mode with `riskStatement: 'S0'` and type `Mine`.
  2. Rerender with a new `risk` object whose `riskStatement` is `'S1'`.
  3. Press `Save risk`. Expect `updateRiskAction` to be called with `bases.riskStatement === 'S0'`. Today it gets `'S1'`, so the test is RED.

  Add a twin for `executiveApprover` and one for a picker-set override reason surviving the rerender.

## Warnings

### WR-02 (Warning): E-10, choosing Standard during a round drops `Decision`
- **File:** `apps/csrm/src/features/risk-table/views-menu.tsx:96-103` (`select`), :91, :108, :187 (`standardView` after a not-found or a delete), :307-311; `apps/csrm/src/features/risk-table/risk-phone-surfaces.tsx:150-153` (the phone view radio). Related:
  - `risk-table.tsx:1446-1451` (WG): the remembered view resolves through `module.resolveView` without round defaults;
  - `risk-table-view.ts:645-652` (WD/BI);
  - `(record)/risks/page.tsx:144-145`, the only caller of `withRoundDefaults`.
- **Commit:** `33c24476` (18-14), `88e2b21e` (18-18).
- **Evidence:**
  - The server applies the default once: `const opened = withRoundDefaults(stateFromAddress(address, views, offeredKeys), roundOpen);`.
  - The menu reads the bare built-in: `const parsed = view ? parseViewDefinition(view.definition, offeredKeys) : null; if (view && parsed) onSelect({ id: view.id, … definition: parsed … })`.
  - `standardView()` does the same, and so does the phone sheet's `module.resolveView(id, views, offeredKeys)`.
  - The table is given `mode={{ editable, reason: null }}` (`risks/page.tsx:210`), so no client module knows a round is open.
  - §7.1 (:442) says "While a round is open the `Decision` column is in the default columns". 18-18 decision 5 and finding 4 record the gap.
- **Impact:** Picking Standard, deleting the current view, or a view going missing during a response or acceptance round hides the column the round is about. `Reset view` then resets to the definition without `Decision`.
- **Fix:**
  - Have the page add a boolean to the server-built `initialView` (`roundDefaults: true`).
  - Pass it from `risk-table.tsx` to `ViewsMenu`, the phone filters sheet and the remembered-view path.
  - In those on-demand modules, wrap every built-in Standard they resolve with `withRoundDefaults` (or give `resolveView` an option).
  - First-load cost: one prop read in `risk-table.tsx`, likely tens of bytes against 793 left. Measure it under E-1 before the GREEN. If it doesn't fit, read the flag from the already-loaded `initialView` inside the on-demand modules instead.
  - No contract or copy change.
- **Test that proves it:** in `apps/csrm/src/features/risk-table/risk-table-modes.test.tsx`, open the grid with a round-open `initialView`, choose `View: Standard` → `Standard` from the menu, and expect the `Decision` column header still present. Add a twin in `risk-card-list.test.tsx` for the phone sheet's `View` radio.

### WR-03 (Warning): E-10, `?risks=withdrawn#risk-{id}` lands on Withdrawn without opening the sheet
- **File:** `apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/page.tsx:69-70`, inside the Suspense boundary at :225. Related: `risk-table-arrival.ts:112-118` (WD).
- **Commit:** `94ab42e4` (18-17 Task 3).
- **Evidence:**
  - The forward is `const forward = risksForwardHref(documentId, (await searchParams)?.risks); if (forward) redirect(forward);`.
  - It runs inside `<Suspense fallback={<AssessmentEditorSkeleton />}>` and under `[documentId]/loading.tsx`. The redirect is therefore streamed and done by the client router, which never sees the browser's fragment. `/risks?show=withdrawn` opens with no `#risk-{id}`.
  - 18-17 decision 25 records it. The Risks route already opens the sheet for a fragment-only card address, so only the forward loses it.
- **Impact:** Bookmarks and served notifications built in the old form open the Withdrawn list, not the risk.
- **Fix:**
  - On the Overview, after the gate and before the read, render a small client forwarder instead of `redirect()` when `risks=withdrawn`: `router.replace(\`${forward}${window.location.hash}\`)`.
  - Keep the server redirect for `?risks=awaiting`, which needs no fragment.
  - It runs before any read, as now, so parity is unchanged. It loads only on the Overview, so the Risks route's budget is untouched. No contract or copy change.
- **Test that proves it:** a unit test of the forwarder. With `window.location.hash = '#risk-r9'`, expect `router.replace('/app/review/assessments/a1/risks?show=withdrawn#risk-r9')`. Also extend the e2e `risk-table.spec.ts` arrival case to `goto(overview + '?risks=withdrawn#risk-{id}')` and expect the sheet's h2 `{risk number}`.

### WR-04 (Warning): E-10, `Owners and dates` and `Acceptance` show no `Executive approver`, though the analyst read serves it
- **File:** `apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx:139-145` (the offered keys the built-in views are read against); `views-menu.tsx:217-219`; `risk-table-export.tsx:53` (`pageColumns` are the grid's offered columns, so the export cannot offer it either). Related, where the change lands:
  - `risk-table-columns.ts` (WD), which has no `executiveApprover` column;
  - `risk-table-view.ts:437-451` (the view definitions name it);
  - lane BS for what Strapi serves.
- **Commit:** `33c24476` (18-14).
- **Evidence:**
  - `BUILT_IN_VIEWS` lists `'executiveApprover'` for both views, but `riskTableColumns` defines no such column, so `parseViewDefinition(…, offeredKeys)` drops it.
  - 18-14 decision 11 says "the analyst read the grid uses does not serve it yet". That is **disputed**. The contract's `AnalystRiskDetail.executiveApprover` is `ActiveUserSummary | null`. The web already parses it on every analyst risk (`assessment-server-schema.ts:372`, `executiveApprover: reviewPersonSchema.nullable()`, inside `analystRiskAcceptanceShape`). `risk-table-actions-menu.tsx:70` already reads `risk.executiveApprover` from the same `assessment.risks` the grid is built from.
- **Impact:** §5.2's two built-in views (:400, :401) lack a column the spec names, and the Acceptance view hides who approves. Exports of those views cannot include it.
- **What the web needs:** a read-only person column `executiveApprover` (header `Executive approver`), displayed from `row.executiveApprover?.displayName` (an object, not an id in `lookups`). `riskTableRowFromRisk` (view module) needs the same value for sort and filter (`Is empty`, the people checklist). The grid keeps it read-only: `risk-table-domain.ts:622` already skips it in the change set, and its eligibility belongs to the sheet's approver field.
- **Fix:**
  - **No contract change**: no G-6 amendment is needed, because the field is served.
  - Budget: `risk-table-columns.ts` is on the Risks route's first load, so the column definition grows it. Measure it under E-1. If it doesn't fit in the 793 bytes, it is a D-24 stop. The fallback is to build this column in the on-demand view module and add it to `columns` only once that module loads (it loads for any view change, or for an address naming one of these views).
- **Test that proves it:** in `risk-table-views.test.tsx`, choose `Owners and dates` and expect a `columnheader` `Executive approver` with the served name in its cell. In `risk-table-columns.test.ts`, expect `executiveApprover` among the analyst's offered keys.

### WR-05 (Warning): Previous/Next discard the form's unsaved input with no choice
- **File:** `apps/csrm/src/features/risk-table/risk-detail-sheet.tsx:167-178, 488-499, 590-597`.
- **Commit:** `14204f5f` (18-15).
- **Evidence:**
  - On navigation the sheet resets: `if (shownRisk !== riskId) { setShownRisk(riskId); setData(null); … setUnsaved(false); … }`.
  - `data === null` renders `body = late ? <Skeleton…/> : null`, so `RiskCard` and its `RiskEditor` unmount and the typed values are gone. Edit mode keeps no session draft (`risk-editor.tsx:401`: the leave guard is create mode only).
  - The `Next risk` button and the document-level Alt+ArrowDown handler call `onNavigate` with no `unsaved` check.
  - `leaving` is not reset in that block. If the leave choice is open and the analyst presses Next, `Leave {new risk} without saving?` shows for a risk with nothing unsaved.
  - 18-15 decision 7 ("`Previous risk` and `Next risk` do not ask (§6 names closing only)") is **disputed**. §6 says every per-risk surface is "unchanged in behaviour", and 10 §6.3's rule exists so typed input is never lost silently. Moving to another risk unmounts the form just as closing does.
- **Impact:** An analyst who edits a field and presses Next, or Alt+ArrowDown from a button, loses the edit without warning.
- **Fix:** route Previous/Next through the same choice. If `unsaved`, set `leaving` with the target risk and show `Leave {risk number} without saving?` with `Discard changes` (then navigate) and `Keep editing`. Clear `leaving` in the reset block. No new words: this is amendment 12's choice. The sheet is on demand, so there is no budget effect.
- **Test that proves it:** in `risk-detail-sheet.test.tsx`, type into `Risk statement`, press `Next risk`, and expect the alertdialog with `Keep editing` focused and `onNavigate` not called. `Discard changes` then calls it.

### WR-06 (Warning): a contest marker in the sheet navigates away and silently drops the form's input
- **File:** `apps/csrm/src/features/contest-points/contest-marker.tsx:55-58`, rendered beside the form's field labels by `risk-detail-sheet.tsx:296-301` (`panelPath={…Overview…}`).
- **Commit:** `94ab42e4` (18-17).
- **Evidence:**
  - The marker navigates directly: `if (panelPath && panelPath !== pathname) { router.push(\`${panelPath}${search}#contest-points\`); return; }`.
  - The push unmounts the Risks route and its sheet. The sheet's leave choice (`close`, :501-508) runs only on Radix `onOpenChange`, and nothing guards a `router.push`.
  - In the sheet's editable form, `contestFieldMarker` sits in each field's label row (`risk-editor.tsx` `contestSlot`), right where the analyst is typing.
  - 18-17 decision 27 holds for the history entry, but not for unsaved input.
- **Impact:** During a round with points open, an analyst answering a point clicks the marker next to the field they are editing, and the edit is lost.
- **Fix:** have the sheet pass the marker an `onBeforeNavigate` (or wrap its `contestFieldMarker`) that, while `unsaved`, opens the leave choice and pushes only after `Discard changes`. No new words, and the sheet is on demand.
- **Test that proves it:** in `risk-detail-sheet.test.tsx`, type into a field that has a marker, press the marker, and expect the alertdialog and no `router.push`.

### WR-07 (Warning): `Take theirs` on the executive approver keeps the analyst's own approver
- **File:** `apps/csrm/src/features/assessments/risk-editor.tsx:575-580`.
- **Commit:** `30babb79` (18-15).
- **Evidence:**
  - The settle code: `if (take && stage) setReasons(…); else if (take && field !== 'executiveApprover') setValue(…); setRebased((current) => ({ ...current, [field]: conflict.current }));`.
  - For the approver, `Take theirs` only rebases. `chosenApprover` stays the analyst's pick, so `approverChanged` stays true.
  - The next `Save risk` sends that pick with base = theirs, and Strapi accepts it over theirs.
  - 18-15 decision 10 ("`Take theirs` on the executive approver keeps the field's picker as it is and only rebases") is **disputed**: the button does what `Keep mine` does.
- **Impact:** An analyst who chooses to take a colleague's approver overwrites it on the next save.
- **Fix:** on `Take theirs` for `executiveApprover`, set both `chosenApprover` and `savedApprover` to `conflict.current ? { documentId, displayName: shownValue(...) } : null`, so the pick matches theirs and `approverChanged` is false. If the name is unknown, re-read the page first (see WR-08).
- **Test that proves it:** in `risk-editor.test.tsx`, return a `RISK_CHANGES_CONFLICT` on `executiveApprover`, press `Take theirs`, press Save, and expect no `executiveApprover` in the sent values (or the field showing theirs).

### WR-08 (Warning): a conflict line names an unresolved person or record by its raw documentId
- **File:** `apps/csrm/src/features/assessments/risk-editor.tsx:553-560`; `apps/csrm/src/features/risks/risk-detail-editor.tsx:247-254`.
- **Commit:** `30babb79` (18-15).
- **Evidence:**
  - The sheet's editor falls back to the stored id: `if (field === 'riskOwner' || …) return options.users.find(…)?.displayName ?? selectedOwners[text]?.displayName ?? text;` and `options.relationLabels[text] ?? text`.
  - The Register editor does the same: `selectedOwners[text]?.displayName ?? text`, `… ? selectedRelations[field]!.name : text`.
  - A colleague's newly chosen owner, approver, system or asset is not in the page's `ownerLabels` or labels, so `Theirs:` shows the IdamBox User or record documentId.
  - 18-15 decision 10's "else by its stored value" is **disputed**: the stored value of a person field is an id. The editor's own rule is "no editor ever shows an id" (`(record)/page.tsx:76-79`, D-34).
- **Impact:** User-facing copy shows an internal identifier (X-56, design direction's voice).
- **Fix:** on a `RISK_CHANGES_CONFLICT`, read the page again (the sheet's `onChanged(undefined)`, the Register's refresh) and resolve names from the refreshed `ownerLabels` and relation labels. Until a name is known, show the field as changed by `{changedBy}` without a value, which needs no new words, rather than the id. Do this together with WR-01's fix, so the refresh cannot move the base.
- **Test that proves it:** in `risk-editor.test.tsx` and `risk-details.test.tsx`, return a conflict on `riskOwner` with `current: 'u-unknown'`, and expect the line not to contain `u-unknown`.

### WR-09 (Warning): after an import the record layout's `Risks ({n})` and header stay stale
- **File:** `apps/csrm/src/features/risk-table/risk-import-flow.tsx:219-227` (success), :342 (`Open risks` is a plain `Link`).
- **Commit:** `3c20a59e` (18-19).
- **Evidence:**
  - On success the flow does `setResult(response.data); … move(5); toast.success(…)`, with no `router.refresh()`.
  - The `(record)` layout renders `Risks (${countFormat.format(activeRisks)})` and the header from its own read (`layout.tsx:26-37`). Next keeps a shared layout's render across its child routes, so the client navigation to Risks re-renders only the page segment.
- **Impact:** After importing new risks, the local navigation keeps the old count (and the header's served status) until a reload. That contradicts the grid below it.
- **Fix:** call `router.refresh()` after a successful commit, before or with `move(5)`. The import route is outside the Risks budget (259 KB of 300 KB).
- **Test that proves it:** in `risk-import-flow.test.tsx`, mock `useRouter`, commit, and expect `refresh` to have been called once.

### WR-10 (Warning): dialogs and sheets with no trigger drop focus to the page body on close
- **File:**
  - `apps/csrm/src/features/risk-table/views-menu.tsx:267-302` (`Save as new view` and `Rename view`, opened from menu items);
  - `apps/csrm/src/features/risk-table/risk-phone-surfaces.tsx:30-48` (`PhoneSheet`: `Filters and sort` and `Add risk`);
  - `apps/csrm/src/features/risk-table/risk-table-actions-menu.tsx:102-117` (`Suggest more risks`).
- **Commit:** `33c24476` (18-14), `d6de88d8` (18-18), `3eee86ca` (18-15).
- **Evidence:**
  - None of these renders a `Dialog.Trigger`, and none passes `onCloseAutoFocus`.
  - Radix Dialog 1.1.23's modal content does `onCloseAutoFocus: composeEventHandlers(props.onCloseAutoFocus, (event) => { event.preventDefault(); context.triggerRef.current?.focus(); })` (`@radix-ui/react-dialog/dist/index.mjs:154-156`). With no trigger, focus is left on `body`, both on close and when the parent unmounts the sheet.
  - The detail sheet and the shortcuts dialog handle this themselves (`returnFocusTo`); these do not.
- **Impact:** A keyboard or screen-reader user who saves a view, applies `Show {n} risks` or closes `Add risk` is sent to the top of the document (WCAG 2.4.3). The Accessibility contract fails at both widths.
- **Fix:** pass `onCloseAutoFocus={(event) => { event.preventDefault(); opener.current?.focus(); }}`, with the opener recorded at the press: the views pill, `Filters and sort`, `More`, and `More risk actions`. Every module here loads on demand, so there is no budget effect.
- **Test that proves it:** in `risk-table-views.test.tsx`, save a new view and expect focus on `View: {name}`. In `risk-card-list.test.tsx`, apply `Show {n} risks` and expect focus on `Filters and sort`.

### WR-11 (Warning): closing the phone `Add risk` sheet discards the typed new risk with no choice
- **File:** `apps/csrm/src/features/risk-table/risk-phone-surfaces.tsx:229-256` (and `PhoneSheet`'s `onOpenChange`, :32).
- **Commit:** `d6de88d8` (18-18).
- **Evidence:**
  - `<PhoneSheet onClose={onClose} … title="Add risk"><RiskEditor … mode="create" onDiscard={onClose} … />` passes no `draft`. `Close`, Escape or the overlay unmount the form at once.
  - The editor's `useLeaveGuard(mode === 'create' && holdsInput(values), …)` guards only shell links, not this close.
  - 18-18 decision 19 revived create mode without the choice the detail sheet has.
- **Impact:** A phone analyst who closes the sheet by mistake loses the whole new risk.
- **Fix:** while `holdsInput`, ask with 16's existing `newRiskLeaveCopy` (the same words `useLeaveGuard` uses) before closing. Alternatively keep a session draft, as the old Add Risk form did. No new words if `newRiskLeaveCopy` is reused. The module loads on demand.
- **Test that proves it:** in `risk-card-list.test.tsx`, open `Add risk`, type a statement, press `Close`, and expect the choice, with the sheet still open.

### WR-12 (Warning): no test proves the import route's gate and refusal parity, or the layout's gate before its read
- **File:** `apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/import/page.tsx:33-59`; `(record)/layout.tsx:24-27`.
- **Commit:** `3c20a59e` (18-19), `3f1d98ea` (18-17).
- **Evidence:**
  - `analyst-route-gate.test.tsx` covers the Overview (:365-389) and Risks (:409-462).
  - For the import route, `grep` finds no unit test naming `RiskImportPage` or `risks/import/page`. The e2e suites only measure the route (`performance.spec.ts:153`) or open it as an analyst (`risk-table.spec.ts:1639`).
  - No test renders `AssessmentRecordLayout` for a refused viewer to prove it reads nothing.
  - The code is right today: the gate comes first and the read comes after it. But a regression in the import route's order would pass the suite.
- **Impact:** A Requestor-reachable route has no refusal test. The brief and AGENTS.md ("add automated tests with every material workflow") require one.
- **Fix:** add the missing cases to `analyst-route-gate.test.tsx`:
  - the import page and its `generateMetadata` for a Requestor and a no-session viewer: the static title, the permission state, and `readAnalystAssessmentRecord` not called;
  - an analyst refused 403 or missing 404;
  - the read-only blocked line;
  - the layout for a refused viewer: `children` returned and no read.

  Tests only, no product change.
- **Test that proves it:** the cases above. Each is RED if the gate is moved after the read.

## Info

### WR-13 (Info): `text-caption` is not a utility in this theme (unconfirmed by build)
- **File:** `apps/csrm/src/features/risk-table/risk-card-list.tsx:93-96`. **Commit:** `d6de88d8` (18-18).
- **Evidence:** `className="text-caption text-foreground-secondary"`. No `--text-caption` is defined in `@theme` (`packages/design-tokens/semantic.css`, `bproton.css`, `apps/csrm/app/globals.css`), and no `@utility text-caption` exists. The project writes the caption size as `text-xs` (`export-dialog.tsx`, `views-menu.tsx:241`).
- **Impact:** §11's line 3 (`--text-caption`) and line 4 render at the inherited body size.
- **Fix:** `text-xs`. On demand, so there is no budget effect. Verify with a computed-style check in the phone e2e.

### WR-14 (Info): `aria-modal="true"` on the in-sheet leave choice, which is not modal
- **File:** `apps/csrm/src/features/risk-table/risk-detail-sheet.tsx:591`. **Commit:** `14204f5f` (18-15).
- **Evidence and fix:** the `role="alertdialog"` region is inline and traps nothing. The sheet's fields and `Save` stay operable, so `aria-modal` misstates the state to assistive technology (4.1.2). Drop `aria-modal`, or make the region modal (trap focus, `inert` the body).

### WR-15 (Info): E-10, the sheet's History has no `Show in AI proposals`. Recommendation: add it
- **File:** `apps/csrm/src/features/risk-table/risk-detail-sheet.tsx:613-621` (`<RiskHistoryDialog …>` gets no `proposalHref`); `apps/csrm/src/features/assessments/risk-card.tsx:400` (its comment still says the card's history exists "so `Show in AI proposals` can close it (FE3-07)").
- **Recommendation: for.**
  - §6 says every per-risk surface is "unchanged in behaviour", and 16 §8 shows the link while the proposal is listed.
  - The sheet already reads the proposals (`data.proposals`, its runs and items). It can pass `proposalHref={(event) => listed(event.aiRunId) ? \`/app/review/assessments/${id}#ai-proposal-${runId}-${itemKey}\` : null}`, a cross-route link to the Overview's anchors, which the AI section lands on.
  - It lives in the sheet's on-demand chunk, so it adds nothing to the Risks route's first load. It needs no new words and no contract change.
  - Test: in `risk-detail-sheet.test.tsx`, a history event with a listed run shows `Show in AI proposals` linking to the Overview's anchor. Update the stale comment.

### WR-16 (Info): E-10, phones' assessment-wide AI acts. Recommendation: against adding them; fix the loaded trigger
- **File:** `apps/csrm/src/features/risk-table/risk-table-actions-menu.tsx:93`.
- **Recommendation: against** adding `Suggest more risks`, `Set one risk owner`, `Set one executive approver` and `Reassess residual risk for all` to phones' `More`:
  - §11 lists `More` as `Add risk` and `Import` exactly;
  - the Overview, which stacks on phones (§11 "Overview stacks"), offers all four at every width (the AI proposals section and the participants section);
  - adding them would need a UI-SPEC amendment.
- **Defect:** the pill is `max-md:hidden` (`risk-table.tsx:164`), but the loaded menu's trigger is `className="rounded-full"`, with no `max-md:hidden`. Once loaded at desktop width, the menu shows at phone width after a resize or rotation. Add `max-md:hidden` there. It is on demand, so there is no budget effect.

### WR-17 (Info): from 768px the residual figures are labelled in plain text, not with the §3.6 badge
- **File:** `apps/csrm/src/features/risk-table/risks-summary.tsx:126-128`. **Commit:** `d58381b4` (18-17).
- **Evidence:** `<KpiTile caption={figure.label} …>` shows `Critical` and the other ratings as plain text. §1.2 says the residual figures are "each with its §3.6 badge as the label". Only the phone list (:136) shows the badge. 18-17 decision 7 changed this without an amendment.
- **Fix:** render the badge in the tile (KpiTile taking a node), or record the deviation as an amendment.

### WR-18 (Info): `Skip to risks`: the comment and the code disagree, and the link shows where there is no target
- **File:** `apps/csrm/src/components/shell/capability-navigation.tsx:275-286`. **Commit:** `88e2b21e`, `3c20a59e`.
- **Evidence:**
  - The comment says "on the Risks route and its sub-routes", but `/^\/app\/review\/assessments\/[^/]+\/risks\/?$/` excludes `/risks/import`. The code's behaviour is the right one; the comment is wrong.
  - The link also renders on the Risks route's permission, not-found and error states, where `#risks-grid` doesn't exist, so it lands nowhere.
- **Fix:** correct the comment. Optionally hide the link when `#risks-grid` is absent.

### WR-19 (Info): delete's Undo has no rejection handler
- **File:** `apps/csrm/src/features/risk-table/views-menu.tsx:189-198`. **Commit:** `33c24476`.
- **Evidence and fix:** `void createSavedViewAction(…).then((again) => …)` has no rejection branch, so a transport failure is an unhandled rejection and no toast shows. Add `.catch(() => toast.error(savedViewRefusal({ case: 'retryable' }).body))`, reusing X4's existing retryable sentence.

### WR-20 (Info): the participant grid shows a risk being prepared as blank cells
- **File:** `apps/csrm/src/features/assessments/released-assessment.tsx:952-961` (`risks={shown}`). **Commit:** `d6de88d8`/`88e2b21e` (18-18).
- **Evidence:** Strapi masks a `beingPrepared` risk to `{ documentId, riskNumber }` (`phase-17-participant-read.md` :46). Its card says "The Security Analyst is still preparing this risk", but its grid row reads `Not set` in every cell, as though the analyst had set nothing.
- **Fix:** give the row a status line, or show the card's approved sentence in its statement cell. No new words.

### WR-21 (Info): a resize drag never removes its listeners on `pointercancel`
- **File:** `apps/csrm/src/features/risk-table/risk-table-header.tsx:54-66`.
- **Evidence and fix:** `end` is attached to `pointerup` only. A cancelled pointer (touch scroll, focus loss) leaves `pointermove` attached, and later moves resize the column. Listen to `pointercancel` and `lostpointercapture` too.

### WR-22 (Info): comments and states that mislead
- `apps/csrm/src/components/csrm/record-local-nav.tsx:22-37`: on `/risks/import`, `useSelectedLayoutSegment()` is `risks`, so `Risks` carries `aria-current="page"` on a different page. Use `aria-current="true"` (location) for a sub-route.
- `(record)/page.tsx:65-70` and the 18-17 decision 25 wording: the forward is after the gate but not "before any read". The `(record)` layout has already awaited `readAnalystAssessmentRecord`. Parity is unaffected, because the gate runs first in both, but the comment is false.

## Review notes and rulings

**E-10 items (WR):**
- Standard drops `Decision` during a round: **confirmed defect**, WR-02. 18-12 decision 34 and 18-18 decision 5 **do not hold** for the menu, phone, delete and not-found paths.
- `?risks=withdrawn#risk-{id}`: **confirmed defect**, WR-03. 18-17 decision 25 **does not hold**. The fix needs no contract change and adds nothing to the Risks budget.
- The missing `Executive approver` column: **gap**, WR-04. The web needs one read-only person column read from `AnalystRiskDetail.executiveApprover`, which the analyst read **already serves**, so it is not a contract change. It does touch the Risks route's first load (`risk-table-columns.ts`): measure it, and use the on-demand fallback if it doesn't fit. 18-14 decision 11 is **disputed**.
- The sheet's `Show in AI proposals`: recommend **for**, WR-15.
- Phones' assessment-wide AI acts: recommend **against** (§11 and the Overview cover them), WR-16, with the trigger fix.
- WD's §9.2 singular site: `risk-table-export.tsx:51` passes `note: riskTableUnsavedExportNote(unsaved)`, built in WD's `risk-table-export-copy.ts:21-22`. No unit test pins the note; only `e2e/risk-table.spec.ts` does.

**Executor decisions:**
- **18-14:**
  - Decision 1 holds.
  - Decision 4 is superseded: since 18-16 decision 7, every address write goes through `router.replace`, so each view change and each sheet open re-reads the page. That re-read feeds WR-01.
  - Decision 9 holds.
  - Decision 11 is disputed (WR-04).
  - Decision 16 holds.
- **18-15:**
  - Decisions 2, 3, 4, 5, 8, 9, 11 and 12 hold. On decision 4, the loaded trigger lacks `max-md:hidden` (WR-16).
  - Decision 7 is disputed (WR-05).
  - Decision 10 is disputed (WR-07, WR-08).
- **18-16:**
  - Decisions 8, 10 and 15 hold.
  - Decision 7 holds as a rule, but it makes WR-01 routine.
- **18-17:**
  - Decisions 1 to 6, 8 to 10, 12 to 14, 22 to 24 and 26 to 31 hold. Decision 24's polling form is right: a Next `Link` always prevents the default.
  - Decision 7 is noted in WR-17.
  - Decision 25 does not hold (WR-03).
  - Decision 27 holds for the history entry, but drops input (WR-06).
  - Findings 1 (closed by 18-18's banner) and 3 (create mode revived by 18-18 decision 19) are resolved. Finding 2 is WR-15.
- **18-18:**
  - Decisions 2, 3, 4, 7 to 13, 15, 16, 18, 20, 21 and 22 hold. On decision 16, see WR-18. On decision 20, two controls are labelled `Sort` (the select and the direction group). The words are approved, but the names are ambiguous to assistive technology.
  - Decision 5 does not hold (WR-02).
  - Decision 17 is superseded by 18-19.
  - Decision 19 holds, but its close drops input (WR-11).
  - Findings 1 and 3 hold. Finding 4 is WR-02, finding 5 is WR-16, and finding 6 was carried to 18-19.
- **18-19:**
  - Decisions 1 to 6 and 8 to 10 hold.
  - Findings 1 and 2 are noted. Finding 3 is WD's (site named above).

**Cross-cutting checks:**
- **Refusal parity:** holds in the code.
  - The Overview (`page.tsx:63`), Risks (`risks/page.tsx:77`), import (`import/page.tsx:53`) and every `generateMetadata` gate on `canViewerReviewAssessments()` before any read.
  - The `?risks=` forward comes after the gate.
  - A refused viewer's layout returns `children` without reading (`layout.tsx:24`).
  - A 404 is `notFound()`, the same for a real and a missing id.
  - The test gap is WR-12.
- **Requestor isolation:** holds.
  - The participant grid reads only the page's own projection, filtered to `PARTICIPANT_COLUMN_KEYS`, with no `aiValuesToConfirm` and no export.
  - The memory keys use the opaque draft owner key.
- **AI stays advisory:** holds.
  - `Suggest more risks` and `Reassess residual risk for all` are human-pressed requests.
  - `Confirm AI values` is a human act.
  - The sheet's AI suggestions are decided by the analyst's press.
  - Nothing in these files accepts or releases on anyone's behalf.
- **Authorisation in Strapi:** holds. No file branches on the auth mode. Hidden controls (`Import` only while editable, `More risk actions`) are courtesies; Strapi re-runs the guard.
- **Budget (793 bytes):**
  - Only WR-02 (one prop) and WR-04 (one column) touch the Risks route's first load. Both must be measured, and each has an on-demand fallback.
  - Every other fix is in an on-demand chunk (sheet, views menu, phone surfaces, actions menu), on the Overview, or on the import route.

## Checked and sound

- **The gated layout** (`(record)/layout.tsx:23-45`): one React-`cache` read shared with the titles (`assessment-record.ts:15`). `Risks ({n})` counts the active risks only. The layout imports no editor or card module.
- **The Risks page** (`risks/page.tsx:75-107`):
  - The gate comes first, then 404 → not-found, 403 → the permission state, and other errors → amendment 9's error state.
  - A failed lookup read stops the grid with the framed states rather than showing `Not set` for a set value.
  - `mode` comes from the server's `riskTableMode`.
- **The import route** (`import/page.tsx`): the gate comes first, and amendment 7's `{n} import | IdamBox CSRM` title is set. While read-only it shows X3's or X1's line with `Open risks` and no file field.
- **The banner** (`risk-table-banner.tsx`): each reason's first line comes from the earlier contracts, under §7.1's second line, with `Go to round {n}` only for an acceptance round. It renders on the server.
- **The views menu** (`views-menu.tsx`):
  - The groups, the `Share2` icon and the owner caption are right.
  - The actions show only where they apply. Another analyst's shared view offers `Save as new view` and not `Update`, `Rename`, `Share` or `Delete`. `Save as new view` is hidden at 50 own views.
  - Name clashes are checked case-folded before sending. A 404 drops the view and shows Standard. The dialog is 480px (`dialog.tsx:65`), and the share switch is off by default.
- **The detail sheet:**
  - The on-open read is narrowed server-side.
  - W-5's single warning toast has a fixed id.
  - The held form: amendment-correct copy, the fieldset disabled while held, and the `Discard changes to {n}` Undo guarded by identity.
  - The close choice: `Keep editing` has initial focus, and `Discard changes` closes.
  - Toasts portal into the sheet. Alt+Arrow is ignored from fields and lists.
- **`use-hash-landing.ts:68-89`:** a prevented same-page click lands only after the router moves the URL (within 2 s), so a handler that prevents and never moves lands nowhere. The listeners are cleaned up.
- **`risks-summary.tsx`:**
  - Each figure is counted with `applyRiskTableView` over the same rows and links through the same address form, so a figure equals its filtered total.
  - A zero is plain text, and a column the route doesn't offer is never linked.
  - The unsaved line shows only for an editable table with a known owner key.
- **The participant grid:** the projection columns only; the number link lands on the card's h3; Enter follows it inside the grid; amendment 14's roll-up marker; `Show as table` with `aria-pressed`, absent below 768px and only on request (amendment 5).
- **The export** (`risk-table-export.tsx`, `export-button.tsx` `openOnMount`):
  - The placeholder press loads the code and opens once.
  - `viewName` is sent only while the view is unmodified, and new rows are left out of the total.
  - `ExportDialog`'s `note` and `pageColumns` are additive.
  - A stored list choice can only narrow the vocabulary's keys (T-18-70).
- **Review lists' column chooser** (§5.4, amendment 6): Requests offers `Assigned to` checked; Assigned to me doesn't offer it; each list has its own `COLUMN_CHOICE_LISTS` key.
- **Files list on demand** (E-6, `files-list.tsx`): `DataTable` comes through `next/dynamic` with a column-true loading state, and a list with no files never loads it (`files-list-on-demand.test.tsx`).
- **Withdraw form plural copy** (`withdraw-risk-form.tsx`): amendment 18's words, sentence for sentence. One risk keeps 16's copy, and a reason is required before the plural act is offered.
- **The keyboard shortcuts dialog:** §2.5's rows in table form with row headers, `⌘` on Apple devices via `useSyncExternalStore` (no hydration mismatch), focus returned to its opener, and 480px.
- **Link rewrites to `riskSheetHref`:** the peer approval, review panel, AI proposals, history timeline and Register withdrawn notice. The participant keeps `participantRiskCardHref`.
- **Semantic tokens:** no hex or brand colour in any reviewed product file. The only finding is the undefined `text-caption` utility (WR-13).

---

_Reviewed: 2026-11-22_
_Reviewer: Claude (gsd-code-reviewer), lane WR_
_Depth: deep_

## End-to-end tests and docs lane (TE)

Scope: the e2e specs as changed (order independence, personas left clean), W-1 and W-4's retired and moved cases against their covers, `COVERAGE.md`, `docs/contract-gaps/*`, `docs/design/*`, `docs/security/*` and the csrm seeds.

### Phase 18 code review, lane TE: end-to-end tests and docs

Scope: the 33 files of `lane-TE-files.txt`, at deep depth, over `git diff b33e46cb 6a5b9f1f`.
- **Read in full at HEAD:** `apps/csrm/e2e/risk-table.spec.ts` (1,799 lines), `risk-table-performance.spec.ts`, `helpers/risk-table-fixtures.ts` and `helpers/clipboard.ts`.
- **Read as diffs, with their context:** the moved journeys (`risk-curation`, `ai-context-provenance`, `review-and-acceptance`, `contest-points`, `notification-centre`, `risk-owner-journey`, `assessment-release-workflow`, `response-stage`, `accessibility`, `exports-and-imports`, `performance`, `production-hardening`, `assessment-navigation-lifecycle`), `helpers/assessment-release.ts`, `helpers/response-journey.ts`, the two seeds and `requestor-performance-seed.test.ts`.
- **Docs:** every contract-gap amendment, `docs/design/csrm-design-direction.md` and `docs/security/phase-08-residual-risks.md`.
- **Plans:** 18-05, 18-11 to 18-19 (`88cf9198`, `cc3abb05`, `33c24476`, `5a5913ba`, `601b5f73`, `3b3b78c0`, `f19cf8ac`, `94ab42e4`, `d6de88d8`, `3c20a59e`, `37a4864b` and their siblings).
- **Cross-checks:**
  - the paste handler in `risk-table.tsx` and `risk-table-clipboard-ui.tsx`, and `data-grid.tsx`'s phone hiding;
  - the saved-views record and its routes;
  - `playwright.config.ts`, `journey-guards.ts` and the showcase;
  - W-1 items 1 and 2 against the base spec;
  - every retired W-4 case's named cover in lane WR's test files, plus `contest-acts.test.tsx`, `risk-card.test.tsx`, `risk-table-domain.test.ts` and `risk-detail-sheet.test.tsx`;
  - X-53 to X-61 word by word against the UI-SPEC's table (:686 to :694);
  - spot-checks of the Phase 16 and 17.2 amendments against `risk-history-changes.ts`, `risk-history.ts` and `contest-targets.ts`.

Verdict: the moved journeys are faithful and careful, and W-1 items 1 and 2 hold. The risk table spec is thorough and mostly asserts what it claims. Four defects need fixing before close:
- **Phones' no-paste rule (§11):** no test can fail on it. One check pastes where the handler never reaches the width gate. The other looks for a dialog name that never exists.
- **A saved view left behind:** the views case saves a fixed-name view on Bob's account and never removes it. A CI retry fails on `SAVED_VIEW_NAME_TAKEN`, and the view stays in Bob's `Your views` for every later spec, the mobile project included.
- **The export note:** the export-note case pins the singular copy that amendment 19 corrects, so E-10's test-first fix starts by changing this assertion.
- **W-4:** three retired cases name covers that do not assert the retired behaviour.

No Critical finding. `playwright.config.ts`, the pinned specs, `journey-guards.ts`, `strapi-api.ts` and the showcase are unchanged.

## Findings index

| ID | Severity | File:line | Title |
| --- | --- | --- | --- |
| TE-01 | Warning | `apps/csrm/e2e/risk-table.spec.ts:713-716`, `:1563-1564` | Phones' "no paste below 768px" has no test that can fail |
| TE-02 | Warning | `apps/csrm/e2e/risk-table.spec.ts:946-954` | The views case leaves a fixed-name saved view on Bob's account: retry-unsafe, and a persona left dirty |
| TE-03 | Warning | `apps/csrm/e2e/risk-table.spec.ts:1728` | The export-note case pins the singular copy amendment 19 corrects |
| TE-04 | Warning | W-4 map; `apps/csrm/src/features/assessments/assessment-editor.test.tsx:1290`, `:1493`, `:2372` | Three W-4 retirements name covers that do not assert the retired behaviour |
| TE-05 | Info | `apps/csrm/e2e/risk-table.spec.ts:1420-1432` | The e2e refusal probes reach none of Phase 18's endpoints |
| TE-06 | Info | `apps/csrm/e2e/helpers/assessment-release.ts:139-152` | `riskRowsOf` reads whatever view the Risks route shows, not "the table's default order" |
| TE-07 | Info | `apps/csrm/e2e/helpers/risk-table-fixtures.ts:150`, `:174` | The fixture's count check is wrong for `add` without `withdrawDraftRisks` |
| TE-08 | Info | `apps/csrm/e2e/helpers/risk-table-fixtures.ts:343` | `writeXlsx` addresses cells wrongly past column Z |
| TE-09 | Info | `docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md` (Affected Workstreams, `demo`) | The showcase disclosure names :125 only; :138 to :151 breaks too |
| TE-10 | Info | `docs/security/phase-08-residual-risks.md` (R-08-37) | R-08-37 does not record Phase 18's PostgreSQL-only owner lock |
| TE-11 | Info | `apps/csrm/src/features/risk-table/risk-sheet-cards.test.tsx:606` | A moved case's title claims a warning it no longer asserts |

## Critical

None.

## Warnings

### TE-01 (Warning): Phones' "no paste below 768px" has no test that can fail
- **File:** `apps/csrm/e2e/risk-table.spec.ts:713-716` and `:1563-1564`. Related: `apps/csrm/src/features/risk-table/risk-table.tsx:607-611` and `risk-table-clipboard-ui.tsx:166-169` (lane WG/WR), `apps/csrm/src/components/csrm/data-grid.tsx:337-348`.
- **Commit:** `88cf9198` (18-13), `d6de88d8` (18-18).
- **Evidence:**
  - The paste listener is on `document` and returns first unless focus is on a grid cell. In `risk-table.tsx:608-609`: `const cell = document.activeElement; if (!cell?.hasAttribute('data-grid-cell') || !rootRef.current?.contains(cell)) return;`. Only after that does `openPaste` check the width (`risk-table-clipboard-ui.tsx:169`: `if (… !window.matchMedia(MIN_PASTE_WIDTH).matches) return;`).
  - Below 768px the grid's scroller is `hidden md:block` (`data-grid.tsx:348`), so no cell can hold focus at 375. At :709 `Cancel paste` hands focus to the active cell (`focusActiveCell`), which is now `display: none`. At :714 the spec dispatches the paste at `main(page)`, not at a cell. The handler leaves at its focus check whether or not the width gate exists.
  - :716 `await expect(preview(page)).toHaveCount(0)` therefore passes with `MIN_PASTE_WIDTH` deleted. No assertion before the paste shows where focus is.
  - The phones describe asserts `page.getByRole('dialog', { name: 'Paste preview' })` and `getByRole('button', { name: 'Apply paste' })` with count 0 (:1563-1564), after no paste at all.
    - The preview is named `Paste {r} rows by {c} columns` (:619), so the first locator can never match.
    - `Apply paste` exists only inside that dialog.
    - The describe's comment says "there is no grid and no paste" (:1506).
  - No unit test stubs `matchMedia` for `(min-width: 768px)`. A grep of `features/risk-table/*.test.*` finds only `risk-sheet-cards.test.tsx:831`'s `(max-width: 767px)`.
- **Impact:** if a later change drops the width gate, or moves the paste listener, phones could open a paste preview. That breaks 18-UI-SPEC §11, and no test catches it.
- **Fix:** test-only, with no product change, no Risks-route load and no pinned spec.
  - Add a unit case in `risk-table-views.test.tsx` or a clipboard UI test. Render the editable table and stub `matchMedia('(min-width: 768px)')` to not match. Focus a cell, fire `paste` with a constructed `DataTransfer`, and assert that no dialog named `/^Paste \d+ rows? by/` appears. In a second render with the query matching, assert that it does appear.
  - In the spec, drop :714-716, or keep it and first assert where focus is so its premise is explicit.
  - Fix :1563 to `page.getByRole('dialog', { name: /^Paste \d+ rows? by \d+ columns?$/ })`, or delete both lines and rely on the unit case.
- **Test that proves it:** the new unit case, run RED against `openPaste` with the `matchMedia` line removed.

### TE-02 (Warning): The views case leaves a fixed-name saved view on Bob's account
- **File:** `apps/csrm/e2e/risk-table.spec.ts:946-954`. Related: `docs/contract-gaps/phase-18-saved-views.md:27`, `:69`; `apps/csrm/playwright.config.ts:165`.
- **Commit:** `33c24476` (18-14).
- **Evidence:**
  - The spec runs `dialog.getByRole('textbox', { name: 'View name' }).fill('High risks by date')` as Bob, then `Save view`. No step and no `afterAll` deletes it: grep for `saved_views` or `Delete view` under `e2e/` finds nothing.
  - The record says: "a view belongs to a person, not to an assessment" (:5); "a name is unique per owner and view key … at most 50 views per owner per view key" (:27); "A duplicate name for the owner and key is 409 `SAVED_VIEW_NAME_TAKEN`" (:69).
  - CI runs with `retries: process.env.CI ? 2 : 0` (`playwright.config.ts:165`). A retry runs `beforeAll` again on a new assessment, but Bob still owns `High risks by date`, so the retry fails at :951 to :953 whatever failed first.
  - The view also stays in Bob's `Your views` for the rest of the run. `risk-table.spec.ts` is the last desktop file, and the mobile project runs after it against the same database. This is the persona hygiene 17.2's ruling 38 asks for: a spec leaves its personas clean.
- **Impact:** a flaky first attempt becomes a hard failure in CI. Bob's views menu holds a stray view for every later spec. A later case that counts views, or saves 50, would depend on file order.
- **Fix:** test-only.
  - Name the view per run: `` `High risks by date ${Date.now().toString(36)}` ``, with the pill assertions using the same string.
  - Delete it in the describe's `afterAll` through `DELETE /api/v1/saved_views/{viewId}` (`csrm-saved-view.ts:39`). Read the id from the `view` search parameter (:954), or from `GET /v1/saved_views` filtered by the name.
  - Optionally assert that the delete returned 2xx.
- **Test that proves it:** run the describe twice against one database with `--repeat-each=2`. Today the second run fails at `Save view`; after the fix both pass and `GET /v1/saved_views` as Bob lists no view of that name.

### TE-03 (Warning): The export-note case pins the singular copy amendment 19 corrects
- **File:** `apps/csrm/e2e/risk-table.spec.ts:1728`. Related: lane WD's `apps/csrm/src/features/risk-table/risk-table-export-copy.ts:22`; 18-UI-SPEC :905 (amendment 19).
- **Commit:** `3c20a59e` (18-19).
- **Evidence:**
  - The spec asserts `await expect(dialog.locator('[data-export-note]')).toHaveText('Your 1 unsaved change aren’t in the file. Save them first to include them.');`.
  - Amendment 19 rules: "§9.2's export note for one unsaved change: `Your unsaved change isn’t in the file. Save it first to include it.`"
  - This e2e case is the only test of the note's text. No unit test under `apps/csrm/src` asserts `in the file. Save`.
- **Impact:** the defect is ruled, and E-10 orders the fix test-first. Until this assertion changes, the correct copy fails the gate.
- **Fix:**
  - Change :1728 to amendment 19's sentence. That makes it RED.
  - Add a unit case for the copy function's two forms (1, and 2 or more) beside `risk-table-export-copy.ts`.
  - Then change the copy (lane WD). The fix changes user-facing copy as amendment 19 approved, not a pinned spec. The string is the same length, so it does not grow the Risks route's first load if `risk-table-export-copy.ts` is in it.
- **Test that proves it:** the edited :1728 and the new unit case, both RED before the copy change.

### TE-04 (Warning): Three W-4 retirements name covers that do not assert the retired behaviour
- **File:** the W-4 map (`$PD/18-17-W4-test-map.md`, "Retired with a named cover"), with the retirement comments at `apps/csrm/src/features/assessments/assessment-editor.test.tsx:1493`, `:1290` and `:2372`. Related, lane WR: `risk-table-views.test.tsx:315-325`, `:395-408`; `risk-table-domain.test.ts:493`; `risk-detail-sheet.test.tsx:255`; `risk-card.test.tsx:238`; `risk-sheet-cards.test.tsx:1317`; and `apps/csrm/src/features/contest-points/contest-acts.test.tsx:746-772`.
- **Commit:** `f19cf8ac`, `94ab42e4` (18-17).
- **Evidence:**
  - **FE3-01, "keeps unsaved Risk and new-Risk input across a Show change" (:1493).**
    - Its covers are `Show reads Active ({n}) and Withdrawn ({w})…`, which holds no unsaved change, and `keeps the change set for this person and assessment…`, a pure session-storage round trip.
    - Neither switches `Show` while the table holds a change, then reads that the change is still there. The one case that does switch with a change (`risk-table-views.test.tsx:398-407`, the `changes=1` case) asserts only that `changes` leaves the address, not that `Changed statement` survives.
    - The e2e `rows and persistence` case covers a reload and the Overview round trip (:509-551), not `Show`.
  - **"keeps an unsaved edit in another Risk when Refresh page answers a refused decision" (:1290).**
    - Its covers are the same pure storage test and `reads the risk again when the page is refreshed…`, which asserts that `loadRiskSheetAction` is called twice.
    - Neither renders a table holding a change, refreshes the page with a new read, and asserts that the change set survives in place. The storage test covers a full reload's restore only.
  - **"opens the panel on the risk from its roll-up marker (17.2-13; ruling 32)" (:2372).**
    - It is retired "Until then" to `risk-card.test.tsx:238`. That test mocks the marker (`getByTestId('contest-roll-up')`) and never presses it. Its other cover, `contest-domain.test.ts`, tests the query builder alone.
    - Task 3's real cover is `contest-acts.test.tsx:746`, which renders `ContestMarker` alone with `panelPath`. The map and the comment were never updated to name it.
    - No test asserts that `RiskCard` passes the Overview's `panelPath` (`risk-card.tsx:446`), so a sheet marker that dropped it would quietly write `#contest-points` on the Risks route, which has no panel. `risk-sheet-cards.test.tsx:1317` asserts the marker's name but does not press it. No e2e presses a contest marker in a sheet.
  - The remaining retirements I sampled hold (see "Checked and sound").
- **Impact:** W-4's rule is "a case retires only where an existing case already proves the same behaviour". For these three, no case proves it. A regression in the table's change set across `Show` or a refresh (D-12; §1.1, §3.1) would pass the suite. So would a sheet marker that cannot reach the Overview's panel.
- **Fix:** tests only, in lane WR's files.
  - (a) In `risk-table-views.test.tsx`: edit a cell, choose `Withdrawn`, then `Active`. Assert the cell still reads the edit with its `Unsaved change` mark, and the bar reads `1 unsaved change to 1 risk`. Add the same for a new row.
  - (b) Render the table with a change, `rerender` it with a new `rows` array (the refresh), and assert that the change and the bar are kept.
  - (c) In `risk-sheet-cards.test.tsx`: press `3 contest points on RSK-0042: 2 open, 1 answered` and assert `router.push('/app/review/assessments/{id}?points=all&targetRisk=risk-1#contest-points')`.
  - Update the W-4 map and the :2372 comment to name the real cover.
- **Test that proves it:** each new case, RED first against a deliberate break (reset the change set on `show`; drop `panelPath` at `risk-card.tsx:446`).

## Info

### TE-05 (Info): The e2e refusal probes reach none of Phase 18's endpoints
- **File:** `apps/csrm/e2e/risk-table.spec.ts:1420-1432`, `:197-223`. Related: `apps/csrm/e2e/helpers/journey-guards.ts:341-348` (read-only by 18-16's plan :150).
- **Commit:** `68296b5c`, `d6de88d8` (18-18).
- **Evidence:**
  - Maya's probe is `expectApiRefusals(request, records, 'released-for-response', '18-18')`, whose paths are only `{assessment}`, `{assessment}/risks`, `/v1/risks/{risk}/control_implementations`, `{assessment}/response_rounds` and `{assessment}/my_response`.
  - No browser-stack probe sends `risk_changes`, the four `risk_imports/{table}/…` operations, `risks/export` or `saved_views` (list, create, another analyst's view id) as Maya, Riley (a participant) or the agent identity.
  - Strapi's integration suites do cover the role refusals deep-equal: `risk-changes.integration.test.ts:215`, `risk-import.integration.test.ts:276` and `saved-views.integration.test.ts:341`. So this is defence in depth, not a hole.
- **Fix:** in Phase 20's plan, extend `expectApiRefusals` with one probe per Phase 18 write as Maya and Riley (status and body equal to a fabricated id's). The helper is shared and was frozen for Phase 18.

### TE-06 (Info): `riskRowsOf` reads whatever view the Risks route shows
- **File:** `apps/csrm/e2e/helpers/assessment-release.ts:139-152`. Related: `apps/csrm/src/features/risk-table/risk-table.tsx:1432-1442` (`csrm:risk-table-view:{owner}` in `localStorage`).
- **Commit:** `5a5913ba` (18-16).
- **Evidence:**
  - `const inPlace = here.pathname === risksPathOf(assessmentDocumentId) && here.searchParams.get('show') !== 'withdrawn';` reads rows in place under any `filter`, `sort`, `q` or `view`.
  - After a `goto`, the remembered view is restored when no view is named.
  - The doc comment, and `completeRiskForRelease(index)`, assume "the table's default order".
  - No caller today sets a view or filter in the same browser context first, so this is latent.
- **Fix:** read in place only when the address holds no `filter`, `sort`, `q`, `view` or `changes`. Otherwise `goto(risksPathOf(id) + '?view=standard')`, or whatever the built-in Standard view's address is.

### TE-07 (Info): The fixture's count check is wrong for `add` without `withdrawDraftRisks`
- **File:** `apps/csrm/e2e/helpers/risk-table-fixtures.ts:150`, `:174`.
- **Commit:** `88cf9198` (18-13), `33c24476` (18-14).
- **Evidence:**
  - `const target = add === undefined ? risks : before.riskNumbers.length + add;` is followed by `expect(after.riskNumbers.length).toBe(withdrawDraftRisks ? creates.length : Math.max(risks, before.riskNumbers.length))`.
  - With `add` and no withdrawal, the assessment holds `before + add` risks but is checked against `max(risks, before)`.
  - Every caller today passes `add` together with `withdrawDraftRisks: true`, so this is latent.
- **Fix:** `toBe(withdrawDraftRisks ? creates.length : before.riskNumbers.length + creates.length)`.

### TE-08 (Info): `writeXlsx` addresses cells wrongly past column Z
- **File:** `apps/csrm/e2e/helpers/risk-table-fixtures.ts:343`.
- **Commit:** `37a4864b` (18-19).
- **Evidence:** `const column = (index: number) => String.fromCharCode(65 + index);` gives `[`, `\`, … from the 27th column on. The table has 21 default columns and more on offer, so a future round trip that writes a whole export through this helper would write invalid cell references. Today's only caller writes 3 columns (`risk-table.spec.ts:1758-1761`).
- **Fix:** use base-26 letters (`A`…`Z`, `AA`…).

### TE-09 (Info): The showcase disclosure names :125 only
- **File:** `docs/contract-gaps/phase-18-bulk-risk-changes-and-import.md` (Affected Workstreams, the `demo` sentence). Related: `apps/csrm/e2e/showcase/02-assessment.spec.ts:125-128`, `:138-151`.
- **Commit:** 18-01's record, then `f19cf8ac` (18-17).
- **Evidence:**
  - The record says the showcase ":125 drives the Overview's `Identified Risks` forms", and ruling 19 (a) holds.
  - The step at :138-151 also breaks. It confirms `Confirm remaining (n)` on the Overview, then expects `every requirement is met but the review`. Each risk's `Confirm remaining` is now in its sheet, so that check fails even once :125 is fixed.
- **Fix:** add :138-151 to the disclosure (a docs amendment within the record's own Affected Workstreams). For demo's update, `confirmRiskAiValuesInSheets` (`assessment-release.ts`) already does the per-sheet confirmation.

### TE-10 (Info): R-08-37 does not record Phase 18's PostgreSQL-only owner lock
- **File:** `docs/security/phase-08-residual-risks.md` (row R-08-37, the Phase 18 sentence). Related: lane BB, E-10.
- **Commit:** 18-01's edit of R-08-37.
- **Evidence:**
  - Phase 18 adds only "If riskNumber gains a database unique index, move the create retry behind SAVEPOINT…".
  - 18-10's owner lock is `SELECT … FOR UPDATE`, which knex omits on SQLite. Its E-10 replacement, `pg_advisory_xact_lock`, is PostgreSQL only by design. Either way the lock's semantics run on no suite, which is exactly the class R-08-37 tracks.
- **Fix:** when BB's advisory-lock fix lands, append a dated sentence to R-08-37 naming the saved-view owner lock as PostgreSQL-only and unproven by SQLite. Today's proof covers only the in-process queue.

### TE-11 (Info): A moved case's title claims a warning it no longer asserts
- **File:** `apps/csrm/src/features/risk-table/risk-sheet-cards.test.tsx:606` (lane WR's file; W-4 is this lane's check).
- **Commit:** `f19cf8ac` (18-17).
- **Evidence:**
  - The title is `marks a saved AI-proposed Risk field Edited, with no Confirm, and says the assessment was not refreshed`.
  - The body ends `// … the Overview’s 'Assessment not refreshed' is the editor’s, still proved there for the details.` and asserts no such line. This is 18-17 decision 15's retirement.
- **Fix:** retitle it `… with no Confirm, and the table reads its rows again`, and assert `tableChanged`, as the body already waits for.

## Review notes and rulings

- **18-13 decision 20** (SC2's paste and both SC3 tests withdraw the draft's own risks): **holds**. `withdrawDraftRisks: true` is at :610, :757 and :764, and the rows are counted after it (:684, :789, :831).
- **18-16 decision 1** (the TE-06 row): **holds**.
  - `seed-assessment-navigation-lifecycle.ts` reconciles `RAR-E2E-NAV-PERF-001` as Jane's draft (`requestStatus: "draft"`, `submittedDate: null`, `requestor: owner.documentId`), with details in `seed-request-details.ts`.
  - `requestor-performance-seed.test.ts` asserts the reconcile block and walks every file under `e2e/` for the number and title.
  - No spec acts on "the first" Needs-your-action item without naming it. The specs that read that region (`accessibility`, `design-system-conformance`, `navigation-and-home`) only check that it is populated.
  - The guard tests names, not behaviour, which is as D-3 intends.
- **18-16 decisions 2, 3, 9, 11, 12, 16:** **hold**.
  - 2: `openRiskSheet` clicks the row header (`assessment-release.ts`), and Enter is proved at `risk-table.spec.ts:1043-1056`.
  - 3: `completeRiskForRelease` takes `startedAt` from the Overview.
  - 9: the focus-guard filter is in `ai-context-provenance.spec.ts`.
  - 11: the AI journey's timeout is 900,000 ms.
  - 12: response-stage's `Save risk` absence follows `openEditorRiskCard`, and the suggestion counts in review-and-acceptance SC4 and contest-points follow the `Risk statement` field.
  - 16: `Changed since review` is read in the sheet after a fresh Overview.
- **18-16 decisions 4 and 13:** process. They are recorded, and nothing in the code contradicts them.
- **W-1 item 1** (`PH16_UNDO_KEEPS_PLACE`, `risk-curation.spec.ts:708-772`): **holds**. Every base assertion maps as 18-16-SUMMARY :269 to :274 says:
  - `/show=/` replaces `/risks=/`;
  - Active keeps focus;
  - the restored card's focus and actions are in view;
  - the window is 400px tall, with the guard `scrollY > 0` before the act;
  - nothing scrolls to the top, and the page stays at `landed`;
  - `[data-risk-sheet]` and the grid are not remounted (two probes, where there was one).
- **W-1 item 2** (`ai-context-provenance.spec.ts`): **holds**.
  - Risk types are read per sheet.
  - The Confirm heights are collected per sheet and asserted once (`expectConfirmTargets(page, confirmHeights)`).
  - The `Suggested by AI` headings are summed, with the per-sheet region checks.
  - `expectAccessible` and `expectUniqueLandmarks` run per sheet.
  - The AI header, what the AI used, Review and submit and the release stay on the Overview.
  - The old locators (`internet`, `personal`, …) re-resolve once their sheet is reopened (`await card(...)` before each softly read), so no softly check reads an absent sheet.
- **W-4** (`18-17-W4-test-map.md`):
  - Every named cover exists, under the exact title the map gives (I grepped each one).
  - The covers for FE3-06, the D-30 searched system, the searched owner label, `Add Risk` confirm and refresh-failure, the Discard new risk describe, `opens the list the address names` and the §6.3 empty lists assert the behaviour, or its table equivalent.
  - FE3-07 (`Show in AI proposals`): the cover asserts only that the history sheet offers the link. On Risks the sheet passes none, so the landing behaviour is gone, not covered. That is the WR product gap E-10 names, and its disposition belongs with WR.
  - Three retirements do not hold (**TE-04**).
  - I sampled 8 moved-whole cases; each keeps its body's assertions in a sheet render.
- **18-17 decision 15** (WR-302's warning retired): **holds** as a behaviour change, but the moved title is stale (**TE-11**).
- **18-17 decision 16** (split names): **holds**. Examples are `risk-sheet-cards.test.tsx:932` and `:1168`.
- **18-17 finding 6** (the showcase): **holds** under ruling 19 (a). The showcase is outside `playwright.config.ts`'s run (`testIgnore: ['**/showcase/**']`) and still compiles. The disclosure is incomplete (**TE-09**).
- **18-18 decision 14** (`nameRiskOwner` takes a display name): **holds**. `personId(api, displayName.split(' ')[0]!, displayName)` matches on `displayName`.
- **18-19 decision 7** (the import measurement resolves from `ASM-E2E-P7-MUTABLE-001`): **holds**.
  - Only `accessibility.spec.ts` (picker lists, no save) and `review-lists.spec.ts` (read) name it, and both run before `performance.spec.ts`.
  - The route's `populated` locator (`radiogroup 'Table'`) fails rather than measures the refusal page.
- **Order independence and persona hygiene:**
  - Both describes that open a response round close it: `read-only and participants` in `afterAll` (:1375-1377), and `phones` behind `roundOpened` (:1520-1522). Serial mode and retries rerun `beforeAll` on a new fixture.
  - No Phase 18 spec changes a seeded record. The released assessment is read only.
  - Every withdrawal in a Phase 18 case is undone (:582-586, :1126-1136), or is on the describe's own fixture.
  - The fixtures leave ~17 own assessments in Bob's queue and one unreleased questionnaire (:1582). The later readers I checked count tolerantly: `analyst-insights.spec.ts:509-523` compares a tile to its list; `risk-register-workflow.spec.ts` is scoped by `fixtureSearch`, with `Math.min(total, 50)`.
  - The one persona left dirty is Bob's saved view (**TE-02**).
- **Refusal parity (cross-cutting 1) and requestor isolation (2):**
  - Maya on the Risks route reads exactly as on a missing id (`seen[0]` equals `seen[1]`, :222), with no assessment or risk number in the body (:218-219).
  - She also gets the participant not-found and Strapi's 404 (:1425-1431).
  - Jane's copied table carries no id (:1412).
  - The Phase 18 writes are not probed in e2e (**TE-05**).
- **E-10's WR items, test sites (for WR's fixes):**
  - `?risks=withdrawn#risk-{id}`: `risk-table.spec.ts:1297-1311` tests `?risks=withdrawn` and the card fragment separately, never together. Add the combined address, asserting that the sheet opens with `show=withdrawn&risk=`.
  - The Standard view's `Decision` during a round: :1459-1468 asserts `Decision` only on arrival. Add a step that chooses `Standard` from the views menu while round 1 is open and asserts that the column stays.
- **§9.2 singular (E-10, WD):** the site is `risk-table-export-copy.ts:22`, and the test is `risk-table.spec.ts:1728` (**TE-03**).
- **`playwright.config.ts` and the pinned specs:** unchanged. `git diff --stat b33e46cb 6a5b9f1f` is empty for the config, `request-pick-up`, `analyst-insights`, `design-system-conformance`, `journey-guards.ts`, `strapi-api.ts` and `showcase/`.
- **The Risks route's budget:** every fix in this lane is test or docs only, except TE-03's copy change. That change is the same length (WD's site), so nothing here grows the first load.
- **`COVERAGE.md`** ("No external API integration…"): **holds**. `apps/csrm/package.json` and `apps/backend/package.json` are unchanged, and the e2e workbook reader uses `node:zlib` alone.

## Checked and sound

- **`risk-table.spec.ts` editing and saving:**
  - The APG walk (:67-123) asserts one tab stop after every key, plus the row and column after each move, the read-only announcement and Tab leaving.
  - The single-request checks (:271-277, :443-449) attach the listener before the press.
  - SC1 counts presses with chords as one (:385-391) and re-reads after a reload (:454-459).
  - The two-analyst conflict (:820-885) uses two contexts, asserts `Yours/Theirs, saved by Sam` with a date, `Keep mine`, a reload, and a clean merge of different fields.
- **Views:** the address holds the filter, sort and search, and is re-read after a reload (:935-944). The remembered view and the Treatment plan columns are exact (:956-967). Withdrawn is read-only with Status and no V-markers (:970-982).
- **Import and export (:1655-1794):**
  - It checks the file names, the sheet names (`About this export`, matching `run-export.ts:220`) and the CSV's byte order mark.
  - Re-importing the workbook unchanged gives `Unchanged` ×3 with `Continue` disabled.
  - Two CSV edits flow through all five steps.
  - Drift after the preview returns to Review rows with `Nothing was imported`, and a later preview shows the newer value.
  - Only the controls sheet is read, and the control is created and verified through the API.
- **`risk-table-performance.spec.ts`:**
  - Accounting fails closed: the `keydown` count must equal what was sent, the observers must be supported, and the wheel must reach the end (:274-279).
  - Each sample uses a fresh context, so the unsaved warm-up and the ten edits never reach the server, and the fixture's 150 risks stay intact for each sample.
  - Thresholds are asserted unless `RISK_TABLE_LAG_MODE=measure` is set.
- **`helpers/clipboard.ts`:** the paste dispatches a real `ClipboardEvent` carrying a constructed `DataTransfer`. The read is unsanitised `text/html`, with permissions granted per context.
- **`helpers/risk-table-fixtures.ts`:**
  - Every call checks its status (`call`, :49-54).
  - Jobs poll with a timeout and fail with the failure code.
  - The bulk create is one `risk_changes` call, all or nothing.
  - `openResponseRoundOn` confirms only the targets that still hold proposed values, and surfaces the refusal's details.
  - `readZipParts` reads the central directory's sizes, which are correct even with data descriptors.
- **`helpers/response-journey.ts`:**
  - `residualOf` and `expectResidual` read the matrix trigger: the badge, then `Derived from {l} × {c} = {s}.` (`risk-editor.tsx:776-777`).
  - An overridden stage reads `Overridden from…`, so `Derived from` implies that the rating equals the derivation, and the rating checks cannot pass on an override.
  - `editorRisks` proves the row id is the card root in the first sheet.
- **The moved journeys' absence checks:**
  - Each is scoped to a sheet that has loaded its card. `openRiskSheet` waits for `[data-risk-card]`, and `openEditorRiskCard` for the card by id.
  - `assessment-release-workflow`'s ASSESS-04 runs after the released sheet's card is visible.
  - `risk-owner-journey`'s `PD172-06 Bob (the treated risk)` runs after the marker inside the dialog is visible (:954-955).
  - `risk-curation`'s PH16_SC1 readiness absence is backed by the softly read of the region's text after it renders (:343-344).
- **`production-hardening`'s title pattern** `/^\S+ overview \| IdamBox CSRM$/`, `performance.spec.ts`'s two new `KEY_ROUTES`, and `assessment-navigation-lifecycle`'s `?q=` search are each scoped to their own record.
- **X-53 to X-61:** all nine are in `csrm-design-direction.md` §4. Each matches the UI-SPEC's text (:686-694) word for word, except where a pilot or orchestrator amendment renamed a control (`Discard changes`, `Apply paste`, `Cancel paste`). The direction follows the amendments, which win.
- **Contract amendments spot-checked against the code:**
  - Phase 16: `RISK_HISTORY_SOURCES` is `[…, "table", "import", "analyst-agent"]` (`risk-history-changes.ts:41`), and the `unrecognised` fallback logs a count and the risk's id only (`risk-history.ts:298`).
  - Phase 17.2: both override reasons are in their rating target's `covers` (`contest-targets.ts:38`, `:40`).
  - Phase 19 export: the XLSX sheets are `Risks`, `Mitigation controls` and `About this export`.
  - Phase 19 import: the named-sheet read is proved by e2e :1758-1767.

---

_Reviewed: 2026-11-22_
_Reviewer: Claude (gsd-code-reviewer), lane TE_
_Depth: deep_

## Worker re-check of the lanes' key claims

The worker re-read the code each claim stands on, at HEAD `6d7000a9` (byte-identical to the gate under `apps` and `docs`), without running anything. Both Criticals are re-checked. Of the 28 claims below, 28 hold and none is refuted. Six hold with a qualification (rows 1, 2, 6, 17, 23 and 28). Three rest partly on reasoning about a library or a database rather than a run (rows 5, 6 and 23).

| # | Finding(s) | Claim | Code read | Result |
|---|---|---|---|---|
| 1 | BS-01 (Critical) | A scale value equal to the stored one after trimming is "not carried", so the rule writes nothing for it, but `applyRatingRules` keeps the untrimmed parsed value; `"High "` then reads as no rating for the approver rule, which clears the approver | `assessment-workflow.ts:1267-1275` (scale fields left untrimmed and unchecked); `risk-scale.ts:240-250` (`storedValue` trims), `:287` (`carried`), `:304` (`write: {}`); `risk-workflow.ts:274-280` (`{ ...parsed }`, then `Object.assign` of the resolution only), `:431` (`needsExecutiveApprover(parsed.residualRating)`), `:258-261` (`isRiskRating`), `:436-443` (`data.executiveApprover = null`) | Holds. Qualified: reachable only by a direct API call with a whitespace variant (the web sends exact labels), by a human analyst or the Security Analyst Agent. The severity is the lane's; the worker reads it as a Critical because it silently removes an acceptance-authority fact and stores a value the published enum forbids. |
| 2 | WR-01 (Critical) | A newer served risk replaces `savedRisk`, so `initial` (and so `baseOf`) moves to the newer value while the in-place sync keeps the analyst's typed value; the save then sends the newer value as its base | `risk-editor.tsx:335-342` (`if (risk !== pageRisk) { … setSavedRisk(risk); setReasons(reasonsOf(risk)); }`, `initial = selectedValues(savedRisk)`), `:443-454` (the sync skips a dirty field), `:497-503` (`baseOf` reads `initial`); `:319-328` (the approver's `savedApprover` moves the same way) | Holds. Qualified: before Phase 18 the single-risk edit sent no bases at all, so this is not a regression; it is the new protection failing exactly where it is needed. |
| 3 | WR-07 | `Take theirs` on the executive approver only rebases; the analyst's pick stays and is saved over theirs | `risk-editor.tsx:575-580` (`else if (take && field !== 'executiveApprover') setValue(…)`; `setRebased` only) | Holds. |
| 4 | BB-01 | The owner lock is a raw `SELECT … FOR UPDATE` on iam's `idambox_users`, PostgreSQL only | `saved-views.ts:93-125` (`OWNER_ROW_LOCK_SQL`, `trx.raw` under `dialect.client === "postgres"`) | Holds. The comment's "knex compiles FOR UPDATE to nothing" no longer describes a raw statement. |
| 5 | BB-02 | `risk_changes` checks each risk text field's shape only, and `riskCategory`/`riskSubCategory` are `string` attributes | `risk-changes.ts:184-209` (`parseWritableRiskFields` per field; no `VALUE_TOO_LONG` for text); `csrm-risk/schema.json:27-32` (`"type": "string"`, no `maxLength`) | Holds. The PostgreSQL `varchar(255)` 500 is by reasoning on Strapi 5's `string` mapping and PostgreSQL's 22001; not run. |
| 6 | BB-03 | A save naming a person takes the request row lock (`FOR UPDATE` in a transaction), then waits on the in-process assessment queue; a queue holder's accepted edit of a drafted assessment updates that request row | `risk-changes.ts:300-311` (`withActRequestLock` only when a person is named); `request-lock.ts:49-74` (`forUpdate()`, then `work(trx)`); `assessment-workflow.ts:676-692` (`await previous`), `:883-888` (the request `update` inside the queue) | Holds by reading. Qualified: the permanent hang is by reasoning (PostgreSQL sees one waiter; the other waits on a JavaScript promise); not run. The order is Phase 17's, inherited by the single path too. |
| 7 | BI-01 | The "exact" person lookup is Strapi's `$eqi`, which Strapi 5.51 compiles to an unescaped `LOWER(col) LIKE LOWER(?)` | `eligible-person.ts:116-145` (the comment says "never a LIKE pattern"; `displayName: { $eqi: name }`, `limit: 2`); `@strapi/database@5.51.0 dist/query/helpers/where.js` `$eqi` case (`whereRaw(\`${fieldLowerFn(qb)} LIKE LOWER(?)\`)`) | Holds. The comment is false. |
| 8 | BI-03 | `#CLEAR` in Risk statement on an update is read as the value `null`, and the statement is checked only when creating | `risk-import.ts:182` (`required: spec.required || kind === "flag"`), `:228` (`clear` → `null`), `:341` (`if (creating && …)`) | Holds. The bulk core then refuses it (`risk-changes.ts:204-208`). |
| 9 | BI-04 | Every mapped cell is converted before the comparison with the stored value, so an unchanged legacy off-scale value is refused before "equal to stored is no change" | `risk-import.ts:224-231` (`readCell` converts), `:240-251` (`readRowCells` over every mapped column), `:254-258` (`changedFields` afterwards); `:340`, `:345` | Holds. |
| 10 | BI-05, WD-08 | The export's `notOnScale` reads `ratingsFollowScale(risk).follows`; the grid's reads only an off-scale tag | `risk-table-export.ts:233`; `apps/csrm/src/features/risk-table/risk-table-view.ts:415` | Holds. |
| 11 | TS-01 | The single create and the AI accept count no risks; only the bulk save and the import enforce `MAX_ASSESSMENT_RISKS`; the reads refuse past 1,000 | `risk-workflow.ts:327-340` (`createRiskWithinMutation`: parse, rule, resolve, create; no count); `grep MAX_ASSESSMENT_RISKS` (only `risk-changes.ts:404`, `risk-import.ts:486`, and the read bounds `risk-workflow.ts:156-171`, `assessment-scope.ts:1229`) | Holds. The gap predates Phase 18; Phase 18's exemptions rest on it. |
| 12 | TS-02 | No test asserts either new human-only sentence | `grep -rln 'risk table changes require\|saved views require' apps/backend/tests` (nothing) | Holds. |
| 13 | TS-06 | The specification bounds cells and conflicts at 5,000; the core caps neither | `specification.json:42320, 42375, 43879` (`"maxItems": 5000`); `grep '5000\|5_000' apps/backend/src/csrm/risk-table` (nothing) | Holds. |
| 14 | BS-03 | Only `executiveApprover` is refused to a non-human caller on the PATCH and the create; the override reasons are not | `risk-workflow.ts:524-530` (`assertHumanExecutiveApproverNaming` names one field) | Holds. |
| 15 | WD-01 | Both single-risk actions cap each base string at 10,000 characters | `assessment-actions.ts:73`; `risk-actions.ts:50` (`z.string().max(10_000)`) | Holds. |
| 16 | WD-02, WR-04 | `riskTableLookups` takes people from `ownerLabels`, participants and the list's owner and treatment owner only; the analyst read parses `executiveApprover` on every risk | `assessment-record.ts:33-47`; `assessment-server-schema.ts:371-372` (`executiveApprover: reviewPersonSchema.nullable()`); `grep executiveApprover risk-table-columns.ts` (no column) | Holds. E-10's column needs no contract change. |
| 17 | WD-03 | The paste's system, asset and control lookups read one page of 25 | `risk-table-actions.ts:159-169`; `request-service.ts:111, 128` (`selectorPageSize = 25`, `page: 1`) | Holds. Qualified: whether a real exact name sorts past 25 `containsi` hits depends on the inventory's size; the code path is as described. |
| 18 | WD-07, TE-03 | One unsaved change reads `Your 1 unsaved change aren’t in the file. Save them first to include them.` | `risk-table-export-copy.ts:21-23`; `e2e/risk-table.spec.ts:1728` | Holds. |
| 19 | WG-01 | Once every conflict is settled, `changeSet.conflicts` is `{}`, which is truthy, so the filter shows no rows | `risk-table.tsx:1100-1103` (`filterMarks ? new Set(Object.keys(filterMarks))`) | Holds. |
| 20 | WG-02 | The session is mounted only while `mode.editable`, and `mode` is read-only under `Show: Withdrawn` | `risk-table.tsx:436-438`, `:1776-1784` | Holds. |
| 21 | WG-04 | An open editor maps only cancel and the commit actions; `save` returns `null`, so `Ctrl+S` is neither handled nor prevented | `basic-cell-editors.tsx:50-58, 74-79`; `risk-table-domain.ts:375` (`'save'`) | Holds. |
| 22 | WR-02 | The views menu resolves a built-in view from its bare definition; `withRoundDefaults` has one caller, the Risks page | `views-menu.tsx:96-103`; `grep withRoundDefaults` (`risk-table-view.ts:645`, `(record)/risks/page.tsx:145`) | Holds. |
| 23 | WR-03 | The `?risks=` forward is a `redirect()` inside the Overview's Suspense boundary | `(record)/page.tsx:69-70` (`redirect(forward)`), `:225` (`<Suspense …><AssessmentEditorContent …/></Suspense>`) | Holds. Qualified: that the streamed redirect drops the fragment is by reasoning on Next's streaming (a plain HTTP 3xx would keep it); 18-17 decision 25 reports it was observed. |
| 24 | TE-02 | The views case saves `High risks by date` as Bob and nothing deletes it | `risk-table.spec.ts:946-954`; `grep 'saved_views\|Delete view' apps/csrm/e2e` (nothing) | Holds. |
| 25 | TE-01 | The paste listener returns unless focus is on a grid cell, before any width check; the phone check pastes at `main(page)` and the second looks for a dialog named `Paste preview` | `risk-table.tsx:606-611`; `e2e/risk-table.spec.ts:713-716`, `:1563-1564` | Holds. |
| 26 | BI-01, WD-03 vs the import | The import and the paste do not share one matching rule (LIKE over the table vs exact among 25) | rows 7 and 17 | Holds. |
| 27 | TS-04 | No Phase 18 test scans the bulk core and the import and export workflows for direct writes or AI callers | the lane's grep; `saveRiskChanges` callers are `controllers/risk-table.ts:134` and `risk-import-workflow.ts:316` today | Holds. The code complies today. |
| 28 | WR-13 | `text-caption` is not a Tailwind utility in this theme | `semantic.css` `@theme` defines `--text-button`, `--text-heading-*`, `--text-wordmark`, no `--text-caption`; `bproton-brand.css:23` names the role, `:97` defines only `--text-brand-caption` | Holds. Qualified: the same class is used outside Phase 18 (`acceptance/decision-form.tsx:301`, 17.1) and in WG's `unsaved-changes-bar.tsx`, so the defect is wider than the lane's one file. |

**What the re-check changes in the lanes' findings:** nothing is withdrawn and no severity changes. The qualifications go into the disposition:
- row 2 records WR-01 as a gap in a new protection, not a regression;
- row 6 makes BB-03's root fix the assessment mutation's lock order (lane BS's file), not only the bulk save's;
- row 28 widens WR-13 to `unsaved-changes-bar.tsx` (WG) and notes the 17.1 use.

---

_Reviewed: 2026-11-22_
_Lanes: Claude (gsd-code-reviewer), lanes BS, BB, BI, TS, WD, WG, WR and TE; merged and re-checked by the worker_
_Depth: deep_
