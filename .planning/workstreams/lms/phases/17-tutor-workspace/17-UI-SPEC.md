---
phase: "17"
slug: "tutor-workspace"
workstream: lms
requirements: [TUT-08, TUT-09, TUT-10, TUT-11, TUT-12, TUT-13, TUT-14]
status: approved
reviewed_at: "2026-11-27"
created: "2026-11-27"
shadcn_initialized: true
preset: new-york
---

# Phase 17 — Tutor workspace UI design contract

## Scope and authority

This contract specifies the Tutor screens for TUT-08 to TUT-14 and ROADMAP Phase 17 success criteria 1–7. It is design input for planning, not evidence. Both builds are required: `edbright` (default) and `bproton`, light only (ADR 0009, ADR 0012). Content, admission, reading order and keyboard behaviour are identical across themes. No new runtime dependency, theme picker or shell redesign (Phase 18 owns navigation and Home).

Binding inputs, in precedence order:

1. `17-CONTEXT.md` P17-01 to P17-23, and the operator's 2026-11-27 decisions: `docs/contract-gaps/lms-phase-17-tutor-workspace.md` approved as written, and `docs/contract-gaps/lms-phase-17-amend-published-mark.md` option (a), storage A1, note required.
2. ROADMAP Phase 17 and Standing rules; REQUIREMENTS TUT-08 to TUT-14; `SingleAgentPrompt.md` Validation scope.
3. Phase 11 UI-SPEC (`11-design-system-foundation/11-UI-SPEC.md`), Phase 12 UI-SPEC and context (marking workspace), Phase 13 context (lists, tiles, P13-08/09), Phase 15 and 16 contexts and UI-SPEC (centre time, To mark / Ready to publish, own test states, WorkList, ScrollableTable, SecondaryDetails, `3 out of 5 (60%)`).
4. `docs/guides/lms-voice-guide.md`, `docs/design/csrm-design-direction.md`, `packages/design-tokens/*`, `apps/lms/src/app/globals.css`.

Time is `Australia/Sydney`, `en-AU`, identical on server and client. No raw identifiers, `UTC` or system voice. Tutors see "Knowledge point" wording (Phase 15). Status is never colour-only: every badge carries its text.

## Numbered UI decisions

| ID | Decision | Reason |
|---|---|---|
| UI17-01 | New Tutor routes: `/classes/[classId]/gradebook`, `/classes/[classId]/homework/[homeworkId]`, `/students/[studentId]` (optional `?classId=`). Each is Tutor-capability gated and answers 404 (QA-06) when refused, unknown or malformed. | Tutor pages never reuse Student routes or the Student branch (P17-20). |
| UI17-02 | The Tutor class page gains a "Students" section above Modules: the Student count, a "Open gradebook" link, and a "Who hasn't submitted" picker (one select of the class's homework and online tests) that opens the gradebook filtered to that column. | Success criterion 1 in two steps from the class page. |
| UI17-03 | Materials, announcements and homework on a Tutor class page become links (materials to the existing material page, announcements to the class announcements section and detail, homework to the new Tutor homework page). P10-01/P10-02 notes are removed for Tutors only. | TUT-14; the backend already admits Tutors for materials and announcements (P17-19). |
| UI17-04 | Gradebook: a ScrollableTable at every width. First column (Student) is sticky; one column per homework/test in module order, header with title and type ("Writing", "Test", "Offline test"). Cells are text plus a Badge. 25 Students per page with the existing Pagination. | A gradebook is genuine tabular data (UI16-09). |
| UI17-05 | Column filter (`?column=`): the page shows a WorkList "Students for {item}" grouped by state in this order: Not submitted / Not started / Missed first, then In progress, To mark, Ready to publish, then Published / Submitted. Group headings carry counts. | Shows who is behind first (LUAT-032). |
| UI17-06 | Cell copy. Writing: "Not submitted", "To mark", "Ready to publish", "{finalScore} out of {maxPoints}" (Published; "Published" when maxPoints is unknown). Tests: "Not started", "In progress", "Missed", "{score}%" (Submitted; "Submitted" when null), "Offline". Writing cells in To mark / Ready to publish / Published link to `/marking/{submissionId}`; Student names link to the Student page. | Points versus percentage as in UI16-10; no fabricated value (UI16-11). |
| UI17-07 | Student page: PageHeader with the Student's name; a class picker when more than one shared class (default: all shared classes); per class a WorkList of its homework and tests with the UI17-06 states; "Test results" per subject-level as a table (test, date, score) in submitted order. No practice, mastery or profile details. | P17-07, P17-08. |
| UI17-08 | Marking queue filters: State (To mark, default; Ready to publish; Published), Class, Homework (enabled once a class is chosen; options from the Tutor homework list), Student (enabled once a class is chosen; options from the gradebook rows), Sort (Oldest submitted first, default; Newest submitted first; Due soonest; Due latest). Native selects in a filter bar that wraps; changing one resets page 1 and keeps the others. | TUT-10 without a free-text search the contract lacks. |
| UI17-09 | The three tiles become links that set State; the active tile has `aria-current="true"` and a visible border, plus its text. Counts come from the counts read. | P17-10; tiles stop repeating one number. |
| UI17-10 | Queue table columns: Student, Class, Homework, Submitted, Status, Action ("Mark", "Review" for Published). WorkList below 768px with the same fields. The heading names the state: "To mark", "Ready to publish", "Published". | LUAT-022. |
| UI17-11 | Workspace links carry the queue context (`state`, `classId`, `homeworkId`, `studentId`, `sort`) as validated query parameters. The header adds the class name (from the class read) beside homework and Student, and a "Back to queue" link restoring that context. | Class context and an exact way back (LUAT-026). |
| UI17-12 | "Publish and next": a secondary action beside Publish, shown when queue context is present. On an acknowledged publish it reads the queue fresh (same filters, page 1) and navigates to the first row that is not this submission; with none it goes to the queue with "Nothing left to mark here." announced. A failed publish never navigates. | P17-11. |
| UI17-13 | Student history: a SecondaryDetails "Earlier marks in this class" (closed below 768px, open from 768px) listing this Student's other published writing in the class, newest first, with score and date, linking to each workspace. Empty: "No earlier marks in this class." | TUT-11. |
| UI17-14 | AI suggestions at 1440px: the feedback panel becomes a Tabs pair "Your marking" / "AI suggestions" spanning the workspace width, so suggestions get the full column; below 1440 the Phase 12 layout is unchanged. | LUAT-026 narrow column. |
| UI17-15 | Amend: on a published submission the workspace shows the published mark read-only with "Amend mark" (secondary). Amending opens the existing editors pre-filled with the published values and a required "Note to the Student" textarea (1–500 characters, counter). "Publish amendment" opens a confirm dialog ("The Student will see the updated mark and your note.") ; Cancel restores the read-only view. Departure protection applies while editing. Reset stays, moved under a "More actions" menu with its existing destructive dialog. | TUT-12, decision 4; edits stay in the browser until one transition (P17-13). |
| UI17-16 | Version display. Tutor: "Version {n}, updated {date}" with the note under the mark when markVersion > 1. Student (`/homework/[homeworkId]`): under the feedback heading, "Updated by your Tutor on {date}" and the note in a callout. Version 1 shows nothing new. | The Student sees that it changed (SC5). |
| UI17-17 | Insights: heading "{test title}" with "Test insights" as the eyebrow and the class name as metadata. Sections in order: Summary (submitted of class size, mean, median), Score distribution (ten bars, 0–9% … 90–100%, each bar labelled with its count; SVG `role="img"` with title/desc, and a "Show distribution table" SecondaryDetails table), Students (table sorted lowest score first, names link to the Student page), Questions (table: number, question text truncated, knowledge points, correct, incorrect, unanswered, correct rate). The old score and knowledge point sections remain below. | TUT-13, SC6. |
| UI17-18 | Insights with no submitted attempts: EmptyState "No one has submitted this test yet." with the class size; distribution and questions are not drawn. | P17-18. |
| UI17-19 | Tutor homework page: prompt, rubric (criteria and tiers) and dates, read-only, with "View submissions" linking to the queue filtered to this class and homework (State: To mark). | TUT-14. |

## States (every new section)

Loading uses the existing LoadingState/Skeleton; failure uses StatePanel with a section Retry; refusal is the page 404; session expiry uses ExpiredState with "Sign in again"; rate limiting uses the existing retry-at copy. Empty states: gradebook with no Students "No Students in this class yet."; no columns "This class has no homework or tests yet."; filtered queue "Nothing to mark here." with a "Clear filters" link; Student page with no work "No homework or tests in your shared classes yet."

## Responsive and accessibility

- 320, 375, 768 and 1440 in both themes, no horizontal page overflow (tables scroll inside ScrollableTable with its labelled region and keyboard focus).
- Gradebook header cells use `scope="col"`, Student cells `scope="row"`; the sticky column keeps a solid surface token background.
- Filter selects have visible labels; changing a filter announces the new result count through LiveMessage.
- The distribution SVG has a text alternative; bars are never the only carrier of counts.
- Amend dialog: focus moves to the dialog, returns to "Amend mark" on cancel and to the updated mark heading on success.
- Targets at least 24px (44px for primary actions), per Phase 11.

## Copy (voice guide)

Tutor-facing, plain and direct: "Open gradebook", "Who hasn't submitted", "Students for {item}", "Publish and next", "Amend mark", "Note to the Student", "Publish amendment", "Earlier marks in this class", "View submissions". No "UTC", no IDs, no "record", "projection" or "scope".

## Execution refinements (2026-11-27)

- **UI17-14, refined:** at 1440px the workspace gives the suggestions column the larger share (essay 5fr, marking 7fr; feedback and suggestions 1fr / 1.2fr) instead of adding a Tabs pair. Reason: the Phase 12 layout, focus order and mobile tabs stay unchanged, and a suggested correction now reads as paragraphs. No new component.
- **UI17-15, refined:** the amend panel sits under the workspace metadata of a published mark. Reset keeps its place and its existing destructive dialog in the action bar rather than moving under a "More actions" menu. Reason: no new menu primitive for one action; the dialog already names the destructive effect.
- **UI17-12, refined:** "Publish and next" is the second action in the publish confirmation dialog, present only when the workspace was opened from the queue.
