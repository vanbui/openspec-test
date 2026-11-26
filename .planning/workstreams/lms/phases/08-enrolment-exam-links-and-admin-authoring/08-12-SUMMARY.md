---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "12"
gap_closure: true
status: complete
completed: 2026-11-18
requirements: ["ENR-01", "ENR-03"]
---

# 08-12 Summary: one client address on public and exam traffic

Closes review A-CR-02 = C-CR-01, C-WR-02 and the calm-429 half of C-IN-02.

## What changed

- `apps/lms/src/lib/api/client-address.ts`: `clientAddressFrom` accepts one X-Forwarded-For hop that `node:net` `isIP` recognises (no chain, zone id, hostname or port); `requestClientAddress` reads it from `next/headers`; `forwardClientAddress` deletes `x-forwarded-for`, `forwarded` and `x-real-ip` from the outgoing request and sets one re-validated value. The address is never logged.
- Exam transport (`exam-service.ts`) and public client (`public-client.ts`) call `forwardClientAddress` in their `onRequest` hooks; path, query, credential and redirect restrictions unchanged. The exam service now passes only `baseUrl` and `fetch` to the Strapi client.
- Exam actions and `/exam/[token]` pass `requestClientAddress()`; `/enrol` page and action likewise.
- `startExam` returns `available`, `not-found` (not-found, expired, refused) or `retry` (rate-limited, unavailable), with no detail. `ExamIntro` shows the retry message and keeps Start / Resume enabled on `retry` or a thrown action; `ExamRetry` (new) is a neutral status panel whose Retry calls `router.refresh()`. The page renders `ExamRetry` for 429/503/malformed/network session reads; the invalid heading stays for not-found, expired, refused and the query-string case.
- `/enrol`: the submit 429/503 notices and the read-failure notice are `lms-state-panel` with `role="status"`; the invalid notice stays an `Alert`. Texts unchanged.
- Config documentation only: commented `LMS_PUBLIC_TRUSTED_PEERS` blocks in `apps/backend/.env.example` and `docker/.env.example`; `LMS_PUBLIC_TRUSTED_PEERS: ${LMS_PUBLIC_TRUSTED_PEERS:-}` pass-through in `docker/docker-compose.yaml`. No committed value.
- `apps/backend/src/lms/public/limiter.ts` and `pnpm-lock.yaml` unchanged.

## Decisions

- The backend `.env.example` had no other LMS public settings, so the block sits after `IDAMBOX_APP_LMS_ENABLED`.
- E2E "no alert" checks are narrowed to the notice text: Next's route announcer is always present with `role="alert"`.
- Plan gate substitution: the compose gate `grep -c 'LMS_PUBLIC_TRUSTED_PEERS: ${LMS_PUBLIC_TRUSTED_PEERS:-}'` inside `"$(...)"` lets the shell expand `${...:-}` to empty, so it reported 0. Run instead with `grep -cF` and the pattern single-quoted: 1.

## Validation (targeted)

Change set: `apps/lms` transports, exam page, enrolment notices and their tests; one backend test file; two example files and the compose file.

| Check | Result |
|---|---|
| backend build steps + `lms-endpoints-public.integration` | 24 passed, 0 failed, 2 skipped (the PostgreSQL limiter cases); both then passed on the disposable PostgreSQL gate during 08-17 (see 08-17-SUMMARY) |
| new case "exam-address budgets are per client address through a trusted peer and per peer otherwise" | pass |
| `apps/lms` typecheck, lint (semantic-style guard 0 violations) | pass |
| `vitest run src/lib/api src/features/exam src/features/enrolment` | 6 files, 40 tests passed |
| `e2e/enrol.spec.ts` edbright / bproton (desktop 1440 + mobile 375) | 12/12, 12/12 |
| `e2e/exam-link.spec.ts` + `e2e/online-test-player.spec.ts` edbright / bproton | 96/96, 96/96 |
| config gates (placeholder x2, pass-through, no uncommented value) | 1, 1, 1, 0 |

Not run: CSRM (no CSRM, shared package or contract change), authorization matrices (no route, policy or grant change), CSRM performance spec (no shared request path change), the full backend and E2E suites.
