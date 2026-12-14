# 20-01 Summary: datamodel

**Done 2026-11-28.** Record items 1 to 3 of `docs/contract-gaps/lms-phase-20-families-consent.md` (approved as written).

- Types `lms-guardian-link`, `lms-learner-consent`, `lms-family-enrolment`; seven optional fields on `lms-enrolment` (`familyEnrolment`, `dateOfBirth`, `yearLevel`, `daySchool`, `subjects`, `requestedConsents`, `childHasOwnEmail`).
- Rules in `apps/backend/src/lms/model/family.ts`: every link and consent create and update needs the module-private `withTrustedFamilyWrite` capability for that Student (`LMS_FAMILY_ACTION_REQUIRED` otherwise), deletes refused; one ACTIVE link per guardian and Student, one consent per Student and kind; a revoked link stays revoked; family enrolments keep their campus and can't be deleted with enrolments; enrolment family fields validated (past date of birth, year level, at most 10 existing subjects, the family's campus). PostgreSQL serialization on the Student's IdamBox User row.
- JDL in both JDL files.

**Validation (targeted):** backend build steps clean; `lms-family-model.integration` and `lms-domain-model.unit` 28 passed, 0 failed, 3 skipped (the PostgreSQL variants: no disposable PostgreSQL gate on this host); `lms-domain-boot.integration` 14 passed, 1 skipped (same reason).

**Deviation:** the record has no JDL block, so the domain test carries the JDL transcribed from the record's field tables (`PHASE20_JDL`) instead of extracting it from the record; the approved record is unchanged.
