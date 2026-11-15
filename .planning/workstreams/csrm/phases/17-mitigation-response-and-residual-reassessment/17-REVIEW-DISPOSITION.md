---
phase: 17
review: 17-REVIEW.md
review_commit: 5a608752
amendment_commit: f460ce51
amendment_approval: b947e3ee
recorded: 2026-11-08
open: 0
total: 94
fixed_in_code: 58
fixed_test_only: 27
documented: 4
left: 2
deferred: 3
carried_items: 10
---

# Phase 17 code review disposition

The post-execution pass fixed Phase 17's code review (`17-REVIEW.md`, `5a608752`: 0 Critical, 41 Warnings, 53 Info, from seven lanes) in seven groups, one `gsd-executor` each, run one at a time, in this order:
- **B1:** the backend, the approved amendment's contract chain, the contract texts and the records;
- **B2:** the Strapi test-only fixes and the full Strapi suite;
- **W1:** the amendment's web uses, the web data fixes, Home and the lists;
- **W2:** the web UI fixes and the full web suite;
- **E:** the e2e fixes and a full Playwright run;
- **F:** UL-01's revised fix, UL-07, UR-19's unknown count and a second full Playwright run;
- **G:** the UI audit's warnings.

The worker checked each group's evidence before starting the next: its commits, its RED and GREEN failures, its targeted suites, its route bytes where measured, and a clean tree. The commits run from `5a608752` to `80ba5ba1`.

How the fixes were made, by the worker's rulings (`$S/17D-review-rulings.md`, executor and worker decisions pending the pilot's confirmation), on the pilot's process for Phase 19.1's stage B:
- Every finding fixed in code was confirmed by a failing test first: a RED commit holding only the test, then a GREEN commit. Two deviations are listed below.
- Every test-only fix was proven by breaking the guarded code once, seeing the new or changed test fail, and restoring the code byte for byte. No break was committed. Each group's return names its breaks and failing assertions.
- The only contract change beyond text is the execution amendment the pilot approved under G-6 (`f460ce51`, approved in `b947e3ee`, all four items). Every other specification change is a description restated under `PHASE17_CONTRACT_DELTA`: five new before-images, the digest test green and unchanged, the three pinned lines untouched.
- No operation, Function, grant, conflict reason, content type, route, inventory row, dependency, path naming Keycloak, lms-frozen input, `globals.css` or design token changed.
- New copy is only the six strings the pilot approved, recorded as 17-UI-SPEC's "Review amendment R1 (2026-11-08)" (`c12cd012`, `c0cefe5c`) and copied into the guard's approved copy (`9714cf3d`, `e6edfb4a`).

Outcomes: 58 fixed in code, 27 fixed test-only, 4 documented, 2 left, 3 deferred with a route. The pilot's ten carried items, the amendment's four items and the UI audit's six warnings follow the table.

| Finding | Severity | Disposition | Source |
|---------|----------|-------------|--------|
| BA-01 | warning | fixed in code | RED `12bc2f98`, GREEN `f7572066`. A reinstatement takes the request lock (nomination's lock order). It refuses the whole batch with 409 `OWNER_IS_ASSIGNED_ANALYST`, writing nothing, when a reinstated Risk's owner is the request's assigned analyst. An owner who is merely no longer eligible is kept, because readiness flags them. Record note in `b35aa72e`. B2 re-pinned the active-risk guard's exemption for the new reader in `233f0c8c`, test-only. |
| BA-02 | warning | fixed in code | RED `393f2bb0`, GREEN `1b4b3cd8`. A My item's `highestResidualRating` is null until its stage is `released`, so a masked Risk's AI-proposed rating never reaches it. `MyRiskAssessmentSummary`'s description is restated. |
| BA-03 | warning | fixed in code | RED `ca6897c1`, GREEN `8deb59f2`, then `e201e0c6`. The people search matches its term literally under `ESCAPE '!'`, so `%`, `_` and `!` are never wildcards. B2's full suite then failed iam's write guard (`iam-write-discipline.unit`) on B1's knex chain over `idambox_users`, so the worker made the match one constant `SELECT`, which the guard reads as a read. It over-fetches by the excluded count, so 20 eligible people still come back; a new unit test fails without the over-fetch. Record note in `b35aa72e`. |
| BA-04 | info | fixed in code | RED `9f248636`, GREEN `a8eb79e6`. `isEligibleAssignee` requires the named owners from every caller and fails closed without them. |
| BA-05 | info | documented | `f8036f12`. `MyRequestStatusSummary` (four holder counts; new before-image) and `MyRequestItem` (the assessment is named once its Requestor may read it as a participant) are restated. |
| BA-06 | info | fixed in code | `6b4d5f16` (refactor, no RED): the stale export comment is dropped. |
| BA-07 | info | fixed in code | `6b4d5f16` (refactor, no RED): the dead ternary is dropped, covered by the participant-read tests. |
| BR-01 | warning | fixed in code | RED `8f89b2f8`, GREEN `583fc6f1`. A residual unit is stale, both in the read and on confirm (409 `AI_PROPOSAL_STALE`), when its proposed score exceeds the Risk's current inherent score or a cited control implementation is gone. It is also stale, failing closed, when the Risk has no inherent values. Record note in `b35aa72e`. |
| BR-02 | info | fixed in code | Execution amendment item 4: RED `e8efe4c6`, GREEN `a65172f0` (server); RED `3faf5c2b`, GREEN `12433ca5` (web). Save and submit name the page's round; a round that is not open is refused with 409 `RESPONSE_ROUND_NOT_OPEN` before the compare-and-set. |
| BR-03 | info | fixed in code | RED `3de4a9a0`, GREEN `5889603d`. Carry-forward drops empty Risk entries and returns null when nothing carries, so an empty seed records no carried round. |
| BR-04 | info | fixed in code (in part) | RED `0942d66c`, GREEN `15455511`. Accepted evidence is trimmed and character-checked, and an `Existing` acceptance records no due date. Left: a Planned acceptance with no due date, or a past one. The ordinary control-implementation path that the accept reuses allows it, and D-33 binds the participant's draft, not the analyst's decision. |
| BR-05 | info | fixed in code | RED `a8db9fe9`, GREEN `0c48c6db`. An owner Undo that the nomination rules refuse is 409 `RESPONSE_DECISION_UNDO_UNAVAILABLE`, as the operation's description says. The web reads U4's owner sentence, pinned by W1's `3e297b2d`. |
| BR-06 | info | left | By design. D-39's Undo works "while nothing has changed since", and deleting the implementation is such a change, so `RESPONSE_DECISION_UNDO_UNAVAILABLE` and `RESPONSE_ITEM_DECIDED` are the designed answers. The decision stays an accurate record, the risk history records the delete, and a control is re-added through the ordinary path. |
| BR-07 | info | fixed in code | RED `5ffbb12c`, GREEN `f6c3985a`. A newer reassessment supersedes the older open units over every Risk it targeted, as the Phase 12 amendment says ("the same Risks"). Record note in `b35aa72e`. |
| BR-08 | info | fixed in code | RED `6178db41`, GREEN `79b2755a`. The residual context's 1,000-item bound counts only the items it sends. |
| BR-09 | info | documented | `76ba535b`: the residual FunctionApi and design note 15 say "1 to 50 named risks", in both catalogue copies, which are byte-identical. `b35aa72e` adds record notes: the rounds read serves counts, and the residual enqueue checks include `OWN_REQUEST` and the run cap. |
| BR-10 | info | deferred: the next change to the response-stage modules (Phase 17.1 extends them) | A maintenance refactor across three modules, with no known defect. |
| WD-01 | warning | fixed in code | RED `f4ba7d2a`, GREEN `1eba92e3`. An analyst's released assessment reads the analyst's risk list. My rows open the page the viewer's capabilities choose (D-27: `assessment:review` opens `/app/review/assessments/{id}`). |
| WD-02 | warning | fixed in code | RED `eff87438`, GREEN `0fd85580`. A refused owner reads U1's sentence (`OWNER_IS_ASSIGNED_ANALYST` is now mapped), and a field refusal no longer stops autosave (the `held` outcome). The picker marker is amendment item 2. |
| WD-03 | warning | fixed in code | RED `37ba53eb`, GREEN `b3461914`. A due date is checked against today's UTC date at each check. |
| WD-04 | warning | fixed in code | RED `c7c9e15e`, GREEN `01751698`. A draft over 500 items or 262,144 bytes is not sent. It reads R1 item 1's sentence, approved by the pilot, and does not latch. |
| WD-05 | warning | fixed in code | RED `c4fb10ae`, GREEN `a2de481c`. After a save whose answer was lost, a `RESPONSE_CHANGED` is checked once against the server's draft. When the draft is the tab's own, the tab adopts it and sends the newer edits. |
| WD-06 | info | fixed in code | RED `e2975ceb`, GREEN `0b767469`. Issues the server found end with the participant's next change. |
| WD-07 | info | fixed in code | RED `4e5aaae6`, GREEN `251a0a19`. The participant detail's `parts` are unique, as the contract says. |
| WD-08 | info | fixed in code | RED `8a4cba00`, GREEN `b6f7ac20`. The already-recorded reason stays within 500 characters. |
| WD-09 | info | fixed in code | RED `5689a64a`, GREEN `0f50e8b1`. A whole-assessment residual refusal reads the family's existing fallback, a reuse the pilot confirmed. |
| WD-10 | info | fixed test-only | `d9a65628`: a responses-service test for `servedIssues` and the service's own input checks. The WD-01 route test uses real per-actor items. |
| WD-11 | info | deferred: as BR-10 | Duplicated parsers and helpers, with no known defect. |
| UR-01 | warning | fixed in code | With WD-02 (`eff87438`, `0fd85580`). Amendment item 2: RED `332e5b95`, GREEN `e3a4b51f`. The proposed-owner picker marks the assigned analyst not eligible, with §11's caption. |
| UR-02 | warning | fixed in code | Amendment item 3: RED `2c7109c6`, GREEN `8c185b71` (server); RED `311cd807`, GREEN `c6be93c6` (web). The owner Undo names `previousOwner`; when it is null, the note reads §9.3's `Undone. The proposal is awaiting your decision again.` |
| UR-03 | warning | fixed in code | RED `56d18328`, GREEN `8bd606ef`. Below 768px, a summary link opens the risk's response sheet and focuses its field. |
| UR-04 | warning | fixed in code | RED `77b3eae3`, GREEN `aa55809a`. The nomination sheet returns focus to the Participants heading after Apply, and to its opener otherwise. |
| UR-05 | warning | fixed in code | RED `0d69de53`, GREEN `8fe54319`. Dismissing a response-stage confirmation returns focus to its opener. |
| UR-06 | warning | fixed in code | RED `7fba87d7`, GREEN `7aab8fb5`. The whole-assessment reassessment lands focus on its job line, and hands it on when the job ends (FE4-08). |
| UR-07 | warning | fixed in code | RED `2184e79d`, GREEN `da21ca45`. A proposed risk owner with a reason and no person asks for the person, reusing §2.2's `Choose a risk owner.` (a reuse the pilot confirmed). |
| UR-08 | warning | fixed in code | RED `c1d1b7c5`, GREEN `c3aa3f83`. A refused Undo of Reject remaining reads U4's sentence on each note. |
| UR-09 | warning | fixed in code | GREEN `2642e306`, then its tests `0a129303` (a deviation: see below). An Undo that a retry may fix keeps Undo, and a toast's Undo acts only for the decision it offered. |
| UR-10 | warning | fixed in code | RED `35560b89`, GREEN `c8ef02ac`. A refused decision restores the state it was applied over. |
| UR-11 | warning | fixed in code | RED `cab590f5`, GREEN `d18bedf2`. The nomination sheet opens in its opener's mode over a kept choice. |
| UR-12 | warning | fixed test-only | `207ad0bd`: the two negative tests wait for the dynamic control first. |
| UR-13 | warning | fixed in code | RED `3e572ed9`, GREEN `87995d76` (`61fe3dea` fixes the comment's escapes). `DataTable` gains an optional `rowHeader`, off by default so every other table renders as before, and the participants table's names are row headers. |
| UR-14 | warning | fixed in code | RED `e7dcd428`, GREEN `9ac97187`. The nomination sheet's and the release message's errors move focus to the first invalid field. |
| UR-15 | warning | fixed in code | RED `69e509bb`, GREEN `1cf7364b`. The read-only response keeps each description list to its `dt` and `dd` groups. |
| UR-16 | warning | fixed in code | RED `26639a98`, GREEN `8b369b27`. Removing and restoring a control use the paused success toast. |
| UR-17 | warning | fixed in code | RED `42d700fa`, GREEN `fb902a27`. `Release for response`, and the people picker's input and options, are 44px targets below 768px, wherever the picker is used. |
| UR-18 | warning | fixed in code | RED `09299695`, GREEN `6d2998e9`. The editor knows an analyst-Requestor by their part, not by an owned risk or a display name. No contract change. |
| UR-19 | info | fixed in code | RED `0fe188aa`, GREEN `5834a078`: `{e} risk` at 1 (R1 item 2). RED `5f603104`, GREEN `00058ac9`: `The AI is reassessing residual risk` while the count is unknown (R1 item 6). The pilot approved both strings. |
| UR-20 | info | fixed in code | RED `eb188b7f`, GREEN `b0bafbd0`. A rounds read that fails on every refresh keeps one warning. |
| UR-21 | info | fixed in code | RED `2a423278`, GREEN `0dd6b5fb` (`b9ac77d8`: comments). A participation that starts or ends never remounts the editor. |
| UR-22 | info | left | The native select is the pattern every Phase 16 and 17 form and filter select uses: accessible and token-styled. The duplicated helpers are deferred with BR-10. |
| UR-23 | info | fixed in code | RED `510bc3dd`, GREEN `2a49a683`. The residual form's spinner stops for reduced motion. |
| UR-24 | info | fixed in code | RED `8e2a8a7a`, GREEN `3b4cbbbf`. The read-only due date is a calendar date. |
| UR-25 | info | fixed in code | RED `1400ad1b`, GREEN `5190de0c`. An open Reject remaining row closes once fewer than two proposals remain. |
| UL-01 | warning | fixed in code (the pilot's revised fix) | W1's RED `8e1bcba0` and GREEN `617aaa16` sent Home's chips to `?stage=released&overallRating=…`, which lms's frozen `design-system-conformance.spec.ts:316` refuses. On the pilot's ruling (2026-11-08): RED `90a7ee8f`, GREEN `76f22346`. The chips again open `/app/assessments?overallRating={rating}`, and the My list's `overallRating` filter, server-side, matches released assessments only, for the list, its total and the export. Each chip's figure therefore equals its list. The `Released assessments` footer keeps `stage=released`. The filter's description on both My paths is restated as text (existing before-images). |
| UL-02 | warning | fixed in code | RED `9ffecccc`, GREEN `609b6fdb`. Needs your action lists and counts the Requestor's own awaited response once. |
| UL-03 | warning | fixed in code | RED `3e665191`, GREEN `b1ecd7c6`. The participant page is titled `Risk Assessment` at every stage (UI-D6). The journeys follow in `eceb5221`. |
| UL-04 | warning | fixed in code | RED `b45e6daf`, GREEN `fb9c31ab` (with UL-05). Nothing names a risk "released" before release. The refusal is §6.5's in-shell not-found, the table is `My risk assessments`, and the empty line is R1 item 3 (approved). The overflow spec follows in `62346698`. |
| UL-05 | warning | fixed in code | RED `b45e6daf`, GREEN `fb9c31ab`. The participant page's error is §15's, with `Try again`. |
| UL-06 | warning | fixed in code | RED `fc318fa5`, GREEN `39ac7b96`. The participant route's skeleton is §15's, named R1 item 4's `Loading risk assessment` (approved). |
| UL-07 | warning | fixed in code | RED `6f52efc0`, GREEN `ad4522cc`. When an analyst-participant's own-response read fails, the round panel reads `We couldn’t load your response` with `Try again`: R1 item 5, approved by the pilot on 2026-11-08. **Correction:** the worker had first proposed a reuse of "U3's failed-read line", but U3 has none. The pilot approved the new string instead. |
| UL-08 | warning | fixed in code | RED `56752e6b`, GREEN `f3f7fd62`. The My list's selects are 44px touch targets below 768px. |
| UL-09 | warning | fixed test-only | `bf364e3f`: the audit walks the footer Home renders (both of `needsActionFooter`'s links) and pins each chip. The sidebar's awaited count is a recorded exception: it opens `/app/assessments`, as the pilot ruled on 17-18 decision 1. |
| UL-10 | info | documented | `47372b85`: the comment names what the stepper reads. Whether the participant page keeps the stepper (17-17's confirmed deviation 7) is UI audit F3, for the pilot. |
| UL-11 | info | fixed in code | RED `fb0dcb4d`, GREEN `988b462b`. The client My list carries `overallRating` only once released (with carried item 5c). |
| UL-12 | info | fixed in code | RED `f25852de`, GREEN `fe7799c0`. The report's before-release state is the page's h1. |
| UL-13 | info | fixed in code | RED `ff56d8d0`, GREEN `09e05e41`. The list's error boundary reads §15's `We couldn’t load risk assessments`. |
| UL-14 | info | fixed test-only | `3d8d498a`: the two tests drive the participant shape the parse produces. |
| UL-15 | info | fixed in code | RED `b2a181d9`, GREEN `3a36b9d2`, then RED `910daed0`, GREEN `c03b0a6a` (a deviation: see below). Participants are told apart by `documentId`, and a Requestor who also owns a risk is named once. |
| UL-16 | info | fixed in code | RED `ad171d27`, GREEN `956a7a4d`. A released row with no release date reads `Not recorded` in both layouts. |
| TS-01 | warning | fixed test-only | `c920207a`: the My export's released filter asserts a released row is present, from the test's own seed. |
| TS-02 | warning | fixed test-only | `2cc5d7a1`: the counts are scoped to the rows each test creates. No break applies: the change removes order coupling. |
| TS-03 | warning | fixed test-only | `e9aabbf4` (with TE-02): a real named risk owner of a shared assessment is refused on the request's routes. |
| TS-04 | info | fixed test-only | `98bea188`: readiness is proven on the product's item shape. |
| TS-05 | info | fixed test-only | `709db2bf`: Jane's fixture parts are what opening a round writes. |
| TS-06 | info | fixed test-only | `bb9ee9d9`: the four response routes' 404 at the stages SC5 adds. |
| TS-07 | info | fixed test-only | `6aceec63`: concurrent saves, submits and opens each have one winner. On SQLite this proves the serialised outcome, not the lock order, which is WR-201's documented limit. |
| TS-08 | info | fixed test-only | `a65e832f`: round 20 opens and the 21st is refused. |
| TS-09 | info | fixed test-only | `10fb40fe`: the two private people are seeded, so their checks can fail. |
| TS-10 | info | fixed test-only | `3ae715f0`: the published `NotificationKind` enum equals `NOTIFICATION_KINDS`. |
| TS-11 | info | fixed test-only | `c5bc9cff`: the catalogue before-image is looked up by id. The three pinned lines are untouched. |
| TS-12 | info | fixed test-only | `3d4d4b74`: the eleventh-control body joins the mounted 400 loop, and the unit comment says what it asserts. |
| TE-01 | warning | fixed test-only | `b8903612`: step PD17-06b proves that a nominated owner reads nothing before release for response, in the UI and the API. PD17-04 is relabelled "before nomination". |
| TE-02 | warning | fixed test-only | `9afee220` (matrix variants on the participant fixture's request) and `23b899cb` (PD17-09: Riley's request summary has no link, and the request page is not found for him). |
| TE-03 | info | fixed test-only (in part) | `d21593dc`: the guards refuse Riley's save once he has submitted and once the round has closed. As ruled, Maya is not added to the pause test's round 2. |
| TE-04 | info | fixed test-only | `c131457c`: the journeys open the notification panel with the hydration retry. |
| TE-05 | info | fixed test-only | `a98320c4`: each dismissal is judged by its own toast. |
| TE-06 | info | fixed test-only | `a98320c4`: a residual rating is read only once it has loaded. |
| TE-07 | info | fixed test-only | `d519bf1b`: the helper is renamed `keptToastWith`, and its comment says what it matches. |
| TE-08 | info | deferred: the next e2e maintenance | Consolidating helpers across specs, some of which other workstreams baseline. There is no known defect. `c131457c` removed one of the three `notificationControl` copies. |
| TE-09 | info | documented | `c3ddf237`: the matrix rows' comments say they prove the status only, and cite `responses.integration.test.ts` for the reasons. |
| TE-10 | info | fixed test-only | `ba9a855d`: the ownership scan also matches `requestorLink`. |
| TE-11 | info | fixed test-only | `7f3db4a2` (participant-read) and `7dc53aa0` (the journey guard): each refused body equals a fabricated id's. |
| TE-12 | info | fixed test-only | `78944c44`: the pause test closes round 2 at its end, proven through Jane's `awaiting=me` list. |
| TE-13 | info | fixed test-only | `b4007e23`: a real knex query shows the viewer is a binding, not a literal. |

## The pilot's carried items

| Item | Disposition | Source |
|------|-------------|--------|
| 1. The assignment-offer gap | fixed in code | RED `31ef57a1`, GREEN `09045e53`. `allowedAssignmentActions` and `pickUpState` take the operation's facts. A named risk owner is offered nothing (`not-offered`), and `unassign` is not offered once the assessment is shared, in the assignment view, the review queue and the request summary. Missing facts offer nothing. |
| 5a. U6's two sentences | fixed in code | RED `0e96216d`, GREEN `0774fd0a`. A refused change passes `assessmentShared` and `targetOwnsRisk`, re-read from served facts after the refusal, so U6's sentences show. No contract change. |
| 2. Assessment-level AI values after the gate | fixed in code | RED `a71a8bb1`, GREEN `f479e99d`; web `a823154a`. One path could leave a value `proposed` between rounds: the assessment-draft run's own decision Undo. Every other `AI_RUN_OPERATIONS` entry is proven unable to, one test per path (B1's table). Before release, the participant detail and the My item now serve null for every unconfirmed assessment AI value; confirmed values are never withheld. This corrects 17-14's "no mask needed". |
| 3. Two contract texts | documented | `be890406`: the `status` filter on both My operations, and `RiskAiAction.reason` (new before-image). The proposals read refuses nothing, and `ASSESSMENT_NOT_MUTABLE` stands for every case the editable guard refuses. |
| 4. Record notes | documented | `b35aa72e`. In the participant-read record: `TERM_MISSING` and the literal match ("The People Search"), and BA-01, BA-04 and item 1 ("Separation of Duties"). Item 2's mask is in "The Participant Projection". In the response-rounds record, "Rounds" and "Residual Reassessment" carry BR-01, BR-07, BR-08 and BR-09. Each note is dated and marked as an executor decision pending the pilot. No approval line is edited. |
| 5b. `MyResponse`'s names | fixed in code | Amendment item 1 (below). |
| 5c. The My export's rating before release | fixed in code | RED `1262773e`, GREEN `88f0fedb`. The export writes an unreleased row's overall rating, and its release date, as empty, as the list shows them. UL-11 covers the client list. |
| 5d. Residual-run descriptions | documented | `3a20ca99`: `AiProposalRunDecision` and `AiRunContextRiskProposals` describe residual runs (new before-images). 17-14 decision 1's prose is corrected in the Phase 12 record's Phase 17 amendment (`b35aa72e`). |
| 5e. The SUMMARY nits | documented | `a6f2a38f`. 17-13 deviation 2 names `response-rounds.ts`, and 17-16 deviation 2 names `response-domain.ts` and `risk-rewrite.tsx`, each confirmed with `git show --stat`. |
| 5f. 17-14 Task 3's tests | proven (no commit) | Four breaks made `e2afd132`'s tests fail: whole-assessment target selection, supersession, the stale confirmation's 409 and the lapse at completion. Each was restored byte for byte. The table is in `17-VALIDATION.md` (`80ba5ba1`). |

## The execution amendment (approved by the pilot, `b947e3ee`, all four items)

| Item | Server and contract | Web |
|------|---------------------|-----|
| 1. `MyResponse.people` | RED `1e3b5282`, GREEN `759e1bd6` | RED `9d346eda`, GREEN `4481995f`: names come from `people`, and anyone else reads `Name not available` |
| 2. `MyResponse.assignedAnalystId` | `1e3b5282`, `759e1bd6` | RED `332e5b95`, GREEN `e3a4b51f`: the picker marks the analyst |
| 3. `ResponseItemDecisionView.previousOwner` | RED `2c7109c6`, GREEN `8c185b71` | RED `311cd807`, GREEN `c6be93c6` (UR-02) |
| 4. `roundNumber` on save and submit | RED `e8efe4c6`, GREEN `a65172f0` | RED `3faf5c2b`, GREEN `12433ca5` (BR-02) |

## The UI audit (`17-UI-REVIEW.md`, `6c212031`: 19/24, six warnings, no blocker)

| Finding | Disposition | Source |
|---------|-------------|--------|
| F1 | fixed in code | RED `bdf38e8d`, GREEN `4044d334`. An added control's note names the control's number once (`Added as 8.24 · Use of cryptography`). The label is tidied at the web's read with the existing control-label rule; Strapi and the contract are unchanged. |
| F2 | fixed in code | RED `6aeabc5b`, GREEN `db872ec7`. At 375 the note's icon stays on its text's first line. |
| F3 | to the pilot | While a round is open, the participant page keeps the lifecycle stepper (`In review`) beside the `Released for response` badge. §6.1's frame has no stepper, but 17-17's deviation 7 kept it and the pilot confirmed that deviation. Unchanged. |
| F4 | fixed in code | RED `3cd636a1`, GREEN `cdbf0730`. The participant page's definition labels, the `Evidence` label and the item eyebrows are `.micro-label`. |
| F5 | fixed in code | RED `761db081`, GREEN `e6648f2d`. The nomination sheet's groups are 24px apart. |
| F6 | fixed in code | RED `72cd25b1`, GREEN `643fad10`. The participant page's definition cards have 16px of padding on every side. |

## Copy approved by the pilot (17-UI-SPEC Review amendment R1)

All six strings are approved by the pilot: items 1 to 4 on 2026-11-07 and items 5 and 6 on 2026-11-08.
1. `Your response is too long to save. Shorten some text or remove a control. Your changes are kept here.` (WD-04)
2. `{e} risk` at 1 (UR-19)
3. `No risks are available.` (UL-04)
4. `Loading risk assessment` (UL-06)
5. `We couldn’t load your response` with `Try again` (UL-07)
6. `The AI is reassessing residual risk` while the count is unknown (UR-19)

The pilot also confirmed these reuses: UR-07's `Choose a risk owner.`, and the existing fallbacks for WD-09 and BA-01.

## Deviations
1. **UL-15: a GREEN committed with one failing test** (W2). A check-and-commit pipe read `tail`'s exit status, so `3a36b9d2` went in with one test failing. That test had found a real case: a Requestor who also owns a risk was named twice. It was fixed test-first (`910daed0`, `c03b0a6a`), and the wrapper now commits only when every check exits 0.
2. **UR-09: the GREEN before its RED** (W2). `2642e306` was committed before its tests (`0a129303`). The tests had failed before any code change (W2's log), and history was not rewritten.
3. **BA-03's second fix** (worker). B1's knex chain tripped iam's user write guard in B2's full suite. The guard sits in iam-owned files, which csrm never edits, so the product change took the guard's permitted form: one constant `SELECT` (`e201e0c6`). The iam test was the RED.
4. **UL-01's revised fix** (the pilot's ruling). W1's chip hrefs broke lms's frozen conformance spec, and the fix moved the meaning into the server's filter (above).
5. **Generated Strapi types.** Every boot and Playwright run regenerates `apps/backend/types/generated/contentTypes.d.ts` (+198 lines). The worker and the groups restored it each time and never staged it (the pilot's batch A ruling).
6. **The Nyquist commit's subject** says "89 of 89 automated rows". One of the 89 is 17-01-02's checkpoint, which has no automated command; `17-VALIDATION.md` itself says so.

## Decisions pending the pilot's confirmation
These are the ones that set behaviour. The rest are in the groups' returns (`$S/17D-{B1,B2,W1,W2,E,F,G}-return.md`).
1. **Item 2's mask.** It applies only before release, on the participant detail and the My item. Unparseable provenance withholds all four assessment AI values.
2. **BA-04.** An assignee who has since become a named owner is refused round open and close with `NOT_ASSIGNED_ANALYST` (403) by the assignee rule, before the guard's `ACTOR_IS_RISK_OWNER`.
3. **Amendment item 4's 409 message** reuses the close operation's `CSRM response round is not the open round.`
4. **Item 1** fails closed when facts are missing, and the review-queue export offers nothing.
5. **Item 5c** also gates the export's `releasedAt` on `released`, as §14.1 says.
6. **UL-01.** `overallRating` combined with an unreleased stage filter returns nothing: "released with this rating".
7. **WD-02 and WD-04.** The `held` outcome lives in the shared autosave engine; the questionnaire never produces it.
8. **WD-05.** The re-read runs only after a lost answer, at most once per refusal, and only for the same round.
9. **U6.** "Shared" means the released-for-response step has been reached and the assessment-released step has not. A released request keeps family K's sentence.
10. **UL-07** covers any failed own-response read, a 403 included.
11. **UR-13.** `DataTable`'s `rowHeader` is off by default.
12. **UR-17.** The 44px rule reaches the X-40 picker everywhere it is used.
13. **UR-21.** The draft scope's state is a per-scope external store.
14. **F1** is fixed at the web's read, not in Strapi's composition. **F4 and F6** also apply to the analyst's released view.
15. **BA-03.** The search over-fetches by the excluded count and drops excluded people in display-name order.
16. **The worker's order change.** The G-6 stop came before the fix groups, so that `MyResponse`'s names and the three review contract items landed in the same groups.

## Regression checks during the pass

Every run used Node 24.22.2 with Keycloak off (`CSRM_AUTH_OIDC_ENABLED=false`, `CSRM_DEV_IDENTITY=true`, both Strapi Keycloak flags false). Nothing was listening on 1337 or 3000 before a Strapi or Playwright run, and Strapi and Playwright never ran at once. The phase's final gate runs after the verifier.

| Check | At | Result |
|-------|----|--------|
| Full Strapi suite, B2 run 1 | after B2's commits | 3,936 tests: 3,896 passed, 4 failed, 36 skipped (34.6 min). Three failures were an active-risk exemption that BA-01 made stale (fixed test-only, `233f0c8c`) and one was iam's write guard (BA-03). |
| Full Strapi suite, B2 run 2 | `233f0c8c` | 3,936 tests: 3,899 passed, 1 failed (iam's write guard), 36 skipped (34.4 min) |
| Full Strapi suite, run 3 | `e201e0c6` | **3,937 tests: 3,901 passed, 0 failed, 36 skipped (36.7 min)**. 17-19's gate had 3,874 passed. |
| Full web suite (W2) | `b9ac77d8` | 266 files, 7,292 / 7,292 (33.3 s) |
| Full web suite (G) | `643fad10` | **266 files, 7,310 / 7,310 (32.8 s)**. 17-19's gate had 7,208. |
| Playwright, targeted (E): ten specs, both projects | after E's commits | 117 passed, 0 failed, 0 flaky (14.2 min) |
| Playwright, full (E) | `78944c44` | 291 passed, 1 failed (lms's frozen `design-system-conformance.spec.ts:316`, UL-01), 0 flaky, 40 skipped (33.5 min). The five serial tests after it passed in a separate run. |
| Playwright, full (F) | `00058ac9` | **297 passed, 0 failed, 0 flaky, 40 skipped (33.5 min)**. Route bytes: `/app/risks/{documentId}` 265,670; `/app/requests/{documentId}` 291,810; `/app` 232,653; the editor 430,790. |
| `api:check`, typecheck, lint, semantic styles | each group's last commit | clean |
| `git status --short` after each group | each group's last commit | ` M .planning/workstreams/csrm/.verification-ledger.json` only |
