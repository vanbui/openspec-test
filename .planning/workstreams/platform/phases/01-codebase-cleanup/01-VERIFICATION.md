---
phase: 01-codebase-cleanup
workstream: platform
status: passed
verified: 2026-12-16
commit: d8222e742
open_items:
  - "CLEAN-08: the CI step is unproven until GitHub runs jobs again (D-16)"
---

# Phase 1 verification

**The goal is met: less code, and no change in behaviour found. One item stays open, the CI half of CLEAN-08, which D-16 allows.**

## Success criteria

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Builds, checks, guards, local stack and full suites | Met, with two intermittent failures older than the phase | `01-08-SUMMARY.md`, `01-METRICS.md` |
| 2 | Every deletion has two signals and a check; removed screens have a decision | Met. No screen was removed | `01-CANDIDATES.md` |
| 3 | No schema, grant or specification change without an approved record | Met. Part A approved. No endpoint was removed | `docs/contract-gaps/platform-phase-01-unused-schema-elements.md` |
| 4 | Every pruned test names its replacement | Met | `01-CANDIDATES.md`, "Tests" |
| 5 | A root command and a CI step catch new unused code; metrics before and after | Command and metrics met. **CI step not proven** | `01-07-SUMMARY.md`, `01-METRICS.md` |

## Requirements

| Requirement | Result |
|---|---|
| CLEAN-01 to CLEAN-04, CLEAN-06, CLEAN-07, CLEAN-09 | Complete |
| CLEAN-05 | Phase 4. The duplicates are reported in `01-METRICS.md` |
| CLEAN-08 | Partial. `pnpm unused` fails on a planted unused export, and `AGENTS.md` has the rule. The CI step has not run |

## To close the open item

When GitHub runs jobs again, check that the `sanity` job runs `pnpm unused` and passes, then mark CLEAN-08 complete.
