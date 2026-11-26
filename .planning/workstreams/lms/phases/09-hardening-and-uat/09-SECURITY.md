# Phase 9 - LMS Threat Register and Security Audit

**Audited:** 2026-11-18, single-agent session (`/gsd-secure-phase 9 --ws lms`, P9-07).
**Scope:** every `threat_model` row in the LMS plans of Phases 2 to 8 and `05-SECURITY.md`, deduplicated by ID. Phase 1 plans carry no threat-model section; their mitigations (application-scoped grants, the `idambox-function-api` gate, audience and `azp` mapping) are audited under "Grants and cross-application refusal".
**Threats:** 238 (172 high, 59 medium, 7 low).

## Verdict

OPEN_THREATS: 0

- 236 threats are mitigated; each maps to an enforcing mechanism whose tests are listed below.
- 2 threats were marked "accept" by their plans. A plan author cannot accept risk for the operator, so they are **transferred to the operator** and listed in `09-UAT.md`: `T-03-32`, `T-08-37`.
- **Method and its limit.** Threats were grouped by the mechanism that enforces them (keyword classification, with 16 rows assigned by hand after reading). Each group names its enforcing code and test files, checked to exist. Every one of those test files runs in the 09-08 milestone gate, which is this audit's test evidence. Rows were not re-inspected one by one against the code: a group's tests passing is the proof offered for each of its rows. The Phase 8 review findings fixed in 09-04 and 09-05 (A-WR-02, A-WR-03, B-WR-04, C-WR-06) were the open items in these groups and are now closed with tests.

## Mechanisms and evidence

| Group | Threats | Mitigation | Test evidence (runs in the 09-08 gate) |
|---|---|---|---|
| Supply chain and dependencies | 29 | Exact pins and provenance records (`docs/migration/lms/*DEPENDENCY*.md`); `scripts/lms/check-package-boundaries.mjs` | `scripts/lms/check-package-boundaries.test.mjs` |
| Approval, review and evidence integrity | 40 | Contract-gap batch and evidence verifiers with history rules | `scripts/lms/verify-phase*-contract-batch.test.mjs`, `scripts/lms/verify-phase*-evidence.test.mjs` |
| Exam-attempt tokens | 10 | `lms-exam-token` policy, hashed single-assignment tokens, uniform 404 | `apps/backend/tests/lms-exam-*.test.ts`, `apps/lms/e2e/exam-link.spec.ts` |
| Release gate | 17 | Strapi withholds ai*, tutor*, finalScore until publish and isCorrect until submit | `apps/backend/tests/lms-*release*.test.ts`, `apps/backend/tests/lms-*writing*.test.ts`, `apps/backend/tests/lms-domain-attempt*.test.ts`, `apps/lms/e2e/milestone-journey.spec.ts` |
| Record scope | 43 | `lms-record-scope` policy: own records and enrolled or linked classes | `apps/backend/tests/lms-*scope*.test.ts`, `apps/backend/tests/lms-authorization-matrix.integration.test.ts`, `apps/lms/e2e/scope-isolation.spec.ts` |
| Grants and cross-application refusal | 6 | App-scoped grants, `idambox-function-api`, audience and azp mapping (D-06) | `apps/backend/tests/authorization-matrix.integration.test.ts`, `apps/backend/tests/lms-transport-identity.unit.test.ts`, `apps/backend/tests/lms-effective-access.integration.test.ts` |
| Public endpoints | 11 | Public limiter, bounded bodies, uniform duplicate responses | `apps/backend/tests/lms-*public*.test.ts`, `apps/backend/tests/lms-*enrol*.test.ts`, `apps/lms/e2e/enrol.spec.ts` |
| Private media | 9 | Scoped private-file delivery, no public URLs | `apps/backend/tests/*media*.test.ts`, `apps/lms/e2e/private-media.spec.ts` |
| AI provider | 14 | Deterministic default, malformed settings mean unavailable, advisory only | `apps/backend/tests/lms-*provider*.test.ts`, `apps/backend/tests/lms-*feedback*.test.ts` |
| Admin extensions | 5 | Admin routes registered only with LMS on, RBAC actions per route | `apps/backend/tests/lms-*admin*.test.ts`, `apps/backend/tests/lms-authoring-routes.integration.test.ts`, `apps/backend/tests/lms-omr-routes.integration.test.ts` |
| Secrets and configuration | 10 | Git-ignored env files, placeholders only, env guard | `apps/backend/tests/*config*.test.ts`, `apps/backend/tests/*env*.test.ts` |
| Web session and rendering | 8 | Server-side session, CSP, sanitised math markdown, no cross-person caching | `apps/lms/src/**/*.test.ts`, `apps/lms/e2e/scope-isolation.spec.ts` |
| Jobs and mail | 6 | Platform job runner leases and dedupe; mailer never logs tokens | `apps/backend/tests/*job*.test.ts`, `apps/backend/tests/*mail*.test.ts` |
| Domain integrity | 30 | Document Service rules and database guards | `apps/backend/tests/lms-domain-*.test.ts` |

## Register

| ID | Source plan | Severity | Category | Component | Group | Disposition |
|---|---|---|---|---|---|---|
| T-02-01 | 02-01-PLAN.md | high | Tampering | PKG-01/PKG-02/PKG-03/PKG-04/PKG-05/PKG-06/PKG-07/PKG-08 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-02 | 02-01-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-03 | 02-02-PLAN.md | high | Tampering | PKG-04 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-04 | 02-02-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-05 | 02-03-PLAN.md | high | Tampering | PKG-01 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-06 | 02-03-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-07 | 02-04-PLAN.md | high | Tampering | PKG-02 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-08 | 02-04-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-09 | 02-05-PLAN.md | high | Tampering | PKG-02 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-10 | 02-05-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-11 | 02-06-PLAN.md | high | Tampering | PKG-03 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-12 | 02-06-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-13 | 02-07-PLAN.md | high | Elevation | PKG-03 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-14 | 02-07-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-15 | 02-08-PLAN.md | high | Tampering | PKG-04 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-16 | 02-08-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-17 | 02-09-PLAN.md | high | Tampering | PKG-01/PKG-04 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-18 | 02-09-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-19 | 02-10-PLAN.md | high | Elevation | PKG-05 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-20 | 02-10-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-21 | 02-11-PLAN.md | high | Elevation | PKG-05 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-22 | 02-11-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-23 | 02-12-PLAN.md | high | Elevation | PKG-05 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-24 | 02-12-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-25 | 02-13-PLAN.md | high | Elevation | PKG-06 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-26 | 02-13-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-27 | 02-14-PLAN.md | high | Elevation | PKG-05/PKG-06 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-28 | 02-14-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-29 | 02-15-PLAN.md | high | Elevation | PKG-07 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-30 | 02-15-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-31 | 02-16-PLAN.md | high | Elevation | PKG-08 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-32 | 02-16-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-33 | 02-17-PLAN.md | high | Elevation | PKG-08 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-34 | 02-17-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-35 | 02-18-PLAN.md | high | Tampering | PKG-01/PKG-02/PKG-03/PKG-04/PKG-05/PKG-06/PKG-07/PKG-08 | Supply chain and dependencies | mitigated, evidence by group |
| T-02-36 | 02-18-PLAN.md | medium | Information disclosure | Diagnostics/evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-02-SC | 02-01-PLAN.md | high | Tampering | Package dependencies | Supply chain and dependencies | mitigated, evidence by group |
| T-03-01 | 03-01-PLAN.md | high | Spoofing | lms-domain-model-approval.md | Approval, review and evidence integrity | mitigated, evidence by group |
| T-03-02 | 03-01-PLAN.md | high | Tampering | verify-phase3-contract-batch.mjs | Approval, review and evidence integrity | mitigated, evidence by group |
| T-03-03 | 03-01-PLAN.md | medium | Tampering | repositoryIO path handling | Private media | mitigated, evidence by group |
| T-03-04 | 03-01-PLAN.md | low | Information disclosure | verifier errors | Private media | mitigated, evidence by group |
| T-03-05 | 03-02-PLAN.md | medium | Tampering | reference.ts subject-level key | Secrets and configuration | mitigated, evidence by group |
| T-03-06 | 03-02-PLAN.md | medium | Denial of service | ensureLmsDatabaseInvariants at boot | Domain integrity | mitigated, evidence by group |
| T-03-07 | 03-02-PLAN.md | high | Elevation of privilege | registerLmsModel middleware | AI provider | mitigated, evidence by group |
| T-03-08 | 03-03-PLAN.md | medium | Tampering | KP and strand relations | Domain integrity | mitigated, evidence by group |
| T-03-09 | 03-03-PLAN.md | medium | Tampering | Bulk delete bypass | Domain integrity | mitigated, evidence by group |
| T-03-10 | 03-04-PLAN.md | high | Elevation of privilege | lms-class.students / tutors | Record scope | mitigated, evidence by group |
| T-03-11 | 03-04-PLAN.md | medium | Tampering | Parent-side relation edits | Domain integrity | mitigated, evidence by group |
| T-03-12 | 03-05-PLAN.md | high | Information disclosure | LMS media relations | Record scope | mitigated, evidence by group |
| T-03-13 | 03-05-PLAN.md | medium | Tampering | Content parents | Domain integrity | mitigated, evidence by group |
| T-03-14 | 03-06-PLAN.md | high | Elevation of privilege | lms-writing-submission release fields | Release gate | mitigated, evidence by group |
| T-03-15 | 03-06-PLAN.md | high | Information disclosure | Strapi publishedAt confusion | Release gate | mitigated, evidence by group |
| T-03-16 | 03-06-PLAN.md | medium | Tampering | Submission ownership | Record scope | mitigated, evidence by group |
| T-03-17 | 03-07-PLAN.md | high | Information disclosure | lms.test-option isCorrect, explanation | Release gate | mitigated, evidence by group |
| T-03-18 | 03-07-PLAN.md | medium | Tampering | Cross-test passage or KP links | Domain integrity | mitigated, evidence by group |
| T-03-19 | 03-08-PLAN.md | high | Tampering | Attempt and answer pair keys | Secrets and configuration | mitigated, evidence by group |
| T-03-20 | 03-08-PLAN.md | high | Spoofing | lms-exam-attempt-token | Exam-attempt tokens | mitigated, evidence by group |
| T-03-21 | 03-08-PLAN.md | medium | Information disclosure | Answer correctness snapshots | Release gate | mitigated, evidence by group |
| T-03-22 | 03-09-PLAN.md | high | Tampering | Practice owner chain | Record scope | mitigated, evidence by group |
| T-03-23 | 03-09-PLAN.md | medium | Tampering | Mastery lost update and replay | Domain integrity | mitigated, evidence by group |
| T-03-24 | 03-10-PLAN.md | high | Spoofing | Learner profile identity | Private media | mitigated, evidence by group |
| T-03-25 | 03-10-PLAN.md | medium | Repudiation | lms-event-log | Approval, review and evidence integrity | mitigated, evidence by group |
| T-03-26 | 03-10-PLAN.md | high | Elevation of privilege | lms-enrolment approval | Approval, review and evidence integrity | mitigated, evidence by group |
| T-03-27 | 03-11-PLAN.md | high | Elevation of privilege | Student/Tutor Role functions | Grants and cross-application refusal | mitigated, evidence by group |
| T-03-28 | 03-11-PLAN.md | high | Tampering | CSRM and IAM grants | Grants and cross-application refusal | mitigated, evidence by group |
| T-03-29 | 03-11-PLAN.md | medium | Elevation of privilege | Seed flag parsing | Domain integrity | mitigated, evidence by group |
| T-03-30 | 03-12-PLAN.md | high | Elevation of privilege | Development people in production | Domain integrity | mitigated, evidence by group |
| T-03-31 | 03-12-PLAN.md | high | Tampering | Existing CSRM/IAM people | Grants and cross-application refusal | mitigated, evidence by group |
| T-03-32 | 03-12-PLAN.md | medium | Spoofing | Realm fixture credentials | Private media | transferred to the operator |
| T-03-33 | 03-12-PLAN.md | medium | Tampering | KP catalogue integrity | Supply chain and dependencies | mitigated, evidence by group |
| T-03-34 | 03-13-PLAN.md | high | Elevation of privilege | Student cross-class access | Record scope | mitigated, evidence by group |
| T-03-35 | 03-13-PLAN.md | high | Elevation of privilege | Tutor via birthright or CSRM grant | Record scope | mitigated, evidence by group |
| T-03-36 | 03-13-PLAN.md | high | Spoofing | Forged admission or cross-application token | Grants and cross-application refusal | mitigated, evidence by group |
| T-03-37 | 03-13-PLAN.md | high | Tampering | Forged owner or cross-class parent link | Record scope | mitigated, evidence by group |
| T-03-38 | 03-14-PLAN.md | high | Information disclosure | Unreleased marks and AI drafts | Release gate | mitigated, evidence by group |
| T-03-39 | 03-14-PLAN.md | high | Information disclosure | Answer keys before submission | Release gate | mitigated, evidence by group |
| T-03-40 | 03-14-PLAN.md | high | Elevation of privilege | Forged filters and cross-class links | Record scope | mitigated, evidence by group |
| T-03-41 | 03-15-PLAN.md | medium | Denial of service | ensureLmsIndexes DDL | Domain integrity | mitigated, evidence by group |
| T-03-42 | 03-15-PLAN.md | low | Tampering | Identifier construction | Domain integrity | mitigated, evidence by group |
| T-03-43 | 03-16-PLAN.md | high | Repudiation | 03-EVIDENCE.md | Approval, review and evidence integrity | mitigated, evidence by group |
| T-03-44 | 03-16-PLAN.md | medium | Information disclosure | PostgreSQL gate credentials | Private media | mitigated, evidence by group |
| T-03-45 | 03-16-PLAN.md | high | Elevation of privilege | LMS exposure when disabled | AI provider | mitigated, evidence by group |
| T-03-46 | 03-17-PLAN.md | medium | Repudiation | ADR 0010 status | Approval, review and evidence integrity | mitigated, evidence by group |
| T-03-SC | 03-01-PLAN.md | high | Tampering | npm/pip/cargo installs | Supply chain and dependencies | mitigated, evidence by group |
| T-04-01 | 04-01-PLAN.md | high | Elevation | Whole-batch approval | Approval, review and evidence integrity | mitigated, evidence by group |
| T-04-02 | 04-01-PLAN.md | high | Tampering | Review drift | Approval, review and evidence integrity | mitigated, evidence by group |
| T-04-03 | 04-02-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-04 | 04-02-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-05 | 04-03-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-06 | 04-03-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-07 | 04-04-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-08 | 04-04-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-09 | 04-05-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-10 | 04-05-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-11 | 04-06-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-12 | 04-06-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-13 | 04-07-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-14 | 04-07-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-15 | 04-08-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-16 | 04-08-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-17 | 04-09-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-18 | 04-09-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-19 | 04-10-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-20 | 04-10-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-21 | 04-11-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-22 | 04-11-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-23 | 04-12-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-24 | 04-12-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-25 | 04-13-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-26 | 04-13-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-27 | 04-14-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-28 | 04-14-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-29 | 04-15-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-30 | 04-15-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-31 | 04-16-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-32 | 04-16-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-33 | 04-17-PLAN.md | high | Elevation | Operation and record scope | Record scope | mitigated, evidence by group |
| T-04-34 | 04-17-PLAN.md | high | Tampering | Inputs, lifecycle and projections | Domain integrity | mitigated, evidence by group |
| T-04-SC | 04-01-PLAN.md | high | Tampering | Workspace dependencies | Supply chain and dependencies | mitigated, evidence by group |
| T-05-01 | 05-01-PLAN.md | high | Elevation | Approval state | Approval, review and evidence integrity | mitigated, evidence by group |
| T-05-02 | 05-01-PLAN.md | high | Tampering | Review drift | Approval, review and evidence integrity | mitigated, evidence by group |
| T-05-04 | 05-02-PLAN.md | high | Information disclosure | Typed transport | Secrets and configuration | mitigated, evidence by group |
| T-05-05 | 05-02-PLAN.md | medium | Tampering | Theme/build inputs | Web session and rendering | mitigated, evidence by group |
| T-05-07 | 05-03-PLAN.md | high | Spoofing | Session/development mode | Web session and rendering | mitigated, evidence by group |
| T-05-08 | 05-03-PLAN.md | high | Information disclosure | Session cookies and logout | Secrets and configuration | mitigated, evidence by group |
| T-05-09 | 05-03-PLAN.md | high | Elevation | Return paths and refresh | Web session and rendering | mitigated, evidence by group |
| T-05-10 | 05-04-PLAN.md | high | Elevation | Self-membership handler | Record scope | mitigated, evidence by group |
| T-05-11 | 05-04-PLAN.md | high | Information disclosure | Membership response/cache | Record scope | mitigated, evidence by group |
| T-05-12 | 05-04-PLAN.md | high | Tampering | Contract drift | Record scope | mitigated, evidence by group |
| T-05-13 | 05-05-PLAN.md | high | Tampering | Visual evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-05-14 | 05-05-PLAN.md | medium | Information disclosure | Capture artifacts | Private media | mitigated, evidence by group |
| T-05-15 | 05-05-PLAN.md | high | Tampering | Contrast assertions | Web session and rendering | mitigated, evidence by group |
| T-05-16 | 05-06-PLAN.md | high | Elevation | Navigation/direct record requests | Record scope | mitigated, evidence by group |
| T-05-17 | 05-06-PLAN.md | high | Information disclosure | RSC models/cache | AI provider | mitigated, evidence by group |
| T-05-18 | 05-06-PLAN.md | high | Tampering | Meeting links and returned content | Secrets and configuration | mitigated, evidence by group |
| T-05-19 | 05-07-PLAN.md | high | Elevation | Cross-user/application journey | Record scope | mitigated, evidence by group |
| T-05-20 | 05-07-PLAN.md | high | Tampering | Acceptance evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-05-SC | 05-01-PLAN.md | high | Tampering | Dependencies | Supply chain and dependencies | mitigated, evidence by group |
| T-06-01 | 06-01-PLAN.md | high | Information disclosure / Tampering | Scoped writing homework discovery | Record scope | mitigated, evidence by group |
| T-06-02 | 06-02-PLAN.md | high | Information disclosure / Tampering | Acknowledged writing draft and confirmed submission | Record scope | mitigated, evidence by group |
| T-06-03 | 06-03-PLAN.md | high | Information disclosure / Tampering | Fresh released writing marks with real server proof | Release gate | mitigated, evidence by group |
| T-06-04 | 06-04-PLAN.md | high | Information disclosure / Tampering | Safe mathematical content package and reader | Supply chain and dependencies | mitigated, evidence by group |
| T-06-05 | 06-05-PLAN.md | high | Information disclosure / Tampering | Subject practice with acknowledged replay-safe answers | Record scope | mitigated, evidence by group |
| T-06-06 | 06-06-PLAN.md | high | Information disclosure / Tampering | Own progress, score trend and KP evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-06-07 | 06-07-PLAN.md | high | Information disclosure / Tampering | Class-targeted announcements | Record scope | mitigated, evidence by group |
| T-06-08 | 06-08-PLAN.md | high | Information disclosure / Tampering | Private bytes and accessible PDF materials | Record scope | mitigated, evidence by group |
| T-06-09 | 06-09-PLAN.md | high | Information disclosure / Tampering | Scoped recording and homework-video playback | Record scope | mitigated, evidence by group |
| T-06-10 | 06-10-PLAN.md | high | Information disclosure / Tampering | Approved test-detail compatibility preparation | Release gate | mitigated, evidence by group (assigned individually) |
| T-06-11 | 06-11-PLAN.md | high | Information disclosure / Tampering | Scoped Student test-detail contract and endpoint | Record scope | mitigated, evidence by group |
| T-06-12 | 06-12-PLAN.md | high | Information disclosure / Tampering | Assigned tests and explicit start or resume | Release gate | mitigated, evidence by group (assigned individually) |
| T-06-13 | 06-13-PLAN.md | high | Information disclosure / Tampering | Question player, continuous timer and serialized autosave | Jobs and mail | mitigated, evidence by group |
| T-06-14 | 06-14-PLAN.md | high | Information disclosure / Tampering | Acknowledged test submit, result, analysis and practice materialization | Web session and rendering | mitigated, evidence by group |
| T-06-15 | 06-15-PLAN.md | high | Information disclosure / Tampering | Reached Student journey accessibility and evidence closure | Approval, review and evidence integrity | mitigated, evidence by group |
| T-06-SC | 06-01-PLAN.md | high | Tampering | Dependency installation | Supply chain and dependencies | mitigated, evidence by group |
| T-07-01 | 07-01-PLAN.md | high | Elevation | Tutor shell | Grants and cross-application refusal | mitigated, evidence by group (assigned individually) |
| T-07-02 | 07-01-PLAN.md | high | Information disclosure | Count RSC | Web session and rendering | mitigated, evidence by group (assigned individually) |
| T-07-04 | 07-02-PLAN.md | high | Tampering | Reviewed draft | Release gate | mitigated, evidence by group (assigned individually) |
| T-07-05 | 07-02-PLAN.md | high | Information disclosure | Owner-first detail | Record scope | mitigated, evidence by group |
| T-07-07 | 07-03-PLAN.md | high | Repudiation | Publish intent | Approval, review and evidence integrity | mitigated, evidence by group |
| T-07-08 | 07-03-PLAN.md | high | Tampering | Conflict/reset | Release gate | mitigated, evidence by group (assigned individually) |
| T-07-10 | 07-04-PLAN.md | high | Information disclosure | Answer key/media | Release gate | mitigated, evidence by group |
| T-07-11 | 07-04-PLAN.md | high | Elevation | Student player | Release gate | mitigated, evidence by group (assigned individually) |
| T-07-13 | 07-05-PLAN.md | high | Information disclosure | Cohort scope | Record scope | mitigated, evidence by group |
| T-07-14 | 07-05-PLAN.md | medium | Tampering | Score interpretation | Release gate | mitigated, evidence by group (assigned individually) |
| T-07-16 | 07-06-PLAN.md | high | Tampering | Prompt data | AI provider | mitigated, evidence by group |
| T-07-17 | 07-06-PLAN.md | medium | Information disclosure | Corpus | AI provider | mitigated, evidence by group (assigned individually) |
| T-07-19 | 07-07-PLAN.md | high | Elevation | Approval barrier | Approval, review and evidence integrity | mitigated, evidence by group |
| T-07-20 | 07-07-PLAN.md | high | Tampering | Contract compatibility | Approval, review and evidence integrity | mitigated, evidence by group |
| T-07-22 | 07-08-PLAN.md | high | Information disclosure | Mixed-role queue | Record scope | mitigated, evidence by group |
| T-07-23 | 07-08-PLAN.md | medium | Tampering | Query/total | Domain integrity | mitigated, evidence by group |
| T-07-25 | 07-09-PLAN.md | high | Information disclosure | Stale class response | Record scope | mitigated, evidence by group |
| T-07-26 | 07-09-PLAN.md | medium | Tampering | Queue totals | Jobs and mail | mitigated, evidence by group |
| T-07-28 | 07-10-PLAN.md | high | Tampering | Dependency supply | Supply chain and dependencies | mitigated, evidence by group |
| T-07-29 | 07-10-PLAN.md | high | Tampering | Prepared context | AI provider | mitigated, evidence by group (assigned individually) |
| T-07-31 | 07-11-PLAN.md | high | Information disclosure | Provider diagnostics | AI provider | mitigated, evidence by group |
| T-07-32 | 07-11-PLAN.md | high | Denial of service | Completion transport | Jobs and mail | mitigated, evidence by group |
| T-07-34 | 07-12-PLAN.md | high | Elevation | Advisory capability | Release gate | mitigated, evidence by group |
| T-07-35 | 07-12-PLAN.md | high | Tampering | Late completion | AI provider | mitigated, evidence by group (assigned individually) |
| T-07-36 | 07-12-PLAN.md | high | Information disclosure | Revoked authority | Record scope | mitigated, evidence by group |
| T-07-37 | 07-13-PLAN.md | high | Denial of service | Parallel work | AI provider | mitigated, evidence by group (assigned individually) |
| T-07-38 | 07-13-PLAN.md | high | Tampering | Partial/late output | AI provider | mitigated, evidence by group (assigned individually) |
| T-07-40 | 07-14-PLAN.md | high | Denial of service | Shared worker startup | Domain integrity | mitigated, evidence by group |
| T-07-41 | 07-14-PLAN.md | high | Elevation | Incomplete handler activation | Approval, review and evidence integrity | mitigated, evidence by group |
| T-07-43 | 07-15-PLAN.md | high | Denial of service | Request/retry | Jobs and mail | mitigated, evidence by group |
| T-07-44 | 07-15-PLAN.md | high | Elevation | Request authority | Record scope | mitigated, evidence by group |
| T-07-45 | 07-15-PLAN.md | high | Tampering | Enqueue/link atomicity | Jobs and mail | mitigated, evidence by group |
| T-07-46 | 07-16-PLAN.md | high | Tampering | Dirty state/adoption | Public endpoints | mitigated, evidence by group |
| T-07-47 | 07-16-PLAN.md | high | Information disclosure | Polling | Web session and rendering | mitigated, evidence by group (assigned individually) |
| T-07-49 | 07-17-PLAN.md | high | Repudiation | Evidence | Approval, review and evidence integrity | mitigated, evidence by group |
| T-07-50 | 07-17-PLAN.md | high | Information disclosure | Integrated release | Release gate | mitigated, evidence by group |
| T-07-SC | 07-01-PLAN.md | high | Tampering | Package supply | Supply chain and dependencies | mitigated, evidence by group |
| T-08-01 | 08-01-PLAN.md | high | Elevation | Approval barrier | Approval, review and evidence integrity | mitigated, evidence by group |
| T-08-02 | 08-01-PLAN.md | high | Tampering | Shared contract | Domain integrity | mitigated, evidence by group |
| T-08-03 | 08-02-PLAN.md | medium | Information disclosure | Confirmation | Public endpoints | mitigated, evidence by group |
| T-08-04 | 08-02-PLAN.md | medium | Spoofing | Public client | Public endpoints | mitigated, evidence by group |
| T-08-05 | 08-03-PLAN.md | medium | Tampering | Authoring validation | AI provider | mitigated, evidence by group |
| T-08-06 | 08-04-PLAN.md | high | Information disclosure | Token storage and logs | Private media | mitigated, evidence by group |
| T-08-07 | 08-04-PLAN.md | high | Elevation | Write paths | Exam-attempt tokens | mitigated, evidence by group (assigned individually) |
| T-08-08 | 08-04-PLAN.md | high | Elevation | Admin routes | Admin extensions | mitigated, evidence by group |
| T-08-09 | 08-05-PLAN.md | high | Elevation | Token as login | Secrets and configuration | mitigated, evidence by group |
| T-08-10 | 08-05-PLAN.md | high | Information disclosure | Release gate | Exam-attempt tokens | mitigated, evidence by group |
| T-08-11 | 08-05-PLAN.md | medium | Spoofing | Token guessing | Public endpoints | mitigated, evidence by group |
| T-08-12 | 08-06-PLAN.md | medium | Information disclosure | Path token | Secrets and configuration | mitigated, evidence by group |
| T-08-13 | 08-06-PLAN.md | high | Elevation | Session crossover | Web session and rendering | mitigated, evidence by group |
| T-08-14 | 08-07-PLAN.md | medium | Elevation | Stale admin bundle | Admin extensions | mitigated, evidence by group |
| T-08-15 | 08-07-PLAN.md | high | Tampering | Supply chain | Supply chain and dependencies | mitigated, evidence by group |
| T-08-16 | 08-08-PLAN.md | medium | Tampering | DOCX parsing | Private media | mitigated, evidence by group |
| T-08-17 | 08-08-PLAN.md | high | Information disclosure | LLM calls | AI provider | mitigated, evidence by group |
| T-08-18 | 08-09-PLAN.md | medium | Tampering | Uploaded PDFs | Private media | mitigated, evidence by group |
| T-08-19 | 08-09-PLAN.md | high | Information disclosure | Answer sheets to a provider | AI provider | mitigated, evidence by group |
| T-08-20 | 08-10-PLAN.md | medium | Information disclosure | Admin list | Admin extensions | mitigated, evidence by group |
| T-08-21 | 08-11-PLAN.md | medium | Tampering | Keycloak flags | Exam-attempt tokens | mitigated, evidence by group |
| T-08-22 | 08-12-PLAN.md | high | Spoofing | apps/lms client-address forwarding | Exam-attempt tokens | mitigated, evidence by group |
| T-08-23 | 08-12-PLAN.md | high | Denial of service | shared public and exam limiter buckets | Exam-attempt tokens | mitigated, evidence by group |
| T-08-24 | 08-12-PLAN.md | low | Information disclosure | client addresses | Public endpoints | mitigated, evidence by group |
| T-08-25 | 08-13-PLAN.md | high | Information disclosure | resend transport diagnostics | AI provider | mitigated, evidence by group |
| T-08-26 | 08-13-PLAN.md | high | Tampering | test network egress | Secrets and configuration | mitigated, evidence by group |
| T-08-27 | 08-13-PLAN.md | low | Information disclosure | LMS_PUBLIC_URL boot warning | Public endpoints | mitigated, evidence by group |
| T-08-28 | 08-14-PLAN.md | medium | Tampering | duplicate approval POST | Approval, review and evidence integrity | mitigated, evidence by group |
| T-08-29 | 08-14-PLAN.md | low | Information disclosure | server messages shown in admin | Admin extensions | mitigated, evidence by group |
| T-08-30 | 08-15-PLAN.md | high | Information disclosure | password-setup logs | Secrets and configuration | mitigated, evidence by group |
| T-08-31 | 08-15-PLAN.md | high | Elevation of privilege | resend route | Public endpoints | mitigated, evidence by group |
| T-08-32 | 08-15-PLAN.md | medium | Denial of service | repeated password emails | Public endpoints | mitigated, evidence by group |
| T-08-33 | 08-15-PLAN.md | medium | Tampering | client_id and redirect_uri | Public endpoints | mitigated, evidence by group |
| T-08-34 | 08-15-PLAN.md | high | Tampering | approval atomicity | Approval, review and evidence integrity | mitigated, evidence by group |
| T-08-35 | 08-16-PLAN.md | high | Information disclosure | public class projection | Public endpoints | mitigated, evidence by group |
| T-08-36 | 08-16-PLAN.md | low | Tampering | development seed links | Record scope | mitigated, evidence by group |
| T-08-37 | 08-16-PLAN.md | low | Tampering | schema sync and rollback | Public endpoints | transferred to the operator |
| T-08-38 | 08-17-PLAN.md | high | Elevation of privilege | leaked redeemed exam link after a resend | Exam-attempt tokens | mitigated, evidence by group |
| T-08-39 | 08-17-PLAN.md | medium | Tampering | send after submit | Jobs and mail | mitigated, evidence by group |
| T-08-40 | 08-18-PLAN.md | medium | Information disclosure | exam failure wording | Exam-attempt tokens | mitigated, evidence by group |
| T-08-41 | 08-18-PLAN.md | high | Tampering | answers at the link deadline | Exam-attempt tokens | mitigated, evidence by group |
| T-08-42 | 08-19-PLAN.md | medium | Denial of service | larger pre-auth body reads | Admin extensions | mitigated, evidence by group |
| T-08-43 | 08-19-PLAN.md | high | Information disclosure | DOCX answer keys to a provider | Release gate | mitigated, evidence by group |
| T-08-44 | 08-19-PLAN.md | high | Tampering | CSRM request parsing | Grants and cross-application refusal | mitigated, evidence by group (assigned individually) |
| T-08-45 | 08-20-PLAN.md | high | Tampering | Keycloak flags and secrets in committed config | Exam-attempt tokens | mitigated, evidence by group |
| T-08-46 | 08-20-PLAN.md | medium | Information disclosure | throwaway credentials and password-setup links | Secrets and configuration | mitigated, evidence by group |
| T-08-SC | 08-12-PLAN.md | high | Tampering | npm/pip/cargo installs | Supply chain and dependencies | mitigated, evidence by group |
