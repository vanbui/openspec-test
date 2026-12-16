---
phase: 03-hardening
plan: 05
status: complete
completed: 2026-12-16
requirements: [HARD-05]
---

# Plan 03-05 summary: Keycloak 26.8.3, lockout and password policy

**The committed realm locks an account for 1 to 15 minutes after 10 failed sign-ins and refuses a password under 12 characters. The local stack, the showcase and the Demo all import that realm.**

- **The upgrade alone would have stopped provisioning.** From 26.8.2, Keycloak answers 401 to an admin API call whose token lacks the `kc-admin-api` scope. `idambox-strapi-admin` now has it.
- The policy also applies to imported passwords, and the fixtures' are short, so the first import stopped the server. The realm file now holds the fixtures' hashes. The documented passwords still work.
- The stack commands refuse a `DEMO_PERSONA_PASSWORD` under 12 characters, which would stop Keycloak the same way.
- Every version pin moved, the midPoint journey's included. The realm digest was re-pinned after undoing the four intended changes gave back the old realm exactly.

**A realm imported earlier needs a fresh import.** Without it the backend's calls get 401. `docker/README.md` and `infra/demo/README.md` say how; on the Demo it means a `reset`, which discards its data.

Strapi still accepts a 6-character password for an IdamBox User. Keycloak refuses it and the save rolls back. Raising Strapi's own minimum changes a content type, so it needs a contract-gap record.

## Checks

Against a throwaway Keycloak 26.8.3 with the committed realm:

| Check | Result |
|---|---|
| Sign-in as four fixtures, with the same subject ids | pass |
| The backend's client: create, set password, disable, sign out, delete | pass |
| A 6-character password, and one equal to the email | refused, 400 |
| The right password after 14 wrong ones | refused; another person can still sign in |
| The same client before the scope was added: 26.6.1, 26.8.3 | 200, 401 |

Script tests for the journey, showcase, images and infrastructure pass. The live midPoint journey was not run; `iam` owns it.
