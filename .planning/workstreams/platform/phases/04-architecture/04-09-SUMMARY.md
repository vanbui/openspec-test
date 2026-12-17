---
phase: 04-architecture
plan: 09
status: complete
completed: 2026-12-17
requirements: [ARCH-02]
---

# Plan 04-09 summary: Six CSRM modules leave api/

**The six modules of the A6 list moved from `api/csrm-*/services/` into `csrm/`, one commit each, with only their import paths changed.**

The list was approved on 2026-12-17; Van gave the approval on Dylan's behalf.

| Module | Now |
|---|---|
| `request-people` | `csrm/people/request-people.ts` |
| `risk-history` | `csrm/risk-history.ts` |
| `questionnaire-proposal-envelope` | `csrm/ai/questionnaire-proposal-envelope.ts` |
| `ai-run-record` | `csrm/ai/ai-run-record.ts` |
| `ai-provenance` | `csrm/ai/ai-provenance.ts` |
| `assessment-participation` | `csrm/assessment-participation.ts` |

No caller loads them through Strapi by name, so none needed a file left in `api/`.

## Deviations

- The move script also rewrote the path of `assessment-participation-repository`, which stays in `api/`. A follow-up commit put it back (`8e2faa23b`).
- The violation list gained two entries by hand, as A6 expected: the moved envelope still imports `questionnaire-definition` from `api/`, and an existing cycle through the AI run record is now reported from the risk proposal envelope. The list went from 259 to 236.
- Outside `api/`, two old names of the risk proposal decision log had no caller. They were removed (`753ecf384`).

## Checks

- Typecheck of the backend and its tests, `pnpm boundaries` and `pnpm unused`.
- The 98 test files that import a moved module or a file whose imports changed, with both authorization matrices and served operations: 3,690 pass, 2 skipped (PostgreSQL variants of the job runner's startup).
- The full backend suite after the last backend plan (Task 3) is in `04-VALIDATION.md`.
