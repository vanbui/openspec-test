---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "15"
gap_closure: true
status: Tasks 1-3 complete; Task 4 (operator decision) pending
completed: 2026-11-18
requirements: ["ENR-02"]
---

# 08-15 Summary: password-setup email after approval; names at approval

Implements `docs/contract-gaps/lms-enrolment-approval-amendment-1.md` (approved by vanbui, 2026-11-18), apart from one point the operator now decides (below). Closes UAT F2. F1 is closed in code; a real send still needs Task 4's decision.

## What changed

- `keycloak/admin-client.ts`: `executeActionsEmail(subject, actions, signal, options?)` with optional `clientId`, `redirectUri` and `lifespanSeconds`, sent as `client_id`, `redirect_uri`, `lifespan` in that order and only when given. Before any request it refuses (`KEYCLOAK_CONFIG`) a bad client id, a redirect that is not absolute http(s) without credentials or fragment, a redirect without a client id, or a lifespan that is not a positive safe integer. With no options the request is byte-identical to before (existing exact-URL test unchanged).
- New `lms/enrolment/password-setup.ts`: `LMS_PASSWORD_SETUP_CLIENT_ID = "idambox-lms"`, `readPasswordSetupLifespanHours` (unset 72, 1..168, otherwise the fixed message naming the setting), `sendEnrolmentPasswordSetup` (never throws; `not-configured` without provisioning; `failed` on unusable config, no `externalSubject` or no `LMS_PUBLIC_URL`; 5-second bound; one info line with only the two document ids, trigger, outcome and a closed-set reason), `claimPasswordSetupAttempt` (60-second in-process window per enrolment, shared by approval and resend), `resendEnrolmentPasswordSetup` (400 malformed id, 404 unknown, 409 not eligible: not APPROVED, no user, inactive, protected, identity-source user or no `externalSubject`; 409 inside the window), and a test-only clock seam.
- `approve.ts`: the new user gets `firstName` and `lastName` (trimmed) beside today's values. The transaction reports whether this call made the transition. After commit, outside the reconciliation catch, a transition claims the window and sends with trigger `approval`; a replay sends nothing.
- New `lms/enrolment/password-setup-route.ts`: `POST /lms/enrolments/:enrolmentId/password-setup` (admin type, prefix `/lms`, the approve route's three policies and auth scope), registered only with LMS on, mounted from `registerLmsEnrolmentApprovalRoute`. 401 without a session, 400 for a non-empty body, `{ data: { passwordSetup } }` otherwise. `startLmsEnrolmentApprovalAction` reads the lifespan when LMS is on, so a bad value stops the boot. `lms/admin/boundary.ts` answers 404 for the resend path with LMS off; the approve path is untouched (row 47 still 403).
- Approval panel: an APPROVED entry with the server-reported approve action shows "Resend password email" (in-flight guard, no dialog) and the resend outcome or the 409 server message. The approval toast uses the outcome message when the response carries one.
- `apps/backend/.env.example`: commented `LMS_PUBLIC_URL` and `LMS_PASSWORD_SETUP_LIFESPAN_HOURS=72`, noting that Keycloak sends through the realm's SMTP and no Resend key belongs there.

## Deviations (recorded)

1. **The approve response keeps its documented shape.** Amendment 1 says the response gains `passwordSetup`, but the strict component `LmsAdminApproveEnrolmentResponse` in `specification.json` describes it. The LMS matrix (row 47) and the contract test validate served responses against that component, and the CSRM client is generated from every component. Adding the field would change the shared contract and force a CSRM client regeneration, which this workstream may not do. A trial edit was reverted. The outcome is logged and returned by the resend route; the decision is question 2 of `docs/contract-gaps/lms-enrolment-approval-amendment-2.md` (pending).
2. **The resend route lives in its own file.** The frozen Phase 4 contract checker accepts only ledger routes in `admin-routes.ts`, a ledger route file, and it reads each route's policies inline from the source. The resend route sits in `password-setup-route.ts`, as the other Phase 8 admin routes sit in their own files, and the approve route's literal is unchanged.
3. Planner readings applied as written: a replay sends nothing; an unusable `LMS_PUBLIC_URL` is `failed` (reason configuration); the window is in-process; the not-configured panel text is the planner's.

## Task 4 (operator gate)

`docs/contract-gaps/lms-enrolment-approval-amendment-2.md`, Operator approval: pending. Question 1: the redirect URI the committed realm does not allow (A realm-redirect, recommended; B live-only; C no-redirect). Question 2: the approve response field (A add the optional field, recommended, with a CSRM client regeneration by the csrm workstream; B keep the shape).

## Validation (targeted)

| Check | Result |
|---|---|
| Full 08-15 selection, both engines (disposable PostgreSQL gate): `lms-endpoints-approval`, `lms-enrolment-password-setup.unit`, `keycloak-provisioning` unit + integration, `iam-password-setup` unit + integration, `lms-endpoints-contract`, `lms-admin-ui.unit`, `lms-admin-extensions`, LMS and CSRM authorization matrices, `iam-scim-lifecycle`, `iam-scim-patch`, `iam-scim-routes` | first run 1130/1142; the 12 failures were the response-shape and two test bugs above |
| after the fixes: `lms-endpoints-approval` + `lms-endpoints-contract` + `lms-authorization-matrix`, both engines | 800/800 |
| new block "approval password-setup email" (both engines): one PUT after commit with the exact query and body, not inside a transaction, lead already APPROVED; failed email keeps the approval; not-configured sends nothing; 404/409/rollback/LMS-off send nothing; resend window, eligibility, 400/401/403/404; log lines carry no address, token, secret or subject | pass |
| admin production build; Phase 4 contract check | pass; "contract verified" |
| `specification.json`, committed realm, lockfile; CSRM `api:check` | unchanged; clean |

Pending: the admin browser checks (08-14's double-click sends one POST; 08-15's resend control) need a live Strapi with LMS on and go with 08-20's live session. The live Keycloak and Mailpit journey waits for Task 4.

## Task 4 outcome (2026-11-18)

Operator vanbui approved amendment 2 with question 1 A and question 2 A. Applied in `2cc21984`: the dev realm's `idambox-lms` client allows `http://localhost:3001/sign-in`, pinned by `lms-token-binding.unit`; `LmsAdminApproveEnrolmentResponse.data.passwordSetup` (optional) is in the contract and the backend schema copy; the approve route returns it again (absent on a replay); the LMS client is regenerated, and the CSRM client too, only to keep its `api:check` clean (handoff to csrm); the Phase 4 contract check recognises the approved addition (99/99). The 08-15 selection then passed on both engines, after one replay assertion was fixed. The live journey (08-20) found the side-panel wrapper hiding the resend control on approved entries, fixed in `ab2cd56a`, and confirmed the resend and the one-minute refusal live.
