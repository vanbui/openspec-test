---
phase: 17-tutor-workspace
reviewed: 2026-11-28T00:00:00Z
depth: deep
diff: 49490c2c..e0cc9a6a (commits cede5595 backend and contract, e0cc9a6a web)
files_reviewed: 41
files_reviewed_list:
  - apps/backend/src/api/lms-class/controllers/tutor.ts
  - apps/backend/src/api/lms-class/routes/tutor.ts
  - apps/backend/src/api/lms-online-test/controllers/attempts.ts
  - apps/backend/src/api/lms-online-test/routes/attempts.ts
  - apps/backend/src/api/lms-writing-submission/content-types/lms-writing-submission/schema.json
  - apps/backend/src/api/lms-writing-submission/controllers/tutor-writing.ts
  - apps/backend/src/api/lms-writing-submission/routes/tutor-writing.ts
  - apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json
  - apps/backend/src/bootstrap/seed-lms-data.ts
  - apps/backend/src/lms/http/schemas.ts
  - apps/backend/src/lms/scope/filters.ts
  - apps/backend/src/lms/scope/operations.ts
  - apps/backend/src/lms/scope/predicates.ts
  - apps/backend/src/lms/scope/projection.ts
  - apps/backend/src/lms/tutor/gradebook.ts
  - apps/backend/src/lms/tutor/insights.ts
  - apps/backend/src/lms/tutor/student.ts
  - apps/backend/src/lms/writing/reads.ts
  - apps/backend/src/lms/writing/transitions.ts
  - apps/lms/src/app/(protected)/classes/[classId]/gradebook/page.tsx
  - apps/lms/src/app/(protected)/classes/[classId]/homework/[homeworkId]/page.tsx
  - apps/lms/src/app/(protected)/classes/[classId]/page.tsx
  - apps/lms/src/app/(protected)/marking/[submissionId]/page.tsx
  - apps/lms/src/app/(protected)/marking/page.tsx
  - apps/lms/src/app/(protected)/materials/[materialId]/page.tsx
  - apps/lms/src/app/(protected)/students/[studentId]/page.tsx
  - apps/lms/src/app/(protected)/tests/[testId]/insights/page.tsx
  - apps/lms/src/features/classes/classes-service.ts
  - apps/lms/src/features/marking/amend-mark.tsx
  - apps/lms/src/features/marking/marking-actions.ts
  - apps/lms/src/features/marking/marking-queue.tsx
  - apps/lms/src/features/marking/marking-schema.ts
  - apps/lms/src/features/marking/marking-service.ts
  - apps/lms/src/features/marking/marking-workspace.tsx
  - apps/lms/src/features/tutor/class-students.tsx
  - apps/lms/src/features/tutor/marking-history.tsx
  - apps/lms/src/features/tutor/test-insights.tsx
  - apps/lms/src/features/tutor/tutor-model.ts
  - apps/lms/src/features/tutor/tutor-schema.ts
  - apps/lms/src/features/tutor/tutor-service.ts
  - apps/lms/src/features/writing/released-feedback.ts
  - apps/lms/src/lib/auth/return-to.ts
  - scripts/lms/phase17-contract.mjs
findings:
  critical: 0
  high: 1
  warning: 8
  info: 9
  total: 18
status: issues_found
---

# Phase 17: Code Review Report (Tutor workspace)

**Reviewed:** 2026-11-28
**Depth:** deep (call chains traced into `policies/lms-record-scope.ts`, `lms/scope/*`, `lms/model/writing.ts`, `lms/audit/event-log.ts`, `lms/attempts/start-save.ts#ownTestState`, `lms/writing/feedback-jobs.ts`)
**Scope:** `git diff 49490c2c..e0cc9a6a -- apps/backend/src apps/lms/src scripts/lms/phase17-contract.mjs`
**Status:** issues_found

Severity scale used below: **High** = must fix before ship (classified BLOCKER); **Medium** and **Low** = WARNING; **Info** = note or pre-existing. Every finding has a file:line and a concrete failure scenario. Section "Checked and not a bug" says plainly what was examined and found correct.

## Summary

The authorization core holds up. Every new read (gradebook, Tutor Student page, test insights, Tutor homework) is Tutor-only at the descriptor (`operations.ts:75-82`), re-checks the explicit Tutor grant (`gradebook.ts:49-59`, `admitTutorRead`), and re-reads membership before narrowing. A Student or a Student-only token cannot reach them. A Tutor Analyst cannot reach Tutor One's class, Student, test, homework or queue narrowing. The homework read strips nested submissions whatever branch admitted it. The amend transition reuses publish's lock order and revision check, refuses unpublished work, and keeps `published` true. No concurrency defect was found in it.

The one High finding is an owner-first gap. Neither the gradebook nor test insights removes the calling Tutor from the Student rows. A Tutor who is also enrolled in a class they tutor sees their own row, including whether their own unreleased submission has saved marking. Most of the other findings are in the web amend flow: the departure guard is incomplete, the workspace state goes stale after an amendment, and an identical-values refusal shows the wrong message. The rest are audit-history loss for amendment notes and smaller ordering and consistency issues.

## High

### HI-01 (BLOCKER): Gradebook and test insights list the calling Tutor as one of their own Students (owner-first breach; pre-release state leak to a dual-role caller)

**Files:** `apps/backend/src/lms/tutor/gradebook.ts:109-110` (`readClassColumns` students), `:167-176` (`serveClassGradebook` total and rows); `apps/backend/src/lms/tutor/insights.ts:41-51` (`serveTestInsights` students and rows)

**Issue:** The approved record says: "a Tutor never reads their own record through them (owner-first, as in marking)". The Student page enforces this (`student.ts:20`, `predicates.ts:272`), and so do the queue (`reads.ts:117`) and every transition (`transitions.ts:167`). The gradebook and insights do not. Both take `lmsClass.students` unfiltered, so when the caller is in both `tutors` and `students` of the class, they get their own row.

**Failure scenario:** User U is in Class A's `tutors` and `students`, and U submitted homework H in Class A. Another Tutor saves marking on U's submission but does not publish it. U opens `/classes/A/gradebook` and their own row reads "Ready to publish" instead of "To mark". As a Student, U has learned that a mark exists before release, which the release gate (D-14 and P16) withholds from every Student read. U's own test scores and states also appear in the class insights `students` and `summary`. Knock-on effects:
- The gradebook row links to `/students/U`, which answers 404 (the Student page refuses the caller).
- `getClassStudents` (`tutor-service.ts:50-59`) offers U in the queue's Student filter, and choosing it gives a backend 404, shown as "Marking unavailable".
- `meta.pagination.total` and `summary.notSubmitted` count the Tutor as a Student.

**Fix:** Exclude the caller in both services, before pagination and before counting:
```ts
// gradebook.ts serveClassGradebook (and student.ts already refuses self)
const { input, caller, membership, params } = await admitTutorRead(...);
const { lmsClass, columns, students: all } = await readClassColumns(host, classId);
const students = all.filter(row => row.documentId !== caller);
// insights.ts
const students = list(lmsClass, "students").filter(row => /^[a-z0-9]{24}$/.test(row.documentId) && row.documentId !== membership.userDocumentId);
```
Add a dual-role (same class) case to the gradebook and insights tests.

## Warnings

### WR-01 (Medium): Amendment notes are lost from the audit history on the next amendment

**File:** `apps/backend/src/lms/writing/transitions.ts:188-191`, `:216-221`

**Issue:** `previous` records `tutorFeedback`, `tutorCorrection`, `tutorRubric` and `finalScore`. It does not record the previous `amendmentNote`, `amendedAt`, `releasedAt` or `publishedBy`. The `AMENDED` event payload also omits the new note. The note is stored only on the row, and the next amendment overwrites it.

**Failure scenario:** Tutor amends v1 to v2 with the note "Score corrected: criterion 2 was misread". Later a second Tutor amends v2 to v3 with the note "Typo in feedback". The v2 note, which the Student saw as the reason for the change, now exists nowhere: not on the row, not in either `AMENDED` event. The option (a) promise that "the previous version is kept in the audit log" does not hold for the note. The payload literally matches rule 6, which lists only the four mark fields, so this is a gap in the record as well as in the code.

**Fix:** Add `amendmentNote: current.amendmentNote ?? null`, `amendedAt` and `releasedAt` to `previous`. Also add the new `amendmentNote` to the payload, so each event describes the version it created. If the record must stay literal, raise a one-line amendment to rule 6.

### WR-02 (Medium): The amend form's departure guard only covers full page unloads

**File:** `apps/lms/src/features/marking/amend-mark.tsx:34-42`; guard it bypasses at `apps/lms/src/features/marking/marking-workspace.tsx:245-310`

**Issue:** `AmendMark` registers only `beforeunload`. The workspace's in-app guard (capture-phase anchor clicks and Navigation API `navigate`) is keyed on the workspace's own `dirty` and `flight`, and knows nothing about the amend draft.

**Failure scenario:** A Tutor opens a published mark, clicks Amend mark, edits feedback and tiers, and writes a note. Then they click a client-side `<Link>` in the shell navigation (for example My Classes) or press Back. No `beforeunload` fires for a client-side transition, the workspace guard is inactive because its own state is clean, and the amendment is silently discarded. UI17-15 and 17-UI-SPEC require that leaving with unsaved changes is guarded.

**Fix:** Lift `dirty` into the workspace, for example with an `onDirtyChange` callback in `MarkingContext`, and OR it into the guard condition (`dirty || flight.current || amendDirty`). Alternatively, give `AmendMark` the same capture-phase click and `navigate` interception.

### WR-03 (Medium): After an amendment, the workspace keeps the pre-amendment row, so Reset fails with 409 and the page shows the old mark

**File:** `apps/lms/src/features/marking/amend-mark.tsx:50` (updates only its own `base`); `apps/lms/src/features/marking/marking-workspace.tsx:533-557` (Reset uses `current.current.base.updatedAt`), `:938` (metadata from `state.base`); `apps/lms/src/app/(protected)/marking/[submissionId]/page.tsx:49` (`key` is unchanged across `revalidatePath`, so client state persists)

**Issue:** `amendMarking` calls `revalidatePath('/', 'layout')`. The `MarkingWorkspace` stays mounted with the same key, so its `useState(() => initialMarkingState(initial))` keeps the old row. Its read-only marking form, its "Published at" metadata, and the Reset dialog (`marking-dialogs.tsx:117-129`) still show v1. Its `updatedAt` is now stale.

**Failure scenario:** The Tutor amends (success notice shown) and then chooses Reset on the same page. Reset sends the v1 `expectedUpdatedAt`, the server answers 409, and the workspace enters its conflict state. Meanwhile the read-only form above still shows the old feedback and score next to the "Amendment published" notice, so the Tutor can reasonably believe the amendment failed.

**Fix:** On a successful amendment, hand the new row to the workspace (an `onAmended(row)` callback that runs the same `acceptTransition`-style `setState(initialMarkingState(row))`). Alternatively, key the workspace on `updatedAt` so the revalidated RSC payload remounts it.

### WR-04 (Low): An amendment that changes nothing but the note is refused with a misleading "changed since you opened it" message

**File:** `apps/backend/src/lms/writing/transitions.ts:186-187` (identical values return 409); `apps/lms/src/features/marking/amend-mark.tsx:56`; `apps/lms/src/features/marking/marking-service.ts:166-181`

**Failure scenario:** A Tutor wants to add a clarification without changing the mark. They open Amend, type only the note, and publish. The backend correctly refuses identical values with 409, and the web maps every 409 to "This mark changed since you opened it. Reload the page…". Reloading and retrying gives the same 409 forever. The service does not pre-check for identical values either.

**Fix:** In `marking-service.ts amend`, compare the input with `row` (feedback, correction, score, and the rubric as a criterion-to-points map) before POSTing. Return a distinct status, for example `{ status: 'unchanged' }`, and show "Change the feedback, correction or a tier before publishing an amendment." Keep the server 409.

### WR-05 (Low): The identical-values check is key- and order-sensitive, so a cosmetic reorder counts as a change

**File:** `apps/backend/src/lms/writing/transitions.ts:186`

**Issue:** `JSON.stringify(JSON.parse(current.tutorRubric)) === JSON.stringify(data.tutorRubric)` compares serialisations. The same rubric with items in a different order, or with `{points, criterionId}` key order, compares unequal.

**Failure scenario:** An API client resubmits the current mark with the rubric items reversed and a note. The 409 "always changes something" rule (rule 4) is bypassed, `markVersion` increments, and the Student sees "Updated by your Tutor" for an unchanged mark.

**Fix:** Compare as a map: `new Map(rubric.map(i => [i.criterionId, i.points]))`, with equal size and every entry equal.

### WR-06 (Low): `due-asc` and `due-desc` order undated homework differently on PostgreSQL and SQLite

**File:** `apps/backend/src/lms/writing/reads.ts:35-38`, `:129`

**Issue:** `orderBy: { writingHomework: { dueDate } }` leaves NULL placement to the dialect. PostgreSQL sorts NULLs last for ASC and first for DESC. SQLite sorts NULLs first for ASC. The gradebook defines undated items as last (`gradebook.ts:104`, "undated last").

**Failure scenario:** In production (PostgreSQL), "Due latest" puts every undated homework at the top of the queue. In the SQLite-backed integration test (`lms-tutor-queue-filters.integration.test.ts:93-96`, where every homework has a dueDate), this never shows. "Publish and next" under `due-desc` then serves undated work first.

**Fix:** Add an explicit null-ordering key before `dueDate`, either a raw `orderByRaw("... IS NULL")` through a knex hook, or a computed sort column. Alternatively, document the order and add an undated row to the integration test on both dialects.

### WR-07 (Low): A dual-role Tutor in the same class gets an unreadable Tutor homework page and homework filter

**File:** `apps/backend/src/lms/writing/reads.ts:84-88` (submissions kept when the student branch also admitted); `apps/lms/src/features/tutor/tutor-schema.ts:49-55` (strict object without `submissions`); `apps/lms/src/features/tutor/tutor-service.ts:83-110`

**Failure scenario:** User U, a Tutor and Student of Class A, opens `/classes/A/homework/H`. The detail read admits both branches and returns `submissions: []` or U's own submission. `tutorHomeworkSchema` (strict) rejects the extra key, so the page says "We couldn't load this homework". The marking queue's homework filter for Class A is also unavailable, and `?homeworkId=` links then show "Marking unavailable".

**Fix:** Either drop `submissions` from the Tutor web schema parse (`.omit`, or strip before parsing), or have the backend use the Tutor-only projection when the caller tutors the homework's class. The second is closer to "a dual Tutor/Student token never reaches Student data through these reads".

### WR-08 (Low): For a dual-role caller, queue totals no longer equal the counts tiles

**File:** `apps/backend/src/lms/writing/reads.ts:117` (queue excludes `student = caller`); `apps/backend/src/lms/writing/feedback-jobs.ts:58-70` (counts do not)

**Failure scenario:** U tutors Class A and has a submitted essay in it. The To mark tile shows 5 and the To mark queue lists 4. The record requires "for one classId, to-mark total equals toMark". This mismatch predates Phase 17 for `awaiting-marking`, but Phase 17 made each tile a link to its own queue view, so the mismatch is now visible.

**Fix:** Add `{ student: { documentId: { $ne: caller } } }` to the counts `where`.

## Info

### IN-01: Test insights report online states for OFFLINE tests, while the gradebook reports `OFFLINE`
`apps/backend/src/lms/tutor/insights.ts:51-58` versus `gradebook.ts` (offline branch in `readCells`). For an offline test with no imported result, the gradebook says "Offline" and insights says "Not started" or "Missed". P17-05 says offline tests "never an online state". Map non-SUBMITTED offline rows to a neutral state in insights, or document the difference.

### IN-02: The backend accepts a whitespace-only `amendmentNote`
`apps/backend/src/lms/http/schemas.ts:6522-6526` (`minLength: 1`); `transitions.ts:191`. A direct API caller can store `"   "`. The web trims it and then shows "Updated by your Tutor" with no note. The web input schema trims (`marking-schema.ts:65`), but the server does not. Add `if (!data.amendmentNote!.trim()) return fail(409)` or a `pattern: "\\S"`.

### IN-03: A release without `publishedBy` can never be amended, but the UI offers Amend
`transitions.ts:171-173` requires all three release fields (rule 2), while the page shows `AmendMark` on `published && releasedAt` (`marking/[submissionId]/page.tsx:51`), and the queue, gradebook and projection treat such a row as published. If the publishing user's link is ever removed, every amend returns 409 "changed since you opened it", and only the destructive Reset is left. Hide Amend unless the Tutor projection proves a complete release, or show a specific message.

### IN-04: Publish does not clear `amendedAt` or `amendmentNote`
`transitions.ts:180`. This is safe today because Reset nulls them first and the lifecycle guard blocks other writers on released rows. But an unreleased row edited outside the reviewed transitions (for example the admin panel) could carry a stale note into the release. Defence in depth: `write = { ..., markVersion: 1, amendedAt: null, amendmentNote: null }` (add both to `PUBLISH_FIELDS`).

### IN-05: The Tutor homework projection lacks the contract's "maximum, module and class"
Record item 5 says "Tutor projection: title, prompt, rubric criteria and tiers, maximum, module and class, dates". `projection.ts writingHomework` emits none of the three, so the web page makes an extra gradebook read to check the class (`classes/[classId]/homework/[homeworkId]/page.tsx:20-23`). This is not a security issue. Record the deviation, or add the fields.

### IN-06: Gradebook rows are ordered by UTF-16 code unit, not by name
`gradebook.ts:110` `byText(displayName)`: "alice" sorts after "Zed", and accented names sort after "z". The roster view re-sorts with `localeCompare('en-AU')` (`tutor-model.ts:39`), so the two views disagree. Use `Intl.Collator('en-AU')`, with documentId as the tie-break.

### IN-07: `studentId` narrowing refuses a Student who has left the class, though their work stays in the queue
`reads.ts:109-110` checks current `students`. P17-06 keeps a departed Student's submissions in the queue, but the queue cannot then be filtered to them (404). Accept and record this as a P17-06 limit, or validate `studentId` against submissions in the tutored classes instead.

### IN-08: The Student page Retry link drops `classId`
`students/[studentId]/page.tsx:28`: Retry goes to `/students/{id}` even when the failed read was `?classId=…`. Keep the query.

### IN-09 (pre-existing, not introduced by Phase 17): Tutors can still read draft text outside the queue
`filters.ts` `tutored-submissions` and `predicates.ts:187-192` `submissionReadable("tutor")` put no `submissionStatus` filter on `GET /writing_submissions` without `queue`, or on `GET /writing_submissions/{id}`. The Tutor projection includes `submissionText`. This matches the earlier record-scope record ("Writing submission, Tutor: the draft allowlist plus …"), so it is not a Phase 17 regression. But P17-05's reasoning ("the existing Tutor queue never reads them") holds only for queue mode. Raise a separate record if drafts must be private from Tutors everywhere.

## Checked and not a bug

- **Amend concurrency (`transitions.ts:136-224`):** The amend uses publish's lock order: actor, class plus `tutors`/`students` links, module, homework, criteria by id, then the submission row plus links. It re-reads after locking, compares `expectedUpdatedAt` both in `serve` and in the single-use DB capability (`consumeReviewedWritingDatabaseWrite:72-73`), and writes once. With two concurrent amends, or an amend and a Reset, the second waits and then gets 409. `AMEND_FIELDS` admits exactly the written keys. The `AMENDED` event is appended inside the same transaction and is deduplicated per revision. No race found.
- **Release gate on amend:** The amend is refused unless `published`, `releasedAt` and `publishedBy` are all set (`:171-173`). `published` is never written, so it stays true, and the new values are validated by `validateReviewedMark` against the locked criteria. Amending unpublished or partly released work returns 409. AI fields are untouched. Reset clears `VERSION_FIELDS`, and publish sets `markVersion: 1`.
- **Release gate on Student reads:** `markVersion`, `amendedAt` and `amendmentNote` are only in `SUBMISSION_RELEASE` and `SUBMISSION_TUTOR` (`projection.ts:60-62`), so they never reach an unreleased Student view. The web Student parser (`released-feedback.ts:17-29`) also rejects them without `releasedAt`.
- **New reads and Students:** The descriptors carry only `tutor` (`operations.ts:75-82`), so a Student-only token is refused by the policy. `admitTutorRead` additionally requires the explicit Tutor role holding the operation and refuses registered source services.
- **Cross-class reads:** The gradebook re-checks `tutorClassIds` (`gradebook.ts:163`). The Student page intersects with the caller's classes and an optional `classId` (`student.ts:20-26`). Insights requires the test's single class to be tutored and to match `classId` (`insights.ts:39-40`). The homework list and detail use `tutor-homeworks` and `tutor-homework`. Queue `homeworkId` and `studentId` are checked against fresh tutored classes, narrowed to `classId` when it is given (`reads.ts:106-110`).
- **Homework read nesting:** Whatever branch admitted the read, submissions are reduced to the caller's own and removed entirely without a student branch (`reads.ts:84-88`). The Tutor branch never nests another person's submission.
- **Queue filters:** `to-mark`, `ready-to-publish` and `published` are null-safe and match the counts' release predicate (`published = true AND releasedAt NOT NULL`). Queue mode forces the Tutor branch and excludes the caller's own rows.
- **403 versus 404:** Path identifiers outside scope get the policy's 403, and narrowing identifiers get 404. This is the decision recorded in P17-24, not a bug. A Student sending `homeworkId`, `studentId` or `sort` without a queue gets 400 (P17-25). With `queue` they get 403, from the grant check.
- **"Publish and next" server action** (`marking/[submissionId]/page.tsx:18-24`, `:45-48`): The closure captures only the schema-validated queue context and the route id. The action reads the queue with the caller's own session, so Strapi still decides. The redirect target is built by `markingQueueHref` (same-origin relative path).
- **Web strict parsing:** The gradebook, Student, insights and queue parsers are strict, cross-check returned ids and column membership, and reject the whole page on mismatch. Every link built in the diff resolves to an existing route with a matching strict query schema: gradebook `column`/`page`, Student `classId`, marking return keys, and the homework page.
- **Insights computation:** Bins `[0,10)…[90,100]` with 100 in bin 9, mean and median over non-null stored scores, per-question counts over submitted attempts only, and the stem capped at 200 characters. No answer text, key or per-Student answer is returned.
- **Gradebook cell states:** A draft maps to `NOT_SUBMITTED`. `PUBLISHED` requires `published && releasedAt`. Test states reuse `ownTestState` with one request-wide cutoff, and offline tests map to `OFFLINE` unless a result is submitted.
- **`scripts/lms/phase17-contract.mjs`:** A contract-composition checker with no correctness defect affecting runtime behaviour.

---

_Reviewed: 2026-11-28_
_Depth: deep_
