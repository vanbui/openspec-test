---
phase: 06-student-journeys
plan: "03"
requirements: ["STU-03"]
status: runtime-verification-pending
date: 2026-11-12
---

# 06-03 — Released writing feedback

Implementation and test specifications are in the working tree for review. Actual HTTP admission/release and browser execution remain pending; this record does not claim those acceptance gates passed. Only 06-03 was executed. No commits, history changes, dependency additions, source-reference writes, tracking-checkbox updates, or work on 06-04 were made.

## Behaviour

- The submission service reads the existing own-submission projection through the typed Strapi client with current credentials and no-store requests. It validates the complete envelope, nested homework, criteria, media metadata and rubric with strict objects. Unknown fields, malformed timestamps/rubrics, mismatched identities/parents, reviewed fields without release proof, and release data on a draft refuse the entire read. Fresh own-homework membership still proves the link; tutoring visibility alone cannot restore another Student's writing.
- Strapi remains the release authority. Before publication and after reset, its Student projection must omit scores and reviewed fields entirely. The page does not filter an unreleased backend payload into an apparently safe result. The feature uses the existing submission operation, never the advisory-feedback operation.
- Submitted writing is read-only with its supplied timestamp. Before release, the feedback panel has the explicit unavailable notice and no numeric placeholder. A released response displays its supplied reviewed feedback, correction, rubric, score and release time. Zero displays as 0; absent/null scores display “Score not available.” Missing released feedback has explicit partial-release copy. Text remains escaped, rubric identifiers become supplied criterion names or ordinal labels, and no score denominator is invented. Writing and feedback stack on mobile and use equal columns on desktop, below the homework context.
- Refresh feedback is a normal document GET to the same submission route. Every refresh reauthorizes and replaces the page, including after reset, parse failure or revocation; there is no retained feedback state, polling, mutation, marking or publish control in the Student view.
- A server-proven submit calls a route refresh once. The sibling submission link changes from “View draft 1” to “View writing submission 1” without another create/save/submit transition. Textarea and actions remain disabled until the editor is interactive, preserving the 06-02 review fix. Mutation responses keep only editor acknowledgment fields.
- Dedicated real-backend browser mode fixes the API base to isolated loopback Strapi, excludes fixture specs, and refuses incompatible configuration. A separate child boots the existing disposable SQLite runtime with its locally signed bearer verifier. It seeds scoped Students/classes, Tutor actors and writing; marking, publication and reset use actual admitted Tutor HTTP operations. Signed credentials reach only test-process/session setup through process messages, with no test-control HTTP endpoint. The process disposes Strapi/database state on normal teardown or failure; its ignored diagnostic log remains under the application temporary directory. Failure to boot is a failure, never a skip or stand-in fallback.
- New raw-response/browser specifications cover prerelease absence, publication with score zero, reset absence, foreign Student/unlinked Tutor/other-application refusal, linked Tutor reads, Tutor-only Student-page refusal, enrolled Tutor own projection, and revocation while released marks are visible. Recursive raw-response checks also cover collections/homework/class nesting. The existing raw integration fixture additionally covers released null omission versus zero. Fixture UI evidence is explicitly labelled separately from real admission evidence.

## Changed files

Paths are relative to the repository root.

| Files | Purpose |
| --- | --- |
| `apps/lms/src/features/writing/released-feedback.ts`, `released-feedback.test.ts` | Strict response/release validation, safe reviewed view model, fresh-read/privacy tests |
| `apps/lms/src/features/writing/released-feedback-view.tsx`, `released-feedback-view.test.tsx` | Server-rendered submitted/released/partial states, escaped text, zero/null and GET refresh checks |
| `apps/lms/src/features/writing/submission-service.ts`, `writing-actions.test.ts` | Integrate strict own response and separate feedback from editor acknowledgments |
| `apps/lms/src/features/writing/writing-editor.tsx`, `writing-editor.test.tsx` | Refresh after confirmed submit; verify exactly one refresh with one submit |
| `apps/lms/src/app/(protected)/submissions/[submissionId]/page.tsx` | Server-render submitted writing and feedback only after fresh scoped reads |
| `apps/lms/e2e/student-fixtures.ts`, `writing-release.spec.ts` | Explicit fixture-only release transitions, payload absence, partial/error states and sibling-link regression |
| `apps/lms/e2e/real-backend.ts`, `student-real-backend.spec.ts`, `apps/lms/playwright.config.ts` | Dedicated actual-Strapi child/process/session setup and browser proof selection |
| `apps/backend/tests/helpers/lms-endpoint-runtime.ts`, `lms-journey-runtime.ts` | Optional test-only loopback port, disposable release journey and recursive raw assertions |
| `apps/backend/tests/lms-endpoints-writing-student.integration.test.ts` | Extend raw zero/null/reset/nesting proof; admitted publish/reset/revocation and combined-role proof |
| `.planning/workstreams/lms/phases/06-student-journeys/06-03-SUMMARY.md` | This execution record |

Backend changes are confined to tests/helpers. No content type, production route, policy, middleware, grant, catalogue, specification or production backend algorithm changed. The local default-branch comparison (`git log HEAD..origin/main -- apps/backend`) showed no missing backend commits; no fetch, merge, branch switch or history update was performed.

## Verification

All pnpm commands were prefixed with `pnpm_config_verify_deps_before_run=false`. Counts below describe targeted selections, not full-suite evidence. Overlapping selections must not be summed.

| Actual command / selection | Result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/writing/released-feedback.test.ts` | 28 passed, 1 file; 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/writing/released-feedback.test.ts src/features/writing/writing-editor.test.tsx src/features/writing/writing-actions.test.ts` | 68 passed, 3 files; 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/writing/released-feedback.test.ts src/features/writing/released-feedback-view.test.tsx src/features/writing/editor-state.test.ts src/features/writing/writing-actions.test.ts src/features/writing/submit-state.test.ts src/features/writing/writing-editor.test.tsx src/features/writing/writing-service.test.ts src/features/writing/writing-schema.test.ts src/features/writing/writing-view.test.tsx` | 126 passed, 9 files; 0 failed/skipped |
| `pnpm --dir apps/lms exec vitest run src/features/writing/released-feedback-view.test.tsx` | After the layout change: 4 passed, 1 file; 0 failed/skipped |
| `pnpm --dir apps/lms typecheck` | Exit 0, no diagnostics on the final files |
| `pnpm --dir apps/lms lint` | Exit 0; 600 files scanned (87 LMS / 513 CSRM), 0 semantic-style violations |
| `pnpm --dir apps/csrm typecheck` | Exit 0, route generation and TypeScript passed; no later CSRM/shared changes |
| `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json --incremental false` | Exit 0; all browser/helper sources compile |
| `pnpm --dir apps/backend run grading:build` | Exit 0 |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | Exit 0 |
| `pnpm --dir apps/backend exec tsc --pretty false` | Exit 0 on final test/helper changes |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | Exit 0; includes the actual-Strapi integration selection and process entry |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-release-projection.unit.test.js` | 10 passed; 0 failed/cancelled/skipped |
| `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-release.spec.ts e2e/writing-submit.spec.ts --list` | Exit 0; 28 cases collected: release 12, submit 16, across desktop/mobile; 0 executed |
| `IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-release.spec.ts --list` | Exit 0; 12 release cases collected; 0 executed |
| `LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep writing --list` | Exit 0; 2 real-backend cases collected; 0 executed |
| `LMS_E2E_AUTH_MODE=oidc pnpm --dir apps/lms exec playwright test e2e/auth.spec.ts --grep 'handoff, safe browser session' --list` | Exit 0; 2 cases collected; 0 executed |
| `LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep 'profile identity, allowlisted destinations' --list` | Exit 0; 2 cases collected; 0 executed |
| `git -c core.whitespace=cr-at-eol diff --check` | Exit 0 |

Initial validation found a test mock/changed return expectation, a required fixture `published` field, an unsupported `Object.hasOwn` call for the backend target, and a Testing Library query option typing error. These were corrected. No passing result is claimed for those initial failing selections. No strict test-first red/green sequence is claimed.

## Not run here

This sandbox cannot bind local sockets. No browser, protocol server, Strapi HTTP server or port-binding probe was started. The selected backend HTTP integration file explicitly calls `bootLmsEndpointRuntime`, which listens on a port, so it was compiled and left unrun. The socket-free projection selection above is supplemental evidence, not a replacement for that HTTP selection.

Run these exact commands serially from the repository root on a socket-capable host. The backend prerequisites above must pass first so the real-backend child entry exists. Both themes have separate repository-owned build directories; real mode adds a `-real` suffix. Save and restore `apps/lms/next-env.d.ts` around browser builds if Next rewrites it.

```sh
pnpm_config_verify_deps_before_run=false pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-student.integration.test.js
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-release.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-release.spec.ts
pnpm_config_verify_deps_before_run=false LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep writing
pnpm_config_verify_deps_before_run=false LMS_E2E_AUTH_MODE=oidc pnpm --dir apps/lms exec playwright test e2e/auth.spec.ts --grep 'handoff, safe browser session'
pnpm_config_verify_deps_before_run=false LMS_E2E_AUTH_MODE=development LMS_E2E_SHELL_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/shell.spec.ts --grep 'profile identity, allowlisted destinations'
```

The reached 06-02 regression selection must also run against the new route refresh/rendering, in both themes:

```sh
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-submit.spec.ts
pnpm_config_verify_deps_before_run=false IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing-submit.spec.ts
```

## Deviations and limits

- Execution stayed inline and uncommitted under the run restrictions. ROADMAP.md, REQUIREMENTS.md and STATE.md are unchanged. 06-04 was not started.
- Existing `submission-service.ts` owns authenticated reads; the new pure module owns strict validation and the reviewed view model. Additional rendered-view tests cover copy, escaped text, zero/null and read-only refresh semantics.
- Feedback refresh uses a full document GET rather than a stateful client refresh island. The post-submit refresh remains a read after a proven mutation. Browser specifications cover its sibling-link result and mutation counts.
- Real mode composes the existing locally signed backend verifier in a separate process with private session-cookie setup. It intentionally does not start the protocol fixture or change production authentication/identity bridging. The separately selected existing protocol test must still run. The existing runtime's default random-port behavior is preserved for other tests.
- No product backend gap was identified during source/compile review; if actual runtime proof reveals one, it requires a separate decision rather than broadening this backend test-only scope.
- Actual publish/reset/refusal behavior, server cleanup at runtime, browser navigation/focus/accessibility/reflow and payload absence remain unverified here. A collected test has not passed. STU-03 and the plan's runtime release gates remain pending. Fixture UI assertions cannot establish real Strapi admission.
- No full LMS/backend/CSRM suite, production build, blanket CSRM browser suite, package-wide suite or measured-performance run was selected or run. Backend production routes/contracts/grants and CSRM/shared measured paths did not change. The existing required private prompt-image delivery remains outside 06-03.

## Orchestrator verification (2026-11-12, macOS host)

The commands under "Not run here" were run on the host, serially, with no other dev server running. `apps/lms/next-env.d.ts` was saved and restored around browser runs.

| Check | First run | Final code |
| --- | --- | --- |
| Backend prerequisites (`grading:build`, maintenance-switch refusal, `tsc`, tests `tsc`) | passed | passed |
| `lms-endpoints-writing-student.integration.test.js` (real Strapi over HTTP, SQLite) | 12 passed / **1 failed** | **13 passed, 0 failed, 0 skipped** |
| `writing-release.spec.ts` + `writing-submit.spec.ts` + `writing.spec.ts`, edbright, journey fixture | 68 passed / **6 failed** | **74 passed, 0 failed, 0 skipped** |
| Same three specs, bproton | 68 passed / **6 failed** | **74 passed, 0 failed, 0 skipped** |
| `student-real-backend.spec.ts --grep writing` (real Strapi, real admission, desktop and mobile) | **2 failed** (twice) | **2 passed** |
| `auth.spec.ts --grep 'handoff, safe browser session'` (OIDC) | 2 passed | not re-run; no later change reaches it |
| `shell.spec.ts --grep 'profile identity, allowlisted destinations'` (development fixture) | 2 passed | not re-run; no later change reaches it |
| Writing unit tests, LMS typecheck, LMS lint (0 style violations), CSRM typecheck | 126 passed; clean | 126 passed; LMS typecheck and lint clean (CSRM typecheck not re-run; nothing CSRM imports changed) |

Causes and fixes:

1. **Product defect: Refresh feedback did nothing.** The shared Button defaults to `type="button"`, so the refresh form never submitted and a released mark never appeared without a manual reload. The button is now `type="submit"`. This was the cause of the six fixture failures per theme.
2. **Test helper broke a domain rule.** `enrolTutor` enrolled the Tutor as a Student of the class they tutor, which the backend refuses (`LMS_MEMBERSHIP_CONFLICT`). The Tutor's own writing now lives in a separate class created by the helper.
3. **Test expectation contradicted the approved scope rule.** The test expected a Student who left the class to lose their own submission. `submissionReadable` deliberately lets the owner keep reading their own submission; only homework, class and draft changes need current enrolment. The test now asserts that homework and class reads are refused, and that the own submission still reads and stays unreleased after the reset. No backend product code changed. The LMS page is stricter: it shows "not available" once the homework is unreadable, which the real-backend spec asserts.
4. The real-backend spec's Strapi boot exceeded the default 30 s hook timeout (now 660 s), and its streamed-payload collector failed on bodies the browser had discarded on navigation (now tolerated; the explicit server-rendered and streamed reads cover each state).

What the real-Strapi evidence shows: before publish, after marking without publish, and after reset, the Student's raw API responses (submission, submission list, homework, class), the server-rendered page and the streamed payloads contain no score, tutor feedback, correction, rubric, marked or released time, and never any advisory draft or `ai*` field; after a Tutor publishes, a zero score and the reviewed text appear; another Student, a Tutor of another class and a CSRM token are refused.

Remaining limits:

- The released-feedback view is functional and plain. A badge for marks and status and card treatment are left to the styling pass; the score is text, never colour-only. A screenshot of the released view at 1440 and 375 (edbright) was reviewed; in a full-page capture the sidebar background ends at the first viewport height on long pages, which is a shell matter to check in 06-15.
- STU-03 is delivered by this plan. STU-02's real-server admission for save and submit is still covered only by the backend's own integration tests, not by a browser run against real Strapi.
- CSRM tests, performance specs and full suites were not run: backend changes are test files and a test helper only; no route, policy, grant, schema or contract changed.

Delegated token use for this plan: 3.04M input (2.93M cached), 30K output.
