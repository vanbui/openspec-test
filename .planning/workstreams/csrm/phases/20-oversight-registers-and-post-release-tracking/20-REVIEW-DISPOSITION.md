---
phase: 20
review: 20-REVIEW.md
review_commit: b7b2ab07
review_recorded: 35931384
date: 2026-12-02
rulings: the pilot's rulings on 20-REVIEW (2026-12-02), 1 to 13
total: 125
fixed: 79
fixed_test_only: 35
rejected: 0
deferred: 6
accepted: 4
closed_by_ruling: 1
routed_to_amendment: 0
in_part_routed_to_amendment: 6
in_part_rejected: 2
in_part_deferred: 1
open: 0
amendment: docs/contract-gaps/phase-20-followup-amendment.md (OPEN, placed at Phase 21's plan check)
status: complete
---

# Phase 20 code review disposition

The post-execution pass dispositioned Phase 20's code review (`20-REVIEW.md`, recorded in `35931384`): 7 Critical, 65 Warnings and 53 Info, from eight lanes (BT, BA, BX, WT, WR, WA, WC, E2E). Every Critical is fixed. Each finding is counted once below, under its main disposition. Where part of a finding went another way, the row names both parts, and the frontmatter's `in_part_*` counts list those parts.

The fixes ran in eight fixer passes, one at a time: **W2, W1, BE1, BE2, E, F1, F2, F3**. W2 to E worked the review. F1 to F3 worked the pilot's rulings of 2026-12-02. Each pass's return is in the worker's scratchpad (`$S/20-post/fix-<ID>-return.md`).

| Pass | Range | Commits | Scope |
|---|---|---|---|
| **W2** | `35931384..3f04f626` | 17 | Web reports, filters and the suggestion field: WA-01, WA-04 + WC-01, WA-08, WA-09, WA-12, WA-13 (part), WA-14 (part), WA-16, WC-03, WC-05, WC-08. WA-05 and WA-07 raised for the pilot |
| **W1** | `3f04f626..6fcb1714` | 38 | Web treatment, my-risks, risks and history: WR-01, WR-03 to WR-07, WR-09, WR-10, WT-03 to WT-10, WT-12 (part), WT-13 to WT-17, WT-19, WT-21 to WT-23, WC-02 (with WT-09), WC-04, WC-07, WC-09, WC-10 |
| **BE1** | `6fcb1714..294facc2` | 17 | The treatment backend: BT-01 to BT-05, BT-10, BT-20, WT-01, WT-02 (web), WR-02, BA-02 + BX-01, BA-03, BA-11, BX-11, BX-12 |
| **BE2** | `294facc2..dff8075d` | 23 | Reminders, email, lists, exports, policy and records: BT-06 to BT-09, BT-12 to BT-19, WA-02, WA-03, WA-06, WA-10, BA-01, BA-04 to BA-07, BA-09, BA-12 (part), BX-03 to BX-05, BX-08, BX-16, BX-17. The return says 24 commits; git counts 23 in the range |
| **E** | `dff8075d..04de2a42` | 11 | The Playwright specs: E2E-01 to E2E-08, E2E-11, E2E-14 to E2E-16 |
| (worker) | `04de2a42..015f3e70` | 2 | The follow-up amendment record opened (`2a2bd094`), then lms's generated mirror named in it (`015f3e70`) |
| **F1** | interleaved in `015f3e70..156adcb2` | 12 | Ruling 1 (WA-05), ruling 4 (BT-03 i and ii), ruling 6 (WT-02 parity), ruling 12's backend tests (BX-02, BX-06, BX-07, BX-09, BX-10, BX-13 to BX-15) |
| **F2** | interleaved in `015f3e70..156adcb2` | 13 | Ruling 2 (WA-07), ruling 3 (WA-13), ruling 9 (BT-09's §9.1), ruling 11 (WT-11's three parts), ruling 13 (the release baseline). `2fb0c014` holds only a file deletion; `4cc0dfb6` holds the rest of that change and says so |
| **F3** | `156adcb2..f2a94de0` | 3 | Ruling 12's e2e tests: E2E-09, E2E-10, E2E-13 (the config pin rejected) |

The ranges hold 136 commits (`git log --oneline 35931384..HEAD | wc -l`). F1 and F2 shared `015f3e70..156adcb2` (25 commits): F1's are `e696de53`, `6ddb83fb`, `82cf9010`, `464618af`, `4d3dffcc`, `7e26c45d`, `2b953586`, `a26ab163`, `b0669cb0`, `31dc608f`, `26b28af1` and `156adcb2`, and the other 13 are F2's.

**What did not change.** `git diff --name-only 35931384..HEAD -- docs/references apps/csrm/playwright.config.ts` is empty. The specification, both catalogues and the Playwright config are unchanged. Every contract item the review raised is routed to the open amendment record, below.

**How each pass validated** (from the returns; this record ran no suite):
- **W2, W1:** the full web suite, `tsc`, lint and the semantic-style check, each `EXIT=0`. No Strapi, no Playwright, no route bytes.
- **BE1:** a targeted Strapi run, 470/470. The web suite passed (355 files, 10,048 tests).
- **BE2:** a 34-file Strapi run, 789 of 790. The one failure was test-side (BX-05's picker path), fixed in `95298f17` and re-run green.
- **E:** both specs at `04de2a42`, 7 passed, 0 flaky.
- **F1:** a 22-file Strapi run at `156adcb2`, 578/578.
- **F2:** the full web suite (358 files, 10,085 tests), `tsc` (app and e2e) and lint, each `EXIT=0`.
- **F3:** both specs at `f2a94de0`, 7 passed, 0 flaky.
- Every test-only fix in BE1, BE2, E, F1 and F3 was shown failing under a local product mutation that was never committed, except where the row says no mutation was possible.

**Still owed to the gate:** route bytes (W1, W2 and F2 measured none), and the full Strapi and Playwright suites on the final commit.

## Counts

| Disposition | Critical | Warning | Info | Total |
|---|---|---|---|---|
| Fixed (code or record, test-first where behaviour changed) | 7 | 43 | 29 | 79 |
| Fixed, test-only | 0 | 21 | 14 | 35 |
| Rejected | 0 | 0 | 0 | 0 |
| Deferred | 0 | 0 | 6 | 6 |
| Accepted | 0 | 0 | 4 | 4 |
| Closed by ruling | 0 | 1 | 0 | 1 |
| Routed to the amendment (whole finding) | 0 | 0 | 0 | 0 |
| **Total** | **7** | **65** | **53** | **125** |

**Parts that went another way:**
- **Routed to the amendment, in part (6):** WA-05 (option a), WA-07 (option a), BT-03 (nullable `base.completedAt`), WT-02 (serving the reviewer), BA-12 (the catalogue wording) and WT-12 (the unserved fields).
- **Rejected, in part (2):**
  - WT-23 part 3: 20-21's recorded executor decision 5.
  - E2E-13's config pin: `playwright.config.ts` is an lms fixed input. E2E-07's origin half goes with it.
- **Deferred, in part (1):** WA-14's merge of the five assessment-type label maps and the two chip builders.

**Deferred (6):** BA-10, WT-18, WT-20, WR-08 and WC-06 under ruling 12, and WA-11, which no pass took up and no ruling names (flagged below).

## Every finding

Evidence: RED and GREEN SHAs and the test that proves the fix, or the reason, or the ruling. "Test-only" means the RED commit is the fix. Paired findings are fixed by the same commits and name each other.

### Lane BT

| ID | Severity | Disposition | Evidence |
|---|---|---|---|
| BT-01 | Critical | fixed | RED `f5e00508`, GREEN `95bdc607`. treatment-acts.integration › "BT-01: a tracked treatment whose only date is its target date moves it, the served governing date being the base" |
| BT-02 | Warning | fixed | RED `3815b990`, `f55ddb18`, GREEN `a6ed2864`. risk-people.unit's two "record 1: 404, 403, 400, 409" tests; my-risks.integration › "BT-02: a reader without a part on a risk before release is 403 NOT_RISK_PERSON…". The 409-internal order is confirmed by ruling 7 |
| BT-03 | Warning | fixed; nullable base routed | RED `f5e00508` (backend), `ced7aa91` (web), GREEN `65bf576e`. treatment-acts.integration › "BT-03: an earlier release stored Complete without completion facts is offered reopening…"; tracking-panel.test › "reopens an earlier release stored Complete…". Ruling 4's conditions: (i) test-only `464618af`, treatment-acts.integration › "BT-03 (pilot ruling 4): the reopening base is ignored only when no completion is stored…"; (ii) the sentinel comment `e696de53`. A nullable `base.completedAt` is routed (amendment item 3) |
| BT-04 | Warning | fixed | RED `f5e00508`, GREEN `95bdc607`. treatment-acts.integration › "BT-04: a person who is the executive approver and the treatment owner acts in the treatment owner's part". Ruling 5 keeps the analyst-with-part act table unchanged |
| BT-05 | Warning | fixed | RED `40ebcaf8`, GREEN `a6ed2864`. analyst-acts.integration › "BT-05: a risk withdrawn before its assessment's release takes no analyst act…", plus unit tests in the GREEN |
| BT-06 | Warning | fixed | RED `20cb1445`, GREEN `b95811ee`. reminder-run.integration › "BT-06: a decision that became pending today waits from today…" |
| BT-07 | Warning | fixed | RED `20cb1445`, GREEN `b95811ee`. reminder-run.integration › "BT-07: a Moderate acceptance whose risk owner is inactive reminds its eligible executive approver…" |
| BT-08 | Warning | fixed | RED `20cb1445`, GREEN `b95811ee`. reminder-run.integration › "BT-08: an assessment whose request has no assignee reminds its releasing analyst…" |
| BT-09 | Warning | fixed (with WA-03) | RED `cdc0885b`, GREEN `276c9820`. my-risks.integration › "BT-09: the summary's needsYou equals the needs-you list's total, a pending decision counted in both". §9.1 amended under ruling 9 (`b0d9f153`). Pairs with WA-03 |
| BT-10 | Warning | fixed | RED `f55ddb18`, GREEN `65bf576e`. my-risks.integration › "BT-10: the owner read serves the newest 200 progress notes, oldest first…" |
| BT-11 | Warning | closed by ruling | The operator's ruling RC2-B1: a stub provider outside development is a boot warning. No code change |
| BT-12 | Warning | fixed | RED `bb1fe2c6`, GREEN `ab319d8b`. email-delivery.integration › "BT-12: the send-time readability check reads one notification…" |
| BT-13 | Warning | fixed | RED `20cb1445`, GREEN `b95811ee`. reminder-run.integration › "BT-13: the run re-derives a risk's reminders under the request lock and then the risk's row lock" |
| BT-14 | Info | fixed | RED `bb1fe2c6`, GREEN `ab319d8b`. email-delivery.integration › "a failed send records the mailer's closed error…" and "a throwing transport is MAIL_PROVIDER_FAILED…" |
| BT-15 | Info | fixed | RED `20cb1445`, GREEN `b95811ee`. reminder-run.unit (new) › both "BT-15: …" tests |
| BT-16 | Info | fixed | RED `cdc0885b`, GREEN `276c9820`. my-risks.integration › "BT-16: each population read of My risks is ordered by the risk's row id before its bound" |
| BT-17 | Info | fixed (with WA-06) | RED `fd098efd`, GREEN `e38a939a`. exports.integration › "BT-17: an export filtered to no assessment type names it Not set on its About sheet…". Pairs with WA-06 |
| BT-18 | Info | fixed (record; with BA-05) | Docs `f7619125`: record 2 gains a dated amendment under "The Run". It names 20-14's executor decision 2 (`8d9dce0a`) as pending the pilot, and states the residual. Pairs with BA-05 |
| BT-19 | Info | fixed | RED `20cb1445`, GREEN `b95811ee`. reminder-run.integration › "BT-19: a risk whose request has left a released status is passed by…" |
| BT-20 | Info | fixed | RED `a49f20ce`, GREEN `7482cacd`. release-baseline.unit › "BT-20: every post-release risk writer writes the risk through the one allowlisted writer" |

### Lane BA

| ID | Severity | Disposition | Evidence |
|---|---|---|---|
| BA-01 | Warning | fixed | RED `fff4f486`, GREEN `d889b78a`. reference-usage.integration › "BA-01: a control's Used in figure by status counts its own implementations in that status…" |
| BA-02 | Warning | fixed, test-only (with BX-01) | `f5e00508`. treatment-acts.integration's risk-owner and Security Analyst progress, completion and reopening tests. The matrix rows now cite them. Shown failing with `worker` mutated to the treatment owner alone. Pairs with BX-01 |
| BA-03 | Warning | fixed | RED `b6582bf0`, GREEN `f7b7e679`. treatment-evidence.integration › "BA-03: refusals follow 404, 403, 400, 409…" |
| BA-04 | Warning | fixed | RED `de04f4f2`, GREEN `e38a939a`. review-queue-buckets.integration › "the queue and the analyst assessment list filter by …" (SCOPE_LIST_DIVISION_NOT_TRIMMED, SCOPE_LIST_BOTH_NOT_TRIMMED, the export). Partly covers WA-15 |
| BA-05 | Warning | fixed (record; with BT-18) | Docs `f7619125`, as BT-18. Pairs with BT-18 |
| BA-06 | Warning | fixed (record) | Docs `dff8075d`: R-08-37 gains a "Phase 20 code review" entry for `exemptionDateSql`'s branches, `EXEMPTED_SQL`, `dialectOf`'s client names and 20-15's send-claim statement |
| BA-07 | Info | fixed (record) | Docs `82dc2ba3`: record 1 reads `{ data: { removed: … } }` |
| BA-08 | Info | accepted | Parity holds (the worker's decision). No code change |
| BA-09 | Info | fixed | RED `73356dac`, GREEN `880c02a7`. treatment-reminders-seed.integration and analyst-insights-seed.integration › the two "BA-09: a later start resets every post-release field…" tests |
| BA-10 | Info | deferred | Ruling 12: a quality refactor (duplicated policy literals and leftover casts), no behaviour at stake |
| BA-11 | Info | fixed | RED `b6582bf0`, GREEN `f7b7e679`. treatment-evidence.integration › "BA-11: an uploader who now holds only a control owner's part reads their file without Remove…" |
| BA-12 | Info | fixed (scan cut); wording routed | The cut: RED `72b7dd85`, GREEN `162cfbd5`, request-suggestions.integration › "BA-12: past the scan bound a value on the newest request is still suggested". Ruling 8 confirms "raised" as the scope. The catalogue's wording is routed (amendment item 5) |

### Lane BX

| ID | Severity | Disposition | Evidence |
|---|---|---|---|
| BX-01 | Warning | fixed, test-only (with BA-02) | `f5e00508`, as BA-02. Pairs with BA-02 |
| BX-02 | Warning | fixed, test-only | F1, `7e26c45d` (ruling 12). analyst-acts.integration's four and decision-review.integration's two "BX-02: …" tests. Mutations: OWN_REQUEST_OPEN_CLOSE: 200 and INACTIVE_APPROVER: 403 |
| BX-03 | Warning | fixed | RED `efca6fc7`, GREEN `877822f7`. authorization-policy.unit's widened base loop and the service-identity family test. Ruling 10 confirms the sentences |
| BX-04 | Warning | fixed, test-only (with WA-10) | `a9966fb4`. analyst-reports.integration › "BX-04, WA-10: every typed row counts its own releases and risks…". Mutation: TYPE_ROW_EMPTY_Project |
| BX-05 | Warning | fixed, test-only | `fff4f486`, follow-up `95298f17`. reference-usage.integration › "the administration lists carry each row's usage…". Mutation: SELECTOR_STATUS 403 |
| BX-06 | Warning | fixed, test-only | F1, `2b953586` (ruling 12). treatment-evidence.integration's three "BX-06: …" tests. Mutations: REFUSED_DOWNLOAD_SENT_THE_BYTES, LIFETIME: 201, INFECTED_BYTES_KEPT |
| BX-07 | Warning | fixed, test-only | F1, `a26ab163` (ruling 12). reminder-run.integration's five "BX-07: …" tests: repeats, concurrency, closure, the act's evaluation, assessment-review-due. Six mutations |
| BX-08 | Warning | fixed, test-only | `bb1fe2c6`. email-delivery.integration › "BX-08: a claimed reminder is not sent while its transaction is open…". Mutation: A_SEND_WAS_STARTED_INSIDE_THE_TRANSACTION |
| BX-09 | Warning | fixed, test-only | F1, `31dc608f` (ruling 12). phase20-notifications: the release tells the decided owner. Mutation: RELEASE_DID_NOT_TELL_THE_DECIDED_TREATMENT_OWNER. One documented bypass is kept (a past resolve date) |
| BX-10 | Warning | fixed, test-only | F1, `26b28af1` (ruling 12). my-risks.integration › "BX-10: the list's filters and sorts, a risk before release from the gate on, and a review due counted in needsYou" |
| BX-11 | Warning | fixed, test-only | `ffd00f43`. decision-review.integration's exception-renewal and not-confirming tests, each shown failing under its own mutation |
| BX-12 | Warning | fixed, test-only | `294facc2`. my-risks.integration › "Maya gets the fabricated id's 404, status and body, on every owner read, act, evidence and history route" (12 routes) |
| BX-13 | Info | fixed, test-only | F1, `156adcb2` (ruling 12). contract-catalogue.integration › "BX-13: …", with `phase20-contract-after.json`. Mutations: PHASE20_AFTER_IMAGE_CHANGED, PHASE20_CLOSE_RISK_MOVED_BOOTSTRAP |
| BX-14 | Info | fixed, test-only | F1, `b0669cb0` (ruling 12). A per-process capture root. Mutation: THE_HARNESS_SHARES_THE_BACKEND_MAILBOX |
| BX-15 | Info | fixed, test-only | F1, `26b28af1` (ruling 12). The wall-clock check is now a diagnostic, and the query bound is still asserted. No mutation shows a removed flake |
| BX-16 | Info | fixed, test-only | `bb1fe2c6`. email-delivery.integration › "a treatment due in five days is one plain-text email…". Mutation: A_FORBIDDEN_VALUE_IN_THE_EMAIL |
| BX-17 | Info | fixed, test-only | `fd098efd`. exports.integration › "risk-register: Authority and Decision review…". Mutation: REGISTER_AUTHORITY_WORDS |

### Lane WT

| ID | Severity | Disposition | Evidence |
|---|---|---|---|
| WT-01 | Critical | fixed | Backend: RED `ffd00f43`, GREEN `65bf576e`, decision-review.integration › "WT-01: the owner read serves review-decision to the acceptance's reviewer once the review is open, and to nobody else". Web render: RED `f08a21f2`, GREEN `87d5b54e`, owner-risk-view.test › "shows the acceptance's reviewer the Review acceptance form…" |
| WT-02 | Warning | fixed (display); serving routed | RED `f08a21f2`, GREEN `87d5b54e`. owner-risk-view.test and post-release-panel.test › "names the reviewer the current rating needs…". Ruling 6's parity test is test-only `4d3dffcc` (`decision-reviewer-parity.json`, read by decision-review.unit and `decision-reviewer-parity.test.ts`). Serving `reviewerPart` and `reviewerName` is routed (amendment item 4) |
| WT-03 | Warning | fixed | RED `a26ad2f8`, GREEN `ae6f0e49`. owner-risk-view.test › "gives an executive approver or control owner on an open risk a read-only page with no closure lines" |
| WT-04 | Warning | fixed | RED `85f2c9b5` (+`198f18cb`), GREEN `c9e25837`. risk-details.test › "keeps the delivery sheet, its alert and what was typed when the stale base refreshes the detail" |
| WT-05 | Warning | fixed | RED `5d638425`, GREEN `ad5ea81c`. residual-review-sheet.test › "after a stale base, sends the current values read again…" |
| WT-06 | Warning | fixed | RED `b418a494`, GREEN `dce61e07`. tracking-panel.test's three "takes the current facts from a stale…" tests |
| WT-07 | Warning | fixed | RED `65336939`, `5d638425`, `b418a494`, `9e5063e2`, `85f2c9b5`; GREEN `ebda6e4d`, `ad5ea81c`, `dce61e07`, `c991db88`, `c9e25837`. The (WT-07) tests in decision-review, residual-review-sheet, tracking-panel, progress-notes, evidence-section and risk-details |
| WT-08 | Warning | fixed | RED `65336939`, `b418a494`, `85f2c9b5`; GREEN `ebda6e4d`, `dce61e07`, `c9e25837`. The (WT-08) focus-return tests |
| WT-09 | Warning | fixed (with WC-02) | RED `7cc6b9c9`, GREEN `b91f0988`. risk-service.test › "sends a Control or Risk Type search as the list operation's q…"; risk-actions.test; risk-register-page.test › "names the chips by reading the record…". Pairs with WC-02 |
| WT-10 | Warning | fixed | RED `9e5063e2`, GREEN `c991db88`. evidence-section.test's file-state, note-link and multi-file tests; progress-notes.test › "gives each note the anchor the evidence list links to" |
| WT-11 | Warning | fixed (ruling 11) | F2. On this request: RED `876fa07b`, GREEN `d79a2b72`, owner-suggestions.test and treatment-change-sheet.test. Note attachments: RED `940a0eed`, GREEN `8a0ad8b7`, evidence-actions.test and progress-notes.test › "progress notes with files (WT-11)". The completion's `Evidence files (optional)`: RED `a07a3699`, GREEN `2fb0c014` + `4cc0dfb6`, tracking-panel.test › "the completion's evidence files (WT-11)". Ruling 11: built in Phase 20, not deferred |
| WT-12 | Warning | fixed in part; unserved fields routed | RED `a26ad2f8`, GREEN `ae6f0e49`. owner-risk-view.test › "marks an overridden rating with X-57's note… and shows 17.1 §9's Decision block…". The category, Risk Type and mitigation controls are not served, so they are routed (ruling 12; amendment item 6) |
| WT-13 | Warning | fixed | RED `65336939` (+`8b52a5cb`), GREEN `ebda6e4d`. decision-review.test › "names who last confirmed the acceptance, in which part and when…". The analyst side leaves out the approver's part (pending, below) |
| WT-14 | Warning | fixed | RED `65336939`, GREEN `ebda6e4d`. decision-review.test › "words a DECISION_NOT_PERMITTED refusal with the reviewer's name and part" |
| WT-15 | Warning | fixed | RED `5d638425`, GREEN `ad5ea81c`. residual-review-sheet.test › "never claims there is no executive approver where the detail can't know it" |
| WT-16 | Info | fixed | RED `a26ad2f8`, GREEN `ae6f0e49`. owner-risk-view.test and post-release-panel.test › "says a risk was accepted only when it was…" |
| WT-17 | Info | fixed | RED `65336939` (+`8b52a5cb`), GREEN `ebda6e4d`. decision-review.test › "uses the primary button for Don't confirm acceptance…" |
| WT-18 | Info | deferred | Ruling 12: moving business rules out of JSX is a refactor across the treatment views. Nothing is broken |
| WT-19 | Info | fixed | RED `d763f1c0`, GREEN `9d3a10aa`, `6fc647df` (+`2f835053`). treatment-revalidation.test: every act revalidates both pages and both lists; a refused act revalidates nothing |
| WT-20 | Info | deferred | Ruling 12: the analyst notes read's 500-row bound and its part label wait for a later pass |
| WT-21 | Info | fixed | RED `7cc6b9c9`, GREEN `b91f0988`. risk-register-chips.test: `none` reads `Not provided` |
| WT-22 | Info | fixed | RED `5d37c761`, GREEN `6411f052`. my-risks-list.test › "shows a review due within its lead, on its date or after it as the urgency badge…" |
| WT-23 | Info | parts 1 and 2 fixed; part 3 rejected | RED `b418a494`, `56b387e6`, GREEN `dce61e07`, `526c3d23`. tracking-panel.test › "opens a plan or date change without a person search…"; evidence-service.test › "answers each read and act with a normalized failure…". Part 3 (the status-family import on the register's first load) is rejected: it is 20-21's recorded executor decision 5 |

### Lane WR

| ID | Severity | Disposition | Evidence |
|---|---|---|---|
| WR-01 | Critical | fixed | RED `8d6d8f41`, GREEN `8d99b311`. risk-curation-domain.test › "names the governing date a status-derived row is served with in Became overdue…" |
| WR-02 | Critical | fixed | RED `ffd00f43`, GREEN `71a9fc35`. decision-review.integration › "WR-02: an exception's renewal records its exemption review date's move on the decision-reviewed row…". The GREEN also rebuilds the web fixture from the writer's shape (WR-05) |
| WR-03 | Warning | fixed | RED `414f9cb4`, GREEN `1a7c6030`. risk-history-sheet.test › "names no role for a baseline written by a person the reader can't see…". Ruling 13 (`62cbbb09`) later made every release baseline name no one |
| WR-04 | Warning | fixed, test-only | `57c336ce`. risk-register.test › "saves a new view, and a deleted view again through Undo, under the register's own view key (WR-04)". Two local mutations made it fail |
| WR-05 | Info | fixed, test-only | `8d6d8f41` and `414f9cb4` (the status-derived row, the evidence shape, the part-less baseline), with the `decision-reviewed` fixture rebuilt in WR-02's `71a9fc35` |
| WR-06 | Info | fixed | RED `43312fec`, GREEN `541ba607`. risk-curation-domain.test › "reads a treatment change with no field it names generically…" |
| WR-07 | Info | fixed | RED `43312fec`, GREEN `541ba607`. risk-curation-domain.test › "falls back to the progress icon for a stored value that is an inherited object key" |
| WR-08 | Info | deferred | Ruling 12: two `RiskHistorySource` types is a naming clean-up |
| WR-09 | Info | fixed | RED `414f9cb4`, GREEN `1a7c6030`. risk-history-sheet.test › "tells the risk's people that changes before release aren't shown…" |
| WR-10 | Info | fixed | `78fdcd5a`: the formatter is built on first use. There is no RED because behaviour is unchanged; the 59 domain tests pass |

### Lane WA

| ID | Severity | Disposition | Evidence |
|---|---|---|---|
| WA-01 | Critical | fixed | RED `322484cc`, GREEN `09169e08`. report-views.test › "carries the active scope filters on every link of the filtered %s report (WA-01)" |
| WA-02 | Critical | fixed | RED `fff4f486`, GREEN `d889b78a`. reference-usage.integration › "the administration lists carry each row's usage…" (ADMIN_LIST_OPEN_RISKS_NOT_THE_RELEASED_OPEN_REGISTER) |
| WA-03 | Critical | fixed (with BT-09) | RED `cdc0885b`, GREEN `276c9820`, as BT-09. The web reads `needsYou`, so no web change. Pairs with BT-09 |
| WA-04 | Warning | fixed (with WC-01) | RED `23d940eb`, GREEN `cc6a1680`. export-actions.test › "sends the scope filters of the filtered %s report (WA-04, WC-01)"; reports-pages.test › "exports a filtered report with its scope filters and their chips". Two loose ends are pending (below). Pairs with WC-01 |
| WA-05 | Warning | fixed (ruling 1, option b); option (a) routed | F1. RED `6ddb83fb`, GREEN `82cf9010`. analyst-reports.integration › "WA-05: an acceptance not confirmed at its review still counts in Accepted…"; analyst-dashboard.integration › "WA-05: … the Home's accepted figure…". **Reverses 20-11's executor decision 4.** Option (a) is amendment item 1 |
| WA-06 | Warning | fixed (with BT-17) | RED `fd098efd`, GREEN `e38a939a`, as BT-17. Pairs with BT-17 |
| WA-07 | Warning | fixed (ruling 2, option b); option (a) routed | F2. RED `0f85982b`, GREEN `02116c87`. analyst-dashboard-presentation.test › "keeps the server order…" (`No target date`); analyst-dashboard.test. UI-SPEC amendment `b0d9f153`. Option (a) is amendment item 2 |
| WA-08 | Warning | fixed | RED `8f465689`, GREEN `399a0e99`. assessment-list.test › "keeps the focus and the typed text in Business unit when Division's filter arrives (WA-08)"; risk-register.test |
| WA-09 | Warning | fixed | RED `c76b0e0c`, GREEN `34eb8bfb`. contract-response-parity.test › "registers every feature module that exports a responseParserModule (WA-09)" and "registers the four reference usage parsers…" |
| WA-10 | Warning | fixed | RED `a9966fb4`, GREEN `3e99a9ec`. analyst-reports.integration › "BX-04, WA-10: …" (THROUGHPUT_TYPE_FILTER_DOES_NOT_NARROW_THE_OTHER_ROWS). Its test is BX-04's |
| WA-11 | Info | deferred | No pass took it up (BE2 skipped it for scope), and no ruling names it. The Home note's total still adds the first 25 needs-you rows. Flagged below |
| WA-12 | Info | fixed | RED `6d1f814c`, `8f465689`, GREEN `69aa795d`, `399a0e99`. suggestion-field.test › "reports the value chosen with the pointer or with Enter", and the three rows' "applies the Division chosen…" tests |
| WA-13 | Info | fixed (W2, then ruling 3) | W2: RED `1a8fd0fe`, GREEN `7a4a7ed0`, docs `671f918c`. report-views.test › "places the filter row before the as-at line and the Summary" and the focus-ring test. F2 (ruling 3): RED `0f85982b`, GREEN `02116c87`, `Treatments due`'s resolve-date sentence; `Your own work` unchanged; UI-SPEC amendment `b0d9f153` |
| WA-14 | Info | fixed in part; rest deferred | Docs `3f04f626` moves the misplaced scope-filter comment. Merging the five label maps and two chip builders is deferred (ruling 12, WA-14 part): a refactor across five modules |
| WA-15 | Info | accepted (disclosed) | The worker's decision: disclosed, and partly covered by BA-04's trim and case-fold predicate. The SQLite ASCII-only `LOWER()` against JS `toLowerCase()` stays disclosed |
| WA-16 | Info | fixed | RED `b72e50bd`, GREEN `d2befc72`. own-requests-panel.test › "keeps My risks and treatments under the requests' error" |

### Lane WC

| ID | Severity | Disposition | Evidence |
|---|---|---|---|
| WC-01 | Warning | fixed (with WA-04) | RED `23d940eb`, GREEN `cc6a1680`, as WA-04. Pairs with WA-04 |
| WC-02 | Warning | fixed (with WT-09) | RED `7cc6b9c9`, GREEN `b91f0988`, as WT-09. Pairs with WT-09 |
| WC-03 | Warning | fixed | RED `6d1f814c`, GREEN `69aa795d`. suggestion-field.test › "closes only its list on Escape, keeping the popover open and the text" |
| WC-04 | Warning | fixed | RED `42a7b78a`, GREEN `11df9341`. owner-risk-page.test › "is the error state for a failed read" presses `Try again` |
| WC-05 | Warning | fixed, test-only | `5ee82e5f`. interface-copy-guard.test runs on the five post-release modules, `usage-panel.tsx` and `suggestion-field.tsx`. A local mutation confirmed it |
| WC-06 | Info | deferred | Ruling 12: splitting Used in's client module is a bundle refinement |
| WC-07 | Info | fixed | `a42ae6ad` (compile-time). A local mutation failed `tsc` with TS2322 |
| WC-08 | Info | fixed | RED `6d1f814c`, GREEN `69aa795d`. suggestion-field.test › "sends no request when focus leaves before the debounce ends" |
| WC-09 | Info | fixed | `11df9341`. Behaviour is identical, so no RED is possible; the existing 404 and `notFound()` tests pin it |
| WC-10 | Info | fixed | RED `0a2daf19`, GREEN `639c2fcb`, `6fcb1714`. my-risks-list.test › "are the one list the loading skeleton draws too" |
| WC-11 | Info | accepted | Ruling 12: 20-20's textbox decision stands |

### Lane E2E

| ID | Severity | Disposition | Evidence |
|---|---|---|---|
| E2E-01 | Warning | fixed, test-only | `160deecc`. `expectReadsAsFabricated` takes the expected status. Mutation: PD20-07's `decision_reviews` expected 404, received 403 |
| E2E-02 | Warning | fixed, test-only | `45f35e14`. SC6's seven Riley calls compare status and body with fabricated ids. Mutation: SC6 failed on the body |
| E2E-03 | Warning | fixed, test-only | `f5f875fb`. The assertion that could never fail is gone; PD20-07 searches Maya's own list. No mutation: no simple leak to plant |
| E2E-04 | Warning | fixed, test-only | `5ff8aec9`. PD20-01 asserts 200 and the treated risk. Mutation: a wrong path failed at "PD20-01 … is served" |
| E2E-05 | Warning | fixed, test-only | `62316054`. Each history label matches one entry and its full attribution line. Mutation: `by CSRM` failed PD20-06. Ruling 13 then pinned the baseline as the instant alone (`4d9e328f`) |
| E2E-06 | Warning | fixed, test-only | `b0f67138` (with E2E-11). SC5 asserts its preconditions; SC6 counts one new row and one new file id. No mutation: a retry can't be staged in one run |
| E2E-07 | Warning | fixed, test-only; origin pin rejected | `04de2a42`. SC5 requires `/app/my-risks/{dueId}#treatment`. Mutation: a swapped id failed it. Pinning `CSRM_WEB_PUBLIC_ORIGIN` is rejected with E2E-13's config pin |
| E2E-08 | Info | fixed, test-only | `3211441a`. Each view's total is above 0 before its rows are read. Mutation: BAU matching nothing failed SC1 |
| E2E-09 | Info | fixed, test-only | F3, `7ed32f55` (ruling 12). SC5's and SC6's dates are read from the fixture as dated at Strapi start. Mutations M2 (old SC5 times out at a midnight) and M4 (date +1) |
| E2E-10 | Info | fixed, test-only | F3, `a41b1072` (ruling 12). New PD20-02b probes while In progress and open, then PD20-07 again once closed. Mutation: the old journey passed, the new one fails at PD20-02b |
| E2E-11 | Info | fixed, test-only | `b0f67138` (with E2E-06). SC6 chooses the file through the `filechooser` once hydrated. No mutation |
| E2E-12 | Info | accepted | The worker's decision: the grant refusal is the point |
| E2E-13 | Info | fixed, test-only; config pin rejected | F3, `f2a94de0` (ruling 12). `expectCaptureWiring`, `expectCaptureIdentity`, MAIL_CAPTURE_EMPTY and exactly one message since `since`. Mutations M5 (`lms` context) and M3 (non-test sender). Pinning the provider, origin and sender in `playwright.config.ts` is rejected: it is an lms fixed input (see the harness note) |
| E2E-14 | Info | fixed, test-only | `51c45b05`. `GuardedRecords.trackedRiskNumber`, with Maya's quick find. No realistic leak to plant |
| E2E-15 | Info | fixed, test-only | `65804797`. PD20-05 waits for one of two exclusive locators; My own work is pressed until expanded. `navigation-and-home.spec.ts` was typechecked and linted, not run |
| E2E-16 | Info | fixed, test-only | `15639cf5`. `expectApiRefusals` throws when the tracking stage has no probe. A programming guard, so no mutation |

## The pilot's rulings

The pilot ruled on 2026-12-02, as relayed to the worker (`$S/20-post/pilot-rulings-review.md`).

1. **WA-05, option (b). This is a REVERSAL of 20-11's executor decision 4.** The Accepted figures count what their link lists. 20-11 excluded acceptances that were not confirmed from the counts, and left the link on `treatmentAction=Accept` as decision 4, so the two disagreed. The basis is X-10's equal totals. An acceptance that was not confirmed is still a stored Accept, and the list shows its review state. Built by F1 (`6ddb83fb`, `82cf9010`). Option (a) goes to the amendment (item 1).
2. **WA-07, option (b).** "No target date" stays on the High and Critical row until the amendment. Built by F2 (`0f85982b`, `02116c87`). Option (a) is amendment item 2.
3. **WA-13.** Approved: "Treatments past their resolve date, or due within {window}, appear here." The "Your own work" description stays. Both are recorded as a dated 20-UI-SPEC amendment (`b0d9f153`).
4. **BT-03.** Accepted on two conditions:
   - (i) a test proves the server ignores `base.completedAt` only when no completion is stored (`464618af`);
   - (ii) a code comment at the sentinel names the ruling and the amendment (`e696de53`).
   The nullable field is amendment item 3.
5. **BT-04.** Confirmed: the act table for an analyst who holds a part is unchanged.
6. **WT-02.** Accepted for display only. The server stays the authority, and a parity test holds the web's `decisionReviewerOf` equal to the backend's rule (`4d3dffcc`). Serving the reviewer is amendment item 4.
7. **The 409 order.** Confirmed:
   - G-11's `ACTOR_IS_*` comes first;
   - for the decision review: RISK_CLOSED, then REVIEW_NOT_APPLICABLE, then REVIEW_AUTHORITY_MISSING, then REVIEW_NOT_DUE.
8. **BA-12.** Confirmed: "raised" is the narrower and safer scope, and the code matches record 1. The catalogue wording is amendment item 5.
9. **§9.1.** Approved as a dated amendment naming BT-09 (`b0d9f153`).
10. **BX-03.** The API refusal sentences are confirmed.
11. **WT-11.** NOT deferred. F2 built it in Phase 20: the "On this request" suggestions, note attachments, and the completion's "Evidence files (optional)".
12. **Test coverage.**
    - Closed in Phase 20: BX-02, BX-06, BX-07, BX-09, BX-10, BX-13, BX-14 and BX-15 by F1; E2E-09, E2E-10 and E2E-13 by F3. E2E-13's config pin is rejected, because `playwright.config.ts` is an lms fixed input.
    - Deferred, each with its reason in the table: WT-18, WT-20, WC-06, WR-08, BA-10 and WA-14 (part). WT-12's unserved fields go to the amendment.
    - WC-11 is accepted (20-20's textbox decision).
13. **The release baseline names no person on any history surface.** It reads "Values at release recorded · {instant}". The stored row keeps its actor. Recorded as a 20-UI-SPEC amendment (`b0d9f153`); F2 built it (`72aef65c`, `62cbbb09`, and PD20-06 in `4d9e328f`).

**The worker's earlier decisions, recorded as given:**
- BT-11 is closed by the operator's ruling RC2-B1.
- BA-08 is accepted, because parity holds.
- E2E-12 is accepted, because the grant refusal is the point.
- WA-15 is disclosed, and partly covered by BA-04.

**Other rulings that bear on the review:**
- P20-E5: the Risks route's budget is 460,000.
- P20-E6: Standard keeps eight columns.
- P20-E7 and P20-E7a: the gate reads csrm's own change set.
- The pilot accepted `720a6330` (the active-risk fix to the operator's `dd34b66b`) and `aeaafd65` (the UI-SPEC status line).

## Executor decisions pending the pilot

The fixers raised these, and no ruling above covers them. One line each, with the fixer named.

- **W2:** WA-04 + WC-01 send the scope filters to the export, but Strapi does not yet write the scope into the export's About sheet. That is a backend change no pass made.
- **W2:** the specification's export `query` description ("only assessment-throughput takes one, period") is now stale. The schema already allows the keys, and the specification was not touched.
- **W1:** WT-16: a released risk with no treatment action now shows nothing under `Treatment`, because no approved line exists. A line would need copy.
- **W1:** WT-10: the evidence field's hint is still the shared `fileFieldHint` ("…more can be added to this request"). It was left because changing it would be new copy.
- **W1:** WT-13: on the register detail, an approver's confirmation reads `Last confirmed by {name} · {date}` with no part, because `RiskDetail` serves no executive approver. This depends on amendment item 4.
- **W1:** WT-23 part 3 is rejected on the strength of 20-21's executor decision 5, which the pilot has not re-ruled.
- **BE1:** BT-05: an analyst act on a withdrawn risk is refused with 409 `RISK_WITHDRAWN`. The reason is in the enum, but the specification's prose for these operations does not list it.
- **BE2:** BT-18 + BA-05: record 2's dated amendment names 20-14's executor decision 2 (`8d9dce0a`, no `nextInvocation()` boot check) as pending the pilot. A rule such as `0 0 31 2 *` never fires and says nothing.
- **BE2:** BT-13: rounds and assessments are re-derived under the request lock only, because their subject spans many risks. A record 2 note for those subjects is optional.
- **BE2:** BT-14: `failed` is now terminal. A legacy row stored `failed` with fewer than 3 attempts is no longer retried (this affects development databases only).
- **BE2:** BA-04: the list resolves the matching request ids first and filters with `$in`. At SQLite's bound-variable limit, that would need a subquery form.
- **BE2:** BA-09: `isExempted` is reset to `false`, not `null`, because every reader tests `=== true`.
- **BE2:** WA-11 was skipped for scope, and no ruling names it. The Requestor Home's note still adds the first 25 needs-you rows.
- **F1:** WA-05: the register row's `accepted` marker still leaves out acceptances that were not confirmed, because ruling 1 covers figures only.
- **F1:** WA-05: the decision review's toast ("`{riskNumber}` no longer counts as accepted…") follows the marker, but the Accepted figures now still count the risk. Is that wording still wanted?
- **F1:** BX-09: the shared fixture's release now tells Jane (the decided treatment owner) `treatment-assigned`, not the risk owner persona. A resolve date on or before today is still written after release, as a documented bypass.
- **F2, decision 1:** the `On this request` group lists only the people each page is already served, never the current treatment owner. A full participant list would need a contract change.
- **F2, decision 2:** the release baseline names no one, `CSRM` included. The label is on its own line and the instant on the next.
- **F2, decision 3:** the completion's files are sent before the form closes. The toast and Undo come after them, and uploaded evidence stays if the completion is undone.
- **F2, decision 4:** the evidence list takes the server's list again whenever the page re-reads it. An optimistic removal is replaced by the server's state.
- **F2, decision 5:** the UI-SPEC amendment is a new `## Worker amendments after the code review (2026-12-02, pilot rulings)` section. The copy-guard mirror was refreshed, which also brought in P20-E6's §6.1 note.

## Routed to docs/contract-gaps/phase-20-followup-amendment.md

The record is OPEN. Nothing in it is approved or implemented. The pilot places it at Phase 21's plan check (G-6). Until then, Phase 20 ships each item's interim behaviour.

| Item | Finding | Interim behaviour in Phase 20 | Proposed change |
|---|---|---|---|
| 1 | WA-05 (option a) | The Accepted figures count what `treatmentAction=Accept` lists (ruling 1) | A register filter value for confirmed acceptances only, with the `Accepted risks` view and the figures linked to it |
| 2 | WA-07 (option a) | `No target date` and the target date on the High and Critical row (ruling 2) | Serve the governing date, `COALESCE(treatmentResolveDate, targetDate)`, on `DashboardRiskRow`, sorted by it |
| 3 | BT-03 | The web sends `1970-01-01T00:00:00.000Z` when no completion is served (ruling 4) | A nullable `base.completedAt` in `TreatmentReopeningRequest` |
| 4 | WT-02 | The web derives the reviewer for display, held equal to Strapi's rule by the parity test (ruling 6) | Serve `reviewerPart` and `reviewerName` on the owner read and the register detail |
| 5 | BA-12 | Suggestions come from the requests the caller raised (ruling 8) | The catalogue's wording reads "the requests the caller raised" in both copies |
| 6 | WT-12 | `Risk details` shows what the owner read serves | Serve the category, Risk Type and mitigation controls on `OwnerRiskRead` |

When it is built, the amendment must regenerate `apps/backend/tests/fixtures/phase20-contract-after.json` (BX-13, generator `$S/20-post/f1/gen-after.js`) in the same commit as its contract change. The bearer count of 129 and iam's and lms's digests stay unchanged.

## Harness note

**For the operator: the Playwright harness is not fully hermetic.** During E2E-13's first mutation run (M1), fixer F3 saw the captured `from` read `sender@example.test`. `expectCaptureWiring` checked in that run that the runner's own environment has no `IDAMBOX_MAIL_FROM`. So a local setting reaches the harness's Strapi and supplies `IDAMBOX_MAIL_FROM`. The likely source is `apps/backend/.env`, which F3 did not read.

- **Effect:** the capture sender depends on the machine. F3's `expectCaptureIdentity` therefore accepts `CSRM_CAPTURE_FROM` or any mailbox on a domain reserved for testing (RFC 2606/6761), not `CSRM_CAPTURE_FROM` alone.
- **Why it isn't pinned:** pinning `IDAMBOX_MAIL_FROM`, `IDAMBOX_MAIL_PROVIDER` or `CSRM_WEB_PUBLIC_ORIGIN` in the Strapi `webServer.env` would change `playwright.config.ts`, which is an lms fixed input. That is the part of E2E-13 (and E2E-07's origin half) that ruling 12 rejects.
- **What the harness does pin:** `NODE_ENV`, `CSRM_ENVIRONMENT` and `CSRM_DEV_IDENTITY`. From those, `readMailConfig` takes `stub`, and the mode is capture. `expectCaptureWiring` fails at once if the runner's `IDAMBOX_MAIL_PROVIDER` is anything other than unset or `stub`.
- **Operator action:** decide whether the shared config should pin these three settings, through lms's own change process, or whether the local `.env` should stop setting the sender for harness runs.
