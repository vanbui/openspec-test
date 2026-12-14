---
phase: 16-student-clarity
plan: "03"
requirements: [STU-23]
status: complete
---

# 16-03 summary: explicit bank selection and practice narrowing (item 2, part 2)

## What changed

- **Selection.** `POST /question_sets/materialize` accepts `{ subjectLevelId, knowledgePointId? }` as a second, mutually exclusive branch (oneOf) next to `{ attemptId }`. The policy predicate admits it only for a subject-level of a class the caller is enrolled in now and a topic of that subject-level. Under the owner lock the service rechecks both, selects at most 25 eligible questions in authored order then documentId, locks their test definitions, and reuses the owner/subject-level set and set/question item keys (no source answer). A repeated selection adds nothing and keeps review history; an empty selection returns the scoped set with no invented question. Decision: a selection is deterministic (the same first 25 every time), so a lost response and retry are idempotent.
- **Narrowing.** `GET /practice/{subjectId}` gains `knowledgePointId`, `levelId` and `review=due|all` (default `due`, the previous behaviour). Filters apply before counts and pagination; a practice view omits a set with no in-scope items.
