---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "05"
subsystem: database
status: complete
requirements-completed: []
key-files:
  created:
    - apps/backend/src/platform/application-slugs.ts
    - apps/backend/src/bootstrap/migrate-application-slugs.ts
    - apps/backend/tests/helpers/lms-application-role-fixtures.ts
    - apps/backend/tests/helpers/lms-disposable-database.ts
    - apps/backend/tests/lms-application-slugs.integration.test.ts
  modified:
    - apps/backend/src/bootstrap/seed-csrm-data.ts
provides:
  - Record 8 slug migration (plan, apply, reverse), not wired into the boot
  - Shared fixture helper for Application slugs and Role ownership
remaining: []
---

# Plan 01-05: prepared Application slug migration (record 8)

Commit `c2d45135`. Preconditions as recorded in `01-04-SUMMARY.md` (GO, 10/10 record digests at `d523e974` and HEAD, Step 0 attempt 4 green, no default-branch backend drift).

- `src/platform/application-slugs.ts`: `APPLICATION_SLUGS` (`csrm`, `iam`, `lms`) and the legacy mapping, IAM first.
- `src/bootstrap/migrate-application-slugs.ts`: `planApplicationSlugMigration` is read-only and blocks every record 8 case (`COLLISION`, `DUPLICATE_SLUG`, `MIXED_MAPPING` for a misnamed source row or the expected name on a third slug). Any block writes nothing. Otherwise one outer transaction under the identity lock renames the slug column only, post-checks documentId, name, Function count and the absence of the old slug, and revalidates every registered source service; a failure rolls everything back. `reverseApplicationSlugs` refuses outside an administration boot.
- Seed exports `CSRM_APPLICATION_SLUG` and `IAM_APPLICATION_SLUG` with their legacy values unchanged.
- `tests/helpers/lms-application-role-fixtures.ts`: fixtures read slugs from the seed exports and spread Role ownership only once the approved Role attributes are registered; a missing owner throws.
- `tests/helpers/lms-disposable-database.ts`: disposable SQLite by default, or an owned schema in the `iam_pg_gate` database when `IAM_PG_GATE_*` and `LMS_PG_GATE_DISPOSABLE_DATABASE` are set.

**Deviation (recorded decision).** Record 8 says the rename goes "through the Document Service". It is written with the query layer inside the same identity transaction instead, because the identity write middleware validates every registered source service before an Application write against the canonical IAM slug, which the row carries only after the write, so a Document Service rename of the IAM row would always be refused by the code it ships with. The record's guarantees are kept: same transaction and lock, slug column only, ids and links unchanged, every source service revalidated after the writes with rollback on failure. Reverse skips the source revalidation, which the previous release performs at its own boot.

Tests (`lms-application-slugs.integration.test.ts`, SQLite): seeded legacy slugs with core seed on and off migrate in place with identical rows apart from the slug, a second run is a no-op, the reverse restores the exact rows; every block refuses without writing; an injected failure on the second rename rolls the first back; the reverse refuses outside administration mode. 4/4 pass at this plan. PostgreSQL for this migration is part of the 01-05i gate.

Full backend suite: see `01-05e-SUMMARY.md` (run once for the slug family at its activation revision; 01-05 activates nothing).
