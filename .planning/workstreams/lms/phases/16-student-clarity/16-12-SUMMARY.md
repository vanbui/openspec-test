---
phase: 16-student-clarity
plan: "12"
requirements: [STU-22, STU-23, STU-25]
status: complete
---

# 16-12 summary: readable topic evidence and named subject trends

`apps/lms` only; it consumes approved item 3 (practice in mastery, through the existing mastery read) and item 4 (each trend point names its test and subject-level). No backend, contract, shared package or dependency change.

## What changed

- **Schema (`progress-schema.ts`).** A trend point now requires its `test` and `subjectLevel`; a point without them is malformed, never matched to a test by date or score.
- **Model (`progress-model.ts`).** `topicSummary()` ranks up to three Topics to practise (accuracy ascending, then observation count descending, then title and id) and up to three strongest from the rest (accuracy descending, same ties). Unobserved and duplicate topics are left out, so a single observed topic appears only once, under Topics to practise. Links carry the topic's subject and, only when the filter verified it, the level; otherwise the practice page asks for the level. An unnamed topic shows "Topic details unavailable" and no link. `answersText()` gives "3 right out of 4 answers" (singular for one). `subjectTrends()` groups points by subject, orders them by submitted instant with the test id breaking ties, and keeps same-instant tests as separate rows.
- **View.** Summary first on `/progress` and `/progress/mastery`: a Topics section with Topics to practise and Your strongest topics (side by side at 1440px), "Based on 1 answer." for a single observation, and no diagnosis. A mastery failure shows Retry knowledge point evidence and no rankings; a trend failure keeps the topics. Then the filters (unchanged semantics; an invalid range still keeps the labelled previous results with no request), subject statistics, and Test scores: one chart per subject (percentages only, 0/50/100% labels, first and last centre dates, gaps for missing scores, one marker and C25 for a single valid point, a short line when a subject has no valid point). Each chart's description names its **Show test scores** disclosure, which holds a captioned ScrollableTable (Test, Submitted, Score (%), Maximum marks from `totalPoints`), closed below 768px and open above, always in the DOM. The full topic history is the **All topic results** disclosure. About this data is the exact C24 text, always closed.
- **Empty states.** C7 (No progress to show yet / Choose a subject) with no observations; C12 (No results match these filters / Clear filters) for an empty filtered view.

## Deviations

- **No `phase16-progress-fixtures.ts`.** The shared progress stand-in gained `ranked` (seven topics including an unnamed, a one-answer and an unobserved one; two subjects' trends with same-instant tests and an unscored check) and `mastery-failure`.
- **Each subject trend is a region named "{subject} test scores"**, not its heading, so it never duplicates the subject's region in All topic results (axe `landmark-unique` caught the duplicate).
- **Same-title topics with different ids** each get their own link; R7's duplicate rule is by topic id.

## Validation

See `16-WEB-EVIDENCE.md`, section "Plans 16-10, 16-12 and 16-13".
