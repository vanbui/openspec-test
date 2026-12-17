---
phase: 04-architecture
plan: 04
status: complete
completed: 2026-12-17
requirements: [CLEAN-05, ARCH-02]
---

# Plan 04-04 summary: Backend shared modules

**Code that more than one layer uses now lives in `platform`, and LMS imports nothing from CSRM.**

- The spreadsheet writers and the formula neutraliser moved to `platform/spreadsheets`.
- The OpenAI-compatible client moved to `platform/ai` with a neutral error name. Failure codes, messages, log names and the configuration key are the same.
- The storage wrappers and the boot mode moved to `platform`.

## Deviations

- The spreadsheet readers stay in CSRM. Only CSRM imports them, and their rules are those of its risk import. The plan said to move them.

## Checks

- Backend unit tests for the moved modules and their callers, with 04-05: 2,235 pass.
- Typecheck of the backend and its tests. `pnpm boundaries`: no new violation, and the LMS imports of CSRM's spreadsheet and AI client code are gone from the list.
- The full backend run after 04-01 (`04-HARNESS.md`) covered every moved module.

The full backend, CSRM E2E and LMS E2E suites on the final commit are in `04-VALIDATION.md`.
