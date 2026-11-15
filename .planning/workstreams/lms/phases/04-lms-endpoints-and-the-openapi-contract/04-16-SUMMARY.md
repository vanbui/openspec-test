# 04-16 summary: every operation, actor and contract projection over HTTP

**Status: COMPLETE 2026-11-09.** Tasks 1-2 are committed with progress observations 44-45. Task 1 runs under amendment 12, approved by operator vanbui (reviewed revision `06ea49e1`, recorded in `8d5fa125`). Task 2 runs under amendment 13, approved by operator vanbui (reviewed revision `5ac9df14`, recorded in `5f6de262`). The once-per-plan backend suite is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Complete the HTTP operation/actor matrix and strict drift inventory (amendment 12) | `629e7054` | 44 | matrix, contract, release-projection, writing-student and academic tests 736/736; contract controls 23/23; `--complete` 47 operations, 0 pending |
| 2. Prove transactional races, deep uploads and deletion mutation fixtures (amendment 13) | `7a5fceb3` | 45 | concurrency, matrix and contract HTTP tests 718: 717 pass, 0 fail, 1 skip (PostgreSQL gate); contract controls 30/30; `--complete` 47 operations, 0 pending; CSRM typecheck passes |

Task 1 results (amendment 12):

- `apps/backend/tests/lms-authorization-matrix.integration.test.ts` holds one literal table, `LMS_MATRIX_ROWS`: 47 ledger rows by 17 actors. The test first proves the table equals the ledger, then runs every row over real HTTP. It covers the positive role, the other Student, the unlinked Tutor, the dual Tutor and analyst on both clients, anonymous, a person with no LMS role, an inactive person, an invalid signature, an expired token, the LMS app disabled and a boot with the LMS seed off. Around every refusal it checks that no `api::` row count changes and that no private bytes appear.
- Row 47, the admin approval, is recorded separately: an admin JWT with no session gets 401, an admin without `admin::lms.enrolment.approve` gets 403, and a permitted admin succeeds. LMS bearer tokens never reach it. An unserved admin path answers with the admin router's plain-text 404, so the refusal helper skips the JSON envelope check only there.
- `apps/backend/tests/lms-endpoints-contract.integration.test.ts` proves that complete mode passes, that the mounted route table is exactly the 46 content routes plus the one admin route, that generated CRUD and legacy aliases are refused with no side effect, and that every served response validates against its OpenAPI schema.
- `scripts/lms/check-phase4-contract.mjs --complete` now parses the literal matrix with the TypeScript compiler, without evaluating it. It refuses a missing or extra row, and any row whose security, grant, scope or projection differs from the ledger or from the installed route.
- Schema validation found three defects in `apps/backend/src/lms/scope/projection.ts`, now fixed:
  - empty fields were served as null, where the approved schemas allow only a value or no field;
  - stored rubrics were served as JSON text instead of the parsed criterion list;
  - the Tutor safe-person `students` (class) and `student` (Tutor submission view) were missing from the response schemas. The Phase 3 projection table approves them and they have been served since 03-14.

  Amendment 12 adds both person fields to the ledger, the specification, `schemas.ts` and the CSRM generated types.
- Review correction: the first task prompt expected 401 for an invalid or expired token and 403 for a person with no LMS enrolment. The platform answers a presented but unresolvable credential with 403 (docs/adr/0004), and Student is an implicit birthright role. The matrix records the platform outcomes. No production behaviour changed.

Task 2 results (amendment 13):

- `apps/backend/tests/lms-endpoints-concurrency.integration.test.ts` runs on both engines over HTTP (PostgreSQL is gated). It covers six races:
  - attempt start, save and submit for one Student: one attempt, one submission, one grading and no duplicate events;
  - Tutor publish, edit and reset on one submission: serialized outcomes and one release event, and a stale feedback job cannot restore a reset;
  - materialisation and practice replay: mastery is applied once, and an altered replay conflicts;
  - public limiter budgets under concurrency;
  - concurrent admin approvals of one lead with an injected rollback: one user, one profile, one event, and no partial rows after a rollback;
  - a membership change racing a write: no write by a non-member.
- The rollback is injected before the approval's audit insert. A fault after the event row is stored is recovered as a dedupe winner by design, so it cannot prove a rollback.
- Deep fixtures in the contract test cover:
  - upload chains that are reachable only through the full parent chain;
  - nested marks and answers projected per schema;
  - forged parent ids refused with no side effect;
  - list counts that exclude foreign rows;
  - edits after release refused.
- `scripts/lms/check-phase4-contract.test.mjs` adds seven complete-mode mutation controls. Each of these makes complete mode throw: removing a served route, removing or renaming a FunctionAPI, removing the bearer strategy, removing the `auth: false` declaration, removing a matrix row, and removing a row's projection.
- Amendment 13: a Student's released own submission, nested in homework list, detail and feed responses (rows 11-13), carries the release fields that the approved record allows. Those three schemas admitted only the draft shape. Their nested `submissions` items now accept either the draft or the released shape, as rows 17-18 already do. Only the specification, `schemas.ts` and the CSRM generated types changed; no production code changed.

Known failure outside this workstream: `scripts/lms/verify-visual-evidence.test.mjs` still fails because the CSRM demo commit `80a1fa7b` changed `apps/csrm/next.config.ts`. It is not an LMS change.

## Backend suite: PASS

`pnpm --dir apps/backend test` at `8e4e5543` (macOS): 4,666 tests, 4,621 pass, **0 fail**, 45 skipped (PostgreSQL-gated and POSIX-only), 6,018 s. The CSRM authorization matrix passes unchanged. 04-16 changed one CSRM file, the generated `schema.d.ts`, with the additive declarations approved in amendments 12 and 13.

Evidence limits: PostgreSQL cases are gated and were skipped on this host. Mandatory PostgreSQL proof belongs to 04-17 Task 1. Keycloak, provider and mail transports are local fakes.
