---
phase: "01-platform-authorization-and-the-go-no-go-gate"
plan: "09b"
type: "execute"
wave: 19
depends_on:
  - "01-09"
go_dependency: "required: explicit GO in docs/performance/lms-go-no-go.md"
contract_approval_dependency: "required: approved complete 01-02 batch manifest"
autonomous: true
requirements:
  - "PLAT-08"
decisions:
  - "P1-22"
  - "P1-24"
files_modified:
  - "docker/keycloak/import/idambox-realm.json"
  - "apps/backend/.env.example"
  - "apps/backend/README.md"
  - "docs/configuration/configuration.md"
  - "docker/README.md"
  - "docs/adr/0004-strapi-verifies-keycloak-access-tokens.md"
  - "apps/backend/tests/lms-token-binding.unit.test.ts"
must_haves:
  truths:
    - "P1-22, P1-24: local realm and documented audiences match verified binding while defaults remain off."
  artifacts:
    - path: "docker/keycloak/import/idambox-realm.json"
      provides: "Step 8: align local realm and audience configuration documentation"
    - path: "apps/backend/.env.example"
      provides: "Step 8: align local realm and audience configuration documentation"
    - path: "apps/backend/README.md"
      provides: "Step 8: align local realm and audience configuration documentation"
    - path: "docs/configuration/configuration.md"
      provides: "Step 8: align local realm and audience configuration documentation"
    - path: "docker/README.md"
      provides: "Step 8: align local realm and audience configuration documentation"
    - path: "docs/adr/0004-strapi-verifies-keycloak-access-tokens.md"
      provides: "Step 8: align local realm and audience configuration documentation"
    - path: "apps/backend/tests/lms-token-binding.unit.test.ts"
      provides: "Local realm client, scope, audience and redirect assertions activated after the realm exists"
  key_links:
    - from: "docker/keycloak/import/idambox-realm.json"
      to: "docker/README.md"
      via: "local LMS client and development port"
---

<objective>
Step 8: align local realm and audience configuration documentation.
Preparation changes preserve the currently active schema/guards. Activation is coordinated;
no required schema ships without its migration and guards. No partial rollout.
</objective>

<execution_context>
@.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-RUNBOOK.md
</execution_context>

<context>
@.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-CONTEXT.md
@.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-RESEARCH.md
@.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-RUNBOOK.md
@docs/migration/lms/MIGRATION-BRIEF.md
@docs/migration/lms/PHASES.md
@docs/adr/0007-app-scoped-grants-and-grant-cache.md

Execution preflight: read AGENTS.md, .planning/PROJECT.md, this workstream's PROJECT.md,
01-CONTEXT.md (P1-01..P1-27), 01-RESEARCH.md and 01-RUNBOOK.md. D-01..D-30 remain binding.
Run from the repository root. Any git diff --check HEAD here intentionally checks uncommitted formatting only; behavioral verification comes from the named tests and recorded measurements. Confirm the initial standing-gate baseline and integration
of the latest shared backend through the existing repository workflow; rerun plan review
against that revision before executing. Do not switch branches or merge nested history.
Write only inside this repository. $LMS_SOURCE is read-only. Do not copy secrets, .env*,
node_modules or Git history. Do not commit migration inputs reserved by D-30. Use
purpose-based commit messages without provenance annotations or attribution trailers.
No LMS features, production LMS types, Student/Tutor seeds, packages or job runner here.

Before any task, require explicit, attributable GO tied to the baseline evidence revision; PENDING, missing, ambiguous or NO-GO blocks this entire plan. Also require approval of every record in the 01-02 batch at its reviewed revision. GO alone is insufficient. Stop if either approval is absent or invalidated.

Approval and baseline preconditions (before every task and before every shared edit):
- Operator vanbui recorded explicit GO on 2026-10-21 in docs/performance/lms-go-no-go.md,
  tied to measured revision d50b7dd39a476e0000e327e5b9d820fcdca5cc8f and evidence digest
  96e0d30f5f75541ccffa8e6327b000d6a52b203ec21c546e84813639cc9e8e83. Revalidate its conditions.
- The manifest's Decision block records APPROVE by vanbui on 2026-10-21 for the whole
  ten-record batch at d523e97455545a2dcd64ed6b5eb23ab9d7b2540f. Its historical Pending
  header and the records' proposal headers do not replace that attributable decision.
  Approval is conditional on complete implementation coverage in these revised plans.
- Recompute SHA-256 of all ten records' committed bytes at the reviewed revision AND HEAD
  using git show and compare all ten with the manifest table before ANY shared edit.
  Also reject uncommitted record changes (git diff HEAD -- docs/contract-gaps/). Hash bytes
  directly, without shell text/line-ending conversion. Missing/mismatched digest or drift
  invalidating a record stops execution for review/re-approval; never edit a record here.
  Recheck affected shared-file baseline drift against the manifest's evidence revision.
- GO condition 4 is an independent blocking precondition for 01-03 onward: require a green
  full Step 0 CSRM E2E baseline on a quiet, awake host, with revision/command/exit/evidence
  recorded in 01-STEP0-BASELINE.md and covering the integrated application revision.
  The current record says condition 4 is not met. Historical failures or 'no new failures'
  do not satisfy it. This plan revision supplies no execution pass or waiver.

</context>

<tasks>
<task type="auto">
  <name>Align the local realm and all configuration documentation</name>
  <files>docker/keycloak/import/idambox-realm.json; apps/backend/.env.example; apps/backend/README.md; docs/configuration/configuration.md; docker/README.md; docs/adr/0004-strapi-verifies-keycloak-access-tokens.md; apps/backend/tests/lms-token-binding.unit.test.ts</files>
  <read_first>01-CONTEXT.md; 01-RESEARCH.md; 01-RUNBOOK.md; docs/contract-gaps/lms-platform-authorization-approval.md; the referenced approved records; docker/keycloak/import/idambox-realm.json; apps/backend/.env.example; apps/backend/README.md; docs/configuration/configuration.md; docker/README.md; docs/adr/0004-strapi-verifies-keycloak-access-tokens.md</read_first>
  <action>Add confidential idambox-lms in the existing realm with standard flow, basic default scope,
and its own included.client.audience mapper. Select the next free development port after CSRM's
by inspecting repository port assignments at execution; document that concrete value consistently
in docker/README.md and redirect/web origins (D-28), without changing other configuration files.
Use only the existing local-only secret convention documented there; never commit a production secret.
Update apps/backend/.env.example, apps/backend/README.md, docs/configuration/configuration.md
and docker/README.md with both new variables, exact validation/precedence, csrm-only legacy fallback,
human mapping limitation, unchanged x-csrm-identity-token plus API-token transport, and local realm setup.
Amend ADR 0004 with audience-list, azp mapping and application binding; preserve all other token
checks, compatibility export and development mutual exclusion. Parse the realm JSON and assert
client/basic/audience/redirect consistency in lms-token-binding.unit.test.ts, updating it in this
plan only after the realm client is added; 01-09 must not assert a not-yet-added realm client; existing single-client identity
tests remain unchanged and pass. Do not alter csrm-development-identity.ts or its binding.</action>
  <verify><automated>pnpm --dir apps/backend test</automated><fails_when>Any nonzero exit, failed named assertion, unapproved diff or missing required evidence.</fails_when></verify>
  <acceptance_criteria>Named tests and assertions pass with attributable revision, commands, exit status and evidence.</acceptance_criteria>
  <done>Named tests and assertions pass with attributable revision, commands, exit status and evidence.</done>
</task>
</tasks>

<verification>

Standing gate (D-21, P1-25): record actual revision, command, exit status and evidence:
- pnpm --dir apps/backend test (includes the unchanged CSRM authorization matrix).
- pnpm --dir apps/csrm typecheck
- pnpm --dir apps/csrm test
- pnpm --dir apps/csrm test:e2e
- Orchestrator, quiet machine, sequentially after all other jobs stop:
  pnpm --filter @csrm/web test:e2e --project=desktop e2e/performance.spec.ts
  Use the unchanged production-build runtime in apps/csrm/playwright.config.ts and
  docs/performance/phase-08-baseline.md; retain its five-sample rules and budgets.
  Copy apps/csrm/.tmp/performance/baseline-desktop.json into the run evidence before
  another run overwrites it. A breach blocks completion. Never weaken the spec.
- Shared content-type/config/contract changes require the exact approved 01-02 batch;
  compare current record revisions with the approval manifest before any such edit.
For documentation-only work the once-per-phase CSRM E2E evidence may be reused if
its measured revision still covers the application code; record that revision explicitly.
Shared backend edits require fresh performance evidence. Planned commands are not passes.
Missing or busy-host measurements remain incomplete and block the relevant exit.


</verification>

<success_criteria>
All must_haves are demonstrated by recorded evidence. All assigned tests and standing
gates pass unchanged. Checkpoints are satisfied by attributable records, never by a
passing test or this planning run. Completion does not waive downstream approvals.
</success_criteria>

<output>
Write 01-09b-SUMMARY.md here with commands actually run, evidence paths, revision,
remaining gates and deviations. A pending checkpoint is a pause, not plan completion.
</output>
