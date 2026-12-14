# Phase 17 validation contract

Execution instructions, not results. D-21 and `SingleAgentPrompt.md` "Validation scope" apply to every plan and task. Inputs: `17-CONTEXT.md` P17-01..23, `17-UI-SPEC.md` UI17-01..19, and exactly the approved items of `docs/contract-gaps/lms-phase-17-tutor-workspace.md` (items 1–5) and `docs/contract-gaps/lms-phase-17-amend-published-mark.md` (option (a), A1, note required).

## Per-task protocol

Record `git rev-parse HEAD` at plan start. At each task end, record in `17-NN-SUMMARY.md` the changed paths, the commands run, result counts, failures, skips and exclusions. Skipped or unrun is never passed. The phase end runs the union of selections once against the final commit, reusing results whose sources and tests have not changed since.

## B0 — backend preflight (before every backend plan)

`git log --oneline HEAD..main -- apps/backend` and `HEAD..origin/main` must be empty (2026-11-27: empty). If not, merge (never rebase) and re-run the plan check.

## B1 — backend build steps, kept from the `test` script

From `apps/backend`: `pnpm run grading:build && node scripts/refuse-maintenance-switches.mjs && tsc --pretty false && tsc -p tests/tsconfig.json --pretty false`, then `node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/<selected>.js …`. A newly written integration test first runs with `--test-timeout=120000`.

## B2 — contract surfaces (every backend plan)

- `node --test scripts/lms/check-phase4-contract.test.mjs` and `node scripts/lms/check-phase4-contract.mjs`.
- `lms-endpoints-contract.integration.test.js`, `served-operations.integration.test.js`.
- New routes, grants, catalogue or scope: `authorization-matrix.integration.test.js`, `lms-authorization-matrix.integration.test.js`, `contract-catalogue.integration.test.js`, `lms-record-scope.unit.test.js`.
- `pnpm --dir apps/lms api:check`; `pnpm --dir apps/csrm api:check` after regenerating the CSRM declaration (diff limited to LMS paths and schemas, as in Phases 15 and 16), then `pnpm --dir apps/csrm typecheck`.
- Plan 17-06 (content type and JDL): `lms-domain-model.unit.test.js`, `lms-release-projection.unit.test.js`, `lms-domain-boot.integration.test.js`, `lms-schema-sync-probe.unit.test.js`.

## W — LMS web (every web plan)

`pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint` (whole package), `pnpm --dir apps/lms exec vitest related --run <changed source files>` (whole unit suite when a `(public)` path or shared shell file changes). E2E: `pnpm --dir apps/lms exec playwright test e2e/<spec>.spec.ts` with `IDAMBOX_LMS_THEME` set explicitly for each of `edbright` and `bproton`; journey specs with `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`. Stop hand-started dev servers first. Tutor-only pages join the exemption list in `apps/lms/src/lib/testing/student-accessibility.test.ts`.

## Not selected, with reasons

- CSRM unit and E2E: no CSRM source or a surface CSRM calls changes (LMS operations only; CSRM's generated declaration changes only for LMS paths and schemas, and its typecheck runs).
- CSRM Phase 8 performance spec: no measured CSRM path changes.
- Full backend, CSRM and LMS suites: no harness-wide change; they run at the milestone audit.
