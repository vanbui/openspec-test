# Phase 1: Codebase cleanup - Research

**Researched:** 2026-12-16, at `79e94ee4b`
**Confidence:** high for the analyser results (measured), medium for Strapi's schema drop (read from source, tested on a copy in plan 01-08)

## Start condition

Rechecked on 2026-12-16: csrm, lms and iam are "Awaiting next milestone"; demo has finished Phase 5 and not started Phase 6. No phase is executing. `main` has nothing this branch lacks, `apps/backend` included. The backend tests compile with no missing module, so there is no orphan test and implementation pair.

## Analyser results (knip 6.56.0, prototype configuration)

The Next.js plugin is active in both web apps (no route file reported), and no Strapi convention file is reported once the entries are declared.

| View | backend | csrm | lms |
|---|---|---|---|
| Unused files | 4 | 3 | 3 |
| Exports with no importer (including ones used in their own file) | 350 | 489 | 124 |
| Exports nothing uses at all | 38 | 71 | 21 |
| Types nothing uses at all | 24 | 58 | 8 |
| Unused dependencies, unconfirmed | 2 | 5 | 1 |

A third view, production entries only, finds what only tests use: about 25 files (mostly fixtures, which are right to keep) and about 160 exports.

### Consequences

- **`ignoreExportsUsedInFile: true`.** About 1,200 of the 1,400 reports are symbols used in their own file that also carry an `export`. Dropping the keyword removes no code, touches hundreds of files and would conflict with other workstreams. The setting reports only symbols that nothing uses.
- **Test-only code is `CAREFUL`.** Many of these exports exist so that a test can reach a pure rule the same file uses. Only a symbol that no production code uses, in its own file either, is a candidate, and it goes with the tests that alone use it.
- **A convention export is live.** `responseParserModule` in the CSRM services is a string constant that source guards read. It is not a candidate.
- **Dependencies knip cannot see:** `tailwindcss` (through `@tailwindcss/postcss` and CSS `@import`), `@idambox/design-tokens` in CSRM (CSS `@import`), `@strapi/plugin-users-permissions` (loaded by name). `@strapi/plugin-cloud`, and in CSRM `@radix-ui/react-dialog`, `date-fns` and `jose`, need the second signal.
- **Scripts are entries**, so knip never reports one. `scripts/` and `scripts/lms/` need a manual check for what still runs them. The phase 4 to 6 integrity scripts that Part C1 of the test review prompt names are already gone.

## Strapi behaviour on removed schema elements

`01-CONTEXT.md` records the source reading: `forceMigration` defaults to `true`, and the schema diff drops what the previously stored schema tracked. Plan 01-08 proves it on a copy of a seeded database, join tables included, before the contract-gap record states it.

## Validation Architecture

- Each batch runs typecheck and lint for the whole package it changed, the tests its changes reach, and that app's `api:check` and build (brief, section 8).
- The compiler is the first check on a deletion: an importer of a removed symbol fails `tsc`. What `tsc` cannot see is string wiring, so `git grep` for the name across the repo is the second signal.
- Full suites: backend once before the first deletion (D-12); backend, CSRM E2E and LMS E2E once on the final commit (D-13).
- The baseline backend run uses a disposable clone of the same commit, so that work in this checkout cannot change `dist` under it.

## Pitfalls

- A symbol name can be loaded by string. Search for the name, not for the import.
- Deleting a symbol orphans others. Run knip again after every category until it is quiet.
- The backend test harness and the Playwright Strapi server share `apps/backend/dist`. Never run both in one checkout.
- `next typegen` rewrites `next-env.d.ts`, which is ignored by git.
