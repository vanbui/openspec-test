---
phase: 02-shared-platform-packages-and-the-job-runner
plan: "18"
status: complete
completed: 2026-10-25
---

# 02-18 Summary: Phase 2 closed from measured evidence

Workstreams affected: **lms**, plus **csrm** and **iam** through the documents only. No runtime code changed in this plan.

## What changed

- **Evidence audit (Task 1, observations 38–42).** `scripts/lms/verify-phase2-evidence.mjs` is fail closed and reads only committed files. It maps PKG-01..08 and P2-01..25 to recorded commits, commands and counts, and the evidence table is `02-EVIDENCE.md`.
  - **Manifest pin:** the batch manifest is pinned append-only. The reviewed observations form a fixed prefix and the frozen fields must match exactly, so recording a later observation no longer makes the snapshot stale.
  - **Accepted exceptions:** an `ACCEPTED` status records an operator-accepted exception with a named operator and date. It is never counted as recorded and does not block.
  - **Re-pin:** the model is re-pinned at `e29a06cf`, with 45 sources and 41 observations. The files that Task 2 and the phase close-out write are no longer pinned as inputs.
- **Orchestrator runs at `3968dfb7`:**
  - Every package build, typecheck, lint and test script passes: design-tokens 7/7, eslint-config 64/64, strapi-client 36/36 and web-auth 104/104.
  - The nine backend files with PostgreSQL variants ran on a disposable PostgreSQL 16.13 container with one-time credentials: 326 / 326 passed, none skipped.
- **Operator decisions 1–6 (`02-OPERATOR-DECISIONS.md`):**
  1. The one-time local development reset ran (`02-DEV-RESET.md`).
  2. The recorded reviews were confirmed after a spot-check of six diffs (observations 1–40 and the amendment 7 entries).
  3. The five EdBright contrast pairs are deferred to Phase 5 success criterion 6.
  4. The visual evidence is accepted as final for ADR 0009.
  5. Amendment 8 (approved, reviewed revision `40837e96`) admitted `apps/backend/README.md`, now renamed to `IDAMBOX_PRIVATE_*` (`b1f85755`).
  6. The green 02-15 and 02-17 full gates are accepted in place of the reused per-plan runs.
- **ADRs (Task 2, observation 43, `0ee5a289`).** ADR 0008 and ADR 0009 are Accepted (2026-10-25, operator vanbui). Each records what was implemented, its evidence, the accepted limits and exceptions, and the work still to come (writing-feedback in Phase 7; the `apps/lms` codemod and theme switch in Phase 5).

`node scripts/lms/verify-phase2-evidence.mjs --all` exits 0. It prints four accepted exceptions (PKG-04, P2-12, P2-14 and P2-23, each accepted by vanbui on 2026-10-25) and no blocking item. `--implementation 02-18` passes with 43 observations.

## Standing gate

This plan changed only documentation, the two evidence scripts and their tests, so it references the phase run at 02-17 (`0d0e2989`): backend 3,292 / 0 / 17, CSRM unit 6,510, typecheck and api:check clean, E2E 268 / 0 / 40, and Phase 8 11 / 11.

Script tests (`node --test scripts/lms/*.test.mjs`): 99 of 102 pass.

- `verify-phase2-contract-batch` 55 / 55, `verify-phase2-evidence` 14 / 14 and `check-package-boundaries` 11 / 11.
- `verify-visual-evidence` 15 / 16. 02-16 renamed two storage settings in `apps/csrm/playwright.config.ts`, so its reviewed visual-input exception (`apps/csrm/e2e/phase2-visual.exceptions.json`, operator-approved at the 02-07 digest) no longer matches. Re-approving that exception is an operator step, and it is needed before the visual matrix is next used.
- `workspace-packages` 4 / 6. Two cases are not portable to Windows (`spawnSync pnpm` without a shell, and backslash path comparison). The file is unchanged since 02-03 and these failures predate this session.

## Still open after Phase 2

- **Observations 41–43** (README rename, evidence re-pin, ADR acceptance) are reviewed by the orchestrating session. The operator's confirmation covered observations 1–40.
- **Visual exception** for `playwright.config.ts`, as above.
- **Windows portability** of `scripts/lms/workspace-packages.test.mjs` (covered by 02-03, so it needs an amendment).
- **Deterministic visual harness**, before the matrix is used again.
- **EdBright contrast:** Phase 5 success criterion 6.
- **ROADMAP wording:** Phase 5 criterion 3 still says "the Linotte font", which operator direction 2 superseded. Correct it when Phase 5 is planned.
