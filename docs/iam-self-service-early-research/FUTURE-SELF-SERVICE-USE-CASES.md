# IAM self-service: use cases to consider later

- **Status:** Parking lot for discussion, not a plan
- **Date:** 2026-11-15
- **Companion:** [CURRENT-SELF-SERVICE-SUPPORT.md](CURRENT-SELF-SERVICE-SUPPORT.md)

Each item says what it is, how it could be delivered on Keycloak, Strapi and midPoint, and the questions to settle before planning it. F1 to F3 complete the three requested flows; the rest are new.

The working assumption throughout: Keycloak holds every credential, Strapi is the only writer of Keycloak users, and midPoint never writes to Keycloak (ADR 0002, ADR 0005).

## Completing the requested flows

### F1. Activation: choose a password or Google/Microsoft

**What:** the activation link offers "set a password" or "use my organisation's Google or Microsoft account". Choosing federation links the IdP to the existing Keycloak user and sets no local password.

**Options:**

- (a) A custom Keycloak required action, themed with Keycloakify, that offers both choices and starts the IdP link.
- (b) No custom code. The activation email links to the app's sign-in page, which offers Google, Microsoft or a password. First-broker-login matches the IdP's verified email to the existing user.
- (c) Two separate emails or links, one per path.

**Open questions:**

- Is the IdP the employer's tenant (Entra tenant, Google Workspace domain), or any personal account? This sets how far the IdP's email can be trusted for linking.
- Is a federated user allowed to also have a password?
- Does an inactive `accountStatus` always block activation? It should.
- Does Strapi need to know which method was chosen, for reporting or for a midPoint attribute?

### F2. Forgot password with an SMS code

**What:** a one-time code sent by SMS, as an alternative to the email link.

**How:** the `netzbegruenung/keycloak-mfa-plugins` SMS authenticator in a copied reset-credentials flow. It must pass a compatibility gate inside that flow first.

**Open questions:**

- Is there a mobile number in the Identity Source?
- The number would travel Identity Source → midPoint → SCIM → Strapi → Keycloak attribute, which is a contract change to the IdamBox User and the SCIM mapping. Is that acceptable?
- Which SMS gateway, and who pays per message?
- What happens to a user with no number?

### F3. Forgot password with a typed email code

**What:** a six-digit code typed into the page instead of an emailed link. It helps people who open mail on another device.

**How:** the email-code authenticator from the same extension.

**Open question:** is a code worth an extension when Keycloak's link already works?

## New self-service use cases

### F4. Forgotten username

Recover the username from an email or mobile number. Keycloak lets people sign in by email (`loginWithEmailAllowed`), which may make this unnecessary. midPoint 4.8's identity recovery does it with correlation, but against midPoint's own data.

### F5. Multi-factor authentication enrolment and management

People enrol and remove TOTP, passkeys (WebAuthn) and recovery codes. All three are native in Keycloak 26, managed from the Account Console. Questions: is MFA required for Security Analysts or admins, and how does someone recover after losing every factor?

### F6. Passkeys and passwordless sign-in

WebAuthn passwordless sign-in is native in Keycloak. It could replace passwords for some groups and changes how F1 is framed.

### F7. Unlink or relink a federated IdP

From the Account Console "Linked accounts" page. Question: may a person unlink their only sign-in method? Keycloak blocks that when no other credential exists.

### F8. Update my profile and contact details

Keycloak's Account Console can edit profile fields, but a sourced user's identity attributes belong to the Identity Source and are read-only in IdamBox (glossary: Sourced user). Self-service edits would have to be limited to attributes IdamBox owns, or sent back to the Identity Source. This needs the attribute-authority question settled first.

### F9. View and end my sessions and devices

Native in the Account Console ("Device activity"). The question is whether to surface it in CSRM and LMS.

### F10. Account unlock

The UNSW app has an unlock flow. Keycloak's brute-force protection, once turned on, can unlock by itself after a wait, or lock permanently and need an administrator. Question: is a self-service unlock (by email or SMS code) needed, or is a time-based lockout enough?

### F11. Request access (self-service role requests)

A person asks for an IdamBox Role (for example Security Analyst), and an owner approves it. IdamBox Roles are granted inside IdamBox (ADR 0005), so this would be a Strapi workflow, or midPoint's request-and-approval feature feeding Strapi. This is a larger IGA topic.

### F12. Delegated administration by a manager or help desk

A manager or help desk resends an activation link, triggers a reset or unlocks an account for someone else. Today only an operator resend command exists (`apps/backend/src/iam/password-setup/resend-cli.ts`). This needs a Function and FunctionAPI in the role catalogue and an audit trail.

### F13. Self-registration for external people

Self-registration is off by design (ADR 0010). It would only matter for audiences outside the Identity Source, such as LMS applicants. Keycloak 26.5+ organization invitations are a candidate.

### F14. Credential-event notifications

Email the person when their password changes, an MFA factor is added or an IdP is linked. Keycloak raises the events; sending the mail needs an event listener or Keycloak email configuration.

### F15. Branded, accessible pages

Theme Keycloak's sign-in, account and email pages to BProton with Keycloakify, to WCAG 2.2 AA. This underpins every item above and should be decided once.

## Questions that cut across every item

1. Are Keycloak-served pages with a BProton theme acceptable, or must self-service live in a Next.js app under `apps/` like CSRM and LMS? This is the main factor in leveraging Keycloak versus building an app.
2. Are pinned, open-source Keycloak extensions acceptable under the ADR 0006 rules (pinned tag, built from source, compatibility gate)?
3. Does self-service cover every human IdamBox User (sourced, manual, LMS), or only sourced workforce users?
4. Glossary: "Account activation" should probably mean "the person sets up their first sign-in method", separate from `accountStatus` being active. This is not yet recorded in `CONTEXT.md`.
5. If this becomes work, which workstream does it go in: the `iam` platform workstream, or a new application workstream?
