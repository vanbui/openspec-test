---
phase: 16-student-clarity
plan: "02"
requirements: [STU-23]
status: complete
---

# 16-02 summary: practice topic catalogue and renewed practice eligibility (item 2, part 1)

## What changed

- **New operation** `GET /api/v1/lms/practice/{subjectId}/topics` (`lms/list-practice-topics`): route with the app/function-API/record-scope chain, descriptor `{ resource: question-set, kind: collection, student: enrolled-practice-topics }` and its filter rule, FunctionAPI `functionApi.practice.listPracticeTopics` under the existing Student Practice function (no new role or Function), served-operations inventory row, LMS matrix row, spec path and strict input (`levelId`, `page`, `pageSize`). The seed validator's FunctionAPI count is now 46.
- **Eligibility seam (`practice/eligibility.ts`).** Bank content is a question of a complete MODULE chain in a class the caller is enrolled in now, whose known endDate is strictly before the cutoff. Entrance, live, future, unknown-close, incomplete and foreign content is excluded; only topics of the same subject-level count. A mistake item keeps its release rule but needs its MODULE class enrolled now or its ENTRANCE assignment current. Scope is read through the query API so it joins an ambient transaction.
- **Catalogue.** Every topic of the caller's enrolled subject-levels for the subject (zero-question topics included), each with its count of distinct eligible questions, ordered by title then documentId before pagination. No question, answer key or history; no writes.
- **Renewed scope everywhere.** The set list, practice read and practice answer recheck eligibility on every request; a removed enrolment refuses even an identical replay. The answer path now reads the item's source answer, so a mistake item is judged as one (before this, `itemAgrees` never saw `sourceAnswer` on that path).

Intentional tightening (record, item 2): a practice set of a class the Student has left now shows no items.
