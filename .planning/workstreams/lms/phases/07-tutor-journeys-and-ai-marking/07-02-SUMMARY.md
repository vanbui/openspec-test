---
phase: 07-tutor-journeys-and-ai-marking
plan: "02"
workstream: lms
status: implemented-host-verification-pending
requirements: [TUT-02]
---

# Plan 07-02 execution summary

Implemented all three tasks of 07-02 only. Work is uncommitted for review. Runtime acceptance and TUT-02 remain pending the host checks below. No other plan was started and no phase completion or progress record was updated.

## Delivered

1. **Tutor detail and reviewed snapshot:** strict, separate Tutor/owner projections; opaque-ID and context validation; caller-bound private/no-store typed detail/save transport; fresh access reads before and after operations; exact Function/operation admission; revision conflict checks; allowlisted feedback, correction, rubric and optional derived score. Invalid or widened data never enables a write. Null values remain distinct from zero on reads. Incomplete saves omit finalScore, following the existing endpoint, which can retain its previous stored score; the editor shows a subtotal until its rubric is complete.
2. **Mounted reviewed workspace:** server-rendered route and vetted mathematical prompt renderer; immutable escaped essay; existing private-image reader; labelled plain-text editors retaining over-limit input; counters; native rubric fieldsets/radios without a fabricated selection; exact safe integer tier sum, including zero; one in-flight operation; captured edit sequence and acknowledged server revision; later typing survives acknowledgement. Advisory snapshot stays separate from reviewed fields. Suggestions are explicitly unavailable, with no successful request/adoption control.
3. **Failure and isolation evidence:** executable action/state/component tests and seven new manual browser fixture cases. Covers uncertain and failed saves, fresh comparison, explicit reapply/discard, changed/closed context refusal, owner-first refusal, expired/refused recovery, departure confirmation, long essay/descriptors, and manual use without suggestions. The Student released-feedback implementation is unchanged and its selected regression tests passed.

Interrupted code was reviewed and retained where correct. Corrections include replacing cached shell admission with fresh access reads, repairing the rubric test parameterisation, rejecting old acknowledgement sequences, preserving prompt-image metadata when a save projection omits it, and adding the missing route/workspace/browser tests.

## Exact changed paths

All source changes are in the plan's files_modified list:

- `apps/lms/src/features/marking/marking-schema.ts`
- `apps/lms/src/features/marking/marking-service.ts`
- `apps/lms/src/features/marking/marking-actions.ts`
- `apps/lms/src/features/marking/marking-actions.test.ts`
- `apps/lms/src/app/(protected)/marking/[submissionId]/page.tsx`
- `apps/lms/src/features/marking/marking-state.ts`
- `apps/lms/src/features/marking/marking-state.test.ts`
- `apps/lms/src/features/marking/marking-workspace.tsx`
- `apps/lms/src/features/marking/marking-workspace.test.tsx`
- `apps/lms/e2e/tutor-marking.spec.ts`

Additional permitted artifact: `.planning/workstreams/lms/phases/07-tutor-journeys-and-ai-marking/07-02-SUMMARY.md`.

Concurrent 07-04 work was left intact. No edits to backend, CSRM, packages, docs, STATE.md, ROADMAP.md or REQUIREMENTS.md. No commit, stash, branch change, push, installation, source-checkout write, network service call, server startup or socket-dependent browser command.

## Changed/reached selection

| Selected paths | Reason |
| --- | --- |
| `src/features/marking/marking-actions.test.ts`, `marking-state.test.ts`, `marking-workspace.test.tsx` under `apps/lms` | Changed validation, admission, revision, scoring, recovery and accessible controls. |
| `apps/lms/src/features/marking/marking-service.test.ts` | Unchanged count-service regression in the modified service module. |
| `apps/lms/src/features/writing/released-feedback.test.ts`, `released-feedback-view.test.tsx` | Unchanged Student release reader/view reached by projection validation and the marking release boundary. |
| `apps/csrm/src/lib/api/transport/server-client.test.ts`, `server-client-oidc.test.ts` | Plan's unchanged private/caller-token transport standing gate. |
| `apps/lms/src/features/content/safe-math.tsx`, `packages/math-markdown/src/render-math-markdown.ts` | Existing safe prompt rendering boundary, reused without changes; composed browser rendering is host pending. |
| `apps/lms/src/features/media/private-image.tsx`, `private-file-actions.ts`, `private-file-service.ts` | Existing private prompt-image transport, reused without changes here; the service is concurrently owned by 07-04. Runtime media checks are host pending. |
| `apps/lms/src/features/access/access-service.ts`, `route-registry.ts`, `apps/lms/src/lib/auth/session-adapter.ts`, `apps/lms/src/lib/api/server-client.ts` | Existing admission, capability and credential interfaces. Fresh identity behaviour is covered in marking-actions.test.ts; concurrent registry work was not modified. |
| `apps/backend/src/lms/writing/transitions.ts`, `reads.ts` | Read-only confirmation of incomplete-save, revision and detail/save projection semantics; no backend command or modification. |

## Commands and actual results

Final selected evidence:

```sh
pnpm --dir apps/lms exec vitest run src/features/marking/marking-actions.test.ts src/features/marking/marking-state.test.ts src/features/marking/marking-workspace.test.tsx src/features/marking/marking-service.test.ts src/features/writing/released-feedback.test.ts src/features/writing/released-feedback-view.test.tsx
```

**6 files passed; 111 tests passed, 0 failed, 0 skipped.** Breakdown: actions 27, state 13, workspace 12, count service 27, release reader/view 32. After the final comparison-status/focus copy adjustment, the workspace selection was rerun: **1 file passed; 12 passed, 0 failed, 0 skipped**:

```sh
pnpm --dir apps/lms exec vitest run src/features/marking/marking-workspace.test.tsx
```

```sh
pnpm --dir apps/csrm exec vitest run src/lib/api/transport/server-client.test.ts src/lib/api/transport/server-client-oidc.test.ts
```

**2 files passed; 98 tests passed, 0 failed, 0 skipped.** Final selected distinct total: **209 passed, 0 failed, 0 skipped**; reruns are not added to that total.

| Command | Final result |
| --- | --- |
| `pnpm --dir apps/lms typecheck` | PASS, exit 0; 0 TypeScript diagnostics. |
| `pnpm --dir apps/lms lint` | PASS, exit 0; 0 TypeScript diagnostics, 0 semantic-style violations across 686 scanned files. |
| `pnpm --dir apps/lms exec tsc -p tsconfig.e2e.json --noEmit --incremental false` | PASS, exit 0; 0 diagnostics. This typechecks fixtures; it does not collect or run browser tests. |
| `pnpm --dir apps/csrm typecheck` | PASS, exit 0; route type generation and TypeScript completed. |
| `git diff --check -- apps/lms/src/features/marking apps/lms/e2e/tutor-marking.spec.ts 'apps/lms/src/app/(protected)/marking/[submissionId]/page.tsx'` | PASS, exit 0; no whitespace errors. |

Earlier checks are recorded rather than hidden:

```sh
pnpm --dir apps/lms exec vitest run src/features/marking/marking-actions.test.ts src/features/marking/marking-state.test.ts
```

Initial interrupted-code check: **35 passed, 3 failed, 0 skipped**, 1 passing file and 1 failing file. All three failures came from the array test parameterisation passing individual entries instead of an iterable rubric; fixed within marking-state.test.ts and covered by the final green run.

```sh
pnpm --dir apps/lms exec vitest run src/features/marking/marking-actions.test.ts src/features/marking/marking-state.test.ts src/features/marking/marking-workspace.test.tsx src/features/writing/released-feedback.test.ts src/features/writing/released-feedback-view.test.tsx
```

Intermediate: **5 files passed; 80 passed, 0 failed, 0 skipped**. The six-file final selection also ran earlier at **109 passed, 0 failed, 0 skipped**, before adding two additional recovery tests. Initial LMS typecheck passed. An intermediate lint invocation failed with exit 2: invalid testing-library query options in the new workspace tests, and then-present diagnostics in concurrently owned private-file-service tests. The marking query options were fixed; concurrent paths were not edited. Subsequent typecheck/lint and E2E TypeScript checks passed, including the final invocations above.

## Deviations and evidence limits

- The requested single-plan scope and uncommitted execution override the generic phase workflow's all-plan dispatch, commits and tracking updates. Execution stayed inline and stopped at 07-02.
- No path outside the allowed source list was needed. Test/compiler caches and temporary check logs are verification artifacts only.
- Browser fixtures are synthetic contract evidence, not real Strapi admission proof. Seven new manual cases are authored and typechecked; collection, execution, themes, viewport/accessibility measurements, actual private-image playback/delivery and session recovery are unverified here. Plan 07-17 owns actual backend admission proof.
- The departure guard intercepts ordinary document/shell links and supplies a focus-managed confirmation; beforeunload is best effort. Browser-back, modified clicks and browser-managed departure behaviour require host verification. No durable draft storage is claimed.
- No broad backend suite, blanket LMS suite, CSRM application suite or performance suite was run. Required host checks do not count as passing acceptance.

## Host pending — not attempted

Collect and run the manual browser cases in both themes and the configured mobile/desktop projects:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep manual --list
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep manual
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts --grep manual
```

Host-only runtime commands, not attempted here:

```sh
pnpm --dir apps/lms build
pnpm --dir apps/lms dev
pnpm --dir apps/backend develop
```

Use the existing host harness and stop independently started servers before its fixture runs; these commands are not instructions to run all servers concurrently. Verify 320px reflow, 375×812 and 1440×900 layouts, keyboard/dialog focus, 200% zoom, reduced motion, forced colours and composed contrast in both themes. Real Strapi admission/release proof remains with 07-17; no other plan was executed by this run.

## Host verification and review (2026-11-13)

Run on the macOS host after review of the whole diff.

- Review changes: the comparison and recovery panels listed rubric selections as raw JSON with record identifiers; they now list each criterion by name with its points and tier descriptor (`rubricLines`, unit-tested). The populated workspace case gained an accessibility scan, which the spec did not have.
- Spec fault fixed: one alert locator also matched the framework route announcer.
- `src/lib/testing/student-accessibility.test.ts` (outside this plan's paths, reached by it) has failed since 07-01 added `/marking`, because it requires every protected page in the Student matrix. Tutor-only pages are now an explicit, existence-checked exemption there; their scans live in the Tutor specs.
- LMS unit suite: 1103 passed, 0 failed, 0 skipped (60 files). LMS typecheck and lint (0 violations) pass. CSRM typecheck passes; CSRM transport tests 98 passed.
- Browser, `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`, both projects (1440 and 375), run together with 07-04: `tutor-marking.spec.ts`, `tutor-tests.spec.ts`, `shell-journey.spec.ts`, `scope-isolation.spec.ts` 84 passed, 0 failed, 0 skipped in EdBright and in BProton. `shell.spec.ts` (development fixture): 67 passed, 1 skipped (baseline).
- Not run: backend suites (no backend path changed), CSRM E2E, performance spec, real-Strapi browser proof (owned by 07-17). Fixture evidence only; TUT-02 stays Pending until 07-17.
