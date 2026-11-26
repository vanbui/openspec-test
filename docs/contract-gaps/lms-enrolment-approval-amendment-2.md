# lms-enrolment-approval amendment 2: the password-setup redirect URI and the approve response schema

Phase 8 gap closure (ENR-02), workstream `lms`. Amends `docs/contract-gaps/lms-enrolment-approval-amendment-1.md` (approved by vanbui, 2026-11-18). Raised while implementing plan 08-15 (`.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/08-15-PLAN.md`, Task 4). Two questions, each the operator's decision.

Operator approval: approved — vanbui — 2026-11-18 — question 1: A (realm-redirect); question 2: A (add the optional field)

Affected workstreams: csrm, lms, iam

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | Question 1: none. Question 2, option A only: `apps/csrm/src/lib/api/generated/schema.d.ts` gains one optional LMS field, because the CSRM client is generated from every component in the shared contract. | Additive. |
| lms | Question 1 decides whether real password-setup emails can be sent. Question 2 decides whether the documented approve response matches what the route returns. | Additive. |
| iam | Question 1, option A only: the committed development realm's `idambox-lms` client gains one redirect URI. | Additive. |

## Question 1: the redirect URI Keycloak refuses

Amendment 1 sends `redirect_uri=${LMS_PUBLIC_URL}/sign-in` with `client_id=idambox-lms`. Keycloak's execute-actions-email answers 400 "Invalid redirect uri." for any redirect URI that does not match the client's valid redirect URIs (`UserResource.verifySendEmailParams`). The committed realm (`docker/keycloak/import/idambox-realm.json`) lists only `http://localhost:3001/api/auth/callback/keycloak` for `idambox-lms`, and amendment 1 says the realm file is unchanged. As implemented, every real send would report `failed`, and amendment 1's live test (password set from the email link) cannot pass. The automated tests use a Keycloak double and pass with any option.

- **A. realm-redirect (recommended).** Add `http://localhost:3001/sign-in` to the `idambox-lms` client's `redirectUris` in the committed development realm. Each deployment adds `${LMS_PUBLIC_URL}/sign-in` to its realm client, documented beside the realm's SMTP settings. Cost: one line in the realm file and a realm re-import for local stacks.
- **B. live-only.** Keep the realm unchanged; the 08-20 launch script adds the redirect URI to its throwaway Keycloak through the admin API. Cost: every committed development stack keeps reporting `failed`, and the requirement moves silently to each environment's realm configuration.
- **C. no-redirect.** Send `client_id` and `lifespan` without `redirect_uri`. Keycloak accepts it. Cost: after setting a password the learner is not returned to `/sign-in`; Task 1's call and its tests change.

## Question 2: the approve response component in the shared contract

Amendment 1 says the admin approve response gains `passwordSetup: "sent" | "failed" | "not-configured"` and that the admin routes stay out of `specification.json`. No path in `docs/references/specification.json` uses the approve route, but the component `LmsAdminApproveEnrolmentResponse` is there with `additionalProperties: false`, the generated LMS and CSRM clients contain it, and two backend tests validate the served approve response against it (the LMS authorization matrix, row 47, and the served-projection check in `lms-endpoints-contract.integration`). Adding `passwordSetup` to the response therefore changes the shared contract. Every component reaches the CSRM client, so `pnpm --dir apps/csrm api:check` would report a delta that only the `csrm` workstream may regenerate.

Interim state (plan 08-15, implemented): the approval sends the email after commit and logs its outcome, but the approve response keeps today's documented shape. The approval panel shows the generic approval message, and an approved enrolment shows "Resend password email". The resend route, which has no contract component, returns `{ data: { passwordSetup } }`.

- **A. add the optional field (recommended).** Add `passwordSetup` (optional enum, absent on an idempotent replay) to `LmsAdminApproveEnrolmentResponse`, regenerate the LMS client, and have the `csrm` workstream regenerate its client (a one-field, optional, LMS-only addition). The approve route then returns the field, and the panel shows the outcome messages amendment 1 gives.
- **B. keep the response shape.** Leave the contract unchanged. The approval outcome is visible only in the log and through a resend. Cost: amendment 1's approval-time panel messages ("Approved. A password setup email was sent." and the failed variant) are not shown.

## Decision and how it is implemented

- Question 1, A: `docker/keycloak/import/idambox-realm.json` adds `http://localhost:3001/sign-in` to the `idambox-lms` client's `redirectUris` (nothing else in the realm changes); `lms-token-binding.unit` pins exactly the two URIs. Deployments add `${LMS_PUBLIC_URL}/sign-in` to their realm client; the showcase realm renderer (`docker/showcase/lib.mjs`, demo lane) is handed off to the `demo` workstream.
- Question 2, A: `LmsAdminApproveEnrolmentResponse.data` gains optional `passwordSetup` (`sent`, `failed`, `not-configured`; absent on an idempotent replay) in `docs/references/specification.json` and the backend schema copy. The approve route returns it, and the panel shows amendment 1's outcome messages. The LMS client is regenerated. The CSRM client is regenerated only to keep `pnpm --dir apps/csrm api:check` clean (a mechanical, optional, LMS-only field); it is recorded as a handoff to the `csrm` workstream.

## Rollback

Question 1, A: remove the one redirect URI. C: restore the `redirect_uri` parameter. Question 2, A: remove the optional field and regenerate both clients.
