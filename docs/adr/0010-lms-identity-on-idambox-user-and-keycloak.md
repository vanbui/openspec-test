# ADR 0010: LMS identity is the IdamBox User; Keycloak replaces Better Auth

- **Status:** Accepted (2026-11-06, operator vanbui; see "Acceptance")
- **Date:** 2026-10-20
- **Decisions:** D-16, D-17, D-25 to D-27 in `docs/migration/lms/MIGRATION-BRIEF.md`
- **Relates to:** ADR 0002 (Keycloak provisioning), ADR 0004 (Strapi verifies Keycloak access tokens), ADR 0007

## Context

EdBright's `lmsuser` mixes identity (Better Auth and Auth0 ids, a password field, a STUDENT/TUTOR enum, `active`) with learner data. Sign-in, email verification, password reset, admin impersonation and exam magic links all run through Better Auth on Strapi.

## Decision

- **Identity.** Identity is the IdamBox User (`externalSubject` = Keycloak `sub`, `accountStatus`, Roles). Learner data moves to a 1:1 `lms-learner-profile`. The role enum becomes Role grants: Student (the LMS birthright, ADR 0007) and Tutor (explicit). `password`, `auth0UserId` and `betterAuthUserId` are dropped.
- **Sign-in and accounts.** Keycloak (`idambox-lms` client) handles sign-in, email verification and password reset. Self-registration is off. Approving an enrolment provisions an IdamBox User, which reaches Keycloak through ADR 0002.
- **Exam links.** They become hashed, single-test, expiring exam-attempt tokens. They authorise one attempt and are not login sessions.
- **Impersonation.** Dropped in v1. It is a contract gap, with Keycloak impersonation plus an audit trail as the candidate replacement.
- **Tutor scope.** Tutors see only their linked classes. Because Tutors also hold the Student birthright, record scope, not navigation, keeps Student data separate.

## Consequences

- Better Auth, Auth0 and their `ba_*` tables, subscribers and environment variables leave the codebase.
- Moving existing EdBright users needs a later ETL that re-links identities (the migration milestone after this one).
- Staff lose impersonation until its replacement ships.

## Acceptance (2026-11-06)

Operator vanbui accepted this ADR on 2026-11-06 and recorded the decision in 03-16 Task 3. The evidence is the Phase 3 matrix `.planning/workstreams/lms/phases/03-lms-domain-model/03-EVIDENCE.md`, at evidence revision `022ac913`. The decision above is unchanged.

**As implemented** (03-02..03-15):

- **Identity:** the IdamBox User is the only identity. No `lms-*` type holds a password, an Auth0 id, a Better Auth id or a role enum. Learner data sits in `lms-learner-profile`, one profile per IdamBox User, and a concurrent create still leaves one row (proved through the Document Service and through the link-table key).
- **Roles:** with `IDAMBOX_SEED_LMS=true`, the catalogue seed adds Application `lms`, the Student and Tutor Roles, 15 Functions and 38 FunctionAPIs. With the flag off, it seeds none of them. The D-27 development people have fixed Keycloak subjects and load only behind the same flag.
- **Tutor scope:** a class holds separate `students` and `tutors` relations. `lms-record-scope` limits a Student to their own records and enrolled classes, and a Tutor to linked classes. A person who is both gets the union of the two branches and nothing more. Grant admission and record scope stay separate checks.
- **Release:** explicit allowlist projections withhold unreleased marks and feedback, and `isCorrect` before submission.
- **Exam links:** `lms-exam-attempt-token` stores only a private 64-character `tokenHash`, `expiresAt`, `usedAt` and its assignment. No route issues or redeems a token, and writes that would issue one are refused.
- **Registration:** all 30 `lms-*` types are registered whatever the LMS flag. No LMS route exists, and no public or authenticated permission names an LMS type.

**Evidence** (`03-EVIDENCE.md`):

- **PostgreSQL 16 at `dbade8b3`:** every `lms-domain-*.integration` and `lms-record-scope.integration` file: 15 files, 557 pass, 0 fail, 0 skipped.
- **Backend suite at `dbade8b3`:** 3,712 tests, 3,669 pass, 0 fail, 43 skipped (PostgreSQL-gate and POSIX-only). The CSRM authorization matrix passes 5/5 unchanged.
- **Whole-model boot proof:** `lms-domain-boot.integration` covers the four LMS and seed flag combinations on both engines.
- **CSRM at `bc1e473c`:** typecheck exit 0, api:check exit 0, E2E 291 passed, 40 skipped, 0 failed. The Phase 8 performance spec passed 12 tests in each run and held every budget.
- **Flagged assumptions A1..A7:** all CLOSED.
- **Remeasure (P3-18), `p3-after` on the macOS host at `bc1e473c`:** boot to health p50 base 8,983.48 ms and synthetic 13,453.66 ms. Base `/api/v1/my_requests` p50 / p95 11.91 / 14.26 ms, synthetic 13.19 / 15.31 ms. These figures come from a different machine than the Phase 1 runs, so no delta is drawn against `docs/performance/lms-go-no-go.md`.

**Accepted exceptions** (operator vanbui, 2026-11-06; `03-EVIDENCE.md`, "Operator dispositions"):

- D1: the CSRM unit gate fails one test, `notification-trigger.test.tsx` C-W3. The test comes from the csrm workstream and Phase 3 did not change it. The csrm workstream fixes it.
- D2: `capture-web --run-id=p3-after` is INCOMPLETE. The CSRM performance spec now measures 11 route and actor entries, and the frozen harness lists 10. The csrm workstream resolves it.
- D3: `docs/performance/lms-go-no-go.md` holds no p3-after snapshot, because the p1-before raw evidence is on no current host. The file is unchanged.

**Still to come:**

- Phase 4: the LMS routes and content delivery.
- Phase 5: the LMS development identity adapter.
- Phase 7: Tutor publish, the only release path.
- Phase 8: enrolment approval (which provisions an IdamBox User through ADR 0002) and exam-attempt token issue and redemption.
- A separate contract gap: the impersonation replacement.
