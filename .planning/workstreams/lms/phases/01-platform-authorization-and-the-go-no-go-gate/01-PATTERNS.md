# Phase 1 implementation patterns

| New work | Closest repository pattern | Preserve |
|---|---|---|
| Benchmark CLI and disposable state | `apps/backend/tests/helpers/strapi-http-harness.ts`, existing scripts, `.gitignore` | Per-run ownership, explicit teardown, guarded development identities and no shared DB. |
| Harness tests | `apps/backend/tests/tsconfig.json` and existing `*.unit.test.ts` | node:test, strict compilation, actual executable script imports. |
| Role and User schemas | Existing `src/api/role` and `src/api/idambox-user` | Same entities/documentIds; contract gap before change. |
| Transactional disable | `src/iam/identity/register-identity-writes.ts`, identity locking helpers | Existing always-on write discipline, SCIM and durable outbox semantics. |
| Scoped grants | `src/policies/csrm-authorization.ts` | Grant helper results and complete unchanged matrix behavior. |
| Effective-access contract | `src/api/csrm-current-user/{controllers,routes}/access.ts` | Same URL, operation and no-query response ordering. |
| Multi-client verification | `src/keycloak/{token-verification-config,access-token-verifier}.ts` | Fail-closed configuration, verified access-token claims and existing header transport. |
| Standing web performance | `apps/csrm/e2e/performance.spec.ts` and `playwright.config.ts` | Unchanged production runtime, samples, populated-response assertions and budgets. |

Application becomes the primary grant-selection axis; the old CSRM-specific wrapper
is transitional. Cache and request memo never become the primary identity or revocation
authority. No competing identity entity, frontend API facade or duplicated specification.
