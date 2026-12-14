---
phase: 16-student-clarity
plan: "01"
requirements: [STU-18, STU-19]
status: complete
---

# 16-01 summary: own test state on the test list, and the Phase 16 contract checker

Start revision `3e5cb5b7`. B0: `refs/remotes/origin/HEAD` → `origin/main`; `git log HEAD..origin/main -- apps/backend` empty after `git fetch` on 2026-11-27 (the branch was already up to date with `origin/lms`).

## What changed

- **Checker (`scripts/lms/phase16-contract.mjs`, wired into `check-phase4-contract.mjs`).** The six-item record activates only through its single `Operator approval: approved — <name> — <date> — as written` line; a Proposed or Approved heading alone, a missing, duplicate, rejected, amended or malformed line, and record drift all fail. Each item composes its own deltas onto the frozen ledgers (schemas, inputs, the one spec path it changes, and item 2's new operation). Each item activates on its own and refuses partial activation. Nothing outside the deltas may change; a seventh schema, filter, field or widened enum fails. `withoutPhase16()` is the exact inverse, for fixtures that need the pre-Phase-16 state.
- **Item 1 (`start-save.ts`).** The admitted list joins only that page's test IDs to the caller's own attempts, after the existing class/entrance scope. One server cutoff decides scope and the MISSED boundary. `ownTestState()`: SUBMITTED (stored percentage or null, submittedAt or null), then IN_PROGRESS (an expired attempt stays in progress), then MISSED only for a valid endDate strictly before the cutoff (never dueDate, never an unknown end), otherwise NOT_STARTED. Duplicate own attempts or an unknown status fail closed with 503. No GET writes; order and pagination unchanged.
- **Contract.** `LmsOwnTestState` (oneOf, as approved) and a required `ownAttempt` on `LmsListOnlineTestsResponse` items only; the shared player schema is unchanged.
- **Clients.** LMS and CSRM declarations regenerated together (B2). The CSRM diff touches only LMS paths, schemas and operations; `pnpm --dir apps/csrm typecheck` clean; committed with the contract change (Phase 15 precedent `16a50775`).

## Tests

- `lms-endpoints-attempt-start.integration.test.ts`: a pure `ownTestState` test (all states, equality cutoff, unknown end, due date, missing score, corrupt duplicates, schema refusal of malformed states) and an HTTP subtest (another Student's attempt, overdue-but-open, closed offline, submitted with score, no writes). In-progress and submitted states are also asserted in the existing start/resume flow.
- `check-phase4-contract.test.mjs`: Phase 16 approval, partial-activation and drift cases.

Results are in `16-BACKEND-EVIDENCE.md`.
