---
phase: 02-full-local-stack-bootstrap-and-reset
plan: 01
requirements_completed: [STACK-01, STACK-02, STACK-03, STACK-05, BOOT-01, BOOT-02, BOOT-03, BOOT-04, BOOT-05, EXT-03]
---

# Plan 02-01 summary

`docker/showcase/showcase.mjs` starts, bootstraps, verifies and resets the whole stack from production builds, behind a Caddy edge on `127.0.0.1:443`. Personas sign in through Keycloak with Strapi verifying the token. midPoint provisions over the Compose network.

## Deviations from the plan

- `verify` was added to the planned commands, so BOOT-02 has a repeatable browser check.
- `scim:token` cannot run in a production image: its boot compiles TypeScript, and the image has no compiler. `demo:bootstrap` issues the token itself (`scim-token`) and loads the built output directly, leaving `scim:token` untouched.
- `demo:bootstrap` exits without `strapi.destroy()`. On a run that creates a persona, shutdown aborted a pool that an after-commit read held, which ended the process on an unhandled rejection.
- The first live run found that a new attachments volume was owned by root. The backend Dockerfile now creates the directory, so the volume inherits `node`.
- The HR check waits for one named reference person, because the personas alone satisfied a count of users.

## Notes for later phases

- Phase 3: `personas.json` has two Requestors and one Security Analyst. A scenario that needs another part adds a persona there. HR sync finishes a little after bootstrap returns: IdamBox Users went from 7 to 11 within a minute. Mailpit holds set-password email for the HR people after every reset.
- Phase 3: Chromium needs `ignoreHTTPSErrors`, or the root trusted, against the local target.
- Phase 4: the measured figure is 3.8 GiB, and about 5 GiB with midPoint's heap at its limit. An 8 GB instance could hold that with less margin than the 16 GB estimate in ADR 0011. Decide with a real AI provider and a walkthrough in mind.
- Phase 5: run `showcase.mjs` on the instance, which needs Node from user-data. Add the `demo` overlay, and let `reset` clear S3, where it now refuses. The two items in the handoff in `02-CONTEXT.md` still stand.
