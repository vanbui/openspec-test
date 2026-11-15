---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "04"
subsystem: configuration
status: complete
requirements-completed:
  - PLAT-03
key-files:
  created:
    - apps/backend/src/platform/application-config.ts
    - apps/backend/src/policies/idambox-app-enabled.ts
    - apps/backend/tests/lms-application-flags.unit.test.ts
  modified:
    - apps/backend/src/policies/csrm-app-enabled.ts
    - apps/backend/src/csrm/config.ts
    - apps/backend/src/index.ts
    - apps/backend/.env.example
    - apps/backend/README.md
    - docs/configuration/configuration.md
provides:
  - One validated parser for IDAMBOX_APP_<APP>_ENABLED with the csrmAppIsEnabled fallback
  - global::idambox-app-enabled with { application }, and boot-time refusal of unknown route applications
remaining: []
---

# Plan 01-04: application flags (record 9)

## Preconditions verified

- GO by vanbui on 2026-10-21 in `docs/performance/lms-go-no-go.md` (measured revision `d50b7dd3`, evidence digest `96e0d30f…`).
- Whole-batch APPROVE by vanbui at `d523e974`: SHA-256 of the committed bytes of all ten records matched the manifest at `d523e974` and at HEAD `0cf27f95` (20/20), and `git diff HEAD -- docs/contract-gaps/` was empty.
- GO condition 4: Step 0 attempt 4 green at `e2e4e1fd`, an ancestor of HEAD; `git diff e2e4e1fd HEAD -- apps/backend/src apps/backend/config apps/csrm` was empty at the start.
- `git log HEAD..main -- apps/backend` and `HEAD..origin/main` were empty: no shared-backend changes to merge. (`git fetch` hung on the remote and was stopped; work continued on the last fetched state.)

## What changed

- `src/platform/application-config.ts`: `readApplicationEnablement` reads `IDAMBOX_APP_CSRM_ENABLED`, `IDAMBOX_APP_LMS_ENABLED` and the alias. An explicit flag must be exactly `true` or `false`, otherwise `ApplicationConfigError` names the variable. The explicit CSRM flag wins; when it is absent the alias keeps its exact-`true` semantics. A disagreement yields a warning naming both variables, never their values. LMS defaults off; `iam` is always enabled; unknown applications are never enabled. `isApplicationUsable` also requires the persisted Application row to be `active` (for 01-06). Known slugs are the literal strings `csrm`, `lms`, `iam`; 01-05e moves them onto the shared constants.
- `global::idambox-app-enabled` takes `{ application }` and fails closed (a malformed flag at request time refuses rather than throws). `requested` is reserved for `GET /v1/me/access` and refused by the policy until 01-10 implements it.
- `global::csrm-app-enabled` and `isCsrmAppEnabled` delegate to the parser; the CSRM refusal message is unchanged.
- `register()` logs the warnings and validates every `global::idambox-app-enabled` use in the content APIs' routes (`assertApplicationRoutePolicies`): a bare policy name, an unknown application or a misplaced `requested` stops the boot. A malformed flag stops the boot.
- No seeds, workers or content-type registration were gated: LMS has none yet, and the existing CSRM seeds and workers keep their own switches so CSRM behaviour is unchanged. Future LMS seeds need `IDAMBOX_SEED_LMS=true` and LMS enabled (record 9).
- Documentation: `.env.example`, backend README "Application flags", `docs/configuration/configuration.md`.

## Tests

`apps/backend/tests/lms-application-flags.unit.test.ts` (10 tests): alias semantics, precedence and conflict warning, LMS default and unknown refusal, malformed and empty values, usable-requires-active, the unchanged CSRM wrapper and message, the generic gate (including a disabled test-only `lms` route refused), registration-time validation, and four real Strapi boots under different flag combinations proving the `api::` content-type registrations are identical, both gates are mounted, the route collection sees `GET /v1/me/access`, and a malformed `IDAMBOX_APP_LMS_ENABLED` refuses the boot.

## Commands actually run

| Command | Revision | Result |
| --- | --- | --- |
| `pnpm --dir apps/backend exec tsc --noEmit` and `tsc -p tests/tsconfig.json` | working tree before `e294be84` | exit 0 |
| `node --test .tmp/tests-dist/tests/lms-application-flags.unit.test.js` | same | 10 pass, 0 fail |
| `node --test …iam-scim-seed-defaults.unit… …authorization-policy.unit…` | same | 35 pass, 0 fail |
| `pnpm --dir apps/backend test` | `e294be84` (detached worktree under `apps/backend/.tmp/gate-wt`, offline install) | PASS, exit 0: 2,605 tests, 2,598 pass, 0 fail, 7 skipped, 113 min. Includes the unchanged authorization matrix. |

## Standing gate

See "Standing gate for the 01-04 to 01-05e run" in `01-05e-SUMMARY.md` for the CSRM typecheck, unit and E2E runs and the Phase 8 performance spec, which were run once against the revision that carries 01-04 to 01-05e.

## Deviations

- The full backend suite ran in a detached git worktree of the committed revision, inside the git-ignored `apps/backend/.tmp/`, so that implementation could continue in the main checkout. No branch was created.
