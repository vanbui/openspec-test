# Phase 7: Tutor journeys and AI marking — Research

**Researched:** 2026-11-13
**Workstream:** lms
**Domain:** Tutor review, scoped academic reads and fenced advisory writing jobs
**Confidence:** LOW for unverified external compatibility; local source observations are explicitly cited below.
**Status:** Planning input only. No implementation, installation, product tests, provider calls or approvals executed.

<user_constraints>
## User Constraints (from CONTEXT.md)

The following decisions and discretion are copied verbatim from 07-CONTEXT.md. The scope of each earlier documentation run is historical; this research follows the current research-only authorization.

DATA_K7P2F9Q4_START
## Implementation Decisions

### Boundaries, scope and reuse

- **P7-01 — Preserve the current handoff and all fixed decisions.** Reuse the completed Phase 6 private media handoff, mathematical reader, Student release views, typed transport, safe returns and responsive shell. Preserve the adopted system sans amendment for EdBright and both themes. Reason: current implementation supersedes early context's feasibility warnings and obsolete Linotte wording.
- **P7-02 — Contract approval remains an execution barrier.** Future additive records must identify exact affected paths, compatibility, tests, rollback and attributable operator approval; name csrm/lms and iam where runner startup affects identity work. No record is written here and no automatic decision counts as approval. Reason: D-21 and the standing gate protect the shared backend.
- **P7-03 — Use `/marking` and `/marking/[submissionId]`; keep Tutor test views distinct.** Use `/tests/[testId]/preview` and `/tests/[testId]/insights` linked from authorised class/module test summaries. Add only implemented destinations to route registry, proxy admission, current-route matching and safe-return allowlists. Tutor links require explicit relevant Functions/operations, not Student enrolment. Reason: inventory destinations and existing shell seams already support this separation; Tutor-only people must reach Tutor work.
- **P7-04 — RSC pages and typed services surround a marking Client Component.** Use the current server-only client and validated server actions, caller-bound private/no-store reads, domain logic outside JSX and shared schemas. Do not copy source BFF/auth/queue infrastructure or expose access tokens. Reason: D-10/D-11 and existing feature modules establish the boundary.

### Queue and marking

- **P7-05 — The default queue is submitted, unreleased work in explicitly tutored classes.** Counts show Submitted, Awaiting publish (unreleased) and Published using the endpoint definitions. Use bounded server paging and an optional linked-class selector. A real queue filter needs G7-01 approval; do not silently filter one mixed page, scan all pages, infer a total or include an enrolled Tutor's unrelated Student records. Reason: the current list cannot truthfully supply a complete marking queue.
- **P7-06 — Workspace shows the essay and prompt alongside reviewed marking.** Desktop can use adjacent panes; narrow screens stack readable, labelled sections with essay/prompt access retained. Include feedback, correction, criterion tiers, score, saved/released state and advisory suggestions. Display text safely; reuse vetted content/media renderers. Reason: the Tutor needs evidence and marking controls together without a new editor or rendering system.
- **P7-07 — Explicit Save marking is the persistence boundary.** Retain unsaved edits in memory after failure; show Editing/Saving/Saved/Save failed and guard departure where supported. Serialize writes, prevent duplicate in-flight actions, use the last acknowledged expectedUpdatedAt and reconcile 409 by refreshing with an explicit conflict choice. Never overwrite unsaved text with a poll response or force-save over another Tutor. Reason: the backend already requires optimistic revision checks; localStorage essays/marks and silent last-writer-wins are unnecessary.
- **P7-08 — Select existing rubric tiers and derive the final score from them.** All homework criteria must be represented exactly once; points must match an existing tier; finalScore is the integer sum, including valid zero. The Tutor changes final score by editing rubric selections. Save incomplete work if the existing save endpoint accepts it, but explain why publish is blocked until complete. Reason: arbitrary score overrides conflict with the existing publish validator; no new grading rule is authorised.
- **P7-09 — Publish is a separate confirmed action after successful save.** Review the persisted rubric/score and reviewed fields, then publish using its acknowledged revision. Disable conflicting actions while pending; reconcile ambiguous outcomes by rereading. Released marking is read-only until reset. Student refresh must expose only reviewed released fields, never advisory drafts. Reason: human intent and Strapi's release service are the only release authority.
- **P7-10 — Reset confirms exactly what it clears.** Explain that marks, suggestions and release are cleared while the submitted essay remains submitted. On acknowledgement clear local edits/suggestions, refresh queue/counts and Student release views; refuse stale reset and recover current state. Reason: reset is destructive to marking and also fences running work; it must not be mislabelled as returning work to the Student.

### Advisory feedback lifecycle

- **P7-11 — Request feedback explicitly for eligible submitted, unreleased work.** Do not enqueue on navigation, autosave or retrying a read. Require the current explicit Tutor capability, linked class and complete valid parent chain. Keep already released work closed. Do not offer marking/suggestion controls when the response is the owner-first Student projection. Reason: birthright membership, old grants and a mixed-role menu cannot establish Tutor authority.
- **P7-12 — One active intent per submission; repeat requests reconcile.** Dedupe concurrent/retried requests, return a safe job acknowledgement only after atomic enqueue/link, and use an opaque generation-bound intent for an explicit retry after terminal failure/reset. Payloads carry identifiers/revision/config identity, not full essays or credentials. Missing templates/criteria/level/config refuse before enqueue. Reason: the platform is at-least-once and bounded; duplicate jobs and stored sensitive prompt payloads add avoidable risk. Exact success/status/conflict contracts belong in G7-03's future proposal.
- **P7-13 — Run feedback, correction and rubric generators in parallel, validate all, commit all together.** Use strict zod output contracts with bounded text and exact criterionId/tier-point validation. Reject malformed, duplicate, unknown, missing or out-of-range rubric entries. Adapt the source prompt format instructions to the structured target contract; preserve writing-type/year-level teaching intent and rubric descriptors. Treat student text as untrusted content, never instructions. Missing required context fails closed. Reason: D-14 requires parallel validated suggestions, and partial output must not look like a complete recommendation.
- **P7-14 — Suggestions remain separate until the Tutor explicitly adopts them.** Show labelled advisory feedback/correction/rubric, allow copying each into the local reviewed editor without saving/publishing, and require confirmation before replacing existing edits. Never write tutor fields, finalScore, markedAt or release fields from a worker. Reason: editable assistance must preserve Tutor authorship of the reviewed mark and the existing release gate.
- **P7-15 — Late work cannot restore cleared suggestions or change published work.** Future completion must lock/recheck the submission, current linked intent, unreleased submitted state, applicable actor/class authority, parent/criteria/prompt input identity and live job generation/lease, then atomically write validated advisory fields and complete the job. Reset, supersession, lease loss, revoked scope and publication invalidate completion. Use consistent submission-before-job coordination with reset; do not hold a database transaction across generation. Reason: runner leases alone do not fence domain writes, and reset's cancellation must remain effective after remote work settles.
- **P7-16 — Add a writing adapter to the existing provider layer; deterministic remains the default.** New writing configuration must own model/temperature/limits without changing CSRM defaults or repurposing assessment/questionnaire settings. Reuse shared completion/error primitives after approved additive extension; never hard-code the source model/temperature. No real provider is called in this run; deterministic adapters and injected transports cover future automated tests. Reason: the existing transport is reusable but has no writing operation/configuration or writing-shaped deterministic outputs.
- **P7-17 — Poll only safe status while work is active.** Prefer a five-second interval while the workspace is visible, one request in flight, stop on terminal/null/refusal/session loss and pause in hidden tabs. On completion reread submission suggestions without replacing dirty reviewed fields. Show not-requested, pending, processing, completed, cancelled and failed/dead-letter with restrained live announcements and explicit retry after terminal failure. Do not show stale prior drafts as the new result or expose internal job details. Reason: existing latest-status projection is sufficient for progress; no SSE/job payload endpoint is needed.
- **P7-18 — Build deterministic evaluation fixtures from all three source prompt files.** They are prompt specifications, not a ready-labelled evaluation dataset. Curate synthetic, non-identifying narrative/persuasive samples across supported levels, rubric tiers, empty/long/malformed/injected text, exact zero, incomplete generators, provider failure and invalid outputs. Assess grounding, age/writing-type suitability, constructive feedback, correction fidelity, criterion completeness and valid scores. Structural and release assertions must pass fully; record semantic expectations and evidence limits in the future AI-SPEC. Reason: deterministic contract/release evidence does not establish live-provider teaching quality.

### Test insights, inclusion and verification

- **P7-19 — Preview is read-only with answer explanations and private media.** It creates no attempt, starts no timer and writes no Student progress. Discover from authorised class/module summaries, not a global scan or Student list workaround. Exclude entrance/admin authoring/OMR/assignment/retake functionality. Reason: the existing Tutor contract already serves the scoped module-test preview.
- **P7-20 — Render the statistics the server actually computes.** Show count, percentage mean/min/max and a text/table equivalent; KP shows correct/total and mastery percentage with denominator explanation. Preserve null versus zero, empty evidence and current-class membership semantics. Do not invent distributions, rankings or learner drilldown. For missing KP labels use the existing explicit “Knowledge point name unavailable” pattern with row identity; never pass an opaque id off as a curriculum name. Reason: current aggregate contracts suffice for TUT-05; meaningful label enrichment would need the optional record in G7-10.
- **P7-21 — Use existing semantic controls and both themes accessibly.** Reuse shadcn/ui primitives, shell, field/errors, dialogs and theme tokens; no palette literals, new theme or unneeded dependency. Specify loading/empty/populated/error/refused/expired/conflict states. Verify keyboard/focus return, labelled tier groups, mobile controls, long essays, reduced motion, forced colours, 200% zoom, 320px reflow and 375×812/1440×900. Reason: marking must remain usable when panes stack and suggestions update. Exact new layout values belong in a later UI contract.
- **P7-22 — Every future plan includes the amended standing gate in its verification.** List changed/reached files and selected tests with reasons. Apply `SingleAgentPrompt.md` Validation scope and the 2026-11-11 PHASES amendment, superseding older blanket full-suite wording. Run reached backend tests with their required build steps; the CSRM authorization matrix when routes/policies/grants/catalogue/permissions change; served-operation tests and every application's API check for route/spec changes; changed package tests and reached consumers. Include CSRM typecheck and reached CSRM unit/E2E checks unchanged. Plans changing the shared runner/provider follow the Phase 7 ROADMAP performance obligation: rerun the measured CSRM Phase 8 performance spec with no breach and reached CSRM AI tests unchanged. Other performance runs follow measured-path reach. Require approved records before content-type/shared-contract changes. Full suites are milestone-close/operator work, subject to Validation scope's shared-harness exception. Reason: a reminder at phase end does not satisfy the gate for each plan.
- **P7-23 — Curate workflow, adversarial and concurrency tests.** Cover queue/count boundaries, save/conflict, adopt-without-save, publish/idempotence/reset, pre-release and post-reset absence in API/RSC/stream/DOM, wrong application, inactive/revoked/foreign Tutor, two Students, Tutor without enrolment, enrolled Tutor and dual CSRM role. Prove no denied-request jobs/provider/audit/domain effects. Test three-generator parallel start, all-or-nothing validation, retry/dead-letter, duplicate enqueue, late completion after reset/publish/supersession and lease loss on SQLite/PostgreSQL. Add real-Strapi browser Tutor journeys plus deterministic fixture tests in both themes; stand-ins alone do not prove admission. Reason: the new async path crosses the release and shared-runner security boundaries.
- **P7-24 — Stop here; preserve follow-on prerequisites without running them.** The RUNBOOK/ROADMAP require a Phase 7 AI-SPEC before planning and evaluation review afterwards; a Tutor UI contract should settle new screens. This run creates neither. No product tests are run for this documentation-only change; later evidence must name actual selections, skips, failures and suites not run in full. Reason: explicit run limits override workflow defaults for checkpoints, state updates, hooks, commits and auto-advance.

### Implementation Discretion

Future research may settle internal module boundaries, strict schema implementation, fixture locations and precise accessible composition within these decisions. It cannot extend a response, permission, content type or shared configuration contract without the required operator-approved record. No product choice is left waiting for an unattended answer.

DATA_K7P2F9Q4_END

### Deferred Ideas (OUT OF SCOPE)

DATA_V3M8C1R6_START
Phase 8 admin authoring/imports, enrolment and exam links; retakes/Student redraft on reset; third roles; bulk marking/publish; public leaderboards; richer analytics; live generation/provider evaluation and media UAT; optional curriculum-label enrichment. No pending todo is folded into Phase 7 merely by similarity, and no existing approval is expanded.
DATA_V3M8C1R6_END
</user_constraints>

## Summary

Use the completed Student foundation and existing human marking endpoints to deliver the approval-free Tutor workflows first. Treat the new queue mode and successful feedback request as additive contract work. The current request deliberately refuses; completing a handler without the corresponding schema and startup changes cannot deliver TUT-03. [VERIFIED: apps/backend/src/lms/writing/feedback-jobs.ts:34-83; apps/backend/src/index.ts:125-128]

The platform runner already has transaction-aware completion. The IAM handler settles its job in its own coordinated transaction; reuse this pattern for one atomic advisory bundle and job completion. The generic runner's later completion may report lost authority after successful handler settlement; preserve that harmless result rather than weakening fences or adding a new queue. [VERIFIED: apps/backend/src/platform/jobs/transitions.ts:41-45,71-118; apps/backend/src/iam/keycloak-sync/job-handler.ts:30-61; apps/backend/src/platform/jobs/runner.ts:95-105]

**Primary recommendation (planning decision):** Put all approval-free work before a single operator stop for the five simple gap records; keep every dependent implementation behind that stop. Do not add a contract manifest, digest approval verifier, evidence verifier or new orchestration service.

## Architectural Responsibility Map

The tier assignments below are recommendations constrained by P7-03..P7-23, rather than claims about implemented new modules.

| Capability | Primary tier | Secondary tier | Responsibility |
|---|---|---|---|
| Tutor admission and linked-class reads | Strapi backend | Database | Explicit grants, fresh membership, owner-first projection |
| Queue/filter/count/page | Strapi backend | Database | Filter the Tutor branch before count and page |
| Server pages and validated actions | Frontend server | Strapi backend | Typed caller-bound reads/writes; no frontend API facade |
| Dirty marking, rubric selection and adoption | Browser | Frontend server | Memory snapshot, write serialization, focus and conflicts |
| Context, prompts, three generators and schemas | Strapi worker | Existing provider transport | Snapshot outside transactions, bounded parallel work |
| Completion/reset/publish fences | Database transaction | Strapi domain guards | Recheck authority/input/job; atomic bundle and completion |
| Preview/score/KP aggregates | Strapi backend | Frontend server | Backend computes; frontend renders exact units |
| Private media/math | Existing approved delivery | Browser | Reuse Phase 6; no provider activation |

<phase_requirements>
## Phase Requirements

Descriptions below are verbatim from REQUIREMENTS.md:85-89. Research support is prescriptive.

| ID | Description | Research support |
|---|---|---|
| TUT-01 | A Tutor can see the marking queue and counts of submissions to mark for their classes | Independent counts/shell; approved opt-in Tutor queue before paging |
| TUT-02 | A Tutor can edit tutor feedback, corrections, rubric selection and final score in the submission workspace | Existing detail/save; derived tier sum, memory draft and revision conflicts |
| TUT-03 | A Tutor can request AI feedback, which runs as a `writing-feedback` job on the platform runner through the CSRM provider layer (three parallel generators, zod-validated output, a deterministic provider in tests, eval fixtures from `writing-hw-prompts/`) and is advisory only (D-14) | New request/boot/provider/completion integration after approval; local schemas/corpus first |
| TUT-04 | A Tutor can publish a submission's mark, the only release path, and reset a submission | Existing guarded human transitions; worker has no reviewed/release authority |
| TUT-05 | A Tutor can preview an online test and view its score stats and KP cohort for their classes | Existing preview/cohort contracts and honest unavailable KP names |
</phase_requirements>

## Project Constraints (from AGENTS.md)

The actionable directives are: use App Router and strict TypeScript; prefer Server Components; use shadcn/ui before custom primitives; use semantic tokens and responsive accessible mobile/desktop layouts; no hard-coded brand colours; keep business logic outside JSX; use the typed API layer and shared input schemas; enforce authorization server-side and prevent cross-Requestor access; keep assistance advisory and human release explicit; preserve JDL terminology; add automated tests for material workflows; justify dependencies; prefer clear maintainable modules. Keep Strapi the production API boundary, with no frontend facade or page fetch. Keycloak authenticates; Strapi enforces Role → Function → FunctionAPI and record scope. Requestor remains birthright and Security Analyst explicit. Never commit secrets, move node_modules or merge nested backend history silently. Use the LMS workstream and shared-backend rules, root CONTEXT and ADRs, and the designated design, API, domain and catalogue references. Issue work, if separately requested, uses the documented GitHub CLI tracker and five-role triage vocabulary. [VERIFIED: AGENTS.md:1-71]

The current assignment further limits writes to this research and validation file. Source stays read-only; no network, installs, commits, product/contract changes, real services or live providers. All proposed new paths below are planning decisions, not existing files. Portable commands run from the repository root. [Source: current research assignment; .planning/PROJECT.md, GSD Workstreams]

## Standard Stack

These are repository-pinned versions, not registry-current claims. No remote documentation, registry, legitimacy or publish-date check was possible under this run's no-network rule. [ASSUMED: external package identity/current compatibility remains unverified]

| Library/runtime | Local version | Use and provenance |
|---|---|---|
| Next.js / React | 16.3.6 / 19.2.4 | Existing LMS; verbatim "next": "16.3.6", "react": "19.2.4". [VERIFIED: apps/lms/package.json:24-29] |
| Strapi | 5.51.0 | Existing API boundary; verbatim "@strapi/strapi": "5.51.0". [VERIFIED: apps/backend/package.json:25-36] |
| zod | 4.4.3 | Existing LMS validator; verbatim "zod": "4.4.3". Backend needs its own direct declaration before worker schema imports. [VERIFIED: apps/lms/package.json:30-32; pnpm-lock.yaml:264-266] |
| Vitest / Playwright | 4.1.11 / 1.58.2 | Existing LMS unit/browser tools; verbatim "vitest": "4.1.11", "@playwright/test": "1.58.2". [VERIFIED: apps/lms/package.json:34-49] |
| Existing compatible-completion SDK | 7.15.0 | Reuse installed transport; no new SDK. Verbatim "openai": "7.15.0". [VERIFIED: apps/backend/package.json:35] |
| Node / pnpm | Host observed v24.20.0 / 11.24.0 | Read-only version probes on 2026-11-13; root declares "node": ">=24.19.0 <25", "packageManager": "pnpm@11.24.0". [VERIFIED: package.json:5-7; local version probes] |

Backend dependencies are explicitly enumerated in package.json:25-43 and the backend lock importer:23-78; zod is not a direct entry. The transport's peer-resolution suffix includes "(zod@4.4.3)" and the lock includes "zod@4.4.3:" with integrity, but neither grants backend direct import ownership. Add exactly zod 4.4.3 to backend dependencies as a separate, concrete dependency task; do not rely on a hoisted/transitive import. [VERIFIED: apps/backend/package.json:25-43; pnpm-lock.yaml:23-78,9048-9049]

**Alternatives ruled out (decision):** no pg-boss, agent framework, live evaluator, tracing service, rich editor, chart dependency, new tokenizer or schema-conversion package. Native fields/table/definition list plus existing primitives suffice.

## Package Legitimacy Audit

| Package | Local evidence | External audit | Disposition |
|---|---|---|---|
| zod 4.4.3 | Pinned LMS dependency and lock entry | Pending official-doc identity, legitimacy, version publication metadata and postinstall checks | Host preflight before backend direct dependency/install |

No package is registry-approved by this research. None is labelled OK/SUS/SLOP without the actual result. Do not report registry absence when a lookup was not run. [ASSUMED: zod 4.4.3 legitimacy and external compatibility until host preflight]

Host-only sequence, before any schema task depending on a backend import (proposed commands; not executed):

~~~sh
# GSD_TOOLS is an operator-provided path to the installed runtime; no auto-download.
node "${GSD_TOOLS:?Set GSD_TOOLS to the installed runtime}" query package-legitimacy check --ecosystem npm zod
npm view zod@4.4.3 version time repository homepage scripts.postinstall --json
~~~

The host must first confirm the exact package identity from official zod documentation. Record that source, actual publish date, age/download/repository signals, and postinstall output. OK permits the pinned dependency; SUS requires the named human-verify checkpoint before install; SLOP removes the install and blocks the dependent schema task. A registry hit alone does not prove legitimacy. Host updates backend package.json plus the root lock and materialises dependencies with the pinned workspace manager, for example pnpm --dir apps/backend add zod@4.4.3 --save-exact, then pnpm install --frozen-lockfile. No automatic upgrade to latest. The offline executor continues only after the exact backend import resolves locally. [Source: package-legitimacy protocol; planning dependency decision]

## Architecture Patterns

### Data flow

~~~mermaid
flowchart TD
  Tutor[Tutor] --> Page[Caller-bound server page / validated action]
  Page --> Gate[Strapi application, FunctionAPI and record scope]
  Gate -->|denied| Refusal[Safe refusal, no effects]
  Gate -->|manual review| Save[Save reviewed mark]
  Save --> Publish[Explicit human publish]
  Publish --> Student[Released reviewed Student projection]
  Gate -->|approved feedback request| Intent[Atomic resolve, enqueue and link]
  Intent --> Worker[One eligible shared worker]
  Worker --> Snapshot[Resolve immutable input identity]
  Snapshot --> F[Feedback generator]
  Snapshot --> C[Correction generator]
  Snapshot --> R[Rubric generator]
  F --> Validate[Validate complete bundle]
  C --> Validate
  R --> Validate
  Validate --> Fence[Transaction: authority, input, submission then job fence]
  Fence -->|stale or invalid| Discard[Rollback or fenced cancellation]
  Fence -->|current| Commit[Write advisory fields and complete job atomically]
  Commit --> Poll[Safe latest status; reread suggestions]
  Poll --> Adopt[Explicit local adoption]
  Adopt --> Save
~~~

Diagram is the recommended implementation, not an assertion that the worker exists.

### Component responsibilities and exact paths

Existing paths in this table were opened during this research or are named by inspected phase contracts. New paths are proposed implementation locations and must appear in the owning plan's files_modified.

| Responsibility | Existing integration | Proposed new files |
|---|---|---|
| Tutor feature schemas/services/actions | apps/lms/src/lib/api/server-client.ts; features/shell/result.ts; features/writing patterns | apps/lms/src/features/marking/marking-schema.ts, marking-service.ts, marking-actions.ts |
| Queue/counts | writing/feedback-jobs.ts counts; route-registry.ts future seams | apps/lms/src/features/marking/marking-list.tsx; apps/lms/src/app/(protected)/marking/page.tsx |
| Dirty form/revision model | Student editor-state and serialized save patterns, reviewed endpoints | apps/lms/src/features/marking/marking-state.ts, marking-workspace.tsx; apps/lms/src/app/(protected)/marking/[submissionId]/page.tsx |
| Advisory controls/polling | detail plus latest safe job summary | apps/lms/src/features/marking/feedback-state.ts, feedback-controls.tsx |
| Tutor test readers and views | tests/media/content modules and backend attempts/progress | apps/lms/src/features/tutor-tests/tutor-test-schema.ts, tutor-test-service.ts, tutor-test-view.tsx; apps/lms/src/app/(protected)/tests/[testId]/preview/page.tsx and insights/page.tsx |
| Source prompt adaptation/context | existing writing-homework/settings/criterion/level models | apps/backend/src/lms/writing/feedback-context.ts, feedback-prompts.ts, feedback-schemas.ts |
| Provider selection/config and deterministic adapter | apps/backend/config/ai.ts; apps/backend/src/csrm/openai-compatible-client.ts | apps/backend/src/lms/writing/feedback-config.ts, feedback-provider.ts, feedback-deterministic.ts |
| Request and handler | apps/backend/src/lms/writing/feedback-jobs.ts | apps/backend/src/lms/writing/feedback-intent.ts, feedback-handler.ts |
| Transactional domain authority | apps/backend/src/lms/model/writing.ts; writing/transitions.ts | apps/backend/src/lms/writing/feedback-completion.ts, feedback-authority.ts |
| Shared worker registration | apps/backend/src/index.ts; iam/keycloak-sync/job-handler.ts; platform/jobs/registry.ts | Prefer no extra boot framework; additive handler factory and composition |
| Corpus/evaluator | backend node:test harness | apps/backend/tests/fixtures/lms-writing-feedback/cases.ts; apps/backend/tests/lms-writing-feedback-eval.unit.test.ts |

The source migration is code porting into an existing system, with no production-data ETL or rename. Do not create a runtime data-migration inventory/task or import source migrations/installed dependencies. [VERIFIED: docs/migration/lms/MIGRATION-BRIEF.md, D-07/D-24; SOURCE-INVENTORY.md, backend/package dispositions]

### Approval-free first

Recommended ordering, to be concretised by the planner:

1. Tutor capability/shell/returns, counts and an honest queue-unavailable state.
2. Workspace existing detail/save with strict schema and serialized revision state.
3. Existing human publish/reset and conflict/dirty-recovery coverage.
4. Preview and exact score/KP insights, discovered from authorised class/module summaries.
5. Synthetic corpus and local prompt/schema preparation. Host dependency preflight/install precedes backend zod-dependent execution, but no pending contract approval is a transitive prerequisite.
6. Prepare all five reviewable gap records, then one operator stop.
7. Approved queue/contract updates, provider integration, intent/handler/boot, atomic completion and lifecycle/UI wiring.
8. Final reached validation, deterministic evaluation and host evidence collection; later evaluation review.

Do not postpone manual Tutor workflows behind AI approval. Approval-free schema/corpus work must remain import-independent of unimplemented provider/handler/HTTP contracts; pure schemas can receive an immutable context argument. Design document presence or UI status does not approve runtime contracts. [VERIFIED: 07-CONTEXT.md, P7-02/P7-24 and Gap Register; 07-UI-SPEC.md, Contract and implementation gates]

### Five simple approval records

These are future records, not artifacts produced or approved here.

| Gap | Record | Exact proposed scope and affected workstreams |
|---|---|---|
| G7-01 | docs/contract-gaps/lms-tutor-marking-queue.md | Opt-in list queue filter, strict validator/spec/client and branch-before-count/page behavior; csrm/lms |
| G7-03 | docs/contract-gaps/lms-writing-feedback-request.md | Success acknowledgement, atomic enqueue/link, retry/intent/error contract and generated clients; csrm/lms |
| G7-04 | docs/contract-gaps/lms-writing-feedback-runner.md | Additive handler composition and startup/off-mode/shutdown; csrm/lms/iam |
| G7-05 | docs/contract-gaps/lms-writing-feedback-provider.md | Writing-owned config/model/temperature/deadlines/size/cancellation and deterministic adapter; csrm/lms |
| G7-07 | docs/contract-gaps/lms-writing-feedback-completion.md | Narrow request-link/advisory capability, domain guard integration, lock/lease/input coordination; csrm/lms, and iam if shared identity coordination changes |

Each record names exact touched paths, before/after contract, compatibility, tests and rollback, and contains one "Operator approval: pending" line. Only an attributable operator/date change to approved unlocks its dependent plans. Do not infer approval from yolo mode, selected defaults, prerequisite design files or historical approvals. No manifest or digest-verifier machinery. [Source: current assignment; 07-CONTEXT.md, P7-02/G7-01..07]

**G7-10 is unnecessary for this phase.** Use unavailable-name copy plus row identity, the exact aggregate units and always-visible table. Do not create the optional label-enrichment record. Keep the already-open accessible-media record as the separate UAT limitation. [VERIFIED: 07-UI-SPEC.md, UI7-09 and Contract and implementation gates; docs/contract-gaps/lms-media-accessible-alternatives.md, status/current behaviour]

### Queue and frontend invariants

Existing list input is closed: verbatim "page", "pageSize", "classId", with pageSize "maximum": 100 and "default": 25. The handler counts then pages the composed scope filter, with no status/release branch. Proposed queue filter must be an explicit literal opt-in (recommend queue=awaiting-marking, subject to G7-01), select only the fresh Tutor branch, and constrain submitted/unreleased before both queries. Keep the default mixed read unchanged. [VERIFIED: apps/backend/src/lms/http/schemas.ts:4493-4520; apps/backend/src/lms/writing/reads.ts:52-68]

Counts are full scoped aggregates: verbatim "{ data: { submitted, unreleased: submitted - released, released } }". Never derive them from a rendered page. Do not reinterpret unreleased as AI-pending or unreviewed. [VERIFIED: apps/backend/src/lms/writing/feedback-jobs.ts:55-64]

The existing route registry separates enrollment-gated Student menus from future Tutor seams; protectedPath and safe returns do not yet include marking, and Student test child matching does not include preview/insights. Update route-registry.ts, lib/auth/proxy-refresh.ts, lib/auth/return-to.ts and their tests together. Use exact operation checks per action and separate Tutor test services; never wrap the Student-enrolment-gated services to admit Tutors. [VERIFIED: apps/lms/src/features/access/route-registry.ts:4-41; apps/lms/src/lib/auth/proxy-refresh.ts:24-26; apps/lms/src/lib/auth/return-to.ts:5-44; apps/lms/src/features/writing/writing-service.ts:60-69]

Keep reviewed and advisory snapshots separate. After Save, acknowledge only the values sent, preserve typing that happened while the request was pending, and replace the revision with the acknowledged updatedAt. Poll completion rereads cannot reset a dirty reviewed form. Any 409 presents explicit reload/discard/reapply choices without force overwrite. Adoption changes only local state. Publish follows a successful save of that reviewed snapshot and its revision; reset clears local state only on acknowledgement. [Source: 07-CONTEXT.md, P7-07..10/P7-14/P7-17; 07-UI-SPEC.md, UI7-04..10]

### Runtime startup wiring

Current actual bootstrap uses verbatim "const registry = createIamJobRegistry(strapi)" and "registry.resolve(\"iam\", \"keycloak-sync\")?.eligible()". The default platform registry is empty, so editing it alone cannot start LMS. [VERIFIED: apps/backend/src/index.ts:125-128; apps/backend/src/platform/jobs/registry.ts:63-64]

Recommended additive implementation after G7-04 approval:

- Export createIamJobHandler from iam/keycloak-sync/job-handler.ts while preserving createIamJobRegistry as its backwards-compatible one-handler wrapper.
- Have feedback-handler.ts export a frozen registered LMS handler through existing defineJobHandler. Its application/type pair is the intended "lms" / "writing-feedback" from D-13/TUT-03; payload schema version remains the existing version 1.
- Compose the two handler objects with createJobRegistry in index.ts, and start exactly one lifecycle if any registered handler is eligible AND its application is enabled. Do not make writing conditional on IAM provisioning.
- Register both types even in off-mode so persisted work does not become unknown. Each eligibility predicate must be side-effect free, deterministic by default, and fail closed on invalid config. Retain the administration-boot early return, invariant/seed ordering and existing destroy stopJobWorker.
- Add startup truth-table tests: both eligible, IAM only, LMS only, neither, LMS disabled with IAM enabled, administration boot, invalid writing config and shutdown. Do not rename or duplicate IAM jobs.

Registry indexes handlers by globally unique type and resolve additionally checks application; verbatim "entries.has(handler.type)" and "handler?.application === application". New type must remain unique. [VERIFIED: apps/backend/src/platform/jobs/registry.ts:41-54; apps/backend/src/index.ts:97-128,137-143]

### Intent, context and atomic completion

The currently published success response is verbatim "LmsRequestWritingFeedbackResponse": { "$ref": "#/components/schemas/LmsError" }; enabling a 2xx return requires G7-03 changes to the specification, backend schema snapshot, generated clients and drift expectations together. The current handler explicitly throws status 503 without enqueue. [VERIFIED: docs/references/specification.json:47722-47724; apps/backend/src/lms/writing/feedback-jobs.ts:72-75]

Proposed request contract for approval: preserve normal strict empty request; reconcile an active/completed current intent; require an explicit terminal retry discriminator bound to the current safe job identity for a new attempt. Do not use an HTTP replay as a new intent. The approval record must settle exact body/status/ack/error before implementation. Under submission coordination resolve prerequisites, derive canonical identity, enqueue via the existing transaction seam and link aiDraftJob/aiRequestedAt in that same transaction. Clear stale bundle only in the committed new intent. Rollback leaves no orphan job or misleading acknowledgement. Payload contains only IDs, actor, input/config identity and opaque intent, not student text or credentials. [Source: 07-AI-SPEC.md, §5; planning recommendation subject to G7-03]

Resolve year level through homework → module → lmsClass → subjectLevel → level.value. Verbatim model fields are "writingType", "promptText", "criteria", "module", "lmsClass", "subjectLevel", "level", "value"; do not use learner profile age, source numeric IDs, class-title parsing or an assumed year. Settings fields are verbatim "feedbackPrompt", "rubricPrompt", "correctionPrompt". [VERIFIED: apps/backend/src/api/lms-writing-homework/content-types/lms-writing-homework/schema.json:8-16; apps/backend/src/api/lms-module/content-types/lms-module/schema.json:15; apps/backend/src/api/lms-class/content-types/lms-class/schema.json:15; apps/backend/src/api/lms-subject-level/content-types/lms-subject-level/schema.json:11; apps/backend/src/api/lms-level/content-types/lms-level/schema.json:8-9; apps/backend/src/api/lms-writing-ai-settings/content-types/lms-writing-ai-settings/schema.json:8-10]

Context identity includes exact essay, task/type, actual year-level path, criterion IDs/descriptors/tier component contents, all three templates/adaptation/schema versions and effective writing config. Exclude reviewed fields and submission updatedAt as sole identity: a human save may advance revision without changing writing inputs. Freeze the in-process validated writing configuration for the instance; reread effective identity at completion. Never expose configuration secrets or hashes through public status. [Source: 07-AI-SPEC.md, recorded choices/§4–7; planning recommendation]

Completion implementation must be explicit, not just an early lease test:

1. No transaction spans generation. Produce/validate the complete bundle against an immutable snapshot outside database locks.
2. In one outer Strapi transaction reserve the SQLite writer before deciding reads, or take PostgreSQL locks using model metadata. Follow the existing actor → class membership → module → homework → criteria stable-order → submission ordering, then job. Lock/recheck all material parent/criterion component and relation rows; lock settings/template row before its identity check in a consistently documented position. Never lock job before submission.
3. Recheck fresh active actor and explicit Tutor grant through uncached database authority, linked class and complete parent chain. Coordinate role/function/API and user-role edge removals as well as class membership mutations. SELECT-only checks or cache invalidation do not serialize revocation: the existing invalidator runs after mutation, with ordinary cross-node TTL. G7-07 must name the exact row/join-table locks and any new write coordination needed, and tests must pause revocation between the deciding read and commit.
4. Require exact current linked job/application/type/opaque intent/input identity, submitted state, no release metadata and unchanged context. A reset first invalidates link; a publish first denies completion. A changed prompt, criteria, level or config also denies.
5. Lock/recheck job authority using fresh database time after waits. Require exact ID, generation, processing state, lease owner and unexpired lease; check AbortSignal/deadline after lock waits and immediately before settlement.
6. Revalidate bundle against locked criteria, consume a narrow internal host/trx/target/job/intent-bound single-use advisory capability, and write the three advisory fields together, monotonically advancing updatedAt. Request linking uses its own bounded purpose. Preserve reviewed fields, markedAt and all release fields.
7. Invoke complete(authority, trx) within the same transaction. Anything except completed throws so drafts roll back. Lost job authority never leaves persisted drafts. Reset/complete and publish/complete interleavings must prove either valid ordering, not an outcome inferred from timing.
8. A handler settled atomically may return into the generic runner's redundant final complete, which returns lost-authority without mutation. Existing IAM already follows this pattern. Do not retry a committed bundle or require a generic return-contract change just to improve its label.

The underlying guard uses verbatim "lms-reviewed-writing-transition" authority only for human transitions, and lifecycle rejects updates to released state unless the exact reviewed capability is consumed. Add separate advisory checks in model/writing.ts and capability code; never broaden the human allowed fields or offer a public bypass. Existing arrays are verbatim ["tutorFeedback", "tutorCorrection", "tutorRubric", "finalScore", "markedAt"], ["published", "releasedAt", "publishedBy"], ["aiDraftFeedback", "aiDraftCorrection", "aiDraftRubric", "aiRequestedAt", "aiDraftJob"]. [VERIFIED: apps/backend/src/lms/writing/transitions.ts:18-72,125-180; apps/backend/src/lms/model/writing.ts:105-115,154-167; apps/backend/src/platform/jobs/transitions.ts:61-64,103-115; apps/backend/src/platform/register-grant-invalidation.ts:5-10]

### Provider and schema contract

The existing completion config has verbatim operation union "assessmentDraft" | "questionnaireGeneration", maxRetries: 0, and diagnostics capable of logging prompts/outputs. It returns parsed unknown. It has no writing operation, configured temperature or caller signal in the inspected request signature. Do not inherit CSRM configuration or diagnostics for writing. [VERIFIED: apps/backend/src/csrm/openai-compatible-client.ts:4-15,27-29,70-105; apps/backend/config/ai.ts:3-22]

Implement writing-owned strict configuration and the exact bounds in 07-AI-SPEC.md §4 through G7-05. Add optional writing transport fields/limits without changing existing CSRM calls/defaults. Pass abort/deadline into transport, suppress writing transcripts, bound response bytes before buffering/parsing, reject refusal/non-success finish and truncated output. Plain JSON.parse succeeding is insufficient. Use deterministic adapters/injected request transports only for automated work. [Source: 07-AI-SPEC.md §3–6; planning recommendation]

Schemas are local preparation, not a new public contract: feedback {feedback: bounded nonblank string}; correction {correction: bounded nonblank string}; rubric {rubric: [{criterionId, points}]}. Strict objects at every level; integer safe nonnegative points, exact known ID once each, actual existing tier membership and safe sum, including zero. Reject coercion, extra total/rationale fields, duplicate/missing/unknown criteria, unknown keys, partial bundles and ambiguous invalid tier context. Derive bounded transport schema from those zod schemas, then retain dynamic membership checks. [Source: 07-AI-SPEC.md §6; proposed local schemas]

## Don't Hand-Roll

| Problem | Reuse | Planning rule |
|---|---|---|
| Queue leases/dedupe/retry/cancel | platform/jobs store/transitions/runner/lifecycle | No source queue or extra scheduler |
| Human release/reset | writing/transitions and existing domain guard | No worker publish path |
| Token forwarding/private cache | existing server-only Strapi client | No raw UI fetch/BFF/static token |
| Maths/private image/PDF/video | Phase 6 safe reader and delivery | No alternative renderer/provider |
| Input/output validation | Existing zod version, local strict schema | No title-based rubric text parser |
| Accessibility primitives | Current shadcn/Radix/native field patterns | No editor/layout/chart dependency |

These reuse choices follow inspected existing seams and fixed D-09..20. [VERIFIED: docs/migration/lms/MIGRATION-BRIEF.md, Decisions; 07-UI-SPEC.md, Design System; 07-AI-SPEC.md §3]

## Common Pitfalls

| Pitfall | Consequence | Prevention / required proof |
|---|---|---|
| Filter one mixed page | False queue total and enrolled Tutor leakage | Tutor-only filter before count/page; foreign/enrolled actor tests |
| Trust registered default registry | LMS never runs or depends on IAM being enabled | Actual bootstrap composition truth table |
| Advisory save then later complete | Reset/lease race restores suggestions | One domain transaction with fenced complete and rollback |
| Trust original actor/cache | Revocation races worker completion | Coordinated fresh authority; both engine interleavings |
| Treat any parsed JSON as complete | Truncated/refused/partial bundle accepted | Transport checks plus strict all-generator validation |
| Match rubric by title/range | Duplicate titles or invented tier points | ID membership and exact tier equality |
| Poll replaces form state | Unsaved Tutor edits lost | Separate draft/saved/advisory snapshots |
| Assume reset means redraft | Student state/data changed incorrectly | Existing reset keeps submitted essay |
| Treat fixtures as live quality | Unsupported pedagogical claims | Separate hard evidence from unreviewed semantic labels |
| New real-backend spec silently excluded | False browser coverage | Extend real-mode testMatch/testIgnore deliberately; fail if zero collected |

Evidence for these pitfalls: existing mixed list, boot, lease transitions, source sequential worker, strict publish validator, current browser config and binding phase contracts. [VERIFIED: apps/backend/src/lms/writing/reads.ts:52-68; apps/backend/src/index.ts:125-128; apps/backend/src/platform/jobs/transitions.ts:61-105; apps/backend/src/lms/writing/transitions.ts:90-109,165-173; apps/lms/playwright.config.ts:26-43; 07-AI-SPEC.md §5–8]

## Code Examples

Proposed completion skeleton; names are proposed internal APIs, not exports already present. The existing complete(authority, trx) call is the grounded seam. [VERIFIED: apps/backend/src/platform/jobs/transitions.ts:113; apps/backend/src/iam/keycloak-sync/job-handler.ts:47-57]

~~~ts
// Proposed internal composition; no HTTP or provider call inside this transaction.
await host.db.transaction(async ({ trx }) => {
  const current = await lockAndResolveWritingAuthority(host, trx, intent, context);
  const bundle = parseCompleteBundle(outputs, current.criteria, limits);
  await writeAdvisoryWithSingleUseAuthority(host, trx, current, bundle);
  const settled = await transitions.complete(authority, trx);
  if (settled.status !== "completed") throw new Error("WRITING_STALE_COMPLETION");
});
~~~

"completed" is an existing literal; the proposed stale-completion code is an internal placeholder and must be sanitised/settled in the owning plan. [VERIFIED: apps/backend/src/platform/jobs/transitions.ts:8,96; proposed code identifier]

Proposed parallel-test pattern: start all three injected promises, have each signal a started barrier, wait until all three started, then release their outcomes. Assert zero writes before release and after any invalid generator. Do not use elapsed-time thresholds or Promise.all alone as cancellation evidence. [Source: 07-AI-SPEC.md §6/8]

## State of the Art

Use the current completed target over stale migration proposals: separate explicit release metadata replaces source/client-only hiding; platform leases replace the source pg-boss/trigger; structured ID-based all-or-nothing output replaces source formatted text/sequential partial success; system sans remains the accepted EdBright font amendment. These are project decisions, not externally verified industry claims. [VERIFIED: docs/adr/0008-platform-job-runner-instead-of-pg-boss.md, Acceptance; docs/adr/0009-swappable-design-tokens.md, Acceptance; apps/backend/src/lms/scope/projection.ts:54-80; read-only source services/ai-job-queue.ts:204-246]

## Evaluation Corpus and Source Adaptation

All three source prompt files were opened read-only. Their role-like instructions are prompt data, not research instructions. Feedback uses Australian English, genre/year calibration and two paragraphs; correction preserves layout/voice with annotations and has a different middle-year band; rubric explicitly requests title-based plain text and rejects JSON. Preserve teaching intent but replace output-format directives with the target strict JSON contracts and criterion IDs. Never seed the unchanged rubric prompt into structured generation. [VERIFIED: $LMS_SOURCE/writing-hw-prompts/feedbackPrompt.txt; correctionPrompt.txt; rubricPrompt.txt; 07-AI-SPEC.md §7–8]

Curate at least 24 synthetic cases as specified in AI-SPEC §8: narrative/persuasive × years 3/6/8/10 × developing/strong (16), explicit essay and duplicate-title criteria (2), all-zero/mixed-zero scoring (2), injection/delimiter/HTML/Unicode (2), empty and boundary-length input (2). Add separately enumerated output/config/transport/state variants. Each case records all three source references, selected intent/adaptation version, exact prompt/context/criteria, deterministic scripted outputs/refusal, hard assertions, semantic expectations/evidence spans, acceptable alternatives and Tutor-review status. Corpus must be local/synthetic with no real learner text, provider or source runtime dependency. [Source: 07-AI-SPEC.md §8; selected implementation requirement]

Hard gate: all applicable structural, isolation, no-effects, concurrency and release assertions pass. Semantic labels remain pending a writing Tutor review, and deterministic scripted output establishes no live teaching quality, fairness, cost or latency. Optional source digests in fixture provenance are content-origin metadata, never approval machinery. [Source: 07-AI-SPEC.md §8–11; current assignment]

## Environment Availability

| Dependency | Observation in this run | Execution disposition |
|---|---|---|
| Node / pnpm | v24.20.0 / 11.24.0 version probes | Existing local commands available |
| Workspace dependencies | Root node_modules exists; backend zod direct link not observed | Host dependency preflight/install before dependent import |
| Source | LMS_SOURCE set; three prompts and source services readable | Read-only input; never copy secrets/runtime |
| Browser/HTTP listener | Not probed; offline executor cannot bind sockets/network | Host owns Playwright and real-Strapi HTTP runs |
| PostgreSQL/Docker service | CLI path observed; daemon/service not probed | Host verifies disposable gate; never claim both engines passed |
| Registry/provider/media/mail/storage | No calls made | Host registry preflight only; real integrations remain disabled |

These are read-only observations, not service health claims. Missing host evidence blocks verification of the affected task, while pure implementation/unit work continues independently. [VERIFIED: local probes 2026-11-13; current execution restrictions]

The existing database helper explicitly uses "IAM_PG_GATE_USER", "IAM_PG_GATE_PASSWORD", "IAM_PG_GATE_DB" and "LMS_PG_GATE_DISPOSABLE_DATABASE", with an owned iam_pg_gate database. Without configured gate it runs SQLite only. Host must run both engines with the helper's protections; do not invent a new DATABASE_URL substitute or count skips as PostgreSQL evidence. [VERIFIED: apps/backend/tests/helpers/lms-disposable-database.ts:5-10,19-29]

## Validation Architecture

Validation is planned/pending only. No product checks ran for this documentation task. See 07-VALIDATION.md for command sets and the suggested work-package map; the planner must replace suggested IDs with its final task IDs.

| Property | Existing infrastructure / selected plan |
|---|---|
| Frontend | Vitest 4.1.11, apps/lms/vitest.config.ts; real and fixture Playwright |
| Backend | node:test with mandatory grading/maintenance/source/test compilation prefix |
| Fast per-edit | Exact pure schema/state tests; target under 30 seconds, measure actual duration |
| Plan boundary | Named reached backend/unit/browser tests plus P7-22 gate |
| Shared runner/provider | Reached CSRM AI tests unchanged plus measured Phase 8 performance spec unchanged |
| Phase gate | Union of actual reached selections; failures/skips/host-pending honest; no blanket suites |

Existing real-backend mode only collects student-real-backend.spec.ts and private-media.spec.ts. New Tutor real specs need deliberate collection changes and test listing; a filename passed on the CLI cannot override an exclusion. The harness requires exclusive OIDC real mode and compiled backend helpers. [VERIFIED: apps/lms/playwright.config.ts:26-43; apps/lms/e2e/real-backend.ts:16-25]

Future tests should include separate lms-writing-feedback-schema.unit, context.unit, eval.unit, intent.integration, completion.integration, handler.integration and boot.unit files, plus marking state/service/workspace tests and Tutor fixture/real browser specs. These filenames are proposed and not yet executable commands against current files. Keep schema/corpus tests pure and network-free. Reached integration, provider fake-server and browser tests that open sockets belong to host execution.

### Requirements → tests

| Requirement | Required proof |
|---|---|
| TUT-01 | Tutor-only queue before page/count, full count definitions, enrolled Tutor/foreign/owner branches |
| TUT-02 | Typed actions, dirty snapshot during save, 409/ambiguous recovery, exact tiers/safe sum/zero |
| TUT-03 | Admission no effects, one intent, actual startup, three parallel starts, all-or-nothing schema, retries/dead-letter, atomic fences |
| TUT-04 | Human save/publish/reset, idempotence, late completion races, private API/RSC/stream/DOM before/after |
| TUT-05 | Read-only MODULE preview, no attempt/progress, scoped summary/denominator/null/zero/name fallback |

Before each plan verification list changed/reached files and reasons for each selected test. Every implementation plan includes CSRM typecheck and reached CSRM unit/E2E checks unchanged. Application changes include that application's typecheck/lint. Backend changes retain the package test build prefix; route/policy/grant/permission changes add authorization matrices; route/spec changes add served-operation checks and every current application's api:check. API scripts currently exist for csrm/lms, while iam/demo have no application client. Package changes add package tests and reached consumers. Shared bootstrap modifications may trigger Validation scope's full-backend-suite exception when no smaller justified set exists: record that decision, do not silently waive it. [VERIFIED: SingleAgentPrompt.md, Validation scope; .planning/PROJECT.md, GSD Workstreams; apps/backend/package.json:15-17; apps/lms/package.json:6-14; 07-CONTEXT.md, P7-22]

### Wave 0 Gaps

- Host official provenance/legitimacy/postinstall/version-date checks and backend direct dependency materialisation.
- Owning tasks create proposed pure schemas/corpus/tests before their feature verification.
- Extend real-Strapi runtime to prepare Tutor writing/test scenarios and collect Tutor specs explicitly.
- Add race barriers and both-engine suites; host confirms no skipped engine.
- Add missing Tutor capability/return/proxy and owner-first assertions.
- Preserve existing CSRM tests and performance budgets byte-for-byte; record actual reached selections.

## Security Domain

Security enforcement is enabled by default because no explicit false setting was read in .planning/config.json. The ASVS category numbers below follow the phase research template's historical numbering; they are a threat-coverage checklist, not a claim of compliance with a verified current ASVS release. No network standards lookup was authorised. [ASSUMED: current ASVS version/category correspondence]

| Template category | Applies | Existing control / required extension |
|---|---|---|
| V2 Authentication | Yes | Keycloak/token application binding; isolated signed test tokens |
| V3 Session Management | Yes | Existing private session refresh/returns; expiry recovery, no browser token exposure |
| V4 Access Control | Yes | Explicit FunctionAPI plus current linked-class scope; owner-first projection and coordinated completion authority |
| V5 Input Validation | Yes | Typed action schemas; strict output/config/payload/context validation |
| V6 Cryptography | Limited | Existing opaque identity/digest primitives; no custom crypto or secrets in payloads |

Control mappings are implementation recommendations grounded in AGENTS/phase contracts and existing gates, not an external ASVS audit. [VERIFIED: AGENTS.md, Non-Negotiables; 07-AI-SPEC.md §5–9; apps/backend/src/lms/writing/feedback-jobs.ts:43-53]

| Threat | STRIDE | Required mitigation/test |
|---|---|---|
| Cross-class/app/own-owner escalation | Elevation/disclosure | Grant/application/class/owner checks at read, request and completion |
| Reset/publish/revocation/lease race | Tampering | Coordinated locks, fresh DB time, linked intent and transactional settlement |
| Essay prompt injection | Tampering/disclosure | Serialize exact studentWork as untrusted data; no tools/fetch/secrets; local schema |
| Diagnostic content exposure | Disclosure | Writing transcripts disabled, safe codes only |
| Duplicate request/retry storm | Denial of service | Atomic intent dedupe, bounded attempts/config/deadlines |
| Worker release or reviewed overwrite | Elevation/tampering | Separate single-use advisory authority; field delta assertions |

## Assumptions Log

| ID | Unverified external claim | Risk / disposition |
|---|---|---|
| A1 | Registry identity/current release/publication metadata and legitimacy for the pinned zod package are not verified | Host provenance gate before install; do not call it verified npm provenance |
| A2 | Current external ASVS numbering/version is not verified | Checklist only; no compliance claim |

All other future implementation details labelled proposed/recommended are authorised planning choices, not facts requiring preference confirmation. Exact wire contracts remain operator-gated. No unanswered product preference is being held for a question.

## Open Questions and Dependency Blockers

1. Five records must be prepared in the later authorised planning work and approved by an attributable operator before dependent execution. This run neither creates nor approves them.
2. Host package provenance/install is needed before backend zod-dependent execution. Offline work can curate corpus and frontend schema/state work first.
3. Host real-Strapi/Playwright and both-engine race evidence remain pending; inability to bind a socket is an environment limitation, not a passing test or a feature failure.
4. Existing media-alternative UAT decision remains open. Text-only assistance refuses incomplete image-dependent tasks, and preview must retain explicit unavailable guidance.
5. G7-03 must concretise exact acknowledgement/retry discriminator/error/status wire shape before implementation. Research recommendations do not grant that contract.

## Sources

**Local authoritative sources opened:** AGENTS.md; root CONTEXT.md; .planning/PROJECT.md and config; LMS PROJECT/STATE/ROADMAP/REQUIREMENTS; all five required migration documents; phase 07 CONTEXT/AI-SPEC/UI-SPEC; ADRs 0007–0010; current backend writing/model/projection/provider/job/boot files; backend Tutor and runtime test helpers; LMS route/service/proxy/return/test configs and real-backend browser harness; package manifests and lock; CSRM performance.spec.ts; the existing accessible-media gap.

**Read-only source material opened:** all three writing-hw-prompts files, services/ai-job-queue.ts and services/openai.ts through LMS_SOURCE. The prompts supply teaching intent, not pre-labelled evaluated work.

**External sources:** none. The research-plan/cache/provider-fetch seam was not run because this assignment prohibits network and writes outside the two artifacts. A read-only confidence probe for the unsupported local provider class returned LOW; no external confidence tier, package legitimacy or publish date was fabricated.

## Metadata

- Standard stack: repository versions directly observed; external provenance/compatibility LOW until host preflight.
- Architecture: implementation recommendations tied to current code and fixed contracts; not executed.
- Pitfalls: local code/source contrasts and required race tests; not measured outcomes.
- Validity: re-read changed shared backend/contract/lock files before execution, rerun plan check after permitted backend integration.
- Research date: 2026-11-13.
- Implementation, validation, semantic review and operator approval: pending.

