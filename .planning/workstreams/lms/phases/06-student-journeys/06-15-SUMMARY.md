---
phase: 06-student-journeys
plan: "15"
workstream: lms
status: complete
requirements: [STU-01, STU-02, STU-03, STU-04, STU-05, STU-06, STU-07, STU-08, STU-09]
---

# 06-15 Student journey closure

Implemented only plan 06-15, with all changes uncommitted. Phase acceptance remains pending host checks and review. No git staging, commit, branch/history mutation, progress checkbox update or Phase 7 work was performed. Starting revision: `af46d5b304688c9b4a4a4505f154828ab69309bf`.

## Behavior and changed files

| Files | Change |
| --- | --- |
| `apps/lms/e2e/student-journey.spec.ts` | One composed learning journey through classes, writing persistence/submit/released feedback, test resume/submit/result/analysis, explicit practice, progress and private class content. Two further cases change Students in one browser context and revoke membership mid-journey, replaying captured direct server actions and checking content/mutation isolation. Explicit 120-second timeout per long case. |
| `apps/lms/e2e/student-actions.ts` | Captures the actual framework action payload and replays it with current context cookies, same origin and content type; no invented action encoder or duplicated domain algorithm. |
| `apps/lms/e2e/student-real-backend.spec.ts` | Retains existing mandatory raw writing/test release/admission cases. Adds actual draft create/save/reopen/submit, test→practice answer→own progress→class notice composition, another Student's unchanged aggregate baseline, foreign notice denial, stale writing/test/practice action calls, and current-scope action denial after revocation. Existing generous 660-second runtime/hooks retained. |
| `apps/lms/e2e/real-backend.ts` | Typed process-only request for new disposable closure identifiers. |
| `apps/backend/tests/helpers/lms-journey-runtime.ts` | Seed-only opt-in branch creates fresh homework/notice in the existing class and links an existing knowledge point to the closure question. This is the only backend edit; no product change. |
| `apps/lms/e2e/student-fixtures.ts` | Resettable closure-only empty/refused/error responses for shell sections, membership revocation and controlled response gates for loading-state scans. Existing per-feature fixtures/runtime reused. |
| `apps/lms/e2e/student-accessibility-matrix.ts` | Twenty Student views (including subject practice and separate introduction/player), supported populated/empty/refused/error states, partial states, scanned PDF, both exact viewports and explicit empty-state exceptions for singular records. |
| `apps/lms/e2e/student-accessibility.spec.ts` | Matrix-driven axe, 320px reflow, forced colours/reduced motion, keyboard/dialog focus and Escape, account/menu/question-sheet closure, exact table equivalents, PDF text, missing-alternative guidance and deterministic held loading/recovery. Closing sheets/dialogs and finite animations settle before scans. No theme is hard-coded. |
| `apps/lms/src/lib/testing/student-accessibility.test.ts` | Independent route/state requirements, actual App Router page coverage and exact 154-cell coverage; removes each cell in turn to prove rejection, plus empty/duplicate/substituted input tests. |
| `apps/lms/src/lib/auth/proxy-refresh.ts`, `proxy-refresh.test.ts` | The sole product change: protect homework, submissions, practice, progress and announcements consistently with all other safe-return Student route roots. Unit tests cover all twelve roots, descendants and unrelated prefixes, plus missing-session proxy redirects. |
| `06-EVIDENCE.md`, `06-VALIDATION.md` | Collect all prior per-plan host verification tables, commands/flags/counts/skips, nine STU results, P6-01–25 coverage, approved/open records and pending final host results. Original planning sign-off checkboxes are retained. |
| `06-15-SUMMARY.md` | This review handoff and exact unrun command list. |

No new feature defect was observed by runtime coverage because browser execution is unavailable here. The proxy correction above is the explicitly authorized product change. No feature, theme, token, appearance, baseline, shared contract, catalogue, JDL, approval record, package, lockfile or workspace file changes.

## Verification observed here

Environment: Node v24.20.0; pnpm 11.24.0. Every pnpm command uses `pnpm_config_verify_deps_before_run=false`.

| Command | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/lib/testing/student-accessibility.test.ts src/lib/auth/proxy-refresh.test.ts src/lib/auth/auth.test.ts src/features/access/navigation.test.ts` | 237 passed in 4 files; 0 failed, 0 skipped |
| `pnpm --dir apps/lms typecheck` | Passed |
| `(cd apps/lms && pnpm exec tsc --noEmit -p tsconfig.e2e.json)` | Passed (executed equivalently via `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json`), including final browser/runtime edits |
| `pnpm --dir apps/lms lint` | Passed; 0 semantic style violations |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `pnpm --dir apps/lms api:check` | Passed; local specification matches declarations |
| `git diff --check` | Passed; final check includes documentation edits |

First test runs exposed two test defects, corrected before the final unit run: expected cells were miscounted as 152 instead of 154 (188 passed / 1 failed), then the newly added filesystem-route check resolved through an incompatible test URL (236 passed / 1 failed). Package-relative filesystem resolution fixed it. Neither required a feature change.

Static expected browser counts, **not observed pass counts**: journey 6 per theme; accessibility 160 per theme (154 matrix cells + 2 dialog cases + 4 held loading cases); actual server selection below 14 (12 Student cases + 2 retained maximum-byte cases). Actual collection, execution, counts, skips and runtime accessibility must be filled by the reviewer. Host result: pending.

## Not run here

No sockets or network are available. No Strapi, development/production server, Playwright run, Playwright collection or package install was attempted. Run these serially on the host; save/restore `apps/lms/next-env.d.ts` around browser builds. Each browser command compiles its theme through the existing isolated configuration. Unset `LMS_E2E_JOURNEY_FIXTURE` for actual-server mode.

Each listed command has **Host result: pending**:

```sh
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/student-journey.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/student-accessibility.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/student-journey.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/student-accessibility.spec.ts
pnpm_config_verify_deps_before_run=false pnpm --dir apps/backend run grading:build
pnpm_config_verify_deps_before_run=false pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm_config_verify_deps_before_run=false pnpm --dir apps/backend exec tsc --pretty false
pnpm_config_verify_deps_before_run=false pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm_config_verify_deps_before_run=false LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts e2e/private-media.spec.ts
pnpm_config_verify_deps_before_run=false pnpm --dir apps/csrm api:check
```

The backend prerequisites compile the test helper for the isolated real-server browser selection. They are listed, not run, under this environment's restricted command allowance. The actual-server selection retains the maximum-byte private-media case because the shared test runtime is reached; it does not substitute fixture output for real admission. CSRM API drift is the plan's standing selection, outside the command list authorized here; its prior successful host result is retained separately in 06-EVIDENCE.md.

The proxy edit also reaches signed-in/ended-session shell handling. These focused regressions are pending on the host in both themes (not a blanket suite):

```sh
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/auth.spec.ts e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/auth.spec.ts e2e/shell-journey.spec.ts e2e/scope-isolation.spec.ts
```

Host result: pending. Record actual mode-specific skips; critical Student cases never intentionally skip.

## Evidence and limitations

[06-EVIDENCE.md](06-EVIDENCE.md) collects only the later **Orchestrator verification** results from 06-01–06-14. It preserves failed broad runs and successful affected-file reruns separately. For example, 06-14's fixture suite passed 458 per theme with 154 other-mode skips; its real run had 10 passes / 2 failures followed by the corrected result case's 2 passes. None of these is claimed as a fresh run here. The approved `docs/contract-gaps/lms-student-test-detail.md` record was read before writes and is unchanged.

The separate `docs/contract-gaps/lms-media-accessible-alternatives.md` record is open and unapproved. Videos and scanned PDFs show asserted tutor-request guidance; no accessible alternative is provided by that note. Caption findings are attached as limitations and cannot establish an accessible asset pass. Real video provider playback remains unverified. PostgreSQL variants were not configured on the earlier host; prior skips remain recorded. No 200%/400% manual browser zoom check ran here or is implemented by the new spec; prior per-feature CSS zoom is narrower evidence.

No new full backend, CSRM unit/browser/performance, LMS unit/browser, package, screenshot or milestone suite ran here. No shared measured product path changed. Actual helper compilation, server behavior, all new browser assertions and four theme/viewport cells remain pending host verification. STU-01/02/06/07/09 closure evidence remains pending; prior STU-03/04/05 release evidence and STU-08 viewing evidence are retained, with accessible media still open. No progress/status files were advanced.

## Orchestrator verification (2026-11-13, macOS host)

Reviewed the whole diff, then ran every command listed under Not run here. The full results, the order of runs and each failure's cause are in [06-EVIDENCE.md](06-EVIDENCE.md) under Host results for plan 06-15. In short:

- 836 unit tests; typechecks, lint, both API drift checks and whitespace clean.
- Whole fixture suite in both themes: every case passes, the last few after two product fixes and reruns of the affected specs; 154 mode-gated skips per theme, none a Student journey.
- 154 accessibility cells per theme (77 at each of 375×812 and 1440×900) with 320px reflow, forced colours, reduced motion and keyboard; 6 dialog and loading cases per theme.
- Real Strapi: 14 of 14 browser cases, including the new composed case.

Product changes made in review, beyond the proxy change described above:

- Buttons keep a visible border in forced colours (`apps/lms/src/app/globals.css`).
- The closing link on the announcement unavailable page has a 24px target (`apps/lms/src/app/(protected)/announcements/[announcementId]/page.tsx`).

Test corrections made in review: the forced-colours scan checks computed colours instead of the scanner's contrast rule; the keyboard step moves backwards from the main region; the composed journey accepts one or more draft saves; the real-server composed case imports its helper statically and waits for the analysis route before acting.

Delegated token use for this plan: 6.75M input (6.57M cached), 39K output.
