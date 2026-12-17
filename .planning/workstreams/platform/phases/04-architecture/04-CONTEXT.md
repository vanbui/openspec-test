# Phase 4: Architecture - Context

**Gathered:** 2026-12-17
**Status:** Ready for planning

<domain>
## Phase Boundary

Give each responsibility in `apps/backend`, `apps/csrm`, `apps/lms` and `packages/*` one home, set the import direction between modules, move the accepted shared modules, and enforce the result with a local command and a CI step. Behaviour doesn't change, with one agreed exception: CSRM AI jobs survive a restart (D-02, D-03).

The brief (`PLATFORM-04-ARCHITECTURE-BRIEF.md`) sets the scope, ground rules, seed candidates (A1 to D1), gates and stop-and-ask list. This file answers its section 14 and corrects some of its facts. Where the two differ, this file wins.

</domain>

<decisions>
## Implementation Decisions

### How much code moves
- **D-01:** Phase 4 refactors as well as decides (Q2): the backend shared modules and dependency direction, the shared web modules, and the near-duplicates of `CLEAN-05`. It isn't cut after the backend plans.
- **D-02:** CSRM's AI jobs move onto `platform/jobs` in this phase (A7, Q6). This covers all the in-process AI job registries: questionnaire generation, assessment drafts, questionnaire proposals, risk proposals and residual reassessment. — **Reversibility:** costly — job state moves from memory to `idambox-job` rows, and every CSRM AI workflow and its tests change with it.
- **D-03:** A job cut off by a restart runs again once. A job that fails on its own stays failed until an analyst retries it, as today. The runner's automatic retries aren't used for CSRM AI jobs. The resumed run is the only agreed behaviour change.
- **D-04:** The request-body middlewares (A8, Q7) merge into one body module with a per-route limit table. The request order, limits and answers stay exactly as they are. R-08-04 stays open.
- **D-05:** `apps/backend/src/lms/http/schemas.ts` is generated from `docs/references/specification.json` by a script, and a check fails when it is out of date (A10, Q8). Runtime validation doesn't change. The contract scripts named after phases (C2) are then simplified to one check per area, without weakening what they guard.

### Explore step, records and owners
- **D-06:** The plan's agent follows the written method of the `improve-codebase-architecture` skill (mattpocock-skills 1.3.1), reading `CONTEXT.md` or `CONTEXT-MAP.md` wherever the skill says `GLOSSARY.md` (Q3). It can't invoke the skill, which only a person can start. Areas go in the order backend, packages, LMS, CSRM. Results go into `04-CANDIDATES.md`, and the owners decide from that list. Don't create a `GLOSSARY.md`.
- **D-07:** A new candidate that the explore step finds joins this phase only if its owner accepts it, its risk is low, and it is inside modules that a plan already touches. Anything larger is recorded in `04-CANDIDATES.md` as deferred.
- **D-08:** Domain docs (C3, Q4): a root `CONTEXT-MAP.md` points to one context each for CSRM, LMS, IAM and platform. `AGENTS.md` keeps the repo-wide rules, and app-specific rules go into short per-app guides. `docs/architecture/overview.md` describes all three apps and the shared backend. Do this before the explore step, so that it reads the right terms.
- **D-09:** Only lasting decisions get an ADR: those that a later maintainer would otherwise reopen or undo. Expected ones are the backend import direction, CSRM jobs on the platform runner, the body module, and the generated LMS schemas. Every other accepted, rejected or deferred candidate gets one line with its reason in `04-CANDIDATES.md`. This replaces the brief's "every candidate has an ADR" (sections 2, 5 and 10).
- **D-10:** Owners (Q13): Dylan decides for CSRM. Van decides for LMS and the backend, and also for `platform/` and `packages/*`. Dylan is told of each shared change through a shared platform notice before it is made, and can object.

### Boundary enforcement
- **D-11:** dependency-cruiser is added beside the existing checks (Q5): a pinned root devDependency, a root command, and a step in the `sanity` job of `.github/workflows/ci.yml`. The package boundary script stays, because it also checks manifests, TypeScript configuration and computed imports, but it moves out of `scripts/lms/`. The CSRM guard tests stay.
- **D-12:** Backend import direction: `platform/` imports no other layer. `iam/` and `keycloak/` together form one identity layer, which may import `platform/`. `csrm/` and `lms/` may import both, and never each other. The cycle between `iam/` and `keycloak/` is accepted.
- **D-13:** `csrm/` must not import `api/` (A6). Phase 4 moves only the few services that `csrm/` imports most. Dylan approves the list before anything moves.
- **D-14:** Every rule blocks new violations from its first day. Existing violations go into a committed list that may only get shorter. This replaces the brief's "start as a warning" (section 7).

### Tests and order
- **D-15:** The backend harness speed-up (D1 in the brief, part C3 of the test review prompt) is the first plan (Q11). The before and after runs must show the same tests with the same results.
- **D-16:** The full backend, CSRM E2E and LMS E2E suites run once on the final code commit. The full backend suite also runs once after the last backend plan, before the web plans (Q10). Other gates use targeted tests.
- **D-17:** Plans run one after another, and `use_worktrees` stays `false` (Q14).

### Claude's Discretion
Defaults that were shown to the user and not changed:
- **Requirement ids (Q1):** `CLEAN-05` stays, and `ARCH-01` onward cover the rest.
- **Web UI (Q9):** visual components and the two UI kits (B7) wait for v3.0, whose design ADR decides on a shared `packages/ui`.
- **Sign-in middlewares (A3):** they move into the shared layers, but every registered `global::` name stays the same.
- **`CLEAN-05` covers:** B1 (web transport), B2 (test helper), B3 (TypeScript config), B4 (risk table logic), B5 (session, access and return-to helpers), A11 (LMS backend pairs) and the non-visual parts of B6 (CSRM pairs).
- **Aliases (C4):** one name each, then knip's `duplicates` becomes an error.
- **ADR numbers (Q12):** they start at 0013. Sealed Room takes the next free number when it is recorded.
- **Plan split, module names and file layout** are the planner's. The brief's section 8 is a starting point.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope and rules
- `.planning/workstreams/platform/PLATFORM-04-ARCHITECTURE-BRIEF.md` — Ground rules (4), seed candidates (6), rules (7), plans (8), gates (9), stop-and-ask list (12)
- `.planning/workstreams/platform/CODEBASE-CLEANUP-BRIEF.md` §5.2, §8 — String-loaded paths, and the gates that still apply
- `.planning/PROJECT.md`, "GSD Workstreams" — Shared-backend rules
- `AGENTS.md` — Engineering rules and non-negotiables
- `SingleAgentPrompt.md`, "Validation scope" — Test selection (D-16 is the exception)

### Earlier results
- `.planning/workstreams/platform/phases/01-codebase-cleanup/01-METRICS.md` — Baseline metrics and the duplicate report
- `.planning/workstreams/platform/phases/01-codebase-cleanup/01-CANDIDATES.md` — Items kept for Phase 4, and "Handed on"
- `.planning/workstreams/platform/phases/03-hardening/03-VERIFICATION.md` — Expected full suite results
- `docs/agents/test-suite-review-prompt.md`, C3 — Harness speed-up, its preconditions and guardrails

### Architecture and contracts
- `docs/adr/0008-platform-job-runner-instead-of-pg-boss.md` — The runner's design and accepted limits (D-02)
- `docs/adr/0002-keycloak-provisioning-blocks-the-user-write.md`, `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md` — Identity writes and the sign-in path (A3, A4)
- `docs/security/phase-08-residual-risks.md`, R-08-04, R-08-36, R-08-50 — Accepted risks that D-02 and D-04 touch
- `docs/contract-gaps/phase-21-ai-job-history.md` — How CSRM AI job history is stored today (D-02)
- `docs/references/specification.json`, `docs/references/served-operations.json` — API contract; source for D-05
- `docs/references/idambox-datamodel.jdl` — Domain terms
- `docs/agents/domain.md`, `CONTEXT.md`, `docs/architecture/overview.md` — Domain docs to restructure (D-08)
- `knip.jsonc`, `packages/eslint-config/README.md` — Existing static checks (D-11)

</canonical_refs>

<code_context>
## Existing Code Insights

Checked on 2026-12-17 at `ad5f51f2b`.

### Corrections to the brief
- **`platform/` has more outward imports than the brief lists.** `platform/effective-grants.ts` imports `iam/identity/source-principal`, `platform/jobs/registry.ts` imports `iam/keycloak-sync/config`, and `platform/` has two imports of `keycloak/`. D-12 forbids all of them, so they join A2 and A3 as candidates.
- **`iam/` and `keycloak/` import each other** (9 and 2 imports). D-12 accepts this.
- **The architecture skill is installed** as a user-level plugin, so nothing needs adding to `skills-lock.json`. It proposes ADRs only for lasting rejections, which matches D-09.
- **`lms/` imports `policies/` 23 times**, 20 of them `lms-record-scope`, and `policies/` imports `api/csrm-*` 12 times. Decide where `policies/` and `middlewares/` sit when writing the D-12 rules.

### Constraints on moving CSRM jobs (D-02, D-03)
- The runner takes one job per poll per instance and doesn't overlap jobs. A long CSRM AI call could hold up Keycloak sync and LMS feedback. The plan has to prevent that.
- `IDAMBOX_JOB_ATTEMPT_MS` defaults to 30 s, below the AI request timeout (`CSRM_AI_REQUEST_TIMEOUT_MS`, 60 s by default). Each handler sets its own `attemptMs`, and the lease must stay longer than it.
- `IDAMBOX_JOB_POLL_MS` defaults to 5 s, while CSRM jobs start at once today.
- A `dead-letter` row needs `attempts` to have reached `maxAttempts`. A first-attempt failure that must not retry (D-03) therefore needs a state that the record rules allow.
- Job payloads are limited to 65,536 bytes, and a job keeps only an error code. CSRM also shows a safe failure message and attachment ids.
- User deletion is refused while any job references the user.
- The questionnaire proposal registry keeps single flight per key, lets any permitted analyst retry, and drops finished jobs after an hour. Those rules stay.
- A new field on `idambox-job` or `csrm-ai-run` is a contract change: it needs an approved `docs/contract-gaps/` record first.
- R-08-36 also covers the malware re-scan scheduler and the reminder run, which D-02 doesn't move. Expect to narrow that risk, not close it.

### Reusable Assets
- `apps/backend/src/platform/jobs/` — Runner, typed registry and store, already used by IAM and LMS
- `packages/strapi-client`, `packages/web-auth` — Homes for B1 and B5
- `@idambox/online-test-grading`, `@idambox/math-markdown` — The pattern for a package that the backend and web share (B4)
- The web apps' `api:check` — The pattern for checking a generated file (D-05)

### Integration Points
- `apps/backend/config/middlewares.ts` — Middleware order, which D-04 must preserve
- `.github/workflows/ci.yml` (`sanity` job) and root `package.json` — The new boundary command
- `packages/*/package.json` `lint` scripts and `check-package-boundaries.test.mjs` — They name the package script's path, so they change when it moves (D-11)

</code_context>

<specifics>
## Specific Ideas

- The boundaries should be in place before the v3.0 UI rebuilds, so new screens are built on them.
- GitHub still isn't running CI jobs (Phase 1, D-16). The phase may close with the CI step recorded as unproven, but the local command must be proven.

</specifics>

<deferred>
## Deferred Ideas

- **Checking sign-in before parsing uploads (R-08-04):** a later security change, made in the one body module that D-04 creates.
- **Configuration store refresh across processes (R-08-50), the re-scan scheduler and the reminder run:** the production deployment design (workplan item 10).
- **Splitting `iam/` from `keycloak/`:** not planned; the cycle is accepted.
- **Moving the rest of CSRM's domain logic out of `api/`:** later CSRM work, guided by the violation list (D-14).
- **A shared `packages/ui`:** the v3.0 design ADR.

</deferred>

---

*Phase: 4-Architecture*
*Context gathered: 2026-12-17*
