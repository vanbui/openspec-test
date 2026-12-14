---
phase: "20"
status: passed
verified: "2026-11-28"
gaps: ["UI20-15 Strapi admin page not built (admin API only)", "family form has no subjects (no public subject read)", "PostgreSQL variants not run", "no real-Strapi browser journey"]
---

# Phase 20 verification

| Success criterion | Evidence | Result |
|---|---|---|
| 1. A parent with two children sees both, and neither sees another family | `lms-family-endpoints.integration` (children list, other family refused, revoked link); `family.spec` Home and 404 cases | Met |
| 2. Sessions, due work, published marks (never unpublished), attendance, progress | family endpoint tests (no unpublished mark, `ai*`, online link or Tutor note in any response); `family.spec` child pages | Met |
| 3. One family form enrols two children | `lms-family-enrolment.integration`; `enrol.spec` two-child case in both themes | Met (subjects not offered on the web form) |
| 4. Without AI consent, "Request AI suggestions" is unavailable | AI refusal and recovery in the family endpoint test; workspace note in `feedback-controls`/workspace code; consent default "not given" | Met |
| 5. The centre sees who opened a learner's records | access events on parent, Tutor and content-manager reads; admin history route (`lms-family-admin.integration`) | Met through the admin API; no admin page |
| 6. Isolation checks with a parent persona | family endpoint tests; `family.spec` 404 cases; matrix rows | Met |
| FAM-05 retention documented and applied | `docs/privacy/lms-retention.md`; retention job and its test | Met |
| QA-08 personas | development seed, realm users, chooser (`development-adapter.test`) | Met |

Validation: `20-VALIDATION.md`. Review: `20-REVIEW.md`. Deviations: `20-PROGRESS.md`.

Not run in full: backend suite, CSRM unit and E2E, whole LMS unit and E2E, performance specs, PostgreSQL variants, a real-Strapi browser journey (the personas and family data exist only after a seeded boot; the operator can check Parent One at 375 and 1440 px).
