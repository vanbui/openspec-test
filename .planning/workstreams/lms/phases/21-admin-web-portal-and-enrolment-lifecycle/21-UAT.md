---
status: partial
deferred_by: vanbui
deferred_on: 2026-12-12
deferral: run-after-milestone-close
phase: 21-admin-web-portal-and-enrolment-lifecycle
source: 21-01-SUMMARY.md, 21-02-SUMMARY.md, 21-03-SUMMARY.md, 21-04-SUMMARY.md, 21-05-SUMMARY.md, 21-06-SUMMARY.md, 21-07-SUMMARY.md, 21-08-SUMMARY.md, 21-09-SUMMARY.md, 21-10-SUMMARY.md, 21-11-SUMMARY.md, 21-12-SUMMARY.md, 21-13-SUMMARY.md, 21-14-SUMMARY.md, 21-15-SUMMARY.md, 21-16-SUMMARY.md, 21-17-SUMMARY.md, 21-18-SUMMARY.md, 21-19-SUMMARY.md, 21-20-SUMMARY.md, 21-21-SUMMARY.md, 21-22-SUMMARY.md, 21-23-SUMMARY.md
started: 2026-12-11T20:02:40Z
updated: 2026-12-12
audit_acknowledged:
  milestone: v2.0
  at: 2026-12-13
  gap_snapshot: "partial::scenarios=13"
---

## Current Test

Deferred: tests 2 to 14 will be run after the v2.0 milestone closes.

## Operator deferral

Deferred by vanbui on 2026-12-12 so that the LMS v2.0 milestone can be audited and closed. Tests 2 to 14 (13 tests) have **not** been run by hand. Each `result:` stays `pending` so that `/gsd-audit-uat --ws lms` keeps listing the work still owed. Deferral is not a pass: record the result of each test here when it is run, and raise any issue found as a gap or an item for the next milestone.

Tests 11 (real inbox), 12 (actual family contact) and 13 (hand-driven editor and math) have no automated substitute. The other ten have automated evidence, indexed in `21-VERIFICATION.md`; test 14's evidence covers refused routes and grants, not a look at the Strapi admin pages.

## Tests

### 1. Cold Start Smoke Test
expected: Stop any running backend, Keycloak and LMS web servers. Start the stack from scratch (backend with its migrations/seeds, Keycloak, then the LMS web app). The backend boots without errors, the Phase 21 enrolment-lifecycle upgrade/backfill completes, and signing in as an LMS Administrator opens the admin portal with live data on /admin/enrolments.
result: pass

### 2. Approve into a class or reject with a reason
expected: On /admin/enrolments an Administrator opens a PENDING enrolment, approves it into a class (learner then appears on that class roster) and, on another PENDING enrolment, rejects it with a required reason. An enrolment whose email is the Administrator's own is refused. Navigation shows only the Administrator's permitted sections, and a second-campus record is not reachable for a branch-scoped Administrator.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 3. Waitlist, trial lesson and withdrawal
expected: Approving to WAITLIST provisions the learner without class membership. Booking a supervised trial and recording its outcome returns the learner to the waitlist with no homework/content/attendance access. Explicit placement then adds class membership. Withdrawing preserves work and history and removes membership.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 4. Placement exam link end to end
expected: On /admin/placement an Administrator assigns an ENTRANCE placement and sends the exam link. Opening the link lets the applicant take the test (including any private images); after submission the Administrator completes the placement and makes an explicit class decision. Revoking or withdrawing invalidates an outstanding link.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 5. Term re-enrolment and same-term transfer
expected: Re-enrolling a learner for a later term creates a PENDING successor that needs explicit approval; a duplicate re-enrolment is refused. A same-term transfer moves the learner atomically: source shows TRANSFERRED, successor ENROLLED in the new class, both visible in history.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 6. People, family, consent and history
expected: On /admin/people an Administrator edits a learner profile, links and revokes a guardian, records consent, and sees each change on the person's history page. Self-operations on the Administrator's own person or family are refused.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 7. Classes, Tutors, roster, timetable and roll
expected: An Administrator creates and edits a class, sets its Tutors (cannot add themself), views the roster, generates and changes timetable sessions (cancel/move/make-up) on /admin/timetable, and corrects a session roll after the window.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 8. CSV import of 50 Students with preview
expected: On /admin/data/import an Administrator uploads a 50-row Students CSV, sees a preview listing every row and any row errors with no data written, then commits. Exactly 50 Students appear (pending/unprovisioned). Families and Classes CSV templates preview and commit the same way.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 9. Exports to CSV and XLSX
expected: On /admin/data/export an Administrator downloads roster, gradebook and results files as CSV and XLSX. The gradebook XLSX opens in a spreadsheet app with correct headers and only released (published) marks.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 10. Audit view of every admin action
expected: /admin/audit lists each action performed in tests 2–9 with actor, time, target and reason, filterable, read-only, with safe change details. Opening the audit view itself does not add audit rows.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 11. Configured delivery to a real inbox
expected: With a real mail provider configured, sending a placement exam link or password-setup email from the portal delivers the message to a real inbox, and the link in it works.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 12. Family is told (ENR-07 communication)
expected: After an approval, the Administrator contacts the family for real (phone or in person), records the contact in the portal, and the contact task clears with the event visible in history and audit.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 13. Hand-driven authoring editor and math smoke
expected: In Strapi admin, an author opens an online test, edits a question using both math custom fields by hand, saves, and the math renders correctly when previewed or taken by a learner. MODULE test assignment still works there.
result: pending — deferred for later verification (vanbui, 2026-12-12)

### 14. Retired Strapi admin operations
expected: In Strapi admin the retired operational pages (enrolment approval, family management, session generate/change, exam-link send, learner history) are gone or refuse access, while content authoring and imports remain available.
result: pending — deferred for later verification (vanbui, 2026-12-12)

## Summary

total: 14
passed: 1
issues: 0
pending: 13
skipped: 0
blocked: 0
deferred: 13 (the pending tests; not run)

## Gaps

[none yet]
