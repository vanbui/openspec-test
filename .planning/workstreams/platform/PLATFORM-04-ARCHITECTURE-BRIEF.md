# Platform Phase 4 Brief: Architecture of apps/backend, apps/csrm, apps/lms and packages/*

**Workstream:** `platform` (`.planning/workstreams/platform/`).
**Milestone:** v1.0 Codebase health, the last of its four phases. Phases 1 (Codebase cleanup), 2 (Security review) and 3 (Hardening) are complete: 23 of 23 plans, closed on 2026-12-16 and 2026-12-17.
**Phase:** 4, Architecture. Directory `.planning/workstreams/platform/phases/04-architecture/`.
**Workplan item:** #5 Architecture, from "IdamBox workplan: next phase" (revision 20). Owners there: both. Claude Duet runs the architecture skill's explore step and writes up candidates; the developers grill, decide and refactor phase by phase.
**Stack, as read from main at `8c455371` (2026-12-17 08:36 Melbourne, PR #90):** pnpm 11.24, Turborepo 2.11, knip 6.56. `apps/backend` is Strapi 5.66.0 in TypeScript (zod 4.4), tests on `node:test`. `apps/csrm` and `apps/lms` are Next.js 16.4.6 on React 19.2.4, zod 4.6, Vitest 4.1 and Playwright 1.58. Keycloak 26.8.3. Shared code is in seven `packages/*`.
**Status:** Draft input for `/gsd-discuss-phase 4 --ws platform`. Section 14 lists the questions the discussion has to settle. Once settled, this file can live at `.planning/workstreams/platform/ARCHITECTURE-BRIEF.md`, beside `CODEBASE-CLEANUP-BRIEF.md`, and the ROADMAP's Phase 4 entry can name it the way Phase 1 names its brief.
**Start condition:** met on `8c455371`. No phase in any workstream is executing: `csrm` and `lms` are "Awaiting next milestone" after their v2.0 closes, `iam` has been idle since 19 Oct, and `demo` Phase 6 is still at "discuss is next". There are no open pull requests.

---

## 0. How this brief relates to the roadmap

`ROADMAP.md` already has Phase 4 with its goal ("A maintainer finds module boundaries that fit how the applications share code"), one requirement (`CLEAN-05`) and "Success Criteria: TBD". So there is nothing to create with `/gsd-phase`. The order is:

1. Save this brief at the workstream root (above) and point the ROADMAP's Phase 4 entry at it.
2. `/gsd-discuss-phase 4 --ws platform` with this brief. The discussion settles section 14 and writes `04-CONTEXT.md`, which wins where it differs from this brief, as `01-CONTEXT.md` did for Phase 1.
3. Add the phase's requirements to the platform `REQUIREMENTS.md` (Q1) and the success criteria to the ROADMAP.
4. `/gsd-plan-phase 4 --ws platform`, then execute.
5. After Phase 4: `/gsd-audit-milestone --ws platform` and `/gsd-complete-milestone --ws platform`. The v3.0 UI rebuilds start after that (workplan, "Sequence and milestones").

---

## 1. Context

### 1.1 What the workplan asks for (item #5)

- **Steps:** run the architecture skill (improve-codebase-architecture, Matt Pocock) per area, one at a time: backend, CSRM, LMS, shared packages. Record each accepted or rejected candidate as an ADR. Turn the `AGENTS.md` rules into enforced boundaries with dependency-cruiser, for example no raw `fetch` in page components, and web code reaches Strapi only through `packages/strapi-client`.
- **Timing:** before the UI rebuilds, so the new screens sit on the new module boundaries.
- **Tool verdict (workplan):** the skill finds shallow modules worth deepening, writes an HTML report of candidates outside the repo, grills you on the chosen one, and records ADRs. The repo already follows its conventions (`CONTEXT.md`, `docs/adr/`, `docs/agents/`). Its current version reads `GLOSSARY.md`, so point it at `CONTEXT.md` or pin the version that reads it. Use dependency-cruiser to enforce what is decided.

### 1.2 What Phases 1 to 3 produced for this phase

| From | What | Where |
|---|---|---|
| Phase 1, D-02 | Merging near-duplicates moved here. Phase 1 only reported them. `CLEAN-05` is this phase's one requirement so far | `phases/01-codebase-cleanup/01-CONTEXT.md`, `REQUIREMENTS.md` |
| Phase 1 | jscpd 5.4.3 report (at least 70 tokens): 534 clones, 11,582 duplicated lines in source (4.0%), and 925 clones, 10,659 lines in tests (3.1%). Its largest pairs are in section 6 | `phases/01-codebase-cleanup/01-METRICS.md`, "Duplicated lines" |
| Phase 1 | 8 duplicate exports that are aliases, such as `requestDraftSchema`. knip keeps `"duplicates": "warn"` with the comment "Phase 4 of the platform workstream decides them" | `knip.jsonc`, `01-03-SUMMARY.md`, `01-07-SUMMARY.md` |
| Phase 1 | Kept and "listed for Phase 4": `apps/backend/src/csrm/files/register-attachment-storage.ts` (only tests import it) and `packages/typescript-config/nextjs.json` (neither app extends it) | `01-CANDIDATES.md` |
| Phase 1 | The two apps' `performance-metrics` modules and tests are copies; their tests repeat because their subject does | `01-CANDIDATES.md`, "Tests" |
| Phase 1 | Metrics baseline and final counts, to compare against | `01-METRICS.md` |
| Phase 3 | Full suites green on `384589310`: backend 9,661 pass, 0 fail, 109 skipped; CSRM E2E 410 pass, 1 fail (known intermittent); LMS E2E 2,234 pass, 1 fail (known intermittent) | `phases/03-hardening/03-VERIFICATION.md` |
| Phase 3 | Part C3 of `docs/agents/test-suite-review-prompt.md` (cut the backend integration suite's boot and seed cost) is deferred, and "its preconditions hold now". A green backend run exists to compare against: 9,770 tests in 1 h 50 min | `STATE.md`, `03-08-SUMMARY.md` |
| Phase 3 | Accepted risks that have an architectural cause: R-08-04 (routes that take a file parse it before sign-in), R-08-36 and R-08-50 (job registries and the configuration store live in one Strapi process), R-08-44 (one upload provider, so private attachments show in the Media Library) | `docs/security/phase-08-residual-risks.md` |

### 1.3 What is still open and constrains this phase

- **CI does not run.** Every recent run of `ci.yml` fails within seconds (the last on 2026-12-16 21:35 UTC), because of the account's billing or spending limit (D-16). The CI halves of `CLEAN-08` and `HARD-07` are unproven. A dependency-cruiser step added here will be unproven too until that is fixed. Workplan item 11 (move the repo into a GitHub organisation on the Team plan) is the planned fix; the repo is still owned by a personal account.
- **The next backend start drops three columns** (`reviewComment` on the CSRM question, `videoEmbedUrl` on the LMS homework video and class recording). Before any deployment, run the three counts in `docs/contract-gaps/platform-phase-01-unused-schema-elements.md` on each database that must be kept. Phase 4 doesn't deploy, but a developer who boots against a kept database loses those columns.
- **The Demo isn't redeployed**, so the Phase 3 fixes don't apply there yet, and someone should check that the running Demo has a Strapi administrator. That is the operator's, not Phase 4's.

### 1.4 Size

From `01-METRICS.md` (final): source lines are backend 149,201, CSRM 118,551, LMS 18,877 and packages 882. Phase 1 removed only 0.4%, so the bulk is in use; the gains now come from structure, not deletion. Backend source by folder, counted on `8c455371` without tests: `api/` 60,555, `lms/` 40,096, `csrm/` 31,081, `bootstrap/` 6,246, `iam/` 3,161, `platform/` 2,870, `policies/` 1,537, `keycloak/` 841, `middlewares/` 785. `api/` holds 31 `csrm-*` and 37 `lms-*` content-type folders plus 7 shared ones.

---

## 2. Objective

Give each responsibility one home with a clear owner, make the dependency direction between `platform`, `iam`, `csrm` and `lms` (backend) and between the apps and `packages/*` (web) explicit, and enforce it, with no change in behaviour.

**Success looks like this:** each accepted or rejected candidate has an ADR; the near-duplicates that the discussion keeps in scope have one implementation (`CLEAN-05`); a root command and a CI step fail on a new boundary violation; the domain docs describe both applications; and the full suites give the Phase 3 results on the final commit.

---

## 3. Scope

### In scope

- **Backend module boundaries:** `apps/backend/src/{platform,iam,keycloak,csrm,lms,bootstrap,middlewares,policies}` and the content-type services under `src/api/*`, including shared code that lives under a product folder and is used by another (section 6, A).
- **Web module boundaries:** how `apps/csrm` and `apps/lms` reach Strapi, sessions and shared helpers, and what moves into `packages/*` (section 6, B).
- **Repo-wide structure:** the boundary checks, the LMS contract scripts, `knip`'s duplicate exports and the domain docs (section 6, C).
- **Near-duplicates (`CLEAN-05`),** starting from the Phase 1 jscpd report.
- **ADRs** for every decision, numbered from `docs/adr/0013` (Q12).
- **dependency-cruiser** rules, a root command and a CI step (section 7).
- **Possibly:** Part C3 of the test review prompt, the backend harness speed-up (Q11).

### Out of scope

- **UI redesign and UI-kit changes.** The v3.0 rebuilds replace both apps' screens. Moving shadcn components into a shared package now would be redone then (Q9).
- **Behaviour changes, new features, and API contract changes.** A move that changes an operation, a schema, a grant or `specification.json` needs a `docs/contract-gaps/` record and the operator's approval, as in every phase. The aim is to need none.
- **Security fixes.** A finding met here is written down for the operator, not fixed, unless it is a direct result of a move this phase makes.
- **`docker/`, `infra/` and the midPoint tools.** They belong to `demo` and `iam`. They still count as consumers.
- **Sealed Room.** Its placement study recommends its own repo (workplan item 12).
- **Production deployment design** (workplan item 10). Phase 4 may record what a multi-process Strapi would need (Q6), but deploys nothing.
- **Historical `.planning/` records.** They stay as written.

---

## 4. Ground rules for executors

1. **No change in behaviour.** A move or merge ships only when the tests that reach it pass before and after, unchanged. Where a merge would change a message, a status code or an ordering, stop and ask.
2. **Decide before moving.** Every structural change traces to a candidate in `04-CANDIDATES.md` with a decision and an ADR (accepted, rejected or deferred). No refactor rides along with another change.
3. **One move per commit,** for example `refactor(backend): move spreadsheets into platform`. Moves first, then merges, then the boundary rule that locks them in.
4. **Compatibility wrappers end here.** Phase 1 found several modules kept only so callers didn't have to change (section 6). A move updates the callers and removes the wrapper in the same plan, unless a test fixture or a compiled-path loader needs it; then the plan says which.
5. **Search for the string, not only the import.** Strapi loads policies, middlewares and routes by name (`global::…`, `api::…`), and CLIs run from `dist/`. A file moved without updating its registration string breaks at boot. The Phase 1 false-positive map (`CODEBASE-CLEANUP-BRIEF.md`, section 5.2) lists those load paths.
6. **Gate after every move** (section 9). A failing gate reverts the move.
7. **Follow the repo's own rules:** `AGENTS.md`, `.planning/PROJECT.md` ("GSD Workstreams") and `SingleAgentPrompt.md` ("Validation scope"). In particular: paths from the repository root, never name a branch, never run two agents on `apps/backend` at once, and before executing, pull in the latest backend changes from the other workstreams and re-run the plan check.
8. **Shared platform notice.** When a plan moves shared code that another workstream's plans name, add a notice to that workstream's `STATE.md`, as Phase 1 did.

---

## 5. Method

Per area, in this order (Q3): backend, then shared packages, then LMS web, then CSRM web.

1. **Explore (read-only).** Run the architecture skill's explore step on the area. It writes its HTML report outside the repo. Copy each candidate into `04-CANDIDATES.md` with: the files, the evidence (import counts, jscpd, size, callers), the proposed shape, its risk (`LOW`, `MEDIUM`, `HIGH`), the owner and the decision. Section 6 seeds this list.
2. **Grill and decide.** For each candidate, the owner (Dylan for CSRM, Van for LMS and the backend, Q13) accepts, rejects or defers. Each decision becomes an ADR, short where the candidate is small. Rejected candidates get an ADR too, so nobody proposes them again.
3. **Refactor** the accepted candidates, one plan per area (section 8).
4. **Enforce.** Add the dependency-cruiser rule that holds each accepted boundary (section 7).

**Before step 1:**

- The skill isn't in the repo's `skills-lock.json` (it lists only `doc-coauthoring`). Installing it, and which version, is the developer's choice (Q3).
- `docs/agents/domain.md` tells the skill to read `CONTEXT.md`, or `CONTEXT-MAP.md` if it exists. `CONTEXT.md` today is the CSRM glossary only ("IdamBox Cyber Risk Manager (CSRM)"), with no LMS term in it. The skill will under-read LMS and `iam` without one (Q4).

---

## 6. Seed candidates

Found by reading `main` at `8c455371`. They are leads for the explore step, not decisions. Counts are of relative imports between backend folders, tests excluded.

### A. Backend

| # | Candidate | Evidence | Proposed shape | Risk |
|---|---|---|---|---|
| A1 | **Shared code that lives under `csrm/`** | `lms/admin/exports/csv.ts` imports `csrm/spreadsheets/{csv-writer,neutralise,xlsx-writer}`. `lms/ai/authoring-provider.ts` and `lms/writing/feedback-provider.ts` import `csrm/openai-compatible-client` and its `CsrmAiProviderError` and `CsrmAiFailureCode` | Move spreadsheets (about 1,500 lines in `csrm/spreadsheets/`) and the OpenAI-compatible client (198 lines) into `platform/`, with neutral names. CSRM-only import logic stays in `csrm/` | LOW to MEDIUM: error names may appear in logs or tests |
| A2 | **File storage half-moved into `platform/files/`** | `platform/files/register-storage.ts` imports `csrm/files/private-local-provider.ts`, a 2-line re-export of `platform/files/private-local-provider.ts`. `csrm/files/register-attachment-storage.ts` is a wrapper only tests import (Phase 1). Both folders have `storage-port.ts` (CSRM 235, platform 158 lines) and `send-stored-file.ts` | Finish the move: one storage port, one provider, CSRM keeps only attachment policy, scanning and extraction. Move the three storage tests to the platform module | MEDIUM: storage tests drive shared code through the wrapper |
| A3 | **CSRM-named identity middlewares used by every app** | `platform/keycloak-auth-strategy.ts` imports `middlewares/csrm-keycloak-identity.ts` and `middlewares/csrm-development-identity.ts`. LMS routes use the same `idambox-keycloak` strategy (for example `api/lms-announcement/routes/announcements.ts`) | Move them under `platform/` (or `keycloak/`) with neutral names; keep the registered `global::` names stable or change them in one commit with their route configs | HIGH: authentication path. Stop-and-ask item |
| A4 | **`iam` depends on LMS internals** | `iam/identity/register-identity-writes.ts` imports `lms/model/tutor-authority`; `iam/identity/write-context.ts` imports `lms/enrolment/approve` (`consumeEnrolmentIdentityCreate`) | Invert: `iam` exposes a hook that LMS registers, so identity doesn't know about LMS. Ties in with Phase 1's handed-on R-5 (the old approval functions stay until four LMS test files move to the portal's approval service) | HIGH: identity writes and SCIM. Owner: Van, with `iam` notice |
| A5 | **`bootstrap` and `iam` import each other** | `iam/{scim/token-cli,password-setup/resend-cli,demo/bootstrap-cli}.ts` import `bootstrap/boot-mode` and `bootstrap/seed-assessment-workflow`; `bootstrap` imports `iam` 7 times | Move `boot-mode` into `platform/`; the demo CLI's CSRM seed call goes through one entry point | MEDIUM: CLIs run from `dist/` |
| A6 | **`csrm/` and `api/csrm-*` import each other heavily** | `api/csrm-*` → `csrm/`: 440 imports; `csrm/` → `api/csrm-*`: 110. `policies/` → `api/csrm-*`: 12. The largest CSRM services are in `api/`: `assessment-workflow.ts` 1,901 lines, `assessment-scope.ts` 1,859, `contest-points.ts` 1,394 | Decide one direction: content-type folders hold Strapi's controllers, routes and thin services; domain logic lives in `csrm/` and never imports `api/`. LMS already mostly follows this (`api/lms-*` → `lms/`: 92, the reverse: 0) | HIGH in size. The explore step should pick a few deep modules, not move everything |
| A7 | **CSRM's AI jobs don't use the platform job runner** | ADR 0008 made `platform/jobs/` (lease, retries, dead-letter, safe across instances), and `iam` and `lms` use it. CSRM keeps in-process registries: `csrm/ai/proposal-job-registry.ts`, used by questionnaire generation, assessment drafts and risk proposals. That is accepted risk R-08-36; R-08-50 (the configuration store) is its neighbour | Run CSRM generation on `platform/jobs`, and close R-08-36. R-08-50 needs a refresh signal, not a job | HIGH: AI paths, job state visible to users. Q6 |
| A8 | **Request-body handling in seven middlewares** | `lms-authoring-body`, `lms-authoring-body-restore`, `lms-import-body`, `lms-public-body`, `lms-video-upload-body`, `multipart-boundary` (Phase 3) and `csrm-multipart-cleanup`. R-08-04: routes that take a file still parse up to their limit before sign-in | One body module with a per-route limit table, and authentication before a file is parsed | HIGH: security-relevant. Q7 |
| A9 | **A compatibility policy** | `policies/csrm-app-enabled.ts` says it is "equivalent to `global::idambox-app-enabled` with `{ application: "csrm" }`", kept for CSRM's refusal message | Fold into `idambox-app-enabled` with a message option, or keep and record why | LOW |
| A10 | **`lms/http/schemas.ts` is 16,928 lines** | jscpd finds 7,257 duplicated lines inside it. It holds `LMS_SCHEMAS` and `LMS_INPUTS`, a hand-kept copy of the LMS part of `docs/references/specification.json`, compared with the spec by `scripts/lms/check-phase4-contract.mjs` | Generate it from the spec at build time, or validate against the spec directly. Either removes the copy and its drift check | MEDIUM: request validation. Q8 |
| A11 | **jscpd pairs in LMS backend** | `lms/attempts/start-save.ts` and `submit-result.ts` (90 lines); `lms/http/announcements.ts` and `materials.ts` (54) | Merge where the duplicated part is one responsibility | LOW |

### B. Web and shared packages

| # | Candidate | Evidence | Proposed shape | Risk |
|---|---|---|---|---|
| B1 | **Two transports over `@idambox/strapi-client`** | CSRM `src/lib/api/transport/server-client.ts` is 514 lines; LMS `src/lib/api/server-client.ts` is 63, plus `public-client.ts` and `client-address.ts`. `@idambox/strapi-client` itself is about 360 lines | Move what both need (token refresh, error normalising, request signals) into the package; each app keeps its own error copy | MEDIUM: every server call |
| B2 | **Copied test helper** | `src/lib/testing/performance-metrics.ts` in both apps (109 and 95 lines) and their tests | One copy in a package, or a shared test-utility package | LOW |
| B3 | **Unused shared TypeScript config** | `packages/typescript-config/nextjs.json` exists; neither app's `tsconfig.json` extends anything (Phase 1) | Both apps extend it, and their repeated settings go | LOW |
| B4 | **Backend logic mirrored in the web app** | `apps/csrm/src/features/risk-table/risk-table-view.ts` (830 lines) mirrors `apps/backend/src/csrm/risk-table/risk-table-view.ts` (297) "line for line", held equal by a parity test over `tests/fixtures/risk-table-parity.json`. jscpd: 117 duplicated lines | A shared, zod-free package used by both, as `@idambox/online-test-grading` and `@idambox/math-markdown` already are. The parity test then has nothing to compare | MEDIUM: client bundle size (the grid loads it on demand) |
| B5 | **Near-duplicate auth and access modules** | `session-adapter.ts` (55 and 49 lines), `access-service.ts` (37 and 58), `return-to.ts` (both use `@idambox/web-auth/return-to`) | Move the common part into `@idambox/web-auth`; keep each app's route list | LOW to MEDIUM |
| B6 | **CSRM component pairs from jscpd** | `features/administration/csv-import-flow.tsx` and `features/risk-table/risk-import-flow.tsx` (86 lines); `features/assessments/assessment-draft-job.tsx` and `questionnaire-generation-job.tsx` (65); `features/acceptance/executive-approver-sheet.tsx` and `features/responses/nomination-sheet.tsx` (54) | Merge the non-visual parts (state, polling, validation). Leave markup to the v3.0 rebuild (Q9) | LOW |
| B7 | **Two UI kits** | CSRM has 43 shadcn components in `src/components/ui/`; LMS has 22 much smaller ones (for example `card.tsx` is 6 lines, CSRM's 92). Plus two `app-shell.tsx`, `states.tsx`, `local-time.tsx`, `fonts.ts` | Decide only: is there a `packages/ui` for v3.0, and does the design ADR for v3.0 own that? No code here (Q9) | — |

### C. Repo-wide

| # | Candidate | Evidence | Proposed shape | Risk |
|---|---|---|---|---|
| C1 | **Boundary checks exist, in bespoke form** | `scripts/lms/check-package-boundaries.mjs` (its own tokenizer) with `@idambox/eslint-config`, which its README says is "not an ESLint flat config"; CSRM guard tests such as `src/lib/security/server-only-boundary.test.ts`, `route-boundaries.test.ts`, `src/lib/performance/route-boundary-client-imports.test.ts` and `zod-client-boundary.test.ts` | Decide which import rules move into dependency-cruiser and which tests stay (rules about code content, such as `server-only` first lines, stay as tests). Rename or move the package check out of `scripts/lms/` (Q5) | LOW |
| C2 | **LMS contract checks are organised by GSD phase** | `scripts/lms/`: `check-phase4-contract.mjs` imports `phase16-contract.mjs`, `phase17-…`, `phase19-…`, `phase20-…`, `phase21-contract.mjs`, `exam-contract.mjs` and `exam-media-contract.mjs` (3,244 lines together); `verify-phase{2,3,4}-contract-batch.mjs` are frozen inputs (Phase 1) | One contract check per area (operations, catalogue, schemas), with the phase records as data. Depends on A10 | MEDIUM: the contract guard |
| C3 | **Domain docs cover CSRM only** | `CONTEXT.md`, `AGENTS.md` ("CSRM Project Guide") and `docs/architecture/overview.md` ("CSRM architecture") don't describe LMS, `iam` or `platform` | A `CONTEXT-MAP.md` with one context per product, or LMS and platform sections in `CONTEXT.md`; an overview that shows all three apps and the shared backend; `AGENTS.md` rules split into repo-wide and per-app (Q4) | LOW |
| C4 | **Duplicate-export aliases** | 8 duplicate exports, kept as aliases (`knip.jsonc`, `"duplicates": "warn"`) | Keep one name each, then promote `duplicates` to `"error"` | LOW |

### D. Carried from Phase 3

| # | Candidate | Evidence | Proposed shape | Risk |
|---|---|---|---|---|
| D1 | **Backend integration harness cost (test review prompt, C3)** | Each of the 62 integration files boots Strapi and reseeds the core and CSRM catalogues and 2,646 controls, about 76 of 94 minutes in the prompt's baseline. Deferred by Phase 3; its preconditions hold now | Do it first in Phase 4, so every later backend gate is cheaper, and before any plan changes the seed bootstrap (Q11) | MEDIUM: every backend test |

---

## 7. dependency-cruiser

Not installed today (root `devDependencies` are `knip` and `turbo`). The workplan names it. Proposed start, following knip's pattern from Phase 1 (D-15): a pinned root devDependency, a root command (for example `pnpm boundaries`), and a step in the `sanity` job of `.github/workflows/ci.yml`. Each rule starts as a warning with today's violations listed, and becomes an error once its count is zero.

Candidate rules, to be confirmed by the decisions:

- **Web apps reach Strapi only through `@idambox/strapi-client`** and the app's own transport module. No other module in `apps/{csrm,lms}` imports a fetch wrapper or builds Strapi URLs.
- **Pages and components don't import the transport.** They go through feature services. This is the import half of `AGENTS.md`'s "no raw fetch calls in page components"; a call to the global `fetch` isn't an import, so a guard test keeps that half (C1).
- **`apps/csrm` and `apps/lms` never import each other,** and `packages/*` never import an app (already checked by `check-package-boundaries.mjs`).
- **Backend direction:** `platform/` imports nothing from `csrm/`, `lms/`, `iam/` or `middlewares/`; `iam/` imports nothing from `csrm/` or `lms/`; `csrm/` and `lms/` don't import each other; domain folders don't import `api/` (after A6, if accepted).
- **No circular dependencies** inside each app, starting as a warning.
- **Generated code** (`apps/backend/types/generated/**`, `src/lib/api/generated/**`) is imported only by the transport.

---

## 8. Suggested plans

A starting point for the planner. The order puts the cheap enabling work first and keeps one executor on `apps/backend` at a time. Each refactoring plan covers only the candidates the discussion accepts.

| Plan | Content | Touches |
|---|---|---|
| 04-01 | **Harness speed-up** (D1), if kept. Before and after pass counts and time | backend tests |
| 04-02 | **Explore and decide** for all four areas: `04-CANDIDATES.md`, the ADRs, domain docs (C3) so the skill reads LMS too. No product code | docs, `.planning/` |
| 04-03 | **Boundary tooling:** dependency-cruiser, root command, CI step, every rule as a warning with its current count. Absorb or move the package check (C1) | root, `.github/workflows/ci.yml` |
| 04-04 | **Backend shared modules:** A1, A2, A5, A9 | backend |
| 04-05 | **Backend dependency direction:** A3, A4, A6 (the chosen modules) | backend, authentication path |
| 04-06 | **CSRM jobs on the platform runner** (A7), if decided | backend, AI paths |
| 04-07 | **One request-body module** (A8), if decided | backend middlewares |
| 04-08 | **LMS contract source** (A10, C2, A11) | backend, `scripts/lms/` |
| 04-09 | **Shared web modules:** B1, B2, B3, B4, B5 | `packages/*`, both apps |
| 04-10 | **CSRM non-visual pairs and aliases:** B6, C4; promote knip `duplicates` and the dependency-cruiser rules at zero to errors | CSRM, `knip.jsonc` |
| 04-11 | **Phase close:** full suites once on the final commit (Q10), metrics, `AGENTS.md` and overview updated, shared platform notices | all |

04-04 to 04-08 all touch `apps/backend`, so they run one after another. 04-09 and 04-10 don't touch the backend and could run beside a backend plan only if `use_worktrees` is turned on; it is `false` in `.planning/config.json` (Q14).

If this is too much for one phase, the natural cut is after 04-05: Phase 4 keeps decisions, tooling and the backend boundaries, and A7, A8 and A10 become a Phase 5, or move into the workstream that next needs them (Q2).

---

## 9. Gates

The Phase 1 brief's gates (`CODEBASE-CLEANUP-BRIEF.md`, section 8) still apply, per workspace changed, with targeted test selection as `SingleAgentPrompt.md` "Validation scope" sets out. Add, at plan boundaries:

```bash
pnpm unused                                  # knip: no new findings
pnpm boundaries                              # dependency-cruiser (name to be set in 04-03)
pnpm dlx jscpd@5.4.3 <as Phase 1 ran it>     # duplicated lines, for the metrics
```

And per change type:

- **A move inside `apps/backend`:** the backend build, `strapi ts:generate-types` with no diff, and the unit and integration files that import the moved module. Add `authorization-matrix` and `lms-authorization-matrix` when a policy, middleware or route config moves, and `served-operations` and `contract-catalogue` when an operation's handler moves.
- **A move that touches `packages/*`:** every app and package that imports the package (typecheck, lint, its unit tests), and the package check.
- **A move in the authentication path (A3, A4, B1, B5):** the OIDC unit tests in both apps, the LMS real-backend E2E project, and the local showcase `verify` for all four personas, as Phase 3 did.
- **Never run the backend suite beside `pnpm verify:csrm-seed` or the Playwright Strapi server.** They share `apps/backend/dist`.

**At phase end:** the full backend suite (1 h 50 min on the Phase 3 code), CSRM E2E (about 1 h) and LMS E2E (all five parts) once on the final commit, as D-13 allowed for Phase 1 (Q10). The expected result is Phase 3's: the two known intermittent failures and nothing else.

---

## 10. Definition of done (proposed success criteria)

1. Every candidate in `04-CANDIDATES.md` has an owner's decision and an ADR.
2. Each responsibility kept in scope under `CLEAN-05` has one implementation, and its old copies, wrappers and parity tests are gone.
3. No backend domain folder imports another against the agreed direction, and `platform/` imports no product folder.
4. A root command and a CI step fail on a new boundary violation, for every rule at zero; the rest are warnings with their counts recorded.
5. `CONTEXT.md` (or `CONTEXT-MAP.md`), `AGENTS.md` and `docs/architecture/overview.md` describe CSRM, LMS and the shared backend as they now are.
6. No operation, schema, grant or contract file changed without an approved `docs/contract-gaps/` record.
7. The full suites give the Phase 3 results on the final commit.
8. The metrics in section 11 have before and after values.

---

## 11. Metrics

Recorded in the first plan and again at the end.

| Metric | backend | csrm | lms | packages |
|---|---|---|---|---|
| Source lines (Phase 1 final) | 149,201 | 118,551 | 18,877 | 882 |
| jscpd duplicated lines, source / tests (Phase 1) | 11,582 / 10,659 across the repo | | | |
| knip duplicate exports | 8 across the repo | | | |
| Cross-folder imports against the agreed direction | count in 04-03 | | | |
| Circular dependencies | count in 04-03 | | | |
| Largest files (lines) | `lms/http/schemas.ts` 16,928 | `report-presentation.ts` 1,956 | `marking-workspace.tsx` 1,156 | `web-auth` about 830 in total |
| Full backend suite | 9,661 pass in 1 h 50 min (Phase 3) | | | |
| Accepted risks closed by a move | R-08-04, R-08-36, R-08-50 open | | | |

---

## 12. Stop and ask

Get a human decision (Dylan for CSRM, Van for LMS and the backend, the operator vanbui for contract gaps and accepted risks) before:

- changing an operation, `specification.json`, `served-operations.json`, a role-function catalogue, a content type or the JDL;
- changing a registered `global::` or `api::` name, a policy, a middleware's order, the authentication strategy, record scope, SCIM, the development identity bridge or fixed Keycloak ids;
- changing what a job does when Strapi restarts, or how an AI run is recorded (A7);
- changing the order in which a request is authenticated and its body parsed (A8);
- changing a seed or fixture that the showcase, Demo bootstrap or reset, or E2E rely on;
- changing anything under `docker/`, `infra/` or `.github/` other than the dependency-cruiser step;
- removing a guard test that is the only check of a boundary, unless a dependency-cruiser rule at error level now holds it;
- finding that another workstream has started a phase that touches `apps/backend`.

---

## 13. Risks

| Risk | Mitigation |
|---|---|
| A moved module breaks a string-loaded path (policy, middleware, CLI in `dist/`) | Rule 5; the Phase 1 false-positive map; the authorization matrices and the showcase run |
| A merge drifts behaviour at the seam | Rule 1; tests unchanged before and after; one move per commit |
| The phase grows without end, because 290,000 lines can always be restructured | Decide first (04-02); keep only accepted candidates; the cut in section 8 |
| Moving web UI now is redone by v3.0 | Visual code is out of scope (Q9) |
| The boundary step can't be proven in CI | As with knip: prove the local command, record the CI half as unproven until billing is fixed (D-16) or the repo moves (item 11) |
| A backend refactor collides with new feature work | Start condition holds today. Shared platform notices. One executor on `apps/backend` |
| The skill under-reads LMS, `iam` and `platform` | Domain docs first (C3, Q4) |
| ADR numbers collide with Sealed Room | Its draft ADR 0013 exists only in a Claude Doc. Reserve a number (Q12) |
| Full suites are slow | D1 first; targeted gates between plans; full suites once at the end |

---

## 14. Open questions for /gsd-discuss-phase

1. **Requirement ids.** Keep `CLEAN-05` and add `ARCH-01` onward for the rest (decisions and ADRs, backend direction, shared web modules, enforced boundaries, domain docs)?
2. **How much code moves in this phase.** Decide-and-enforce only, or decide and refactor? If refactor, all accepted candidates, or stop after the backend boundaries (section 8) and leave A7, A8 and A10 to a later phase or to the workstream that next needs them?
3. **The architecture skill.** Install which version (one that reads `CONTEXT.md`, or the current one that reads `GLOSSARY.md`), and in which order for the areas? This brief suggests backend, packages, LMS, CSRM.
4. **Domain docs.** One `CONTEXT.md` with LMS and platform sections, or a `CONTEXT-MAP.md` with a context per product (`docs/agents/domain.md` supports both)? And should `AGENTS.md` split into repo-wide rules plus per-app guides?
5. **dependency-cruiser.** A pinned root devDependency with a CI step, starting as warnings? Does it replace `scripts/lms/check-package-boundaries.mjs` and some CSRM guard tests, or sit beside them?
6. **CSRM jobs (A7).** Move CSRM's AI job registries onto the platform job runner now? That closes R-08-36 and prepares for more than one Strapi process on AWS (item 10). Or keep one process and leave it to the deployment design?
7. **Request bodies (A8).** One body module with authentication before file parsing (closes R-08-04), in this phase or later?
8. **LMS schemas (A10).** Generate `lms/http/schemas.ts` from `specification.json`, validate against the spec at runtime, or keep the copy and its check?
9. **Web UI.** Agree that visual components and the two UI kits wait for v3.0, and that the v3.0 design ADR decides on a shared `packages/ui`?
10. **Full suites.** Run the full backend, CSRM E2E and LMS E2E suites once at phase end, as Phase 1 and Phase 3 did?
11. **Harness speed-up (D1).** Take test review C3 as the first plan of this phase, or as a separate `/gsd-quick` before it?
12. **ADR numbering.** Start at 0013 and give Sealed Room the next free number when it is recorded, or reserve 0013 for Sealed Room?
13. **Owners.** Dylan for CSRM and Van for LMS and the backend, as in Phase 1. Who decides `platform/` and `packages/*` boundaries that both apps use: Van, or both together?
14. **Parallel work.** Keep `use_worktrees: false` and run every plan in sequence, or turn worktrees on so 04-09 and 04-10 can run beside a backend plan?

---

## Appendix A: What is unverified

- The architecture skill's current behaviour (HTML report outside the repo, `GLOSSARY.md`) comes from the workplan's tool verdict, not from a fresh read of the skill.
- Only one of the 8 knip duplicate-export aliases is named in the records (`requestDraftSchema`). The rest need `pnpm unused` on an installed checkout.
- Whether existing CSRM guard tests already enforce "no raw `fetch` in page components" in full was not checked. The proposed dependency-cruiser rule covers only imports.
- Import counts in section 6 come from a simple scan of relative imports in `apps/backend/src`, without tests. They don't count Strapi's string-based loading.
- Line counts for the jscpd pairs are Phase 1's, measured at `d8222e742`, before Phases 2 and 3.

## Appendix B: Sources read

- `vanbui/idambox` `main` at `8c455371` (2026-12-17 08:36 Melbourne):
  - `.planning/workstreams/platform/{PROJECT,REQUIREMENTS,ROADMAP,STATE}.md` and `CODEBASE-CLEANUP-BRIEF.md`;
  - Phase 1: `01-CONTEXT.md`, `01-METRICS.md`, `01-CANDIDATES.md` (Phase 4 items and "Handed on"), the plan summaries; Phase 2: `02-VERIFICATION.md` and the deferred items in `02-CONTEXT.md`; Phase 3: `03-VERIFICATION.md`, `03-REVIEW.md`, `03-08-SUMMARY.md`, `03-CONTEXT.md`;
  - the `csrm`, `lms`, `demo` and `iam` `STATE.md` front matter, for the start condition;
  - `AGENTS.md`, `CONTEXT.md`, `.planning/PROJECT.md` ("GSD Workstreams"), `SingleAgentPrompt.md` ("Validation scope"), `.planning/config.json`, `docs/agents/domain.md`, `docs/agents/test-suite-review-prompt.md` (C3), `docs/architecture/overview.md`, `docs/adr/` (0001 to 0012, ADR 0008 in full), `docs/security/phase-08-residual-risks.md` (R-08-04, -36, -44, -50);
  - `knip.jsonc`, root `package.json`, `skills-lock.json`, `packages/*/package.json`, `packages/eslint-config/{index.mjs,README.md}`, `scripts/lms/check-package-boundaries.mjs`, `scripts/lms/check-phase4-contract.mjs`;
  - backend source: folder sizes and cross-folder imports, `platform/`, `middlewares/`, `policies/`, `csrm/files/`, `lms/http/schemas.ts`, the files named in section 6;
  - web source: same-named modules in both apps, the two transports, `risk-table-view.ts`, `performance-metrics.ts`, the two `src/components/ui/` folders.
- GitHub: open pull requests (none) and the last five `CI` runs (all failed, latest 2026-12-16 21:35 UTC); the repo is private and owned by a personal account.
- "IdamBox workplan: next phase" (revision 20): work item #5, the work items table, the Sequence and milestones table, the Tool and skill verdicts (improve-codebase-architecture, dependency-cruiser).
- `PLATFORM-01-CLEANUP-BRIEF.md`, for the shape of this brief.
