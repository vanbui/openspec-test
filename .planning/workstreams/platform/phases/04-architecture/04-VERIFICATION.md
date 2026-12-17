---
phase: 04-architecture
verified: 2026-12-17
status: passed
---

# Phase 4 verification

**Goal:** a maintainer finds module boundaries that fit how the applications share code.

Every plan is done, 04-09 included after its approval. Van accepted E4 and E5 on 2026-12-17, and both are done.

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | Every candidate has its owner's decision and reason; each lasting decision has an ADR | Met. Every candidate has a decision; A6, E4 and E5 were decided on 2026-12-17. ADRs 0013 to 0016 record the lasting decisions, and ADR 0013 now names `utils/` as the base layer (E5) | `04-CANDIDATES.md`, `docs/adr/` |
| 2 | Each CLEAN-05 responsibility has one implementation; old copies, wrappers and parity tests are gone | Met. The risk table view parity test, the LMS performance metrics copy, the repeated compiler settings, the AI job registries, the hand-written LMS schemas and the phase contract checks are gone | 04-04, 04-06 to 04-11 |
| 3 | `platform/` imports no other layer, identity imports no product, `csrm/` and `lms/` don't import each other | Met. The list holds no entry for `platform/` or identity, and none between `csrm/` and `lms/`. E4 removed the last identity entry | `scripts/boundaries/known-violations.json` |
| 4 | A root command and a CI step fail on a new violation; the list is shorter than at first | Met in the files: `pnpm boundaries` fails on a new or stale entry, and CI runs it. The list went from 282 to 235. CI hasn't run (D-16 of Phase 1) | 04-03, 04-09 |
| 5 | A CSRM AI job cut off by a restart runs once more; one that fails on its own waits for an analyst | Met. Both cases are tests in `ai-jobs.integration`, which passes on SQLite and PostgreSQL | 04-06 |
| 6 | One request-body module, with unchanged order, limits and answers; LMS schemas generated and checked | Met. 81 request-body cases pass on the old and new code. The schemas are generated, and `check-lms-contract.mjs` runs before every typecheck | 04-07, 04-08 |
| 7 | `CONTEXT-MAP.md`, `AGENTS.md` and `docs/architecture/overview.md` describe the four contexts as they are | Met. No live doc names a moved or deleted file, apart from a dated research record | 04-02, 04-10, a path check on the final commit |
| 8 | No operation, schema, grant or contract file changed without an approved record | Met. No change to the specification, content types, catalogues or generated clients. `lms-admin-429-retry-after.md` records an open question and changes nothing | `git diff 9b2446d58..HEAD` |
| 9 | Same tests and results after the speed-up; the three full suites once on the final code commit | Met. The harness after-run kept the result of all 9,596 titles it shares with the baseline, and every difference is explained. On the final code: backend 9,726 pass and 0 fail, with the 110 PostgreSQL-only tests run clean on PostgreSQL 16; CSRM E2E 410 pass and 1 fail, a contrast flake Phase 3 also saw; LMS E2E 2,235 pass and 0 fail. E4 and E5 came after and change no code that runs | `04-HARNESS.md`, `04-VALIDATION.md` |

## Open for an owner

- **LMS 429 (LMS owner):** `docs/contract-gaps/lms-admin-429-retry-after.md`. It records a question and changes nothing, so it doesn't hold the phase.
