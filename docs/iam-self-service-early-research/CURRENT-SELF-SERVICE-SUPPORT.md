# IAM self-service: what Strapi and Keycloak support today

- **Status:** Early research, not a decision
- **Date:** 2026-11-15
- **Companion:** [FUTURE-SELF-SERVICE-USE-CASES.md](FUTURE-SELF-SERVICE-USE-CASES.md)
- **Related:** ADR 0002 (Strapi provisions Keycloak), ADR 0005 (midPoint is the identity engine), ADR 0006 (midPoint 4.8 LTS), ADR 0010 (LMS identity), `.planning/workstreams/iam/IDENTITY-PROVISIONING-BRIEF.md` decision D17

## Question

Do Keycloak and Strapi already cover three end-user self-service flows, or do we need a self-service web app like the UNSW `selfservice` example (Spring Boot and Wicket, writing passwords and one-time codes into midPoint over REST)?

1. A signed-in user changes their password.
2. A user proves who they are with an email or SMS one-time code, then resets a forgotten password.
3. A user activates their account from an emailed link, then either sets a permanent password or links Google or Microsoft as their federated identity provider.

## Short answer

Keycloak 26 has the building blocks for all three, but today only part of each flow is switched on or reachable.

| Flow | Built into Keycloak 26 | Working in IdamBox today | Missing |
| --- | --- | --- | --- |
| 1. Change password | Yes | Partly: the Keycloak Account Console works, but neither app links to it | A link from CSRM and LMS; a password policy |
| 2. Forgot password, email | Yes, as an emailed link (not a typed code) | No: the realm has "Forgot password" switched off | Turn on `resetPasswordAllowed`; brute-force protection; theming |
| 2. Forgot password, SMS | No | No | A Keycloak extension, a mobile number on the Keycloak user, an SMS gateway |
| 3. Activate with a password | Yes (`execute-actions-email`) | Yes for sourced users, with gaps (below) | Redirect back to the app; manual and LMS users |
| 3. Activate with Google or Microsoft | Partly (identity brokering, account linking) | No: no identity providers are configured | IdP configuration and a custom "password or Google/Microsoft" step |

Because Keycloak holds every credential and Strapi is its only writer, a separate self-service web app that writes passwords somewhere else (the UNSW pattern) does not fit this architecture. The gaps above are configuration, theming and, for SMS and the activation choice, a small amount of Keycloak extension code. They are not a new application.

## How the platform is wired today

- **Keycloak** (26.6.1, realm `idambox`, imported from `docker/keycloak/import/idambox-realm.json`) authenticates every person and stores every credential. Clients: `idambox-csrm`, `idambox-lms`, `idambox-strapi-admin` (service account).
- **Strapi** (`apps/backend`) owns the IdamBox User and is the only writer of Keycloak users through the Admin API (ADR 0002). midPoint never writes to Keycloak (ADR 0005).
- **midPoint** (4.8.14 LTS) reads the Identity Source and provisions IdamBox Users into Strapi over SCIM 2.0. It holds no IdamBox passwords, so midPoint's own self-service (password reset by mail nonce, invitations, identity recovery) acts on the wrong credential store and is not usable for these flows.
- **Mail** goes from Keycloak to Mailpit locally (`smtpServer` host `mailpit`, sender `no-reply@idambox.invalid`).

Realm settings that matter here, as imported (anything not listed takes the Keycloak default):

| Setting | Value | Effect |
| --- | --- | --- |
| `resetPasswordAllowed` | `false` | No "Forgot password?" link on the sign-in page |
| `registrationAllowed` | `false` | No self-registration (intended: ADR 0010) |
| `verifyEmail` | `false` | Email is not verified at sign-in |
| `loginWithEmailAllowed` | `true` | People can sign in with their email address |
| `passwordPolicy` | not set | No length, history or complexity rules |
| `bruteForceProtected` | not set (off) | No lockout after repeated failed sign-ins or resets |
| `identityProviders` | none | No Google or Microsoft sign-in |
| `loginTheme`, `accountTheme`, `emailTheme` | not set | Stock Keycloak look, not BProton |
| `actionTokenGeneratedByAdminLifespan` | not set | Keycloak default (12 hours) for activation links |

## Flow 1: change password while signed in

**Supported by:** Keycloak's Account Console v3 at `/realms/idambox/account`, under "Signing in". It asks for the new password and applies the realm password policy. An application can also send the user to Keycloak with `kc_action=UPDATE_PASSWORD` on the authorization URL (an application-initiated action) and get them back on its own redirect URI.

**Today:** the console is reachable for any realm user with the default `manage-account` role, but nothing in CSRM or LMS links to it. The account menus (`apps/csrm/src/components/shell/account-menu.tsx`, the LMS account menu) offer only sign-out.

**To finish it:** add a "Change password" item to each app's account menu that starts `kc_action=UPDATE_PASSWORD` (it returns the user to the app, unlike the console). Set a realm password policy. Optionally theme the Account Console.

## Flow 2: forgot password

**Supported by:** Keycloak's "reset credentials" flow: choose user (username or email), send reset email, then set a new password. The email holds a one-time link, not a code to type. Keycloak's response doesn't reveal whether the account exists. If the user has TOTP, the "Reset - Conditional OTP" step asks for it.

**Today:** switched off (`resetPasswordAllowed: false`), so there is no "Forgot password?" link. Brute-force protection is also off.

**To finish it (email):** set `resetPasswordAllowed: true`, turn on brute-force protection, set the user action-token lifespan, and theme the sign-in and email templates.

**SMS or a typed email code:** Keycloak has no built-in SMS or email-code authenticator. The best-maintained open-source option is [`netzbegruenung/keycloak-mfa-plugins`](https://github.com/netzbegruenung/keycloak-mfa-plugins) (Apache-2.0, release v26.8.0-1 on 2026-10-13, any SMS gateway with an HTTP API). Using it needs:

- a copy of the reset-credentials flow with the code step after "choose user";
- the extension built and pinned in the Keycloak image, following the ADR 0006 rules for third-party bundles;
- a mobile number on each Keycloak user. That number would come from the Identity Source through midPoint and Strapi, which is a contract change. A number the user enters themselves can't be trusted to recover the account.
- Not yet verified: whether this extension works inside the reset-credentials flow; its README documents only the sign-in flow.

The commonly cited `dasniko/keycloak-2fa-sms-authenticator` was archived on 2025-05-07 and is marked demo only.

## Flow 3: account activation

**Supported by (password path):** Strapi's password-setup module (`apps/backend/src/iam/password-setup/`). After a sourced IdamBox User's create commits and Strapi has provisioned the Keycloak account, Strapi calls `PUT /admin/realms/idambox/users/{externalSubject}/execute-actions-email` with `["UPDATE_PASSWORD"]` (D17). Keycloak emails an action-token link. Opening it asks the person to set a password, and the account is ready.

- New Keycloak accounts are created with the `UPDATE_PASSWORD` required action and no password (`apps/backend/src/keycloak/provision-idambox-user.ts`), so even without the email the person must set a password at their first sign-in.
- The email goes only to an active, unprotected, sourced user who has a Keycloak subject and is not a registered Identity Source service identity (`readPasswordSetupEligibility`).
- An operator can resend an unsent or expired link with the resend command (`apps/backend/src/iam/password-setup/resend-cli.ts`). Whether the new link invalidates the old one is still unproven (noted in `service.ts`).
- Every attempt is logged as `iam.password_setup_email` with a closed set of outcomes and no secrets.

**Gaps in the password path:**

- The call sends no `client_id` or `redirect_uri`, so after setting a password the person lands on a Keycloak "account updated" page instead of CSRM or LMS.
- Manual users are created with the required action but get no email. An administrator has to tell them to sign in, or set a password for them.
- LMS enrolment approval, which provisions an IdamBox User through `provisionNewIdamboxUser`, is LMS Phase 8 and not built yet. Whether it sends the activation email is open.
- The link lifespan is the Keycloak default and is not set on purpose.
- The email uses Keycloak's stock template and wording.

**Google or Microsoft instead of a password (not supported today):**

- Keycloak can broker Google and Microsoft (Entra) sign-in and link the result to an existing user, either through the first-broker-login flow (for example, "verify existing account by email") or from a signed-in session with `kc_action=idp_link:<alias>`.
- An activation email cannot carry an IdP-link step. `execute-actions-email` can't offer an "either/or" choice, and Keycloak's `idp_link` action is skipped when no IdP alias is given.
- No identity providers are configured in the realm.
- Offering "set a password **or** link Google/Microsoft" from the activation link therefore needs one custom piece. The options are in the future-use-cases document, item F1.

## What we could reuse, and what we would not

| Option | Fit | Why |
| --- | --- | --- |
| Keycloak core 26.x | Use | Already the credential authority; covers flows 1, 2 (email) and 3 (password) |
| `netzbegruenung/keycloak-mfa-plugins` | Candidate | SMS and email codes; maintained; must pass a compatibility gate in the reset flow |
| Keycloakify (MIT, v11.16.4, 2026-10-21) | Candidate | React-based theming of Keycloak sign-in, account and email pages to BProton |
| midPoint 4.8 self-service | Don't use | Acts on midPoint's own credentials; no SMS; can't link Keycloak IdPs |
| Phase Two extensions (magic link, orgs) | Avoid | Elastic License 2.0, not an open-source licence |
| LTB Self Service Password | Don't use | LDAP only |
| Zitadel, Authentik, Ory Kratos, Janssen | Don't use | Separate identity providers that would replace Keycloak |
| The UNSW `selfservice` pattern | Don't use | Writes passwords and codes into midPoint; conflicts with Keycloak as the credential store and Strapi as its only writer |

Sources checked 2026-11-14: Keycloak server administration and development guides and release notes 26.0 to 26.8 (keycloak.org), Keycloak source on GitHub (`IdpLinkAction.java`, account-ui), Evolveum midPoint documentation (docs.evolveum.com), and the GitHub repositories named above.

## Quick wins that need no new code

These finish flows 1 and 2 (email) and tidy flow 3 (password) using only configuration and small app changes:

1. Set a realm password policy and turn on brute-force protection.
2. Turn on `resetPasswordAllowed`.
3. Add a "Change password" item to the CSRM and LMS account menus using `kc_action=UPDATE_PASSWORD`.
4. Send `client_id` and `redirect_uri` with `execute-actions-email` so activation returns the person to their app.
5. Set the admin and user action-token lifespans deliberately.
6. Theme the Keycloak sign-in, account and email pages to BProton.
