---
phase: "18"
slug: "role-navigation-and-dashboards"
workstream: lms
requirements: [NAV-01, NAV-02, NAV-03, NAV-04]
status: approved
reviewed_at: "2026-11-28"
created: "2026-11-28"
shadcn_initialized: true
preset: new-york
---

# Phase 18 — Role navigation and dashboards UI design contract

## Scope and authority

Navigation, the account menu, Student Home, Tutor Home and three list pages for NAV-01 to NAV-04 and ROADMAP Phase 18 success criteria 1–5. Both builds: `edbright` (default) and `bproton`, light only (ADR 0009, ADR 0012). Content, admission, reading order and keyboard behaviour are identical across themes. No new runtime dependency and no new shadcn primitive beyond those already in `apps/lms/src/components/ui`.

Binding inputs, in precedence order: `18-CONTEXT.md` P18-01 to P18-24; ROADMAP Phase 18 and Standing rules; the Phase 11, 13, 15, 16 and 17 UI-SPECs and contexts (WorkList, StatePanel family, LocalTime, centre time `Australia/Sydney` `en-AU`, score lines, To mark / Ready to publish); `docs/guides/lms-voice-guide.md`; `packages/design-tokens/*` and `apps/lms/src/app/globals.css`.

Status is never colour-only. No raw identifiers, no `UTC`. Sentence case for every label.

## Numbered UI decisions

| ID | Decision |
|---|---|
| UI18-01 | Navigation entries and icons. Student: Home (House) `/dashboard`, To do (ListTodo) `/todo`, Results (Award) `/results`, My classes (BookOpen) `/classes`, Practice (Target) `/practice`, Progress (ChartNoAxesCombined) `/progress`. Tutor: Home, Marking (ClipboardCheck) `/marking`, Classes (BookOpen) `/classes`, Students (Users) `/students`, Tests (ClipboardList) `/teaching/tests`. All icons from `lucide-react` (already a dependency), `aria-hidden`. |
| UI18-02 | Grouping. Sidebar and drawer: Home (and, for a Tutor, Marking) first without a label, then labelled groups: Student "Work" (To do, Results) and "Learn" (My classes, Practice, Progress); Tutor "Teach" (Classes, Students, Tests). A person with both roles sees Home, Marking, Work, Learn, then Teach (Students, Tests). The group label is small `lms-nav-group-label` text (`--sidebar-muted`), a `<p id>` referenced by `aria-labelledby` on the group `<ul>`, so the page outline keeps one h1. A group with no permitted entries is not rendered. (Revised at execution: a "Marking" group holding only "Marking" said the same word twice.) |
| UI18-03 | Current-route marker (`aria-current="page"`): To do also for `/homework`, `/homework/[id]`, `/submissions/[id]`, `/tests`, `/tests/[id]` and `/tests/[id]/result|analysis`; Results for `/results`; My classes / Classes for `/classes/**`, `/announcements/**`, materials, recordings and homework-videos; Tests (Tutor) for `/teaching/tests` and `/tests/[id]/preview|insights`; Students for `/students` and `/students/[id]`. Exactly one entry is current, or none. |
| UI18-04 | Account menu. Trigger: the existing ghost button with the User icon and "Account" in the top bar at every width (it already shows on desktop beside the sidebar). Content: identity label (name, email), separator, "Profile" (link item, only with the profile capability), "Sign out". (Revised at execution: the top bar already carries the account control at 1024 px and up, so moving it into the sidebar would only add a second place to look.) |
| UI18-05 | Student Home order and headings (h2): "Next class", "Due this week", "Came back", "News", "Your classes". Page h1 stays the greeting ("Welcome back, {name}"); the intro line becomes "Here’s your week." The "View profile" link is removed (Profile is in the account menu). |
| UI18-06 | Next class: one Card. Line 1: class name (link to the class). Line 2: "Today", "Tomorrow" or "{Weekday} {d Month}" (centre time). Line 3: the schedule text as written. No class with a recognised day: text "Your class times are listed under Your classes." No current class: section omitted only when the Student has no classes at all (Your classes then shows its empty state). |
| UI18-07 | Due this week: WorkList (existing) of Overdue then This week items, Overdue first with the "Overdue" warning badge (text). Below: "{n} more due later" link to `/todo` when Later is non-empty; "View all to do" otherwise. Empty with a complete inventory: "Nothing due this week." with the Later line if any. Incomplete: "Some of your work couldn’t be loaded. Please try again." with "Retry" (reloads `/dashboard`). |
| UI18-08 | Came back: WorkList of up to five results, statuses "Feedback ready" (writing, success tone + text) or "Result ready" (test), the score line as metadata, date "Published {date}" or "Submitted {date}". Footer link "All results". Empty: "Nothing new in the last two weeks." with "All results". |
| UI18-09 | News: WorkList of up to three announcements with class context and "Posted {date}"; footer "All announcements". Empty: "No new announcements." Section omitted when the Student holds no announcement capability. |
| UI18-10 | Your classes: the existing class cards (two columns ≥1024 px) for current classes only; when past classes were left out, the line "Past classes are on My classes." with a link. |
| UI18-11 | My classes list: current classes first, then past classes, each past card with a neutral Badge "Past term". No filter control. |
| UI18-12 | Results page (`/results`): PageHeader "Results", intro "Every mark and test result, newest first." WorkList rows: title, kind label ("Writing" / "Test"), class (when known), date, score line. 25 per page with the existing Pagination (`?page=`). Empty per P18-15. |
| UI18-13 | Tutor Home order (h2): "Today", "Marking", "Students to follow up", "Your classes". h1 greeting unchanged; intro "Here’s your teaching day." |
| UI18-14 | Today: WorkList of today's classes: class name link, schedule text as metadata. Empty: "No classes today." Footnote (metadata): "Based on each class’s usual day." |
| UI18-15 | Marking: two figure tiles side by side ≥640 px, stacked below: "{n}" + "to mark" linking to `/marking?state=to-mark`, "{n}" + "ready to publish" linking to `/marking?state=ready-to-publish`; the whole tile is the link (existing tile pattern, accessible name "{n} to mark"). Then the per-class To mark tiles (existing ToMarkView grid), heading h3 "By class". Count failure: "Count unavailable". |
| UI18-16 | Students to follow up: a list, each row a link "{Student name}" with metadata "{class name} · {reasons}". Reasons text: "{n} missed test(s)", "{n} overdue homework". Up to eight; "{n} more" link to `/students?followUp=1`. Empty (complete): "No one needs following up." Incomplete: "We couldn’t check {n} of your classes." with Retry. |
| UI18-17 | Students page (`/students`): PageHeader "Students"; a GET search form "Find a Student" with a labelled text input (`q`), a native checkbox "Needs follow-up only" (`followUp=1`) and "Show Students", so it works without script; a status line "{n} Students shown". Rows: name link (to the Student page, with `classId` when they share one class), classes as metadata, follow-up reasons as a warning Badge with text when any. Empty and filtered-empty: "No Students in your classes yet." / "No Students match." with "Clear filters". (Revised at execution: filtering as you type needed a client component for no gain on a list of one Tutor's Students.) |
| UI18-18 | Tests page (`/teaching/tests`): PageHeader "Tests"; per class an h2 with the class name and a WorkList of its tests: title, "Due {date}" or "No due date", actions "Preview" and "Insights" as inline links; offline tests show "Offline test" and no links. Empty: "Your classes have no online tests yet." |

## States

Every section and page: LoadingState/Skeleton while streaming, StatePanel with a section Retry on failure, the page 404 on refusal (pages), ExpiredState via the existing session-ended redirect, the existing rate-limited retry-at copy.

## Responsive and accessibility

- 320, 375, 768 and 1440 px in both themes: no horizontal page overflow; long class and Student names wrap (`wrap-anywhere`).
- One `nav` landmark ("Main navigation"); groups are lists labelled by their visible group text. Account menu keyboard: Enter/Space opens, arrows move, Escape closes and returns focus to the trigger.
- Every Home section is a `section` labelled by its h2. Figures are text, not images.
- axe clean for every touched route in both themes; focus moves to the page h1 after drawer navigation (existing behaviour kept).
</content>
</invoke>
<invoke name="Bash">
<parameter name="command">cd /Users/vanbui/src/test/idambox/.planning/workstreams/lms/phases/17-tutor-workspace && sed -n 1,60p 17-08-PLAN.md; sed -n 1,40p 17-VALIDATION.md