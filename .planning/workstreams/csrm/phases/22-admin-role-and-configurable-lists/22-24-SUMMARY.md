---
phase: 22-admin-role-and-configurable-lists
plan: 24
subsystem: web
status: complete
tags: [nextjs, generation, manual-start, ai-provenance, refusals, risk-table, questionnaire, contract, playwright]

requires:
  - phase: 22-14
    provides: "start_questionnaire_without_ai and start_assessment_without_ai (201 ManualQuestionnaireStartResponse and ManualAssessmentStartResponse), MANUAL_START_NOT_AVAILABLE with details.because, and the four closed reasons on generate assessment's and retry's 409s"
  - phase: 22-15
    provides: "aiPolicy.manualStart.{questionnaire,assessmentDraft} (ManualStartState), generation.manualStart (ManualStartFact), startedWithoutAi and the lifecycle's Questionnaire started step"
provides:
  - "ManualStart (src/features/generation/manual-start.tsx): Start without AI from the served state, on the questionnaire card and the draft card"
  - "startQuestionnaireWithoutAi / startAssessmentWithoutAi (service, parity-registered) and their Server Actions"
  - "The analyst's provenance header's manual variant (X-80) and the first-use states of an empty questionnaire and an empty started draft"
  - "Family AA4 (manualStartRefusal) and the draft card's four served reasons with Refresh page (assessmentDraftRefusalRefreshes)"
  - "Every AI policy refusal and job-failure line points to the Admin's AI data policy (ruling 27)"
affects: [22-25]

actuals:
  tasks: 3
  commits: 6

tech-stack:
  added: []
  patterns:
    - "A start control renders only from the served state; a blocked refusal closes the confirmation and stays in the card, a retryable one stays in the confirmation"

key-files:
  created:
    - apps/csrm/src/features/generation/manual-start.tsx
    - apps/csrm/src/features/generation/manual-start.test.tsx
  modified:
    - apps/csrm/src/features/assessments/assessment-service.ts
    - apps/csrm/src/features/assessments/assessment-actions.ts
    - apps/csrm/src/lib/api/transport/server-client.ts
    - apps/csrm/src/features/assessments/questionnaire-generation-job.tsx
    - apps/csrm/src/features/assessments/assessment-draft-job.tsx
    - apps/csrm/src/features/questionnaires/questionnaire-governance.tsx
    - apps/csrm/src/features/ai-assistance/ai-provenance-domain.ts
    - apps/csrm/src/features/ai-assistance/ai-provenance-header.tsx
    - apps/csrm/src/features/ai-assistance/ai-assistance-domain.ts
    - apps/csrm/src/features/risk-table/risk-table.tsx
    - apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx
    - apps/csrm/src/lib/api/refusal-copy.ts
    - docs/references/served-operations.json
    - apps/csrm/src/features/contract-response-parity.test.ts
    - apps/csrm/src/features/requests/request-lifecycle-stepper.test.tsx
    - apps/csrm/src/features/questionnaires/questionnaire-governance.test.tsx
    - apps/csrm/src/features/assessments/questionnaire-generation-job.test.tsx
    - apps/csrm/src/features/assessments/assessment-review-workflow.test.tsx
    - apps/csrm/src/features/ai-assistance/ai-provenance-domain.test.ts
    - apps/csrm/src/features/ai-assistance/ai-provenance-header.test.tsx
    - apps/csrm/src/features/ai-assistance/ai-assistance-domain.test.ts
    - apps/csrm/src/features/risk-table/risk-table-saving.test.tsx
    - apps/csrm/src/lib/api/refusal-copy.test.ts
    - apps/csrm/src/features/attachments/files-section.test.tsx
    - apps/csrm/src/features/attachments/attachments-actions.test.ts
    - apps/csrm/src/features/questionnaire-ai/questionnaire-ai-refusal-copy.test.ts

key-decisions:
  - "ManualStart takes {kind, policy, recordId, state}: the record id is the request for a questionnaire and the questionnaire for a draft, and the policy supplies the classification and limit for the confirmation's reason sentence."
  - "ManualStart shows only while its card has no job or a failed one; a queued, running or completed job is the card's news first."
  - "A draft started without AI opens on its Risks route, where the first risk is added."
  - "The analyst's header builders return the manual variant for a record started without AI (22-15 returned null); the AI review part follows X-11 once a confirmed AI proposal brought a run in."

requirements-completed: []

completed: 2026-12-12
---

# Phase 22 Plan 24: Starting a questionnaire or draft without AI, the manual provenance header, AA4, and the Admin's AI data policy in every policy refusal Summary

**The assigned Security Analyst can now start a questionnaire or an assessment draft without AI when generation is refused or a run failed. The confirmation states the served reason, the new record opens empty with a first-use state, and the analyst's header says who started it, when and why, with no AI marker. A refused start reads family AA4. The draft card's four served refusal reasons gain their sentences and `Refresh page`, and every AI policy refusal now says the Admin sets the limit in the AI data policy (G-20; D-22, D-23; X-80; rulings 17, 27).**

- **ManualStart (`src/features/generation/manual-start.tsx`, client, zod-free).**
  - **When it shows.** It renders only when the served `ManualStartState` is `available` with a reason. The viewer who may start sees the `Start without AI` outline pill with `PenLine`. A failed or interrupted run's card first reads `Or start without AI and {write the questionnaire | write the draft} yourself.`; a policy reason shows the pill under the policy alert with no extra line.
  - **Other analysts.** `NOT_ASSIGNED_ANALYST` reads `{name}, the assigned Security Analyst, can start it without AI.`; `REQUEST_UNASSIGNED` and `OWN_REQUEST` read their lines, with no pill.
  - **Confirmation.** `Start the {questionnaire | assessment draft} without AI?`, the served reason's sentence, then the body. Confirm calls the Server Action and waits. Success pushes the new record (`/app/review/questionnaires/{id}` or `/app/review/assessments/{id}/risks`) and toasts `Started the questionnaire without AI. Add the first question.` or `Started the assessment draft without AI. Add the first risk.`.
  - **Refusals (AA4).** A blocked refusal closes the confirmation and shows its sentence in the card, with `Refresh page` where AA4 offers it. A refusal that never reached Strapi stays in the confirmation: `We couldn’t start it without AI. Try again.`.
- **Service and actions.** `startQuestionnaireWithoutAi(requestId)` and `startAssessmentWithoutAi(questionnaireId)` POST `{}` and parse their 201 components; both are registered in the parity test (the questionnaire's `documentId` and `questionnaireNumber` narrowed deliberately). `TransportError.manualStartBecause` carries the 409's `details.because`. The actions revalidate the request's or questionnaire's pages and return the new record's href.
- **The cards.** The questionnaire card (Task 1) and the draft card (Task 2) render `ManualStart` after the policy alert or the failed run's retry. The draft card's start and retry alerts add `Refresh page` for exactly `QUESTIONNAIRE_NOT_SUBMITTED`, `ASSESSMENT_STARTED`, `REQUEST_NOT_ELIGIBLE` and `ASSESSMENT_DRAFT_IN_PROGRESS`.
- **First-use states (§11.2).** An empty questionnaire's editor reads `No questions yet` · `Add the questions the Requestor will answer.` under `Add question`. A draft started without AI reads `No risks yet` · `Add the risks this assessment covers.` with `Add row`; every other empty draft keeps `Add a row, paste from Excel or import a file.`. The Risks page passes `startedWithoutAi` from the served `generation.manualStart`.
- **Header (X-80; §11.3).** `Started without AI by {name} · {instant}` with a 14px `PenLine`, then `Reason: {sentence}` in `--text-caption` / `--color-text-secondary`. No `Sparkles`, provider, run sheet or AI count shows until a confirmed AI proposal brings a run into the record; then X-11's counts and open proposals follow. The Requestor's views are unchanged.
- **Copy (refusal-copy.ts, ai-assistance-domain.ts).** `assessmentDraft` gains `REQUEST_NOT_ELIGIBLE` and `ASSESSMENT_DRAFT_IN_PROGRESS`; its comment now names 22-14's four reasons. `aiPolicyRefusalCopy`'s three lines, Phase 14's two ceiling inclusion lines and its not-configured line, and the two policy job-failure lines end ` The Admin sets this limit in the AI data policy.`; `CONTEXT_TOO_LARGE` keeps ` Contact your administrator.`, and the other contact lines are unchanged (14 remain in `refusal-copy.ts`).

## Task Commits

1. Task 1:
   - `252b46e91` test(22-24): pin starting a questionnaire without AI from its card
   - `0ddb05ddc` feat(22-24): let the assigned analyst start a questionnaire without AI
2. Task 2:
   - `d05d50b09` test(22-24): pin the draft start, the manual header, AA4 and the start reasons
   - `b2f05193c` feat(22-24): start drafts without AI and say so in the analyst's header
3. Task 3:
   - `2a2d6c6c8` test(22-24): expect the Admin's AI data policy in every AI policy refusal
   - `efb4476a1` feat(22-24): point AI policy refusals to the Admin's AI data policy

| RED commit | Failed |
| --- | --- |
| Task 1 (`252b46e91`) | 5 of 558 (manual-start.test.tsx could not import; 3 card tests; the parity registration; the editor's empty state). The stepper's two started-step tests passed, as the plan expected |
| Task 2 (`d05d50b09`) | 29 of the run (6 of 27 files) |
| Task 3 (`2a2d6c6c8`) | 31 of 672 (7 of 7 files) |

## Verification

| Run | Result | Counts |
| --- | --- | --- |
| `served-operations:write` (before `0ddb05ddc`) | EXIT=0 | `generatedAt` and `webCallers` (`assessment-service.ts`) on the two start operations; `lms` unchanged; committed |
| Task 1 verify (`0ddb05ddc`) | EXIT=0 | Vitest 570/570 (5 files); typecheck, style (0 violations), lint; greps; budgets unchanged; grading build, tests tsconfig, served-operations 16/16; Playwright performance 36/36; 29 ROUTE_BYTES within limits; clean tree |
| Task 2 verify (`b2f05193c`) | EXIT=0 | Vitest 1,270/1,270 (26 files); typecheck, style, lint; copy and retired-name greps; budgets unchanged; Playwright performance 36/36; 29 ROUTE_BYTES within limits; clean tree |
| Task 3 full web suite (before `efb4476a1`) | pass | 379 files, 11,071 tests |
| Task 3 verify (`efb4476a1`) | EXIT=0 | Vitest 2,520/2,520 (65 files); full web suite 379 files, 11,071 tests; typecheck, style, lint; policy-copy greps (no AI provider line with the contact sentence; `CONTEXT_TOO_LARGE` keeps it; 14 contact lines remain in `refusal-copy.ts`); approved copy equal to the phase record; form 17 (`lms-fixed-inputs`, `e2e-helpers` at `PHASE_22_GATE`); budgets unchanged; Playwright performance 36/36; 29 ROUTE_BYTES within limits; full run `E2E expected=393 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (55.8 min); clean tree |

No content type, LMS-owned file, gate, approved copy or Strapi file changed. `PHASE_22_GATE` did not move.

## Route bytes (E-1, form 14)

E-1 "before" figures are the previous verify's, measured on identical route source: Task 2's before is Task 1's verify at `0ddb05ddc` (the last GREEN before Task 2's RED, which cannot build because `next build` type-checks tests); Task 3's before is Task 2's verify at `b2f05193c`.

| `/app` | Task 1 verify (`0ddb05ddc`) | Task 2 verify (`b2f05193c`) | Task 3 verify (`efb4476a1`) |
| --- | --- | --- | --- |
| Requestor | 240,858 | 240,860 | 240,860 |
| Security Analyst | 240,858 | 240,860 | 240,860 |
| Admin | 240,858 | 240,860 | 240,860 |

- **Within limits.** All 29 routes are within their limits at every verify, with no `HEADROOM_FAIL` or `FLOOR_STOP`. No budget or override changed.
- **Task 2 (Task 1 to Task 2 verify).** Routes that import `refusal-copy.ts` or the generation cards grow: `/app/review/assessments/{documentId}` +694 (415,339 to 416,033), `/app/my-risks/{documentId}` +515, `/app/requests/{documentId}` +447, `/app/admin/shared-views` +293, `/app/admin/divisions` +60. Every other route moves by 24 bytes or less.
- **Task 3 (Task 2 to Task 3 verify).** Only `/app/review/assessments/{documentId}` moves by more than 50 bytes: +58, to 416,091, which is 43,909 under its 460,000 limit.

## Deviations from Plan

1. ⚑ **ManualStart's props** are `{kind, policy, recordId, state}`, not the plan's `{kind, state, requestNumber}`: the draft start is keyed by the questionnaire, and the confirmation's ceiling sentence needs the served classification and limit.
2. ⚑ **ManualStart shows only with no job or a failed one** on its card; a queued, running or completed job's state comes first.
3. ⚑ **The draft start opens `/app/review/assessments/{id}/risks`**, where the first risk is added (the toast asks for it).
4. ⚑ **`REQUEST_UNASSIGNED`'s `Pick up`** is the page's existing assignment control (13); ManualStart adds no second button.
5. ⚑ **`OWN_REQUEST`'s other-analyst line** in the card uses family K's sentence (`A Security Analyst can’t pick up or assign a request they raised. Another Security Analyst picks it up.`); the refused start itself reads AA4's.
6. ⚑ **A blocked AA4 refusal closes the confirmation** and stays in the card as an alert; only a retryable failure stays in the dialog. `ConfirmDialog` is used in controlled mode for this.
7. ⚑ **`RefreshPageButton`** lives in `manual-start.tsx` and the draft card reuses it.
8. ⚑ **The header builders** now return the manual variant for a record started without AI; 22-15's two "builds no AI header" tests in `ai-provenance-domain.test.ts` became manual-variant tests, with one more for a started draft that later gains AI proposals.
9. ⚑ **Files outside the plan's lists:** `server-client.ts` (the 409's `because`), `ai-provenance-domain.ts` and its test (`manualStartReasonSentence`; the builders), the Risks `page.tsx` (the `startedWithoutAi` prop), and `assessment-review-workflow.test.tsx` in Task 2 (the draft card's tests live there).
10. ⚑ **Two test corrections inside GREEN commits.** Task 2: the retry refusal test found the failed run's own alert first; it now finds `Draft generation couldn’t start`'s alert. Task 3: the RED missed two `toHaveTextContent('Contact your administrator.')` assertions in the policy-alert tests (questionnaire card and draft card); they now expect the new sentence and not the old.
11. ⚑ **Copy not in the UI-SPEC** (new, following its patterns):
    - the header region's accessible name `How this record started`, and `Started without AI · {instant}` when the starter is no longer served;
    - reason sentences: `AI generation isn’t available: this request’s information is classified above the limit the AI provider is approved for.` (no limit served) and `AI generation isn’t available: this request holds more information than CSRM can send to the AI at once.` (`CONTEXT_TOO_LARGE`);
    - `Starting without AI…` (pending) and `We couldn’t start it without AI. Try again.` (retryable);
    - AA4 fallbacks: `Only the assigned Security Analyst can start this without AI.` (no name), `This can’t be started without AI in the request’s current state. Refresh the page to see where it is.` (no `because`, or another 400/409), `You can’t start this without AI.` (403), `This request is no longer available.` / `This questionnaire is no longer available.` (404); generation's lifecycle reasons on a manual start read the generation families' sentences with `Refresh page`.

## Not done

Nothing in the plan. STATE.md and ROADMAP.md are the pilot's.
