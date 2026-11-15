---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "10"
workstream: lms
status: complete (api:check clean once staged; see Orchestrator review)
standing_gate: runs with 01-11
revision: 6afa423a68e0a9247023e15cbc7c7e4ad67675b3
---

# Plan 01-10 execution summary

Implemented records 6 and 10 in the nine permitted files. No staging or commits. Plan 01-11 was not started. The standing gate is **pending orchestrator**; this summary does not declare phase completion.

## Approval and baseline checks

- Recomputed SHA-256 directly from committed bytes using `git show` for all ten records at reviewed revision `d523e97455545a2dcd64ed6b5eb23ab9d7b2540f` and HEAD: **20/20 comparisons match** the approval manifest. `git diff HEAD -- docs/contract-gaps/` is empty. Reconfirmed after implementation.
- Specification baseline and HEAD digest both equal `6dde3a8fef0eae8db34fddc32d9a731acaf8073dcb906439ba5fc741425f3228` before the intended working-tree edit.
- Both catalogue copies have evidence-baseline digest `ab590a4029b58849385c9f0d2fc5279db957900eafec2dce1e6610f9b4ab1076` and HEAD digest `9ae4a4f5f611a3efa79ad43acb6e93eec7889f133461a74765c55a9a61f017c1`. Parsed comparison proves the differences are exactly the approved Role ownership/birthright additions and RoleToApplication relationship metadata. Functions and FunctionAPIs are unchanged.
- Accepted the standing operator GO and whole-batch approval. GO condition 4 is met by Step 0 attempt 4 at `e2e4e1fd`; the contrary plan sentence is stale. Shared-backend integration was confirmed by the orchestrator.
- Evidence: `apps/backend/.tmp/01-10-approval-proof.json` (local, ignored). An initial digest helper exceeded its default output buffer on the specification; rerunning with a 20 MB buffer completed successfully, with no byte conversion.

## Result and decisions

- The existing route accepts only the optional, case-sensitive application string, defaults to `csrm`, and validates parsed and raw query forms before grant loading. A request shares its validated selection through a private request-state WeakMap; query input never supplies identity or client binding.
- The reserved `requested` app gate uses the existing registration restriction. A bare invocation without a route request fails closed, preserving the existing generic-gate test. The composite permits requested dispatch only for the existing access operation and applies CSRM record scope only to CSRM.
- Selected-app grants use the existing admission/cache protocol. LMS projections use the existing shape, ordering and deduplication without CSRM-specific operation filtering. The service rechecks the operation and binding before returning access.
- Strapi replaces a policy's false result with its generic policy-failure message. Requested-route refusals therefore throw exposed status errors with the required existing denial sentence; all other routes retain their policy behavior.
- The specification changes only the existing operation's query parameter and descriptions. The 400/403 descriptions are reference-description overrides on that operation, preserving shared response definitions and schemas. Generated declarations change only the optional query type plus the resulting documentation comments.
- LMS Application, Role, Function and FunctionAPI test data are local to the disposable test runtime. Production seeds and the LMS catalogue draft are untouched. The Phase 3 catalogue obligation remains `GET:/api/v1/me/access`.
- Parsed inventory comparison proves exactly one `policyConfig` change. Scope proof retains committed SHA-256 digests and verifies unchanged content for 37 protected files: other route files, matrix test/fixture, served-operations test, both identity middlewares and the runtime CSRM caller. Evidence: `apps/backend/.tmp/01-10-scope-proof.json`.

## Commands and actual results

All commands ran from the repository root against the uncommitted changes at the revision above. Log paths below are under `apps/backend/.tmp/` and are local, ignored evidence.

| Command | Exit | Evidence / result |
| --- | --- | --- |
| `pnpm --dir apps/backend exec tsc --pretty false` | 0 | Final `01-10-compile.log`; initial attempt was 1 for a missing local variable, corrected before the passing compiles. |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | 0 | Final `01-10-test-compile.log`; repeated after the final test additions. |
| `node --test --test-concurrency=1 --test-timeout=600000 apps/backend/.tmp/tests-dist/tests/lms-effective-access.integration.test.js` | 0 | Final `01-10-effective-access-complete.log`: 2 passed. Earlier attempts exited 1: first exposed query/null and denial-message defects; second exposed missing test-local Application setup. Corrected; an intermediate run also passed 2/2 in `01-10-effective-access-final.log`. |
| `node --test --test-concurrency=1 --test-timeout=600000 apps/backend/.tmp/tests-dist/tests/keycloak-identity.unit.test.js` | 0 | `01-10-current-user-unit.log`: 12 passed, including existing effective-access projections. |
| `node --test --test-concurrency=1 --test-timeout=600000 apps/backend/.tmp/tests-dist/tests/keycloak-identity.integration.test.js apps/backend/.tmp/tests-dist/tests/served-operations.integration.test.js apps/backend/.tmp/tests-dist/tests/authorization-matrix.integration.test.js apps/backend/.tmp/tests-dist/tests/lms-token-binding.integration.test.js` | 0 | `01-10-regressions.log`: 218 passed across the four unchanged suites. |
| `node --test --test-concurrency=1 --test-timeout=600000 --test-name-pattern="generic gate" apps/backend/.tmp/tests-dist/tests/lms-application-flags.unit.test.js` | 0 | `01-10-app-gate.log`: 2 passed, including mounted flag combinations. Added because the existing bare requested-policy expectation needed preservation. |
| `pnpm --dir apps/csrm api:generate` | 0 | `01-10-api-generate.log`; repeated generation is byte-stable by SHA-256. |
| `pnpm --dir apps/csrm api:check` | **1** | `01-10-api-check.log`; both invocations fail solely on the intended unstaged generated-file diff. See the unmet check below. |
| `pnpm --dir apps/csrm test -- src/lib/capabilities/strapi-capabilities.test.ts src/lib/api/transport/server-client-oidc.test.ts --maxWorkers=6` | 0 | 2 files, 26 passed; terminal output. |
| `pnpm --dir apps/csrm test -- src/features/contract-response-parity.test.ts --maxWorkers=6` | 0 | 1 file, 219 passed; terminal output. |
| `pnpm --dir apps/csrm typecheck` | 0 | Route generation and strict typecheck passed; terminal output. |
| Byte-preserving approval/baseline helpers and parsed contract/inventory/scope assertions (`node`, scripts supplied on standard input) | 0 | Approval/scope JSON evidence above. Generated-type comparison excludes documentation comments and proves that only the optional application query type changes. |
| `git diff --check HEAD` | 0 | No whitespace errors. |
| `git diff --cached --exit-code` | 0 | Index remains unchanged. |

## Unmet check and remaining gates

`api:check` runs `pnpm api:generate && git diff --exit-code -- src/lib/api/generated/schema.d.ts`. Its comparison is against the Git index. The required new optional query type is intentionally unstaged, so the unchanged script necessarily exits 1 even though generation is deterministic and its type delta is exactly scoped. No staging, temporary index, check-script modification or comparison bypass was used. The requested clean `api:check` gate is **unmet** and must not be represented as a pass.

Standing gate: **pending orchestrator**. The full backend suite, full CSRM unit suite, CSRM E2E and quiet-host performance gate were not run in this execution, as instructed. No state/roadmap completion or downstream plan execution was performed.

## Orchestrator review

Reviewed on 2026-10-22 and accepted without change.

- `requested` is honoured only for `GET:/api/v1/me/access`: `csrm-authorization` refuses any other operation configured with it, and `idambox-app-enabled` refuses a bare invocation with no request. `iam` is refused before any grant loading. For a non-CSRM selection the generic gate checks the server-set client binding and the selected application's grant, and CSRM record scope runs only for `csrm`. The validated selection is memoised on the request state, so the policies and the handler read one value.
- On the requested path the policies throw errors carrying `status` instead of returning false. `lms-effective-access.integration` asserts the HTTP results (400 with `CSRM access query is invalid.` for each malformed query, 403 for unknown, disabled, `iam` and client-mismatched applications), so the statuses reach the caller as specified.
- Only the optional `application` query type and descriptions change in the generated CSRM schema; CSRM's runtime caller sends no query and is unchanged.

Re-run by the orchestrator after staging: `pnpm --dir apps/csrm api:check` exit 0; both backend compilations exit 0; `authorization-matrix-provenance.unit`, `authorization-matrix.integration`, `lms-application-flags.unit`, `lms-effective-access.integration`, `lms-token-binding.integration`, `lms-token-binding.unit`, `served-operations.integration` 265 passed, 0 failed; the other backend files that reference the access route (`iam-scim-auth.unit`, `iam-scim-request-logger.unit`, `iam-scim-security.integration`, `keycloak-identity.integration`, `keycloak-identity.unit`, `lms-benchmark.unit`) 62 passed, 0 failed; CSRM `typecheck` exit 0; CSRM `server-client-oidc.test.ts` and `strapi-capabilities.test.ts` 26 passed. The full standing gate for 01-10 runs with 01-11's.
