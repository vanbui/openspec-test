# Phase 1: Codebase cleanup - Context

**Gathered:** 2026-12-16
**Status:** Ready for planning

<domain>
## Phase Boundary

Remove provably unused and low-value code, screens, dependencies, schema elements and tests from `apps/backend`, `apps/csrm`, `apps/lms` and `packages/*`, in small verified batches, with no change in behaviour and two recorded signals for every deletion. A check then stops the same residue from building up again.

The brief (`CODEBASE-CLEANUP-BRIEF.md`) sets the ground rules, false-positive map, gates, stop-and-ask list and definition of done. This file records the answers to its open questions and corrections to its facts. Where the two differ, this file wins.

</domain>

<decisions>
## Implementation Decisions

### Scope and shape
- **D-01:** Cleanup stays one phase, with one context, one gate record and one verification (Q2). Phases 2 to 4 keep their numbers.
- **D-02:** Merging near-duplicates moves to Phase 4, Architecture (Q5). This phase reports them and changes none, so the brief's plan 01-05 is dropped and `CLEAN-05` belongs to Phase 4. The phase is deletion only.
- **D-03:** `packages/*` is cleaned too (Q6): dead exports and unused dependencies, each checked against every app and package that imports it. Do it after the web and backend deletions, which are what expose dead exports. `CLEAN-09` covers it.
- **D-04:** Both web apps get the full cleanup in the brief, exports and dead branches included, even though v3.0 will rebuild their UI. The rebuild should start from code that is all in use.

### Schema elements
- **D-05:** Unused attributes, components and content types are removed in this phase (Q3), behind one `docs/contract-gaps/` record. Work stops until the operator (vanbui) approves it. — **Reversibility:** one-way — at the next boot Strapi drops the column or table with its data, and only a database backup brings the data back.
- **D-06:** Strapi's automatic dropping stays on. Don't set `forceMigration: false` to keep old columns.
- **D-07:** The contract-gap record lists every column and table that will be dropped and states the effect on the Demo environment and on databases that developers keep. The affected workstreams get a "Shared platform notice" before the change is merged, so anyone can back up first.

### Screens and risky items
- **D-08:** Dylan decides for CSRM, and Van for LMS and the backend (Q4), each from the recorded evidence and a recommendation. No screen or `RISKY` item is removed without that decision. An unanswered item stays.
- **D-09:** The brief's five checks (section 5.4) are the evidence bar. Check 5 cannot read the csrm and lms `REQUIREMENTS.md`, because both were archived at the v2.0 closes. It reads `.planning/workstreams/{csrm,lms}/milestones/v2.0-REQUIREMENTS.md` (the lms file also holds the planned v3.0 requirements) and any v3.0 `REQUIREMENTS.md` that exists by then.

### Tests and gates
- **D-10:** A test is deleted only when another named test covers the same behaviour (Q7). No coverage tooling is added.
- **D-11:** Parts C2 (Windows-only failures, E2E attestation lifetime) and C3 (backend harness speed-up) of `docs/agents/test-suite-review-prompt.md` go to Phase 3, Hardening.
- **D-12:** The full backend suite runs once before the first deletion, as the baseline. This also closes the open start condition from the LMS v2.0 audit. (Q9)
- **D-13:** The full backend, CSRM E2E and LMS E2E suites each run once on the phase's final commit. This is the operator's exception to "Validation scope". Batches in between use targeted tests. (Q9)

### Order of work
- **D-14:** LMS web goes first, then CSRM web, never at the same time (Q10). That gives Dylan time to decide the CSRM items and avoids lockfile conflicts. `use_worktrees` stays `false`.

### Tools and recurrence
- **D-15:** The knip check is a step in the existing `sanity` job of `.github/workflows/ci.yml`, plus a root `package.json` command that every plan's gate runs (Q11). It starts as a warning, and an issue type becomes an error once its count is zero.
- **D-16:** The phase may close with the CI half of `CLEAN-08` recorded as unproven if GitHub still isn't running jobs. The local command must be proven either way.
- **D-17:** Ponytail is not used in this phase (Q8). Adopting it for v3.0 code is decided when v3.0 is scoped.

### Claude's Discretion
Chosen here without asking, because they follow from the answers or the repo's rules. Change them if planning finds a better fit.
- **Requirement ids:** `CLEAN-` is final (Q1). Phases 2 to 4 get their own requirements when each is scoped.
- **Knip and jscpd (Q8):** knip becomes a root devDependency, because CI and the gates need a pinned version. jscpd produces only a one-off report for Phase 4, so it runs through `pnpm dlx` at a pinned version and adds no dependency.
- **Plan numbering and waves** are the planner's. The brief's eight plans are a starting point: 01-05 goes, `packages/*` comes in, and 01-02 and 01-03 run in the order of D-14.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Phase scope and rules
- `.planning/workstreams/platform/CODEBASE-CLEANUP-BRIEF.md` — Ground rules (4), false-positive map (5), knip configuration (6), plans (7), gates (8), definition of done (9), metrics (10), stop-and-ask list (11)
- `.planning/PROJECT.md`, "GSD Workstreams" — Shared-backend rules and portable briefs
- `AGENTS.md` — Engineering rules and non-negotiables
- `SingleAgentPrompt.md`, "Validation scope" — How tests are selected (D-13 is the exception)

### Tests
- `docs/agents/test-suite-review-prompt.md` — Part A preconditions, Part B reruns and findings, Part C1 stale scripts. Parts C2 and C3 are out of this phase (D-11)
- `.planning/workstreams/lms/milestones/v2.0-MILESTONE-AUDIT.md`, "Full suite run" — Known failures and host-dependent tests to expect in the baseline run

### Contracts and schema
- `docs/references/specification.json`, `docs/references/served-operations.json` — API contract and served operations
- `docs/references/idambox-datamodel.jdl` — Domain model, updated with any schema removal
- `docs/contract-gaps/` — Form of the approval record
- `docs/contract-gaps/lms-phase-21-admin-operations.md`, section 10 — Which Strapi admin pages were retired and which stay

### Screens
- `.planning/workstreams/csrm/milestones/v2.0-REQUIREMENTS.md`, `.planning/workstreams/lms/milestones/v2.0-REQUIREMENTS.md` — Requirements for check 5 (D-09)

</canonical_refs>

<code_context>
## Existing Code Insights

Checked on 2026-12-16 at `44e7f9767`.

### Corrections to the brief
- **Strapi on removed schema elements (brief 5.5, fact 1), read from the 5.51.0 source:** `packages/core/database/src/index.ts` defaults `forceMigration` to `true`, and `schema/builder.ts` then drops removed columns and tables. `schema/diff.ts` drops only what Strapi's previously stored schema tracked, so hand-made tables are left alone. `apps/backend/config/database.ts` has no `settings`, so the default applies. Research still has to confirm this on a copy of a real database, join tables and the foreign keys included.
- **LMS Strapi admin pages:** the Phase 21 retirement looks complete. `apps/backend/src/admin/app.tsx` registers two menu links, online tests and offline exams, and both stay until LMS v3.0 Phase 23. Look only for leftovers of the retired operations. Don't propose the authoring pages.
- **More programmatic admin routes than brief 5.2 lists:** `apps/backend/src/lms/omr/routes.ts` and `apps/backend/src/lms/authoring/routes.ts` also call `host.server.routes({ type: "admin" })`.
- **CI:** the `sanity` job's timeout is 30 minutes, not 15. Its header explains why it is one job (each job is billed as whole minutes), which D-15 follows. The recent runs all fail within seconds because GitHub won't start jobs while the account has a billing or spending-limit problem.
- **`design-mock-up/`** (about 55,500 lines, added after the brief) is outside the pnpm workspace and nothing in the repo refers to it. It is out of scope: exclude it from knip, jscpd and the metrics. A hit in it never counts as a consumer.

### Established Patterns
- `apps/backend/database/migrations/` holds only `.gitkeep`. There is no migration practice to follow.
- `packages/*` is about 2,600 lines. `web-auth` is the largest at about 830.

### Integration Points
- `.github/workflows/ci.yml` (`sanity` job) and the root `package.json` scripts, for the knip check.
- `AGENTS.md`, for the two new rules in the brief's plan 01-08.

### Leads for the candidate list
- `@radix-ui/react-dialog` in `apps/csrm/package.json`: csrm's Phase 10 deferred items say nothing imports it any more, and `git grep` finds no import in `apps/csrm/{app,src}` or `packages/`. Finish the repo-wide search and run knip before listing it as `SAFE`.

</code_context>

<specifics>
## Specific Ideas

- `node_modules` is not installed in the checkout this discussion used. Plan 01-01 needs an install before any baseline.
- The operator needs to fix the GitHub billing or spending limit before the CI check can be proven. That is outside this phase's work.

</specifics>

<deferred>
## Deferred Ideas

- **Merging near-duplicates** (`CLEAN-05`): Phase 4, Architecture, starting from this phase's duplicate report.
- **Windows-only test failures, E2E attestation lifetime and backend harness speed-up:** Phase 3, Hardening.
- **Security findings met during cleanup:** written down for Phase 2, not fixed here.
- **Ponytail as a standing rule for new code:** decided when v3.0 is scoped.

</deferred>

---

*Phase: 1-Codebase cleanup*
*Context gathered: 2026-12-16*
