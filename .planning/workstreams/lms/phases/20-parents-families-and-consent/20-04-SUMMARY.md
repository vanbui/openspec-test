# 20-04 Summary: family enrolment and approval

- `POST /api/v1/lms/family_enrolments` beside the single form, public, app-gated, body-bounded and on the same limiter; `src/lms/enrolment/family.ts` writes one family and one PENDING enrolment per child under the campus row lock, skipping an exact repeat (name plus date of birth per campus); one to six children and age 3 to 25 checked in the service.
- Approval (`approve.ts`): a child without an email of their own is refused `LMS_ENROLMENT_SIGN_IN_REQUIRED` before any write; otherwise the guardian is found by email or provisioned through the same provisioner, gets the Parent Role, an ACTIVE `ENROLMENT` link and the ticked consents; a deactivated guardian or a guardian who is the learner is refused; replays change nothing.

Tests: `lms-family-enrolment.integration` 7/7 (two children one family, repeat, eight invalid shapes, child without email, guardian provisioned once with Parent, link and consents, an existing CSRM person reused with their Roles kept).
