---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "06"
status: complete
subsystem: lms-exam-links
tags: [lms, exam-links, player, e2e]
requires: [08-05]
provides: [exam-link-page, player-transport]
affects: [08-11]
key-files:
  created:
    - apps/lms/src/app/exam/[token]/page.tsx
    - apps/lms/src/features/exam/exam-service.ts
    - apps/lms/src/features/exam/actions.ts
    - apps/lms/src/features/exam/exam-player.tsx
    - apps/lms/src/features/exam/exam-intro.tsx
    - apps/lms/src/features/exam/player-content.tsx
    - apps/lms/src/features/exam/exam-schema.ts
    - apps/lms/src/features/exam/exam-service.test.ts
    - apps/lms/src/features/exam/exam-proxy.test.ts
    - apps/lms/e2e/exam-link.spec.ts
  modified:
    - apps/lms/src/features/tests/test-player.tsx
    - apps/lms/src/proxy.ts
    - apps/lms/next.config.ts
    - apps/lms/playwright.config.ts
    - apps/lms/e2e/real-backend.ts
    - apps/backend/tests/helpers/lms-journey-runtime.ts
completed: 2026-11-15
---

# 08-06 Summary: the exam-link page

The delegated executor implemented the page, transport and specs, then stopped at its usage limit (resets 2026-11-16 02:03) before committing or running the browser suites. The orchestrator reviewed, completed the real-backend case and ran every check below.

## What landed

- **`/exam/[token]`** (`apps/lms/src/app/exam/[token]/page.tsx`): reads the exam session through `GET /v1/lms/exam/session`, then renders the introduction (start/resume), the player, or one uniform "This link is not valid or has expired" state. Any query string gives the invalid state.
- **Token-only transport** (`features/exam/exam-service.ts`): a `packages/strapi-client` instance with no header provider; a request hook admits only the four exam paths, strips `authorization`, `cookie` and `x-lms-dev-identity`, and sends `no-store`, `credentials: omit`, `redirect: error`. The token travels only as `x-lms-exam-token`. Responses are validated strictly; submit sends exactly `{ data: {} }` after the shared queue confirms the last save.
- **Proxy and headers:** `/exam/` skips both session-refresh paths (no session read, no cookie), and carries `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and `X-Robots-Tag: noindex` (proxy plus `next.config.ts` headers); `/exam` requests are left out of Next's request logging so the path token is not logged.
- **Shared player transport** (`features/tests/test-player.tsx`): `TestPlayer` keeps its props and builds the Student transport (result navigation, sign-in on expiry, return to assigned tests, private images, announcement boundary) with unchanged text; `SharedTestPlayer` takes a `PlayerTransport`. The exam transport ends in a confirmation only, with no result link, exit or signed-in navigation.
- **Limitation, fail closed:** the approved exam contract has no file operation, so a question or option image on an exam-link test shows "Required question images are unavailable" and blocks answering. Exam-link tests with images need a contract addition before use (recorded for 08-11 / the operator).

## Orchestrator changes

- The draft's real-backend case required a hand-supplied `LMS_E2E_EXAM_TOKEN`. It now calls a new `prepareExamLink` action in the disposable journey runtime (`apps/backend/tests/helpers/lms-journey-runtime.ts`), which creates a MODULE test and a second test in Class A, assigns the first to the journey Student and issues the link through the 08-04 token service with a capturing mailer. The case asserts the session test is the linked one, the second test is unreachable with the token (bearer route 401, no input names it: 400), save is acknowledged, submit shows only the confirmation (no score, correct answer, explanation or result link), the session then answers 404, reload shows the invalid state, and no cookie exists.

## Verification (host)

| Check | Result |
|---|---|
| `pnpm --dir apps/lms typecheck`; `lint` (with the semantic-style guard: 708 files, 0 violations) | pass |
| `vitest related --run src/features/exam src/features/tests src/proxy.ts` | 38/38 |
| `exam-link.spec.ts` + `online-test-player.spec.ts`, `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`, EdBright, 375 and 1440 | 88/88 |
| The same, BProton | 88/88 |
| `exam-link.spec.ts` real backend (`LMS_E2E_REAL_BACKEND=1`), EdBright, 375 and 1440 | 2/2 |
| The same, BProton | 2/2 |
| Backend `tsc` and tests `tsc` (journey runtime helper) | pass |

The fixture cases cover start, serialized autosave, reload resume, the server timer, a failed save blocking submit until acknowledged, server-expired clock, the invalid/unknown/expired/submitted links sharing one state, stale signed-in cookies causing no session read or crossover, the response headers, zero cookies, no links, and axe (WCAG 2.2 AA) at 375 and 1440. A first run without the journey-fixture mode failed for want of the fixture API port; that is the suites' required mode, as in Phases 6 and 7.

**Not run:** full LMS E2E and unit suites, CSRM suites (no CSRM or shared-package change), backend integration suites (only a test helper changed; the 08-05 selection covers the routes).
