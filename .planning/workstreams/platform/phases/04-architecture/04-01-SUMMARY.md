---
phase: 04-architecture
plan: 01
status: complete
completed: 2026-12-17
requirements: [ARCH-08]
---

# Plan 04-01 summary: A faster backend test harness

**A test run compiles the backend once, and each harness start copies a seeded database instead of seeding one. The same tests give the same results in less time.**

- `tests/helpers/backend-build.ts` reuses `dist` while the compiler's inputs and `dist` itself are what its stamp describes. A changed, added or removed source file, or a `dist` that something else wrote, compiles again.
- `tests/helpers/seeded-database-template.ts` keeps one SQLite file per compiled source and per setting that changes what the boot stores. A harness start copies it before Strapi loads. The API token is created after the copy, so no template holds one.
- Files that check what a first boot or the seed creates start from an empty database (`freshDatabase: true`): the schema files, the request assignment, attachment and note files, risk curation, stage history, notifications and the harness environment file. The seed tests boot on their own.
- A database file belongs to one live process; a second one is refused.

## Checks

- `harness-reuse.unit.test.ts`: 7 tests on the reuse and the template.
- The full backend suite before and after, compared test by test (`04-HARNESS.md`). No test changed result because of the template or the single compile. The time went from 1 h 58 min to 49 min, but neither run had a quiet machine.
