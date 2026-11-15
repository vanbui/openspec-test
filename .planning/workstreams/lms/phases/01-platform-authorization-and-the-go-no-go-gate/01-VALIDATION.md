---
phase: "01"
slug: "platform-authorization-and-the-go-no-go-gate"
status: draft
nyquist_compliant: true
wave_0_complete: false
created: "2026-10-20"
---

# Phase 1 validation strategy

Planning coverage is complete; execution results and operator approvals remain pending.
No application tests or benchmarks were executed during planning.

## Infrastructure and feedback

Backend: existing node:test and `apps/backend/tests/tsconfig.json`. CSRM: existing
Vitest, strict typecheck and Playwright production runtime. No installation task.
After each material task run the named targeted test after strict test compilation;
after each wave run `pnpm --dir apps/backend test` and the standing commands in
01-RUNBOOK.md. Targeted feedback aim: under 60 seconds excluding disposable runtime
startup. Existing full suites may take minutes; measure rather than claim a duration.
No three successive implementation tasks omit executable verification.

Compile targeted tests with:

```text
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

Run each emitted test with `node --test apps/backend/.tmp/tests-dist/tests/NAME.js`.
Files below are planned additions, not existing evidence. The full backend suite
also compiles main source and runs the unchanged authorization matrix.

## Per-task verification map

| Plan/tasks | Requirement | Targeted test/evidence | Existing? | Status |
|---|---|---|---|---|
| 01-01 / harness and report | PLAT-01 | `lms-benchmark.unit.test.js`; exact smoke pair and PENDING report commands in runbook | Create in 01-01 | Pending |
| 01-01 / measured baseline and GO | PLAT-01 | Orchestrator full before pair, unchanged web spec and attributable GO | Manual orchestration | Pending |
| 01-02 / proposals and approval | PLAT-04,06,08,09 | All eight proposals plus manifest digest; unchanged production schema/spec diff | Create in 01-02 | Pending |
| 01-03 / disposable probe | PLAT-02 | `lms-schema-sync-probe.unit.test.js`; actual disposable table/data observation | Create in 01-03 | Pending |
| 01-04 / flags | PLAT-03 | `lms-application-flags.unit.test.js`, disabled test route, registration invariant | Create in 01-04 | Pending |
| 01-05 / migration and live invariant | PLAT-04,06 | `lms-role-migration.integration.test.js`; SQLite/PostgreSQL concurrency, rerun and rollback | Create in 01-05 | Pending |
| 01-06 / population isolation | PLAT-05 | `lms-effective-grants.integration.test.js`; actual populated rows | Create in 01-06 | Pending |
| 01-07 / cache and revoke | PLAT-06 | `lms-grant-cache.unit.test.js`, `lms-grant-revocation.integration.test.js`; two caches, one DB | Create in 01-07 | Pending |
| 01-08 / route split | PLAT-07 | `lms-policy-isolation.integration.test.js` plus unchanged authorization matrix | Mixed | Pending |
| 01-09 / signed clients | PLAT-08 | `lms-token-binding.unit.test.js`, `lms-token-binding.integration.test.js`; local JWKS | Create in 01-09 | Pending |
| 01-10 / public contract | PLAT-09 | `lms-effective-access.integration.test.js`; `pnpm --dir apps/csrm api:check` after generation | Mixed | Pending |
| 01-11 / remeasure and ADR | PLAT-10 | Orchestrator full after pair, web spec, lower equivalent actual SQL counts, full standing gate | Manual orchestration | Pending |

## Wave 0 and bootstrap

01-01 creates the harness and its tests before smoke. Each subsequent implementation
plan creates its named tests alongside the behavior under test; existing node:test
infrastructure discovers them. Disposable PostgreSQL state is needed for uniqueness
and transactional-generation integration checks; missing access leaves those checks
pending and blocks acceptance. No ordinary/shared database may be substituted.

## Manual and orchestrator checks

GO and contract approval require operator attribution and cannot be supplied by tests.
Full benchmarks and web performance run sequentially on a quiet machine with raw
artifacts retained. These are scripted measurements assigned to the orchestrator,
not work the executor may silently start. Commands are exact in 01-RUNBOOK.md and
in the checkpoint tasks. Every plan explicitly carries the standing gate. Pending
approval or incomplete evidence is a stop; planned validation is never a passed run.

## Sign-off

- Planning: commands, task coverage and gate ordering checked statically.
- Execution: pending; wave_0_complete remains false until harness tests actually run.
- GO: pending.
- Contract approval: pending.
- ADR acceptance and Phase 1 completion: pending.
