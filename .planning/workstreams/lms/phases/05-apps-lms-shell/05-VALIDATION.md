# Phase 5 verification strategy

Status: planned, not executed. No approval or implementation pass is asserted. The orchestrator owns every complete standing gate and all live stack, Docker, browser and E2E execution. Authors may run targeted socket-free checks only. Approval-dependent verification is BLOCKED until the single whole-batch checkpoint is approved.

## Mandatory gate for each plan

Run from repository root with current Node/pnpm, pnpm_config_verify_deps_before_run=false, quiet macOS i7-8750H/16 GiB host, recorded workers and idle-sleep prevention. Set TMPDIR/TMP/TEMP/browser profile/output paths to per-run repository-owned ignored directories before spawning children; verify real-path containment. Serialize apps/backend/dist consumers and use isolated databases/ports/build trees.

Each plan 05-01..05-07 separately requires:

- `pnpm --dir apps/backend test`, including unchanged CSRM authorization matrix.
- `pnpm --dir apps/csrm typecheck`.
- `pnpm --dir apps/csrm test --maxWorkers=6`.
- `pnpm --dir apps/csrm test:e2e`.
- `pnpm --dir apps/csrm api:check`.
- `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` for any shared backend/specification mutation; unconditional for 05-04, with unchanged budgets.
- Approved lms-prefixed gap evidence and successful exact pre-task verifier for every content-type/shared-contract change.

Run applicable package typecheck/lint/unit checks and design-token browser fixture, plus LMS typecheck/lint/Vitest/build/E2E/api:check when created. The complete exact commands are repeated in every PLAN verification. Before creation, LMS checks remain pending, while backend/CSRM baseline runs still belong to that individual plan. Before 05-05, five known EdBright failures block contrast acceptance; they are never a new waiver.

## Test introduction and acceptance mapping

| Plan/tasks | Introduced proof | Runner / timing | Current state |
| --- | --- | --- | --- |
| 05-01.1 | Pending/approved/implementation control and drift/path negative cases | Node tests, socket-free | Not written/run |
| 05-01.2..3 | Exact full pending batch and real blocking operator decision | Orchestrator; no implementation before approval | BLOCKED on future review |
| 05-02.1 | Strict scaffold, script/config and port-collision checks | Unit author; orchestrator build/smoke | Not written/run |
| 05-02.2 | Default/valid/invalid frozen theme and local fonts | Unit author; orchestrator actual build | Not written/run |
| 05-02.3 | Current-spec generation, stale comparator, private typed transport/two users | Unit author; orchestrator stale negative control | Not written/run |
| 05-03.1..3 | Sign-in, refresh/failure, safe returns, full cookie namespace, logout, development attestation/prod refusal | Unit author; orchestrator local OIDC/browser/Docker | Not written/run |
| 05-04.1 | Spec/catalogue/scope/inventory consistency and both-role Function | Node/unit author after approved batch | BLOCKED on approval |
| 05-04.2 | Real self endpoint, only Student relation boolean and refusal matrix | Orchestrator backend integration/full suite/performance | BLOCKED on approval |
| 05-04.3 | Both generated clients; boolean/unavailable parser/request isolation | Unit author and orchestrator api checks | BLOCKED on approval |
| 05-05.1 | Fixed seed/clock/browser/fonts/actors/routes, two stable CSRM captures per cell | Orchestrator BEFORE token inputs change | Not written/run |
| 05-05.2 | Exact four definitions, aliases, empty failures, seven pairs/theme, unrestricted axe, unchanged BProton/CSRM | Orchestrator fixture and same after matrix | BLOCKED on approval/before matrix |
| 05-05.3 | Separate actual LMS builds, SSR/computed theme, fonts/radii/focus, invalid input, env immutability | Orchestrator; initial sign-in then complete screen suite | Not written/run |
| 05-06.1 | Request-local effective access, safe route registry, Tutor/Student union, unavailable membership and modal shell | Unit author; orchestrator navigation E2E | Not written/run |
| 05-06.2 | Dashboard bounded six, own profile, redacted view models and separate absence/failure/429 | Unit author; orchestrator page checks | Not written/run |
| 05-06.3 | Scoped pagination/documentIds, safe meeting URL, modules and foreign refusal | Unit author; orchestrator scoped E2E | Not written/run |
| 05-07.1 | Complete Student/Tutor journey, independent users/apps, disabled accounts and no-enrolment | Orchestrator both-theme local production stack | Not written/run |
| 05-07.2 | All screen/states, axe 2.2 AA, keyboard, 375/1440/320px and 200% zoom | Orchestrator both themes | Not written/run |
| 05-07.3 | Every plan's complete current evidence and negative completeness controls | Node tests; orchestrator evidence validator | Not written/run |

Task checks never substitute full suites. A test authored now is not a reported pass. Each command/result names its producing orchestrator run, source tree, exact inputs, actor/theme and artifact paths. Failures, unavailable prerequisites and unapproved changes are recorded BLOCKED; no historical host comparison, Phase 3 exception, Phase 4 pass or final sweep replaces missing per-plan evidence.

## Acceptance matrix

Both actual themes cover sign-in, dashboard, profile, classes, class detail, open drawer and account menu. At 375x812 and 1440x900 plus 320px/200% zoom, cover loading/empty/populated/partial/error/refusal, long values and zero/one/many collections. Keyboard checks include skip link, focus-visible, modal focus containment/return/link-heading focus, Escape, resize/scroll cleanup and account arrows. Reduced motion and forced colours remain usable.

Student A/B separate classes, Tutor-only, enrolled Tutor, no-enrolment and dual-application Tutor/Analyst fixtures cover self/record scope. Test inactive/app-disabled, anonymous/cross-app credentials, production bridge refusal, two independent cookies/cache contexts and hostile return URLs. Inspect browser sessions/errors/props/logs for credential/guardian/roster/internal-ID leaks.

EdBright default and explicit BProton each have separate compiled output. Assert invalid theme fails and runtime env cannot alter compiled data-theme; seven measured pairs pass raw thresholds, fixture failure list empty and axe has no contrast exclusions. Exact stable CSRM before/after manifests retain double captures under pinned seed clock, browser/fonts/viewports/actors/routes and unchanged baseline. Never rebaseline to hide a regression.

## Execution controls

No external service calls, registry install/browser download, source checkout mutation, commit, branch/history mutation or automatic advance. The operator checkpoint authorizes only the reviewed batch. Uncovered content-type/identity/schema/package/harness changes require an amendment and renewed check; identity-contract change adds iam to affected workstreams. Missing local prerequisites are explicit blockers. All future evidence stays inside the repository.

