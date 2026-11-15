# Phase 6 — Plan check

Workstream: lms  
Reviewed: 2026-11-12  
Status: passed after one revision  
Scope: static plan review only. No application, build, product test or browser pass is claimed.

## Result

All 15 plans and 42 tasks pass the plan check. There are no remaining blockers, warnings or advisories. Plans 01–09 are executable independently of pending approval. Plans 10–15 depend on the sole pending `docs/contract-gaps/lms-student-test-detail.md` record; each names it in frontmatter and refuses to begin in its first task until its approval line is approved with operator/date. Planning grants no approval and starts no execution.

## Revision dispositions

| Finding | Disposition and evidence |
| --- | --- |
| B1 — endpoint activation order | Resolved. Plan11 Task1 prepares a helper and verifies it without a route. Task2 activates route/controller, descriptor/predicate, grant, input schema, specification and served entry together before real HTTP assertions. |
| B2 — player mounting | Resolved. Plan13 Task1 explicitly owns the test detail page, imports/mounts the player for the validated started/resumed attempt, and passes only safe definition/owned attempt data and server-action references. |
| B3 — first-use prerequisites | Resolved. Plan01 Task1 owns/creates the first Student fixture before discovery. Plan05 begins with read-only due-question discovery, then creates and mounts actions/session before Check answer tests. Plan12 creates read fixtures and a read-only intro before the task owning Start/Resume actions and mounting. |
| B4 — backend prerequisites | Resolved. Every independently runnable backend selection retains grading:build, refuse-maintenance-switches and both TypeScript compiles. The pending record and validation map agree. |
| B5 — run size | Resolved. All plans have 2–3 tasks and 5–14 unique modified files. Work was reassigned coherently, rather than hiding necessary edits. Plan10 now owns the exact additive compatibility preparation in served-operations and contract-catalogue tests; plan11 runs these unchanged after activation. Plan14 reuses existing server integration assertions and adds the new raw browser assertions in its owned spec. |
| W1 — reached media consumers/security | Resolved. Plan08 names CSP units and selected private-image scenarios for writing, practice and announcements, alongside PDF/private-byte tests. |
| W2 — existing browser modes | Resolved. Plan03 adds explicitly enabled existing OIDC handoff/session and development-shell identity/navigation selections. Their grep phrases match current test names. |
| W3 — validation map | Resolved. All 42 task command strings match the finalized validation map exactly, accounting for Markdown pipe escaping. |

Plan10's compatibility preparation is substantive: it explicitly extends the served-operation test's local LMS operation ledger and the contract-catalogue test's exact path/method/schema compatibility view. The complete approved delta is checked independently before excluding it from historical hashes; arbitrary additions and old-schema drift remain failures. Existing approvals and historical signatures are preserved.

## Requirement coverage

| Requirement | Main plans | Planned deliverable |
| --- | --- | --- |
| STU-01 | 01, 08 | Bounded homework list/detail and protected prompt media |
| STU-02 | 02 | Plain writing editor, explicit acknowledged draft save and confirmed submit |
| STU-03 | 03 | Fresh reviewed marks plus real-server absence/publish/reset proof |
| STU-04 | 10–14 | Direct assigned definition, start/resume, player, timer, replacement autosave and submit |
| STU-05 | 11, 14 | Own submitted result/analysis plus real-server result gate |
| STU-06 | 04, 05, 14 | Curated safe math, owned practice and explicit idempotent materialization |
| STU-07 | 06 | Own trend/subject aggregates/mastery with equivalent tables |
| STU-08 | 07–09 | Bounded private bytes, PDF controls, distinct recording and homework-video playback |
| STU-09 | 07, 08 | Scoped targeted announcements and authorized protected images |

All P6-01..P6-25 have relevant truths and implementing tasks. The stock decision parser cannot extract the existing P6 identifier grammar; the explicit identifier/source map was checked instead. No context decision was renamed or silently dropped. Fixed migration decisions remain preserved, and deferred Tutor/admin/enrolment/retake/offline/heartbeat/read-receipt workflows are excluded.

G6-01, G6-02, G6-03 and G6-05 are resolved inside existing contracts with operation/source evidence. G6-04 has one proposed additive read and one pending record naming csrm and lms, with exact files, compatibility, verification and rollback. No identity/content-type/JDL change is inferred. The research binary round-trip is correctly distinguished from plan08's mandatory future actual-build/browser maximum-byte proof. Dependency registry availability is recorded as an execution prerequisite, not a completed audit.

## Structural, dependency and security checks

- All 15 structure validations pass; all 42 tasks contain exact files, actions, automated checks, stated failure directions and measurable completion criteria.
- The declared graph is acyclic and its 15 serial waves agree with dependencies. No same-wave shared-state coupling exists. Approval-free plans have no transitive dependency on the pending record or final test-dependent evidence plan.
- Current-caller typed Strapi access, server record scope/release projection and backend business rules remain authoritative. Client islands receive safe data; no frontend REST facade, browser bearer token or source authentication infrastructure is introduced.
- Real Strapi writing pre-release/publish/reset/foreign assertions and test in-progress/submitted/foreign assertions are mandatory. Fixtures for UI states cannot replace admission/release proof.
- Each plan has targeted P6-23 standing selections and P6-24 journey verification, including both compiled themes where relevant. Plan15 collects the union and reruns only invalidated evidence.
- VALIDATION exists. Sampling covers 42/42 tasks; no MISSING or watch-mode check remains. New tests are owned by their consuming task. Longer explicit integration/browser checks are plan-boundary proofs, not claimed fast feedback timings.
- No unresolved Open Questions section remains in research. No PATTERNS artifact exists, so its dedicated dimension is inapplicable; plans name the established typed-client/Result/auth seams.

## Command probes and limits

The supplied refreshed path and failure-direction probes each inspect 42 commands and report zero blockers/warnings with no read error. The path probe labels pnpm forms not_applicable; this is not proof that future commands will execute. New paths must be created by the plans before their checks. Static review confirmed named existing regression grep phrases and coherent compile/activation order. Actual package installation, dependency provenance, signed-OIDC startup, browser transport, accessibility and runtime test results remain execution work.

The plan15 bare whitespace check is explicitly scoped to uncommitted documentation, so its structure advisory is not a vacuous acceptance criterion for committed implementation.

## Run sizes

| Plan | Tasks | Unique modified files | Estimated tokens |
| --- | ---: | ---: | ---: |
| 01 | 3 | 14 | 26000 |
| 02 | 3 | 13 | 31000 |
| 03 | 2 | 10 | 28000 |
| 04 | 2 | 11 | 24000 |
| 05 | 3 | 14 | 28000 |
| 06 | 3 | 14 | 26000 |
| 07 | 3 | 14 | 23000 |
| 08 | 3 | 14 | 33000 |
| 09 | 3 | 13 | 27000 |
| 10 | 2 | 5 | 22000 |
| 11 | 3 | 13 | 30000 |
| 12 | 3 | 14 | 27000 |
| 13 | 3 | 13 | 31000 |
| 14 | 3 | 14 | 32000 |
| 15 | 3 | 7 | 25000 |

The configured smart-zone budget is 100000 tokens. All estimates are below it; confidence is low with no completed calibration samples, so these are sizing guides rather than measured costs. The larger file counts consist of explicit local task slices with reusable existing infrastructure, and coherent activation remains one task where partial activation would fail. Fifteen plans is a justified refinement of the approximate fourteen-plan estimate.

Execution results: pending. Operator approval for the shared test-detail addition: pending. No product changes, commits or pushes were performed by this review.
