---
phase: 16-student-clarity
plan: "09"
requirements: [STU-20, STU-25]
status: complete
---

# 16-09 summary: one canonical writing page

Start revision `001d72af`. `apps/lms` only; no backend, contract, shared package, palette or dependency change.

## What changed

- **Canonical `/homework/[homeworkId]` (R5).** One page, in this order: the PageHeader with breadcrumb; the own status (Not started, Draft, Submitted or Feedback ready) with the due date and one jump ("Write your answer" to `#write`, or "Read feedback" to `#feedback`); the prompt with any required private media; the rubric, open on every width; then the editor, or the read-only submitted writing followed by published feedback. Through 768px it is one column; at 1280px and wider (so at 1440) the prompt and rubric sit on the left and the writing on the right. It is one editor instance in one tree position, so resizing never remounts it.
- **Own writing (`submission-service.ts`, `getOwnWriting`, `currentSubmissionId`).** The own draft if there is one, otherwise the most recently submitted writing, read through the existing reauthorising own-submission read. No submission means an empty editor, and visiting creates nothing. A draft resumes its exact acknowledged text. A listed submission that can't be read shows "We couldn't load your writing. Please try again." with Retry homework and no editor, so it can never become a second create. An ended session redirects to sign-in with this page as the return.
- **Rubric (`writing-view.tsx`).** "Marking rubric" shows "Total: N marks" from `rubricMaximum`. Missing, duplicate or ambiguous tiers show C15 ("Total marks unavailable" / "Some marking details aren't available right now."), never an invented total. The supplied tier descriptions are kept, including zero-point tiers.
- **C5.** A missing prompt shows "Your writing task isn't available right now. Please try again." with Retry homework, and no editor or jump. A missing required image keeps the existing blocked state: the editor's field and buttons stay disabled until the media is safe.
- **Submitted and feedback (`released-feedback-view.tsx`).** One column inside the writing area; `#feedback` anchors the published feedback. "Refresh feedback" is a GET of the canonical homework page. The read model is unchanged, so marks, comments and rubric lines appear only from the released projection.
- **`/submissions/[submissionId]`.** It now redirects. The existing own-submission read confirms ownership and the homework relation, then redirects to `/homework/<homeworkId>` taken from that read, never from the URL or a query. Foreign, forged and unknown ids are the uniform 404 before anything streams, an ended session keeps its sign-in state, and an outage is a retry panel.
- **Copy.** The submit dialog description now matches the UI spec ("Your Tutor will be able to read your writing. You won't be able to change it after you submit."). The save, autosave, coalescing, recovery and departure behaviour of `writing-editor.tsx` is unchanged.
- **Registration.** `/submissions/[submissionId]` is a `redirect` entry in `route-inventory.ts`, covered by `phase16-writing.spec.ts` and `refusal-status.spec.ts`. The Student accessibility matrix drops the `submission` view: the coverage test lists admitted redirects separately, and the cell count goes from 160 to 154. The `homework-detail` view now scans the canonical page with its rubric and editor.

## Deviations

- **Earlier submissions.** No history disclosure was added: the homework projection carries one own submission per homework in every fixture and real path seen, and the canonical page shows the current one. If several exist, the draft wins, then the latest submitted. Recovery candidates in the editor still link to their own submissions, which now redirect back to this page.
- **Two-column breakpoint.** It is `xl` (1280px) rather than exactly 1440, so 768 and 1024 stay one column as specified.
- **Fixture.** Homework criteria now carry ids, as real criteria do, so the populated fixture shows a validated total. A `no-prompt` writing scenario was added for C5.
- **Real-backend specs** (`milestone-journey`, `student-real-backend`) were updated for the canonical page; the milestone journey now reads its own submission id from the homework API. They were not run here (plan 16-14 owns the real-service runs).
- **`phase16-writing-fixtures.ts`** was not created: the shared Student stand-in's writing scenarios cover R5.

## Validation

See `16-WEB-EVIDENCE.md`, section "Plan 16-09".
