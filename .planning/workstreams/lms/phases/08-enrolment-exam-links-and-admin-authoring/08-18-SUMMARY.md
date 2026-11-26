---
phase: 08-enrolment-exam-links-and-admin-authoring
plan: "18"
gap_closure: true
status: complete
completed: 2026-11-18
requirements: ["ENR-03"]
---

# 08-18 Summary: the exam page knows its link ends; exam wording; honest confirmation

Closes review C-WR-03, C-WR-04 and C-WR-05 (P8-08, P8-12).

## What changed

- `timer.ts`: `LINK_SUBMIT_MARGIN_SECONDS = 60`, `linkRemainingSeconds` (on the server clock: server now at receipt is `startedAt + elapsedSeconds`, plus device-measured passage; never below 0; 0 for unparsable input) and `effectiveRemainingSeconds` (no `linkExpiresAt`: exactly `remainingSeconds`; untimed: link remaining less the margin; timed: the smaller of the two). `remainingSeconds` is unchanged.
- `PlayerAdmission.linkExpiresAt?` is set only by the exam transport. The shared player treats a link admission as timed for countdown, warnings, edit freeze and the existing expiry submit, using `effectiveRemainingSeconds`. An untimed link shows "Complete this test by {local time}" (the effective end, rendered after hydration so server and browser time zones cannot mismatch) plus the remaining time.
- `exam-service.ts`: the admission carries the session's `expiresAt`; `start()` reads the session again after the start POST, checks that it shows the started attempt, and builds the admission from it (the shortened redeemed window). A failed second read returns its failure, which 08-12 shows as the retry state.
- Exam intro: `examIntroMetadata(test, expiresAt)` in the exam feature. For an untimed test the Duration row reads "No fixed duration. Finish by the time shown once you start.", a "Link valid until" row is added, and the lead sentence is "Once you start, finish before the time shown on the test page. Your answers save as you go." Timed tests and the Student `introMetadata` are unchanged.
- `PlayerTransport.messages?` replaces the failure and conflict wording when present. `exam-messages.ts` gives the exam texts. `ExamConfirmation({ unsaved })` adds "Some of your last selections were not saved before time ended; only saved answers were submitted." Students get exactly today's texts.

## Validation (targeted)

| Check | Result |
|---|---|
| `apps/lms` typecheck, lint (guard 0 violations) | pass |
| `vitest run src/features/tests src/features/exam` | 16 files, 138 tests passed (timer skew and margin cases, exam messages, Student wording pin, untimed link countdown, start re-read and its failure cases, resume link end) |
| `e2e/exam-link.spec.ts` + `e2e/online-test-player.spec.ts`, edbright / bproton, 1440 and 375 | 100/100, 100/100 |
| new E2E: untimed link (intro rows; label; no warning until under five minutes; five- and one-minute warnings via `page.clock`; automatic submit while the link is valid with the saved answer only; unsaved sentence); dead link during save (exam wording, no Student or sign-in text, no anchor) | pass |
| `pnpm-lock.yaml`, `packages/` | unchanged |

The real-backend exam-link case runs in 08-20. Not run: backend (no server change), CSRM, matrices, CSRM performance spec.
