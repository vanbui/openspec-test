# Phase 17: the pilot's rulings during execution

The plan-check rulings (decisions 1 to 21) are in `17-PLAN-CHECK.md`, "The pilot's rulings (2026-11-06)". This file records the pilot's rulings on the executor and worker decisions raised while the plans ran.

## Batch A: 17-01 to 17-06 (2026-11-06)

Evidence: the worker's batch return, with every plan's commits, verifies and suites. The Strapi suite went from 3,677 to 3,747 passed, with 0 failed and 36 skipped throughout. The Playwright runs the plans name were green, with 0 flaky.

- **17-01.** G-6 approved after one revision round:
  - `e4cd09bb` added the demo workstream to both records' Affected Workstreams, demo's rendered realm to position (10), and the showcase note;
  - the nine approval lines are in `8a055920`;
  - the 13 executor decisions and D-01's `draft` attribute are confirmed (recorded in `17-01-SUMMARY.md`).
- **17-02.**
  - **Confirmed:** the Payroll Manager persona's labels (`Continue as Payroll Manager`, the role-switcher option and the banner label) are development-only fixture labels the plan fixes, not new product copy.
  - **Checked by the pilot:** the Keycloak-path change is exactly ruling 2's exception. It adds Riley's one fixture entry, changes the comment to "Jane, Bob and Riley for CSRM", and adds one realm user (+17 −0). Decision 18's edit to `lms-domain-development-people.integration.test.ts` is its one line, from 7 to 8.
- **17-03.** Executor decisions 1 to 6 are confirmed. `participationFactsFrom` takes the caller's released rule, so Phase 19's rule is written once, and `mayRespondOn` also requires `mayReadNow`.
- **17-04.** Executor decisions 1 to 10 are confirmed.
  - The logged refusal reason `TERM_MISSING` extends the participant-read record's list (`TERM_TOO_SHORT`, `TERM_TOO_LONG`, `UNKNOWN_PARAMETER`). It is a log-line value, not a published contract or content type, so it needs no new G-6 approval. The phase's close-out records it in the record's "The People Search" section as a dated note.
  - The service-layer parsers keep their 1-character minimum, behind Server Action schemas that need 2 and a server that enforces 2. This is accepted.
- **17-05.** Executor decisions 1 to 7 are confirmed.
  - The two new API messages, `CSRM owner is not an eligible person.` and `CSRM risk owner cannot be the assigned Security Analyst of the request.`, are developer-facing. The web maps their reasons to 17-UI-SPEC copy and never displays them.
  - Decision 14's iam edit is +20 −1 inside its one test. Decision 15's lms counts went from 114 to 115 and from 132 to 133. `served-operations.json` gained one row. All three are carried to the operator.
- **17-06.** Executor decisions 1 to 4 are confirmed, including the developer-facing message `CSRM shared request must keep an assigned analyst.`.
- **Generated Strapi types (worker decision 2).** Confirmed: never staged. The resume prompt's git rules forbid staging `apps/backend/types/generated/*.d.ts`, and the suites pass without the new types. A boot's regeneration is restored, as in 19.1-02. The committed types lag the schema until the operator chooses to regenerate them, and the pilot reports this.
- **Open UX gap, to fix in the post-execution pass unless an earlier plan touches the same code.** The assignment view (`allowedAssignmentActions`) and the queue (`pickUpState`) still offer:
  - assignment actions to a named risk owner;
  - "unassign" once the assessment is shared.

  The server now refuses both (17-06). Under G-4 the interface must not offer an action that will be refused. The fix is test-first, in the web's derivation of those actions, from the same facts the server checks.

## Batch B: 17-07 to 17-12 (2026-11-07)

Evidence: the worker's batch return. Strapi went from 3,747 to 3,836 passed, with 0 failed and 36 skipped throughout. The web suites and the named Playwright runs were green, with 0 flaky. Route bytes were measured after 17-08, 17-09, 17-10 and 17-12.

- **Executor decisions.** All of them are confirmed: 17-07 1 to 10, 17-08 1 to 11, 17-09 1 to 10, 17-10 1 to 10, 17-11 1 to 10, and 17-12's as its SUMMARY lists them. The new API messages are developer-facing, under 17-05's ruling.
- **Worker decisions 1, 2, 4 and 5 are confirmed.**
  - The assignment-offer gap stays for the post-execution pass.
  - The verify scripts may carry their root-anchor `cd` line.
  - The extra route-bytes runs are confirmed.
  - 17-10's `REQ08` fix is test-only: the pointer was parked over a preload-on-hover button.
- **The lms-frozen conformance spec (ruling 3c), checked by the pilot.** It changes exactly the two UI-D14 assertions, four diff lines. Its new SHA-256 is `b38ae9dff0af12b3bb3c5a3e2466c891150d42d117881f8c9d6dd1dca654fcf5`, carried to the operator for an lms exception. No other lms-fixed input changed.
- **Assessment-level AI values (17-07 decision 6, worker decision 3).** First-line people must never see unconfirmed AI output (decision 5's spirit; INT-06). Before a round opens, 17-09's readiness row `Review of AI proposals` already blocks release for response while any AI value awaits review. The post-execution pass must prove that no AI path can leave an assessment-level field in the `proposed` state after the gate. Covered paths:
  - the Phase 12 draft;
  - Phase 16's targeted re-runs;
  - 17-14's residual reassessment;
  - any other entry in `AI_RUN_OPERATIONS`.

  If any path can leave that state, the participant projection masks every such field until an analyst confirms it, as D-26 does for Risks, test-first. The mask must not withhold confirmed values.
- **Route budget.** `/app/requests/{documentId}` is at 293,021 of 295,000 bytes, with 17-15 to 17-18 still to build web surfaces. Batch C applies 17-08's reserve first, in 17-15, as a measured deviation: name the five stage icons in `status-badge.tsx` (IN-506's pattern), so routes that never render a stage stop carrying them. The before and after bytes go in the SUMMARY. The budget rule is unchanged: stop before a breach.
- **Contract text for the post-execution pass:**
  - the `status` parameter text on both My operations (17-08 decision 5);
  - the `ASSESSMENT_NOT_MUTABLE` reason on the AI proposals read while a round is open (17-09's finding). Either document it, or have the read not refuse, whichever the code shows is right.
- **For the operator.** lms's count pins since the base are settings 114 → 119 and served 132 → 139 (decision 15). `served-operations.json` gained six rows in this batch (decision 13).

## Batch C: 17-13 to 17-19 (2026-11-07)

- **17-16's checkpoint: the contract gap.** Option (a) was approved: the residual rationale's optional `citedControls`. The executor wrote the execution amendment (`69398cbc`). The pilot approved it under G-6 (`8aba5978`) after checking four things:
  - it realises D-49 and success criterion 4;
  - every entry is resolved by the server from the run's own short keys, never taken from the provider's text;
  - the stored envelope stays backward compatible;
  - the digests, the 129 count, the grants and the inventory are unchanged.

  The same amendment corrects the record's prose on 17-13's decision body: `reason` sits on the decision.
- **17-16's copy.** `Text discarded.` / `Text restored.` is approved. It covers typed text in the add form and in the reject row, parallel to Phase 13's toasts.
- **Confirmed:**
  - 17-15's derived sentences, `This assessment can no longer be changed, so this change can’t be made.` and `This person can’t be named here. Choose someone else.`;
  - 17-15's route reserve: `/app/requests/{documentId}` went from 293,028 to 292,447 bytes;
  - the executor decisions of 17-13 to 17-16 listed in the batch return.
- **17-19's gate attempts, and the stop rule.**
  - Run 1 failed on a stale export-pipeline fixture: the product view already had its `stage` extractors (`export-views.ts:177`). Fixed in `3ce77a2f`.
  - Run 2 failed on 10 journeys. Most still expected the surfaces from before 17-17 and 17-18, which those plans had changed under the approved UI-SPEC with only targeted Playwright runs; one was a hover-preload race. Fixed in `140762d6`, `679441a9`, `9182f1de` and `d4737ef9`.
  - Run 3 failed on one test race: two stacked `rejected.` toasts matched the strict locator.

  The pilot ruled that the stop rule ("the same gate fails after three genuine fix attempts") is for one failure that persists through three genuine fixes. These were different failures, each diagnosed and fixed, with the count falling from 10 to 1. So the worker fixes the toast race test-only and runs the gate a fourth time. A failure that persists after its own fix stops the phase for the pilot.
- **Batch C's end (2026-11-07).** 17-13 to 17-19 are complete. 17-19's phase gate exited 0 on its fourth run, at `508d2bfb`:
  - web 7,208;
  - Strapi 3,874 passed, 0 failed, 36 skipped;
  - Playwright 297 passed, 0 failed, 0 flaky, 40 skipped (33.1 min);
  - routes within budget: `/app/requests/{documentId}` 291,650, `/app/risks/{documentId}` 265,566, `/app` 232,561, the editor 431,506.
- **Derived copy, approved:**
  - from 17-17: `Give a reason for proposing a different risk owner.`, `You can’t change it in this round once it’s submitted. The Security Analyst will see it.`, `We couldn’t save your response. Your changes are kept here.`, `Message to participants` and `Refresh page`;
  - from 17-18: `Loading risk assessments`, `You don’t have access to risk assessments`, `Filter by part`, `Filter by stage`, `Filter by response`, and the chip `Response: Awaiting your response`.

  Each follows an approved pattern of the earlier UI-SPECs.
- **17-18's decision 1, accepted.** The "My risk assessments" link stays `/app/assessments`.
  - The sidebar link is navigation, under UX07's label-equals-heading rule.
  - A filtered `href` would add shell client code to every key route.
  - The count's meaning is in the link's accessible name.
  - The equal list stays one step away: Home's awaited-responses figure opens `?awaiting=me`.
- **The toast fix, accepted.** The spec now names each `rejected.` toast from its own button (`508d2bfb`), and the `expectDecisionRecorded` helper is unchanged. The spec passed three times in a row afterwards.
- **Executor decisions confirmed:** 17-16 9 to 14, 17-17, 17-18 and 17-19, as their SUMMARYs list them.
- **Added to the post-execution pass:**
  - `MyResponse` names a draft's people by `documentId` only, so a person chosen in another session reads `Name not available`. The fix is an additive display-name field, which needs a G-6 execution amendment and the pilot's approval.
  - The My export writes the overall rating before release, while the list shows `Not released`. Make the two agree under the participant read.
  - The residual-run descriptions of `AiProposalRunDecision` and `AiRunContextRiskProposals`, and 17-14 decision 1's record prose.
  - The SUMMARY nits batch C listed.

## The post-execution pass and the verification (2026-11-08)

Evidence: the worker's return; `17-REVIEW.md`, `17-REVIEW-DISPOSITION.md`, `17-SECURITY.md`, `17-VALIDATION.md`, `17-UI-REVIEW.md`, `17-VERIFICATION.md` and `17-UAT.md`; and the final gate log, read by the pilot. The gate ran 17-19 Task 3's wrapper at `5ed9f915` and exited 0:
- static checks, `api:check`, typecheck and lint clean;
- web 7,310 passed;
- Strapi 3,903 passed, 0 failed, 36 skipped;
- Playwright 297 passed, 0 failed, 0 flaky, 40 skipped (33.5 min);
- routes 265,668 / 291,805 / 232,651 / 430,791, all within budget;
- a clean tree.

- **The code review.** 94 findings: 0 critical, 41 warnings, 53 info. All are dispositioned:
  - 58 fixed in code, each RED then GREEN;
  - 27 fixed test-only, each proven with an uncommitted break;
  - 4 documented, 2 left and 3 deferred.

  The pilot confirms the dispositions:
  - left: BR-06 by design, UR-22 (the native select) and BR-04's Planned-without-due-date part;
  - deferred to Phase 17.1 or the next e2e maintenance: BR-10, WD-11 and TE-08.

  The two process slips the disposition records are accepted as recorded, with no history rewritten: a GREEN committed with one failing test, then fixed, and a fix that landed before its test.
- **The second execution amendment.** It covers `MyResponse.people`, `MyResponse.assignedAnalystId`, `ResponseItemDecisionView.previousOwner` and the optional `roundNumber`, approved by the pilot under G-6 in `b947e3ee`. The worker's early stop for it, before the fix groups, is confirmed.
- **Copy (17-UI-SPEC review amendment R1, items 1 to 6), approved by the pilot:**
  - `Your response is too long to save. Shorten some text or remove a control. Your changes are kept here.`;
  - the singular `{e} risk`;
  - `No risks are available.`;
  - `Loading risk assessment`;
  - `We couldn’t load your response` · `Try again`;
  - `The AI is reassessing residual risk`, used when the count is unknown.

  The reuses for UR-07, WD-09 and BA-01 are confirmed.
- **UL-01's revised fix (the pilot's ruling).** The rating chips keep `?overallRating=`, as lms's frozen conformance spec pins them, and the My list's rating filter matches released assessments only. Each chip's list total therefore equals its count, and no frozen input changed beyond ruling 3c.
- **The pilot's open items:**
  - **Item 2 (assessment-level AI values)** found a real path: undoing a decision on the assessment draft could put a confirmed value back to `proposed` between rounds. Participants now read no unconfirmed assessment-level AI value before release (`f479e99d`).
  - Every other item is closed as the disposition records it.
- **The 16 behaviour-setting decisions in the disposition are confirmed**, among them:
  - item 2's mask applies before release only;
  - BA-04's `NOT_ASSIGNED_ANALYST`;
  - UL-01's rating with an unreleased stage returns nothing;
  - UR-17's 44px picker everywhere;
  - F1 fixed at the web's read.
- **`verify:post`.**
  - Security: SECURED, 56 of 56 threats closed.
  - Validation: Nyquist-compliant, 89 of 89 automated rows covered, with one partial filled (T-17-35) and 3 manual-only.
  - UI review: 19/24 with no blocker. F1, F2, F4, F5 and F6 are fixed.
  - **F3 is carried to Phase 17.1.** While a round is open, the participant page shows the lifecycle stepper (`In review`) beside the `Released for response` badge. Phase 17.1 adds the acceptance stages to the same page, so its fresh plan check must make the participant page's stepper stage-aware, or follow §6.1's frame. It is also listed in `17-UAT.md`.
- **The verification: passed, on the pilot's status ruling.** The verifier wrote `human_needed`:
  - 6 of 6 success criteria, with 0 gaps;
  - 127 of 130 plan truths, the 3 backstops routed to human checks.

  The eleven checks that need a person, a device, a screen reader, a live model, Keycloak, the operator's database, PostgreSQL or a deployment are deferred to the operator's UAT (`17-UAT.md`), following 19.1's precedent.
- **Requirements.**
  - ASSESS-11, ASSESS-12 and ASSESS-13 are complete.
  - ASSESS-21, ASSESS-22 and ASSESS-23 are complete for Phase 17's share. Their named remaining acceptance items belong to Phases 17.1 and 17.2: executive approvers, reviewers and peer approvers, the treatment owner, the decisions and contest points in the read, and the Awaiting acceptance stage. They stay open until then.
