# Phase 21 Plan Check

## Iteration 1

**Result:** ISSUES FOUND (0 blockers, 2 warnings, 0 info)
**Plans checked:** 18 (21-01 to 21-18), waves 1 to 15, acyclic, no forward references.

### Probes
- verify-command-paths: not_applicable (no unresolvable targets).
- verify-failure-directions: ok, 59 of 59 commands carry a `<fails_when>`.

### Coverage
| Item | Plans | Status |
|---|---|---|
| DASH-04 | 01, 02, 04, 06-11, 14-18 | Covered |
| DASH-05 | 01-13, 15-18 | Covered |
| Stage-history record + Phase 16 seed-path amendment before G-6 checkpoint | 21-01 (Task 2 blocking-human); 21-03 depends on 21-01 | Pass |
| One recorder (`withStageRecording`) in every stage act, incl. response, acceptance, rework (17, 17.1, 17.2 shared reopening path) | 21-03, 21-05 (twelve acts, coverage + oracle tests, static guards) | Pass |
| Delete with stage history refused 409 (`REQUEST_HAS_STAGE_HISTORY`) | 21-03 | Pass |
| Job history from Phase 12 run record | 21-01 record, 21-02, 21-06, 21-14 | Pass |
| Human analysts only; Requestors and service identity refused in API and UI | 21-09, 21-12 (matrix rows, both refusal sets), 21-10, 21-13, 21-18 | Pass |
| Every figure opens its records, list total equals figure | 21-06, 21-09, 21-10, 21-13, 21-14, 21-18 | Pass |
| Heat map readable without colour | 21-12, 21-13 | Pass |
| Playwright leaves tree clean (`git status --short`) | 21-18 Task gate with fails_when | Pass |
| Pre-rename app paths | none found | Pass |
| Plans above 15 files carry scope notes | 03, 07, 08, 09, 11, 12, 14 | Pass |

### Warnings (recorded notes, per stage2-rules 3a)

**1. [verification_derivation] Threat-model mitigations name the plan that actually runs the phase gate**
- Plan: 21-01 (threat T-21-01)
- Evidence: T-21-01 says "the phase gate (21-17) re-checks them and the content-type freeze since PHASE_21_BASE"; the phase gate is 21-18 (21-17 is the leadership view and print).
- Example fix (non-binding): correct the reference to 21-18 and make sure 21-18's gate includes the approval-line and content-type-freeze re-check.

**2. [scope_sanity] Plans with four tasks record why they stay whole**
- Plans: 21-02, 21-04, 21-05, 21-06, 21-16, 21-18 (4 tasks each; files at most 15)
- Evidence: 4 tasks is the warning threshold; none of these plans carries a scope note.
- Example fix (non-binding): add a one-line scope note to each; do not re-split.

### Structured Issues
```yaml
issues:
  - plan: "21-01"
    dimension: verification_derivation
    severity: warning
    required_property: "Threat mitigations cite the plan that performs the check"
    description: "T-21-01 cites 'the phase gate (21-17)'; the gate is 21-18"
    fix_hint: "Change to 21-18 and confirm 21-18 re-checks approvals and the content-type freeze"
  - plan: "21-02, 21-04, 21-05, 21-06, 21-16, 21-18"
    dimension: scope_sanity
    severity: warning
    required_property: "Plans at the 4-task threshold record a scope note"
    description: "Six plans have 4 tasks without a scope note"
    fix_hint: "Add a scope note per plan"
```

### Recommendation
0 blockers, 2 warnings. Address with recorded notes in the plans (3a); no re-planning needed.

---

## Orchestrator disposition (2026-10-02)

Both warnings are settled the way this report prescribes. T-21-01 in 21-01 now names the phase gate as 21-18. Scope notes are recorded at the top of the objectives of 21-02, 21-04, 21-05, 21-06, 21-16 and 21-18 (four tasks each). Under the pilot's economy rule, no re-check runs. **Verdict: PASSED, iteration 1, with the warnings settled by recorded notes.**

---

## Iteration 2

This is a fresh pre-execution check of the 18 plans, run on 2026-12-03 by the Phase 21 worker against HEAD `5147fa0d7d2bc155d5893728f03f46b880ab5154` on `csrm`. HEAD's code (`apps`, `docs`, `packages`, `scripts`, the lockfile and manifests) is byte-identical to `434ee158`, Phase 20's green final gate; only `.planning/` differs. The tree was clean.

### Why a fresh check

The plans were written on 2026-10-01 and 02, against the *planned* outputs of Phases 13 to 20. Iteration 1 passed them without reading built code. Since then Phases 13 to 20, 17.1, 17.2, 18, 19 and 19.1 were built, lms merged PRs #61 to #68 and #71 into `csrm`, and Phases 17.2, 18 and 20 adopted execution conventions (Phase 18's forms 1 to 16, Phase 20's forms 1 to 17, rulings P20-E1 to P20-E10) that none of these plans carry.

### Method

- **Probes by the worker** (`$S/worker21/lane-brief-common.md`):
  - P-1: no Phase 21 plan carries any Phase 18 or 20 form. All 18 have the Windows `ProgramData` preamble, "Git Bash", most use `netstat`, and 21-03, 05, 07, 09, 12, 14, 15, 16 and 18 run the full Strapi suite (78.7 min at Phase 20's gate) in foreground verifies. 21-01 derives the base from `git log --grep` (:142).
  - The pins at HEAD: lms settings 133 and non-SCIM served 195 (`lms-transport-identity.unit.test.ts` :187, :192); human-only `73 + insightOperations.size` (`authorization-matrix.integration.test.ts` :373); `PHASE20_CONTRACT_DELTA` at design note 19 (:3824); bearer 129 and both digests.
  - The route figures of Phase 20's final gate (`baseline-desktop.json`, 2026-12-02) and the budgets (`PERFORMANCE_BUDGETS` 300,000; overrides questionnaire 500,000, editor 460,000, Risks route 460,000).
- **Four parallel, read-only `gsd-plan-checker` lanes** (`--ws csrm`) from one common brief: A 21-01 to 21-05, B 21-06 to 21-10, C 21-11 to 21-14, D 21-15 to 21-18 with the gate, 21-VALIDATION, WA-11 and the follow-up amendment's placement.
- **The worker re-checked 12 of the lanes' claims**, every ruling-bearing blocker among them (below). All 12 hold.
- **Merge rules** (Phase 20's): one defect seen from several lanes is one finding; a file a plan must change but does not list is a blocker when it crosses a guarded boundary.

### Lanes

| Lane | Plans | Blockers | Warnings | Info |
| --- | --- | --- | --- | --- |
| A | 21-01 to 21-05: records, pure modules, schema and recorder, primitives, every act | 6 | 9 | 5 |
| B | 21-06 to 21-10: stage reads, queue, cycle times, records route and page | 6 | 14 | 3 |
| C | 21-11 to 21-14: trend, heat-map aggregate and display, AI assistance | 7 | 9 | 1 |
| D | 21-15 to 21-18: dashboard, existing reports, leadership view, gate | 6 | 8 | 2 |
| **All lanes** | | **25** | **40** | **11** |

### Verdict and merged findings

**Verdict: ISSUES FOUND.** Merged: **23 blockers, 26 warnings, 9 info.** Every one is in plan text, UI-SPEC or VALIDATION text, or a record's planned text. **The design holds against the built code where it was checked** (see "Design holds"). What fails falls into four groups: the conventions that never reached these plans (F-B1 to F-B7, F-B22); guarded boundaries the plans would cross (F-B5, F-B6, F-B18, F-B19, F-B23); seams built differently from the plans' assumptions (F-B9 to F-B17, F-B20, F-B21); and records the phase narrows without amending (F-B8).

| Id | Sev | Plans | Finding (evidence at HEAD) | Fix | Ruling | Lane ids |
| --- | --- | --- | --- | --- | --- | --- |
| F-B1 | blocker | all 18 | Probe P-1: none of the forms (preamble, hard rules, listener probe, clean-tree filter, long commands detached, targeted Strapi lists with `grading:build` first, form 6b's guard list, the header, the web checks, form 17). | Forms (21) below. | no | P-1 |
| F-B2 | blocker | 01 (and every later read) | The base: 21-01 :142 derives `PHASE_21_BASE` from `git log --grep`, and the word reaches git at 21-01 :174, :194, :197 and in 03, 05, 16, 18. | Form 5 (21): read from `21-PLAN-CHECK.md` "### The base", first-parent merge walk (P20-E3). | 1 | P-1, D-B6 |
| F-B3 | blocker | 01 | Approvals: Task 3 has the executor write `Approved by the pilot on {date}` (:126, :245, :252), which 17.1's ruling 44 refuses. `grep -c "Affected Workstreams" 21-01-PLAN.md` = 0. The checks are bare greps. | Form 11 (21). | no | A-B2 |
| F-B4 | blocker | 03, 07 to 09, 11, 12, 14 to 16 | No plan names `PHASE21_CONTRACT_DELTA`, a `withoutPhase21*` strip or `phase21-contract-before.json` (grep over 18 plans: 0), yet nine plans change the specification and modify existing keys (`ReportKey`, `ReportResponse`, `DashboardSummary`, the four report schemas, `/v1/risks` and `/v1/risks/export` parameters, `/v1/assessment_requests`, `MyRequestItem`). 21-09's design note 20 breaks `PHASE20_NOTE_19_IS_LAST` (:3916, :4064). 21-03 edits the core `DELETE` 409 description, which no before-image restores, so digest `e8435422…` would move. | Form 7 (21): 21-03 creates the delta; each later plan extends it in the commit that changes the contract. 21-03 leaves the core delete description untouched (ruling 4). | 4 | A-B4, B-B3, C-B3, D-B3 |
| F-B5 | blocker | 09, 12 | lms's settings pin: 21-09 adds its route to `csrm-analyst-insight/routes/reports.ts` and 21-12 to `csrm-risk/routes/csrm-risk.ts`, both on lms `02-07-PLAN.md`'s counted list (:31, :32), so `settings` 133 → 135. A new file `risk-heat-map.ts` would load after `csrm-risk.ts`, whose `/v1/risks/:riskId` would catch `heat_map`. | New route files lms does not count, and a heat-map path that cannot collide (ruling 5). | 5 | B-B1, C-B1 |
| F-B6 | blocker | 09, 12 | Unlisted pins: served 195 → 196 (21-09) → 197 (21-12); human-only literal 73 → 74 (21-12's `heatMap` is not an insight operation; 21-09's `listReportRecords` moves `insightOperations.size` by itself); the five-insight pins `analyst-insight-authorization.unit` :116 to :124 and `analyst-insight-catalogue-seed.integration` :114. None of those test files is listed, and Task 1's runs skip the lms test. | Form 8 (21); list and raise each pin in the commit that moves it. | 6 | B-B2, C-B2, B-W2 |
| F-B7 | blocker | 03 | The generated types: 21-03 adds the only content type but says never touch `types/generated` (:130). | Form 10 (21). | no | A-B5 |
| F-B8 | blocker | 01 | Records narrowed but not amended: `phase-20-treatment-tracking.md` (report scope filters on new keys and the queue; closure and residual review read by the trend), `phase-19-exports-and-export-log.md` (`report:{reportKey}` views and both vocabulary copies), `phase-18-risk-scales-and-rating-override.md` (`readScaleValue` for the heat map and the position filters), `phase-18-saved-views.md` (the register's filter set widens), `phase-13-request-assignment.md` (the queue's filters, sort and projection). | Dated amendments (ruling 8). | 8 | A-B3 |
| F-B9 | blocker | 01, 03, 05 | Send back holds no request lock: `returnAcceptanceRound` runs in `withAssessmentLock` alone (`acceptance-rounds.ts` :613, :636), while recall and release take request then assessment (`assessment-review.ts` :808). The recorder's request-row lock inside send back inverts the order: a PostgreSQL deadlock risk (R-08-37), invisible on SQLite. 21-05 :70 and 21-01 :117 claim "request first everywhere". | Ruling 9. | 9 | A-B1 |
| F-B10 | blocker | 01, 02, 05 | A thirteenth act: `persistAssessmentDraft` (`assessment-workflow.ts` :1483, transaction :1509) moves `requestStatus` to `risk-assessment-drafted` (:1591) and checks only `questionnaire-in-progress` (:1516). Answers returned to draft while the job ran (comment :1593 to :1595) leave the derived stage at `questionnaire`; the persist then moves it to `drafting` with no recorder call, and 21-05's oracle fails. | Ruling 10. | 10 | A-B6 |
| F-B11 | blocker | 12 | The heat-map aggregate is stale: it extracts `riskRegisterWhere` as Document Service filters, but the register is knex SQL (`applyFilters` `risk-register.ts` :705, `applyActiveRisk` :818, the dueState, decisionReview and `not-provided` twins :690 to :700, `applyRiskRequestScope` :672). A Document Service `where` cannot reproduce them, so cells would not equal the list (D-26). | Build on the repository's base query: `applyActiveRisk` + `applyFilters` with a four-column select, paged by `r.id`; the position filters join `applyFilters` as bound SQL in the ratings' form (:747 to :751). | no | C-B4 |
| F-B12 | blocker | 12, 13 | `FILTER_AND_SORT_KEYS` (`risk-register-query.ts` :119) is shared by the list, `/v1/risks/export` (`EXPORT_KEYS` :126) and the saved-view parser (`saved-views.ts` :174). The new keys would silently reach the export (no chips in `export-views.ts` :262 to :285, no spec parameters) and saved views, and the web mirror `REGISTER_VIEW_FILTER_KEYS` (`register-views.ts` :24) is unlisted. | Ruling 12. | 12 | C-B6 |
| F-B13 | blocker | 03, 07, 09, 12 | Reason carriers that do not exist: `RiskRegisterQueryError` has no reason (`risk-register-query.ts` :107 to :112; controller `csrm-risk.ts` :142); `AssessmentRequestQueryError` has none (`collection-scope.ts` :32 to :37; controller :210 `denyBadRequest`); the policy `deny()` carries a message only (`csrm-authorization.ts` :671 to :674), so `INSIGHT_SCOPE_MISSING` cannot reach `details.reason`. | Ruling 13. | 13 | C-B5, B-W4, A-W4, B-W1 |
| F-B14 | blocker | 04, 08, 10, 11, 13, 14, 16, 17 | The copy guard: `interface-copy-guard.test.ts` guards all of `src/features/reports` (:95) and named modules (`status-badge.tsx` :204, `risk-register.tsx` :340, reports :292 to :301) and admits copy only from `approved-copy/*.md`. There is no `approved-copy/21-UI-SPEC.md` (the folder holds 06, 10, 17, 18, 19, 20), and no plan adds one or lists the guard. | 21-04 (the first plan shipping Phase 21 copy) checks in `approved-copy/21-UI-SPEC.md` with its README row; every plan adding a copy-bearing module adds it to `guardedFiles` and lists the guard. | no | C-B7, B-W8, A-W3 |
| F-B15 | blocker | 07 | 21-07 Task 3 writes "With the Security Analyst for {n}" into `own-requests-panel.tsx`, which shows holder counts only (:17 to :60). The per-request line is `requestor-home-presentation.ts`'s `withAnalystItemView` (:470) and `submittedAgo` (:458, :467), in the section Phase 17 D-08 renamed `With others` (:201). | Move the edit there (analyst-held items only), with its test; and WA-11 joins this task (ruling 16). | 16 | B-B4, D-I2, D-I1 |
| F-B16 | blocker | 08, 11, 14, 16 | The report export refuses the new reports' query: `exportReportAction` refuses `period` for every key but throughput (`export-actions.ts` :148) and scope outside `SCOPED_REPORTS` (:124); Strapi's `reportExportAbout` (`report-tables.ts` :176 to :183) writes a period line only for throughput. | 21-08 drives both from `REPORT_PARAMETERS`, lists `export-actions.ts` and its test, and extends `reportExportAbout`; 21-11 and 21-14 extend the same table. | no | B-B5 |
| F-B17 | blocker | 08 | Two time-to-release definitions: since Phase 20 throughput also computes a median per assessment type (`report-repository.ts` :487 to :532) on `submitted_date`; 21-08 switches only the overall median to `timeToReleaseSample`. | Switch both, same scope and type narrowing, with a test that per-type equals overall for one type. | no | B-B6 |
| F-B18 | blocker | 17 | `apps/csrm/app/globals.css` is an lms `token` input (manifest; `20-gate-static.sh` `lms-fixed-inputs`), and 21-17 Task 2 edits it for print. The `new-css` group refuses a new CSS file. | Ruling 18: no CSS edit; reuse `[data-report-document]`, `@page csrm-report` and `[data-print="hidden"]` (`globals.css` :1218, :1309, :1325). | 18 | D-B1 |
| F-B19 | blocker | 18 | `apps/csrm/playwright.config.ts` is an lms `fixed` input; 21-18 Task 2 adds the phase spec to the mobile `testMatch` (:221 to :240). | Phase 20's pattern: the 375 × 812 checks run in the desktop project through `page.setViewportSize`; drop the file. | no (Phase 20 ruling 7) | D-B2 |
| F-B20 | blocker | 16 | Key collision: `riskExposure.underAssessment` already exists as `{ byResidualRating }` (`report-repository.ts` :100, :415; spec `RiskExposureUnderAssessment` :51886) and is rendered (`risk-exposure-report.tsx` :49 to :92). 21-16 redefines it. | Keep the key; the matrix's under-assessment count is the sum of the existing `byResidualRating`, shown in the existing section. | no | D-B4 |
| F-B21 | blocker | 08, 15 | Stale signatures: the summary is `computeDashboardSummary(strapi, today, viewer)` with `viewer` `{ id, humanAnalyst }` from `csrmAuthorization.viewerId` (`dashboard-summary.ts` :299 to :303; `controllers/dashboard.ts` :29 to :35, :57), one `Promise.all` (:318 to :388); `computeReport(request, today)` takes no viewer (`controllers/reports.ts` :48, :113). `analystInsightRunRead` does not exist (21-09 creates it). | Extend the built `viewer` with `runRead`; pass the numeric id to `queueAgeing`; the three new parts each `.catch(() => null)`; `computeReport` takes `reviewQueueViewer(ctx.state)` (`collection-scope.ts` :529) in the read and the export. | no | D-B5, B-W13 |
| F-B22 | blocker | 18 | The gate is an inline chain over `BASE..HEAD`: lms's PR merges since the base bring dependency, keycloak and content-type changes, so freeze, dependencies and keycloak-paths fail without P20-E7's own change set; no frozen script, no allow-list. | Frozen `21-gate-static.sh` and empty `21-playwright-allow-list.json` before the base; 20-23's wrapper (ruling 2). | 2 | D-B6 |
| F-B23 | blocker | 04, 07, 08, 10, 11, 13 to 17 | Route budgets with no measurement: 21-04 changes shared first-load modules (`status-badge.tsx`, 54 importers, with two new icons; `kpi-tile.tsx`; `bar-chart.tsx`); 21-08's client island `queue-ageing.tsx` reaches every `/app/reports/{key}` through `report-detail.tsx` (risk-exposure 280,232); 21-13 adds to `/app/risks` (289,867); 21-15 adds to `/app` (234,657); no new report route, the drill-down or the Reports index is in `KEY_ROUTES`. | Forms 14 and 15 (21); new `KEY_ROUTES` entries at 300,000; anything over its limit is a D-24 stop for the pilot. | no | A-W2, B-W9, B-W10, C-W2, D-W4 |
| F-W1 | warning | 03 | 17 files in three tasks, above 15. | Keep whole with the scope note (Phase 20's practice); the reason chain stays in 21-03. | no | A-W1 |
| F-W2 | warning | 02, 12, 13 | `ScaleReading` has `empty`, `on-scale`, `off-scale` (`risk-scale.ts` :163 to :166). | X-69 settles it: "missing or off the scale" both count as `not on the scale`; the fold and the `not-on-scale` filter use that one rule, tested in both. | no | A-W5 |
| F-W3 | warning | 01, 18 | The fixture gate is stale (21-01 :119; 21-18's seed). | `csrmUatFixturesEnabled()` (`seed-plan.ts` :21) in the record, the seed and its acceptance grep; the seed joins `seed-plan.ts` and `seed-plan.unit`. | no | A-W6, D-B6, D-W5 |
| F-W4 | warning | 03 | Type folder: 21-03 copies Phase 16's controller/service/`only: []` router; Phase 17+ append-only types ship `content-types` only. | The content-types-only form; the `GET … 404` proof holds. | no | A-W7 |
| F-W5 | warning | 01, 06 | R-08-37's checklist: 21-01 adds "ten constructs" only. | Name lane B's constructs (correlated `NOT EXISTS` on a link table by `sequence`, the `sequence + 1` self-join, the `LEFT JOIN` to a grouped derived table, band cut-offs bound as dates) and the recorder's request-row locks and lock order (ruling 9). | no | A-W8, B-I3 |
| F-W6 | warning | 04 | Four tasks, no scope note. | Add one. | no | A-W9 |
| F-W7 | warning | 09 | "Bob and the second analyst": the matrix's actors are `owner`, `other`, `riskOwner`, `analyst`, `serviceAgent`, `noIdentity`, `noToken` (`fixtures/authorization-matrix.ts` :10 to :29). | Use the seven actors. | no | B-W3 |
| F-W8 | warning | 07 | The queue's `stage`, `ageBand` and `inStage` reach the Strapi export through `safeReviewFilters` (`collection-scope.ts` :440 to :447) undocumented, while the web export schema (`export-actions.ts` :200 to :203) and chips (`assessment-list-chips.ts`) lack them. | Ruling 12 (export parity). | 12 | B-W5 |
| F-W9 | warning | 07 | `In stage` meets `columnChoice` (`assessment-list.tsx` :50 to :57, :743). | Visible by default, also for a saved choice that predates it; tested. | no | B-W6 |
| F-W10 | warning | 08, 11, 14, 16 | Vocabulary pins unlisted: `export-vocabulary.unit.test.ts` :46 to :54 (`FAMILIES`, `REPORT_KEYS`), the web's `export-vocabulary.test.ts` (`FAMILY_PARITY`, `REPORT_SECTIONS`). | List both in each plan that adds a key or family. | no | B-W7 |
| F-W11 | warning | 03, 05, 06, 08, 12, 15, 16, 18 | Guards not named: `active-risk-readers.unit` (every `csrm_risks` reader, seeds, report repository), `released-read-ownership-scan.unit` (`report-tables.ts`), `analyst-insights.unit`, `analyst-insight-authorization.unit`, `acceptance-round-close.unit`, `contest-points-static.unit`. | Form 6b plus the named guards per plan. | no | B-W11, D-W8, C-W9 |
| F-W12 | warning | 06 | The trend's point records carry `withdrawn`. | Prove no withdrawn row is listed and rows equal the point. | no | B-W12 |
| F-W13 | warning | 07, 08, 12 | Names drifted: the report request is `{ key, period, scope }` (`ReportScope`, `parseScope`, `report-query.ts` :15 to :78); the register parser is in `risk-register-query.ts` :247. | Use the built names. | no | B-W14 |
| F-W14 | warning | 13 | Stale paths: the page is `app/(app)/app/risks/(register)/page.tsx`; chips are `risk-register-chips.ts`; More filters is `risk-register-more-filters.tsx`; `(register)/loading.tsx` cannot see `display`. | Correct the files; a Suspense boundary for the heat-map skeleton. | no | C-W1 |
| F-W15 | warning | 11 | `not-rated` is a 400 on the register, whose value is `none` (`RISK_REGISTER_RATING_FILTERS` :8). | Map it in hrefs and the live count. | no | C-W3 |
| F-W16 | warning | 08, 11, 14, 17 | `REPORT_KEYS` order is contradictory across plans. | Ruling 15. | 15 | C-W4 |
| F-W17 | warning | 12 | "No literal scale label" is unachievable (`LIKELIHOODS`, `CONSEQUENCES` `risk-scale.ts` :5 to :6). | Source reads `publishedRiskScale()`/`readScaleValue`; tests may name labels. | no | C-W5 |
| F-W18 | warning | 12, 16, 17 | "Exception" is ambiguous against `isException(rating)` (`risk-scale.ts` :458). | Ruling 14. | 14 | C-W6 |
| F-W19 | warning | 14 | `Completed on retry` needs a shared `jobId`; a null `jobId` must read as no recovery. | A fixture with a null-`jobId` failed run. | no | C-W7 |
| F-W20 | warning | 14 | G-3: the run row holds `instruction`, `contextSummary`, `proposal`, `decisions`; the seeded-string test covers responses only. | Extend it to the `ai-assistance` export's file body. | no | C-W8 |
| F-W21 | warning | 15 | `reviewsDue` through `listRiskRegister` (:582) hydrates a page. | `createRiskRegisterRepository(...).count(filters, today)` (:938) with `RISK_REGISTER_DECISION_REVIEWS` (`risk-register-query.ts` :43). | no | D-W1 |
| F-W22 | warning | 16 | `controlEffectiveness()` takes no scope, `treatmentPerformance(today)` counts both stages (:426 to :454); the by-owner links omit `stage=released`. | Links carry `stage=released&state=open`; say which new sections take Phase 20's scope filters. | no | D-W2 |
| F-W23 | warning | 17 | Export lives in `app/(app)/app/reports/[reportKey]/page.tsx` :61 to :90, unlisted; `data-print="hide"` duplicates `data-print="hidden"`. | List the page; use `data-print="hidden"`; consider `HistoryPrintButton` (`history-controls.tsx` :166). | no | D-W3 |
| F-W24 | warning | 18 | The fixture adds requests owned by Jane, shifting her first pages in other specs. | An old `updatedAt`, lookups by the `RAR-E2E-P21` prefix, `active-risk-readers.unit` run. | no | D-W5 |
| F-W25 | warning | 18 | Riley signs in through `signInAsPersona('Payroll Manager')` (`helpers/persona-sign-in.ts` :9 to :17). | Cite it; no helper changes. | no | D-W6 |
| F-W26 | warning | VALIDATION | Stale: runtimes 25 to 35 and 20 to 30 min (:43) against 78.7 and 52.9; no baselines; `nyquist_compliant: true` against unbuilt code; the mobile `testMatch` row. | Rebuild after the revision; `nyquist_compliant: false` until the re-check passes. | no | D-W7 |
| F-I1 | info | 03, 05 | Stale citations: `loadOpenAcceptanceRound` is in `acceptance-round-fact.ts` :30; `withDocumentWriteFailure` is a harness method (`strapi-http-harness.ts` :560); `isReleased` `assessment-workflow.ts` :214. | Update. | no | A-I1 |
| F-I2 | info | 05 | The questionnaire acts already lock the request first (`lockQuestionnaireAndRequest`, `questionnaire-row-locks.ts` :76). | Update the rationale. | no | A-I2 |
| F-I3 | info | 03 | The controller `update` reads outside the lock today; 21-03's re-read under `withRequestLock` is correct and does not nest. | — | no | A-I3 |
| F-I4 | info | 02 | `STAGE_CAUSE_ACTS` names `closeAcceptanceRoundAndReopen`; the public acts are `recallAcceptanceRound` (:454) and `returnAcceptanceRound` (:624). | Name them; `existsSync` from the repository root. | no | A-I4 |
| F-I5 | info | 04 | `requestStage` sits beside the participation family `stage` (`status-badge.tsx` :108). | Keep the label sets distinct in tests. | no | A-I5 |
| F-I6 | info | 06 | The run's user is `initiatedBy`; statuses `running`, `completed`, `failed`, `interrupted`. | — | no | B-I1, C-I1 |
| F-I7 | info | 09 | Parity labels are namespaced (`reports.getReport.riskExposure`, `report-service.ts` :45). | `reports.getReportRecords`. | no | B-I2 |
| F-I8 | info | 14 | The run read is `function.ai_runs.read_api`; `ai-runs.ts` is lms-counted and untouched. | — | no | C-I1 |
| F-I9 | info | 21-UI-SPEC | Phase 22 starts at X-74 and cites X-68 to X-73 as references only; the direction has no X-ids and its last labels are Phase 20's six. | — | no | A |

### Worker re-checks of the lanes' key claims

| Claim | Result | Evidence |
| --- | --- | --- |
| B-B1, C-B1: both route files are lms-counted | holds | lms `02-07-PLAN.md` :31, :32 (and :23 for `ai-runs.ts`) |
| A-B1: send back runs without the request lock | holds | `acceptance-rounds.ts` :613 comment "never in withAssignedAnalystAct", :636 `withAssessmentLock` |
| A-B6: the draft persist moves the status after a revert race | holds | `assessment-workflow.ts` :1510 to :1517 (only `questionnaire-in-progress` checked), :1591, :1593 to :1595 |
| D-B1: `globals.css` is an lms input | holds | manifest: `token apps/csrm/app/globals.css` |
| D-B2: `playwright.config.ts` is an lms input | holds | manifest: `fixed apps/csrm/playwright.config.ts` |
| B-B5: the export refuses `period` and scope | holds | `export-actions.ts` :124 `SCOPED_REPORTS`, :148 |
| C-B7: no Phase 21 approved copy | holds | `approved-copy/` holds 06, 10, 17, 18, 19, 20 and the README |
| D-B1: the print rules exist | holds | `globals.css` :1218, :1309, :1325 |
| C-W6: no exception filter today | holds | `git grep -i exempt` in `risk-register-query.ts`: 0; `isExempted` is a decision-only field (`assessment-workflow.ts` :1303) |
| A-W5: X-69 names missing positions | holds | 21-UI-SPEC :508: "missing or off the scale are counted below as `{n} not on the scale`" |
| P-1 and the pins | holds | the probes above |
| WA-11's code | holds | `requestor-home-service.ts` :88 `pageSize: 25`; `requestor-home.tsx` :186, :199 to :205; `requestor-home-presentation.ts` :252 |

### Design holds

- **The stage facts:** every act 21-05 names exists (`revertRequestToDraft`, `releaseQuestionnaire`, `returnQuestionnaireToAnalystReview`, `submitQuestionnaire`, `revertQuestionnaireToDraft`, `openResponseRound`, `closeResponseRound`, `submitFinalAssessment`, `recallAcceptanceRound`, `returnAcceptanceRound`, `releaseAssessment` writing `approvalDate` and request `closed`). No Phase 13 or Phase 20 act and no withdrawal moves the request status. The delete refusals sit under `withRequestLock` (controller :378 to :398).
- **The trend's facts:** `residual-reviewed` rows always carry `residualRating` `{field, from, to}` (`analyst-acts.ts` :328 to :334); `risk-closed` and `risk-reopened` carry `closureDate` (:314 to :317); post-release writes go only through `writeReleasedRiskFields`; released is `approved` or `closed` (`collection-scope.ts` :60). The fold needs no JSON SQL.
- **The reports layer:** knex with date-bound bounds, `THROUGHPUT_SAMPLE_CAP` 5,000, the `cap + 1` sample, `medianDays`, `applyRequestScopeFilters`; `report-tables.ts`'s exhaustive switch; both vocabulary copies; the `(report-index)` and `[reportKey]` routes with no collision for `[reportKey]/records`.
- **AI runs:** `csrm-ai-run` has `operation`, `status`, `startedAt`, `initiatedBy`, `providerName`, `jobId`, `attempt`, `failureCode`, `failureMessage` and the content fields; `aiProvenance` is JSON on assessments and risks.
- **The register:** stage, treatmentAction, dueState, decisionReview, mitigationStatus with `not-provided`, assessment type, division, business unit and Risk Type filters; `HUMAN_ANALYST_ONLY_OPERATIONS`, `SERVICE_IDENTITY_REFUSED_OPERATIONS`, `ANALYST_INSIGHT_UNDERLYING_READS`.
- **Records:** all nine amended records exist under the plans' names; R-08-36 and R-08-37 are open.
- **Structure:** waves and `depends_on` are consistent and acyclic; every plan's `files_modified` equals the union of its tasks' `<files>`, the omissions above aside.

### The Phase 20 follow-up amendment: placement (G-6)

`docs/contract-gaps/phase-20-followup-amendment.md` holds items 1 to 7, and item 9 is added by the pilot's ruling of 2026-12-03 (BE1's 409 `RISK_WITHDRAWN`). There is no item 8; the number is left unused, as the pilot numbered it. Placement (ruling 17):

| Item | Built in | Why |
| --- | --- | --- |
| 1 (WA-05 (a): confirmed acceptances) | 21-12 (the register filter value and the `Accepted risks` view's filter), 21-15 (the dashboard's Accepted figure and link), 21-16 (the risk-exposure Accepted figures and the new review-state table) | 21-12 already changes the register query and its view keys; 21-15 and 21-16 already recompute the Accepted figures, and 21-16's review-state table makes `Not confirmed` its own row. Building on the interim meaning would ship the new table over a meaning the amendment retires. This is option (a), the end state the pilot's ruling 1 routed here; it supersedes the interim of P20-E8 (flagged). |
| 2 (WA-07: governing date on `DashboardRiskRow`) | 21-15 | 21-15 edits exactly the dashboard read, its schema and its presentation; the date reads `treatment-due-state.ts` (G-16). |
| 5 (BA-12: the suggestions FunctionApi's wording) | 21-09 | 21-09 already edits both catalogue copies; near-zero cost. |
| 9 (BT-05: 409 `RISK_WITHDRAWN` in the treatment acts' descriptions) | 21-09 | Description text in the specification, carried with 21-09's contract commit and its before-images; a published contract should say what it refuses. |
| 3 (BT-03: nullable `base.completedAt`) | Phase 22's fresh plan check | No Phase 21 plan touches the treatment acts. The sentinel stays with its test and code comment (P20-E11, BT-03). |
| 4 (WT-02: serve the reviewer) | Phase 22's fresh plan check | No Phase 21 plan touches the owner read or the risk detail; the web's parity test holds the interim. |
| 6 (WT-12: category, Risk Type, mitigation controls on the owner read) | Phase 22's fresh plan check | Phase 22 builds the configurable lists Risk Type and category read from. |
| 7 (U20-01: earlier reviews) | Phase 22's fresh plan check | Owner and analyst risk detail; no Phase 21 surface. |

### Iteration 2 rulings (worker, 2026-12-03, under the pilot's delegation; each flagged for the pilot's confirmation)

The pilot's brief for this phase delegates these decisions ("decide as a mature second-line function would, record the decision, and flag it"). Each is the choice that keeps one rule, one lock order and one contract, at the least reach into the shared backend.

1. **The base.** Form 5 (21), one segment with the first-parent merge walk (P20-E3) from the start, recorded under "### The base" after the revision is committed; every plan reads it from this file. The base's figures are Phase 20's final gate at `434ee158` if `git diff 434ee158 <base> -- apps packages scripts docs/references docs/design pnpm-lock.yaml package.json pnpm-workspace.yaml` is empty. The revision's only change outside `.planning/` is the text of `docs/contract-gaps/phase-20-followup-amendment.md` (item 9 and its placement), which no test or build reads: `git grep followup-amendment -- apps scripts` finds only comments.
2. **The gate.** A frozen `21-gate-static.sh` in `20-gate-static.sh`'s form, with P20-E7b's own change set from the start, and an empty `21-playwright-allow-list.json`, both committed before the base. 21-18 Task 4 runs 20-23's wrapper with Phase 21's paths.
3. **The revision.** `gsd-planner` in revision mode, four chunks along the lanes, forms first, no re-slice: 18 plans. One read-only re-check follows.
4. **The contract delta.** 21-03 creates `PHASE21_CONTRACT_DELTA` (`designNoteIndex: 20`, `designNotePrefix: "Phase 21 "`), `phase21DeltaMissing`, both strips innermost (`withoutPhase21Specification`, `withoutPhase21Catalogue`) and `phase21-contract-before.json`; 21-09 adds note 20 with its Function and re-reads `PHASE20_NOTE_19_IS_LAST` and every pin Phase 20 rewired through the 21 strip, values unchanged. 21-03 leaves the core `DELETE` description untouched, as Phase 16 did for `REQUEST_HAS_ASSESSMENT`: the refusal is documented by its reason value and record 1.
5. **Routes.** `GET /api/v1/reports/{reportKey}/records` goes in a new `csrm-analyst-insight/routes/report-records.ts` (added to `INSIGHT_ROUTERS` and `SERVED_INSIGHT_ROUTES` in `analyst-insight-routes.unit.test.ts`). The heat map is `GET /api/v1/risk_heat_map` in a new `csrm-risk/routes/risk-heat-map.ts`: a sibling path of the register list that no `/v1/risks/:riskId` route can capture, so no proof of file load order is needed (D-03's paths are proposals). lms's settings stay 133.
6. **lms's and the matrix's counts** (Phase 20 ruling 6's form): every route names `strategies: ["idambox-keycloak"]`; served 195 → 196 (21-09) → 197 (21-12); settings 133; the human-only literal 73 → 74 at 21-12 with its history line; `insightOperations` grows by one at 21-09; the five-insight pins move to six in 21-09. Each raise is disclosed in record 1's Affected Workstreams for lms.
7. **Generated types.** Only 21-03 regenerates and commits `contentTypes.d.ts` (form 10).
8. **Records.** 21-01 adds dated Phase 21 amendments, each with `### Affected Workstreams`, to `phase-20-treatment-tracking.md`, `phase-19-exports-and-export-log.md`, `phase-18-risk-scales-and-rating-override.md`, `phase-18-saved-views.md` (ruling 12) and `phase-13-request-assignment.md` (the queue's filters, sort and projection), beside the nine it already plans: fourteen amendments and two records. Record 1 also states the follow-up amendment's placement (ruling 17).
9. **One lock order.** Send back takes the request lock first: `returnAcceptanceRound` reads the request id, then runs inside `withRequestLock` and `withAssessmentLock`, in `withAssignedAnalystAct`'s order, with a 409 if the assessment moved request. A dated amendment to `phase-17.2-contest-points.md` records it (already in 21-01's set). Refused alternative: skipping the recorder's lock in send back would leave an assessment-then-request order that deadlocks on PostgreSQL.
10. **The thirteenth act.** `persistAssessmentDraft` calls the recorder inside its transaction with the cause `assessment-drafted` (the request is already locked first at :1510). It joins `STAGE_CAUSES`, the act table, record 1 and the coverage test. Refused alternative: refusing the persist would change Phase 12's and 15's draft behaviour for a measurement concern.
11. **Register heat map** (F-B11): on the repository's own SQL, as the finding says.
12. **Filter parity.** The register's four position filters and `exception` are ordinary closed register filters: the list, `/v1/risks/export` (with its parameters, before-image and `export-views.ts` chips) and saved views (`saved-views.ts`, `register-views.ts`) all take them; `display=heat-map` is not saved (deferred by D-08's list). The queue's `stage`, `ageBand` and `inStage` carry through its export the same way (web schema, `assessment-list-chips.ts`, the export's parameters, `list-export-placement.test.tsx`). Phase 19's rule: an export reads as its list.
13. **Reasons.** `LIST_FILTER_INVALID` is carried on every register and queue query 400 (the errors gain an optional reason, the controllers pass it), not only the new values: one refusal shape per list. The insight denial keeps its message-only 403 and gains no `INSIGHT_SCOPE_MISSING` reason: the web shows the permission state on any 403, and five pinned denials stay unchanged.
14. **Exception** means the JDL exemption, `isExempted` (`r.is_exempted`), recorded by the acceptance decision (`DECISION_ONLY_RISK_FIELDS`), not appetite's `isException(rating)`. Record 1 names the column.
15. **Report keys.** `REPORT_KEYS` appends in plan order: the existing four, `cycle-times` (21-08), `risk-trend` (21-11), `ai-assistance` (21-14); no plan reorders another's. The index's card order follows 21-UI-SPEC.
16. **WA-11** (P20-E11's ruling) is built in 21-07 Task 3, the one Phase 21 plan that edits the Requestor Home after F-B15: `needsActionFooter` takes the needs-you list's served total (`home.treatments.listTotal`), not the first 25 rows' length; the list stays capped and links to the complete queue; RED with more than 25 items.
17. **The follow-up amendment's placement** as the table above. The amendment record gains item 9 and a "Placement" section.
18. **Print** (F-B18): no CSS edit; the leadership view uses the existing print hooks. If a needed print rule cannot be expressed with them, 21-17 stops for the pilot.
19. **New copy.** Every string the rulings need that no approved UI-SPEC holds is drafted by the planner as one `## Pilot amendments (2026-12-03, plan check iteration 2)` section in `21-UI-SPEC.md`, reusing approved words wherever they exist, ending `Pilot amendments status: awaiting the pilot's approval (G-6).` The pilot approves it at 21-01's G-6 checkpoint, before any web plan (21-04 is the first).
20. **Full Playwright runs** (form 12) at the ends of 21-05 (the recorder in every act), 21-07, 21-10, 21-13, 21-15 and 21-17, and the gate at 21-18.

### Canonical forms (21)

These adapt "Canonical forms (20)" (20-PLAN-CHECK, iteration 2) as Phase 20 executed them, with P20-E3's first-parent walk written in. Where a form says "20's form N", the revision copies the command from Phase 20's plan text (`20-22-PLAN.md` and `20-23-PLAN.md` hold the latest executed copies) and changes only what the form lists. Every command must pass `/bin/bash -n` (bash 3.2.57).

1. **The verify preamble:** 20's form 1, byte for byte.
2. **The hard rules:** 20-22-PLAN.md's `## Hard rules (every Phase 20 plan)` first five bullets, under `## Hard rules (every Phase 21 plan)`, with: Strapi about 79 minutes and Playwright about 53 in full (Phase 20's gate); the fifth bullet names no new dependency. Then each plan's own bullets: the base (form 5), test runs (form 6), web (form 16), budgets and shared modules (forms 14, 15), lms's fixed inputs, the full run where ruling 20 places one (form 12), the per-unit static checks (form 17), and "Written ahead: locate code by identifier".
3. **The listener probe:** 20's form 3.
4. **The clean-tree filter:** 20's form 4, byte for byte.
5. **The base read** (ruling 1), in every command that needs the base:
   `BASE=$(grep -oE '^PHASE_21_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/21-management-dashboards-and-metrics/21-PLAN-CHECK.md | cut -d= -f2 | head -n 1) && test -n "$BASE" && git cat-file -e "$BASE^{commit}" && git merge-base --is-ancestor 5147fa0d7d2bc155d5893728f03f46b880ab5154 "$BASE" && git cat-file -e "$BASE:.planning/workstreams/csrm/phases/20-oversight-registers-and-post-release-tracking/20-VERIFICATION.md" && git merge-base --is-ancestor "$BASE" HEAD && MR="$(git rev-list --merges --first-parent "$BASE"..HEAD)" && ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P" && git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done )`
   No command passes the word `PHASE_21_BASE` to git or derives the base from `git log`; gate groups compare trees from `"$BASE"`. It fails closed until the base is recorded.
6. **Long commands:** 20's form 6. No full suite, Strapi file, Playwright run or `served-operations:write` in the foreground; each `<fails_when>` opens with the recorded `EXIT=0`; the task commits first; only 21-18 runs the full Strapi suite. Targeted lists, `grading:build` and `tsc -p tests/tsconfig.json` first, per plan (the lanes' lists, below). **6b**, the static-guard list, byte for byte from 20's form 6b, in every task that edits `apps/backend/src`, computed when the task runs; the summary names the guards the task moves.
7. **The contract delta** (ruling 4): `PHASE21_CONTRACT_DELTA` beside `PHASE20_CONTRACT_DELTA` (:3824) in its form; created by 21-03, extended by 21-05 (send back's description, ruling 21), 21-07, 21-08, 21-09, 21-11, 21-12, 21-14, 21-15 and 21-16 in the commit that changes the contract, each listing `contract-catalogue.integration.test.ts` and `phase21-contract-before.json`. The before-image holds every key that exists at the base, that Phase 21 modifies, and that no earlier delta restores, copied by script from `git show "$BASE":…`. Never re-pinned: bearer 129 and both digests; the closed deltas (19.1, 17, 17.1, 17.2, 18, 20) and their fixtures are never edited.
8. **lms's counts and the matrix** (ruling 6): 20's form 8 check with form 5 (21)'s base read, `NS`=0 and `NV`=1 after 21-09, 2 after 21-12 and at the gate.
9. **The header:** "**Written ahead; checked against HEAD.** Written on 2026-10-01, ahead of Phases 10 to 20, and re-checked (21-PLAN-CHECK iteration 2, 2026-12-03) against `5147fa0d`: Phases 13 to 20 as built, Phase 20 gated at `434ee158`, and the operator's merges of `origin/csrm` through `938f641e`. Baselines at `PHASE_21_BASE`: the figures under "The base" at the end of `21-PLAN-CHECK.md`. For reference, Phase 20's final gate (`434ee158`, 2026-12-03) read web 10,106 passed; Strapi 7,657 tests, 7,594 passed, 0 failed, 63 skipped (78.7 min); Playwright 410 tests, 370 passed, 0 failed, 0 flaky, 40 skipped (52.9 min); and the route bytes in form 14. This plan relies on, at that code:" then the plan's corrected reliance list.
10. **The generated types:** 20's form 10, for 21-03 alone.
11. **Approvals:** 20's form 11 for `phase-21-stage-history.md` and `phase-21-ai-job-history.md` (each with `## Affected Workstreams` before `## Approval`, naming csrm, lms, iam and demo, the shared files, form 8's raises and form 7's delta) and the fourteen `## Phase 21 amendment (DATE): …` sections, each with `### Affected Workstreams`, ending `Phase 21 amendment status: awaiting the pilot's approval (G-6).`. The pilot writes every approval line. The section-scoped check runs in 21-01's last task, 21-03's precondition and the gate.
12. **The allow-list:** `21-playwright-allow-list.json`, empty, in 20's shape, committed before the base; form 12's comparison (20's text with Phase 21's path) at the full runs of ruling 20 and the gate; the gate requires it empty.
13. **Form 13:** unused unless a content-bringing merge lands.
14. **Route measurement:** 20's form 14 check with this list (route, actor, limit): `/app` Requestor and Security Analyst 300,000; `/app/requests` 300,000; `/app/requests/{documentId}` 300,000; `/app/review/assessments/{documentId}` 460,000; the Risks route 460,000; `/app/risks` 300,000; `/app/risks/{documentId}` 295,000; `/app/reports/risk-exposure` 300,000; `/app/assessments/{documentId}` 300,000; `/app/my-risks` and `/app/my-risks/{documentId}` 300,000. From the plan that adds each: `/app/reports/cycle-times` (21-08), `/app/reports/{reportKey}/records` as `cycle-times` (21-10), `/app/reports/risk-trend` (21-11), `/app/reports/ai-assistance` (21-14), `/app/risks?display=heat-map` (21-13) and `/app/reports` (21-17), each Security Analyst at 300,000, each first committed alone to `KEY_ROUTES` and the `KeyRoute` union, then measured. A route over its limit, or a `HEADROOM_FAIL`, is a D-24 stop for the pilot; no plan writes an override.
15. **Web hard-rule bullets:** 20's form 15, with the shared first-load modules `components/shell/*`, `config/navigation/navigation.ts`, `components/csrm/status-badge.tsx`, `components/csrm/kpi-tile.tsx`, `components/csrm/bar-chart.tsx`, `lib/api/refusal-copy.ts`, `features/risk-table/views-menu.tsx`, `features/saved-views/saved-views-schema.ts`, `components/csrm/data-table.tsx` and `features/reports/report-detail.tsx`; E-1's measurement of `/app`, `/app/risks`, `/app/reports/risk-exposure` and the Risks route before every GREEN that touches one; new families and icons in a module only the reports load where they can be; client islands small and zod-free; the copy guard and `approved-copy/21-UI-SPEC.md`; phone checks in the desktop project at 375 × 812.
16. **Web checks:** 20's form 16, byte for byte.
17. **Per-unit static checks:** before each plan's last commit, the frozen `21-gate-static.sh`'s `lms-fixed-inputs` and `e2e-helpers` groups, extracted read-only by group name from the base's copy.

**The targeted Strapi lists** (form 6; the lanes' section 2), each with form 6b's computed guards added where `apps/backend/src` changes:
- 21-02: the six new unit tests, `analyst-insights.unit`.
- 21-03: `stage-history.integration`, `stage-recorder.unit` (new), `conflict-reasons.unit`, `request-notes.integration`, `request-attachments.integration`, `request-workflow.integration`, `request-lock.unit`, `contract-catalogue.integration`, `iam-schema-contract.unit`.
- 21-05: `stage-history-acts.integration`, `stage-history-oracle.integration`, `stage-history-guards.unit` (new), `questionnaire-governance.integration`, `questionnaire-workflow.integration`, `response-rounds.integration`, `acceptance-rounds.integration`, `send-back.integration`, `release-and-close.integration`, `acceptance-round-close.unit`, `contest-points-static.unit`, `assessment-workflow.unit`, `questionnaire-governance.unit` (each where it exists at HEAD; the planner confirms the names).
- 21-06: the three new repository tests, `active-risk-readers.unit`, `analyst-reports.integration`, `review-queue-buckets.integration`.
- 21-07: `review-queue-ageing.integration` (new), `review-queue-buckets.integration`, `review-queue.unit`, `my-requests.integration`, `exports.integration`, `contract-catalogue.integration`.
- 21-08: `analyst-reports.integration`, `export-vocabulary.unit`, `exports.integration`, `released-read-ownership-scan.unit`, `contract-catalogue.integration`.
- 21-09: `report-records.integration`, `report-records-query.unit`, `analyst-insight-routes.unit`, `analyst-insight-authorization.unit`, `analyst-insight-catalogue-seed.integration`, `authorization-matrix.integration`, `authorization-matrix-provenance.unit`, `contract-catalogue.integration`, `served-operations.integration`, `lms-transport-identity.unit`, `lms-transport-contract.unit`, `analyst-reports.integration`, `exports.integration`.
- 21-11: `analyst-reports.integration`, `report-records.integration`, `export-vocabulary.unit`, `contract-catalogue.integration`, `risk-trend-repository.integration`.
- 21-12: `risk-heat-map.integration` (new), the register's integration tests, `saved-views.integration`, the register export tests, `contract-catalogue.integration`, `served-operations.integration`, `authorization-matrix.integration`, `authorization-matrix-provenance.unit`, `lms-transport-identity.unit`, `lms-transport-contract.unit`, `active-risk-readers.unit`.
- 21-14: `analyst-reports.integration`, `report-records.integration`, `export-vocabulary.unit`, `contract-catalogue.integration`, the AI repository test.
- 21-15: `analyst-dashboard.integration`, `analyst-insight-authorization.unit`, `analyst-insight-routes.unit`, `active-risk-readers.unit`, `contract-catalogue.integration`.
- 21-16: `analyst-reports.integration`, `exports.integration`, `export-vocabulary.unit`, `active-risk-readers.unit`, `released-read-ownership-scan.unit`, `contract-catalogue.integration`.
- 21-18: the seed's new integration test, `analyst-insights-seed.integration`, `seed-plan.unit`, `active-risk-readers.unit`, `stage-history-guards.unit`; then the full suite in the gate.

### Counts

| Measure | Value |
| --- | --- |
| Lanes | A 6/9/5, B 6/14/3, C 7/9/1, D 6/8/2 (blockers/warnings/info) |
| Merged | **23 blockers, 26 warnings, 9 info** |
| Plain plan-text fixes | 13 blockers (F-B1, F-B3, F-B7, F-B11, F-B14 to F-B17, F-B19 to F-B21, F-B23, and F-B4's mechanics), all warnings but F-W8, F-W16, F-W18 |
| Ruled | 20 rulings above, every one flagged for the pilot's confirmation |
| Contract after Phase 21 | 2 operations; served 195 → 197; settings 133; human-only literal 73 → 74, insight operations +1; bearer 129 and both digests unchanged through `PHASE21_CONTRACT_DELTA` (note 20) |

### The revision (2026-12-03)

Four `gsd-planner` chunks (A 21-01 to 21-05, B 21-06 to 21-10, C 21-11 to 21-14, D 21-15 to 21-18 with the gate) revised the plans in place, then one reconciliation pass aligned the hand-offs between chunks, wrote the 21-UI-SPEC pilot amendments 1 to 10 and rebuilt `21-VALIDATION.md`. The worker added pilot amendment 11 (which as-at line: `Computed from recorded history as at {date}.` on the Reports index only; report pages keep the shipped line, as `analyst-insights.spec.ts` pins), item 9 and the placement section of `docs/contract-gaps/phase-20-followup-amendment.md`, and the frozen gate's two files were written by chunk D. Changes of shape the revision made, all within the rulings:
- **Waves.** 21-13 now depends on 21-12, 21-04 and 21-14 and moves to wave 12, because 21-13 and 21-14 both add `KEY_ROUTES` and `guardedFiles` entries and 21-13's full run must not overlap 21-14's Strapi runs. 21-15 to 21-18 move to waves 13 to 16; their `depends_on` are unchanged.
- **Tasks.** 21-08 and 21-09 have four tasks (21-08's new Task 2 switches both throughput medians, F-B17; 21-09's Task 4 builds amendment items 5 and 9). 21-07 (36 files), 21-08 (34), 21-09 (24), 21-01 (19), 21-03 (21) and 21-05 (17) carry scope notes, Phase 20's practice.
- **Modules.** X-70's two families live in `features/reports/metrics-status-presentation.ts`, so `status-badge.tsx` does not change (21-04, form 15); family Z lives in a new `lib/api/report-refusal-copy.ts` (21-07), so `refusal-copy.ts` does not change; `KpiTile` gains only a `trend` slot, with the delta and sparkline in `kpi-tile-trend.tsx`.
- **BX-13.** 21-07 Task 1 is the one plan that rewires `phase20-contract-after.json`'s reads through the 21 strips, at the first change to a node it pins; later plans assert it. The fixture is never regenerated (form 7), which supersedes 20-REVIEW-DISPOSITION's "regenerate" note: a deviation for the pilot.
- **The heat map's aggregate** is exported below the register's scope check (`riskHeatMapCounts`), so 21-16 and 21-17 call it from report reads.
- **Confirmed acceptances** (amendment item 1): `decisionReview=confirmed` lists exactly the rows whose `accepted` marker is true (released, active, open, Accept, a review outcome other than `not-confirmed`, never-reviewed included); the `Accepted risks` view carries it, and 21-15's and 21-16's Accepted figures count and link it.

### The re-check after the revision (2026-12-03, read-only, HEAD 5147fa0d plus the working tree)

Two read-only `gsd-plan-checker` lanes: X (21-01 to 21-09, the UI-SPEC amendments, the follow-up record) and Y (21-10 to 21-18, the gate, the allow-list, VALIDATION).

**Verdict: 0 blockers, 4 warnings, 9 info.** Every iteration-2 finding is closed in plan text or routed with its reason.

| id | finding | disposition |
|---|---|---|
| RC-X-W1 | Ruling 9 changes send back's lock order and adds 409 `ASSESSMENT_CHANGED`, but 21-05 left the specification's send-back description unchanged, so the contract would misstate what it refuses. | Ruling 21 below: fixed in 21-05 Task 3. |
| RC-X-W2 | Only 21-03 proved the closed deltas unchanged; the other tasks that edit `contract-catalogue.integration.test.ts` checked only the fixtures. | Fixed: 21-03's closed-delta loop is in all 20 such verifies (05, 07, 08, 09, 11, 12, 14, 15, 16). |
| RC-Y-W1 | Form 14's text listed five new routes; the plans and the gate have six (21-13's heat-map display). | Fixed in form 14 above. |
| RC-Y-W2 | 21-10's new boundary entry could add a `^  ['app/` line, which the gate's `boundaries` group reads as a new exception. | Fixed: 21-10 pins a `PHASE21_SERVER_BOUNDARIES: readonly string[]` list and a six-space tuple, and its verify runs the gate's subset check. |
| RC-X-I1 | 21-07's WA-11 grep passed already at HEAD. | Fixed: it checks `risks: home.treatments?.listTotal` and that `risks: treatmentAll.length,` is gone. |
| RC-X-I2 | 21-04 :36 cited the wrong amendment. | Fixed ("UI-D5 and F-B23"). |
| RC-X-I3 | 21-06 and 21-15 described `queueAgeing`'s return differently. | Fixed: `QueueAgeingFigures` stated in full in 21-06, served whole by 21-15. |
| RC-X-I4 | 21-07 and 21-09 image some nodes an earlier delta restores, because BX-13 and Phase 11's pins read the served nodes; the Phase 20 after-fixture is not regenerated. | Sound (the 21 strip runs innermost); recorded as deviations for the pilot. |
| RC-X-I5 | The follow-up record's `## Placement` follows `## Rules for the amendment`; form 14's five routes. | The order is harmless (21-01 adds the section only if absent, and greps only the heading); form 14 fixed. |
| RC-X-I6 | 21-04 relied on 21-01's approval check. | Its precondition grep was present; Task 1's verify now also runs it. |
| RC-Y-I1 | Amendment items 2 and 11 not cited where built. | Fixed: 21-12 cites item 2, 21-17 item 11, and 21-08, 21-11 and 21-14 prove the report pages keep the shipped as-at line. |
| RC-Y-I2 | A duplicated file in 21-07. | None found on inspection. |
| RC-Y-I3 | Six gate groups diff the whole range, not the own change set. | Byte for byte Phase 20's form, which passed; only a content-bringing merge would trip them (form 13). |

**Mechanical probes (both lanes):** 18 of 18 plans pass `verify.plan-structure` with no warnings; `files_modified` equals the union of task `<files>` in all 18; waves acyclic, and the only shared waves (1: 01, 02; 2: 03, 04) share no file; all 62 `<automated>` bodies pass `/bin/bash -n`, open with form 1, run form 3 before any Strapi file, Playwright or `served-operations:write`, read the base only by form 5 (21) with `--first-parent`, run `grading:build` before every `tsc -p tests` and the style check after every web typecheck, and end with form 4; every `<fails_when>` of a long run opens with the recorded `EXIT=0`; no `ProgramData`, `netstat`, "three operator items" or foreground full Strapi suite; form 6b in every task whose files include `apps/backend/src`; form 17 before each plan's last commit; form 12 full runs exactly at the ends of 21-05, 21-07, 21-10, 21-13, 21-15 and 21-17 and in the gate. `git log` appears only as `git log -S` to find the commit that added a `KEY_ROUTES` line, never for the base. About 85 cited identifiers and paths were spot-checked at HEAD; all exist, apart from the Phase 21 products their producer plans declare.

**The gate.** `21-gate-static.sh` has 33 groups (Phase 20's minus `glossary`, since 21-01 adds no glossary entry), passes `bash -n`, has no carriage return, and run read-only from the repository root prints `GATE_STATIC base` and exits 1, so it fails closed until the base is recorded. Form 17's extraction finds exactly one line each for `lms-fixed-inputs` and `e2e-helpers`. `freeze` is exactly `apps/backend/src/api/csrm-stage-transition/content-types/csrm-stage-transition/schema.json`; `amendments` the fourteen files; `direction` the six labels; `route-budgets` the budgets and overrides as at the base and exactly six new Security Analyst `KEY_ROUTES` entries; `lms-count-scope` 133 and 197; `pinned-specs` `request-pick-up`, `design-system-conformance` and `risk-owner-journey`; `e2e-helpers` no helper changed. `21-playwright-allow-list.json` is empty.

**Counts after the revision:** served 195 → 196 (21-09) → 197 (21-12); settings 133; human-only literal 73 → 74 (21-12), insight operations +1 (21-09, the six-insight pins); `PHASE21_CONTRACT_DELTA` at note 20, created by 21-03 and extended by 21-05, 07, 08, 09, 11, 12, 14, 15 and 16; bearer 129 and both digests never re-pinned; no closed delta or fixture edited. `21-VALIDATION.md` reads `nyquist_compliant: true`.

### Ruling 21 (worker, 2026-12-03, flagged for the pilot)

**Send back's published description follows its new lock order (RC-X-W1, option (a)).** 21-05 Task 3 commits, before any Strapi run, the specification's send-back description saying it runs under the request's lock and then the assessment's, and listing 409 `ASSESSMENT_CHANGED` (already in `AssessmentWorkflowErrorResponse`'s reason enum, so no enum changes), with its before-image and `api:check`. 21-05 joins form 7's list. Refused alternative (b), carrying it with 21-09's item 9: the plan that changes a behaviour documents it in the same plan, so the contract never misstates the code between plans.

### Verdict

**PASSED, iteration 2**, after the revision and the re-check's fixes, with rulings 1 to 21 flagged for the pilot's confirmation. The pilot's G-6 checkpoint at 21-01 approves the two records, the fourteen amendments and the 21-UI-SPEC pilot amendments 1 to 11 before any schema, contract or web work.

### The base

Recorded by the worker on 2026-12-03, under the pilot's delegation (ruling 1), after iteration 2's revision and the re-check's fixes were committed (`4d34e541`). The base holds the frozen `21-gate-static.sh` and the empty `21-playwright-allow-list.json`, descends from `5147fa0d`, holds `20-VERIFICATION.md`, and comes before any 21 plan's commit.

PHASE_21_BASE=4d34e541b57fb301bf488a64e21aa48496519ef7

**Baselines at the base** (form 9, ruling 1). `git diff 434ee158 4d34e541 -- apps packages scripts docs/references docs/design pnpm-lock.yaml package.json pnpm-workspace.yaml` is empty; the only change outside `.planning/` is the text of `docs/contract-gaps/phase-20-followup-amendment.md`, which no test or build reads. So the base's figures are Phase 20's final gate at `434ee158` (2026-12-03, dev mode):
- `api:check`, typecheck, the style check and lint: passed.
- Web: 359 files, 10,106 passed.
- Strapi, in full: 7,657 tests; 7,594 passed, 0 failed, 63 skipped; 78.7 min.
- Playwright, both projects: 410 tests; 370 passed, 0 failed, 0 flaky, 40 skipped; 52.9 min.
- Route bytes (`baseline-desktop.json`, 2026-12-02): `/app` 234,657 (both actors); `/app/requests` 279,849; `/app/requests/{documentId}` 283,359; the editor 415,195; the Risks route 299,735 (override 460,000); `/app/risks` 289,867; `/app/risks/{documentId}` 274,160; `/app/reports/risk-exposure` 280,232; `/app/assessments/{documentId}` 284,808; `/app/my-risks` 278,796; `/app/my-risks/{documentId}` 286,289.
- lms's transport counts: settings 133, non-SCIM served 195.
- Contract: `USER_BEARER_OPERATION_COUNT` 129, both digests unchanged, human-only `73 + insightOperations.size`.
- Clean tree.

### The pilot's rulings during execution

**P21-E1 (pilot, 2026-12-03, at 21-01's G-6 approval `c3977132`).** Records 1 and 2, the fourteen amendments and the 21-UI-SPEC pilot amendments 1 to 11 are approved; rulings 1 to 21 and the BX-13 deviation are confirmed. 21-02's executor decision 9 is reversed: a completed run whose every proposed item's latest event is a system closure reads `lapsed` (record 2 amended), fixed test-first (`62442d58`, `593d8a3a`). The follow-up amendment gains item 10 (the core delete's 409s), for Phase 22's plan check.

**P21-E2 (worker, confirmed by the pilot).** 21-03's and 21-17's specification `git show` takes `{maxBuffer:1<<28}` (the base's `specification.json` is 2.6 MB; Node's default 1 MiB gives ENOBUFS).

**P21-E3 (pilot, 2026-12-03): 21-07 Task 3's pinned-spec conflict, option 1.** The With others line is an approved UI-SPEC change (D-17, 21-UI-SPEC §9), and a pin stops unplanned edits, not approved ones (Phase 20 ruling 15).
- The spec: only `REQ08_REQUESTOR_SEES_ASSIGNEE`'s line-2 assertion in `request-pick-up.spec.ts` changes, to `^{number} · With the Security Analyst (since today|for 1 day) · Assigned to Bob Doe$` (`a472f766`).
- The gate: amended once, as P20-E5 did. Its `pinned-specs` group lets `request-pick-up.spec.ts` differ from the base only by that assertion, pinned by the SHA-256 of the diff's changed lines (`b5926fc0…`); `design-system-conformance` and `risk-owner-journey` stay fully pinned; no other group changed. Proven both ways: the group passes at the amended tree and fails (`GATE_STATIC pinned-specs`) against a base without the change.
- 21-18 Task 4's wrapper now proves the script is `PHASE_21_GATE`'s copy, read from this line (the allow-list is still the base's). Form 17's groups (`lms-fixed-inputs`, `e2e-helpers`) are unchanged, so every plan's extraction from the base's copy stands.
- Confirmed with it: 21-03's decisions 1 to 7, 21-04's 1 to 6, 21-05's 1 to 7, 21-06's 1 to 8 (decision 1: predating open requests count in the total and `predatingOpen`; decision 2's guard pin covers `findMany` only), 21-07's 1 to 11 (the service identity's existing queue read unchanged; nothing new granted to it). The pilot's `9c1be5a6` corrects record 1's Requestor cross-read line to Strapi's existing 403.

PHASE_21_GATE=028aa80001ce29a34fc57546adbb46c31584deda

**P21-E4 (worker, 2026-12-04, a plan-text consequence of P21-E3; flagged for the pilot).** Form 17 in every plan compared the working `21-gate-static.sh` with the base's copy before extracting its two groups, so after `f601a3a5` it fails on any tree (21-07's executor hit it: `BASE_DIFFERS`, its deviation 8, and ran a one-test variant to `EXIT=0`). The remaining plans 21-08 to 21-18 now read `PHASE_21_GATE` from this file and compare the working script with that copy (`git show "$GATE":"$G"`); the two groups are still extracted from the base's copy, as P21-E3 says. Every edited verify passes `/bin/bash -n`.

**P21-E5 (pilot, 2026-12-04, during execution of 21-13).** The executor decisions still pending are reviewed against 21-CONTEXT, 21-UI-SPEC and its pilot amendments, records 1 and 2 and the follow-up amendment, and confirmed: 21-02's 1 to 8 and 10 to 13 (9 was reversed in P21-E1), 21-08's 1 to 9, 21-09's 1 to 7, 21-10's 1 to 8, 21-11's 1 to 8, 21-12's 1 to 7 and 21-14's 1 to 11; P21-E4 is confirmed. What the review weighed:
- 21-03's decision 4 (`LIST_FILTER_INVALID` on the Administration lists and the Requestor's core collection) stays: the status is still 400 and only the reason value is new, so the shared backend's endpoints stay backward compatible for every workstream.
- 21-06's decision 1 and 21-12's decision 1 keep each figure equal to the list it opens (D-26), which is what a second-line reader needs to trust a count.
- 21-09's decision 5: the code is right and the published wording over-states it. Correcting the wording is a contract change, so it goes to the follow-up amendment as item 11 (documentation only) for Phase 22's plan check, beside items 9 and 10; no Phase 21 plan changes.
- 21-14's decision 4 (the proposal-outcomes column `Runs`, not §4.3's `Proposals`) is accepted, because the column counts runs; 21-UI-SPEC §4.3 is read with that correction.

**P21-E6 (pilot, 2026-12-04): 21-13 Task 2's D-24 stop at `/app/risks`, option 1.** As planned, Task 2 puts `/app/risks` at 305,980 against 300,000. The cause is the 21-10 shared-chunk split: the `(register)/loading.tsx` boundary renders the register table, so Turbopack merges the page's own batch into the register batch and every byte of `risk-register.tsx` ships twice (106,584 raw bytes duplicated, against 77,753 before the split). The executor measured it at `6c1be04d`, `79c2199d` and `9b68f442`. Ruling:
- `(register)/loading.tsx` becomes a light, register-shaped skeleton (21-UI-SPEC §12, semantic tokens only) that imports neither the register table nor `risk-domain.ts`. This is the move 21-08 made for the report routes. The plan's file list widens to that file and its test, recorded as a deviation in 21-13's SUMMARY.
- `route-boundary-client-imports.test.ts` may only lose the register boundary's entry and gain nothing, so the frozen gate's `boundaries` group (added lines only) stays green unamended.
- Measured with the prototype: `/app/risks` 284,949, `/app/requests` 280,716, all 23 route-size tests pass. The real skeleton is measured again before GREEN; anything over a limit is a new stop.
- Refused: a global `turbopackChunking` setting (`next.config.ts` is an lms fixed input), a route override (no plan writes one, and the limit stays 300,000), and a `Show as` without radix (it departs from the UI-SPEC's `SegmentedControl` and would still ship twice).
- 21-13's executor decisions 1 to 7 are confirmed, with its deviations so far: the cell lists keep 21-12's five filters (fixed in Task 1's GREEN), the corrected empty-register test, `SegmentedControl`'s optional decorative `icon` (additive), and clearing the five new filters in Task 2 rather than Task 3.

**P21-E7 (pilot, 2026-12-04): 21-13 Task 3's pinned-spec conflict, option 1.** The operator's `1d089d26d` (through PR #73, `023e8b04a`) added three lines to `apps/csrm/e2e/design-system-conformance.spec.ts`. They make the register measurement wait for the register's own enabled search, not its loading fallback. That file is both a pinned spec and one of lms's fixed visual inputs, so form 17's `lms-fixed-inputs` group and the gate's `pinned-specs` group fail on every tree after the fast-forward, whatever the plan changes. 21-13 did not cause it. The operator's fix is a test-stability correction that P21-E6's lighter skeleton still needs, and reverting it would bring back a flake. A pin stops unplanned edits, not the operator's own (Phase 20 ruling 15; P21-E3). Ruling:
- **The gate is amended a second time, as P21-E3 did.** In `pinned-specs`, `design-system-conformance.spec.ts` may differ from the base only by `1d089d26d`'s hunk, pinned by the SHA-256 of the diff's changed lines (`19e6a3c5f5cfcdb3f05190d41d8dc371a237c7b9b4cf665b4b0a09a5e2555990`, computed as P21-E3's). `risk-owner-journey.spec.ts` stays fully pinned. In `lms-fixed-inputs`, that one file leaves the no-diff list and is held by the same hash instead; every other fixed or token input, the manifest and the exceptions stay unchanged. No other group changes. Prove each amended group both ways: it passes at the amended tree, and it fails against a tree where the spec differs by anything else.
- **The gate copy.** The `PHASE_21_GATE=` line above is updated in place to the commit that amends the script, so it stays the only matching line (the first-match reads). This ruling records the earlier value, `f601a3a5e4b37cdafd429ee7ae9aa1abab3bab7b`, for the history. Form 17 in 21-13 to 21-18 extracts its two groups from that new copy, not from the base's: the base's `lms-fixed-inputs` can never pass again.
- **Refused:** reverting the operator's lines (option 2), and accepting a failing form 17 (option 3), because a known-red group would hide the next real breach.

**P21-E8 (pilot, 2026-12-05): 21-15's pinned-spec conflict over the Review queue's row count, option 1.** 21-UI-SPEC §8 (approved at P21-E1) adds `Failed in the last 7 days` {n} to the Review queue, and zero renders. Home rows are links at every value (11-UI-SPEC §8.1 rule 2), and the Security Analyst holds `function.ai_runs.read_api`, so Bob's Review queue has 12 links whatever the data. `request-pick-up.spec.ts:556` and `design-system-conformance.spec.ts:235` fix it at 11. Both are pinned; the second is also one of lms's fixed inputs, but the assertion is a csrm Home count and changes no visual input lms measures. A pin stops unplanned edits, not approved ones (P21-E3, P21-E7). Ruling:
- **The specs.** In 21-15, as its first commit (the row's RED, test-first): both assertions go from 11 to 12, request-pick-up's message from `eleven` to `twelve`, and design-system-conformance's comment names 21-UI-SPEC §8. `analyst-insights.spec.ts:709` changes in the same commit. Nothing else in either pinned file changes. 21-15's file list widens to the two pinned specs and `analyst-dashboard-service.ts`; record this as a deviation citing P21-E8.
- **The gate, a third amendment**, in its own commit after the specs. Request-pick-up's pin and design-system-conformance's pin (in both `pinned-specs` and `lms-fixed-inputs`) become the SHA-256 of each file's whole changed-line diff against the base, computed by the gate's own method from the committed tree. The worker proposed `108c2cca…` and `b14d9e14…`. They are accepted only if recomputing from the committed files reproduces them; otherwise the recomputed values stand and the difference is reported. `risk-owner-journey` stays fully pinned, and no other group changes. Prove each amended group both ways: it passes at the amended tree, and it fails against a variant with one more changed line and against the P21-E7 tree.
- **The gate copy.** Update the `PHASE_21_GATE=` line in place to that commit, keeping it the only matching line. The previous value, `5ab0108420a90f68a53bba32c113c58a06f625e9`, is recorded here for the history. 21-15 to 21-18 already read form 17 from `PHASE_21_GATE`'s copy (P21-E7), so no plan text changes.
- **Refused:** moving the figure out of the Review queue (it departs from approved §8, and a failed AI run is review-queue work for a second-line analyst); rendering the row only above zero (it breaks "zero renders", and 21-18's seed has 2); and dropping `failedAiRuns` from the e2e fixture (it works around the pin instead of meeting it).

**P21-E9 (pilot, 2026-12-05): 21-15 Task 3's isolated `analyst-insights.spec.ts` run, option A narrowed, and the defect fixed in Phase 21.** Run alone, test `:1038` fails at line 1104: the cycle-times `Time in each stage` table needs completed stage episodes and a completed round, and nothing in that spec or its seed records them. In full runs it passes only because `ai-context-provenance.spec.ts` ran first. 21-15 reads stage history only and did not cause it. Ruling:
- **21-15 Task 3's verify** keeps its isolated run of the spec but excludes that one test (`--grep-invert` on its title). It does not drop the whole run, so the rest of the spec is still proven alone. Task 4's full run proves the test in order. Record this in the SUMMARY as a deviation citing P21-E9.
- **The defect is not deferred.** A test that passes only because of another spec's data is order-dependent, and would flake under any change to sharding or order. Before Phase 21's full gate, in the verifier's gap closure, the spec records its own stage transitions and one completed round through the existing `e2e/strapi-api.ts` calls (option B), with no helper or seed change, and passes alone in both projects. It is test-only and changes no expectation of 21-08's. If it needs a helper or seed change, that is a stop.
- **Refused:** accepting the cleared state as a pass (option C), because it would weaken 21-08's proof in every run.
- **Confirmed:** 21-15's executor decisions 1 to 11, and its deviations. The P21-E8 file list. `queue-ageing.tsx`'s `role="list"`. E-1's before figures from the previous verify (the 20-22 precedent). `266fa67d0`, which removes an unapproved `aria-label` in favour of the widget's approved heading, so it adds no copy.

**P21-E10 (pilot, 2026-12-05): 21-17 Task 3's axe stop, and the 21-15 to 21-17 decisions.**
- **Label in Name (WCAG 2.5.3), option 1.** The trend's `now` links show `{n} now`, but X-68's approved name (`{n} {Rating} {Risk|Risks} now: released and open`, 21-UI-SPEC §2.1) does not begin with the visible text. That breaks speech input, and axe's `label-content-name-mismatch` is right to fail it. The fault dates from 21-11 on `/app/reports/risk-trend`, but no scan reached it until the Reports index led with the trend. Approved amendment: the name becomes `{n} now: {Rating} {Risk|Risks}, released and open`. It changes `nowName`, its unit tests, 21-UI-SPEC §2.1 / X-68 (as pilot amendment 12, approved here) and the approved-copy snapshot. Option 2 (sr-only spans behind the approved name) is refused because it still fails speech-input users. Then rerun 21-17 Task 3's verify.
- **21-16 decision 5 is reversed: copy that no longer matches its figure is a defect.** The Accepted tile counts the `decisionReview=confirmed` list, but still says `Released Risks with the treatment action Accept`. Approved replacement (pilot amendment 13): `Released Risks with an acceptance in force`. "In force" is the second-line term for an acceptance that stands: not lapsed, and not found not-confirmed at review. Use it wherever the old supporting text described that figure: the tile, the report and the export.
- **21-16 decision 16 is reversed: D-26 holds (a figure equals the list it opens).** The Rated Ineffective figure and its link must count the same population. Use the existing list whose count equals the released-only figure exactly, if one exists without a contract change. Otherwise the figure goes back to both stages, keeping the alerts link, and its supporting text says so in approved words. Record which one in the SUMMARY.
- **21-16's stale description** ("Only assessment-throughput takes a query parameter") goes to the follow-up amendment as item 12 (documentation only) for Phase 22's plan check.
- **Approved new copy (pilot amendment 14):** 21-16 decision 2 (the Risk Types and Accepted risks and exceptions descriptions) and decision 4 (the four cleared-state nouns, and the under-assessment sentence). They are composed from approved terms and state their populations.
- **Confirmed:** 21-15 decisions 12 to 15 and deviations 6 to 9; 21-16 decisions 1, 3, 6 to 15 and 17 to 19, and deviations 1 to 9; 21-17 decisions 1 to 11 and its six deviations (the trend table's scroller at 375px, `risk-exposure-report.tsx`'s matrix exports, the exports spec's nine tables, and the report-page tests that mock the viewer's time zone among them).

### P21-E11: Phase 21 close-out (2026-12-05)

Reviewed: the worker's hand-back; `21-VERIFICATION.md` (`587e1c85c`, human_needed 150/153); `21-REVIEW-DISPOSITION.md`; `21-SECURITY.md` (SECURED, 72/72); the MD-01 diff to `docs/contract-gaps/phase-21-stage-history.md`; 21-17 decisions 12 to 23 and 21-18 decisions 1 to 14; the final gate at `d841b1ffa` (EXIT 0: web 10,540; Strapi 7,802 passed, 0 failed, 63 skipped; Playwright 381/0/0/40; every route within its limit).

- **MD-01 is accepted, and so is the two-line rewording of approved record 1** (recorder rule 5 and the `assessment-drafted` row). A stage history whose entries can decrease by sequence produces negative episodes, which corrupts every cycle-time figure built on it. Clamping to the latest row's entry, and stamping the draft persist at its commit instant, keeps the record append-only and monotonic, and the recorder still reads no clock. The record's G-6 approval stands, as amended; the approval note is updated in the record.
- **MD-02 is accepted.** Time in a response or acceptance stage belongs to the Requestor or the risk owner, not to the Security Analyst. Attributing it to the analyst would misstate accountability, so the line shows only in intake, drafting and rework.
- **The three verifier overrides** (21-03 truth 4, 21-05 truth 2, 21-07 truth 5) are applied in `21-VERIFICATION.md`, which is now `passed`, 153/153, as Phase 20's precedent records. The two backstops, print to A4 and paper and NVDA on the residual matrix, stay for the operator's UAT and go into the final report's open questions.
- **MD-03 is accepted.** The published `provider` parameter widens to any stored name of 1 to 200 characters, still bound as an exact `where` value. This is a backward-compatible widening of a Phase 21 delta key, so no before-image is needed.
- **Confirmed:**
  - 21-17 decisions 12 to 23. Decision 20 is the D-26-true option P21-E10 asked for, and it is proved by a Strapi equality test.
  - 21-18 decisions 1 to 14. Division isolation and "compare global figures, never count them" are the right fixture discipline.
  - The BE pass's MD-05 (exact SQL counts over the lists' scope, proved equal above the cap) and LW-02 (the sequence-1 rule).
  - The W pass's decisions: the shared KPI tile's 16px padding also applies on Home and the register, and MD-02's stage set.
- **Deferred to Phase 22's plan check:** MD-04's remainder, LW-06, LW-08, follow-up amendment items 9 to 12, and the Admin refusal of every Phase 21 read (D-25).

Phase 21 is complete.
