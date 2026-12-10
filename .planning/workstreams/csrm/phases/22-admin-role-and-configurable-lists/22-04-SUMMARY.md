---
phase: 22-admin-role-and-configurable-lists
plan: 04
subsystem: backend, contract, e2e
status: complete
tags: [strapi, authorization, catalogue, admin-role, matrix, specification, keycloak-fixture, playwright, gate]

requires:
  - phase: 22-03
    provides: "PHASE22_CONTRACT_DELTA (empty), phase22-contract-before.json, withoutPhase22Specification and withoutPhase22Catalogue"
  - phase: 17.1
    provides: "seedClaimedFixturePersona, the fixed Keycloak subjects and the realm users (d7bd49f76)"
provides:
  - "role.admin in both catalogue copies; the 24 reference writes in four Admin-only manage Functions; the reads granted to the human Security Analyst and the Admin"
  - "csrm-authorization.ts: requireAdministrationReadScope (human Security Analyst or Admin), requireAdminScope (Admin only), ADMIN_ONLY_OPERATIONS mirrored in /v1/me/access"
  - "the harness admin identity and the matrix's eighth caller, with humanAnalystOrAdmin and adminOnly helpers and Admin provenance"
  - "the Admin development persona Avery Quinn (avery.quinn@idambox.com, subject …5e05) in Strapi, the realm import, the README and strapi-api.ts (Admin)"
  - "Playwright specs that write reference data as the Admin through the API"
  - "PHASE_22_P22E1_GATE and the moved PHASE_22_GATE"
affects: [22-05, 22-10, 22-11, 22-16, 22-17, 22-18, 22-25, 22-29, iam, lms, demo]

actuals:
  tokens: 120400
  tasks: 4
  commits: 13

tech-stack:
  added: []
  patterns:
    - "Two policy scopes: a read scope any human Security Analyst or Admin passes, and an Admin-only scope"
    - "Admin API seeding in Playwright: reference writes through strapiRequest (JSON) or a spec-local multipart helper, reads in the browser"

key-files:
  created:
    - apps/backend/tests/administration-admin-role.integration.test.ts
    - apps/backend/tests/admin-persona-seed.integration.test.ts
  modified:
    - docs/references/idambox-csrm-role-function-api-catalogue.json
    - apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json
    - docs/references/served-operations.json
    - docs/references/specification.json
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/backend/src/policies/csrm-authorization.ts
    - apps/backend/src/api/csrm-current-user/services/effective-access.ts
    - apps/backend/src/api/csrm-administration/routes/csrm-administration.ts
    - apps/backend/src/api/csrm-administration/routes/reference-usage.ts
    - apps/backend/src/bootstrap/seed-assessment-navigation-lifecycle.ts
    - apps/backend/src/keycloak/development-fixture-subjects.ts
    - docker/keycloak/import/idambox-realm.json
    - docker/README.md
    - docker/midpoint/e2e/journey-seed.test.mjs
    - docker/showcase/personas.json
    - docker/showcase/tests/lib.test.mjs
    - apps/csrm/e2e/showcase/02-assessment.spec.ts
    - apps/csrm/e2e/helpers/strapi-api.ts
    - apps/csrm/e2e/helpers/response-journey.ts
    - apps/csrm/e2e/administration-workflow.spec.ts
    - apps/csrm/e2e/exports-and-imports.spec.ts
    - apps/csrm/e2e/ai-context-provenance.spec.ts
    - apps/csrm/e2e/risk-curation.spec.ts
    - apps/csrm/e2e/risk-register-workflow.spec.ts
    - .planning/workstreams/csrm/phases/22-admin-role-and-configurable-lists/22-gate-static.sh
    - .planning/workstreams/csrm/phases/22-admin-role-and-configurable-lists/22-PLAN-CHECK.md

key-decisions:
  - "Design note 21 names the four manage Function ids, because 22-03's removal test requires the note to name every delta functionId (pending the pilot)"
  - "Bob's HTTP refusal reads the generic Policy Failed body; his refusal sentence is read through policyRefusal (pending the pilot)"
  - "The Admin persona's role is written through seedClaimedFixturePersona's new roles parameter on its create and its unclaimed update (pending the pilot)"
  - "The Playwright test titles that carry @journey keep their words even where they name Bob; the other titles naming Bob writing are reworded (pending the pilot)"

requirements-completed: [ADMIN-07]

duration: 400min
completed: 2026-12-06
---

# Phase 22 Plan 04: The Admin role, its persona and Admin API seeding Summary

**The Admin role now owns the 24 reference writes, and the human Security Analyst and the Admin share the reference reads. Every route in the authorization matrix states the Admin's outcome. The specification names the Admin. Avery Quinn is the Admin persona, with her Keycloak fixture. The Playwright specs make their reference writes as her through the API. The full Playwright run is green against the empty allow-list. The frozen gate carries P22-E1's one amendment and the two helper pins.**

## Performance

- **Duration:** about 400 minutes across two sessions. Most of it was background verify runs: the three Strapi verifies took about 13 to 20 minutes each, and the full Playwright run 54.5 minutes.
- **Completed:** 2026-12-06
- **Tasks:** 4 of 4
- **Files:** 2 created and 46 modified in the task commits. The 22-04 diff since `6afbd91c7` is 48 files.

## Accomplishments

- **Task 1: the catalogue and the policy (D-02, D-06, D-27; G-B5).**
  - `role.admin` is in both byte-identical catalogue copies. The eight Administration Functions are re-granted: the reads go to both roles under their built ids, and the 24 writes move into four Admin-only manage Functions (`function.administration.{risk_types,controls,information_systems,information_assets}_manage_api`).
  - The policy splits into `requireAdministrationReadScope` (human Security Analyst or Admin; it refuses with "CSRM reference data requires a human Security Analyst or the Admin role.") and `requireAdminScope` (Admin only). The picker's Administration list query uses the read scope.
  - `ADMIN_ONLY_OPERATIONS` is mirrored in `/v1/me/access`, and `served-operations.json` is regenerated.
  - The harness has an `admin` identity and an `addRoleToUser` helper.
  - The P22-E1 item 1 showcase changes landed in the same GREEN commit: demo's Dana Ortiz (…5e22, holding only `Admin`) in `personas.json` and `lib.test.mjs`, and showcase `02-assessment.spec.ts` creating its Information Asset as her.
- **Task 2: the matrix's eighth caller (D-26, D-27).**
  - The matrix states an `admin` outcome on every row. `humanAnalystOrAdmin` and `adminOnly` express the split, and the inline expectations give the Admin the `other` requestor's value on the 46 Requestor-birthright rows.
  - The human-only literal moves from 74 to 66.
  - `matrix-provenance.ts` accepts `identities.admin` citations. Every Admin outcome matched the policy, so there is nothing for the pilot. The Admin's successes are proven in `administration-admin-role.integration.test.ts`, which also checks:
    - the Phase 21 refusals, against Jane's responses;
    - the assignee and peer-approver refusals (409);
    - another person's request, read as the otherRequestor reads it;
    - `/v1/me/access` for the Admin and for Bob;
    - the Admin's Requestor birthright (D-05).
- **Task 3: the wording (D-02, D-06).**
  - 16 reference operations are reworded in place in `specification.json` (template and error report "Admin only"; export and Used in "human Security Analyst or Admin"). The edit was textual, so the file's mixed indentation is kept byte for byte.
  - They are imaged whole in `phase22-contract-before.json`, which now holds 21 specification images, and the web schema is regenerated.
  - The `PHASE22_REFERENCE_WORDING` test pins the words.
- **Task 3: the persona (D-26; ruling 22).**
  - Strapi seeds `ADMIN_PERSONA` (Avery Quinn) after Morgan's, holding exactly the Admin role, through `seedClaimedFixturePersona(…, roles)`.
  - She has her fixed subject (…5e05), her realm user after morgan.lee (15 users), her README rows, and `  Admin: 'avery.quinn@idambox.com',` in `strapi-api.ts`, which is the only change to that file (its pin is `49710d29…`, the expected value).
  - lms's realm count moves to 15. iam's digest is re-pinned to `63c1feb9ef6368533595cd9f04d182fff78468b879c009b717e5c61ddfbb3f19` after the drift proof (below).
- **Task 4: Admin API seeding (rulings 23 to 25; E-B3).**
  - `createInternetFacingSystem(bob, name)` keeps its signature and posts `{ name, description, internetFacing: true }` as the Admin, expecting 201. `risk-owner-journey.spec.ts` is byte-identical.
  - In the five specs, every reference create, edit, import preview, confirmation and error report is now the Admin's call. Each call asserts the server facts the UI step asserted: the status, the summary counts, the preview's states and ignored columns, the notes, the error report's file name, byte order mark, row count and rows, the 422 `IMPORT_ENCODING_WINDOWS_1252` and the 409 `IMPORT_DECISION_MISSING`.
  - Bob still opens the forms and the import, uses the control picker and the owner search, and reads every record in the browser.
  - The multipart helper (`adminImportCall`) is spec-local in `exports-and-imports.spec.ts` and `administration-workflow.spec.ts`, and sends only `x-csrm-dev-identity`.
  - No changed spec or helper clicks a reference Create or Confirm import, and `administration-workflow.spec.ts` clicks no Save changes.
- **Task 4: the notices, the P22-E1 amendment and the pins.**
  - iam's, lms's and demo's `STATE.md` each open `## Current Position` with the dated P22-E1 notice. The change adds lines only.
  - The gate's `protected-paths` and `showcase` groups are amended with their two `# P22-E1 ` lines.
  - The two helper pins are written, and `PHASE_22_GATE` and `PHASE_22_P22E1_GATE` are recorded.

### Realm drift since d7bd49f76 (P22-E1 item 4)

`git diff -U0 d7bd49f76 HEAD -- docker/keycloak/import/idambox-realm.json` holds 105 changed lines. Sorted, they equal the union of three diffs, so the drift proof printed `DRIFT_PROVEN`:
- **lms `2cc21984b`** (2026-11-18, "apply approved amendment 2"): 3 lines, adding `http://localhost:3001/sign-in` to the lms client's redirect URIs.
- **lms `45ebba53b`** (2026-11-28, "parents, families and consent"): 85 lines, adding five users: `lms.student.year2`, `lms.student.year11`, `lms.tutor.two`, `lms.parent` and `lms.student.new`.
- **csrm `38eccd377`** (this plan): 17 lines, adding the avery.quinn block.

`git log d7bd49f76..de1b9bdc -- <realm>` lists exactly `2cc21984b` and `45ebba53b`. iam's pin was therefore already stale at csrm's base (`69e5b806…` computed, `37f2b72f…` pinned). The re-pin's two dated comment lines say so. `journey-seed.test.mjs` passes 7/7.

### The notices (P22-E1 item 4)

The same notice opens `## Current Position` in the three files, above Phase 17's notice in iam and demo, and above lms's phase line. Its opening sentence is dated 2026-12-06. Its seven bullets follow the plan: the six other-workstream files, the Administration writes moving to the Admin, `field_suggestions_api` losing `role.requestor` (22-29), the agent's grants withdrawn (22-16), the role-change middleware inside iam's provisioning transaction (22-11), 22-11's C-W3 guard, and the demo Admin persona. Commit `abe85da12` changes only those three files and adds 27 lines.

### The gate pins

| Pin | File | SHA-256 |
| --- | --- | --- |
| OWNPIN (P22-E1) | `docker/showcase/personas.json` | `b3ed7526496ee8e6da6ea2da6473c55c46cf554f1969ca705d3f5de667052641` |
| OWNPIN (P22-E1) | `docker/showcase/tests/lib.test.mjs` | `ad08cee6a0a8acde9ba8e459ac8bdca9b87795042d30c2e0c9ecb3c24f7193af` |
| OWNPIN (P22-E1) | `apps/csrm/e2e/showcase/02-assessment.spec.ts` | `696c56835ee9127049dbe081bd2d4010253a9d9cf85af619f71aafb6eccd6e93` |
| helper (ruling 23) | `apps/csrm/e2e/helpers/response-journey.ts` | `be8aaeabf8b6f372fcb7e023fb940cd206557fa80c5cff1d6d6fbf27b078b59e` |
| helper (ruling 23) | `apps/csrm/e2e/helpers/strapi-api.ts` | `49710d29d6bc5c130a8d5316a0ab82285096ddc59a0323be4f92c633fef8abd6` |

- `PHASE_22_P22E1_GATE=1bad3b51d218cad62fdc36059d1da76a3c326979`
- `PHASE_22_GATE=fc5bbafd48a97bf9c8977ed3927efd84c2426919` (previously `de1b9bdc29aa0891a60505c26d75258047ac9b45`)

Before the amendment was committed, both amended groups passed at HEAD and failed against the base (`GATE_STATIC protected-paths`, `GATE_STATIC showcase`). The verify proved it again: no `PIN_DISAGREES`, `P22E1_GROUP` or `NOTICE_MISSING`.

## Task Commits

1. **Task 1: the reference writes to the Admin**: `91fdb1502` (test, RED), `52c78d14b` (feat, GREEN)
2. **Task 2: the Admin's outcome on every route**: `035d1face` (test, RED), `144ff6444` (feat, GREEN)
3. **Task 3: the wording and the persona**: `3a275782a` (test, RED), `2bbf70c3b` (feat, GREEN, wording), `38eccd377` (feat, GREEN, persona)
4. **Task 4: the specs, notices, amendment and pins**:
   - `5beb56b74` (test, the specs);
   - `abe85da12` (docs, the notices);
   - `1bad3b51d` (chore, the P22-E1 amendment);
   - `fc5bbafd4` (chore, the helper pins);
   - `661409e92` (docs, PHASE_22_P22E1_GATE and PHASE_22_GATE).

The REDs:
- **Task 1:** the RED runs hung at the expected refusals and timed out (`t1-red.log`, `t1-red2.log`). The new tests' first assertions failed before the policy split.
- **Task 2:** the RED failed at the tests' tsc with 122 errors (`t2-red-tsc.log`): the matrix had no `admin` key and no Admin helpers.
- **Task 3:** the persona test failed 5 and passed 2 (`t3-red-persona.log`), and `PHASE22_REFERENCE_WORDING` failed (`t3-red-wording.log`).

## Verification

| Verify | Recorded exit | Targeted | Guards / other |
| --- | --- | --- | --- |
| Task 1 | `EXIT=0` | 687 tests: 687 passed, 0 failed, 0 skipped | guards 2,042: 2,030 passed, 0 failed, 12 skipped; showcase static 17/17 |
| Task 2 | `EXIT=0` | 368 tests: 368 passed, 0 failed, 0 skipped | guards 2,047: 2,035 passed, 0 failed, 12 skipped |
| Task 3 | `EXIT=0` | 175 tests: 172 passed, 0 failed, 3 skipped (PostgreSQL gates not configured) | journey-seed 7/7; web vitest 766/766; `api:check`, web typecheck and style check passed; guards 2,048: 2,036 passed, 0 failed, 12 skipped |
| Task 4 | `EXIT=0` | the static and pin checks, form 17 (22), the P22-E1 groups and the notices | full Playwright run, both projects: `E2E expected=381 unexpected=0 flaky=0 skipped=40 allowed=0 listed=0` (54.5 minutes); 18 `ROUTE_BYTES` lines, no `HEADROOM_FAIL` |

Every verify started with the listener probe printing nothing, and nothing listens on 1337 or 3000 afterwards. Logs are under `/private/tmp/claude-501/s/247669947511/scratchpad/worker22/exec04/` (`verify-t1.log` to `verify-t4.log`).

Before the full run, Task 4's changed specs and `risk-owner-journey.spec.ts` ran alone in both projects with the dev servers stopped. The first run (`t4-specs-run1.log`) had 48 passed and 1 failed. After the failure was fixed in the spec (deviation 2), `administration-workflow` passed 6 of 6 (`t4-specs-run2.log`).

**Form 14 (22) routes, measured by the full run (bytes of delivered JS):**

| Route | Actor | Bytes |
| --- | --- | --- |
| `/app` | Requestor | 239,974 |
| `/app` | Security Analyst | 239,974 |
| `/app/requests` | Requestor | 272,434 |
| `/app/requests/{documentId}` | Requestor | 283,391 |
| `/app/review/assessments/{documentId}` | Security Analyst | 414,053 |
| `/app/review/assessments/{documentId}/risks` | Security Analyst | 300,297 |
| `/app/risks` | Security Analyst | 285,983 |
| `/app/risks/{documentId}` | Security Analyst | 274,185 |
| `/app/reports/risk-exposure` | Security Analyst | 276,204 |
| `/app/assessments/{documentId}` | Requestor | 284,894 |
| `/app/my-risks` | Secondary Requestor | 279,396 |
| `/app/my-risks/{documentId}` | Secondary Requestor | 286,199 |
| `/app/risks?display=heat-map` | Security Analyst | 285,983 |
| `/app/reports/cycle-times` | Security Analyst | 276,204 |
| `/app/reports/{reportKey}/records` | Security Analyst | 269,126 |
| `/app/reports/risk-trend` | Security Analyst | 276,204 |
| `/app/reports/ai-assistance` | Security Analyst | 276,204 |
| `/app/reports` | Security Analyst | 267,226 |

Other checks:
- Bearer stays 129, and both digests (`e8435422…`, `e35454762…`) are unchanged.
- The seven closed deltas and their fixtures are unchanged since the base.
- `accessibility.spec.ts`, `production-hardening.spec.ts`, `design-system-conformance.spec.ts`, `risk-owner-journey.spec.ts`, `request-pick-up.spec.ts`, `navigation.ts`, `persona-sign-in.ts`, `requests.ts` and `playwright.config.ts` are unchanged since the base.

## Deviations from Plan

1. **[Rule 3 - the plan's own tests] Earlier pins read through the 22 strip.** The 19-14 role-scope pin and the SCIM digest needed the 22 strip to run before the role images' application and birthright metadata are stripped. The digest itself did not move.
2. **[Rule 1 - test bug] The Admin's Control lookup sent a selector query.** `?q=…&pageSize=100` with no `sort` is a selector query (`selector-query.ts`), so it reached the analysts' bare picker, which the Admin does not hold, and got 403. The lookup now names `sort=controlNumber:asc`, which makes it the Administration list query.
3. **[Rule 1] Missed analyst writes.** The race requests and the CSV-03 actor in `administration.integration`, and the fixture in `exports.integration`, were refused once the writes moved. They now write as the Admin.
4. **`response-journey.ts` changes beyond the function body.** It gains the import of `strapiRequest`, and one header sentence that had said "nothing here calls Strapi directly" is corrected. Both are needed for the body the plan prescribes, and both are inside the pinned hash.

## Executor decisions pending the pilot's confirmation

1. Design note 21 is extended with the four manage Function ids, because 22-03's removal test requires the note to name every delta functionId.
2. The generic Admin-only refusal sentence is proven through a stand-in operation, `GET:/api/v1/administration_stand_in`, in the policy unit test.
3. The served-operations import test's roles are `["role.admin"]`, and its title is "…granted to the Admin role only (D-06; 22-04)".
4. Over HTTP, Bob's refusal is the generic "Policy Failed" body, so the gate's sentence is read through `policyRefusal`.
5. The harness gains `addRoleToUser`, alongside `removeRoleFromUser`.
6. The rewording is limited to the 16 operations, each edited in place within its own operation.
7. `role.admin` is placed after the existing csrm roles in both catalogue copies.
8. The Admin's matrix provenance cites tests in the administration files, and the Admin birthright test is cited for the request create and the three "my" exports.
9. Records 1 and 2 gain the admin row.
10. The SCIM strip order puts the 22 strip before the metadata strip (deviation 1).
11. `seedClaimedFixturePersona` takes a `roles` parameter (none by default) and writes it on create and on the unclaimed update.
12. The test titles that carry `@journey` keep their words, including "Bob confirms a five-way preview…". The other titles that named Bob writing are reworded.
13. The risk-register picker proof creates its 26 systems with 26 JSON calls as the Admin, not a multipart import, so that spec needs no multipart helper.
14. Some browser steps can only be checked by Strapi: the import review's ignored-columns alert, the Windows-1252 refusal copy and the similar-name decision gate. Each is now the Admin's API assertion of the same server fact, and 22-18 restores them in the browser.

## Issues Encountered

- Chained `sleep` commands are blocked in this shell, so waits poll the log with an `until` loop.
- zsh does not word-split unquoted variables, so the OWNPIN values were passed to the amendment script explicitly.

## Next Phase Readiness

- **22-17** adds the Admin to `SignInPersona` (`persona-sign-in.ts`) and re-amends its pin. The `Admin` key in `strapi-api.ts` is the only key it needs.
- **22-18** deletes the two spec-local `adminImportCall` helpers and restores the import journeys as the Admin in the browser. It also changes `accessibility.spec.ts`, `production-hardening.spec.ts` and `design-system-conformance.spec.ts` (ruling 24).
- **Every later pin-only check** reads `PHASE_22_P22E1_GATE` (the widened pin-only rule).
- **demo** should re-run the showcase after integrating; its changes were checked statically only.

## Self-Check: PASSED

- Created files exist: `apps/backend/tests/administration-admin-role.integration.test.ts` and `apps/backend/tests/admin-persona-seed.integration.test.ts`.
- All 13 commits exist on `csrm`: `91fdb1502`, `52c78d14b`, `035d1face`, `144ff6444`, `3a275782a`, `2bbf70c3b`, `38eccd377`, `5beb56b74`, `abe85da12`, `1bad3b51d`, `fc5bbafd4`, `661409e92`, and this summary's commit.
- `PHASE_22_GATE` and `PHASE_22_P22E1_GATE` resolve to `fc5bbafd4` and `1bad3b51d`.
