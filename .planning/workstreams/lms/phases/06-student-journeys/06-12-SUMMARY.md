---
phase: 06-student-journeys
plan: "12"
workstream: lms
status: complete
date: 2026-11-13
requirements: [STU-04]
---

# 06-12 — Assigned tests and explicit Start/Resume

Only plan 06-12 was implemented. Changes are uncommitted for review. Plan 06-13 was not started. ROADMAP.md, STATE.md and REQUIREMENTS.md were not changed; STU-04 remains pending because this is its introduction/start slice, with browser verification outstanding and the player owned by subsequent work.

## Behaviour

- `/tests` reads a bounded assigned list using documented page/pageSize parameters (25 rows per request), validates pagination and offers page links. Valid empty, unavailable and malformed responses remain distinct. Offline tests have no online introduction link.
- `/tests/[testId]` validates the opaque id and rejects queries, reads the complete Student-safe definition directly by id, and never scans the catalogue or starts an attempt on render. Required missing/empty definitions fail closed. Supplied title, type, delivery, duration and dates are shown with UTC dates and the continuous-time warning. The current safe contract has no separate free-form instructions field; no field was invented. Question definitions remain on the server and are not rendered or passed as introduction props.
- Explicit Start / Resume test calls a validated server action. The initial label combines both operations because the read-only definition carries no attempt state. An acknowledged in-progress attempt offers Resume test. Every action checks current Student eligibility, exact operations and the session binding, then re-reads the admitted definition before the existing idempotent start operation. Repeat/recovery calls use the same empty body, and subsequent acknowledgments must match a known attempt id. Server timestamps/elapsed values are retained; no local attempt, retake or timing entitlement is created.
- Same-tick clicks and pending duplicate actions are blocked. Ambiguous responses require explicit reconciliation through the same idempotent operation; there is no automatic retry. Retry-After gates the retry control. Unknown/malformed responses never acknowledge success. A failed resume hides its prior acknowledgment until confirmed again.
- A submitted conflict is reconciled through the caller-authenticated owned result read. Its response is validated and reduced to attempt id/status before crossing the action boundary. Submitted work shows result text only, with no absent result/analysis route link or restart control. No scores, correctness, explanations, saved answers or privileged fields reach the introduction receipt.
- 401, 403, 404, 429, malformed JSON/schema responses and service/network failures have distinct Result states and recovery copy. Refusal, expiry and missing records replace introduction metadata and remove mutation controls.
- Online tests appears between Homework and Practice only for confirmed Student membership and the exact capability. List/detail current-route state, bounded safe returns and proxy protection are covered by units. Existing semantic primitives, hydration-disabled controls and responsive wrapping are used.

## Changed files

New feature files:

- `apps/lms/src/features/tests/test-schema.ts`
- `apps/lms/src/features/tests/test-service.ts`
- `apps/lms/src/features/tests/test-actions.ts`
- `apps/lms/src/features/tests/test-messages.ts`
- `apps/lms/src/features/tests/test-intro.tsx`
- `apps/lms/src/features/tests/test-view.tsx`
- `apps/lms/src/features/tests/test-service.test.ts`
- `apps/lms/src/features/tests/test-intro.test.tsx`
- `apps/lms/src/features/tests/test-view.test.tsx`

New protected routes/loading:

- `apps/lms/src/app/(protected)/tests/page.tsx`
- `apps/lms/src/app/(protected)/tests/[testId]/page.tsx`
- `apps/lms/src/app/(protected)/tests/loading.tsx`

Navigation/auth integration:

- `apps/lms/src/components/shell/mobile-navigation.tsx`
- `apps/lms/src/features/access/route-registry.ts`
- `apps/lms/src/features/access/navigation.test.ts`
- `apps/lms/src/lib/auth/return-to.ts`
- `apps/lms/src/lib/auth/auth.test.ts`
- `apps/lms/src/lib/auth/proxy-refresh.ts`
- `apps/lms/src/lib/auth/proxy-refresh.test.ts`

Browser fixtures/specs:

- `apps/lms/e2e/online-test-player.spec.ts` — introduction/start cases only; no player implementation.
- `apps/lms/e2e/student-fixtures.ts` — list/detail/start/result responses registered in the existing journey fixture, including lost acknowledgment, duplicate clicks, submitted/conflicting states, invalid definitions and scope failures.
- `apps/lms/e2e/student-real-backend.spec.ts` — extends direct-detail proof into the read-only page, submitted reconciliation and explicit unique start/resume; covers foreign Student, Tutor-only, separately enrolled Tutor, wrong-application credentials and revoked membership/entrance assignment.
- `apps/lms/e2e/real-backend.ts` — typed seeded identifiers and process-only assertion/revocation controls.
- `apps/backend/tests/helpers/lms-journey-runtime.ts` — disposable Student/Tutor/entrance fixtures and no-attempt/unique-attempt assertions. Server-owned assignment revocation is seeded directly in the disposable database using the established integration pattern.

This summary is the only planning file added. No shared-backend product code, reference contract, catalogue, JDL, approval record, package manifest, lockfile or workspace file changed.

## Verification

Commands ran from the repository root. `pnpm_config_verify_deps_before_run=false` prevents pnpm's automatic dependency installation check; it does not install or change dependencies. The initial plain pnpm unit command aborted before running tests when that check attempted an installation and refused its non-interactive prompt. No installation completed. An initial typecheck identified the navigation icon mapping and a test-library typing error; both were corrected before the passing checks below.

| Check | Final evidence |
| --- | --- |
| Selected units, including the plan's three required files plus introduction/view/proxy units | 96 passed, 0 failed, 0 skipped; 6 files passed |
| LMS typecheck | Passed; final lint also repeats `tsc --noEmit` |
| LMS E2E TypeScript | Passed |
| CSRM typecheck | Passed |
| Backend tests TypeScript, no emit | Passed after the helper extension |
| LMS lint | Passed; semantic-style scan: 657 files, 0 violations |
| Working-tree whitespace check | `git diff --check` passed |
| Browser execution | 0 executed here; all selected browser checks remain outstanding |

Passing commands:

```sh
pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms exec vitest run src/features/tests/test-service.test.ts src/features/tests/test-intro.test.tsx src/features/tests/test-view.test.tsx src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/lib/auth/proxy-refresh.test.ts
pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms typecheck
pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json
pnpm_config_verify_deps_before_run=false pnpm --dir apps/csrm typecheck
pnpm_config_verify_deps_before_run=false pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --noEmit --pretty false
pnpm_config_verify_deps_before_run=false pnpm --dir apps/lms lint
git diff --check
```

Unit evidence covers read-only/no-store requests, direct-id lookup, empty/malformed definitions and lists, nested private-field refusal, id/body/response validation, current identity/grants, response-loss replay, unchanged attempt ids/timing, submitted conflict reconciliation, unknown state/status refusal, duplicate click prevention, hydration, retry timing, terminal metadata removal, server-rendered introduction content, navigation and safe proxy returns. Browser specs fail their setup when the required mode is missing; no critical journey was given a skip path. Browser fixtures were added before the new spec imported them.

## Limitations

No Strapi process, dev server or browser was started because this environment cannot bind sockets or reach the network. Typechecks and units do not prove browser reflow, keyboard/focus behaviour, accessibility, streamed payload safety or actual Strapi admission; the authored browser assertions must run on the host before this plan is accepted. Browser themes require separate serial builds through the existing theme-specific Playwright directories. Preserve and restore `apps/lms/next-env.d.ts` around host builds, following the existing workstream practice.

The shared helper changed only to seed real-backend cases, so no backend product suite was run. No full LMS/CSRM unit or E2E suite, measured performance suite, contract regeneration or compatibility suite was selected: no shared product path or contract changed. No package installation, dependency addition, commit, staging, branch operation or progress advancement was performed.

## Not run here

Run these from the repository root on the host. The first command prepares the existing real-backend runtime artifacts; the no-emit typecheck above does not prepare those artifacts. Run the two theme commands serially. The complete theme selections also cover the narrower task-level intro/cold/start/resume selections, so separate filtered repeats are unnecessary.

```sh
# Real-backend build prerequisites; not run here.
pnpm --dir apps/backend run grading:build && pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs && pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false

# Both theme browser runs; neither run here.
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts

# Real-backend browser selection; not run here.
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'test start|test detail'
```

Stop after verification of 06-12. Review and progress acceptance remain with the reviewer; no work on 06-13 was initiated.

## Orchestrator verification (2026-11-13, macOS host)

Reviewed the whole diff, then ran the plan's checks on the host.

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run` (all unit tests) | 576 passed, 40 files |
| LMS typecheck, e2e typecheck, LMS lint, CSRM typecheck, backend tests typecheck | clean |
| Whole fixture browser suite, `IDAMBOX_LMS_THEME=edbright`, `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` | first run 386 passed, **6 failed**, 154 skipped; after the fix `online-test-player.spec.ts` 40 passed |
| Same, `IDAMBOX_LMS_THEME=bproton` | first run 386 passed, **6 failed**, 154 skipped; after the fix `online-test-player.spec.ts` 40 passed |
| Real Strapi browser (`LMS_E2E_REAL_BACKEND=1`): `student-real-backend.spec.ts`, `private-media.spec.ts` | 10 passed (five cases, desktop and mobile), including the new test start case |

The 154 skips are the specs gated to other modes (shell fixture, CSRM token regression, development sign-in, theme capture); none is a Student journey in this mode.

Failure and cause: three cases (revoked start, unknown start state, rate-limited start), on both projects and both themes, used an unscoped alert locator that also matched the framework's route announcer. The product behaved correctly. The locators are now scoped to the Test attempt region, in this spec and in the real-Strapi case. Only the spec changed after the full runs, so the other 386 results stand.

Review notes:

- Rendering the list or an introduction issues only GET requests; the fixture and the real server both confirm no attempt row exists until Start is chosen, and exactly one after a double click, a resume, a reload and a replay.
- The start action re-checks the caller binding and both operations, re-reads the admitted definition, and treats a conflict as submitted only after reading the caller's own submitted result.
- The introduction receives the definition on the server only; questions, options, explanations and scores do not reach the page.
- After Start the page says the attempt is in progress and that answering is not available here; the player is plan 06-13. Submitted work shows text only, with no result link until 06-14.
- Real Strapi refuses foreign Student, Tutor, foreign Tutor and the other application's token with 403 on start; an enrolled Tutor may start only the test of the class they study in; a revoked entrance assignment and a revoked enrolment refuse both read and start.

Remaining limits: STU-04 stays Pending until the player and submit exist. The proxy's protected-path list now includes `/tests` but is still not uniform across Student routes (06-15). Full backend, CSRM browser and performance suites were not run.

Delegated token use for this plan: 4.14M input (4.02M cached), 34K output.
