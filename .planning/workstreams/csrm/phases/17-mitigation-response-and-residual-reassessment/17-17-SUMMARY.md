---
phase: 17-mitigation-response-and-residual-reassessment
plan: 17
subsystem: participant-page-and-response-form
tags: [web, participant-page, responses, autosave, compare-and-set, navigation-guard, phone-sheet, refusal-copy, approved-copy, route-budget, lazy-loading, tdd]
status: complete

requires:
  - phase: 17-mitigation-response-and-residual-reassessment
    provides: "17-07's participant read (getParticipantAssessment, the masked risk list); 17-11's my_response operations; 17-15's features/responses typed layer, round panel, response dialog, participation badge and responseStageLazyBodies; 17-16's rounds read and response-items.tsx"
provides:
  - "features/responses: getMyResponse, saveMyResponse and submitMyResponse with closed parsers (MyResponseResponse in the parity inventory); saveMyResponseAction and submitMyResponseAction; family U3 (myResponseRefusal)"
  - "response-domain.ts: the draft types, draftCompletenessIssues, draftSummary, newControlKey, wireDraft, issueMessage, issueFieldId, dueDateError, progressLine and the stage notice"
  - "use-response-autosave.ts: useResponseAutosave, ResponseDraftContext and ResponseDraftScope"
  - "response-form.tsx: ResponseForm and ResponseSheet (X-37), loaded with next/dynamic from the participant view and from the editor"
  - "round-panel.tsx: RoundPanel mode=\"participant\" (§6.3, §6.4)"
  - "The stage-aware participant page, the report's not-yet-available state, the editor's analyst-participant panel"
  - "approved-copy/17-UI-SPEC.md read by the copy guard as phase17Contract; U7 in export-refusal-copy.ts"
affects: [17-18, 17-19]

actuals:
  tokens: 65000  # chars/4 over the realised diff 445160af..c74ae38a (259,908 bytes of added lines, 32 files; the verbatim 17-UI-SPEC copy is 878 of the 3,804 added lines)
  tasks: 3
  commits: 7  # three RED, three GREEN, one deviation fix; this summary and the STATE commit follow

tech-stack:
  added: []
  patterns:
    - "One response's state shared by a statically loaded panel and on-demand per-risk forms through a context the page's island provides"
    - "Compare-and-set autosave on Phase 10's useAnswerAutosave: each save carries the savedAt the last one answered; the tab remembers the latest save for Back and Forward"
    - "The view parse keeps exactly the participant facts the stage-aware page renders, and an analyst's view none"

key-files:
  created:
    - apps/csrm/src/features/responses/response-form.tsx
    - apps/csrm/src/features/responses/use-response-autosave.ts
    - apps/csrm/src/features/responses/participant-response.test.tsx
    - apps/csrm/src/lib/performance/approved-copy/17-UI-SPEC.md
  modified:
    - apps/csrm/src/features/responses/responses-schema.ts
    - apps/csrm/src/features/responses/responses-service.ts
    - apps/csrm/src/features/responses/response-actions.ts
    - apps/csrm/src/features/responses/response-domain.ts
    - apps/csrm/src/features/responses/response-refusal-copy.ts
    - apps/csrm/src/features/responses/round-panel.tsx
    - apps/csrm/src/features/assessments/released-assessment.tsx
    - apps/csrm/src/features/assessments/released-assessment-report.ts
    - apps/csrm/src/features/assessments/assessment-server-schema.ts
    - apps/csrm/src/features/assessments/assessment-editor.tsx
    - apps/csrm/app/(app)/app/assessments/[documentId]/page.tsx
    - apps/csrm/app/(app)/app/assessments/[documentId]/report/page.tsx
    - apps/csrm/app/(app)/app/review/assessments/[documentId]/page.tsx
    - apps/csrm/src/components/states/states.tsx
    - apps/csrm/src/features/ai-assistance/ai-assistance-notice.tsx
    - apps/csrm/src/features/exports/export-refusal-copy.ts
    - apps/csrm/src/lib/performance/approved-copy/README.md
    - apps/csrm/src/lib/performance/interface-copy-guard.test.ts
    - apps/csrm/src/lib/performance/zod-client-boundary.test.ts
    - docs/references/served-operations.json

key-decisions:
  - "A save revalidates nothing (Phase 10's pattern); the tab remembers the latest saved response so Back and Forward never send a stale savedAt; a submission revalidates the participant and analyst pages, the lists and Home"
  - "wireDraft sends what the contract takes (trimmed, control characters removed, empty values left out, a proposal only with its person, only permitted risks), so a save never fails for what the form holds; the form keeps every value as typed"
  - "The analyst-participant's own response is read on the server by the editor page (getMyResponse), so the editor's response scope exists from its first render"
  - "MyResponse names draft people by id only: the tab remembers names chosen and the page's people, otherwise `Name not available` (a contract gap reported, not changed)"

requirements-completed: []

duration: 50min
completed: 2026-11-07
---

# Phase 17 Plan 17: The Participant Page and the Response Form Summary

The Requestor and a risk owner now read the assessment on one page that names its stage and their part, at every stage from the gate on. In an open round they respond risk by risk: proposed mitigation controls, a proposed different risk owner and a comment, autosaved against the last savedAt, checked for completeness before a confirmation that names who will see it. An analyst who takes part responds from their own panel on the editor; the report before release says it isn't available yet; U7 reads in the export dialog.

## Performance

- **Duration:** 50 min (2026-11-07T02:27:21Z to 2026-11-07T03:17Z)
- **Tasks:** 3, each RED then GREEN, plus one deviation fix
- **Files:** 32 (4 created, 28 modified)

## Accomplishments

- **Typed layer (Task 1).** `getMyResponse`, `saveMyResponse` and `submitMyResponse` in `responses-service.ts`, with the closed `MyResponseResponse`, `ResponseDraft` and incomplete-issues parsers in `responses-schema.ts`. The three join `contractResponseParsers`, so the parity inventory checks them against the specification. `submitMyResponse` reads RESPONSE_INCOMPLETE's `details.issues` itself (the transport carries no issues). `saveMyResponseAction` and `submitMyResponseAction` validate the whole closed draft and read refusals as family U3.
- **Domain (zod-free).** `draftCompletenessIssues` (the server's `responseCompletenessIssues`, rule for rule, due date from today to five years ahead in UTC), `draftSummary` with written-out plurals, `newControlKey`, `wireDraft`, `issueMessage`, `issueFieldId`, `dueDateError`, `progressLine`, the round-open stage notice and the confirmation body.
- **Autosave (`use-response-autosave.ts`).** On Phase 10's `useAnswerAutosave`: debounced, flushed on blur, one save in flight, each with `expectedSavedAt`. RESPONSE_CHANGED stops autosave with U3's sentence and keeps every value; a transport failure shows U3's save sentence with `Try again`; a round closing mid-edit turns the response read-only with U3's line; a 404 offers `Go to My risk assessments`. The leave guard reads `Leave without saving your response?` · `Your last changes haven’t saved yet.` · `Keep editing` / `Leave page`. Submission: the browser's completeness check (the focused error summary, one link per problem moving focus to its field, no dialog), then the 480px confirmation (a full-screen sheet below 768px), `Submitting…`, the success toast and focus to the panel heading.
- **Response form (`response-form.tsx`, X-37).** From 768px the h4 `Your response` well (`risk-{id}-your-response`): each control a fieldset with §7.2's fields, hints and errors (`Existing` default; evidence required when Existing; due date when Planned, its range checked on blur), `Remove control` with the Undo toast, `Add a mitigation control` up to ten then the limit line, `Propose a different risk owner` with the X-40 picker, `Reason` and `Remove proposal`, the comment field, and §7.1's empty state. Below 768px the summary and `Respond on {risk number}`, opening `Your response: {risk number}` with `Close your response` and a footer holding the save status and `Done`. `Ctrl`/`⌘` `Enter` from any field asks to submit. Plain React text throughout; no `dangerouslySetInnerHTML`.
- **Round panel, participant form.** `RoundPanel mode="participant"` (`your-response`): open (facts, `Message from {name}`, carry-forward caption, progress, X-1 status, `Nothing to add` while the draft holds no item, `Submit response` with the X-7 hint from 768px), submitted, closed before submitting, a round closed mid-edit, and `Response rounds` once none is open.
- **Page and view (Tasks 1 and 3).** The page reads the participant detail in every stage through `loadRequestorReleasedAssessment(documentId, { beforeRelease: 'read' })` (a risk being prepared masked, controls read for the others), then, once a round has opened, `loadParticipantResponse` (`getMyResponse` and the rounds view). The view, in §6.1's order: eyebrow number, `Risk assessment`, the request title, the stage badge (`ParticipationStatusBadge`), `Your part: {part}`, the lifecycle, the stage notice with the stage's icon, the round panel, `Request summary` (the `Request` link for the Requestor only; no questionnaire, notes or attachments), `Assessment overview` with the AI notice worded per stage, `Identified risks` with `Your risk`, `Show` (`?risks=mine`) only when the viewer owns some but not all, each risk's response area and `Responses` (17-16's items, read only, loaded on demand). A legacy released assessment has no round panel or responses. Print report and Export render only once released.
- **Report (Task 3).** The loader returns `not-yet-available` when the participant detail reads and the stage is not released; `report/page.tsx` renders the shared `EmptyState` with `This report isn’t available yet` · `You can print it once the risk assessment is released.` · outline `Back to the risk assessment`. Unreadable stays the in-shell not-found. `phase19CopyModules` is unchanged.
- **U7 and decision 8.** `export-refusal-copy.ts`'s `ASSESSMENT_NOT_RELEASED` answers `This risk assessment isn’t released yet, so it can’t be exported. You can once it’s released.`, tone `warning`, `retry: false`. `approved-copy/17-UI-SPEC.md` is a byte-identical `cp` of the phase record; its README row (`5a3c94bf`, 2026-10-04) and sentence; the guard reads it as `phase17Contract` into `phase19Approved`, nothing else in the guard changed.
- **Analyst who takes part (§5.3).** The editor page reads `getMyResponse` on the server when `viewerParticipation.parts` is non-empty and a round has opened; the editor renders the participant round panel after the analyst panel and `Your response` on each risk the analyst may respond on (the form loaded with `next/dynamic` from the editor), inside the same response scope; any other analyst sees neither.
- **Zod walk.** `responseStageLazyBodies` gains `response-form.tsx` from `released-assessment.tsx` and from `assessment-editor.tsx` (the plan's two), and `response-items.tsx` from `released-assessment.tsx`; each passes the three checks.

## Route budget (decision 9)

Task 3's verify, Playwright desktop, measured since T0 (`$S/17-17-T3b.log`):

```
ROUTE_BYTES /app/risks/{documentId} as the Security Analyst: 265545
ROUTE_BYTES /app/requests/{documentId} as the Requestor: 291619
ROUTE_BYTES /app as the Requestor: 232539
ROUTE_BYTES /app/review/assessments/{documentId} as the Security Analyst: 428318
```

- The editor: 428,318 bytes, +17,178 over its 411,140-byte baseline of 2026-10-25 and 31,682 under its 460,000-byte override (82 bytes under 17-16's 428,400).
- `/app/requests/{documentId}`: 291,619 (headroom 3,381; 17-16 measured 292,665). `/app/risks/{documentId}` 265,545, `/app` 232,539.
- The participant page `/app/assessments/{documentId}` stays outside the key routes. D-72 is met there by its server render (every read on the server) and the on-demand client form (`response-form.tsx` and `response-items.tsx` load through `next/dynamic` only where the viewer responds or a response is submitted).
- `PERFORMANCE_BUDGETS` and `ROUTE_BUDGET_OVERRIDES` unchanged.

## For the pilot to pass to lms

- `apps/csrm/app/globals.css`: unchanged.
- `docs/references/served-operations.json`: `webCallers` only. `src/features/responses/responses-service.ts` is now the web caller of `response-rounds/get-my-response`, `response-rounds/save-my-response` and `response-rounds/submit-my-response` (three rows gain the key), plus `generatedAt`.

## Task Commits

1. **Task 1 (tracer), RED:** `cc03b32f` test(17-17): expect a participant to respond on their risk
2. **Task 1, GREEN:** `947b26f5` feat(17-17): let participants respond on their risks
3. **Task 2, RED:** `84805031` test(17-17): expect the response form's full rules
4. **Task 2, GREEN:** `fc511cfb` feat(17-17): complete the response form with no lost input
5. **Task 3, RED:** `40480227` test(17-17): expect every stage and reader on the participant page
6. **Task 3, GREEN:** `3dad32df` feat(17-17): show the participant page in every stage
7. **Deviation fix:** `c74ae38a` fix(17-17): keep the lifecycle on the participant page (deviation, Rule 1)

## Verification

| Check | Result | Log |
| --- | --- | --- |
| Task 1 RED | 19 new cases failed, 40 passed (tsc not run; vitest) | `$S/17-17-T1-red.log` |
| Task 1 verify | exit 0: vitest 29 files, 1,432 passed, 0 failed (19.7 s); typecheck, style check and lint clean | `$S/17-17-T1.log` |
| Task 1 tracer gate | the verify passed end to end on the GREEN content; expansion followed (autonomous plan, auto mode off; 17-12 to 17-16's precedent) | same |
| Task 2 RED | 2 of 14 new cases failed (249 passed); see deviation 2 | `$S/17-17-T2-red.log` |
| Task 2 verify | exit 0: vitest 10 files, 696 passed, 0 failed (6.0 s); typecheck, style check and lint clean | `$S/17-17-T2.log` |
| Task 3 RED | 3 of 10 new cases failed (214 passed); see deviation 2 | `$S/17-17-T3-red.log` |
| `served-operations:write` | 13 tests: 12 passed, 0 failed, 1 skipped (`SERVED_OPERATIONS_WRITTEN`), 16.4 s | `$S/17-17-served-ops.log` |
| Task 3 verify, run 1 | exit 1: vitest 174 files, 4,907 passed (26.6 s); Playwright 24 passed, 1 failed (3.8 min): the lifecycle region (deviation 7) | `$S/17-17-T3.log` |
| Task 3 verify, run 2 (after `c74ae38a`) | exit 0: `cmp` identical; vitest 174 files, 4,907 passed, 0 failed (25.9 s); typecheck, style check, lint clean; Playwright `accessibility.spec.ts` and `performance.spec.ts` desktop 25 passed, 0 failed, 0 flaky (3.6 min); four `ROUTE_BYTES` lines without `HEADROOM_FAIL`; clean tree | `$S/17-17-T3b.log` |
| Key links | `verify key-links`: 3 of 3 verified (the page reaches `getMyResponse` through the shared loader's `loadParticipantResponse`) | — |
| Acceptance greps | every string the plan names is present; `export-refusal-copy.ts` no longer holds Phase 19's sentence; `phase19CopyModules` unchanged; `git grep dangerouslySetInnerHTML` in `features/responses` prints only 17-16's test assertion (`analyst-responses.test.tsx:165`) | — |

The Strapi suite was not run: this plan changes no Strapi source, specification or catalogue.

## Deviations from Plan

1. **[Worker note 1, B-1] Family U3 lives in `response-refusal-copy.ts`.** The plan put it in `refusal-copy.ts` (Task 2). The Requestor's request page loads `refusal-copy.ts`, so U3 (`myResponseRefusal`) sits beside U1, U2 and U4 in `apps/csrm/src/features/responses/response-refusal-copy.ts`, and a B-1 test in `refusal-copy.test.ts` keeps its sentences out of `refusal-copy.ts`. The acceptance "`refusal-copy.ts` contains `RESPONSE_CHANGED` and `RESPONSE_NOT_PERMITTED` entries with §13's copy" reads, for this plan, "`response-refusal-copy.ts` does". U3 landed in Task 1's GREEN, because the actions needed it.
2. **[TDD sequencing] Task 1's GREEN built the shared modules whole.** The response form, its autosave and the participant view are one shared state, so Task 1's GREEN delivered most of Task 2's rules (both statuses, the owner proposal, the limit, removal with Undo, the phone sheet, the failed save, two tabs, the guard, carry-forward) and Task 3's view cases (stage notices, request summary, `Show`, legacy reads, `Response rounds`). Task 2's RED therefore failed on 2 of its 14 new cases (a round closing mid-edit; the 404's way out) and Task 3's on 3 of 10 (U7 in the export dialog; the report before release; the analyst who takes part). Every new case passes after its GREEN.
3. **[Rule 3] The view parse keeps the participant facts.** `assessment-server-schema.ts`'s `releasedAssessmentDetailForActorSchema` now keeps, for a participant only, `participation` (`parts`, `ownRiskIds`, `requestorName`, `request`, `responseRound`): the facts the stage-aware page renders (D10's "exactly what the view renders"). `assessment-service.test.ts` pins the new key list and that an analyst's view carries none.
4. **[Rule 3] Files outside the plan's list.** `states.tsx` (`EmptyState` takes an optional `title`, the report state's own heading); `ai-assistance-notice.tsx` (`beforeRelease` wording, §6.1 item 5); the editor page (`review/assessments/[documentId]/page.tsx`) reads the analyst-participant's response, with optional chaining so a Phase 16 test fixture without Phase 17's fields still renders; tests in `assessment-service.test.ts`, `assessment-report.test.tsx` (the report before release) and `assessment-editor.test.tsx` (the analyst who takes part); `released-assessment.test.tsx` mocks the response stage's Server Actions the view now reaches.
5. **[Design] `readMyResponseAction` removed.** Task 1 added it for the editor; Task 3 reads the analyst-participant's response on the server instead (no remount when the read arrives), so the action and its one test went in `3dad32df`.
6. **[Test correction, Task 1 GREEN] Autosave saves more than once.** The tracer case expected one save; the autosave legitimately saved twice (title, then owner), the second carrying the first's savedAt. The case now pins compare-and-set across saves. `forgetSavedResponses` resets the tab's saved-response record between cases.
7. **[Rule 1] The lifecycle stepper (`c74ae38a`).** The stage-aware view first left out `AssessmentLifecycleStepper`, which the Requestor's released page has shown since Phase 6.9; `accessibility.spec.ts` ("phase 06.9 assessment lifecycle detail surfaces") failed. It renders under the header again; run 2 passed.
8. **[Tooling] Generated Strapi types.** Both Playwright boots rewrote `apps/backend/types/generated/contentTypes.d.ts` with +198 −0, Phase 17's three types and the gate pair only (checked with `git diff --stat` and `git diff`); restored with `git checkout --` each time, never staged. `served-operations:write` left it unchanged.

## Executor decisions, pending the pilot's confirmation

1. **Saves and revalidation.** A save revalidates nothing (Phase 10's autosave pattern); the tab remembers the latest saved response so a Back or Forward page seeds from it and its next save never reads as another tab's. A submission revalidates `/app/assessments/{id}`, `/app/review/assessments/{id}`, both lists and `/app`.
2. **What a save sends (`wireDraft`).** Trimmed text, control characters removed (a title's line breaks become spaces), empty values left out, a proposed owner only with a person, and only the risks the person may respond on, so a save never fails for what the form holds. The form keeps every value as typed. Text limits are `maxLength` attributes, so §7.2's `Keep the title to 200 characters or fewer.` never needs to show.
3. **A new control starts `Existing`** (§7.2 names no default).
4. **Derived copy (raised for approval).** `Give a reason for proposing a different risk owner.` (§7.1 marks the reason required but words no error); the confirmation body with no other participant, `You can’t change it in this round once it’s submitted. The Security Analyst will see it.`; U3 rows the family does not list: a 400 reads `We couldn’t save your response. Your changes are kept here.` (blocked, so autosave never loops), a 403 without a listed reason reads NOT_A_PARTICIPANT's sentence, another 409 reads U2's `This can’t be done in the assessment’s current state.`; `Message to participants` (§4.1's) when the round has no named opener; `Name not available` (17-15's precedent) for a person the page cannot name; `Refresh page` (X-1's label) after a round closes mid-edit.
5. **Read-only states.** After submission the risk shows no response area (its `Responses` holds the submitted items; the panel says why). After a close, an unsubmitted draft reads only with U3's line, while the stage is `with-security-analyst`.
6. **`Response rounds`.** The latest round's status is the viewer's own `MyResponse.status`; an earlier round's is `Submitted` when its responses include the viewer (by their own risks' owner id, or the Requestor's part when they own none), else `Not submitted`.
7. **Header layout.** The stage badge takes the header's status slot (where Phase 19's assessment badge sat), the number is the eyebrow above, `Your part` and the lifecycle below.
8. **`Show` in the address.** `history.replaceState` keeps `?risks=mine` without a new server read; the page reads it on load.
9. **A third lazy body.** `response-items.tsx` loads with `next/dynamic` from the participant view too, with its own `responseStageLazyBodies` entry.
10. **Loading.** The participant page's on-demand areas show skeleton fields after 300ms (§15); the editor's loader matches its siblings (immediate).
11. **The analyst-participant's own response** is a server read on the editor page, not a client action (deviation 5).

## Contract gap reported (not changed)

`MyResponse` (and `ResponseDraft`) serve a draft's control owners and proposed owner by `documentId` only. A person chosen in this tab, or one the page already shows, reads by name; one chosen in another session reads `Name not available` until chosen again. Serving display names beside the draft would need a contract change, which this plan does not cover (rules, stop item 1), so it is reported here for a later plan.

## Line and identifier drift

- `use-answer-autosave.ts`'s `useAnswerAutosave` at `:74` and `save-status.tsx`'s `SaveStatus` as cited; `navigation-guard.tsx`'s `NavigationGuardProvider` at `:109` and `useNavigationGuard` at `:219`. `useLeaveGuard` (`:227`) is the registration the plan's "drives the navigation guard" needed.
- `released-assessment-report.ts`: `readReleasedAssessment` and `loadRequestorReleasedAssessment` moved (17-07); located by identifier. `getReleasedAssessment` is `getParticipantAssessment` since 17-07.
- `export-refusal-copy.ts`'s `ASSESSMENT_NOT_RELEASED` branch at `:78-80` as cited; its test at `:32-38` as cited.
- `interface-copy-guard.test.ts` at 17-16's HEAD: the contracts at `:719-721`, `phase19CopyModules` from `:724`, `phase19Approved` at `:791` (cited `:716-719`, `:722-747`, `:789`); `phase17Contract` now sits beside `phase19Contract`.
- `zod-client-boundary.test.ts`: the participant page's route at `:135`; `responseStageLazyBodies` at `:593`.

## Open items (brief)

- **The assignment-offer gap:** untouched; this plan changes none of that code.
- **Assessment-level AI values:** this plan adds or changes no AI path; the participant page renders what the participant read serves and never derives AI state.
- **Two contract texts:** untouched.
- **Item 2b (the AI read's reasons):** does not reach the participant page.

## Known Stubs

None. `noControlOptions` in `released-assessment.tsx` is the decision options `ResponseItems` requires but never uses for a participant (`decide={false}`).

## Threat Flags

None beyond the plan's register: T-17-49 (the page and the report answer not-found for every non-reader), T-17-50 (plain text, no `dangerouslySetInnerHTML`), T-17-51 (compare-and-set, RESPONSE_CHANGED stops autosave, values kept, the guard).

## Self-Check: PASSED

- Created files exist: `response-form.tsx`, `use-response-autosave.ts`, `participant-response.test.tsx`, `approved-copy/17-UI-SPEC.md`.
- Commits exist: `cc03b32f`, `947b26f5`, `84805031`, `fc511cfb`, `40480227`, `3dad32df`, `c74ae38a`.
