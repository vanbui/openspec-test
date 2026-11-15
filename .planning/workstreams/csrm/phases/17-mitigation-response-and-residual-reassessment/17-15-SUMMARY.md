---
phase: 17-mitigation-response-and-residual-reassessment
plan: 15
subsystem: response-stage-analyst-ui
tags: [web, editor, nomination, release-for-response, response-rounds, person-picker, refusal-copy, route-budget, lazy-loading, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-04's two-letter people search; 17-05's nomination operation; 17-06's actor rules (assigned analyst, named owner, shared gate); 17-08's status families; 17-09's round operations and the analyst detail's participants, responseRounds, releaseForResponseReadiness, releaseForResponse and viewerParticipation"
provides:
  - "features/responses: responses-service.ts (nominateRiskOwners, openResponseRound, closeResponseRound, contractResponseParsers, responseParserModule), responses-schema.ts, response-actions.ts (nominateRiskOwnersAction, releaseForResponseAction, closeResponseRoundAction), response-domain.ts (zod-free), response-refusal-copy.ts (families U1 and U2), response-dialog.tsx"
  - "Components: ReleaseForResponseCard (on demand), NominationSheet (on demand), ParticipantsSection with useRiskOwnerNomination, RoundPanel (analyst form)"
  - "components/csrm/participation-status-badge.tsx: ParticipationStatusBadge and participationStatusIcons, which resolve the stage, response and proposal families' named icons"
  - "OwnerCombobox: suggested, notEligible, selectedLabel and hint (X-40)"
  - "Editor states: round panel first, the editing pause, the named-owner line, the readiness card, Participants; release readiness's Responses decided caption"
  - "Inventory: parser-free-modules' response-actions.ts, the parity test's responsesResponseParserModule and two closed-list paths, the copy guard's src/features/responses, zod-client-boundary's responseStageLazyBodies (card and sheet)"
affects: [17-16, 17-17, 17-18, 17-19]

actuals:
  tokens: 48000  # chars/4 over the realised diff f36f9d46..e0c7a621 (191,883 bytes of added lines, 34 files)
  tasks: 3
  commits: 8  # the deviation's RED and GREEN, then three RED and three GREEN; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "Named icons for a status family (IN-506), extended from the file family to the stage, response and proposal families: the one mapping keeps labels and tones, a feature module resolves the icons"
    - "A feature's refusal family in its own module (families Q and R before it), so refusal-copy.ts, which the Requestor's request page loads, does not grow (B-1)"
    - "An optimistic overlay keyed by the served list it was applied over, so the page's next read replaces it without a render-phase state update"

key-files:
  created:
    - apps/csrm/src/components/csrm/participation-status-badge.tsx
    - apps/csrm/src/components/csrm/participation-status-badge.test.tsx
    - apps/csrm/src/features/responses/responses-schema.ts
    - apps/csrm/src/features/responses/responses-service.ts
    - apps/csrm/src/features/responses/response-actions.ts
    - apps/csrm/src/features/responses/response-actions.test.ts
    - apps/csrm/src/features/responses/response-domain.ts
    - apps/csrm/src/features/responses/response-domain.test.ts
    - apps/csrm/src/features/responses/response-refusal-copy.ts
    - apps/csrm/src/features/responses/response-dialog.tsx
    - apps/csrm/src/features/responses/participants-section.tsx
    - apps/csrm/src/features/responses/nomination-sheet.tsx
    - apps/csrm/src/features/responses/release-for-response-card.tsx
    - apps/csrm/src/features/responses/round-panel.tsx
    - apps/csrm/src/features/responses/analyst-response-stage.test.tsx
  modified:
    - apps/csrm/src/components/csrm/status-badge.tsx
    - apps/csrm/src/components/csrm/status-badge.test.tsx
    - apps/csrm/src/features/assessments/assessment-editor.tsx
    - apps/csrm/src/features/assessments/assessment-editor.test.tsx
    - apps/csrm/src/features/assessments/owner-combobox.tsx
    - apps/csrm/src/features/assessments/owner-combobox.test.tsx
    - apps/csrm/src/features/assessments/risk-editor.tsx
    - apps/csrm/src/features/assessments/risk-editor.test.tsx
    - apps/csrm/src/features/assessments/release-readiness-summary.ts
    - apps/csrm/src/features/risk-curation/ai-proposals-section.tsx
    - apps/csrm/src/features/parser-free-modules.ts
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/lib/api/refusal-copy.ts
    - apps/csrm/src/lib/api/refusal-copy.test.ts
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
    - apps/csrm/src/lib/session-drafts/session-drafts.ts
    - apps/csrm/e2e/assessment-release-workflow.spec.ts
    - docs/references/served-operations.json

key-decisions:
  - "The route-budget reserve: the stage, response and proposal families name their icons, resolved by one shared module, components/csrm/participation-status-badge.tsx"
  - "Families U1 and U2 live in features/responses/response-refusal-copy.ts, not refusal-copy.ts (B-1: the Requestor's request page loads refusal-copy.ts); family K in refusal-copy.ts takes U6's additions"
  - "served-operations.json was regenerated in Task 1, whose service calls all three operations, so no commit leaves the chain guard red"
  - "A named owner reads section 5.2's line once, under the header; Participants and AI proposals add no second copy"

requirements-completed: []

duration: 41min
completed: 2026-11-07
---

# Phase 17 Plan 15: The analyst's side of the response stage in the editor Summary

**The assigned analyst nominates risk owners in one step or by risk with the X-40 person picker (optimistic, with Undo and U1 rollback), releases a ready assessment for response through a confirmation that names every participant, watches and closes the round, and reads the editor paused while it is open. The route-budget reserve is applied first, so no route ships an icon only the Phase 17 status families use.**

## Performance

- **Duration:** about 41 minutes of wall time (started 2026-11-06T23:42:01Z, last task commit 2026-11-07T00:22Z)
- **Tasks:** 3 (plus the pilot's measured route-budget deviation before Task 1)
- **Files:** 34 changed (15 created, 19 modified)

## Route bytes

The four budgeted routes (desktop, delivered JavaScript, each measured since its run's `T0`), with the limits of ruling 9:

| Route | Before (f36f9d46, the worker) | After the reserve (baf2e96d) | Task 3 (e0c7a621) | Limit |
| --- | --- | --- | --- | --- |
| `/app/risks/{documentId}` (Security Analyst) | 266,893 | 265,146 (−1,747) | 265,929 | 295,000 |
| `/app/requests/{documentId}` (Requestor) | 293,028 | 292,447 (−581) | 292,680 (headroom 2,320) | 295,000 |
| `/app` (Requestor) | 232,716 | 232,713 (−3) | 232,830 | 300,000 |
| `/app/review/assessments/{documentId}` (Security Analyst) | 414,196 | 411,837 (−2,359) | **425,703** | 460,000 |

- **The editor's figure** is 425,703 bytes: 14,563 above its 411,140-byte baseline (2026-10-25) and 34,297 under its 460,000-byte override. The release card and the nomination sheet load on demand. The Participants table (DataTable), the round panel and the dialog frame load with the editor.
- **The reserve** lowered every route. `/app/requests/{documentId}` gained 581 bytes of headroom (1,972 to 2,553). After all three tasks it is 233 bytes above the post-reserve figure. That is U6's additions to family K (`refusal-copy.ts`), which the request page loads.
- The Task 3 lines are the verify's `ROUTE_BYTES` lines; none reads `HEADROOM_FAIL`. Logs: `$S/w-route-bytes-before-17-15.log`, `$S/17-15-route-bytes-after-reserve.log`, `$S/17-15-T3.log`.

## Accomplishments

- **The reserve (deviation, test-first):** `status-badge.tsx` no longer imports `EyeOffIcon`, `MessageSquareReplyIcon`, `HourglassIcon`, `CircleSlashIcon` or `ScaleIcon`. Its `stage`, `response` and `proposal` families hold `iconName`, in IN-506's form (`NamedIconStatusPresentation<ParticipationStatusIconName>`, `PresentationOf<F>`). `ParticipationStatusBadge` and `participationStatusIcons` resolve them. Labels, tones and `statusLabel` are unchanged, so Phase 19's label parity holds.
- **Release for response (§3):** the readiness card shows the served count line, the outstanding items linked, the last close and the next round, and either the action (the assigned analyst only, once ready) or X-15's line. Its 640px confirmation, a full-screen sheet below 768px, names every participant and their part. It also carries the round's "Nothing is final" line, the earlier-undecided line and the message field (2,000 characters, kept in the session store). On success it toasts, refreshes and moves focus to the round panel; a refusal shows family U2 inside the dialog and keeps the message.
- **The round panel (§4):** the open round reads `Round {n} is open for responses`, the pause line, `Released {instant} by {name}`, the quoted message and the `{s} of {p} responses submitted` link to Participants. `Close round {n}` closes at once when everyone has submitted, and otherwise confirms in a 480px dialog that names who has not; below 768px that is a full-screen sheet. The toast says how many proposals await a decision. Other analysts read who closes. The closed states and `Earlier rounds ({k})` are there too.
- **The pause and the named owner (§5):** while a round is open the editor renders read-only, with §5.1's line at the head of Identified Risks and none of Release assessment, Add Risk or the curation and AI controls. Release readiness stays, with `No response round open` outstanding. An analyst named as a risk owner reads §5.2's one line under the header, and nothing is shown disabled.
- **Nomination (§2):** Participants shows owner coverage, the `{u} without an owner` figure, the people with their parts, and, once shared, `Round {n} response` and `Submitted` (DataTable, cards below 768px). The sheet offers `Every risk ({n})` or `Selected risks`, with the X-40 picker, its field errors and the choice kept in the session store. Applying changes the page at once at the pending opacity. The server then answers with the Undo toast, the info toast when nothing changed, or a rollback with U1's copy.
- **The person picker (X-40, §11):** the suggested group `On this request` comes first, with each person's part. The assigned analyst is listed `aria-disabled` with `Assigned Security Analyst - can’t own a risk`, and choosing them does nothing. A full page reads `Showing the first 20 matches. Keep typing to narrow the list.`; the field takes a hint and `Selected risk owner: {name}`. The risk form's Risk owner field uses all of it.
- **Release readiness:** an outstanding `Responses decided` carries `{u} awaiting decision`, linked to the served destination. The release journey asserts both new items at 375 and 1440 and still releases.

## Task Commits

1. **Deviation (the reserve), RED:** `88bd1d24` test(17-15): expect the Phase 17 status families to name their icons (deviation, Rule 3)
2. **Deviation (the reserve), GREEN:** `baf2e96d` fix(17-15): name the Phase 17 status families' icons so routes without them ship none (deviation, Rule 3)
3. **Task 1 (tracer), RED:** `735da61d` test(17-15): expect the analyst to release an assessment for response
4. **Task 1, GREEN:** `c32ee5bc` feat(17-15): release for response from the editor
5. **Task 2, RED:** `53fcc98d` test(17-15): expect one-step nomination with the person picker
6. **Task 2, GREEN:** `1baa58cc` feat(17-15): nominate risk owners in the editor
7. **Task 3, RED:** `7b1fa997` test(17-15): expect close round and the named-owner line
8. **Task 3, GREEN:** `e0c7a621` feat(17-15): close response rounds and show who may act

## Verification

| Check | Result | Log |
| --- | --- | --- |
| Reserve RED | status-badge and participation badge tests failed as intended (10 mapping failures, module missing) | `$S/17-15-R-red.log` |
| Reserve GREEN | badge, attachments, exports, risks and assessments tests: 68 files, 1,620 passed; typecheck, style check and lint 0; full web suite 258 files, 6,904 passed (30.40s) | `$S/17-15-R-green.log`, `$S/17-15-R-web-full.log` |
| Task 1 RED | 3 missing modules, 2 editor tests failed | `$S/17-15-T1-red.log` |
| Task 1 verify | EXIT 0: 27 files, 1,311 passed (17.98s), typecheck, style check (0 violations), lint; 23s | `$S/17-15-T1.log` |
| Task 1 tracer gate | the verify passed end to end on the GREEN content; expansion followed (autonomous plan, auto mode off; 17-09 and 17-12's precedent) | `$S/17-15-T1.log` |
| `served-operations:write` | 12 passed, 0 failed, 1 skipped (the check skipped on write), 16.5s; the chain guard then 9 of 9 | `$S/17-15-served-ops.log` |
| Task 2 RED | 14 failures plus the missing modules | `$S/17-15-T2-red.log` |
| Task 2 verify | EXIT 0: 28 files, 1,335 passed (19.72s), typecheck, style check, lint; 25s. Full web suite 261 files, 7,011 passed (30.73s) | `$S/17-15-T2.log`, `$S/17-15-T2-web-full.log` |
| Task 3 RED | 17 failures (close, closed states, earlier rounds, the action, U2 close, named owner, caption) | `$S/17-15-T3-red.log` |
| Task 3 verify (plan-level) | EXIT 0 in 125s: vitest `src/features src/lib/api src/lib/performance` 171 files, 4,777 passed (26.86s); typecheck; style check 0 violations; lint; Playwright `assessment-release-workflow.spec.ts` and `performance.spec.ts` (desktop) **13 passed, 0 failed, 0 flaky (1.5m)**; four `ROUTE_BYTES` lines with no `HEADROOM_FAIL`; clean-tree filter passed | `$S/17-15-T3.log` |
| Final full web suite | 261 files, 7,028 passed, 0 failed (31.61s) | `$S/17-15-final-web-full.log` |
| Acceptance greps | `responses-service.ts` starts with `import 'server-only'`, `response-actions.ts` with `'use server'`; `git grep -n "fetch(" -- apps/csrm/src/features/responses` prints nothing; the key links (`nominateRiskOwners`, `dynamic(`, `responses/responses-service`) are present | — |

## Deviations from Plan

### Auto-fixed Issues

**1. [Rule 3 - Blocking] The route-budget reserve (the pilot's batch B ruling), test-first and measured**
- **Found during:** before Task 1, as the worker's instruction required
- **Issue:** `/app/requests/{documentId}` was at 293,028 of 295,000, and every route carried five icons that only unrendered Phase 17 families use
- **Fix:** named icons for the `stage`, `response` and `proposal` families, resolved by `components/csrm/participation-status-badge.tsx`; figures above
- **Files modified:** `status-badge.tsx`, `status-badge.test.tsx`, `participation-status-badge.tsx` (new), `participation-status-badge.test.tsx` (new)
- **Commits:** `88bd1d24` (RED), `baf2e96d` (GREEN)

**2. [Rule 3 - Blocking] Families U1 and U2 moved out of `refusal-copy.ts` (B-1)**
- **Found during:** Task 2 GREEN. The existing test "never imports or repeats Phase 16’s family R, so the Requestor’s request page does not grow (B-1)" failed on U1's `RISK_WITHDRAWN` sentence. Client modules of `/app/requests/{documentId}` (`files-list.tsx`, `notes-thread.tsx`, `questionnaire-renderer.tsx`, `file-chip.tsx`) load `refusal-copy.ts`, and that route had 2,553 bytes of headroom.
- **Fix:** `features/responses/response-refusal-copy.ts` holds U1 (`riskOwnerRefusal`) and U2 (`releaseForResponseRefusal`, `closeResponseRoundRefusal`); only the response stage's Server Actions load it, as families Q and R live beside their features. `refusal-copy.ts` keeps family K's U6 additions and exports `ACTOR_IS_RISK_OWNER_COPY`. A new B-1 test keeps U1 and U2 out of it.
- **Plan wording affected:** the acceptance criterion "`refusal-copy.ts` contains `OWNER_IS_ASSIGNED_ANALYST` and `ACTOR_IS_RISK_OWNER` entries" is met by `response-refusal-copy.ts` (OWNER_IS_ASSIGNED_ANALYST, ACTOR_IS_RISK_OWNER) and by `refusal-copy.ts`'s family K (ACTOR_IS_RISK_OWNER)
- **Commit:** `1baa58cc`

**3. [Rule 3 - Blocking] Files beyond the plan's list**
- `response-dialog.tsx`: the one dialog frame for §3.2 (640px) and §4.2 (480px), with the phone sheet. `ConfirmDialog` is fixed at 480px with no phone form.
- `session-drafts.ts`: two new kinds, `response-round-message` and `risk-owner-nomination`.
- `ai-proposals-section.tsx`: an optional `line` prop, so a round reads §5.1's sentence. This is watch item 2b, below.
- `release-readiness-summary.ts`: `Responses decided`'s caption.
- `risk-editor.test.tsx`: mocks the response actions, which the editor's Participants section now imports.
- **Commits:** `c32ee5bc`, `1baa58cc`, `e0c7a621`

**4. [Rule 1 - Bug] A render-phase state update in the nomination hook**
- **Found during:** Task 2 GREEN. React refused it ("Rendered more hooks than during the previous render") when `useRiskWithdrawal`'s optimistic transition re-rendered the editor.
- **Fix:** the overlay is derived from state keyed by the served Risks it was applied over (no render-phase update). Fixed before the commit.
- **Commit:** `1baa58cc`

**5. Test adjustments before GREEN (recorded, not new behaviour)**
- Two RED assertions read a paragraph's whole text, because `LocalInstant` renders the instant in its own element.
- One picker test checks "listed once" before the Enter key closes the list.
- Two older editor tests changed. One expects §2.3's `Selected risk owner: {name}`. The other narrows `/^Use /` to the rating hint's buttons, because the Participants table's density toggle is also a `Use …` button.

### Tooling deviations

- **Generated Strapi types (worker decision 2):** the reserve's route run and Task 3's Playwright run each rewrote `apps/backend/types/generated/contentTypes.d.ts` with +198 −0. Both diffs were additions only, for Phase 17's own types (`csrm-assessment-round`, `csrm-round-response`, `csrm-response-item`). Each was restored with `git checkout --` and never staged. `served-operations:write` did not rewrite it.
- **Playwright log noise:** `[WebServer] Error: The destination stream closed early.` appears 8 times in Task 3's run. It predates this plan: 6 times in the worker's "before" run and 4 in the post-reserve run. Every test passed.

## Executor decisions (pending the pilot's confirmation)

1. **Where the reserve's resolving module lives:** one shared module, `components/csrm/participation-status-badge.tsx`, for all three families. Its 8 icons include 5 that only these families use, and only a route that renders a participation badge loads them. One module per feature was weighed: the routes that will render these badges (the editor, and 17-17 and 17-18's participant surfaces) render more than one family, so a finer split would save under a kilobyte at the cost of three modules.
2. **The inventory moved earlier:** `served-operations.json` was regenerated in Task 1, not Task 3. Task 1's service calls all three operations, so this keeps the chain guard green at every commit. Its change is `webCallers` only (three rows name `src/features/responses/responses-service.ts`) plus `generatedAt`.
3. **U2's `ASSESSMENT_NOT_MUTABLE`:** §13 says "U1's copy, with “this change”". It reads `This assessment can no longer be changed, so this change can’t be made.`
4. **Close's reasonless 403 and 400:** U2 has no permission sentence for closing, so they read the family's fallback, `This can’t be done in the assessment’s current state.`. Close's network failure reads `We couldn’t close the round. Try again.`, U2's `{release it for response|close the round}` form.
5. **`RELEASE_FOR_RESPONSE_NOT_READY`:** the action reads the assessment again and names the outstanding labels, each once, as an English list. If that read fails, the sentence is U2's 409 fallback. The transport does not carry `details.outstanding`.
6. **An unnamed owner in U1:** reads `This person can’t be named here. Choose someone else.`, following family K's `This Security Analyst` precedent.
7. **The named owner's line appears once**, under the header (§5.2's "one line"). Participants shows no second copy and no actions, and AI proposals shows no line. The §2.1 table's "for a named owner, §5.2's line" is that same line.
8. **The picker's other §11 wording:** the props the plan names were added. The shipped strings stay Phase 10's: `Searching owners…`, `No matching active owners.`, `Retry owner search`, and `Selected owner:` as the default. 10-UI-SPEC §13.2 keeps them for the control and treatment owner fields, which share this picker. §11's `Searching people…`, `No one matches “{term}”…` and `We couldn’t search people.` wait for a person-picker successor.
9. **Closing confirms from the participants' statuses**: `requested` or `draft` in the open round count as outstanding. The round's counts are not used, because the dialog must name the people.
10. **The Participants table uses DataTable**, as §2.1 says ("both densities"). This adds the table's code to the editor's first load, within its override (figures above).
11. **Singular forms:** `{s} of 1 response submitted` and `0 of 1 risk has a risk owner` (UI-D22's written-out plurals).
12. **An owner the page cannot name** reads `Name not available` in Participants and the sheet. That is Phase 10's sentence, and an id is never shown.

## Open items checked

- **Watch item 2b (the AI proposals read during a round):** during an open round, the proposals read still answers `ASSESSMENT_NOT_MUTABLE` for `suggest`, `rewrite` and `decide`. The editor shows no text from those reasons. It now passes the section §5.1's round line in place of §2.4's not-editable line ("can’t be changed now"). So the analyst reads the round's pause, and the start and decide controls stay withheld, as before. A named owner reads no section line. The read, `RiskAiAction` and the contract are unchanged (the brief's rule).
- **The assignment-offer gap:** not touched. `allowedAssignmentActions`, `pickUpState`, `request-summary-facts.ts` and the web code that renders those offers are unchanged. Family K's refusal copy gained U6's sentences (`refusal-copy.ts`), but these are refusals, not offers.
- **Assessment-level AI values:** this plan adds no AI path and changes no entry in `AI_RUN_OPERATIONS`, so nothing here can leave an assessment-level field `proposed`.

## Known Stubs

- **U6's fact-dependent sentences** are in `assignmentRefusal` and tested: `Participants are reading this assessment…` for `ASSIGNMENT_REQUIRED` once shared, and `{name} owns a risk on this assessment…` for `ASSIGNEE_NOT_ELIGIBLE`. But `features/request-assignment/assignment-actions.ts` does not yet pass `assessmentShared` or `targetOwnsRisk`, so in the product those two refusals still read family K's existing sentences. Both remain true, but they are less specific. The action needs the request's release state and the assessment's owners. That is the assignment area the brief holds for the post-execution pass, so the wiring belongs there with the offer gap. U6's `ACTOR_IS_RISK_OWNER` sentence needs no fact and is live. The root `.planning/WINDOWS.md` is another workstream's ledger, so the item is recorded here and in the return.

## For the pilot to pass to lms

- `docs/references/served-operations.json`: `webCallers` added to `response-rounds/open-response-round`, `response-rounds/close-response-round` and `risk-owners/nominate-risk-owners`, plus `generatedAt`. No row added or removed.
- `apps/csrm/app/globals.css`: unchanged.

## Identifiers and lines that differ from the plan's citations

- Every cited identifier was found. Lines drifted with batches A to C, so the code was followed by identifier. For example, the parity test's closed list is now at :528-558, and `RiskRewriteSection`'s top-level `dynamic` is still in `assessment-editor.tsx`.
- The release-for-response readiness rows carry `riskId`, not the release readiness's `scope` and `riskNumber`. The card maps them through the editor's Risk numbers to reuse `summarizeReleaseReadiness`.
- v1 release readiness serves `noResponseRoundOpen`, not `noRoundOpen`, beside `responsesDecided` (17-09). The editor reads both by their served keys.

## Threat Flags

None. The plan adds no route or operation. The web calls three operations that 17-05 and 17-09 published and that Strapi enforces. The Server Actions validate closed input (T-17-44), the picker renders display names only (T-17-45), and every withheld control is refused by Strapi (T-17-43).

## Self-Check: PASSED

- All 15 created files exist; the 8 commits `88bd1d24`, `baf2e96d`, `735da61d`, `c32ee5bc`, `53fcc98d`, `1baa58cc`, `7b1fa997` and `e0c7a621` are in `git log`.
