---
phase: 05-apps-lms-shell
plan: "04"
status: complete
requirements: [SHELL-04, SHELL-05]
tasks_completed: 3
---

# 05-04 execution summary

All three tasks are complete and recorded as progress observations 10–12 (see "Orchestrator review, amendments 4 and 5, and integration"). The sections below, up to that one, are the executor's record from the blocked run and are kept as written; amendments 4 and 5 resolved the blocker they describe.

## Approval and newly discovered blocker

The operator approved amendment 3 in `51fb206e`, reviewed revision `99fa0f1e`. Previous partial Task 1 work is committed by the orchestrator in `51f42189` as observation 8. Before the next change, `node scripts/lms/verify-phase5-contract-batch.mjs --implementation 05-04` was run once and exited 0: 2 records, 8 progress observations, next plan 05-04/task 1, digest agreement and observed working tree verified. The approval manifest and approval records were not edited. Subsequent in-scope changes have not been recorded as progress observations; the orchestrator owns those observations.

**Further amendment required:** `apps/backend/src/bootstrap/seed-lms-data.ts:25` requires `functionApis.length === 43` inside `validateLmsCatalogue`. The exact approved membership addition gives 44 entries, so the production validator rejects the catalogue with `LMS_CATALOGUE_INVALID: counts`. This source file is outside `files_modified`, including amendment 3. It was not edited and no workaround bypasses it. The rejection was reproduced directly against the compiled validator with the actual approved catalogue, without a database or socket:

```sh
node - <<'JS'
const { validateLmsCatalogue } = require('./apps/backend/dist/src/bootstrap/seed-lms-data.js');
const catalogue = require('./apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json');
console.log('Approved catalogue FunctionAPI count:', catalogue.functionApis.length);
try { validateLmsCatalogue(catalogue); }
catch (error) { console.error(error.message); process.exitCode = 1; }
JS
```

Observed exit 1: `Approved catalogue FunctionAPI count: 44`, then `LMS_CATALOGUE_INVALID: counts`. A seeded boot cannot reach the membership integration proofs until this production validator is amended. Authorization is needed to admit the exact historical 43 entries plus approved membership, preserving role/Function ownership, URL uniqueness and every other catalogue invariant. Tests and a passing live contract checker cannot authorize that source change.

## Work retained within the approved paths

1. Task 1: updated checker expectations to include the separate approved membership record alongside the historical ledger. Added exact membership admission-order/authentication/application negative controls. All 39 checker tests pass; contract mode reports 48 operations, 94 schemas and no pending route. Existing approved specification, catalogue, inventory, schema and descriptor definitions were retained.
2. Task 2, partial: appended one custom academic route/controller, leaving original route order intact. The separate computed handler requires matching private grant and scope admissions and the admitted caller, rejects named selectors/query/body, returns only `studentClassIds.size > 0`, and sets private/no-store headers. Membership failures become safe 503 unavailability. Existing resources retain their admission and scope behavior. Added endpoint/refusal coverage, an independent appended LMS authorization block, and socket-free checks of missing admissions, mismatched caller/application, Tutor-only membership, invalid inputs and service failure. Updated exact in-scope descriptor/spec/count expectations and the three amendment-3 paths. The mounted route set is exactly 46 historical content operations plus membership; historical ledger and the 47-row matrix remain unchanged. Production seeding remains blocked as described above; integration tests are authored, not reported passed.
3. Task 3: regenerated both clients; added a strict boolean response parser and server-only typed consumer with request-local deduplication, private/no-store transport, distinct valid-false/refused/unavailable states and a fail-closed Student-navigation predicate. Tests reject malformed/missing/string/extra-private-field responses, failed reads, hostile positive error bodies and cross-request result/credential reuse. No Student-only destination was added.

All tracked changes and new source/test files are in `files_modified`, plus this summary. No approval, historical ledger/matrix, design-token, identity, enablement flag or out-of-scope source file was changed. Existing CSRM authorization-matrix content was retained and the LMS block appended. No commits, installations, dependency changes, external network access, database boots, live servers or browser runs were performed.

## Socket-free verification

Node v24.20.0; pnpm 11.24.0; `pnpm_config_verify_deps_before_run=false`. Temporary environment variables for compilation/application checks point to repository-owned ignored `apps/backend/.tmp/phase5-05-04`; real-path containment and parent symlinks were checked. These commands used `caffeinate -i`. Backend compilations and unit batches were serialized, with backend tests using one worker. The membership Vitest used the existing maximum of six workers.

| Command | Outcome |
| --- | --- |
| `node --test scripts/lms/check-phase4-contract.test.mjs` | PASS: 39/39. |
| `node scripts/lms/check-phase4-contract.mjs --contract` | PASS: 48 operations, 94 schemas, no pending route; does not verify production boot. |
| `pnpm --dir apps/backend exec tsc --pretty false` | PASS. |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | PASS after correcting test typing. |
| Targeted backend socket-free unit batch below | PASS: 77/77. |
| Additional backend socket-free unit batch below | PASS: 60/60. |
| `pnpm --dir apps/csrm api:generate` | PASS. |
| `pnpm --dir apps/lms api:generate` | PASS. |
| `pnpm --dir apps/csrm api:check` | Expected exit 1: regeneration succeeds, then `git diff --exit-code` reports the uncommitted additive declaration against HEAD. No commit made to satisfy it. |
| `pnpm --dir apps/lms api:check` | PASS: declarations match local specification. |
| `pnpm --dir apps/lms typecheck` | PASS. |
| `pnpm --dir apps/lms lint` | PASS; zero semantic-style violations. |
| `pnpm --dir apps/lms exec vitest run src/features/access/membership-service.test.ts` | PASS: 22/22. |
| Production catalogue validator reproduction above | Expected blocking failure: `LMS_CATALOGUE_INVALID: counts`. |
| `git diff --check` | PASS. |

Exact unit commands:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-record-scope.unit.test.js .tmp/tests-dist/tests/lms-transport-contract.unit.test.js .tmp/tests-dist/tests/lms-grant-cache.unit.test.js .tmp/tests-dist/tests/lms-token-binding.unit.test.js .tmp/tests-dist/tests/lms-release-projection.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-domain-content.unit.test.js .tmp/tests-dist/tests/lms-domain-reference.unit.test.js .tmp/tests-dist/tests/lms-domain-indexes.unit.test.js .tmp/tests-dist/tests/lms-domain-online-test.unit.test.js .tmp/tests-dist/tests/lms-domain-writing.unit.test.js .tmp/tests-dist/tests/lms-domain-practice.unit.test.js .tmp/tests-dist/tests/lms-domain-people.unit.test.js .tmp/tests-dist/tests/lms-domain-attempt.unit.test.js .tmp/tests-dist/tests/lms-domain-relations.unit.test.js .tmp/tests-dist/tests/lms-transport-identity.unit.test.js
```

Both generated declarations have SHA-256 `caf6498f0988c1071d42d491f815d540dafef301d44a7e01ff2ff030c201b5bf`. These observations do not update the manifest or count as task acceptance.

## Pending orchestrator verification

All database/socket integration, the complete standing gate and performance/browser evidence remain pending. Seeded commands are blocked until the validator amendment is approved and implemented. No complete suite or earlier phase result is claimed. Exact commands from repository root, after current source/test compilation and isolated database/port setup:

```sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-membership.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-domain-boot.integration.test.js .tmp/tests-dist/tests/lms-domain-seeds.integration.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js
pnpm --dir apps/backend test
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm test --maxWorkers=6
pnpm --dir apps/csrm test:e2e
pnpm --dir apps/csrm api:check
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms test --maxWorkers=6
pnpm --dir apps/lms api:check
pnpm --dir apps/lms build
IDAMBOX_LMS_THEME=bproton pnpm --dir apps/lms build
pnpm --dir apps/lms test:e2e
pnpm --dir packages/web-auth typecheck
pnpm --dir packages/web-auth test
pnpm --dir packages/web-auth lint
pnpm --dir packages/strapi-client typecheck
pnpm --dir packages/strapi-client test
pnpm --dir packages/strapi-client lint
pnpm --dir packages/design-tokens test
pnpm --dir packages/design-tokens lint
pnpm --dir packages/design-tokens test:themes
```

Both theme builds need isolated outputs; stale-schema negative-control evidence remains pending. Roadmap, requirements and phase state were not marked complete. The once-before-change verifier instruction superseded the plan's per-task verifier wording. Discovery of another required unlisted source change invoked the operator's explicit stop rule; no inferred approval or automatic continuation was used.

## Orchestrator review and amendment 3

The orchestrator checked the partial Task 1 work against `docs/contract-gaps/lms-shell-membership.md`. The operationId, response schema, FunctionAPI `function.profile.profile.api.03` for both roles, the computed self descriptor with a null projector, the bodyless input and the single `lms.served` row (shaped like the existing profile rows) all match the approved record. The two regenerated declarations were reverted to HEAD, since they belong to Task 3 and are regenerated there. The remaining work is recorded as progress observation 8 (05-04 Task 1, in progress).

The stop is confirmed. Searching every backend test and script for ledger-only route checks and hard-coded counts found the two files reported above plus a third: `apps/backend/tests/lms-domain-seeds.integration.test.ts` asserts exactly 43 seeded FunctionAPIs, which becomes 44 with `api.03`. The matrix, concurrency and domain-model suites look up ledger rows by number or route file and are unaffected. Amendment 3 adds all three files to Task 2.

## Orchestrator review, amendments 4 and 5, and integration

The operator approved amendment 4 (reviewed revision `8bd9fed1`), which adds `apps/backend/src/bootstrap/seed-lms-data.ts` to Task 1. The orchestrator changed only the count in `validateLmsCatalogue` from 43 to 44 and its comment; every other catalogue invariant is unchanged. Amendment 5 (reviewed revision `f1d67902`, approved) records the merged Windows dist-dir change to `apps/lms/next.config.ts` under Task 1 as progress observation 9; it changes no behaviour on this host.

Review of the executor's diff found the membership handler, route, controller, policy mapping, descriptor, schemas and LMS consumer consistent with `docs/contract-gaps/lms-shell-membership.md`. The orchestrator restored the exact `Pending implementation: 1` assertion in the Phase 4 checker test, regenerated `docs/references/served-operations.json` with its own writer (the membership row moved into generator order; no row changed), and fixed the integration failures the first seeded run exposed:

- `authorization-matrix`: the disposable database label was longer than 24 characters. Strapi also holds one instance per process, so the appended LMS block cannot boot beside the CSRM harness. The file now runs its LMS rows in a child process of itself (`AUTHORIZATION_MATRIX_LMS_CHILD=1`), started with the launch environment minus the parent runner's `NODE_TEST_CONTEXT`; the child skips the CSRM harness. Every CSRM row and assertion is unchanged.
- `lms-domain-seeds`: the seeded and upgraded FunctionAPI counts are 44, the upgrade adds six FunctionAPIs with the membership URL exactly once, and the catalogue identity test expects the historical ledger plus the approved membership entry. The historical-ledger count of 43 is unchanged.
- `lms-membership`: the enrolled-Tutor case first removes Class B's seeded tutors, since a person cannot be Tutor and Student of one class.

Integration results on this host (Node v24.20.0, local PostgreSQL disposable databases):

| Command | Outcome |
| --- | --- |
| `authorization-matrix.integration` | PASS: 217/217, including the isolated LMS membership rows (Student, Tutor, dual LMS caller, cross-application, anonymous, inactive, app-disabled). |
| `lms-membership`, `served-operations`, `lms-domain-seeds`, `contract-catalogue` integration | PASS (298/301 in the combined run, whose only failures were the matrix cases fixed above). |
| Earlier targeted run of the remaining LMS integration suites (`lms-domain-boot`, `lms-endpoints-contract`, LMS authorization matrix and the rest) | PASS; none of their files changed after that run. |
| `node scripts/lms/verify-phase5-contract-batch.mjs --approved` | PASS: 12 observations, next plan 05-05 task 1. |

Standing gate (D-21) at `f1c0240d`, with the performance spec, which is mandatory here because 05-04 changes shared backend code and the specification:

| Command | Outcome |
| --- | --- |
| `packages/web-auth` typecheck, test, lint; `packages/strapi-client` typecheck, test; `packages/design-tokens` test | PASS |
| `pnpm --dir apps/csrm typecheck` | PASS |
| `pnpm --dir apps/csrm test` | PASS: 7454/7454 (266 files) |
| `pnpm --dir apps/csrm api:check` | PASS |
| `pnpm --dir apps/backend test` | PASS: 5103 tests, 0 failures |
| `pnpm --dir apps/csrm test:e2e` | 285 passed, 10 failed, 40 skipped: the 9 allow-listed failures, plus `response-stage` "the editing pause holds while a round is open…" (the release dialog did not open within 15 s). Rerun alone twice with `--repeat-each=2`: 2/2 passed, so it is recorded as a timing flake, not a regression. |
| `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` | PASS: 12/12 |
