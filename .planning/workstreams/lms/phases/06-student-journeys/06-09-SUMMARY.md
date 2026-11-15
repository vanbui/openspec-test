---
phase: 06-student-journeys
plan: "09"
workstream: lms
status: verified
requirements: [STU-08]
---

# 06-09 — Class recordings, homework videos and media returns

Only 06-09 was executed. Changes are uncommitted. ROADMAP.md, STATE.md and REQUIREMENTS.md were not changed. STU-08 acceptance awaits the host checks below and the asset accessibility prerequisites; this summary does not mark it complete. No later plan was started.

## Behaviour

- Separate recording and homework-video routes call their corresponding typed Strapi operations. Every initial read and refresh checks current Student membership and the exact operation grant; Strapi remains authoritative for record scope. Input ids, response ids, state, metadata and playback URLs are validated. No playback result is cached across calls.
- Native video controls have no autoplay or loop. Controls and source activation wait for interactivity. Refresh pauses playback and removes its source before renewed admission, retaining position only in component memory and restoring it only within a known duration. Refresh never resumes playing automatically. Native failures offer expiry recovery; service failures offer retry, including Retry-After handling. Refusal, session expiry, malformed data, changed scope and session-change signals remove the player and private title/description. Late refresh results cannot restore refused content. Unmount clears the native media source. Visibility changes do not blank the page. These controls own no Student draft inputs and do not clear other feature state.
- Playback uses an explicit subset of the backend's approved sources: `https://vimeocdn.com`, `https://vod.vimeocdn.com`, and `https://player.vimeo.com/progressive_redirect/playback/`. CSP adds only those media sources, with no wildcard. `object-src 'none'`, `connect-src 'self'` and `worker-src 'self'` remain enforced. Validated thumbnails are discarded; neither private file bytes nor provider embeds are used for playback.
- Module discovery retains bounded safe resource summaries and creates separate material, recording, homework-video and writing links. Media links retain class/module identifiers. No online-test links are published. Modules without parent identifiers cannot publish contextual media links. The existing separately paginated class-material service remains in use; no fetch-all join was added. Tutor class-union reads remain unchanged, while the media routes require Student membership.
- Safe authentication returns now accept materials, recordings and homework videos with opaque ids and bounded class/module context. Unknown query keys, duplicate ids, fragments, malformed identifiers and hostile paths are refused. Materials accept module context from the new launch links. Media routes remain in the Classes navigation context.
- The current approved playback contract supplies no captions, transcript, audio description or equivalent evidence. Each ready asset shows C32 exactly: “An accessible version is not available for this video yet. Ask your tutor for an accessible version.” Return to class remains available. No alternative is invented, and native playback is not counted as an accessible asset release. Existing PDF scan blocking and private-image/PDF handling remain unchanged.

## Changed files

Paths below are relative to the repository root.

- `apps/lms/src/features/media/playback-schema.ts`: bounded playback/input/context schemas and precise source policy.
- `apps/lms/src/features/media/playback-service.ts`: distinct typed, currently scoped reads.
- `apps/lms/src/features/media/playback-actions.ts`: validated scoped refresh action.
- `apps/lms/src/features/media/playback-service.test.ts`: typed operation, credentials, no-cache, malformed response, grant/scope and source-policy tests.
- `apps/lms/src/features/media/video-viewer.tsx`: native player lifetime, refresh/retry, session disposal and accessibility guidance.
- `apps/lms/src/features/media/video-viewer.test.tsx`: native controls, scope failures, position retention, late refresh and visibility behaviour.
- `apps/lms/src/app/(protected)/recordings/[recordingId]/page.tsx`: recording server route, loading/retry/unavailable states.
- `apps/lms/src/app/(protected)/homework-videos/[videoId]/page.tsx`: separate homework-video server route.
- `apps/lms/src/features/media/material-service.ts`: optional validated module context.
- `apps/lms/src/app/(protected)/materials/[materialId]/page.tsx`: expired-session sign-in retains validated class/module context; both new media routes do the same.
- `apps/lms/src/features/classes/classes-schema.ts`: bounded safe nested resource summaries.
- `apps/lms/src/features/classes/classes-service.ts`: contextual link models, preserving parent/module ids.
- `apps/lms/src/features/classes/class-detail-view.tsx`: resource links with semantic styles.
- `apps/lms/src/features/classes/classes-service.test.ts`: separate scoped launch links and suppression of future/unscoped links.
- `apps/lms/src/features/access/route-registry.ts` and `navigation.test.ts`: Classes context for media destinations.
- `apps/lms/src/lib/auth/return-to.ts` and `auth.test.ts`: bounded media returns and hostile-query rejection.
- `apps/lms/src/lib/auth/proxy-refresh.ts` and `proxy-refresh.test.ts`: missing-session media links redirect with their validated return before rendering; shared refresh/action handling is unchanged.
- `apps/lms/src/lib/security/csp.ts` and `csp.test.ts`: exact media-source allowances and retained restrictive directives.
- `apps/lms/e2e/student-fixtures.ts`: distinct resource/membership/failure scenarios and authenticated local media bytes through the existing fixture server.
- `apps/lms/e2e/local-playback-fixture.ts`: small deterministic PCM bytes generated at runtime.
- `apps/lms/e2e/video-playback.spec.ts`: native controls, isolation, expiry/refusal, retry, safe sign-in returns, discovery, missing alternatives, CSP-event checks, reflow and zoom assertions. Media interception fulfills only from the local fixture server and never forwards a provider request.
- `apps/lms/e2e/real-backend.ts`: typed identifiers for actual Strapi media preparation.
- `apps/backend/tests/helpers/lms-journey-runtime.ts`: seed separate recording/video records in the existing disposable runtime; replace the process-local provider factory with deterministic metadata before browser reads. No production backend code changed.
- `apps/lms/e2e/student-real-backend.spec.ts`: actual Strapi playback admission, foreign/wrong-application refusal and revocation. Each selected test gets a fresh runtime so membership revocation cannot contaminate another test. Browser media requests are aborted in this metadata/admission proof.
- `.planning/workstreams/lms/phases/06-student-journeys/06-09-SUMMARY.md`: this record.

## Verification

Final targeted unit selection: **224 passed, 0 failed, 0 skipped, 10 files**.

```sh
pnpm --dir apps/lms exec vitest run src/features/media/playback-service.test.ts src/features/media/video-viewer.test.tsx src/features/media/private-file-service.test.ts src/features/media/pdf-viewer.test.tsx src/features/media/private-image.test.tsx src/features/classes/classes-service.test.ts src/lib/auth/auth.test.ts src/lib/security/csp.test.ts src/features/access/navigation.test.ts src/lib/auth/proxy-refresh.test.ts
```

Passed:

- `pnpm --dir apps/lms typecheck`
- `pnpm --dir apps/lms lint` — TypeScript and semantic-style scan, zero violations.
- `pnpm --dir apps/lms exec tsc --noEmit -p tsconfig.e2e.json`
- `pnpm --dir apps/csrm typecheck`
- `pnpm --dir apps/backend exec tsc --noEmit -p tests/tsconfig.json --pretty false`
- Read-only diff whitespace check.

An early test exposed the former nested-material discard expectation; resource summaries now explicitly strip non-summary fields. Intermediate TypeScript errors in test transport typing and thumbnail projection were corrected before the final checks. No package installation, dependency change, lockfile/workspace edit, production API change, real provider call, dev server, Strapi boot or browser run occurred here.

## Limitations and release prerequisites

- Browser execution count here is **0**. The specs were typechecked, not collected or executed. Keyboard/native playback, both themes, visual layout, actual CSP events and real Strapi admission/revocation remain unverified at runtime.
- The local PCM fixture proves transport and native control mechanics when run; it does not prove a visual video track, caption synchronization, transcript equivalence, audio-description equivalence or accessible content. Structural accessibility checks keep missing captions separate from the zero-other-violations assertion. Missing alternatives are an expected blocked accessibility outcome, not an accessible-media pass.
- The backend permits additional `*.vimeocdn.com` subdomains. This implementation deliberately refuses sources outside the exact browser policy above. Redirect destinations outside that policy cannot play. Supporting another actual approved CDN origin requires an exact policy/source addition and its test; there is no wildcard fallback. Actual provider availability and expiry timing are not exercised through live provider calls.
- The approved schema has no expiry timestamp or alternative-media fields. Recovery therefore follows native playback errors and explicit scoped refresh; no guessed expiry timer or unsupported caption/transcript fields were added. The actual Strapi proof uses deterministic provider resolution and proves admission, not live provider transport.
- Production backend authorization and the private-file MIME allow-list, byte cap and non-awaited cancellation were not changed. PDF/image regression units passed, including scan accessibility handling. Full backend, CSRM, LMS and package suites were not selected or run. The targeted selection covers the reached media, class, authentication, navigation and policy surfaces.

## Not run here

This environment cannot bind sockets or reach the network. Run these commands on the host from the repository root. Run theme commands serially; the existing harness uses isolated theme build directories. Preserve and restore `apps/lms/next-env.d.ts` around browser builds as in earlier plans.

```sh
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/video-playback.spec.ts
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/private-media.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/video-playback.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/private-media.spec.ts
IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/announcements.spec.ts e2e/shell-journey.spec.ts
IDAMBOX_LMS_THEME=bproton LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/writing.spec.ts e2e/announcements.spec.ts e2e/shell-journey.spec.ts
```

Refresh the compiled backend/runtime helpers before actual Strapi checks; these build/preflight commands were also not run here:

```sh
pnpm --dir apps/backend run grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

Actual Strapi playback admission and private-file ownership/byte proof:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep media
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/private-media.spec.ts --grep 'real media'
```

Reached real-media integration and shared disposable-runtime writing regression, after the same build prerequisites:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-media.integration.test.js .tmp/tests-dist/tests/lms-endpoints-writing-student.integration.test.js
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep writing
```

Record host counts, skipped cases and missing-alternative outcomes separately before the reviewer changes STU-08 or plan/phase progress.

## Orchestrator verification (2026-11-13, macOS host)

The commands under "Not run here" were run serially on the host, with `apps/lms/next-env.d.ts` saved and restored. No provider was contacted: browser specs intercept the video host and fulfil from the local fixture, and the real-Strapi runtime replaces provider resolution with a process-local deterministic result.

| Check | First run | Final code |
| --- | --- | --- |
| All LMS unit tests (37 files) | 532 passed | 534 passed after the host-rule change (security and media tests re-run: 94 passed) |
| Browser-test typecheck, LMS lint, CSRM typecheck | clean | LMS lint clean |
| `video-playback`, `private-media`, `announcements`, `practice`, `progress`, the three writing specs, `auth`, `shell-journey`, `scope-isolation`; edbright; OIDC journey fixture | **296 passed, 0 failed, 2 skipped** | `video-playback.spec.ts` re-run after the host-rule change: 42 passed |
| Same selection, bproton | **296 passed, 0 failed, 2 skipped** | `video-playback.spec.ts` re-run: 42 passed |
| `shell.spec.ts`, development shell fixture | 67 passed, 1 skipped | not re-run |
| Backend integration (compiled): `lms-endpoints-media` and `lms-endpoints-writing-student` | 18 passed, 0 failed, 0 skipped | not re-run; no backend change after it |
| Real Strapi (`LMS_E2E_REAL_BACKEND=1`): `private-media.spec.ts` and `student-real-backend.spec.ts` (writing, media) | **6 passed** (three cases, desktop and mobile) | not re-run; the later change does not alter admission |

The two skips per theme are the development-chooser test, not applicable in OIDC mode. Nothing failed on the first run.

Change made in review: the application accepted only `vimeocdn.com` and `vod.vimeocdn.com` as playback hosts, while the backend admits `vimeocdn.com` and any of its subdomains. The stricter rule would refuse legitimate playback addresses the backend had already resolved, and the browser policy would block the CDN subdomain a progressive redirect lands on. The application now uses the backend's rule (`vimeocdn.com`, `*.vimeocdn.com`, and the `player.vimeo.com/progressive_redirect/playback/` path); the policy test asserts that this is the only wildcard and that no bare or scheme-wide wildcard exists.

Screenshots of the class page and a recording at 375 and 1440 in edbright were reviewed (git-ignored, `apps/lms/.tmp/06-09/`).

Remaining limits:

- No caption, transcript or audio-description data exists in the approved contract, so no video here is an accessible release. `docs/contract-gaps/lms-media-accessible-alternatives.md` records the gap and three options; it is open and needs an operator decision before UAT. STU-08 is marked Complete for viewing; the accessibility gap is tracked by that record.
- Playback from the real provider has not been exercised (no provider calls are permitted in this work). The host rule and content policy are verified only against intercepted local media; confirm with a real recording during UAT.
- The proxy's protected-path list covers dashboard, profile, classes and the three media routes; homework, submissions, practice, progress and announcements rely on the protected layout for sign-in. Behaviour is covered by their specs, but the list should be made uniform in the phase hardening plan.
- The backend change is confined to the test helper; backend product code is unchanged. CSRM tests, performance specs and full suites were not run.

Delegated token use for this plan: 4.14M input (4.02M cached), 32K output.
