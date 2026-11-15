---
phase: "03"
slug: lms-domain-model
status: planned
nyquist_compliant: true
wave_0_complete: false
created: "2026-11-04"
updated: "2026-11-04"
---

# Phase 3 — Validation Strategy

Planning defines these checks; none of them is execution evidence. Contract approval stays pending until the operator acts at 03-01 Task 3. Every implementation proof below is BLOCKED until `node scripts/lms/verify-phase3-contract-batch.mjs --approved` passes.

## Test Infrastructure

| Property | Value |
| --- | --- |
| Framework | Existing `node:test` with strict TypeScript compilation (no new dependency) |
| Config | `apps/backend/tests/tsconfig.json` (outDir `apps/backend/.tmp/tests-dist`) |
| Compile | `pnpm --dir apps/backend exec tsc --pretty false && pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false` |
| Focused run | `pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/<name>.js` (named below) |
| Full backend | `pnpm --dir apps/backend test` |
| Batch verifier | `node --test scripts/lms/verify-phase3-contract-batch.test.mjs`; `node scripts/lms/verify-phase3-contract-batch.mjs --pending / --approved / --implementation 03-NN` |
| LMS runtime | `apps/backend/tests/helpers/lms-domain-runtime.ts` (03-02): `bootLmsDomainRuntime`, `bothEngines`, flag save/restore, network trap, `LMS_PG_GATE_REQUIRED` |
| PostgreSQL gate | Disposable `iam-pg-gate` (127.0.0.1:15432) with `IAM_PG_GATE_USER`, `IAM_PG_GATE_PASSWORD`, `IAM_PG_GATE_DB`, `LMS_PG_GATE_DISPOSABLE_DATABASE`; orchestrator-run with `LMS_PG_GATE_REQUIRED=true` |

Shorthand below: **BT(x, y)** means the compile command followed by the focused run over `.tmp/tests-dist/tests/x.js` and `y.js`. Every focused run fails on a non-zero exit, a TypeScript error, a missing compiled file, `# fail` above 0 or `# tests 0`.

## Sampling Rate

- Before the first mutation of every implementation task: `--approved` and `--implementation 03-NN` (fail closed; return to the 03-01 checkpoint on refusal).
- After every task: fresh compile and its focused tests (no watch mode; a selector that matches nothing is a failure).
- After every implementation plan: the standing gate (orchestrator). Consecutive plans may share one batch gate at the last plan's revision (01-09-GATE precedent), recorded in each summary.
- PostgreSQL variants of every `*.integration` LMS test: orchestrator-run with `LMS_PG_GATE_REQUIRED=true`; a skip or SQLite fallback is blocked evidence.
- Phase exit (03-16): whole-model boot, all PostgreSQL proofs, standing gate, Phase 8 performance, benchmark `p3-after`.

## Per-Task Verification Map

| Plan | Wave | Task | Requirement | Type | Automated verification | Secure behaviour proved | Status |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 03-01 | 1 | 1 | DOM-01..10 | auto, tdd | `node --test scripts/lms/verify-phase3-contract-batch.test.mjs` | Missing/changed/partial/synthetic/escaping/NO_CHANGE inputs refused | pending |
| 03-01 | 1 | 2 | DOM-01..10 | auto | `node scripts/lms/verify-phase3-contract-batch.mjs --pending` | Pending batch authorizes nothing; `--approved` refuses | pending |
| 03-01 | 1 | 3 | DOM-01..10 | checkpoint:decision | `--pending` before; `--approved` after the operator acts | Only an attributed whole-batch approval unlocks 03-02 | manual |
| 03-02 | 2 | 1 | DOM-02 | tracer | BT(lms-domain-reference.integration) | Unconditional registration; derived key; forged key refused; non-LMS writes untouched; no route | blocked on approval |
| 03-02 | 2 | 2 | DOM-01 | auto, tdd | BT(lms-domain-model.unit) | JDL LMS-only merge; platform blocks unchanged; one-way person relations; no identity fields | blocked on approval |
| 03-02 | 2 | 3 | DOM-10 | auto, tdd | BT(lms-domain-invariants.integration, lms-domain-reference.integration) | Cross-engine unique keys; duplicate boot refused; race-safe; env isolation | blocked on approval |
| 03-03 | 3 | 1 | DOM-02 | auto | BT(lms-domain-reference.integration, lms-domain-model.unit) | Four reference types registered on/off; datetime retained | blocked on approval |
| 03-03 | 3 | 2 | DOM-02, DOM-10 | auto, tdd | BT(lms-domain-reference.unit, lms-domain-reference.integration, lms-domain-invariants.integration) | Immutable identities; same-subject KP; delete guards; keys on both engines | blocked on approval |
| 03-04 | 4 | 1 | DOM-02 | tracer | BT(lms-domain-class.integration, lms-domain-model.unit) | Separate students/tutors; required parents; IdamBox User unchanged | blocked on approval |
| 03-04 | 4 | 2 | DOM-02 | auto, tdd | BT(lms-domain-relations.unit, lms-domain-class.integration) | Effective relations; parent-side unlink refused; membership conflict refused | blocked on approval |
| 03-05 | 5 | 1 | DOM-03 | auto | BT(lms-domain-content.integration, lms-domain-model.unit) | Private media; announcement classes | blocked on approval |
| 03-05 | 5 | 2 | DOM-03 | auto | BT(lms-domain-content.integration) | Provider-neutral video fields; no provider behaviour | blocked on approval |
| 03-05 | 5 | 3 | DOM-03 | auto, tdd | BT(lms-domain-content.unit, lms-domain-content.integration) | Required module; audience values; windows | blocked on approval |
| 03-06 | 6 | 1 | DOM-04 | tracer | BT(lms-domain-writing.integration, lms-domain-model.unit) | Unreleased by default; every release write refused; job schema unchanged | blocked on approval |
| 03-06 | 6 | 2 | DOM-04 | auto | BT(lms-domain-writing.integration, lms-domain-model.unit) | Rubric-tier component; settings single type | blocked on approval |
| 03-06 | 6 | 3 | DOM-04 | auto, tdd | BT(lms-domain-writing.unit, lms-domain-writing.integration) | Ownership immutable; criterion tiers; release guard exhaustive | blocked on approval |
| 03-07 | 7 | 1 | DOM-05 | tracer | BT(lms-domain-online-test.integration, lms-domain-model.unit) | Custom fields registered with LMS off; lossless math-markdown; test target rule | blocked on approval |
| 03-07 | 7 | 2 | DOM-05 | auto | BT(lms-domain-online-test.integration, lms-domain-model.unit) | Questions and options round-trip | blocked on approval |
| 03-07 | 7 | 3 | DOM-05 | auto, tdd | BT(lms-domain-online-test.unit, lms-domain-online-test.integration) | Option rules on effective data; passage/KP consistency; immutability | blocked on approval |
| 03-08 | 8 | 1 | DOM-05 | tracer | BT(lms-domain-attempt.integration, lms-domain-model.unit) | Derived attempt/answer keys; cross-test answer refused | blocked on approval |
| 03-08 | 8 | 2 | DOM-05 | auto | BT(lms-domain-attempt.integration) | Assignment key; token table closed to every write | blocked on approval |
| 03-08 | 8 | 3 | DOM-05 | auto, tdd | BT(lms-domain-attempt.unit, lms-domain-invariants.integration, lms-domain-attempt.integration) | Physical keys; duplicate start/answer races | blocked on approval |
| 03-09 | 9 | 1 | DOM-06 | tracer | BT(lms-domain-practice.integration, lms-domain-model.unit) | Owner chain; empty set valid; stable item order | blocked on approval |
| 03-09 | 9 | 2 | DOM-06 | auto, tdd | BT(lms-domain-practice.unit) | Ported mastery function; no Strapi import | blocked on approval |
| 03-09 | 9 | 3 | DOM-06 | auto, tdd | BT(lms-domain-invariants.integration, lms-domain-practice.integration) | Item key collision; atomic idempotent mastery; no lost update | blocked on approval |
| 03-10 | 10 | 1 | DOM-06 | tracer | BT(lms-domain-people.integration, lms-domain-model.unit) | Profile one-to-one, immutable user; no identity fields | blocked on approval |
| 03-10 | 10 | 2 | DOM-06 | auto | BT(lms-domain-people.integration, lms-domain-model.unit) | All 30 types present; enrolment PENDING; idempotent append | blocked on approval |
| 03-10 | 10 | 3 | DOM-06 | auto, tdd | BT(lms-domain-people.unit, lms-domain-invariants.integration, lms-domain-people.integration) | One profile per user; enrolment transitions refused; append-only log | blocked on approval |
| 03-11 | 11 | 1 | DOM-07 | tracer | BT(lms-domain-seeds.integration) | 2/15/38 seeded; birthright admits Student op; Tutor-only op refused | blocked on approval |
| 03-11 | 11 | 2 | DOM-07 | auto, tdd | BT(lms-domain-seeds.integration) | Repeat/off/exact flag; CSRM/IAM snapshot equality; conflict refusal | blocked on approval |
| 03-12 | 12 | 1 | DOM-08 | tracer | BT(lms-domain-reference-seed.integration) | 266 KPs; ordered; collision and empty refusal; flag off | blocked on approval |
| 03-12 | 12 | 2 | DOM-08 | auto, tdd | BT(lms-domain-development-people.integration, keycloak-identity.unit) | D-27 people dev/test only; users, subjects and realm entries exactly as the approved lms-domain-seeds-people record ("Development people and realm fixture", names iam); Jane/Bob unchanged | blocked on approval |
| 03-13 | 13 | 1 | DOM-09 | tracer | BT(lms-record-scope.integration) | Gate admission reused; enrolled Student and linked Tutor only; CSRM-bound refused | blocked on approval |
| 03-13 | 13 | 2 | DOM-09 | auto, tdd | BT(lms-record-scope.unit) | 38-operation registry; $and filters; parent chains; admin-only denial | blocked on approval |
| 03-14 | 14 | 1 | DOM-09 | auto, tdd | BT(lms-release-projection.unit) | No ai*/tutor*/finalScore unreleased; no keys pre-submit; recursive allowlists | blocked on approval |
| 03-14 | 14 | 2 | DOM-09 | auto, tdd | BT(lms-record-scope.integration, lms-record-scope.unit, lms-release-projection.unit) | Adversarial real-document suite; CSRM matrix unchanged | blocked on approval |
| 03-15 | 15 | 1 | DOM-10 | tracer | BT(lms-domain-indexes.integration) | Zero SQL on SQLite; PostgreSQL first/second boot | blocked on approval |
| 03-15 | 15 | 2 | DOM-10 | auto, tdd | BT(lms-domain-indexes.unit, lms-domain-indexes.integration) | Exact approved set; definition mismatch refused; concurrent boots | blocked on approval |
| 03-16 | 16 | 1 | DOM-01..10 | auto, tdd | BT(lms-domain-boot.integration) | Whole model on/off and seed on/off; no LMS route or permission; evidence matrix with the A1..A7 closure table | blocked on approval |
| 03-16 | 16 | 2 | DOM-01..10 | checkpoint:human-verify | Orchestrator gate list in the plan; `p3-after` present in `docs/performance/lms-go-no-go.md` | PostgreSQL proofs zero skips; standing gate; P3-18 remeasure; every A1..A7 row CLOSED or ESCALATED | manual |
| 03-16 | 16 | 3 | DOM-10 | checkpoint:decision | `Decision: ACCEPT` or `HOLD` recorded in 03-EVIDENCE.md | Operator decides ADR 0010 on evidence | manual |
| 03-17 | 17 | 1 | DOM-10 | auto | ADR status line reads Accepted and cites 03-EVIDENCE | Acceptance only on an attributed ACCEPT | blocked on decision |
| 03-17 | 17 | 2 | DOM-10 | auto | 03-EVIDENCE.md references the ADR file | Evidence and ADR cross-referenced | blocked on decision |

## Wave 0 Requirements

No framework install. Test-first artifacts are created inside the plans that use them, before their first use: the verifier tests (03-01 Task 1), `lms-domain-runtime.ts` with environment save/restore, the network trap and the required-PostgreSQL switch (03-02 Task 3), the data-driven static model test (03-02 Task 2), concurrent-connection race fixtures (03-02, 03-08, 03-09, 03-10), raw-insert fixtures for released and submitted rows (03-08, 03-14), and the whole-model boot test (03-16). `apps/backend/tests/helpers/lms-disposable-database.ts` stays unchanged.

## Standing Gate in Every Plan (D-21, P3-17)

- `pnpm --dir apps/backend test`, including the unchanged CSRM authorization matrix.
- `pnpm --dir apps/csrm typecheck`, `pnpm --dir apps/csrm test --maxWorkers=6`, `pnpm --dir apps/csrm api:check` (clean: `docs/references/specification.json` is NO_CHANGE in Phase 3).
- `pnpm --dir apps/csrm test:e2e` for every shared-backend plan (03-02..03-16); 03-01 and 03-17 reuse recorded runs.
- `pnpm --filter @csrm/web test:e2e --project=desktop e2e/performance.spec.ts` on a quiet host for every shared-backend plan, budgets unchanged.
- Approved contract-gap evidence: `--approved` and `--implementation 03-NN` before each task.
- Phase exit: benchmark `p3-after` against `p1-before` and `p1-after-3` (boot growth and base `/api/v1/my_requests`, P3-18), whole-model boot, PostgreSQL proofs with zero skips.

## Edge Coverage (spec-less probe lift, 03-EDGE-COVERAGE.json)

16 probe items: 9 resolved at planning as explicit truths, 7 unclassified and carried as flagged assumptions. 9 + 7 = 16; none dropped.

| Probe item | Disposition | Where |
| --- | --- | --- |
| DOM-06 adjacency | Resolved, explicit: item key collision leaves one row, second write refused on both engines | 03-09 must_haves.truths |
| DOM-06 empty | Resolved, explicit: empty set valid; attempt without set only when consistent; masteryStreak defaults 0 | 03-09 must_haves.truths |
| DOM-06 ordering | Resolved, explicit: items by order then id, stable on ties | 03-09 must_haves.truths |
| DOM-07 adjacency | Resolved, explicit: URL per owning Function; repeat seed reconciles to 2/15/38 with same documentIds | 03-11 must_haves.truths |
| DOM-07 empty | Resolved, explicit: any flag value but exactly "true" writes nothing; malformed catalogue refuses before writes | 03-11 must_haves.truths |
| DOM-07 ordering | Resolved, explicit: catalogue order; Function sets compared as sets | 03-11 must_haves.truths |
| DOM-08 adjacency | Resolved, explicit: same KP code, different title/strand/subject-level aborts before writes | 03-12 must_haves.truths |
| DOM-08 empty | Resolved, explicit: empty or missing KP file refuses before writes; seed-off writes nothing | 03-12 must_haves.truths |
| DOM-08 ordering | Resolved, explicit: dependency order and manifest order; repeat seed identical | 03-12 must_haves.truths |
| DOM-01 unclassified | Flagged assumption: JDL boundary between LMS section and platform blocks | 03-01, 03-02 flagged_assumptions |
| DOM-02 unclassified | Flagged assumption: key form and insertion point are the record's | 03-01, 03-02 flagged_assumptions |
| DOM-03 unclassified | Flagged assumption: field-level edges fixed per attribute in the record | 03-01 flagged_assumptions |
| DOM-04 unclassified | Flagged assumption: field-level edges fixed per attribute in the record | 03-01 flagged_assumptions |
| DOM-05 unclassified | Flagged assumption: empty options invalid; duplicate starts collide | 03-07, 03-08 flagged_assumptions |
| DOM-09 unclassified | Flagged assumption: inclusive windows; union of the dual person's branches; entrance-test Tutor deny | 03-13 flagged_assumptions |
| DOM-10 unclassified | Flagged assumption: correct existing index is a no-op; wrong definition refuses; dropped indexes stay dropped | 03-15 flagged_assumptions |

## Flagged Assumption Closure (03-16)

Every flagged assumption is closed by a named test at the phase-exit revision or escalated to the operator; 03-16 Task 1 writes this table into 03-EVIDENCE.md and Task 2 records the result.

| ID | Edge item | Assumption | Closing test | Plan |
| --- | --- | --- | --- | --- |
| A1 | DOM-01 | JDL boundary between the LMS section and the platform blocks | `lms-domain-model.unit.test.ts` (LMS section once; platform blocks unchanged) | 03-02 T2 |
| A2 | DOM-02 | Canonical key form and JDL insertion point are the record's | `lms-domain-reference.integration.test.ts` "derives the subject-level key on create"; `lms-domain-model.unit.test.ts` | 03-02 T1, T2 |
| A3 | DOM-03 | Content field edges: required module, audience values, window order | `lms-domain-content.unit.test.ts`, `lms-domain-content.integration.test.ts` | 03-05 |
| A4 | DOM-04 | Writing field edges: every release-field combination, tier completeness, finalScore bounds, submittedAt | `lms-domain-writing.unit.test.ts` | 03-06 T3 |
| A5 | DOM-05 | Empty option lists invalid; option order is stored order; duplicate starts and answers collide | `lms-domain-online-test.unit.test.ts`, `lms-domain-online-test.integration.test.ts`, race tests in `lms-domain-invariants.integration.test.ts` | 03-07, 03-08 T3 |
| A6 | DOM-09 | Inclusive announcement windows; no-Tutor class reachable by no Tutor; dual person's branches unioned, never widened; entrance tests denied to Tutors | `lms-record-scope.unit.test.ts`, `lms-record-scope.integration.test.ts` | 03-13 T2, 03-14 T2 |
| A7 | DOM-10 | Correct existing index is a no-op; wrong definition refuses; dropped indexes stay dropped | `lms-domain-indexes.unit.test.ts`, `lms-domain-indexes.integration.test.ts` | 03-15 |

Result per row at 03-16: CLOSED (named test passed in the recorded run) or ESCALATED (failed, skipped or absent; put to the operator with the ADR 0010 decision). An empty row blocks phase exit.

## Dependency Rationale

The 17 plans form one serial chain on purpose. The 03-01 verifier records implementation progress strictly in plan order (a task in plan N is refused once progress of a later plan exists), and each plan states its concrete "Serial edge:" in its objective: shared files (`apps/backend/types/generated/contentTypes.d.ts`, `components.d.ts`, `src/lms/register.ts`, `src/lms/model/database-invariants.ts`, `src/index.ts`, `tests/lms-domain-invariants.integration.test.ts`), relation targets registered by the previous family, or seeded prerequisites (Tutor Role, D-27 people). Two plans have no prerequisite on their direct predecessor and say so: 03-11 (catalogue seed) and 03-15 (indexes); they stay in sequence because of the ledger and their shared `src/index.ts` edits.

## Prohibitions (descriptor-less, flagged unverified)

Authored into `must_haves.prohibitions` with `status: unresolved` and no check descriptor, so each disposes as flagged-unverified at verification: LMS types never conditionally registered (03-01, 03-02); no release, token issue or enrolment approval path proposed (03-01); class membership confers no operation (03-04); no release write by code, admin or AI and AI drafts stay advisory (03-06); answer keys never exposed pre-submit (03-07, 03-14); exam token never a session, plaintext never stored (03-08); learner profile never an identity store (03-10); Tutor authority never from birthright or CSRM grants (03-11, 03-13); development people never in production and existing fixtures never altered (03-12); unreleased marks never reach Students, nested included (03-14); no measured regression waived (03-16). Canon referrals (not minted): broken access control and minors' personal-data handling go to `/gsd-secure-phase` in Phase 9.

## Multi-Source Coverage Audit

| Source | Item | Plans | Status |
| --- | --- | --- | --- |
| GOAL | lms-* types on JDL terminology in the shared Strapi | 03-01, 03-02..03-10 | COVERED |
| GOAL | Student and Tutor seeded | 03-11, 03-12 | COVERED |
| GOAL | Students' and Tutors' records scoped | 03-13, 03-14 | COVERED |
| GOAL | CSRM unaffected | standing gate in every plan; 03-16 | COVERED |
| ROADMAP SC1 | JDL merged under approved record; all types registered | 03-01, 03-02, 03-10, 03-16 | COVERED |
| ROADMAP SC2 | Seed on: app, roles, 15/38, reference, KP, D-27 people; seed off: none | 03-11, 03-12, 03-16 | COVERED |
| ROADMAP SC3 | lms-record-scope unit tests (own records, linked classes, no ai*/tutor*/finalScore unpublished) | 03-13, 03-14 | COVERED |
| ROADMAP SC4 | PostgreSQL index bootstrap idempotent, SQLite skipped; src/lms services; ADR 0010 Accepted | 03-02..03-10, 03-15, 03-16, 03-17 | COVERED |
| REQ | DOM-01 | 03-01, 03-02, 03-16 | COVERED |
| REQ | DOM-02 | 03-02, 03-03, 03-04 | COVERED |
| REQ | DOM-03 | 03-05 | COVERED |
| REQ | DOM-04 | 03-06 | COVERED |
| REQ | DOM-05 | 03-07, 03-08 | COVERED |
| REQ | DOM-06 | 03-09, 03-10 | COVERED |
| REQ | DOM-07 | 03-11 | COVERED |
| REQ | DOM-08 | 03-12 | COVERED |
| REQ | DOM-09 | 03-13, 03-14 | COVERED |
| REQ | DOM-10 | 03-02, 03-03, 03-15, 03-17 | COVERED |
| RESEARCH | 30 types, 2 components, lms_ tables, draft/publish off, no routes | 03-01..03-10, 03-16 | COVERED |
| RESEARCH | Both text custom fields registered unconditionally (D-18 reconciliation flagged) | 03-01, 03-07 | COVERED |
| RESEARCH | releasedAt distinct from Strapi publishedAt | 03-01, 03-06, 03-14 | COVERED |
| RESEARCH | Enum translation, lossless decimal/datetime/multiple images | 03-01, 03-03, 03-07, 03-08 | COVERED |
| RESEARCH | Platform JDL block stale; merge LMS only; retarget IdamboxJob | 03-01, 03-02 | COVERED |
| RESEARCH | 16 source lifecycles partitioned; effective relations; required-relation hole | 03-01, 03-03..03-10 | COVERED |
| RESEARCH | Cross-engine keys with race tests | 03-02, 03-03, 03-08, 03-09, 03-10 | COVERED |
| RESEARCH | Catalogue 2/15/38; spelling preserved | 03-11 | COVERED |
| RESEARCH | Reference data and 266 KPs with provenance; no advisory-lock dependence | 03-12 | COVERED |
| RESEARCH | Four new people, realm and helper changes; Jane/Bob unchanged | 03-01 (record "Development people and realm fixture", names iam), 03-12 | COVERED |
| RESEARCH | Admission reuse; explicitRoles for Tutor; registry, filters, predicates, projections | 03-13, 03-14 | COVERED |
| RESEARCH | Entrance-test Tutor scope default deny | 03-01 (flagged), 03-13 | COVERED |
| RESEARCH | Index dispositions; PostgreSQL only; zero SQL on SQLite | 03-01, 03-15 | COVERED |
| RESEARCH | Environment isolation; required PostgreSQL gate | 03-02, 03-16 | COVERED |
| RESEARCH | Digest-bound approval batch reusing Phase 2 semantics | 03-01 | COVERED |
| RESEARCH | Real-type remeasure with frozen harness | 03-16 | COVERED |
| CONTEXT | P3-01..P3-04 | 03-01 | COVERED |
| CONTEXT | P3-05 | 03-01, 03-02 | COVERED |
| CONTEXT | P3-06 | 03-02, 03-04, 03-10 | COVERED |
| CONTEXT | P3-07 | 03-02, 03-16 | COVERED |
| CONTEXT | P3-08 | 03-06, 03-07 | COVERED |
| CONTEXT | P3-09 | 03-02..03-10 | COVERED |
| CONTEXT | P3-10 | 03-11 | COVERED |
| CONTEXT | P3-11, P3-12 | 03-12 | COVERED |
| CONTEXT | P3-13 | 03-13 | COVERED |
| CONTEXT | P3-14, P3-15 | 03-13, 03-14 (P3-15 also 03-06, 03-08) | COVERED |
| CONTEXT | P3-16 | 03-02, 03-15 | COVERED |
| CONTEXT | P3-17 | every plan's verification | COVERED |
| CONTEXT | P3-18 | 03-16, 03-17 | COVERED |
| CONTEXT | P3-19 | 03-02, 03-16 | COVERED |

Exclusions (deferred, not gaps): Phase 4 HTTP operations, specification and authorization-matrix rows; Phase 5 shell and development identity adapter; Phase 7 marking worker and publish; Phase 8 enrolment approval, exam-token issue and redemption, authoring UI, DOCX/OMR import and the math-markdown admin input; source-data ETL; additional roles.

## Manual-Only Verifications

| Behaviour | Requirement | Why manual | Instructions |
| --- | --- | --- | --- |
| Whole-batch approval | DOM-01..10 | Reserved operator decision | 03-01 Task 3: review records, flagged decisions, revision and digests; record an attributed whole-batch decision; `--approved` must pass |
| PostgreSQL proofs, standing gate, Phase 8, benchmark | DOM-01..10 | Docker, browsers and quiet-host measurement are orchestrator-run | 03-16 Task 2 steps; record results in 03-EVIDENCE.md |
| ADR 0010 acceptance | DOM-10 | Evidence-based status decision | 03-16 Task 3, then 03-17 |

## Validation Sign-Off

- [x] Exact task map matches the 17 plans.
- [x] Every task has an automated command with a failing signal, or is an explicit checkpoint.
- [x] Test files are created before their use; no watch mode; empty selections fail.
- [x] Required PostgreSQL tests never skip or fall back to SQLite (`LMS_PG_GATE_REQUIRED`).
- [ ] Execution evidence: pending until performed.

**Approval:** pending; this document grants no contract approval.
