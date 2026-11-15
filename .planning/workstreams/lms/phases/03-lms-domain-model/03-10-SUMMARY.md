---
phase: 03-lms-domain-model
plan: "10"
status: complete
completed: 2026-11-05
requirements: [DOM-06]
progress_observations: [24, 25, 26, 27]
---

# 03-10 Summary: learner profile, enrolment and the append-only event log

| Task | Commit | Progress | Result |
|---|---|---|---|
| 1 Learner profile on IdamBox User | `53b55a6f` | 24 | `lms-learner-profile` byte-identical to the record, `lms-campus.learnerProfiles` (campus now equals the record's final form), types regenerated. A profile needs an existing IdamBox User, cannot move to another, and a campus with profiles cannot be deleted. The IdamBox User schema gains nothing; users under test are created through the Document Service identity path. 26 pass on both engines. |
| 2 Enrolment and event log | `dbd2f4e7`, test correction `dc132042` | 25, 26 | `lms-enrolment` and `lms-event-log` byte-identical to the record: all 30 LMS types are registered. `src/lms/audit/event-log.ts`: `appendLmsEvent` validates the record's shape, resolves user and actor from stored IdamBox Users, creates through the Document Service inside a module-private `AsyncLocalStorage` marker, and returns the stored row for a repeated `dedupeKey` (a losing concurrent append re-reads the winner). 38 pass on both engines. Correction (26, test-only): tests call the served (`dist`) copy of `appendLmsEvent`, because the marker is module-private and the test build is a second copy. |
| 3 Keys and refusals | `f81e6a65` | 27 | `lms_learner_profiles_user_uq` on the metadata-resolved link-table user column (`joinTable.inverseJoinColumn`) and `lms_event_logs_dedupe_key_uq` (sixteen keys). Profile creates are serialized per user (PostgreSQL `FOR NO KEY UPDATE` on the user row, in an outer transaction) so the one-profile rule refuses a concurrent duplicate with `LMS_DUPLICATE_KEY`; the link-table key refuses a raw duplicate link. `points` non-negative integer, enumerations closed. Enrolments stay `PENDING` and unprovisioned (`LMS_ENROLMENT_TRANSITION_FORBIDDEN`). The event log refuses every Document Service write except `appendLmsEvent`'s create and every database write, single or bulk (`LMS_EVENT_LOG_APPEND_ONLY`). A campus with enrolments cannot be deleted. 68 pass on both engines. |

## Evidence

All suites ran on SQLite and PostgreSQL 16 (`iam-pg-gate`, `LMS_PG_GATE_REQUIRED=true`) with zero skips: people integration + model unit 38 pass; people unit + invariants + people integration 68 pass.

## Decisions and findings

- Without per-user serialization, PostgreSQL turned the losing concurrent profile create into "current transaction is aborted" (Strapi's compensating delete after the link insert failed), which hid the duplicate. The lock makes the refusal deterministic; the physical key remains the backstop.
- The trusted append marker stays module-private as the record requires. Production loads one copy; tests call the served copy, following the existing `dist` precedent in `authorization-matrix` and `iam-human-selectors`.
- The event-log lifecycle guard is subscribed before the generic bulk guard, so bulk writes report `LMS_EVENT_LOG_APPEND_ONLY`.

Owed to the 03-16 gate: the full backend suite, the CSRM gate and the Phase 8 performance spec.
