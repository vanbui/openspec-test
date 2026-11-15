---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "05b"
subsystem: testing
status: complete
requirements-completed: []
remaining: []
---

# Plan 01-05b: fixtures on the shared helper

Commit `d2735658`. Fixtures in iam-identity, iam-keycloak-sync, iam-ownership, iam-password-setup, iam-scim-auth (unit and integration), iam-scim-boundary.unit read the Application slug from `FIXTURE_APPLICATION_SLUGS` (the seed's exports) and spread `roleOwnership(strapi, <their Application>)` into every Role create (`unitRoleOwnership` on unit Role objects). Only Application-slug semantics changed: OIDC client ids (`idambox-csrm`), token audiences and catalogue filenames are untouched, and no denial assertion changed. Human placeholder Roles in IAM fixtures are owned by the fixture's own Application.

Evidence: before the slug switch, the 18 fixture-affected files plus `iam-gates.unit` ran together at the legacy slugs: 190 tests, 184 pass, 0 fail, 6 skipped (the opt-in live gates, skipped before too), 16 min. After the switch (01-05e) the same files and `iam-database-invariants` ran again: 202 pass, 0 fail apart from the slug file's harness crash fixed in 01-05e. The full suite for the slug family is recorded in `01-05e-SUMMARY.md`.
