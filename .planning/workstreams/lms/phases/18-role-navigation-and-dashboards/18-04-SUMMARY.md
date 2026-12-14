# 18-04 Summary — Tutor Home, Students and Tests

**Requirements:** NAV-02 (Students, Tests), NAV-04. **Success criterion:** SC2.

## What changed

- `features/tutor/roster-model.ts` (new): `followUpFor` (a MISSED test, or writing NOT_SUBMITTED after its due time), `followUpRows`, `studentDirectory` (each Student once, classes and reasons summed), `classTests`.
- `features/tutor/roster-service.ts` (new): reads every gradebook page (100 rows) of each current class, up to 25 classes. A class the caller does not tutor answers not-found and is left out; a class that fails is counted, never treated as "no one to follow up".
- Tutor Home: Today (current classes whose usual day is today, "Based on each class’s usual day."), Marking (the queue's "{n} to mark" and "{n} ready to publish" across all tutored classes, linking to `/marking?state=…`, then To mark by class), Students to follow up (up to eight, then "{n} more"), Your classes. The old link "Open marking ({n} awaiting publish)", which counted To mark under a Ready to publish name, is gone.
- `/students` (new): every Student once, a GET search form (name and "Needs follow-up only") that works without script. `/teaching/tests` (new): tests per class with Preview and Insights links; offline tests without links. Both are the uniform 404 without their capabilities.
- A person with both roles sees the Tutor sections first, then their own week.

## Limits recorded

- Today is "today's classes by their usual day" until Phase 19 provides dated sessions (P18-17). Text without a recognised weekday is never placed on a day.
