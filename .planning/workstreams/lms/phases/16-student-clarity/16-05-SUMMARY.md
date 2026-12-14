---
phase: 16-student-clarity
plan: "05"
requirements: [STU-23]
status: complete
---

# 16-05 summary: missed questions join practice on submit (item 6)

## What changed

- Before a submit (first or replay) is acknowledged, the attempt's stored `isCorrect === false` answers are in the caller's practice set (`materializeMistakes`). Strapi's `db.transaction` reuses the ambient transaction, so the existing materialiser runs inside the submit transaction with the same locks in the same order; there is no second owner transaction. Any failure rolls the whole submit back (attempt stays IN_PROGRESS, no answers, event or items), and the retry succeeds once. Existing items keep their review state; unknown correctness is never a mistake; an attempt with no wrong answers creates no set.
- The exam-token submit path is a separate operation and is unchanged. Manual `{ attemptId }` materialisation remains the explicit repair route.
