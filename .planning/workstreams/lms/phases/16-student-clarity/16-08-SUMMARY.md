---
phase: 16-student-clarity
plan: "08"
requirements: [STU-18, STU-19, STU-25]
status: complete
---

# 16-08 summary: To do from the complete own work inventory, and Next up on the same inventory

Start revision `75eaf692` (the same working tree as 16-07). No backend, contract, shell navigation or dependency change.

## What changed

- **Work inventory (`features/work/work-service.ts`).** `getWorkInventory()` (request-cached) reads every own writing homework, every own-state test and every enrolled class with all of its modules, each through `collectComplete()`. Module test and homework ids map to their verified class title. An entrance test is labelled "Entrance test" and needs no class. Any failed source, page or unresolved class join leaves the inventory incomplete. Nothing unauthorised or incomplete becomes zero. Capability eligibility uses the existing route registry; a reader with neither Student work capability is not applicable.
- **To do model (`todo-model.ts`).** Not-started and draft writing, plus tests the shared presenter marks actionable (including offline instructions). Submitted and missed work are excluded. One cutoff: a known due instant strictly before now is Overdue. Due strictly before next Monday 00:00 Australia/Sydney is This week; next Monday is found as a calendar day, correct across both DST transitions, never as seven 24-hour periods. The boundary itself, later dates and undated work are Later. Order is due ascending with undated last, then type, then documentId. `endDate` is never used as a due date.
- **`/todo` page (`app/(protected)/todo/page.tsx`, `todo-view.tsx`).** Admitted before streaming; not applicable is the uniform 404. Overdue, This week and Later are `SecondaryDetails` sections. Below 768px the first non-empty one starts open; wider, all are open. Counts and the item total appear only when the inventory is complete. A complete empty inventory shows "You're all caught up"; an incomplete one shows a failure notice with "Retry to do" and never claims empty. Writing links are canonical (`/homework/<id>`).
- **Next up (`dashboard-service.ts`, `next-up.ts`, `dashboard-view.tsx`).** It chooses its six from the same complete inventory, not page one, and uses the shared test state (only actionable online tests with a destination). Published feedback and announcement notices are kept, and so are dual-role Tutor sections. "View all to do" links to `/todo`. An incomplete inventory shows "Retry next up".
- **Registration.** `/todo` is in `route-inventory.ts` (owned by `phase16-todo.spec.ts`), the Student accessibility matrix (a `todo` view and its states; the cell count is pinned in `student-accessibility.test.ts`), and the sign-in `returnTo` allowlist (`lib/auth/return-to.ts`): bare `/todo` only, with no query or hash.

## Deviations

- **`returnTo`.** The parked work registered `/todo` but did not admit it as a sign-in return, so a session that started on `/todo` landed on the dashboard (the three `phase16-todo` failures). The return is now allowed for the bare path only, and `auth.test.ts` covers `/todo` as accepted and `/todo?x=1` and `/todo/x` as refused.
- **`phase16-todo-fixtures.ts`** was not created: the To do spec drives the shared Student stand-in's scenarios (`failure`, `empty`, `submitted`), which already cover the R3/R4 states.
- **Submit invalidation** after an acknowledged submit is plan 16-10 (as planned). The To do spec checks the submitted state through a fresh read.

## Validation

See `16-WEB-EVIDENCE.md`.
