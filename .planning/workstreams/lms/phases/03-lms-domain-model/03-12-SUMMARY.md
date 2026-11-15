---
phase: 03-lms-domain-model
plan: "12"
status: complete
completed: 2026-11-05
requirements: [DOM-08]
progress_observations: [30, 31]
---

# 03-12 Summary: reference and knowledge-point seed, D-27 development people

| Task | Progress | Result |
|---|---|---|
| 1 Reference and KP seed | 30 | `lms-reference-data.json` is the record's file (6 levels, 3 subjects, 16 subject-levels, 9 strands). `lms-knowledge-point-catalogue.json` holds the 266 source rows (English 81, GA 83, Maths 102), copied exactly with each strand id replaced by its name, plus the source file hash and the three workbook hashes (all equal to the record). `seedLmsReferenceData` runs only with the exact flag, validates both files before any read, preflights structural collisions (`LMS_REFERENCE_SEED_COLLISION`) before any write, creates missing rows through the Document Service in one transaction, keeps create-only fields (descriptions survive a reseed), and retries a lost key race once (`LMS_REFERENCE_SEED_CONFLICT` on a second failure). 16 pass on both engines. |
| 2 Development people | 31 | Four entries appended to `DEVELOPMENT_FIXTURE_SUBJECTS`; four realm users inserted after Bob (seven users; no other realm content changed); the iam journey check's single pinned realm digest refreshed (F-10), which now passes 7/7. `seedLmsDevelopmentData` runs only with the exact flag and `NODE_ENV` development or test. It finds people by email, username and subject (more than one match refuses), creates them through the Document Service with `developmentFixtureSubject`, merges Roles, logs the record's message and grants Tutor only when CSRM's Security Analyst is absent, and sets Class A (English Grade 3) and Class B (Maths Grade 3) in 2026 Term 1 to exactly the record's members. 39 pass on both engines, including `keycloak-identity.unit` for all six people and the showcase renderer check. |

## Evidence

SQLite and PostgreSQL 16 (`LMS_PG_GATE_REQUIRED=true`), zero skips: reference seed 16 pass; development people + keycloak identity 39 pass; `node --test docker/midpoint/e2e/journey-seed.test.mjs` 7 pass, 0 fail.

## Notes

- The realm users carry the record's local development passwords, in the same form as Jane's and Bob's. They are local fixture credentials named in the approved record, not secrets.
- The record's "Security Analyst absent" case is proven in a runtime without the CSRM seed. Jane and Bob are proven byte-identical across every LMS seed in a CSRM-seeded runtime.
