---
phase: 22-admin-role-and-configurable-lists
verified: 2026-12-12T17:25:34Z
verified_head: 635e71877
status: human_needed
score: "197/197 must-haves verified, updated 2026-12-14 from 195/197 (4/4 roadmap success criteria; 183/183 plan truths; 10/10 derived must-check truths). Not counted: one backstop (22-20's pilot reading of the appetite confirmation), which is human item 4"
behavior_unverified: 0
overrides_applied: 0
re_verification:
  previous_status: gaps_found
  previous_score: 185/197
  previous_head: ef4ad7280
  gaps_closed:
    - "Gap 1 (D1): no fixed-rating rule remains once the risk appetite is the Admin's configuration. RED 195747e59 (Strapi: analyst-acts, round-criteria; web: residual review sheet); GREEN a74909ff1; contract pin 5478f45a0"
    - "Gap 2 (D2): the Admin's 'treatment expected' reaches the decision form. RED ea26ad480; GREEN 601d08c6d"
    - "Gap 3 (D3): My risks states reviewer-missing by the owner page's rule. RED bbff756b9; GREEN 3f68a5fe0"
    - "Gap 4 (D4): R-08-37 records 22-05 decision 18 and 22-10 decision 8 as a dated residual. 76f0fd23b (docs)"
    - "Gap 5 (22-20 truth 2): Keep editing keeps editing when clicked at 375. RED 2484db3ac; GREEN 6835269ee"
    - "Gap 6 (22-19 truth 2, SC3): the change log shows old and new values in the confirmation's words. RED 43a3cfbd9; GREEN ee42f0b93"
    - "Gap 7 (22-19 truth 2): a person's role change opens role holders filtered to the person. RED 685f9f974; GREEN 009cb7023"
    - "Gap 8 (D10): a held retired Risk Type reads as retired in the Overview's AI comparison. RED b9e83f33f; GREEN 721f3158c"
  gaps_remaining: []
  regressions: []
behavior_unverified_items: []  # both closed 2026-12-14: see the addendum on 22-12 truths 1 and 2
human_verification:
  - test: "Grant a CSRM role to a user in the real Strapi admin panel, then read the change log as the Admin"
    expected: "One role-change row naming the operator (Identity platform · {operator}) with before and after roles; its Subject link opens Role holders filtered to that person (Everyone in the review, a removable Person chip)"
    why_human: "22-VALIDATION Manual-Only: the admin HTTP login path is not exercised by any suite (22-11)"
  - test: "Open Strapi's Content Manager"
    expected: "The setting, change, division and business unit types are not listed"
    why_human: "22-VALIDATION Manual-Only: a visual check of the admin UI; the permission registry is asserted automatically (22-03)"
  - test: "With NVDA, press Move up on a business unit (/app/admin/divisions)"
    expected: "One announcement of the new position; focus stays on the button"
    why_human: "22-VALIDATION Manual-Only screen-reader backstop"
  - test: "The pilot reads the risk appetite confirmation"
    expected: "It states correctly that an open acceptance round keeps its authority"
    why_human: "22-20 backstop truth (verification: backstop)"
  - test: "As Bob, after a draft run fails (or under a lowered ceiling), start the assessment draft without AI in the browser at 1440 and 375"
    expected: "The confirmation names the served reason; the risks page opens empty with 'Add the first risk', and the header reads 'Started without AI by Bob Doe · {instant}'"
    why_human: "The browser proves only the questionnaire start (22-25 G-20). The draft start is proven by Strapi (manual-start.integration, 20 cases) and web unit tests only, and 22-25 found the questionnaire's equivalent defect only in the browser (deviation 2)"
  - test: "UI review (P22-E9): with an appetite that makes no rating an exception, open the residual review sheet on an exempted risk and pick a new rating"
    expected: "The line 'This review takes {risk} to {rating}, so its time-limited exception ends.' reads correctly beside the other residual review lines"
    why_human: "P22-E9 accepts the derived wording subject to the UI review's reading; a unit test pins the text (residual-review-sheet.test.tsx), not its fit"
audit_acknowledged:
  milestone: v2.0
  at: 2026-12-15
  status: human_needed
---

# Phase 22: Admin role and configurable lists Verification Report

**Phase goal:** As an Admin, I want to own reference data and product configuration, separate from analysts' assessment work, so that registers, lists and scales are governed.
**Mode:** mvp. The goal passes the user-story form ("As an Admin, I want to own …, so that …").
**Verified:** 2026-12-13 04:25 AEDT (2026-12-12T17:25:34Z), HEAD `635e71877` (branch `csrm`, clean tree).
**Re-verification:** Yes, after gap closure. The initial verification (`ef4ad7280`, 2026-12-12T16:24:31Z) found 8 gaps. All 8 are closed, with no regression found.

- **What I read for the re-verification:**
  - my initial report (its gaps, residuals and human items);
  - P22-E9 at the end of `22-PLAN-CHECK.md`;
  - `git diff ef4ad7280..635e71877` over all 56 changed files: every source change and every added or changed test;
  - AGENTS.md's non-negotiables, against the diff.
- **What I ran:**
  - four targeted Strapi integration sets from the current `dist` and `.tmp/tests-dist` (both built after the last source commit), filtered by test name, so no LMS-owned case ran:
    - `round-criteria.integration` `--test-name-pattern="22 gap"`: 3/3 pass;
    - `analyst-acts.integration` `"22 gap"`: 1/1 pass;
    - `my-risks.integration` `"22 gap"`: 1/1 pass;
    - `role-holders.integration` `"person filter"`: 1/1 pass. This file holds the LMS-owned timeouts, so the workers' run could not show this case on its own;
  - read-only `grep` and `git` for the residual fixed-rating scan, the contract, and the anti-pattern scan.
- **What I did not run, as instructed:** the full web, Strapi and Playwright suites, the static gate and the route budgets. The workers' results are in P22-E9: web 11,092; targeted Strapi sets pass apart from the LMS-owned `role-holders` cases; static gate passed; the Phase 22 specs pass in both Playwright projects; all 29 routes are within their limits.

**Status: human_needed.** No gap remains, and no regression was found. The status is not `passed` because, as in the initial report, 2 truths are present but behaviour-unverified (LMS-owned fixture timeout) and 6 items are for the operator's UAT, one of them the backstop. By the decision tree, any human item makes the status `human_needed`. None of these items blocks the phase on code evidence.

## Gap closure

| # | Gap | Commits | Fix in the code | Test that proves it | Result |
|---|---|---|---|---|---|
| 1 | Fixed-rating rules remain after the appetite became the Admin's | RED `195747e59`; GREEN `a74909ff1`; contract pin `5478f45a0` | **Strapi:** `analyst-acts.ts:324-328` ends the exception when `!isException(rating, riskAppetite())`. `request-lifecycle.ts:589-591` splits decide and approve by `isException` under the open round's `criteriaAppetite(criteriaFor(round))` (`:666-672`), and `requireAppetite` fails closed if it is missing. `assessment-participation.ts:374-394, :462-463` binds each assessment's round exception ratings into the decide and approve SQL. `loadRoundExceptionRatings` (`assessment-participation-repository.ts:565-586`) reads them from the open round's snapshot. All three callers that split acts pass `exceptions` (`:595`, `:624`). The `act: "any"` callers need none, and a split without them throws. **Web:** `RiskDetail` serves `exceptionRatings` and `executiveApproverRatings` under the appetite in force (`risk-register.ts:429-435`; spec, generated types and `risk-schema.ts:403-408`, all required). `residualReviewLines` reads them (`post-release-domain.ts:96-112`), so neither `RAISED` nor `'Critical'` is left. **Comments:** the six stale sites are reworded. Only `executive-approvers.ts:5`'s "High and Critical by default" remains, and it is correct | Strapi, run by me: `analyst-acts` "22 gap 1" (High as `executive-exception`: kept High keeps `isExempted`; to Moderate ends it); `round-criteria` "22 gap 1" ×3 (High decide, Critical approve, default split; lifecycle facts and pending acts both). Web: `residual-review-sheet.test.tsx` ×3; `risk-register.unit` default facts | **CLOSED** |
| 2 | `treatmentExpected` is unread by the decision form | RED `ea26ad480`; GREEN `601d08c6d` | `rationaleLabel` keys on `risk.authority.treatmentExpected === true` (`acceptance-domain.ts:484-488`). `decision-schema.ts:72` now requires it, as the contract's `RiskAuthority.required` does. Under the default appetite, High and Critical are `treatmentExpected: true` (`risk-scale.ts:491-492`), so the default copy is unchanged. `rationaleRequired` already requires every Accept | `acceptance-domain.test.ts` "labels the Accept rationale by the served treatment expectation, not by who decides": a risk owner with treatment expected reads "Why treatment isn't practicable"; an approval authority with none reads "Why you accept this risk" | **CLOSED** |
| 3 | My risks never serves `reviewer-missing` | RED `bbff756b9`; GREEN `3f68a5fe0` | `my-risks-repository.ts:232-238` computes `reviewer` first and passes `reviewer?.missing ?? false` to `decisionReviewDateAndState` (`owner-risk-read.ts:114-117`). An unrated risk keeps its date's state | `my-risks.integration` "22 gap 3", run by me: the page and the list both read `reviewer-missing` for an accepted High risk with no approver | **CLOSED** |
| 4 | R-08-37 lacks the dated residual | `76f0fd23b` | `docs/security/phase-08-residual-risks.md`, R-08-37: "Phase 22's residual (2026-12-13; 22-05 decision 18, 22-10 decision 8 …)". It names what is missing (no physical unique index on the setting `key` or the list labels; only the validator enforces `unique: true`). It names what holds (`forUpdate` and the version compare; the 409 mapping of `23505`, `SQLITE_CONSTRAINT_UNIQUE` and `ER_DUP_ENTRY`; the in-process queue and division row locks), the PostgreSQL multi-process race, and the close (a bootstrap index in the `ensure-lms-indexes` form, `column.unique`, or an advisory lock) | Docs only; no test applies | **CLOSED** |
| 5 | "Keep editing" misses a click at 375 | RED `2484db3ac`; GREEN `6835269ee` | `change-confirmation.tsx`: `onReasonBlur` shows no error when focus goes into the footer (`footerRef`, `DialogFooter` spreads `ref` under React 19.2). `Keep editing` prevents default on mousedown, so the reason never blurs under the press. Leaving the reason for anything else still shows the error, and `Apply change` is still gated by `problem` | `configuration.test.tsx`: two cases, (a) Tab and a held mouse press on Keep editing show no error, and the release closes with the edit kept; (b) a plain blur still shows the error. `admin-configuration.spec.ts:665-666` now asserts the reason is focused and **clicks** Keep editing (Enter removed). It passes in both projects (P22-E9) | **CLOSED** |
| 6 | The change log shows the raw path | RED `43a3cfbd9`; GREEN `ee42f0b93` | A new `setting-field-words.ts` holds the one formatter (`fieldLabel`, `fieldValueText`), moved verbatim from `configuration-domain.ts`, which re-exports it. `changeCellLines`, `ChangeDetailsSheet` and the setting page's `change-history-sheet` render a setting's fields through it when `subjectType === 'setting'` and the path is one of its fields (`access-review-domain.ts:114-150`). Any other field reads as recorded. The phone card shows only a field count, so it has no raw path | `access-review.test.tsx` (+127 lines); `admin-configuration.spec.ts:215-228` asserts `High: review within: 6 months` → `3 months` in the cells and Details | **CLOSED** (the export keeps the raw path, an accepted residual under P22-E9) |
| 7 | A person's role change does not lead to the person | RED `685f9f974`; GREEN `009cb7023` | **Strapi:** `access-review.ts:141-160` adds a closed `person` filter (`^[A-Za-z0-9_-]{1,64}$`, single value, else 400) to the read and the export. `selectedBy` applies it (`:276`), and the export logs and names it, by name only when selected (ruling 19). Spec, generated types and `PHASE22_CONTRACT_DELTA` note it as additive on Phase 22's own paths. **Web:** `subjectHref` links a user subject to `role=all&status=any&person={id}`. `ROLE_FILTERS` gains `all` ("Everyone in the review"). A removable Person chip shows the display name only if the read lists the person. The export's filters carry `person` | `role-holders.integration` "the person filter…", run by me, 1/1 pass. It checks: one row with total 1; the summary stays whole; it combines with role and status; a reference to nobody gives 0 rows; 7 malformed forms give 400; analyst, owner and agent get 403; the export holds 1 row and logs the filter. Plus `access-review.test.tsx` | **CLOSED** |
| 8 | The Overview AI comparison shows a held retired type as unset | RED `b9e83f33f`; GREEN `721f3158c` | `assessment-editor.tsx:1037-1048`: `proposalRiskValues` falls back to the route's `heldRiskTypes` and shows `retiredLabel(name)`. The review route already reads them (`(record)/page.tsx:119-121`) and now passes them (`:216`) | `assessment-editor.test.tsx` "compares a held retired Risk Type as {name} (retired)…" | **CLOSED** |

### Regression checks

- **SC2, fixed ratings:** I scanned the non-test sources for the rating literals again. Every remaining `"Critical"` is one of the following, and none decides governance under the appetite:
  - the scale's list and order;
  - the configured peer-review threshold (`review-policy.ts`);
  - the reporting categories ruled not defects in the initial report (dashboards, `critical-residual-risk-untreated`, the report columns);
  - fixtures;
  - form options.
- **The contract:** `RiskAuthority.treatmentExpected` was already required in `specification.json`, so the stricter web parser matches the producer. `RiskDetail`'s two new fields are required in the spec, and their only producer is `projectRiskRegisterDetail`. The `person` parameter is optional and additive. The contract pin in `5478f45a0` keeps the frozen Phase 17.1 delta byte-identical.
- **AGENTS.md:** `git diff ef4ad7280..HEAD` shows these are all absent from the added lines:
  - `TBD`, `FIXME`, `XXX`, `TODO` and `HACK`;
  - hex values and Tailwind palette classes;
  - `fetch(` and `axios`;
  - any new `route.ts`.
  Authorization stays in Strapi: the person filter is behind the Admin-only `access_review.role_holders_api`, with 403 asserted for the others. A reference outside the review returns no row rather than an error, so the read reveals nothing beyond the review. Navigation is not security. AI output stays advisory: gap 8 only changes how the current value is shown.
- **Default behaviour preserved:** under the default appetite, the decide and approve split, the residual review's lines, the label and the exception clearing all read as they did before. The "default split" case and the unchanged unit fixtures show this.

## User Flow Coverage (MVP)

| Step of the story | Expected | Evidence in the codebase | Status |
|---|---|---|---|
| An **Admin** exists, separate from analysts' work | A catalogue role with no analyst grant; Keycloak authenticates, Strapi authorises | Unchanged since the initial verification (no catalogue change in the closures). `role.admin` holds 17 Functions, and its only overlap with the analyst is the 8 reference reads. 22-25 SC4 passed | VERIFIED |
| …**owns reference data** | Risk Types, Controls, Systems and Assets are written by the Admin only; analysts read and export | `*_manage_api` → `role.admin` only; 22-25 SC1 passed | VERIFIED |
| …**owns product configuration** | Scale, appetite, peer review, AI policy and retention edited with a reason and confirmation | 22-05 store, 22-20 pages, the 22-25 appetite test. Keep editing now holds still under a click at 375 (gap 5 closed) | VERIFIED |
| …and the product **uses** it | Forms, AI and readiness follow the Admin's values | As before, and now also: exception clearing, the residual review lines and the decide/approve split follow the appetite (gap 1). The decision form's Accept label follows `treatmentExpected` (gap 2). My risks states `reviewer-missing` (gap 3) | VERIFIED |
| **Outcome:** registers, lists and scales are governed | Every change is recorded with who, when, old and new, and the access review is exportable | The append-only change log reads `6 months → 3 months` (gap 6). A person's role change leads to that person (gap 7). Role holders with export | VERIFIED |

## Goal Achievement

### Roadmap success criteria (the contract)

| # | Success criterion | Status | Evidence |
|---|---|---|---|
| SC1 | An Admin manages Risk Types, Controls, Systems and Assets; a Security Analyst without the role can read but not change them | VERIFIED | Unchanged: catalogue, `global::csrm-authorization`, 22-25 SC1 |
| SC2 | The Admin edits the scales, the appetite and its acceptance authority, the division list, the peer-review threshold and the active Risk Types, and the forms, the AI and release readiness use them | VERIFIED (re-verified) | Gaps 1 and 2 closed (above). Exception clearing (`analyst-acts.ts:328`), the residual review lines (`post-release-domain.ts`, which reads the served ratings), the decide and approve split (`request-lifecycle.ts:591`, `assessment-participation.ts:462-463`, under the round's snapshot) and the Accept rationale label (`acceptance-domain.ts:487`) all read the Admin's appetite |
| SC3 | Role holders are visible and export for an access review, and every configuration change shows who made it, when, and the old and new values | VERIFIED (re-verified) | Gap 6 closed: the cells, Details and the setting page's history read `High: review within: 6 months` → `3 months`, and the phase spec asserts this. Gap 7 closed: the person link is filtered. The export keeps the stable raw path, which P22-E9 accepts as the audit identifier |
| SC4 | Direct URLs to Admin screens show the permission state to everyone else | VERIFIED | Unchanged. 22-25 SC4. The new `person` parameter is behind the same Admin-only Function (403 asserted) |

### Derived must-check truths (the brief's and the pilot's)

| # | Truth | Status | Evidence |
|---|---|---|---|
| D1 | P22-E3: no fixed-rating rule remains once the appetite is the Admin's | VERIFIED (gap 1 closed) | See Gap closure 1 and Regression checks |
| D2 | P22-E3: the unread `treatmentExpected` | VERIFIED (gap 2 closed) | `acceptance-domain.ts:487`, `decision-schema.ts:72` (required) |
| D3 | P22-E3: the date state against `reviewer-missing` | VERIFIED (gap 3 closed) | `my-risks-repository.ts:237`; `my-risks.integration` "22 gap 3" passes (run by me) |
| D4 | P22-E3: 22-05 decision 18 and 22-10 decision 8 recorded for R-08-37 | VERIFIED (gap 4 closed) | R-08-37's dated "Phase 22's residual (2026-12-13 …)" sentence |
| D5 | D-09: the service agent's explicit grants are withdrawn | VERIFIED | Unchanged |
| D6 | G-20: the manual start works end to end | VERIFIED (draft path: browser UAT, human item 5) | Unchanged |
| D7 | AI output is advisory and cannot release an assessment | VERIFIED | Unchanged. Gap 8 changes only how the current value is shown in a comparison |
| D8 | The Admin holds no analyst grant and is refused Phase 21 | VERIFIED | Unchanged |
| D9 | AGENTS.md constraints | VERIFIED | Re-scanned over the closure diff (Regression checks) |
| D10 | P22-E8: a held retired Risk Type never reads as unset | VERIFIED (gap 8 closed) | `assessment-editor.tsx:1044-1046`, the review route passes `heldRiskTypes` |

### Plan must-haves (28 plans, 184 truths)

| Result | Count | Which |
|---|---|---|
| VERIFIED | 181 | The 178 verified initially, plus 22-19 truth 2 (gaps 6 and 7), 22-20 truth 2 (gap 5) and 22-26 truth 2 (gap 1: `residualReviewLines` reads the served ratings, so no second copy of the rule remains to drift) |
| FAILED | 0 | — |
| PRESENT_BEHAVIOR_UNVERIFIED | 2 | 22-12 truths 1 (C-W7 `sinceBefore`) and 2 (ruling 19). Their integration cases still fail in fixture setup on LMS's guard (P22-E6, LMS-owned). The export case for ruling 19 passes |
| Backstop (human) | 1 | 22-20: the pilot reads the appetite confirmation |

**Score:** 195/197. All 4 SC, 181 of 183 plan truths and all 10 derived truths are verified. 2 truths are behaviour-unverified (LMS-owned), and 1 backstop is not counted.

## Required artifacts

Initial verification: 90 of 93 artifacts passed `verify.artifacts`, and the 3 flagged were checked by hand and are present. The closures add:

| Artifact | Status | Details |
|---|---|---|
| `apps/csrm/src/features/configuration/setting-field-words.ts` | VERIFIED | 132 lines, the one formatter. Imported by `configuration-domain.ts` (re-export) and `access-review-domain.ts` |
| `RiskDetail.exceptionRatings` / `executiveApproverRatings` | VERIFIED | Produced at `risk-register.ts:433-434`, in the spec, generated types and `risk-schema.ts`, and read by `post-release-domain.ts` |
| The role holders `person` filter | VERIFIED | Strapi parser and selector, spec, generated types, web query, chips and export schema |
| `loadRoundExceptionRatings` | VERIFIED | Wired into `loadPendingAcceptanceActs` and `loadPendingRedecideCounts` |

## Key link verification

The initial 65 links hold (58 by the tool, 7 by hand). The new links all hold:

| From | To | Via | Status |
|---|---|---|---|
| `analyst-acts.ts` residual review | `risk-scale.ts` `isException` / `riskAppetite` | import and call at `:328` | WIRED |
| `loadLifecycleRoundFacts` | `round-criteria.ts` `criteriaFor` / `criteriaAppetite` | `criteria` field read, `:643`, `:671` | WIRED |
| `loadPendingAcceptanceActs` | `pendingAcceptanceActOf({ exceptions })` | `:593-595`, `:610`, `:624` | WIRED |
| `risk-register.ts` detail | `post-release-domain.ts` `residualReviewLines` | served fields → `riskDetailSchema` → `detail.exceptionRatings` | WIRED |
| `change-log.tsx` / `change-history-sheet.tsx` | `setting-field-words.ts` | `changeFieldLabel` / `changeFieldValue` / `changeCellLines(…, change)` | WIRED |
| `subjectHref` (user) | role holders `person` | `roleHoldersSearch({ role: 'all', status: 'any', person })` → `readRoleHoldersQuery` → Strapi | WIRED |
| Review route | `AssessmentEditor.heldRiskTypes` → `proposalRiskValues` | prop at `page.tsx:216` | WIRED |

## Data-flow trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|---|---|---|---|---|
| Setting pages and index | values, version, last change | `configuration-settings` store ← `csrm_configuration_settings`; change rows | yes | FLOWING |
| Change log | rows, values in the confirmation's words | `change-log` read over `csrm_configuration_changes` → `setting-field-words` | yes | FLOWING (gap 6 closed) |
| Role holders | people, roles, since and sinceBefore, person filter | identity records and role-assignment rows | yes | FLOWING |
| Residual review sheet | exception and no-approver lines | `RiskDetail.exceptionRatings` / `executiveApproverRatings` ← `riskAppetite()` | yes | FLOWING (gap 1 closed) |
| Decision form rationale | label and required | served `authority.treatmentExpected` ← the round's or the current appetite | yes | FLOWING (gap 2 closed) |
| My risks review state | `decisionReview.state` | date plus `decisionReviewers(...).missing` | yes | FLOWING (gap 3 closed) |
| Overview AI comparison | current Risk Type | active types plus the route's held retired types | yes | FLOWING (gap 8 closed) |

## Behavioral evidence

| Behaviour | Command | Result | Status |
|---|---|---|---|
| Gap 1: decide/approve split under a round's snapshot | `node --test --test-name-pattern="22 gap" .tmp/tests-dist/tests/round-criteria.integration.test.js` | 3 pass, 0 fail | PASS |
| Gap 1: exception kept or ended by the appetite in force | `… analyst-acts.integration.test.js` (`"22 gap"`) | 1 pass | PASS |
| Gap 3: My risks reviewer-missing | `… my-risks.integration.test.js` (`"22 gap"`) | 1 pass | PASS |
| Gap 7: person filter, 400s, 403s, export | `… role-holders.integration.test.js` (`"person filter"`) | 1 pass (19.5 s) | PASS |
| Gaps 2, 5, 6, 8 and the web side of 1 and 7 | Workers' web unit run (11,092) and Phase 22 Playwright in both projects (P22-E9) | Reported passing | Taken from P22-E9, not re-run |
| Ruling 19 and C-W7 in the read | — | Still a 60 s `KnexTimeoutError` in setup (LMS-owned, P22-E6) | Behaviour-unverified |

## Probe execution

None were declared. No `scripts/*/tests/probe-*.sh` form exists in Phase 22. The static gate passed (P22-E9).

## Requirements coverage

| Requirement | Plans | Description | Status | Evidence |
|---|---|---|---|---|
| ADMIN-07 | 22-02 to 22-10, 22-13, 22-18, 22-20 to 22-23, 22-26, 22-29, 22-30 | An Admin role owns reference data and product configuration, and Security Analysts keep read access | SATISFIED | SC1, SC2 and SC4 are verified. Gaps 1 and 2 are closed |
| ADMIN-08 | 22-11, 22-12, 22-19 | The Admin sees who holds which CSRM role, and any role change is audited | SATISFIED | Role holders, the export, audited role changes, and the person link (gap 7). Ruling 19's read is behaviour-unverified (LMS-owned) |
| UAT-061 (closes) | 22-25 | — | SATISFIED pending operator UAT | The phase specs pass in both projects (P22-E9) |
| Carried: the Information Asset owner (Phase 10, UAT-053; the rest of ADMIN-05) | 22-08, 22-30 | — | SATISFIED | Unchanged. Closes ADMIN-05: see the addendum of 2026-12-14 |
| Carried: G-20 manual start | 22-14, 22-15, 22-24 | — | SATISFIED (D6) | Unchanged |
| Carried: attachment retention as an Admin setting | 22-06, 22-20 | — | SATISFIED | Unchanged; R-08-45 stays open by design |

No requirement is orphaned.

## Anti-patterns found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| (added lines since `ef4ad7280`) | — | `TBD`, `FIXME`, `XXX`, `TODO`, `HACK`, hex values, palette classes, `fetch(`, `axios` and `route.ts` | none found | — |
| `apps/backend/src/api/csrm-configuration-change/services/access-review.ts` | 784 | The `fieldLines` comment ("the file holds what the page's sheet holds") is now stale: the page shows the words and the file the path | INFO | P22-E9 schedules it with the review fixes |
| `apps/backend/src/api/csrm-assessment-request/services/request-lifecycle.ts` | 669-673 | New finding. The `if (open && number >= current) … else closedAcceptance++` shape would count a second, lower-numbered **open** acceptance round as closed. Before, any open round went to the open branch | INFO | Unreachable: `acceptance-rounds.ts` refuses a second submission while a round is open (`ACCEPTANCE_ROUND_OPEN`), so no assessment has two open acceptance rounds. It could be tidied in the code review (`if (open) { if (number >= current) {…} } else …`) |

## Accepted residuals

These were judged at a second-line cyber-governance, G-4 premium-UX bar. Items 1 to 4 are carried from the initial verification, and items 5 to 8 are P22-E9's.

1. **22-22: the bulk risk-table refusal can't name the retired type.** **Accepted.** It is reachable only in a race. The save is refused fail-closed, so no retired type is written. The single Risk form names the type.
2. **22-30: History is the Admin's only, where UI-SPEC §4.1 also gives analysts History.** **Accepted.** 22-CONTEXT D-12 (locked) refuses everyone else, and Strapi enforces it. UI-SPEC §4.1's reader cell is an erratum.
3. **22-30: the readiness count treats a cleared approver as met until the next read.** **Accepted.** The count is display-only. It rolls back on refusal and refreshes on success. Submit is gated by the served `ready`, which Strapi re-checks.
4. **(P22-E3, part of D3) A deactivated named reviewer.** **Accepted.** The list reads reviewers from links (`eligible: () => true`). The detail and the act read eligibility, and both refuse.
5. **(P22-E9) The participant and Requestor lists fail closed on an unreadable round snapshot.** **Accepted.** `criteriaFor` throws `ROUND_CRITERIA_UNREADABLE` (22-07 decision 4), so the batched lifecycle and pending-act reads refuse the whole list, not one row. The round-criteria test notes this when it scopes its read. The only way to reach it is data corruption, and it is logged. Showing an authority the configuration no longer supports would be worse.
6. **(P22-E9) The residual review line when the appetite has no exception rating.** **Accepted.** The line reads "This review takes {risk} to {rating}, so its time-limited exception ends." It is unit-tested, and the UI review reads the wording (human item 6).
7. **(P22-E9) The role holders person filter's semantics.** **Accepted.**
   - It also applies to the export, so the dialog's total and chips agree with the page.
   - A well-formed reference to nobody, or to someone outside the review, returns no rows rather than a 400, so the read reveals nothing beyond the review (ruling 19). The chip shows a display name only if the read lists the person.
   - The Role filter gains "Everyone in the review", Strapi's label for `role=all`.
8. **(P22-E9) The change-log export keeps the raw field path.** **Accepted.** An export is an audit record, and the stable path is the precise identifier there. A second wording in Strapi could drift from the web's. The stale `fieldLines` comment goes with the review fixes.

## Human verification required

These are for the operator's UAT. None of them is a code gap.

1. **Admin-panel role change.** Grant a CSRM role in Strapi's admin panel and read the change log. **Expected:** one row naming `Identity platform · {operator}`, whose Subject opens Role holders filtered to the person.
2. **Hidden content types.** In the Content Manager, the setting, change, division and business unit types are absent.
3. **NVDA on Move up** (divisions). **Expected:** one announcement, and focus stays on the button.
4. **Backstop.** The pilot reads the appetite confirmation. **Expected:** it says that an open round keeps its authority.
5. **The assessment draft started without AI, in the browser** at 1440 and 375. **Expected:** the empty risks page with `Add the first risk`, and the `Started without AI by …` header.
6. **UI review of the no-exception residual review line** (P22-E9).

Behaviour-unverified (LMS-owned, P22-E6): 22-12 truths 1 and 2. These wait on the LMS workstream's fix to its tutor-authority guard. The case is in the frontmatter.

**Closed 2026-12-14:** both now have passing tests (see the addendum on 22-12 truths 1 and 2).

Beyond these, the operator's report also carries:
- demo re-runs the showcase (P22-E2 item 5);
- the two `.env.example` settings (P22-E3);
- P22-E1 item 11's segregation-of-duties question.

## Gaps summary

All 8 gaps from the initial verification are closed test-first:
- gaps 1 to 4 in `bbff756b9`..`5478f45a0`;
- gaps 5 to 8 in `2484db3ac`..`009cb7023`.

The common root of gaps 1 to 3 is fixed: every reader that still carried decision 8's table now reads the Admin's appetite. The acts and the residual review read the appetite in force. The decide and approve split reads the open round's snapshot. I found no regression against SC1 to SC4 or AGENTS.md's non-negotiables.

There is one new finding, at INFO severity: an unreachable branch shape in `request-lifecycle.ts`. It is not a gap. What remains is human: the operator's UAT items and the 2 LMS-owned behaviour-unverified truths.

## Addendum, 2026-12-14: ADMIN-05 closed

The CSRM v2.0 milestone audit found that this report accepts the carried Information Asset owner without naming its requirement, ADMIN-05. This addendum records the closure. This closure changes neither the score nor the status (`human_needed`).

**ADMIN-05 is SATISFIED.** Phase 10 verified everything except criterion 1's asset half (`10-VERIFICATION.md`). Plans 22-08 and 22-30 deliver that half:

| Part | Evidence |
|---|---|
| Contract-gap record | `docs/contract-gaps/phase-22-lists-risk-types-and-asset-owner.md`, "The Information Asset Owner", approved by the pilot on 2026-12-06 |
| Strapi serves and stores the owner | `administration-admin-role.integration`: the Admin sets, reads and clears the owner, an analyst reads it by name on the detail and the list, each change is recorded, and an ineligible person is refused with nothing written |
| The web shows the owner by name | `administration-workflow.test.tsx`: the form's person picker, the list's Owner column and the phone cards; the id is never shown |
| The export names the owner | `administration.unit` and `export-vocabulary.unit`: Owner follows Name, read-only |

- **Run on 2026-12-14**, in a clean clone at `5d1df91e6` with the uncommitted milestone-audit fixes: the five related Strapi test files 135/135, and the web administration tests 192/192.
- **Criticality columns:** only Information Systems have a business criticality. The asset list shows Classification beside Owner, as 22-UI-SPEC §4.3 specifies.
- **Not covered:** no browser test sets an asset owner.

## Addendum, 2026-12-14: 22-12 truths 1 and 2 verified

The report above leaves these two truths behaviour-unverified, because their tests timed out in fixture setup (P22-E6, LMS-owned). They no longer time out, and both pass. The score becomes **197/197** (183 of 183 plan truths), and the frontmatter is updated. The sections above keep the result as first reported.

| Truth | Passing test in `role-holders.integration` |
|---|---|
| 22-12 truth 2 (ruling 19): a user holding only another application's roles is never listed or counted, and a mixed holder shows only CSRM roles | "ruling 19 (P22-E1 item 3): a user holding only lms's Parent or iam's role is in no list, filter or count; a mixed holder shows only CSRM roles" |
| 22-12 truth 1 (C-W7): a role granted before recording reads "since before {date}" | "a role granted before recording (no role-assignment row) reads sinceBefore, the earliest recorded grant's instant (C-W7)" |

- **Runs:** both passed in the full SQLite suite at `a1216562a`. The whole file passed again on 2026-12-14, 11/11, in a clean clone at `5d1df91e6` with the uncommitted milestone-audit fixes.
- **Status stays `human_needed`:** the six human items above are still for the operator's UAT.

---

_Verified: 2026-12-12T17:25:34Z (re-verification; initial 2026-12-12T16:24:31Z)_
_Verifier: Claude (gsd-verifier)_
