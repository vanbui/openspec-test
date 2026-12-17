# Project Retrospective (platform workstream)

*A living document, updated after each milestone.*

## Milestone: v1.0 — Codebase health

**Shipped:** 2026-12-17
**Phases:** 4 | **Plans:** 35 | **Started:** 2026-12-16

### What Was Built

- Phase 1: unused files, exports, types, dependencies and schema columns removed from the backend, both web apps and the packages, and `pnpm unused` now fails on new ones.
- Phase 2: one list of code weaknesses and one of dependency weaknesses, with what was not reviewed.
- Phase 3: all seven findings fixed. The Demo edge refuses registration and SCIM, uploads are refused before a parser reads them, Keycloak is 26.8.3 with lockout and a password policy, Strapi is 5.66.0, and CI fails on a new high or critical advisory.
- Phase 4: the backend imports in one direction (`utils/`, platform, identity, products), and `pnpm boundaries` keeps it so. CSRM's AI jobs run on the platform job runner, request bodies are read by one module, the LMS schemas are generated, and the duplicated web logic lives in packages. Duplicated source lines fell from 11,356 to 3,539.

### What Worked

- Pinning a full backend baseline before the first change, so every later run could be compared title by title.
- Running every full suite once, on the final code commit, and targeted tests in between.
- Asking the owner before any move that touched their code (A6, E4, E5), with a dated record of each answer.
- A violation list that may only shrink: the import rules could go on at once without fixing all 282 old violations first.
- Running PostgreSQL-only tests against a disposable container, so a skipped test was never counted as a pass.

### What Was Inefficient

- E2E runs start their own `strapi develop`, which watches the backend source, so no backend edit could happen for the hours they ran.
- A path-rewriting script matched a longer file name by substring, and needed a fix-forward commit.
- Work stored on a side ref during a pause had to be re-applied and re-checked in one go.
- Timings were taken beside other work, so the harness speed-up (1 h 58 min to 49 min) still needs a quiet rerun.
- CI ran no job during the milestone, so three requirements stay partial.

### Patterns Established

- A shared platform notice in each affected workstream's `STATE.md`, first when the work starts, then rewritten to say what moved.
- `pnpm boundaries` and `known-violations.json`: entries for moved files are edited by hand, and `--prune` removes stale ones.
- Contract-gap records in `docs/contract-gaps/` for any question about the shared contract, even one that changes nothing.
- Phase directories stay in place after a milestone closes, because ADRs link to them.

### Key Lessons

- A test command that rebuilds a package the backend loads must not run beside a backend run.
- Fake objects in unit tests break when code starts using a new collaborator; give fakes the full surface they stand in for.
- Match file names with word boundaries in any move script.
- A type-only move can be proven safe by comparing the compiled output file by file.

---

## Cross-Milestone Trends

| Milestone | Phases | Plans | Closeout | Requirements |
|---|---|---|---|---|
| v1.0 Codebase health | 4 | 35 | override (CI unproven) | 27 of 30 satisfied, 3 partial |
