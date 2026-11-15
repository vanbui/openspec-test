---
phase: 06-student-journeys
plan: "14"
workstream: lms
requirements: [STU-04, STU-05, STU-06]
status: complete
verification: local-checks-passed-browser-and-real-server-pending
commits: []
---

# Plan 06-14 — Submission, own results, analysis and practice

Implemented only 06-14. All changes remain uncommitted for review. Browser and actual-server release proof execution remains pending; this summary does not claim those gates passed. ROADMAP.md, STATE.md and REQUIREMENTS.md are unchanged. No 06-15 work, cross-journey specification, accessibility matrix specification or 06-EVIDENCE.md was created.

## Behaviour

- Manual submit uses the existing confirmation primitive, with total/answered/unanswered counts and unanswered-question controls. It freezes duplicate interactions, cancels the debounce by flushing the queue, waits for acknowledgment of the latest full snapshot, and then sends only `{data:{}}`. A failed flush retains selections and permits explicit recovery. Untimed tests submit without a timer or expiry. Retry-After applies to untimed submission too.
- Expiry preserves the existing server-admission/device-passage timer. It freezes editing, cancels pending writes and waits for any in-flight save to settle before submitting persisted answers. No replacement answer body or deadline extension is introduced. Unconfirmed local edits produce a persistent warning; after acknowledgment, that player stays frozen with an explicit result link so navigation does not erase the warning.
- Submission checks the exact owned result before a mutation, including retries and stale tabs. Lost responses, session responses, malformed responses and conflicts trigger another owned-result read. Only a validated matching SUBMITTED receipt/result acknowledges success. A result denial is never taken as submission success.
- Result and analysis are Server Component routes backed by the typed authenticated, private/no-store Strapi client. They require current operations and caller binding, an authorized definition and an owned SUBMITTED result. Duplicate/unknown question ids, invalid option indices/texts, contradictory answer/analysis rows and invalid passage joins fail closed. Server score, correctness, points, explanations and knowledge points are displayed without grading or inferred correctness. Zero and missing values remain distinct.
- Add questions to practice is a separate explicit server action. It reauthorizes and reads the exact owned submitted attempt before using the existing idempotent operation. Reads, rendering and mounting never materialize a set. Pending/retry/error/acknowledgment states are visible; repeat acknowledgment leads to practice.
- HTTP 401/403/404/409/429, malformed payloads and unavailable transport/service remain distinct. Auth/record refusals remove sensitive content; session return links use bounded routes. Navigation current-state and safe-return rules now include result/analysis, with unit coverage. The existing `/tests` protected-path prefix already covers both routes; its tests now assert this explicitly.
- Rich content stays behind the existing safe renderer. Nested test content and question controls use labelled groups within the named player/result regions. Analysis has caption, column headers and row headers; correctness uses text. Browser cases include 320/375/1440 reflow and accessibility checks, pending execution.

## Contract and execution differences

- The generated submit request permits optional `answers`; the implementation deliberately sends `{data:{}}` because submission grades persisted answers. It never treats request answers as applied.
- The generated materialize operation is `POST /v1/lms/question_sets/materialize` with `{data:{attemptId}}`, not a test-local operation. Its response is the caller's subject-level question set and may contain questions from earlier submitted tests. Validate the entire safe set and unique item/question ids; do not incorrectly require all returned practice questions to belong to the current test. A dedicated unit case covers this aggregate-set behaviour.
- Submitted grading fields are optional in the generated contract. Missing score/marks/explanations remain explicitly unavailable rather than fabricated zeroes or correctness. Invalid required attempt identity/status/timestamps and unsafe joins still fail closed.
- The approved test-detail record was read before implementation; the recorded operator/date and approval line were present. It was not edited.
- Execution stayed inline and made no staging, commit, branch or history changes. Backend production code, backend tests/helpers, references, catalogue, JDL, approval records, dependencies, workspace configuration and lockfiles are unchanged.

## Verification performed

Every command below ran with `pnpm_config_verify_deps_before_run=false`.

| Command | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/tests src/features/content/safe-math.test.tsx src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/lib/auth/proxy-refresh.test.ts` | 17 files, 184 tests passed; 0 failures, 0 skips |
| `pnpm --dir apps/lms typecheck` | Passed |
| `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json` | Passed |
| `pnpm --dir apps/lms lint` | Passed; semantic checker scanned 671 files, 0 violations |
| `pnpm --dir apps/csrm typecheck` | Passed |
| `git diff --check` | Passed |

Earlier checks exposed one missing route-action mock export and an unsupported testing-library option; both were corrected before the final successful checks. Earlier unit runs grew from 152 to the final 184 tests as coverage was added.

The changed browser cases deliberately replace former no-submit/no-result-link expectations. The new actual-server case is named `test result actual Strapi gates release, acknowledges untimed submit, serves cold analysis and explicitly materializes once`, matching the required grep. It uses the existing untimed seeded definition and no new backend helper. It asserts raw detail/start/save withholding; own in-progress/foreign result denial; zero-grade submission and stored analysis; safe frozen definition; no practice creation on reads; repeat explicit materialization; cold SSR/RSC access; wrong-application shell denial; revoked class/assignment denial. Critical cases throw on absent required runtime configuration and have no new skip branches.

## Not run here

This environment cannot bind sockets or reach the network. No Strapi, development server or browser runner was started. Browser executions: 0; actual-server integration executions: 0. Their assertions are written and typechecked, but release, contrast and browser accessibility claims remain unverified here. Run the selections below on a capable host, serially with isolated theme build directories. Set `pnpm_config_verify_deps_before_run=false` for each command.

Planned fixture selections:

```sh
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts --grep 'submit|expiry|ambiguous'
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-result.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts --grep 'submit|expiry|ambiguous'
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-result.spec.ts
```

Full reached player regressions, including the existing scenarios whose expectations changed:

```sh
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/online-test-player.spec.ts
```

Actual-server release proof and reached prior cases:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'test result'
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep 'test start|test detail'
```

Backend compilation prerequisites and existing integration selections are reserved for the reviewer and were not run or edited here:

```sh
pnpm --dir apps/backend run grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-attempt-submit.integration.test.js .tmp/tests-dist/tests/lms-endpoints-attempt-freeze.integration.test.js
```

No backend helper changed, so its optional no-emit helper check was not required. Full unrelated application/browser suites, API generation and measured performance suites were not selected: there is no shared API, authorization, schema or performance-path change.

## Limitations and review boundary

- Device passage remains an estimate anchored at server admission; server admission, expiry, grading and current record scope remain authoritative.
- Another tab can replace accepted answers. Serialization within one player is not a cross-tab lock or an atomic save-and-submit guarantee.
- A session ending can lose in-memory unsaved work. Recovery reads the caller's own server state; no browser persistence or inferred success is added.
- The materialization response is validated and only its receipt id returns to the client. Existing backend idempotence and release/freeze guarantees still require the reviewer-run real-server proof.
- Progress and requirement checkboxes remain for the reviewer after verification. Implementation is reviewable; the plan's browser/real-server gates are pending.

## Changed files

- `.planning/workstreams/lms/phases/06-student-journeys/06-14-SUMMARY.md`
- `apps/lms/e2e/online-test-player.spec.ts`
- `apps/lms/e2e/online-test-result.spec.ts`
- `apps/lms/e2e/student-fixtures.ts`
- `apps/lms/e2e/student-real-backend.spec.ts`
- `apps/lms/src/app/(protected)/tests/[testId]/analysis/page.tsx`
- `apps/lms/src/app/(protected)/tests/[testId]/page.tsx`
- `apps/lms/src/app/(protected)/tests/[testId]/result/page.tsx`
- `apps/lms/src/features/access/navigation.test.ts`
- `apps/lms/src/features/access/route-registry.ts`
- `apps/lms/src/features/content/safe-math.tsx`
- `apps/lms/src/features/tests/practice-action.tsx`
- `apps/lms/src/features/tests/question-navigation.tsx`
- `apps/lms/src/features/tests/result-schema.ts`
- `apps/lms/src/features/tests/result-service.test.ts`
- `apps/lms/src/features/tests/result-service.ts`
- `apps/lms/src/features/tests/result-view.test.tsx`
- `apps/lms/src/features/tests/result-view.tsx`
- `apps/lms/src/features/tests/submit-state.test.ts`
- `apps/lms/src/features/tests/submit-state.ts`
- `apps/lms/src/features/tests/test-actions.ts`
- `apps/lms/src/features/tests/test-intro.test.tsx`
- `apps/lms/src/features/tests/test-intro.tsx`
- `apps/lms/src/features/tests/test-player-content.tsx`
- `apps/lms/src/features/tests/test-player-route.test.tsx`
- `apps/lms/src/features/tests/test-player.tsx`
- `apps/lms/src/features/tests/test-schema.ts`
- `apps/lms/src/features/tests/test-submit.test.tsx`
- `apps/lms/src/lib/auth/auth.test.ts`
- `apps/lms/src/lib/auth/proxy-refresh.test.ts`
- `apps/lms/src/lib/auth/return-to.ts`

## Orchestrator verification (2026-11-13, macOS host)

Reviewed the whole diff, then ran the plan's checks on the host.

| Check | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run` (all unit tests) | 661 passed, 50 files |
| LMS typecheck, e2e typecheck, LMS lint, CSRM typecheck | clean |
| Whole fixture browser suite per theme (`edbright`, `bproton`), `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` | 458 passed, 0 failed, 154 skipped in each theme |
| Backend build prerequisites | clean |
| Backend integration, compiled, serial: attempt-submit, attempt-freeze (read-only) | 17 tests: 16 passed, 0 failed, 1 skipped (disposable PostgreSQL not configured) |
| Real Strapi browser (`LMS_E2E_REAL_BACKEND=1`): `student-real-backend.spec.ts`, `private-media.spec.ts` | first run 10 passed, **2 failed**; after the correction the `test result` case 2 passed (desktop and mobile) |

The 154 skips are the specs gated to other modes, as in 06-12. A first targeted run of the two test specs in the default theme had one failure on the mobile project: the accessibility scan ran while the navigation sheet was still closing and read a transient contrast value. The case now waits for the sheet to close; the full runs above followed that change.

Real-server failure and cause: the new case expected the server to refuse a Student's own submitted result after their entrance assignment or class enrolment is revoked. The server's rule for that operation is `own-submitted-attempt`: a submitted result stays readable by its owner. The server answered 200, as designed in Phase 5. The page still shows Result unavailable, because it also requires the definition, which the server refuses after revocation. The case now asserts both facts (result 200, definition 403, page unavailable). Recorded for the operator below; no product or server change was made.

Review change: the question list had been turned from a navigation landmark into a plain group; it is a navigation landmark again (it passed the accessibility scan as one in 06-13).

Review notes:

- Submit flushes the queue and waits for the acknowledgment before sending an empty submit body; a failed flush keeps the player open. Before and after the mutation the service reads the caller's own result, so a lost response, an ended session or a conflict is confirmed against the server and never assumed.
- At expiry the player freezes, lets an in-flight save settle and submits what the server holds; if local edits were not confirmed it says so and stays on the page with a result link.
- Result and analysis render the server's score, correctness, points, explanations and knowledge points; nothing is regraded, and a missing mark reads Not provided while zero reads 0.
- Add questions to practice is a button calling a validated action on the caller's own submitted attempt; real Strapi confirms reads create nothing and a repeat creates nothing further.
- Real Strapi refuses the result to the owner while in progress, to a foreign Student and to the other application's token.

For the operator (not blocking): after revocation the server still serves a Student their own submitted result if called directly. The app does not show it. If revocation should also close the stored result, that is a shared-backend rule change needing its own record.

Requirements: STU-04 and STU-05 are Complete (timer, autosave, submit, result and analysis, each with real-server proof). STU-06 stays Pending until phase closure.

Remaining limits: full backend, CSRM browser and performance suites were not run; PostgreSQL variants are not configured on this host.

Delegated token use for this plan: 4.86M input (4.73M cached), 42K output.
