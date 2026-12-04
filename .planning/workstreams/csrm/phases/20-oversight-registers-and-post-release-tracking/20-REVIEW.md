---
phase: 20-oversight-registers-and-post-release-tracking
reviewed: 2026-12-02
depth: deep
diff_ranges: 482463e9 b7b2ab07 (PHASE_20_BASE to the review commit), csrm's own change only. The operator's lms pull-request merges #61 to #68 and #71 are excluded, under rulings P20-E3, P20-E7 and P20-E7a.
review_commit: b7b2ab07
files_reviewed: 352
findings:
  critical: 7
  warning: 65
  info: 53
  total: 125
status: issues_found
---

# Phase 20 code review

Eight independent, read-only `gsd-code-reviewer` lanes reviewed Phase 20's own change at deep depth on 2026-12-02, after 20-23's Tasks 1 and 2 and the gate amendments.

**The diff.** The lanes read `git diff 482463e9 HEAD` over the 352 files Phase 20's own first-parent commits changed (`apps` and `docs`). The diff excludes the lms merge segments, and `apps/backend/.env.example`, which the secret-read guard blocks.

**What every lane read.** The same brief (`lane-common.md`, in the worker's scratchpad):
- AGENTS.md, and the shared-backend rules in `.planning/PROJECT.md`;
- the two approved Phase 20 contract-gap records and the earlier records' Phase 20 amendments;
- 20-CONTEXT (D-01 to D-30), 20-UI-SPEC with its pilot amendments, and the design direction's X-59 to X-67;
- the execution rulings P20-E1 to P20-E7a;
- the plans' STRIDE registers and the executors' decisions.

**The cross-cutting checks:**
- authorisation in Strapi;
- requestor isolation and refusal parity;
- the released record kept as released;
- separation of duties, and AI kept advisory;
- the active-risk and due-state rules;
- evidence screening;
- reminder and email minimisation;
- the web rules;
- query portability and bounds;
- test strength.

**The lanes:**

| Lane | Scope | Critical | Warning | Info |
|---|---|---|---|---|
| BT | the backend treatment domain (`apps/backend/src/csrm`) | 1 | 12 | 7 |
| BA | the backend API, content types, bootstrap and docs | 0 | 6 | 6 |
| BX | the backend tests | 0 | 12 | 5 |
| WT | the web treatment, my-risks and risks features | 1 | 14 | 8 |
| WR | the web risk-table, saved-views and history features | 2 | 2 | 6 |
| WA | the web reports, admin, assessments, home and exports | 3 | 7 | 6 |
| WC | the web components, lib, config and app routes | 0 | 5 | 6 |
| E2E | the Playwright specs and helpers | 0 | 7 | 9 |

Lane bodies are preserved verbatim below. Each severity is the reviewer's own. Lanes read each other's files for context, so some findings overlap; the disposition (`20-REVIEW-DISPOSITION.md`) pairs them. Nothing is fixed in this file.


---

# Lane BT

# Phase 20 code review: lane BT (backend treatment domain)

- **Lane:** BT, deep, read-only.
- **Base:** `PHASE_20_BASE` 482463e9 to HEAD b7b2ab07, branch `csrm`.
- **Files reviewed (30, all under `apps/backend/src/csrm/`):**
  - `conflict-reasons.ts`
  - `email/capture-transport.ts`, `email/email-config.ts`, `email/email-content.ts`, `email/email-sender.ts`
  - `exports/export-views.ts`, `exports/export-vocabulary.json`, `exports/released-assessment-export.ts`, `exports/report-tables.ts`
  - `files/attachment-policy.ts`
  - `insights/alert-rules.ts`, `insights/treatment-due-state.ts`
  - `reminders/reminder-delivery.ts`, `reminders/reminder-policy.ts`, `reminders/reminder-rules.ts`, `reminders/reminder-run.ts`, `reminders/reminder-schedule.ts`
  - `risk-history-changes.ts`, `risk-table/risk-table-view.ts`
  - `treatment/analyst-acts.ts`, `treatment/decision-review-act.ts`, `treatment/decision-review.ts`, `treatment/my-risks-repository.ts`, `treatment/owner-risk-read.ts`, `treatment/release-baseline-overlay.ts`, `treatment/release-baseline.ts`, `treatment/risk-people-repository.ts`, `treatment/risk-people.ts`, `treatment/treatment-acts.ts`, `treatment/treatment-facts.ts`
- **Read for context** (the callers and callees these files cross):
  - `api/csrm-notification/services/notification-service.ts` (notify), `notification-repository.ts` (readableNotifications) and `notification-projection.ts` (destinations)
  - `policies/csrm-authorization.ts` (the viewer facts), `api/csrm-assessment-request/services/request-lock.ts`, `withAssessmentLock`, `released-assessment-read.ts`
  - `api/csrm-risk/controllers/my-risks.ts`, `api/csrm-reminder-delivery` schema, `index.ts` (the reminder wiring)
  - `@strapi/database`'s transaction context (nested `onCommit`)
  - the web's `treatment-change-sheet.tsx`, `navigation.ts`, `navigation-counts.ts` and `requestor-home-presentation.ts`
  - records 1 and 2, 20-CONTEXT D-05 to D-28, 20-RESEARCH §R8, 20-PLAN-CHECK P20-E1 to E7a, and the 20-14 and 20-15 SUMMARYs
- **Counts:** critical 1, warning 12, info 7. Total 20.

## Findings

### BT-01 [critical] A tracked treatment whose only date is `targetDate` can never have its resolve date changed

- **Where:**
  - `apps/backend/src/csrm/treatment/treatment-acts.ts:272` (`resolveDate: governingTreatmentDate(facts)`)
  - `apps/backend/src/csrm/treatment/treatment-acts.ts:328-331` and `:343-344` (`currentValue`, `baseMatches`)
  - `apps/csrm/src/features/treatment/treatment-change-sheet.tsx:50-51`
- **What is wrong:** the two ends of the compare-and-set use different dates.
  - The tracking projection serves `resolveDate` as the governing date. That is `treatmentResolveDate`, or `targetDate` when no resolve date is set (G-16).
  - The change sheet sends that value back as `base.value`.
  - The server compares `base.value` with the raw `treatmentResolveDate` only.
- **Evidence:**
  - `treatmentTrackingStateOf`: `resolveDate: governingTreatmentDate(facts),`
  - `currentValue`: `if (field === "treatmentResolveDate") return dateOnly(risk.treatmentResolveDate);`
  - `baseMatches`: `case "change": return parsed.base.value === currentValue(risk, parsed.field);`
  - web: `if (kind === 'resolve-date') return tracking.resolveDate;`
- **Why it matters:**
  - Take a tracked treatment with `treatmentResolveDate` null and `targetDate` set. D-07 covers this case: an earlier release, whose "released treatment fields" carry the date. Every PATCH with `field: "treatmentResolveDate"` then fails with 409 `TREATMENT_CHANGED`.
  - The 409's `current` again carries `resolveDate` = `targetDate`, so the web's retry fails the same way. No route can recover.
  - D-12 and RISK-06 criterion 4 (a date change with a reason, by the risk owner or an analyst) break for these risks. So does SC5's "a date change with a reason clears it", for an overdue one. Only the daily run's Overdue then applies.
  - `treatment-acts.integration.test.ts` builds every fixture with `treatmentResolveDate`, so no test covers this.
- **Suggested fix:**
  - Compare the base with the governing date: in `currentValue`, `if (field === "treatmentResolveDate") return governingTreatmentDate(trackingFacts(loaded, risk));`. Keep the history row's `from` as the governing date.
  - Or serve the raw resolve date separately and have the web send that.
  - Add an integration test with a `targetDate`-only tracked Treat risk.
- **Confidence:** high on the mismatch. Medium on how many live risks are affected.

### BT-02 [warning] Refusal order: a 409 comes before the 400 body refusal

- **Where:**
  - `apps/backend/src/csrm/treatment/risk-people.ts:122-146` (`authorityRefusal`) and `:183-192`
  - `apps/backend/src/csrm/treatment/owner-risk-read.ts:116-119`
- **What is wrong:** two kinds of 409 are decided inside the authority step, before the body check:
  - G-11's `ACTOR_IS_RISK_OWNER`, `ACTOR_IS_EXECUTIVE_APPROVER` and `ACTOR_IS_TREATMENT_OWNER`;
  - `REVIEW_AUTHORITY_MISSING`.

  An invalid body therefore gets one of these 409s instead of the 400. A closed risk with a missing reviewer also gets `REVIEW_AUTHORITY_MISSING` before `RISK_CLOSED`.
- **Evidence:**
  - `return held ? refuse(409, held[1]) : null;` and `return refuse(409, "REVIEW_AUTHORITY_MISSING");` both sit inside `authorityRefusal`.
  - `if (input.bodyRefusal !== null) return refuse(400, input.bodyRefusal);` runs after it.
  - `risk-people.unit.test.ts:317-325` pins `REVIEW_AUTHORITY_MISSING` over a `bodyRefusal`, so the test enshrines the order.
  - In `admitOwner`, `RISK_NOT_RELEASED` (409) comes before `NOT_RISK_PERSON` (403). A participant with no part on an unreleased risk therefore gets 409, not 403.
- **Why it matters:** record 1, "Refusal order on every Phase 20 act", reads: "404 (cannot read) → 403 (…) → 400 (body) → 409 (state, including G-11's `ACTOR_IS_*`)". The lane brief requires 404, 403, 400, 409.
- **Suggested fix:**
  - Have `authorityRefusal` return only 403s.
  - Move the `ACTOR_IS_*` check and `REVIEW_AUTHORITY_MISSING` into `stateRefusal`, which runs after the 400.
  - In `admitOwner`, check the part (403) before `RISK_NOT_RELEASED`, or record the read's order as an amendment.
  - Update the unit test.
- **Confidence:** high.

### BT-03 [warning] An earlier release whose stored status is Complete is offered the wrong acts and cannot be reopened

- **Where:**
  - `apps/backend/src/csrm/treatment/owner-risk-read.ts:107` (`riskActStateOf`)
  - `apps/backend/src/csrm/treatment/treatment-acts.ts:139-142`, `:286-288` and `:341-342`
- **What is wrong:**
  - **The offered acts.** `riskActStateOf` sets `complete` from the raw `treatmentProgress`. `decideRiskAct` in the acts uses `effectiveTreatmentProgress`. For a D-07 earlier release (`treatmentProgress` null, stored `treatmentStatus` "Complete"), `allowedActs` therefore offers `set-progress` and `complete`, which the server refuses with 409 `TREATMENT_COMPLETE`. It also omits `reopen-treatment`.
  - **No reopening.** Reopening needs `base.completedAt` to be a valid instant (`if (completedAt === null) return { refusal: BODY_INVALID }`). Such a risk has no `treatmentCompletedAt`, so `completion` is null and no valid base exists. Even a forged base fails `baseMatches` (`instant(null)`).
- **Evidence:**
  - `complete: text(risk.treatmentProgress) === "Complete"`, against `complete: effectiveTreatmentProgress(facts) === "Complete"` in `treatment-acts.ts:319`.
  - The reopen parser at `:140-142`.
- **Why it matters:**
  - `allowedRiskActs` claims "exactly the acts decideRiskAct permits", and the web draws only the served acts (record 1, X-62).
  - D-10 says the treatment owner, the risk owner and an analyst may reopen while the risk is open. For these risks nobody can.
  - The register detail (`readAnalystPostRelease`) has the same defect.
- **Suggested fix:**
  - In `riskActStateOf`, read `effectiveTreatmentProgress` over the full tracking facts.
  - Let a reopening's base be `completedAt: null` when no completion facts exist. Match it with `instant(risk.treatmentCompletedAt) === null` while the effective progress is Complete.
  - Add a test with a stored-Complete earlier-release fixture.
- **Confidence:** high.

### BT-04 [warning] `actorPartOf` records a part that cannot act

- **Where:** `apps/backend/src/csrm/treatment/treatment-acts.ts:378-383`
- **What is wrong:** the function takes the first held part in `RISK_PARTS` order (risk-owner, executive-approver, treatment-owner, control-owner) and accepts it only if it is not executive-approver or control-owner. Otherwise it falls back to `first`.
  - A non-analyst who is both executive approver and treatment owner has `first` = "executive-approver". The row then records `actorPart: "executive-approver"`. D-13's table forbids that part every treatment act, and the person acted as treatment owner.
  - A human analyst who is executive approver and treatment owner is recorded as "security-analyst", though D-13 says "An analyst who holds a part acts in that part".
- **Evidence:**

  ```ts
  const first = RISK_PARTS.find((part) => parts.includes(part));
  if (first && first !== "executive-approver" && first !== "control-owner") return first;
  return viewer.isHumanAnalyst ? "security-analyst" : (first ?? "security-analyst");
  ```

- **Why it matters:**
  - The history row's part (D-19, P20-E1 F2) and the note's `authorPart` misattribute the act.
  - The analyst case also lets an analyst who is the executive approver set progress and change dates as the second line. That conflicts with D-13's sentence.
- **Suggested fix:**
  - Pick the first of `["risk-owner", "treatment-owner"]` the viewer holds, and fall back to "security-analyst" only when neither is held.
  - Have the pilot rule whether an analyst holding only the executive-approver or control-owner part may take treatment acts at all.
- **Confidence:** high on the mislabel. Medium on the analyst policy reading.

### BT-05 [warning] Analyst acts and decision reviews accept a withdrawn risk on a released assessment

- **Where:**
  - `apps/backend/src/csrm/treatment/analyst-acts.ts:224-241` (`decide`)
  - `apps/backend/src/csrm/treatment/risk-people.ts:156-159`
  - `apps/backend/src/csrm/treatment/decision-review.ts:92-97`
  - `apps/backend/src/csrm/treatment/owner-risk-read.ts:195-216`
  - `apps/backend/src/csrm/treatment/release-baseline.ts:186-193`
- **What is wrong:**
  - **Analyst acts.** For close, reopen, the residual review and control delivery, `stateRefusal` checks only `released` and `closed`. A risk withdrawn before release (Phase 16) whose assessment was then released passes. So an analyst can close it, re-rate it or record control delivery. That writes a release baseline and post-release history on a risk the active-risk rule removes from every reader.
  - **Decision reviews.** `isDecisionReviewApplicable` has no withdrawn conjunct, so a withdrawn Accept risk is reviewable by whoever can still read it.
  - **The register detail.** `readAnalystPostRelease` serves these acts as allowed.
  - **The wrapper.** `withReleasedRiskMutation` does not guard against a withdrawn risk either.
- **Evidence:**
  - `if (ANALYST_ACT_SET.has(act)) { if (act === "reopen-risk") return state.closed ? null : refuse(409, "RISK_NOT_CLOSED"); return state.closed ? refuse(409, "RISK_CLOSED") : null; }`, with no withdrawn fact in `RiskActState`.
  - `loadRiskPeople` computes `withdrawn` (`!isActiveRisk(risk)`), but no decider reads it.
- **Why it matters:**
  - The active-risk rule (Phase 16 D-13, carried on Phase 20's readers) is broken.
  - D-05 makes post-release changes for released risks only. Withdrawal stays pre-release (D-15).
  - `RISK_WITHDRAWN` already exists in the closed vocabulary.
- **Suggested fix:** add `withdrawn` to `RiskActState` and refuse every act with 409 `RISK_WITHDRAWN` (or 404 on the owner routes, as `admitOwner` does). Add `!withdrawn` to `isDecisionReviewApplicable` and its SQL twin.
- **Confidence:** medium-high. No test covers a withdrawn released risk on these acts.

### BT-06 [warning] `decision-waiting` counts from the round's opening, not from when the act became pending

- **Where:** `apps/backend/src/csrm/reminders/reminder-run.ts:268` and `:277`
- **What is wrong:** every pending act in the round gets `pendingSince: since`, where `since = instant(round.openedAt) ?? now`. An `awaiting-executive` act became pending when the owner decided, possibly days into the round. An act awaiting a "decide again" became pending when its decision was voided.
- **Evidence:** `const since = instant(round.openedAt) ?? now;` and `… pendingSince: since };`. 20-RESEARCH §R8 reads: "a risk's act became pending at the later of the round's `openedAt` and the latest decision row for that risk in that round".
- **Why it matters:**
  - Record 2 and D-25 define the kind as "from when the act became pending".
  - An executive approver whose act arrived on day 6 is told "A decision in CSRM has waited for you for 8 days" after two days.
  - The 20-14 fixture (`awaiting-owner`, round opened at now − 8 days) cannot detect this.
- **Suggested fix:** read the latest decision row per risk in the round (one batched query), and set `pendingSince = max(round.openedAt, latest.recordedAt)`. Add a fixture with an `awaiting-executive` risk whose owner decided late in the round.
- **Confidence:** high.

### BT-07 [warning] The run reminds an ineligible reviewer and never the eligible one; its review state disagrees with the act

- **Where:**
  - `apps/backend/src/csrm/reminders/reminder-run.ts:230-239`
  - compare `apps/backend/src/csrm/treatment/decision-review-act.ts:61-66`
- **What is wrong:** the run calls `decisionReviewers({ …, eligible: () => true })` and reminds `allowed[0]`.
  - For a Low or Moderate risk whose risk owner is inactive, the reminder goes to the inactive owner. `notify` drops it and the delivery is skipped as `not-readable`. The eligible executive approver is never reminded, though the act lets them confirm (their real eligibility puts them in `allowed`).
  - For a High or Critical risk whose approver is inactive, the act reads `reviewer-missing` (`REVIEW_AUTHORITY_MISSING`). The run reads `due-soon` or `overdue` and keeps claiming reminders that are skipped.
- **Evidence:** `decisionReviewers({ residualRating: risk.residualRating, riskOwner: …, executiveApprover: …, eligible: () => true })`, then `reviewer = … reviewers.allowed[0]`.
- **Why it matters:**
  - D-25 says the reviewer is D-17's.
  - D-17 names who holds the authority and says an inactive person means nobody eligible.
  - The run's state and its delivery target disagree with the act's.
- **Suggested fix:** use the act's eligibility (`eligibleReviewer`, batched, or `isEligiblePerson` over a populated read) in `riskCandidates`. Remind the first eligible allowed reviewer, and emit nothing in `reviewer-missing`.
- **Confidence:** medium.

### BT-08 [warning] `assessment-review-due` ignores the "assigned analyst" fallback

- **Where:** `apps/backend/src/csrm/reminders/reminder-run.ts:286-290`
- **What is wrong:** the recipient is `request.assignedAnalyst` only. The treatment escalation uses `loaded.assignedAnalystDocumentId`, which applies D-25's fallback to `approvedBy` while that person is still an eligible human analyst. The assessment reminder does not.
- **Evidence:** `const analyst = isRecord(request.assignedAnalyst) ? text(request.assignedAnalyst.documentId) : null;`, against `assignedAnalystOf` in `risk-people-repository.ts:88-91`.
- **Why it matters:** record 2 says "The assigned analyst is the request's current assignee … For a request released before Phase 13, it is the releasing analyst (`approvedBy`) while still an eligible human analyst". Pre-Phase-13 releases get no assessment-review reminder, against NOTIFY-02 criterion 1.
- **Suggested fix:** reuse `assignedAnalystOf`, with the same eligibility read, in `assessmentCandidates`, and the same in `reminderStillApplies`.
- **Confidence:** medium-high.

### BT-09 [warning] The sidebar and Home count `needsYou` differs from the needs-you list it opens

- **Where:**
  - `apps/backend/src/csrm/treatment/my-risks-repository.ts:287` and `:363-369`
  - consumed by `apps/csrm/src/config/navigation/navigation.ts:152`, `components/shell/navigation-counts.ts:55` and `features/home/requestor-home-presentation.ts:571-581`
- **What is wrong:**
  - `summariseMyRisks` calls `allItems(…, { decisions: false })`, so a pending decision on a risk under assessment never sets `needsYou`.
  - `listMyRisks` with `show=needs-you` includes those items (`needsYou = "decision"`).
  - The sidebar count and the analyst Home row show `summary.needsYou`, link to `/app/my-risks?show=needs-you`, and state "opening the needs-you list whose total equals it".
- **Evidence:**
  - `const pending = options.decisions ? held.filter(…) : [];` leaves under-assessment items with `needsYou` null in the summary.
  - In the list, `needsYou = "decision"`, and `matches` keeps `needsYou !== null`.
- **Why it matters:**
  - X-10 (each figure opens an equal list) breaks for anyone with a pending decision act.
  - D-20 keeps decisions counted on "My risk assessments", so the count must exclude them. The linked list must exclude them too.
- **Suggested fix:** give the count a list that excludes decisions. For example, add `show=needs-you` semantics without `decision` and a distinct query value (such as `needs-you-tracking`) for the count's `countHref`. Or count decisions on both, and state that in the UI-SPEC.
- **Confidence:** high.

### BT-10 [warning] The owner page serves the oldest 200 progress notes and silently drops the newest

- **Where:** `apps/backend/src/csrm/treatment/owner-risk-read.ts:24` and `:138-141`
- **What is wrong:** notes are read `sort: ["occurredAt:asc", "id:asc"], limit: NOTES_LIMIT` (200). Once a treatment has more than 200 notes, every new note is invisible on the owner page. There is no total and no paging.
- **Evidence:** `const NOTES_LIMIT = 200;` and `findMany({ … kind: { $eq: "progress-noted" } }, sort: ["occurredAt:asc", "id:asc"], limit: NOTES_LIMIT, … })`.
- **Why it matters:**
  - D-11 says notes are append-only and attributed, a timeline.
  - A bounded read must keep the newest, or say it is truncated. Here a reminder-driven note written today never appears.
- **Suggested fix:** read `occurredAt:desc, id:desc` with the limit, then reverse. Also serve a `notesTotal`, or a paged notes read.
- **Confidence:** high on the code. Low on how soon 200 is reached.

### BT-11 [warning] A `stub` provider outside development does not fail boot, against the approved record

- **Where:** `apps/backend/src/csrm/email/email-config.ts:28-31`, `:97-101` and `:141-165`
- **What is wrong:**
  - Record 2's boot posture (amended 2026-11-23, and D-28 as amended) reads: "A capture or `stub` transport configured outside Phase 14 D-12's double development key … fails boot with `MAIL_CAPTURE_NOT_ALLOWED`".
  - The code makes it mode `none` with a warning, as "executor decision 20-15-1, pending the pilot's confirmation".
  - No ruling in 20-PLAN-CHECK (P20-E1 to E7a) confirms it, and the record is not amended.
- **Evidence:** `* - a stub provider outside development and tests (MAIL_CAPTURE_NOT_ALLOWED) is mode none with that one warning, not a boot failure: executor decision 20-15-1, pending the pilot's confirmation`. Record 2 line 125 still says it fails boot.
- **Why it matters:** contract drift on a security posture (G-7, D-28). No email leaves in mode `none`, so the impact is the boot behaviour, not a leak.
- **Suggested fix:** obtain the pilot's ruling and amend record 2's "boot posture" bullet, or implement the boot failure.
- **Confidence:** high.

### BT-12 [warning] The send-time readability check reads every notification id the recipient can see

- **Where:** `apps/backend/src/csrm/email/email-sender.ts:173-175`
- **What is wrong:** each email send calls `readableNotifications(db, { recipientDocumentId, analystKinds, asOf })`, which returns every readable notification id for the recipient with no limit (`notification-repository.ts:473-479`). It then tests membership of one id.
- **Evidence:** `const readable = await readableNotifications(host.db.connection as never, { recipientDocumentId, analystKinds, asOf: now }); if (!readable.includes(String(notification.documentId))) …`
- **Why it matters:**
  - The lane's bounded-queries rule is broken: one unbounded read per send.
  - The same rule could be one existence query filtered on the notification id. As written, an analyst with tens of thousands of notifications pays the whole read on every retry.
- **Suggested fix:** add a `readableNotification(db, scope, documentId)` that applies the same `readableQuery` with `.where("n.document_id", id).first()`.
- **Confidence:** high.

### BT-13 [warning] The run's reminder writes are not under the request and risk locks the record names

- **Where:** `apps/backend/src/csrm/reminders/reminder-run.ts:247-250` and `:376-387`
- **What is wrong:** record 2, "The Run", says each subject "runs in its own transaction, which re-derives under the locks (request, then risk) before writing". `inSubjectTransaction` → `riskReminders` takes no lock. Only step 1's status write uses `withReleasedRiskMutation`. A treatment act that moves the date can commit between the run's read and its claim. The run then writes an in-app reminder for the superseded date. Only its email is later skipped as `superseded`.
- **Evidence:** `result.remindersWritten += await inSubjectTransaction(run, now, (trx, claimed) => riskReminders(run, trx, id, now, claimed));`, with no `withRequestLock` or `forUpdate`.
- **Why it matters:** contract drift, and D-25's "Reminders stop when … the date moves" is not exact for the in-app notification.
- **Suggested fix:** run the per-risk reminder step through `withReleasedRiskMutation` (or the request lock plus the risk `forUpdate`) as the record says. Alternatively, amend the record to say the in-app notification is best-effort under concurrency.
- **Confidence:** medium.

### BT-14 [info] The first failed send marks the delivery `failed`, not `pending` until the bound

- **Where:** `apps/backend/src/csrm/email/email-sender.ts:129` and `:210-213`
- **What is wrong:** record 2, "Delivery and Idempotency", says a failure "leaves the row `pending` until the third attempt, then `failed`". The sender writes `emailStatus: "failed"` on every failure and retries rows that are `failed` with fewer than 3 attempts. So `failed` does not mean terminal, and a later delivery report would misread it.
- **Evidence:** `return { emailStatus: "failed", emailErrorCode: code };` and `.whereIn("email_status", ["pending", "failed"])`.
- **Suggested fix:** write `pending` while `emailAttempts < reminderEmailMaxAttempts()`, else `failed`. Or amend the record.
- **Confidence:** high.

### BT-15 [info] A daily run that throws logs nothing and stops every later step

- **Where:**
  - `apps/backend/src/csrm/reminders/reminder-run.ts:362-391`
  - `apps/backend/src/index.ts:187`
- **What is wrong:**
  - Per-subject failures are caught, but a failure of a batch query (`batchesOf`) or of `waitingReminders`' round query propagates.
  - The start-up path catches and logs (`runStartupReminders`). The daily task (`daily: (current) => reminders.runReminders(…)`) does not. A failed daily run therefore writes no structured line (D-26), skips the remaining steps, and leaves a rejected promise to the scheduler.
- **Suggested fix:** wrap the daily trigger as the start-up one is, and catch per step so one step's query failure does not skip the rest.
- **Confidence:** medium.

### BT-16 [info] "My risks" truncates silently at 1,000 per branch, in no defined order

- **Where:** `apps/backend/src/csrm/treatment/my-risks-repository.ts:111` and `:118`
- **What is wrong:** both population queries apply `.limit(MY_RISKS_MAX)` with no `orderBy`, so which risks are dropped is arbitrary. The list's `total` and the summary count are then silently wrong.
- **Suggested fix:**
  - Order by `r.id`.
  - Read `MY_RISKS_MAX + 1` and log or flag truncation, or refuse with a clear error.
- **Confidence:** high on the code. Low on reaching the bound.

### BT-17 [info] Export chips name an empty assessment type "Not provided"; 20-UI-SPEC says "Not set"

- **Where:**
  - `apps/backend/src/csrm/exports/export-views.ts:267`, `:465` and `:997`
  - compare `exports/report-tables.ts:79` (`NOT_SET = "Not set"`)
- **What is wrong:** 20-UI-SPEC §6.1 (lines 324 and 330) words the empty type `Not set`, including the chip `Assessment type: …`. The report tables use "Not set", but the three export filter descriptions say "Not provided".
- **Suggested fix:** use `Not set` for `assessmentType === "none"` in the three chips.
- **Confidence:** high.

### BT-18 [info] Record 2 still requires a `nextInvocation()` assertion that the code deliberately does not make

- **Where:**
  - `apps/backend/src/csrm/reminders/reminder-schedule.ts:108-120`
  - `docs/contract-gaps/phase-20-reminders-and-email.md:82`
- **What is wrong:**
  - The record says "After registration, boot asserts the job's `nextInvocation()` is not null".
  - The 20-14 SUMMARY records the deviation: cron starts after bootstrap, and the parser replaces the check.
  - The approved record is not amended, so the record and the code disagree.
- **Suggested fix:** add a dated amendment to record 2's "The Run".
- **Confidence:** high.

### BT-19 [info] The run selects risks as released in SQL but acts on them as released in JS

- **Where:** `apps/backend/src/csrm/reminders/reminder-run.ts:102-104` and `:362-367`, with `release-baseline.ts:191`
- **What is wrong:** the two definitions of "released" differ:
  - `RELEASED_PARENT_SQL`: approved, with an approval date and an approver link;
  - `isReleasedAssessment`: also an `assessmentDate` and a released-owning request status.

  A risk the SQL counts as released but the JS does not is picked by the drift query every run. `withReleasedRiskMutation` then refuses it (`ReleasedRiskMutationError`), adding one failure per run forever. `my-risks` shows such a risk as "under-assessment".
- **Suggested fix:** have the run's subject step skip quietly when `loaded.released` is false (do not count it as a failure), or align the two predicates.
- **Confidence:** low to medium. It depends on whether such records exist.

### BT-20 [info] Analyst acts and decision reviews bypass the post-release field allowlist

- **Where:**
  - `apps/backend/src/csrm/treatment/analyst-acts.ts:311`, `:314`, `:331` and `:376`
  - `apps/backend/src/csrm/treatment/decision-review-act.ts:144`
  - compare `treatment-acts.ts:436-441` (`writeRisk`)
- **What is wrong:** `release-baseline-overlay.ts:24-26` says `RELEASE_TRACKED_RISK_FIELDS` "is every post-release writer's allowlist (D-06): a writer that touches a field outside it fails". Only the treatment acts enforce it. The analyst and decision-review writers call `documents.update` directly.
  - Today's fields are all tracked.
  - A future field added to a residual review or a decision review would not be in the baseline, and the released reads would show its live value.
- **Suggested fix:** route every post-release risk write through one guarded writer.
- **Confidence:** high, as a maintainability issue.

## Checked and sound

- **The due-state rule (D-09).** `deriveTreatmentDueState` and `applyTreatmentDueStatePredicate` follow the same order: not-tracked, then complete-or-closed, then no-target-date, overdue, due-soon and later. The not-applicable SQL is written out so a NULL action or comparison stays `not-tracked`. `deriveTreatmentStatus` and its SQL agree on the closed, Complete and Overdue branches. The governing date is `COALESCE(resolve, target)`. `today` and the window end are bound strings. Every fragment is a module constant.
- **Phase 7's untreated rule** now reads effective progress, and `dateWindowState` no longer routes through the treatment rule.
- **Release baseline (D-06).**
  - The lock order is request, then assessment, then risk `FOR UPDATE`, with `transacting(trx)`.
  - Both parent ids are re-checked under the locks.
  - `ensureReleaseBaseline` is serialised by the risk lock and rolls back with the act.
  - `afterCommit` work is queued and runs only after `withRequestLock` returns. A held lock requires the caller's queue.
  - The overlay is one query per assessment, keeps live values for unchanged fields, and projects people through `projectUser`.
- **Treatment acts.**
  - Closed body parsers (unknown key is 400). `TREATMENT_EVIDENCE_REQUIRED` covers an empty or missing statement.
  - A new resolve date must be after today and within 60 months.
  - Decided again under the lock, with `TREATMENT_CHANGED` carrying the current facts.
  - Status re-derived with a `status-derived` row that stores the governing date (P20-E1 F3). `treatment-assigned` written in the transaction.
  - The completion Undo window (120 s, completer only) restores the replaced progress.
- **Risk's people.**
  - `canReadRisk`: human analyst; part holder on a released, active risk; or a participant who may read now. Never the service identity or an unknown viewer.
  - Unrelated viewers and fabricated ids both get `TreatmentActError(404, "Not Found")`.
  - The SQL twin binds the viewer and takes link-table names from metadata, checked against `^[a-z][a-z0-9_]*$`.
  - The viewer comes from `ctx.state`'s policy facts, never the auth mode.
- **Separation of duties.**
  - Analyst acts are refused to the requestor (`OWN_REQUEST`) and to a part holder (`ACTOR_IS_*`). Only the order is at issue (BT-02).
  - A Security Analyst never confirms a decision review (`DECISION_NOT_PERMITTED` unless they are the reviewer).
  - Decision reviews read authority and interval only from `risk-scale.ts`.
- **The active-risk rule on readers.**
  - `my-risks` drops withdrawn risks in SQL (`applyActiveRisk`) and again in the batched read (`findRisks`, `720a6330`).
  - `admitOwner` returns 404 for withdrawn risks.
  - The run's `releasedRisks` and `roundCandidates` apply `activeRiskSql` and `isActiveRisk`.
- **The my-risks bounded queries (`dd34b66b`).** The population, one risk read per 200, and one decision read per 200 (`completingActFactsByRisk`, the same rows and order as `completingActFacts`). The acceptance read runs once per assessment, and only for the list.
- **Reminder idempotency.**
  - Claims are `INSERT … ON CONFLICT (reminder_key) DO NOTHING RETURNING id` with `.transacting(trx)`. The unique constraint is on the column.
  - The notification and the link are written in the same transaction.
  - Email is flushed through `onCommit`, and nested calls share the outer transaction's commit callbacks. I verified this in `@strapi/database`'s `transaction-context.js`, so a rolled-back act sends nothing.
  - The keys match record 2's table (tds, tod n = floor((d−1)/7), toe per episode, dw, drd lead/due/o{n}, ard lead/due).
  - One per person per event holds, with the treatment reminder outranking the escalation.
- **Send claim.** Compare-and-set on status, attempts < 3 and a 15-minute lease, bound as `Date`. Every exception is caught into `SEND_FAILED`. `flushPending` and `flush` are tracked with a `.catch`, so there is no unhandled rejection. The superseded and readability checks run at send time.
- **Email minimisation (D-28).**
  - `buildReminderEmail` takes a closed input: kind, record number (regex-checked), date, days, stage, relation and link. It copies only those.
  - The body has no title, statement, rating or name. It is plain text with an empty `html`.
  - The subject and wording match 20-UI-SPEC lines 501-506, with typographic apostrophes.
  - The link is built from `CSRM_WEB_PUBLIC_ORIGIN` with each segment encoded. No address is logged.
  - The capture transport is injected only in capture mode: development identity, `NODE_ENV` development and the `stub` provider. It creates each file exclusively.
- **Settings.** `CSRM_WEB_PUBLIC_ORIGIN` (exact origin, https outside development) and `CSRM_REMINDER_SCHEDULE` (five fields, range-checked, `off`) fail boot naming the setting, never the value. Both are read only on a CSRM-enabled boot.
- **History envelopes.** `actorPart` is a closed, optional key. `parseReleaseBaseline` is closed at every level and bounded (80 fields, 500 controls), and returns null on any deviation.
- **Exports.**
  - The my-risks export reads only `listMyRisks`, with the view built per request (no cross-request state).
  - The released export adds both override reasons.
  - The `not-tracked` due-state label is present.
- **Decision review dates.** One function and its SQL mirror, the SQLite epoch-ms versus PostgreSQL timestamp branch for the v1 exception, and the reviewer-missing SQL with `IS NOT NULL` first.

---

# Lane BA

# Phase 20 code review: lane BA (backend outside src/csrm, and the docs)

- **Lane:** BA (deep, read-only)
- **Scope:** the 74 files in `lane-BA.txt`: the api routes, controllers, services and policies; the content types; the bootstrap and seeds; index.ts's csrm lines; the generated types; the test fixtures; and the docs (the contract-gap records, specification.json's csrm operations, served-operations, the catalogue, the security and performance docs, and the design direction). The diff is `482463e9..HEAD`. lms content from the operator's merges was left out (P20-E3, P20-E7).
- **Counts:** critical 0 · warning 6 · info 6 (total 12)

## Findings

### BA-01 [warning] The control "Used in" figures by status use two unrelated predicates, so another control's status gets counted against this one

- **Where:** `apps/backend/src/api/csrm-administration/services/reference-usage.ts:102` and `:106`, read through `apps/backend/src/api/csrm-risk/services/risk-register.ts:717-725` and `:785-788`.
- **What is wrong:** `readControlUsage` counts `count({ control: documentId, mitigationStatus: status, state: "open" })` for each status. In the register, the `control` filter and the `mitigationStatus` filter are two separate `whereExists` subqueries over `implementationsOfRisk`. They never require the same implementation row. Take a risk that holds control X as `Implemented` and control Y as `Planned`. It is counted under X's `planned` figure, and X's `Planned: view the Risks with them` link lists it.
- **Evidence:**
  - `if (filters.control) { … query.whereExists((nested) => { implementationsOfRisk(nested).leftJoin(…implemented_control…).where("implemented_control.document_id", control); }); }`
  - `else if (filters.mitigationStatus) { … query.whereExists((nested) => { implementationsOfRisk(nested).where("implementation.control_status", status); }); }`
  - The response also names the figure `controlImplementationsByStatus`, but the value is a count of risks, not of implementations.
- **Why it matters:**
  - Record 1 (D-24, "Used in") says the control panel shows "control implementations by status".
  - 20-UI-SPEC §11.1 says "Mitigation controls by status … `{status}: view the Risks with them`", meaning this control's implementations in that status.
  - X-10's rule (figure equals list) holds, but both the figure and the list are wrong whenever a risk holds more than one control. An administrator retiring or reviewing a control would act on a wrong picture of its delivery.
- **Suggested fix:** when both `control` and `mitigationStatus` are set, apply one correlated `whereExists` that joins the implementation to its control link and filters `implemented_control.document_id = ? AND implementation.control_status = ?` (including the `none`, `any` and `not-provided` forms). Then add an integration test with a two-control risk.
- **Confidence:** high

### BA-02 [warning] Several allowed treatment-act successes in the authorization matrix cite proofs that never exercise them

- **Where:** `apps/backend/tests/fixtures/authorization-matrix.ts:1668`, `:1685` and `:1693`.
- **What is wrong:** these rows do not issue their allowed requests (no `exercisesAllowed`). They cite `provenBy` tests instead, and the cited tests do not perform the cited success:
  - **Set progress:**
    - `riskOwner` cites `TREATMENT_NOTES_PROOF`, which only adds notes.
    - `analyst` cites `TREATMENT_NOTES_PROOF` too.
  - **Completion:**
    - `riskOwner` cites `TREATMENT_REOPEN_PROOF`. In that test Jane, the treatment owner, completes and the risk owner only reopens.
    - `analyst` cites `TREATMENT_NOTES_PROOF`.
  - **Reopening:** `analyst` cites `TREATMENT_NOTES_PROOF`.
  - The SR-02 provenance check only verifies that the cited test sends some request as that actor (comment at lines 21-24), so these pass.
  - `grep` over `apps/backend/tests` finds no test in which the risk owner or a Security Analyst sets progress or completes a treatment, or in which an analyst reopens one.
- **Evidence:** `provenBy: { owner: [TREATMENT_PROGRESS_PROOF], riskOwner: [TREATMENT_NOTES_PROOF], analyst: [TREATMENT_NOTES_PROOF] }`. The notes test (`treatment-acts.integration.test.ts:142`) sends only `POST …/notes` as `riskOwner` and `analyst`.
- **Why it matters:**
  - Record 1's table, "Set progress, add a note, complete, reopen, add evidence": ✓ for treatment owner, risk owner and Security Analyst.
  - Cross-cutting check 10: a material workflow needs a test that would fail without it. If `decideRiskAct` wrongly refused the risk owner or an analyst on these acts, no backend test would notice, and the matrix would still report them as proven.
- **Suggested fix:** add one test per missing success (risk owner and analyst set progress; risk owner and analyst complete; analyst reopens), or make these rows `exercisesAllowed` with a fresh fixture. Then cite the exact test. Consider tightening SR-02 so the cited test must send the row's operation, not just any request as that actor.
- **Confidence:** high

### BA-03 [warning] Evidence refusals do not follow the contract order 404 → 403 → 400 → 409

- **Where:**
  - `apps/backend/src/api/csrm-treatment-evidence/controllers/treatment-evidence.ts:101-107` (upload) and `:125-131` (removal);
  - `apps/backend/src/api/csrm-treatment-evidence/services/treatment-evidence.ts:284-294`.
- **What is wrong:**
  - **Invalid body, upload and removal (controller):** the controller runs only the readers' rule (`listTreatmentEvidence` → 404 or `NOT_RISK_PERSON`) and then answers 400. So a control owner or an executive approver, who can read but may not upload, gets 400 for a malformed upload and 403 `TREATMENT_ACT_NOT_PERMITTED` for a valid one. A risk owner removing Jane's file gets 400 for a bad body and 403 for a good one.
  - **Upload ordering (service):** the service checks `ATTACHMENTS_NOT_CONFIGURED`, `ATTACHMENT_LIFETIME_LIMIT_REACHED` and `ATTACHMENT_LIMIT_REACHED` (409) before the invalid `noteId` (400, line 292).
- **Evidence:**
  - `// The readers' rule first … await listTreatmentEvidence(…); return refuse(ctx, 400, …)`
  - `if (before.active >= …) throw …409…; const note = await noteOnRisk(…); if (note === false) throw … new TreatmentEvidenceError(400)`
- **Why it matters:** record 1, "Refusal order on every Phase 20 act": 404 → 403 (grant, part, authority …) → 400 (body) → 409 (state). Cross-cutting check 2 states the same order. There is no existence leak (an unreadable risk still gets 404), but a person without the right sees a body error that implies the act was open to them.
- **Suggested fix:**
  - On an invalid body, run the act decision (`decideUpload`, and for removal the `decide` permission part) before answering 400.
  - In the service, validate `noteId` before the configuration and limit 409s.
- **Confidence:** high

### BA-04 [warning] The risk assessment list's division and business-unit filters match differently from the register, queue and reports

- **Where:** `apps/backend/src/api/csrm-assessment/services/assessment-scope.ts:129-130`.
- **What is wrong:**
  - **Assessment list:** filters with `{ assessmentRequest: { division: { $eqi: division } } }` (case-insensitive, no trim of the stored value).
  - **Every other Phase 20 scope:** uses `LOWER(TRIM(col)) = ?`. That includes `applyRiskRequestScope` (register, dashboard, risk-exposure report), `applyRequestScopeFilters` (queue, throughput report) and the register parser.
  - **Stored values:** they are not trimmed on write. The web's `request-schema.ts:166` is `division: z.string().nullish()`, and no backend write path trims it. The suggestions read returns the trimmed value (`request-field-suggestions.ts`).
  - **Result:** a request stored as `" Finance "` is found by `division=Finance` on the register, queue and reports, but not on the risk assessment list.
- **Evidence:** `if (division !== undefined) predicates.push({ assessmentRequest: { division: { $eqi: division } } });` compared with `query.whereRaw(\`LOWER(TRIM(${alias}.division)) = ?\`, [criteria.division.toLowerCase()])`.
- **Why it matters:** record 1 (D-22) says the type, division and business unit apply across the register, queue, lists and reports, matched "exactly after trim and case-fold" (risk-register-query.ts:187; collection-scope.ts:283). A filter chosen from a suggestion can return fewer assessments than the same filter returns risks elsewhere.
- **Suggested fix:** use the same trimmed, case-folded predicate on the assessment list (a raw `whereExists` through the request link with `LOWER(TRIM(…)) = ?`), or trim division and business unit on write and migrate existing rows.
- **Confidence:** medium. Whether it shows depends on stored whitespace, and nothing on the write path prevents it.

### BA-05 [warning] Record 2 still promises a boot guard on the cron rule that the code does not have

- **Where:** `docs/contract-gaps/phase-20-reminders-and-email.md:82`, against `apps/backend/src/csrm/reminders/reminder-schedule.ts:108-120` and `apps/backend/src/index.ts:181-188`.
- **What is wrong:** the approved record says "After registration, boot asserts the job's `nextInvocation()` is not null, because node-schedule silently ignores an invalid rule." 20-14 dropped that assertion (20-14-SUMMARY executor decision 2, `8d9dce0a`), and `registerReminderJob` only validates the rule's text pattern. No dated amendment or pilot ruling (P20-E1 to E7a) corrects the record.
- **Evidence:** `reminder-schedule.ts` comment: "Strapi schedules its jobs only when cron starts, after bootstrap, so no next invocation can be read here." The record line is unchanged.
- **Why it matters:**
  - The docs must match the code (lane focus).
  - The record is the approved contract (G-6) and states a protection that does not exist. A syntactically valid rule that node-schedule can never fire (for example `0 0 31 2 *`) passes the pattern check, schedules nothing, and fails silently. This is the failure research §R1 and Pitfall named.
- **Suggested fix:** add a dated pilot amendment to record 2 that replaces the sentence with what is built (pattern validation at read and a throw when `strapi.cron` is missing). Alternatively, restore the guard after cron starts, for example a `strapi.server` `listen` hook, or a check on the first `cron.jobs` read that logs and fails if the named job has no next invocation.
- **Confidence:** high

### BA-06 [warning] R-08-37's PostgreSQL checklist leaves out Phase 20's dialect-forked SQL and still owes 20-15's statement

- **Where:** `docs/security/phase-08-residual-risks.md:50` and R-08-37 (line 180).
- **What is wrong:**
  - **The dialect fork:** Phase 20 added the backend's only dialect-forked fragment in these reads:
    - `decision-review.ts`'s exemption date, `date(r.exemption_review_date / 1000, 'unixepoch')` on SQLite and `CAST(r.exemption_review_date AS DATE)` on PostgreSQL;
    - the client sniffing that picks it, `dialectOf` in `risk-register.ts:76-79`, which reads `connection.client.config.client` and falls back to SQLite for any other value.
    The register filter and sort, the my-risks reads and the reminder subjects use both. R-08-37's Phase 20 paragraph does not name either, so the PostgreSQL proof run has no instruction to check them, including the session time zone a `CAST(… AS DATE)` depends on.
  - **The missing statement:** the paragraph also says "20-15 records its executed statement here", but no later text records it, and 20-15-SUMMARY:85 lists PostgreSQL as not run.
- **Evidence:** `grep -c "unixepoch\|dialectOf\|exemption_review_date" docs/security/phase-08-residual-risks.md` → 0. The only "compare-and-set" text is the promise.
- **Why it matters:** cross-cutting check 9 (R-08-37 portability). A wrong date on PostgreSQL would shift every exception's review state by a day, or misread it, with no SQLite test able to show it.
- **Suggested fix:** extend R-08-37's Phase 20 paragraph with:
  - the exemption-date fork and its time-zone assumption;
  - `dialectOf`'s client names;
  - `is_exempted = TRUE`;
  - 20-15's executed compare-and-set `UPDATE`, in place of the promise.
- **Confidence:** high

### BA-07 [info] Record 1 gives the evidence removal body as `{ removed }`, but the contract and code use `{ data: { removed } }`

- **Where:** `docs/contract-gaps/phase-20-treatment-tracking.md:212` and `:289`, against `TreatmentEvidenceRemovalRequest` in specification.json and `treatment-evidence.ts` (controller, `removalBody`).
- **Evidence:** record: "`PUT …/removal` (`{ removed: boolean }`)". Specification: `{"data": {"removed": boolean}}`, required, `additionalProperties: false`. The matrix row sends `{ data: { removed: true } }`.
- **Why it matters:** the docs must match the code. A reader building from the record would send a body the server refuses with 400.
- **Suggested fix:** correct the two record lines to `{ data: { removed: boolean } }`.
- **Confidence:** high

### BA-08 [info] Query-string 400s come before the readability 404 on the tracking and owner-read routes

- **Where:**
  - `apps/backend/src/api/csrm-risk/controllers/risk-tracking.ts:45` and `:66` (`closedQuery`);
  - `apps/backend/src/api/csrm-risk/controllers/my-risks.ts:92` (findOne) and `:100` (`pageOf` runs before `readOwnerRiskHistory`).
- **What is wrong:** an unrelated Requestor who adds a stray query key gets 400 before the record rule runs. The order should be 404 → 403 → 400 → 409. Parity holds, because a fabricated id gets the same 400, so nothing leaks.
- **Suggested fix:** decide readability (and the part) first, then refuse the query. Or record this as the deliberate exception for query strings in record 1's refusal order.
- **Confidence:** high

### BA-09 [info] The time-relative fixtures do not fully reconcile what Phase 20 lets change, and their keys pile up across days

- **Where:** `apps/backend/src/bootstrap/seed-treatment-reminders.ts:84-95`, and `apps/backend/src/bootstrap/seed-analyst-insights.ts:307-327` with its `risk()` helper (lines 225-255).
- **What is wrong:**
  - **What `treat()` resets:** it sets `closureDate: null` and clears the completion time and person.
  - **What it leaves:** `closedBy`, `closureReason`, `treatmentEvidence` and the decision-review facts. A fixture risk closed or completed during a development session restarts open, with stale closure and evidence facts.
  - **Phase 7's new tracked pair:** the `risk()` helper resets `treatmentStatus` and `targetDate` only. A set `treatmentProgress` or `treatmentResolveDate` survives restarts and moves the pair out of the alerts it exists for (P20-E2).
  - **Accumulating keys:** the dates are relative to today and the reminder keys include the governing date, so a reused database gains a new `treatment-due-soon` or `treatment-overdue` notification for the same fixture each day. P20_SC5's `toBe(1)` on the moved-date reminder for `RSK-E2E-P20-LATER30-001` only holds on a fresh database.
- **Why it matters:** fixtures should come back to a known state at each start (seed-plan), and the write discipline for closure facts. This is development only.
- **Suggested fix:** reset every `RELEASE_TRACKED_RISK_FIELDS` member in both seeds, and note in the seed that the reminder fixtures assume a fresh database (or filter SC5's count by today's key).
- **Confidence:** medium

### BA-10 [info] Policy literals are duplicated, with leftover casts and an odd declaration

- **Where:** `apps/backend/src/policies/csrm-authorization.ts:282-291`, `:396-425`, `:469-474` and `:709`; `apps/backend/src/index.ts:30-31`.
- **What is wrong:**
  - **Duplicated literals:** the four post-release literals appear three times (`HUMAN_ANALYST_ONLY_OPERATIONS`, `SERVICE_IDENTITY_REFUSED_OPERATIONS`, `POST_RELEASE_REVIEW_OPERATIONS`), and the 24 Phase 20 literals are typed out again. They should be spread from `CSRM_RISK_TRACKING_OPERATIONS`, `CSRM_POST_RELEASE_OPERATIONS`, `CSRM_MY_RISKS_OPERATIONS`, `CSRM_TREATMENT_EVIDENCE_OPERATIONS` and `CSRM_REFERENCE_USAGE_OPERATIONS`, as Phase 18 did with `...SAVED_VIEW_OPERATIONS`. A later rename in operations.ts would silently drop a refusal.
  - **Needless cast:** `notificationAnalystKindsFor` passes `{ documentId } as never`, although `IdamBoxIdentity` is exactly `{ documentId: string; id?: number }`.
  - **Declaration placement:** in index.ts, `const reminderSettings` is declared in the middle of the import block.
- **Suggested fix:** spread the operation constants, drop the `as never`, and move the `WeakMap` below the imports.
- **Confidence:** high

### BA-11 [info] The evidence projection offers Remove and Restore to people the service then refuses

- **Where:** `apps/backend/src/api/csrm-treatment-evidence/services/treatment-evidence.ts:146-147` compared with `:410-417`.
- **What is wrong:**
  - **What the projection checks:** `canRemove` is true for the uploader, and `canRestore` for the remover.
  - **What the service also requires:** a current "worker" part (human analyst, treatment owner or risk owner).
  - **The mismatch:** an uploader who has since become only a control owner (parts are current, D-13) still reads `canRemove: true`, then gets 403 `TREATMENT_ACT_NOT_PERMITTED`.
- **Why it matters:** X-62 says controls a viewer may not use are not drawn. The projection should be the server's own decision.
- **Suggested fix:** compute both flags from the same predicate `decide` uses.
- **Confidence:** high

### BA-12 [info] The suggestions read's scan cut and its contract description disagree with its rule

- **Where:**
  - `apps/backend/src/api/csrm-administration/services/request-field-suggestions.ts:11-12` and `:52-55`;
  - both catalogue copies, `function.risk_assessment_requests.field_suggestions_api.api.01`.
- **What is wrong:**
  - **The scan cut:** the comment says "a larger match set is cut oldest first", but `sort: ["id:asc"], limit: 2_000` keeps the oldest 2,000 matches and drops the newest. Past 2,000 matching requests, recently introduced values are never suggested.
  - **The catalogue wording:** the catalogue says "from the requests the caller may read". The record and the code say a non-analyst gets only "requests they raised", which is narrower than what a participant may read.
- **Suggested fix:** fix the comment, or keep the newest rows (select the distinct folded values in SQL instead). Align the catalogue sentence with record 1's rule in a contract-delta edit.
- **Confidence:** high

## Checked and sound

- **Routes, policy and grants (check 1):**
  - All 24 Phase 20 routes sit in new route files (`csrm-risk/routes/my-risks.ts`, `risk-tracking.ts`, `csrm-treatment-evidence/routes/treatment-evidence.ts`, `csrm-administration/routes/reference-usage.ts`). Each names `idambox-keycloak`, `global::csrm-app-enabled` and `global::csrm-authorization` with its operation literal.
  - In `my-risks.ts`, `summary` and `export` come before `:riskId`.
  - The usage reads carry `requireAnalystAdministrationScope`; the suggestions read carries none.
  - The literals match the catalogue URLs and the served-operations entries: the close is served from `risk-tracking.ts` as `post_release_api.api.01`, with no Phase 20 entry left unserved or uncatalogued.
  - All 24 operations appear in specification.json with their 400, 403, 404 and 409 responses, and `TreatmentConflictResponse` appears only on the treatment acts.
- **The catalogue:**
  - The two copies are byte-identical (`cmp`).
  - `role.security_analyst_agent` holds none of the six new Functions.
  - `post_release_api` is `role.security_analyst` only.
  - The four `.api.03` usage reads sit in the analyst-only Administration details Functions.
  - Close Risk moved with its name and URL kept and its description replaced verbatim, and note 8 was corrected.
  - Note 19 names every Phase 20 Function.
  - The orphaned `risk_details.api.05` row is removed on seeded databases by BE2-08's sweep (`seed-csrm-data.ts:1006-1028`).
- **HUMAN_ANALYST_ONLY_OPERATIONS** gains the four post-release acts and the four usage reads. **SERVICE_IDENTITY_REFUSED_OPERATIONS** gains all 24. The decision review is correctly not human-analyst-only.
- **Content types against the approved records:**
  - `csrm-risk` gains exactly the eight attributes, appended after `acceptanceState`, with the person relations unidirectional.
  - `csrm-treatment-evidence` matches record 1's table and Phase 14's bounds (fileName 1 to 255, byteSize 1 to 26,214,400, sha256 64), with no AI fact, `draftAndPublish: false` and core router `only: []`.
  - `csrm-reminder-delivery` matches record 2: `reminderKey` has `column.unique` and no attribute `unique`, and core router `only: []`.
  - `contentTypes.d.ts` gains the Phase 20 types in 20-03's commits; the other additions are lms's.
- **Evidence service (check 6):**
  - Phase 14's screen, limits (25 MB, 20 active, 60 lifetime), storage port, quarantine and rescan scheduler, verified download and integrity failure are reused.
  - Removal is soft; restore is by the remover and is refused when the risk is at its active limit; `ATTACHMENTS_CLOSED` applies after closure.
  - Writes go through `withReleasedRiskMutation`, with history rows and stored bytes deleted on a refusal under lock.
  - A file on another risk gets 404, and a participant without a part gets 403 `NOT_RISK_PERSON`.
- **Requestor isolation (check 2):** the controllers map every service 404 to a bare `Not Found` with no reason (risk-tracking, my-risks, treatment-evidence), and evidence `refused()` logs nothing for a 404.
- **History service:**
  - The null actor is allowed exactly for `scheduled-run`.
  - Only the person-act sources may write the released-only kinds, and the run may write only `status-derived` and `release-baseline`.
  - Text bounds are 2,000 for notes and rationales and 500 for reasons; the Undo reason on `treatment-reopened` is optional.
  - `actorPart` is required on `post-release` rows and refused elsewhere.
  - The owner read is limited to the baseline plus `post-release` and `scheduled-run` rows, with actor visibility, and the baseline is served without its envelope.
- **Released reads stay released (D-06):** the participant detail, the analyst detail (`loadReviewContext`), the acceptance read facts, `loadAnalystAssessmentRiskDetails` (table and export) and the control implementations are overlaid through the baseline. Each is a no-op before release.
- **The treatment-assigned notice at release** is sent in the release transaction to each Treat risk's owner, in the app only.
- **Notifications:**
  - The eight kinds, the `treatment-owner` part, the system actor (null only for system shapes), the explicit recipients, the returned ids and the risk subject all match the Phase 19.1 amendment.
  - Readability by part goes through link tables on a released, active risk.
  - The analyst risk kinds require the register-detail read; the escalation names the treatment owner from facts.
  - The only caller that reads `notify`'s return value is the reminder run.
- **Register, reports and dashboard (checks 5 and 9):**
  - Treatment status, due state, progress and the decision review read through the one rule's SQL twins on a bound `today`.
  - The accepted marker excludes `not-confirmed` in the register, dashboard and reports.
  - The request scope is shared (`applyRiskRequestScope`, `applyRequestScopeFilters`) with every value bound.
  - The report export passes the scope through `parseReportRequest`.
  - The row facts read is one query plus one decision read per page.
- **Saved views:** `risk-register` definitions are parsed by the register's own closed parser, entry by entry, so a view grants nothing.
- **index.ts (shared-backend rule):**
  - The csrm lines are additive and gated through `readCsrmReminderSettings` (null when CSRM is off).
  - The start-up run catches its own failure, and the email sender drains in `destroy()`.
  - The evidence rescans start and stop beside Phase 14's.
  - lms lines were not judged.
- **Seeds:** `seedTreatmentReminders` sits behind `csrmUatFixturesEnabled()`, after the other CSRM fixtures and before the start-up run. P20-E2's released, tracked Phase 7 pair is Treat with its window offsets.
- **Docs:**
  - The Phase 20 amendments in phase-07, 14, 16, 17, 17.1 (both), 18 (both), 19 and 19.1 match the code they describe (kinds, sources, null actor, `actorPart`, overlay, `NOT_RISK_PERSON`, kinds and parts).
  - The performance baseline's third override matches P20-E5.
  - The design direction's X-59 to X-67 entries are consistent with record 2's email content rule.

---

# Lane BX

# Phase 20 code review: lane BX (backend tests)

- **Lane:** BX. Phase 20's backend tests under `apps/backend/tests`, plus `tests/helpers/strapi-http-harness.ts`. Depth: deep. Read-only.
- **Files reviewed (56):** every path in `lane-BX.txt`. That is 21 new files and 35 modified ones. Each modified file was read through its diff from `PHASE_20_BASE` (`482463e9`) to HEAD. The new material-workflow files were read whole. For context I also read: `tests/fixtures/authorization-matrix.ts` (Phase 20 rows), `tests/helpers/matrix-provenance.ts`, `src/policies/csrm-authorization.ts` (the operation sets and the denial wording), `src/csrm/reminders/reminder-run.ts` and `reminder-schedule.ts`, `src/csrm/email/email-config.ts`, `src/index.ts` (the reminder boot), the evidence service, the my-risks repository, Strapi's cron provider, and the catalogue at base and at HEAD.
- **Counts:** critical 0, warning 12, info 5. Total 17.

## Findings

### BX-01 [warning] The matrix's proof of the risk owner's and the analyst's treatment acts cites tests that never perform those acts
- **Where:** `apps/backend/tests/treatment-acts.integration.test.ts:142-165` and `:215-231`, as cited by `tests/fixtures/authorization-matrix.ts` (`treatmentActRows`).
- **What is wrong:** the matrix does not issue the allowed requests for set progress, completion or reopening (`exercisesAllowed` is false). Instead it cites mounted tests as proof:
  - set progress: `provenBy: { owner: [TREATMENT_PROGRESS_PROOF], riskOwner: [TREATMENT_NOTES_PROOF], analyst: [TREATMENT_NOTES_PROOF] }`;
  - completion: `riskOwner: [TREATMENT_REOPEN_PROOF], analyst: [TREATMENT_NOTES_PROOF]`;
  - reopening: `analyst: [TREATMENT_NOTES_PROOF]`.

  The notes test only posts notes (`POST …/notes` for the three identities). In the reopen test, Jane completes the treatment (`h.identities.owner, "POST", …/completion`) and the risk owner only reopens it. `provenanceFailures` (`tests/helpers/matrix-provenance.ts`) checks only that the cited body mentions `identities.riskOwner` or `identities.analyst`, so these citations pass mechanically. A grep of `tests/*.ts` finds no test in which the risk owner or Bob sets progress or completes, and none in which Bob reopens a treatment.
- **Why it matters:** in D-13's act table the risk owner and the Security Analyst set progress and complete, and the analyst reopens (D-10). Rule 10 says "a material workflow has a test that would fail without it." If the act service refused the risk owner's or the analyst's completion, every test would still pass. Completion recording `part: "risk-owner"` or `"security-analyst"` is also unproven.
- **Suggested fix:** in `treatment-acts.integration.test.ts`, add one test in which the risk owner sets progress and completes, asserting `completion.part === "risk-owner"`. Add one in which Bob sets progress, completes and reopens with a reason, asserting `"security-analyst"`. Point the three matrix citations at those tests.
- **Confidence:** high.

### BX-02 [warning] Separation of duties and several refusals on the analyst acts and the decision review are proven only in a unit test of the predicate, never through the routes
- **Where:**
  - `apps/backend/tests/analyst-acts.integration.test.ts:61-117`;
  - `apps/backend/tests/decision-review.integration.test.ts:47-78`;
  - `apps/backend/tests/acceptance-rounds.integration.test.ts:394-406`.
- **What is wrong:** the only separation-of-duties case through a mounted route is `ACTOR_IS_TREATMENT_OWNER` on close (`analyst-acts…:81-82`). A grep across `tests/` shows the other refusals appear only in `risk-people.unit.test.ts`, which tests `decideRiskAct` with hand-built facts, or only in the parts listed:
  - `OWN_REQUEST` (G-1) for a released-risk act;
  - `ACTOR_IS_RISK_OWNER` and `ACTOR_IS_EXECUTIVE_APPROVER` (G-11) for close, reopen, the residual review and control delivery;
  - `REVIEW_AUTHORITY_MISSING`;
  - `RISK_NOT_RELEASED` for the analyst acts and the decision review (integration covers only notes, at `treatment-acts…:164`);
  - `RISK_CLOSED` for the residual review and control delivery;
  - the executive approver as the reviewer of a High or Critical acceptance.

  Meanwhile `acceptance-rounds.integration.test.ts:399-406` exempts all ten acts from the round lock on the stated ground that each is "refused before release with RISK_NOT_RELEASED". Only one of the ten is shown to do so.
- **Why it matters:**
  - D-13 and G-1/G-11 say an analyst who raised the request, or who holds a part, never reviews or closes as the second line.
  - D-30 asks for "every operation and every refusal in `<authorisation>`" as Strapi integration tests.
  - The controller builds the facts the predicate reads (the requestor, the assigned analyst and the parts). A wiring error there, such as comparing the wrong user, is invisible to the unit test.
- **Suggested fix:** add integration cases, each with persistence deep-equal after the refusal:
  - a request raised by Bob, where his close is `403 OWN_REQUEST`;
  - Bob as risk owner, then as executive approver, where the residual review is `409 ACTOR_IS_RISK_OWNER` / `409 ACTOR_IS_EXECUTIVE_APPROVER`;
  - close, residual review and decision review on an unreleased risk, each `409 RISK_NOT_RELEASED`;
  - a High acceptance reviewed by the executive approver (200) and refused to the risk owner;
  - an inactive approver, giving `409 REVIEW_AUTHORITY_MISSING`.
- **Confidence:** high.

### BX-03 [warning] The policy test was narrowed in a way that hides the usage reads' wrong refusal wording, and the oracle locks export wording onto every Phase 20 refusal of the service identity
- **Where:** `apps/backend/tests/authorization-policy.unit.test.ts:1341` (the narrowed test), `:1214-1221` (the oracle) and `:1238-1243` (the oracle applied).
- **What is wrong:**
  - **The narrowing.** 20-08 changed `if (!HUMAN_ANALYST_ONLY_OPERATIONS.has(operation)) continue;` to `if (!HUMAN_ANALYST_ONLY_OPERATIONS.has(operation) || !operation.split("?")[0].endsWith("/export")) continue;`. The new test at `:1357` covers only the four analyst acts. 20-12 then added the four `GET …/usage` reads to both sets (`csrm-authorization.ts:286-289, 397-401`), and the narrowed loop now skips them.
  - **The usage reads' wording.** `humanAnalystDenialMessage` (`csrm-authorization.ts:476-506`) has no branch for them, so a human who holds a usage FunctionApi outside the analyst role is told "CSRM questionnaire governance requires a human Security Analyst." No test sees this.
  - **The oracle.** `serviceIdentityRefusal` in the test falls through to `EXPORT_REFUSED_TO_AUTOMATION` for every Phase 20 non-export member: the five treatment acts, the four evidence routes, the decision review, the five my-risks reads, the usage reads and the suggestions. The loop at `:1241` therefore asserts that the service identity is refused treatment progress with "CSRM exports are refused to automation identities."
- **Why it matters:** BE2-06, as written in the policy's own comment, says each non-export family "refuses in its own sentence, never the exports'". 17.1 and 17.2 each received a sentence and a test oracle. Phase 20's refusals read as export refusals, and the test pins that drift instead of catching it.
- **Suggested fix:** restore the base loop, or iterate every operation in both sets with a per-family expected sentence. Give Phase 20's families their own sentences in `serviceIdentityDenialMessage` and `humanAnalystDenialMessage` (a usage branch). Add literal Phase 20 lists to the test's oracle, as was done for 17.1 and 17.2. If a record must fix the sentences first, raise it as a contract gap.
- **Confidence:** high.

### BX-04 [warning] The tests of the breakdowns by assessment type are vacuous for every typed row
- **Where:**
  - `apps/backend/tests/analyst-reports.integration.test.ts:904-938`, with the fixture at `:266-273`;
  - `apps/backend/tests/analyst-dashboard.integration.test.ts:576-588`, with the fixtures at `:247`, `:283` and `:324`.
- **What is wrong:** no report or dashboard fixture request sets `assessmentType`. A grep finds the field only in the assertions, and the schema has no default. Every fixture risk therefore falls in the `null` ("Not set") row, and the other rows are all zero:
  - `TYPE_CELL_DIFFERS_Project/BAU/Other_*`, `TYPE_ROW_TOTAL_DIFFERS_*`, `TYPE_FILTER_NOT_THE_REGISTER` and `HOME_TYPE_*_Project/BAU/Other` all compare 0 with 0.
  - `THROUGHPUT_TYPES_NOT_THE_RELEASES` holds whatever row the releases land in.

  A report that ignored the request's type, putting every risk in "Not set", would pass. The register's own `assessmentType=none` list would equal that row, because nothing is typed.
- **Why it matters:** D-22 says "a breakdown by type, and filters for type, division and business unit", and that the Home's exposure figures break down by type. X-10 requires every figure to equal its list. Only the narrowing check (`TYPE_FILTER_DOES_NOT_NARROW_THE_OTHER_ROWS`) has teeth.
- **Suggested fix:** give the report and dashboard fixture requests a mix of `Project`, `BAU`, `Other` and unset (with a division and business unit). Assert at least one non-zero cell in each typed row before the equality loop. Add a throughput fixture whose release counts in a typed row.
- **Confidence:** high.

### BX-05 [warning] The check that selectors and pickers carry no usage is behind a guard that skips it
- **Where:** `apps/backend/tests/reference-usage.integration.test.ts:110-115`.
- **What is wrong:**
  - `const selector = await read("/api/v1/information_systems?q=", harness.identities.owner); if (selector.status === 200) { assert.ok(!JSON.stringify(selector.body).includes('"usage"'), …) }`
  - `const picker = await read("/api/v1/controls", harness.identities.serviceAnalystAgent); if (picker.status === 200) assert.ok(…)`

  Whenever either call answers anything other than 200 (for example a 403 or a 400 on `q=`), the assertion is skipped and the test passes. No status is asserted, so the test cannot tell "no usage disclosed" from "never checked".
- **Why it matters:** F-W8 and D-24 say usage figures are analyst reads, so a Requestor's selector or the agent's picker must never carry them. This is a disclosure boundary.
- **Suggested fix:**
  - Call the real Requestor selector path and the agent's picker path that the web uses.
  - Assert `status === 200` first.
  - Assert that at least one row is present.
  - Then assert there is no `usage` key.
- **Confidence:** medium. I could not run the test to see which status each call returns. The guard is vacuous for any non-200 answer.

### BX-06 [warning] The evidence holder's quarantine, integrity, limit and re-scan paths have no test
- **Where:**
  - `apps/backend/tests/treatment-evidence.integration.test.ts` (whole file);
  - `src/api/csrm-treatment-evidence/services/treatment-evidence.ts:385-397` and `:486-570`.
- **What is wrong:** the evidence tests cover a clean upload, a clean download, empty and disallowed-type uploads, and removal. Nothing in `tests/` exercises any of the following for treatment evidence (a grep for `rescanPendingTreatmentEvidence`, `ATTACHMENT_QUARANTINED`, `ATTACHMENT_INTEGRITY_FAILED` and `ATTACHMENT_LIMIT_REACHED` outside the request-attachment tests finds only the reason list):
  - a pending (quarantined) or blocked file refused on download;
  - a tampered stored file refused with `ATTACHMENT_INTEGRITY_FAILED`;
  - the 25 MB size limit, the 20-active-file limit and the lifetime limit per risk (`maxActivePerRisk`, `maxStoredPerRisk`);
  - `rescanPendingTreatmentEvidence` and `startTreatmentEvidenceRescans`, whose own comment says it is exported for "tests and the scheduler".

  The test title "with its digest checked" asserts only that the bytes round-trip. The verified-download path is never shown to refuse.
- **Why it matters:** D-18 and cross-cutting check 6 ask for Phase 14's screening, its size and type limits, the verified download and the re-scans. The evidence service is a second holder with its own queries, lock (`withRequestLock`) and `risk` populate, so Phase 14's tests on request attachments do not cover it. T-20 threats on evidence depend on the quarantine gate.
- **Suggested fix:** add integration cases on evidence:
  - set a record `scanStatus: "pending"`, expect 409 `ATTACHMENT_QUARANTINED`; the same for `"blocked"`;
  - overwrite the stored bytes, expect `ATTACHMENT_INTEGRITY_FAILED`;
  - make 20 active uploads, expect the 21st refused;
  - call `rescanPendingTreatmentEvidence` with a stub scanner, once clean and once infected, and expect the bytes deleted on infected.
- **Confidence:** high.

### BX-07 [warning] The reminder run's per-act evaluation, its repeats, concurrency, closure stop and assessment-review kind are unproven
- **Where:**
  - `apps/backend/tests/reminder-run.integration.test.ts:42-79`;
  - `apps/backend/tests/treatment-reminders-seed.integration.test.ts:195-227`;
  - `src/csrm/treatment/treatment-acts.ts:521` and `src/csrm/treatment/decision-review-act.ts:166`.
- **What is wrong:**
  - **Per-act evaluation (D-26).** "for one risk inside the transaction of every treatment act and decision review … a date moved into the lead reminds at once, and a date moved out of Overdue stops its reminders." `evaluateRiskReminders` is called from both acts, but no test asserts its effect through an act. The only test caller is `email-delivery…:132`, which calls it directly. For example, no test moves a date into the lead with `PATCH …/treatment` and expects a `treatment-due-soon` notification.
  - **Repeats.** "every seven days while overdue" and "at the lead, on the date, then every seven days" are tested only in `reminder-rules.unit` (keys). No integration run uses a clock 8 or 15 days on.
  - **Concurrency.** "safe to run in two processes": no concurrent `runReminders` or `evaluateRiskReminders` test exists. `treatment-schema…:336` tests a hand-written raw insert, not `claimReminderDelivery`.
  - **Overdue out, and closure stops reminders (D-15, D-25).** No run asserts either.
  - **`assessment-review-due`.** Never produced by a run in any test. It appears only in the unit, email-content and readability tests.
  - **Escalation.** `reminder-run…:75-76` asserts only `escalated.includes(f.riskOwner)`. It never asserts the assigned analyst, and never asserts exactly the two recipients.
- **Why it matters:** D-30 lists for the Strapi integration tests "the run with an injected clock: Overdue in and out, each kind, the repeats, the escalation, idempotency on a repeated and a concurrent run". Several of these are missing.
- **Suggested fix:**
  - Run `runReminders` with `now` advanced by 8 and 15 days and expect `treatment-overdue` n1 and n2.
  - Run two `runReminders` with `Promise.all` and expect one row per key.
  - Close the risk and expect no further reminder.
  - Seed an assessment with a `nextReviewDate` in the lead and expect `assessment-review-due` to the assigned analyst.
  - Move a date with `PATCH …/treatment` and assert that the due-soon notification is written in that request.
  - Assert the escalation recipients `deepEqual` `[analyst, riskOwner]`.
- **Confidence:** high.

### BX-08 [warning] The "no send before commit" test passes whether the send waits for the commit or not
- **Where:** `apps/backend/tests/email-delivery.integration.test.ts:125-140`.
- **What is wrong:** the test claims a delivery inside a transaction, throws, and asserts that no capture file and no delivery row exist. Suppose a regression flushed the claim before the commit. The flush runs outside the transaction:
  - with SQLite's single writer, or with read-committed isolation, it cannot see the uncommitted row;
  - after the rollback the row is gone.

  Either way nothing is sent and the assertion holds. The test therefore cannot tell `onCommit(…flush…)` (`reminder-run.ts:134-137`) from an eager flush.
- **Why it matters:** D-27 says "email goes out after the commit, never inside a transaction". The property matters most on PostgreSQL, where an eager flush racing the commit could send a reminder whose transaction then rolls back.
- **Suggested fix:** attach a recording mailer and, inside a transaction that commits, assert that `sent.length === 0` after the claim and before `return`. After the commit and `emailSenderDrain()`, assert `sent.length === 1`. Alternatively, spy on `emailSender(backend).flush` and assert it is called only after the transaction resolves.
- **Confidence:** medium.

### BX-09 [warning] The shared fixture changes the released record behind the wrapper, so release with a treatment owner other than the decider is never exercised
- **Where:**
  - `apps/backend/tests/helpers/strapi-http-harness.ts:3410-3418` (`seedReleasedTrackedAssessment`);
  - `apps/backend/tests/phase20-notifications.integration.test.ts:40-44`.
- **What is wrong:** `decideForReleaseAndClose` (`harness:3256`) records the Treat decision with `treatmentOwnerId: decider.documentId`, so at release the risk owner persona owns the treatment and is the person told. The fixture then overwrites `treatmentOwner` (default Jane) and optionally `treatmentResolveDate` with `backend.documents(...).update`. That write bypasses `withReleasedRiskMutation`, so it writes no baseline, no history row and no `treatment-assigned`. As a result:
  1. **Every "released read unchanged" proof starts from an altered record.** These proofs (`release-baseline…:122-160`, `treatment-acts…:85-105`) take their before-image after this change. The first real act then records Jane as the treatment owner "as released", although the released decision named someone else. The released record (D-06) already differs from the release when each test begins.
  2. **Release naming a non-decider is never tested.** No Phase 20 test releases a Treat risk whose decision names a treatment owner other than the decider. D-25's "release and close names a treatment owner → `treatment-assigned`" is unproven for that case. `phase20-notifications…:44` asserts only `assignedAtRelease.length >= 1`, with no recipient, and that row goes to the risk owner persona, not to the owner the test then uses.
- **Why it matters:** D-06 and D-25, cross-cutting check 3, and the brief's ask to check whether a test passes with the behaviour broken. A release that failed to tell, or to persist, a non-decider treatment owner would pass.
- **Suggested fix:**
  - Pass the wanted treatment owner and resolve date into the Treat decision. `decideForReleaseAndClose` would accept a per-risk `treatmentOwnerId` and `treatmentResolveDate`.
  - Delete the post-release direct write.
  - In `phase20-notifications`, assert that the `treatment-assigned` row's recipient is the decided treatment owner.
- **Confidence:** high.

### BX-10 [warning] My risks: the filters, the items before release and the reviews due are untested, and the summary check passes at 0 = 0
- **Where:**
  - `apps/backend/tests/my-risks.integration.test.ts:39-110`, and in particular `:94`;
  - `src/csrm/treatment/my-risks-repository.ts:71`, `:113-131`, `:253-260` and `:318-325`.
- **What is wrong:**
  - **Filters.** The list accepts `show` (`needs-you`), `part`, `status`, `dueState`, `stage`, `assessment`, `q` and `sort`. No test uses any of them; only `colour=red → 400` is checked.
  - **Items before release.** D-20 covers the viewer's own risks before release, from the assessment's gate on, with `stage: "under-assessment"` and `destination: "decision-view"`. The repository builds them (`:113-131`), but no test covers them. The bulk oracle asserts `loaded.released === true` (`:131`). The cases missing are: before the gate excluded, after the gate included, and Maya excluded.
  - **Reviews due.** `reviewsDue` is never non-zero in any test; a grep finds it only at `:94`.
  - **The summary check.** `NEEDS_YOU_SUM` asserts `needsYou === overdue + dueSoon + reviewsDue`. With the shared fixture (resolve date six months out, no review due), all four are 0. The bulk test checks `overdueTreatments` and `dueSoonTreatments` but neither `needsYou` nor `reviewsDue`.
- **Why it matters:**
  - D-20 (RISK-05 criterion 1) defines the list, its filters and its "needs your action" count, which also drives the sidebar count (20-19).
  - The items before release are a Requestor-isolation read (cross-cutting check 2).
- **Suggested fix:** add tests for:
  - each filter, with expected ids;
  - the risk owner's under-assessment item appearing only once the gate is set, with `destination: "decision-view"`, and Maya never seeing it;
  - an acceptance with `decisionReviewDate` in the lead, giving `reviewsDue === 1` and `needsYou` that includes it.
- **Confidence:** high.

### BX-11 [warning] The decision review's renewal of an exception, its history row and the not-accepted effect are unproven through the act
- **Where:** `apps/backend/tests/decision-review.integration.test.ts:47-66`.
- **What is wrong:** the integration test checks the outcome, the next date for a Moderate acceptance and the `not-confirmed` state. It never checks:
  - **Renew exception:** an exempted Critical risk whose `exemptionReviewDate` moves with `decisionReviewDate`. A grep finds no exception review through `/decision_reviews`.
  - **The history row:** the `decision-reviewed` row written in the act's transaction. A grep finds `decision-reviewed` only in contract and unit tests.
  - **The decision rows:** that they stay untouched (RISK-04 criterion 1).
  - **The accepted marker:** that after `not-confirmed` the risk no longer reads `accepted` in the register. `risk-register.integration` checks this only on a seeded `decisionReviewOutcome`, never after the act.

  In addition, `NEXT_DATE` uses the production `nextDecisionReviewDate` as its oracle, so the integration check is circular. The unit test does pin the intervals.
- **Why it matters:** D-17's outcomes and D-19's "each review is a `decision-reviewed` history row". G-14's renewal of an exception is a High or Critical acceptance path.
- **Suggested fix:** add:
  - an exempted Critical risk reviewed by its executive approver, expecting both dates to move;
  - a check of one `decision-reviewed` row with its rationale;
  - a check that the decision rows deep-equal before and after;
  - a register read after `not-confirmed` expecting `accepted: false`.
- **Confidence:** high.

### BX-12 [warning] Requestor isolation: the 404 body is compared with a fabricated id's on only three of the owner routes
- **Where:**
  - `apps/backend/tests/treatment-acts.integration.test.ts:129-133`;
  - `apps/backend/tests/treatment-evidence.integration.test.ts:110-113`;
  - `apps/backend/tests/my-risks.integration.test.ts:70-73`.
- **What is wrong:** the body is compared (`deepEqual(maya.body, missing.body)`) only for progress, the evidence download and the owner read. The matrix (`fixtures/authorization-matrix.ts`) asserts status 404 for `other` on the other routes, but never the body. Those routes are: notes, completion, reopening and change; the evidence list, upload and removal; `my_risks/{id}/history`; and the decision review.
- **Why it matters:** cross-cutting check 2 says an unrelated Requestor reads a tracked risk, its evidence, history, usage and my-risks "exactly as a fabricated id (404 status and body)". D-21 says the same. A route whose 404 body differed (for example a "risk not found" message against Strapi's generic one) would disclose existence.
- **Suggested fix:** add one table-driven test that sends every Phase 20 owner route as Maya, against the real risk and against `no-such-risk`, and asserts `deepEqual` bodies.
- **Confidence:** high, that the coverage is missing. I did not show that any route actually differs.

### BX-13 [info] The before-images restore whole contract nodes, so their Phase 20 content is pinned nowhere in the contract test
- **Where:** `apps/backend/tests/contract-catalogue.integration.test.ts:3809-4440`, in particular `:4004-4015` and `:4029-4030`.
- **What is wrong:**
  - **Whole nodes.** `withoutPhase20Specification` writes `entry.before` over 26 whole nodes. These include `RiskDetail`, `RiskRegisterItem`, `AssessmentSummary`, `SavedView`, `SavedViewCreateRequest`, `DashboardSummary`, both report schemas, the four administration records and five parameter arrays. The digest therefore no longer constrains what Phase 20 put in them.
  - **A tautological check.** `PHASE20_STRIP_DOES_NOT_RESTORE_*` re-reads the value the strip itself just wrote. Only `TreatmentDueState` is compared with an independent literal (`:4027`).
  - **No positive pins.** Some Phase 7, 5 and 11 nodes are pinned positively elsewhere. None of the following are: `RiskDetail`'s post-release groups, `AssessmentSummary`, the `SavedView` key, the administration records' `usage`, the queue and list parameters, and the 37 new schemas (the new paths are checked only for bearer security, at `:4733-4739`).
  - **The Close Risk move.** D-02 and record 1 (`phase-20-treatment-tracking.md:183`, `:313`) keep its name and URL and correct its description. No durable test asserts `post_release_api.api.01`'s name, URL, `functionId` or description. Only 20-08's one-off verify did.
- **Why it matters:** the brief asks for the contract tests' before-images to be checked. A later unapproved edit to any of these 26 nodes, or to a Phase 20 schema, would not change either digest.
- **Suggested fix:**
  - Add closed after-image pins for the Phase 20 nodes: key lists, `additionalProperties: false` and enums, as Phases 17, 17.1 and 18 did.
  - Assert the moved FunctionApi literally, matching `name`, `url`, `functionId` and `description` against the record.
- **Confidence:** high.

### BX-14 [info] The harness's capture mailbox is the backend's shared `.tmp/mail`, which is never cleaned
- **Where:**
  - `apps/backend/tests/helpers/strapi-http-harness.ts:1063-1067`;
  - `apps/backend/tests/email-delivery.integration.test.ts:91-96` and `:65-76`.
- **What is wrong:** the harness builds its capture sender with `appRoot: strapi.dirs.app.root`. The mailbox is therefore `apps/backend/.tmp/mail`, the same directory a developer's running Strapi writes to, and it is never emptied. `email-delivery` even asserts this shared path. The tests separate their own mail by `capturedAt >= since` and by unique risk ids.
  - D-28 said "each harness pinning its own".
  - `treatment-reminders-seed` does pin its own (`appRoot: databaseDir`, `:202`).
- **Suggested fix:** pass a per-harness `appRoot`, such as `databaseDir`, and remove it on `close()`.
- **Confidence:** high.

### BX-15 [info] A wall-clock assertion in the my-risks bulk test may be flaky
- **Where:** `apps/backend/tests/my-risks.integration.test.ts:198-201`.
- **What is wrong:** `assert.ok(Date.now() - started < 2_000, …)` times a full HTTP summary read on a loaded CI runner. The query-count bound at `:192-193` already proves the read is bounded. The timing adds a failure mode that depends on the runner, not on the code.
- **Suggested fix:** drop the timing assertion, or keep it only as a logged diagnostic.
- **Confidence:** medium.

### BX-16 [info] The email integration checks a field risks do not have, and misses the request's title and the other people's names
- **Where:** `apps/backend/tests/email-delivery.integration.test.ts:116-119`.
- **What is wrong:**
  - The forbidden list is `[risk.riskStatement, risk.title, risk.treatmentPlan, risk.residualRating]`. Risks have no `title`, so that entry is always filtered out.
  - The request's title (`Released tracked email N`) and the assessment summary are never checked.
  - The names checked are `Jane`, `Bob` and `Doe`; the fixture's other people (`Risk Owner`, `Executive Approver`) are not.

  `email-content.unit` does prove the builder's input type is closed. The integration check, however, is weaker than its title says.
- **Suggested fix:** load the request title and the assessment summary, add them and every harness display name to the forbidden list, and drop `risk.title`.
- **Confidence:** high.

### BX-17 [info] The export's Authority test accepts either word for either risk
- **Where:** `apps/backend/tests/exports.integration.test.ts:2689-2702`.
- **What is wrong:** `assert.ok(["Risk owner", "Executive approver"].includes(row[1]))` applies to both the Moderate Accept risk (authority: risk owner) and the High Treat risk (authority: executive approver). Swapped values would pass.
- **Suggested fix:** assert `"Risk owner"` for `acceptRiskId` and `"Executive approver"` for `treatRiskId`.
- **Confidence:** high.

## Checked and sound

### Harness pins
- **Cron off.** `CSRM_REMINDER_SCHEDULE = "off"` is set before boot (`harness:929-930`) and restored on close. `readReminderSchedule` maps `off` to `{ enabled: false }`, and `registerReminderJob` then adds nothing. `treatment-reminders-seed` pins it and also destroys cron.
- **Strapi's cron.** The Strapi 5 cron provider always starts, and `add` after `start` schedules immediately. The daily job is therefore real in production and absent in tests only through the pin.
- **Mail.** `IDAMBOX_MAIL_PROVIDER = "stub"`, so a developer's `resend` cannot turn a harness boot into a sender. The boot-time mode is `none`, and capture is rebuilt only under the development identity.
- **The start-up run.** It runs at boot over an empty database (seeds off).

### Weakening since the base
Every removed line in the 35 modified files was traced:
- **Moved to the released branch or to `not-tracked` (Phase 20 D-04 and D-09), and re-proven by `treatment-due-state-parity.integration`:** the alerts, dashboard, reports, register, export and insights-seed due-state expectations.
- **Replaced by stronger checks:** the `isTreatmentOpen` assertions in `analyst-insights.unit`, by the applicability and governing-date tests.
- **Mechanical:** `notify` now returns an array, so counts became `.length`.
- **Extended without loss:** the source-scan G-16 test, which now also forbids its own `COALESCE` and the stored `'Overdue'`.

The only real narrowing is BX-03. `risk-register.integration`'s "derives every row's due state" now asserts `not-tracked` for every case. That is degenerate, but the comment ties it to the parity test, which covers every state on released risks.

### Other checks
- **Parity.** `treatment-due-state-parity.integration` holds the SQL predicate equal to `deriveTreatmentDueState` and `deriveTreatmentStatus` over a grid that reaches all six states and every status. It covers stage (including partly released), action, closure, withdrawal, progress against the stored status, and both dates. Totals equal rows, partly-released risks are never disclosed, and the status sort is non-vacuous.
- **D-05 and D-06.**
  - `release-baseline.integration` proves one baseline row, a scheduled baseline with no actor, serialised concurrent writes, `ASSESSMENT_CHANGED` under a move, and `afterCommit` running only after a commit.
  - It proves that all ten pre-release write paths refuse a released risk with `ASSESSMENT_NOT_MUTABLE`, with persistence deep-equal.
  - It proves that the released reads and both exports deep-equal before and after the wrapper's writes.
  - Every act module goes through `withReleasedRiskMutation`.
- **Treatment acts.** Covered:
  - the refusal order on change (Jane with an invalid body gets 403, not 400);
  - the stale base (409 `TREATMENT_CHANGED` with `current`);
  - Overdue in once, and back on a date move with the governing date in `changes` (P20-E1 F3);
  - the bounds on notes, evidence statements and reasons;
  - Undo by another person and Undo too late;
  - persistence after each refusal.
- **Risk people.** The SQL twin equals `riskPartsOf` across seven viewers, a former owner, a withdrawn risk and an unreleased risk. `viewerFromState` never reads the auth mode.
- **Email.**
  - One plain-text message after commit, with the exact subject, the link and `html: ""`.
  - Retries bounded at three with a lease, and a throwing transport mapped to `MAIL_PROVIDER_FAILED`.
  - The compare-and-set claim sends once.
  - Skips are recorded at send time: `superseded`, `not-readable`, `no-address` and `not-configured`.
  - No address appears in the logs.
  - The configuration unit test covers every branch of the mode table, including RC2-B1.
- **The seed fixture.** `treatment-reminders-seed` checks the closed gate, re-dating without duplicates, and each kind except `assessment-review-due`. It confirms that a second run writes nothing.
- **The contract chain.**
  - `phase20DeltaMissing` checks grants on both sides and that note 19 is the last note.
  - Every earlier pin reads through the 20 strip with its value unchanged.
  - `USER_BEARER_OPERATION_COUNT` excludes the Phase 20 operations and checks their bearer security separately.
  - The 171 → 195 served count equals Phase 20's 24 operations.
  - The conflict-reason order and statuses are pinned against the specification's descriptions.
- **The matrix.** It holds rows for all 24 operations over the seven callers, a persistence snapshot on every denial row, and `mustNotDisclose` for Maya on the list and the export. The human-only count history is correct (66, 69, 73).
- **Lms content.** The lms changes in `contract-catalogue`, `served-operations` and `lms-transport-identity` were left out of scope per P20-E3 and P20-E7.

---

# Lane WT

# Phase 20 code review — lane WT (web: treatment, my-risks, risks)

- **Lane:** WT (deep, read-only)
- **Files reviewed:** the 56 files in `lane-WT.txt` (`apps/csrm/src/features/my-risks/*`, `apps/csrm/src/features/treatment/*`, `apps/csrm/src/features/risks/{post-release/*, register-views*, risk-register*, risk-relation-combobox, risk-actions, risk-service*, risk-schema*, risk-domain*, risk-details*, mitigation-control-list, risk-post-release-schema}`), each diffed `482463e9..HEAD`. For context I also read the route pages (`app/(app)/app/my-risks/**`, `app/(app)/app/risks/**`), `lib/api/treatment-refusal-copy.ts`, `components/csrm/confirm-dialog.tsx`, Radix Dialog's focus code, and `apps/backend/src/csrm/treatment/{owner-risk-read,risk-people,decision-review}.ts`.
- **Counts:** 1 critical, 14 warnings, 8 info.

---

## Findings

### WT-01 [critical] No reviewer ever sees the decision review form

- **Where:**
  - `apps/csrm/src/features/treatment/owner-risk-view.tsx:107`. The form is gated on `canReview={!closure && detail.allowedActs.includes('review-decision')}`.
  - The root cause is in `apps/backend/src/csrm/treatment/owner-risk-read.ts:103-109,146`.
- **What is wrong:** the owner read builds `allowedActs` from `riskActStateOf()`, and that function hard-codes the review facts:
  ```ts
  complete: ..., completedByViewerWithinUndo: false, reviewable: false, viewerIsReviewer: false,
  reviewApplicable: false, reviewerMissing: false,
  ```
  - `decideRiskAct` → `authorityRefusal` returns `403 DECISION_NOT_PERMITTED` for `review-decision` whenever `viewerIsReviewer` is false (`risk-people.ts:124-129`). So `allowedRiskActs` can never include `review-decision` on `GET /v1/my_risks/{id}`.
  - `DecisionReview` then computes `showForm = canReview && open && …`, which is always false.
  - The risk owner or executive approver therefore never gets `Review acceptance` or `Renew exception`. My risks still sends them there with `Next step: Review acceptance` (`my-risks-domain.ts:96`).
- **Evidence:**
  - `decision-review.test.tsx:22` passes `canReview: true` straight into the component.
  - `owner-risk-page.test.tsx` mocks `OwnerRiskView` away.
  - The only e2e assertions are negative: `risk-owner-journey.spec.ts:1444-1445` ("Bob has no Review acceptance").
  - No test covers the real read → view path for a reviewer.
- **Why it matters:** this breaks D-17 and 20-UI-SPEC §5. Acceptances and exceptions can never be confirmed or renewed through the UI. Overdue reviews keep accumulating, and the reminders and Home counts point at an act nobody can perform.
- **Fix:**
  - In `readOwnerRisk`, compute `reviewable`, `viewerIsReviewer`, `reviewApplicable` and `reviewerMissing` from `decisionReviewers(...)`, `decisionReviewState(...)` and the viewer, as `decision-review-act.ts:60-102` already does.
  - Add an integration test that a Low or Moderate accepted risk's owner gets `review-decision` once the review is open.
  - Add a web test that renders `OwnerRiskView` with that served act and finds the `Review acceptance` form.
  - This lane flags it because the web feature is dead. The backend fix belongs to the backend lane.
- **Confidence:** high.

### WT-02 [warning] The web works out the decision reviewer from the decision's authority, not the current rating, and the two pages disagree

- **Where:**
  - `apps/csrm/src/features/treatment/owner-risk-view.tsx:101-104`;
  - `apps/csrm/src/features/risks/post-release/post-release-domain.ts:70-76`;
  - `apps/csrm/src/features/treatment/decision-review.tsx:52`.
- **What is wrong:** Strapi's reviewer rule is the current residual rating (`decision-review.ts:105-117`):
  - Low or Moderate: the risk owner, with an eligible executive approver also allowed;
  - High or Critical: the executive approver only.

  The web does something else:
  - Owner page: `reviewerPart = risk.authority?.kind === 'risk-owner' ? 'risk-owner' : 'executive-approver'`. A null authority (a pre-CSRM decision or a v1 exception) gives the executive approver.
  - Register detail: `decisionReviewerOf` gives the **risk owner** for a null authority.
  - `showForm = canReview && open && viewerParts.includes(reviewerPart)` hides the form from a reviewer the server allows, whenever the inferred part differs. Two examples: an approver delegate on a Moderate risk, and a risk whose rating a residual review moved across the boundary.
  - The authority line then names the wrong person ("{risk owner} reviews this High risk as its risk owner").
  - The owner page's `exception` reads `risk.authority?.exception`, so a v1 exception (no decision rows) is worded as an "acceptance".
- **Why it matters:**
  - §5 says the authority line is served wording.
  - D-13: the server's acts decide; the client must not override them.
  - The inference is also business logic in a JSX IIFE (AGENTS.md).
- **Fix:**
  - Derive the reviewer part from the current rating (`Low`/`Moderate` → risk owner, otherwise executive approver) in one domain function shared by both pages. Better still, serve `reviewerPart` and `reviewerName` in `decisionReview`.
  - Gate the form on the server's act alone (`canReview && reviewOpen`).
  - Use `isExempted` for the exception wording.
- **Confidence:** medium-high.

### WT-03 [warning] An approver or control owner on an open risk reads "Notes closed when this risk was closed." and "Evidence closed when this risk was closed."

- **Where:** `apps/csrm/src/features/treatment/owner-risk-view.tsx:124-130,136-141`; the defaults are in `progress-notes.tsx:25,105-106` and `evidence-section.tsx:27,121-122`.
- **What is wrong:**
  - `closedLine` defaults to `true`.
  - The owner page passes `accepting={!closure && detail.allowedActs.includes('add-note' | 'add-evidence')}` and no `closedLine`.
  - An executive approver or control owner never holds `add-note` or `add-evidence` (D-13's `WORK_ACTS`). On an open risk the composer is therefore replaced by the closure lock lines.
  - 20-22's auto-fix 3 fixed exactly this for the analyst panel (`closedLine={!open}`) but left the owner page.
- **Why it matters:** the page tells the user something false; §3.3 says approvers and control owners get a read-only page with no other control.
- **Fix:** pass `closedLine={closure !== null}` to both sections in `OwnerRiskView`, and add a test for a control owner on an open risk.
- **Confidence:** high.

### WT-04 [warning] The delivery sheet closes and loses typed input on `TREATMENT_CHANGED`

- **Where:** `apps/csrm/src/features/risks/post-release/control-delivery-sheet.tsx:103-107` with `apps/csrm/src/features/risks/risk-details.tsx:109-117`.
- **What is wrong:**
  - On a stale base the sheet sets the §4.5 alert and calls `router.refresh()` ("the sheet keeps everything typed").
  - The refresh delivers a new `detail` object, so `RiskDetails`' effect runs (`[detail, state]`) and calls `setDelivering(null)`.
  - That unmounts the sheet, losing the typed status, dates, effectiveness and evidence, and the alert with them.
- **Why it matters:** §4.5 and §16 ("input kept on every refusal and on `TREATMENT_CHANGED`"); Phase 10's no-lost-input rule.
- **Fix:** in the effect, reset `delivering` and `governance` only when the risk's identity changes (as `detailIdentityRef` already tracks), not on every new `detail` object. Add a test that refreshes the detail while the sheet is open.
- **Confidence:** high.

### WT-05 [warning] After a stale-base refresh, the residual review re-sends the old rating values (a lost update)

- **Where:** `apps/csrm/src/features/risks/post-release/residual-review-sheet.tsx:47-48,78-92`.
- **What is wrong:**
  - `stage` is initialised once from `read` (`useState<Stage>(read)`).
  - On `TREATMENT_CHANGED` the sheet refreshes, so `read`, which supplies the base, takes the new server values. `stage` keeps the values from when the sheet opened.
  - An analyst who only typed a rationale and presses `Record review` again sends the **old** likelihood, consequence and rating against a **fresh** base. Strapi accepts it, which silently reverts the other analyst's residual change.
  - Meanwhile the alert says "The current values are shown", while the picker still shows the old reading.
- **Why it matters:** the base exists for optimistic concurrency (D-14, §4.5), and this path defeats it. Data integrity of the released risk's living residual rating.
- **Fix:** while the analyst has not applied a new pick, follow `read` (keep a `picked` flag, or re-seed `stage` from `read` when the base changes and nothing was picked). Add a test.
- **Confidence:** medium.

### WT-06 [warning] Reopen keeps the stale base after `TREATMENT_CHANGED`, so every retry fails, and the panel never shows the current values

- **Where:**
  - `apps/csrm/src/features/treatment/completion-form.tsx:169-174`: `ReopenForm` ignores `result.current`.
  - `tracking-panel.tsx:176-178`: `completedAt={tracking.completion.at}` comes from the panel's state.
  - `completion-form.tsx:83` and `treatment-change-sheet.tsx:108`: they update only their own `current` copy, never the panel.
- **What is wrong:**
  - The §4.5 alert says "The current values are shown… try again".
  - The reopen form never receives the new `completedAt`, so a retry sends the same stale base and gets `TREATMENT_CHANGED` again, indefinitely, until a reload.
  - After `Cancel completion` or `Keep current …`, the panel still shows the pre-conflict facts.
- **Why it matters:** §4.5 says "The current values replace the read-only `Current` facts". The stale path is a dead end.
- **Fix:** give the forms and the sheet an `onStale(current)` callback that calls the panel's `setTracking(current)`, and have `ReopenForm` take its base from the panel's current tracking.
- **Confidence:** high.

### WT-07 [warning] A Server Action that fails in transport crashes the section instead of showing Y1's retryable sentence

- **Where:** `startTransition(async () => { const result = await …Action(...) … })` with no `try/catch`:
  - `tracking-panel.tsx:83-97`;
  - `completion-form.tsx:80-100,169-177`;
  - `treatment-change-sheet.tsx:105-120`;
  - `progress-notes.tsx:61-70`;
  - `evidence-section.tsx:48-84`;
  - `control-delivery-sheet.tsx:96-112`;
  - `residual-review-sheet.tsx:77-97`.

  Undo has no `.catch` either: `completion-form.tsx:97` (`void reopenTreatmentAction(...).then(...)`), and a refused undo is ignored silently. `decision-review.tsx:69-75`: if `reviewDecisionAction` rejects, `ConfirmDialog` swallows it (`confirm-dialog.tsx:102-103`) and nothing is shown.
- **What is wrong:**
  - A rejected Server Action promise (network drop, timeout, deploy skew) inside an async transition is rethrown to the nearest error boundary. The owner route's `error.tsx` then replaces the page with `We couldn’t load this risk`.
  - The optimistic progress or note is never rolled back, and the typed input is lost.
  - Y1's `Network, timeout or 5xx` → `We couldn’t save that. Your input is kept. Try again.` is reachable only when the action itself returns.
  - `close-risk-dialog.tsx:117-118` shows the correct pattern.
- **Why it matters:**
  - §15 Y1: retryable, input kept;
  - §16: "rollback with Y1's reason";
  - "No lost input".
- **Fix:** wrap each awaited action in `try/catch` and map a throw to `treatmentRefusal({})`, as the close dialog does. Undo should surface its refusal through the same path.
- **Confidence:** medium.

### WT-08 [warning] Sheets and dialogs opened without a trigger drop focus to `<body>` when they close

- **Where:**
  - `treatment-change-sheet.tsx:128` (opened from `tracking-panel.tsx:159`);
  - `control-delivery-sheet.tsx:117` (opened from `mitigation-control-list.tsx:175`);
  - `close-risk-dialog.tsx:126` (opened from `risk-details.tsx:170`);
  - the decision review's controlled `ConfirmDialog` (`decision-review.tsx:121-131`).
- **What is wrong:**
  - Each is mounted conditionally, with `open` controlled and no `SheetTrigger` or `AlertDialogTrigger`.
  - Radix `DialogContentModal`'s `onCloseAutoFocus` calls `event.preventDefault(); context.triggerRef.current?.focus()` (`@radix-ui/react-dialog/dist/index.mjs:146-149`). `triggerRef` is null without a Trigger, so focus falls to `<body>` on `Keep current date`, `Keep as it is`, `Keep open`, `Keep reviewing` or Escape.
  - Only the residual review sheet restores focus by hand (`post-release-panel.tsx:165`).
- **Why it matters:** G-4 says "sheets and dialogs … return it to their trigger"; WCAG 2.4.3 (UI-SPEC accessibility contract).
- **Fix:** keep a ref per trigger button and focus it in `onClose`, or pass `onCloseAutoFocus` that focuses the opener, as `ConfirmDialog` already allows.
- **Confidence:** high.

### WT-09 [warning] The Control and Risk Type filter pickers can only find records on the first 25-row page

- **Where:**
  - `apps/csrm/src/features/risks/risk-actions.ts:90-91,97-98`;
  - `apps/csrm/src/features/risks/risk-service.ts:112-118`;
  - `app/(app)/app/risks/(register)/page.tsx:62-68`.
- **What is wrong:**
  - `listRiskRegisterControls()` calls `GET /v1/controls` with no `q`, `page` or `pageSize`, so the contract's default `pageSize` of 25 applies (`specification.json`: `pageSize enum [10,25,50,100] default 25`). The action then filters those 25 rows by label.
  - A control outside the first 25 by `controlNumber` can never be found or chosen.
  - When such a control arrives by URL (a figure link or a saved view), `chosen()` finds no label, so the chip falls back to the raw documentId (`risk-register.tsx:188-190` → `controlNumber(labelFor('control'))`).
  - The same applies to Risk Types.
- **Why it matters:**
  - §6.2: `Control` is a record picker (X-2) over the controls, and its chip reads `Control: {control number}`.
  - X-10: figure links open exact sets.
- **Fix:**
  - Pass the search term as `q` (`/v1/controls?q=`, maxLength 200; `/v1/risk_types?q=`, maxLength 100) with a bounded `pageSize`, as `searchRiskRegisterSystems` does.
  - For the chip label, resolve the chosen id directly, or serve `selectedLabels.control` and `selectedLabels.riskType` from the register read.
- **Confidence:** high.

### WT-10 [warning] The evidence list drops Phase 14's file states, offers Download on unscanned or blocked files, has a broken note link, and stops multi-file uploads silently

- **Where:** `apps/csrm/src/features/treatment/evidence-section.tsx:40,46-61,104,109`.
- **What is wrong:**
  - `scanStatus` is parsed (`evidence-service.ts:30`) but never rendered.
    - Every row's name is a download button, whether the file is `pending` or `blocked`.
    - A removed-but-restorable file looks the same as an active one, apart from its `Restore` button.
    - Phase 14's list shows `AttachmentStatusBadge` in place of `Download` for such files (`files-list.tsx:99,255`).
  - The Note cell links to `#note-${file.progressNoteId}`, but `progress-notes.tsx:87` renders `<li key={note.id}>` with no `id`, so the anchor goes nowhere.
  - `add()` uploads the files one after another and `return`s at the first refusal. The remaining chosen files are never uploaded and never mentioned.
  - The `remaining` hint is never updated after an upload or removal.
- **Why it matters:**
  - §3.5: "14 §3.2 to §3.5's list, actions, states and removal unchanged";
  - 20-17-PLAN: "with 14's list, actions and states";
  - D-18: the verified download and the screening states.
- **Fix:**
  - Render the file state with `AttachmentStatusBadge` and draw `Download` only for a `clean`, active file.
  - Give each note `id={`note-${note.id}`}`.
  - Report every failed file, or continue after a failure through X-20's queue.
- **Confidence:** high.

### WT-11 [warning] Planned parts of the owner forms are missing: the owner change's `On this request` group, note attachments, and the completion's `Evidence files (optional)`

- **Where:**
  - `apps/csrm/src/features/treatment/tracking-panel.tsx:163-173`: no `suggested` is passed, although `treatment-change-sheet.tsx:64,171` supports it.
  - `progress-notes.tsx:96-104`: the composer has no `Attach files`.
  - `completion-form.tsx:103-134`: no `Evidence files (optional)` field.
- **What is wrong:**
  - 20-17-PLAN's recorded decisions:
    - "the owner field is 17's person picker (X-40) with the suggested group `On this request`";
    - "files through 14's composer files".
  - §4.2: "`Evidence files (optional)` | X-19 inline; files upload on submit after the completion, queued in X-20". `uploadEvidence(riskId, file, noteId?)` exists, but no caller passes `noteId`.
  - None of these omissions is recorded as a deviation or an executor decision in 20-16, 20-17 or 20-22's SUMMARY.
- **Why it matters:** these are planned and specified behaviours, silently dropped. §3.5's `Note` column can never link a file to a note.
- **Fix:** implement them, or record the deviations for the pilot.
- **Confidence:** high.

### WT-12 [warning] The owner page's `Risk details` section lacks most of §3.1 item 6

- **Where:** `apps/csrm/src/features/treatment/owner-risk-view.tsx:145-158`.
- **What is wrong:**
  - §3.1 item 6 requires: statement, cause, impact, **category, Risk Type**, system and asset, ratings **with X-57's `Overridden` note**, residual rationale, risk owner, executive approver, **the mitigation controls (control, owner, status, due date, implemented on)**, then **17.1 §9's `Decision` block**.
  - The page renders none of the bold items.
  - Some of the data is already in `OwnerRiskDetail.risk`: `inherentRatingOverrideReason`, `residualRatingOverrideReason`, `authority`, `decisions`.
  - The rest (controls, category, Risk Type) is not served by the projection. That is a contract gap no record documents (the backend populates `controlImplementations` in `owner-risk-read.ts:131` and the projection drops them).
- **Why it matters:** a broken UI-SPEC requirement. A control owner, who reaches this page only because of a control, cannot see their control here.
- **Fix:** render the Overridden note and the Decision block from the fields already served. Record the controls, category and Risk Type as a contract gap, or serve them.
- **Confidence:** medium.

### WT-13 [warning] `Last confirmed by {name} · {part} · {date}` is never rendered, although the read serves `lastConfirmation`

- **Where:** `apps/csrm/src/features/treatment/decision-review.tsx:96-102`. `DecisionReviewFacts` has no `lastConfirmation` (`treatment-domain.ts:132-137`).
- **What is wrong:**
  - Both reads parse `decisionReview.lastConfirmation` (`risk-post-release-schema.ts:40`, narrowed in `treatment-service.ts:40`), but nothing renders it.
  - 20-17's executor decision 4 justified dropping `Earlier reviews ({k})` on the grounds that "the owner read serves `lastConfirmation` only". The one review fact that *is* served is not shown either.
- **Why it matters:** §5's status line contract. After a confirmation, nobody can see who confirmed or when.
- **Fix:** add `lastConfirmation` to `DecisionReviewFacts` and render the caption after a confirmation.
- **Confidence:** high.

### WT-14 [warning] Y3's `DECISION_NOT_PERMITTED` sentence can never show

- **Where:** `apps/csrm/src/features/treatment/decision-review.tsx:74`.
- **What is wrong:**
  - The refusal context passes only `riskNumber` and `reviewOpensOn`.
  - `treatmentRefusal` words `DECISION_NOT_PERMITTED` only when both `context.name` and `context.part` are set (`treatment-refusal-copy.ts:114-116`). Otherwise it falls back to `This change can’t be made in the assessment’s current state.`
  - The component has `reviewerName` and `reviewerPart` to hand.
- **Why it matters:** §15 Y3 (`Only {name}, as {part}, can review this acceptance.`), part of the lane's refusal-copy focus.
- **Fix:** pass `name: reviewerName` and `part: REVIEW_PART_WORDS[reviewerPart]`, after WT-02 corrects the part.
- **Confidence:** high.

### WT-15 [warning] The residual review sheet can claim "no executive approver" when the risk has one

- **Where:** `apps/csrm/src/features/risks/post-release/post-release-domain.ts:101-105`.
- **What is wrong:**
  - The code is `approver = reviewer.part === 'executive-approver' && reviewer.name !== null`, where `reviewer` comes from `decisionReviewerOf`: the decision's authority and the decision rows.
  - Take a Moderate risk accepted by its risk owner (authority `risk-owner`) that does have an executive approver. A review raising it to High still shows `No one will be able to review its acceptance until it’s reassessed, because it has no executive approver.`
  - `RiskDetail` does not carry the risk's executive approver at all, so the web cannot answer this question. Strapi decides `reviewerMissing` from the person and their eligibility.
- **Why it matters:** §7.1's line is a governance warning. A false one misleads the analyst into thinking the acceptance becomes unreviewable.
- **Fix:** serve the risk's executive approver, or a `reviewerMissingIfRaised` fact, on the register detail. Otherwise drop the line where it cannot be known.
- **Confidence:** medium.

### WT-16 [info] Any released risk without a tracked treatment is described as accepted

- **Where:** `apps/csrm/src/features/treatment/owner-risk-view.tsx:86-87` and `post-release/post-release-panel.tsx:94-107`.
- **What is wrong:** the panel shows `This risk was accepted, so it has no treatment to track…` whenever `!tracking.applicable`. A released risk with `treatmentAction === null` (D-09: "no action") is not accepted.
- **Fix:** gate the line on `treatmentAction === 'Accept'`, and give the no-action case its own (approved) line, or none.
- **Confidence:** medium-low (it depends on whether released risks with no action exist in data).

### WT-17 [info] `Don’t confirm acceptance` uses the destructive button variant

- **Where:** `apps/csrm/src/features/treatment/decision-review.tsx:124`.
- **What is wrong:** the spec's copy contract says "Destructive confirmation: None destructive. Governance confirmations…", and §5 marks the action `(primary)`.
- **Fix:** use `confirmVariant="default"`.
- **Confidence:** high.

### WT-18 [info] Business rules computed inline in JSX

- **Where:**
  - `owner-risk-view.tsx:101-104`: the reviewer derivation in an IIFE (see WT-02);
  - `tracking-panel.tsx:155-162`: change-act filtering in an IIFE;
  - `treatment-change-sheet.tsx:125`: the seven-day reminder rule's date arithmetic in the component;
  - `owner-risk-view.tsx:139` and `post-release-panel.tsx:128`: the `remaining` evidence quota.
- **Why it matters:** AGENTS.md ("Business/domain logic must not live in JSX"). `treatment-domain.ts` exists for exactly this.
- **Fix:** move each rule into `treatment-domain.ts` or `post-release-domain.ts` with a unit test.
- **Confidence:** high.

### WT-19 [info] Revalidation targets only one of the two pages that show the data

- **Where:**
  - `treatment-actions.ts:44,112,133` and `evidence-actions.ts:35`: only `/app/my-risks/{id}`;
  - `risk-actions.ts:137-140` (analyst acts): only `/app/risks/**`;
  - `setEvidenceRemovalAction` (`evidence-actions.ts:45-53`): nothing.
- **What is wrong:** the same treatment is shown on the owner page, the register detail and the register's Progress and Resolve by columns. An act on one surface does not revalidate the others.
- **Fix:** revalidate both detail paths (and `/app/risks`) for every treatment act.
- **Confidence:** medium.

### WT-20 [info] The analyst's notes read truncates silently at 500 history rows and labels any note without a part as `Security Analyst`

- **Where:** `apps/csrm/src/features/risks/risk-service.ts:255-281`.
- **What is wrong:**
  - The read stops at five pages of 100, so the oldest notes of a busy risk disappear with no indication.
  - `authorPart: event.actorPart ?? 'security-analyst'` attributes an unknown part to the analyst role. It mirrors the backend's owner read, but the history row has no such guarantee.
  - 20-22's executor decision 1 recorded this as interim.
- **Fix:** have the register detail serve the notes (as the owner read does), or show that the list is truncated.
- **Confidence:** medium.

### WT-21 [info] The `treatmentAction=none` filter's chip shows the raw value

- **Where:** `apps/csrm/src/features/risks/risk-register-chips.ts:58`.
- **What is wrong:** `riskRegisterTreatmentActionFilters` adds `'none'` (reached by figure links), but the chip writes `query.treatmentAction` verbatim, so it reads `Treatment action: none`.
- **Fix:** add a label map (for example `none` → an approved `Not provided`).
- **Confidence:** high.

### WT-22 [info] `My risks` shows the review urgency as plain text, not as the urgency badge

- **Where:** `apps/csrm/src/features/my-risks/my-risks-list.tsx:90-95`.
- **What is wrong:** §1 says a decision review due within its lead carries the `Due soon` **urgency badge**, and `Overdue` after its date. The list writes the words as plain text. The owner page's `DecisionReview` renders `AlertUrgencyBadge`, so the two surfaces disagree.
- **Fix:** render `AlertUrgencyBadge` for the `due-soon`, `due` and `overdue` states.
- **Confidence:** medium.

### WT-23 [info] Fragile code paths: a dead button, unguarded client creation, and a status-family import on the register's first load

- **Where:**
  - `tracking-panel.tsx:156,163`: `Change resolve date` and `Change plan` are drawn without `searchOwners`, but the sheet renders only `if (… && searchOwners)`, so without `searchOwners` those buttons do nothing. No page triggers this today.
  - `evidence-service.ts:73,81,89`: `createStrapiClient()` runs outside `call()`'s `try`, so a session failure rejects instead of returning a normalized error. On the owner page it reaches `error.tsx`.
  - `risk-register.tsx:18`: the register's first load imports `treatment-status-presentation.ts`, which pilot amendment 9 reserves for the owner pages and on-demand modules. 20-21's executor decision 5 records it.
- **Confidence:** high (first two); info only (third).

---

## Checked and sound

- **Typed API layer:**
  - Every read and act goes through `createStrapiClient()` in `server-only` services (`treatment-service.ts`, `evidence-service.ts`, `my-risks-service.ts`, `risk-service.ts`), with closed zod parsers registered in `responseParserModule`.
  - There is no raw `fetch`, `as any` or `dangerouslySetInnerHTML` in the lane's files.
  - Downloads pass through `validateAttachmentFileResponse`.
- **Server Actions:**
  - `'use server'` with strict zod schemas (`.strict()`, bounded strings, closed enums).
  - Trimmed limits match the server's (2,000 for statements, notes and rationales; 500 for reasons).
  - A refusal returns status and reason without leaking messages.
- **The server decides every act:**
  - The tracking panel, notes, evidence, delivery, residual review and close/reopen are drawn only from `allowedActs` (`visibleTreatmentActs`, `analystMayAct`, `closureActOf`), never as disabled controls.
- **Withheld analysts (G-1, G-11):**
  - `withheldReason !== null` gives `NO_ACTS`, no residual review, no delivery and no close/reopen, with one info `Alert`.
  - Its copy is §7.5 and Y2's `OWN_REQUEST` and `ACTOR_IS_*` sentences, verbatim, including `Open in My risks and treatments`.
  - The `closedLine={!open}` fix is present on the analyst panel.
- **No acceptance control for analysts (G-14):** the register detail passes `canReview={false}` and `viewerParts=[]` to `DecisionReview`. No `Accept` or `Approve` wording appears on the analyst post-release surfaces.
- **Copy:**
  - Family Y1 to Y3 in `treatment-refusal-copy.ts` matches §15 and pilot amendment 3 word for word.
  - The §4.2 to §4.4 titles, hints, actions and toasts, §7.1 to §7.3, and §2.1 and §2.4's states match 20-UI-SPEC, with the typographic apostrophe; straight apostrophes appear only in comments.
- **On-demand loading:**
  - Loaded through `next/dynamic` (on the Risks route and the register detail, `ssr:false` where planned): the completion and reopen forms, the change sheets, the residual review sheet, the close and reopen dialogs, the delivery sheet, the post-release panel, `More filters`, the views menu and the my-risks export.
  - The owner skeleton is a server module (F-W16).
- **Refusal parity on the owner route:**
  - 404 → `notFound()` (no body difference);
  - 403 → the permission state with `NOT_RISK_PERSON`;
  - 409 `RISK_NOT_RELEASED` → the permission state.
  - One cached read serves both the metadata and the page.
- **My risks:**
  - `buildMyRisksQuery` closes the address to the operation's parameters.
  - Chips, cleared and filtered states, the phone card's single block link (UI-D4), `Show {n} risks` and the `You` treatment owner are correct.
  - The export query drops page and size.
- **Register:**
  - P20-E6 is honoured: Standard keeps Phase 11's eight columns, and the type views and `Accepted risks` follow §6.1.
  - `riskRegisterQuerySchema`, `readRiskRegisterQuery`, `serializeRiskRegisterQuery`, `filterKeys`, `REGISTER_VIEW_FILTER_KEYS` and `clearFilters` agree on the new keys.
  - `not-tracked` and `No resolve date` are wired through.
  - The decision review label maps `due` to `Due soon`, as the backend filter does.
- **Accessibility:**
  - The status line is `aria-live="polite"` and focusable; focus moves there after completion and changes.
  - Fields carry `aria-describedby` and `aria-invalid` for hints and errors.
  - The record picker follows the ARIA combobox pattern.
  - `Record delivery of {control}` is labelled.
  - Phone targets use `min-h-11`.
- **Tests:** the removed assertions in the risk tests are label updates (`No target date` → `No resolve date`, sentence-case statuses, the new enums); none was weakened.

---

# Lane WR

# Phase 20 code review: lane WR

- **Lane:** WR (risk-table, saved-views, risk-curation and its history sheet; the Phase 20 web changes there)
- **Depth:** deep. Read-only. Diffs taken as `git diff 482463e926d178add8b4fd4138be10b296b47c52 HEAD -- <file>`. Writers and readers were traced into `apps/backend` and `apps/csrm/src/features/risks` for context.
- **Files reviewed (18):**
  - `apps/csrm/src/features/risk-curation/risk-curation-actions.ts`, `risk-curation-actions.test.ts`
  - `apps/csrm/src/features/risk-curation/risk-curation-domain.ts`, `risk-curation-domain.test.ts`
  - `apps/csrm/src/features/risk-curation/risk-curation-schema.ts`
  - `apps/csrm/src/features/risk-curation/risk-history-frame.tsx`, `risk-history-sheet.tsx`, `risk-history-sheet.test.tsx`, `risk-history-trigger.tsx`
  - `apps/csrm/src/features/risk-table/column-filter-popover.test.tsx`, `risk-detail-sheet.tsx`, `risk-sheet-cards.test.tsx`, `risk-table-saving.test.tsx`, `risk-table-views.test.tsx`, `risk-table.tsx`, `views-menu-loader.ts`, `views-menu.tsx`
  - `apps/csrm/src/features/saved-views/saved-views-schema.ts`
- **Counts:** critical 2, warning 2, info 6 (total 10)

---

## Findings

### WR-01 [critical] `Became overdue` never shows its date line: the web reads `treatmentResolveDate`, but every writer stores `governingDate`

- **Where:** `apps/csrm/src/features/risk-curation/risk-curation-domain.ts:796-802`
- **What is wrong:** the `status-derived` presentation looks for the date in a `treatmentResolveDate` field change. No backend writer puts that field on a `status-derived` row. All three writers record `treatmentStatus` and `governingDate`, so `date` is always null and the line `The resolve date, {date}, passed.` is always left out.
- **Evidence:**
  - Web (`risk-curation-domain.ts:801-802`):
    ```ts
    const date = valueText(fieldChange(event, 'treatmentResolveDate')?.to) ?? valueText(fieldChange(event, 'treatmentResolveDate')?.from);
    return { label: 'Became overdue', icon: 'ClockAlert', lines: date ? [`The resolve date, ${historyDate(date)}, passed.`] : [], compare: null };
    ```
  - Backend writers:
    - `apps/backend/src/csrm/treatment/treatment-acts.ts:451-453`: `// P20-E1 F3: the row stores the governing date, so "Became overdue" can name it.` … `change("governingDate", governing, governing)`
    - `apps/backend/src/csrm/reminders/reminder-run.ts:205`: `{ field: "governingDate", from: governing, to: governing }` (the daily run, which is the main source of `Became overdue`)
    - `apps/backend/src/csrm/treatment/analyst-acts.ts:378`: `change("governingDate", governing, governing)`
  - The backend test pins the name: `apps/backend/tests/treatment-acts.integration.test.ts:118`, `fields.find((field) => field.field === "governingDate")`.
  - The web tests use a shape the server never sends (`risk-curation-domain.test.ts:598`, `{ field: 'treatmentResolveDate', from: '2026-11-20', to: '2026-11-20' }`), so they pass. `risk-history-sheet.test.tsx` checks the label only.
- **Why it matters:**
  - Ruling P20-E1 F3 exists only so that "`Became overdue` shows its line" (20-PLAN-CHECK:668).
  - 20-UI-SPEC §12 requires `The resolve date, {date}, passed.`.
  - 20-03's executor decision 11 ("reads the resolve date from a `treatmentResolveDate` change") came before F3 and was never brought into line with it. The requirement is broken on both histories, analyst and owner.
- **Suggested fix:** read the governing date first and keep the old name as a fallback. Change the test fixtures to the writers' shape (`governingDate`) so the test fails on the current code.
  ```ts
  const dateOf = (field: string) => valueText(fieldChange(event, field)?.to) ?? valueText(fieldChange(event, field)?.from);
  const date = dateOf('governingDate') ?? dateOf('treatmentResolveDate');
  ```
- **Confidence:** high

### WR-02 [critical] `Exception renewed` can never be shown: the `decision-reviewed` row does not carry `exemptionReviewDate`, so an exception renewal reads `Acceptance confirmed`

- **Where:** `apps/csrm/src/features/risk-curation/risk-curation-domain.ts:824-834`. The writer is `apps/backend/src/csrm/treatment/decision-review-act.ts:146-150`.
- **What is wrong:** the web chooses `Exception renewed` only when the row has an `exemptionReviewDate` field change. The only writer of `decision-reviewed` records just `decisionReviewOutcome` and `decisionReviewDate`. It writes `exemptionReviewDate` to the risk, but not to the history row.
- **Evidence:**
  - Web (`risk-curation-domain.ts:830`): `label: fieldChange(event, 'exemptionReviewDate') ? 'Exception renewed' : 'Acceptance confirmed',`
  - Backend (`decision-review-act.ts:141-149`):
    ```ts
    if (current.isExempted === true) data.exemptionReviewDate = utcDateToInstant(nextDate).toISOString();
    ...
    changes: { fields: [{ field: "decisionReviewOutcome", ... }, { field: "decisionReviewDate", from: reviewFact.reviewDate, to: nextDate }], actorPart: part },
    ```
  - No other code writes `decision-reviewed` (`git grep '"decision-reviewed"' apps/backend/src`).
  - The web fixture (`risk-curation-domain.test.ts:643`) invents an `exemptionReviewDate` change that the server never stores. No E2E or backend test asserts `Exception renewed`.
- **Why it matters:**
  - 20-UI-SPEC §12 gives three labels for `decision-reviewed`. One of them cannot be reached.
  - An executive approver's exception renewal is recorded in the audit view as an acceptance confirmation. That misstates the act (D-17, D-19).
  - 20-03's executor decision 12 assumed "20-06 to 20-08 write these fields, as their plans describe". 20-08's plan says the row holds "the old and new dates", but the writer leaves the exception date out.
- **Suggested fix:**
  - Backend (owned by another lane, so it needs coordinating): when `current.isExempted === true` and the outcome is confirmed, add `{ field: "exemptionReviewDate", from: instant(current.exemptionReviewDate), to: data.exemptionReviewDate }` to the row's fields. Add a backend test asserting the field.
  - Web: keep the current rule, and rebuild the fixture from the writer's output.
  - Alternatively, if the contract should not grow, record the subject kind (for example `{ field: "isExempted", from: true, to: true }`) and key the label on that.
- **Confidence:** high

### WR-03 [warning] In the owner history, a release baseline written by a person the reader cannot see is attributed to "a Security Analyst"

- **Where:** `apps/csrm/src/features/risk-curation/risk-curation-domain.ts:738-743` (`attribution`), with `nameOf` at `:309`
- **What is wrong:**
  - The owner read hides actors outside the risk's current people (`owner-risk-read.ts:171-175`; `actorVisible` gives `actor: null`). It serves `actorPart` from the row's envelope, but a `release-baseline` envelope never holds a part (`risk-history.ts:232-236`, "with no field list and no part").
  - The baseline is written by the first post-release act, with that actor and `sourceKind: 'post-release'` (`release-baseline.ts:143-149`).
  - The baseline therefore reaches `attribution` with `actor === null`, `actorPart === undefined` and source `post-release`, and falls through to `nameOf(null)`, which is `'a Security Analyst'`.
  - This happens whenever the first post-release act was taken by someone who no longer holds a part, for example a treatment owner since replaced through `treatment-changed`, or a former control owner. The owner reader is then told an analyst did it.
- **Evidence:**
  ```ts
  if (event.actor === null && event.sourceKind === 'scheduled-run') return { actorName: SCHEDULED_RUN_ACTOR, actorPart: null };
  const part = event.actorPart === undefined ? null : options.partLabelOf?.(event.actorPart) ?? null;
  if (event.actor === null && part !== null) return { actorName: part, actorPart: null };
  return { actorName: nameOf(event.actor), actorPart: part };
  ```
  - 20-17-SUMMARY executor decision 5 accepts "a row with no actor and no part keeps 16's `a Security Analyst`". That holds for Phase 16 rows, where only analysts curate, but not for post-release rows.
  - The sheet test feeds the baseline an `actorPart: 'security-analyst'` that the server never serves (`risk-history-sheet.test.tsx`, row `p-1`), so this path is untested.
- **Why it matters:**
  - D-19 and 20-UI-SPEC §12: attribution in the risk's people's history is by name, or by part when the person is hidden. It must never name a role the actor did not hold.
  - The history is the audit record (phase-20-treatment-tracking.md:367).
- **Suggested fix:**
  - Web: for `source === 'owner'` (when `partLabelOf` is passed), a null actor with no part should show neither a person nor a role. Either drop the `by …`, or use an approved neutral word, which needs an approved-copy decision.
  - Backend alternative: serve the triggering act's part on the baseline row (for example, the part recorded on the row written in the same mutation).
- **Confidence:** medium. The path is certain; how often it happens depends on owner reassignment after release.

### WR-04 [warning] No test proves the Risk register's views are saved under `risk-register`: the new `viewKey` prop is never asserted

- **Where:** `apps/csrm/src/features/risk-table/views-menu.tsx:81, 159-164, 193`. The caller is `apps/csrm/src/features/risks/risk-register.tsx:228`.
- **What is wrong:**
  - 20-21 made the views menu shared. `Save as new view` and the Undo after `Delete view` now send the `viewKey` prop, which defaults to `RISK_TABLE_VIEW_KEY`.
  - Nothing checks that the register passes `REGISTER_VIEW_KEY`, or that the menu forwards it.
  - `risk-register.test.tsx:33` mocks `createSavedViewAction` as a bare `vi.fn()` and never checks its arguments. `git grep "viewKey: 'risk-register'"` finds no test in `src` or `e2e`. The only E2E `Save as new view` is the risk table's (`e2e/risk-table.spec.ts:1063`).
- **Evidence:** `viewKey = RISK_TABLE_VIEW_KEY` (default) → `createSavedViewAction({ viewKey, name, … })`. A register caller that drops the prop still type-checks and passes every test.
- **Why it matters:**
  - D-23 and X-59: register views are a separate list under their own key, with their own limit of 50 per owner and key (`SAVED_VIEWS_PER_OWNER_AND_KEY`).
  - If the prop regresses, register definitions are saved into the analyst's risk-table list (`assessment-risks`). The server then reads them against the wrong vocabulary, and they disappear from the register.
  - Cross-cutting check 10: a material workflow needs a test that would fail without it.
- **Suggested fix:**
  - In `risk-register.test.tsx`, open the menu, choose `Save as new view`, submit a name, and assert `createSavedViewAction` was called with `expect.objectContaining({ viewKey: 'risk-register' })`.
  - Add the same check for the Undo after `Delete view`.
- **Confidence:** high

### WR-05 [info] History test fixtures are written by hand, not from the writers' served shapes, which hid WR-01 and WR-02

- **Where:** `apps/csrm/src/features/risk-curation/risk-curation-domain.test.ts:598, 643`; `apps/csrm/src/features/risk-curation/risk-history-sheet.test.tsx` (owner block: `evidenceFile` with a string value; `actorPart` on `release-baseline`)
- **What is wrong:** four fixture shapes match no backend writer:
  - the status row's `treatmentResolveDate`, where the writers store `governingDate`;
  - the `exemptionReviewDate` change on `decision-reviewed`, which the writer never stores;
  - `evidenceFile`, where the writer stores `evidence` as a `{documentId, label}` value (`treatment-evidence.ts:350, 469`);
  - a part on the baseline, which the server never serves.
- **Why it matters:** the web and Strapi changed in separate plans (20-03 against 20-06, 20-07 and 20-08), and nothing ties the fixtures to the writers. Check 10 asks for tests that would fail when the behaviour is wrong.
- **Suggested fix:** add a contract fixture with one served `RiskHistoryEvent` per Phase 20 kind, taken from the backend integration tests' rows (or kept as a shared JSON both sides read), and drive the presentation tests from it.
- **Confidence:** high

### WR-06 [info] A `treatment-changed` row with no recognised field reads `Treatment plan changed`

- **Where:** `apps/csrm/src/features/risk-curation/risk-curation-domain.ts:793`
- **What is wrong:** `TREATMENT_CHANGES.find(...) ?? TREATMENT_CHANGES[1]` falls back to the plan's label. A row with an unreadable envelope (`changes: null`, which then also shows the unreadable line) or an unexpected field is labelled as a plan change.
- **Why it matters:** the label states a specific change that may not have happened. §12 has no generic label, but stating the wrong field misleads the reader.
- **Suggested fix:** when no field matches, fall back to the generic `Change recorded` / `History` presentation (as `entryBase` does for unknown kinds), or to a label approved for "treatment changed".
- **Confidence:** medium

### WR-07 [info] `PROGRESS_ICONS[to]` checks the prototype chain, so a stored value such as `toString` would return a function as the icon

- **Where:** `apps/csrm/src/features/risk-curation/risk-curation-domain.ts:784`
- **What is wrong:** `(to && PROGRESS_ICONS[to]) || 'Clock3'` indexes a plain object with a stored string. For an inherited key, `PROGRESS_ICONS['constructor']` is truthy and not a `HistoryEntryIcon`, so `ICONS[entry.icon]` in the sheet is `undefined` and rendering `<Icon>` throws.
- **Why it matters:** in practice this is unreachable, because the backend validates `treatmentProgress` on write. It is still the only place where a stored value can crash the whole sheet instead of falling back. Phase 18 ruling 8's posture is to fail safe.
- **Suggested fix:** `const icon = to && Object.hasOwn(PROGRESS_ICONS, to) ? PROGRESS_ICONS[to] : 'Clock3';`
- **Confidence:** low (a robustness issue, not a live defect)

### WR-08 [info] Two different exported types named `RiskHistorySource` in the same feature

- **Where:** `apps/csrm/src/features/risk-curation/risk-history-frame.tsx:29` (`'analyst' | 'owner'`) and `apps/csrm/src/features/risk-curation/risk-curation-domain.ts:62` (the row's `sourceKind` union)
- **What is wrong:** `risk-history-sheet.tsx` imports one name from the frame and other names from the domain. Importing the wrong one by accident would type-check, because the two unions share `'analyst'`.
- **Suggested fix:** rename the frame's type to `RiskHistoryReader` or `HistoryAudience`.
- **Confidence:** high

### WR-09 [info] The owner history's empty state uses Phase 16's copy and leaves out the "before release" line

- **Where:** `apps/csrm/src/features/risk-curation/risk-history-sheet.tsx:289`
- **What is wrong:** a released risk with no post-release change yet has no baseline (it is written by the first change), so the owner read returns no rows. The sheet then shows `No changes recorded yet` · `Changes to this risk are listed here from now on.`. The end line `Changes before release aren’t shown here.` is only drawn on a non-empty last page.
- **Why it matters:** the risk's people are given no sign that earlier changes exist but are hidden (§12's intent). The empty state for the owner source is not specified, so this is a gap to raise with the pilot, not a copy violation.
- **Suggested fix:** for `source === 'owner'`, also draw `OWNER_HISTORY_END` under the empty message, or ask for approved owner empty copy.
- **Confidence:** medium

### WR-10 [info] An eager `Intl.DateTimeFormat` at module scope in `risk-curation-domain.ts`, a module the plan says sits on measured routes

- **Where:** `apps/csrm/src/features/risk-curation/risk-curation-domain.ts:746`
- **What is wrong:** `const historyDateFormat = new Intl.DateTimeFormat(...)` runs on import. It cannot be tree-shaken: a `new` call is treated as a side effect. Many first-load modules import this file for small helpers, for example `risk-card.tsx` and `review-panel.tsx`.
  - 20-03's plan kept the domain's imports flat because "its graph is on measured routes".
  - On the analyst Risks route the domain is loaded only on demand (the actions menu, bulk acts, phone surfaces and sheet are all dynamic), so that budget is unaffected.
- **Suggested fix:** create the formatter lazily inside `historyDate`, or move the post-release presentation into the on-demand sheet's module.
- **Confidence:** low (the byte effect depends on the bundler; the gate passed)

---

## Checked and sound

- **Views-menu shared loader (20-21; E-1, E-6; F-B19):**
  - `views-menu-loader.ts` is one `import('./views-menu')`.
  - `risk-table.tsx` uses it only inside the press, focus and hover handlers (`:1508`), and keeps `typeof import('./views-menu')` as a type.
  - `risk-register.tsx` uses it through `next/dynamic` with `ssr: false`, plus prefetch on hover and focus.
  - Neither list imports `views-menu.tsx` statically. `risk-register.test.tsx` counts the module's loads.
- **Saved-view key:**
  - `SAVED_VIEW_KEYS` adds `risk-register` to the create, list and response schemas.
  - The register passes `viewKey={REGISTER_VIEW_KEY}` and `builtIns={REGISTER_BUILT_IN_VIEWS}`.
  - `Save as new view` and the Undo both send `viewKey`.
  - `Update`, `Rename` and `Share` go by view id.
  - The 50-view limit is per owner and key on both sides (`SAVED_VIEWS_PER_OWNER_AND_KEY`).
  - The built-ins resolve through `builtIns.find`. `standard()` uses `builtIns[0]`, which is the register's Standard.
  - Register built-ins parse under `REGISTER_OFFERED_KEYS`: columns, the `reviewBy` / `targetDate` / `residualRating` sorts, and the `stage` / `state` / `treatmentAction` / `assessmentType` filters are all offered.
- **The risk table's earlier behaviour (18):**
  - The default `viewKey` and `builtIns` reproduce the old `BUILT_IN_VIEWS` list and `standardView(offeredKeys)`.
  - `standardView`'s only caller is the menu.
  - The risk table's mount passes neither prop.
  - The test changes in `risk-table-views`, `risk-table-saving` and `column-filter-popover` only raise wait times or remove typing delay. No assertion was weakened.
- **History sheet, owner source (20-17; D-19; §12):**
  - Title `History of {risk number}` and description `Changes since this risk was released, newest first.`.
  - End line `Changes before release aren’t shown here.` on the last page, with the typographic apostrophe.
  - The honest-start line is suppressed for owners.
  - A null-actor `scheduled-run` row reads `by CSRM`.
  - A hidden actor with a part is named by the part, with no doubled `· part`.
  - Analysts see no part (the plan says the analyst source is unchanged).
  - `load` depends on `source`. The stale-request guard is kept.
- **Owner read path:**
  - `readMyRiskHistoryAction` validates input with the same strict schema (documentId, page ≥ 1, pageSize ≤ 100) before any call.
  - It calls the typed `getMyRiskHistory` (`GET /v1/my_risks/{riskId}/history`) and parses with the same strict event schema.
  - Refusals use the history's own copy. A 404 reads exactly as the analyst's.
  - The action is in a `'use server'` file. No raw `fetch`. Strapi decides access (`admitOwner`, 404 parity), and the web makes no authorisation decision.
- **Released-read semantics in the web:**
  - The owner history shows only what Strapi serves (`postReleaseOnly`: the baseline and `post-release` / `scheduled-run` rows).
  - A readable baseline, served with `changes: null`, is not shown as malformed (20-03 decision 8).
  - Other post-release kinds with an unreadable envelope still show the unreadable line.
  - The baseline's value list is deferred and documented (20-03-SUMMARY decision 8), so it is not raised as a finding.
- **Schema:**
  - `reason` is raised to 2,000 (P20-E1 F1).
  - `actorPart` is an optional closed enum matching `ACTOR_PARTS` and the generated `RiskHistoryEvent.actorPart`.
  - The backend parses `actorPart` with `isActorPart` before serving, so an off-enum value cannot reach the strict parser.
- **Other post-release kinds checked against their writers:**
  - `progress-set` (`treatmentProgress`, with values `Not Started` / `In Progress` / `Complete` matching `TREATMENT_PROGRESS_VALUES` and `PROGRESS_ICONS`)
  - `treatment-completed` (`treatmentEvidence`)
  - `treatment-reopened` and `treatment-changed` (the field is `treatmentResolveDate`, `treatmentPlan` or `treatmentOwner`)
  - the evidence kinds (`evidence` with `{documentId, label}`)
  - `residual-reviewed` (boolean `isExempted` true → false)
  - `decision-reviewed`'s `not-confirmed` outcome
  - `control-implementation-updated` with source `post-release`
- **Copy and the status mapping:**
  - `statusLabel('treatment', …)` gives §1's sentence-case labels, and unknown values fall back without throwing.
  - `partLabel` comes from `treatment-status-presentation.ts`, imported only by the on-demand sheet (pilot amendment 9).
  - The Risks route's first load is untouched by the history changes: `risk-detail-sheet.tsx` and the history body load on demand.
- **`risk-detail-sheet.tsx` (`68bc72bf`):**
  - Focus moves to `Add mitigation control` from its ref callback as it mounts, replacing a timer that ran too early.
  - The flag is cleared once used.
  - The new test fakes the animation frame and fails on the old code.
- **`RiskHistoryTrigger`:** `card` and `header` keep their earlier labels and variants (`History` with an aria-label; `Show history`). The new `page` variant reads `History` (outline), as §3.1 says.
- **Active-risk rule:** none of these web files reads risks in a list. The history and owner reads rely on Strapi's admission (`admitOwner`) and its record scope, and the web adds no client-side filter that could widen or narrow it.

_Reviewer: gsd-code-reviewer, lane WR, deep. Nothing in the repository was changed._

---

# Lane WA

# Phase 20 code review: lane WA (web: assessments, reports, administration, home, analyst dashboard, exports, requests, notifications)

- **Lane:** WA, deep depth, read-only.
- **Range:** `482463e9..HEAD` on `csrm` (HEAD `b7b2ab07`).
- **Files reviewed:** the 60 files in `lane-WA.txt`, each through its Phase 20 diff and the whole file where the diff needed it.
- **Read for context, not reviewed:**
  - the Strapi services these files call: `report-repository.ts`, `report-query.ts`, `dashboard-summary.ts`, `reference-usage.ts`, `my-risks-repository.ts`, `assessment-scope.ts`, `review-queue-repository.ts`, `export-views.ts`, `report-tables.ts`, `notification-projection.ts` and `risk-register.ts`;
  - the route pages under `app/(app)/app/{reports,review,assessments}`, `suggestion-field.tsx` and `column-choice-storage.ts`;
  - 20-CONTEXT D-20 to D-29, 20-UI-SPEC §6, §8 to §13 and its pilot amendments, P20-E1 to P20-E7a, and the SUMMARYs of 20-09 to 20-11 and 20-17 to 20-22.
- **Counts:** critical 3, warning 7, info 6.

## Findings

### WA-01 [critical] Under a scope filter, the report's tiles, its lifecycle figures and the note links open lists that are not filtered

- **Where:**
  - `apps/csrm/src/features/reports/report-detail.tsx:99`
  - `apps/csrm/src/features/reports/report-presentation.ts:197-271`, `:463-469`, `:594-605` and `:872`
  - `apps/csrm/src/features/reports/assessment-throughput-report.tsx:27` and `:73`
  - `apps/csrm/src/features/reports/risk-exposure-report.tsx:143`
- **What is wrong:** Strapi narrows every figure of the risk-exposure and throughput reports by the filters (`assessmentType`, `division`, `businessUnit`). The web only adds the filters to the links of tables that pass through `scopeReportRows`. Three groups of figure links are left unfiltered:
  - The Summary tiles: `ReportDetailFrame` calls `reportKpiTiles(report)`, which takes no filters.
  - The `Assessment Requests by lifecycle state` table: its rows are never scoped, and `SCOPED_LISTS` leaves out `/app/review/requests`.
  - The `View Critical` and `View High` note links: they come from `exposedSystemsNoteLinks`, which is not scoped.
- **Evidence:**
  - `const tiles = reportKpiTiles(report);` (report-detail.tsx:99). The tiles' hrefs are fixed strings, for example `href: releasedOpenRisksHref` = `/app/risks?state=open&stage=released`, while `value: report.byResidualRating.total` is narrowed.
  - `const SCOPED_LISTS = ['/app/risks', '/app/review/assessments'];` (:872).
  - `table={<ReportTable … rows={lifecycle} />}` (assessment-throughput-report.tsx:73) is not wrapped in `scopeReportRows`. Its href is `/app/review/requests?queue=all&status=…` (:602).
  - Strapi narrows the same figures:
    - `readRows((applyRequestScopeFilters(connection.queryBuilder().from("csrm_assessment_requests as rq") as never, scope, "rq") …` (report-repository.ts:501), which is the lifecycle count;
    - `openReleasedRisks(connection, scope)`, behind every risk-exposure tile;
    - `released(scope)`, behind the throughput tiles.
- **Why it matters:** X-10, D-22 and 20-UI-SPEC §10 ("Every figure link carries the active filters") are broken. With `assessmentType=Project`, the `Released open Risks 5` tile opens the whole released open register, perhaps 40 rows. The lifecycle figure `Submitted 2` opens every submitted request. The review queue already takes `assessmentType`, `division` and `businessUnit` (20-21), so an equal list exists. The figure-link audit (`figure-link-audit.test.ts`) only checks the unfiltered page, so no test catches this.
- **Suggested fix:**
  - Pass `filters` into `reportKpiTiles` and map each `href` through `withReportScope`.
  - Add `'/app/review/requests'` to `SCOPED_LISTS`.
  - Wrap `requestLifecycleRows(...)` and `exposedSystemsNoteLinks(...)` in the same scoping.
  - Add a figure-link audit case with filters set.
- **Confidence:** high.

### WA-02 [critical] The reference lists' `Open risks` figure counts both stages, but its link opens released risks only

- **Where:**
  - `apps/csrm/src/features/administration/administration-workspace.tsx:150-156`
  - The figure comes from `apps/backend/src/api/csrm-administration/services/reference-usage.ts:124-131`.
- **What is wrong:** Strapi's per-row count is `count({ ...registerFilterOf(kind, documentId), state: "open" })`, which covers released risks and risks under assessment ("`state=open`, both stages"). The web links the figure to `/app/risks?state=open&stage=released&{system|asset|control|riskType}={id}` and names it `{n} Risks: {name}, released and open`.
- **Evidence:**
  - The web: `` href={`/app/risks?state=open&stage=released&${filters.risks}=${encodeURIComponent(record.documentId)}`} `` (workspace:154).
  - Strapi: `const openRisks = await count({ ...registerFilterOf(kind, documentId), state: "open" });` (reference-usage.ts:131), with the doc comment "the open risks naming each record (`state=open`, both stages)".
  - The 20-21 test only feeds mocked `usage` values, so the mismatch passes.
- **Why it matters:**
  - D-24 says "Every figure opens its filtered list with an equal total (X-10)".
  - 20-UI-SPEC §11.1 says the list counts are "released open".
  - Any system, asset, control or Risk Type with a risk under assessment shows a figure larger than the list it opens, and the accessible name says "released and open", which is untrue.
- **Suggested fix:** Count `{ …, stage: "released", state: "open" }` in `usageCountsFor`, as the spec and the link say. This is a Strapi change, so coordinate with the backend lane. Add an integration case where a record holds an unreleased risk.
- **Confidence:** high.

### WA-03 [critical] The analyst Home's `My risks and treatments {n}` excludes decisions, but the list it opens includes them

- **Where:**
  - `apps/csrm/src/features/home/requestor-home-presentation.ts:574-583`
  - `apps/csrm/src/features/home/analyst-home.tsx:74-76` and `:104`
  - `apps/csrm/src/features/home/own-requests-panel.tsx` (the new row)
- **What is wrong:** The row's figure is `myRisksSummary().needsYou`. Strapi computes it with `{ decisions: false }`, as overdue plus due-soon plus reviews. The row links to `/app/my-risks?show=needs-you`. That list keeps every entry whose `needsYou !== null`, and that includes `needsYou = "decision"` for a pending pre-release act.
- **Evidence:**
  - Strapi `my-risks-repository.ts:363-369`: `allItems(…, { decisions: false })`, then `needsYou: overdueTreatments + dueSoonTreatments + reviewsDue`.
  - Strapi `:309`: `needsYou = "decision";`.
  - Strapi `:318`: `if (query.show === "needs-you" && entry.needsYou === null) return false;`, and `listMyRisks` calls `allItems` with the default `{ decisions: true }` (:269).
  - The web: `href: '/app/my-risks?show=needs-you'` with `accessibleName: … ${countText} … need you`.
- **Why it matters:** D-20 says "each opening an equal filtered list (X-10)". An analyst who is a risk owner or executive approver with a pending decision (D-20 includes analysts) sees, for example, `2` that opens 5 rows. The same root cause reaches the sidebar count (§9.1), which is outside this lane.
- **Suggested fix:** Either give the list a `show` value with treatments and reviews only (for example `show=treatments-due`) and link the Home row to it, or count decisions in the summary. The second contradicts §9.1's "Decisions stay counted on My risk assessments", so the first is the consistent fix. It needs a contract and pilot decision, because 20-UI-SPEC §9.1 and §9.3 prescribe this link.
- **Confidence:** high.

### WA-04 [warning] A filtered risk-exposure or throughput report exports the unfiltered report

- **Where:**
  - `apps/csrm/src/features/exports/export-actions.ts:121-122`
  - The caller: `apps/csrm/app/(app)/app/reports/[reportKey]/page.tsx:86`
- **What is wrong:** The page reads the report with the scope filters and shows their chips. Export sends only `{ period }`, and `reportExportInputSchema` allows only `period` (`.strict()`). The file therefore holds the whole-population figures, and its scope sentence (`exportReportScopeSentence`) and About sheet do not mention any filter.
- **Evidence:**
  - `query: z.object({ period: z.enum(…).optional() }).strict()` (export-actions.ts:122).
  - `query={period === undefined ? {} : { period: \`${period}\` }}` (page.tsx:86).
  - Strapi's export body goes "to the report's own parser" (`reports.ts` controller), which accepts the scope.
- **Why it matters:** Phase 19 X-30 and D-22 make the export the page's tables. Under a filter, the downloaded numbers differ from the screen without saying so.
- **Suggested fix:** Add the three closed scope keys to `reportExportInputSchema` for `risk-exposure` and `assessment-throughput`. Pass `filters` from the page into `ReportExport`'s `query` and `chips`. Have Strapi write the scope into the About sheet.
- **Confidence:** high.

### WA-05 [warning] The `Accepted` figures count fewer risks than the register list they open (a disclosed deviation that is still open)

- **Where:** `apps/csrm/src/features/reports/report-presentation.ts:228-233` (the tile) and `:339-342` (the `Accepted` column cells).
- **What is wrong:** Strapi's `acceptedRisks()` excludes a risk whose `decision_review_outcome` is `not-confirmed`. The links open `/app/risks?…&treatmentAction=Accept`, and the register's filter (`risk-register.ts:713`) does not exclude those risks.
- **Evidence:**
  - Strapi `report-repository.ts:227-229`: `.whereRaw("(r.decision_review_outcome IS NULL OR r.decision_review_outcome <> ?)", ["not-confirmed"])`.
  - Strapi `risk-register.ts:713`: `query.where("r.treatment_action", filters.treatmentAction)` only.
  - 20-11-SUMMARY executor decision 4 records the mismatch, which is pending the pilot.
- **Why it matters:** X-10. After the first `Acceptance not confirmed` review, the tile reads N and opens N+1 rows.
- **Suggested fix:** Either point the links at a register filter that shares the exclusion (for example add `decisionReview` exclusion semantics, or reuse the `Accepted risks` built-in view's predicate), or make the figure count what `treatmentAction=Accept` lists. Then drop the executor decision.
- **Confidence:** high.

### WA-06 [warning] The two export vocabularies match, but Strapi's export filter line words `assessmentType=none` as `Not provided` where the page's chip says `Not set`

- **Where:** Strapi `apps/backend/src/csrm/exports/export-views.ts:267`, `:465` and `:997` (outside this lane, but this is the web/Strapi parity this lane checks). The web words are in `assessment-list-chips.ts:23`, `report-presentation.ts:844` and `risk-domain.ts:104`.
- **What is wrong:** Every web chip and filter option for the empty type reads `Not set` (20-UI-SPEC §6.1, §6.2 and §10). The export's description sheet for the register, requests and risk-assessments views writes `Assessment type: Not provided`. The two `export-vocabulary.json` copies are identical (checked by normalised JSON diff), so the drift sits in hand-written strings outside the shared vocabulary, which the parity test cannot see.
- **Evidence:** `["Assessment type", filters.assessmentType === "none" ? NOT_PROVIDED : filters.assessmentType]` (export-views.ts:267), the same at `:465` and `:997`, while `report-tables.ts:79` uses `const NOT_SET = "Not set"`.
- **Why it matters:** X-30 says the export's filter line restates the page's chips. Within one export pipeline, one empty type has two words.
- **Suggested fix:** Use `NOT_SET` (`Not set`) at the three sites, or put an `assessmentType` family in the vocabulary (`none: "Not set"`) so the vocabulary parity test covers it.
- **Confidence:** high.

### WA-07 [warning] The High and Critical widget says `No resolve date` based on the target date, and shows a released target date next to a due state taken from the resolve date

- **Where:** `apps/csrm/src/features/analyst-dashboard/analyst-dashboard-presentation.ts:505-506` and `:527-529`.
- **What is wrong:** 20-19 renamed the undated text to `No resolve date`, but the test is still `risk.targetDate === null`. The dated case is still labelled `Target date` with `targetDate`. Under D-09 and D-12, the resolve date governs: `treatmentDueState` on the same row is derived from `treatment_resolve_date` (Strapi `dashboard-summary.ts:263-273`), and a D-12 date change moves only the resolve date.
- **Evidence:** `targetDate: risk.targetDate === null ? { kind: 'undated', text: 'No resolve date' } : { kind: 'dated', lead: 'Target date', … }`. The summary schema carries `targetDate` only (`dashboard-summary.ts:101`).
- **Why it matters:** Take a released risk with no target date whose owner later set a resolve date. Its row reads `No resolve date` and may also read `Overdue`. A risk whose resolve date was moved later shows a past `Target date` with no Overdue mark. The copy contradicts the rule the row's own badge uses (D-09, G-16).
- **Suggested fix:** Serve the governing date (`COALESCE(treatment_resolve_date, target_date)`) in `highCriticalRisks` and present it as `Resolve by {date}` or `No resolve date`. Otherwise keep `No target date` for this row until the contract carries the resolve date.
- **Confidence:** high.

### WA-08 [warning] Committing the Division filter on blur remounts the scope fields, which loses focus and anything typed in Business unit

- **Where:** `apps/csrm/src/features/assessments/assessment-list.tsx:188-203` and `:337`.
- **What is wrong:** `ScopeFields` commits on `onBlur`, and it is keyed by `${query.division}\u0000${query.businessUnit}`. Typing a division and pressing Tab to Business unit blurs Division and navigates. When the new URL arrives, the key changes and React remounts both inputs. The focused Business unit input is replaced, so focus drops to `body`, and any letters already typed there are discarded (its state is re-initialised from `query.businessUnit`).
- **Evidence:**
  - `onBlur={commit}` on both `SuggestionField`s.
  - `<ScopeFields key={\`${query.division ?? ''}\u0000${query.businessUnit ?? ''}\`} … />`.
  - `useState(query.businessUnit ?? '')`.
- **Why it matters:** G-4 requires "no lost input" and a keyboard path for every action, and WCAG 2.4.3 requires a focus order. This reaches the review queue, Assigned to me and Risk assessments. `report-filters.tsx` has no such key and does not suffer from this.
- **Suggested fix:** Drop the `key`. Sync local state from `query` in an effect only when the field is not focused, or commit only on submit and Enter, as the report filters effectively do.
- **Confidence:** medium-high (from React's remount semantics; not run).

### WA-09 [warning] The contract parity test does not check the My risks parsers or the four usage parsers

- **Where:**
  - `apps/csrm/src/features/contract-response-parity.test.ts:39-40`, `:89-94` and `:560-605`
  - `apps/csrm/src/features/administration/administration-service.ts:95-106`
- **What is wrong:**
  - `features/my-risks/my-risks-service.ts` exports a `responseParserModule` (`MyRisksListResponse`, `MyRisksSummaryResponse`), but nothing imports it into `responseParserModuleInventory`, and the hard-coded list leaves it out.
  - `referenceUsagePayloadSchemas` (the `InformationSystemUsageResponse`, `InformationAssetUsageResponse`, `ControlUsageResponse` and `RiskTypeUsageResponse` parsers) is not registered in administration's `parsers`.
  - The inventory is a static list, so "declares every workflow parser boundary explicitly" passes without them.
- **Evidence:** The test imports only `treatment-service` and `evidence-service` as Phase 20's new modules. `grep my-risks contract-response-parity.test.ts` finds nothing. The administration `parsers` array lists only the eight list and detail parsers.
- **Why it matters:** These closed web parsers (`.strict()`, `max(4)` and others) can drift from `specification.json` with no failing test, which is the purpose of this guard (R-08 contract chain). My risks is a Requestor-facing read whose parse failure would empty the Home and the owner list.
- **Suggested fix:** Import and add `myRisksResponseParserModule` to the inventory and to the sorted path list. Add the four usage parsers to administration's `parsers` with their component names.
- **Confidence:** high.

### WA-10 [warning] Under a type filter, the throughput `Released by assessment type` table ignores the filter, unlike risk exposure's table (cross-lane, Strapi)

- **Where:** Strapi `apps/backend/src/api/csrm-analyst-insight/services/report-repository.ts:245-247` and `:506-511`. It surfaces in this lane's `releasedByAssessmentTypeRows` (`report-presentation.ts`).
- **What is wrong:** `typeRowScope(scope, type)` returns `{ ...scope, assessmentType: type ?? "none" }`, which replaces the report's own type filter. Risk exposure applies it on top of `openReleasedRisks(connection, scope)`, so the filter and the row are ANDed (other types read 0). Throughput calls `released(typeRowScope(scope, type))` alone.
- **Evidence:** The code comment at `:506` reads "per request type, the releases in the period and their sample, each ANDed with the scope". With `assessmentType=Project`, the throughput's BAU row still shows the BAU releases, while `Released per month` and the tiles show Project only.
- **Why it matters:** One filtered page shows figures that are outside its own filter, and the two reports disagree on the same control (D-22). The links still open equal lists, so X-10 holds, but the filter's meaning does not.
- **Suggested fix:** `released(scope)` combined with the row scope (as risk exposure does), or skip non-matching rows when `scope.assessmentType` is set.
- **Confidence:** high (backend lane to confirm and fix).

### WA-11 [info] The Requestor Home reads only the first 25 needs-you rows, sorted decisions first

- **Where:** `apps/csrm/src/features/home/requestor-home-service.ts:88` and `apps/csrm/src/features/home/requestor-home.tsx:186-205`.
- **What is wrong:**
  - The Home reads `show=needs-you&pageSize=25` with the default `needs-you` sort, which puts decisions first (`my-risks-repository.ts:341`). It then keeps only treatment and review steps.
  - A viewer with 25 or more pending decision acts sees no treatment or review item at all.
  - The footer note's total adds `treatmentAll.length` (at most 25), so `Showing x of y` undercounts when there are more.
  - The footer link's figure uses the list total and stays correct.
- **Suggested fix:** Read the summary's `overdueTreatments + dueSoonTreatments + reviewsDue` for the note's total, and request a list that leaves out decisions (see WA-03's suggestion).
- **Confidence:** medium.

### WA-12 [info] Choosing a suggestion in a filter field does not apply the filter

- **Where:**
  - `apps/csrm/src/features/assessments/assessment-list.tsx:188-203`
  - `apps/csrm/src/features/reports/report-filters.tsx:37-62`
  - `suggestion-field.tsx`'s `onMouseDown` and `Enter` handling
- **What is wrong:** `SuggestionField` chooses an option by mouse (with `preventDefault` on `mousedown`, so no blur) or by Enter (with `preventDefault`, so no form submit). The filter rows commit only on blur or submit, so a chosen value sits in the field until the user tabs away or presses Enter a second time.
- **Suggested fix:** Give `SuggestionField` an `onChoose` callback that the filter rows wire to `commit`. The request form does not need it.
- **Confidence:** high.

### WA-13 [info] Stale or incomplete copy after the resolve-date and `Your own work` changes

- `analyst-dashboard-presentation.ts:219`: `Treatments due`'s empty description still reads `Treatments past their target date, …`, under the new description `…past their resolve date…`.
- `requestor-home-presentation.ts:544`: `Your own work` still describes itself as `Requests you raised yourself, as a Requestor.` while it now lists the analyst's risks and treatments.
- `report-presentation.test.ts:339`: the test title still says "include Risks under assessment", but it now asserts `Released Risks only.`
- `notifications-domain.ts:104`: the doc comment of `isInAppNotificationDestination` does not list the new owner-page and register risk destinations (`#treatment`, `#decision-review`).
- `report-detail.tsx:118-119`: the filter row renders after the Summary tiles, while 20-UI-SPEC §10 places it "under the description". `report-filters.tsx:18` defines its own select class rather than `nativeSelectClassName`, which drops the shared `focus-visible:ring`.
- **Confidence:** high.

### WA-14 [info] The type label map, the scope chips and a misplaced doc comment are duplicated

- **Where:**
  - `assessment-list-chips.ts:23-30` (`assessmentTypeLabels`, `scopeChips`)
  - `assessment-list.tsx:94-95` and `:387-394` (`assessmentTypeLabels`, `scopeFilterChips`)
  - `report-presentation.ts:844`
  - `analyst-dashboard-presentation.ts:469`
  - `risk-domain.ts:104`
  - `assessment-service.ts:270-285`
- **What is wrong:**
  - Five copies of `{ Project, BAU, Other, none: 'Not set' }` exist, and two copies of the type, division and business-unit chip builder. That is how WA-06's `Not provided` drift went unnoticed.
  - In `assessment-service.ts`, the new `scopeFilterShape` comment block sits between the existing JSDoc of `collectionQuerySchema` and its declaration, so that JSDoc now documents `scopeFilterShape`.
- **Suggested fix:** One exported label map, for example in `risk-domain.ts` or the one status mapping, and one chip builder. Move the comment.
- **Confidence:** high.

### WA-15 [info] Division and business-unit matching differs between the analyst list and the reports and queue (cross-lane, disclosed)

- **Where:** Strapi `assessment-scope.ts:129-130` (`$eqi`, stored value untrimmed) against `review-queue-repository.ts:421-422` (`LOWER(TRIM(col)) = ?` with a JS-lowercased parameter).
- **What is wrong:**
  - Throughput figures (trim and fold) link to `/app/review/assessments?…&division=` (no trim of the stored value). The web trims on save, so this matters only for seeded or imported values. 20-10-SUMMARY decision 3 discloses it.
  - On SQLite, `LOWER()` folds ASCII only, while `toLowerCase()` folds every letter. A non-ASCII division (`Événements`) therefore never matches in the report, queue and register filters on SQLite, but does on PostgreSQL (R-08-37 portability).
- **Suggested fix:** Fold both sides in SQL (`LOWER(TRIM(col)) = LOWER(?)`), and use the same predicate in the analyst list.
- **Confidence:** medium.

### WA-16 [info] On the analyst Home, the `My risks and treatments` row disappears when the own-requests summary fails

- **Where:** `apps/csrm/src/features/home/own-requests-panel.tsx:18-24`.
- **What is wrong:** The panel returns its error state before it builds the risks row. The `myRisksSummary` read succeeded on its own, but its row is not shown. The panel's contract says "Its read fails on its own".
- **Suggested fix:** Render `myRisksOwnRow` under the error state as well.
- **Confidence:** high.

## Checked and sound

- **The export vocabulary:** the web and Strapi `export-vocabulary.json` files are identical after normalising key order (checked by a JSON diff).
  - The new families `decisionReview` and `riskPart` are tied to `treatment-status-presentation.ts` by `FAMILY_PARITY`.
  - `treatmentStatus` and `treatmentDueState` (`No resolve date`, `Not tracked`) are in sentence case.
  - The `my-risks` view has pilot amendment 5's nine visible headers.
  - The register's hidden columns follow amendments 8 and 10.
  - The released `Risks` sheet's two override-reason columns follow amendment 1.
  - The two new report tables follow amendment 7's order.
- **Notification sentences:** all eight Phase 20 kinds' named, part-named and record-level sentences match 20-UI-SPEC §13 word for word, with typographic apostrophes and dates at UTC midnight.
  - The web's icons match the §13 column.
  - `RISK_PAGE` allows only `/app/{my-risks|risks}/{id}#treatment|#decision-review`.
  - Strapi's destinations (`ownerRiskAt`, `registerRiskAt`, `yourDecisions`, `analystAssessmentPage`) all pass the web's closed allow-list.
  - `NOTIFICATION_KIND_ICONS` is a `Record<NotificationKind, …>`, so a missing kind fails the type check.
- **The released record (§8):**
  - The participant caption shows only once released, and only when Strapi's scoped `my_risks?assessment=` read returns an `owner-page` risk.
  - `Track this risk` appears only on those risks, and the page reads them only for `actor === 'participant'` with `my-risks:read`.
  - The analyst caption and the risk-number links to `/app/risks/{id}` show only on the analyst actor's released view.
  - The caption copy is verbatim. A failed read shows no link, which is the conservative choice.
- **The A4 report's override reasons** print only when a reason exists, from the released reads (pilot amendment 1).
- **Filters by role (Requestors get none):**
  - The type, division and business-unit filters, and the queue's system and asset pickers, render only on the analyst-gated `AssessmentList` and `AssessmentRequestList`. Both pages check `canViewerReviewAssessments`, and Strapi enforces the analyst scope.
  - The Requestor's `/app/assessments` (`ReleasedAssessmentList`, `myRiskAssessmentFilterChips`) is unchanged, so it gains none of amendment 14's three selects and none of the scope filters.
  - The analyst list's `Assigned to`, `Contest points` and `Peer approval` selects match amendment 14's words and placement.
- **The list and queue filters:**
  - The URL values are closed: the type is an enum with `.catch(undefined)`, the texts are trimmed to 1 to 200 characters, and the inventory ids are `^[A-Za-z0-9_-]{1,64}$`.
  - They reach Strapi under the contract's names: `filters[...]` on the queue, bare names on `/v1/risk_assessments`, as `schema.d.ts` declares.
  - Each export action closes the same keys, so the file holds the list's rows.
  - Chips, `Clear filters` and the filtered empty state cover every new key.
  - The queue's chips show names, read through `readQueueInventoryLabels`.
- **Figures that equal their lists (sound):**
  - The analyst Home's exposure by type and risk exposure's `Residual rating by assessment type`: Strapi counts through `applyRiskRequestScope(openReleasedRisks(…))`, with the register's own scope helpers. The web links to `state=open&stage=released&assessmentType=…[&residualRating=…]`, which the register parses, and `none` matches null or off-vocabulary types in both.
  - Zero cells stay plain.
  - The reference lists' `Requests` figures equal `queue=all&informationSystem|informationAsset` (the queue repository's own count).
  - The control-effectiveness `Not provided` row header now opens `mitigationStatus=not-provided` (amendments 6 and 12), and its figure-link exception is retired properly.
  - The Requestor Home footer's `View all {t} in My risks and treatments` uses the needs-you list's own total.
- **Suggestions:**
  - `suggestRequestFieldValuesAction` validates its input closed (`field` enum, `q` 1 to 100, `.strict()`), goes through the typed client and parser (`max(8)`), and degrades to no list on refusal.
  - Strapi scopes the values to the caller.
  - The field keeps the `textbox` role that form 17 requires, and its `aria-controls` and `aria-activedescendant` wiring is correct.
- **Report scope parsing:** `reportRequestSchema` allows scope keys only for `risk-exposure` and `assessment-throughput` (strict union), and the page sends filters only for those two keys. Strapi refuses them on the others.
- **Strict typing:** the new code adds no `any`. The `as Query` and `as RelationSearch` casts are narrow and sound in context.
- **Web rules:** no raw `fetch` is added; every read goes through `createStrapiClient` or `request`. Server Components stay the default. The new client modules (`report-filters.tsx` and the list controls) only write the URL.
- **Test changes:** the removed assertions are copy updates (`Not Started` → `Not started`, `target date` → `resolve date`, the heading renamed to `Your own work`) or reflect the new structure (column counts, three text-equivalent tables). None is weakened in substance.

---

# Lane WC

# Phase 20 code review: lane WC (web components, lib, navigation config, app routes)

- **Lane:** WC, deep, read-only. Diff range `482463e9..HEAD` (`b7b2ab07`).
- **Files reviewed (45, from `lane-WC.txt`):** the 13 `app/(app)/app/**` routes and pages (admin detail, released assessment, my-risks list and owner page with their `loading.tsx` and `error.tsx`, the reports detail, the review queues, the register, and the risk detail); `src/components/csrm/{column-choice-storage.ts, data-table.tsx, status-badge.tsx(+test), suggestion-field.tsx(+test), usage-panel.tsx(+test), export/export-dialog.test.tsx}`; `src/components/shell/{navigation-counts.ts(+test), mobile-navigation.test.tsx}`; `src/config/navigation/{navigation.ts(+test), page-descriptions.ts, page-headings.ts}`; `src/lib/api/{conflict-reasons.ts(+test), treatment-refusal-copy.ts(+test)}` and `generated/schema.d.ts` (csrm lines only); `src/lib/capabilities/*` (4 modules and 2 tests); `src/lib/performance/{interface-copy-guard.test.ts, zod-client-boundary.test.ts, approved-copy/20-UI-SPEC.md, approved-copy/README.md}`; `src/lib/security/action-body-limit.ts(+test)`.
- **Context read:** `risk-actions.ts`, `risk-service.ts`, `export-actions.ts`, `administration-service.ts`, `my-risks-service.ts`, `treatment-schema.ts`, `evidence-service.ts`, `report-table.tsx`, `risk-register-filters.tsx`, `states.tsx`, `capability-navigation.tsx`, the backend's `reference-usage.ts`, `report-query.ts` and `controllers/reports.ts`, the specification's `/v1/controls`, `/v1/risk_types` and report operations, Radix's `use-escape-keydown` and `dismissable-layer`, and the 20-UI-SPEC sections §2, §9 to §11, §15 to §17 and X-67.
- **Counts:** critical 0 · warning 5 · info 6.

## Findings

### WC-01 [warning] The report's Export drops the scope filters, so a filtered page exports the unfiltered report

- **Where:**
  - `apps/csrm/app/(app)/app/reports/[reportKey]/page.tsx:86`, `:105`, `:121`;
  - `apps/csrm/src/features/exports/export-actions.ts:138-142`.
- **What is wrong:** 20-20 narrows risk exposure and throughput by the URL's `assessmentType`, `division` and `businessUnit`, but the header's Export still sends only the period. The page renders filtered figures. The file holds the whole report, and neither the dialog's scope sentence nor its chips (`chips={[]}`) say the filter was dropped.
- **Evidence:**
  - page.tsx:105: `const filters = reportKey === 'risk-exposure' || reportKey === 'assessment-throughput' ? parseReportScopeFilters(query) : {};`. It feeds `getReport(...)` and `ReportDetailFrame`, but not `<ReportExport period={period} report={result.data} reportKey={reportKey} />` (:121).
  - `ReportExport` sends `query={period === undefined ? {} : { period: \`${period}\` }}` (:86).
  - `exportReportAction` then rebuilds `query: query.period === undefined ? {} : { period: query.period }` (export-actions.ts:142), so a scope key could never pass even if the page sent one.
  - Strapi does accept the scope on export. `parseReportExportBody` → `parseReportRequest(reportKey, reportExportQuery(body.query))`, which admits `["period", ...REPORT_SCOPE_KEYS]` for throughput and `REPORT_SCOPE_KEYS` for exposure (`report-query.ts`).
  - The backend half was built. The web half is missing.
- **Why it matters:**
  - 20-11's objective: "exposure and throughput read by assessment type, with type, division and business-unit filters, in the reports, the Home and the report export".
  - D-22, and X-10 / Phase 19 D-13: the export is the view the person sees.
  - An analyst who exports "Risk exposure · Project" receives every type's figures, with nothing that says so.
- **Suggested fix:**
  - Pass `filters` to `ReportExport` and merge them into `query`.
  - Widen `reportExportInputSchema` and `exportReportAction` to forward `assessmentType`, `division` and `businessUnit` for the two scoped reports, and refuse them for the others, as Strapi does.
  - Add the active filters to the dialog's chips or scope sentence.
  - Add a test that a filtered page's export sends the filters.
- **Confidence:** high.

### WC-02 [warning] The register's Control and Risk Type filters only know the first 25 records: they cannot find a later one, and a set one reads as a raw id

- **Where:**
  - `apps/csrm/app/(app)/app/risks/(register)/page.tsx:66-69`, `:79`, `:82`;
  - `apps/csrm/src/features/risks/risk-actions.ts:90-91` (20-21, `56f551b3`);
  - `apps/csrm/src/features/risks/risk-service.ts:112-118`.
- **What is wrong:**
  - Both the picker's search and the page's label lookup call `listRiskRegisterControls()` or `listRiskRegisterRiskTypes()` with no query. These are `GET /v1/controls` and `GET /v1/risk_types`, whose specification defaults are `page=1`, `pageSize=25` (controls sorted `controlNumber:asc`, risk types `name:asc`).
  - The search action then filters those 25 on the client: `result.data.filter((option) => option.label...includes(needle))`.
- **Evidence:**
  - `: kind === 'controls' ? await listRiskRegisterControls() : await listRiskRegisterRiskTypes();` (risk-actions.ts:90-91).
  - `query.control ? listRiskRegisterControls() : null,` and `const chosen = (options, id) => (options?.data ?? []).filter((option) => option.documentId === id);` (page.tsx:66, :69).
  - The chip falls back to `query[key]`, the documentId, which `controlNumber()` passes through unchanged (`risk-register-chips.ts:28-31`, page.tsx:35).
- **What the person sees:**
  - With more than 25 controls (or risk types), a control after the 25th cannot be found by typing its number or name.
  - Arriving from the new Used in panel (`/app/risks?control={id}&state=open`, usage-panel.tsx) shows the Control chip and the export's chip as the opaque documentId, and the picker shows no selection.
- **Why it matters:**
  - 20-UI-SPEC §6.2: "a control's chip names it by its number".
  - X-10 / X-65: Used in's rows open a list that reads as the record.
  - D-28's own rule on the same page: "No option list is loaded whole … the pickers search the control library". Here the picker neither searches nor loads whole.
- **Suggested fix:**
  - Send the search to the server, as the systems and assets pickers do: `GET /v1/controls?q={search}&pageSize=25` and `GET /v1/risk_types?q=…`.
  - Name a set filter by a by-id read, or have the register read's `meta.selectedLabels` carry `control` and `riskType` as it already does for the owner, assessment, system and asset.
  - Add a test with more than 25 controls.
- **Confidence:** high.

### WC-03 [warning] Escape in a suggestion field inside the register's More filters popover or phone sheet closes the whole popover or sheet

- **Where:**
  - `apps/csrm/src/components/csrm/suggestion-field.tsx:94-97`;
  - used in `src/features/risks/risk-register-more-filters.tsx:69-70`, which renders inside the `Popover` and `Sheet` at `risk-register-filters.tsx:105-126`.
- **What is wrong:**
  - The field closes its list on `Escape` in its own React `onKeyDown`.
  - Radix's `DismissableLayer` listens for Escape on `document` in the capture phase. `@radix-ui/react-use-escape-keydown`: `ownerDocument.addEventListener("keydown", handleKeyDown, { capture: true })`. In `dismissable-layer`: `if (!event.defaultPrevented && onDismiss) { event.preventDefault(); onDismiss(); }`.
  - Radix therefore dismisses the popover or sheet before the input sees the key, and the field's `event.preventDefault()` comes too late.
- **Evidence:** `} else if (event.key === 'Escape') { event.preventDefault(); close(); }`. Nothing stops the enclosing layer. The unit test (`suggestion-field.test.tsx` "closes with Escape and keeps what was typed") renders the field outside any Radix layer, so it cannot see this.
- **Why it matters:**
  - X-67 (20-UI-SPEC :699): "`Escape` closes the list and keeps the text".
  - G-4's keyboard path.
  - Pressing Escape to dismiss suggestions throws away the open More filters popover or the phone filter sheet. A Division or Business unit value not yet committed on blur can be lost, because the input unmounts.
  - The filter rows in `assessment-list.tsx` and `report-filters.tsx` are not in a layer and are unaffected.
- **Suggested fix:**
  - While the list is open, stop the containing layer from dismissing. Either pass `onEscapeKeyDown={(e) => { if (suggestionsOpen) e.preventDefault(); }}` to `PopoverContent` and `SheetContent` through a context or a ref, or register a capture-phase `keydown` listener in the field that calls `stopPropagation()` on Escape only while `expanded`.
  - Add a test with the field inside a Popover.
- **Confidence:** medium-high. The Radix mechanism is verified in the installed sources; the browser behaviour was not exercised, since running is prohibited.

### WC-04 [warning] The owner page's error state has no `Try again`

- **Where:** `apps/csrm/app/(app)/app/my-risks/[documentId]/page.tsx:44`.
- **What is wrong:**
  - A read that Strapi answers with an error other than 403, 404 or 409 `RISK_NOT_RELEASED` (a 5xx, a 400, a transport failure normalised to a result) renders `<ErrorState headingLevel="h1" noun="this risk" />` with neither `retry` nor `action`.
  - `ErrorState` shows a button only when one is given (`states.tsx:119`: `{action ? … : retry ? <Button …>Try again</Button> : null}`).
  - `error.tsx` beside it gives `Try again`, but only for thrown errors. The service returns failures rather than throwing (`read()` in `treatment-service.ts`).
- **Evidence:** page.tsx:44 as quoted. Compare `error.tsx:6`: `<ErrorState headingLevel="h1" noun="this risk" retry={reset} />`.
- **Why it matters:**
  - 20-UI-SPEC §16, owner page Error: `We couldn’t load this risk` · `Try again`.
  - The commonest failure (Strapi 5xx) is the one path that leaves the person without the retry.
- **Suggested fix:** render the project's server-safe retry, `RetryableErrorState` (the reports page uses it: `reports/[reportKey]/page.tsx`), or a small client retry island with `router.refresh()`. Alternatively, throw so that `error.tsx` handles it. Add a page test for a 500.
- **Confidence:** high.

### WC-05 [warning] The interface copy guard does not cover the new user-facing modules of 20-20 to 20-22

- **Where:** `apps/csrm/src/lib/performance/interface-copy-guard.test.ts:94-107` (`guardedDirectories`) and `:340-373` (the Phase 20 additions).
- **What is wrong:**
  - F-W15's fix brought `features/treatment/*`, `features/my-risks/*` and the `/app/my-risks` routes under the guard (20-16 to 20-18).
  - The later plans' copy-bearing modules are in no list and no guarded directory:
    - `src/features/risks/post-release/{post-release-panel, close-risk-dialog, control-delivery-sheet, residual-review-sheet, post-release-domain}.tsx/.ts` (20-22);
    - `src/components/csrm/usage-panel.tsx` (20-21);
    - `src/components/csrm/suggestion-field.tsx` (20-20, which carries `SUGGESTION_HINT` and `In use`).
  - `features/risks` is guarded file by file (`:334-338`), so the new `post-release/` subfolder is not reached.
  - `features/reports` is a guarded directory, so `report-filters.tsx` is covered.
- **Evidence:** `grep -n "post-release\|usage-panel\|suggestion-field" interface-copy-guard.test.ts` returns nothing. The `readdirSync` lists cover only `guardedDirectories`, ai-assistance, request-assignment, request-notes, attachments and questionnaire-ai.
- **Why it matters:**
  - The guard is the project's check that visible copy has no internal terms and, for the listed modules, is approved verbatim (README: "These copies are now the guard's source of approved copy").
  - The analyst's post-release panel and dialogs carry governance copy: close and reopen, separation of duties (§7.5's withheld line), and the residual review. Its approval now rests only on hand-written assertions in its own tests.
  - The guard was widened for 20-16 to 20-18 and then not kept up. Every new module is a silent exemption.
- **Suggested fix:** add `'src/features/risks/post-release'` to `guardedDirectories`, and add `src/components/csrm/usage-panel.tsx` and `src/components/csrm/suggestion-field.tsx` to `guardedFiles`. Run the guard and move any unapproved string to `awaitingThePilot`, not into the code silently.
- **Confidence:** high.

### WC-06 [info] Used in ships wholly as a client module for one `router.refresh()`

- **Where:** `apps/csrm/src/components/csrm/usage-panel.tsx:1`, `:123-133`.
- **What is wrong:**
  - The module is `'use client'` only because `UsageError` calls `useRouter().refresh()`.
  - As a result, the whole panel ships as client JS on the admin detail route: the link rows, `RiskRatingBadge`, the rating and status tables, the skeleton and four lucide icons. The panel renders static, server-counted figures.
- **Impact:** the import is confined to `admin/[collection]/[documentId]/page.tsx`, so no shared first-load chunk grows (P20-E5's triage agrees). The cost is local, and the pattern goes against "Prefer Server Components".
- **Suggested fix:** make the panel a server module, and keep a tiny `'use client'` retry button (or reuse `RetryableErrorState`).
- **Confidence:** high.

### WC-07 [info] Type assertions erase the kind-to-shape pairing at two Phase 20 boundaries

- **Where:**
  - `apps/csrm/app/(app)/app/admin/[collection]/[documentId]/page.tsx:26`: `{ kind, recordId: documentId, usage: result.error ? null : result.data } as UsagePanelProps`.
  - `apps/csrm/app/(app)/app/risks/[documentId]/page.tsx:68`: `riskScale: (assessment?.riskScale ?? null) as ServedScale | null`.
- **What is wrong:**
  - `getReferenceUsage(kind, …)` is called with `kind: AdministrationKind`, so `K` is the whole union. The cast lets a controls shape pair with `kind: 'risk-types'` without a compile error. The pairing is correct today only because the service branches on the same `kind`.
  - The `ServedScale` cast hides any drift between the analyst assessment parser and the matrix picker's type.
- **Suggested fix:** narrow per branch (call `UsedIn` with a literal kind, or switch on `kind` and build each variant), and give `getAnalystAssessment`'s parsed `riskScale` the `ServedScale` type at the parser.
- **Confidence:** high.

### WC-08 [info] A suggestion request still fires after the field closes or blurs

- **Where:** `apps/csrm/src/components/csrm/suggestion-field.tsx:50-54`, `:65`, `:114`.
- **What is wrong:**
  - `close()` bumps `request.current` but does not clear `timer.current`.
  - Typing and then tabbing away within 150 ms still calls `suggest(...)`, a Server Action round trip to Strapi. Its answer is discarded.
  - The "debounced and last request wins" behaviour has no test. The first test asserts `toHaveBeenCalledWith`, not that `suggest` is called once.
- **Suggested fix:** clear the timer in `close()`. Add fake-timer tests for the debounce and for a stale answer that arrives after a newer one.
- **Confidence:** high.

### WC-09 [info] The owner page's id check and fallback title differ from the rest of the app

- **Where:** `apps/csrm/app/(app)/app/my-risks/[documentId]/page.tsx:21-24`, `:30`.
- **What is wrong:**
  - `riskIdOf` admits any 1 to 255 characters. Every other record route parses with `documentIdSchema` or `administrationDocumentIdSchema`.
  - The fallback title repeats the literal `'My risks and treatments'` rather than `pageHeadings.myRisks`.
  - Refusal parity holds (any unknown id is Strapi's 404 → `notFound()`), so this is consistency only.
- **Suggested fix:** use `documentIdSchema.safeParse` (an invalid id → `notFound()`, the same parity) and `routeTitle(pageHeadings.myRisks)`.
- **Confidence:** high.

### WC-10 [info] The My risks loading skeleton hard-codes the list's nine headers

- **Where:** `apps/csrm/app/(app)/app/my-risks/(list)/loading.tsx:11`.
- **What is wrong:** `COLUMNS` repeats `my-risks-list.tsx:110-120`'s headers by hand, because the client list cannot be imported into the server boundary (F-W16). A column change in the list leaves the skeleton stale with no test to catch it.
- **Suggested fix:** move the header list to the zod-free `my-risks-domain.ts`, and import it from both places.
- **Confidence:** high.

### WC-11 [info] The suggestion field is a textbox, not X-67's combobox (executor decision, pending)

- **Where:** `apps/csrm/src/components/csrm/suggestion-field.tsx:8-16`, `:105-116`; 20-20-SUMMARY decision 1.
- **What is wrong:**
  - X-67 says the field "is a combobox". The implementation is a textbox with `aria-autocomplete="list"`, `aria-controls` and `aria-activedescendant`, and no `aria-expanded`, kept so that the frozen e2e helpers' `textbox 'Division'` still match.
  - That is ARIA-valid. But assistive technologies announce neither that a list opened nor how many values it holds, and no live region compensates.
- **Suggested fix:** record the pilot's confirmation of the decision. If it is kept, add a polite status (`{n} values in use`) when the list opens.
- **Confidence:** medium.

## Checked and sound

- **Authorisation stays in Strapi.**
  - My risks (`(list)/page.tsx`) checks `my-risks:read` before any read and says this is presentation only. Strapi's 403 renders the same state.
  - The owner page maps Strapi's 404 → `notFound()` and its 403 → the permission state with Y1's `NOT_RISK_PERSON`. `generateMetadata` names the risk only on a successful read, so a refused id's title leaks nothing.
  - The admin page's Used in reads through `GET /v1/{kind}/{id}/usage` after the page's `administration:manage` check. The backend asserts `assertAdministrationScope`.
  - The released assessment's `Track this risk` links come from Strapi's scoped `my_risks?assessment=` read. A failed read returns no ids, and the read is bounded at 20 pages of 100 per show state.
  - Nothing branches on the auth mode. `my-risks:read` is anchored to both `GET /v1/my_risks` and `/summary`, and the tests prove that either one missing withholds it.
  - The development map gives it to every role through the Requestor birthright.
- **Navigation is not security.**
  - The new `myRisks` item and `myRisksNeedingYou` count only show what Strapi's summary returns. A failed read omits the count.
  - The collapsible-section exemption in `navigation.test.ts` is narrow and reasoned. It allows exactly `['myRequestsNeedingAction', 'myRisksNeedingYou']` for `own-requests`, both phrased "need your action", and keeps the ≤1 rule for every other section.
- **The guards were not weakened.**
  - `zod-client-boundary.test.ts` adds both my-risks routes to `routesWithoutClientValidation`, which is stricter.
  - `interface-copy-guard.test.ts` only adds files and directories, and admits `20-UI-SPEC.md` as approved copy. The checked-in copy equals the phase spec at `9075ee77`. Later edits to the phase record (P20-E6's dated note and the status line) change no UI string.
  - `action-body-limit.test.ts` moves `/app/risks/abc` from the outside list into the attachment pages, matching the new `ATTACHMENT_ACTION_PATHS` entry. Its 413 integration cases move to `/app/review/questionnaires/abc` and still prove refusal. Text-action posts over 6 MB on `/app/risks/abc` are still refused. The two new patterns match only the owner and analyst risk pages, which do upload evidence (`EvidenceSection` in the owner view and in `post-release-panel.tsx`), not `/app/risks` or `/app/my-risks/{id}/history`.
- **Loading and error boundaries.**
  - The `(list)` and `[documentId]` route groups give each my-risks route its own `loading.tsx` (server modules only: `DataTableSkeleton`, `Skeleton` and `OwnerRiskSkeleton`, no `PageHeader`) and `error.tsx` (`'use client'`, shared `ErrorState` with `reset`).
  - Used in streams under `Suspense` with `UsagePanelSkeleton` (heading and four rows, §11.1), and a failed usage read shows the panel's error with `Try again` rather than failing the page.
  - The risk detail's `readPostRelease` settles each read to `null`, so a failed notes, evidence, own-read or scale read drops its section only.
- **Route budgets' shared modules.**
  - The shared shell and list modules changed only in data: `navigation.ts` reuses `ClipboardCheckIcon`, `data-table.tsx` adds an optional `countLabel`, `status-badge.tsx` changes labels only, `column-choice-storage.ts` adds a plain object literal, and `capability-adapter.ts` adds one string.
  - `conflict-reasons.ts` is imported only as a type by client-reachable modules. `treatment-refusal-copy.ts` is plain and zod-free, and imports only a type, as its header says.
  - `usage-panel.tsx` and `suggestion-field.tsx` load only on their routes.
- **The report table's print rule (`6b935ddc`).**
  - The cards gain `print:hidden`, and the table wrapper `max-md:hidden print:block`.
  - In the built CSS, `print\:block` (line 4925) is emitted after `max-md\:hidden` (line 3981), with the same specificity, so a narrow print shows the table and drops the cards.
  - `report-table.test.tsx:95-99` pins both classes.
- **Used in figures equal their lists (X-10).**
  - The panel's hrefs (`state=open&stage=released&{system|asset|riskType}={id}&residualRating={Rating|none}`, `stage=under-assessment`, `control={id}&mitigationStatus={Status}&state=open`, `queue=all&informationSystem|informationAsset={id}`) match the backend's counters in `reference-usage.ts`, which call the register and queue repositories with the same filters.
  - All parameter values are in the web's closed schemas: `riskRegisterRatingFilterValues` includes `none`, `riskRegisterStages`, `riskRegisterMitigationStatuses`, and `requestReviewQuerySchema`'s `queue: 'all'` and `inventoryIdSchema`.
  - The spec text's `impactedSystem={id}` is correctly `system={id}`, since `impactedSystem` is the yes/no enum.
  - Zero figures are plain, and control status headers link (11 §8.1 rules 3 and 5).
- **Refusal copy (family Y).**
  - `treatmentRefusal` orders 5xx and no status → retryable, then 404 → not-available, then reason rows. A row missing its context fact falls back to the approved current-state sentence rather than a sentence with a gap.
  - The sentences use the typographic apostrophe and match §15's table.
  - `TREATMENT_REASON_TOO_LONG_FIELD`'s 500 equals `TREATMENT_REASON_MAX_LENGTH`.
  - The 17 new `CONFLICT_REASONS` are the backend's Phase 20 csrm codes. `BODY_INVALID` and `RISK_HISTORY_PAGE_INVALID` stay unrecognised by design and fall back.
- **Requestor isolation.** No page in this lane filters records by person on the client. The `my_risks` list, summary and owner reads, and the usage reads, carry Strapi's scope as served.
- **Copy and tokens.** The new copy in the lane's files uses `’`. Classes use semantic tokens only (`text-foreground-secondary`, `bg-surface`, `shadow-overlay`, `text-destructive`). Phone sizing is present: `max-md:min-h-11` options, `min-h-11` usage rows, and cards below 768px in `(list)/loading.tsx`.

---

# Lane E2E

# Phase 20 code review: lane E2E

- **Lane:** E2E (deep, read-only)
- **Files reviewed (csrm's own Phase 20 changes, `482463e9..HEAD`; lms commit `d53602b7` excluded, so `request-attachments.spec.ts` is out of scope):**
  - apps/csrm/e2e/accessibility.spec.ts
  - apps/csrm/e2e/administration-workflow.spec.ts
  - apps/csrm/e2e/analyst-insights.spec.ts
  - apps/csrm/e2e/design-contract.spec.ts
  - apps/csrm/e2e/exports-and-imports.spec.ts
  - apps/csrm/e2e/helpers/journey-guards.ts
  - apps/csrm/e2e/helpers/mail-capture.ts
  - apps/csrm/e2e/navigation-and-home.spec.ts
  - apps/csrm/e2e/performance.spec.ts
  - apps/csrm/e2e/post-release-tracking.spec.ts
  - apps/csrm/e2e/review-lists.spec.ts
  - apps/csrm/e2e/risk-owner-journey.spec.ts
  - apps/csrm/e2e/risk-register-workflow.spec.ts
- **Context read:** playwright.config.ts (projects, `workers: 1`, `fullyParallel: false`, `retries: CI ? 2 : 0`, a fresh SQLite file per run, Strapi env), helpers/strapi-api.ts, helpers/response-journey.ts `isoDateFromToday`, backend `seed-treatment-reminders.ts`, `csrm/email/capture-transport.ts`, `csrm/email/email-config.ts`, `platform/mailer/config.ts`, `policies/csrm-authorization.ts` (route grants), `csrm/exports/export-views.ts` and `export-vocabulary.json` (my-risks export columns).
- **Counts:** critical 0 · warning 7 · info 9

---

## Findings

### E2E-01 [warning] The tracking-stage parity probe accepts a 403 on both sides, so it never proves the 404 rule for the acts that should be 404
- `apps/csrm/e2e/helpers/journey-guards.ts:397-414` (expectReadsAsFabricated), used at `:446-466` (Maya's 13 acts), `:477-486` (usage) and `:545-546` (the R11 saved-view PATCH and DELETE).
- **What is wrong:** the helper passes whenever the real call and the fabricated call return the same status, and that status may be either 403 or 404:
  ```ts
  expect([403, 404], `${message}: the fabricated id is refused`).toContain(missing.status);
  expect(refused.status, `${message} is refused as a fabricated id is`).toBe(missing.status);
  ```
  It never pins which status each act should return.
  - The cross-cutting rule says an unrelated Requestor reads the tracked risk, its evidence, history and usage exactly as a fabricated id, with a **404** status and body, and that refusals come in the order 404, 403, 400, 409.
  - Maya holds the grants for the treatment, evidence and decision-review routes. `policies/csrm-authorization.ts:400-414` lists them as "every person's with a part". So for her, those acts should be the 404 of record scope.
  - Suppose a regression refused an unknown record and an unrelated real record with the same record-independent 403 (for example a generic NOT_A_PARTICIPANT returned before lookup). Every one of those probes would still pass, because 403 equals 403.
- **Evidence that it is weaker than before:** the earlier phases' probes in the same file pin the status for each act:
  - `expectMissingRecord` always expects 404 (`:198-209`);
  - the contest posts expect 404 (`:322-325`);
  - the contest answer expects 403 "by the grant" (`:335-336`).
  This is the first probe in the file that accepts either status.
- **Note:** for Maya, the analyst acts (close, reopen, residual review, delivery, `GET /risks/{id}/history`) and the usage reads are refused at the grant. They are in the analyst-only lists at `:282-291`, and the usage routes take the administration scope, per `routes/reference-usage.ts:10`. Their parity therefore only proves that the grant is checked before the lookup. That is fine as long as the probe says so per act.
- **Why it matters:** cross-cutting checks 2 and 10 (refusal parity and its order; tests that would fail without the behaviour).
- **Suggested fix:** give each act an expected status and assert it on both calls:
  - `404` for the evidence removal, the six treatment acts, the evidence upload and `decision_reviews`;
  - `403` for close, reopen, residual reviews, delivery, risk history and the three usage reads.

  For example, add `expected: 403 | 404` to each `acts` entry and use `expect(missing.status).toBe(expected)`.
- **Confidence:** medium-high.

### E2E-02 [warning] SC6's "Riley reads the fixture risk as missing by every route" checks only the status, with no fabricated-id comparison and no body parity
- `apps/csrm/e2e/post-release-tracking.spec.ts:358-370`
- **What is wrong:** each of Riley's seven calls only asserts `refused.status === 404`:
  ```ts
  expect(refused.status, `SC6: Riley ${call.method} ... is the missing record’s 404`).toBe(404);
  ```
  - Nothing compares the call with the same call on a fabricated id, and nothing compares the JSON body.
  - So a 404 that names a different reason for a real but hidden risk (for example `RISK_NOT_VISIBLE` against `NOT_FOUND`), or that echoes the risk number, passes. That is exactly the existence oracle TE-11 forbids.
  - This is SC6's only probe of an open, tracked treatment that is Not Started or In Progress. The journey's parity probes run only after the risk is closed (see E2E-10).
- **Why it matters:** cross-cutting check 2 (an unrelated Requestor reads exactly as a fabricated id: status **and body**).
- **Suggested fix:** export `expectMissingRecord` or `expectReadsAsFabricated` from journey-guards (or move it to a shared helper) and call it with `ids = [dueId, evidenceId]` for each of Riley's calls, so the status and the body are compared with `/v1/risks/e2emissingrecord00000000/...`.
- **Confidence:** high.

### E2E-03 [warning] SC3's "Maya sees nothing of the journey" can never fail
- `apps/csrm/e2e/post-release-tracking.spec.ts:264` and `:271`
- **What is wrong:**
  ```ts
  await mayaPage.goto(`/app/my-risks?q=${encodeURIComponent('RSK-E2E-P20')}`);
  ...
  await expect(main(mayaPage), `SC3 at ${width}: Maya sees nothing of the journey`).not.toContainText('Payroll file signing');
  ```
  The check is vacuous for two separate reasons:
  1. **The search filters the journey out.** The list is filtered to `q=RSK-E2E-P20`, so a journey risk numbered `RSK-…` without that prefix cannot appear in it even if Maya held it.
  2. **The journey has not run yet.** `Payroll file signing ${suffix}` is created by `risk-owner-journey.spec.ts:1468`. With `workers: 1` and `fullyParallel: false` (playwright.config.ts), files run in alphabetical order, so `post-release-tracking.spec.ts` runs **before** `risk-owner-journey.spec.ts`. When SC3 runs, no journey record exists.
- **Why it matters:** D-21 and cross-cutting check 2. The assertion reads as a requestor-isolation proof but proves nothing. The real coverage is in PD20-07's API list and export checks (journey-guards `:489-494`).
- **Suggested fix:** delete the assertion, or move it into the journey after PD20-05: Maya's unfiltered `/app/my-risks` (open and closed) holds neither `ownerTreat.number` nor `ownerAccept.number`.
- **Confidence:** high.

### E2E-04 [warning] The D-06 "released record stays as released" comparison can pass vacuously, because the baseline accepts any non-5xx status
- `apps/csrm/e2e/risk-owner-journey.spec.ts:1273` and `:1408`
- **What is wrong:**
  ```ts
  for (const [read, answer] of Object.entries(before)) expect(answer.status, `PD20-01 ${read} answers`).toBeLessThan(500);
  ...
  expect(await releasedReads(ctx), 'PD20-06 the released reads are unchanged by tracking (D-06)').toEqual(before);
  ```
  - If Jane's or Riley's `GET {assessment}` or `GET {assessment}/risks` is a 403 or 404 both before and after (a scope regression, or a wrong path), the before and after bodies are identical error bodies and `toEqual` passes.
  - D-06 is then not tested at all.
- **Why it matters:** cross-cutting check 3 (D-06). This is the phase's only end-to-end proof that tracking does not rewrite the released assessment.
- **Suggested fix:** assert `toBe(200)` for every baseline read. Also assert that the `/risks` read contains `ownerTreat.id`, so the comparison covers the treated risk.
- **Confidence:** high.

### E2E-05 [warning] The owner's history check accepts any of four actors for every entry, so it does not prove "who"
- `apps/csrm/e2e/risk-owner-journey.spec.ts:1413-1421`
- **What is wrong:**
  ```ts
  await expect(entry, `PD20-06 “${label}” says who and when`).toContainText(/\d.* by (Jane Doe|Riley Chen|Security Analyst|CSRM)/);
  ```
  - Jane's acts ("Progress set to In progress", "Progress note added", "Evidence added", "Treatment marked complete") would pass if they were attributed to "Security Analyst" or "CSRM".
  - Bob's acts ("Residual review recorded", "Risk closed") would pass if they were attributed to "Jane Doe".
  - "Riley Chen" is in the alternatives although Riley performs none of the listed acts.
  - The "when" part is any digit.
- **Why it matters:** the slice's stated proof ("the owner's history lists every act with who and when"; 20-UI-SPEC §12's attribution, where an analyst is shown by their part and a person by name). A misattribution, including one that names the analyst to the owner, which is a §12 rule, would ship unnoticed.
- **Suggested fix:** give each label its expected actor and assert it exactly. For example:
  ```ts
  const acts = [
    ['Values at release recorded', 'CSRM'],
    ['Progress set to In progress', 'Jane Doe'],
    // ...
    ['Residual review recorded', 'Security Analyst'],
    ['Risk closed', 'Security Analyst'],
  ];
  ```
  Then match `new RegExp(`by ${who}\\b`)`, and match the date with the X-3 short-date pattern.
- **Confidence:** high.

### E2E-06 [warning] SC5 and SC6 change shared fixtures that are only reconciled at Strapi start, but the suite retries twice on CI
- **Where:**
  - `apps/csrm/e2e/post-release-tracking.spec.ts:461` and `:468` (SC5 moves the dates);
  - `:341-342` and `:356` (SC6 evidence);
  - `apps/csrm/playwright.config.ts:165` (`retries: process.env.CI ? 2 : 0`).
- **What is wrong (SC5):**
  - SC5 moves `RSK-E2E-P20-OVERDUE2-001` to today+20 and `RSK-E2E-P20-LATER30-001` to today+5.
  - The fixtures are reconciled only when Strapi starts (`seed-treatment-reminders.ts`, "reconciled at every start"), and a retry reuses the same Strapi.
  - If SC5 fails after line 461 (for example on the lead email's 15 s poll), the retry fails at line 434 ("the register reads Overdue"), because the risk is no longer overdue.
  - CI then reports the wrong cause, and a retry can never recover.
- **What is wrong (SC6):**
  - On a retry, Morgan's second upload is checked with `.first()`:
    ```ts
    await expect(evidence.getByRole('button', { name: 'vendor-security-pack.pdf', exact: true }).first(), 'SC6: Morgan’s evidence is added').toBeVisible();
    ```
  - The first attempt's file already satisfies that check, so a lost upload passes.
  - `data?.[0]?.id` then picks whichever file the server lists first.
- **Why it matters:** cross-cutting check 10 (tests that pass vacuously or fail for the wrong reason), and run-unique records and cleanup.
- **Suggested fix:**
  - Run this file with `test.describe.configure({ retries: 0 })`, or re-arrange SC5's preconditions through the API at the start of SC5: restore both dates as Maya with a reason, then assert the starting state.
  - In SC6, count the evidence rows before the upload and expect one more after it, or upload a file with a run-unique name.
- **Confidence:** medium.

### E2E-07 [warning] SC5's email-link check accepts a link to any risk, so it does not show the email opens the reminded risk
- `apps/csrm/e2e/post-release-tracking.spec.ts:415`
- **What is wrong:**
  ```ts
  expect(mail.text, 'SC5: the email carries the link').toMatch(/https?:\/\/\S+\/app\/my-risks\/\S+/);
  ```
  - Any `/app/my-risks/<anything>` passes, including another risk's id or the list.
  - The harness also leaves `CSRM_WEB_PUBLIC_ORIGIN` unset in the Strapi `webServer.env` (playwright.config.ts:245-283). The link is therefore built on `CSRM_DEVELOPMENT_WEB_ORIGIN = "http://localhost:3000"` (`email-config.ts:38`), not on the run's web origin, so nothing in the run could follow it.
- **Why it matters:** D-28 and SC5 ("its email holding the number and the link"). A link to the wrong record is an information-disclosure-adjacent defect, because the email names one risk and links another, and this check would not catch it.
- **Suggested fix:** resolve `dueId = await riskIdOf(request, 'Morgan', FIXTURE.due)` and assert `mail.text` contains `/app/my-risks/${dueId}`. Also set `CSRM_WEB_PUBLIC_ORIGIN: webOrigin` in the Strapi `webServer.env`, and assert the link starts with `process.env.CSRM_E2E_WEB_ORIGIN`.
- **Confidence:** medium.

### E2E-08 [info] SC1's View: BAU branch passes with zero rows and has no positive control
- `apps/csrm/e2e/post-release-tracking.spec.ts:181-185` and `:193-197`
- **What is wrong:**
  - When a view's total is 0, the loop only checks the empty state and continues.
  - Afterwards only Project is re-checked as non-empty. If the seed holds no BAU Risk in the register, "View: BAU holds only its type" is proved on an empty list.
  - The seed gives BAU to several requests (`seed-request-details.ts:62` and onwards). I could not prove that any of them reaches the register with a Risk.
- **Suggested fix:** assert `total > 0` for BAU too (seeding one released BAU Risk if needed), or say in the test that BAU may be empty and that SC1 then proves only Project.
- **Confidence:** low-medium.

### E2E-09 [info] SC5 computes the expected dates at test time, but the fixtures and their reminders are dated at Strapi start
- `apps/csrm/e2e/post-release-tracking.spec.ts:405` and `:413`; `helpers/response-journey.ts:492-494`; `seed-treatment-reminders.ts:69`
- **What is wrong:**
  - `dueOn = shortDate(isoDateFromToday(3))` is computed when SC5 runs.
  - The fixture's resolve date, and the email subject built from it (`CSRM: treatment due <date> - RSK-…`), were computed from `utcToday(now)` when Strapi started.
  - A full run takes many minutes. If UTC midnight (11:00 or 10:00 in Sydney) falls between Strapi start and SC5, the subject never matches and SC5 times out.
- **Suggested fix:** read the resolve date back from the API (`GET /v1/my_risks/{dueId}` as Morgan) and build the subject from that date, or derive it from the notification's sentence.
- **Confidence:** medium.

### E2E-10 [info] The journey's tracking-stage parity probes run only after the risk is closed
- `apps/csrm/e2e/risk-owner-journey.spec.ts:1426-1438` (PD20-07 runs after PD20-05's close at `:1394-1401`)
- **What is wrong:**
  - Every Maya probe of the treated Risk, including progress, notes, completion, reopening and evidence, hits a **closed** Risk.
  - Scope is checked before state (404 before 409), so parity should hold either way. But no probe exercises an unrelated Requestor against a Risk whose treatment is open and In Progress, which is the state where the treatment acts are live.
  - SC6 covers that state for Riley, but only by status (E2E-02).
- **Suggested fix:** run `expectTrackingRefusals` once more at the end of PD20-03 (tracked and Complete, not closed), or after PD20-02 (In Progress).
- **Confidence:** medium.

### E2E-11 [info] SC6's evidence upload is the first action after navigation, so it is not hydration-safe
- `apps/csrm/e2e/post-release-tracking.spec.ts:333-342`
- **What is wrong:**
  - `openOwnerPage` waits only for the server-rendered h1. The next checks (`radio` visible, `toHaveCount(0)` on the three buttons) are also satisfied by server-rendered markup.
  - `setInputFiles` then fires `change` on the file input, possibly before React has attached its handler.
  - Unlike PD20-02, where the progress press already proved hydration, nothing here does.
  - Together with `.first()` (E2E-06), a retry hides a lost upload. On a first attempt the result is a flaky failure rather than a false pass.
- **Also:** the `toHaveCount(0)` absence checks at `:336-338` pass immediately. If those buttons were added on the client after hydration, the test would not see them.
- **Suggested fix:** first do something that proves hydration (for example set and reset a progress radio, or wait for a client-only marker). Then upload, and check the evidence count as in E2E-06.
- **Confidence:** low-medium.

### E2E-12 [info] Morgan's risk-field update asserts only a bare 403
- `apps/csrm/e2e/post-release-tracking.spec.ts:350-351`
- **What is wrong:** `PATCH /v1/risks/{id}` is an analyst-only grant, so any Requestor gets a 403 before the record is read.
  ```ts
  expect(field.status, 'SC6: Morgan’s risk-field update is 403').toBe(403);
  ```
  This proves the grant, not anything specific to the treatment owner. It cannot fail on a treatment-owner bypass that keeps the grant check.
- **Suggested fix:** also assert the reason, and compare the body with the same PATCH on a fabricated id, as journey-guards does for grant-level refusals. Or relabel the assertion as a grant check.
- **Confidence:** medium.

### E2E-13 [info] The capture mailbox's harness wiring is implicit, and SC5 never checks the capture identity
- `apps/csrm/e2e/helpers/mail-capture.ts:36`; `apps/csrm/playwright.config.ts:245-283`; `post-release-tracking.spec.ts:413-420`
- **What is wrong:**
  - **The provider is not pinned.** The Strapi `webServer.env` pins Keycloak, storage and the scanner "so no local setting reaches" the run, but it pins neither `IDAMBOX_MAIL_PROVIDER` nor `CSRM_WEB_PUBLIC_ORIGIN`. Capture mode relies on `readMailConfig` defaulting to `stub` under `NODE_ENV=development` (`platform/mailer/config.ts:10-11`). A developer `.env` with `IDAMBOX_MAIL_PROVIDER=resend` silently turns SC5 into a timeout. That is safe, but the cause is opaque. A malformed local `IDAMBOX_MAIL_FROM` fails boot.
  - **The mailbox is shared.** `apps/backend/.tmp/mail` is not per run. Unlike the database and the attachments directory, it has no keep-or-remove disposition and grows without bound. The `since` filter makes this correct, not hygienic.
  - **The capture identity is never checked.** SC5 never asserts `mail.application` or `mail.from`. D-28's "the capture mailbox only under the development identity" is not observed.
- **Suggested fix:** pin `IDAMBOX_MAIL_PROVIDER: 'stub'` and `CSRM_WEB_PUBLIC_ORIGIN: webOrigin` in the Strapi env, and assert `mail.application === 'csrm'` and the expected `from`. Optionally, point the capture directory at a per-run path under the run's artifact disposition.
- **Confidence:** high (the wiring); low (the impact).

### E2E-14 [info] The Maya not-found guards for the tracked risk look for the assessment's facts, not the risk's
- `apps/csrm/e2e/helpers/journey-guards.ts:131-137`, together with `:63-71` (expectInShellNotFound) and `:87-93` (expectPageAsFabricated)
- **What is wrong:**
  - On the owner page and the register detail of the tracked risk, "nothing of the record shows" checks only `records.assessmentNumber` and `records.requestTitle`. It does not check the risk's number or statement.
  - Maya's Home, notification panel and quick find (`:139-171`) are searched only for the assessment number, never for `ownerTreat.number`.
  - The register detail is covered by full-text parity, and the owner page must render the generic not-found page, so the risk of a leak there is low.
- **Suggested fix:** add the tracked risk's number to `GuardedRecords`, include it in the `not.toContainText` facts, and run one quick-find search for it.
- **Confidence:** medium.

### E2E-15 [info] Presses in the new code that are not hydration-safe
- **Where:**
  - `apps/csrm/e2e/risk-owner-journey.spec.ts:1387-1389`;
  - `apps/csrm/e2e/navigation-and-home.spec.ts:734-737`.
- **The residual review sheet:** `if (!(await rare.isVisible())) await sheet.getByRole('button', { name: /^Residual rating for …:/ }).click(ACT);` is a one-shot, non-waiting read. If the matrix has not painted yet, the test presses the toggle. Per 0b14cdbe the matrix opens by default, so that press closes it, and `rare.click` then times out.
- **P20_MY_RISKS_NAVIGATION:** the test presses the analyst's `My own work` toggle with a plain `toggle.click()` straight after sign-in. A press lost before hydration leaves the group closed, and the link click times out.
- **Suggested fix:**
  - For the residual review sheet, `await expect(rare.or(ratingButton)).toBeVisible()` before deciding.
  - For P20_MY_RISKS_NAVIGATION, use the file's own TE-04 press-until (aria-expanded) pattern.
- **Confidence:** low-medium.

### E2E-16 [info] `expectApiRefusals(..., 'tracking')` silently skips every Phase 20 probe when `options.tracking` is omitted
- `apps/csrm/e2e/helpers/journey-guards.ts:592-595`
- **What is wrong:** with `if (stage === 'tracking' && options.tracking) { … }`, a caller that passes the `tracking` stage but forgets the probe runs only the earlier phases' probes, and nothing fails.
- **Suggested fix:** throw when the stage is `'tracking'` and `options.tracking` is missing, or make the parameter required through an overload.
- **Confidence:** high (that the gap exists); low (that it matters today, since the single caller passes the probe).

---

## Checked and sound
- **Run-unique records.**
  - Each Playwright invocation gets its own SQLite file and attachments directory (playwright.config.ts `runArtifactNames`), so records do not build up across runs. That removes the concern about `pageSize=100` truncation in `myRisks` and in the guard's list checks, and about evidence `.first()` across runs (only within-run retries matter; see E2E-06).
  - SC6's division is run-unique (`PD20 Division ${Date.now().toString(36)}`), with a positive control: Jane is offered it before the test checks that Maya is not.
  - Bob's R11 probe view has a run-unique name and is deleted in `finally`.
- **No fixture collisions between files.**
  - SC5's overdue and later fixtures (`RSK-E2E-P20-*`) differ from the Phase 7 tracked pair (`RSK-E2E-P7-TRACKED-*`) that analyst-insights, accessibility and risk-register-workflow read.
  - `performance.spec.ts` reads `RSK-E2E-P20-LATER30-001` before SC5 moves it (alphabetical order, single worker).
  - No other spec reads the `E2E-P20` fixtures after `post-release-tracking.spec.ts`.
- **Unread-count independence.**
  - SC5 finds reminders by `kind`, `recordNumber` and `sentence` through `/v1/notifications?view=all`, paged up to 500 items, never through an unread figure.
  - `notificationControl` accepts any count (`/^Notifications(, [1-9]\d* unread)?$/`).
  - UX07_REQUESTOR_NO_ANALYST_COUNTS reads Maya's count through `shownCount`. That helper waits for `data-nav-count-state="ready"` before reading, so `mayaBefore` is a settled value and the equality after Jane's draft is meaningful.
- **Widths.**
  - SC3 really runs at 1440 and at 375. Both pages are resized and then navigated, and `myRiskRow` switches between the table and the card list on `page.viewportSize()`.
  - The journey slice runs once per viewport (`for (const viewport of [1440, 375])`), with `onPhone(ctx)` choosing the card list and the address-based Project view below 768px.
  - `post-release-tracking.spec.ts` is correctly absent from the mobile project's `testMatch`. Its `@journey` tag is unused, which does no harm.
  - USED_IN and VIEW_PROJECT pin 1440 and are untagged, so they run in the desktop project only.
- **Hydration-safe presses.**
  - `pressUntilVisible` presses only while the target is hidden, and never presses again once it shows.
  - PD20-02's progress radio is pressed until `aria-checked`, and is followed by a "no error toast" check that would catch a doubled mutation.
  - `changeResolveDate`, the export dialog, the views menu, the history dialog, the residual review sheet and the close alert dialog all open through `pressUntilVisible`.
- **Fabricated-id parity where it is strict.**
  - The owner reads (`my_risks/{id}`, its history, the evidence list and file content) use `expectMissingRecord`: 404 on both sides, the body parsed first (TE-09), then compared.
  - The register detail compares the whole `main` text with a fabricated id's page, and the shell is kept.
  - The R11 Phase 18 probes, run as Maya and as Riley, use parity, and the saved-view PATCH and DELETE are compared with a fabricated view id. A wrongful 204 would fail, because the fabricated side must be 403 or 404.
- **Maya's own list and export.** These checks hold the assessment number, and the my-risks CSV includes the visible `assessment` column (`export-vocabulary.json:162`), so a leaked journey risk would show there. The summary check is trivially true (counts only), which does no harm.
- **Separation of duties.**
  - Bob's decision review returns `[403, 'DECISION_NOT_PERMITTED']` (exact).
  - Bob's register detail draws "Decision review" but no "Review acceptance".
  - Jane, the treatment owner, has no date control, and her date change returns `[403, 'TREATMENT_FIELD_NOT_PERMITTED']`. The same holds for Morgan's date and plan changes.
  - A blank completion returns `[400, 'TREATMENT_EVIDENCE_REQUIRED']` in both places.
- **SC5 email content.**
  - The email body and subject are checked to hold none of: the request title, the risk statement ("Phase 20 reminder fixture"), the plan, the rating ("High", the fixture's actual residual rating), and the two names.
  - `html === ''` holds.
  - The `since` windows (notifiedAt − 60 s, or the test's start) exclude other runs' files.
  - `capture-transport.ts` writes the same schema that `isCapturedMail` checks.
- **Overdue in every place.** The Overdue checks on the register row and the export line cannot pass on the fixture's own text. The number is upper-case (`OVERDUE2`) and `toContain` is case-sensitive, and the statement does not hold "Overdue".
- **SC1 and SC4 figure equality.** Each figure is followed by a click, and the register's authoritative `output` total is compared with the figure. `figureOf` rejects a zero or a non-number.
- **Smaller specs.**
  - analyst-insights, review-lists and risk-register-workflow follow P20-E2 and D-04 consistently. The unreleased mutable Risk now asserts no Overdue, and the counts move to the tracked pair.
  - design-contract's `settledRecordLinkStyle` re-resolves until it reads a connected node. That is a sound de-flake, not a weakening.
  - exports-and-imports moves from 4 tables to 5, in line with the new by-type section.
  - performance gives the new routes the default budget. The one override (`/app/review/assessments/{documentId}/risks`, 460,000) has its rationale: 1.5 × 300,175 rounded up, per P20-E5.
- **Minor tidy-up (not counted):** `risk-register-workflow.spec.ts:39` `phase7DueSoonRiskNumber` is now unused, and the comment at `:37` ("both open and in treatment") is out of date after D-04. In journey-guards, `controlImplementations` in the treated Risk's inline type (`:473`) is declared but never read.
