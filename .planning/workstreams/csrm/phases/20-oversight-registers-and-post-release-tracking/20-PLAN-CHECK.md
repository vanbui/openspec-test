# Phase 20 Plan Check

## Iteration 1

**Result:** VERIFICATION PASSED (0 blockers, 0 warnings, 0 info)
**Plans checked:** 23 (20-01 to 20-23), waves 1 to 22, an acyclic linear chain after wave 1 (20-01 and 20-02 run in parallel and are disjoint: records and pure modules).

### Deterministic probes
- verify-command-paths: 70 commands, 0 blockers, 0 warnings.
- verify-failure-directions: every runnable command has a stated failing direction (status ok).

### Requirement coverage
| Requirement | Plans |
|---|---|
| RISK-03 | 01, 10, 11, 12, 19, 20, 21, 23 |
| RISK-04 | 01-06, 08, 10, 13, 16, 17, 22, 23 |
| RISK-05 | 01, 02, 05-09, 13, 16-19, 22, 23 |
| RISK-06 | 01-04, 06, 07, 09, 14, 16-18, 23 |
| ADMIN-06 | 01, 10, 12, 21, 23 |
| NOTIFY-02 | 01-03, 13-15, 23 |

### Phase-specific checks
- Records before approval: 20-01 writes phase-20-treatment-tracking.md and phase-20-reminders-and-email.md, then a blocking-human checkpoint:decision (G-6) and a checkpoint:human-verify for the nodemailer provider; 20-03 has a precondition on both dated approval lines. PASS.
- Close Risk description corrected in the record (20-01) and in both catalogue copies (20-08); the 20-23 gate runs `cmp` over the two copies. PASS.
- G-16: 20-04 switches Phase 11's one rule in `treatment-due-state.ts` (function and SQL predicate together) to COALESCE(treatmentResolveDate, targetDate), with a server-written status-derived row, an SQL/function oracle, and every consumer moved onto it. PASS.
- Completing without evidence is refused (TREATMENT_EVIDENCE_REQUIRED, 20-06/20-17/20-23); date, plan and owner changes need reasons (20-06 Task 3). PASS.
- Overdue escalation goes to the assigned analyst and the risk owner (`treatment-overdue-escalated`, 20-02/20-13/20-14). PASS.
- The released record stays immutable through the release-baseline row, overlaid by every released read (20-01 D-05/D-06, 20-05). PASS.
- 19.1's notify service is extended with a system actor, explicit recipients and returned ids (20-13). PASS.
- Email: in-repo capture provider in development and tests, fails boot elsewhere, nothing leaves the machine; production settings in `.example`; the dependency is pinned and gated (20-15, 20-23). PASS.
- Daily run, start-up run and per-act run (20-14). PASS.
- Journey: 20-23 appends `sliceTrackTreatment(ctx)` after 17.1's `releaseAndClose(ctx)`, consistent with 17.2-CONTEXT inserting its contest slice after "Submit final assessment"; whole spec passes end to end at both widths; Maya (unrelated Requestor) refused (404 / not-found) at every step; Bob cannot accept (403 DECISION_NOT_PERMITTED). PASS.
- Unrelated user gets 404 (the missing-record refusal) on another person's treatment (20-02 refusal order, 20-23). PASS.
- Treatment owner refused every change act (403 TREATMENT_FIELD_NOT_PERMITTED) with no grant to the risk update (20-06). PASS.
- Playwright leaves the tree clean: every plan's gate ends with a filtered `git status --short`. PASS.

### Rules (stage2-rules section 3)
- No pre-rename app paths appear in any phase file. PASS.
- Keycloak flags and files untouched (20-23 static checks). PASS.
- Plans state they are written ahead and name the plans they rely on. PASS.
- UI extensions X-62 to X-67 are recorded in the direction by 20-01 before any implementing task. PASS.

### Scope
Plans 20-04, 20-12, 20-16, 20-17, 20-18, 20-20 and 20-21 list 16 to 18 files and each carries a scope note; every plan has 2 to 4 tasks. The count of 23 is accepted as cohesive (D-30 names the RISK-03/ADMIN-06 seam if a split is ever needed).

### Scope-reduction scan
The only matches are "v1 exception", a domain term for pre-existing exemptions, not a scope reduction.

### Structured Issues
```yaml
issues: []
```

---

## Orchestrator disposition (2026-10-02)

**Verdict: PASSED, iteration 1, with no findings.** The phase stays whole at 23 plans, above its size-L guide, by the pilot's decision of 2026-10-02 (no Phase 20.1). The planner named a seam in case execution shows a split is needed: RISK-03 and ADMIN-06, that is plans 20-10 to 20-12 and 20-19 to 20-21 (registers by type, exposure by type and a system's page). Stage 3 may split there if execution shows it is needed.

---

## Iteration 2

This is a fresh pre-execution check of the 23 plans, run on 2026-11-23 against `cffaa3f2`. Phase 18 is complete, and its final code was gated at `03e7edcf`; everything after `03e7edcf` is under `.planning/` only.
- The worker's lane brief, probes and form copies stay in the worker's scratchpad: `lane-brief-common.md`, `r13-sform-today.txt` and `forms/`.
- The lane reports cited here as `lane-A` to `lane-D` are recorded in this directory, verbatim, as `20-PLAN-CHECK-iter2-lane-A.md` to `-D.md`.
- This unit revises no plan.

### Why a fresh check, and the tree

The plans were written ahead on 2026-10-01 and 02. They were written against the *planned* outputs of Phases 10 to 19.1, before Phases 13 to 18 and 19.1 were built and before every other workstream's backend merges since then. Iteration 1 passed them with no findings and never read built code. Since then:
- **Built:** Phases 13 to 18, 19 and 19.1.
- **Absorbed:** about 80 lms backend commits and four merges into csrm (`b80e3ee0`, `3c544605`, `3ec4ff13`, `8d4b00c4`).
- **Adopted conventions:** 17.1, 17.2 and 18 adopted execution conventions that every later plan must carry: Phase 18's forms 1 to 16 and execution rulings E-1 to E-13. None of them reached Phase 20's plans.

The tree is HEAD `cffaa3f2` on `csrm`, and `git status --short` shows only ` M .planning/workstreams/csrm/.verification-ledger.json` (the operator's).
- No build, suite, server or Playwright run happened, and nothing in the repository was written.
- The only reads of executable kind were these:
  - `bash -n` on the form copies;
  - form 5's base read, which fails closed today because no `PHASE_20_BASE` exists yet;
  - form 14's read of `apps/csrm/.tmp/performance/baseline-desktop.json`.

### Method

- **The worker's probes**, written into the lanes' common brief:
  - `verify plan-structure` on samples: valid. There are 70 `<automated>` commands.
  - No 17.2 or 18 form reached any plan: 69 of 70 commands open with the Windows `pnpm()` preamble, all 23 plans say "Git Bash" and "the three operator items", 19 use `netstat`, and none runs `grading:build` or `check-semantic-styles.mjs`. `PHASE_20_BASE` is derived from `git log --grep` (20-01 :148), and the literal word reaches git in 20-01, 20-03, 20-13, 20-15 and 20-23.
  - The contract pins, lms's and the matrix's counts, the route figures, the baselines and R13's computed guard list at HEAD.
  - The other workstreams' backend commits since 2026-10-02. Among them is the shared mailer `apps/backend/src/platform/mailer/`.
- **Four parallel, read-only `gsd-plan-checker` lanes** (`--ws csrm`) worked from one common brief:
  - A: 20-01 to 20-06;
  - B: 20-07 to 20-12;
  - C: 20-13 to 20-18;
  - D: 20-19 to 20-23 and the gate.

  Each lane checked staleness, the contract chain, the shared backend, route budgets (form 14), E-10's and E-13's process rules, AGENTS.md's non-negotiables and the UI-SPEC's values. Each also checked the carried items assigned to it.
- **The worker re-checked 30 of the lanes' claims** against the code, every blocker among them. 28 hold, two of them refined. One is refuted in part (C-B4's "used by iam"), and one anchor is corrected (D-W3).
- **Merge rules** (17.2's and 18's):
  - One defect seen from several lanes is one finding.
  - A carried item is a blocker until a plan owns it or the pilot re-defers it.
  - A long command in a foreground verify is a blocker.
  - A file a plan must change but does not list is a blocker when it crosses a guarded boundary (the contract delta, lms's pins, the generated types, an lms fixed input, a pinned spec). Otherwise it is a warning.

### Lanes

| Lane | Scope | Blockers | Warnings | Info |
| --- | --- | --- | --- | --- |
| A | 20-01 to 20-06: records, pure modules, schema, the due-state switch, the release baseline, treatment acts | 9 | 5 | 2 |
| B | 20-07 to 20-12: evidence, analyst post-release acts, owner reads, register, reports, "Used in" | 7 | 7 | 4 |
| C | 20-13 to 20-18: notifications, reminder run, email, owner page, My risks and treatments | 5 | 9 | 4 |
| D | 20-19 to 20-23: Home and sidebar, suggestion field, register views, post-release panel, the gate and journey | 8 | 8 | 6 |
| **All lanes** | | **29** | **29** | **16** |

### Verdict and merged findings

**Verdict: ISSUES FOUND.** Merged, there are **25 blockers, 25 warnings and 13 info**. Every one is in plan text, UI-SPEC or VALIDATION text, or a record's planned text.

**The phase's design holds against the built code where it was checked.** Each of these exists where the plans expect it, or has a named successor:
- Phase 14's file pipeline (B-I1);
- 19.1's notify service and its schema's `risk` relation (C-I1);
- the analyst risk table's `Executive approver` column (B-I3);
- the Close Risk catalogue entry (B-I2);
- the saved-view seam (D-I1);
- `treatment_resolve_date` on `csrm_risks` (lane A, carried items).

**What fails falls into four groups:**
- None of 17.2's or 18's conventions reached these plans: F-B1 to F-B5, F-B10 and F-B15.
- Seams that changed after the plans were written: F-B9, F-B11, F-B12, F-B13, F-B21 and most of the warnings. The largest is the shared mailer.
- Guarded boundaries the plans would cross unlisted: F-B5 to F-B8, F-B14 and F-B20.
- The carried items no plan owns: F-B17, F-B18 and F-B22 to F-B25.

**Ruling?** "no" marks a plain plan-text fix: facts, anchors, paths, counts, or owners squarely within a plan's intent. "yes" names the decision below.

| Id | Severity | Plans | Finding (evidence at HEAD) | Proposed fix | Ruling? | Lane ids |
| --- | --- | --- | --- | --- | --- | --- |
| F-B1 | blocker | all 23 | **Phase 18's forms 1 to 4, 6, 9 and 16 are absent.** The Windows preamble opens 69 of 70 verifies (for example 20-01 :121, 20-07 :143, 20-23 :137). "Git Bash", `netstat` and "the three operator items" appear in the hard rules. Full Strapi suites (62.8 min) run in foreground verifies in 20-07 to 20-15, and full Playwright runs (50.0 min) in 20-19 to 20-21 and 20-23. No `grading:build` runs before `tsc -p tests`, no `check-semantic-styles.mjs` runs, and "**Written ahead.** … Stage 3 re-runs the plan check" remains in all 23 plans. | The forms below, byte for byte. | no | A-B1, B-B1, C-B1, D-B1, probes |
| F-B2 | blocker | 01, 03, 13, 15, 23 (and every later read) | **The base (form 5).** 20-01 :148 derives it from `git log --grep='(20-02)'`. The literal word `PHASE_20_BASE` reaches git at 20-01 :203 and :206, 20-03 :36, :142 and :183, 20-13 :153, 20-15 :166 and 20-23 :206. Nothing anchors it after Phase 18's close. | Form 5 below: a pilot-recorded `PHASE_20_BASE` that descends from `cffaa3f2`, contains `18-VERIFICATION.md`, and tolerates only merges that bring no change. | yes (decision 1) | A-B2, D-B1 |
| F-B3 | blocker | 01 (03's precondition, 23) | **Approvals (form 11).** 20-01 Task 4 has the executor write `Approved by the pilot on {date} (G-6). Recorded by the 20-01 executor …` (:117, :271), which 17.1's ruling 44 refuses. Neither record has `## Affected Workstreams` before `## Approval` (:145 to :146), and no amendment has `### Affected Workstreams`. The check at :274 is a bare grep. | Form 11 below. The pilot writes the approval lines, and Task 4 becomes the form 11 check only. | no | A-B3, D-B2 |
| F-B4 | blocker | 04, 06 to 12 | **No Phase 20 contract delta (form 7).** No plan names `PHASE20_CONTRACT_DELTA` or lists `contract-catalogue.integration.test.ts` (searched all 23 plans: 0). Each plan moves a frozen digest: 20-04's `dueState` enum, new paths in 06 to 09 and 12, 10's parameters and the `SavedView.viewKey` enum at three sites, 11's report fields, 08's move of Close Risk out of `risk_details` (catalogue :3136 to :3144), and 12's four `.api.03` entries. Design note 8 still says "the Risk close intent, deferred beyond this milestone". The catalogue's 19 notes end at index 18, and `PHASE18_NOTE_18_IS_LAST` (:3750, :3832) breaks on a 20th. | Form 7 below. 20-04, the first plan to change the spec, creates the delta (20-03 does instead under decision 5). Each later plan extends it in its own commit. 129 and both digests are never re-pinned. | no | A-B7, B-B2 |
| F-B5 | blocker | 06 to 09, 12 | **lms's pins (form 8).** 20-06 :107 gives its routes the `content-api-token` strategy. It exists nowhere at HEAD, and `lms-transport-identity.unit.test.ts` :183 asserts its absence while :189 to :191 require every served human route to name `idambox-keycloak`. The non-SCIM served count (:192, 171) rises to 195 over 20-06 to 20-12, and no plan lists the file. 20-12 puts its routes in `csrm-administration/routes/csrm-administration.ts`, one of the 20 files lms counts (25 literals), so settings (:187, 133) would become 138. | Every route names `strategies: ["idambox-keycloak"]`. 20-12's routes go in a new `csrm-administration/routes/reference-usage.ts`, so settings stays +0. Form 8's raises: 176, 180, 185, 190 and 195, disclosed in record 1's Affected Workstreams. | yes (decision 6) | A-B8, B-B3 |
| F-B6 | blocker | 08, 12 | **The human-analyst-only count.** `authorization-matrix.integration.test.ts` :363 (`65 + insightOperations.size`) must become 69 (20-08's four analyst acts) and then 73 (20-12's four usage reads). Neither plan lists the file (grep: 0). | List the file and raise the count with its history line (:357 to :362 form) in the commit that adds the literals. | no | B-B4 |
| F-B7 | blocker | 08 | **The served-operations reasons map.** `served-operations.integration.test.ts` :156 keeps `"POST:/api/v1/risks/{riskId}/close": "… nothing closes a Risk yet"`, so it fails `UNSERVED_BUT_MOUNTED` once the close is served. Unlisted. | 20-08 Task 1 deletes :156 and lists the file. | no | B-B5 |
| F-B8 | blocker | 09, 10, 11 | **Phase 19's export vocabulary.** `apps/backend/src/csrm/exports/export-vocabulary.json` and `apps/csrm/src/features/exports/export-vocabulary.json` are identical (`cmp`), and `export-vocabulary.unit.test.ts` pins their view keys.<br>- 20-09's `my-risks` view needs an entry. Its headers (for example `Review state`) are not in 20-UI-SPEC.<br>- 20-10's claim of "no export work" is false: `views["risk-register"]` lacks `division`, `businessUnit`, progress, review and `closedOn`.<br>- 20-11's report tables take their headings from `reports` in the vocabulary (`report-tables.ts` :10 to :17). | Each plan lists both copies and the unit test. 20-10 and 20-11 take their labels from UI-SPEC §6.2 and §8. 20-09's headers need approved copy. | yes for 09's headers (decision 17) | B-B6 |
| F-B9 | blocker | 03 (05, 14 inherit) | **History vocabulary off the contract.** 20-03 :98 adds 14 kinds and the sources `post-release` and `scheduled-run` to `RISK_HISTORY_KINDS` and `RISK_HISTORY_SOURCES` (`risk-history-changes.ts` :20, :41), but says the specification does not change (:66). The read's `closed()` (`risk-history.ts` :269 to :279) checks the backend lists, so it would serve values the spec's closed enums lack (`kind` ends `unrecognised`; `sourceKind` holds 9 values). The web lists `.catch('unrecognised')` (`risk-curation-schema.ts` :66, :70), so Phase 20's audit rows would read "Change recorded". No plan widens the spec. | Decision 5 (a): Phase 18 ruling 8's form. 20-03 widens both spec enums, `api:generate`, the web lists and labels (20-UI-SPEC §3.5's history labels) and the delta keys, in one commit. | yes (decision 5) | A-B5 |
| F-B10 | blocker | 03 | **The generated types (form 10).** 20-03 :113 says "never touch `apps/backend/types/generated/*.d.ts`", yet it is the only plan that changes content types: `csrm-risk` facts, `csrm-treatment-evidence` and `csrm-reminder-delivery`. | Form 10 below. | no | A-B6 |
| F-B11 | blocker | 05 | **The overlay misses the analyst and table loader.** 20-05 :94 says Phase 18's table and export "need no change". At HEAD, `risk-table-export-workflow.ts` :14 and :105 and the analyst detail controller `csrm-assessment.ts` load risks through `loadAnalystAssessmentRiskDetails` (`csrm-risk/services/risk-workflow.ts` :147), which bypasses the seams 20-05 overlays. D-06 requires the overlay in every released read. | Put the overlay in `loadAnalystAssessmentRiskDetails`, or at its two callers, and list the files. The integration test deep-equals the table read and its export for a released assessment after a post-release write. | no | A-B9 (worker: refined) |
| F-B12 | blocker | 01 T3, 02, 15 | **A second mail path beside the shared mailer.** `apps/backend/src/platform/mailer/` (`e4222e2a`, `87a19d43`, `379a78db`; lms) is the backend's one typed mailer:<br>- `createMailer` (`service.ts` :18) and `readMailConfig` (`config.ts`: `IDAMBOX_MAIL_PROVIDER=stub\|resend`, `stub` by default in development and test, "unavailable mail never prevents boot", `MAIL_NOT_CONFIGURED`);<br>- `EmailContext.application` carries the `csrm` slug;<br>- its record (`docs/contract-gaps/lms-platform-delivery.md` :11) says "No new SDK dependency";<br>- lms's exam token service uses it.<br>20-15 adds `@strapi/provider-email-nodemailer@5.51.0` with `nodemailer` 9.0.1, configures Strapi's email plugin in the shared `config/plugins.ts`, and adds `CSRM_EMAIL_*` settings. 20-01 T3 checkpoints that package, and 20-02's `email-config.ts` always returns `nodemailer`. The mailer lacks two things: a capture mailbox (`stub` writes nothing) and an SMTP transport. | Decision 4. | yes (decision 4) | A-B4, C-B4 |
| F-B13 | blocker | 14, 15 | **The reminder run ignores the application flag.** `platform/application-config.ts` says the flags gate "routes, seeds, workers": `IDAMBOX_APP_CSRM_ENABLED`, off by default (`342c90d8`). `index.ts` :118 returns early on an administration boot. 20-14's start-up run and `registerReminderJob`, and 20-15's flush, name neither (grep: 0). An lms-only or iam-only backend would write CSRM reminders. | Gate the start-up run, the cron job and the flush on `isApplicationEnabled(APPLICATION_SLUGS.CSRM)`, placed after the `isAdministrationBoot()` return, with a unit case for the flag off. | no | C-B5 |
| F-B14 | blocker | 14, 15, 23 (VALIDATION :150) | **An lms fixed input.** `apps/csrm/playwright.config.ts` is `fixed` (`phase2-visual.manifest.json` :296, `e4b83c40…`), and `18-gate-static.sh` :51 fails on any change to it.<br>- 20-14 lists it (`CSRM_REMINDER_SCHEDULE: 'off'`).<br>- 20-15 lists it (the capture directory).<br>- 20-23 lists it (the mobile `testMatch`), and its Task 1 verify (:137) runs `--project mobile` expecting "1 passed". The journey is not in the mobile `testMatch`; it runs as two desktop-project tests at 1440 and 375, so that run finds no test. | 20-23: drop the file, run `--project desktop` and expect the journey's two tests. 20-14 and 20-15: decision 7. | yes (decision 7) | C-B3, D-B3 |
| F-B15 | blocker | all backend plans (03 to 15), every unit | **E-10's and E-13's process rules are absent.** No pre-commit Strapi run includes R13's computed static-guard list. The list is S's grep at HEAD, 79 files plus the two `iam-write-discipline` files by name (`r13-sform-today.txt`). No plan names the guards its writers and readers move:<br>- `active-risk-readers`;<br>- `released-read-ownership-scan.unit`;<br>- `risk-table-write-scan.unit`;<br>- `assessment-workflow`'s pins;<br>- `contest-points-static`;<br>- the `attachment-*` scans.<br>No unit runs the static gate's `lms-fixed-inputs` and `e2e-helpers` groups before its last commit (grep `gate-static\|lms-fixed-inputs`: 0). | Form 6b and form 17 below. Each backend task names the guards it moves. | no | C-B2, A-W4, B-B1, B-W6 |
| F-B16 | blocker | 23 | **The gate is not in Phase 18's form.** Task 3 (:206) is one inline `&&` chain with no frozen script and no allow-list (grep `gate-static\|allow-list`: 0). It lacks the base and segments, records and amendments (form 11), the UI-SPEC amendments, the glossary and direction in full, generated types, migrations, keycloak paths, development identity, dependencies across the workspace, budgets and overrides, contract pins, closed deltas, before-images, lms fixed inputs, owned tests, lms count scope, iam paths, protected paths, showcase, pinned specs, e2e helpers, boundaries, new CSS and the strapi helper. It also lacks the script's integrity check, `check-semantic-styles`, form 12's comparison, form 14 and form 4. | Decision 2 (a): `20-gate-static.sh` with the groups under "The gate, recommended" and the empty `20-playwright-allow-list.json`, committed before the base. 20-23 Task 3 runs 18-19 Task 3's wrapper with Phase 20's paths. | yes (decision 2) | D-B2 |
| F-B17 | blocker (carried) | 23 (14) | **R14, the history's populated budget,** has no owner. `performance.spec.ts` :164 to :173 still measures `No history yet` on `ASM-E2E-NAV-OWNER-001`. No bootstrap seed builds a round (`git grep` of `apps/backend/src/bootstrap`: only the catalogue copy). 20-23 adds only `/app/my-risks/{id}`. | Decision 10. | yes | D-B4 |
| F-B18 | blocker (carried) | 23 | **R11, the e2e probes of Phase 18's writes,** has no owner. 20-23 extends `expectApiRefusals` for its own stage only (grep `risk_changes\|risk_imports\|saved_views` in 20-23: 0). | Decision 9 (a): 20-23 Task 1 owns R11, with `journey-guards.ts` unfrozen. | yes (decision 9) | D-B5 |
| F-B19 | blocker | 06, 16, 17, 19, 21, 22 | **Route budgets near their limits (form 14, E-1, R14's floor).** No plan in 20-19 to 20-21 names a loading form or E-1's measurement (grep `budget\|dynamic\|first load`: only 20-22 :90).<br>- **20-21** mounts the 319-line client `ViewsMenu` and the new filters on `/app/risks` (296,509; 3,491 left). It changes `views-menu.tsx` and `saved-views-schema.ts`, which the Risks route shares (299,398; 452 above R14's floor of 299,850).<br>- **20-19** adds a new `ListTodo` icon (absent from `src` today) to `config/navigation/navigation.ts`. The `'use client'` `capability-navigation.tsx` imports that file, and `app-shell.tsx` imports it, so it reaches every route, the Risks route included.<br>- **20-16** grows the shared static `status-badge.tsx` map (C-W4).<br>- **20-06, 20-16, 20-17 and 20-22** put refusal family Y into `lib/api/refusal-copy.ts`, which loads in client modules. Phase 18 moved family X out for exactly this reason (`risk-table-refusal-copy.ts` :4 to :6). | Form 15 below:<br>- `ViewsMenu` and the register's filter sheet load through `next/dynamic`, and the Risks route's `views-menu.tsx` graph stays byte-neutral;<br>- the sidebar reuses an icon already bundled, or a measured delta of 0;<br>- the new status families go in a module only the owner pages import;<br>- family Y goes in its own `lib/api/treatment-refusal-copy.ts`.<br>E-1's three-route measurement runs before each GREEN, and a Risks route above 299,850 is a D-24 stop. | no: the fix keeps the routes flat, and growth is a D-24 stop | D-B6, C-W4, B-W5, worker |
| F-B20 | blocker | 19 (20) | **A pinned spec.** 20-19 renames `Your own requests` to `Your own work` (20-UI-SPEC :415; 20-19 :90). `analyst-insights.spec.ts` :191 pins `'Your own requests'`, and it is one of Phase 18's three pinned specs (`18-gate-static.sh` :62 to :63). 20-19 does not list it. | Decision 15. | yes | D-B7 |
| F-B21 | blocker | 21 | **A stale path.** `apps/csrm/app/(app)/app/risks/page.tsx` (:14, key_link :54, Task 1 `<files>` :127) does not exist. The register page is `app/(app)/app/risks/(register)/page.tsx`. | Replace it in all four places. | no | D-B8 |
| F-B22 | blocker (carried) | 09 | **`treatmentResolveDate` on the released participant risk** (18 recheck D-9; 18-CONTEXT :606) is not named in 20-09 (grep: 0). 20-09 serves the governed date only on the owner read, as `tracking.resolveDate` for part-holders. `ParticipantRiskListItem` has no such field. The released page shows the current decision's date (`released-assessment.tsx` :149 to :152), which reads `Not recorded` for releases from before 17.1. | Decision 12. | yes | B-B7, A (carried) |
| F-B23 | blocker (carried) | 05 | **18-01's decision 4** (E-13): no plan adds the override reasons to the released export's `Risks` sheet or to the A4 report (searched `overrideReason\|override reason` in all 23 plans: no export or report hit).<br>- At HEAD, `tables.released-assessment.risks` in the vocabulary has no override column; the only ones are `views.assessment-risks` :254 and :256, hidden by default.<br>- `assessment-report.tsx` has none.<br>- The approved labels exist (18-UI-SPEC :848 to :849), and 18-UI-SPEC :370 commits them to "the released record, its export and its report". | Decision 11. | yes | lane A (carried) |
| F-B24 | blocker (carried) | 18 → 21 | **N2** (`Contest points: Open` in the analyst list's filter bar; 18 recheck D-5). The pilot named 20-18, but 20-18 is the owner's list and never touches the analyst list. 20-21 is the plan that lists `assessment-list.tsx` (the chip-only `contestPoints`, `assigned` and `peer`, :507 to :519; `assessment-list-chips.ts` :48 to :50) and adds type filters to that bar. | Decision 13. | yes | C (carried), D-I3 |
| F-B25 | blocker (carried) | 10 (19) | **Phase 11's re-deferrals** (18 ruling 13): 20-10 does not retire the `notProvided` exception or the two D-36 `Mitigation controls` exceptions in `apps/csrm/src/features/reports/figure-link-audit.test.ts` :64 to :75 (grep `figure-link-audit` in all plans: 0). `RISK_REGISTER_MITIGATION_STATUSES` (`risk-register-query.ts` :13) has no "status not provided" value. | Decision 14. | yes | B-W7 |
| F-W1 | warning | 05 | **The lock form is stale against BB-03.** `withRequestLock` opens its own transaction after an in-process queue (`request-lock.ts` :49 to :73). `withMutableAssessmentMutation` reads the request id before any lock and re-checks it under the assessment lock (`assessment-workflow.ts` :845 to :890). 20-05 :92 opens a transaction first and calls `withRequestLock` inside it, with no re-check. | Follow BB-03's order (request → assessment → risk on the same `trx`, with a 409 on a moved request), and name it in the record. | no | A-W1 |
| F-W2 | warning | 04 | **Unlisted importers of `TREATMENT_DUE_STATES`:** `contract-catalogue.integration.test.ts` :24, `risk-register-seed.integration.test.ts` :17 and `risk-register.unit.test.ts` :21. `analyst-insights.unit`'s pins at :250, :267 and :278 move. | List them and name the pins. | no | A-W2 |
| F-W3 | warning | 06, 09 | **Matrix actors.** `MatrixActor` is `owner\|other\|riskOwner\|analyst\|serviceAgent\|noIdentity\|noToken` (`fixtures/authorization-matrix.ts` :32). The plans name personas. | Map them: Jane = `owner`, Maya = `other`, Bob = `analyst`, and the risk owner = `riskOwner`. A new actor needs a ruling. | no | A-W3, B-I4 |
| F-W4 | warning | 03, 05 to 07, 13 to 15 | **Shared files lms has changed since 2026-10-02** are not re-read: the harness (`941e617d` and others), `csrm-authorization.ts`, `served-operations.json` and `index.ts` (`85b71664`, `83c4f7e7`, `379a78db`). 20-07's evidence rescans need `index.ts`'s start and stop beside `startAttachmentRescans` (`request-attachments.ts` :1202; `index.ts` :27, :159, :170). | Each plan re-reads its shared files at the base. 20-07 lists `index.ts` and adds the three `attachment-*` units to its run. | no | A-W4, B-W1 |
| F-W5 | warning | 03 | **A stale schema anchor.** The last `csrm-risk` attribute is now `acceptanceState` (:201), and Phase 18's override reasons sit at :86 and :102. The type's readers outside the API are csrm seeds only. | "Append after `acceptanceState`"; record the readers in Affected Workstreams. | no | A-W5 |
| F-W6 | warning | 01 | **The amendment set.** Phase 20 narrows records it does not amend: `phase-17.1-acceptance-rounds-and-decisions.md` (the decision review renews an Accept; 17.1 D-44 named at 20-01 :101), `phase-18-risk-scales-and-rating-override.md` (the residual review re-rates, with an override reason) and possibly `phase-17.2-contest-points.md` (17.2 D-15 named). | Decision 16. | yes | A-I2 |
| F-W7 | warning | 08 | **The residual review must go through Phase 18's one rating rule:** `resolveRatingWrite` and `overlayStageWrite` (`risk-scale.ts` :303, :312), with `RATING_SCALE_VALUES_REQUIRED`. 20-08 :116 and :346 name `deriveRating`, and the key link's pattern `nextDecisionReviewDate` is 20-02's, not `risk-scale.ts`'s. | Use `resolveRatingWrite({ stage: "residual", … })`; add the 400; repoint the key link. | no | B-W2 |
| F-W8 | warning | 12 | **Usage counts must stay off the Requestor's selectors and the agent's pickers.** All of them go through `selectorOrListHandler` (controller :101, :107, :226). | Serve `usage` only on the administration branch, with a test for a selector row and a picker row, and a threat row. | no | B-W3 |
| F-W9 | warning | 10 | **Saved views at HEAD.** The web `SAVED_VIEW_KEYS` (`saved-views-schema.ts` :11, :23, :42) is unlisted, and `offeredKeysFor` is typed `RiskTableViewKey`. F-I5: `saved-views.ts` is 18-10's (`56d02e63`), not 18-04's (20-10 :83, :132). | List the file; correct the attribution; branch the key. | no | B-W4 |
| F-W10 | warning | 08, 09 | **Scope.** Each plan has 4 tasks and 15 files, at the threshold. | Keep as is (no re-slice), with each plan naming the guards it moves (F-B15). | no | B-W6 |
| F-W11 | warning | 14 | **The fixture gate is stale.** At HEAD, every CSRM fixture uses `csrmUatFixturesEnabled()` (`seed-plan.ts`, `92bc40fa`), not `IDAMBOX_SEED_CSRM === "true" && developmentIdentityEnabled()`. | Use `csrmUatFixturesEnabled()`; change the acceptance grep to match. | no | C-W1 |
| F-W12 | warning | 14 | **The scheduler choice is unrecorded.** HEAD has no cron task. `strapi.cron.add` works. The platform runner (`platform/jobs/`, `b8902694`) is a leased queue, not a scheduler. | Record the choice and the reason (idempotent through `reminder_key`), and name `platform/jobs` as the multi-instance path (R-08-36). | no | C-W2 |
| F-W13 | warning | 15 | **A new e2e helper.** `helpers/mail-capture.ts` trips the `e2e-helpers` group. | Decision 8. | yes | C-W3 |
| F-W14 | warning | 16 | **Relabelling the `treatment` family** changes analyst surfaces, but only `risk-details.test.tsx` is listed. The vocabulary edit has no Strapi run. | List the label tests (`git grep -l "Not Started"`); add `export-vocabulary.unit` and `risk-table-export.unit` to the pre-commit run. | no | C-W5 |
| F-W15 | warning | 16, 17, 18 | **The copy guard.** The new `features/treatment/*`, `features/my-risks/*` and `/app/my-risks` modules are absent from `guardedFiles` (`interface-copy-guard.test.ts` :171), and `approved-copy/` has no `20-UI-SPEC.md`. No plan names the guard. | 20-16 adds `approved-copy/20-UI-SPEC.md` and its modules; 20-17 and 20-18 add theirs. | no | C-W6 |
| F-W16 | warning | 16, 18 | **The boundary guard is not named** for the new `loading.tsx` and `error.tsx` files (`route-boundary-client-imports.test.ts`; the exceptions only shrink). | Use server skeletons (`data-table-skeleton.tsx`) with no `PageHeader`, and run the guard. | no | C-W7 |
| F-W17 | warning | 18, 23 | **`KEY_ROUTES` and form 14.** `/app/my-risks` is never added; the `KeyRoute` union (:57 to :71) is not named. `/app/assessments/{documentId}` (16,385 left) gains the `Track this risk` read. | Add both new routes at 300,000; load `ExportDialog` with `openOnMount`; measure the participant route before 20-18's GREEN. | no | C-W8, D-W6 |
| F-W18 | warning | 17 (22) | **A stale anchor.** The path-scoped body limit is `ATTACHMENT_ACTION_PATHS` in `apps/csrm/src/lib/security/action-body-limit.ts` :39, not `proxy.ts`. | Edit that file with RegExp entries and their unit test; note R-08-04 for demo. | no | C-W9 |
| F-W19 | warning | 23 | **Stale helper signatures.** `expectApiRefusals(api, records, stage, label, options)` (:334 to :340) needs `label`, and `GuardedStage` (:31) lacks `'tracking'`. Two personas sign in through `persona-sign-in.ts`. `strapi-api.ts` already holds Morgan and Sam. | Fix the calls; cite `persona-sign-in.ts`; drop `strapi-api.ts`, which stays frozen. | no | D-W1 |
| F-W20 | warning | 23 | **Maya's negatives miss operations:**<br>- evidence removal;<br>- reopening;<br>- the analyst's close, reopen, residual review and control delivery;<br>- `GET /v1/risks/{id}/history`;<br>- `/app/risks/{id}` in the UI;<br>- the scope of `my_risks`, its summary and its export;<br>- the usage reads;<br>- `request_field_suggestions`. | List each probe in Task 1 (SC6). | no | D-W2 |
| F-W21 | warning | 23 | **The slice anchor.** The journey's last call is `readHistory(ctx)` (spec :1256), after `releaseAndClose` (:1255). | Append after `readHistory`, and restate `JOURNEY_SLICE_BUDGETS_MS` and the timeout's sum. | no | D-W3 (worker: anchor corrected) |
| F-W22 | warning | 22 | **No measurement step** for `/app/risks/{documentId}` (270,621 of 295,000). The panel mounts the owner page's client islands. | Measure before GREEN; above 295,000 is a D-24 stop. | no | D-W4 |
| F-W23 | warning | 21 | **Unlisted files.** `assessment-list-chips.ts` and `column-choice-storage.ts` (`COLUMN_CHOICE_LISTS`) are not listed, and `assessment-list.tsx` also serves the Requestor's `/app/assessments`. | List both; assert that the Requestor's list gains no type filter. | no | D-W5 |
| F-W24 | warning | 19 | **The navigation item's shape is stale.** Labels come from `pageHeadings`, and count keys are camelCase with a `navigationCountMeaning` case (`navigation.ts` :77, :142). | Use that shape. | no | D-W7 |
| F-W25 | warning | VALIDATION | **`20-VALIDATION.md` is stale.** Its runtimes are about 15 min and 20 to 22 min (today 62.8 and 50.0), it has no baselines, and :150 plans `playwright.config.ts` edits. | Rewrite it after the revision against the corrected commands and form 9; set `nyquist_compliant: false` until then. | no (:150 follows decision 7) | D-W8 |
| F-I1 | info | 01 | **The direction carries no X-ids**: its extensions are labels `(CSRM extension, …)`, as `18-gate-static.sh` :23 checks. X-62 to X-67 are UI-SPEC-local and collide with nothing. Refusal family Y is unused. Every anchor 20-01 names exists. | The gate's `direction` group checks the six labels. | no | A-I1, worker |
| F-I2 | info | 01 | All eight amended records exist; their last sections are as lane A lists. | — | no | A-I2 |
| F-I3 | info | 07 | Phase 14's pipeline is as built. `send-stored-file.ts` and `storage-port.ts` are shims over `platform/files/`. The upload limits and `keycloak-provisioning.unit`'s count hold. | Evidence uses the csrm shims, never `platform/files` directly. | no | B-I1 |
| F-I4 | info | 08 | Close Risk is catalogued in both copies (identical) and absent from the spec: +1 spec, +1 served. | — | no | B-I2 |
| F-I5 | info | 10 | The analyst's `Executive approver` column exists (`risk-table-columns.ts` :329; WD-02). No plan assumes otherwise. | — | no | B-I3 |
| F-I6 | info | 13 | 19.1's service files, 18 kinds, `notify(): Promise<number>` and the `risk` relation are confirmed. `NotificationKind` and `Notification` sit in `PHASE19_1_CONTRACT_DELTA` (:2990 to :2994), so 20-13 moves no digest. | Say so in 20-13. | no | C-I1, C-I2 |
| F-I7 | info | 14, 17 | `risk-history-sheet.tsx` loads on demand. `register()` adds no document middleware. | — | no | C-I3, C-I4 |
| F-I8 | info | 10, 21 | `risk-register` is not yet a view key (`risk-table-view.ts` :22; spec :32867). 20-10 owns that change, and 20-21's "no Strapi source" holds after it. | — | no | D-I1 |
| F-I9 | info | 20 | The suggestion field's routes (`/app/requests/new`, `/edit`) are not in `KEY_ROUTES`. | Measure ad hoc before GREEN and record it. | no | D-I2 |
| F-I10 | info | all | **Amendment 21's U-05 and W3's decision 6:** no plan touches the grid's header (`data-grid.tsx`, `column-chooser.tsx`, written) or the skip links (`capability-navigation.tsx` :284 to :285). 20-21 only reads `column-chooser.tsx`. | Both go to the quick task before the milestone's final gate (E-13). | no | C, D-I4 |
| F-I11 | info | — | STATE :440 says "Phase 20, 0 of 24". There are 23 plans (ROADMAP and the directory); gsd-tools counts `20-PLAN-CHECK.md`, as it did for Phase 18. | Correct it at the revision's STATE update. | no | D-I5 |
| F-I12 | info | — | Of `18-REVIEW-DISPOSITION.md`'s items, only R11 and R13 are Phase 20's. The "left" rows and the verifier, SECURITY, UI-review and operator items are not. | — | no | D-I6 |
| F-I13 | info | 15 | The shared mailer's users: only lms's exam token service (`lms/exam/token-service.ts`). iam's and lms's password-setup mail goes through Keycloak's `execute-actions-email`, not the mailer. | Corrects C-B4's "used by lms and iam". | no | worker |

### Worker re-checks of the lanes' key claims

| Claim | Result | Evidence |
| --- | --- | --- |
| A-B3: the executor writes the approval lines; no Affected Workstreams | holds | 20-01 :117, :271; `grep -c 'Affected Workstreams' 20-01-PLAN.md` = 0 |
| A-B5: Phase 20's kinds and sources would be served outside the spec | holds | `risk-history.ts` :267 to :279 (`closed()` against the backend lists); spec enums read by `node -e`; web `.catch('unrecognised')` :66, :70; 20-03 :66 "Changes the specification? No" |
| A-B6: 20-03 never touches the generated types | holds | 20-03 :113 |
| A-B8: `content-api-token` | holds | `git grep content-api-token -- apps/backend/src`: none; `lms-transport-identity.unit.test.ts` :183 asserts its absence |
| A-B9: the table export bypasses the overlay | holds, refined | `risk-table-export-workflow.ts` :14, :105; `loadAnalystAssessmentRiskDetails` (`risk-workflow.ts` :147) is also the analyst detail controller's loader |
| A-B4 / C-B4: the shared mailer | holds | `platform/mailer/config.ts` (stub default, nonfatal boot); `lms-platform-delivery.md` :11 "No new SDK dependency."; no nodemailer in `apps/backend/package.json` |
| C-B4: "used by lms and iam" | **refuted in part** | `git grep platform/mailer -- apps/backend/src`: only `lms/exam/token-service.ts`; iam's password setup uses Keycloak's `executeActionsEmail` (F-I13) |
| B-B2: no plan lists the contract test; note 8 says close is deferred | holds | `grep -c 'PHASE20_CONTRACT_DELTA\|contract-catalogue'` over the 23 plans = 0; `designNotes[8]` "the Risk close intent, deferred beyond this milestone" |
| B-B3: 20-12's routes land in one of lms's 20 counted files | holds | lms `02-07-PLAN.md` `<files>` holds `csrm-administration/routes/csrm-administration.ts`; 25 literals |
| B-B4: the human-only count file is unlisted | holds | `grep -c authorization-matrix.integration` 20-08 and 20-12 = 0; :363 `65 +` |
| B-B5: the close's unserved reason | holds | `served-operations.integration.test.ts` :156 |
| B-B6: two identical vocabulary copies | holds | `cmp` identical; `views` keys start `risk-register`, with no `my-risks` |
| B-B7: 20-09 never names `treatmentResolveDate` | holds | grep = 0; `ParticipantRiskListItem` has no such property; `released-assessment.tsx` :149 to :152 |
| C-B3 / D-B3: the lms fixed input and the mobile run | holds | manifest `apps/csrm/playwright.config.ts` `fixed`; 20-14 :20, 20-15 :19, 20-23 :13 list it; 20-23 :137 `--project mobile` plus `grep -Eq "1 passed"` |
| C-B5: the application flag | holds | `application-config.ts` header; `index.ts` :118; grep in 20-14 and 20-15 = 0 |
| C-W1: the fixture gate | holds | `seed-plan.ts` uses `csrmUatFixturesEnabled` |
| C-W9: the body limit's paths | holds | `action-body-limit.ts` :39 `ATTACHMENT_ACTION_PATHS`; 20-17 names `proxy.ts` 7 times |
| C-I2: 20-13 moves no digest | holds | `PHASE19_1_CONTRACT_DELTA.schemas` holds `NotificationKind` and `Notification` (:2990 to :2994) |
| D-B2: no frozen gate script | holds | `grep -c 'gate-static\|allow-list' 20-23-PLAN.md` = 0 |
| D-B4: no seed with rounds; first-use history entry | holds | `performance.spec.ts` :164 to :173 (`No history yet`); bootstrap grep: catalogue only |
| D-B5: R11 unowned | holds | `grep -c 'risk_changes\|risk_imports\|saved_views' 20-23-PLAN.md` = 0 |
| D-B6: the sidebar icon reaches every route | holds | `ListTodo` absent from `apps/csrm/src`; `capability-navigation.tsx` :1 `'use client'` imports `config/navigation/navigation.ts`; `app-shell.tsx` :11 |
| D-B7: the pinned analyst Home spec | holds | `analyst-insights.spec.ts` :191 `'Your own requests'`; 20-19 :90 renames it |
| D-B8: the register page path | holds | `test -e 'apps/csrm/app/(app)/app/risks/page.tsx'` fails; `(register)/` exists; 4 mentions in 20-21 |
| D-W1: the guard's signature | holds | `journey-guards.ts` :31 (no `'tracking'`), :334 to :340 (`label`) |
| D-W3: the slice anchor | holds, anchor corrected | `risk-owner-journey.spec.ts` :1255 to :1256 (`releaseAndClose`, then `readHistory`) |
| F-B19 (worker): family Y in `refusal-copy.ts` | holds | 20-06, 16, 17 and 22 list `refusal-copy.ts`; 20-16 :114 "family Y"; `risk-table-refusal-copy.ts` :4 to :6 (why family X moved out) |
| A-I1: the direction has no X-ids | holds | `grep -c 'X-[0-9]' docs/design/csrm-design-direction.md` = 0; `18-gate-static.sh` :23 checks labels |
| Probes: R13's list at HEAD | holds | S's grep gives 79, plus the two `iam-write-discipline` by name; it differs from S's 78 only by `risk-table-export.unit` |
| Probes: route figures and baselines | holds | `baseline-desktop.json` (2026-11-22T18:39Z) as listed; the final gate log `EXIT=0`, Strapi 62.8 min, Playwright 50.0 min |

### Carried items: owners (recommended)

| # | Item | Source | Owned today | Recommended owner | Decision |
| --- | --- | --- | --- | --- | --- |
| 1 | R11: e2e refusal probes of Phase 18's writes as Maya and Riley, `journey-guards.ts` unfrozen | 18-REVIEW-DISPOSITION :187 to :197; E-11, E-13 | no | 20-23 Task 1 | 9 |
| 2 | R13: the computed static-guard list, widened to every `"src/` join form; E-10's rule | disposition :199 to :205; E-10, E-13 | no | every plan that edits `apps/backend/src` (form 6b); the gate | — (F-B15) |
| 3 | E-13: the static gate's `lms-fixed-inputs` and `e2e-helpers` checks before each unit's last commit; long runs detached | E-13 | no | every plan (form 17; forms 2 and 6) | — (F-B15) |
| 4 | 18-01's decision 4: override reasons in the released export's `Risks` sheet and the A4 report | 18-PLAN-CHECK :970 to :975; E-13 | no | 20-05 | 11 |
| 5 | R14 (17.2 TE-10): the history's populated budget | 18 recheck D-4; 18-CONTEXT item 14 | no | 20-14 (seed) and 20-23 (entry) | 10 |
| 5b | R14 (E-11): the Risks route's floor, 299,850 (452 left) | E-11, E-13 | binds all | every plan that touches a module the Risks route loads (forms 14 and 15) | — (F-B19) |
| 6 | N2: `Contest points: Open` in the analyst list's filter bar | 18 recheck D-5; ruling 5 (named 20-18) | no | 20-21 | 13 |
| 7 | `treatmentResolveDate` on the released participant risk | 18 recheck D-9; ruling 9 (named 20-09) | no | 20-09 (closed by design) | 12 |
| 8 | F-I5: 20-10's attribution of `saved-views.ts` | 18-PLAN-CHECK :218, :457 | — | 20-10 (plain fix, F-W9) | — |
| 9 | Phase 11's `Not provided` and D-36 exceptions | 18 ruling 13; `11-18-SUMMARY.md` :213, :340 | no | 20-10 (the filter) and 20-19 (retire the exception); D-36 recorded as permanent | 14 |
| 10 | Amendment 21's U-05 (`Column options for {header}`) | E-13 | no plan touches the grid header | the quick task before the milestone's final gate | — (F-I10) |
| 11 | W3's decision 6 (WR-18's skip link where its target is absent) | E-13 | no plan touches `capability-navigation.tsx` | the quick task before the milestone's final gate | — (F-I10) |
| 12 | The executive approver column | E-10; WD-02 | done in Phase 18 (`risk-table-columns.ts` :329) | none | — (F-I5) |
| 13 | Other disposition items marked Phase 20 or "left" | 18-REVIEW-DISPOSITION | only R11 and R13 | — | — (F-I12) |

### Canonical forms (20), proposed

These adapt "Canonical forms (18)" (18-PLAN-CHECK :511 to :657).
- **Byte for byte:** forms 1, 3, 4 and 16. Form 2 changes only the phase's name, paths and figures.
- **Written for Phase 20:** forms 5 to 9, 10 to 12, 14 and 15. 6b and 17 are new.
- **Checked:** every command below passed `/bin/bash -n` (bash 3.2.57). The copies are in the worker's `forms/`.
- **Open decisions:** where a decision is open, the form carries the recommended option.

1. **The verify preamble:** 18's form 1, byte for byte, opens every `<automated>`.
2. **The hard rules:** 18's form 2's five bullets, under `## Hard rules (every Phase 20 plan)`, in place of every "Git Bash", `netstat` and "the three operator items". Two changes:
   - Long runs: Strapi about 63 minutes, Playwright about 50 in full.
   - The fifth bullet names no new dependency (decision 4 (A)), or exactly `@strapi/provider-email-nodemailer` 5.51.0 (decision 4 (B)).
3. **The listener probe:** 18's form 3.
4. **The clean-tree filter:** 18's form 4, byte for byte.
5. **The base read** (decision 1). Wave 1 (20-01, 20-02) reads `20-PLAN-CHECK.md`:
   `BASE=$(grep -oE '^PHASE_20_BASE=[0-9a-f]+' .planning/workstreams/csrm/phases/20-oversight-registers-and-post-release-tracking/20-PLAN-CHECK.md | cut -d= -f2 | head -n 1) && test -n "$BASE" && git cat-file -e "$BASE^{commit}" && git merge-base --is-ancestor cffaa3f23d34c22a5273236c9a41aeb5fcc7e437 "$BASE" && git cat-file -e "$BASE:.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-VERIFICATION.md" && git merge-base --is-ancestor "$BASE" HEAD && MR="$(git rev-list --merges "$BASE"..HEAD)" && ( for M in $MR; do ok=; PS="$(git rev-list --parents -n 1 "$M")" || exit 1; for P in ${PS#* }; do if git merge-base --is-ancestor "$BASE" "$P" && git diff --quiet "$P" "$M" --; then ok=1; fi; done; test -n "$ok" || { echo "SEGMENT_MERGE $M"; exit 1; }; done )`
   - 20-03 to 20-23, the gate script and its wrapper read the same line from `20-01-SUMMARY.md`.
   - No command passes the word `PHASE_20_BASE` to git or derives the base from `git log` (20-01 :148 goes).
   - Gate groups compare trees from `"$BASE"` and never walk commits.
   - It fails closed today: there is no line yet.
   - A merge that brings content fails `segments`, and then E-5's two-segment form (form 13) needs a ruling.
6. **The long-command pattern:** 18's form 6.
   - No full suite, Strapi file, Playwright run or `served-operations:write` runs in the foreground.
   - Each `<fails_when>` opens with the recorded `EXIT=0`.
   - The task commits first.
   - Only 20-23's gate runs the full Strapi suite.
   - The targeted Strapi lists are computed per plan in the revision, `grading:build` first.
   - **6b. The static-guard list** (R13, E-10). Every task that edits `apps/backend/src` adds to its pre-commit targeted run, after `grading:build` and `tsc -p tests/tsconfig.json`:
     `GUARDS="$(cd apps/backend/tests && grep -l 'readdirSync\|readFileSync' *.test.ts | xargs grep -l -E "[\"']src[\"']|[\"'\`]src/|\.\./src" | sed 's/\.test\.ts$//' | LC_ALL=C sort) iam-write-discipline.unit iam-write-discipline.integration" && test -n "$GUARDS" && (cd apps/backend && node --test --test-concurrency=1 --test-timeout=600000 $(for g in $GUARDS; do printf '.tmp/tests-dist/tests/%s.test.js ' "$g"; done))`
     - The list is computed when the task runs, never named by hand (81 files at HEAD).
     - The summary names the guards the task's writers and readers move.
7. **The contract delta** (`PHASE20_CONTRACT_DELTA`), in `contract-catalogue.integration.test.ts`, beside `PHASE18_CONTRACT_DELTA` (:3716) and in its form:
   - **The delta:** `paths`, `schemas`, `parameters`, `responses`, `functionIds`, `functionApiIds`, `roleGrants` (`role.requestor` and `role.security_analyst` as each plan grants), `designNoteIndex: 19` and `designNotePrefix: "Phase 20 "`.
   - **Who writes it:** 20-04 creates it, with `phase20DeltaMissing`, both strips and the before-image fixture `phase20-contract-before.json`. 20-03 creates it instead under decision 5 (a). 20-06 to 20-12 extend it in the commit that changes the contract, and each lists the test.
   - **The strips:** `withoutPhase20Specification` and `withoutPhase20Catalogue` run innermost, inside `withoutPhase18…` at :4487 and :4544.
   - **The pins:** `PHASE20_NOTE_19_IS_LAST` is added. `PHASE18_NOTE_18_IS_LAST` (:3750, :3832) and every earlier pin Phase 18 rewired read through the 20 strip, with their values unchanged.
   - **Bearer:** `phase20Operations` stays out of `servedHuman` (:4506).
   - **Edits that reverse:** 20-08's move of Close Risk and note 8's corrected sentence are catalogue edits the strip reverses. So are 20-10's `SavedView.viewKey` enum value at its three sites and 20-12's four `.api.03` entries.
   - **The before-image:** it holds every key that exists at the base and that Phase 20 modifies, and that no earlier delta restores (for example 20-04's register and report schemas). It is copied from `git show "$BASE":…` by script.
   - **Never re-pinned:** `USER_BEARER_OPERATION_COUNT` 129 (:4523) and both digests (:4534, :4545). The earlier deltas and their fixtures are never edited.
8. **lms's counts and the matrix.** Routes name `strategies: ["idambox-keycloak"]`. Settings is +0 in every plan (20-12's routes go in a new file).
   - Served: 20-06 171 → 176, 20-07 → 180, 20-08 → 185, 20-09 → 190, 20-12 → 195. 20-10, 20-11 and 20-13 to 20-23 are +0.
   - The exact-raise check is 18's form 8 with form 5's Phase 20 base read and `NS`=0. `NV` is the raise since the base: 5, 9, 14, 19 and 24.
   - X6's commit-first order applies.
   - The human-only count goes 65 → 69 at 20-08 and → 73 at 20-12, with history lines.
   - Record 1's `## Affected Workstreams` discloses all of this. The gate checks 133 and 195.
9. **The header:**
   "**Written ahead; checked against HEAD.** Written on 2026-10-01, ahead of Phases 10 to 19.1, and re-checked (20-PLAN-CHECK iteration 2, 2026-11-23) against `cffaa3f2`: Phases 13 to 18, 19 and 19.1 as built, Phase 18 gated at `03e7edcf`, and the operator's merges of `origin/csrm` through `8d4b00c4`. Baselines at `PHASE_20_BASE`: the pilot's figures under "The base" at the end of `20-PLAN-CHECK.md`. For reference, Phase 18's final gate (`03e7edcf`, 2026-11-23) read web 9,526 passed; Strapi 6,915 passed, 0 failed, 59 skipped (62.8 min); Playwright 359 passed, 0 failed, 0 flaky, 40 skipped (50.0 min); and the route bytes in form 14. This plan relies on, at that code:"
   It is followed by each plan's corrected reliance list. Baselines are recorded, never compared.
10. **The generated types:** only 20-03 changes content types. It regenerates, checks that the diff names only `contentTypes.d.ts` with exactly the approved change, commits it, lists it, and proves it committed. Every other plan restores a regeneration.
11. **Approvals:** 18's form 11, applied to Phase 20's material:
    - the two records, each with `## Affected Workstreams` before `## Approval`, naming csrm, lms, iam and demo, the shared files, form 8's raises and form 7's delta;
    - each amendment as `## Phase 20 amendment (DATE): …` with `### Affected Workstreams`.

    The pilot writes every approval line. The section-scoped awk check runs in 20-01 Task 4, in 20-03's precondition and in the gate. The amendment list is 20-01's eight, plus decision 16's.
12. **The allow-list:** `20-playwright-allow-list.json`, empty, in 17.2's shape, committed before the base. Full background runs with the comparison come at the end of 20-16, 20-18, 20-19, 20-21 and 20-22 (decision 3) and in the gate. The gate requires the list empty.
13. **Form 13** (two segments): unused unless a content-bringing merge lands. E-5's text is the model.
14. **Route measurement:** 18's form 14, with Phase 20's list. `T0` is taken before each full run.
    - The list: `/app/risks/{documentId}` 295,000; `/app/requests/{documentId}` 300,000; `/app` as both actors 300,000; the editor 455,000; the Risks route 300,000 with R14's floor 299,850 (`FLOOR_STOP`); import, participant and history 300,000; `/app/risks`, `/app/reports/risk-exposure`, `/app/admin/controls` and `/app/notifications` 300,000.
    - From 20-18 on it also holds `/app/my-risks` and `/app/my-risks/{documentId}` at 300,000.
    - Before every GREEN that touches a module they share, the requests route, `/app/risks` and the Risks route are measured (E-1, E-6).
    - `HEADROOM_FAIL` or `FLOOR_STOP` stops the plan for D-24 triage. No budget or override changes.
15. **Web hard-rule bullets:** 18's form 15, plus these:
    - the shared first-load modules `components/shell/*` and `config/navigation/navigation.ts`, `components/csrm/status-badge.tsx`, `lib/api/refusal-copy.ts` (family Y goes in `lib/api/treatment-refusal-copy.ts`), `features/risk-table/views-menu.tsx`, `features/saved-views/saved-views-schema.ts` and `components/csrm/data-table.tsx`;
    - no new icon in the shell's first load unless measured at 0 on the Risks route;
    - the copy guard's `guardedFiles` and `approved-copy/20-UI-SPEC.md`;
    - phone checks in the desktop project at 375 × 812.
16. **Web checks after typecheck** and `api:check`: 18's form 16.
17. **The per-unit static checks** (E-13). Before each plan's last commit, the plan runs two groups of the frozen `20-gate-static.sh`, `lms-fixed-inputs` and `e2e-helpers`, extracted read-only by group name. The `e2e-helpers` group holds exactly the helpers the rulings allow (decisions 8 and 9).

### The gate, recommended (decision 2)

`20-gate-static.sh` follows `18-gate-static.sh`. It is committed with the empty allow-list before the base, and it is frozen. Its groups:
- `node`, `base` and `segments` (form 5);
- `records` and `amendments` (form 11), and `ui-spec-amendments`;
- `glossary` (the six entries) and `direction` (the six labels);
- `freeze` (exactly 20-03's three schema files), `generated-types` (only `contentTypes.d.ts`), `catalogue` (`cmp`) and `migrations` (none);
- `keycloak-paths`, `keycloak-flags` and `development-identity` (`config/middlewares.ts` unchanged; `config/plugins.ts` unchanged with decision 4 (A));
- `dependencies` (none with decision 4 (A); exactly the one pinned provider and its lockfile keys with (B));
- `route-budgets` (`PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` as at the base; `KEY_ROUTES` gains only the two `/app/my-risks` entries and decision 10's history entry);
- `contract-pins` (129 and both digests);
- `closed-deltas` (19.1 to 18 as at the base; 20's at note 19) and `before-images`;
- `lms-fixed-inputs`, `owned-tests` (exactly `lms-transport-identity.unit.test.ts`) and `lms-count-scope` (+0 and +24: 133 and 195);
- `iam-paths`, `protected-paths` (18's list, plus `apps/backend/src/platform/mailer` with decision 4 (A)), `showcase` and `pinned-specs` (`request-pick-up` and `design-system-conformance`; `analyst-insights` by decision 15);
- `e2e-helpers` (exactly `journey-guards.ts` and `mail-capture.ts` with decisions 8 and 9; `strapi-api.ts` and `navigation.ts` unchanged);
- `boundaries`, `allow-list` (empty), `new-css` and `strapi-helper`.

The wrapper (20-23 Task 3) is 18-19 Task 3's with Phase 20's paths, run in the background with `EXIT=0`, in this order:
1. forms 1, 3 and 5;
2. the integrity of the script and the list against the base;
3. `bash -c` of the script;
4. `api:check`, typecheck, `check-semantic-styles`, lint and web;
5. the full Strapi suite;
6. form 12's full run;
7. form 14;
8. form 4.

The revision dry-runs it in a `git clone --shared` under the scratchpad: a simulated end state, and each defect failing only its own group.

### Baselines the pilot must fill

- **`PHASE_20_BASE=<full sha>`.** It goes under "### The base" at the end of `20-PLAN-CHECK.md`, as the only line starting with that name. It is the HEAD after the revision's last commit, which commits `20-gate-static.sh` and `20-playwright-allow-list.json`. It descends from `cffaa3f2`, holds `18-VERIFICATION.md`, and comes before any 20 commit.
- **The figures at the base.** Decision 1 (a) adopts `03e7edcf`'s gate as the base's figures if `git diff --quiet 03e7edcf "$BASE" -- apps docs/references packages scripts pnpm-lock.yaml package.json pnpm-workspace.yaml` holds; today only `.planning/` differs. The figures:
  - web 9,526;
  - Strapi 6,915 passed, 0 failed, 59 skipped (62.8 min);
  - Playwright 359 passed, 0 failed, 0 flaky, 40 skipped (50.0 min);
  - the 15 route figures in form 14 (the participant route 283,615, the Risks route 299,398);
  - lms 133 and 171; bearer 129; both digests; the human-only count 65; a clean tree.

  Otherwise, a full gate at the base.
- **The approval lines** (form 11), written by the pilot at 20-01's checkpoint.
- **The pilot's amendments to 20-UI-SPEC:** `## Pilot amendments (DATE, plan check iteration 2)`, approved before the base. They cover the copy that decisions 11, 13, 14 and 17 need.

### Decisions for the pilot (iteration 2)

1. **The base and its figures (F-B2).**
   - **Recommendation (a):** form 5, one segment tolerant only of no-op merges, recorded after the revision, with `03e7edcf`'s gate as the base's figures when the code is identical.
     - Why: tree equality is the verifiable control, and it was ruled for 18 (ruling 1).
     - A second two-hour gate on an identical tree proves nothing new.
   - (b) The strict tail. Every no-op PR merge then stops the phase.
   - (c) A fresh full gate at the base. It costs about two hours and proves nothing new.
2. **The gate (F-B16).**
   - **Recommendation (a):** the frozen `20-gate-static.sh` and empty allow-list, before the base, with 18-19's wrapper.
     - Why: the inline chain checks a fraction of the boundaries, and a gate the executors can edit is no gate.
   - (b) Fix 20-23's chain in place. It stays mutable.
3. **The revision method.**
   - **Recommendation (a):** revise in place with `gsd-planner` in four chunks along the lane lines, with forms first. No re-slice: Phase 20 stays at 23 plans. Decision 4 (A) narrows 20-15 and 20-02 but removes no plan.
     - Form 12's full runs at the end of 20-16, 20-18, 20-19, 20-21 and 20-22 (the shared surfaces), and form 6's targeted lists.
     - One fresh read-only re-check before the base.
     - Why: the design holds where checked. Every finding is plan text, and 18's method closed 47 such findings.
   - (b) Re-plan with `/gsd-plan-phase 20`. Not recommended.
4. **Email (F-B12).**
   - **Recommendation (A):** reuse the shared mailer.
     - Shape: `createMailer()` with `IDAMBOX_MAIL_FROM` and `{ application: "csrm" }`. A csrm capture transport, injected as `stub` and allowed only under the development identity, writes the capture files. No new dependency, and no change to `config/plugins.ts` or `platform/mailer`.
     - Unchanged: 20-15's compare-and-set sender, retries, send-time readability and plain-text content (the lms record leaves retry to callers).
     - Changed: 20-01 Task 3's package checkpoint goes, 20-02's `email-config.ts` becomes an adapter over `readMailConfig`, and record 2, D-28 and G-7's mechanism are amended. Production sends through Resend. An SMTP transport, if the operator needs one, is a later amendment to lms's mailer record, agreed with lms.
     - Why:
       - AGENTS.md admits a dependency only for a concrete reason, and the shared mailer is the concrete alternative.
       - The shared-backend rule asks for the least reach; a second mail path doubles the settings, the failure postures and the security review.
       - The mailer already has the boot posture D-28 wants.
     - Second-line view: one egress path is one control to evidence (ISO/IEC 27005 treatment).
   - (B) The plan as written, adding a shared-backend record for `config/plugins.ts` and the dependency, and a G-6 checkpoint. Acceptable only if the operator requires SMTP now.
5. **History vocabulary (F-B9).**
   - **Recommendation (a):** Phase 18 ruling 8's form. 20-03 widens `RiskHistoryEvent.kind` and `.sourceKind` in the spec with the backend lists, the web lists and labels (20-UI-SPEC's history labels), `api:check` and the delta keys, in one commit. So 20-03 creates `PHASE20_CONTRACT_DELTA`.
     - Why: audit rows must never read "Change recorded" (ruling 8's principle), and a read shape and its parser change together.
   - (b) Widen at 20-05, the first writer. This leaves 20-03's lists ahead of the contract for two plans.
6. **lms's counts (F-B5).**
   - **Recommendation (a):** form 8. Every route names `idambox-keycloak`; 20-12's routes go in a new file, so settings stays 133. Served rises 171 → 195 in five exact steps, disclosed for lms in record 1.
     - Why: it follows Phase 18's precedent (owned-tests allows exactly lms's identity file), and it keeps out of lms's counted files.
   - (b) Keep 20-12's routes in `csrm-administration.ts` and raise settings to 138. That edits the count of a file lms governs: refused.
7. **`playwright.config.ts` (F-B14).**
   - **Recommendation (a):** no edit.
     - The backend reads the schedule as off by default under the development identity (the start-up and per-act runs still run), and production stays on.
     - The capture directory derives from the backend's runtime root, which the helper discovers, not from the config.
     - 20-23 runs the desktop project.
     - Why: the file is an lms fixed input that 17.1, 17.2 and 18 all kept frozen, and the seam exists without it.
   - (b) One ruled edit in 20-14, with lms's agreement and the manifest re-pinned by lms.
8. **The e2e helper `mail-capture.ts` (F-W13).**
   - **Recommendation (a):** allow it as a new file, listed exactly in the gate's `e2e-helpers` group. It is new and touches no frozen helper.
   - (b) Put it under `e2e/` outside `helpers/`.
9. **R11 (F-B18).**
   - **Recommendation (a):** 20-23 Task 1 owns it. `journey-guards.ts` is unfrozen in 20-23 only, and the gate's `e2e-helpers` list names it.
     - It adds one Phase 18 probe block as Maya and as Riley, each asserting status and body equal to a fabricated id's: `risk_changes`, the four `risk_imports/{table}/…`, `risks/export`, and `saved_views` list, create, and another analyst's update and delete.
     - Why: 20-23 already edits the guard for its own stage, so one unfreeze covers both, as defence in depth over Strapi's integration proofs.
   - (b) Re-defer to Phase 21's journey. Two phases would then edit the frozen helper.
10. **R14, the populated history budget (F-B17).**
    - **Recommendation (a):** 20-14's csrm fixture seed (`csrmUatFixturesEnabled()`) adds one assessment with a closed response round and an acceptance round. 20-23 Task 2 adds a second history `KEY_ROUTES` entry whose `populated` locator is a round's heading, at 300,000.
      - Why: a deterministic seeded record, in a csrm seed 20-14 already writes; a run-created record would make the budget order-dependent (TE-06's lesson).
    - (b) Re-defer to Phase 21 with the reason.
11. **18-01's decision 4: override reasons in the released export and the A4 report (F-B23).**
    - **Recommendation (a):** 20-05 adds the reasons, test-first, overlaid by the baseline like every released field:
      - two columns in `tables.released-assessment.risks`, each after its rating, in both vocabulary copies;
      - two labelled rows in `assessment-report.tsx`;
      - the copy reused from 18-UI-SPEC :848 to :849 and recorded in the pilot's 20-UI-SPEC amendment, with an amendment to `phase-19-exports-and-export-log.md`.
      - Why: the pilot ruled that no released record ships an override without its reason, and 18-UI-SPEC :370 already commits the labels to the export and the report.
    - (b) A separate plan. It is unneeded, because 20-05 touches the same reader.
12. **`treatmentResolveDate` on the released participant risk (F-B22).**
    - **Recommendation (a):** close it by design in 20-09's text and 20-CONTEXT.
      - The released page keeps the date of the decision it shows. That is what the risk owner accepted, and `Not recorded` before 17.1 is true, because no decision recorded one.
      - The governed, living date is served on the owner read, the register and the post-release panel.
      - Why: Phase 20 makes the date mutable after release, so a second released reading would have to be reconciled. Pre-17.1 risks hold no stored date anyway, so serving the field adds nothing for them.
    - (b) Serve it on `ParticipantRiskListItem` as released, with a before-image and a participant-read amendment.
13. **N2 (F-B24).**
    - **Recommendation (a):** 20-21 owns it. The analyst list's filter bar gains the three chip-only filters (`Contest points: Open`, `Assigned to me`, `Peer approval: me`) as controls, reusing the chips' approved words, with any new string in the pilot's 20-UI-SPEC amendment. It is measured under form 14, and the review lists are measured once.
      - Why: it is D-5's single question, and 20-21 already rebuilds that bar. A filter that can be set only from Home is undiscoverable at the G-4 bar.
    - (b) 20-21 records "left: chip-only by approved design" and closes N2.
14. **Phase 11's re-deferrals (F-B25).**
    - **Recommendation (a):** 20-10 adds `mitigationStatus=not-provided`: a risk with a mitigation control whose implementation status is null or off the vocabulary. It goes through the register query, the spec parameter and the delta. 20-19 points the report's `Not provided` figure at it and retires the `notProvided` exception. The two D-36 exceptions are recorded as permanent under D-24, with the reason.
      - Why: X-10 says every figure opens its list, and this closes a defect carried since Phase 11 at small cost in a plan that already changes the register.
    - (b) Re-defer again to Phase 21, with the reason.
15. **The pinned analyst Home spec (F-B20).**
    - **Recommendation (a):** 20-19 lists `analyst-insights.spec.ts` and updates its order and label (:182 to :191, :501) in the commit that renames the section. Phase 20's `pinned-specs` group keeps `request-pick-up` and `design-system-conformance` and drops `analyst-insights`.
      - Why: the rename is approved UI-SPEC copy (:415), and the pin exists to stop unplanned edits, not planned ones.
    - (b) Keep the old label. That contradicts the approved UI-SPEC.
16. **The amendment set (F-W6).**
    - **Recommendation (a):** 20-01 adds two dated amendments, each with Affected Workstreams:
      - to `phase-17.1-acceptance-rounds-and-decisions.md`: the decision review renews or ends an Accept and an exception after release;
      - to `phase-18-risk-scales-and-rating-override.md`: the residual review writes through `resolveRatingWrite`, with an override reason.

      A third, to `phase-17.2-contest-points.md`, comes only if 20-01's text changes contest semantics.
      - Why: G-6 approves the records that govern a behaviour, and both rules are narrowed here.
    - (b) State in record 1 why `phase-17.1-release-and-close.md`'s amendment covers them.
17. **The `my-risks` export headers (F-B8).**
    - **Recommendation (a):** the export's column headers equal the list's approved column headers in 20-UI-SPEC §2, where they exist. Any header without an approved string goes into the pilot's 20-UI-SPEC amendment before 20-09.
      - Why: Phase 19's rule is that an export reads as its list.
    - (b) Approve them at 20-09's own copy stop.
18. **U-05 and W3's decision 6 (F-I10).**
    - **Recommendation (a):** confirm E-13's fallback. No Phase 20 plan touches the grid's header or the skip links, so both go to the quick task before the milestone's final gate, measured under E-1 and test-first.
    - (b) 20-18 takes WR-18 for `/app/assessments/{id}`. It then adds `capability-navigation.tsx`, a shell module on every route.

### Counts

| Measure | Value |
| --- | --- |
| Lanes | A 9/5/2, B 7/7/4, C 5/9/4, D 8/8/6 (blockers/warnings/info); 29/29/16 in all |
| Merged | **25 blockers, 25 warnings, 13 info** |
| Plain plan-text fixes (no ruling) | 11 blockers (F-B1, F-B3, F-B4, F-B6, F-B7, F-B10, F-B11, F-B13, F-B15, F-B19, F-B21), 22 warnings, 13 info |
| Need a ruling | 14 blockers (F-B2, F-B5, F-B8 in part, F-B9, F-B12, F-B14, F-B16, F-B17, F-B18, F-B20, F-B22 to F-B25), 3 warnings (F-W6, F-W13, F-W25 in part) |
| Worker re-checks | 30: 28 hold (2 refined), 1 refuted in part (C-B4's iam), 1 anchor corrected (D-W3) |
| Carried items | 13: owners proposed for 9; 2 to the quick task; 2 need no Phase 20 action |
| Decisions | 18 |
| Contract after Phase 20 (recommended) | 24 operations; served 171 → 195; settings 133; human-only 65 → 73; bearer 129 and both digests unchanged through `PHASE20_CONTRACT_DELTA` (note 19) |

### The pilot's rulings on iteration 2 (2026-11-23)

The pilot accepts iteration 2's 25 blockers, 25 warnings and 13 info as merged, along with the worker's re-check (28 hold and 2 are refined; lane C's claim that iam uses the shared mailer is refuted). The 11 plain plan-text blockers are fixed in the revision. The 18 decisions are ruled as follows. Each is option (a), the worker's recommendation, unless stated otherwise.

1. **The base.** Form 5, with one tolerant segment, recorded by the pilot after the revision is committed. The figures at `03e7edcf` (Phase 18's final gate) are reused as the base's baselines only if `git diff 03e7edcf <base> -- apps docs` is empty. If it isn't, the pilot runs the full gate at the base. The word `PHASE_20_BASE` appears only in `20-PLAN-CHECK.md` "### The base" and is read from there (form 5), never derived from `git log`.
2. **The gate.** A frozen `20-gate-static.sh` and an empty `20-playwright-allow-list.json`, committed with the revision before the base. 20-23 runs it the way 18-19 did.
3. **The revision.** `gsd-planner`, in revision mode, edits the plans in place, in four chunks matching the lanes, with no re-slice and the phase kept at 23 plans. One fresh re-check follows. Full Playwright runs, detached, at the ends of 20-16, 20-18, 20-19, 20-21 and 20-22, and the gate at 20-23.
4. **Email: option (A).**
   - Phase 20 reuses the shared `platform/mailer` with a csrm capture transport for development and tests, and adds no dependency (AGENTS.md: no dependency without a concrete reason, and one mail path for the shared backend).
   - D-28 is amended in `20-CONTEXT.md` with a dated line. `CSRM_EMAIL_*` settings beyond what `platform/mailer` already reads are dropped, and any new setting goes into the `.example` files with a safe default.
   - Nothing leaves the machine in development or tests, and boot fails closed outside them without configuration, as D-28 required.
   - The mailer's owners (by `git log`) are named in the record's Affected Workstreams, and the shared mailer's existing callers stay unchanged.
5. **The history enums.** 20-03 widens `specification.json`'s closed enums, the web's lists and their labels in one commit, in Phase 18 ruling 8's form (an off-contract value is served as `unrecognised`).
6. **The lms counts.** Every new route names the `idambox-keycloak` strategy. 20-12's routes go in a new file that lms doesn't count. Settings stays 133, and served goes from 171 to 195, stated per plan. Human-analyst-only goes from 65 to 69 to 73 (20-08, 20-12), with that file listed in each plan.
7. **`playwright.config.ts` isn't edited.** The reminder schedule is off by default under the development identity, and the capture directory is derived. 20-23's mobile coverage runs through the existing projects' tags, so no project-flag run finds zero tests.
8. **`apps/csrm/e2e/helpers/mail-capture.ts`** is allowed as a new helper. The gate's `e2e-helpers` group names it exactly, and every existing helper stays frozen except as decision 9 allows.
9. **R11** is owned by 20-23 Task 1. `journey-guards.ts` is unfrozen in that task's scope only, to add the Phase 18 write probes the disposition names, as Maya and Riley.
10. **R14:** 20-14 adds the seed of an assessment with rounds, and 20-23 adds the populated history route's budget entry.
11. **18-01's decision 4:** 20-05 adds the two override-reason columns to the released export's `Risks` sheet and the two rows to the A4 report. Their labels are Phase 18's approved amendment 8 labels.
12. **`treatmentResolveDate`** on the released participant risk is closed by design. The released record keeps the decision's date (decision 9's immutability), and the living date shows on the owner pages. Recorded in 20-09.
13. **N2:** 20-21 adds the three chip-only filters to the analyst list's filter bar, reusing approved words. Any word not already approved goes into 20-UI-SPEC's pilot amendment (decision 17's rule).
14. **Phase 11:** 20-10 adds `mitigationStatus=not-provided`, and 20-19 retires the exception. D-36 is recorded as permanent, with its reason.
15. **The pinned spec:** 20-19 updates `analyst-insights.spec.ts` for its rename, and the spec leaves the gate's pinned-specs group. The change is listed in 20-19's files and proven by the spec's own run.
16. **The records:** dated amendments are added to 17.1's acceptance record and to 18's risk-scales record where Phase 20 changes what they state. Each starts at its plan's G-6 checkpoint, and the pilot writes the approval lines (form 11).
17. **Copy:** the `my-risks` export headers equal the list's approved headers. Every string that decisions 11, 13, 14 and 17 need, and that no approved UI-SPEC holds, is drafted by the planner as a **proposed 20-UI-SPEC pilot amendment**, reusing approved words wherever they exist. The pilot approves its text before execution starts.
18. **U-05 and W3's decision 6** (the WR-18 skip link): confirmed as a quick task before the milestone's final gate, because no Phase 20 plan touches the grid header or the skip links.

**Binding on every plan, as the worker set out:**
- form 6b (R13's computed guard list, widened to every `"src/` join form, in every plan that edits `apps/backend/src` and in the gate);
- form 17 (E-13's `lms-fixed-inputs` and `e2e-helpers` checks before each plan's last commit);
- form 14's 15 routes plus the two `/app/my-risks` routes, with `FLOOR_STOP` at the Risks route's 299,850;
- form 15's shared first-load modules, measured under E-1 before every GREEN that touches one.

The route-budget blockers (F-B19) are fixed by loading on demand: 20-21's views menu on `/app/risks`, 20-19's shell icon, and 20-16's `status-badge.tsx` and family Y, with family Y in its own module in amendment 10's form for `refusal-copy.ts`. A route at its limit, or the Risks route below the floor, is a D-24 stop.

**Housekeeping:** STATE's "0 of 24" becomes "0 of 23".

### The re-check after the revision (2026-11-23, read-only, HEAD cffaa3f2 plus the working tree)

**Verdict: ISSUES FOUND. 1 blocker, which needs a pilot ruling, 3 warnings and 3 info.** All 23 plans are structurally valid. The forms, the counts and the hand-offs hold.

#### Findings
| id | plans | finding (anchors) | fix | Ruling? |
|---|---|---|---|---|
| RC2-B1 | 01, 02, 15, CONTEXT | **Ruling 4's letter is not met.** The ruling says "boot fails closed outside them without configuration". None of the three plans makes boot fail. 20-01 :149 ("Fails closed: … csrm's sender refuses to start: it never constructs a m[ailer]") and record 2 at :228. 20-02 :38 and :128: `MAIL_NOT_CONFIGURED` → mode `none`, and boot fails "only on an invalid CSRM_WEB_PUBLIC_ORIGIN" (:129). 20-15 :43: "in mode none … every claimed delivery records skipped with not-configured … and the application runs". The D-28 amendment (20-CONTEXT :302) writes the same thing ("the application runs"). Original D-28 (:298) also made a capture provider configured outside development fail boot. Now `stub` without the development identity maps to `none` (20-02 :128), so that boot failure is gone too. The plans do match original D-28's "unset provider: app runs" (:300), so the ruling contradicts itself. | Pilot: either (a) confirm that "sender refuses, app runs" is what the ruling means, and reword ruling 4 to say so, or (b) make `readCsrmEmailConfig` throw at boot when csrm is enabled outside development and tests with `MAIL_NOT_CONFIGURED`, or with `stub` and no development identity. Option (b) touches 20-02 :125 to :129, 20-15 :43 and 20-CONTEXT :302. | yes (it interprets a ruling and changes D-28's posture) |
| RC2-W1 | 01/07, 03/07, 03/04/06/07, 05/08, 06/08 | **Threat IDs collide.** T-20-16 is defined at 01 :337 and again at 07 :266. T-20-17 at 03 :303 and 07 :267. T-20-18 at 03 :304, 04 :266, 06 :303 and 07 :268 (each a different threat). T-20-19 and T-20-20 at 05 :312/:313 and 08 :291/:292. T-20-21 at 06 :302 and 08 :293. Chunk B suffixed only its own IDs (T-20-18a); chunk A's collisions remain. | Renumber the chunk A rows (01, 03, 04, 05, 06) to unused IDs, or suffix them. | no |
| RC2-W2 | gate :62, 23 | **The `e2e-helpers` group is too wide for ruling 9.** It accepts a change to `journey-guards.ts` from any plan mid-phase. Ruling 9 unfreezes that file "in [20-23 Task 1's] scope only". `e2e-helpers-final` (:64) checks only the end state. | Before 20-23, have form 17 reject `journey-guards.ts` (for example, a plan-local check that the file is unchanged in 20-02 to 20-22). Or accept the gap. | no |
| RC2-W3 | UI-SPEC :831 | **Item 7 names the wrong plan.** It says "plans 20-11 and 20-19", but the sections render in 20-20, which cites `reportSectionCopy` (rev-D hand-off; 20-19 has 0 references). | Change it to "20-11 and 20-20". | no |
| RC2-I1 | all 23 | The probe "no `Git Bash`" hits once per plan, in form 2's first bullet ("POSIX shell (Git Bash on Windows; …)"). That bullet is Phase 18's byte-for-byte text (18-PLAN-CHECK :519). No plan has any other "Git Bash", `netstat`, `ProgramData/nvm` or "three operator items". | None. Read the probe as covering instructions only. | no |
| RC2-I2 | 04 | 20-04's verify expects the `catalogue` before-image list to be empty. That holds only at 20-04, because 20-08 and 20-12 add entries later. The gate's `before-images` group re-checks at the end, so nothing breaks. | None. | no |
| RC2-I3 | STATE | The housekeeping item is still open: STATE :440 says "0 of 24". It is outside the plans, so it is the pilot's edit. | The pilot edits STATE. | no |

#### Mechanical probes (all pass unless noted)
- **verify plan-structure:** 23 of 23 are valid, with 0 errors. Tasks: 3 each, except 20-05 (4) and 20-11 (2).
- **files_modified:** equals the union of each plan's task `<files>` in all 23 plans, with no extra entries on either side.
- **Waves and depends_on:** unchanged from HEAD in all 23.
- **Form 1 and syntax:** 68 `<automated>` commands. All 68 open with form 1 and all pass `/bin/bash -n` (copies in `recheck/`).
- **The base:** 67 of 68 commands read it with form 5 from `20-PLAN-CHECK.md`. The exception, 20-01 T2, is the pilot checkpoint's read of the records. The base never reaches git as a word, and no plan derives it from `git log`. The `git log` uses at 01 :155 and :165 (mailer owners) and 03 :190 (regenerations) are not base reads.
- **Long runs:** the full Strapi suite runs only in 20-23 T3. Full Playwright runs (`--reporter=list,json`, compared with the allow-list) only at the ends of 16, 18, 19, 21, 22 and 23. Every other Playwright run is a targeted spec. All are form 6 background runs.
- **Build order:** `grading:build` precedes every `tsc -p tests`, with 0 violations.
- **Form 6b:** present in every task whose `<files>` include `apps/backend/src`: 02 to 16, 41 tasks, 0 missing.
- **Form 17:** in the last executor commit of 02 to 22. In 20-01 it is in T1, because T2 and T3 are the pilot's checkpoint and its check. 20-23 runs the whole gate.
- **Frozen files:** no plan lists `playwright.config.ts`, `config/plugins.ts`, `platform/mailer`, any `package.json` or `pnpm-lock` in `files_modified`. 15's old package and lockfile entries are gone.
- **Gate (`20-gate-static.sh`):**
  - It is 72 lines with no CR, has `fail()` and `P=`, and has 33 groups, each one line ending `|| fail <name> &&`, then `GATE_STATIC_PASSED`. It passes `bash -n`.
  - It matches the rulings:
    - `base` reads `20-PLAN-CHECK.md`, and `dependencies` allows none;
    - `development-identity` covers `config/plugins.ts`, and `protected-paths` covers `platform/mailer`;
    - `freeze` is exactly 20-03's three schemas, and `pinned-specs` holds two specs (ruling 15);
    - the allow-list must be empty (`schemaVersion` 1);
    - `e2e-helpers` is the subset check and `e2e-helpers-final` is the exact check.
  - Form 17's extraction regex finds exactly 2 lines.
  - Run read-only from the repo root it prints `GATE_STATIC base` and exits 1, so it fails closed.
- **UI-SPEC amendments (:809):** 14 items. The section ends with `Pilot amendments status: awaiting the pilot's approval (G-6).` and holds no approval line (the "approval" hits are the purpose sentence and the chip word "Peer approval"). New strings found: item 3's `TREATMENT_ACT_NOT_PERMITTED` sentence and item 4's `Treatment status set to {label}`. Every other item is "no new words". The spot checks found no shipped string outside the UI-SPEC or this section. This is a sampled check, not exhaustive.

#### The counts
- **Served:** 171 → 172, 175, 176 (06) → 179, 180 (07) → 181, 184, 185 (08) → 186, 188, 190 (09) → 191, 194, 195 (12). HEAD pins 171 at `lms-transport-identity.unit.test.ts` :192.
- **Settings:** 133 throughout (HEAD :187). The gate's `lms-count-scope` checks 133 and 195.
- **Human-only:** 65 (HEAD `authorization-matrix` :363) → 66, 69 (08) → 70, 73 (12). 20-23 checks 73.
- **`PHASE20_CONTRACT_DELTA`:** created in 20-03 at `designNoteIndex: 19`, and extended in 04, 06 to 13 (13 adds no key). The bearer count 129 (HEAD `contract-catalogue` :4523) is asserted unchanged wherever it is named. No other bearer count appears, and no digest is re-pinned.
- **Hand-offs, all taken:**
  - A → C: 17 (`statusLabelOf`, "by CSRM"), 14 (`readReminderSchedule`, `CSRM_REMINDER_SCHEDULE`, `.env.example`), 15 (`readCsrmEmailConfig`, `csrmMailerOptions`, `CSRM_MAIL_CONTEXT`, `CSRM_WEB_PUBLIC_ORIGIN`).
  - A → B: 08 (`resolveRatingWrite`).
  - B → C: 16 (`authority` and `decisionReview`), 18 (`VIEW_COMPONENTS` `my-risks`).
  - B → D: 20 (`reportSectionCopy`), 19 (the `not-provided` link).
  - C → D:
    - 23 has the `ASM-E2E-P20-HISTORY-001` history entry as Secondary Requestor, the `since` reads, and no separate `my-risks/{id}` budget entry; 20-23 :108 is a guard and not a budget entry;
    - the gate's helper groups and route list;
    - 21 loads on demand with `next/dynamic`, and 22 runs E-1 before each GREEN.

#### Closed (in plan text, or routed)
- **Blockers:**
  - B1 (forms), B2 (form 5), B3 (form 11);
  - B4 (form 7: 03, then extended), B5 and B6 (form 8), B7 (08 :156), B8 (09, 10, 11, 16);
  - B9 (03 T3), B10 (form 10 in 03), B11 (05 :128);
  - B12 (shared mailer: 01, 02, 15, CONTEXT :302; the boot letter is open as RC2-B1);
  - B13 (14 :117), B14 (ruling 7: 14 T3, 23), B15 (6b);
  - B16 (gate), B17 (ruling 10: 14 seed, 23 :111), B18 (ruling 9: 23 :109, Maya and Riley);
  - B19 (load on demand: 16, 19, 21), B20 (19 :115), B21 (`(register)` path), B22 (09 :125, ruling 12);
  - B23 (05 T4, ruling 11), B24 (21 :121), B25 (10 :118 and :119, 19 :114, ruling 14).
- **Warnings:**
  - W1 to W5 (05, 04, 06, base re-read, 03);
  - W6 (ruling 16: 01 :240 and :242), W7 to W12, W13 (ruling 8: 15 T3), W14 to W25.
- **Rulings:**
  - 1 to 3, 5 to 17: closed in plan text.
  - 4: closed except the boot letter (RC2-B1).
  - 18: routed to a quick task. No plan touches the skip link.
  - Housekeeping: open (RC2-I3).

### The worker's fixes after the re-check (2026-11-23)

The worker fixed every re-check finding that needs no ruling, in the revision's commit:
- **RC2-W1.** Chunk A's new threat rows are renumbered T-20-54 to T-20-59, in 20-01 to 20-06 only, so no id names two threats. T-20-56 (the frozen contract digests) is one threat, shared by 20-03, 20-04 and 20-06.
- **RC2-W2.** In `20-gate-static.sh`, the `e2e-helpers` group now admits a change to `journey-guards.ts` only once `20-22-SUMMARY.md` exists, so only in 20-23 (ruling 9). It admits `mail-capture.ts` only once `20-14-SUMMARY.md` exists, so from 20-15 on (ruling 8). The script still passes `bash -n`, has no carriage return, and fails closed at `base` when run (`GATE_STATIC base`, exit 1).
- **RC2-W3.** 20-UI-SPEC pilot amendment item 7 names 20-11 and 20-20.
- **RC2-I3.** STATE reads "Phase 20, 0 of 23".
- **Left as recorded:**
  - RC2-I1: "Git Bash" appears only inside form 2's copied bullet.
  - RC2-I2: 20-04's empty before-image holds at 20-04, and the gate re-checks it.
- **Open for the pilot:** RC2-B1, ruling 4's boot letter.

### The pilot's rulings on the revision (2026-11-23)

- **The revision is accepted** (`123ee334`, `a28e70d4`). F-B1 to F-B25 and F-W1 to F-W25 are closed. The re-check's three warnings are fixed, and its info items are noted.
- **RC2-B1: neither (a) nor (b). D-28's original posture holds, and ruling 4's sentence is corrected to it.**
  - Outside development and tests, a CSRM-enabled boot with no mail provider configured runs. The sender builds no mailer, each delivery is recorded `skipped` (`not-configured`), in-app reminders still arrive, and one boot warning names the missing setting without printing any value.
  - A capture or `stub` transport configured outside Phase 14 D-12's double development key fails boot (`MAIL_CAPTURE_NOT_ALLOWED`), because a capture outside development would record a delivery that never left. An invalid value fails boot too (Phase 14 D-15's posture).
  - Both checks sit in csrm's `readCsrmEmailConfig` and run only on a CSRM-enabled boot, so the shared mailer and its other callers are unchanged. They are test-first.
  - Option (b) is refused. Failing every unconfigured boot would make mail a deployment precondition that D-28 never set, and could stop a CSRM-enabled deploy of the shared backend for a reason outside CSRM's control.
  - Ruling 4's "boot fails closed outside them without configuration" reads instead: "a capture transport outside development fails boot; with no provider configured, email is unavailable and the application runs (D-28)".
  - The planner's fix touches 20-01 (:149, :228), 20-02 (:38, :128), 20-15 (:43) and 20-CONTEXT's D-28 amendment line, and nothing else.
- **The 20-UI-SPEC pilot amendments 1 to 14 are approved as written** (the approval line is in `20-UI-SPEC.md`).
- **Confirmed:**
  - `ClipboardCheck` for the sidebar item (amendment 13);
  - 20-16's two letter-case changes in `status-badge.tsx`, measured first;
  - the small Risks-route spends in 20-03, 20-05, 20-06, 20-09 to 20-11 and 20-18, each measured under E-1 with `FLOOR_STOP`;
  - the three-task plans 20-06, 20-08 and 20-09;
  - the R11 export probe as POST.

### The base

Recorded by the pilot on 2026-11-23, after iteration 2's revision, its re-check, the pilot's rulings and RC2-B1's fix. The base holds the frozen `20-gate-static.sh` and the empty `20-playwright-allow-list.json`, and comes before any 20 plan's commit.

PHASE_20_BASE=482463e926d178add8b4fd4138be10b296b47c52

**Baselines at the base** (form 9, ruling 1). `git diff 03e7edcf 482463e926d178add8b4fd4138be10b296b47c52 -- apps docs` is empty, so the base's figures are Phase 18's final gate at `03e7edcf` (2026-11-23, `EXIT=0`, attempt 1, dev mode):
- `api:check`, typecheck, the style check and lint: passed.
- Web: 335 files, 9,526 passed.
- Strapi, in full: 6,974 tests; 6,915 passed, 0 failed, 0 cancelled, 59 skipped; 62.8 min.
- Playwright, both projects, allow-list empty: 399 tests; 359 passed, 0 failed, 0 flaky, 40 skipped; 50.0 min.
- Route bytes:
  - `/app/risks/{documentId}`: 270,621;
  - `/app/requests/{documentId}`: 283,198;
  - `/app`: 234,359;
  - the editor: 411,645;
  - `/app/assessments/{documentId}`: 283,615, and its history 241,479;
  - the Risks route: 299,398 (`FLOOR_STOP` at 299,850);
  - the import route: 259,369.
- lms's transport counts: settings 133, non-SCIM served 171.
- Contract: `USER_BEARER_OPERATION_COUNT` 129, both digests byte-identical to Phase 18's close, and human-analyst-only 65.
- Clean tree: only the never-stage ledger.

### The pilot's G-6 ruling at 20-01 (2026-11-23)

The pilot approves all twelve as written: records R1 (`phase-20-treatment-tracking.md`) and R2 (`phase-20-reminders-and-email.md`), and amendments A1 to A10 (`c76887d7`), with the direction's X-62 to X-67 and the glossary entries (`ea1b8997`). The approval lines are in the pilot's own commit.
- **The nine points the plan asks the pilot to confirm are confirmed as the records state them.** They are:
  - tracked treatments include closed ones, as `complete-or-closed`;
  - Close Risk's corrected description;
  - event kinds write no delivery row;
  - 403 `TREATMENT_ACT_NOT_PERMITTED`;
  - the shared mailer under RC2-B1;
  - the widened history enums;
  - the `idambox-keycloak` routes with lms's counts as disclosed;
  - the override-reason columns and rows;
  - A6's and A8's amendments.
- **The executor's decisions 1 to 8 are confirmed.**
  - Decision 1: a withdrawn risk reads `not-tracked`, which settles 16's BE1-02.
  - Decision 2: completion Undo is for the completer only, within 120 s.
  - Decision 7: an unset provider under `NODE_ENV=test` is mode none, so the harness boots.
- **Deviation 1 is fixed by the pilot.** 20-01's three stale "refusing to start" lines (:35, :267, :337) now read RC2-B1's posture.
- **Deviation 2 (Task 2 as the checkpoint, not Task 4)** is accepted. The plan's numbering wins.
- **Deviation 3 is carried to the operator's report.** lms's `lms-platform-delivery.md` still reads PROPOSED, although the mailer is committed lms code. Phase 20 changes nothing there.
- **Deviation 4 is carried as a known blocker for 20-15.** The secret-read guard blocks reading `apps/backend/.env.example`, although the brief tells executors to read `.example` templates.
  - 20-15's executor appends its two settings with a write that never reads the file (a shell append, after a `grep -c` existence check, if the guard allows that).
  - If the guard blocks that too, 20-15 stops at that task. The operator decides whether the guard should admit `.example` files. The pilot doesn't change a security guard.

### The pilot's rulings during execution (2026-11-23)

**P20-E1. 20-03's findings, and 20-02's note for 20-15.**
- **F1:** 20-06 owns it. `RiskHistoryEvent.reason` goes to 2,000 in the specification and the web parser, in the commit that first writes a longer reason. This is recorded as R1's pilot amendment (2026-11-23).
- **F2:** ruled now, not at 20-09. 20-09 serves `actorPart` as an optional, closed property on `RiskHistoryEvent`, not inside `RiskHistoryChanges`, so `phase17-contract-before.json` covers it and no new before-image or stop arises. Recorded in the same amendment.
- **F3:** 20-06's and 20-14's `status-derived` rows store the governing date (`COALESCE(treatmentResolveDate, targetDate)`) in their `changes`, so `Became overdue` shows its line. This is a plan-text fact within those plans' intent; each proves it test-first.
- **F4:** accepted as an interim state. No `scheduled-run` row exists before 20-14, and 20-17 adds `by CSRM` before any release of this work. 20-14 adds a test that a `scheduled-run` row never reads as a Security Analyst's act in the API (its actor is null), so only the web's label waits on 20-17.
- **F5:** the Phase 16 record's Phase 20 amendment is corrected in place by the pilot. The widened enums' before-image is `phase17-contract-before.json`, and `phase20-contract-before.json` stays empty (form 7).
- **20-02's note for 20-15:** 20-02's verify forbade an `IDAMBOX_MAIL_` literal in `email-config.ts` only at 20-02. The frozen gate has no such check, so 20-15 may name `IDAMBOX_MAIL_PROVIDER` in the boot warning and adds RC2-B1's two checks there, test-first. 20-02's verify is not rerun after 20-15.

**P20-E2. 20-04's finding F-1, the Phase 7 seed under D-04 (2026-11-23): option (a), carried by 20-16 as its first step.**
- **The cause.** Under D-04, `RSK-E2E-P7-OVERDUE-001` and `RSK-E2E-P7-DUESOON-001` sit under an unreleased assessment and now read `not-tracked`, so they raise no treatment alert. `analyst-insights-seed.integration` already fails (`FIXTURE_SOURCE_MISSING_risk-treatment-overdue_DAY_0`), and three specs expect the old behaviour: `analyst-insights.spec.ts`, `risk-register-workflow.spec.ts` (UX09, DASH03) and `accessibility.spec.ts`.
- **The fix,** before 20-16's first full Playwright run:
  - **The seed:** `seed-analyst-insights.ts` gains a released, tracked Treat pair, one overdue and one due soon. The existing pair stays for DASH03's stage checks, which is why option (b) is refused.
  - **The tests:** `analyst-insights-seed.integration` moves to the new pair, test-first. The three specs' alert and due-state checks point at the new pair.
  - **The pinned spec:** `analyst-insights.spec.ts` gets a pinned-spec exception for exactly those checks, named in 20-16's SUMMARY with its diff. 20-19's rename under ruling 15 is unchanged.
  - **The earlier plans:** 20-04's verifies stand, because the failing test was outside their lists. 20-05 to 20-15 add `analyst-insights-seed.integration` to their targeted Strapi lists only once 20-16's step has landed. Until then its failure is this known, ruled one.
- **The executor decisions pending from 20-01 to 20-04** (1, 14, 14 and 8) are confirmed at the phase's close, except any that the code review disputes. This is Phase 18's practice (E-10).
- **Process note:** a Phase 20 plan cost about 2 to 3% of the weekly limit, against the brief's 1.1%, so the next session should expect about 30 to 45 plans per week.

**P20-E3. The lms merges after 20-04, form 5's segment check and the shared-backend re-check (2026-11-29).**
- **What arrived.** After 20-04 (`823aea04`), the operator merged lms PRs #60 to #68 into `csrm` (through `41d3e3ba`; lms Phases 10 to 20). That is 174 commits, 121 backend files and a large `specification.json` change, all of it lms surface. No rebase is possible under the no-history-rewrite rule.
- **Form 5 as written refuses the tree.** `git rev-list --merges "$BASE"..HEAD` also walks the lms side of those PRs. Three lms-internal merges there (`75d374ce`, `5432756c`, `1505fffd`, each `Merge branch 'lms' … into lms`) are not no-op segments. Every merge on `csrm`'s own first-parent line is one: PRs #59 to #68 and `24db04e6` each equal a parent that descends from the base (`SEGMENTS_OK 10`).
- **Ruling.** From 20-05 on, form 5's merge walk reads `git rev-list --merges --first-parent "$BASE"..HEAD`. Every other part of form 5 is unchanged: the base line, its ancestry checks and the per-merge test. Each remaining verify runs with that one substitution, written into its `$S` copy. The SUMMARY records the substitution, as E-5 did in Phase 18. `PHASE_20_BASE` stays `482463e9`.
- **The shared-backend re-check (hard constraint 3).** I intersected the files changed since `823aea04` with every path that 20-05 to 20-23 name. No plan's source file is touched, apart from:
  - the contract chain (`specification.json`, `served-operations.json`, `contract-catalogue.integration.test.ts`, the web's `schema.d.ts`), shared by 20-06 to 20-13;
  - `apps/backend/src/index.ts`, for 20-07, 20-14 and 20-15;
  - `apps/backend/package.json`, for 20-15;
  - `request-attachments.integration.test.ts` and `served-operations.integration.test.ts`, for 20-07 and 20-08.

  The lms additions to those files are lms operations only. The csrm pins still held in the full run of 2026-11-29 at `2f995569`: `USER_BEARER_OPERATION_COUNT` 129, and contract-catalogue green. Each of those plans re-reads its file at execution, per "Written ahead".
- **Figures.** The base's whole-suite totals (Strapi 6,974; Playwright 399) no longer describe the tree, because lms added tests. Targeted runs are judged per selected file. 20-23's gate records the new totals.
- **The failures already known at this tree,** from the full local CI runs of 2026-11-28 and 2026-11-29:
  - P20-E2's F-1 (20-16);
  - the export `not-tracked` label (20-20);
  - the risk-table-performance "Redid" announcer at 1440, which passed at `1d894484` and is unexplained; 20-23's gate triages it.

**P20-E4. The Risks route's floor (2026-12-01, the operator's ruling at 20-21's D-24 stops).**
- **What happened.** Twice in 20-21 (Task 1 GREEN `18f8b560`, and Task 2's verify on `43f18a66`) form 14 read the Risks route (`/app/review/assessments/{documentId}/risks`, Security Analyst) over its 299,850 floor: 299,904, then 299,993. Neither time did the plan's code reach the route. Both times Turbopack moved about 1.5 KB between two chunks every route loads (20,266 + 11,819 bytes to 21,803 + 10,622), adding about 340 bytes to every route (`/app` moved by the same amount). The route measures about 299,560 under one layout and about 299,900 under the other, so the floor sat between them.
- **Ruling.** For the rest of Phase 20 (20-21 to 20-23 and the gate), the Risks route's floor in form 14's check is 300,000, its limit: in each remaining verify's `$S` copy the entry's `299850` reads `300000`, so the route passes at or under 300,000 and `FLOOR_STOP` cannot occur. No other route's limit changes. Each SUMMARY records the substitution and the route's figure.
- **Still a stop.** A Risks route over 300,000 is `HEADROOM_FAIL`, a D-24 stop as before.

**P20-E5. The Risks route's inherent-cost budget (pilot ruling, 2026-12-02, amended the same day; a budget change for the operator's review).**
- **What happened.** 20-21 Task 3's full run (`6de5bd9f`) measured the Risks route (`/app/review/assessments/{documentId}/risks`, Security Analyst) at 300,175 bytes, over its 300,000 limit (`HEADROOM_FAIL`).
  - Every route grew by about 115 to 140 bytes since Task 2 (`/app` 234,424 → 234,539).
  - The D-24 triage found no Task 3 module reachable from a shared module through a static import: `usage-panel.tsx` loads only on the admin detail page, `administration-workspace.tsx` only on the admin pages, and `administration-service.ts` gained a type import.
  - Reverting the operator's `68bc72bf` measured 300,180.
  - The growth is Turbopack's shared chunk layout, and the route carries Phase 18's risk table on the ceiling.
- **What the pilot checked.** `20-gate-static.sh`'s `route-budgets`, `lms-fixed-inputs` and `pinned-specs` groups, and lms's `phase2-visual.manifest.json`. `apps/csrm/e2e/performance.spec.ts` is no lms `fixed` or `token` input; lms's phase-9 gate only runs it.
- **Ruling.** Follow the written D-24 policy:
  - `ROUTE_BUDGET_OVERRIDES` gains exactly one entry, the Risks route at 1.5 × 300,175 rounded up, 460,000 bytes. It carries its one-line `// Inherent:` reason (Phase 18's risk table) and the same line in `docs/performance/phase-08-baseline.md` (`7500d8aa`).
  - `PERFORMANCE_BUDGETS` and the other overrides are byte-identical.
  - The frozen gate is amended once (`b887a37b`, below): its `route-budgets` group still requires the base's budgets and overrides and admits only that entry. No other group changed.
  - 20-23 Task 2's and Task 3's verifies compare the script with this copy, recorded in `20-23-PLAN.md`.
  - Form 14's Risks-route entry reads `460000,460000` in every remaining verify (20-21's and 20-22's `$S` copies, and 20-23's plan text).

PHASE_20_GATE=d72e7cd0db6614c6abf5795b725c6dc4d01ceecc

(The first amendment, P20-E5's, was `b887a37b`; P20-E7's second, `e77992b2`; P20-E7b's third, `d72e7cd0`, carries both and is the copy every remaining check reads.)

**P20-E6. The register's Standard view keeps Phase 11's eight columns (pilot ruling, 2026-12-02, amended the same day).**
- **What happened.** The pinned `design-system-conformance.spec.ts` (print) expects the register to print eight column headers, and 20-21 Task 1's Standard view had nine. The spec is a `fixed` input of lms's `phase2-visual.manifest.json` (sha256 `eda10a0b…`), and the gate's `lms-fixed-inputs` and `pinned-specs` groups refuse any diff.
- **Ruling (B-ii).** No lms-pinned input is touched. Standard keeps Phase 11's eight columns. `Assessment type` is offered in Columns, off by default in Standard, and shown by Project, BAU and Accepted risks (`b1856e08` RED, `1774226f` GREEN).
  - This departs from 20-UI-SPEC §6.1's Standard row ("Today's columns, then `Assessment type`").
  - The row carries a dated note naming this ruling; no gate freezes that row.
  - Basis: the register's default view must not break another workstream's frozen visual contract. The type stays one click away, and it is on by default in the type views, where risk managers use it.

**P20-E7. The frozen gate reads csrm's own change set and every before-image kind (pilot ruling, 2026-12-02).**
- **What happened.** At 20-23 the gate script failed six groups, each run alone with P20-E3's walk (`23-gate-static-old-form.log` in the worker's scratchpad).
  - `freeze`, `keycloak-paths`, `dependencies`, `owned-tests` and `protected-paths` diff `BASE..HEAD`, so they counted the operator's lms PR merges #61 to #68 and #71, with their lms content types, keycloak paths, manifests, lms tests and lms paths.
  - `before-images` (`PHASE20_BEFORE_DRIFT` ×6) knew only `functionApiId` entries, while 20-08 (`c270c805`) had legitimately added `functionId` and `designNoteIndex` before-images.
  - On csrm's own change set all five path groups pass exactly as intended, and all six before-images equal the base's values at their keys.
- **Ruling.**
  - The five path groups compute over csrm's own change set.
  - `segments` walks the first-parent line permanently.
  - `before-images` checks the `functionId` and `designNoteIndex` kinds itself against the base.
  - No other group changes.
  - The amended script is the new `PHASE_20_GATE`, and 20-23 Task 3's wrapper reads `GREF` as before.
- **Basis.** The gate guards csrm's own changes. The lms merges are the operator's integration of another workstream, which this phase may not touch or re-judge (the shared-backend rule). P20-E3 settled the same scoping question for `segments`.

**P20-E7a. How the excluded merges are chosen (pilot ruling, 2026-12-02; replaces P20-E7's structural selection).**
- **Why not ancestry.** An ancestry test cannot separate the merges. Every first-parent merge's second parent is an ancestor of `origin/lms` (and of `origin/iam` and `origin/demo` from #59 to #69), because those branches have merged csrm, and every one is an ancestor of `origin/csrm`.
- **Selection.** On the first-parent walk, a merge is excluded when its subject reads `Merge pull request #N from vanbui/lms`, `…/iam` or `…/demo`. The script prints each excluded merge (`EXCLUDED_MERGE`).
- **Assertion.** No commit an excluded merge brings (`M^1..M^2`) may touch a csrm-owned path: `apps/csrm`, `.planning/workstreams/csrm` or `docs/contract-gaps/phase-*`.
  - Exactly two paths are left out of the assertion: `apps/csrm/src/lib/api/generated/schema.d.ts` (the shared contract's generated mirror, which `contract-pins` and `closed-deltas` judge) and `.planning/workstreams/csrm/.verification-ledger.json` (a GSD side file).
  - The one reviewed exception is pinned by SHA and its three csrm files: `d53602b7`, the operator's test-only timing fix (`request-attachments.spec.ts`, `column-filter-popover.test.tsx`, `risk-table-views.test.tsx`), printed as `REVIEWED_EXCEPTION`. Any other such commit prints `FOREIGN_CSRM_CHANGE` and fails the new `own-change-set` group.
- **Landed.** `e77992b2`.
  - The whole script prints `GATE_STATIC_PASSED`, with nine excluded merges and the one exception (`23-gate-static-new-form.log`).
  - Negative checks fail as they should: a changed exception SHA gives `FOREIGN_CSRM_CHANGE`, and dropping the lms selection gives `GATE_STATIC freeze`.
  - `20-UI-SPEC.md`'s pilot-amendments status line was reworded (`aeaafd65`, accepted), because `ui-spec-amendments` required `(G-6)` and failed at the base too.

**P20-E8. The pilot's rulings on Phase 20's code review (2026-12-02).** Thirteen rulings settle the open items of `20-REVIEW.md`; `20-REVIEW-DISPOSITION.md` records each one.
- **Ruling 1, WA-05, option (b): a REVERSAL of 20-11's executor decision 4.** The Accepted figures (risk exposure, the dashboard and Home) now count what their link `treatmentAction=Accept` lists. An acceptance that was not confirmed counts too, and the list shows its review state. Basis: X-10's equal totals.
- **Routed to the open record `docs/contract-gaps/phase-20-followup-amendment.md`, which the pilot places at Phase 21's plan check:**
  - the confirmed-acceptance filter;
  - the High and Critical row's governing date;
  - a nullable `base.completedAt`;
  - serving `reviewerPart` and `reviewerName`;
  - the catalogue's suggestion-scope wording;
  - the owner read's unserved fields.
- **Built in Phase 20, not deferred:** WT-11's owner-form parts and the test-coverage findings.
- **The release baseline names no person on any history surface** (ruling 13). It is recorded as a 20-UI-SPEC amendment, with the WA-13 copy and the §9.1 sentence.

**P20-E7b. csrm's backend paths in the own-change-set assertion (pilot ruling, 2026-12-03; from the security audit's R-4).**
- The `own-change-set` group now also asserts that no excluded merge's commits touch any of:
  - `apps/backend/src/csrm`;
  - `apps/backend/src/api/csrm-*`;
  - the backend tests, other than lms's (`lms-*`, `helpers/lms-*`), iam's (`iam-*`) and the two shared contract tests (`served-operations.integration`, `contract-catalogue.integration`), which lms extends with its own operations.
- **The worker's check found one such commit:** `97fed8ee`, "test(csrm): fix two stale and flaky backend checks". It is the operator's test-only fix to `acceptance-schema.integration` and `request-attachments.integration`, carried by lms PR #68. It becomes the second reviewed exception beside `d53602b7`, pinned by SHA and its two files.
  - This exception is the worker's, pending the pilot's confirmation.
- **Landed:** `d72e7cd0`, the new `PHASE_20_GATE`. The script prints `GATE_STATIC_PASSED`.
  - **Negative check:** with the exception's SHA changed, the run prints `FOREIGN_CSRM_CHANGE 97fed8ee…` and exits 1.
  - That group's `exit 1` ends the script before `fail` can print the group's name. The failure is still a non-zero exit with no `GATE_STATIC_PASSED`.

**P20-E9. The pilot's rulings on verify:post (2026-12-03).**
- **(A) U20-01.** The pilot asked for a check before routing. The check found that the earlier decision reviews need a new served field, for three reasons:
  - the decision review's projection serves only `lastConfirmation` (`owner-risk-read.ts`, `limit: 1`);
  - the history reads are paged, so they cannot give `{k}` when the toggle first draws;
  - neither page makes a history read on its first load for a standing Accept.

  So the toggle is the follow-up amendment's item 7, and 20-UI-SPEC §5 carries the dated note (`715f20ad`).
- **(B) P20-E7b,** above.
- **(C) BT-18 is approved.** A unit test proves the shipped default rule parses with Strapi's own cron parser in `Etc/UTC`, and fires within 25 hours from five fixed instants (`3788d76f`). T-20-35 stays accepted for an operator-supplied custom rule only. The `.env.example` value is behind the secret-read guard, so it is not tested; the worker left it to the operator.
- **(D) S3-U-3 is accepted as a residual** and flagged for the operator: a showcase stack must keep the `stub` provider (RC2-B1).

**P20-E10. The pilot's rulings on the security and UI records' pending items (2026-12-03).**
- 97fed8ee is confirmed as P20-E7b's second exception.
- D-1 is approved.
- D-2 is approved, with the free-text cap built (`665c0c65`, `c75bd76c`).
- U20-10 is approved (`cb3987a5`).
- BT-18's `.env.example` half is accepted as not done, listed for the operator.
- U20-11 goes to the operator: `text-body` and `text-caption` produce no CSS, and the fix is in lms-owned token inputs.
