---
phase: 20-oversight-registers-and-post-release-tracking
verified: 2026-12-02T21:25:24Z
verified_head: 434ee1587
status: passed
score: 173/175 must-haves verified (7/7 roadmap success criteria, SC7 at HEAD in the final gate; 163/164 plan truths, of which 158 verified and 5 passed by the pilot's or operator's recorded rulings; 4/4 derived contract truths). Not counted: the two backstops (20-16 truth 12, 20-23 truth 9), which are human verification items 2 and 1
behavior_unverified: 0
overrides_applied: 5
overrides:
  - must_have: "20-11 truth 4: The reports' and dashboard's accepted counts exclude a risk whose decision review was not confirmed, as the register's marker does (D-17)."
    reason: "Reversed by the pilot's ruling 1 on 20-REVIEW (WA-05, option b): the Accepted figures count what their link `treatmentAction=Accept` lists, so the figure equals its list (X-10). Built test-first by F1 (6ddb83fb RED, 82cf9010 GREEN). Option (a), a confirmed-only filter, is item 1 of docs/contract-gaps/phase-20-followup-amendment.md"
    accepted_by: "the pilot (20-PLAN-CHECK P20-E8, ruling 1; 20-REVIEW-DISPOSITION)"
    accepted_at: "2026-12-02"
  - must_have: "20-14 truth 4: an invalid rule or a job with no next invocation fails boot"
    reason: "20-14 executor decision 2 (8d9dce0a): Strapi schedules cron jobs only after bootstrap returns, so no next invocation exists at registration. An invalid rule still fails boot with ReminderScheduleError. The residual (a valid rule that never fires) is accepted as AR-20-02; BT-18's test proves the shipped default fires within 25 hours (3788d76f). Record 2 carries the dated amendment"
    accepted_by: "the pilot (20-PLAN-CHECK P20-E9 (C); record 2's BT-18 amendment)"
    accepted_at: "2026-12-03"
  - must_have: "20-15 truth 3: a capture or stub transport configured outside Phase 14 D-12's double development key fails boot with MAIL_CAPTURE_NOT_ALLOWED"
    reason: "The operator's ruling on RC2-B1's boot letter (option (a), 2026-11-30; 20-15 executor decision 1): a stub outside development and tests is mode none with one MAIL_CAPTURE_NOT_ALLOWED boot warning, because the committed Compose stack runs the stub with CSRM enabled. No simulated send is recorded as sent. Record 2 amendment 724305cc5; BT-11 closed by this ruling"
    accepted_by: "the operator (record 2, S1-U-1 amendment)"
    accepted_at: "2026-11-30"
  - must_have: "20-19 truth 3: The analyst Home's 'Treatments due' reads 'Tracked treatments past their resolve date or due within 14 days, most overdue first. Released Risks only.' and 'No resolve date'"
    reason: "The pilot's rulings 2 (WA-07, option b: `No target date` stays on the High and Critical row until the amendment's item 2) and 3 (WA-13: 'Treatments past their resolve date, or due within {window}, appear here.'), recorded as a dated 20-UI-SPEC amendment (b0d9f153) and built by F2 (0f85982b RED, 02116c87 GREEN)"
    accepted_by: "the pilot (P20-E8, rulings 2 and 3)"
    accepted_at: "2026-12-02"
  - must_have: "20-23 truth 3: the owner page's History lists 'Values at release recorded', ... each with who and when"
    reason: "The pilot's ruling 13: the release baseline names no person on any history surface and reads 'Values at release recorded · {instant}'; the stored row keeps its actor. Every other entry names its actor by part. Built by F2 (72aef65c, 62cbbb09); the journey's PD20-06 pins the baseline as the instant alone (4d9e328f)"
    accepted_by: "the pilot (P20-E8, ruling 13; 20-UI-SPEC amendment b0d9f153)"
    accepted_at: "2026-12-02"
re_verification:
  previous_status: human_needed
  previous_score: 171/175
  previous_head: baae9dd5f
  gaps_closed: []
  pending_closed:
    - "20-23 truth 8: the phase gate passes (the final gate, EXIT=0 at 434ee1587)"
    - "D4: the phase gate passes at the final commit"
    - "SC7 re-run at HEAD (both journey tests passed in the final gate's Playwright run)"
  gaps_remaining: []
  regressions: []
gaps: []
deferred:
  - truth: "The follow-up amendment's seven contract items: a confirmed-only acceptance filter (WA-05 a), the governing date on the High and Critical row (WA-07 a), a nullable base.completedAt (BT-03), serving reviewerPart and reviewerName (WT-02), the suggestions catalogue wording (BA-12), the owner read's unserved category, Risk Type and mitigation controls (WT-12), and the decision review's earlier reviews toggle (U20-01)"
    addressed_in: "Phase 21's plan check (the pilot's placement)"
    evidence: "docs/contract-gaps/phase-20-followup-amendment.md, Status OPEN: 'The pilot places this record at Phase 21's plan check (G-6). Until then, Phase 20 ships the interim behaviour each item names.' P20-E8 and P20-E9 (A). Each item's interim behaviour is built and tested in Phase 20"
  - truth: "Review findings deferred by ruling 12 as refactors with no behaviour at stake: BA-10, WT-18 (business rules in JSX across the treatment views), WT-20, WR-08, WC-06 and WA-14's label-map merge"
    addressed_in: "No phase named (ruling 12: 'a later pass')"
    evidence: "20-REVIEW-DISPOSITION 'Deferred (6)' and ruling 12. None is a must-have of Phase 20"
behavior_unverified_items: []
human_verification:
  - test: "Open a captured reminder (apps/backend/.tmp/mail, written by the start-up run or P20_SC5) in Outlook and in Gmail, sent through a test relay to the operator's own mailbox"
    expected: "Plain text renders, the subject reads 'CSRM: treatment due {date} - {risk number}', the one link is whole and opens /app/my-risks/{documentId}#treatment after sign-in, and no title, statement, rating or name appears"
    why_human: "Backstop truth 20-23 truth 9 (20-VALIDATION 'Manual-Only Verifications'). Real mail clients; the e2e reads the capture file, not a rendered message"
  - test: "With NVDA (and VoiceOver), on an owner page of a tracked treatment, set In progress, then Mark complete with a statement"
    expected: "The status line, a polite live region, is announced once per act; the Undo toast is announced; focus returns as 20-UI-SPEC §4.2 says"
    why_human: "Backstop truth 20-16 truth 12. The unit tests prove aria-live and focus; speech is not automated"
  - test: "On a staging stack with IDAMBOX_MAIL_PROVIDER=resend, an https CSRM_WEB_PUBLIC_ORIGIN and a real IDAMBOX_MAIL_FROM, let the start-up run send one due-soon reminder to an operator-controlled mailbox"
    expected: "The delivery row records sent with emailSentAt; the email arrives once; a second start sends nothing again; with the provider unset the boot logs the one warning and the row records skipped (not-configured)"
    why_human: "Production email is deployment configuration (NOTIFY-02 criterion 2; D-28 as amended). No suite sends through resend; the harness runs capture mode only (20-VALIDATION manual-only row; record 2)"
  - test: "Run the reminder, email and treatment Strapi suites (reminder-run, email-delivery, treatment-acts, decision-review, risk-people, review-queue-buckets) against PostgreSQL before any PostgreSQL deployment"
    expected: "The ON CONFLICT (reminder_key) DO NOTHING RETURNING claim, the email compare-and-set claim, the correlated ORDER BY ... LIMIT 1 subquery, exemptionDateSql's branches and the lock order behave as on SQLite: one delivery per key under two concurrent runs, one send per delivery"
    why_human: "R-08-37: no suite runs on PostgreSQL; SQLite serialises writers (20-SECURITY R-7; BA-06's R-08-37 entry)"
---

> **Status ruling (2026-12-03, worker, under the pilot's standing instruction for Phase 20):** `passed`. Every gap is closed and the final gate is green at `434ee158`. The four Manual-only checks are recorded as residuals for the operator's UAT in `20-UAT.md`, as Phases 10 to 19 recorded theirs. The verifier's own status was `human_needed`, for those four items only.

# Phase 20: Oversight registers and post-release tracking Verification Report

**Phase goal:** As a risk manager, I want registers by assessment type that stay current after release, and as a risk or treatment owner I want to track each treatment to completion on evidence, so that oversight reflects what is actually being done.
**Mode:** mvp (the goal passes `user-story.validate`'s form).
**Verified:** 2026-12-03 08:25 AEDT (2026-12-02T21:25Z) at HEAD `434ee1587` (branch `csrm`). The first pass was at `baae9dd5f` (2026-12-02T16:34Z). This pass finalises the report on the final gate.
- **What I read:** the code, the tests, the 23 plans, the 22 SUMMARYs, the post-execution records (`20-REVIEW-DISPOSITION.md`, `20-SECURITY.md`, `20-VALIDATION.md`, `20-UI-REVIEW.md`), the pilot's rulings P20-E1 to P20-E10 in `20-PLAN-CHECK.md`, and the logged runs. In this pass I also read the three gate logs, the diff `baae9dd5f..434ee1587`, and the wrapper the gate ran (`$S/23-T3-gate.sh`), which I compared with 20-23 Task 3's `<automated>` block.
- **What I ran:** `gsd-tools verify.artifacts` and `verify.key-links` over all 23 plans (first pass), plus read-only `git` and `grep`.
- **What I did not run:** no build, server, Strapi suite, Playwright, vitest or probe. The operator's brief for this pass said to run none. The final gate's results come from its own log, which is the commands' output, not a SUMMARY's account.

**Status: human_needed.**
- All seven success criteria hold. No truth failed, no artifact is a stub, no key link is unwired, and no debt marker was found.
- The final gate (20-23 Task 3) ended `EXIT=0` at `434ee1587`. Nothing automated is open.
- The status is not `passed` because four checks can only be done by hand (see "Human verification required"). GSD allows `passed` only when that list is empty. The phase now waits only on the operator's UAT of those four items.

**Re-verification:** Yes. This pass closes the items the first pass left pending: 20-23 truth 8, D4, and SC7 at HEAD. The first pass found no gaps, and this pass finds no regressions.

**What changed after the first pass (`git diff --stat baae9dd5f 434ee1587`):**
- `2bada7437`: `REQUIREMENTS.md` (+1, NOTIFY-02's dated amendment to the shared mailer) and `20-13-SUMMARY.md` (+2, a note on the test file's name). These are documents only.
- `1f2889a22`: `apps/csrm/e2e/post-release-tracking.spec.ts` (+69 −14). P20_SC3 and P20_SC5 now hold in a full run's shared database (see SC3 and SC5).
- `434ee1587`: `apps/backend/tests/email-delivery.integration.test.ts` (+112), the Query Engine delivery-row test.
- No product source changed after `baae9dd5f`. The final gate ran at `434ee1587`, so its runs cover every change listed here.

## User Flow Coverage (MVP)

| Step of the story | Expected | Evidence in the codebase | Status |
|---|---|---|---|
| The risk manager opens registers by assessment type | `Project` and `BAU` views on the register; type, division and business unit as columns and filters; the queues, the assessment list, the reports and the Home broken down or filtered by type | `REGISTER_BUILT_IN_VIEWS` (`apps/csrm/src/features/risks/register-views.ts:41-55`: Standard, Project, BAU, Accepted risks). Strapi carries the request's type, division and business unit on each row (`risk-register.ts:508-573`), and the scope filter only narrows (`:662-728`). Report breakdowns: `report-repository.ts:417` (exposure × type), `:527` (throughput × type); the Home's `exposureByAssessmentType` (`dashboard-summary.ts:378,413`). Queue and assessment-list type column and filter: `assessment-list.tsx:63,333,501,614`. `P20_SC1` passed in the final gate | VERIFIED |
| The registers stay current after release | The released assessment stays immutable while its risks change in the register, and every change is in history | One writer, `writeReleasedRiskFields` (`release-baseline-overlay.ts:41`), used by treatment, analyst, decision-review and reminder writers. `withReleasedRiskMutation` writes the baseline before the first change (`release-baseline.ts:160`, `ensureReleaseBaseline` `:128`). Every released reader overlays the baseline: `released-assessment-read.ts`, `risk-workflow.ts:21`, `acceptance-rounds.ts:19`, `assessment-review.ts:29`. The journey's PD20-06 deep-equals the released reads before and after tracking (`risk-owner-journey.spec.ts:1446`) | VERIFIED |
| A risk or treatment owner tracks the treatment | My risks and treatments, scoped by Strapi; progress, notes, evidence, and completion on evidence | `/v1/my_risks*` (`routes/my-risks.ts`), with the population from the risk-person SQL twin (`my-risks-repository.ts:1-30`). The act table is in `risk-people.ts:130-205`: 404 for an unreadable risk first, then the 403 parts, the 400 body, and the 409 states. `parseTreatmentActBody` refuses an empty statement with `TREATMENT_EVIDENCE_REQUIRED` (`treatment-acts.ts:118-137`). The web pages are `/app/my-risks` and `/app/my-risks/{documentId}` | VERIFIED |
| **Outcome:** oversight reflects what is actually being done | One due-state rule everywhere; Overdue set by the server; reminders and escalation; the analyst's residual review and closure as recorded acts | `deriveTreatmentStatus` and `governingTreatmentDate` (`treatment-facts.ts:72-97`) are the one rule. The reminder run writes the status first, then the reminders (`reminder-run.ts`). Escalation goes to the assigned analyst and the risk owner (`reminder-rules.ts:150-155`). Close, reopen and the residual review are in `analyst-acts.ts`. SC7's journey runs this end to end and passed at HEAD in the final gate (1440 in 2.4 m, 375 in 2.3 m) | VERIFIED |

## Goal Achievement

### Roadmap success criteria (the contract)

| # | Success criterion | Status | Evidence |
|---|---|---|---|
| SC1 | The register has "Project" and "BAU" saved views, and the exposure reports break down by type | VERIFIED | **Views:** `register-views.ts:44-45`. Choosing a view writes its filters into the address (`registerQueryOfView`, `:58`). Analysts' saved views use the key `risk-register`, parsed by the register's closed parser (20-10 truth 6). **Breakdowns:** `residualRatingByAssessmentType` and `releasedByAssessmentType` (`report-repository.ts:109-113,417,527`). Under a type filter, only that type's row is filled (WA-10). **Home:** `exposureByAssessmentType`. **Tests:** `P20_SC1` (`post-release-tracking.spec.ts:212`) checks that View: Project and View: BAU hold only their type, and that the Home's and the report's by-type figures equal the register's lists (E2E-08 asserts a non-empty list first). It passed in the final gate (`$S/20-final-gate.log:53559`). `analyst-reports.integration` covers BX-04/WA-10 and WA-05. PD20-05 reaches the risk through the Project view |
| SC2 | The Phase 17.1 treatment moves Not Started → In Progress → Complete with an evidence statement, recording who and when; the analyst re-rates residual risk and closes with a reason; the released assessment is unchanged; history shows each change | VERIFIED | **The journey's PD20-01 to PD20-06** (`risk-owner-journey.spec.ts:1282-1479`): <br>• Jane sets In progress, adds a note and an evidence file; <br>• completes with a statement, and the completion record names her (`:1377`); <br>• Bob records a residual review and closes the risk behind the confirmation; <br>• the released reads deep-equal their pre-slice values (`:1446`); <br>• the owner history lists each act once, with its attribution line (`:1452-1476`). <br>**Server:** the completion writes `treatmentCompletedAt` and `treatmentCompletedBy` with a `treatment-completed` row (`treatment-acts.ts:276-321,496-505`). A close without a reason is 400 (T-20-49, `0bc1b6cbb`). The release baseline is the instant alone (ruling 13, override above). The journey passed at HEAD (final gate) |
| SC3 | A risk owner sees their risks, their risks' treatments and the decisions awaiting them or due for review; a treatment owner sees their treatments with due dates; neither sees anybody else's | VERIFIED | **Repository:** `my-risks-repository.ts`. <br>• Released risks come through `applyRiskPersonPredicate`. Before release, only a shared assessment's risks the person owns or approves are included. <br>• `needsYou` equals the needs-you list (BT-09, WA-03). <br>**Tests:** <br>• `my-risks.integration` covers BX-10 (filters, sorts, a review due counted in needsYou) and BX-12 (Maya gets the fabricated id's 404, status and body, on 12 owner routes). <br>• `P20_SC3` (`@journey`, 1440 and 375) passed in the final gate (`:53568`). Maya, as risk owner, sees her risks with their treatments and the decision and review awaiting her. Morgan Lee sees exactly his three fixture treatments with resolve dates. <br>• PD20-07: Maya's own list never holds the journey's risks (`:1487-1495`). <br>**On `1f2889a22`:** attempt 2 failed because Morgan's whole list held 28 more risks. These are legitimately his: `contest-points.spec.ts` makes him (`MORGAN`) the risk owner on CP4 to CP9 (`:576-861`), and it runs earlier in the same database. The spec now searches the lists by `RSK-E2E-P20`. That search matches Maya's fixtures as well as his, so "exactly his three" still proves he sees none of hers. The e2e now checks exclusivity within the fixture set; across all people it rests on BX-12 and PD20-07 (INFO below) |
| SC4 | A system's page lists its requests and open risks by residual rating | VERIFIED | **Server:** `reference-usage.ts` counts through the register's and the queue's own repositories (`:1-60`), so each figure equals the list it opens (BA-01, WA-02). <br>**Web:** `UsagePanel` on `app/(app)/app/admin/[collection]/[documentId]/page.tsx`. <br>**Tests:** `P20_SC4` (a system's Used in rows open lists with equal totals; executor decision 6 notes a zero Requests figure renders as text), passed in the final gate (`:53597`); `reference-usage.integration` |
| SC5 | A treatment due within seven days produces an in-app reminder and an email in the capture mailbox; past its resolve date it reads Overdue in the register, Home, alerts and exports and escalates to the assigned analyst and the risk owner; a date change with a reason clears it; a decision waiting more than seven days reminds its decider in the app and by email | VERIFIED (production `resend`: human) | **Policy:** `leadDays: 7`, `repeatDays: 7`, `decisionWaitingDays: 7` (`reminder-policy.ts:25-27`). <br>**Rules:** escalation to `security-analyst` and `risk-owner` once per episode (`reminder-rules.ts:150-155`); decision-waiting (`:162-192`). <br>**Status:** the server writes it before the reminders (`treatment-acts.ts:462-466`; the run). <br>**Email:** through the shared mailer with the capture transport in development (`email-sender.ts`; D-28 as amended, now recorded in REQUIREMENTS.md). <br>**Clearing:** a date change re-derives the status (`deriveTreatmentStatus`). <br>**Tests:** <br>• `P20_SC5` passed in the final gate (`:53611`): Morgan's notification, and a capture file whose subject is `CSRM: treatment due {date} - {risk number}` and whose body holds no title, statement, rating or name. The overdue treatment reads Overdue in the register, Home, alerts and an export, and escalated to the Second Security Analyst and Maya. Maya's reasoned date change clears it. A date moved into the lead reminds at once. The decision waiting eight days reminded Maya in the app and by email. <br>• **On `1f2889a22`:** attempt 2's reminder had been pushed off the first notifications page by newer notifications. The spec now pages through the centre with its own Next page and asserts one visible item matching the sentence and the record number. The assertion is stricter than the old page-text match. <br>• `reminder-run.integration` (12 plus BT-06/07/08/13/19 and BX-07); `email-delivery.integration`; `treatment-reminders-seed.integration` |
| SC6 | An unrelated user gets the missing-record refusal for another person's treatment by any route; a treatment owner cannot change a risk field, the plan or the due date; completing without evidence is refused | VERIFIED | **Order of refusals:** `decideRiskAct` refuses 404 before any authority step (`risk-people.ts:194-196`). A treatment owner's change act is 403 `TREATMENT_FIELD_NOT_PERMITTED` (`:146-148`). An empty statement is 400 `TREATMENT_EVIDENCE_REQUIRED`. <br>**Journey:** PD20-02b and PD20-07 (`expectApiRefusals` at `tracking`: every owner read, act, evidence read and act, analyst act and decision review reads as a fabricated id's, status and body). PD20-03 checks the API's 403 and 400 and that Jane has no date control (`:1351-1371`). <br>**Phase spec:** `P20_SC6` (Morgan has no date, plan or owner control, gets 403 and a risk-field 403, and completion without evidence is 400; Riley reads the fixture risk as a fabricated id on every route, E2E-02), passed in the final gate (`:53606`). <br>**Strapi:** `my-risks.integration` (BX-12) |
| SC7 | Playwright, final slice: the whole post-demo journey passes end to end, with an unrelated Requestor refused at every step in the UI and the API, and the analyst unable to accept | VERIFIED at HEAD | `sliceTrackTreatment` is called after `readHistory` (`risk-owner-journey.spec.ts:1560`), and `JOURNEY_SLICE_BUDGETS_MS = [600_000, 480_000, 600_000, 300_000]` (`:111`) sums into `test.setTimeout` (`:1511`). **Final gate at `434ee1587`:** "the risk owner journey at 1440" passed (2.4 m, `$S/20-final-gate.log:55495`) and "at 375" passed (2.3 m, `:55692`), in the full run of 370 expected, 0 unexpected, 0 flaky, with the allow-list empty. Both also passed at `f2a94de0` (`f3/final-green.log`). Bob has no `Review acceptance` control and gets 403 `DECISION_NOT_PERMITTED` (`:1502-1504`; journey-guards). `playwright.config.ts` has no diff since the base |

### Plan must-haves (23 plans, 164 truths)

**How the truths were checked.**
- **Read in the code:** every SC-bearing truth, every truth a pilot ruling or review fix changed, and every truth whose letter differs from the implementation.
- **The rest rest on:**
  - `gsd-tools verify.artifacts`: 69 of 71 pass; the 2 misses are below;
  - `verify.key-links`: 52 of 55, with the 3 misses checked by hand;
  - test presence and content;
  - `20-VALIDATION.md` (validated, `nyquist_compliant: true`, audited 2026-12-03);
  - `20-SECURITY.md` (74 of 74 closed, `threats_open: 0`);
  - the review disposition (125 findings: 7 Critical, all fixed; 0 open);
  - the final gate's full runs at `434ee1587` (below).

| Result | Count | Which |
|---|---|---|
| VERIFIED | 158 | Every truth of 20-01 to 20-22 except the backstop and the four overrides below; 20-23 truths 1, 2 and 4 to 8 |
| PASSED (override: recorded pilot or operator ruling) | 5 | 20-11 t4 (ruling 1), 20-14 t4 (P20-E9 (C)), 20-15 t3 (the operator's RC2-B1 option (a)), 20-19 t3 (rulings 2 and 3), 20-23 t3 (ruling 13). See frontmatter `overrides` |
| Backstop (human) | 2 | 20-16 t12 (NVDA) and 20-23 t9 (Outlook and Gmail). Human verification 2 and 1 |

**20-23 truth 8 ("The phase gate passes…"): VERIFIED.**
- The wrapper the gate ran (`$S/23-T3-gate.sh`, last modified 2026-12-02 20:10, before all three attempts) matches 20-23 Task 3's `<automated>` block exactly, with one difference: its own merge walk uses `git rev-list --merges --first-parent`. That change is ruling P20-E3, which 20-23-PLAN `:274-282` records.
- The log's first line is `434ee15875338cfbe314fac0c46a92d6056a0838`, the current HEAD. It ends `EXIT=0` at 08:23:37. The chain is joined by `&&`, so every step passed, including the clean-tree check at the end.

**Truths whose letter differs, counted VERIFIED on their intent:**
- **20-23 truth 4 ("Maya gets the in-shell not-found page for … the register detail").** For any Requestor, `/app/risks/{id}` serves the register's permission page before it reads a record (Phase 11). The guard proves the page reads exactly as a fabricated id's (`expectPageAsFabricated`), which is the refusal a missing record gets (SC6). The owner page keeps the in-shell not-found check.
  - This is 20-23 executor decision 2, pending the pilot. It matches Phase 18's 18-18 decision 13, which E-10 confirmed.
- **The route-budget truths** (20-19 t6, 20-20 t5, 20-21 t3, 20-22 t7: "the Risks route at or under 299,850"). Each held at its plan's end.
  - The final gate re-measured every route at HEAD, after the review's client changes (20-SECURITY R-1 is discharged): the Risks route measured **299,735**, which is within 299,850 even literally.
  - P20-E4 and P20-E5 have since moved its ceiling to 460,000.

**Per plan.**

| Plan | Truths | Verified | Evidence at HEAD (selected) |
|---|---|---|---|
| 20-01 | 8 | 8 | X-62 to X-67 in `csrm-design-direction.md` (the Tracking panel at `:404`); records 1 and 2 with G-6 approval (record 2 `:182`); amendments A1 to A10 (`c76887d7`), approved by the pilot's ruling at 20-01 |
| 20-02 | 7 | 7 | `treatment-facts.ts` (pure, no clock); `risk-people.ts` act table; `email-config.ts`, `email-content.ts`; each with a unit test |
| 20-03 | 8 | 8 | `csrm-reminder-delivery` and `csrm-treatment-evidence` schemas with no route (the gate's last log shows both collection routes 404); `risk-history-changes.ts`; the before-images |
| 20-04 | 6 | 6 | `treatment-due-state.ts` on D-09's governing date; `treatment-due-state-parity.integration`; P20-E2's seed fix carried by 20-16 |
| 20-05 | 7 | 7 | `withReleasedRiskMutation`, `ensureReleaseBaseline`, the overlay in every released loader (T-20-09); `release-baseline.integration`; BT-20's one-writer test |
| 20-06 | 7 | 7 | Six acts on `routes/risk-tracking.ts`; `parseTreatmentActBody`; the refusal copy family Y; BT-01, BT-03 and BT-04 fixed test-first |
| 20-07 | 6 | 6 | `treatment-evidence.ts` (604 lines) on Phase 14's pipeline; BA-03 refusal order; BA-11; BX-06's three tests |
| 20-08 | 9 | 9 | `analyst-acts.ts`, `decision-review-act.ts`; human-only with G-1 and G-11 (`risk-people.ts:137-142,155-158`); BT-05, BX-02, WR-02. The tool's key-link miss is a false negative (below) |
| 20-09 | 7 | 7 | `my-risks-repository.ts`, `owner-risk-read.ts`; the `my_risks` routes; BT-02, BT-10, BX-10, BX-12; S2-U-1's `underlyingRead` |
| 20-10 | 8 | 8 | The register's closed parser and rows (`risk-register.ts`, `risk-register-query.ts`); `risk-register` view key; the accepted marker still excludes not-confirmed (F1's note) |
| 20-11 | 6 | 5 + 1 override | Truth 4 is reversed by ruling 1 (override). The other truths: the two report sections and the Home's figure, with X-10 equality |
| 20-12 | 6 | 6 | `reference-usage.ts`, `request-field-suggestions.ts`, `routes/reference-usage.ts`; BA-01, WA-02, BA-12 |
| 20-13 | 4 | 4 | The eight kinds, the system actor and explicit recipients (`notification-kinds.ts`). T-20-32's four tests (`373be94d3`); BX-09. The declared test file is at another path, now recorded in 20-13-SUMMARY (`2bada7437`) |
| 20-14 | 8 | 7 + 1 override | The run, claims, schedule, seed and history fixture. Truth 4's "a job with no next invocation fails boot" is overridden (AR-20-02) |
| 20-15 | 7 | 6 + 1 override | One mail path through the shared mailer (no dependency; `config/plugins.ts` unchanged); the capture transport; the CAS claim; plain text. Truth 3's stub-outside-development boot failure is a warning by the operator's ruling (override) |
| 20-16 | 12 | 11 | The owner page and tracking panel; Maya's in-shell not-found; the copy guard. Truth 12 is the NVDA backstop |
| 20-17 | 7 | 7 | Change sheets, notes, evidence, the decision review and history. The `Earlier reviews ({k})` toggle is not a truth; it is follow-up amendment item 7 (P20-E9 (A)) |
| 20-18 | 7 | 7 | `my-risks-list.tsx`, `my-risks-domain.ts`; the export through Phase 19's dialog; both `my-risks` budget entries (final gate: 278,796 and 286,289) |
| 20-19 | 6 | 5 + 1 override | Sidebar item and count, the Requestor Home items, the analyst Home's `By assessment type` (the heading lives in `analyst-dashboard-presentation.ts:465`). Truth 3's copy follows rulings 2 and 3 (override) |
| 20-20 | 5 | 5 | `suggestion-field.tsx` (WC-03, WC-08, WA-12); `report-filters.tsx` (WA-01, WA-04, WA-08; U20-10's `Report filters` approved) |
| 20-21 | 7 | 7 | Views, filters, queue and list type filters, N2's three filters, Used in. Standard keeps eight columns (P20-E6; not a truth's letter) |
| 20-22 | 7 | 7 | The post-release panel, residual sheet, close and reopen, control delivery; the withheld lines; `Accept` never on an analyst surface |
| 20-23 | 9 | 7 + 1 override | Truths 1, 2 and 4 to 8 (truth 8: the final gate, `EXIT=0` at `434ee1587`). Truth 3 is overridden (ruling 13); 9 is the Outlook and Gmail backstop |

### Derived contract truths

| # | Truth | Status | Evidence |
|---|---|---|---|
| D1 | The contract changed only through approved records and amendments, with lms's and iam's surfaces unchanged | VERIFIED | Records 1 and 2 and amendments A1 to A10 carry G-6 approval (20-PLAN-CHECK, "The pilot's G-6 ruling at 20-01"). The follow-up amendment is OPEN and unbuilt. `USER_BEARER_OPERATION_COUNT` 129 and both digests are pinned by `contract-catalogue.integration` (BX-13's after-image), which passed in the final gate's Strapi run. D-1's served-operations refresh changed `policyConfig.underlyingRead` only, approved by P20-E10. The final gate's `api:check` shows the generated schema equal to the specification |
| D2 | Phase 20 adds no dependency and does not edit another workstream's fixed inputs | VERIFIED | `git diff 482463e9 HEAD -- apps/backend/package.json` is lms's `lms:uat-fixtures` script line only (`bdd556724`, an lms commit). `apps/csrm/playwright.config.ts` has no diff. The gate's `own-change-set` group printed nine `EXCLUDED_MERGE` lines and the two `REVIEWED_EXCEPTION`s (`d53602b7`, `97fed8ee`; both confirmed, P20-E7a and P20-E10), then `GATE_STATIC_PASSED` at `434ee1587` |
| D3 | The code review's 7 Criticals are fixed and the UI review's two BLOCKERs are disposed | VERIFIED | BT-01, WT-01, WR-01, WR-02, WA-01, WA-02 and WA-03 were each fixed with a RED and a GREEN (20-REVIEW-DISPOSITION). U20-02 was fixed (`f34dca827`, `619fdc895`). U20-01 is routed to amendment item 7 by P20-E9 (A), with a dated §5 note (`715f20ad`) |
| D4 | The phase gate passes at the final commit | VERIFIED | The final gate at `434ee1587`, `EXIT=0` (see "Final gate"). After this pass, HEAD changes only by this report |

**Score:** 173 of 175 must-haves:
- 7 of 7 success criteria;
- 163 of 164 plan truths (158 verified, 5 by override);
- 4 of 4 derived truths.

Not counted: the 2 backstops (20-16 truth 12 and 20-23 truth 9), which are human verification items 2 and 1. No truth is behaviour-unverified.

## Required artifacts

`gsd-tools verify.artifacts`: 01 5/5, 02 4/4, 03 5/5, 04 3/3, 05 3/3, 06 4/4, 07 2/2, 08 3/3, 09 3/3, 10 2/2, 11 2/2, 12 2/2, **13 1/2**, 14 4/4, 15 3/3, 16 4/4, 17 3/3, 18 3/3, **19 2/3**, 20 2/2, 21 3/3, 22 2/2, 23 4/4 (69/71).

| Plan | Artifact | The tool's issue | Evidence | Status |
|---|---|---|---|---|
| 20-13 | `apps/backend/tests/treatment-notifications.integration.test.ts` (contains `treatment-assigned`) | File not found | It was never created. The tests it was to hold are elsewhere:<br>• `apps/backend/tests/phase20-notifications.integration.test.ts` (added in `2c658800`, 20-13's own commit): the owner change telling the new owner, whose notification leaves their list once they no longer own it (`:36`); the decision review not confirmed telling the analyst (`:70`); BX-09's release telling the decided treatment owner (`:44-50`);<br>• `notification-readability.integration`;<br>• `notification-kinds.unit` (T-20-32, `373be94d3`).<br>20-13-SUMMARY now records the rename in a dated note (`2bada7437`) | VERIFIED at another path (the first pass's WARNING is resolved) |
| 20-19 | `analyst-dashboard.tsx` contains `By assessment type` | Missing pattern | The component renders the section from `analyst-dashboard-presentation.ts:465` (`heading: 'By assessment type'`), its presentation module, as the file's comment at `:182` says | VERIFIED (false negative) |

## Key link verification

`gsd-tools verify.key-links`: 52 of 55. I checked the 3 misses by hand, and all are false negatives:

| Plan | From → To | The tool's detail | Evidence | Status |
|---|---|---|---|---|
| 01 | design direction → `tracking-panel.tsx` | escaped pattern not found | `Tracking panel (CSRM extension, 2026-10-01).` at `csrm-design-direction.md:404`; the panel implements it | WIRED |
| 08 | `served-operations.json` → `routes/risk-tracking.ts` | pattern not found | `"catalogueUrl": "POST:/api/v1/risks/{riskId}/close"` at `served-operations.json:4832`; the route at `risk-tracking.ts` (`/v1/risks/:riskId/close`, `CSRM_POST_RELEASE_OPERATIONS.closeRisk`) | WIRED |
| 15 | `email-sender.ts` → `platform/mailer/service.ts` | invalid regex (`csrmMailerOptions(`) | `email-sender.ts:1` imports `createMailer`; `:97`, `:99` call `createMailer({ environment: process.env, ...csrmMailerOptions(...) })` | WIRED |

## Data-flow trace (Level 4)

| Artifact | Data | Source | Real data | Status |
|---|---|---|---|---|
| Register (views, columns, filters) | rows with type, division, business unit, progress, resolve date, decision review, closure | `GET /v1/risks` through `createStrapiRiskRegisterRepository`; the request scope joined in SQL (`risk-register.ts:662-728`) | yes | FLOWING |
| Reports and analyst Home by type | per-type counts | `report-repository.ts`, `dashboard-summary.ts`, counted with the register's own predicates | yes | FLOWING |
| My risks and treatments | the viewer's risks, needs-you, summary | `my-risks-repository.ts` (released through the risk-person predicate; before release, shared assessments only) | yes | FLOWING |
| Owner page | tracking, completion, notes, evidence, decision review, history | `GET /v1/my_risks/{id}`, `/history`, the evidence list; `projectTreatmentTracking` reads the stored completion and its history row | yes | FLOWING |
| Used in panel | requests, open risks by residual rating, implementations by status | `reference-usage.ts` through the queue's and register's repositories | yes | FLOWING |
| Reminders and email | notifications and delivery rows | the reminder run (status first, then rules) → `notify` → `CsrmReminderDelivery` → after commit, `emailSender` (each recipient admitted fresh; the delivery settled through the Query Engine, keeping `documentId`, `publishedAt` and `locale`) → shared mailer (capture in development) | yes | FLOWING |
| Released assessment (participant and analyst) | risks as released | released readers with `overlayReleaseBaselines` | yes (the baseline, by design) | FLOWING |

## Behavioural evidence

| Run | Result | Log |
|---|---|---|
| 20-22's full run at `97813980` | web 351 files, 9,948 passed; Playwright 364 passed, 0 failed, 0 flaky, 40 skipped, `allowed=0 listed=0`; route bytes all within limits (the Risks route 299,732); `EXIT=0` | `$S/22-T3-verify.log:6050-6068` |
| 20-23 Task 1 run 6 | journey 2 passed (1440 in 2.4 m, 375 in 2.3 m) | `$S/23-T1-verify.log` |
| 20-23 Task 2 | phase spec 5 passed; performance spec 19 passed; form 14: 16 routes within limits (the populated history 241,799; the Risks route 299,729) | `$S/23-T2-verify.log` |
| Review fixers | W1, W2, F2, G2: the web suite, `tsc`, lint and the style check each `EXIT=0`. BE1 470/470; BE2 790 (one test-side failure fixed); F1 578/578; G1 857/857 over 31 files; E and F3 each 7 passed | `20-REVIEW-DISPOSITION.md`; `20-SECURITY.md`; `$S/20-post/` |
| The targeted journey and phase spec, at `f2a94de0` | `post-release-tracking.spec.ts` and `risk-owner-journey.spec.ts`, desktop: 7 passed (6.0 m), `EXIT=0` | `$S/20-post/f3/final-green.log` |
| Final gate attempt 1, at `0f7fcc897` | `GATE_STATIC_PASSED`; static checks and web (10,106) passed; Strapi 7,654 tests, 7,590 passed, **1 failed** (`lms-grant-revocation.integration`, the file's teardown), 63 skipped. Playwright did not run. `EXIT=1`. Cause: the csrm reminder sender filled the instance's request grant cache and left a Document Service read outliving `drain()`. Fixed test-first in `658c87dcd` and `baae9dd5f` | `$S/20-final-gate-attempt1.log:51171-51186` |
| Final gate attempt 2, at `baae9dd5f` | `GATE_STATIC_PASSED`; static checks and web passed; Strapi **7,656 tests, 7,593 passed, 0 failed**, 63 skipped (the grant-revocation fix held); Playwright `expected=368 unexpected=2`, both in the test, not the product: P20_SC3 (Morgan's whole list held his 28 contest-points risks) and P20_SC5 (the reminder pushed off page 1). `EXIT=1`. Fixed in `1f2889a22` (spec only) | `$S/20-final-gate-attempt2.log:51183-51191,57251-57365` |
| **Final gate attempt 3, at `434ee1587`** | **`EXIT=0`**. Every step passed; see "Final gate" | `$S/20-final-gate.log` |

`$S` = `/private/tmp/claude-501/-Users-dylanbui-Developer-idambox/0f6c96fa-7b05-43a3-81af-1024e5340561/scratchpad/worker20`.

**Each attempt failed on a different cause, and each cause was fixed once.** No test is skipped or allow-listed to get past them: the allow-list is unchanged since the base (`entries: []`), and the final run reports `allowed=0 listed=0`. Both runs skipped the same numbers (Playwright 40, Strapi 63) before and after the fixes.

**Behaviour-dependent truths.** Every cancellation, ordering or claim invariant in the plans is exercised by a named test that passed in the final gate's full Strapi run (7,594 passed, 0 failed). So no truth is `PRESENT_BEHAVIOR_UNVERIFIED`. The invariants and their tests:
- the lock order and baseline-first: `release-baseline.integration`;
- once-only claims: `reminder-run.integration` BX-07, and `email-delivery.integration` "two senders flushing the same delivery at once send it once";
- no send inside the transaction: BX-08;
- `drain()` covering every query: "20-review: once drain() resolves nothing a send started still queries the database…" (`$S/20-final-gate.log:13338`);
- the Query Engine settlement keeping the Document Service's fields: "20-review: a delivery the Query Engine settles keeps the documentId, publishedAt and locale…" (`:13354`);
- Overdue in and out: `reminder-run.integration` and the parity test.

## Probe execution

| Probe | Command | Result | Status |
|---|---|---|---|
| `20-gate-static.sh` (frozen at `PHASE_20_GATE=d72e7cd0`) | `bash -c "$GS"` inside the final gate's wrapper, after the wrapper checks that the script and the allow-list are byte-identical to their pinned commits | nine `EXCLUDED_MERGE`, two `REVIEWED_EXCEPTION` (`d53602b7`, `97fed8ee`), `GATE_STATIC_PASSED` at `434ee1587` (`$S/20-final-gate.log:1-14`) | PASS (from the gate's log) |

- The probe is pinned after three recorded amendments: P20-E5 (`b887a37b`), P20-E7 and P20-E7a (`e77992b2`), and P20-E7b (`d72e7cd0`).
- **I did not run the probe in my own process.** This pass's brief allowed no builds or tests. The result above is the probe's own output in the gate log at HEAD, not a SUMMARY's account.

## Requirements coverage

| Requirement | Source plans | Status | Evidence |
|---|---|---|---|
| RISK-03 | 01, 10, 11, 19, 20, 21, 23 | SATISFIED | (1) The register, the review queue and the analyst assessment list show and filter by type (`assessment-list.tsx:333,501,614`), with Project and BAU views. (2) The exposure and throughput reports and the Home break down by type. Division and business unit are register columns and filters on every list and report, never breakdowns while they are free text (D-22) |
| RISK-04 | 01 to 08, 16, 17, 22, 23 | SATISFIED | (1) The act table: the treatment owner updates status, notes and evidence; the risk owner and analyst change the owner, plan and date with a reason; the analyst re-rates and closes as a recorded review. (2) The released assessment is unchanged (the overlay; PD20-06), and history keeps the old and new values with actor and time. (3) `effectiveTreatmentProgress` falls back to the released status for older releases (D-07); 17.1's Treat decision starts tracking |
| RISK-05 | 01, 02, 09, 13, 16 to 19, 23 | SATISFIED | (1) My risks and treatments, scoped by Strapi, with flags, awaiting decisions, reviews due and the risk owner's view of their treatments. (2) Owners update progress on released risks. (3) Another person's risk is the fabricated id's refusal by every route (BX-12; PD20-07; SC6) |
| RISK-06 | 02, 04, 06, 07, 14, 16, 17, 23 | SATISFIED | (1) Not Started, In Progress, Complete; the server sets Overdue daily and on update. (2) One rule, `deriveTreatmentStatus`, with the `targetDate` fallback, read everywhere (`treatment-due-state-parity.integration`); Overdue clears only on completion or a date change. (3) Completion on an evidence statement with who and when; notes append-only; evidence through Phase 14's pipeline. (4) A date change needs a reason, by the risk owner or an analyst, with old and new dates. (5) Refusals in the API and the UI |
| ADMIN-06 | 01, 12, 21, 23 | SATISFIED | (1) Used in on each record's page, each figure opening its filtered list with an equal total. (2) The lists show usage counts (`Requests`, `Open risks`) |
| NOTIFY-02 | 01, 02, 13 to 15, 19, 23 | SATISFIED (production mail: human) | (1) The six periodic kinds and the escalation to the analyst and the risk owner. (2) Email with a capture mailbox in development and tests; production is deployment configuration. The text now matches the build: REQUIREMENTS.md carries a dated amendment (2026-12-03, `2bada7437`) recording D-28 as amended by ruling 4 (A). Email goes through the shared `platform/mailer`, not Strapi's email plugin, with `stub` into the capture mailbox in development and `resend` in production |

**No orphaned requirement.** REQUIREMENTS.md maps exactly these six IDs to Phase 20 (`:305`), and every plan declares all six.

**The closed UAT items** (`uat/product-gaps/FINDINGS.md`):
- **UAT-045** (no BAU/Project view, `:543`): closed by RISK-03's evidence (SC1).
- **UAT-046** (released risks cannot be updated, `:558`): closed by RISK-04 and RISK-06 (SC2, SC5).
- **UAT-047** (no Used in, `:603`): closed by ADMIN-06 (SC4).
- **UAT-058** (owners cannot see their risks, `:635`): closed by RISK-05 (SC3). The "owner-editable treatment progress" it asks for is RISK-04 (2).

## Anti-patterns found

| File | Line | Pattern | Severity | Impact |
|---|---|---|---|---|
| Added lines in `482463e9..HEAD` under `apps/csrm`, `apps/backend/src/csrm`, `apps/backend/src/api/csrm-*`, bootstrap, policies, tests, `docs/contract-gaps`, `docs/design` | none | `TBD`, `FIXME`, `XXX`, `TODO`, `HACK` | none | The debt-marker gate is clean |
| Added source under `apps/csrm/src`, `apps/csrm/app`, `apps/backend/src/csrm`, `apps/backend/src/api/csrm-*` | none | `coming soon`, `not yet implemented`, `lorem`, `console.log` | none | Clean |
| Added lines under `apps/csrm/src/features`, `apps/csrm/app` | none | hex, `rgb(`, raw `fetch(` | none | Semantic tokens and the typed layer only. The style check scanned 996 files, 0 violations (final gate log) |
| `.planning/.../20-13-SUMMARY.md` | — | The declared artifact's rename was unrecorded | resolved | Recorded by the dated note in `2bada7437` |
| `apps/csrm/e2e/post-release-tracking.spec.ts` (`1f2889a22`) | `:91,100` | P20_SC3's "exactly his three" now compares the lists after searching them by `RSK-E2E-P20` | INFO | Needed in a shared database, where Morgan legitimately owns contest-points' risks. The e2e proves exclusivity within the fixture set (Maya's fixtures included). Across all people, exclusivity rests on BX-12, PD20-07 and the server predicate |
| 20-13 | — | Deviation 1: one feature commit for three tasks, with no RED commits | INFO | Test-first evidence for 20-13 is the later G1 work (T-20-32) and the review's tests |
| `apps/csrm/src/features/treatment/*` | — | WT-18: business rules in JSX across the treatment views (AGENTS.md "Business/domain logic must not live in JSX") | INFO | Deferred by ruling 12 as a refactor; nothing broken |
| Requestor Home note | — | WA-11: the note's total adds the first 25 needs-you rows | INFO | Deferred, with no ruling naming it (20-REVIEW-DISPOSITION flags it). For the pilot |
| `apps/csrm/app/globals.css` and the design tokens | — | U20-11: `text-body` and `text-caption` produce no CSS | INFO | Rejected for Phase 20; the fix is in lms-owned token inputs. For the operator (P20-E10) |

## Human verification required

These are the operator's UAT items. Each has unit, integration or journey backstops, and none is a gap. They are the only reason the status is `human_needed` rather than `passed`.

**On the precedent:** the brief names `18-UAT.md`, but no `18-UAT.md` exists in the repository or its history. Phase 18 kept its human items in `18-VERIFICATION.md` alone, and this report does the same.

### 1. A captured reminder in Outlook and Gmail
**Test:** Send a capture file's body (from `apps/backend/.tmp/mail`) through a test relay to the operator's own mailbox, and open it in Outlook and in Gmail.
**Expected:** Plain text, the subject `CSRM: treatment due {date} - {risk number}`, one whole link to `/app/my-risks/{documentId}#treatment` that opens CSRM after sign-in, and no title, statement, rating or name.
**Why human:** Backstop 20-23 truth 9. Real mail clients.

### 2. NVDA (and VoiceOver) on the tracking panel
**Test:** With NVDA running, set In progress on an owner page, then complete with a statement and use Undo.
**Expected:** The status line is announced once per act, the toasts are announced, and focus returns per §4.2.
**Why human:** Backstop 20-16 truth 12.

### 3. Production email through `resend`
**Test:** On a staging stack with `IDAMBOX_MAIL_PROVIDER=resend`, an https `CSRM_WEB_PUBLIC_ORIGIN` and a real sender, let one due-soon reminder send to an operator mailbox. Then unset the provider and restart.
**Expected:** The email arrives once and the row records `sent`; a restart sends nothing again. Unset, the boot logs the one warning, and rows record `skipped` (`not-configured`) while in-app reminders still arrive.
**Why human:** Production mail is deployment configuration (NOTIFY-02 criterion 2), and no suite sends through resend.
**Note:** a showcase or Demo stack with the CSRM UAT seed and resend would email the fixtures' persona mailboxes (S3-U-3, accepted as a residual by P20-E9 (D)). Keep `stub` there.

### 4. PostgreSQL (R-08-37)
**Test:** Run the reminder, email, treatment, decision-review, risk-people and review-queue suites against PostgreSQL before any PostgreSQL deployment.
**Expected:** The `ON CONFLICT … DO NOTHING RETURNING` claim, the email CAS, the correlated subquery, `exemptionDateSql`'s branches and the lock order behave as on SQLite.
**Why human:** No suite runs on PostgreSQL (20-SECURITY R-7).

## Known limitations and residuals (recorded, not gaps)

- **R-08-37:** concurrency is proven on SQLite only (human item 4).
- **AR-20-02:** a valid cron rule that never fires registers silently. Only an operator-supplied custom rule is exposed; the shipped default is proven to fire (BT-18).
- **AR-20-03 (S3-U-3):** the persona addresses on a resend-configured showcase stack.
- **R-10:** the Playwright harness's capture sender depends on the local `apps/backend/.env`. Pinning it would change an lms fixed input (`playwright.config.ts`). The operator's decision is open.
- **R-3:** P20-E5's Risks-route budget (460,000, +53%) is recorded as "a budget change for the operator's review". No operator approval is recorded. The route measured 299,735 at HEAD, so the phase does not use the extra headroom.
- **BT-18's `.env.example` half** is not done (behind the secret-read guard). For the operator: confirm that the example's reminder rule, if any, fires.
- **D-2's remainder:** the analyst list's `peerAskedIds` and `openPointAssessmentIds` `$in` lists are bounded by open peer asks and contest points, not capped.
- **WA-15:** SQLite's ASCII-only `LOWER()` against JavaScript's `toLowerCase()` in the scope filters is disclosed.
- **MY_RISKS_MAX = 1,000** per population read. Past it, a person's list keeps their oldest risks by row id, and the totals count only what loaded (BT-16, disclosed).

## Deferred items

| # | Item | Addressed in | Evidence |
|---|---|---|---|
| 1 | The follow-up amendment's items 1 to 7 (WA-05 a, WA-07 a, BT-03's nullable base, WT-02's served reviewer, BA-12's wording, WT-12's unserved fields, U20-01's earlier reviews) | Phase 21's plan check (the pilot's placement) | `docs/contract-gaps/phase-20-followup-amendment.md`, OPEN; P20-E8; P20-E9 (A) |
| 2 | BA-10, WT-18, WT-20, WR-08, WC-06, WA-14 (part) | A later pass (ruling 12) | 20-REVIEW-DISPOSITION "Deferred (6)" |

None of these is a Phase 20 must-have, and each item's interim behaviour is built and tested.

## Decisions for the pilot (escalation gate)

None blocks the phase.
1. **20-23's executor decisions 1 to 8** (`$S/20-23-return.md`). Two deserve a direct look:
   - **Decision 2:** Maya on `/app/risks/{id}` gets the register's permission page, proven equal to a fabricated id's, not the in-shell not-found page that 20-23 truth 4 names. This matches Phase 18's 18-18 decision 13.
   - **Decision 3:** the Phase 18 and analyst-act probes accept 403 as well as 404, provided the real and fabricated ids answer identically.
2. **20-23's ruling (b) touched Strapi source:** three extractor lines in `export-views.ts`. The executor asked for confirmation that this is within the operator's ruling.
3. **The executor decisions pending since 20-01 to 20-04,** which P20-E2 confirms at the phase's close unless the code review disputes them. The review disputed 20-11's decision 4 (reversed by ruling 1) and left 20-21's decision 5 standing (WT-23 part 3 rejected on it).
4. **The fixers' pending decisions** in 20-REVIEW-DISPOSITION, "Executor decisions pending the pilot" (W2, W1, BE1, BE2, F1, F2). Three deserve a direct look:
   - **W2:** the export's About sheet does not yet carry the scope filters.
   - **F1:** the decision review's toast still says the risk "no longer counts as accepted", while the Accepted figures now count it (ruling 1).
   - **BE1:** `RISK_WITHDRAWN` is in the enum but not in the operations' prose.
5. **WA-11** has no ruling.
6. **`1f2889a22`'s narrowing of P20_SC3** (INFO above): confirm that a fixture-scoped exclusivity check in the e2e, with BX-12 and PD20-07 for exclusivity across all people, is the intended proof.

The first pass's items 6 (20-13's artifact note) and 7 (NOTIFY-02's amendment) are done in `2bada7437`.

## Gaps summary

**No gap.** Every success criterion and every counted plan and derived truth holds at `434ee1587`. The evidence:
- the code itself;
- the review's 125 dispositions (all 7 Criticals fixed test-first);
- the security audit (74 of 74 closed);
- the validation audit;
- the final gate's full runs at HEAD (`EXIT=0`): the static gate, web 10,106 of 10,106, Strapi 7,594 passed with 0 failed, Playwright 370 expected with 0 unexpected and 0 flaky, and all 16 routes within their limits.

What remains open is outside the gap list:
- four UAT checks (Human verification);
- the residuals above;
- two deferred groups;
- the pilot's decisions.

## Final gate

**GREEN.** 20-23 Task 3's wrapper (`$S/23-T3-gate.sh`), attempt 3, at `434ee15875338cfbe314fac0c46a92d6056a0838` (HEAD). It is logged to `$S/20-final-gate.log`, from 2026-12-03 06:10:33 to 08:23:37 AEDT (2026-12-02T19:10:33Z to 21:23:37Z), and ends **`EXIT=0`**.

| Step | Result |
|---|---|
| Frozen gate (`20-gate-static.sh` at `PHASE_20_GATE=d72e7cd0`; byte-identical to its pin, allow-list byte-identical to the base) | `EXCLUDED_MERGE` ×9 (lms PRs #61 to #68 and #71), `REVIEWED_EXCEPTION` ×2 (`d53602b7`, `97fed8ee`), **`GATE_STATIC_PASSED`** |
| `api:check` (generated schema equal to the specification), typecheck, the semantic style check (996 files, 0 violations), lint | passed |
| Web (vitest) | **359 files, 10,106 of 10,106 passed** (46.9 s) |
| Strapi, in full | **7,657 tests: 7,594 passed, 0 failed, 0 cancelled, 63 skipped**, 101 suites (`duration_ms` 4,721,184, 78.7 min; `:51197-51204`). `lms-grant-revocation.integration` is no longer failing (0 failed). The two new `email-delivery` tests passed (`:13338`, `:13354`) |
| Playwright, both projects, allow-list empty | **`E2E expected=370 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0`** (410 tests, 52.9 min). Desktop: 292 passed, 40 skipped. Mobile: 78 passed. Both journey tests passed (1440: 2.4 m, `:55495`; 375: 2.3 m, `:55692`), and all five `P20_SC*` tests passed (SC1 `:53559`, SC3 `:53568`, SC4 `:53597`, SC6 `:53606`, SC5 `:53611`) |
| Route bytes (form 14; each measured after the run started) | All 16 `ROUTE_BYTES` lines within their limits, with no `HEADROOM_FAIL` or `FLOOR_STOP` (see the table below) |
| Clean tree | passed. The wrapper's last step allows only the generated Strapi types, `example-risk-assessment-questions/` and the never-staged ledger. The tree is clean at this pass |
| `EXIT` | **0** |

**Route bytes at `434ee1587`** (limits from the wrapper):

| Route | As | Bytes | Limit |
|---|---|---|---|
| `/app/risks/{documentId}` | Security Analyst | 274,160 | 295,000 |
| `/app/requests/{documentId}` | Requestor | 283,359 | 300,000 |
| `/app` | Requestor | 234,657 | 300,000 |
| `/app` | Security Analyst | 234,657 | 300,000 |
| `/app/review/assessments/{documentId}` | Security Analyst | 415,195 | 455,000 |
| `/app/review/assessments/{documentId}/risks` (the Risks route) | Security Analyst | 299,735 | 460,000 (P20-E5) |
| `/app/review/assessments/{documentId}/risks/import` | Security Analyst | 259,766 | 300,000 |
| `/app/assessments/{documentId}` | Requestor | 284,808 | 300,000 |
| `/app/assessments/{documentId}/history` | Requestor | 241,804 | 300,000 |
| `/app/risks` | Security Analyst | 289,867 | 300,000 |
| `/app/reports/risk-exposure` | Security Analyst | 280,232 | 300,000 |
| `/app/admin/controls` | Security Analyst | 265,956 | 300,000 |
| `/app/notifications` | Requestor | 246,918 | 300,000 |
| `/app/my-risks` | Secondary Requestor | 278,796 | 300,000 |
| `/app/my-risks/{documentId}` | Secondary Requestor | 286,289 | 300,000 |
| `/app/assessments/{documentId}/history` (populated) | Secondary Requestor | 241,804 | 300,000 |

**Earlier attempts** (each failed on a different cause, and each cause was fixed once; see "Behavioural evidence"):
- **Attempt 1** (`$S/20-final-gate-attempt1.log`, at `0f7fcc897`), `EXIT=1`: Strapi had 1 failure, in the teardown of `lms-grant-revocation.integration`, caused by the csrm reminder sender. Fixed in `658c87dcd` (RED) and `baae9dd5f` (GREEN).
- **Attempt 2** (`$S/20-final-gate-attempt2.log`, at `baae9dd5f`), `EXIT=1`: Strapi had 0 failures. Playwright had 2 unexpected (P20_SC3 and P20_SC5), both caused by the shared database of a full run. Fixed in `1f2889a22` (spec only). `434ee1587` added the Query Engine delivery-row test.

**What this settles:**
- 20-23 truth 8 and D4 are verified.
- SC7 is proven at HEAD.
- Every route has been re-measured after the review's client changes, which discharges 20-SECURITY R-1.
- The score is 173 of 175. The only truths not counted are the two human backstops.
- The status is `human_needed` for the four UAT items above, and nothing automated is open.

---

_Verified: 2026-12-03 08:25 AEDT (2026-12-02T21:25:24Z), HEAD `434ee1587` (re-verification on the final gate; the first pass was at `baae9dd5f`)_
_Verifier: Claude (gsd-verifier)_
