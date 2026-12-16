---
phase: 03-hardening
plan: 01
status: complete
completed: 2026-12-16
requirements: [HARD-01]
---

# Plan 03-01 summary: the Demo edge, first administrator and metadata address

**The committed Demo edge refuses administrator registration and SCIM, and gates every console sign-in. Nothing is deployed.**

- `docker/showcase/Caddyfile.demo`: `/admin/register-admin` and `/scim` answer 404. Strapi's sign-in, registration and password-reset paths and Keycloak's `master` realm need the console gate whatever `Authorization` holds. Both edges limit body sizes.
- Bootstrap's first step creates the Strapi administrator from `STRAPI_ADMIN_PASSWORD`, passed on stdin. Every stack command refuses to start without that setting.
- `deploy` installs a metadata guard, so only the backend's fixed address reaches the instance role. A second role for parameter reads (D-06) is not needed for that and stays a suggestion for `demo`.
- Caddy 2.11.9, Mailpit 1.35.1.

## Checks

| Check | Result |
|---|---|
| `docker/showcase/tests/edge.container.mjs`, the committed file in real Caddy | pass; fails on the file before this plan |
| Guard rules in a throwaway nested Docker: other container, backend, host | refused, allowed, allowed |
| Image, showcase, infra and journey-seed script tests | 62 pass |
| Bootstrap unit tests | 10 pass |
| Merged Compose file | valid, backend at its fixed address |

Not checked: anything on AWS, and the systemd unit on Amazon Linux. The administrator step runs against a live stack in plan 03-08.
