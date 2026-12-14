---
phase: "19"
slug: "timetable-and-attendance"
workstream: lms
requirements: [SCH-01, SCH-02, SCH-03, SCH-04, SCH-05]
status: approved
reviewed_at: "2026-11-28"
created: "2026-11-28"
shadcn_initialized: true
preset: new-york
---

# Phase 19 — Timetable and attendance UI design contract

## Scope and authority

The week view, the Tutor roll, the Student attendance history, the timetable sections of class pages and Homes, and the Strapi admin "Generate sessions" page and session actions, for SCH-01 to SCH-05 and ROADMAP Phase 19 success criteria 1–5. Both builds: `edbright` (default) and `bproton`, light only (ADR 0009). No new runtime dependency and no new shadcn primitive beyond those in `apps/lms/src/components/ui`.

Binding inputs, in precedence order: `19-CONTEXT.md` P19-01 to P19-22; the approved records `docs/contract-gaps/lms-phase-19-timetable-attendance.md` and `lms-phase-19-schedule-maintenance.md` (option A); the Phase 15 to 18 UI-SPECs (WorkList, StatePanel family, LocalTime, centre time `Australia/Sydney` `en-AU`, the STU-10 unsaved-changes guard, role navigation); `docs/guides/lms-voice-guide.md`; `packages/design-tokens/*`.

Status is never colour-only. No raw identifiers, no `UTC`. Sentence case for every label.

## Numbered UI decisions

| ID | Decision |
|---|---|
| UI19-01 | Navigation: "Timetable" (CalendarDays) `/timetable` for anyone holding `Timetable:My Week` with `GET:/api/v1/lms/sessions`; Student in "Learn" after My classes, Tutor in "Teach" after Classes; a person with both roles sees it once, in Learn. Current for `/timetable` and `/timetable/sessions/[id]/roll`. "Attendance" (ClipboardCheck is Marking's, so UserCheck) `/attendance` for a Student holding `Timetable:My Attendance`, in "Learn" after Timetable. |
| UI19-02 | Week view (`/timetable`): PageHeader "Timetable", intro "Your sessions this week." Week navigation as links: "Previous week", "This week", "Next week" (`?week=YYYY-MM-DD`, the Monday in centre time; any other value is a 404). The range line under the header: "Monday 1 December to Sunday 7 December". |
| UI19-03 | Days: one section per day of the week that has sessions, h2 "Monday 1 December" (with "Today" prefixed for today: "Today · Monday 1 December"). Days with no session are left out. A week with none: "No sessions this week." plus the week links. |
| UI19-04 | Session row (a list item, not a table): line 1 time range "9:00 am – 10:00 am" and class name (link to the class page); line 2 place: "{campus} · Room {room}", "{campus}", or "Online" with the link "Join online session" (opens in a new tab with its accessible name saying so) only on scheduled sessions. Badges with text: "Cancelled" (warning) with the line-through on line 1 and the change note under it; "Moved" (info) with "Moved from {weekday} {time}" and the note; "Make-up" (info) with "Make-up for {weekday} {d Month}". Tutor rows on scheduled sessions from 30 minutes before the start to 14 days after the end add "Take the roll" (a link button, min 44 px); the week view doesn't know whether a roll is saved, so the roll page shows that. |
| UI19-05 | Roll page (`/timetable/sessions/[sessionId]/roll`): PageHeader "Roll", breadcrumb Timetable › {class name}; the session line (date, time, place). Primary action row: "Mark everyone present" (secondary button) and "Save roll" (primary). One row per Student: name and a single-select group of four large toggle buttons "Present", "Late", "Absent", "Excused" (radio semantics: a `radiogroup` labelled by the name, each option ≥44 px, the selected one filled with a check icon and its text). Choosing Absent or Excused reveals "Reason" (a native select: Sick, Family, Appointment, Travel, Other; required) and an optional "Note for Tutors" text input (200 at most). Unmarked rows show "Not marked". |
| UI19-06 | Roll saving: "Save roll" is enabled when at least one row changed; saving shows "Saving…" on the button, then a LiveMessage "Roll saved {time}." and the saved values become the baseline. A row without a reason when one is required blocks saving with the inline error "Choose a reason." and focus moves to the first invalid row. 409 ROLL_CHANGED: "Someone else changed this roll. Reload to see their changes." with "Reload roll". Closed roll (cancelled or outside the window): the page shows the saved roll read-only with "The roll for this session is closed." Leaving with unsaved changes asks first (the STU-10 guard). On a phone the action row sticks to the bottom of the viewport so Save is always reachable. |
| UI19-07 | Attendance page (`/attendance`): PageHeader "Attendance", intro "Your attendance, newest first." A summary line from the counts: "Present 9 · Late 1 · Absent 1 · Excused 0 · Not recorded 2". WorkList rows: date and time, class, status text ("Present", "Late", "Absent – Sick", "Excused – Appointment"). 25 per page with the existing Pagination. Empty: "No attendance recorded yet." The Tutor note never appears. |
| UI19-08 | Class page: a "Sessions" section (h2) after the class header: the next three sessions of the class from today (UI19-04 rows) and the link "Full timetable" (`/timetable`). A Student also sees "Your attendance" (h2): "Attended {present+late} of {recorded} sessions" and the latest five rows, with "All attendance" (`/attendance?classId=`). A class with no sessions keeps its existing schedule text (P18-12 fallback). |
| UI19-09 | Homes: Student "Next class" and Tutor "Today" read dated sessions (P19-12); a cancelled session today shows with its "Cancelled" badge, never dropped. The Tutor's today rows add "Take the roll". The footnote "Based on each class's usual day." shows only when at least one class has no sessions. Both Homes gain "Changes to your timetable" (h2) when the next 14 days hold a cancelled, moved or make-up session: up to five UI19-04 rows and "Full timetable". Section omitted when there are none. |
| UI19-10 | Strapi admin (option A): menu link "LMS timetable" (`admin::lms.sessions.generate`) opening "Generate sessions": class (combobox of classes), weekday, start time, duration (minutes), campus and room or online link; "Preview dates" lists each date (centre time) and marks existing ones "Already scheduled"; "Create {n} sessions" confirms. On an LMS Session edit view, a side panel "Session changes" (`admin::lms.sessions.change`): "Cancel session", "Move session" (new date and time), "Book make-up" (date, time, place), each requiring a change note shown to the class, and each confirmed in a dialog. |

## States

Every page and section: LoadingState/Skeleton while streaming, StatePanel with a section Retry on failure, the page 404 on refusal (pages), ExpiredState via the existing session-ended redirect, the existing rate-limited copy.

## Responsive and accessibility

- 320, 375, 768 and 1440 px in both themes: no horizontal page overflow; class names and notes wrap.
- The roll at 375 px: every target ≥44 px; the four options fit one row at 375 px with the text visible (no icon-only state).
- Each day is a `section` labelled by its h2; cancelled meaning is carried by the badge text, not the strike-through.
- axe clean for every touched route in both themes; keyboard-only completion of the roll (Tab between Students, arrows within a group, Enter on Save).
