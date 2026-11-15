---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "06"
subsystem: authorization
status: complete
requirements-completed:
  - PLAT-05
remaining: []
---

# Plan 01-06: app-scoped grant loading

Commit `ea2c9a77`. `src/platform/effective-grants.ts`: `loadEffectiveGrants(strapi, identity, applicationSlug)` reads the active user, then the user's Roles in that application and that application's birthright Role through database-filtered queries, each populating only that application's Functions. A disabled, unknown or inactive application gives no grants; a registered source service keeps only `Identity Provisioning` and never a birthright. `csrm-authorization` keeps its export, and CSRM callers pass `csrm` explicitly.

The benchmark adapter passes the application to an app-scoped loader without requiring a cache (cached measurement uses the 01-07 adapter). Policy unit fakes answer the scoped reads through `tests/helpers/scoped-grant-reads.ts`; tests that call the policy directly enable CSRM, because record 9 loads grants only for an enabled application. The IAM service-isolation fixture's human Roles moved from the IAM Application to a CSRM one.

Evidence: `lms-effective-grants.integration` (a person with Roles in csrm and lms, 26 extra LMS rows and a cross-application Function link written underneath the invariants: csrm grants identical before and after, lms grants only LMS Functions, disabled, unknown and inactive applications empty, the source service iam only, an inactive person unresolved); unit suite 1,538/1,538 at this commit.
