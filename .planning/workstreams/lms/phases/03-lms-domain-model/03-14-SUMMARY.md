---
phase: 03-lms-domain-model
plan: "14"
status: complete
completed: 2026-11-05
requirements: [DOM-09]
progress_observations: [34, 35]
---

# 03-14 Summary: release projection and the adversarial scope suite

| Task | Progress | Result |
|---|---|---|
| 1 Allowlist projections | 34 | `src/lms/scope/projection.ts`: `projectForCaller(resource, record, decision)` uses explicit per-resource constructors (no spread, no wildcard, no generic sanitizer). Release requires `published === true` and a set `releasedAt`; a half-released row is unreleased. No AI draft is ever released (F-08). The owner always gets the Student view of their own submission. Answer keys stay hidden until the own attempt is `SUBMITTED`. Nested homework shows a Student only their own submission. Tutor profile reads get safe fields only. Enrolment, event log, AI settings, exam tokens and unknown resources throw `LMS_PROJECTION_DENIED`. 10 pass, including the full-schema-plus-unknown-key property test. |
| 2 Decision projection and adversarial suite | 35 | The scope decision now carries `projection: { resource, decision }` (null for access and progress). The real-document suite covers every behaviour bullet through the real gate, the policy and the served projector. No predicate needed hardening. |

## Evidence

Record-scope integration + unit + projection: 55 pass, 0 fail, 0 skipped on SQLite and PostgreSQL 16 (`LMS_PG_GATE_REQUIRED=true`). `authorization-matrix.integration`: 197 pass, 0 fail (CSRM unchanged).

## Notes

Released and submitted fixtures are raw column updates, because no Phase 3 path can release a mark or submit an attempt (the release guard refuses every release write). The integration boot now also seeds CSRM, so the dual person holds Security Analyst there, as D-27 intends.
