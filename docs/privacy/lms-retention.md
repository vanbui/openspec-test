# IdamBox LMS: what we keep about learners and families, and for how long

**Notice version:** `2026-11-28` (the `privacyNoticeVersion` the family enrolment form sends).
**Approved in:** `docs/contract-gaps/lms-phase-20-families-consent.md` (items 2, 3 and 11) and `docs/contract-gaps/lms-phase-20-ai-consent.md`.

This page is the retention policy the centre applies in the LMS. The privacy notice on the enrolment form (`/enrol/privacy`) summarises it for families.

## What we keep

| Record | What it holds | Kept for | How it is removed |
|---|---|---|---|
| Learner profile and enrolment | Name, contact details, date of birth, year level, school, campus, subjects | While the learner is enrolled with the centre | By the centre on request; there is no automatic deletion yet |
| Guardian link | Which guardian is linked to which learner, how and when; revoked links are kept, marked revoked | While the learner's records exist | Not removed while the learner's records exist |
| Guardian consents | The current consent for AI-assisted marking, photos and recordings, and messages from the centre | While the learner's records exist | Not removed; a guardian can withdraw at any time, and the withdrawal is kept too |
| Consent and link history | Who gave, withdrew, linked or revoked, when, and how (parent, enrolment form, centre) | While the learner's records exist | Not removed while the learner's records exist |
| Centre operation history | Attributed decisions, lifecycle changes, class and data operations, including actions without a learner subject | No deletion schedule in this phase | Append-only; the daily record-opened cleanup does not remove these events |
| "Who opened this learner's records" | Each time a parent, a Tutor or centre staff opened a learner's records (at most one entry per person, record and hour) | **24 months** | Deleted automatically every day once older than 24 months |
| Work, marks and attendance | Submissions, test attempts, published marks and feedback, attendance | While the learner is enrolled with the centre | By the centre on request |

## AI-assisted marking

A Tutor can ask the AI marking assistant for suggested feedback on a learner's writing only when a guardian (or, for an adult learner, the centre on the learner's instruction) has given consent for AI-assisted marking. Without that consent the request is refused. The assistant's suggestions are drafts for the Tutor: nothing reaches the learner or their family unless the Tutor publishes it, and the Tutor decides every mark. If consent is withdrawn, no new suggestions are made; drafts a Tutor already has stay with the Tutor.

## Who sees what

- A learner sees their own classes, work and published marks.
- A parent or guardian sees only the children linked to them: sessions, due work, published marks and feedback, attendance and progress. They never see unpublished marks, AI drafts or a Tutor's private notes.
- A Tutor sees the learners in the classes they teach.
- Centre staff see learner records in the administration panel, and every opening is recorded.
- LMS Administrators read safe learner history through the people Function and centre audit history through the separate audit Function. Learner-history openings are recorded at most once per actor, learner, resource and centre-time hour. Listing the audit history creates no new event.

## Changing this policy

The retention period is set in code (`apps/backend/src/lms/family/retention.ts`, `RETENTION_MONTHS`). Changing it, or adding a deletion, needs a new contract-gap record and a new notice version.

Phase 21 approved centre-operation events may have no learner subject. They have no deletion schedule in this phase; they remain append-only and are not included in the 24-month learner-record-opened cleanup. Import preview expiry and personal row-data cleanup are separate from audit retention (approved operations record §9).
