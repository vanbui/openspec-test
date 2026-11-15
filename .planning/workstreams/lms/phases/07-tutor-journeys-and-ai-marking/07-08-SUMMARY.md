---
phase: 07-tutor-journeys-and-ai-marking
plan: "08"
subsystem: api
status: complete
requires:
  - phase: "07-07"
    provides: Attributable approval for the optional Tutor queue contract
provides:
  - Strict optional awaiting-marking input in the shared specification and both generated clients
  - Fresh Tutor-only scope and null-safe unreleased predicate before count and pagination
  - Offline contract/scope assertions and real HTTP queue/release regression cases
requirements-addressed: [TUT-01]
requirements-completed: []
tech-stack:
  added: []
key-files:
  created:
    - apps/backend/tests/lms-writing-queue.integration.test.ts
  modified:
    - docs/references/specification.json
    - apps/backend/src/lms/http/schemas.ts
    - apps/backend/src/lms/writing/reads.ts
    - apps/backend/tests/lms-transport-contract.unit.test.ts
    - apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts
    - apps/lms/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/lib/api/generated/schema.d.ts
coverage:
  - id: queue-contract
    description: Strict optional queue input, additive operation metadata and unchanged route/grant identities
    requirement: TUT-01
    verification:
      - kind: unit
        ref: apps/backend/tests/lms-transport-contract.unit.test.ts
        status: pass
    human_judgment: false
  - id: queue-http
    description: Current Tutor population before count/page, unchanged defaults and publish/reset behavior
    requirement: TUT-01
    verification:
      - kind: integration
        ref: apps/backend/tests/lms-writing-queue.integration.test.ts
        status: unknown
      - kind: integration
        ref: apps/backend/tests/lms-endpoints-writing-tutor.integration.test.ts
        status: unknown
    human_judgment: false
---

# Plan 07-08 execution summary

The approved optional queue now selects only current tutored-class SUBMITTED unreleased non-own submissions before counting and paging. Implementation is ready for review; host verification remains pending and has a known contract-checker blocker. TUT-01 and the phase are not marked complete.

## Scope and authorization

Executed only 07-08. No other plan was started. All product/test edits are restricted to its eight `files_modified` paths; this summary is the only additional document. No commits, pushes, installs, network calls, sockets, external services, source-checkout writes or planning-state updates were performed. Build/check output remains inside the repository. The worktree was clean at entry. The local default-branch comparison showed no backend changes missing from this checkout; remote freshness was not checked under the offline restriction.

Before implementation, the plan's exact approval assertion passed for `docs/contract-gaps/lms-tutor-marking-queue.md`: one attributable approved operator/date line, dated 2026-11-13. The record's old proposal wording remains untouched; its explicit approval line and the operator's execution instructions authorize precisely this queue change.

## Task outcomes

1. Added only optional `queue=awaiting-marking` to the existing GET. Added conditional `x-lms-scope` documentation and an operation description. The backend snapshot has the same closed literal input. Existing page/default/size/class rules, all response schemas, route/grant identities, CSRM and SCIM operations remain intact. Both clients were regenerated using their existing `api:generate` scripts. **The CSRM generated diff is additive:** `queue?: "awaiting-marking"` on this LMS GET and its updated description; no CSRM operation/type behavior changed.
2. Queue admission reuses the request-bound grant decision and requires the explicit LMS Tutor role to hold this GET. Membership is reloaded; collection and per-row detail decisions use only the Tutor branch. The database filter intersects the intact parent chain, optional class, SUBMITTED status, explicit null-safe unreleased branches, and caller exclusion before the identical count/page queries. Stable documentId ordering and overflow-safe offsets are retained. Default reads and the separate counts operation are unchanged; recursive owner-first projection is retained.

The new HTTP suite creates 107 eligible rows plus draft/released/self/foreign/orphan boundaries. It checks complete 25/100 paging, ties, empty/out-of-range/overflow pages, inconsistent release metadata including null publication state, no-enrolment and enrolled Tutors, dual LMS Tutor/CSRM Analyst scope, fresh membership/parent changes, both Students, strict malformed queries, inactive/revoked/wrong-app/disabled admission, and refusal snapshots. Responses come from the real endpoint and are checked against the independent wire schema; no new browser stand-in response was introduced. The existing Tutor suite now checks inclusion before publish, exclusion after publish, return after reset, and self exclusion alongside existing Student privacy assertions.

## Passed offline verification

| Command / selection | Result |
| --- | --- |
| Plan's operator-approval `node -e` assertion | Passed before edits |
| `pnpm --dir apps/lms api:generate` | Passed; regenerated owned declaration |
| `pnpm --dir apps/csrm api:generate` | Passed; additive LMS GET declaration only |
| `pnpm --dir apps/backend run grading:build` | Passed |
| `pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs` | Passed |
| `pnpm --dir apps/backend exec tsc --pretty false` | Passed |
| `pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` | Passed; new HTTP suite compiles |
| `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-transport-contract.unit.test.js .tmp/tests-dist/tests/lms-release-projection.unit.test.js` | Latest results: transport/queue 8 passed, unchanged release projection 10 passed; zero skips. Transport file rerun separately after correcting its assertion capture |
| `pnpm --dir apps/lms typecheck` | Passed |
| `pnpm --dir apps/lms lint` | Passed; semantic scan 688 files, zero violations |
| `pnpm --dir apps/lms exec vitest run src/features/marking/marking-service.test.ts src/features/marking/marking-actions.test.ts src/features/writing/released-feedback.test.ts` | 3 files, 111 tests passed |
| `pnpm --dir apps/csrm exec vitest run src/lib/api/transport/server-client.test.ts src/lib/api/transport/server-client-oidc.test.ts` | 2 unchanged files, 98 tests passed |
| `git diff --check` | Passed |

The mandatory backend build/refusal/source/test compilation prefix was preserved in order before the compiled selections. Initial RED evidence: the two new contract tests failed because the queue parameter was absent and rejected; the original four transport tests passed. Compilation initially identified fixture input typing errors and an assertion-variable inference error, all corrected. The first combined GREEN run had 17 passes and one failure because the unit test captured extra population metadata; narrowing the captured assertion fields fixed it, and all 8 transport tests then passed. No production behavior was weakened to satisfy tests. HTTP RED/GREEN execution was unavailable under the socket restriction.

The offline scope unit exercises the production read function with injected admission/membership/database boundaries: identical complete filters for count/page, fresh Tutor-only scope despite a stale union, detail recheck refusal, empty/overflow suppression and denial before database access. It does not establish database SQL behavior or actual grant enforcement; those require the host suites below.

## Known blocker outside the permitted change set

`scripts/lms/check-phase4-contract.mjs` freezes the historical LMS list operation, all input snapshots and `x-lms-scope` against its earlier ledger/baseline (notably the checks near lines 238–255). It does not compose the newly approved queue record. `apps/backend/tests/helpers/lms-endpoint-runtime.ts` executes that checker through `readApprovedTestDetailOperation()` at module load. Consequently the HTTP tests are expected to refuse **before server boot** on the approved operation/input delta until this checker is amended. This is established by source inspection; no HTTP suite was executed or claimed passing.

The checker and its test file are outside 07-08's allowed paths and were left untouched. The orchestrator needs a separately authorized narrow amendment that composes the approved queue delta while preserving the frozen default contract, route/grant identities and other operations. Do not bypass or mock out this gate in the real HTTP tests. This limitation prevents a complete P7-22 compatibility claim in this run.

## Host-pending verification

Every command below is **not run**. HTTP/Strapi/database/browser commands require the host; API checks were explicitly reserved for the host. CSRM typecheck/lint are also reserved for the host because this run allowed the named LMS checks and offline selections. Re-run after the checker amendment. Pending is not passing; a skipped or unconfigured engine does not establish coverage.

First run the unchanged checker/tests against the approved additive composition:

```sh
node scripts/lms/check-phase4-contract.mjs --contract
node scripts/lms/check-phase4-contract.mjs --complete
node --test scripts/lms/check-phase4-contract.test.mjs
pnpm --dir apps/lms api:check
pnpm --dir apps/csrm api:check
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm lint
```

CSRM `api:check` regenerates and compares against HEAD. Before the orchestrator commits the approved generated delta, its git-diff check will report that intended change; validate the final committed review state. No standalone Strapi CLI server/build was started here; the following integration harnesses perform host-owned Strapi boots.

For each configured database engine, preserve the mandatory prefix in this order and run the exact reached backend selection. Record SQLite and PostgreSQL separately with actual counts and no skips:

```sh
pnpm --dir apps/backend run grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-writing-queue.integration.test.js .tmp/tests-dist/tests/lms-endpoints-writing-tutor.integration.test.js .tmp/tests-dist/tests/lms-endpoints-writing-student.integration.test.js .tmp/tests-dist/tests/lms-release-projection.unit.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-policy-isolation.integration.test.js .tmp/tests-dist/tests/served-operations.integration.test.js .tmp/tests-dist/tests/contract-catalogue.integration.test.js .tmp/tests-dist/tests/lms-transport-contract.unit.test.js .tmp/tests-dist/tests/lms-endpoints-contract.integration.test.js
```

Selection reasons: changed writing-list/read/input/projection boundaries; unchanged release/Student behavior; shared contract enumeration and route/authorization compatibility. The extra endpoint-contract suite reaches the historical checker directly. Engine configuration follows the existing disposable-database harness; this run did not configure or contact a database server.

Browser collection and execution are all **host-pending**, including every `--list` command. For each of `edbright` and `bproton`, set `IDAMBOX_LMS_THEME` accordingly and run both configured desktop/mobile projects. Stop manually started app/backend servers before the isolated harnesses:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts e2e/writing-release.spec.ts --list
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts e2e/writing-release.spec.ts
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep writing --list
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep writing
```

The Tutor queue UI remains the existing unavailable state until its separately owned plan; this run does not claim a browser queue workflow. The unchanged CSRM app-shell browser gate remains owned by 07-17. No runner/provider/performance path changed, so their suites were not selected. No full backend, application or browser suite was run.

## Handoff

No commits were created; the orchestrator owns review and commits. STATE.md, ROADMAP.md and REQUIREMENTS.md are untouched. Review this plan's diff, resolve the checker amendment under its own authorized scope, then run the host-pending commands and record actual evidence. Do not start another plan as a side effect of this summary.

## Host verification and review (2026-11-14)

Run on the macOS host after review of the whole diff.

**Checker amendment (orchestrator decision, for the operator to note).** The approved record lists `scripts/lms/check-phase4-contract.mjs` as a read-only consumer. In fact the checker freezes every LMS input against the Phase 4 ledger, so it refused the approved query parameter ("Input validator drift"), and the backend HTTP harness runs it at load. Following the Phase 6 test-detail precedent (`testDetailAddition`), it now composes the queue delta: the parameter, `x-lms-scope.queue` and the operation description, all as exact constants. The delta applies only when the queue record carries one `Operator approval: approved — name — date` line and quotes the exact parameter JSON. A partial activation, an unapproved or missing record, a widened enum or any other new parameter still refuses. No ledger, other operation, route, grant or schema rule changed. New checker test: 96/96 pass. The checker never froze this operation's description, because the operation is absent from the Phase 4 baseline snapshot; that was already true before this change.

- Review: the queue path requires the admitted explicit Tutor grant for this GET. It recomputes scope from the Tutor branch only, with fresh membership, and applies SUBMITTED, a null-safe unreleased complement and caller exclusion before both count and page. The default list is unchanged. No fault found.
- Test fault fixed: the new queue suite created a DRAFT with a submission time, which the lifecycle validator correctly refuses. Drafts now carry none.
- `grading:build`, maintenance-switch refusal, source `tsc` and tests `tsc`: pass.
- Backend selection (queue, Tutor and Student writing endpoints, release projection, CSRM `authorization-matrix` unchanged, LMS authorization matrix, policy isolation, served operations, contract catalogue, transport contract): 961 tests. 960 passed on the first run; the one failure was the queue suite fixture above, which then passed 6/6 alone.
- `check-phase4-contract.mjs --contract` and `--complete`: verified. LMS `api:check`: match. CSRM `api:check`: clean against the committed generated delta, which is additive (`queue?: "awaiting-marking"` and the description on this LMS GET only). CSRM typecheck: pass. CSRM transport tests: pass.
- Performance: not selected. This plan touches only the LMS writing list read, not a path the CSRM Phase 8 spec measures.
- Not run: browser specs (the queue UI is 07-09; no LMS page changed), real-Strapi browser proof (07-17), full suites. TUT-01 stays Pending until 07-09/07-17.
