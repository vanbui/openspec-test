# Plan 01-11 follow-up: grant loader optimisation

## Scope and decisions

This follow-up addresses operator GO condition 1 only. The requested task-specific scope overrides the usual quick-task commit and state-tracking steps: no staging, commits, STATE updates or separate quick-task artefacts. ADR 0007, the go/no-go report, contract-gap records and the authorization matrix test remain unchanged. No dependencies or schema changes.

Smoke SQL counts and loader-call attribution can validate these targets. Smoke timings cannot establish the operator latency condition (Bob p50 <= 9.89 ms and p95 <= 16.51 ms); the orchestrator must run the frozen full benchmark on a quiet comparable host. No full backend suite, web E2E or full benchmark is run here.

## Confirmed root cause

The latest Evidence snapshot reports cold admission at 23 statements for Jane and 25 for Bob, including 14 transaction-control statements, and two loader evaluations per access request. The pre-change cold path read the account in admission, read the same user again in the loader, checked Application status, loaded scoped explicit and birthright Roles and re-read the account after filling. The source-service registration check also used the Document Service.

The installed Strapi repository implementation wraps findOne and findMany in transactions. All five grant content types (IdamBox User, Role, Application, Function and FunctionAPI) have draftAndPublish disabled. Their read-only Query Engine queries preserve row semantics while removing the Document Service transaction wrappers. Nested population and transaction control remain included in the frozen harness counts.

The access route policy already evaluated the gate, but readEffectiveAccess evaluated it again when given request state, causing the second admission.

## Change and preserved guarantees

- Account, Application and scoped Role reads now use strapi.db.query with where/select and nested population where clauses. Application scoping stays in database queries for Roles and Functions.
- Admission reads displayName alongside numeric id, accountStatus and grantsGeneration and passes that fresh account row to a private fill helper. The standalone uncached loader still checks the user itself.
- Every admission still reads the account, including hits and overlapping request-memo calls. Misses still re-read it after loading and refuse changed row ids, generations or disabled/missing accounts. Read failures fail closed.
- The source-service registration read is retained. Disabled/unknown/inactive applications and restricted source-service grants preserve their existing behaviour.
- Successful gate evaluation places grants in symbol-keyed server request state, bound to identity, application, operation and client application binding. A new evaluation clears previous admission state first.
- The access handler's service consumes that matching policy admission and refuses missing/mismatched state without running the gate or loader again. The internal no-request-state service path retains its existing admission behaviour.
- Cache keys, TTL, epochs, request memo, invalidation and cross-node disable handling are unchanged. Test readers now expose Query Engine reads so revocation races still intercept actual loader operations.
- Regression tests assert no duplicate pre-fill user read, no handler reads after policy admission, refusal of input-shaped string properties, mismatched identity/application/operation/binding, and clearing a previous admission after denial.

## Verification

Commands run from the repository root unless noted:

| Command | Exit status | Result |
| --- | ---: | --- |
| pnpm --dir apps/backend exec tsc --pretty false | 0 | Backend compilation passed. |
| pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false | 0 | Test compilation passed; repeated after adding the request-state regression test, also exit 0. |
| node --test --test-timeout=600000 .tmp/tests-dist/tests/lms-grant-cache.unit.test.js (working directory apps/backend) | 0 | 5 tests passed, including the new admission reuse test. |
| git diff --check | 0 | No whitespace errors. |

The scoped batch uses the following exact command from apps/backend, redirecting output to .tmp/p1-opt-tests.log:

    node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-grant-cache.unit.test.js .tmp/tests-dist/tests/lms-effective-grants.integration.test.js .tmp/tests-dist/tests/lms-grant-revocation.integration.test.js .tmp/tests-dist/tests/lms-effective-access.integration.test.js .tmp/tests-dist/tests/exports.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/lms-token-binding.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js .tmp/tests-dist/tests/lms-application-flags.unit.test.js .tmp/tests-dist/tests/authorization-policy.unit.test.js .tmp/tests-dist/tests/analyst-insight-authorization.unit.test.js

The scoped-read helper search found authorization-policy.unit, analyst-insight-authorization.unit and fixtures/authorization as consumers. Both unit files are included above; integration fixtures remain covered by the requested mounted-route tests. Batch exit status: 0. All 364 tests passed; zero failures, cancellations or skips. This includes every requested test file and the two additional scoped-read helper unit-test consumers. The combined run also included the new request-state regression test.

The exact smoke command (output in apps/backend/.tmp/p1-opt-smoke.log), exit 0:

    node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=after --catalogue=both --mode=smoke --run-id=p1-opt-smoke --adapter=apps/backend/scripts/lms-benchmark/grant-cache-adapter.mjs

## Smoke counts only

Raw samples and digest-bound manifest: apps/backend/.tmp/lms-benchmark/p1-opt-smoke/. The harness and adapter were unchanged. Each actor/path has five measured samples per condition; SQL counts below were constant across all five (p50 = p95 = min = max), including transaction control. No loader sample had late statements.

| Catalogue | Actor | Cold SQL | Cold transaction control | Warm SQL | Repeated-in-request SQL |
| --- | --- | ---: | ---: | ---: | ---: |
| base | Jane | 10 | 2 | 1 | 1 |
| base | Bob | 12 | 2 | 1 | 1 |
| synthetic | Jane | 10 | 2 | 1 | 1 |
| synthetic | Bob | 12 | 2 | 1 | 1 |

Warm and repeated calls have zero transaction-control statements. The two retained cold transaction-control statements are from the unchanged source-service registration read.

| Catalogue | GET /api/v1/me/access measured requests | Loader evaluations per request (all samples) | Loader SQL per request (all samples) |
| --- | ---: | ---: | ---: |
| base | 5 | 1 | 1 |
| synthetic | 5 | 1 | 1 |

Both cold paths are below their baseline (Jane 12, Bob 14), and warm/repeated calls remain below the limit of 3. These counts address the requested statement/evaluation targets only. No smoke latency is used as evidence of satisfying GO condition 1.

## Final review

- Both compiles, the scoped batch, the additional focused unit run and the smoke command exited 0.
- Final git diff --check exited 0.
- Read-only diff checks confirmed no changes to ADR 0007, docs/performance/lms-go-no-go.md, any STATE.md, any contract-gap record, the benchmark harness/adapter or the authorization matrix test.
- The index remains unchanged; nothing was staged or committed.
- The statement and loader-evaluation targets are met in both smoke conditions. Full latency acceptance and all wider phase gates remain for the orchestrator; this task makes no GO or ADR acceptance decision.
