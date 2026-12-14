---
phase: 15-fix-what-is-there-gap-closure
plan: P2-05
requirements: [QA-07]
status: complete_with_blocker
---

# 15-P2-05 summary: development-only UAT fixture runner

## What changed

`apps/backend/scripts/lms-uat-fixtures/` (CLI, gates, runner, scenarios, local transports, report) and the `lms:uat-fixtures` package script. Tests: `tests/lms-uat-fixtures.unit.test.ts`, `tests/lms-uat-fixtures.integration.test.ts`. No production module, route, policy, grant, content type, specification or JDL changed.

- **Gates.** The CLI and every exported helper refuse unless `NODE_ENV=development`, `IDAMBOX_SEED_LMS=true` and LMS is enabled. They also require a local configuration (SQLite, Keycloak provisioning and verification explicitly `false`, telemetry off, the stub mailer) before any runtime loads. The CLI accepts only an isolated database under `.tmp/lms-uat/`, refuses a second concurrent run with a lock file, and never runs from startup.
- **Real services, real admission.** Each transition runs through the same function-API and record-scope policies the routes use, as the seeded Student One and Tutor and an explicitly selected administrator whose admin permissions are checked. Writing uses `serveStudentWriting` (create, save, submit) and the Tutor transitions (mark, publish, reset). The advisory draft is requested through the real feedback request and completed by the deterministic provider on the normal job path. Enrolment uses `createPendingEnrolment` and `approveEnrolment`. The exam link uses `createAssignments` and `issueExamLink` with a local mailer. Each scenario ends with authorised reads, including a Student read that proves unpublished work is absent.
- **Reruns.** Runner-owned records are named `lms-uat-fixtures:v1:<scenario>`. A completed scenario is verified and not redone; foreign or conflicting state stops the whole selection with no writes; an issued exam token is never regenerated (`issued-link-unrecoverable` when only its hash remains). Reports carry scenario, status, code and document IDs only.

## Results

Five of six scenarios verify: published writing, unpublished advisory draft, reset writing, approved enrolment, exam link.

**Rejected enrolment is blocked** (`FIXTURE_REJECTION_SERVICE_UNAVAILABLE`, exit 1). The backend has no rejection action. `REJECTED` is in the enrolment schema, but the domain rule (`src/lms/model/people.ts`) forbids setting it outside the approval action, and that action only approves. Creating the state would mean adding a rejection service, which is enrolment-lifecycle work for Phase 23 (Admin web portal and enrolment lifecycle). QA-07 is therefore met for five of six states, with this one blocked on Phase 23.

## Fixes made while verifying

- Runner-owned modules now carry `orderIndex: 9000` (the field is required, and a high value sorts them after authored modules).
- Approval passes `body: { data: {} }`, as its request schema requires.
- The advisory scenario no longer requires its own `runOne` to win the job claim: another local worker may claim it. It waits (bounded) for the linked job's terminal state and proves that.
- The integration test sets the development environment the gates read, including the development identity bridge settings under which the seeded people carry their fixed subjects, and resolves `dist` from the right directory. The unit test's mail message includes `html`.

## Validation (targeted)

| Check | Result |
|---|---|
| Backend build steps of the `test` script (grading build, maintenance-switch refusal, `tsc`, tests `tsc`) | Pass |
| `lms-uat-fixtures.unit.test.js`, `lms-uat-fixtures.integration.test.js` | 6/6 passed |

**Substitution:** the plan also listed the writing, feedback-completion, enrolment and exam-link service tests. No production module changed, so no other test imports a changed file (`SingleAgentPrompt.md` "Validation scope", rule 1). They were not run. Authorization matrix, served operations, CSRM and performance: not reached.
