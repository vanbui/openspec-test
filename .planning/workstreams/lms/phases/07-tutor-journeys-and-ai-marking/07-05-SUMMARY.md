---
phase: 07-tutor-journeys-and-ai-marking
plan: "05"
subsystem: lms-tutor-insights
status: complete
requirements-addressed: [TUT-05]
requirements-completed: []
tasks-completed: 1
commits: 0
completed: 2026-11-13
---

# 07-05 execution summary

Only 07-05 was executed. The scoped aggregate route, independent section refresh/retry, contextual discovery, safe returns, offline tests and browser specifications are implemented. Task 1 is implemented; Task 2 remains incomplete because two required edits lie outside the operator's file allowlist. Runtime acceptance remains host pending. TUT-05 and Phase 7 are not marked complete. Changes remain uncommitted for orchestrator review.

## Task outcomes

| Task | Result |
| --- | --- |
| 1 — scoped score/KP evidence | Added generated-compatible strict aggregate projections and separate typed GET operations. Admission requires the Test Insights Function and both aggregate operations, without requiring preview permission or Student enrolment. The session binding and both operations are checked before and after each successful transport. Backend record authorization determines the current linked class; no filters, catalogue, learner reads, writes or browser aggregate recomputation are added. |
| 1 — units and presentation | Score response must contain exactly one summary. Counts remain observations; scores remain percentages, including valid zero and positive-count null values. Zero count requires null scores. Inconsistent ranges, out-of-range values, unknown fields and missing fields are rejected. Mean/range validation allows the backend's documented two-decimal mean rounding against full-precision extrema. KP ratios convert once to whole display percentages, and correct/total retain the returned denominator, including ungraded links. Duplicate KP identities and inconsistent counts/ratios are rejected. Names use the exact unavailable-name copy with separately labelled row number and actual identity. The captioned semantic evidence table remains visible during loading, empty and transient failure states. |
| 1 — section lifecycle | Score and KP actions resolve independently. Retry affects one section; refresh affects both. Pending/failed rereads retain labelled previous evidence. A test/session change remounts the view before painting old evidence. Request generations discard superseded responses. A refusal, missing record, expiry, mismatched response scope or session signal clears both sections and prevents late successes restoring them. Retry completion focuses the corresponding section heading. Rate-limit deadlines disable section retry until the deadline. No history/router interception, socket, polling or timed evidence refresh is introduced. |
| 2 — discovery and tests | Class/module resource links use only returned test identities with valid current class/module context. The current Function and both aggregate operations are required; Student and preview links retain their separate rules. Safe returns accept only an opaque test insights path without query, fragment or suffix. Both-theme component tests cover units, empty/null/zero, partial retry, stale reads, scope replacement, latest-request wins, refusal/expiry and session loss. Browser fixtures/specifications cover linked actors, scoped discovery, null/zero/long rows, failures/retry, refusal, expiry, read-only controls, table semantics, mobile/desktop layout, reduced motion, forced colours and accessibility scanning. Two allowlist conflicts below prevent claiming Task 2 complete. |

The aggregate contracts supply no test title, class identity or curriculum name. The view uses the supplied class-scope explanation and View my classes fallback; it does not invent those labels or fetch preview answers to enrich aggregates.

## Scope blockers requiring orchestrator changes

1. `apps/lms/src/features/access/route-registry.ts` owns `isCurrentRoute`. It still recognizes `/tests/:id/preview` as Classes context but does not recognize `/tests/:id/insights`. The plan requires both Tutor subroutes to select Classes, but this file is absent from `files_modified`. It was left untouched. The existing classes-service test still explicitly captures the old false result for insights. The orchestrator must extend the matcher and update that assertion before acceptance.
2. `apps/lms/src/lib/auth/auth.test.ts:173` explicitly expects the now-implemented insights safe return to become `/dashboard`. This is incompatible with Task 2's required safe return and causes the selected auth check to fail. This test file is also absent from `files_modified` and was left untouched. The orchestrator must remove the obsolete rejection assertion and retain/add positive insights-return coverage. New positive and negative coverage already exists in the permitted `insights-view.test.tsx`.

No attempt was made to bypass these failures or change out-of-scope files. The selected gate is not green.

## Exact changed paths

All ten plan-listed files plus this summary:

- `apps/lms/src/features/tutor-tests/tutor-test-schema.ts`
- `apps/lms/src/features/tutor-tests/tutor-test-service.ts`
- `apps/lms/src/features/tutor-tests/tutor-test-service.test.ts`
- `apps/lms/src/features/tutor-tests/insights-view.tsx` (new)
- `apps/lms/src/app/(protected)/tests/[testId]/insights/page.tsx` (new)
- `apps/lms/src/features/classes/classes-service.ts`
- `apps/lms/src/features/classes/classes-service.test.ts`
- `apps/lms/src/lib/auth/return-to.ts`
- `apps/lms/src/features/tutor-tests/insights-view.test.tsx` (new)
- `apps/lms/e2e/tutor-tests.spec.ts`
- `.planning/workstreams/lms/phases/07-tutor-journeys-and-ai-marking/07-05-SUMMARY.md`

No backend, generated contract, shared package, Student workflow, marking editor, dependency, lockfile, STATE, ROADMAP or REQUIREMENTS edits. No source-reference writes, external-service calls, network access, package installation, socket binding, browser execution, commit or push. No other plan started.

## Reached paths and selection reasons

- Tutor aggregate service/schema/view: strict response contracts, exact units and section lifecycle are directly changed and covered by the selected service/view tests.
- `apps/lms/src/features/tutor-tests/preview-view.tsx`: unchanged consumer of the shared Tutor schema/service; its component tests are selected to check preview behavior remains intact.
- Classes resource projection and safe returns: changed contextual discovery and allowlist are covered by classes-service, insights-view and existing auth tests.
- `apps/lms/src/features/access/route-registry.ts` and its `navigation.test.ts`: unchanged navigation/capability consumers reached by classes resource access. Navigation tests are selected; the insights-current-route gap is recorded above.
- `apps/lms/src/lib/api/generated/schema.d.ts`, `apps/lms/src/lib/api/server-client.ts`, `apps/lms/src/features/access/access-service.ts`, `apps/lms/src/features/media/private-file-service.ts` (identity type only), `apps/lms/src/lib/auth/session-adapter.ts`, `apps/lms/src/features/classes/classes-schema.ts`, `apps/lms/src/features/shell/result.ts`, `apps/lms/src/components/ui/button.tsx`: existing contracts, transport, session, validation, outcomes and semantic primitive reused without edits.
- `apps/backend/src/lms/progress/aggregates.ts`: read-only verification of percentage units, mean rounding and KP denominator; no backend path changed. Backend/performance suites are not selected.
- CSRM private caller-token transport selection: unchanged standing regression evidence required by the plan. No CSRM product code changed.

## Actual offline evidence

Final results are per selection, not cumulative rerun totals. No skipped tests were reported.

| Command | Actual result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/tutor-tests/tutor-test-service.test.ts` | PASS: 1 file, 28 tests; initial focused service run. |
| `pnpm --dir apps/lms exec vitest run src/features/classes/classes-service.test.ts src/features/tutor-tests/insights-view.test.tsx src/lib/auth/auth.test.ts` | FAIL: 118 passed, 1 failed; obsolete auth assertion described above. |
| `pnpm --dir apps/lms exec vitest run src/features/classes/classes-service.test.ts src/features/tutor-tests/insights-view.test.tsx` | PASS: 2 files, 101 tests after adding scoped discovery coverage. |
| `pnpm --dir apps/lms exec vitest run src/features/tutor-tests/tutor-test-service.test.ts src/features/tutor-tests/insights-view.test.tsx src/features/tutor-tests/preview-view.test.tsx src/features/classes/classes-service.test.ts src/lib/auth/auth.test.ts src/features/access/navigation.test.ts` | FINAL FAIL: 5 files passed, 1 failed; **208 passed, 1 failed, 0 skipped**, 9.11 s. Only failure is the obsolete auth assertion. |
| `pnpm --dir apps/lms typecheck` | FINAL PASS, exit 0. Earlier runs caught an invalid shell-status assumption and narrow null-value test-fixture types; both were corrected within allowed files. |
| `pnpm --dir apps/lms lint` | PASS, exit 0. TypeScript passes; semantic scan covers 688 files with 0 violations. |
| `pnpm --dir apps/csrm exec vitest run src/lib/api/transport/server-client.test.ts src/lib/api/transport/server-client-oidc.test.ts` | PASS: 2 files, **98 passed, 0 failed, 0 skipped**, 3.26 s. |
| `git diff --check` | PASS before writing this summary; final whitespace/scope review recorded with the handoff. |

The final edit after the test/lint run only makes the browser partial-retry test wait for both initial section failures before comparing request counts, avoiding a queued initial request being mistaken for a retry. Browser files are excluded from the application typecheck. Browser collection/compilation and runtime behavior have not been verified here.

## Host-pending checks

None of these commands was executed in this run. Pending checks do not satisfy runtime acceptance. Resolve the two scope blockers before the final host gate.

- `pnpm --dir apps/csrm typecheck` — HOST-PENDING: the run permits only LMS typecheck/lint and offline Vitest selections; the standing CSRM typecheck is deferred.
- `IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/tutor-tests.spec.ts --grep insights` — HOST-PENDING.
- `IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/tutor-tests.spec.ts --grep insights` — HOST-PENDING.
- `IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/tutor-tests.spec.ts --grep preview` — HOST-PENDING: unchanged preview journeys share the modified fixture.
- `IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/tutor-tests.spec.ts --grep preview` — HOST-PENDING.
- Real-backend/browser current-class authorization, revocation and session behavior — HOST-PENDING. Deterministic endpoint fixtures do not prove live backend authorization or release/reset isolation.

Full application/backend/browser suites were not run. Student marks, release/reset behavior and dirty marking drafts were not modified; this run does not claim fresh runtime proof for those workflows.

## Host verification and review (2026-11-13)

Run on the macOS host after review of the whole diff. Orchestrator decisions on the two scope blockers above, both resolved:

1. `apps/lms/src/features/access/route-registry.ts`: the Classes matcher now selects Classes for `/tests/:id/insights` as well as `/tests/:id/preview`. The classes-service assertion now expects `true`.
2. `apps/lms/src/lib/auth/auth.test.ts`: removed the outdated assertion that the insights return is refused. Added a positive insights safe-return case with query, fragment, suffix and malformed-id refusals.
3. `src/lib/testing/student-accessibility.test.ts`: added `/tests/[testId]/insights` to the existing-checked Tutor-only exemption. Its scans live in `e2e/tutor-tests.spec.ts`. This is the same fix 07-02 needed for `/marking`.

- LMS unit selection (tutor-tests, classes, auth, access, Student accessibility matrix): 433 passed, 0 failed after the fixes. LMS typecheck and lint pass (0 violations). CSRM typecheck passes; CSRM transport tests 98 passed (executor run, no CSRM-reached path changed since).
- Browser, `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`, both projects. Selection: `tutor-tests`, `tutor-marking`, `shell-journey`, `scope-isolation`.
  - EdBright: 133 passed, 1 failed. The failure was the fixture control server resetting a connection (`ECONNRESET` on `/control/refresh` in `beforeEach`), not product behaviour. `tutor-tests.spec.ts` alone afterwards: 68 passed, 0 failed.
  - BProton: 132 passed, 2 failed. Both were `scope-isolation` "sign-out … without a redirect loop" (one extra navigation), in a path neither 07-03 nor 07-05 changed; it passed in the 07-03 run. `scope-isolation.spec.ts` alone with `--repeat-each=2`: 36 passed, 0 failed. Recorded as a timing flake to watch.
- Not run: backend suites (no backend path changed), CSRM E2E, performance spec, real-Strapi browser proof (owned by 07-17). This is fixture evidence only; TUT-05 stays Pending until 07-17.
