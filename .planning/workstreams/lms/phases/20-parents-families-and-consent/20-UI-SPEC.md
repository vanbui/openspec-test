---
phase: "20"
slug: "parents-families-and-consent"
workstream: lms
requirements: [FAM-01, FAM-02, FAM-03, FAM-04, FAM-05, QA-08]
status: approved
reviewed_at: "2026-11-28"
created: "2026-11-28"
shadcn_initialized: true
preset: new-york
---

# Phase 20 — Parents, families and consent UI design contract

## Scope and authority

The Parent navigation, Home and child pages, the consent form, the family enrolment form at `/enrol`, the marking workspace's consent state, the five development chooser personas, and the Strapi admin family and learner-history pages, for FAM-01 to FAM-05, QA-08 and ROADMAP Phase 20 success criteria 1–6. Both builds: `edbright` (default) and `bproton`, light only (ADR 0012). No new runtime dependency and no new shadcn primitive beyond those in `apps/lms/src/components/ui`.

Binding inputs, in precedence order: `20-CONTEXT.md` P20-01 to P20-24; the approved records `docs/contract-gaps/lms-phase-20-families-consent.md`, `lms-phase-20-parent-role.md`, `lms-phase-20-ai-consent.md` and `lms-phase-20-personas.md` (all option A); the Phase 15 to 19 UI-SPECs (WorkList, StatePanel family, LocalTime, centre time `Australia/Sydney` `en-AU`, the STU-10 unsaved-changes guard, role navigation and its union rule, the Phase 19 session row and attendance list); `docs/guides/lms-voice-guide.md`; `packages/design-tokens/*`.

Status is never colour-only. No raw identifiers, no `UTC`. Sentence case for every label. Parents are addressed as "you" and the child by first name.

## Numbered UI decisions

| ID | Decision |
|---|---|
| UI20-01 | Navigation: a "Family" group for anyone holding `Family:My Children` with `GET:/api/v1/lms/me/children`: "My children" (Users icon) `/children`. Current for `/children` and every `/children/[studentId]/…` page. With the union rule (P18-05), a Parent who is also enrolled or a Tutor sees Home once, then Family, then their other groups. A Parent with no other role sees Home and My children only. Refines P20-22: the child is held in the path (`/children/[studentId]`), not a query string, so each child page is one server-checked URL. |
| UI20-02 | Home for a Parent (`/dashboard`): h2 "Your children", one card per child (first and last name, year level "Year 2", class names), each with three lines when present: "Next session: {weekday} {time} · {class}", "Due this week: {n} items" and "Latest result: {title} · {score}", and a link "View {first name}". Sections stream and fail on their own (P18-08). A Parent whose links are all revoked: "No children are linked to your account. Contact the centre if this looks wrong." |
| UI20-03 | `/children`: PageHeader "My children", the same cards as UI20-02. One child only: the page still lists the one card (no redirect, so the URL stays stable). |
| UI20-04 | Child pages: `/children/[studentId]` (Overview) and `/children/[studentId]/{timetable,work,results,attendance,progress,consents}`. Breadcrumb: My children › {first name}. PageHeader "{first name} {last name}" with the year level as the description. A tab-style link list (`nav` labelled "{first name}'s pages", each link ≥44 px, `aria-current="page"` on the current one, horizontally scrollable at 320 px with no page overflow): Overview, Timetable, To do, Results, Attendance, Progress, Consents. A sibling switcher (a native select labelled "Child", only with two or more children) keeps the current tab. An unlinked or unknown `studentId` is the uniform 404 page (QA-06). |
| UI20-05 | Overview: the next three sessions (Phase 19 rows, no online link), "Due soon" (up to five work rows), "Latest results" (up to three) and "Attendance": "Attended {present+late} of {recorded} sessions this term", each section with a "See all" link to its tab. |
| UI20-06 | Timetable tab: the Phase 19 week view (UI19-02 to UI19-04) for the child, with `?week=`; no "Join online session" link and no "Take the roll". Cancelled, moved and make-up rows as in Phase 19. |
| UI20-07 | To do tab: WorkList rows with title, class, due date ("Due Friday 5 December, 5:00 pm") and the child's state as text ("Not started", "In progress", "Submitted", "Marked"), never a link into the child's work: parents read, they don't act as the child (P20-08). Empty: "Nothing due for {first name}." |
| UI20-08 | Results tab: published writing marks (title, class, "Score 8 out of 10", published date, and the published Tutor feedback in a SecondaryDetails "Read the Tutor's feedback") and submitted test scores ("Score 14 out of 20, submitted {date}"). Never draft, unpublished or AI text. Empty: "No published results for {first name} yet." |
| UI20-09 | Attendance tab: the Phase 19 attendance list (UI19-07) with the counts line, no Tutor note. Progress tab: the Student mastery and score-trend summary (the Phase 16 components) with "{first name}'s progress" headings. |
| UI20-10 | Consents tab (`/children/[studentId]/consents`): PageHeader "Consents for {first name}". Three fieldsets, each a radio group "Give consent" / "Withdraw consent" with a plain explanation above it: AI-assisted marking ("Tutors can ask the AI marking assistant for suggested feedback on {first name}'s writing. A Tutor always reviews and decides the mark; nothing from the assistant reaches {first name} unless the Tutor publishes it."); Photos and recordings; Messages from the centre. Each shows its status as text ("Given 3 December 2026", "Withdrawn …", "Not recorded"). "Save consents" (primary), enabled only after a change; LiveMessage "Consents saved."; 409: "These consents changed while you were editing. Reload to see the latest." with "Reload". The STU-10 leave guard applies. A link "How we use and keep your family's information" goes to the privacy notice. |
| UI20-11 | Family enrolment form (`/enrol`): "Your details" (first name, last name, email, phone, relationship as a native select: Parent, Guardian, Carer), "Campus", then one "Child {n}" fieldset per child (first name, last name, date of birth with a native date input, year level select Year 1 to Year 12, school, subjects as a checkbox group from the campus's subjects, the child's own email marked optional with the hint "Leave blank if {first name} doesn't have one", and the three consents as checkboxes with the UI20-10 explanations, unticked by default). "Add another child" (secondary, up to six) and "Remove child {n}" (on children after the first). A privacy notice block with a required checkbox "I have read the privacy notice" and the notice link. Errors inline per field, with an error summary at the top that links to each field and receives focus on submit. Confirmation lists each child stored: "We have received the enrolment for Pip Ngata and Ari Ngata." plus "The centre will contact you at {email}." |
| UI20-12 | Privacy notice page (`/enrol/privacy`, public): what is collected, why, who sees it, AI-assisted marking and consent, and the retention periods from `docs/privacy/lms-retention.md`, with its version (the `privacyNoticeVersion` the form sends). |
| UI20-13 | Marking workspace: with `aiConsent: NOT_GIVEN`, the "Request AI suggestions" control is replaced by a note in the AI panel: "AI suggestions are off for this learner: no guardian consent." (an `info` callout with an icon and the text; no button). A request that still meets `AI_CONSENT_REQUIRED` (consent withdrawn meanwhile) shows the same text in the panel's LiveMessage and the panel switches to the note. Hand marking, save and publish are unchanged. |
| UI20-14 | Development chooser: the five personas after the existing four, each with a one-line description: "Pip Ngata — Year 2 Student", "Year 11 Student", "Tutor Two — second Tutor of two classes", "Parent One — two children", "New Student — no classes yet". |
| UI20-15 | Strapi admin (LMS-gated): menu link "LMS families" (`admin::lms.families.manage`) opening a learner search (name or email), then a learner page with "Guardians" (each link: name, email, relationship, linked date, source; "Revoke link" with a confirming dialog) and "Link a guardian" (find an IdamBox User by email, relationship), and "Consents" (current status per kind, "Record consent from a form" with kind, status and a required note). "Learner history" (`admin::lms.learner-history.read`): a paginated table, newest first: when (centre time), who (name and role), what ("Opened results", "Consent for AI-assisted marking given", "Guardian linked"), with a filter by kind of event. |

## States

Every page and section: LoadingState/Skeleton while streaming, StatePanel with a section Retry on failure, the page 404 on refusal (pages), ExpiredState via the existing session-ended redirect, the existing rate-limited copy. The family enrolment form keeps entered values on a failed submit and never shows "received" for anything not stored (ENR-06).

## Responsive and accessibility

- 320, 375, 768 and 1440 px in both themes: no horizontal page overflow; the child tab list scrolls within itself; cards stack at 375 px.
- Every target ≥44 px (tabs, switcher, consent radios, Add and Remove child).
- Each child fieldset has a legend "Child {n}: {first name}" once a name is typed (live-updated, not announced on every key); removing a child moves focus to the previous child's legend.
- axe clean for every touched route in both themes; keyboard-only completion of the family form and the consent form.
