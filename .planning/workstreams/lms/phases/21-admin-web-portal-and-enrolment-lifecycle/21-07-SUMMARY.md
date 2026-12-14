---
phase: 21-admin-web-portal-and-enrolment-lifecycle
plan: "07"
workstream: lms
status: complete
completed_tasks: [1, 2, 3]
host_verification: complete
implemented_tasks: [1, 2, 3]
task_3_status: complete
updated: 2026-12-07
---

# 21-07 execution record

Scope: plan 21-07 (Admin personas, navigation and Home; enrolment queue, detail and decision/contact forms; real journeys and the QA-07 fixture). It ran in a single-agent session with no separate executor. Shared-backend reconciliation: nothing on `main` touches `apps/backend` beyond this branch, so no merge was needed. No specification, schema, catalogue or JDL change: every operation used here was served by 21-02 to 21-06.

## Task 1: Admin personas, navigation and Home

- Personas. Administrator One (`lms.admin.one`, subject `…5e1a`) holds the explicit LMS Administrator Role only, with no class membership. Administrator Two (`lms.admin.two`, `…5e1b`) holds Administrator, Tutor (Class B, beside Tutor Analyst) and Parent (guardian of Student Two). The subjects are the same in the realm import, `development-fixture-subjects.ts`, the development seed and the LMS development bridge (`actors.ts`). Production has no chooser change and no default auth flag.
- The realm import gains the two users and nothing else (17 users). The cross-workstream midPoint journey digest pin (`docker/midpoint/e2e/journey-seed.test.mjs`) is re-pinned to the new realm digest, with a comment. It is an exact allowlist pin of the realm file, so this is the expected consequence of adding fixtures, not an identity-model change.
- `seed-lms-uat2-term.ts` is unchanged: its signer set is fixed and needs no Administrator.
- Navigation (`route-registry.ts`). A new `admin` group follows the person's own groups. Its Enrolments entry needs the exact `Admin:Enrolments` Function and the list read operation. Only pages that exist get entries: People, Classes, Timetable, Placement, Data and Audit join with their own plans. An Admin-only person gets Home and Enrolments, with no learner class list from birthright alone. Combined roles keep one Home and their Teach and Family entries before Admin. Current-item matching covers the queue and the detail.
- Home. Two independently streamed queues come first (UI21-02): `status=PENDING` and `contactPending=true`, each `page=1&pageSize=5` through the approved list read, each with its own server total and copy ("{n} pending enrolments", "{n} enrolments need family contact"), never added together. Each fails on its own. Without the enrolment read capability neither queue is applicable, and no request is issued.

## Task 2: enrolment queue, detail and decision/contact forms

- Typed service (`features/admin/enrolments/service.ts`): list, detail, eligible classes, approve, reject and record contact. Strict zod DTOs reject unknown fields. The detail must be the requested record. Each write needs its own exact operation before any request. The server's safe code selects the UI-SPEC copy (`WRITE_CONFLICTS`); anything else is treated as stale.
- Transport failures and 5xx responses give `uncertain`: the dialog stays open and "Retry this change" resends the exact body with the same `requestId`. A changed body gets a new `requestId`. Known 409s are never retried automatically.
- Approval. Destination radios start unselected. Class choices come only from the approved Admin class read (`Admin:Classes`), filtered to the stored campus and, when the application has them, its term and subject level; with none, the Class radio is disabled with the UI-SPEC copy, and there is no directory fallback. A waitlist approval names an Academic period and a Subject level chosen from the approved references read (`GET /admin/references`, also under `Admin:Classes`), preselected from stored values when present. Public applicants store neither (both are lifecycle fields), so stored values alone could never approve onto the waitlist. Without that read, or with no references, the Waitlist radio is disabled with an explanation. A family child with `childHasOwnEmail=false` gets the own-email copy and no approval control.
- Rejection takes the family-safe reason (trimmed, 1 to 500 characters, with a visible character count).
- The detail shows decision, lifecycle and contact as separate labels. A null lifecycle is "Placement needs review", with the review copy and no decision. Only a pending Applicant is decided here: later lifecycle controls and the password path belong to 21-08, and the legacy path is untouched.
- The persistent "Decision saved — family contact needed" panel lists each outstanding decision, oldest first, with summary, full reason and recipient. Each has its own "Record family contact" dialog:
  - Phone / In person / Email (Email requires a successful send reference);
  - centre-time date and time (DST-correct conversion, bounded by the decision time and now);
  - an outcome of 1 to 200 characters;
  - "Keep contact outstanding" records nothing.
- Queue page: Apply filters as a GET form of approved keys only, URL pagination, and "{start}–{end} of {total}" ranges. Detail links carry a validated internal return state; external or non-queue returns fall back to the queue.
- Routes and inventory: `/admin/enrolments` and `/admin/enrolments/[enrolmentId]` are registered in `e2e/route-inventory.ts` (new `admin` actor), named one by one in the Student accessibility classification and covered by `e2e/admin-enrolment-decisions.spec.ts`. That spec uses AxeBuilder and `inventoryGate()` and is in the real-backend `testMatch`.
- The loading boundary lives in a `(list)` route group, so the detail page answers a document 404 (not a streamed 200) for invalid, foreign and unknown ids. The Student matrix test's page walker now skips route-group segments.
- Contact time: the form takes minutes, so a contact entered in the decision's own minute is sent as the decision instant, never before it. The server's `CONTACT_TIME_INVALID` remains the authority.
- Harness:
  - `lms-journey-runtime.ts` adds Admin One and Two credentials and `prepareAdminEnrolments`. That creates a disposable campus and class (the development classes carry no campus) and two PENDING/APPLICANT applicants through the real `createApplicant` boundary, campus only, as the public form stores them.
  - `real-backend.ts` exposes it.
  - `e2e/fixtures.ts` gives the two new actors their class scope, which `next build` typechecks.

## Validation (targeted)

| Check | Result |
|---|---|
| LMS Vitest, Task 1 selection (navigation, dashboard, Admin Home, development adapter) | 86 passed, then navigation 65 passed after the Admin cases |
| LMS Vitest, Task 2 selection (`enrolments.test.tsx` 15, `admin-home.test.tsx` 5, route inventory, Student accessibility matrix) | passed |
| LMS Vitest, full suite (cheap, run after all edits) | 115 files, 1813 passed |
| `pnpm --dir apps/lms lint` (tsc and semantic-style checker) | clean (0 violations) |
| `next build` type check (includes `e2e/`) | passed |
| Backend build steps (grading build, maintenance-switch refusal, `tsc`, tests `tsc`) | passed |
| Host selection, 24 files, `IDAMBOX_SEED_LMS` unset: CSRM `authorization-matrix`, `lms-domain-{development-people,seeds,boot,reference-seed}`, `lms-effective-{grants,access}`, `lms-authorization-matrix`, `lms-record-scope`, `lms-endpoints-{academic,content,writing-tutor,writing-student,test-detail}`, `lms-membership`, `lms-tutor-{queue-filters,workspace}`, `lms-uat-{fixtures,scenario}` (integration and unit), `lms-uat2-term.unit`, `lms-admin-upgrade`, `seed-plan.unit` | 1762 tests: 1747 passed, 2 failed, 13 skipped (PostgreSQL cases) |
| The 2 failures (`lms-effective-access`, `lms-effective-grants`): environmental. Both create their own LMS catalogue or birthright probe and need no seeded LMS catalogue. Rerun with `IDAMBOX_SEED_LMS=false` | 3 passed, 0 failed |
| `node --test docker/midpoint/e2e/journey-seed.test.mjs` (realm digest re-pin) | 7 passed |
| Real-backend Playwright `admin-enrolment-decisions.spec.ts` (OIDC, `LMS_E2E_REAL_BACKEND=1`), desktop and mobile projects, `inventoryGate` at 320/375/768/1440 with axe | EdBright 2 passed; BProton 2 passed |

Run history on the real-backend spec (all fixed before the passing run):
- the build type check found `e2e/fixtures.ts` missing the new actors;
- Class A has no campus;
- applicants need lifecycle `APPLICANT` through the trusted path;
- a waitlist approval needs chosen references;
- a minute-precision contact time fell before the decision;
- a streamed 200 for not-found;
- the mobile navigation drawer.

Not reached, so not run:
- PostgreSQL gate: no backend `src` change in this plan (the seed is development-only and SQLite-booted).
- CSRM suites: nothing CSRM imports changed, and the CSRM matrix passed above.

Not run in full: the backend suite, the CSRM suites and the LMS E2E suite.

## Task 3: real decision and contact journeys, QA-07 fixture

Task 3 was delegated, then reviewed, corrected and host-verified by the orchestrator (host record below). 21-08 was not started. Local `main` has no backend commits absent from this checkout; network reconciliation was unavailable.

- QA-07 uses a transaction-bound `createApplicant` (campus only), the real policy-admitted `rejectAdminEnrolment` and `recordFamilyContact` services, and successful PHONE evidence. It never patches enrolment status. Preflight checks namespace ownership and actual function grants; transitions recheck record scope. The fixed Administrator One subject is verified. Entry and helpers retain exact development/local configuration gates. Completed reruns return the same sanitized id without new events; interrupted contact resumes an existing rejection.
- Integration coverage now expects all six scenarios to verify, asserts REJECTED lifecycle, no provisioned learner, empty pending contact list, one rejection/contact event each, stable reruns with identical storage, recovery after interruption between rejection and contact, and current-grant refusal even for completed fixture replay. Unit coverage explicitly refuses the rejection preflight/executor outside development before accessing storage.
- Real journey preparation supplies both Administrators, disposable campus/class references, a second campus/class, single applicants, two siblings with own emails and a third child without one, self, stale and retry targets. Family creation uses the real family service (and its trusted applicant transaction). Grant narrowing uses Document Service to invalidate effective access. No new chooser actors or production domain changes.
- Real-backend Playwright now adds Administrator Two CLASS approval, sibling guardian/consent counts, own-email UI/server refusal, second-campus option isolation and server refusal, self refusal, concurrent real-decision stale recovery, and unknown-outcome same-body retry after dropping only the response to a committed real server action. It checks unknown/malformed/foreign ids and revoked-grant direct URLs. Existing Administrator One WAITLIST/reject/phone-contact and audience refusals remain. No delivery claim: the unknown response is deliberately dropped; no email provider is called.
- Campus and Academic period queue options paginate the approved references read under `Admin:Classes`; Class options paginate the approved class read. Each capability/failure is independent, unsupported selected values retain a neutral label, and disabled lists preserve selected URL state. Apply filters remains a GET. Unit tests cover pagination, capability refusal, malformed pagination, rendered options and unavailable-filter preservation.
- Four-width axe/overflow gates remain in the real spec via `inventoryGate` (320/375/768/1440). Both themes still need host execution. The legacy approval/password path stays registered; retirement belongs to 21-08.

### Task 3 local validation

- Backend grading build and maintenance-switch refusal: passed.
- `pnpm --dir apps/backend exec tsc --pretty false` and `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false`: passed against the final edits.
- `pnpm --dir apps/backend exec node --test --test-reporter=tap --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-uat-fixtures.unit.test.js`: 2 passed against the final edits.
- Targeted LMS Vitest: 6 files, 263 passed (enrolments, navigation, dashboard view, Admin Home, route inventory, Student accessibility matrix).
- LMS typecheck and lint: passed, zero semantic style violations. Additional temporary TypeScript configuration includes all `e2e/**/*.ts`: passed.
- CSRM typecheck and LMS `api:check`: passed. No CSRM runtime or measured performance path changed: changes are LMS-only scripts, test fixtures and portal code. CSRM unit/E2E/performance are not reached; the requested CSRM authorization matrix is host-pending below.
- `node scripts/lms/check-phase4-contract.mjs --contract`: contract verified; 17 Phase 21 operations served and 32 pending. The initial invocation without a mode refused with usage; rerunning in `--contract` mode passed. `git diff --check`: clean.
- No backend integration, HTTP, Playwright, axe, production build or PostgreSQL socket-dependent run was attempted in this session. No full suite ran.

The staged checker explicitly leaves these operations pending (no completion claim):

```text
lms/admin-list-people
lms/admin-get-person
lms/admin-update-learner-profile
lms/admin-get-family
lms/admin-link-guardian
lms/admin-revoke-guardian
lms/admin-record-consent
lms/admin-grant-tutor
lms/admin-revoke-tutor
lms/admin-get-class
lms/admin-create-class
lms/admin-update-class
lms/admin-set-class-tutors
lms/admin-get-roster
lms/admin-generate-sessions
lms/admin-cancel-session
lms/admin-move-session
lms/admin-book-make-up
lms/admin-get-session-roll
lms/admin-correct-session-roll
lms/admin-list-placement-tests
lms/admin-list-placement-assignments
lms/admin-assign-placement
lms/admin-send-exam-link
lms/admin-revoke-placement
lms/admin-complete-placement
lms/admin-preview-import
lms/admin-get-import-preview
lms/admin-commit-import
lms/admin-export-roster
lms/admin-export-gradebook
lms/admin-export-results
```

### Pending host commands

Run from the repository root. First compile the final source/helpers:

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
```

Run the socket-dependent selection serially, with the seed flag unset:

```sh
env -u IDAMBOX_SEED_LMS pnpm --dir apps/backend exec node --test --test-reporter=tap --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-uat-fixtures.integration.test.js .tmp/tests-dist/tests/lms-admin-contact.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js
```

For the reached dual-dialect contact/lifecycle checks, repeat with the disposable PostgreSQL gate (operator supplies throwaway credentials; never a normal database):

```sh
export IAM_PG_GATE_DB=iam_pg_gate LMS_PG_GATE_DISPOSABLE_DATABASE=iam_pg_gate
# Export throwaway IAM_PG_GATE_USER and IAM_PG_GATE_PASSWORD before bringing up the profile.
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate up -d iam_pg_gate
env -u IDAMBOX_SEED_LMS LMS_PG_GATE_REQUIRED=true pnpm --dir apps/backend exec node --test --test-reporter=tap --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-admin-contact.integration.test.js .tmp/tests-dist/tests/lms-admin-lifecycle.integration.test.js
docker compose -f docker/docker-compose.yaml --profile iam-pg-gate rm -sf iam_pg_gate
```

With the fixture stand-in unset and no orphan server on port 3001, run both real-backend theme builds (the spec runs its four-width gates):

```sh
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/admin-enrolment-decisions.spec.ts --workers=1
env -u LMS_E2E_JOURNEY_FIXTURE LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/admin-enrolment-decisions.spec.ts --workers=1
```

Relevant existing navigation/family protocol regressions, supplementary to the real proof:

```sh
env -u LMS_E2E_REAL_BACKEND LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/navigation-polish.spec.ts e2e/family.spec.ts --workers=1
env -u LMS_E2E_REAL_BACKEND LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms exec playwright test e2e/navigation-polish.spec.ts e2e/family.spec.ts --workers=1
```

No served operation, schema or catalogue changed. No served-inventory regeneration or production-download probe is reached. Do not run the final all-49 `--complete` contract gate before 21-23.

The initial web selection had one failing accessible-label assertion (262 passed); the label and description association was corrected and the final selection passed all 263. No unresolved local failures. The extra E2E-inclusive TypeScript check used an ignored `.tmp/tsconfig-task-21-07-e2e.json` extending the application configuration, including all source/E2E files, excluding generated output, and disabling incremental output.

### Task 3 host verification (orchestrator)

Review corrections: the queue filter options read at most 20 pages (2,000 options) and otherwise show the filter as unavailable, instead of up to 100,000 sequential requests per render; the journey family children use the schema's `Y5` year level (the run refused `5` with `LMS_FIELD_INVALID`); the class approval selects the class through its combobox role, since the CLASS radio shares the "Class" name.

- Backend, compiled after all edits, serial, TAP, `IDAMBOX_SEED_LMS` unset: `lms-uat-fixtures.unit` + `lms-uat-fixtures.integration` + `lms-admin-contact.integration`: 27 tests, 26 passed, 0 failed, 1 skipped (the contact file's PostgreSQL case).
- Real-backend Playwright, `LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1`, journey fixture unset, `e2e/admin-enrolment-decisions.spec.ts` (both journeys, desktop and mobile projects, four-width `inventoryGate` inside): edbright 4 passed (the first journey in the run that found the locator; Administrator Two rerun 2/2 after the fix), bproton 4/4 passed in one run.
- LMS typecheck, lint (0 semantic style violations) and the enrolment feature Vitest file (17) passed after the cap.

Not reached, with reasons: the CSRM authorization matrix and the PostgreSQL gate (no route, policy, grant, catalogue or backend service/query changed; only the fixture script, test helpers and LMS portal code); CSRM unit, E2E and performance (no shared or measured path); the navigation and family protocol specs (no navigation or family web code changed). No suite ran in full. Simulated contact only: no mail provider is called.

## Next

21-07 is complete. Next: plan 21-08 (lifecycle controls and password-setup completion; it also retires the legacy approval and password path), via `/gsd-execute-phase 21 --ws lms`.
