---
phase: 16-student-clarity
plan: "04"
requirements: [STU-21]
status: complete
---

# 16-04 summary: self-contained result and validated submission origin (item 5)

## What changed

- **Result.** `GET /online_tests/{testId}/result` returns its own safe definition (`LmsOnlineTestResultDefinition`: the player projection, with documentId, title and ordered questions required), the enrolled class's (MODULE) or assignment's (ENTRANCE) `subjectLevel`, and `submissionOrigin`. It now rechecks current scope: a MODULE test's class must be one the caller is enrolled in now, an ENTRANCE test needs a current assignment. The player definition read still refuses after close. The definition carries no correctness or explanation; those stay in the released analysis.
- **Origin.** Submit accepts optional `submissionOrigin` (`EXPLICIT` default, `TIMER_EXPIRED`). TIMER_EXPIRED is accepted only when the server's own start and time limit agree; a premature or untimed claim is the established 400 with no writes. The accepted value is stored in the existing SUBMITTED event payload (same dedupe key); a replay keeps the first origin. A historical event without it reads `UNKNOWN`. The record-scope predicate admits the new body key; the handler validates its value.
- **Decision.** `TIMER_GRACE_MILLISECONDS = 5000`: a browser timer that fires up to five seconds before the server deadline (latency and clock skew) still counts as the limit reached. Anything earlier is refused.
