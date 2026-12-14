# 18-02 Summary — Student Home and past-term classes

**Requirements:** NAV-03. **Success criteria:** SC1 (due items and classes), SC4.

## What changed

- `features/classes/class-schedule.ts` (new): `parseWeekday` reads only a leading English weekday from `classDayTime` ("Saturday 9:00–10:00 am", "Sat 9 am"; "Weekly on Monday", "Mondays", "TBC" give nothing); `nextOccurrence`, `occurrenceText` and `isPastTerm` work on the centre calendar day (`Australia/Sydney`), never UTC.
- `features/classes/classes-service.ts`, `class-card.tsx`, `classes-view.tsx`: each class card carries `past` (term, or class, ended before today) and its dates; My classes lists current classes first and labels past ones "Past term" (text badge).
- `features/dashboard/*`: the six-item Next up is gone. Home has its own sections, each streamed in its own Suspense boundary and failing alone: Next class, Due this week (every Overdue and This week item from the To do buckets, no cap, plus "{n} more due later"), Came back (14 days, five, "All results"), News (7 days, three, "All announcements"), Your classes (current only, with "Past classes are on My classes."). The "View profile" link left Home (Profile is in the account menu).
- Home reads one page of 25 classes (P18-20), up from 6.

## Decisions at execution

- Writing results show "Feedback ready" without a score: the homework list carries only `releasedAt`, never the mark (P13-11). Recorded in 18-CONTEXT P18-14.
- "View all to do" stays in the Due this week header, beside the Later line, so there is always one link to the whole list.

## Checks

Recorded in 18-05 and 18-VERIFICATION.md (union run).
