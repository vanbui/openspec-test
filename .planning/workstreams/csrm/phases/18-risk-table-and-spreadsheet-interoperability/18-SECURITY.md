---
phase: "18"
slug: "risk-table-and-spreadsheet-interoperability"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
threats_total: 76
threats_closed: 76
threats_accepted: 2
# threats_open_non_blocking = OPEN threats below block_on: none. T-18-81 (medium) was open at the audit and closed in group U (25fcc49b). The lifecycle has only draft and verified, so status stays verified.
threats_open_non_blocking: 0
asvs_level: 1
block_on: high
created: "2026-11-23"
---

# Phase 18 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

**The register.**
- It comes from the `<threat_model>` blocks of plans 18-01 to 18-19. It holds 75 unique numbered threats: T-18-01 to T-18-50, T-18-61 to T-18-77 and T-18-80 to T-18-87. T-18-51 to -60, -78 and -79 are not used.
- **No numbered threat is in two plans.** The lanes' counts add up with nothing removed: lane A has 22, lane B 28 and lane C 25, which is 75. A scan of the nineteen `<threat_model>` blocks finds no ID repeated.
- **T-18-SC, the install entry, is in all nineteen plans and is recorded once here.** Lane A audited it for the lowest plan, 18-01. It is `accept` and low in 18 plans, and `mitigate` and high in 18-05, which allowed a conditional install. Both forms were checked.
- That makes **76 entries**. Seventy-three are `mitigate`, T-18-74 is `accept`, and T-18-SC is counted as `accept`, though its 18-05 form is `mitigate` and closed.
- **The SUMMARYs' threat sections:**
  - Every flag maps to the register except two. The audit raised those two itself: **S-01** (lane C's U-1, which goes with T-18-81) and **S-02** (lane C's U-2). Both are below.
  - 18-13's flag text on the paste lookup is out of date (S-02).

**How the audit ran.**
- **Auditor:** the GSD security auditor, at ASVS level 1 with `block_on: high`, in three parallel read-only lanes:
  - lane A: plans 18-01 to 18-06, plus T-18-SC once;
  - lane B: plans 18-07 to 18-12;
  - lane C: plans 18-13 to 18-19.
- **When:** 2026-11-22 to 2026-11-23, at HEAD `ab7dec5a`. The code is as at `70d51df4`, since `ab7dec5a` only records the review disposition. The phase base is `b33e46cb` (`PHASE_18_BASE`).
- **Method:** it traced each `mitigate` row to the code at HEAD (file:line) and to a test that can fail, and checked that each `accept` row's premise still holds.
- **The fix pass:** it read the post-execution fix pass (`444b5dba..70d51df4`; `18-REVIEW-DISPOSITION.md`) for every control the pass moved, and it names a fix-pass commit wherever that commit is the mitigation.
- **Cross-cutting checks**, where each lane's plans reach:
  - refusal parity (no existence oracle);
  - Requestor isolation;
  - AI staying advisory (the bulk save, the import and saved views are human-only; R1's rating-override refusal);
  - authorisation in Strapi only, never on the auth mode or navigation;
  - the shared backend (no new reach into another workstream's tables; BB-01's advisory lock);
  - the content-type freeze, the approval lines and their order, the contract delta, the bearer count and the iam- and lms-owned digests;
  - dependencies, the e2e harness boundary and the frozen gate.
- **What it did not run:** no suite, build, server or browser. Each check is a read, a `git diff` or a `grep`. The groups' green runs are in their returns (`$S/18-post/group-*-return.md`).

Verdict: **SECURED.** At the audit (`ab7dec5a`) one threat was open below `block_on`; group U closed it.
- 76 of 76 entries are closed: 74 mitigated and 2 accepted.
- **T-18-81 was open at the audit**, at medium, below `block_on: high` (`threats_open: 0`, `threats_open_non_blocking: 1` then). Group U closed it (`3988ab18`, `377deeb1`, `cbde2676`, `25fcc49b`), so both counts are now 0.
- Three accepted residuals outside the register are logged below: AR-18-03, AR-18-04 and AR-18-05.

Short names:
- `B` is `apps/backend`, and `W` is `apps/csrm`.
- `PD` is this phase directory, `.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability`.
- `Gate` is `PD/18-gate-static.sh`.
- `RC`, `RCB` and `RI` are `B/src/csrm/risk-table/risk-changes.ts`, `…/risk-changes-body.ts` and `…/risk-import.ts`.
- `RTR` and `RTC` are `B/src/api/csrm-assessment/routes/risk-table.ts` and `…/controllers/risk-table.ts`.
- `RIW` and `REW` are `B/src/api/csrm-assessment/services/risk-import-workflow.ts` and `…/risk-table-export-workflow.ts`.
- `RW` is `B/src/api/csrm-risk/services/risk-workflow.ts`.
- `SV` is `B/src/api/csrm-saved-view/services/saved-views.ts`.
- `Pol` is `B/src/policies/csrm-authorization.ts`, and `M` is `B/tests/fixtures/authorization-matrix.ts`.
- `Cat` is `docs/references/idambox-csrm-role-function-api-catalogue.json`.
- `RT` is `W/src/features/risk-table`.
- `REC` is `W/app/(app)/app/review/assessments/[documentId]/(record)`.
- Test files are cited by name under `B/tests/` or `W/src` unless given in full.

---

## Trust Boundaries

| Boundary | Description | Data Crossing | Plan |
|----------|-------------|---------------|------|
| Plan → persisted schema and published contract | Two audit attributes, a new table and new operations, sources, kinds and versions reach every later phase and every workstream sharing `apps/backend`. They must not change before the governance approval | Schema, operations, contract digests | 18-01 |
| Client body → Strapi parser | The bulk body, view definitions and pasted or imported cells are untrusted | Change sets, view definitions, cells | 18-02 |
| Server read → browser grid; browser storage → list and Export | Cell values are rendered and announced, and the grid decides nothing. The stored column choice is untrusted input read back | Cell values, column choices | 18-03 |
| Plan → persisted schema; client → body parser; Phase 18 → the shared contract pins | Only the approved attributes and type may change. Oversized JSON bodies. iam's and lms's digests and the bearer count read the specification and catalogue | Schemas, JSON bodies, digests | 18-04 |
| Browser → Risks route; npm registry → web build | The route reads only through the typed API layer, and Strapi authorises the read. A conditional new dependency | The analyst detail, packages | 18-05 |
| Analyst client → risk PATCH and create; Strapi → participant projection; stored acts → current fingerprints | Untrusted values and bases. What participants may read. Decisions, reviews and contest points stored under version 1 | Values, bases, reasons, fingerprints | 18-06 |
| Analyst client → bulk save; bulk core → lock and guard; stored history → readers | Up to 1,000 untrusted rows with bases. The one place round locks and named-actor rules apply. Rows from earlier code must never fail or vanish from a read | Change sets, history rows | 18-07 |
| Uploaded file → Strapi reader; Strapi → exported file | Untrusted bytes, sheets and cells. Values leave CSRM for Excel | Spreadsheets | 18-08 |
| Analyst upload → import operations; Strapi → export file | Untrusted files and tokens. The scope of what leaves CSRM | Files, preview tokens, exports | 18-09 |
| Analyst client → saved views | Untrusted names and definitions; views owned by another analyst | View definitions | 18-10 |
| Browser → Server Action → Strapi | Change sets built in the browser. Strapi re-authorises every cell | Change sets | 18-11 |
| Browser editors → change set; browser → people search | Values chosen or typed by the analyst, re-validated on save. Each search crosses to Strapi and is logged (G-17) | Values, search terms | 18-12 |
| Clipboard → grid; grid → clipboard → Excel | Untrusted text and HTML from any page. Values leave CSRM | Clipboard text and HTML | 18-13 |
| Address and saved definitions → table state; browser → saved views API | Untrusted parameters and stored JSON. Owner-only changes | Address keys, definitions | 18-14 |
| Sheet and register forms → PATCH; Server Action → the sheet | Untrusted values with bases. Per-assessment reads narrowed to one risk | Values, bases, sheet payloads | 18-15 |
| Test harness → product; Playwright run → shared database and tree | Specs prove the negative authorisation cases, and moving them must not drop any. A run leaves no file and no open contest point behind | Specs, run-unique records | 18-16 |
| Browser → record routes; old links → the sheet | Both routes read only through the analyst detail, behind the review gate. The forward opens only a risk of the record being read | Record reads, fragments | 18-17 |
| Participant browser → participant read; unrelated Requestor → any route | Only the participant projection reaches the grid. An unrelated Requestor learns nothing | Participant rows | 18-18 |
| Analyst file → import flow → Strapi; Strapi → downloaded export; phase executors → the gate | Untrusted files, checked in the browser and decided by Strapi. The scope of what leaves CSRM. The static checks are frozen before the base | Files, exports, the gate | 18-19 |

---

## Threat Register

| Threat ID | Plan | Category | Component | Severity | Disposition | Mitigation evidence (at `ab7dec5a`) | Status |
|-----------|------|----------|-----------|----------|-------------|-------------------------------------|--------|
| T-18-01 | 18-01 | Tampering | The override attributes, the saved-view type, the operations, and the shared backend's other readers | high | mitigate | **Ordering:** the pilot's G-6 commit `bcd4564a` is an ancestor of the only schema commit (`40eef637`), the first spec commit (`e1d37940`) and the first route commit (`d29405d0`). E-12 (`cef5b386`) is an ancestor of every fix-pass contract commit (`40cfb5bb`, `f0c1f600`, `e0bdee41`, `9386fc77`, and the test-only `cb608e69`). **Freeze since the base:** exactly the two approved schemas and `contentTypes.d.ts`. The four merges bring only lms work. Gate:14, :16, :27, :29. See N2 | closed |
| T-18-02 | 18-01 | Repudiation | The approval itself | medium | mitigate | Blame at HEAD: the ten 2026-11-19 approval lines were last written by `bcd4564a`, and the five 2026-11-22 lines (R1 to R5) by `cef5b386`, both pilot commits. No "Pending" or "awaiting" line is left. `PD/18-01-SUMMARY.md` copies the answer verbatim. Gate:14, :16 | closed |
| T-18-61 | 18-01 | Repudiation | The history and review-log vocabularies (rulings 8, 9, 11) | medium | mitigate | `analyst-agent` is fixed at write time (RW:217-245). `unrecognised` is served, never written (`B/src/csrm/risk-history-changes.ts:47`; `risk-history.ts:268-279`). The kinds `table-saved` and `import-committed` are at `risk-changes.ts:420` and `review-currency.ts:30`, introduced after `bcd4564a`. `risk-changes.integration.test.ts:759`, :779, :208; `risk-import.integration.test.ts:158` | closed |
| T-18-03 | 18-02 | Tampering | `parseRiskTableViewDefinition` | medium | mitigate | `B/src/csrm/risk-table/risk-table-view.ts:263-273`: a non-object, an unknown version, more than 16,384 bytes or no column left reads as no view. Unknown keys and kinds are dropped (:193-254). `applyRiskTableView` (:145-160) only filters and sorts. The writers parse strictly (`saved-views.ts:199`, :234; `risk-table-export.ts:124-125`, :322). `risk-table-view.unit.test.ts:62`, :83, :93, :112, :126, :176 | closed |
| T-18-04 | 18-02 | Tampering | Converters | medium | mitigate | `B/src/csrm/spreadsheets/value-convert.ts:192-197` and :208-219: a person or record matching `many` is never guessed. The outputs are closed (:163-184, :240-251). `csv-import.ts` is unchanged since the base. `risk-value-convert.unit.test.ts:54`, :68, :82. Both apps read the shared fixture `B/tests/fixtures/risk-table-parity.json` (`W/…/risk-value-convert.test.ts:33`, :50, :65) | closed |
| T-18-05 | 18-02 | Denial of service | `parseRiskChangesBody` | medium | mitigate | RCB:135-142, :176-182 set the entry, per-call and per-row bounds, counted before any entry is read. The parse is step 1 of `saveRiskChanges` (RC:416-417), before the lock and every risk read. `risk-changes-body.unit.test.ts:152`, :167; `risk-changes.integration.test.ts:324`. See N4 | closed |
| T-18-06 | 18-03 | Elevation of privilege | Grid edit mode | medium | mitigate | The grid takes its mode only from the served `riskTableMode` (`REC/risks/page.tsx:191`, :211). Strapi re-checks every write (T-18-10), and the bulk save is human-only (RTC:123-127, :154). `risk-table-keyboard.test.tsx:196`, :432; `risk-changes.integration.test.ts:289`. Fix pass: WG-02 (`08dceede`) makes the session follow the served mode | closed |
| T-18-07 | 18-03 | Tampering | Cell rendering | low | mitigate | No `dangerouslySetInnerHTML` or other HTML sink under `W/app` or `W/src`. `W/src/lib/security/output-safety.test.ts:36`, :52 scans every shipped module. The cell line is asserted as text (`risk-table-keyboard.test.tsx:143-144`) | closed |
| T-18-70 | 18-03 | Tampering | `column-choice-storage.ts`, `ExportButton` | low | mitigate | `W/src/components/csrm/column-choice-storage.ts:35-50` reads the stored choice inside try/catch, bounded to 100 ids of at most 100 characters. `resolveColumnChoice` (:61-72) keeps offered columns only. Export filters to the view's keys (`export-button.tsx:56-60`, :136). `export-button.test.tsx:109`, :121; `data-table.test.tsx:723` | closed |
| T-18-71 | 18-03 | Denial of service | The review routes' loading boundaries and `data-table.tsx` | low | mitigate | The chooser is `next/dynamic` (`data-table.tsx:48`). All eleven review `loading.tsx` files are server modules. `route-boundary-client-imports.test.ts:166`, :174 | closed |
| T-18-08 | 18-04 | Tampering | Content-type schemas | high | mitigate | Since the base the freeze holds exactly the two approved schemas, in one commit (`40eef637`, after `bcd4564a`). The csrm-risk diff adds only the two 500-character reasons, and csrm-saved-view matches record 2. The generated types change only `contentTypes.d.ts` (Gate:27, :29). The 18-04 precondition passed (`PD/18-04-SUMMARY.md:211`). `risk-table-schema.integration.test.ts:130`, :189, :205, :247 | closed |
| T-18-09 | 18-04 | Denial of service | `strapi::body` | medium | mitigate | `B/config/middlewares.ts` is unchanged since the base and sets no `jsonLimit` (:27-35). `risk-changes.integration.test.ts:440` proves the bound both ways: 1,000,000 and 1,048,576 bytes parse, and 1,048,577 bytes is a 413 with persistence deep-equal. The web's 1,000,000-byte check is `RT/risk-table-domain.ts:556-569`. See N4 | closed |
| T-18-10 | 18-04 | Elevation of privilege | `riskTableMode` | medium | mitigate | `assessmentEditability` (`assessment-workflow.ts:349-372`) is the guard itself, and `assertEditableSteps` (:375-380) throws from it. The detail attaches both round facts and the risks first (`csrm-assessment.ts:537-546`). The projection is `assessment-scope.ts:1275-1279`. `risk-table-schema.integration.test.ts:325`, :422, :468 | closed |
| T-18-62 | 18-04 | Tampering | The shared contract digests | high | mitigate | `PHASE18_CONTRACT_DELTA` (`contract-catalogue.integration.test.ts:3661`), with innermost removal checked at :3808-3833. The bearer count is 129 (:4523). The two 64-hex digest pins are byte-identical to the base. The 19.1, 17, 17.1 and 17.2 deltas are unchanged. Every fix-pass contract change comes after `cef5b386`. Gate:45, :47 | closed |
| T-18-11 | 18-05 | Information disclosure | Risks route | high | mitigate | The gate runs before any read: `REC/risks/page.tsx:77` (page), :59 (title), `REC/layout.tsx:24`. A 404 is not-found and a 403 is the permission state (:80-83). The read is `cache(getAnalystAssessment)` (`RT/assessment-record.ts:15`), and Strapi authorises it. `analyst-route-gate.test.tsx:447`, :461, :479, :559; e2e `risk-table.spec.ts:233`, :1503 (Maya) | closed |
| T-18-12 | 18-05 | Denial of service | Grid rendering at the 1,000-risk cap | medium | mitigate | Thresholds at `W/e2e/risk-table-performance.spec.ts:50-51`: at 150 risks p75 ≤ 100 ms and max ≤ 200 ms; at 1,000 risks p75 ≤ 200 ms and max ≤ 500 ms. A breach fails (:307). Asserted at 1,000 risks in 18-05 Task 5 (p75 80 ms, max 112 ms; `PD/18-05-SUMMARY.md:180`). No virtualisation was installed. See N1 | closed |
| T-18-72 | 18-05 | Denial of service | The Risks route's JavaScript | medium | mitigate | The budget is `deliveredJsBytes: 300_000` (`W/e2e/performance.spec.ts:55`), with no Risks override (:78-83). `risks/loading.tsx` is a server skeleton. F measured 299,456 bytes, under R14's 299,850 floor (`$S/18-post/F-perf-1.log`) | closed |
| T-18-13 | 18-06 | Tampering | PATCH last-write-wins | high | mitigate | Bases are compared against `before`, read inside `updateRiskWithinMutation` (RW:438-456) under `withMutableAssessmentMutation`'s lock (:642). A stale base is a 409 `RISK_CHANGES_CONFLICT` naming every stale field, and nothing is written. `risk-scale-rules.integration.test.ts:206`; `risk-changes.integration.test.ts:924` (TS-03's race, `9bcb2640`, after BB-03's lock order `297703f4`) | closed |
| T-18-14 | 18-06 | Tampering | Free-text scale values | medium | mitigate | One rule, `resolveRatingWrite` (`B/src/csrm/risk-scale.ts:312-371`). It runs on create (RW:365), update (:459, :275), the bulk save (RC:255-258), the import (`risk-import.ts:342`) and the AI accept (`risk-proposal-decisions.ts:169`). The AI draft is stricter (`assessment-draft-provider.ts:71-74`). No migration (Gate:33). `risk-scale-rules.integration.test.ts:85`, :141, :425 | closed |
| T-18-15 | 18-06 | Repudiation | Overridden ratings | medium | mitigate | A departing rating needs a 1-500 character reason (`risk-scale.ts:365-367`). Both reasons are history fields (`risk-history-changes.ts:71`). R1 (`40cfb5bb`) refuses a non-human caller with 403 before any lock or read (RW:561-564, :587, :626) and inside the lock (:292). `risk-scale-rules.integration.test.ts:100`, :117, :292. Residual BS-04: AR-18-03 | closed |
| T-18-16 | 18-06 | Information disclosure | Participant projection | high | mitigate | Only the two reasons join the participant item (`assessment-scope.ts:1421-1425`), behind the being-prepared mask (:1433). `participant-read.integration.test.ts:250-259`, :313 (closed key set); `risk-scale-rules.integration.test.ts:387` | closed |
| T-18-63 | 18-06 | Repudiation | Stored decisions, reviews and contest points | high | mitigate | `DECISION_SCOPE_V1` and `REVIEW_SCOPE_V1` are byte-identical to the base, ignoring comments (`decision-fingerprint.ts:35-66`). V2 sits beside them (:69-85). `FIELD_SETS[1]` is a frozen literal (`snapshot-comparison.ts:31-55`), and `FINGERPRINT_TO_FIELD_SET` is `{1:1, 2:2}` (:58). The tests were committed first. `decision-fingerprint.unit.test.ts:122`, :144, :163, :177; `snapshot-comparison.unit.test.ts:123`, :141. Residual BS-05: AR-18-04 | closed |
| T-18-17 | 18-07 | Elevation of privilege | `saveRiskChanges` route | high | mitigate | `function.risk_table.changes_api` is granted to `role.security_analyst` only (Cat:124, :1837-1844). Pol:38-45 and :278 (human-only literal), checked at :765-768. RTR:22-25 names `idambox-keycloak`. RTC:150 checks the analyst scope. BB-04 (`993956ee`) adds RTC:123-127, :154, :156. The actor is `ctx.state.idamboxUser` (RTC:61-65). M:2365; `authorization-matrix.integration.test.ts:363`, :352; `risk-changes.integration.test.ts:268`, :227, :807; `authorization-policy.unit.test.ts:956` (TS-02) | closed |
| T-18-18 | 18-07 | Tampering | Cross-assessment rows | high | mitigate | RC:433-448 reads every named risk once inside the transaction. An absent risk, or one from another assessment, is a 404 before any write, and the withdrawn check (RC:449) comes after it. `risk-changes.integration.test.ts:312`, :807 (TS-05 `fece4802`: one 404 body for foreign, absent, fabricated and foreign-withdrawn risks) | closed |
| T-18-19 | 18-07 | Tampering | Stale overwrites | high | mitigate | RC:459-477 runs per-cell `compareCellBases` (`compare-and-set.ts:76-87`) inside `withMutableAssessmentMutation` (RC:422). The 409 lists every stale cell, capped at 5,000 by R5 (RC:470; `9386fc77`). `risk-changes.integration.test.ts:463`, :359, :909, :924 (TS-03 races, `9bcb2640`) | closed |
| T-18-20 | 18-07 | Denial of service | Oversized batches | medium | mitigate | RCB:141-142, :176-182 (1,000 entries, 1,000 controls, 50 per row). RC:452-455 counts every stored risk under the lock (R4, `e0bdee41`). koa-body's 1 MiB default holds (`middlewares.ts:27-36`). `risk-changes.integration.test.ts:324`, :389, :440, :939 (race at 999 risks) | closed |
| T-18-21 | 18-07 | Repudiation | Bulk edits | medium | mitigate | RC:418-419 makes one `randomUUID` batch with source `table` or `import`. `risk-history.ts:44-46`, :156-157 refuse a batch source without its UUID. The rows are written inside the act's transaction. `risk-history-changes.unit.test.ts:220`; `risk-changes.integration.test.ts:93`, :137, :180 (TS-09 `df4fa1bf`, rollback) | closed |
| T-18-22 | 18-07 | Elevation of privilege | Round locks | high | mitigate | One `withMutableAssessmentMutation` call (RC:422-430) runs `assertAssessmentEditable` under the assessment lock (`assessment-workflow.ts:883-884`). BB-03 (`297703f4`) takes the request lock first (RC:343-354, `requestLock: "held"`). `risk-changes.integration.test.ts:289` (released, response round, acceptance round, risk owner, executive approver). See N7 | closed |
| T-18-64 | 18-07 | Repudiation | The review log after a bulk save | medium | mitigate | RC:420 sets `editKind`. RC:428 makes the transition `accepted-edit` only when something changed, and RC:429 names the first changed risk. `REVIEW_EDIT_RISK_KINDS` (`review-currency.ts:27-31`) and the web parsers (`review-schema.ts:23`; `history-schema.ts:58`) hold both kinds. `risk-changes.integration.test.ts:208`, :609 (a no-op withdraws nothing) | closed |
| T-18-65 | 18-07 | Repudiation | Automated edits | medium | mitigate | `analystEditSource(humanAnalyst)` (RW:244-246) is fed by `isHumanSecurityAnalyst` on the resolved user (`csrm-risk.ts:215`, :238; `csrm-control-implementation.ts:52-54`, :98, :118, :137). It is fixed at write time (RW:220-237). `risk-changes.integration.test.ts:759` | closed |
| T-18-66 | 18-07 | Repudiation | Off-contract history rows | medium | mitigate | `risk-history.ts:267-299` serves an off-contract kind or source as `unrecognised` and logs a count and the risk id only. The web parses each row with `.catch('unrecognised')` (`risk-curation-schema.ts:65-70`). `risk-changes.integration.test.ts:779`; `risk-curation-service.test.ts:115`; `risk-curation-domain.test.ts:362` | closed |
| T-18-23 | 18-08 | Tampering | Exported and error-report cells | high | mitigate | Every text cell and header goes through `sanitizeSpreadsheetCell` (`csv-writer.ts:33`, :44; `xlsx-writer.ts:32`, :92). The error report strips the mark and lets the writer add it back (RI:1016-1021, :1101-1109). The export goes through `runFixedTableExport` (`risk-table-export.ts:349`). `risk-import.unit.test.ts:563`; `risk-table-export.unit.test.ts:139`; `risk-table-export.integration.test.ts:114` | closed |
| T-18-24 | 18-08 | Denial of service | Import files | high | mitigate | Phase 19's reader bounds (`import-file.ts:37-49`). The named sheet's part is held to the same bounds (:445, :619-656, :686). The preview refuses past 1,000 risks (RIW:152-162). BI-06 (`09e0cc46`) caps records at 8 MiB each and 64 MiB across both stores (RI:675-702). `spreadsheet-reading.unit.test.ts:655`; `risk-import.unit.test.ts:612`; `risk-import.integration.test.ts:426` | closed |
| T-18-25 | 18-08 | Tampering | Commit after others' saves | high | mitigate | The record keeps each target's `updatedAt` (RI:779-801). `assertNoRiskImportDrift` (RI:869-892) runs as `assertBeforeWrite` under the lock before any refusal or write (RIW:343; RC:444). The preview's old values are the bases, and a conflict maps to drift (RIW:307-312, :347). `risk-import.integration.test.ts:407`, :661 (TS-03 race) | closed |
| T-18-67 | 18-08 | Tampering | Phase 19's administration import | medium | mitigate | The risk column kinds are admitted only in the two risk kinds (`export-vocabulary.ts:92`, :251), and `importColumns` refuses them (:331-345). `csv-import.ts` is unchanged since the base. `export-vocabulary.unit.test.ts:193` | closed |
| T-18-26 | 18-09 | Elevation of privilege | Export by the service identity | high | mitigate | Pol:135 (human-only export), :385 (service identity refused), :771-778 (underlying read). RTR:54-59 sets `underlyingRead` to the analyst `findOne`, and `docs/references/served-operations.json` records it. M:2391, M:248; `risk-table-export.integration.test.ts:153`, :191 (TS-05); `served-operations.integration.test.ts:965` | closed |
| T-18-27 | 18-09 | Information disclosure | Export scope | high | mitigate | REW:91-140 builds the rows from the analyst detail's loaders and projection (`csrm-assessment.ts:520-560`) and returns null, a 404, for a missing assessment (REW:103; RTC:235). Withdrawn rows appear only under `show: withdrawn` (`risk-table-export.ts:129-130`). BI-05 (`655cb793`) fixed `notOnScale`. `risk-table-export.integration.test.ts:136`, :153, :209 (TS-08 `f9fea112`) | closed |
| T-18-28 | 18-09 | Spoofing | Preview tokens | high | mitigate | Records are bound to the actor, assessment and table (RI:735-737, :764-773). A token for anyone else is 409 `IMPORT_REVIEW_EXPIRED` (RI:759-761, :813-826), and the digest is compared (RI:823). The actor is the resolved IdamBox User (RTC:138-144). BI-09 (`998f1bbc`) puts the 404 before the upload is read (RIW:329-331). `risk-import.integration.test.ts:387`, :235 (TS-11 `2a9d2fa9`), :328, :578 (TS-05) | closed |
| T-18-68 | 18-09 | Repudiation | The review log after an import | medium | mitigate | `source: { kind: "import" }` (RIW:340) makes `editKind` `import-committed` (RC:420). `risk-import.integration.test.ts:158`, :176 (a no-op withdraws nothing) | closed |
| T-18-29 | 18-10 | Information disclosure | Another analyst's personal view | medium | mitigate | Own views are filtered by owner (SV:239-246). Shared views are other owners' `visibility: analysts` views (SV:258-266). `viewToChange` answers 404 for another analyst's personal view or an unknown id (SV:325-331). There is no read-by-id operation. `saved-views.integration.test.ts:184`, :102, :403 (TS-05) | closed |
| T-18-30 | 18-10 | Tampering | A shared view changed by a non-owner | medium | mitigate | SV:329 refuses with 403 `NOT_VIEW_OWNER`. Save as is `createSavedView`, whose owner is always the actor (SV:303). `saved-views.integration.test.ts:184` | closed |
| T-18-31 | 18-10 | Denial of service | View count and size | low | mitigate | 50 views per owner and key (SV:27, :301), names of 1 to 80 characters (SV:176-180), 16,384 bytes per definition (`risk-table-view.ts:28`, :266), and the strict write parse (SV:198-204). BB-01 (`a2043158`) adds the owner's advisory lock (SV:101, :110-128). `saved-views.integration.test.ts:233`, :256, :492 (TS-03); `saved-views-owner-lock.unit.test.ts:74`. See N6 | closed |
| T-18-69 | 18-10 | Elevation of privilege | Saved-view routes | medium | mitigate | Cat:127, :1888-1898 grant `role.security_analyst` only. Pol:50-55 and :281 hold the literals. All four routes name `idambox-keycloak` (`csrm-saved-view` routes :20-43), and the controller refuses again unless `humanAnalyst` (:38-45). No core router. M:1093-1170; `saved-views.integration.test.ts:341`; `authorization-policy.unit.test.ts:970` (TS-02); `lms-transport-identity.unit.test.ts:170`; `risk-table-schema.integration.test.ts:247` | closed |
| T-18-32 | 18-11 | Tampering | Silent overwrite from the table | high | mitigate | `changeSetToRequest` (`RT/risk-table-domain.ts:513-551`) sends a base for every edited field (:524-528) and the stage's rating and reason bases (:529-536). Undo uses the saved values as bases (`risk-table-save-outcome.ts:74-97`). WR-01 (Critical, `e7f181c2`) keeps the sheet form's base from the value edited (`risk-editor.tsx:324-325`, :339, :353-354, :474-481, :529). `risk-table-domain.test.ts:261`, :276; `risk-table-saving.test.tsx:168`, :352, :374; `risk-editor.test.tsx:359`, :393, :456 | closed |
| T-18-33 | 18-11 | Elevation of privilege | Edit controls shown where the server refuses | medium | mitigate | `saveRiskChangesAction` (`RT/risk-table-actions.ts:123-131`) only parses its input and calls the `server-only` service. Every refusal maps through family X, and the change set is kept. WG-08 (`a6e6d700`) handles a thrown or failed load. `risk-table-actions.test.ts:58`, :98, :118; `risk-table-saving.test.tsx:263`, :293, :484 | closed |
| T-18-34 | 18-11 | Repudiation | Undo of a save | low | mitigate | Undo is a new save of updates only (`risk-table-save-outcome.ts:96`), written with source `table` (RC:419). A `changed: false` save writes, withdraws and revalidates nothing (RC:428; `risk-table-actions.ts:130`). `risk-table-saving.test.tsx:352`, :439; `risk-table-actions.test.ts:91`; `risk-changes.integration.test.ts:609` | closed |
| T-18-73 | 18-11 | Denial of service | `refusal-copy.ts` on measured routes | low | mitigate | Family X is in `W/src/lib/api/risk-table-refusal-copy.ts`, and `refusal-copy.ts` is unchanged since the base. The Risks route is 299,456 of 300,000 at F. `risk-table-refusal-copy.test.ts:149`, :155; `W/e2e/performance.spec.ts:55`, :142 | closed |
| T-18-35 | 18-12 | Information disclosure | Person editor search | medium | mitigate | `PersonCellEditor` uses 17-15's `OwnerCombobox` (`RT/cell-editors/picker-cell-editors.tsx:5-6`, :68-79), unchanged since the base. It calls `searchActiveUsersAction` (`assessment-actions.ts:132-134`, `min(2)`; :351-357). Strapi caps results at 20 and logs each search (`csrm-risk.ts:269-281`). `cell-editors.test.tsx:258`; `people-search.integration.test.ts:128`, :145, :175 | closed |
| T-18-36 | 18-12 | Tampering | Session-stored change set | low | mitigate | The change set is kept in `sessionStorage` under the owner key and the assessment (`session-drafts.ts:69`; `risk-table-session.tsx:21-33`). It is parsed closed (:41-67), and rows no longer present are dropped and counted (:82-104). Strapi re-checks the bases (T-18-19). `risk-table-domain.test.ts:492`, :504, :512, :524 | closed |
| T-18-74 | 18-12 | Tampering | The readiness row's cell link | low | accept | The premise holds. `firstScaleCell` (`RT/risk-scale-domain.ts:262-274`) is pure, reads served values and returns a field name. Its only caller builds a link target (`release-readiness-summary.ts:62`). Release stays gated by Strapi's readiness. AR-18-02 | closed (accepted) |
| T-18-37 | 18-13 | Tampering | Pasted HTML (XSS) | high | mitigate | `RT/risk-table-clipboard.ts:144-148` parses into an inert `DOMParser` document and reads `textContent` only, and :161-165 prefers `text/plain`. The only paste entry is `RT/risk-table-clipboard-ui.tsx:197-201`. No HTML sink under `W/src` or `W/app`. `risk-table-clipboard.test.ts:74` (script, `onclick`, `onerror` and `onload` never run) | closed |
| T-18-38 | 18-13 | Tampering | Formula injection through copy | high | mitigate | Every copied text cell and header passes `sanitizeSpreadsheetCell` in both flavours (`risk-table-clipboard.ts:62-82`). Text cells carry `mso-number-format:'\@'` (:54, :69), and the HTML is escaped (:50-60). Every write goes through `writeClipboardRange` (`risk-table-clipboard-ui.tsx:129-145`, :217-223). The web neutraliser is byte-identical to Strapi's. Marks are stripped on paste (`RT/risk-value-convert.ts:202`, :216). `risk-table-clipboard.test.ts:37`, :47, :54; `neutralise.test.ts:14`; the parity fixture | closed |
| T-18-39 | 18-13 | Information disclosure | Name resolution during paste | medium | mitigate | People are searched one distinct name at a time (`RT/paste-preview-dialog.tsx:93-107`, 2 to 100 characters) through `searchActiveUsersAction` to Strapi's hardened `/v1/users` (Pol:371-373; one `people.search` log line per search, `csrm-risk.ts:273-289`; cap `eligible-person.ts:73`). Exact matches only, and several is `many` (`RT/paste-preview-model.ts:122-127`; `RT/risk-table-actions.ts:141-207`). `paste-preview-dialog.test.tsx:146`, :220; `risk-table-actions.test.ts:176-260`. WD-03 (`a80dfb97`) widened the record lookup: S-02 | closed |
| T-18-75 | 18-13 | Tampering | Pasted column kinds | low | mitigate | `RT/risk-value-convert.ts:247-265` reads each kind from `riskImportColumns('assessment-risks')`. Strapi re-validates on save (18-07). `risk-value-convert.test.ts:77`, :91, :98 | closed |
| T-18-40 | 18-14 | Information disclosure | Views list | medium | mitigate | The list's only source is `REC/risks/page.tsx:101` → `saved-views-service.ts:33-46` (`GET /v1/saved_views`, strict parser). Strapi's scope is SV:252-275. `saved-views.integration.test.ts:102`, :184; `saved-views-actions.test.ts:30` | closed |
| T-18-41 | 18-14 | Tampering | Address parameters | low | mitigate | `RT/risk-table-view.ts:259-271` (`parseViewDefinition`: byte cap, schema version, offered keys), and :567-590 (`viewFromSearchParams` drops unknown keys, kinds and directions). `?risk=` opens only a served row (`RT/risk-table.tsx:440-443`). `risk-table-view.test.ts:44`, :95 (WD-10), :108, :130 | closed |
| T-18-42 | 18-15 | Tampering | Sheet overwriting the table's unsaved changes | medium | mitigate | `RT/risk-detail-sheet.tsx:527-537` takes the held count from the change set. `risk-editor.tsx:660-681` wraps the form in `<fieldset disabled>`, with Save changes and Discard. `risk-editor.test.tsx:489`, :503; `risk-detail-sheet.test.tsx:375` | closed |
| T-18-43 | 18-15 | Tampering | Stale single-risk saves | high | mitigate | `risk-editor.tsx:526-541` sends `bases` for every submitted field, with per-field conflicts at :553-556 and :608. The only `updateRiskAction` caller is `risk-editor.tsx:536`. Fix pass: WR-01 (Critical; `524787c9` test, `e7f181c2` fix) keeps each base from the value edited. `risk-editor.test.tsx:289`, :315, :359, :393, :456. Strapi's refusal is T-18-13 | closed |
| T-18-76 | 18-15 | Information disclosure | `loadRiskSheetAction` | medium | mitigate | `RT/risk-table-actions.ts:219-224` (strict input), :238-270 (proposals, jobs, runs and rounds narrowed to the risk; WD-09 `c9b5ac91` drops run-wide adjustments), :272-294. `myResponse` is the viewer's own record (R15). `risk-table-actions.test.ts:300` (no `risk-2` in the payload), :331 | closed |
| T-18-77 | 18-15 | Repudiation | The history sheet's sources | medium | mitigate | `risk-curation-domain.ts:735-743` names `table`, `import`, `Security Analyst Agent (automated)` and `Source: not recognised`. `risk-curation-schema.ts:66`, :70 use `.catch('unrecognised')`, so no row is dropped. `risk-curation-domain.test.ts:487`, :362, :367; `risk-curation-service.test.ts:115` | closed |
| T-18-44 | 18-16 | Repudiation | Lost negative cases while moving specs | medium | mitigate | `PD/18-16-SUMMARY.md:182-198` records the counts before and after. Re-counted at HEAD over every e2e file modified since the base (`expect(`, `expectNotFoundForMaya`, `expectApiRefusals`, `expectNoOpenContestPoints`, `expectNoHorizontalOverflow`, `@journey`): no count is below the base, and no e2e file was deleted | closed |
| T-18-80 | 18-16 | Repudiation | Absence checks once the Overview has no cards | medium | mitigate | `openRiskSheet` waits for `[data-risk-card]` (`W/e2e/helpers/assessment-release.ts:116-136`), and so does `openEditorRiskCard` (`response-journey.ts:217-222`). The absence checks read the loaded sheet (`risk-owner-journey.spec.ts:629-633`, :784-788, :823, :1155-1157; `response-stage.spec.ts:185-187`) | closed |
| T-18-81 | 18-16 | Tampering | Shared harness state between specs | medium | mitigate | **Two of the three parts hold.** No contest-point clean-up is dropped (`contest-points.spec.ts`: `finally` 15→15, tidy-ups 14→14, `afterAll` 1→1, `expectNoOpenContestPoints` 3→3; `risk-owner-journey.spec.ts` 2→2). `journey-guards.ts`, `strapi-api.ts`, `playwright.config.ts` and the showcase are unchanged since the base. **The third part, "only the gate's four helpers may change", does not hold:** `W/e2e/helpers/focus.ts` changed in `feda414b` (group E, WG-05). With S-01. See "Open threat" below. **Closed in group U:** `apps/csrm/app/globals.css` and `W/e2e/helpers/focus.ts` are back to their content at `6a5b9f1f` (= `b33e46cb`; `git diff --name-only 6a5b9f1f..HEAD` on both is empty). The scroll padding is the grid's own: `6f3bc66d` (RED), `3988ab18` (GREEN), then `377deeb1`, where the scroller takes it from the DataTable's overflow hook and the base `[data-overflow="true"]` rule. The geometry check moved into `W/e2e/risk-table.spec.ts` in `cbde2676`, with its assertions and messages; deliberate breaks of each padding fail the WG-05 walk. At `d33d16a8` the ruled static gate passes, and the all-failures copy reports no group (`$S/18-post/U-static-ruled-2.log`, `U-static-allfail-2.log`) | closed |
| T-18-45 | 18-17 | Information disclosure | Overview figures | low | mitigate | `RT/risks-summary.tsx:25`, :45-55 apply `applyRiskTableView` over the same rows, which come from the one analyst read (`REC/page.tsx:142`). `risks-summary.test.tsx:104`, :155 | closed |
| T-18-82 | 18-17 | Information disclosure | `(record)/layout.tsx` | medium | mitigate | `REC/layout.tsx:24` runs the gate before any read, and :26-27 render `children` alone on a failed read. `canViewerReviewAssessments` is unchanged and presentation only (`analyst-review-gate.ts:16`). `analyst-route-gate.test.tsx:559`, :518 (WR-12, `c31e2c66`) | closed |
| T-18-83 | 18-17 | Tampering | The Overview's fragment forward and redirects | low | mitigate | `RT/risk-table-arrival.ts:96-107` (`fragmentRisk` names only a served risk), :112-118 (closed values; `awaiting` built through `searchParamsFromView`). The forward runs after the gate and before the read (`REC/page.tsx:64-77`). WR-03's client forwarder (`RT/risks-forward.tsx:15`, `5074d56e`) appends only `location.hash` to a server-built path. `risk-sheet-links.test.ts:81`, :102, :129; `analyst-route-gate.test.tsx:401`, :413, :419 | closed |
| T-18-84 | 18-17 | Denial of service | The layout on the Risks route | medium | mitigate | `REC/layout.tsx:3-7` imports no editor or card module. The Risks route is 299,456 of 300,000 at F (R14's floor is 299,850; `F-perf-1.log`) | closed |
| T-18-46 | 18-18 | Information disclosure | Participant columns | high | mitigate | `RT/participant-risk-table.tsx:29-35`, :100 hold the column set, with no `aiValuesToConfirm`, `riskType` or `comments`. The rows come only from the participant read (`released-assessment.tsx:959-966`). `participant-risk-table.test.tsx:69` | closed |
| T-18-47 | 18-18 | Elevation of privilege | Participant or Maya attempting edits | high | mitigate | No edit controls are rendered (`participant-risk-table.test.tsx:69`). Maya gets a 404 in the UI and the read API (`W/e2e/risk-table.spec.ts:1503-1515`). Strapi refuses every Phase 18 write: `risk-changes.integration.test.ts:268`, `risk-import.integration.test.ts:328`, :578 (TS-05), `saved-views.integration.test.ts:341`, `risk-table-export.integration.test.ts:153`. See N8 | closed |
| T-18-85 | 18-18 | Denial of service | The participant page's first load | medium | mitigate | The grid is `next/dynamic` (`released-assessment.tsx:445`), rendered only on `Show as table` (:950-966). `/app/assessments/{id}` is 283,618 of 300,000 at F | closed |
| T-18-48 | 18-19 | Tampering | Malicious spreadsheets | high | mitigate | The action re-runs the browser check (`csv-client-parser.ts:21-27`; `RT/risk-table-actions.ts:358-372`). It commits only with `confirmed=true`, the reviewed file and its preview digest (:388-395). Strapi's reader bounds and digest binding are T-18-24 and T-18-28. `risk-table-actions.test.ts:428`, :438; `risk-import-flow.test.tsx:91`, :109; `analyst-route-gate.test.tsx:518` | closed |
| T-18-49 | 18-19 | Information disclosure | Exported unsaved or wider data | medium | mitigate | `RT/risk-table-actions.ts:462-488` sends the view only. `RT/risk-table-schema.ts:236-250` is strict and holds no rows. The unsaved note is `RT/risk-table-export-copy.ts:21-24`. `risk-table-export-copy.test.ts:6`, :10; e2e `risk-table.spec.ts:1700`, :1811; `risk-table-export.integration.test.ts:153` | closed |
| T-18-50 | 18-19 | Repudiation | Gate evidence | low | mitigate | `PD/18-19-SUMMARY.md:217-293` records `GATE_STATIC_PASSED` with each group, the suite counts, eight `ROUTE_BYTES` lines, and lms 133→133 and 161→171. That record is from the 18-19 gate. The final gate at HEAD has not run yet. See N9 | closed |
| T-18-86 | 18-19 | Tampering | The gate's static checks during the phase | high | mitigate | The gate and the allow-list were committed in `9d5c0571`, an ancestor of the base. `git diff b33e46cb..HEAD` over both is empty, and the working tree equals HEAD. The E-5 ruled copy differs from the frozen script only on lines 12, 53 and 59. The only merge after the resume base, `e60eb20c`, is a no-op. The wrapper's integrity proof is `PD/18-19-PLAN.md:242` | closed |
| T-18-87 | 18-19 | Denial of service | The import route's first load | low | mitigate | The route is in `KEY_ROUTES` (`W/e2e/performance.spec.ts:153`) with no override (:78-83). Its boundary `REC/risks/import/loading.tsx` is a server skeleton. `zod-client-boundary.test.ts:154`; `route-boundary-client-imports.test.ts:53`. 259,372 of 300,000 at F | closed |
| T-18-SC | all 19 (audited at 18-01) | Tampering | npm installs (18-05: `@tanstack/react-virtual`, conditional) | low (accept); high (mitigate) in 18-05 | accept | The premise holds. `git diff b33e46cb..HEAD` changes no tracked `package.json`, `pnpm-lock.yaml` or `pnpm-workspace.yaml`, and adds or deletes no manifest (re-checked by lanes B and C). **18-05's form:** `SPIKE_DECISION=pass` (`PD/18-05-SUMMARY.md:122`), so Task 4 was skipped and nothing was installed. There is no `@tanstack/react-virtual` anywhere, and `@tanstack/react-table` is 9.2.4 at the base and at HEAD. Gate:41. AR-18-01 | closed (accepted) |

*Status: open · closed. Disposition: mitigate (implementation required) · accept (documented risk) · transfer (third-party).*

---

## The threat open at the audit (closed in group U)

**T-18-81 (Tampering, medium, below `block_on: high`, non-blocking): open at the audit, closed in group U.**
- **What the mitigation needs:**
  - no move drops a contest point's clean-up;
  - only the gate's four helpers may change;
  - the tree is clean after each run.
- **The first and third parts hold at HEAD.**
- **The second part does not:** `git diff --name-only b33e46cb..HEAD -- apps/csrm/e2e/helpers` lists five files. The fifth is `helpers/focus.ts`, changed in `feda414b` (group E, WG-05's e2e half). That diff only adds a geometry check for the grid's sticky header row and Risk number column. It holds no shared state, so the harness vector itself stays closed.
- **What goes wrong:** the change breaks two freezes, together with S-01's second file:
  - **The frozen gate.** The ruled copy of the static gate fails `lms-fixed-inputs` and `e2e-helpers` at HEAD. A dry run of the ruled copy that continues past each failure reports exactly those two groups and no other (`$S/18-post/static-dry-2.log`).
  - **lms's evidence.** `focus.ts` is one of lms's frozen visual inputs (S-01).
- **Why it needs a decision:** the approved proposal (E-11) names `focus.ts` in group E's files. The same proposal says no fix touches an lms fixed input, and `group-common.md`'s stop list treats one as a stop. So it can't just be closed without a decision.

**Disposition (the worker's, recorded at this audit):**
- **Both files go back to their base content:** `apps/csrm/e2e/helpers/focus.ts` and `apps/csrm/app/globals.css` (S-01).
- **The behaviour moves into Phase 18's own files in group U, the next group:**
  - the sticky header and column geometry check moves into the risk-table spec's own code;
  - the scroller's scroll padding moves onto the scroller in the grid's own module.
- **So nothing frozen changes:** lms's frozen inputs and digests and the gate's `e2e-helpers` set are left as they were. No ruled exception and no lms re-baseline is needed.
- **T-18-81 closes in group U.** It closes once the restored files match the base and the gate's `lms-fixed-inputs` and `e2e-helpers` groups pass at the final HEAD.
- **Closed in group U (2026-11-23).** `globals.css` and `helpers/focus.ts` match `6a5b9f1f` (equal to `b33e46cb`); the scroll padding comes from the DataTable overflow hook and globals.css's base rule (`3988ab18`, `377deeb1`), and the geometry check lives in `risk-table.spec.ts` (`cbde2676`). Both static dry runs (`static-allfail.sh` and the ruled copy) read `GATE_STATIC_PASSED` at `25fcc49b` (`$S/18-post/U-static-*-final.log`).

---

## Unregistered flags

These are the two flags outside the register. Lane C raised them as U-1 and U-2. They are renamed S-01 and S-02 here so they don't clash with `18-UI-REVIEW.md`'s ids.

- **S-01 (cross-workstream, medium; goes with T-18-81): lms's frozen visual inputs changed in the fix pass and the change was not recorded.** Neither `18-REVIEW-DISPOSITION.md` nor any group return mentions it.
  - **The files:** two files listed in `W/e2e/phase2-visual.manifest.json` changed since the base:
    - `apps/csrm/app/globals.css`, kind `token` (`cfee31ab`, group W2, WG-05's `[data-slot="data-grid-scroller"]` scroll padding);
    - `apps/csrm/e2e/helpers/focus.ts`, kind `fixed` (`feda414b`, group E).
  - **The gate:** the `lms-fixed-inputs` group requires every fixed and token input to be unchanged since the base. It runs before `e2e-helpers`, so the frozen script stops at `GATE_STATIC lms-fixed-inputs`, and the ruled copy does too.
  - **lms's own check:** `scripts/lms/verify-visual-evidence.mjs --after` accepts a token change, but it reports `Input digest mismatch: apps/csrm/e2e/helpers/focus.ts` unless lms records an operator-reviewed exception. That exception is lms's to write, not csrm's.
  - **Impact:** the integrity of another workstream's frozen evidence. There is no confidentiality impact.
  - **Disposition:** as for T-18-81. Both files are restored to their base content and the behaviour moves into Phase 18's own files (group U). Group U measures the grid's module against R14's byte line. S-01 closes with T-18-81.
  - **Closed in group U,** with T-18-81: both files match `6a5b9f1f` again (`3988ab18`, `cbde2676`), so lms's frozen inputs and digests are unchanged and no lms exception is needed. The grid's module went down 56 bytes on the Risks route (299,462 to 299,406; `377deeb1`), and the gate's `lms-fixed-inputs` and `e2e-helpers` groups pass at `d33d16a8`.
- **S-02 (low): the paste's record lookup can make many reads.** Since WD-03 (`a80dfb97`; W1 decision 3, still pending the pilot's confirmation), `resolvePasteValuesAction` reads up to 10 pages of 100 per value (`RT/risk-table-actions.ts:157-183`).
  - **The bound:** up to 200 values are allowed per call (:143-146), so one direct Server Action call can make up to 2,000 sequential Strapi list reads. It is analyst-only and read-only.
  - **Stale text:** the 18-13 SUMMARY's threat-flag text (`PD/18-13-SUMMARY.md:250-253`: "it reads at most one bounded page per value") is out of date, and so is the comment at `RT/risk-table-actions.ts:200`.
  - **Proposed disposition:** an accepted risk (AR-18-05), pending the pilot's confirmation of W1 decision 3. If the pilot does not confirm it, the alternative is a per-call page budget, for example 200 reads per call.

---

## Accepted Risks Log

| Risk ID | Threat Ref | Rationale | Accepted By | Date |
|---------|------------|-----------|-------------|------|
| AR-18-01 | T-18-SC | Eighteen plans say no package is added and the lockfile is unchanged. 18-05's conditional install did not happen (`SPIKE_DECISION=pass`). That holds over `b33e46cb..HEAD`: no tracked manifest or lockfile changed, and none was added or deleted. | Phase 18 plans (plan disposition) | 2026-11-23 |
| AR-18-02 | T-18-74 | `firstScaleCell` only chooses which cell takes focus. It is derived from served values, grants nothing, and Strapi's readiness stays the gate for release. | Phase 18 plans (18-12's disposition) | 2026-11-23 |
| AR-18-03 | T-18-15 (code review BS-04) | **What happens:** with no input change, a human analyst can move a departing rating to another departing rating and keep the stored reason, without sending a new reason in the same write. The code follows record 1 rule 5 ("sent in the same write or already stored"), which is looser than T-18-15's wording. **Why it is accepted:** the act is still recorded, because the rating change has its own history row with actor and time. R1 closes this path for any caller that is not a human Security Analyst (RW:292; `risk-scale-rules.integration.test.ts:292`). | The pilot, E-11 (`444b5dba`) | 2026-11-22 |
| AR-18-04 | T-18-63 (code review BS-05) | **What happens:** after a review taken at fingerprint version 1, an edit that changes only a reason reads as an unchanged section in "changed since review". **Why it is accepted:** the review is still withdrawn, and the review log names the edit (ruling 11). Only reviews taken before deployment are affected. | The disposition that E-11 approved (`444b5dba`) | 2026-11-22 |
| AR-18-05 | T-18-39 (S-02) | **What happens:** since WD-03, `resolvePasteValuesAction` can make up to 2,000 sequential Strapi list reads per call (200 values × 10 pages of 100). **Why it is proposed for acceptance:** the reads are analyst-only and read-only, and each one is scoped by Strapi. The 18-13 SUMMARY's threat-flag text ("at most one bounded page per value") is out of date. **If the pilot does not confirm:** a per-call page budget instead. | **Pending:** the pilot's confirmation of W1 decision 3 | 2026-11-23 (proposed) |

*Accepted risks do not resurface in future audit runs. AR-18-05 takes effect only once the pilot confirms it.*

---

## Notes

None of these blocks, and none is an unregistered flag.

- **N1 (T-18-12): the 1,000-risk lag check has not run since 18-05.** The 1,000-risk thresholds were last asserted in 18-05.
  - Since then, plans 18-11 to 18-18, W2 (WG-01 to WG-21) and F (`70d51df4`, a layout effect in `data-grid.tsx`) changed the grid. E's final run asserted only the 150-risk fixture, and no lag run has followed F.
  - **The worker runs `RISK_TABLE_LAG_1000=1` with `risk-table-performance.spec.ts` once in group U.**
  - Bytes: F measured before its own +32-byte change, so HEAD is about 299,488 bytes, still under 300,000.
- **N2 (T-18-01): R2's 255 half was built before E-12.** R2's 255 half (`ea2407d1`) was built in group B part 1, but E-11 says "before any of them is built". It changes no contract:
  - `VALUE_TOO_LONG` is already a cell reason in the record approved on 2026-11-19.
  - It refuses only values the 255-character column already refused: a PostgreSQL 500, or Strapi's own 400 on SQLite.
  - Group B's return listed it as done when the pilot approved E-12.
- **N3 (T-18-05): BB-04 reads the grants before the body bounds.** BB-04 (`993956ee`) puts the `humanFact` grants read ahead of the body parse (RTC:156). It is the policy's own fixed-cost read of the caller's grants and doesn't grow with the body. So the body bounds still come before any read the body drives.
- **N4 (T-18-09): the web's 1,000,000-byte check covers paste only** (`paste-preview-model.ts:320`). An oversized typed or filled save relies on Strapi's 413, which the web shows as a generic failure. That is a user-experience gap, not a denial of service, because the 413 comes before the handler.
- **N5 (B2 deviation 4).** Since BB-03, a person-naming PATCH or create on an assessment with no request reads `CSRM assessment edit transition is invalid.`. Only stored data and an analyst caller can reach it, so it is not an existence oracle.
- **N6 (T-18-31; R-08-37, TE-10 `0172bbea`): the lock runs on PostgreSQL only.** T-18-31's cross-process cap rests on BB-01's `pg_advisory_xact_lock` (SV:101). That lock names no table and no `idambox_users` SQL (`saved-views-owner-lock.unit.test.ts:100`). It runs on PostgreSQL only, and no suite runs on PostgreSQL. The in-process queue and SQLite's single writer are proven (`saved-views.integration.test.ts:492`; `saved-views-owner-lock.unit.test.ts:91`).
- **N7 (T-18-22): the held lock mode skips the request re-check.**
  - **The code:** the bulk save and the import commit pass `requestLock: "held"` (RC:423). In that mode the wrapper passes `lockedRequestId` null (`assessment-workflow.ts:860`), so its `ASSESSMENT_CHANGED` request re-check under the row lock (:891) never runs for those two acts. Their request is read before the lock (RC:344-353).
  - **The reach:** only an assessment that moves to another request in that window. The guard (T-18-22) still runs under the assessment lock.
  - **The wording:** B2's decision 7 says the wrapper "re-checks under the row lock". That holds only for the non-held path, so it overstates the held path. The disposition's line in `18-REVIEW-DISPOSITION.md` should say so.
- **N8 (T-18-47; TE-05, R11): the e2e refusal probes are deferred.** The e2e refusal probes of the Phase 18 write endpoints are deferred by R11 to Phase 20. The Strapi suites cited in T-18-17, T-18-26, T-18-28 and T-18-69 prove each refusal. The disposition cites stale line numbers for these Strapi tests (:215, :276), but the tests exist at the lines given in the register.
- **N9 (T-18-50, T-18-86): the final gate has not run at HEAD yet** (E-11). As things stand it would stop at `lms-fixed-inputs` (S-01). It is expected to pass once group U restores the two files. Group U did; both static dry runs pass at `25fcc49b`.
- **Smaller items from lane B:**
  - BI-10's 200-character bounds count UTF-16 units, which is at least as strict as counting characters.
  - BB-04's in-handler human refusal covers the two writes only. The preview, template and error report rely on the policy, which refuses first.
- **Controls that rest on fix-pass commits.** All are in place at HEAD:
  - T-18-15 rests on R1 (`40cfb5bb`).
  - T-18-17 rests on BB-04 (`993956ee`).
  - T-18-19 and T-18-20 rest on R4 and R5 (`e0bdee41`, `9386fc77`).
  - T-18-22 rests on BB-03 (`297703f4`).
  - T-18-24 rests on BI-06 (`09e0cc46`).
  - T-18-27 rests on BI-05 (`655cb793`).
  - T-18-28 rests on BI-09 (`998f1bbc`).
  - T-18-31 rests on BB-01 (`a2043158`).
  - T-18-32 and T-18-43 rest on WR-01 (`524787c9`, `e7f181c2`).
  - T-18-76 rests on WD-09 (`c9b5ac91`).
  - T-18-82 rests on WR-12 (`c31e2c66`).
  - T-18-83 rests on WR-03 (`5074d56e`).
  - T-18-06 rests on WG-02 (`08dceede`).
  - T-18-33 rests on WG-08 (`a6e6d700`).
  - The refusal-parity rows rest on TS-05 (`fece4802`).
- **Cross-cutting results:**
  - **Refusal parity holds on every Phase 18 operation.** A non-grant caller gets the policy's 403 before any record is read, with the same body on a real and a fabricated id (TS-05).
  - **Requestor isolation holds.** `owner`, `other` and `riskOwner` get 403 in every matrix row, and Maya gets a 404 in the UI and the API.
  - **AI stays advisory.** The bulk save, the import and saved views are human-only (Pol:278, :281; TS-02), and `risk-table-write-scan.unit.test.ts:175` (TS-04 `d4d0bd10`) proves no AI module reaches the bulk core.
  - **Authorisation is in Strapi only.** It is never on the auth mode or navigation.
  - **The shared backend:** no new reach into another workstream's tables. The saved view's owner is a one-way `manyToOne` to `idambox-user`, and nothing under `B/src/iam` changed. S-01 is the one reach into another workstream's front-end evidence.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-11-22 to 2026-11-23 | 76 (75 numbered threats, no duplicates across plans; T-18-SC once) | 75 (73 mitigated; T-18-SC and T-18-74 accepted, AR-18-01 and AR-18-02). Also logged: AR-18-03 and AR-18-04 (BS-04, BS-05; E-11) and AR-18-05 (S-02, pending the pilot) | 1 non-blocking: T-18-81 (medium), with S-01. It closes in group U, where both lms frozen inputs return to their base content. Blocking: 0 | GSD security auditor, a code-level L1 run at `ab7dec5a` (code at `70d51df4`) in three read-only lanes: A (18-01 to 18-06 and T-18-SC), B (18-07 to 18-12) and C (18-13 to 18-19). Each mitigation was traced to `file:line` and to a test that can fail. It re-ran over `b33e46cb..HEAD`: the freeze, the approval lines and their order, the contract delta, count and digests, dependencies, refusal parity, Requestor isolation, AI advisory, authorisation in Strapi, the shared backend, the harness boundary and the frozen gate (with a dry run of the ruled copy, `static-dry-2.log`). It read the fix pass `444b5dba..70d51df4` for every control it moved |
| 2026-11-23 | 76 | 76 (74 mitigated, 2 accepted) | 0 (T-18-81 and S-01 closed in group U, `95fedb75..25fcc49b`) | The worker, from group U's return: both frozen inputs byte-identical to `6a5b9f1f`, both static dry runs `GATE_STATIC_PASSED` at `25fcc49b` |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in Accepted Risks Log (AR-18-05 pending the pilot)
- [x] `threats_open: 0` confirmed (blocking); `threats_open_non_blocking: 0` (T-18-81 closed in group U)
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-11-23 by the audit (SECURED; its one non-blocking open threat, T-18-81 with S-01, closed in group U). Still to come: the pilot confirms AR-18-05 (W1 decision 3).
