# Phase 2 batch amendment 1 — file coverage for plans 02-04 to 02-13

**Status: APPROVED 2026-10-23 by operator vanbui (all rows, and the off-surface companion edits as listed).** Prepared 2026-10-23 for workstream lms during execution of plan 02-07. Affected workstreams: **csrm, lms, iam**. Amends the approved batch in `docs/contract-gaps/lms-platform-packages-approval.md` (reviewed revision `0a484807`). Decisions D-01..D-30 and P2-01..P2-25 are unchanged; no content type, JDL or `specification.json` change beyond the approved records is proposed.

## Why execution stopped

The approved batch binds each task to an exact file list, and `scripts/lms/verify-phase2-contract-batch.mjs` refuses a task commit that touches a covered or contract-surface file outside that task's list. Its progress order is global and serial, so a plan cannot be skipped and recorded later.

Plan 02-07 (one Keycloak bearer for every application) cannot be implemented within its list. The authorization HTTP harness gives every test identity a static API bearer and injects `ctx.state.idamboxUser` directly. The `idambox-keycloak` strategy must refuse exactly that, so the harness has to change. The harness is covered by 02-16, so 02-07 may not touch it. The only alternative inside 02-07's files is to let the strategy trust a pre-set identity, which would be a test backdoor in production authentication, so it was rejected.

A read-only scan of 02-07..02-18 (verified by spot checks) found the same kind of gap in later plans. They are batched here so one decision covers the rest of the phase.

## Proposed coverage additions

Each row adds a file to a task's `<files>` list (and the plan's `files_modified`). The approved behaviour is unchanged; the rows only admit files that the approved behaviour already requires.

| Plan / task | File to admit | Why it is required | Record |
|---|---|---|---|
| 02-07 / 1 | `apps/backend/tests/helpers/strapi-http-harness.ts` (also in 02-16) | Lines 278–281 inject `idamboxUser` from `x-csrm-test-identity`; lines 937–946 and 1762–1778 send a static bearer. Test identities must instead present bearer credentials processed by an injected verifier and the normal active-user and application binding. API-token probes for unchanged plugin routes stay. | keycloak-transition |
| 02-07 / 1 | `apps/backend/tests/served-operations.integration.test.ts` (also in 02-13) | Lines 761, 784 and 796 require `content-api-token`; line 886 compares the generated route inventory with the tracked file. | keycloak-transition |
| 02-07 / 1 | `docs/references/served-operations.json` | Generated inventory records each route's `authStrategies`; the 88 changed settings must be regenerated. | keycloak-transition |
| 02-07 / 1 | `apps/backend/scripts/lms-benchmark/cli.mjs` (also in 02-16) | Line 193 describes runs as "full-access API token plus identity header"; the companion runtime no longer creates a static token. Recorded historical measurements are not edited. | keycloak-transition |
| 02-07 / 1 | `packages/web-auth/package.json` | The approved web-packages record lists the `./return-to` and `./proxy-refresh` subpath exports; the manifest is covered only by 02-04 Task 1, which can no longer be recorded. Until admitted, CSRM keeps a local copy of `return-to.ts` (differentially proved identical) and reaches `proxy-refresh` through the package root. | web-packages |
| 02-07 / 1 | `apps/csrm/src/lib/auth/return-to.ts` (also in 02-05) | Becomes a thin wrapper over `@idambox/web-auth/return-to` once that export exists, removing the duplicate. | web-packages |
| 02-08 / 1 | `apps/csrm/package.json`, `pnpm-lock.yaml` (both in 02-08 Task 2) | Task 1's tracer imports the design-tokens package from CSRM, which needs the workspace dependency and lockfile entry in Task 1. | web-packages |
| 02-09 / 1 | `packages/eslint-config/package.json` (02-03) | The approved record lists the `./semantic-styles` export and package lint wiring; the manifest is covered only by 02-03. | web-packages |
| 02-09 / 1 | `pnpm-lock.yaml` (02-09 Task 2) | Task 1 adds package-local Playwright and axe dev dependencies at the versions CSRM already uses. | web-packages |
| 02-13 / 1 | `apps/backend/tests/helpers/iam-live-keycloak-gate.ts`, `apps/backend/tests/helpers/iam-live-scim-gate.ts`, `apps/backend/tests/helpers/iam-process-runner.ts`, `apps/backend/tests/iam-database-invariants.integration.test.ts`, `apps/backend/tests/iam-keycloak-sync.integration.test.ts`, `apps/backend/tests/iam-scim-lifecycle.integration.test.ts`, `apps/backend/tests/iam-scim-patch.integration.test.ts`, `apps/backend/tests/iam-scim-routes.integration.test.ts`, `apps/backend/tests/iam-write-discipline.integration.test.ts` (all in 02-13 Task 2) | Task 1 removes the outbox UID and then compiles the whole test project; these nine files reference that UID (for example `iam-live-keycloak-gate.ts:357,384`), so Task 1 cannot compile without them. Alternative: move the UID removal into Task 2. | jobs, keycloak-transition |

### Not requiring approval (companion edits, off the contract surface)

These files are neither covered by any plan nor under a surface prefix, so they change in separate commits that each plan summary lists. They are named so the review is complete:

- 02-07: `apps/backend/tests/fixtures/authorization-matrix.ts`, `apps/backend/tests/authorization.integration.test.ts`, `apps/backend/tests/analyst-insight-routes.unit.test.ts`, `apps/backend/tests/request-attachments.integration.test.ts`, `apps/backend/tests/attachment-ai-input.integration.test.ts`, `apps/csrm/e2e/risk-curation.spec.ts`, `apps/backend/scripts/lms-benchmark/runtime.mjs` and `report.mjs`, `docker/midpoint/e2e/journey-access.mjs`, `journey-access.test.mjs`, `journey-runtime.mjs`, `journey.test.mjs`, and the transport prose in `docs/guides/getting-started.md`, `docs/configuration/configuration.md`, `docs/architecture/overview.md`, `docs/security/strapi-http-hardening.md` and `docs/security/web-headers.md`. Every authorization and record-scope assertion is kept; only credential plumbing and descriptions change.
- 02-05 (done): `apps/csrm/src/lib/api/transport/keycloak-token-client.ts` and three auth tests (see `02-05-SUMMARY.md`).

### Uncertain, to settle when the plan runs

- 02-08 Task 2 and 02-09 Task 2: package manifests must declare their full export maps and scripts in Task 1. That is the plan; if a later need appears it returns here.
- 02-17 Task 1: namespaced local writes and new S3 keys may need `apps/backend/src/platform/files/private-local-provider.ts` or S3 registration changes beyond the task list, depending on what 02-16 extracts.

## What the operator is asked to decide

1. **APPROVE** these coverage additions as written (or strike rows), and confirm that the off-surface companion edits listed above may proceed in separate commits.
2. On approval, the next session updates the four affected plans' file lists, the batch manifest's coverage, plan digests, baseline digests and the records' path lists, commits that as the amended batch, and asks for the reviewed revision and digest confirmation in one pass, as for the original batch. Execution then resumes at 02-07 Task 1.

Progress observations 1–10 already recorded stay valid and are not rewritten.

## Operator decision — APPROVED

- Operator: **vanbui**, 2026-10-23: "I have reviewed and I approve what's proposed in docs/contract-gaps/lms-platform-packages-amendment-1.md".
- Applied to plans 02-07, 02-08, 02-09 and 02-13, to the records `lms-platform-keycloak-transition.md` and `lms-platform-web-packages.md` (an "Amendment 1" path list each), and to the batch manifest (coverage, plan digests, record digests, one new baseline entry for `docs/references/served-operations.json`). The amended batch's reviewed revision and record digests are confirmed in `lms-platform-packages-approval.md`, "Amendment 1".

## Operator decision during 02-07 — core-router authentication

- Operator **vanbui**, 2026-10-23, choosing "Add strategy to all 5": CSRM's request service calls the `csrm-assessment-request` core-router actions (`findOne`, `create`, `update` on `/api/csrm-assessment-requests`), which never carried `content-api-token` and so are not among the record's 88 settings. Without the API token they would refuse CSRM. All five actions of that core router (`find`, `findOne`, `create`, `update`, `delete`) select `idambox-keycloak`, with their existing policies unchanged. The file is already in 02-07 Task 1's list. No other core router is called by a web application, so none changes.
- Refusal semantics settled in review: a request with no credential is unauthenticated (401). Any presented credential (a bearer that fails verification, a verified bearer without exactly one active application-bound IdamBox User, or a development identity the guarded bridge refuses) is refused by the strategy itself with the route application's FunctionAPI denial (403), which says nothing about why (ADR 0004), so no route relies on its policies to catch it. The authorization matrix's refusals keep their 403s; one SCIM-route assertion moves from 401 to 403 because a SCIM source token on a human route is now an unusable bearer rather than a failed API-token gate.
- Operator **vanbui**, 2026-10-23, choosing "Admit it now": `apps/backend/.env.example` is admitted as a 02-07 companion edit, limited to rewording the comment at line 136 that describes the retired `x-csrm-identity-token` header so that it describes the `Authorization` bearer. No variable, default or flag changes; tracked flags stay false. On execution the file proved to be covered by plan 02-16, so admitting it to 02-07 would need a further digest-bound review; the comment rewording is made in 02-16, which already edits that file, and the 02-07 summary records the deferral.
