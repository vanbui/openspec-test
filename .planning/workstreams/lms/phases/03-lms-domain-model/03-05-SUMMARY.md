---
phase: 03-lms-domain-model
plan: "05"
status: complete
completed: 2026-11-05
requirements: [DOM-03]
progress_observations: [8, 9, 10]
---

# 03-05 Summary: class content types

| Task | Commit | Progress | Result |
|---|---|---|---|
| 1 Announcements and materials | `2559b6ff` | 8 | Approved schemas with private media, `class.announcements` and `module.materials` inverses, types regenerated. An announcement on two classes reads back from both; a material keeps a file uploaded through the private local provider (`isPrivate()` true, no network). Content + model suites 14 pass, 2 skipped (PostgreSQL). |
| 2 Class recordings and homework videos | `1e5c74fa` | 9 | Approved schemas with provider-neutral video fields; `module.classRecordings` and `module.homeworkVideos`; module attributes put in the record's final order. READY round-trips and COMPLETED is refused; no file beyond the schema. 20 pass, 2 skipped. |
| 3 Content parents, audiences and windows | `25f71b6c` | 10 | `src/lms/model/content.ts`: required effective module for material, recording and video; module-side unlink and delete guards (document and bulk); announcement audience and ordered window; a class-less announcement is accepted. Content unit + integration 20 pass; all LMS domain suites 111 pass, 0 fail, 7 skipped (PostgreSQL). |

Decisions: the module-side child list (`MODULE_CHILD_RELATIONS`) is exported so 03-06 and 03-07 extend it with `writingHomeworks` and `onlineTests`. The content unit suite drives the real registrar over an in-memory store, which covers the Document Service and bulk-guard paths without a boot.

Deferred to the 03-16 gate: PostgreSQL variants, the full backend suite, the CSRM gate and the Phase 8 performance spec.
