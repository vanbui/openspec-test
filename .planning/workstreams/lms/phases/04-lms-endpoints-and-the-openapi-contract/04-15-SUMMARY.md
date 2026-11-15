# 04-15 summary: admin enrolment approval and create-only identity

**Status: COMPLETE 2026-11-08.** Tasks 1-2 are committed with progress observations 42-43. Task 1 runs under amendment 11, approved by operator vanbui (reviewed revision `a2c6e909`, recorded in `38829500`). The once-per-plan backend suite is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Register a separately authenticated admin approval action (amendment 11) | `74e21e88` | 42 | approval HTTP 24 pass, 0 fail, 1 skip; related backend tests 189 pass, 0 fail, 4 skips; contract check 23/23 |
| 2. Provision approved enrolments through a create-only identity intent | `1c364145` | 43 | approval, Keycloak, identity write, invariants and boot tests 155 pass, 0 fail, 4 skips; contract check 23/23 |

Task 1 results (amendment 11):

- The admin action `admin::lms.enrolment.approve` is declared with pluginName `admin` from the synchronous `register()` lifecycle, so the admin bootstrap's cleanup of stored grants for unknown actions keeps existing grants. A test proves a stored grant survives `cleanPermissionsInDatabase()`.
- `POST /admin/lms/enrolments/:enrolmentId/approve` (ledger row 47) is an admin-type route with the LMS app gate, `admin::isAuthenticatedAdmin` and `admin::hasPermissions` for that action. Its handler `directApprovalHandler` refuses a request with no admin session. If the action failed to register, bootstrap throws and the route is never served (fail closed).
- `approveEnrolment` locks the lead row, returns an already APPROVED lead unchanged, and changes PENDING to APPROVED only through a private transition capability that the people guard and a new database lifecycle guard accept. It creates the ENROL learner profile and one event (dedupe key `enrolment:<id>:APPROVED`).
- The shared contract check now accepts a router prefix and a named handler. Its complete-mode test now checks the current pending state, and a snapshot with the admin route removed must report one pending row.

Task 2 results:

- An approval creates the IdamBox user through the identity write boundary with the exact intent: username and email from the lead, display name, active status, `protected: false`. No role or identity-source field is set, and the intent cannot create any other user.
- If the email or username already exists locally or in Keycloak (409), the approval stops with 409 `LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED`. Nobody is adopted, updated or linked.
- `provisionNewIdamboxUser` asks Keycloak only to create a new account, never to look one up or update it. Provisioning stays off in committed config.
- If Keycloak creates the account and the local save then fails, all local changes roll back and the server logs one restricted `LMS_ENROLMENT_RECONCILIATION_REQUIRED` entry with the remote subject and lead id. A retry meets the remote account and returns the same 409 for an admin to resolve.
- Review correction: the first task prompt asked for two behaviours the record does not contain (no second remote call on a reconciliation retry, and a blanket refusal of manual user creation). Both were withdrawn and the task re-ran against the record alone.
- `src/iam/identity/write-context.ts` and `src/lms/enrolment/approve.ts` now import each other. It compiles and works at runtime, but it is a two-way link between the identity and LMS modules; a later phase could move the enrolment intent behind a registration hook.

Known failure outside this workstream: `scripts/lms/verify-visual-evidence.test.mjs` still fails because the CSRM demo commit `80a1fa7b` changed `apps/csrm/next.config.ts`. It is not an LMS change and was not altered.

Planning repair: the 04-14 close commit `98905c3f` emptied `.planning/workstreams/lms/ROADMAP.md`. This close restores it from `98905c3f^` and ticks 04-14 and 04-15.

## Backend suite: PASS

`pnpm --dir apps/backend test` at `165b9bac` (macOS): 3,948 tests, 3,904 pass, **0 fail**, 44 skipped (PostgreSQL-gated and POSIX-only), 5,838 s. The CSRM authorization matrix passes unchanged; 04-15 changed no CSRM file.

Evidence limits: PostgreSQL cases are gated and were skipped on this host, including the PostgreSQL lead row lock. Keycloak cases use a local fake; no real Keycloak was contacted.
