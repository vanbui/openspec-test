---
phase: 02-full-local-stack-bootstrap-and-reset
status: passed
verified: 2026-11-02
---

# Phase 2 verification

Status: passed, with the gaps listed under "Automated checks" and "Code review", on 2026-11-02, on `amd64`, with Docker 28.4 and 15.5 GiB.

## Success criteria

| # | Criterion | Result | Evidence |
| --- | --- | --- | --- |
| 1 | Secrets script, one start command, production builds, deterministic AI by default | Pass | `secrets` writes a file `git status` does not list. `up` exited 0 with every service healthy. `CSRM_AI_PROVIDER` defaults to `deterministic`, and a key is only passed through |
| 2 | Bootstrap with one command, harmless when repeated, persona sign-in with the bridge off | Pass | Below |
| 3 | SCIM across the Compose network | Pass | midPoint's live resource has `serviceUrl` `http://idambox-backend:1337/scim/v2`. Bootstrap got 200 from inside the `midpoint` container, and the backend logged `POST /scim/v2/Users` 201. `/etc/hosts` has no `host.docker.internal` line. Docker Desktop's own DNS still answers that name, and nothing uses it |
| 4 | Demo reset with refusals | Pass | Below |
| 5 | Measured memory documented | Pass | `docker/README.md`, "Memory" |

## Bootstrap and sign-in

From empty volumes, through `reset`, in 281 seconds, and 265 on the second run:

- `personas: {"personas":3,"created":1}`: Jane and Bob came from the seeds and Sam from the command. All three have `externalSubject`, from provisioning.
- HR reference people reached IdamBox, and Keycloak's set-password email for them is in Mailpit.
- Repeating `bootstrap` gave `created: 0`, 11 IdamBox Users before and after, and the same SCIM token.

`verify` drove Chromium through Keycloak's real form for each persona, after the first reset and after the second:

| Persona | Part | Lands on | Result |
| --- | --- | --- | --- |
| `jane.doe` | Requestor | `/app` | `My requests` offered, `Risk register` not |
| `sam.reyes` | Requestor | `/app` | The same |
| `bob.doe` | Security Analyst | `/app` | `Risk register` offered |

No page errors. The images run with `CSRM_DEV_IDENTITY=false` in production mode.

## Reset

Before the second reset, a marker file was written to the attachments volume and Jane's display name was changed in the database. Afterwards the volume held 0 files and the name read `Jane Doe`. `clamav-db` and the edge's root were kept.

| Refusal | Message | Containers |
| --- | --- | --- |
| `COMPOSE_PROJECT_NAME=iam` | `refusing to reset project iam` | Untouched |
| `DOCKER_HOST=tcp://prod.example.com:2376` | `refusing to reset through DOCKER_HOST` | Untouched |
| `DOCKER_CONTEXT=production` | `refusing to reset a remote Docker context` | Untouched |

A wrong domain, a wrong stack and mismatched container labels are covered in `docker/showcase/tests/lib.test.mjs`.

## Other live checks

- Through the edge: `csrm`, `auth` (issuer `https://auth.idambox.localhost/realms/idambox`), `api` with `/admin` 200, `midpoint` reaches its login page, Mailpit 200.
- `clamd` answers `PONG` from the backend container, and `ATTACHMENTS_NOT_CONFIGURED` is absent from the log. No file was uploaded through the application; Phase 5's INFRA-03 proves the scan.
- Strapi's `/admin` login behind the edge was not tried (see the handoff in `02-CONTEXT.md`).

## Automated checks

| Check | Result |
| --- | --- |
| `node --test docker/tests/images.test.mjs docker/showcase/tests/lib.test.mjs` | Pass, also in CI's `static` job |
| `iam-demo-bootstrap.unit.test` | Pass, 5 of 5 |
| `docker/midpoint/tests/render.test.sh` | Two failures, "unreadable file", which fail without this phase too: file permissions do not apply on this Windows host |
| `docker/midpoint/tests/objects.test.sh` | Not run: it needs Python, which this host lacks. The live midPoint accepted `110-resource-idambox-scim.xml` |
| `node docker/midpoint/e2e/journey.mjs --check`, `capture-scim.mjs --check` | Pass |
| Journey default and contract tests | Pass, 39 of 39 |
| `docker/midpoint/e2e/journey.test.mjs` in full | 31 failing names, all on this Windows host and all failing without this phase too: 34 failed at the phase's base commit |
| `pnpm --dir apps/backend test` | 3,302 passed, 0 failed, 17 skipped, 1 cancelled, so the command exited 1. The cancelled test, `mounted Risk Register requires the exact analyst grant…`, hit the 600-second limit during the three-hour run. Run alone afterwards, `risk-register.integration.test` passed 20 of 20 in 74 seconds. This phase changes no Risk Register code |

`pnpm dev` was not rerun, and `apps/csrm` has no changes. A plain `docker compose up -d` was run after the review fixes: every service became healthy, `render.sh` is mounted in `midpoint`, and `reload.sh` reached the render step. It stopped there because the development settings on this host have no SCIM token, which is the documented refusal. A full development reload with a token was not rerun.

## Code review

`02-REVIEW.md` found 3 critical, 5 warning and 5 info issues. All are fixed except two, which are recorded: `reload.sh` and `reload.ps1` still pass midPoint's administrator password on curl's command line inside the container (IAM workstream), and IN-02 is documented only. After the fixes, from a fresh `up`, which rebuilt the images:

- `up` 517 seconds, `reset` 251 seconds, `verify` passed for `jane.doe`, `bob.doe` and `sam.reyes`.
- `reset` replaced the SCIM token, which answered 401 against the new database. A repeat `bootstrap` gave `created: 0`, kept the token and reloaded nothing.
- After `down`, `reset` exits 1 with `refusing to reset with no containers to confirm the stack; run up first`.
- `iam-demo-bootstrap.unit.test` passes 5 of 5 with the inactive-persona refusal.
