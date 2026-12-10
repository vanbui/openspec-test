---
phase: "21"
slug: "management-dashboards-and-metrics"
status: verified
# threats_open = count of OPEN threats at or above workflow.security_block_on severity (the blocking gate)
threats_open: 0
threats_total: 72
# threats_closed counts every entry with a closing verdict: 69 mitigated (T-21-SC included, mitigate in 21-18), plus 3 accepted (T-21-08, T-21-36, T-21-38).
threats_closed: 72
threats_accepted: 3
# threats_open_non_blocking = OPEN threats below block_on: none.
threats_open_non_blocking: 0
# .planning/config.json sets neither asvs_level nor block_on, so the defaults apply: ASVS level 1 and block_on high.
# The authorisation, scope and SQL threats were also checked at L2 depth (the check exists, at the right boundary, in the right order).
asvs_level: 1
block_on: high
created: "2026-12-05"
---

# Phase 21 — Security

> Per-phase security contract: threat register, accepted risks, and audit trail.

**The register.**
- It comes from the `<threat_model>` blocks of plans 21-01 to 21-18. It holds **72 unique entries**: the numbered threats T-21-01 to T-21-42 (42), the lettered threats T-21-A1 to A7 (7), B1 to B9 (9), C1 to C8 (8) and D1 to D5 (5), and T-21-SC.
- **The plans hold 89 register rows.** One ID repeats: **T-21-SC**, the install entry, is in all 18 plans (18 rows, 17 removed). It is `accept` and low in 21-01 to 21-17 and `mitigate` and low in 21-18; it is recorded once here, as `mitigate`, because 21-18's mitigation was checked and holds. No other ID appears in two plans.
- **89 − 17 = 72.** The register below has **72 rows, one per unique entry.**
  - Dispositions: 69 `mitigate` (T-21-SC included), 3 `accept` (T-21-08, T-21-36, T-21-38).
  - Severities: 19 high, 41 medium, 12 low.
- **The SUMMARYs' threat sections:** every threat ID they name maps to the register. The new surface was also scanned directly (every new route, operation, catalogue Function, SQL builder, parser, web page and Server Action in the phase's 245 changed files); what does not map is under "Unregistered threats".

**How the audit ran.**
- **Auditor:** the GSD security auditor, one read-only lane over plans 21-01 to 21-18.
- **When:** 2026-12-05, at HEAD `392499e31` (branch `csrm`). The audit started at `c8ca37a32`; `392499e31` is a documentation-only commit (21-VALIDATION.md). The phase base is `4d34e541` (`PHASE_21_BASE`, 21-PLAN-CHECK.md:327), and the gate pin is `028aa800` (`PHASE_21_GATE`, 21-PLAN-CHECK.md:351).
- **Configuration:** `.planning/config.json` sets neither `asvs_level` nor `block_on`, so the defaults apply (ASVS L1, `block_on: high`).
- **Method:** git, grep and Read only. No node, pnpm, Strapi, Playwright or test run, no server started, and no `.env` read. One recorded deviation: a read-only `python3 -I` JSON walk of the two catalogue copies to list the roles holding each Phase 21 Function.
  - Each `mitigate` row was traced to the code at HEAD (file:line) and to a test that asserts the property. Each `accept` row's premise was re-checked in the code.
  - Pass status comes from the recorded runs, not from this audit: 21-18's final gate run 2 at `baa870e4f`, EXIT 0 (Strapi 7,852 tests, 7,789 passed, 0 failed, 63 skipped; web 10,525; Playwright 381 passed, 0 failed, 0 flaky, 40 skipped; 21-18-SUMMARY.md:129-132). `apps/` changed after that run only in `c8ca37a32` (P21-E9: `analyst-insights.spec.ts` records its own stage history and round), whose run is owed (R-1).
- **Cross-cutting checks** (answers below, under "Cross-cutting checks"):
  - every new Strapi route behind `csrm-authorization` and the catalogue grants, Security Analyst only for analyst insights;
  - raw SQL bound, never interpolating input;
  - drill-down and list filters parsed by closed shared schemas that refuse unknown values;
  - exports in the same scope as their reads;
  - the stage-transition recorder unreachable from the web;
  - no secrets or `.env` reads; no authorisation branching on the auth mode;
  - the shared backend: lms's transport counts, the human-only count, the bearer count and the two frozen digests;
  - dependencies, CSS and the frozen gate.

Verdict: **SECURED.**
- 72 of 72 entries are closed: 69 mitigated and 3 accepted. **No threat is open**, blocking or non-blocking.
- Three unregistered items were raised (U-1 to U-3). None blocks: U-1 is accepted by the pilot's ruling, U-2 is a web-side robustness defect with no widening, and U-3 is an operator surface shared with every earlier append-only type.
- The residuals R-1 to R-5 are logged below. R-1 (the run owed for `c8ca37a32`) is owed to the pilot before the phase closes.

Short names:
- `B` is `apps/backend`, `BT` is `apps/backend/tests`, and `W` is `apps/csrm`.
- `PH` is this phase directory, `.planning/workstreams/csrm/phases/21-management-dashboards-and-metrics`; `PC` is `PH/21-PLAN-CHECK.md`.
- `Pol` is `B/src/policies/csrm-authorization.ts`, and `M` is `BT/fixtures/authorization-matrix.ts`.
- `Cat` is `docs/references/idambox-csrm-role-function-api-catalogue.json` (byte-identical to `B/src/bootstrap/idambox-csrm-role-function-api-catalogue.json`).
- `CC` is `BT/contract-catalogue.integration.test.ts`, `PS` is `W/e2e/performance.spec.ts`, and `MM` is `W/e2e/management-metrics.spec.ts`.
- `AI` is `B/src/api/csrm-analyst-insight`: `RQ` is `AI/services/report-query.ts`, `RR` is `AI/services/report-records.ts`, `AR` is `AI/services/ai-assistance-repository.ts`, `DS` is `AI/services/dashboard-summary.ts`, and `RC` is `AI/controllers/reports.ts`.
- `RG` is `B/src/api/csrm-risk/services/risk-register.ts`, and `RGQ` is `B/src/api/csrm-risk/services/risk-register-query.ts`.
- `SR` is `B/src/csrm/stage-history/stage-recorder.ts`, and `SHR` is `B/src/csrm/stage-history/stage-history-read.ts`.
- `REQ` is `B/src/api/csrm-assessment-request/controllers/csrm-assessment-request.ts`, and `CS` is `B/src/api/csrm-assessment-request/services/collection-scope.ts`.
- Record 1 is `docs/contract-gaps/phase-21-stage-history.md`, and record 2 is `docs/contract-gaps/phase-21-ai-job-history.md`.
- The insight folds live under `B/src/csrm/insights` (`trend-as-at.ts`, `heat-map-fold.ts`, `ai-run-groups.ts`, `insight-constants.ts`); other backend files are cited by basename.
- Test files are cited by name under `BT/` or `W/src` unless given in full.

---

## Trust Boundaries

| Boundary | Description | Plan |
|----------|-------------|------|
| Plan → persisted schema and published contract | A process-history table and new read operations reach every later phase; they must not change before the governance approval | 21-01 |
| csrm → the shared backend's other workstreams | lms, iam and demo read the contract, the catalogue and the counts Phase 21 moves | 21-01, 21-03, 21-09, 21-11, 21-12, 21-14 to 21-16 |
| Recorded facts → published figures | A wrong rule publishes a wrong figure to risk committees | 21-02, 21-16 |
| Requestor and analyst clients → request update and delete; act transaction → history table | Acts now write process history; rows are written with the act or not at all | 21-03, 21-05 |
| Concurrent acts on one request | Lock order across the request, questionnaire and assessment locks | 21-05 |
| Server figures → rendered figures; shared first-load modules → route budgets | Components compute no figure; a primitive change reaches routes with fixed byte budgets | 21-04, 21-07, 21-08, 21-10, 21-13 |
| Recorded records → aggregate figures and lists | Reads span every request, risk and run in the analyst's scope | 21-06 |
| Analyst client → queue filters and export; Requestor client → My requests and Home | Closed values enter SQL predicates and a file; an owner-scoped read gains a field | 21-07 |
| Analyst client → report, records, trend, heat-map, AI and dashboard reads and exports | Aggregates and per-record rows across the analyst's scope; closed keys and parameters | 21-08, 21-09, 21-11, 21-12, 21-14 to 21-16 |
| Any authenticated caller → the records and heat-map reads; catalogue → grants | A widened Function would expose the lists | 21-09, 21-12 |
| Browser URL → drill-down, register and heat-map reads | Query parameters and `display` are untrusted until the shared schema parses them | 21-10, 21-13 |
| Run record → projection; policy state → controller | Content-bearing columns sit in the same row; the run-read flag decides whether AI figures are computed | 21-14, 21-15 |
| Analyst browser → printed or exported pack | Figures leave CSRM on paper or as files | 21-17 |
| Seed path → append-only history; test harness → Strapi; Playwright run → tree; executor → gate | The fixture is the one other writer of stage rows; specs call Strapi only to prove refusals; a run leaves nothing behind; the gate is the pinned one | 21-18 |

---

## Threat Register

72 rows, one per unique entry (the plans' 89 rows, with T-21-SC deduplicated). Verdicts are at HEAD `392499e31`.

| Threat ID | Plan(s) | Category | Severity | Disposition | Verdict | Evidence |
|-----------|---------|----------|----------|-------------|---------|----------|
| T-21-01 | 21-01 | Tampering | high | mitigate | CLOSED | **Order:** the pilot's approval `c3977132` (P21-E1, PC:341) precedes the first schema commit `b1836d19d` (21-03). **Freeze:** the only `schema.json` added or changed since the base is `B/src/api/csrm-stage-transition/content-types/csrm-stage-transition/schema.json`, the only file in that API folder (no routes, controllers or services). The report operations and vocabularies enter only through `PHASE21_CONTRACT_DELTA` (CC:4093) with before-images. **Gate:** `21-gate-static.sh` is byte-identical to `PHASE_21_GATE`'s copy (`028aa800`, PC:351) and its allow-list equals the base's |
| T-21-02 | 21-01 | Repudiation | medium | mitigate | CLOSED | Dated approval lines: record 1:290 and record 2:79 ("approved by the pilot on 2026-12-03 (G-6)"), both blamed to `c3977132`; P21-E1 (PC:341) records the ruling and commit. **Note:** every commit has the same git author, so "the pilot's commit" rests on the subject and the ruling, not on authorship |
| T-21-A5 | 21-01 | Elevation of privilege | high | mitigate | CLOSED | `git blame` puts both approval lines (record 1:290, record 2:79) in `c3977132`, subject "pilot approves Phase 21's two records…", not in a 21-01 executor commit. The amendments' ruling lines are the pilot's (PC:341-391) |
| T-21-A6 | 21-01 | Information disclosure | medium | mitigate | CLOSED | `## Affected Workstreams` precedes `## Approval` in both records (record 1:261 before :290; record 2:67 before :79). Record 1 names the lms counts (settings 133 unchanged, served → 197), the human-only count and the frozen digests. The shared residual doc carries the R-08-36 and R-08-37 updates (`docs/security/phase-08-residual-risks.md`, 5 changed lines) |
| T-21-03 | 21-02 | Tampering | medium | mitigate | CLOSED | `prepareRisk` returns null on a malformed rating or history row, which is skipped, not guessed (trend-as-at.ts:62-86); a month without data is `{available:false}` (:164). **Tests:** trend-as-at.unit.test.ts:85, :132; heat-map-fold.unit.test.ts:86 |
| T-21-04 | 21-02 | Information disclosure | low | mitigate | CLOSED | The AI folds take operation, status, times, attempt and decision kinds only (ai-run-groups.ts:21-22, :43-63, :152). The repository's projection `AI_RUN_ROW_COLUMNS` holds no instruction, context summary, proposal or decision content (AR:73-100); content is read only for the outcome fold's kinds (AR:406). **Tests:** ai-run-groups.unit.test.ts:60, :73; ai-assistance-repository.integration.test.ts:122, :128 |
| T-21-05 | 21-03 | Tampering | high | mitigate | CLOSED | **No route:** `csrm-stage-transition` has only its `schema.json`; no route, controller or service exists, and the content API has no grant. **Append-only:** the recorder only creates (SR:161); the static guard lists the only writers (`STAGE_WRITERS`, stage-history-guards.unit.test.ts:46-47, :72, :80, :107). **Delete:** a request with history is 409 `REQUEST_HAS_STAGE_HISTORY` (REQ:430-432). **Tests:** stage-history.integration.test.ts:51 (five probes × three identities, 404/405, no mounted route), :240 (delete 409). Admin content-manager: U-3 |
| T-21-06 | 21-03 | Repudiation | medium | mitigate | CLOSED | `enteredAt` is the act's server clock (SR:103, `input.at.toISOString()`); controllers pass only `now: new Date()`, never a body value. `enteredBy` is `ctx.state.idamboxUser`'s documentId (REQ:360). **Tests:** stage-history.integration.test.ts:114 (:127 enteredBy, :129 enteredAt); stage-recorder.unit.test.ts:94, :106 |
| T-21-07 | 21-03 | Tampering | medium | mitigate | CLOSED | The recorder refuses outside a transaction (SR:87), re-locks the request row `FOR UPDATE` (SR:138-147) and appends only on a change from the latest row (SR:99). The PUT runs under `withRequestLock` plus `withStageRecording` and re-reads inside (REQ:369-388; request-lock.ts:49, :61-65). **Tests:** stage-history.integration.test.ts:138 (concurrent submits record one row); stage-recorder.unit.test.ts:133, :139, :153 |
| T-21-A1 | 21-03 | Tampering | high | mitigate | CLOSED | `USER_BEARER_OPERATION_COUNT` 129 (CC:5886) and both digests (CC:5897, :5908) have no diff lines since the base. The Phase 21 additions are reversed by `PHASE21_CONTRACT_DELTA` (CC:4093) through the strips (CC:4194, :4212), innermost in every earlier pin (CC:3545, :3759, :4030) |
| T-21-08 | 21-04 | Information disclosure | low | accept | ACCEPTED | Premise re-checked: chart and matrix hrefs are built by server presentation modules from closed filters (e.g. `heat-map-fold.ts:25`, `:42-43`; the records links from `REPORT_PARAMETERS`); no `dangerouslySetInnerHTML` in any changed file; React escapes text. See the Accepted Risks Log |
| T-21-09 | 21-04 | Tampering | medium | mitigate | CLOSED | Bands, stages and outcomes carry words and icons as well as colour. **Tests** assert accessible names and text: risk-matrix.test.tsx:105; kpi-tile.test.tsx:173; bar-chart.test.tsx:29, :73; risk-trend-chart.test.tsx:47, :99, :120 |
| T-21-A4 | 21-04 | Denial of service | medium | mitigate | CLOSED | `status-badge.tsx` and `globals.css` are unchanged since the base. PS's per-route overrides (PS:86-93) are unchanged; the new routes join `KEY_ROUTES` at 300,000 (PS:68-75, :202, :212). Final figures within limits: 21-18-SUMMARY.md:148-164 |
| T-21-10 | 21-05 | Tampering | high | mitigate | CLOSED | Only `withStageRecording` inside an act's transaction writes (SR:87 refuses otherwise); the static guard pins the writer list (stage-history-guards.unit.test.ts:46-47, :200, :234, :238). **Acts:** the request PUT (REQ:369-388), questionnaire acts (questionnaire-workflow.ts:224, :417, :486; questionnaire-governance-workflow.ts:219-223, :323-335), `assessment-drafted` (assessment-workflow.ts:1525-1532), the release (:1230), send back (acceptance-rounds.ts:658-719) and close-and-reopen (:533-558). **Tests:** stage-history-acts.integration.test.ts:493 (coverage of every act); stage-recorder.unit.test.ts:190 |
| T-21-11 | 21-05 | Denial of service | medium | mitigate | CLOSED | The questionnaire lock takes the request lock first (questionnaire-row-locks.ts:76-85), the order every stage-changing act uses (record 1, "The Recorder, the Acts and the Lock Order", ruling 9). **Test:** stage-history-acts.integration.test.ts:132 (the race) |
| T-21-12 | 21-05 | Repudiation | low | mitigate | CLOSED | Send back records `actor: caller.documentId` (acceptance-rounds.ts:716); close-and-reopen records `actorDocumentId: actor` (:533-558). **Test:** stage-history-acts.integration.test.ts:449 |
| T-21-A2 | 21-05 | Denial of service | high | mitigate | CLOSED | Send back takes `withRequestLock` around `withAssessmentLock` (acceptance-rounds.ts:675-689), the request-first order, with 409 `ASSESSMENT_CHANGED` when the request moved (:687-689). The order is pinned in the contract text (`PHASE21_SEND_BACK_LOCK_ORDER`, CC:4871-4874). **Tests:** send-back.integration.test.ts:786 (held lock), :812 (`ASSESSMENT_CHANGED`). PostgreSQL itself is not run (R-2; R-08-37 updated) |
| T-21-A3 | 21-05 | Repudiation | medium | mitigate | CLOSED | A draft persisted after answers returned records `assessment-drafted` through `withStageRecording` (assessment-workflow.ts:1525-1532). **Tests:** stage-history-acts.integration.test.ts:242, :251 |
| T-21-A7 | 21-05 | Repudiation | low | mitigate | CLOSED | Send back's specification description states the request-then-assessment lock order and 409 `ASSESSMENT_CHANGED`; `PHASE21_SEND_BACK_LOCK_ORDER` pins the text (CC:4871-4874); the before-image keeps both digests (CC:5897, :5908); record 1 names the change |
| T-21-13 | 21-06 | Information disclosure | high | mitigate | CLOSED | The run select is the allow-list `AI_RUN_ROW_COLUMNS` (AR:73-100, used at :332); the served row is rebuilt field by field by `servedAiRunRow` (RR:163-178); the web schema is `.strict()` (`aiRunRowSchema`, report-schema.ts:322-340). **Tests:** ai-assistance-repository.integration.test.ts:122, :128; exports.integration.test.ts:1947 (the AI export has no content); CC:4629 (the specification's AI row schemas carry no content field) |
| T-21-14 | 21-06 | Information disclosure | medium | mitigate | CLOSED | Requests in scope only by `IN_SCOPE_REQUEST_STATUSES` (AR:67; `runsInScope` AR:308-313); active risks only (AR:326-329; `applyActiveRisk` in risk-trend-repository.ts:144-147, `withdrawn: false` :54-55, :283). **Tests:** cycle-times-repository.integration.test.ts:133; risk-trend-repository.integration.test.ts:91-93, :137, :182; ai-assistance-repository.integration.test.ts:162 |
| T-21-15 | 21-06 | Denial of service | medium | mitigate | CLOSED | Every aggregate read is capped: `THROUGHPUT_SAMPLE_CAP`, `TREND_RISK_CAP`, `TREND_HISTORY_ROW_CAP`, `TREND_ID_CHUNK`, `HEAT_MAP_RISK_CAP`, `AI_HEALTH_RUN_CAP`, `AI_FIELD_SAMPLE_CAP` (insight-constants.ts:40, :65, :68, :71, :74, :80, :83), applied at AR:399-401, risk-trend-repository.ts:135-136, SHR:235 and RG:681-682. **Tests:** risk-trend-repository.integration.test.ts:182; risk-heat-map.integration.test.ts:175 |
| T-21-B1 | 21-06 | Denial of service | medium | mitigate | CLOSED | No window function, JSON operator or dialect-specific construct in the changed SQL; cut-offs are bound `Date`s (AR:335-337; SHR:138-162); identifiers are bound (SHR:99-105). Record 1 and R-08-37's update list the constructs for the PostgreSQL run. PostgreSQL itself: R-2 |
| T-21-16 | 21-07 | Tampering | medium | mitigate | CLOSED | `safeReviewStage` and `safeReviewAgeBand` accept closed values only and refuse others 400 `LIST_FILTER_INVALID` (CS:265-275); the stage and band reach SQL as bound values (SHR:128-129 `whereCurrentStage`, :138-162 `whereAgeBand`). **Tests:** list-filter-reason.integration.test.ts:44, :51, :58; review-queue-ageing.integration.test.ts:68, :141 |
| T-21-17 | 21-07 | Information disclosure | high | mitigate | CLOSED (deviation recorded) | `inStage` on My requests comes from `latestStages` over `ownedRequests(connection, requestorId)` only (my-requests.ts:394-400); `inStage` is served only by My requests and the review queue. A direct read of another Requestor's request is Strapi's existing 403. **Deviation:** the plan said 404; the pilot's `9c1be5a6` corrected record 1 to the existing 403 (P21-E3, PC:349), which is no new oracle (the 403 predates Phase 21). **Test:** my-requests.integration.test.ts:1049 (:1080-1088, Maya sees no stage of Jane's; direct read 403) |
| T-21-B2 | 21-07 | Information disclosure | medium | mitigate | CLOSED | The queue export reads through the same parsed filters (stage and ageBand included) and scope as the list. **Tests:** exports.integration.test.ts:617 (stage chips), :663 |
| T-21-B3 | 21-07 | Tampering | medium | mitigate | CLOSED | No earlier pin re-pinned: the Phase 21 strips are innermost in every earlier pin (CC:3545, :3759, :4030); 129 and both digests unchanged (CC:5886, :5897, :5908) |
| T-21-B4 | 21-07 | Denial of service | medium | mitigate | CLOSED | Overrides unchanged (PS:86-93); measured routes within limits (21-18-SUMMARY.md:148-164); the route boundaries are pinned (`PHASE21_SERVER_BOUNDARIES` in route-boundary-client-imports.test.ts) |
| T-21-18 | 21-08 | Elevation of privilege | high | mitigate | CLOSED | Report reads are human Security Analyst only (`ANALYST_INSIGHT_OPERATIONS` Pol:34, spread into `HUMAN_ANALYST_ONLY_OPERATIONS` Pol:259; gate Pol:912-919); the controller asserts the scope (RC:115); the Functions are held by `role.security_analyst` only (Cat). **Tests:** analyst-reports.integration.test.ts:745-787 (riskOwner :754, others :768-773); analyst-insight-authorization.unit.test.ts:273, :286 |
| T-21-19 | 21-08 | Tampering | medium | mitigate | CLOSED | `REPORT_PARAMETERS` is closed per key (RQ:35-48); `parseReportRequest` (RQ:129-136) with `parsePeriod` (:99) and `parseScope` (:114) refuses unknown or extra parameters; `isReportKey` is an exact `Set` (report-definitions.ts:70-72). **Tests:** analyst-reports.integration.test.ts:789-829 (:803-822) |
| T-21-B5 | 21-08 | Information disclosure | medium | mitigate | CLOSED | Yours uses `reviewQueueViewer(ctx.state)` (RC:117), whose id is `csrmAuthorization.viewerId` set by the policy (CS:571-584; Pol:942), never a parameter. **Test:** analyst-reports.integration.test.ts:1364 (:1391-1393) |
| T-21-B6 | 21-08 | Denial of service | medium | mitigate | CLOSED | `/app/reports/cycle-times` in `KEY_ROUTES` at 300,000 (PS:68-75); within limits at the gate (21-18-SUMMARY.md:148-164) |
| T-21-20 | 21-09 | Elevation of privilege | high | mitigate | CLOSED | **Route:** GET `/v1/reports/:reportKey/records` with `idambox-keycloak`, `global::csrm-app-enabled` and `global::csrm-authorization` `{operation: listReportRecords, requireAnalystInsightScope: true}` (`AI/routes/report-records.ts:13-27`). **Policy:** human analyst only (Pol:259) and refused to the service identity (Pol:432, :505-509). **Catalogue:** `function.reports.records_api` granted to `role.security_analyst` only. **Matrix:** M:3411-3418 (`humanAnalystOnly(200)`). **Tests:** report-records.integration.test.ts:288 (seven identities), :315; analyst-insight-routes.unit.test.ts:134, :164 |
| T-21-21 | 21-09 | Information disclosure | high | mitigate | CLOSED | Each insight requires the underlying list reads (`analystInsightRequiredReads`, Pol:536-548; scope Pol:1006-1019) and is computed in the viewer's scope (RC:133-135). **Tests:** report-records.integration.test.ts:368 (run read and underlying read), :447, :533, :592; analyst-reports.integration.test.ts:714 |
| T-21-22 | 21-09 | Denial of service / tampering | medium | mitigate | CLOSED | `parseReportRecordsRequest` (RQ:289-333): closed keys (`RECORDS_REPORT_KEYS` :187), `closedValue` (:250), page ≤ 1,000,000 and page size in 5/10/25/50 (:191-194, :257, :274); others 400 `REPORT_RECORDS_QUERY_INVALID`. **Tests:** report-records-query.unit.test.ts:129; report-records.integration.test.ts:315 |
| T-21-B7 | 21-09 | Tampering | medium | mitigate | CLOSED | lms's counted figures move only as record 1 discloses: settings 133 (lms-transport-identity.unit.test.ts:187), served 197 (:192); human-only 74 plus the insight operations (authorization-matrix.integration.test.ts:372-374) |
| T-21-B8 | 21-09 | Repudiation | low | mitigate | CLOSED (routed) | Item 9 names 409 `RISK_WITHDRAWN` on the four analyst acts. Item 5's published wording over-states the served rule; the code is the stricter of the two. P21-E5 (PC:355-359) rules the code right and routes the wording to the follow-up amendment as item 11 (documentation only) for Phase 22's plan check. Both digests unchanged (CC:5897, :5908). R-5 |
| T-21-23 | 21-10 | Information disclosure | medium | mitigate | CLOSED | The records page checks `canReadReports()` (`can('assessment:review', caps)`, report-access.ts) first, in `generateMetadata` and the page, before any read (`W/app/(app)/app/reports/[reportKey]/records/page.tsx`). Presentation only; Strapi's 403 is the control (T-21-20). **Test:** report-drill-down.test.tsx:171 |
| T-21-24 | 21-10 | Tampering | low | mitigate | CLOSED | `reportRecordsRequestSchema` (`.strict()` with superRefine, report-schema.ts:608-623) parses before the read; Strapi's closed parser refuses with 400 (T-21-22). **Tests:** report-drill-down.test.tsx:240, :377, :453. A `?key=` overriding the route key: U-2 (no widening) |
| T-21-B9 | 21-10 | Denial of service | medium | mitigate | CLOSED | The records route in `KEY_ROUTES` at 300,000 (PS:68-75); the boundary renders a server skeleton; within limits at the gate (21-18-SUMMARY.md:148-164) |
| T-21-25 | 21-11 | Elevation of privilege | high | mitigate | CLOSED | `risk-trend` is an analyst-insight report key under the same route, policy and catalogue grant as T-21-18 (Pol:259, :912-919; RC:115). **Tests:** report-records.integration.test.ts:288 (:300-302 trend and AI); analyst-reports.integration.test.ts:745-787 |
| T-21-26 | 21-11 | Information disclosure | medium | mitigate | CLOSED | Released, active risks only: `applyActiveRisk` (risk-trend-repository.ts:144-147), `withdrawn: false` (:54-55, :283); a month in progress is not a point (`completeTrendMonth`, RR:153-157). **Tests:** risk-trend-repository.integration.test.ts:91-93, :137 |
| T-21-C1 | 21-11 | Tampering | medium | mitigate | CLOSED | The report URL, the records URL and the export body share `parsePeriod` and `parseScope` (RQ:99, :114): `parseReportRequest` (:129-136), `parseReportRecordsRequest` (:289-333) and `parseReportExportBody` (:171-177, called at RC:161). **Tests:** analyst-reports.integration.test.ts:803-822; exports.integration.test.ts:1786, :1823, :1851, :1886 |
| T-21-C2 | 21-11 | Tampering | medium | mitigate | CLOSED | `PHASE21_CONTRACT_DELTA` (CC:4093) with base before-images; strips at CC:4194, :4212; 129 and both digests never re-pinned (CC:5886, :5897, :5908) |
| T-21-27 | 21-12 | Elevation of privilege | high | mitigate | CLOSED | **Route:** GET `/v1/risk_heat_map` with the policy, `requireAnalystRiskRegisterScope` and `underlyingRead` listRegister (`B/src/api/csrm-risk/routes/risk-heat-map.ts:12-27`). **Policy:** human analyst only (Pol:295), service identity refused (Pol:434), underlying read with `RISK_REGISTER_ACCESS_DENIED` (Pol:922-930), register scope (Pol:995-1004). **Catalogue:** `function.risk_register.heat_map_api` to `role.security_analyst` only. **Matrix:** M:3067-3075. **Tests:** risk-heat-map.integration.test.ts:73, :132; authorization-policy.unit.test.ts:1421 |
| T-21-28 | 21-12 | Tampering | medium | mitigate | CLOSED | Position, exception and decision-review values are closed (RGQ:52, :73, :228-236 `positionValue`); `applyPositionFilters` uses constant columns from `POSITION_COLUMNS` and `?`-bound labels (RG:787-812); `state=withdrawn` is refused (RG:678). **Test:** risk-heat-map.integration.test.ts:143 |
| T-21-29 | 21-12 | Denial of service | medium | mitigate | CLOSED | The heat map counts first and refuses past `HEAT_MAP_RISK_CAP` (RG:681-682; insight-constants.ts:74), then reads by keyset (RG:685-701). **Test:** risk-heat-map.integration.test.ts:175 |
| T-21-C3 | 21-12 | Information disclosure | medium | mitigate | CLOSED | `heatMapPositions` builds on the register's own `applyFilters(applyActiveRisk(...))` (RG:1077-1090), so each cell is its list. **Tests:** risk-heat-map.integration.test.ts:250, :274; analyst-reports.integration.test.ts:1705 (21-16 Task 1: each cell its list) |
| T-21-C4 | 21-12 | Tampering | medium | mitigate | CLOSED | lms settings 133 and served 197 (lms-transport-identity.unit.test.ts:187, :192); human-only 74 plus the insight operations (authorization-matrix.integration.test.ts:372-374); 129 and both digests unchanged (CC:5886, :5897, :5908) |
| T-21-C5 | 21-12 | Repudiation | low | mitigate | CLOSED | Accepted counts confirmed acceptances only (RG:871-872; `applyConfirmedAcceptancePredicate`, decision-review.ts:223; exemptions `r.is_exempted = TRUE`, RG:886, decision-review.ts:177). **Tests:** risk-register.integration.test.ts:1453; analyst-reports.integration.test.ts:1269 |
| T-21-30 | 21-13 | Information disclosure | medium | mitigate | CLOSED | The register page checks `risk:manage` before any read (`W/app/(app)/app/risks/(register)/page.tsx:80-83`); the heat map is read inside its own Suspense slot after the gate. Presentation only; Strapi's 403 is the control (T-21-27). **Tests:** risk-register-page.test.tsx:82, :174 |
| T-21-31 | 21-13 | Tampering | low | mitigate | CLOSED | `getRiskHeatMap` sends only the register's filter keys, no `display`, page or pageSize (risk-service.ts:184-189). **Test:** risk-register-page.test.tsx:275 (asserts the query has none of the three) |
| T-21-C8 | 21-13 | Denial of service | medium | mitigate | CLOSED | The display renders on the server and crosses as a slot; `/app/risks?display=heat-map` in `KEY_ROUTES` (PS:68-75). The D-24 stop at 305,980 was ruled by the pilot (P21-E6, PC:361); within limits at the gate (21-18-SUMMARY.md:148-164) |
| T-21-32 | 21-14 | Information disclosure | high | mitigate | CLOSED | No content in the report, list, export or UI: the select allow-list (AR:73-100, :332), `servedAiRunRow` (RR:163-178), the `.strict()` web schema (report-schema.ts:322-340). **Tests:** CC:4629 (schema walk: no content field in the served AI shapes); exports.integration.test.ts:1947; ai-assistance-repository.integration.test.ts:122, :128 |
| T-21-33 | 21-14 | Elevation of privilege | high | mitigate | CLOSED | `ai-assistance` read, records and export also require the run read (`AI_RUN_READ_OPERATION`, `RUN_READ_REPORT_OPERATIONS`, `analystInsightRequiredReads`, Pol:536-548; `analystInsightRunRead`, Pol:1016). `function.ai_runs.read_api` is held by `role.security_analyst` only. **Tests:** report-records.integration.test.ts:368; analyst-insight-authorization.unit.test.ts:306, :326, :336 |
| T-21-C6 | 21-14 | Tampering | medium | mitigate | CLOSED | Outcome and window are closed values, provider matches `^[a-z0-9._-]{1,64}$` (RQ:224-229, `closedValue` :250); `ai-assistance` takes no scope (RQ:45-46); operation and provider are bound (AR:339-343), window cut-offs are bound Dates (`aiRunWindow`, RR:185-189; AR:335-337). **Tests:** report-records-query.unit.test.ts:129; report-records.integration.test.ts:490 |
| T-21-C7 | 21-14 | Repudiation | low | mitigate | CLOSED | A failed run counts as recovered only when a later run of the same operation and target completes (AR:358-373; ai-run-groups.ts:43-63). **Tests:** ai-run-groups.unit.test.ts:82, :88; ai-assistance-repository.integration.test.ts:162, :175 |
| T-21-34 | 21-15 | Information disclosure | medium | mitigate | CLOSED | The controller sets `runRead` from the policy's `analystInsightRunRead === true` (`AI/controllers/dashboard.ts:33-37`); without it the failed-run read is not made (DS:451) and the key is omitted (DS:550). **Tests:** analyst-dashboard.integration.test.ts:548-550, :1311 |
| T-21-35 | 21-15 | Elevation of privilege | high | mitigate | CLOSED | The dashboard summary route and its human-analyst-only operation are unchanged since the base; the new figures sit inside it. **Matrix:** M:3348-3354. **Tests:** analyst-dashboard.integration.test.ts:674 (riskOwner :682); requestor-home.test.tsx:463 (no analyst figures on the Requestor's Home) |
| T-21-D1 | 21-15 | Denial of service | medium | mitigate | CLOSED | Each new read fails alone: `.catch(() => null)` at DS:451, :453, :455, and the tile renders unavailable. **Test:** analyst-dashboard.integration.test.ts:1253 (:1283-1306) |
| T-21-D2 | 21-15 | Tampering | medium | mitigate | CLOSED | `PHASE21_CONTRACT_DELTA` with before-images (CC:4093); BX-13 through the 21 strip (CC:4194, :4212); 129 and both digests unchanged (CC:5886, :5897, :5908) |
| T-21-36 | 21-16 | Information disclosure | low | accept | ACCEPTED | Premise re-checked: the reports are analyst-only (T-21-18); owner names come from the active-user summary, with no contact field in the served or exported rows. See the Accepted Risks Log |
| T-21-37 | 21-16 | Tampering | medium | mitigate | CLOSED | Each figure is built from the list it opens. **Tests** assert equality: analyst-reports.integration.test.ts:1705 (risk matrix = the register's heat map, each cell its list), :1786 (Information Assets, Risk Types, accepted risks and exceptions = the register's lists), :1891 (overdue and due soon = the released `dueState` list), :1916 (90th percentile = cycle times'), :714 (Rated Ineffective = the alert list), :1269 (Accepted = `decisionReview=confirmed`); risk-register.integration.test.ts:1453. The P21-E10 reversals are fixed (21-VERIFICATION.md:92-93) |
| T-21-D3 | 21-16 | Tampering | medium | mitigate | CLOSED | Both `export-vocabulary.json` copies byte-identical; `report-tables.ts` holds no label (export-vocabulary.unit.test.ts:256); contract pins as T-21-D2 |
| T-21-38 | 21-17 | Information disclosure | low | accept | ACCEPTED | Premise re-checked: the print's closing note says the figures are the printing Security Analyst's own (report-index.tsx:46-54); printing is offered only to a viewer who passes `canReadReports()`. See the Accepted Risks Log |
| T-21-39 | 21-17 | Elevation of privilege | medium | mitigate | CLOSED | The capability gate runs before any read (`W/app/(app)/app/reports/(report-index)/page.tsx:36`; `[reportKey]/page.tsx:142-150`); no Print for a refused viewer; Strapi's 403 on every report read (T-21-18). **Tests:** reports-pages.test.tsx:263, :280, :290, :957 |
| T-21-D4 | 21-17 | Tampering | medium | mitigate | CLOSED | `globals.css` unchanged; no CSS file added since the base; the skeleton is a server module (`PHASE21_SERVER_BOUNDARIES` in route-boundary-client-imports.test.ts) |
| T-21-40 | 21-18 | Tampering | high | mitigate | CLOSED | The fixture returns before any write unless `csrmUatFixturesEnabled()` (seed-management-metrics.ts:8, :768; seed-plan.ts:21-24); it writes stage rows only for its own `RAR-E2E-P21-*` requests (:91, :108-110; `reconcileStageRows` :259-268), the write discipline record 1 approves (:197-205). **Test:** management-metrics-seed.integration.test.ts:182 (nothing seeded when disabled), :199, :210 |
| T-21-41 | 21-18 | Information disclosure | high | mitigate | CLOSED | Maya and Riley are refused in the UI and by Strapi at every report, records, heat-map and summary read (MM:348). Backed by the matrix rows (M:3067-3075, :3348-3354, :3411-3418) and the integration tests (report-records.integration.test.ts:288; risk-heat-map.integration.test.ts:73; analyst-dashboard.integration.test.ts:674). The service identity is refused every new read (Pol:432, :434) and keeps only its existing queue read (U-1) |
| T-21-42 | 21-18 | Tampering | medium | mitigate | CLOSED | Fixture records by number and prefix (`RAR-E2E-P21-*`, seed-management-metrics.ts:91, :108-110) with an old `updatedAt` (:199-200, :741-747); a per-run database; the clean-tree check after every run (21-18-SUMMARY.md:114, :117, :146) |
| T-21-D5 | 21-18 | Tampering | high | mitigate | CLOSED | `21-gate-static.sh` is byte-identical to `PHASE_21_GATE`'s copy (`028aa800`, PC:351; amended only by P21-E3, P21-E7 and P21-E8), and its allow-list equals the base's. The wrapper's proof ran in gate run 2 (21-18-SUMMARY.md:129-132) |
| T-21-SC | 21-01 to 21-18 | Tampering | low | mitigate (accept in 21-01 to 21-17) | CLOSED | No `package.json`, lockfile or manifest change since the base; no dependency added |

---

## Unregistered threats

New surface found by the direct scan that no register entry names. None blocks.

| ID | Severity | Surface | Finding | Status |
|----|----------|---------|---------|--------|
| U-1 | low | The service identity's review-queue read | The service identity keeps its existing queue read, which now carries the new `stage` and `ageBand` filters and each row's `inStage` (CS:265-275; review-queue-ageing.integration.test.ts:183-191: Maya is 403, the service identity keeps the read). It is refused every new Phase 21 read (Pol:432, :434). | Accepted by ruling: P21-E3 (PC:349) confirms 21-07's decision 1, "the service identity's existing queue read unchanged; nothing new granted to it". The added fields are process metadata on rows it could already list |
| U-2 | low | Web records address parsing | `recordsRequestInput` seeds `{ key }` and then copies every query entry, so a `?key=` in the URL overrides the route's key before `reportRecordsRequestSchema` parses (`W/src/features/reports/report-records-presentation.ts:480-487`). The page then discards the parsed key and reads with the route's key (`records/page.tsx:43-46`), so a query validated against another key's rules reaches Strapi, whose closed parser refuses it 400 `REPORT_RECORDS_QUERY_INVALID` (RQ:289-333). The user sees the error state instead of Z1's stale-link explanation. **No widening:** Strapi decides the key, scope and parameters. | Open, informational, non-blocking (web robustness, not a register threat). **Fix:** set `key` after the loop (`const input = { ...copied, key }`) or skip `name === 'key'`, and add a case to report-drill-down.test.tsx asserting `?key=<other key>` gives the stale-link state and makes no read |
| U-3 | low | Strapi admin content-manager | `csrm-stage-transition` has `pluginOptions: {}`, so an administrator in Strapi's admin panel can edit or delete stage rows, as with every earlier append-only CSRM type. Not reachable from the web or the content API (T-21-05). | Informational: an operator surface outside the CSRM authorisation model, shared with the earlier append-only types; for the operator's admin-access controls |

---

## Cross-cutting checks

| Check | Result | Evidence |
|-------|--------|----------|
| Every new Strapi route behind `csrm-authorization` and the catalogue | Pass | Two new route files: `AI/routes/report-records.ts:13-27` and `B/src/api/csrm-risk/routes/risk-heat-map.ts:12-27`, each with `idambox-keycloak`, `global::csrm-app-enabled` and `global::csrm-authorization`. `routes/reports.ts`, `routes/csrm-risk.ts`, `routes/dashboard.ts` and `routes/ai-runs.ts` are unchanged since the base; the new report keys `risk-trend`, `cycle-times` and `ai-assistance` ride the existing report route under `requireAnalystInsightScope` |
| Security Analyst only for analyst insights | Pass | `function.reports.records_api`, `function.risk_register.heat_map_api`, `function.ai_runs.read_api` and `function.dashboard.summary_api` are held by `role.security_analyst` only in both catalogue copies (byte-identical). Human-only: Pol:259, :295; service identity refused: Pol:432, :434. Matrix rows M:3067-3075, :3348-3354, :3411-3418 |
| Record-level scope | Pass | Underlying reads (Pol:922-930), register scope (Pol:995-1004), insight scope and run read (Pol:1006-1019), viewer from the policy (Pol:942; CS:571-584). Requestor isolation: my-requests.ts:394-400 |
| Raw SQL bound | Pass | Raw fragments interpolate constants only (`POSITION_COLUMNS`, RG:787-812; `EXEMPTED_SQL`, decision-review.ts:177); values and identifiers are bound (SHR:99-105, :138-162; AR:335-343; RG:698). No dialect-specific SQL (R-2) |
| Filters validated by closed shared schemas | Pass | Strapi: `REPORT_PARAMETERS` (RQ:35-48), `parseReportRequest`, `parseReportRecordsRequest`, `parseReportExportBody`, `safeReviewStage` and `safeReviewAgeBand` (CS:265-275), `positionValue` (RGQ:228-236). Web: `.strict()` zod schemas (report-schema.ts:322-340, :608-623). U-2 is a web-side ordering defect with no widening |
| Exports in the same scope | Pass | The report export asserts the same scope and viewer (RC:149-161) and parses through the same parser; the queue export carries the same filters (exports.integration.test.ts:617, :663, :1786-1993) |
| Recorder unreachable from the web | Pass | No route, controller or service for `csrm-stage-transition`; probes refused (stage-history.integration.test.ts:51); writes only inside act transactions (SR:87). U-3 is the admin panel |
| AI advisory | Pass | Phase 21 adds read-only AI metadata reports; no AI module gains a write, and no content leaves the run record (T-21-13, T-21-32) |
| No secrets or `.env` reads; no auth-mode branching | Pass | No `process.env` or secret read in Phase 21 production code (the fixture reads only `csrmUatFixturesEnabled()`, seed-plan.ts:21-24); no authorisation branch on the auth mode in the policy or the new controllers |
| Shared backend counts and pins | Pass | lms settings 133, served 197 (lms-transport-identity.unit.test.ts:187, :192); human-only 74 plus the insight operations (authorization-matrix.integration.test.ts:372-374); 129 and both digests unchanged (CC:5886, :5897, :5908) |
| Dependencies, CSS, gate | Pass | No manifest or lockfile change; `globals.css` unchanged and no CSS added; no `dangerouslySetInnerHTML`; gate script = `PHASE_21_GATE`'s copy |

---

## Residuals

| ID | Residual | Owner |
|----|----------|-------|
| R-1 | `c8ca37a32` (P21-E9: `analyst-insights.spec.ts` records its own stage history and round) changed `apps/` after gate run 2 at `baa870e4f`; its Playwright run is owed (21-VALIDATION.md:221). It is a test-only change and does not move any mitigation above | The pilot, before the phase closes |
| R-2 | No Phase 21 query has run on PostgreSQL; R-08-37 stays open (updated by 21-01), including send back's lock order (T-21-A2) and the constructs record 1 lists | Before a PostgreSQL deployment (D-24) |
| R-3 | 21-REVIEW LW-07: the report definitions list is not filtered by the run read, so an analyst without it sees the `ai-assistance` definition; its data reads are 403. Metadata only | Phase 21 code review follow-up |
| R-4 | 21-REVIEW LW-08: no database unique index on (request, sequence) for stage rows; the recorder's `FOR UPDATE` lock (SR:138-147) is the control | Phase 21 code review follow-up |
| R-5 | T-21-B8's item 5 wording over-states the served rule; routed by P21-E5 to the follow-up amendment's item 11 for Phase 22's plan check (documentation only) | Phase 22 plan check |

---

## Accepted Risks Log

| Threat ID | Severity | Accepted by | Rationale | Premise re-checked |
|-----------|----------|-------------|-----------|--------------------|
| T-21-08 | low | 21-04-PLAN `<threat_model>` | Chart and matrix hrefs are built by the server or its presentation module from closed filters; components render text with React escaping | Yes: no `dangerouslySetInnerHTML` in any changed file; hrefs come from the closed parameter sets |
| T-21-36 | low | 21-16-PLAN `<threat_model>` | Analyst-only reports already disclose register people; names come from the active-user summary, no contact data | Yes: reports are human Security Analyst only (Pol:259); no contact field in the served or exported rows |
| T-21-38 | low | 21-17-PLAN `<threat_model>` | Prints carry the analyst's own authorised figures and say so in the closing note (decision 12; G-12 need to know); no per-record personal data beyond names already in the reports | Yes: closing note at report-index.tsx:46-54; Print only behind `canReadReports()` |

T-21-SC was `accept` in 21-01 to 21-17 and `mitigate` in 21-18; it is recorded once, as mitigated (no install, no manifest or lockfile change).

---

## Notes

- **Cross-reference.** The concurrent code review (`PH/21-REVIEW.md`, untracked at the audit) found no Critical or High issue and agrees on authorisation, the catalogue, `inStage` and SQL binding (21-REVIEW.md:109-113). Its LW-07 and LW-08 are R-3 and R-4.
- **Presentation gates.** The web capability gates (`canReadReports()`, `risk:manage`) only decide what renders; every closing verdict above rests on Strapi's policy and catalogue, with the web gate as defence in depth.
- **Authorship.** Every commit has the same git author, so "the pilot's commit" rests on subjects and rulings, as in Phase 20.

---

## Security Audit Trail

| Audit Date | Threats Total | Closed | Open | Run By |
|------------|---------------|--------|------|--------|
| 2026-12-05 | 72 | 72 (69 mitigated, 3 accepted) | 0 | GSD security auditor (read-only; git, grep and Read; one `python3 -I` catalogue walk), at `392499e31` |

---

## Sign-Off

- [x] All threats have a disposition (mitigate / accept / transfer)
- [x] Accepted risks documented in the Accepted Risks Log
- [x] `threats_open: 0` confirmed
- [x] `status: verified` set in frontmatter

**Approval:** verified 2026-12-05. R-1 (the run owed for `c8ca37a32`) is for the pilot.
