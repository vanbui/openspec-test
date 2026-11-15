---
phase: 03-lms-domain-model
plan: "06"
status: complete
completed: 2026-11-05
requirements: [DOM-04]
progress_observations: [11, 12, 13]
---

# 03-06 Summary: writing domain and the release guard

| Task | Commit | Progress | Result |
|---|---|---|---|
| 1 Unreleased submissions and the release guard | `b94fe381` | 11 | Writing homework and submission schemas, `module.writingHomeworks`. `LMS_RELEASE_WRITE_FORBIDDEN` on the effective state through the Document Service and in database lifecycles (`beforeCreate`, `beforeUpdate`, both bulk forms) for the submission UID. A new submission reads back with `publishedAt` set and `published` false, `releasedAt` and `publishedBy` empty; published, releasedAt, publishedBy and bulk updates are refused and leave the row unchanged. `idambox-job` unchanged. Writing + model suites 24 pass, 2 skipped. |
| 2 Criteria, rubric tiers and AI settings | `590cdc71` | 12 | `lms.rubric-tier`, `lms-criterion`, `lms-writing-ai-settings` (single type), `writing-homework.criteria`; both generated type files regenerated. Component resolves; a two-tier criterion round-trips; prompt placeholders stored verbatim. 30 pass, 2 skipped. |
| 3 Ownership, tiers, status and score | `9526d964` | 13 | Immutable Student and homework; status/submittedAt coherence; integer score of at least 0; homework module, window, submission and delete guards; module-side homework guard; criterion tiers on the full effective list. Every behaviour has a named unit test over the real registrar (all 7 release-field combinations, create, update and the four database lifecycles). All LMS domain suites 142 pass, 0 fail, 9 skipped (PostgreSQL). |

Decisions: the database-level guard treats empty and disconnect-only `publishedBy` inputs as linking nothing, so an administrator form that restates the unreleased state is accepted (record rule 1). A single type is created with `create` and changed with `update` by documentId, as the Document Service requires.

Deferred to the 03-16 gate: PostgreSQL variants, the full backend suite, the CSRM gate and the Phase 8 performance spec.
