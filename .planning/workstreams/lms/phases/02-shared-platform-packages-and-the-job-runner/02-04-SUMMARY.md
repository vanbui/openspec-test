---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "04"
status: complete
completed: 2026-10-23
---

# 02-04 Summary — `@idambox/web-auth`

## Changed paths

- Task 1 (progress observations 3 and 4): `packages/web-auth/{package.json,tsconfig.json,vitest.config.ts}`, `src/oidc.ts`, `src/oidc.test.ts`. `createOidcAuthOptions` takes the application slug, lazy configuration, routes, an injected token transport, a clock and an identity adapter. Observation 4 adds only the root `"."` export for the public interface; it belongs to Task 1's file scope, so it was recorded as a Task 1 follow-up before Task 2.
- Task 2 (observation 5): `src/return-to.ts`, `src/return-to.test.ts`, `src/index.ts`, `README.md`.

## Review corrections (orchestrator)

The first extraction differed from CSRM in ways that would have changed CSRM after 02-05. All were corrected and pinned by tests:
- Logging: error name plus Auth.js `type` code, warning codes and the refresh failure's error name, as CSRM logs them (it had logged a generic constant).
- Cookies: no explicit `useSecureCookies`; the Auth.js default stays in charge, as in CSRM.
- Refresh: response handling matches `keycloak-token-client.ts` (non-string optional `refresh_token`/`id_token` ignored, not failures).
- Return paths: with CSRM's policy, `createReturnToValidator` equals `validatedReturnTo` on 200,022 generated and hostile inputs (0 differences).

## Results

- `pnpm --dir packages/web-auth test`: 2 files, 94 / 94 pass. Typecheck and boundary lint clean.
- `--approved` and `--implementation 02-04` passed before each task; `--implementation 02-05` passes after observation 5.

## Dependency linking

`pnpm-lock.yaml` is first in approved scope at 02-05. Until then the package's dependencies are linked by git-ignored symlinks to the exact versions CSRM already uses in the pnpm store, and pnpm scripts run with `pnpm_config_verify_deps_before_run=false`. pnpm 11 otherwise adds empty importer entries to the lockfile on every script run; those are reverted before each gate check. A frozen install from these commits may ask for the three new importers; 02-05 commits them.

## Standing gate

No CSRM or backend code changed and nothing imports the package yet. The full gate (backend suite, CSRM typecheck/unit/E2E, Phase 8) runs at 02-05, covering 02-03..02-05.
