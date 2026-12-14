---
phase: 16-student-clarity
plan: "10"
requirements: [STU-18, STU-21, STU-23, STU-25]
status: complete
---

# 16-10 summary: one result and trustworthy timed submission

Start revision `74c31f4c`. `apps/lms` only; it consumes approved item 5 (the self-contained own result and the submit origin) and item 6's guarantee (submit adds missed questions). No backend, contract, generated client, shared package or dependency change.

## What changed

- **Result service (`result-service.ts`).** The own result is one GET of `/online_tests/{testId}/result`; the player definition GET and its grant are no longer prerequisites. The response must carry the approved `definition` (this test's, with at least one question), `subjectLevel` and `submissionOrigin`, or the result is unavailable (`resultResponseSchema` in `test-schema.ts`). The submit acknowledgement has its own schema (`submitResponseSchema`), because the backend's submit response carries no definition. Submit sends the caller's origin and validates it before any request; reconciliation after a lost or refused response is unchanged and reads only the result.
- **Result model (`result-schema.ts`).** Earned points are the sum of every question's stored `pointsAwarded`, and the maximum the sum of authored question points; a missing value, or a zero or unknown maximum, gives "Marks unavailable" (C17). The percentage is the stored `score` (a percentage, from the grading package) and is unavailable on its own (C18); neither is derived from the other. Fractions are kept to two decimal places (the integer writing helper is not reused). Each question has an outcome from stored evidence only: Right, Wrong, Unanswered (a stored empty answer) or "Answer result unavailable". Topics are the distinct named knowledge points of stored `isCorrect === false` answers, linked with the result's own verified subject and level through `practiceHref`; an unnamed topic, or a result without a verified subject, is "Topic details unavailable" (C23), never a raw code.
- **Result page (`result-view.tsx`).** Breadcrumb Online tests › Result, with no crumb into the closed player and no Result/Analysis toggle. Summary first: subject and level, a Submitted badge, the submitted time, and "3 out of 5 (60%)" (or each unavailable label). "Time ran out. Your answers were submitted." appears only for a stored `TIMER_EXPIRED` origin (C19). Then Practise these (topic links, C20 with Choose a subject when there are none), then Your answers: each question header shows its number, outcome (icon and text) and points; its prompt, options, passage, images, your answer, the correct answer and the explanation (or C22) are in a `SecondaryDetails` disclosure, closed below 768px.
- **`/tests/[testId]/analysis`** admits the own result first (refusal is the uniform 404 before anything streams), then redirects to the result.
- **Optional repair (`practice-action.tsx`).** "Add missed questions" is offered only when there are wrong or unanswered answers, explains that submitting already adds them, and claims success ("Your missed questions are ready to practise.") only after the acknowledged POST; a failure reads "We couldn't prepare your practice questions. Please try again." with "Retry practice questions". The result read never writes.
- **Timer and submit (`timer.ts`, `submit-state.ts`, `test-player.tsx`, `test-actions.ts`).** Only the timer path (and its retry) sends `TIMER_EXPIRED`; the confirmed submit sends `EXPLICIT`; the server decides. The Student test warns once when crossing min(5 minutes, a quarter of the duration) — a two-minute test warns at 30 seconds — and never on arrival. An unconfirmed submit reads "We couldn't confirm your submission. Try again to check it." and offers "Retry submission" for the same attempt. An acknowledged submit (and repair) calls `revalidatePath('/', 'layout')`, so this browser's tests, class, dashboard, To do, result, practice and mastery views read fresh on their next visit; nothing is cached across users.

## Deviations

- **No `phase16-result-fixtures.ts`.** The shared Student stand-in gained the `result-closed` and `result-no-topics` scenarios (a closed test whose player definition is refused, fractional points, a wrong and an unanswered answer, one named and one unnamed topic, a stored `TIMER_EXPIRED` origin), and its result carries the approved definition, subject-level and stored origin.
- **Exam links keep their two warnings.** The exam-link player shares the player component; the single-warning rule is the Student transport's (`warning: 'single'`), so the exam link is unchanged. The origin argument is ignored by the exam transport, whose endpoint has none.
- **No optional 1440px summary table.** R6 allows one; the question headers already give the overview.
- **Real-backend specs edited, not run.** `milestone-journey.spec.ts` and `student-real-backend.spec.ts` were updated for the new copy and the redirect only. Their scope assertions about a revoked entrance result, and the "no practice item before repair" assertion that item 6 made obsolete, are plan 16-14's to reconcile when it runs them.

## Validation

See `16-WEB-EVIDENCE.md`, section "Plans 16-10, 16-12 and 16-13".
