# Phase 17: Tutor workspace - Context

**Gathered:** 2026-11-27
**Status:** Discussion complete. Both operator gates decided 2026-11-27 by vanbui: decision 3, Phase 17 part, approved as written (`docs/contract-gaps/lms-phase-17-tutor-workspace.md`); decision 4 approved as recommended, option (a) with storage A1 and a required note (`docs/contract-gaps/lms-phase-17-amend-published-mark.md`). Ready for the UI contract and planning.
**Mode:** Unattended (`--auto`). Gray areas were settled by choosing the option that fails closed and stays nearest the approved v1.0 to v2.0 contracts. No approval is inferred from that.

<domain>
## Phase boundary

TUT-08 to TUT-14 only (`.planning/workstreams/lms/REQUIREMENTS.md`; Phase 17 of `.planning/workstreams/lms/ROADMAP.md`). A Tutor sees a class roster with per-Student status, a class gradebook and a Student page, a sortable and filterable marking queue with "Publish and next", amends a published mark without re-marking, reads Insights that name the test, and opens their classes' materials, announcements and homework. Tutor Analyst still cannot open Tutor One's classes.

Phase 15 is the hard dependency (landed 2026-11-27). Phase 16 ran first in the same wave and changed the shared backend (`docs/contract-gaps/lms-phase-16-student-clarity.md`); Phase 17's plan check must run against that landed code (ROADMAP, "Execution order").

This discussion writes records only. It changes no production code, specification, JDL, content type or grant.
</domain>

<decisions>
## Decisions and reasons

### Gates and scope

- **P17-01:** Stop after this context and the two records, awaiting the operator. Reason: ROADMAP "Decisions first" names decision 3 (Phase 17 part) and decision 4 for this phase; earlier approvals (Phases 15 and 16) do not extend to them. Decision 4 is recorded in its own file because it can be decided independently: if the operator keeps Reset only, TUT-12 and success criterion 5 are deferred and the rest of the phase proceeds.
- **P17-02:** Keep everything landed in Phases 10 to 16: centre time (`Australia/Sydney`, `en-AU`), the To mark and Ready to publish names (Phase 15), document-level refusal status, the marking workspace layout from Phase 12 (UIX-09), WorkList, ScrollableTable and the StatePanel family, Knowledge point wording for Tutors. Navigation and Tutor Home composition stay in Phase 18; this phase links to new destinations from existing Tutor pages (class page, marking, Insights) without redesigning the shell.
- **P17-03:** Objective-test correctness keeps its v1.0 boundary (released by the Student's own submission, P16-21). Writing marks stay Tutor-publish-only (D-14). An amendment is a Tutor publish, never an automatic or AI release.

### Roster and gradebook (TUT-08, TUT-09)

- **P17-04:** One new Tutor read, the class gradebook, serves both the roster (TUT-08) and the gradebook (TUT-09). It returns the complete column list (the class's writing homework and MODULE online tests, in module order) and paginated Student rows with one cell per column. Reason: a roster with per-item status is a gradebook; two reads of the same cells would drift. The roster view is the gradebook filtered to one column ("who hasn't submitted the recount", success criterion 1).
- **P17-05:** Cell states. Writing: `NOT_SUBMITTED` (no submission, or a draft; the Tutor never learns that a draft exists or reads its text), `TO_MARK`, `READY_TO_PUBLISH` (saved marking, unpublished; the Phase 15 split), `PUBLISHED` (with `finalScore` out of the rubric maximum). Tests: `NOT_STARTED`, `IN_PROGRESS`, `MISSED` (Phase 16's rule: known endDate strictly past the server cutoff), `SUBMITTED` (stored percentage). Offline tests show `OFFLINE`, never an online state. Reason: drafts are the Student's private work, and the existing Tutor queue never reads them. Test states reuse Phase 16's definitions so Student and Tutor never disagree.
- **P17-06:** Only Students currently enrolled in the class appear. A Student who left keeps their submissions in the queue (existing behaviour) but leaves the gradebook. Reason: the class projection already lists current `students`; historical membership has no model. Recorded as a limit, not a gap to fix here.
- **P17-07:** The Student page is a Tutor read scoped to the intersection of that Student's classes and the caller's tutored classes: classes, every writing homework and test cell in them, and per-subject test results in time order. It is not the Student's whole record: work in a class the Tutor doesn't teach is absent, and so is the Student's practice. Reason: "across all that Student's work" read as "all the work this Tutor is entitled to see"; anything wider breaks record scope. A Student the caller tutors in no class is refused with the uniform 404 (QA-06).
- **P17-08:** No mastery or practice data on the Tutor Student page in this phase. Reason: mastery mixes classes (Phase 16 item 3), and splitting it by class is a new aggregate no requirement asks for. Deferred.

### Queue and workspace (TUT-10, TUT-11)

- **P17-09:** Extend `GET /api/v1/lms/writing_submissions` additively: `queue` gains `to-mark`, `ready-to-publish` and `published` beside the unchanged `awaiting-marking`; new optional `homeworkId` and `studentId` filters (each must lie inside the caller's tutored classes, otherwise 404); `sort` with `submitted-asc` (the default for new values), `submitted-desc`, `due-asc` and `due-desc`, ties by documentId. Tutor rows gain the class (`documentId`, `name`). Reason: LUAT-022 and P13-01. The old value and the default order keep their meaning, so existing callers are unchanged. This supersedes the "not pursued" P13-01 record as a new proposal, as that record allows.
- **P17-10:** The stat tiles become the queue's filters (To mark, Ready to publish, Published), each from the existing counts read, which already returns `toMark` and `readyToPublish`. No counts change.
- **P17-11:** "Publish and next" is web-only. After an acknowledged publish, the workspace opens the next row of the same queue filter and sort, read fresh from the server; with none left it returns to the queue's empty state. Reason: the next item must come from the server, not from a cached page that may be stale or another Tutor's work.
- **P17-12:** Workspace class context comes from the existing class read; Student history comes from P17-07's read, limited to the same class's earlier published marks. AI suggestions get a wider tab at 1440 px. Reason: LUAT-026 is UI-only once the Student read exists.

### Amending a published mark (TUT-12, decision 4)

- **P17-13:** Recommended answer to decision 4: option (a), amend as a new published version with a note to the Student (REPORT §7, decision 6). Proposed as one Tutor transition, `POST /api/v1/lms/writing_submissions/{submissionId}/amend`. It takes the complete new marking (feedback, correction, rubric, finalScore, a required amendment note and `expectedUpdatedAt`), validates it exactly as publish does, and writes it atomically while the mark stays published. The Student never sees an unpublished gap or a half-edited mark: edits stay in the browser until the single transition succeeds.
- **P17-14:** The version is stored, not derived: three additive, nullable fields on `lms-writing-submission`, `markVersion` (integer, 1 at first publish), `amendedAt` and `amendmentNote`, released to the Student with the mark. Every amendment also appends an `AMENDED` audit event with the previous values. This is a content-type change, so it needs the JDL entry and the gate. Reason: counting audit rows on every list read is fragile (the event log deduplicates by key and was never a version source). The derived alternative is in the record for the operator.
- **P17-15:** Reset stays as it is (it withdraws and clears), and is labelled as the destructive path. Amend does not request AI, does not clear AI drafts, and refuses on unpublished work. Only a Tutor of the class can amend; the owner-first rule (no Tutor amends their own submission) carries over.
- **P17-16:** If the operator chooses (b), keep Reset only: TUT-12 and success criterion 5 move to deferred with the reason, the amend items leave the plans, and the rest of Phase 17 proceeds.

### Insights (TUT-13)

- **P17-17:** One new Tutor read, `GET /api/v1/lms/online_tests/{testId}/insights`, under the existing `function.tests.tutor_insights`. It returns the test title and class, a ten-bin percentage distribution of submitted attempts, per-Student results for the caller's tutored class (state, percentage, submittedAt), and per-question correct, incorrect and unanswered counts with the question's order and stem. `score_stats` and `kp_cohort` stay unchanged. Reason: LUAT-024. Per-Student rows link to the Tutor Student page (P17-07), not to the attempt's answers: there is no Tutor attempt-answer read, and adding one is outside TUT-13.
- **P17-18:** Insights count submitted attempts only and say how many. An empty test shows an honest empty state, not zeros dressed as results.

### Tutor reads of class content (TUT-14)

- **P17-19:** Materials and announcements: web-only. The backend already grants (`function.classes.materials`, `function.classes.announcements`) and scopes (`tutor-material`, `tutor-announcement`) them for Tutors. P10-01's labelled non-links are replaced by links. Research must confirm with a live Tutor read before planning relies on it.
- **P17-20:** Homework: new Tutor branch on the existing `GET /api/v1/lms/writing_homeworks/{homeworkId}` and the class-filtered list, with a grant to Tutor under a new function `function.homework.tutor_read`. The projection carries the prompt, rubric criteria and dates, and no submission or Student data. The Tutor homework page links to the queue filtered to that homework (P17-09). Reason: the reads are Student-only today, so the Tutor needs a grant and a record branch; reusing the Student homework page would cross the Student branch.

### Isolation, release and verification

- **P17-21:** Every new read is Tutor-only: the class's `tutors` relation, the uniform 404 for foreign or unknown identifiers, no cross-application grant, a dual Tutor/Student token never reaching Student data through a Tutor read, and private no-store responses. Tutor Analyst against Tutor One's class, Student and test is a named test for every new read (success criterion 7).
- **P17-22:** Verification follows `SingleAgentPrompt.md` "Validation scope": the backend tests the change set reaches, plus the authorization matrix (new routes, grants and catalogue entries) and the served-operations test, and `pnpm --dir apps/csrm api:check`. The CSRM Phase 8 performance spec runs only if a measured path changes. LMS typecheck and lint, related unit tests, Tutor journey E2E in both themes, axe and no-overflow at 320, 375, 768 and 1440, and a repeat of the Tutor journeys in `.planning/workstreams/lms/uat/product-gaps/JOURNEYS.md`.
- **P17-23:** Before backend execution, merge in the default branch's backend changes if any, and re-run the plan check against Phase 16's landed backend.
- **P17-24 (execution, 2026-11-27):** "Uniform 404" is met as a uniform refusal. For path identifiers the shared record-scope policy refuses a foreign or unknown record with the same 403 for every LMS read, as it always has; the new services answer 404 for an out-of-scope narrowing identifier (queue homeworkId/studentId, gradebook columnId, Student page and insights classId). Every page answers 404 (QA-06), and no refusal carries record data. Reason: changing the shared policy's status would reach every LMS and CSRM consumer, which no item approves.
- **P17-25 (execution, 2026-11-27):** the queue's homeworkId, studentId and sort are accepted only with a queue view; without one (any Student request) they are a 400. This is the record's "the Student branch refuses the new parameters".
</decisions>

<canonical_refs>
## Canonical references

- `AGENTS.md`, `CONTEXT.md`, `.planning/PROJECT.md`, `SingleAgentPrompt.md`, the root LMS workstream brief (`*Prompt.LMS.md`): repository rules, shared backend, Validation scope, LMS hard constraints.
- `.planning/workstreams/lms/PROJECT.md`, `STATE.md`, `ROADMAP.md` (Phase 17, Standing rules, Operator decisions), `REQUIREMENTS.md` (TUT-08 to TUT-14).
- `.planning/workstreams/lms/uat/product-gaps/FINDINGS.md` (LUAT-022, 024, 025, 026, 032, 033, 038), `REPORT.md` §7 (decisions 6 and 7), `V2.0-MILESTONE-INPUT.md` (Phase 17), `JOURNEYS.md`, `CAPABILITY-MATRIX.md` (K11).
- `docs/contract-gaps/lms-phase-17-tutor-workspace.md`, `docs/contract-gaps/lms-phase-17-amend-published-mark.md`: this phase's proposals.
- `docs/contract-gaps/lms-phase-15-response-shapes.md`, `docs/contract-gaps/lms-phase-16-student-clarity.md`, `docs/contract-gaps/lms-marking-queue-status-filters.md`, `docs/contract-gaps/lms-tutor-marking-queue.md`, `docs/contract-gaps/lms-writing-transitions.md`: earlier boundaries.
- `.planning/workstreams/lms/phases/10-role-correct-journeys-and-error-recovery/10-CONTEXT.md` (P10-01, P10-02), `12-marking-workspace-redesign/12-CONTEXT.md`, `13-dashboards-lists-and-progress/13-CONTEXT.md` (P13-01), `15-fix-what-is-there-gap-closure/15-CONTEXT.md`, `16-student-clarity/16-CONTEXT.md` and `16-VERIFICATION.md`.
- `docs/migration/lms/MIGRATION-BRIEF.md` (D-14, D-25, D-26), `docs/references/specification.json`, `docs/references/idambox-datamodel.jdl`, `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json`, `docs/contract-gaps/lms-domain-seeds-people.md` (Tutor One, Tutor Analyst).
- `.planning/workstreams/lms/milestones/v1.0-ROADMAP.md` (Standing gate), `docs/performance/phase-08-baseline.md`.
- `docs/design/csrm-design-direction.md`, `docs/adr/0009-swappable-design-tokens.md`, `docs/adr/0012-lms-stays-light-only.md`, `docs/guides/lms-voice-guide.md`: UI contract inputs for `/gsd-ui-phase 17`.
</canonical_refs>

<code_context>
## Existing code insights

- `apps/backend/src/lms/writing/transitions.ts`: marking, publish and reset share one guarded transaction (`serve`): Tutor-of-class check, owner-first refusal, `expectedUpdatedAt` concurrency, `validateReviewedMark`, and `appendLmsEvent` for PUBLISHED and RESET. Marking refuses once published (the LUAT-025 dead end). Amend fits as a fourth action on the same path.
- `apps/backend/src/api/lms-writing-submission/content-types/lms-writing-submission/schema.json`: one row per submission; `published`, `releasedAt`, `publishedBy` and private `tutor*`, `ai*`, `finalScore`. No version fields.
- `apps/backend/src/lms/writing/feedback-jobs.ts`: counts already split unreleased work into `toMark` and `readyToPublish` on saved marking (`markedAt`). Reuse that predicate for the queue filter.
- `apps/backend/src/lms/writing/reads.ts`: the queue uses `lmsStableOrder()`; the only filters are `classId` and `queue=awaiting-marking`.
- `apps/backend/src/lms/scope/operations.ts`, `predicates.ts`, `projection.ts`: Tutor branches exist for classes, modules, materials, files, announcements, submissions and test preview/insights; homework reads are Student-only. The Tutor class projection already includes `students`.
- `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json`: Tutor holds materials, announcements, submissions read, marking queue, workspace, publish and tutor insights; homework is Student-only.
- `apps/backend/src/lms/attempts/` and Phase 16's own-attempt summary: the test-state rules the gradebook reuses.
- `apps/lms/src/features/marking`, `classes`, `tutor-tests`, `work`, `shell`: the queue, workspace, class page and Insights to extend. Keep domain rules in typed feature models, outside JSX.
</code_context>

<specifics>
## Review examples

- Tutor One opens English Grade 4 (17 Students), filters the gradebook to the recount and sees the five Students with Not submitted. A Student with a draft also reads Not submitted.
- Sorting the queue oldest first and filtering to the recount returns every matching row across pages; "Publish and next" opens the next oldest recount, then the empty state.
- Tutor One fixes a typo in published feedback: the Student sees the corrected feedback, "Updated by your Tutor" with the date and note, and the previous version is in the audit log. At no moment does the Student see "Your Tutor is checking your writing".
- Tutor Analyst requests Tutor One's class gradebook, Student page, test insights and homework: each is 404 with no record data.
</specifics>

<deferred>
## Deferred and limits

- Mastery and practice on the Tutor Student page (P17-08); per-attempt answer review for Tutors (P17-17); historical class membership (P17-06).
- If decision 4 is (b): TUT-12 and success criterion 5.
- Tutor navigation and Home (Phase 18); schedules and attendance (19); families (20); notifying the Student of an amendment beyond the released note (21); Tutor authoring (22).
- Phase 16's evidence debt (PostgreSQL concurrency evidence) stays with Phase 16.
</deferred>
