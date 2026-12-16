---
phase: 01-codebase-cleanup
plan: 07
subsystem: recurrence
requirements-completed: []
completed: 2026-12-16
---

# Plan 01-07 summary: recurrence check

- `pnpm unused` runs knip over the whole repo. An unused file, export, type or dependency fails it.
- The `sanity` job in `ci.yml` runs it after lint and typecheck.
- `AGENTS.md` has two new rules: look for an existing helper before writing one, and check both sides before removing a backend operation or a web call.

`knip.jsonc` ignores nothing without a reason beside it. A function that tests load by compiled path carries an `@public` tag in the source. The shadcn/ui files are declared as entries, so unused toolkit parts are not reported. R-6 and R-7 list them.

Two kinds are warnings because they are not at zero: 7 unlisted dependencies and 8 duplicate exports.

## Validation

| Check | Result |
|---|---|
| `pnpm unused` on the tree | Exit 0 |
| The same with an unused export planted in `apps/lms/src/lib/format.ts` | Exit 1, and it names the export |
| The CI step | **Not proven.** GitHub starts no jobs while the account has its billing problem (D-16), and this run pushes nothing. |
