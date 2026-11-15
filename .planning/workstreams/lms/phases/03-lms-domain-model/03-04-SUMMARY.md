---
phase: 03-lms-domain-model
plan: "04"
status: complete
completed: 2026-11-05
requirements: [DOM-02]
progress_observations: [6, 7]
---

# 03-04 Summary: classes, modules and effective relations

| Task | Commit | Progress | Result |
|---|---|---|---|
| 1 Class and module with separate Students and Tutors | `8b068d46` | 6 | `lms-class` and `lms-module` transcribed from the approved record; `classes` inverse added to `lms-subject-level` and `lms-academic-period`; generated content types regenerated (components unchanged). Class creates need a subject-level and period, module creates need a class. The registrar now composes every rule registered for one UID. Class + model suites 20 pass, 0 fail, 2 skipped (PostgreSQL). |
| 2 Effective relations and parent-side guards | `2aedc6c9` | 7 | `effectiveRelationIds` (pure) over omitted, null, [], ids, `{ documentId }`, `set`, `connect`/`disconnect`; numeric ids and unknown shapes refused with `LMS_RELATION_INPUT_INVALID`. Required parents on every update, `LMS_MEMBERSHIP_CONFLICT` on effective sets, TEST-only assessment type, date windows, parent-side unlink refused on subject-level, academic period and class, deletes with children refused through the Document Service and bulk deletes. Relations unit + class integration 31 pass, 0 fail, 2 skipped; all six LMS domain suites 91 pass, 0 fail, 5 skipped (PostgreSQL). |

Decisions:
- The resolver admits Strapi 5's `position` hint next to a connected `documentId` (it orders, never identifies). Any other extra key is still refused.
- A parent-side edit may add a child (moving it from another parent leaves it parented) but never remove one.
- Executor capacity: both tasks were implemented by the orchestrating session directly, with the same review, re-test and progress-recording discipline.

Deferred to the 03-16 gate: PostgreSQL variants, the full backend suite, the CSRM gate and the Phase 8 performance spec.
