# Phase 20 progress

| Plan | Status | Notes |
|---|---|---|
| 20-01 Datamodel | Done, committed `2dc8627a` | PostgreSQL variants not run (no gate on this host) |
| 20-02 Contract, Parent Role, scope | Implemented | `scripts/lms/phase20-contract.mjs`; checker `--complete` passes; 118/118 checker tests (inactive state); clients regenerated (additive LMS paths only) |
| 20-03 Family reads, consents, AI check, access events | Implemented | `apps/backend/src/lms/family/*`; `lms-family-endpoints.integration` passed |
| 20-04 Family enrolment and approval | Implemented | `lms-family-enrolment.integration` 7/7 |
| 20-05 Admin, history, retention | Implemented (backend); admin page UI not built | `apps/backend/src/lms/family/admin.ts`, `retention.ts`, `docs/privacy/lms-retention.md` |
| 20-06 Seeds and personas | Implemented | fixture subjects, realm users, dev seed personas and links, UAT2 placements and consents, one pending two-child family |
| 20-07 Web | Implemented | Parent navigation, Home section, `/children` and seven child pages, consent form, family enrolment form, privacy page, workspace consent note, chooser personas |
| 20-08 E2E and validation | Done | family and enrol E2E in both themes; validation, verification and review records |

## Deviations

- **20-01:** the JDL is transcribed in `lms-domain-model.unit.test.ts` from the record's field tables, because the approved record has no "## JDL" block for the test to extract (Phase 19's pattern); the record text is unchanged.
- **20-01:** link and consent creates also need the trusted capability (the plan named updates), so every link and consent write goes through a service that appends its event (item 12's guard asks for this).
- **20-02:** `aiConsent` is optional on `LmsWritingSubmissionTutorSafe`, not required: the marking, reset, publish and amend responses reuse that projection without it. The Tutor's submission read always sends it.
- **20-02:** the authorization matrix carries the nine new rows with the existing actors (none holds the Parent Role, so every family row is refused before scope); Parent, sibling, other-family and revoked-link cases are in `lms-family-endpoints.integration`.
- **20-03:** a refused child read is 403 from record scope (no record data), as every LMS entity rule answers; the web turns any refusal into the uniform 404 page (the Phase 19 practice). The record said "uniform 404".
- **20-03:** a job whose consent was withdrawn ends through the existing stale path (cancelled, reason `consent-missing`), not a new `DISCARDED_NO_CONSENT` status: the job status enumeration is shared platform code.
- **20-03:** the AI consent check sits in `lockWritingFeedbackContext`, so request, generation and completion all re-read it under the same locks.
- **20-04:** the shared input validator does not check `minItems` or `minProperties`; the services check one to six children and at least one consent kind themselves.
- **20-04:** approval records only ticked consents (`GIVEN`); an unticked box stays "not recorded", never "withdrawn".
- **20-05:** retention runs at boot and then on an unreferenced daily timer while LMS is enabled; Strapi's cron is off in the shared server configuration, and turning it on would reach CSRM.
- **20-05:** retention deletes with a fixed knex statement limited to `LEARNER_RECORD_OPENED` older than the cut-off; the append-only lifecycle guard stays in force for every other write.
- **20-06:** the five personas are created by the development seed; their classes (Pip in c1, Mia in c4, Tutor Two in c1 and c3) come from the UAT2 term seed (`IDAMBOX_SEED_LMS_UAT`). Without UAT2, Pip and Mia have no class. The development classes are unchanged so no existing test fixture moves.
- **20-06:** the midPoint realm digest pin (`docker/midpoint/e2e/journey-seed.test.mjs`) was already stale before this phase (iam-owned; noted since 01-09b). Phase 20 adds five realm users and leaves the pin for the iam workstream to re-pin after reviewing both changes (handoff).
- **20-07:** the family form does not offer subjects: no public subject read exists. The API accepts subjects; offering them needs an approved public read (follow-up).
- **20-07:** a Parent with no enrolment and no Tutor role sees neither My classes nor Timetable (they hold the Student birthright with empty scope).

## Landmine (new)

Test runtimes compile `apps/backend/src` at boot. Editing backend source while a backend selection runs breaks every later boot of that run (a 2026-11-28 run was invalidated this way). Edit only `apps/lms` or docs while a backend run is in flight.

Two orphaned `attachment-storage-s3.integration` test processes (started about 20 hours before this session, parent launchd) were running in this checkout; left alone.
