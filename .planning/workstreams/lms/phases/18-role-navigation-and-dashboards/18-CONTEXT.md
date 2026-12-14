# Phase 18: Role navigation and dashboards - Context

**Gathered:** 2026-11-28
**Status:** Discussion complete. No operator gate: ROADMAP Phase 18 names no decisions first and no contract or datamodel change. Ready for the UI contract and planning.
**Mode:** Unattended. Gray areas were settled by choosing the option that stays UI-only, claims nothing the data cannot prove, and fails closed.

<domain>
## Phase boundary

NAV-01 to NAV-04 only (`.planning/workstreams/lms/REQUIREMENTS.md`; Phase 18 of `.planning/workstreams/lms/ROADMAP.md`). Student and Tutor navigation are rebuilt from REPORT.md §6, Profile moves into the account menu, and each role's Home is recomposed so that no item type crowds out another. Findings LUAT-028, LUAT-029 and LUAT-031. Carry-in 7.8 (look and feel in both themes).

Phases 16 and 17 are the hard dependencies; both landed (2026-11-27 and 2026-11-28). The pages navigation points to exist, except three new list pages this phase adds: Student Results, Tutor Students and Tutor Tests.

This phase changes `apps/lms` only. No `apps/backend`, `docs/references/specification.json`, JDL, content type, grant, catalogue or shared package changes. So no backend tests, no CSRM checks and no performance spec run (Validation scope; the change set reaches none of them).
</domain>

<decisions>
## Decisions and reasons

### Scope and data

- **P18-01:** UI only, built on reads that exist and that the actor is already granted. Student: the classes list (with `academicPeriod.startDate/endDate` and `classDayTime`), the complete own work inventory (`getWorkInventory`, Phase 16), and class announcements. Tutor: the classes list, the marking counts read (`toMark`, `readyToPublish`, Phase 15), and the class gradebook (Phase 17, `Classes:Gradebook`). Reason: ROADMAP says "none (UI only)"; any new read would need a contract-gap record and an operator gate this phase does not have.
- **P18-02:** Hrefs stay; labels and grouping change. `/dashboard` stays the Home URL (labelled "Home"), `/homework` and `/tests` stay reachable as deep links but leave the Student navigation (they map to "To do" for the current-route marker), `/progress/mastery` stays under Progress. Reason: bookmarks, server redirects and five phases of specs depend on these paths; NAV-01/02 are about what navigation offers, not URLs.
- **P18-03:** New routes: `/results` (Student), `/students` (Tutor) and `/teaching/tests` (Tutor). The Tutor test list cannot use `/tests`, which is the Student list and is in the navigation of a person who is both Tutor and Student (the union rule from Phase 10). Each new page is gated by the same capability as its navigation entry and answers 404 when refused (QA-06).

### Navigation (NAV-01, NAV-02)

- **P18-04:** Student entries, in order: Home, To do, Results, My classes, Practice, Progress. Tutor entries: Home, Marking, Classes, Students, Tests. Profile leaves the main navigation for the account menu (SC3). Reason: REPORT.md §6, LUAT-028, LUAT-029. Sentence case throughout ("My classes", not "My Classes").
- **P18-05:** Gates. To do and Results: Student-eligible (enrolled) and the homework or online tests capability (either). My classes: `Classes:My Classes` and Student-eligible. Classes (Tutor): `Classes:My Classes` and the marking capability. Students: `Classes:Gradebook` with the gradebook operation. Tests (Tutor): `Tests:Test Insights` with the preview operation. Marking: unchanged. A linked Tutor who is not enrolled sees only Tutor entries; an enrolled Student who is not a Tutor sees only Student entries; a person who is both sees the union: Home once, then the Student entries, then Marking, Classes, Students and Tests. When the person is both, the class list keeps one entry, labelled "My classes". Navigation visibility stays UX only; every page keeps its own server check (D-25).
- **P18-06:** Navigation is grouped under quiet section labels (Student: Work, Learn; Tutor: Teach, with Home and Marking first and unlabelled) only on the desktop sidebar and in the drawer. The groups are presentational `<ul>` lists inside the one `nav` landmark, each labelled by a visually present heading. Reason: REPORT.md §6's sections, without adding landmarks.
- **P18-07:** Account menu (every width): the person's name and email, "Profile" (when the profile capability is held) and "Sign out". The control stays in the top bar at every width, where it already is. Reason: SC3. (Corrected at execution: the top bar already shows the account control on desktop.)

### Student Home (NAV-03)

- **P18-08:** Four sections, in this order, each with its own loading, empty and failure state, and none capped by another: **Next class**, **Due this week**, **Came back**, **News**, then **Your classes**. Reason: LUAT-031, where one shared "Next up" list of six crowded out announcements. Each section fails alone (P13-05 pattern).
- **P18-09:** Due this week lists every Overdue and This week item from the Phase 16 To do buckets (same rule, same centre week), with no cap. Later items appear as one line, "{n} more due later" linking to To do. Reason: SC1 "any due item in one click" read as every item due now; later work is a planned item, not a due one, and listing a term's work on Home would crowd the page. If the inventory is incomplete, the section says so and claims no total.
- **P18-10:** Came back lists results released in the last 14 days, newest first, up to five, then "All results" linking to `/results`. Every result reachable from Home within one click: the five newest directly, the rest through Results. A writing result is a released submission (`releasedAt` in the past); a test result is an own submitted attempt whose result the Student may open (Phase 16 `testStateView` with a result href). Reason: SC1 "any result"; five keeps the page calm, and the link is one click.
- **P18-11:** News lists announcements current in the Student's classes (start in the last 7 days, not ended), newest first, up to three, then "All announcements" (`/announcements`, Phase 16). Its own section, so work never crowds it out.
- **P18-12:** Next class. `classDayTime` is free text ("Saturday 9:00–10:00 am", "Monday afternoon"). A strict parser reads only a leading English weekday name (full or three-letter), optionally followed by a time range it does not interpret. A current class (term not ended, see P18-13) with a recognised weekday yields its next occurrence date in centre time on or after today, inside the class's own dates when given. Next class shows the soonest one: class name, "Today", "Tomorrow" or the weekday and date, and the schedule text as written. Classes whose text has no recognised weekday are not guessed: they appear in Your classes with their schedule text, and if none is recognised the section reads "Your class times are listed under Your classes." Reason: the roadmap's first option for "today's sessions" (ship on the class's current day and time; Phase 19 switches to dated sessions). Never invents a time or a date the text does not give.
- **P18-13:** Past-term classes. A class whose `academicPeriod.endDate` (or, when absent, the class `endDate`) is before today in centre time is past. Home's Your classes lists current classes only, with "Past classes are on My classes." when any were left out. My classes keeps every class but labels past ones with a "Past term" badge (text, not colour) and lists them after current ones. Reason: NAV-03 "labelled or hidden"; hidden on Home, labelled on the list. A class with no dates is current (fails open for visibility, never hides a class the Student needs).
- **P18-14:** Home stays plain: no score, feedback text, correction or essay text enters a Home model (P13-03 still binds). Came back shows the item title, the kind, the release date and, for tests, the own score the list already carries ("{n}%"), never feedback. Writing shows "Feedback ready" without a score: the homework list carries only the release time, never the mark (P13-11), and reading each mark would add a read per result. (Corrected at execution.)

### Student Results page (NAV-01)

- **P18-15:** `/results`: every published writing mark and every own test result, newest first, as one WorkList with the kind, class (when the class map is complete), date and score line; each opens its one result page (writing: `/homework/{homeworkId}`; tests: `/tests/{testId}/result`). Paged client-side at 25 from the complete inventory, with an honest partial state when the inventory is incomplete. Empty: "No results yet. When your Tutor publishes a mark or you finish a test, it appears here." Reason: LUAT-029 "no home for marks".

### Tutor Home (NAV-04)

- **P18-16:** Sections in order: **Today**, **Marking** (To mark and Ready to publish), **Students to follow up**, then **Your classes**. Each fails alone.
- **P18-17:** Today lists the Tutor's current classes whose `classDayTime` weekday (P18-12 parser) is today in centre time, with the schedule text and a link to the class. None: "No classes today." Classes with unrecognised schedule text are not placed on any day. NAV-04's "today's sessions" is met on the class's schedule for now; Phase 19 replaces the source with dated sessions (cancellations and make-ups included). Recorded so verification does not over-claim: Today is "today's classes by schedule", not sessions.
- **P18-18:** Marking shows two linked figures from the counts read, summed across tutored classes: "{n} to mark" (`/marking?state=to-mark`) and "{n} ready to publish" (`/marking?state=ready-to-publish`), plus the per-class To mark tiles that exist today. Fixes the old link text "Open marking ({n} awaiting publish)", which counted To mark under a Ready to publish name. A failed count shows "Count unavailable", never zero.
- **P18-19:** Students to follow up. From the gradebook of each current tutored class (all pages): a Student is listed when they have at least one `MISSED` test, or a writing cell `NOT_SUBMITTED` whose column `dueAt` is before now. One row per Student per class, with the reasons as text ("2 missed tests", "1 overdue homework") and a link to `/students/{studentId}?classId={classId}` (one click from Home; SC2's two clicks hold through Students too). Ordered by number of reasons, then name. Up to eight rows, then "{n} more" linking to `/students?followUp=1`. A failed class read marks the section incomplete and names how many classes could not be checked. Reason: NAV-04; uses only cells the Tutor already reads.
- **P18-20:** Reading every gradebook page of every current class on Home is bounded: classes by the existing page size of the classes list (up to 25 per Tutor; more says "Showing your first 25 classes"), gradebook at 100 rows per page. Each section streams in its own Suspense boundary so Today and Marking never wait for follow-up.

### Tutor Students and Tests pages (NAV-02)

- **P18-21:** `/students`: every Student in the Tutor's current classes (from the gradebooks), one row per Student with their classes listed, sorted by name, with a name filter (client-side, labelled input; no free-text server search exists) and an optional "Needs follow-up" filter (P18-19 rule, `?followUp=1`). Each row links to the Phase 17 Student page. Empty: "No Students in your classes yet." Reason: LUAT-028 student-first way in. A Student enrolled in two of the Tutor's classes appears once.
- **P18-22:** `/teaching/tests`: every online test column across the Tutor's current classes (gradebook `ONLINE_TEST` columns; offline tests listed without links), grouped by class, with the due date and links "Preview" (`/tests/{id}/preview`) and "Insights" (`/tests/{id}/insights`) where the Tutor holds those operations. Reason: REPORT.md §6 "moves out of class module cards"; the class page cards stay.

### Verification

- **P18-23:** Validation scope: LMS typecheck and lint (whole package), the unit tests related to the changed files, the E2E specs that assert navigation, Home, My classes and the new pages, in both themes and both viewport projects, and axe at 320, 375, 768 and 1440 for every touched route. Shell changes reach every page's navigation, so every spec that asserts navigation labels is updated and run, not every spec. A repeat of the Student and Tutor navigation journeys from `uat/product-gaps/JOURNEYS.md` in the browser. No backend, CSRM or performance runs (nothing they cover changes).
- **P18-24:** Not shipped here: dated sessions (Phase 19), the Prep–Year 3 tile Home (Phase 25, CUR), Parent and Admin navigation (Phases 20 and 23), a "Create" section (after ADM-02), and a combined Progress/Mastery page (merged in Phase 16 by link; no change).
</decisions>

<canonical_refs>
## Canonical references

- `AGENTS.md`, `CONTEXT.md`, `.planning/PROJECT.md`, `SingleAgentPrompt.md`, `ClaudeCodexPrompt.LMS.md`.
- `.planning/workstreams/lms/ROADMAP.md` (Phase 18, Standing rules), `REQUIREMENTS.md` (NAV-01 to NAV-04).
- `.planning/workstreams/lms/uat/product-gaps/REPORT.md` §6, `FINDINGS.md` (LUAT-028, 029, 031), `JOURNEYS.md`, `V2.0-MILESTONE-INPUT.md` (Phase 18).
- Phase 13 context (P13-03, P13-05), Phase 15 (To mark / Ready to publish), Phase 16 context and UI-SPEC (To do buckets, own test state, results), Phase 17 context and UI-SPEC (gradebook, Student page, Insights).
- `docs/guides/lms-voice-guide.md`, `docs/design/csrm-design-direction.md`, `docs/adr/0009-swappable-design-tokens.md`, `docs/adr/0012-lms-stays-light-only.md`.
</canonical_refs>
</content>
</invoke>
