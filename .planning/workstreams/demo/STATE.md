---
gsd_state_version: "1.0"
milestone: v1.0
milestone_name: Demo Environment
status: planning
stopped_at: "Phase 5 complete 2026-11-04; Phase 6 discuss is next"
last_updated: "2026-11-04T00:00:00.000Z"
last_activity: 2026-11-04
progress:
  total_phases: 6
  completed_phases: 5
  total_plans: 5
  completed_plans: 5
  percent: 83
current_phase: 6
current_phase_name: CI/CD and post-deploy smoke test
---

# Project State

## Project Reference

See: `.planning/workstreams/demo/PROJECT.md` (updated 2026-11-02)

**Core value:** A presenter can bring up a known-good IdamBox, locally or on AWS, and walk through the same Showcase scenarios with real sign-in and real authorisation.
**Current focus:** Phase 6: CI/CD and post-deploy smoke test

## Current Position

**Shared platform notice (2026-12-17, from the platform workstream):** platform Phase 4 is complete on the working branch. It moved shared code for design reasons only: no operation, grant, content type or response changed. The summaries and the decision list are in `.planning/workstreams/platform/phases/04-architecture/`.

- **Import direction:** backend code imports in one direction: `utils/`, then `platform/`, then identity (`iam/`, `keycloak/`), then products, and `csrm/` and `lms/` never import each other (`docs/adr/0013-backend-import-direction.md`). `pnpm boundaries` fails on a new import against it and on a stale entry in `scripts/boundaries/known-violations.json`, which may only shrink. CI runs it.
- **Backend tests:** a harness file copies a seeded database instead of seeding its own, and an unchanged backend compiles once. A test of a schema or the first start asks for `freshDatabase: true`. Two processes can't share one database file.
- No change to images, Compose or the Demo's settings. `demo:bootstrap` keeps its command. The local showcase was rebuilt and checked for the personas on 2026-12-17 (`04-VALIDATION.md`, "Showcase").

**Shared platform notice (2026-12-17, from the platform workstream):** platform Phase 3 fixed or accepted every Phase 2 finding. It changes the shared platform on the working branch. No content type, grant or JSON operation changed. The summaries are in `.planning/workstreams/platform/phases/03-hardening/`.

- **Uploads:** `global::multipart-boundary` answers 415, 413 or 401 before a body is kept. A new route that takes a file must be added to `UPLOAD_ROUTES` (`apps/backend/README.md`, "Upload routes").
- **Strapi 5.66.0:** every Document Service write now runs in a savepoint with its own transaction object. A guard that ties a write to a transaction uses `isWithinTransaction` (`apps/backend/src/platform/database-transaction.ts`), never `===`.
- **Keycloak 26.8.3:** a realm imported before 2026-12-16 needs a fresh import, or the backend's admin calls get 401 (`docker/README.md`). Accounts lock for 1 to 15 minutes after 10 failures, and passwords need 12 characters.
- **CI:** `node scripts/check-audit.mjs` fails on a high or critical advisory that `scripts/audit-accepted.json` does not name.
- **Before the next deploy:** the instance needs `STRAPI_ADMIN_PASSWORD` in its settings and a `DEMO_PERSONA_PASSWORD` of at least 12 characters, and then a `reset` for the new realm, which discards its data. Until that deploy, check that the running Demo has a Strapi administrator.
- **Edge and instance:** the edge refuses `/scim` and administrator registration, and limits body sizes. Only the backend's fixed address reaches the instance role. None of this has run on AWS.
- **Showcase:** `bootstrap` creates the first Strapi administrator. `verify` looks for "My classes".

**Shared platform notice (2026-12-16, from the platform workstream):** platform Phase 2 reviewed the code and dependencies for security. It changed no code. The findings are in `SECURITY_TASK.md` and `docs/security/dependency-audit-platform-phase-02.md`, and platform Phase 3 plans the fixes. For this workstream:
- **High:** anyone can register the first Strapi administrator on the Demo while none exists. Check the running Demo, and register one after each start or reset until it is fixed.
- **Low:** the edge publishes `/scim/v2` and Keycloak's `master` realm, and every container can read the instance's cloud credentials.
- Node, Caddy and Mailpit are behind. `postgres:16-alpine` and `clamav:stable` are floating tags.

**Shared platform notice (2026-12-16, from the platform workstream):** platform Phase 1 removes code that nothing uses, on the working branch. No operation, grant, content type or response changed. The full list is in `.planning/workstreams/platform/phases/01-codebase-cleanup/01-CANDIDATES.md`.
- **The Strapi Cloud plugin** is gone from the backend, so the Strapi admin no longer shows its deploy page.
- **Approved by vanbui on 2026-12-16:** Part A of `docs/contract-gaps/platform-phase-01-unused-schema-elements.md` drops three columns, and whatever they hold, when the Demo environment next starts on this build. **Run the record's three counts there first.**

**Shared platform notice (2026-12-06, from the csrm pilot's ruling P22-E1):** csrm Phase 22 (the Admin role and configurable lists) changes the shared platform on the working branch. Each item names the csrm plan that lands it; iam's milestone is closed, so iam's items are a reviewed exception, disclosed here.
- **The six other-workstream files** (22-04): iam's `apps/backend/tests/iam-human-selectors.integration.test.ts` (its administration system-owner test writes as the Admin) and `docker/midpoint/e2e/journey-seed.test.mjs` (its realm digest re-pinned after proving the realm's diff since `d7bd49f76` is exactly lms's `2cc21984b` and `45ebba53b` plus avery.quinn: the pin was already stale at csrm's base); lms's `apps/backend/tests/lms-domain-development-people.integration.test.ts` (realm users 14 to 15); and the shared `docker/keycloak/import/idambox-realm.json` (the realm user avery.quinn), `apps/backend/src/keycloak/development-fixture-subjects.ts` (her fixed subject …5e05) and `docker/README.md` (her rows). lms's served count in `apps/backend/tests/lms-transport-identity.unit.test.ts` rises from 197 to 223 across the phase; its settings count stays 133.
- **The Administration writes move to the Admin** (22-04): the 24 reference writes (create, import, import preview, import template, import error report and update of Risk Types, Controls, Information Systems and Information Assets) leave `role.security_analyst` for the new `role.admin`; Security Analysts keep the reads.
- **`function.risk_assessment_requests.field_suggestions_api` loses `role.requestor`** (22-29): the suggestions read becomes the human Security Analyst's alone.
- **The Security Analyst agent's grants are withdrawn** (22-16): the agent keeps its own requests and loses the risk register; lms's `docs/contract-gaps/lms-requestor-migration.md:15` is narrowed by it.
- **The role-change middleware runs inside iam's provisioning transaction** (22-11): a role or status change to an IdamBox User, iam's provisioning writes included, writes a change-log row in the same transaction, and a rolled-back write leaves none.
- **22-11's C-W3 guard**: `role-change-recording-guard.unit.test.ts` fails on any source under `apps/backend/src`, iam's included, that writes IdamBox Users or Roles through the query layer or knex rather than the Document Service.
- **The demo Admin persona** (22-04): `docker/showcase/personas.json` gains Dana Ortiz (`dana.ortiz`, …5e22, holding only `Admin`), `docker/showcase/tests/lib.test.mjs` lists her, and showcase `02-assessment.spec.ts` creates its Information Asset as her instead of Bob. These were checked statically only; re-run the showcase after integrating.

**Shared platform notice (2026-11-08, from the csrm pilot, on the operator's delegation):** csrm Phase 17 (response rounds and the participant read) is complete on the working branch.
- **The realm import** gains one development user, `riley.chen`, with a local-only password, and csrm Phase 17.1 adds `morgan.lee`. (Corrected the same day: neither enters the rendered realm, whose people come from `personas.json` alone; `renderRealm` keeps only the realm's service accounts.)
- **Fixed Keycloak ids (2026-11-08, from the csrm pilot, at the operator's instruction):** `personas.json` gave `sam.reyes` `…5e03`, the id csrm's realm and `DEVELOPMENT_FIXTURE_SUBJECTS` have given `riley.chen` since csrm 17-02, so one id named two people. Sam now has `…5e21`, the first id of a demo-only range, clear of csrm's people (from `…5e01`) and lms's (from `…5e11`). Nothing else reads Sam's id: the showcase specs find personas by username, and the bootstrap adopts accounts by email. The new `apps/backend/tests/fixed-keycloak-ids.unit.test.ts`, in every workstream's Strapi gate, fails if one fixed id names two people, or one person has two ids, across the realm, the fixture subjects and `personas.json`. If the showcase adds `morgan.lee`, he keeps the realm's `…5e04`. `docker/README.md` (Signing in) records the ranges.
- **`apps/csrm/e2e/showcase/02-assessment.spec.ts`** walks surfaces Phase 17 changed: release readiness, Home's Released assessments and the participant page. It was checked statically:
  - it compiles under the web typecheck;
  - the CSRM helpers it imports are unchanged;
  - the strings it asserts still hold.

  It was not run, because it needs the stack. Re-run the showcase after integrating.
- **csrm Phase 17.1** replaces the v1 release with submit-for-acceptance and release-and-close. Its plan 17.1-18 therefore updates `02-assessment.spec.ts` to the new flow, in which Jane owns and accepts every risk before Bob releases and closes. Re-run the showcase once that phase lands.
- The demo's CI tests pass at HEAD (47/47).

Phase: 6 of 6 (CI/CD and post-deploy smoke test)
Plan: Not started
Status: Ready to discuss
Last activity: 2026-11-04 — Phase 5 complete: the operator gate passed, and the Showcase scenarios pass 14/14 against the Demo environment with the real AI provider (`05-VERIFICATION.md`)

Progress: [████████░░] 83%

## Performance Metrics

**Velocity:**
- Total plans completed: 5

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| 1 | 1 | 1 | - |
| 2 | 1 | 1 | - |
| 3 | 1 | 1 | - |
| 4 | 1 | 1 | - |
| 5 | 1 | 1 | - |

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions are logged in the Key Decisions table in `.planning/workstreams/demo/PROJECT.md`.
Recent decisions affecting current work:

- [Roadmap]: Terraform and the AWS demo are split into Phases 4 and 5, with the manual Squarespace A records between them.
- [Roadmap]: Everything is proven locally (Phases 1-3) before any AWS spend.
- [Phase 2]: The local stack serves https through a Caddy edge with its own root under `idambox.localhost`, and Keycloak runs in production mode locally as well (`02-CONTEXT.md`).
- [Phase 2]: The full stack measured 3.8-3.9 GiB in use, which Phase 4 uses to size the instance.
- [Phase 3]: Operator actions in the scenarios go through one seam (`apps/csrm/e2e/showcase/lib/operator.ts`); the Demo operator arrives with Phase 5.
- [Phase 3]: `demo:bootstrap` gained an additive `reference-data` command that loads the CSRM Risk Types.
- [Phase 4]: The instance is `t3.large` (8 GiB), not 16 GB, following the measured stack; `instance_type` is one variable if Phase 5 measures otherwise (`04-CONTEXT.md`, D-04).
- [Phase 4]: Terraform lives in `infra/demo/`, with the state bucket in its own stack `infra/demo/state/` and S3-native locking. ECR, the attachment bucket, SSM parameters and GitHub OIDC join the same stack in Phases 5 and 6.
- [Phase 4]: The instance role grants Session Manager and Run Command only, without the managed policy's read of every SSM parameter; metadata hop limit 1 (`04-REVIEW.md`).
- [Phase 5]: The Demo environment is base + local + `docker-compose.demo.yaml`, run by the same `showcase.mjs` on the instance over Run Command; `demo.mjs` publishes SHA-tagged images and deploys releases from a private bucket (`05-CONTEXT.md`, D-01 to D-03).
- [Phase 5]: Secrets are SSM SecureStrings under `/idambox/demo/secrets/` written by `demo.mjs`; Terraform writes only `config/` Strings (D-04).
- [Phase 5]: The console gate also covers Keycloak's `/admin`; under `/admin` a Bearer request passes to the console (D-05, `05-REVIEW.md` CR-01).
- [Phase 5]: Strapi trusts the edge through `IDAMBOX_TRUST_PROXY` (default off), the one shared backend change (D-06).
- [Phase 5]: Hop limit 2 so the backend container reaches the role for S3; the role may list the attachments prefix for the Demo reset (D-07, D-08).

### Pending Todos

- `docker/midpoint/reload.sh` and `reload.ps1` pass midPoint's administrator password on curl's command line inside the container. They belong to the IAM workstream (`02-REVIEW.md`, CR-02).

### Blockers/Concerns

- [csrm]: `apps/csrm/src/components/shell/notification-trigger.test.tsx` fails without this workstream's changes (recorded in Phase 1 verification).
- [Backend]: The full backend suite runs for over five hours on this host, and one long test can pass the 600-second limit when the machine is busy. Run alone, it passes (`02-VERIFICATION.md`).
- [Assessment]: No risk owner decision step is merged in CSRM; the scenario records it as not covered. Extend it when CSRM Phase 17 lands.
- [Operator follow-up]: `bc3e4f2e` carries a `Co-Authored-By` trailer; reword it before pushing. `apps/backend/.env.example` holds the first characters of a real OpenAI key (since `8495a372`, also on `main`); revoke and replace it in the owning workstream (`05-VERIFICATION.md`, "Operator follow-ups").
- [Phase 6]: The Windows fixes in `demo.mjs` (UTF-8 AWS CLI output, the temporary Docker config for ECR) do not apply on a Linux CI runner, but the same commands should run there unchanged.
- [Phase 6]: The smoke set is the `@browser-only` scenarios (Assessment, Access refused).
- [Phase 6]: The OIDC trust must follow the repository's real GitHub location, which the brief leaves open.

## Deferred Items

Items acknowledged and deferred at milestone close, most recent first:

| Category | Item | Status | Deferred At | Milestone |
|----------|------|--------|-------------|-----------|
| *(none)* | | | | |

## Session Continuity

Last session: 2026-11-03
Stopped at: Phase 5 complete
Resume file: None
Resume with: `/gsd-discuss-phase 6 --ws demo`
