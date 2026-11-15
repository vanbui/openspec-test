---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "05e"
subsystem: database
status: complete
requirements-completed: []
key-files:
  created:
    - apps/backend/src/bootstrap/application-slugs-cli.ts
  modified:
    - apps/backend/src/bootstrap/seed-csrm-data.ts
    - apps/backend/src/bootstrap/seed-core-data.ts
    - apps/backend/src/index.ts
    - apps/backend/src/platform/application-config.ts
    - apps/backend/src/iam/identity/register-identity-writes.ts
    - apps/backend/src/iam/identity/source-principal.ts
    - apps/backend/src/iam/identity/write-context.ts
    - apps/backend/src/iam/scim/source-context.ts
    - scripts/verify-csrm-seed.mjs
    - docker/midpoint/e2e/journey-runtime.mjs
remaining: []
---

# Plan 01-05e: canonical slugs activated with the IAM checks

Commits `bfd1ab68`, `5ae8c0ec`.

- Seeds write `csrm`, `iam` and (core seed) `lms`; the application registry and the four IAM source checks read `APPLICATION_SLUGS`. OIDC client ids are unchanged.
- `index.ts` runs `migrateApplicationSlugs` right after the IAM database invariants, before the administration-mode return, seeds, workers and routes.
- `pnpm --dir apps/backend application-slugs:reverse -- --confirm` boots in administration mode and maps the slugs back (record 8 rollback).
- Two consumers outside the backend read the old slug and moved in the same release: `scripts/verify-csrm-seed.mjs` (`verify:csrm-seed`, passes) and the midPoint journey runtime (`docker/midpoint/e2e/journey-runtime.mjs`). The midPoint journey's own unit suite is 200 pass / 31 fail on this Windows host both before and after the change (same failures, not part of the standing gate; owner `iam`).
- Test-harness fixes found here: a refused boot now destroys its half-loaded instance (it held the SQLite handle and hung the process), and test boots drop the upload plugin's `uploadWeekly` metrics job (scheduled 15 s after a fresh boot, it outlived seeded boots and crashed the process on the missing global `strapi`).

Evidence (SQLite): `lms-application-slugs` 6/6 (adds the boot-time migration with a registered source service and pending outbox work, and a refused boot on a blocked state); the 18 IAM fixture files plus `iam-database-invariants` and the flag tests at canonical slugs: 202 pass, 0 fail besides the harness crash fixed above. Full backend suite: see `01-05h-SUMMARY.md`; the gate for the slug family was run at the activation revision of the whole 01-05 family.
