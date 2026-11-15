---
phase: 07-tutor-journeys-and-ai-marking
plan: "04"
subsystem: lms-tutor-preview
status: implementation-complete-host-pending
requirements-addressed: [TUT-05]
requirements-completed: []
tasks-completed: 3
commits: 0
completed: 2026-11-13
---

# 07-04 execution summary

All three implementation tasks are finished. Only plan 07-04 was executed; browser/runtime acceptance remains host pending. TUT-05 and Phase 7 are not marked complete. Work remains uncommitted for review.

## Task outcomes

| Task | Result |
| --- | --- |
| 1 — scoped Tutor preview | Reviewed and retained the interrupted typed GET and RSC route. Admission requires the current preview Function and operation, independently of enrolment. Strict generated-compatible projection requires MODULE identity, passage/question collections, unique IDs and nonblank required question/option text. Foreign IDs, entrance data, unexpected fields and malformed/error bodies fail closed. Scope and operation are checked again after the read. Safe math, grouped passages, read-only correct-option lists, optional explanations and loading/empty/error/refused/expired/conflict/rate-limit states are covered. Missing required passages withhold dependent content. No Student definition, result, start, attempt, timer or progress path is called. |
| 2 — contextual links and returns | Reviewed and retained operation-specific resource access passed into class/module services. Preview links use only returned authorized module test IDs; no catalogue scan. Current Function plus operation admit Tutor links without enrolment; the Student link still requires Student membership and capability for mixed-role people. Preview selects the Classes navigation context. Safe returns require one opaque ID and no query/hash/extra segment; insights remains unpublished. |
| 3 — private media and workflow tests | Reviewed and retained the local Tutor preview admission exception; file reads still require their separate file operation, caller scope and backend authorization. Added post-read identity/file-grant validation. Existing MIME, declared/actual length, stream cancellation, inclusive 25 MiB and private/no-store behavior remain tested. Transient media failures retain successful text and offer private-byte retry. Refusal/expiry/session signals clear protected content; a classes return remains available. Added both-theme component tests and a self-contained OIDC browser fixture spec. |

## Changed files

Reviewed interrupted work and final changes are confined to these 14 plan-listed product/test files plus this summary:

1. `apps/lms/src/features/tutor-tests/tutor-test-schema.ts`
2. `apps/lms/src/features/tutor-tests/tutor-test-service.ts`
3. `apps/lms/src/features/tutor-tests/tutor-test-service.test.ts`
4. `apps/lms/src/features/tutor-tests/preview-view.tsx`
5. `apps/lms/src/app/(protected)/tests/[testId]/preview/page.tsx`
6. `apps/lms/src/features/classes/classes-service.ts`
7. `apps/lms/src/features/classes/classes-service.test.ts`
8. `apps/lms/src/features/access/route-registry.ts`
9. `apps/lms/src/lib/auth/return-to.ts`
10. `apps/lms/src/lib/auth/auth.test.ts`
11. `apps/lms/src/features/media/private-file-service.ts`
12. `apps/lms/src/features/media/private-file-service.test.ts`
13. `apps/lms/src/features/tutor-tests/preview-view.test.tsx`
14. `apps/lms/e2e/tutor-tests.spec.ts`

No source edits outside that list were needed. The concurrent 07-02 marking paths were not modified or reverted. No state, roadmap, requirements, backend, CSRM, package, documentation, source-reference, dependency or lockfile edits were made. No network, installation, socket binding, commit, stash, branch change or push was performed.

## Reached paths and selection reasons

- LMS access/navigation, classes and safe returns: selected service/auth/navigation tests prove operation-specific contextual discovery, preserved Student behavior and bounded returns. Existing proxy refresh tests cover continued protection of `/tests` routes without proxy changes.
- LMS private image/PDF/video delivery and mathematical content: selected unchanged image, PDF, video, playback and safe-math tests because the shared local file identity admits an additional explicit capability. Existing streaming checks were retained and supplemented with revocation tests.
- Existing announcement content/refresh components are reused for private-subtree clearing and explicit GET refresh; both-theme preview tests exercise their integration.
- Existing generated API schemas and typed client are read-only references. No shared API/schema/catalogue/grant changes, backend changes or measured performance paths were reached; backend and performance suites were not selected.
- Unchanged CSRM caller-token transport tests and application typecheck run as the plan's standing regression gate. Full application/backend/browser suites were not run.

## Final verification

Results below are the latest run of each selection, not cumulative repeated-run totals. Vitest reports zero skipped tests for all final selections.

| Command | Actual result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/tutor-tests/tutor-test-service.test.ts src/features/tutor-tests/preview-view.test.tsx src/features/classes/classes-service.test.ts src/lib/auth/auth.test.ts src/features/access/navigation.test.ts src/features/media/private-file-service.test.ts --maxWorkers=1` | PASS: 6 files, **215 passed, 0 failed, 0 skipped**; 12.65 s. |
| `pnpm --dir apps/lms exec vitest run src/features/media/private-image.test.tsx src/features/media/pdf-viewer.test.tsx src/features/media/video-viewer.test.tsx src/features/media/playback-service.test.ts src/features/content/safe-math.test.tsx src/lib/auth/proxy-refresh.test.ts` | PASS: 6 files, **95 passed, 0 failed, 0 skipped**; 19.57 s. |
| `pnpm --dir apps/lms typecheck` | PASS: exit 0; 0 TypeScript diagnostics. |
| `pnpm --dir apps/lms lint` | PASS: exit 0; TypeScript and semantic style scan pass, 0 violations. |
| `pnpm --dir apps/csrm typecheck` | PASS: exit 0; route type generation and TypeScript pass. |
| `pnpm --dir apps/csrm exec vitest run src/lib/api/transport/server-client.test.ts src/lib/api/transport/server-client-oidc.test.ts` | PASS: 2 files, **98 passed, 0 failed, 0 skipped**; 6.98 s. |
| `pnpm --dir apps/lms exec tsc --noEmit --target ES2022 --module commonjs --moduleResolution node --esModuleInterop --skipLibCheck --strict e2e/tutor-tests.spec.ts` | PASS: exit 0. Static compilation only; no test collection, browser, HTTP server or playback. |
| `git diff --check -- apps/lms/src/features/tutor-tests apps/lms/src/app/\(protected\)/tests/\[testId\]/preview/page.tsx apps/lms/src/features/classes/classes-service.ts apps/lms/src/features/classes/classes-service.test.ts apps/lms/src/features/access/route-registry.ts apps/lms/src/lib/auth/return-to.ts apps/lms/src/lib/auth/auth.test.ts apps/lms/src/features/media/private-file-service.ts apps/lms/src/features/media/private-file-service.test.ts apps/lms/e2e/tutor-tests.spec.ts .planning/workstreams/lms/phases/07-tutor-journeys-and-ai-marking/07-04-SUMMARY.md` | PASS: exit 0; 0 whitespace errors. |

Final distinct Vitest selections: **408 passed, 0 failed, 0 skipped across 14 files**.

## Earlier failures and corrections

- Baseline before new tests: 5 files, 178 passed, 0 failed, 0 skipped.
- New private-file in-flight revocation regression initially failed: 36 passed, 1 failed. Added final identity/file-operation check; final selection passes.
- Initial component/private-file selection: 67 passed, 2 failed. The test used unsupported dollar math delimiters; corrected the fixture to the existing reader's supported parenthesized delimiters. Production renderer unchanged.
- Intermediate combined selection: 212 passed, 0 failed, 0 skipped.
- Early typechecks failed on newly added fixtures missing required access display names; corrected the fixtures. One overlapping run also reported diagnostics solely in concurrent marking tests; those paths were left untouched. Final typecheck and lint pass.
- A subsequent six-file run under concurrent checks produced 213 passed, 1 failed: the existing patterned 25 MiB PDF test exceeded its 5-second timeout. Re-ran the same selection after other checks with one worker; its timeout and assertions were unchanged and it passed. The additional nonblank regression brings the final count to 215.
- Nonblank-content regression initially failed: 15 passed, 1 failed. Added nonblank prompt/option refinements; final selection passes.

## Deviations and evidence limits

- Continued the known interrupted working tree as authorized. Executed inline; omitted commits, phase-wide hooks, state updates and auto-advance to respect the explicit scope. No other plan was started.
- Consolidated the plan's unit selections and capped the final selected run to one worker after the timing failure. Selected unchanged reached consumers separately; no blanket suite substitution.
- The browser fixture lives entirely in the allowed `e2e/tutor-tests.spec.ts`, reusing the existing signed-token fixture extension. It contains discovery, Tutor-only/mixed-role, safe math, keyboard anchors, both configured viewport projects, reflow, forced colours/reduced motion, accessibility scan, empty/partial/error/conflict, foreign/entrance/Student refusal, expired media/session and zero-backend-mutation assertions. None have been collected or executed here.
- Component tests use both theme attributes; this establishes state/content behavior, not visual contrast, focus/reflow or WCAG runtime acceptance. Host browser evidence, 200% zoom and real backend scope enforcement remain pending.
- The existing accessible-media-alternatives gap remains a UAT/release prerequisite. Supplied filenames are attachment labels, not validated descriptions. Required-media notices remain visible; no captions, transcripts or descriptions were fabricated. No live playback is claimed.
- Backend authorization remains the record-scope authority. Fixture refusal and injected revocation tests do not prove live Strapi admission or a cross-request backend revocation race; the current request's access projection is request-memoized.

## Host pending — not attempted

Run collection and execution separately for each theme, retaining both configured desktop/mobile projects:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/tutor-tests.spec.ts --grep preview --list
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/tutor-tests.spec.ts --grep preview
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/tutor-tests.spec.ts --grep preview --list
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/tutor-tests.spec.ts --grep preview
```

The browser harness owns its isolated runtime; do not start manual servers alongside it. Independent host build/development/Strapi checks were also not attempted:

```sh
pnpm --dir apps/lms build
pnpm --dir apps/lms dev
pnpm --dir apps/backend develop
```

Real-Strapi Tutor journeys, required-media alternatives and visual/accessibility UAT remain pending under their existing ownership. Pending checks do not satisfy runtime acceptance.

## Host verification and review (2026-11-13)

Run on the macOS host after review of the whole diff.

- Review changes: the media note told the Tutor a question's content was unavailable whenever it had an image; it now says the images have no text description yet and that an accessible alternative is required. The correct-answer label is its own element so it can be addressed exactly.
- Spec faults fixed: an alert locator also matched the framework route announcer; the session-change signal was sent before the streamed section hydrated (now repeated until observed); the accessibility scan ran under forced colours, which gives false contrast results on the BProton sidebar (now scanned in normal colours, as the player spec does).
- The existing 25 MiB byte-preservation unit test timed out at the default 5 seconds when the whole suite ran in parallel; it now has a 30-second limit. It passes alone in either case.
- LMS unit suite: 1103 passed, 0 failed, 0 skipped (60 files). LMS typecheck and lint (0 violations) pass. CSRM typecheck passes; CSRM transport tests 98 passed.
- Browser, `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`, both projects (1440 and 375), run together with 07-02: `tutor-marking.spec.ts`, `tutor-tests.spec.ts`, `shell-journey.spec.ts`, `scope-isolation.spec.ts` 84 passed, 0 failed, 0 skipped in EdBright and in BProton. `shell.spec.ts` (development fixture): 67 passed, 1 skipped (baseline).
- Known limit: on the 375 project the preview accessibility scan runs with the navigation menu still open, so it covers less of the page there; the 1440 project scans the whole page.
- Not run: backend suites (no backend path changed), CSRM E2E, performance spec, real-Strapi browser proof (owned by 07-17). Fixture evidence only; TUT-05 stays Pending until 07-17.
