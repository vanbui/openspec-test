---
phase: 16-student-clarity
plan: "06"
requirements: [STU-22, STU-23]
status: complete
---

# 16-06 summary: practice in mastery and named trend points (items 3 and 4)

## What changed

- **Mastery (item 3).** Topic totals combine submitted MODULE test answer–topic links with committed own practice answers. A practice row counts once per distinct topic of its question that belongs to the set's subject-level; one request key is one row, so a replay adds nothing. The whole chain must agree (own set and item, the question's test in a class enrolled now or a current entrance assignment, set subject-level equal to the test's). Subject/level filters apply to both sources; dates use `submittedAt` for tests and `attemptedAt` for practice. Duplicate topic links on one test answer now count once. The caller is taken from the admitted own-progress filter, because progress admissions carry no projection decision.
- **Trend (item 4).** Each point gains `test { documentId, title }` and the enrolled class's `subjectLevel`. Points are ordered by submitted instant, then test and attempt documentId. Practice never enters the trend or the subject mean.
- **Current scope.** Mastery and trend now include only attempts whose class the Student is enrolled in now (record items 3 and 4). Subject-level statistics are unchanged (not in the approved batch).
