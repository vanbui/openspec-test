---
phase: 01-codebase-cleanup
plan: 01
subsystem: harness
requirements-completed: []
completed: 2026-12-16
---

# Plan 01-01 summary: baseline, harness and candidates

- knip 6.56.0 is a root devDependency with `knip.jsonc`. jscpd ran once through `pnpm dlx` for the Phase 4 report.
- `01-CANDIDATES.md` holds every candidate with its evidence, label and decision. `01-METRICS.md` holds the starting numbers.
- The local tag `pre-platform-cleanup` marks the commit before the cleanup.

## Deviation

D-12 asks for the full backend baseline before the first deletion. It ran in a clone pinned to `79e94ee4b`, and deletions in the working checkout started before it finished. They could not affect the clone.

## Validation

- LMS Vitest: 153 files, 2,564 tests pass. CSRM Vitest: 380 files, 11,144 tests pass.
- Full backend suite: 9,647 pass, 0 fail, 107 skipped, mostly for want of the PostgreSQL gate.
