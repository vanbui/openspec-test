# lms-enrolment-approval amendment 1: password setup email and names at approval

Phase 8 gap closure (ENR-02), workstream `lms`. Amends the approved records `docs/contract-gaps/lms-public-enrolment-api.md` (approval rules, 04-15) and `docs/contract-gaps/lms-endpoints-approval.md` (decision 7, the admin approval route), and Phase 8 decision P8-05 ("no backend change to the approval itself"). Raised by the 2026-11-17 live journey, UAT gaps F1 and F2 (`.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/08-UAT.md`, tests 3 and 4). Operator decision 2026-11-18: "Configure Keycloak to send an emailed link for newly enrolled user to set their password". ADR 0002 and ADR 0004 are unchanged.

Operator approval: approved — vanbui — 2026-11-18

Affected workstreams: csrm, lms, iam

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | None. No CSRM route, grant, identity path or generated type changes. | Unchanged. |
| lms | Approval sends the learner Keycloak's password-setup email after commit; a new admin route resends it; the new IdamBox User gets the lead's first and last name. | Additive. |
| iam | `KeycloakAdminClient.executeActionsEmail` gains optional `clientId`, `redirectUri` and `lifespanSeconds`. Existing callers pass none and send the same request as today. The identity-source password-setup dispatcher is unchanged. | Additive. |

## Why

- **F1.** `/enrol` tells the visitor the centre "sends sign-in details by email". Approval creates the Keycloak account with the `UPDATE_PASSWORD` required action, but nothing sends it. The existing password-setup dispatcher serves only IdamBox Users from an identity source, and the realm disallows reset-password, so the learner cannot sign in until an administrator sets a password.
- **F2.** Approval writes `displayName` but not `firstName` and `lastName`, so Keycloak's profile check asks the learner for both at first sign-in.

## Proposed change

### 1. Names (F2)

The approval's initial identity values become `username` and `email` (the normalized contact email), `firstName` and `lastName` (the lead's, trimmed), `displayName` (as today), `accountStatus: "active"`, `protected: false`. These are "initial identity values derived from the locked lead", so the rule "approval does not add identity fields" is read as forbidding anything not taken from the lead; this amendment makes that reading explicit. No Role, status, source or points field is added. `apps/backend/src/lms/enrolment/approve.ts` only.

### 2. Password setup email (F1)

- **When.** Only after the approval transaction commits and only when Keycloak provisioning is enabled (`IDAMBOX_KEYCLOAK_PROVISIONING=true`) and the user has an `externalSubject`. With provisioning off (tests, CI, local default) nothing is sent and the response says so.
- **What.** Strapi calls Keycloak `PUT /admin/realms/{realm}/users/{id}/execute-actions-email` with actions `["UPDATE_PASSWORD"]`, `client_id=idambox-lms`, `redirect_uri=${LMS_PUBLIC_URL}/sign-in` and `lifespan` from `LMS_PASSWORD_SETUP_LIFESPAN_HOURS` (integer hours, default 72, allowed 1..168; any other value stops the boot with a message naming the setting). Keycloak sends the email itself through the realm's SMTP settings. The link carries no IdamBox secret and Strapi never sees it.
- **Outcome.** The approval stays committed whatever the email does. The admin response gains `passwordSetup: "sent" | "failed" | "not-configured"`; the approval panel shows "Approved. A password setup email was sent." or, on `failed`, "Approved, but the password setup email could not be sent. Use Resend password email." The call is bounded (5 seconds, as the existing client) and logs only the enrolment and user document ids and the outcome, never the email address or the Keycloak response.
- **Resend.** New admin route `POST /lms/enrolments/:enrolmentId/password-setup`, type `admin`, prefix `/lms`, policies `global::idambox-app-enabled` (lms), `admin::isAuthenticatedAdmin` and `admin::hasPermissions` with the existing action `admin::lms.enrolment.approve`. It works only for an APPROVED enrolment whose provisioned user is active, unprotected, not from an identity source and has an `externalSubject`; otherwise 409. Rate: at most one send per enrolment per 60 seconds (409 within the window). Same request and outcome as above. Like the approval route, it stays out of `specification.json`. With LMS off it answers 404.
- **SMTP.** The committed development realm keeps Mailpit (`docker/keycloak/import/idambox-realm.json`, unchanged). For production the operator points the realm's SMTP at Resend (`smtp.resend.com`, port 465, user `resend`, the Resend API key as password, the verified sender) in deployment configuration; no key enters the repository. Keycloak's own email templates are used; theming them is out of scope.
- `resetPasswordAllowed` stays false.

### 3. `/enrol` wording

Unchanged: "The centre reviews every enrolment and sends sign-in details by email" is now true.

## Tests

- `apps/backend/tests/lms-endpoints-approval.integration.test.ts` (SQLite and PostgreSQL): exact initial identity values including names; with an injected Keycloak client, one execute-actions call after commit with the exact query parameters, none on refusal, rollback or provisioning off; `sent`, `failed` and `not-configured` outcomes; the approval stays committed when the email fails; no email address or token in logs.
- New resend-route cases in the same file: success, 409 for a pending, rejected, identity-source, protected or unlinked user, 409 inside 60 seconds, 401 without an admin session, 403 without the action, 404 with LMS off.
- `apps/backend/tests/keycloak-provisioning.unit.test.ts` and the password-setup unit tests: existing callers send the identical request; the new parameters are encoded only when given.
- `lms-authorization-matrix` and the unchanged CSRM `authorization-matrix`; the iam SCIM tests the shared Keycloak client reaches.
- The approval panel's state unit test, using Strapi's real `FetchError` shape (with review finding B-CR-01).
- Live: the 2026-11-17 journey re-run against the local realm and Mailpit, with the password set from the email link.

## Rollback

Remove the post-commit call, the resend route and the setting, and restore the three initial identity values. Learners already approved keep their names and accounts; an administrator sets a password for anyone left without one.
