---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "05i"
subsystem: database
status: complete
requirements-completed: []
remaining: []
---

# Plan 01-05i: PostgreSQL birthright proof

Commit `bc2e38e2`. `tests/lms-birthright-postgres.integration.test.ts` with `tests/helpers/lms-birthright-postgres-gate.ts` (IAM's gate helpers are untouched). Settings come from `IAM_PG_GATE_*` or, when none is set, the running `iam_pg_gate` service's container configuration. Partial or unsafe settings and an authentication failure fail; no service is an explicit `node:test` SKIP with the reason (observed in the ordinary SQLite run).

**PASS on PostgreSQL 16 (2026-10-21, revision `bc2e38e2`).** The `iam_pg_gate` service (compose profile `iam-pg-gate`, tmpfs) was started for the run with throwaway credentials held only in the shell environment, and removed afterwards; the credentials appear in no log. In a newly created database `iam_pg_gate_lms_<hex>`, dropped afterwards:

- Two different Roles becoming the `lms` birthright, each in its own transaction on a distinct pooled connection (distinct `pg_backend_pid`, a barrier before the write): exactly one committed, the other got `IDAMBOX_ROLE_BIRTHRIGHT_CONFLICT`, and nothing of it persisted.
- Reassigning a birthright Role into an Application while that Application's birthright is created: exactly one committed, and the mover's key matches its owner.
- The slug, birthright-key and owner-link unique indexes exist. A drifted key refuses the restart (`IDAMBOX_ROLE_BIRTHRIGHT_KEY_MISMATCH`); the repaired state restarts; a duplicate key preseeded with its index dropped refuses the boot (`IDAMBOX_ROLE_BIRTHRIGHT_CONFLICT`).

The same run executed the record 1/2/4/5 migration cases (`lms-role-migration`) and the record 8 slug cases (`lms-application-slugs`) on PostgreSQL: all pass.
