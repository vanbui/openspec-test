---
phase: 03-lms-domain-model
plan: "07"
status: complete
completed: 2026-11-05
requirements: [DOM-05]
progress_observations: [14, 15, 16]
---

# 03-07 Summary: online tests, passages and questions

| Task | Commit | Progress | Result |
|---|---|---|---|
| 1 Math-markdown storage, tests and passages | `adaa4a6f` | 14 | `registerLmsModel` registers `math-markdown` and `math-markdown-inline` (text, storage only) as its first statement in `register()`. Online test and passage schemas, `module.onlineTests` (the module schema now equals the record's final schema). Target, duration and passage-parent rules. With LMS off and on, both `global::` fields resolve, both test kinds persist, a 200-line body round-trips byte-identical; no "Could not find Custom Field". 16 pass, 2 skipped. |
| 2 Questions and options | `a0dd34ad` | 15 | `lms.test-option`, question schema, `online-test.questions`, `knowledge-point.questions`; both type files regenerated. Three options round-trip in order with `isCorrect`. 20 pass, 2 skipped. |
| 3 Consistency, options and immutability | `d509c847` | 16 | Option rules on the full effective list (partial writes checked against the persisted side, through the real Document Service); passage in the same test; knowledge points in the effective subject-level; question keeps its test; type and delivery fixed once questions exist; duration null or a positive multiple of 60; delete guards for tests, used passages and modules with tests (document and bulk). All LMS domain suites 169 pass, 0 fail, 11 skipped (PostgreSQL). |

Decisions:
- The custom-field registration uses `strapi.customFields?.register`: real Strapi always has the registry (and could not load the schemas without it); the optional call keeps the in-memory registrar unit suites working.
- Duration follows the record (null or a positive multiple of 60), which is stricter than the plan's "0 or negative refused".
- The test-side child list (`ONLINE_TEST_CHILD_RELATIONS`) is exported for 03-08 to add attempts and assignments.

Deferred to the 03-16 gate: PostgreSQL variants, the full backend suite, the CSRM gate and the Phase 8 performance spec.
