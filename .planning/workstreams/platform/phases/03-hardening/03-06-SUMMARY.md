---
phase: 03-hardening
plan: 06
status: complete
completed: 2026-12-16
requirements: [HARD-06]
---

# Plan 03-06 summary: the LMS public limiter

**On PostgreSQL, a claim now waits only for other claims on the same bucket. Budgets, windows and answers are unchanged.**

The table lock is replaced by a transaction-scoped advisory lock on the bucket's key. It doesn't depend on the unique index. Cleanup skips expired rows that another claim is already removing.

## Checks, on PostgreSQL 16.16

| Check | Result |
|---|---|
| 80 simultaneous reads from one address, with and without the unique key | exactly 60 admitted |
| A claim from another address while one is held open | admitted at once; the old limiter waits |
| A second claim from the same address | waits, then counts |
| The public, concurrency, family, enrolment and exam-media tests | 118 pass, 0 skipped |

The new tests skip without the PostgreSQL gate, so the ordinary suite runs only the SQLite ones.
