---
status: partial
phase: 08-enrolment-exam-links-and-admin-authoring
source: 08-01-SUMMARY.md, 08-02-SUMMARY.md, 08-03-SUMMARY.md, 08-04-SUMMARY.md, 08-05-SUMMARY.md, 08-06-SUMMARY.md, 08-07-SUMMARY.md, 08-08-SUMMARY.md, 08-09-SUMMARY.md, 08-10-SUMMARY.md, 08-11-SUMMARY.md
started: 2026-11-17T22:40:00Z
updated: 2026-11-18T07:15:00Z
audit_acknowledged:
  milestone: v1.0
  at: 2026-11-19
  gap_snapshot: "partial::scenarios=4"
---

## Current Test

[testing paused — 4 items outstanding for the operator]

Results marked `pass` were observed live by the pilot on the date given, with the evidence named. Acceptance stays the operator's: confirm or overturn each result, and run the pending tests. Live setup: `08-EVIDENCE.md`, "Live approval journey" (process-environment launch script, throwaway Keycloak on the committed realm). For tests 6 to 9, start Strapi with LMS enabled and `IDAMBOX_SEED_LMS_UAT=true`, and sign in to `http://localhost:1337/admin` with the local development login.

## Tests

### 1. Public enrolment
expected: Not signed in, open `/enrol`, choose a campus (its classes appear, or a calm "no open classes" note), submit; a confirmation appears that never says an account was created.
result: pass
evidence: live 2026-11-17 at 1440 in EdBright (North Learning Centre, "Thank you, your enrolment has been received"); `e2e/enrol.spec.ts` 10/10 per theme at 375 and 1440 (08-02). Live 2026-11-18 (gap closure): choosing North Learning Centre lists "LMS Development Class A" (08-16 class-campus), then the confirmation.

### 2. Approve an enrolment in Strapi admin
expected: The pending enrolment's Edit View shows an "Approve enrolment" panel; a confirmation dialog; on confirm the status becomes APPROVED and the success names the learner's access.
result: pass
evidence: live 2026-11-17: `POST /lms/enrolments/{id}/approve` 200; status APPROVED; toast "Enrolment approved. The learner can sign in with their Student access." Keycloak account created through ADR 0002 (id equals `externalSubject`).

### 3. The approved learner can set a password
expected: After approval the learner receives sign-in details (the `/enrol` page promises them by email) and can set a password without an administrator.
result: pass
evidence: live 2026-11-18 (08-20, "Gap-closure live journey" in 08-EVIDENCE.md): after approval Keycloak's "Update Your Account" email reached Mailpit for the contact address; its link (client idambox-lms, 72-hour lifespan) opened Update Password, the password was set, and "Back to Application" returned to `/sign-in`. Earlier issue (2026-11-17): no email was sent; closed by 08-15 and lms-enrolment-approval-amendment-2 (question 1, A).

### 4. First sign-in has no extra profile step
expected: The approved learner signs in through Keycloak straight to the dashboard.
result: pass
evidence: live 2026-11-18: Keycloak sign-in went straight to `/dashboard` with no profile step; the Keycloak user carries first name Riley and last name Gapclose, no required actions. Earlier issue (2026-11-17): VERIFY_PROFILE asked for both names; closed by 08-15.

### 5. Student pages through the birthright
expected: Signed in, the learner sees Student navigation only (Dashboard, My Classes, Profile), deliberate empty states with no class yet, and the profile with the enrolment's campus; Tutor pages refuse.
result: pass
evidence: live 2026-11-17 with Keycloak token verification on: dashboard "Welcome back, Avery Live", empty classes state, profile with North Learning Centre, `/marking` "Marking unavailable"; every Strapi call 200.

### 6. Exam link: assign, send, sit, and nothing else opens
expected: In admin Test assignments, assign a test to a Student and send the link; the mail holds the link; `/exam/{token}` lets the holder sit that one test with autosave and timer, ends with "submitted" and no marks; the same token opens no other test and no signed-in page.
result: [pending]
evidence: 08-06 `e2e/exam-link.spec.ts` 88/88 per theme on fixtures and 2/2 per theme against real Strapi with a backend-issued link; 08-10 send, resend and revoke checked live at 1440; exam links and redemption 143/143 file set on PostgreSQL (2026-11-17).

### 7. Online test authoring and DOCX import
expected: With LMS enabled, admin offers Online Test authoring; importing a DOCX yields reviewable questions with equations rendered; saving creates the test.
result: [pending]
evidence: 08-08 live import, review and save at 1440 and 375. Needs the operator's judgement of import quality on a real worksheet.

### 8. Offline exam (OMR) import
expected: Admin offers Offline exam import; recognition is reported unavailable for the configured provider and manual entry grades the paper attempt.
result: [pending]
evidence: 08-09 live check at 1440 and 375. Note: sheets match Students by an eight-digit username, so seeded development people cannot be matched (08-09 decision).

### 9. LMS off: no admin extensions
expected: With LMS disabled, admin shows no LMS pages, menu links, approval panel or math input, and LMS admin routes answer 404; CSRM admin is unchanged.
result: [pending]
evidence: 08-07 live checks with LMS on and off; LMS-off 404 tests in each admin route file (phase union).

## Summary

total: 9
passed: 5
issues: 0
pending: 4
skipped: 0
blocked: 0

## Gaps

- truth: "An approved learner receives sign-in details and can set a password without an administrator"
  status: resolved
  resolved_by: ["08-15", "docs/contract-gaps/lms-enrolment-approval-amendment-1.md", "docs/contract-gaps/lms-enrolment-approval-amendment-2.md"]
  reason: "Pilot reported (live 2026-11-17): no password-setup email after approval; realm disallows reset-password"
  severity: major
  test: 3
  root_cause: "Approval provisions the Keycloak account with UPDATE_PASSWORD but never triggers an execute-actions email; the existing password-setup dispatcher (apps/backend/src/iam/password-setup/) is registered only for IdamBox Users from an identity source, and the realm import sets resetPasswordAllowed false. P8-05 fixed no backend change to the approval itself."
  artifacts:
    - path: "apps/backend/src/lms/enrolment/approve.ts"
      issue: "no password-setup step after the committed approval"
    - path: "apps/backend/src/iam/password-setup/service.ts"
      issue: "eligibility requires an identity source"
  missing:
    - "Operator decision: send Keycloak's UPDATE_PASSWORD action email after approval (shared IAM code, ADR 0002 boundary), or change the /enrol promise and document an admin step"
  debug_session: ""
- truth: "First sign-in goes straight to the dashboard"
  status: resolved
  resolved_by: ["08-15"]
  reason: "Pilot reported (live 2026-11-17): Keycloak VERIFY_PROFILE asked for first and last name"
  severity: minor
  test: 4
  root_cause: "approve.ts builds the IdamBox User with username, email and displayName only; firstName and lastName from the lead are not written, so the mirrored Keycloak user lacks them"
  artifacts:
    - path: "apps/backend/src/lms/enrolment/approve.ts"
      issue: "initial identity values omit firstName and lastName"
  missing:
    - "Write the lead's first and last name on the IdamBox User at approval (changes the approval's exact initial identity values asserted in lms-endpoints-approval)"
  debug_session: ""
