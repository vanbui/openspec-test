---
phase: 01-codebase-cleanup
plan: 08
subsystem: schema
requirements-completed: [CLEAN-01, CLEAN-02, CLEAN-03, CLEAN-04, CLEAN-06, CLEAN-07, CLEAN-09]
completed: 2026-12-16
---

# Plan 01-08 summary: schema elements and phase close

vanbui approved Part A of `docs/contract-gaps/platform-phase-01-unused-schema-elements.md` on 2026-12-16 and rejected Part B for now.

**Removed (Part A):** `reviewComment` from CSRM questions, and `videoEmbedUrl` from LMS homework videos and class recordings. The schemas, JDL, specification, seeds and generated types agree.

**Kept:** the two LMS reads of Part B (R-2, R-3), and R-1 and R-4 to R-7 as recommended. `01-CANDIDATES.md`, "Handed on", says who takes each one and when.

## Contract guards

Two guards compare the contract with its original. Each now accounts for this approved change, and neither baseline was re-pinned:

- `contract-catalogue.integration.test.ts` puts `reviewComment` back in its 24 places before it checks the digest.
- `lms-domain-model.unit.test.ts` takes `videoEmbedUrl` out of the two video entities of the approved model.

## Validation

| Check | Result |
|---|---|
| Lint, typecheck and `api:check` of every app and package | Pass |
| `pnpm unused` | Exit 0 |
| CSRM and LMS Vitest | 11,144 and 2,434 pass |
| `scripts/lms` tests | 646 pass, 2 fail. Both failed before the phase: the frozen visual-evidence manifest and an old workspace expectation |
| Full backend suite | 9,645 pass, 0 fail, 107 skipped |
| Full CSRM E2E | 410 pass, 1 fail, 40 skipped |
| Full LMS E2E, all five parts and the theme builds | 2,234 pass, 1 fail, 493 skipped |
| Column drop on PostgreSQL 16 | The three columns go. 5,876 rows before and after, 299 tables before and after |
| Local stack `bootstrap` and `reset` | Pass, all services healthy |
| Local stack `verify` | **Fails** on an out-of-date label; see below |

`01-METRICS.md` has the totals and times of each suite.

The suites ran on `d8222e742`, the last code commit. Only planning files changed after it. The PostgreSQL result adds to the contract-gap record, which tested the drop on SQLite only.

**Not run:** the PostgreSQL-only backend tests (almost all of the 107 skips), and the CI step, because GitHub starts no jobs (D-16).

## Found while closing, not caused by the phase

- **Two intermittent browser tests.** Each fails at the same line on the commit before the cleanup (`01-METRICS.md`).
- **`showcase.mjs verify` fails for everyone.** `docker/showcase/verify.mjs` looks for "My Classes", and the LMS menu has said "My classes" since LMS Phase 18. With that one label corrected in a copy outside the repo, all four personas pass on CSRM and LMS.
- **The stack doesn't bootstrap on an ARM Mac as it is.** `clamav/clamav:stable` has no ARM build. `docker pull --platform linux/amd64 clamav/clamav:stable` first, and it works.

## Before deploying

The next start of the backend drops the three columns and their values. Run the three counts in the contract-gap record on any database that must be kept, the Demo included.
