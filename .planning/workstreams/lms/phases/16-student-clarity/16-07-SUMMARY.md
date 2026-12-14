---
phase: 16-student-clarity
plan: "07"
requirements: [STU-18, STU-25]
status: complete
---

# 16-07 summary: one own-state presenter for tests and class modules, complete reads and secondary details

Start revision `75eaf692`. No backend, contract, JDL, model, palette, shared-package or dependency change (B0 not reached).

## What changed

- **Own test state (`features/tests/test-state.ts`).** `testStateView()` is the one presenter for the tests list, class modules, Next up and To do. It follows the server's `ownAttempt` exactly, and the browser never infers an attempt. Submitted shows the stored percentage (or "Score unavailable") and one destination, the result. In progress resumes the same attempt even past the window. Missed is Closed and offers no Start. Not started shows availability separately (Open, Opens <date>, Closed). Offline work is an instruction ("Your Tutor will tell you how to complete this test."), never an online action. A missing state is "Test status unavailable", with no action.
- **Schema (`test-schema.ts`).** `ownAttempt` is required and validated as the approved discriminated union, so a malformed or missing state fails the whole list read rather than showing a guessed row. The list page cap is 100 for complete reads; the visible list still reads 25 per page.
- **Complete collections (`features/work/complete-collection.ts`).** `collectComplete()` reads every page of an existing scoped collection. A failed page, duplicate ids, a total, page size or page count that changes between pages, inconsistent pagination, a row count that disagrees with the totals, or more than 1,000 items make the whole collection unavailable. It is never returned truncated as complete. `readAllTests()` / `getAllTests()` use it, cached per request.
- **Class modules (`classes-service.ts`, `class-detail-view.tsx`).** Each module test row is joined by id to the complete own-state test read (`joinTestState`). An unresolved join is a labelled non-link, "Test status unavailable", and other resources keep their links. P15 module order and the 1,000-module bound are unchanged. Modules render in `SecondaryDetails`: below 768px only the first module with something to do starts open; wider, all start open.
- **Secondary details (`components/page/secondary-details.tsx`).** Native `details`/`summary`, rendered open on the server so content never depends on script. `about` always starts closed. The reader's toggle is kept across re-renders and resizes; a `key` of the admitted record resets it. The summary is a 44px target with a visible focus ring, and the chevron respects reduced motion.
- **Tests list (`test-view.tsx`).** Rows show personal state plus availability, one date (hidden once submitted), the duration and one named action ("Start test: <title>", "Resume test: …", "View result: …"). Empty copy follows the UI spec.

## Deviations

- **Submit body in specs.** The committed compatibility layer (16-05/16-06) sends `{ data: { submissionOrigin: 'EXPLICIT' } }` on every submit, including the timer path. The player and result specs now expect what is sent. Sending `TIMER_EXPIRED` from the timer path is plan 16-10's task 1, which updates these expectations again.
- **Fixture fix.** The parked fixture put the class A homework title into both classes' modules, so student-two's class page showed "First own homework" and failed the identity-switch secrecy check. That was a fixture error, not a product leak: each class now lists its own homework.
- **Role journeys stand-in.** It served no test list, so the Student's module test row correctly failed closed. It now serves the own-state list, and the ledger expects the action text ("Start test").
- **Spec file.** `e2e/phase16-work.spec.ts` was written in this session, together with a `missed` fixture scenario.

## Validation

See `16-WEB-EVIDENCE.md` (shared with 16-08).
