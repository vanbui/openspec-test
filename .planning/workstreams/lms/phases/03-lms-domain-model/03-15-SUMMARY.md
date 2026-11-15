---
phase: 03-lms-domain-model
plan: "15"
status: complete
completed: 2026-11-05
requirements: [DOM-10]
progress_observations: [36, 37]
---

# 03-15 Summary: PostgreSQL-only LMS query indexes

| Task | Progress | Result |
|---|---|---|
| 1 Bootstrap and first index | 36 | `src/bootstrap/ensure-lms-indexes.ts`: `ensureLmsIndexes` issues no SQL unless the dialect is PostgreSQL. There it resolves tables and columns from metadata, reads definitions from the catalog (`pg_index`, `pg_class`, `pg_namespace`, `pg_attribute`), creates missing indexes, and refuses with `LMS_INDEX_DEFINITION_MISMATCH` on a wrong definition. Wired in `src/index.ts` right after `ensureLmsDatabaseInvariants`, in every boot mode. |
| 2 Full set, mismatch, concurrency | 37 | The six retained indexes of the record, each with its retained query. Unit tests parse the record's table. On PostgreSQL 16, LMS disabled still ensures every index, a wrong definition refuses and stays in place, and two concurrent runs both succeed. |

## Evidence

SQLite (no SQL issued) and PostgreSQL 16 (`LMS_PG_GATE_REQUIRED=true`): 11 pass, 0 fail, 0 skipped.

## Note

The first Task 1 run stalled about 40 minutes before the SQLite boot logged anything, which tripped the 900 s test timeout. The case passed alone in 85 s and passed again in the Task 2 run. As with the stall seen in 03-11, this was treated as host contention and noted for the 03-16 quiet-host gate.
