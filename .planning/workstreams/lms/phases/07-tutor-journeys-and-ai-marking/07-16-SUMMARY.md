---
phase: 07-tutor-journeys-and-ai-marking
plan: "16"
workstream: lms
status: complete
requirements: [TUT-02, TUT-03, TUT-04]
tasks_completed: 3
---

# Plan 07-16 execution summary

The marking workspace now has the "AI suggestions" section from the UI-SPEC: an explicit request or retry through the approved contract, safe status checks every five seconds while visible, and three separately confirmed, locally undoable adoptions. Nothing in it saves, publishes or releases; manual marking stays usable in every suggestion state.

## Delivered

- **Typed boundary (`marking-schema.ts`, `marking-service.ts`, `marking-actions.ts`):** strict four-field job summary with the five actual statuses; `requestFeedback` sends exactly `{ data: {} }` or `{ data: { retryOfJobId } }` and distinguishes 202 (new intent) from 200 (reconciled) before the shared failure mapping (which would treat 202 as unavailable); 409 is a conflict, 503 unavailable. `feedbackStatus` is a GET of the latest summary only. Both re-admit the Tutor before and after the call and require the exact FunctionAPI operations. `controls` reports `suggest` alongside publish and reset.
- **`feedback-state.ts`:** not requested, request pending, pending, processing, completed, cancelled, dead-letter, unavailable, inconsistent and status error, from the safe summary only. Unknown statuses, missing fields or a terminal/active `completedAt` mismatch fail closed as inconsistent. Suggestions become adoptable only when all three drafts are present, non-blank and the rubric is complete and valid against the exact tiers; a completed job with partial output is withheld. A new intent hides older suggestions and bumps an epoch so late responses are ignored; reset or refusal clears everything. Terminal work is retried only through its own current job id.
- **`feedback-polling.ts`:** single-flight poller (5 s, schedules only after settlement, no catch-up burst), paused by Pause updates and by a hidden tab, halted on terminal/null/refusal/error, stopped on unmount.
- **`feedback-controls.tsx`:** the separate section with the permanent advisory help, UI-SPEC copy per state, Request / Retry / Check / Pause / Resume, three labelled suggestion sections with "Adopt feedback into editor", "Adopt correction into editor" and "Adopt rubric selections", the A04 replacement confirmation (showing current and suggested values, "Keep current …" focused by default) and A05 "Suggestion adopted — changes not saved." with Undo adoption.
- **`marking-state.ts`:** `adoptSuggestion` replaces only its field or the complete tier set in the local draft (dirty, never saved); `undoAdoption` restores only that target while no later edit or save superseded it; `advisoryOnlyRevision` recognises a newer revision that changed nothing but advisory drafts.
- **`marking-workspace.tsx`:** wires the above. Status is read only once the suggestion capability is confirmed; reads never enqueue. Completion triggers one detail read, then a status re-read to confirm the same completed job, before suggestions show. When that reread proves only advisory fields changed, the base revision moves forward and the local draft is untouched, so the next save does not conflict; any reviewed, release or context change keeps the existing explicit comparison. Polling pauses during publish/reset; reset clears suggestions; access loss stops polling and clears them.

## Decisions

- A refused or not-found **status read** closes suggestions ("unavailable") instead of masking the whole workspace. Without this, a Tutor lacking only the suggestion grant would lose manual marking. Detail, save, publish and reset keep their own refusal handling, which still masks on revocation. A refused **request** still masks (the button is offered only with the capability, so a 403 there means access changed).
- The completion rebase (`advisoryOnlyRevision`) is deliberately narrower than `sameMarkingContext`, which also accepts a revision with `markedAt`; it requires identical reviewed fields, markedAt, score, context and an unreleased row.
- Undo is offered until any later local edit or a save; it does not track per-field history beyond the last adoption.

## Changed paths

`apps/lms/src/features/marking/marking-schema.ts`, `marking-service.ts`, `marking-actions.ts`, `marking-state.ts`, `marking-workspace.tsx`, `feedback-state.ts`, `feedback-polling.ts`, `feedback-controls.tsx` and their tests (`feedback-state.test.ts`, `feedback-polling.test.ts`, `feedback-controls.test.tsx`, `marking-state.test.ts`, `marking-actions.test.ts`, `marking-workspace.test.tsx`), `apps/lms/e2e/tutor-marking.spec.ts`. No backend change. Two existing tests were updated for intended behaviour: the controls shape now includes `suggest`, and the placeholder "Suggestions are unavailable" copy is replaced by the real section.

## Validation (targeted)

Host macOS, 2026-11-14. Approvals of the queue, request, runner, provider and completion records verified.

| Check | Result |
| --- | --- |
| LMS `typecheck` and `lint` (semantic styles) | Pass, 0 violations |
| Marking units (`src/features/marking`) | 335/335 |
| `vitest related` on every changed source file (includes released-feedback reader tests) | 45 files, 885/885 |
| `tutor-marking.spec.ts --grep 'suggestion\|adopt\|poll'`, fixture OIDC mode | 6/6 (3 journeys × desktop and mobile); first run found the save conflict after completion, fixed by `advisoryOnlyRevision` |
| Whole `tutor-marking.spec.ts`, EdBright and BProton | 66/66 per theme (one existing assertion updated for the replaced placeholder) |
| CSRM `typecheck`; CSRM transport units (`server-client`, `server-client-oidc`) | Pass; 98/98 (run at the 07-15 tree; 07-16 does not touch CSRM) |

Fixture journeys are synthetic contract evidence; the real-Strapi Tutor journey is 07-17's. No backend suite runs for 07-16 (no backend change).
