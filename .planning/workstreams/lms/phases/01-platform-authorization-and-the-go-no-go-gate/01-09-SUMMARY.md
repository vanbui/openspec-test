---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "09"
subsystem: authorization
status: complete
implementation: complete
standing_gate: passed (01-09-GATE.md)
---

# Plan 01-09: token audiences and verified application binding

Executed only 01-09 on 2026-10-22, against HEAD `d041f1c2e683d076ee5ae0fa76575c98b19c4201` plus the unstaged working-tree changes. Nothing was staged or committed. Plans 01-09b, 01-10 and 01-11 were not started. Phase completion and the full standing gate remain **pending orchestrator**.

## Preconditions

- Operator vanbui's GO and whole-batch APPROVE remain the governing decisions. GO condition 4 is met by Step 0 attempt 4: 268 passed, zero failed, exit 0 at `e2e4e1fd315989f72a3361e665ef2b0f60781641`. The contrary sentence in the plan is stale. The supplied confirmation that the latest shared backend is integrated was accepted; no branch switch or merge was performed.
- Before edits, an inline `python -` check used `subprocess.check_output(["git", "show", revision + ":" + path])` and `hashlib.sha256` on the returned bytes. All ten record digests matched the approval manifest at both reviewed revision `d523e97455545a2dcd64ed6b5eb23ab9d7b2540f` and HEAD (20/20 comparisons; exit 0). A final HEAD check passed 10/10 again (exit 0). `git diff HEAD -- docs/contract-gaps/` was empty. No record was edited.
- `git diff fff4131fad29a0d095dc80bb6f5f06c3b5aca19b HEAD --` for the four implementation files showed only the generic policy added by 01-08; the configuration, verifier and token middleware were unchanged from the evidence revision. The existing shared evaluator already implements the record 7 mismatch check.
- The development identity middleware was read and left unchanged. Its committed SHA-256 is `22e1987a11c0fd67e2d850ac82c9de4585074bbaf996424c55fd3e14bd09caaf`.

## Implementation

- Validated the comma-separated accepted-client list and exact client/application mapping, including invalid entries, duplicates, the 255-character limit, plain-object mapping shape, human applications only, precedence, sanitized errors and the deprecation warning. Legacy-only configuration keeps its original object shape and CSRM fallback; verification off reads only its flag.
- Added `createApplicationAccessTokenVerifier`, retaining RS256, issuer, expiry/not-before tolerance, Bearer type and subject checks. The verified authorized party must be accepted and present in the token audience. Its mapping supplies the application, including for multi-audience tokens.
- Kept the existing `createAccessTokenVerifier` function source unchanged, including its string result and existing configuration interface for consumers. The optional application settings extend the configuration without requiring changes to legacy callers.
- The production token middleware uses the application-aware verifier, requires exactly one active externalSubject match (lookup limit two), and sets both identity and client binding from that result. Rejected or unresolved identities leave both fields unset. Transport headers remain unchanged. Existing string-verifier injection remains supported for unchanged unit-test consumers.
- The registered generic policy delegates to the shared evaluator that already rejects mismatched bindings before loading grants; its comment now records this guarantee. Tests exercise both cross-application directions with a person holding grants in both applications.
- **Unbound CSRM callers remain accepted under the existing gate rules.** Record 7 requires refusal when a binding exists and differs from the route application; record 10 incorporates that rule and preserves CSRM behavior. Neither requires the broader unbound-caller refusal in 01-09. The Pending Todos suggestion was therefore not implemented. Unbound LMS callers remain refused by the existing evaluator.

Only the six listed implementation/test files were changed, plus this summary. The realm, development identity middleware, environment example, READMEs, configuration documentation and ADR 0004 remain unchanged. Committed defaults remain verification-off. No dependencies were added.

## Verification actually run

Commands ran from the repository root. No full backend suite was run.

| Command/check | Exit | Evidence/result |
| --- | ---: | --- |
| Inline `python -` digest and clean-record checks described above | 0 | 20/20 reviewed/HEAD comparisons before edits; final HEAD 10/10 |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` (first attempt) | 1 | Found unsupported `Object.hasOwn` in the configured library and a missing `destroy` member in the new runtime test type; both corrected |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` (after corrections) | 0 | All test sources and unchanged IAM live-gate helpers compile |
| `pnpm --dir apps/backend exec tsc --pretty false` | 0 | Backend emitted for the disposable Strapi runtime |
| `node --test --test-concurrency=1 --test-timeout=600000 apps/backend/.tmp/tests-dist/tests/lms-token-binding.unit.test.js` | 0 | 33 passed, zero failed |
| Combined targeted command below | 0 | 216 passed, zero failed/skipped; `apps/backend/.tmp/01-09-targeted-tests.log` |
| `pnpm --dir apps/backend exec tsc --noEmit --pretty false` | 0 | Backend typecheck |
| `git diff --check HEAD` | 0 | No whitespace errors |
| Inline `python -` compatibility/index assertions | 0 | Legacy verifier function source unchanged; development middleware, authorization matrix, matrix fixtures and served-operations test unchanged; index empty |

Combined targeted command, with stdout/stderr retained in the local ignored evidence log:

```powershell
node --test --test-concurrency=1 --test-timeout=600000 apps/backend/.tmp/tests-dist/tests/lms-token-binding.integration.test.js apps/backend/.tmp/tests-dist/tests/keycloak-identity.unit.test.js apps/backend/.tmp/tests-dist/tests/keycloak-identity.integration.test.js apps/backend/.tmp/tests-dist/tests/authorization-matrix.integration.test.js > apps/backend/.tmp/01-09-targeted-tests.log 2>&1
```

The existing token-verification and token-middleware tests are in `keycloak-identity.unit.test.ts` and `keycloak-identity.integration.test.ts`. They passed unchanged. The new integration tests combine locally signed tokens and an in-memory fake JWKS with the real disposable database and registered policies; they open no JWKS connection. Existing mounted identity tests use their loopback fake JWKS server. No live Keycloak or external identity-service access is required.

Coverage includes the configuration matrix, signed-token rejection cases, authorized-party audience matching, multi-audience binding, both application mismatch directions despite held grants, query/header attempts to change the binding, inactive/unknown/ambiguous identities, lookup/token failures, sanitized refusal/logging, transport preservation and development-bridge mutual exclusion and CSRM binding.

## Remaining gate

**Full standing gate: pending orchestrator.** This includes the full backend suite, CSRM typecheck/unit/E2E checks and fresh performance evidence required for shared backend edits. Targeted results do not claim that gate passed. Planning state and phase completion were not advanced. Stop here; do not execute a subsequent plan as part of this run.

## Orchestrator review

Reviewed the diff on 2026-10-22. One change made before commit:

- **Subject lookup filters on active accounts.** ADR 0004 requires the token `sub` to match exactly one *active* IdamBox User. The draft looked up every row with the subject (limit two) and refused when two came back, so an inactive row that shares the subject with the one active user would have refused that user. The query now filters `accountStatus: active` (limit two, exactly one required), and `lms-token-binding.integration` adds the inactive-plus-active case. `lms-token-binding.unit`, `lms-token-binding.integration` and `keycloak-identity.unit`: 48 passed, 0 failed.

Accepted as drafted: clearing `idamboxUser` and `idamboxClient` on entry to the token middleware. The middleware order is `scim-boundary`, `csrm-development-identity`, `csrm-keycloak-identity`; the development bridge is inert while verification is on and the SCIM boundary writes neither field, so the reset only fails closed.

Also in this batch, before 01-09: the 01-04..01-08 batch backend gate at `48112ba5` ran 2,627 tests, 2,613 passed, 6 failed, 8 skipped. All six were `exports.integration` cases with one cause, the grant cache held in a module-level map so that two loaded copies of the module kept separate caches; fixed in `d041f1c2`, with `exports.integration` and the three grant-cache test files passing 53/53. CSRM at `d041f1c2`: `typecheck` exit 0; `test --maxWorkers=6` 6,461/6,461 in 248 files.

## Standing gate

Passed on 2026-10-22; commands, revisions and results are in `01-09-GATE.md`.
