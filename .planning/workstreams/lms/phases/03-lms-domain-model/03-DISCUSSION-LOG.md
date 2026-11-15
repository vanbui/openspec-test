# Phase 3: LMS domain model - Discussion Log

**Date:** 2026-11-04
**Method:** Non-interactive resolution explicitly requested by the operator. No answers or approvals were requested or fabricated. The choices below implement that instruction using the fixed brief, roadmap, ADRs and prior-phase precedent.

**Areas:** Whole-batch approval; field reconciliation; membership and identity; schema exposure; lifecycle behavior; catalogue/reference/people seeds; record scope and release; indexes; standing gates; completion boundaries.

This is an audit trail. Downstream work uses 03-CONTEXT.md.

## P3-01

**P3-01 — Plan 03-01 prepares proposals only and ends at an operator checkpoint.** Prepare the whole Phase 3 batch under `docs/contract-gaps/` with `lms-` prefixes, its approval record and verifier. No production schema, component, JDL, specification, seed, policy or bootstrap implementation in 03-01. Reason: one reviewable batch must precede the shared-backend transition, following Phases 1/2.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-02

**P3-02 — Enumerate the complete surface.** Cover the JDL merge, every `lms-*` type, both components, identity/profile relations, catalogue, reference/KP seeds, development people and fixed subjects, `lms-record-scope`, index bootstrap, lifecycle services and registration. Every record names `csrm` and `lms`; name `iam` where shared identity/provisioning is affected. Specify exact paths, attributes, ownership, constraints, defaults, privacy, compatibility, migration/restart/rollback and tests. Reason: indirect shared effects also require review.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-03

**P3-03 — Approval is digest-bound and fail-closed.** Follow the existing batch verifier/manifest precedent: canonical file coverage, SHA-256 record and control/plan digests, reviewed revision/tree, attributable operator/date/decision and whole-batch approval. Provide pending and approved verification modes, negative tests for missing records, partial approval, drift, path escapes and material amendments. Keep approval pending until independently supplied. Every downstream plan checks approved evidence before its first mutation; changed or uncovered surface returns to the checkpoint. Reason: wave ordering alone cannot enforce approval.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-04

**P3-04 — Planning stops before execution.** This session writes planning artifacts only, does not prepare the actual 03-01 batch, execute a plan, commit, push, switch branches, reset, rewrite history or call remote services. Source reads through `$LMS_SOURCE` are allowed; all writes stay inside this repository. Never copy source dependencies, environment files or Git history. Planning paths remain portable and files contain no attribution to automated assistance. Reason: explicit session limits override workflow defaults.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-05

**P3-05 — Reconcile fields before proposing the batch.** Produce a source-to-target attribute/relation disposition matrix from source schemas, components and lifecycle consumers. Preserve target names from CONTENT-TYPE-MAP and draft JDL; record justified retained, renamed, replaced and dropped fields. Document gaps instead of silently discarding source behavior. Merge only LMS additions: do not overwrite the already implemented Role, grants-generation or IdamBoxJob definitions with stale platform draft sections. Reason: the draft is a terminology starting point, not an exact current shared model.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-06

**P3-06 — Separate class relations.** Use `lms-class.students` and `.tutors` as separate many-to-many relations to IdamBox User; no membership entity or history subsystem. Use the 1:1 learner profile for learner details, without an identity clone or role enum. Drop source credential/provider ids and passwordSet; account status and subjects remain platform-owned. Reason: DOM-02 and the draft already choose separate relations; v1 needs no membership history.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-07

**P3-07 — Registration stays unconditional; exposure stays closed.** All LMS types remain registered when LMS is disabled, with `lms_` tables and draft/publish disabled unless a reviewed necessity is recorded. Do not generate public/core CRUD routes as scaffolding. No permissions or API tokens bypass the generic grant gate. Any eventual HTTP consumer must compose application enablement, verified client binding, FunctionAPI and record scope. Reason: D-02 prevents schema-sync loss and Phase 4 owns endpoints.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-08

**P3-08 — Components and custom field are explicit dependencies.** Include `lms.rubric-tier`, `lms.test-option`, private upload relations and the question/passage rich-text storage in the batch. Reconcile the source math-markdown registration requirement against the existing backend before schema boot; use the smallest storage-compatible registration needed now and leave authoring/import UI and package expansion in their assigned phases. Flag any necessary deviation before implementation. Reason: referencing an unregistered custom field would make the model unbootable.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-09

**P3-09 — Lifecycle adapters remain thin.** Inventory all source lifecycle/document middleware behavior; retain applicable validation, required/effective relations, consistency and domain transformations in tested `src/lms/` services. Drop identity synchronizers and remote side effects; defer endpoint workflows, queue dispatch, grading and video provider operations to their phases. Specify transaction/concurrency protections where uniqueness or ownership depends on them. Reason: a bulk source copy would reintroduce obsolete authentication and infrastructure.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-10

**P3-10 — Idempotent app-owned catalogue seed.** Behind exact `IDAMBOX_SEED_LMS=true`, seed/reconcile Application `lms`, Student birthright, explicit Tutor, 15 Functions and 38 FunctionAPIs from the draft catalogue. Preserve operation spelling pending Phase 4 reconciliation and do not grant Student all Tutor operations. Resolve by stable keys, preserve existing CSRM/IAM grants and avoid duplicates on repeat boot. With the flag off, the LMS seed writes nothing; an existing Application from the core seed is not deleted. Reason: core seeding already knows the application and application grants must stay independent.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-11

**P3-11 — Curated reference/KP data only.** Port reference and KP catalogue inputs with deterministic keys, explicit provenance and relation ordering; tests prove clean seed, repeat seed and seed-off behavior. Do not bring source database snapshots or migration history. Reason: D-07 starts data empty with reference data only.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-12

**P3-12 — Fixed development identities, isolated fixtures.** Specify two Students in different classes, one Tutor assigned to one class and one Tutor/Security Analyst person, with deterministic distinct subjects matching the development realm. Add no administrator role and no explicit Student grants where birthright suffices. Scope people/class fixtures to development/test in addition to LMS seeding; keep tracked remote provisioning and verification switches off, use existing identity-write invariants and never call a live realm during tests. Record any realm fixture changes in the batch. Reason: D-27 proves isolation without modifying existing CSRM test actors or leaking development people to production.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-13

**P3-13 — Grant admission and scope remain separate.** Implement `lms-record-scope` over trusted admitted LMS identity/grants, with active-user/application checks and operation-specific allowlists. Deny missing identity, malformed identifiers, unknown scope/operation and unbound records; never trust client owner/class fields. Student access derives from enrolment and ownership; Tutor access derives from explicit Tutor capability plus class assignment, not the Student birthright. Reason: roles do not convey access to every class.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-14

**P3-14 — Scope both collections and individual records.** Establish reusable server-side filters, relation traversal and response projection for class/module/content, profiles, submissions, tests/answers and practice records. Validate consistency along ownership/class/test parent chains, audience restrictions and member-only zoom links. Admin-only enrolment/event/settings records get no human content access by default. Tests cover two Students, linked/unlinked Tutors, dual-role person, no enrolment, anonymous, inactive and cross-application identities, forged owners and cross-class parent links. Reason: filtering one detail read cannot secure list, nested or mutation paths.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-15

**P3-15 — Release uses explicit safe projection.** Students never receive unpublished `ai*`, `tutor*`, `finalScore` or job internals, including nested populated data; published content exposes only reviewed release fields. Tutor visibility is still class-scoped. Treat Strapi's reserved publishedAt separately from business release state: specify a safe persisted release timestamp mapping in the batch. Keep answer keys, option correctness and attempt answers out of pre-submit Student projections. No path in this phase may publish marks or redeem an exam token. Reason: source client-side hiding is inadequate and generic privacy flags cannot implement conditional release.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-16

**P3-16 — Query-backed PostgreSQL indexes only.** Inventory source ensure-indexes entries against retained queries, name each retained index's exact table/columns/query and uniqueness reason, and drop obsolete identity/vendor/migration indexes. Use one idempotent PostgreSQL-only bootstrap, tested for first/second boot and skipped without SQL on SQLite. Read Strapi metadata for physical relation tables rather than guessing names. Do not confuse optional query indexes with cross-engine identity/required uniqueness invariants. Reason: D-24 forbids porting all 43 migrations or speculative indexes.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-17

**P3-17 — Standing gate belongs in every plan.** Explicitly include backend `pnpm --dir apps/backend test` including unchanged CSRM authorization matrix, CSRM `typecheck`, `test`, `test:e2e` and `api:check`, plus unchanged Phase 8 performance spec whenever shared backend code changes and approved gap evidence for contracts. Plan 03-01 may run existing baseline gates but marks approval-dependent implementation proofs blocked, not passed. Use existing runtime/evidence procedures and quiet-host performance measurement without weakening budgets. Reason: D-21 is per-plan, not merely a final reminder.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-18

**P3-18 — Measure actual model impact.** Final verification boots all real LMS types with flag on/off, tests seed idempotency/isolation and both database behaviors, reruns Phase 8, and remeasures the disclosed Phase 1 base my_requests latency using the frozen harness and comparable conditions. Report observations without inventing limits or waiving regression. Accept ADR 0010 only with DOM evidence and standing gates. No requirements are marked implemented by planning. Reason: ADR 0007 explicitly reserves the real-type latency remeasurement for Phase 3.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## P3-19

**P3-19 — Refresh shared baseline before implementation.** Reconcile other workstreams' current backend changes through the existing repository workflow and rerun the plan check before future execution; do not fetch or merge during this planning session. Preserve existing identity invariants, one-user-bearer strategy and platform jobs. Reason: Phase 2 precedent and shared-backend rules remain binding.

**Selection:** The stated choice is the most conservative option consistent with the cited scope and precedent. Existing fixed decisions were carried forward; no D-01..D-30 change was selected.

## Alternatives considered

| Area | Selected | Alternative rejected and reason |
| --- | --- | --- |
| Approval | One complete digest-bound batch followed by operator checkpoint | Per-family or inferred approval would permit unreviewed indirect deltas. |
| Membership | Separate students/tutors relations | Membership history collection adds unsupported scope; mixed membership cannot prove Tutor assignment. |
| Model fidelity | Attribute-by-attribute reconciliation and LMS-only JDL merge | Blind source/draft copy restores obsolete identity and job models. |
| Exposure | Registered schemas without content CRUD routes | Generated core routes would expose a model before Phase 4 grant/scope composition. |
| Seeds | Stable reference keys and development-only people | Source data import or production fixture people violates the code-only boundary. |
| Release | Safe server-side projections | Client hiding and unconditional field privacy do not express role/release-dependent access. |
| Indexes | Known-query PostgreSQL bootstrap | Copying source migrations or all indexes violates D-24. |
| Completion | Plan check then stop, no commits | Automatic execution/approval would override the explicit stop instruction. |

## Discretion and deferred work

Internal service names, test fixtures and index names are research/planning choices bounded by the batch. Endpoint/spec work, frontend, marking workflow, exam redemption, enrolment approval, authoring UI and ETL remain in their assigned phases. No pending todos matched Phase 3.
