# Phase 1 plan revision checks

Checked 2026-10-21. Plan revision only. Application code, schemas, JDL, specification,
catalogues, configuration, contract-gap records and migration inputs are unchanged.
The pre-existing 01-STEP0-BASELINE.md worktree edit is excluded from this revision.

## Approval and execution status

- GO exists: vanbui, 2026-10-21, measured revision
  `d50b7dd39a476e0000e327e5b9d820fcdca5cc8f`, evidence digest
  `96e0d30f5f75541ccffa8e6327b000d6a52b203ec21c546e84813639cc9e8e83`.
- Whole-batch APPROVE exists in the manifest Decision block: vanbui, 2026-10-21,
  reviewed revision `d523e97455545a2dcd64ed6b5eb23ab9d7b2540f`. Historical Pending headers
  are retained unchanged. All ten committed record digests were recomputed from raw
  `git show` bytes at both the reviewed revision and HEAD: 10/10 match the manifest.
- Plans 01-03..01-11, including all split plans, require all ten digests to be recomputed before
  every shared edit, no uncommitted record changes, and shared-file drift review.
- GO condition 4 remains unmet in the current Step 0 record. Require a green full CSRM
  E2E baseline on a quiet, awake host before any 01-03 onward execution. Historical
  failures or 'no new failures' do not satisfy it. This revision grants no waiver.
- D-01..D-30 remain fixed. No decision is reopened. All plans retain the complete
  standing gate from PHASES.md, with fresh web performance evidence after shared edits.

## Validation and checker results

- Standard `verify plan-structure` ran on all twenty-one plans: all valid, zero errors and
  zero warnings. No application test, E2E suite, benchmark or live database check ran.
- File/task/artifact coverage checked for every revised implementation plan: each
  frontmatter file has an artifact and an editing task; task files are in plan scope.
- Twenty-one sequential waves, all dependencies exist, no cycles or same-wave writers.
  01-06 waits for 01-05i, never just the slug migration.
- PLAT-01..PLAT-10: 10/10 covered. P1-01..P1-27: 27/27 covered by explicit plan metadata
  and implementing actions, including the standing gate and approval preconditions.
- Checker revision loop: initial scope findings were addressed with preparatory fixture/module
  plans and coordinated activation; documentation amendments were separated from core behavior.
  The second review's realm-test ownership residue was fixed in 01-09b. Final re-check: VERIFICATION PASSED, zero blockers, warnings or info.
  All revised plans now contain at most nine files and two tasks, with exact task ownership.

Local probe limits are explicit. `check verify-command-paths 1 --ws lms --raw` reports
`not_applicable` for the command forms in these plans (no read error). That is not proof
of command resolution; local package scripts and planned compiled-test paths were also
reviewed. `check verify-failure-directions 1 --ws lms --raw` reports all 20 commands in
revised 01-03 onward plans have failure statements. It also reports three missing
statements exclusively in already-completed 01-01/01-02, which are historical and outside
this revision's permitted edit scope. No completed plan was rewritten or re-executed.
The standard decision-coverage query still returns `could-not-parse` for P1-NN; explicit
P1 extraction supplies the coverage below, without weakening the binding context.

## Sequential execution order

| Wave | Plan | Dependency | Scope |
|---|---|---|---|
| 1 | 01-01 (completed) | none | Build the benchmark harness and obtain the measured go/no-go decision |
| 2 | 01-02 (completed) | 01-01 | Prepare and obtain approval for the whole shared-contract gap batch |
| 3 | 01-03 | 01-02 | Step 2: probe schema sync in disposable state |
| 4 | 01-04 | 01-03 | Step 3: normalize application flags without unregistering content types |
| 5 | 01-05 | 01-04 | Step 4a: prepare tested slug migration without activating it |
| 6 | 01-05b | 01-05 | Step 4: prepare Application-slug fixtures with unchanged active semantics |
| 7 | 01-05c | 01-05b | Step 4: prepare Application-slug fixtures with unchanged active semantics |
| 8 | 01-05d | 01-05c | Step 4: prepare Application-slug fixtures with unchanged active semantics |
| 9 | 01-05e | 01-05d | Step 4: atomically activate canonical slugs with all IAM consumers |
| 10 | 01-05f | 01-05e | Step 4: prepare approved catalogue ownership metadata |
| 11 | 01-05g | 01-05f | Step 4: prepare transaction invariants and disposable ownership migration |
| 12 | 01-05h | 01-05g | Step 4: atomically activate approved schemas, migration and guards |
| 13 | 01-05i | 01-05h | Step 4: prove PostgreSQL birthright concurrency with explicit availability |
| 14 | 01-06 | 01-05i | Step 5: scope grant loading before nested population |
| 15 | 01-07 | 01-06 | Step 6: cache grants and enforce authoritative cross-node disable |
| 16 | 01-07b | 01-07 | Step 6: record atomic disable and cache evidence in the existing ADRs |
| 17 | 01-08 | 01-07b | Step 7: split generic grants from complete CSRM record scope |
| 18 | 01-09 | 01-08 | Step 8: verify multiple audiences and bind clients to applications |
| 19 | 01-09b | 01-09 | Step 8: align local realm and audience configuration documentation |
| 20 | 01-10 | 01-09b | Step 9: add application-aware access on the existing public boundary |
| 21 | 01-11 | 01-10 | Step 10: remeasure, pass the standing gate and accept ADR 0007 |

Every wave from 3 also requires explicit GO, whole-batch approval, ten recomputed record
digests and green Step 0 E2E. No automatic execution follows this planning run. STATE,
ROADMAP and VALIDATION remain unchanged under the write restriction; their original
eleven-plan count/task map is historical. Use this table and frontmatter for revised order.

## Record coverage

The original 01-05 is now the consecutive 01-05..01-05i family. Approval scope remains
identical. Preparatory fixtures follow exported current seed slugs before activation and
canonical slugs afterwards. The schema-aware test helper provides approved Role ownership
when the exact candidate schema exists; it does not add a production authorization fallback.

| Record | Implementation owners and checks |
|---|---|
| 1 Role.application | 01-05f catalogue; 01-05g invariant/migration preparation and IAM owner guards; 01-05h schema/types/JDL/seed/boot; 01-06 consumer |
| 2 Role.birthright | 01-05f catalogue; 01-05g/h default/NULL, iam refusal, ownership; 01-06 lookup; 01-08 composite |
| 3 One birthright | 01-05g/h key/index/locks/consistency; 01-05i real PostgreSQL creation and reassignment races |
| 4 Requestor migration | 01-05g prepared all-or-nothing migration, block cases/preservation; 01-05h actual boot activation; 01-05i dialect proof |
| 5 grantsGeneration | 01-05g server-owned/backfill; 01-05h schema/JDL/private default; 01-07 atomic bump/admission/cache; 01-07b ADR 0002/0007 |
| 6 Effective access | 01-10 query, controller/service/route, specification/types, requested app policy and exact inventory field |
| 7 Audiences | 01-08 development bridge; 01-09 verifier/verified middleware/gate; 01-09b realm/config/docs/ADR and staged realm assertions |
| 8 Application slugs | 01-05 modules/current-seed exports/helper; 01-05b/c/d all 19 fixtures; 01-05e atomic migration/seed/four IAM checks/config; 01-05g/h unique index |
| 9 Application flags | 01-04 parser/policies/config/boot/docs/tests; 01-05e constants wiring; 01-10 requested dispatch |
| 10 Policy inventory | 01-08 composite/literal exports/unchanged routes; 01-10 access route, requested app gate/composite, single inventory field |

## Exact implementation file coverage

Every row appears in that plan's files_modified, artifacts and editing task(s). This
expands the manifest coverage table and the records, including all split-plan handoffs.
Read-only consumers, old catalogue filename hits and frozen oracle inputs are not editing
scope. The Phase 3 draft catalogue URL obligation remains deferred exactly as approved.

| Plan | File | Task(s) |
|---|---|---|
| 01-04 | `apps/backend/src/policies/idambox-app-enabled.ts` | 1 |
| 01-04 | `apps/backend/src/policies/csrm-app-enabled.ts` | 1 |
| 01-04 | `apps/backend/src/platform/application-config.ts` | 1 |
| 01-04 | `apps/backend/src/index.ts` | 1 |
| 01-04 | `apps/backend/tests/lms-application-flags.unit.test.ts` | 1 |
| 01-04 | `apps/backend/src/csrm/config.ts` | 1 |
| 01-04 | `apps/backend/.env.example` | 1 |
| 01-04 | `apps/backend/README.md` | 1 |
| 01-04 | `docs/configuration/configuration.md` | 1 |
| 01-05 | `apps/backend/src/platform/application-slugs.ts` | 1 |
| 01-05 | `apps/backend/src/bootstrap/migrate-application-slugs.ts` | 1 |
| 01-05 | `apps/backend/src/bootstrap/seed-csrm-data.ts` | 1 |
| 01-05 | `apps/backend/tests/helpers/lms-application-role-fixtures.ts` | 1 |
| 01-05 | `apps/backend/tests/lms-application-slugs.integration.test.ts` | 1 |
| 01-05b | `apps/backend/tests/iam-identity.integration.test.ts` | 1 |
| 01-05b | `apps/backend/tests/iam-keycloak-sync.integration.test.ts` | 1 |
| 01-05b | `apps/backend/tests/iam-ownership.integration.test.ts` | 1 |
| 01-05b | `apps/backend/tests/iam-password-setup.integration.test.ts` | 1 |
| 01-05b | `apps/backend/tests/iam-scim-auth.integration.test.ts` | 1 |
| 01-05b | `apps/backend/tests/iam-scim-auth.unit.test.ts` | 1 |
| 01-05b | `apps/backend/tests/iam-scim-boundary.unit.test.ts` | 1 |
| 01-05c | `apps/backend/tests/iam-scim-patch.integration.test.ts` | 1 |
| 01-05c | `apps/backend/tests/iam-scim-query.integration.test.ts` | 1 |
| 01-05c | `apps/backend/tests/iam-scim-token-cli.unit.test.ts` | 1 |
| 01-05c | `apps/backend/tests/iam-scim-token.integration.test.ts` | 1 |
| 01-05c | `apps/backend/tests/iam-service-isolation.integration.test.ts` | 1 |
| 01-05c | `apps/backend/tests/iam-source-registration.integration.test.ts` | 1 |
| 01-05c | `apps/backend/tests/iam-write-discipline.integration.test.ts` | 1 |
| 01-05d | `apps/backend/tests/iam-journey-bootstrap.integration.test.ts` | 1 |
| 01-05d | `apps/backend/tests/keycloak-provisioning.integration.test.ts` | 1 |
| 01-05d | `apps/backend/tests/served-operations.integration.test.ts` | 1 |
| 01-05d | `apps/backend/tests/helpers/iam-process-runner.ts` | 1 |
| 01-05d | `apps/backend/tests/helpers/iam-live-keycloak-gate.ts` | 1 |
| 01-05e | `apps/backend/src/bootstrap/seed-csrm-data.ts` | 1 |
| 01-05e | `apps/backend/src/bootstrap/seed-core-data.ts` | 1 |
| 01-05e | `apps/backend/src/index.ts` | 1 |
| 01-05e | `apps/backend/src/platform/application-config.ts` | 1 |
| 01-05e | `apps/backend/src/iam/identity/register-identity-writes.ts` | 1 |
| 01-05e | `apps/backend/src/iam/identity/source-principal.ts` | 1 |
| 01-05e | `apps/backend/src/iam/identity/write-context.ts` | 1 |
| 01-05e | `apps/backend/src/iam/scim/source-context.ts` | 1 |
| 01-05e | `apps/backend/tests/lms-application-slugs.integration.test.ts` | 1 |
| 01-05f | `docs/references/idambox-csrm-role-function-api-catalogue.json` | 1 |
| 01-05f | `apps/backend/src/bootstrap/idambox-csrm-role-function-api-catalogue.json` | 1 |
| 01-05f | `apps/backend/tests/contract-catalogue.integration.test.ts` | 1 |
| 01-05f | `apps/backend/tests/catalogue-reseed.integration.test.ts` | 1 |
| 01-05g | `apps/backend/src/platform/register-role-invariants.ts` | 1 |
| 01-05g | `apps/backend/src/bootstrap/migrate-application-roles.ts` | 1 |
| 01-05g | `apps/backend/tests/lms-role-migration.integration.test.ts` | 1 |
| 01-05g | `apps/backend/tests/helpers/lms-platform-migration-runtime.ts` | 1 |
| 01-05g | `apps/backend/src/iam/identity/register-identity-writes.ts` | 1 |
| 01-05g | `apps/backend/src/iam/identity/source-principal.ts` | 1 |
| 01-05g | `apps/backend/src/iam/identity/write-context.ts` | 1 |
| 01-05g | `apps/backend/src/iam/scim/source-context.ts` | 1 |
| 01-05h | `apps/backend/src/api/role/content-types/role/schema.json` | 1 |
| 01-05h | `apps/backend/src/api/idambox-user/content-types/idambox-user/schema.json` | 1 |
| 01-05h | `apps/backend/types/generated/contentTypes.d.ts` | 1 |
| 01-05h | `docs/references/idambox-datamodel.jdl` | 1 |
| 01-05h | `apps/backend/src/bootstrap/seed-csrm-data.ts` | 1 |
| 01-05h | `apps/backend/src/index.ts` | 1 |
| 01-05h | `apps/backend/tests/lms-role-migration.integration.test.ts` | 1 |
| 01-05h | `docs/adr/0007-app-scoped-grants-and-grant-cache.md` | 1 |
| 01-05i | `apps/backend/tests/lms-birthright-postgres.integration.test.ts` | 1 |
| 01-05i | `apps/backend/tests/helpers/lms-birthright-postgres-gate.ts` | 1 |
| 01-07 | `apps/backend/src/platform/grant-cache.ts` | 1 |
| 01-07 | `apps/backend/src/platform/effective-grants.ts` | 1, 2 |
| 01-07 | `apps/backend/src/platform/register-grant-invalidation.ts` | 1 |
| 01-07 | `apps/backend/src/iam/identity/register-identity-writes.ts` | 2 |
| 01-07 | `apps/backend/src/index.ts` | 1 |
| 01-07 | `apps/backend/tests/lms-grant-cache.unit.test.ts` | 1 |
| 01-07 | `apps/backend/tests/lms-grant-revocation.integration.test.ts` | 2 |
| 01-07 | `apps/backend/scripts/lms-benchmark/measure.mjs` | 2 |
| 01-07b | `docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md` | 1 |
| 01-07b | `docs/adr/0007-app-scoped-grants-and-grant-cache.md` | 1 |
| 01-08 | `apps/backend/src/policies/idambox-function-api.ts` | 1 |
| 01-08 | `apps/backend/src/policies/csrm-record-scope.ts` | 1 |
| 01-08 | `apps/backend/src/policies/csrm-authorization.ts` | 1 |
| 01-08 | `apps/backend/src/platform/effective-grants.ts` | 1 |
| 01-08 | `apps/backend/tests/lms-policy-isolation.integration.test.ts` | 1 |
| 01-08 | `apps/backend/src/middlewares/csrm-development-identity.ts` | 1 |
| 01-09 | `apps/backend/src/keycloak/token-verification-config.ts` | 1 |
| 01-09 | `apps/backend/src/keycloak/access-token-verifier.ts` | 1 |
| 01-09 | `apps/backend/src/middlewares/csrm-keycloak-identity.ts` | 1 |
| 01-09 | `apps/backend/src/policies/idambox-function-api.ts` | 1 |
| 01-09 | `apps/backend/tests/lms-token-binding.unit.test.ts` | 1 |
| 01-09 | `apps/backend/tests/lms-token-binding.integration.test.ts` | 1 |
| 01-09b | `docker/keycloak/import/idambox-realm.json` | 1 |
| 01-09b | `apps/backend/.env.example` | 1 |
| 01-09b | `apps/backend/README.md` | 1 |
| 01-09b | `docs/configuration/configuration.md` | 1 |
| 01-09b | `docker/README.md` | 1 |
| 01-09b | `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md` | 1 |
| 01-09b | `apps/backend/tests/lms-token-binding.unit.test.ts` | 1 |
| 01-10 | `apps/backend/src/api/csrm-current-user/controllers/access.ts` | 1 |
| 01-10 | `apps/backend/src/api/csrm-current-user/services/effective-access.ts` | 1 |
| 01-10 | `apps/backend/src/api/csrm-current-user/routes/access.ts` | 1 |
| 01-10 | `docs/references/specification.json` | 1 |
| 01-10 | `apps/csrm/src/lib/api/generated/schema.d.ts` | 1 |
| 01-10 | `apps/backend/tests/lms-effective-access.integration.test.ts` | 1 |
| 01-10 | `apps/backend/src/policies/idambox-app-enabled.ts` | 1 |
| 01-10 | `docs/references/served-operations.json` | 1 |
| 01-10 | `apps/backend/src/policies/csrm-authorization.ts` | 1 |

## Preserved boundaries and PostgreSQL semantics

01-08 edits no CSRM route or inventory row. Source-coupled refusal literals and exports
stay in csrm-authorization.ts. 01-10 alone changes access.ts and one policyConfig, with
requested dispatch in app gate and composite. Every other route/row remains identical.
The matrix and fixture stay identical throughout. Record 8 permits the three slug
assertions/lookups in the served-operations test to change in 01-05d; later plans freeze
that entry revision. csrm-development-identity.ts is edited only by 01-08; 01-09 reads
and digests it unchanged. 01-09 refuses iam in human token mappings. 01-10 treats valid
iam/unknown applications as 403 and malformed query syntax as 400.

01-05i owns the discoverable PostgreSQL gate and LMS-specific helper, using the existing
IAM gate pattern without editing IAM's gate or compose configuration. When available,
it runs against the dedicated idp compose iam_pg_gate service on loopback 15432, discovering
existing local configuration if it was not inherited. No normal or midPoint DB is used,
no service is started and no image is pulled. Absence produces a clean explicit node:test
SKIP; unsafe/partial config, authentication and assertion failures fail. Two independent
PostgreSQL connections/processes prove both concurrent creation and reassignment versus
creation: exactly one commits, loser gets IDAMBOX_ROLE_BIRTHRIGHT_CONFLICT. Indexes,
consistency, restart and preserved migration identities/links are checked on the dialect.
SKIP is never rollout, PLAT-04 or 01-11 acceptance evidence. 01-07 likewise needs the
real PostgreSQL two-instance disable/admission proof for Phase 1 acceptance.

## Requirement and decision coverage

The standard parser cannot parse P1-NN; the explicit metadata extraction and action review
cover all 27 binding context decisions without editing their source. Scope is still only
PLAT-01..PLAT-10 and Phase 1; no later LMS feature, Student/Tutor seed or package is added.

| Decision | Owning plans |
|---|---|
| P1-01 | 01-01 |
| P1-02 | 01-01, 01-02 |
| P1-03 | 01-01, 01-02 |
| P1-04 | 01-01, 01-02 |
| P1-05 | 01-01 |
| P1-06 | 01-01, 01-11 |
| P1-07 | 01-01, 01-11 |
| P1-08 | 01-01, 01-11 |
| P1-09 | 01-01 |
| P1-10 | 01-01, 01-11 |
| P1-11 | 01-01, 01-11 |
| P1-12 | 01-02 |
| P1-13 | 01-02, 01-05f, 01-05g, 01-05h |
| P1-14 | 01-02, 01-05, 01-05b, 01-05c, 01-05d, 01-05e, 01-05f, 01-05g, 01-05h, 01-05i |
| P1-15 | 01-03, 01-11 |
| P1-16 | 01-04 |
| P1-17 | 01-04 |
| P1-18 | 01-06 |
| P1-19 | 01-07, 01-07b |
| P1-20 | 01-02, 01-05g, 01-05h, 01-07, 01-07b |
| P1-21 | 01-08 |
| P1-22 | 01-02, 01-09, 01-09b |
| P1-23 | 01-02, 01-10 |
| P1-24 | 01-09, 01-09b |
| P1-25 | 01-01, 01-11 |
| P1-26 | 01-01 |
| P1-27 | 01-01, 01-02 |

| Requirement | Owning plans |
|---|---|
| PLAT-01 | 01-01 |
| PLAT-02 | 01-03 |
| PLAT-03 | 01-04 |
| PLAT-04 | 01-02, 01-05, 01-05b, 01-05c, 01-05d, 01-05e, 01-05f, 01-05g, 01-05h, 01-05i |
| PLAT-05 | 01-06 |
| PLAT-06 | 01-02, 01-05g, 01-05h, 01-05i, 01-07, 01-07b |
| PLAT-07 | 01-08 |
| PLAT-08 | 01-02, 01-09, 01-09b |
| PLAT-09 | 01-02, 01-10 |
| PLAT-10 | 01-11 |

## Review choices and limits

To satisfy context limits without partial production activation, the 01-05 family separates
unregistered migration preparation, three small mechanical fixture groups, coordinated slug
activation, harmless catalogue metadata preparation, exact-schema disposable invariant tests,
coordinated production schema activation, and PostgreSQL proof. Prepared IAM checks preserve
legacy-schema semantics until complete attributes exist, then enforce the approved invariants;
partial schema registration fails closed. Required production schema, guards and migration
activate together. Each preparatory plan can pass the standing gate on the then-active schema.

01-07b owns ADR amendments after cache/admission implementation; 01-09b owns realm/configuration
documentation and its staged static assertions after verifier implementation. Both preserve
strict sequential dependencies. No extra dependency, configuration file or contract entity is
introduced. D-01..D-30 and approval content remain fixed. Actual local static checks ran;
backend tests, E2E, PostgreSQL connections, probes and benchmarks did not. GO condition 4
remains an independent execution blocker owned by the CSRM workstream.
