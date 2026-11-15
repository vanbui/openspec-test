---
phase: 01-platform-authorization-and-the-go-no-go-gate
plan: "09b"
subsystem: authorization
status: complete
implementation: complete
standing_gate: covered by 01-09-GATE.md (no application code changed)
---

# Plan 01-09b: local realm and token configuration documentation

Executed only 01-09b on 2026-10-22 against HEAD `2cefd1c5b4a56aa3a6dc61de8f5be9665f4ec1c6` plus this run's unstaged changes. The seven listed files were changed, plus this summary. Nothing was staged or committed. Plans 01-10 and 01-11 were not started; planning state and phase completion were not advanced.

## Preconditions and review

- Accepted the supplied confirmation that operator vanbui's GO and whole-batch approval stand, the latest shared backend is integrated, and GO condition 4 is met by Step 0 attempt 4 at `e2e4e1fd`. The contrary sentence in the plan is stale. No branch switch, merge or baseline rerun was performed.
- Before shared edits, an inline Node check used `execFileSync("git", ["show", revision + ":" + path])` and SHA-256 directly on the returned bytes. All ten records matched the manifest at reviewed revision `d523e97455545a2dcd64ed6b5eb23ab9d7b2540f` and HEAD: 20/20 comparisons, exit 0. The final audit repeated these 20 comparisons successfully. `git diff HEAD -- docs/contract-gaps/` was empty throughout; no record changed.
- The first digest-check attempt exited 1 because its table-path matcher found zero records, before comparing digests or editing files. The corrected matcher included the full repository-relative paths and passed. No digest mismatch occurred.
- Reviewed the seven-file plan against HEAD and the manifest evidence revision `fff4131fad29a0d095dc80bb6f5f06c3b5aca19b`. The prior changes in these files were the application-flag documentation from 01-04 and the 01-09 unit tests. The realm, Docker README and ADR were unchanged from that evidence revision. No blocking scope or compatibility drift was found.
- Read `token-verification-config.ts`, `access-token-verifier.ts` and `csrm-keycloak-identity.ts` before writing documentation, plus `01-09-SUMMARY.md`, including its orchestrator review. Documentation follows the committed implementation: a present empty client list fails rather than falling back, legacy-only configuration retains its original shape, and subject lookup requires exactly one active match.

## Changes and decisions

- Added confidential standard-flow `idambox-lms` beside `idambox-csrm`, preserving every existing realm entry. It has S256 PKCE, the `basic` default scope and its own access-token audience mapper. Implicit flow, direct grants and service accounts remain disabled. Its fixture credential follows only the existing documented local-only naming convention.
- Selected **port 3001** under D-28. `apps/csrm/README.md`, the existing realm and local runtime commands assign CSRM 3000. Repository port searches found no assignment for 3001; numeric substring matches in timing fixtures are not port assignments. LMS redirects, web origin, post-logout URL and Docker documentation consistently use 3001. No other port configuration was changed.
- Documented both new variables, validation, presence-based precedence, exact mapping keys, human application slugs only, legacy conflict warnings and CSRM-only fallback. Preserved the single-client verifier compatibility contract, all token checks, active-user resolution, application binding, development mutual exclusion and the existing two-header transport.
- Added a dated amendment to ADR 0004; its original text is preserved verbatim apart from working-tree line endings. Added two parameterized realm consistency cases to the existing unit file; all original 01-09 tests remain intact.
- New environment settings are commented examples. All active assignments in the backend environment example remain identical to HEAD, including verification off and LMS off. Other environment examples and all source/configuration files outside the seven-file scope remain unchanged.

## Verification actually run

Commands ran from the repository root. The full backend suite, CSRM suites, performance gate, Docker and live Keycloak were not run, as instructed.

| Command/check | Exit | Result / evidence |
| --- | ---: | --- |
| Inline Node digest check described above, corrected attempt | 0 | Ten records at both reviewed revision and HEAD matched |
| `git diff --stat fff4131fad29a0d095dc80bb6f5f06c3b5aca19b HEAD -- <seven plan files>` and focused baseline diff | 0 | Prior shared-file changes reviewed as described above |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | 0 | Test sources and existing helpers compile |
| `pnpm --dir apps/backend exec tsc --pretty false` | 0 | Backend compilation passed |
| Inline `node -e` realm parse with `JSON.parse`, realm-name and unique-LMS-client assertions | 0 | Realm JSON parsed; exactly one LMS client |
| Targeted test command below | 0 | **50 passed, 0 failed, 0 skipped**; `apps/backend/.tmp/01-09b-targeted-tests.log` |
| Inline Node final digest/scope/preservation audit | 0 | `apps/backend/.tmp/01-09b-final-audit.log` |
| `git check-ignore apps/backend/.tmp/01-09b-targeted-tests.log apps/backend/.tmp/01-09b-final-audit.log` | 0 | Both local evidence logs ignored |
| `git diff --check HEAD` | 0 | No whitespace errors |
| `git diff --cached --name-only` | 0 | Empty index |

Exact targeted command:

```powershell
node --test --test-concurrency=1 --test-timeout=600000 apps/backend/.tmp/tests-dist/tests/lms-token-binding.unit.test.js apps/backend/.tmp/tests-dist/tests/lms-token-binding.integration.test.js apps/backend/.tmp/tests-dist/tests/keycloak-identity.unit.test.js > apps/backend/.tmp/01-09b-targeted-tests.log 2>&1
```

The final inline audit repeated raw-byte record hashing, parsed the realm, compared all pre-existing realm content to HEAD, checked the ADR is append-only, checked every existing unit-test body remains intact, compared all active environment assignments to HEAD, and asserted the seven-file tracked diff, untouched `apps/backend/src` and empty index. File reads, repository port searches and diff inspection supplied the review evidence; initial exploratory searches using nonexistent paths or PowerShell-incompatible path globs were corrected to existing directories.

The new realm assertions cover unique client ids, application mappings, confidential standard flow, local fixture convention, disabled alternative flows, `basic`, each client's own audience mapper and token-claim settings, S256 PKCE, exact callbacks, web origins and post-logout URLs. The existing integration test uses signed tokens and a local key set with disposable database state; no live identity service was used. These results establish compilation, static realm consistency and the named regression checks, not live realm-import or sign-in acceptance.

## Remaining gate

**Standing gate: pending orchestrator.** Targeted results do not replace the standing backend/CSRM/performance evidence or complete the phase. The orchestrator owns that review. This run stops at 01-09b, with all changes unstaged and uncommitted.

## Orchestrator review

Reviewed on 2026-10-22 and accepted without change. `idambox-lms` matches `idambox-csrm` field for field apart from its id, name, local-only secret, port and audience mapper; CSRM's web is on 3000, so 3001 is the next port (D-28). The documentation describes the code as it stands at `4a618663`, including the active-only subject lookup. Committed `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION` and `IDAMBOX_KEYCLOAK_PROVISIONING` stay `false`; the new variables appear only as comments.

Re-run by the orchestrator: both compilations exit 0; `lms-token-binding.unit`, `lms-token-binding.integration`, `keycloak-identity.unit` and `keycloak-identity.integration` 58 passed, 0 failed. No `apps/backend/src` or `config` file changed, so the standing gate recorded in `01-09-GATE.md` (backend at `4a618663`, CSRM E2E and Phase 8 performance at `3f538cc7`) still covers the application code; the realm client is verified live against Keycloak at 01-11.
