# Phase 3 evidence matrix

Phase 3 (LMS domain model) exit evidence. Plan 03-16 Task 1 writes the rows; the orchestrator fills Revision and Result in Task 2 from real runs; the operator records the ADR 0010 decision in Task 3. A Result is `pass`, `fail` or `blocked` with its reason, never inferred.

## Requirements (DOM-01..DOM-10)

| Item | Statement | Proof (command or test) | Plan | Revision | Result |
|---|---|---|---|---|---|
| DOM-01 | LMS entities merged into the JDL under an approved record naming csrm and lms | `lms-domain-model.unit` "the JDL contains the exact approved LMS section once, including every entity, enum and relationship"; `verify-phase3-contract-batch.mjs --approved` | 03-01, 03-02 | `bc1e473c` | pass (step 3: `lms-domain-model.unit`; `--approved` exit 0 at `bc1e473c`) |
| DOM-02 | Academic structure types, class with separate students and tutors | `lms-domain-reference.integration`, `lms-domain-class.integration`, `lms-domain-boot.integration` | 03-02..03-04 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| DOM-03 | Announcement, material, class recording, homework video | `lms-domain-content.integration`, `lms-domain-content.unit` | 03-05 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| DOM-04 | Writing homework, criterion with rubric tier, submission, AI settings | `lms-domain-writing.integration`, `lms-domain-writing.unit` | 03-06 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| DOM-05 | Test, question with option component, passage, attempt, answer, assignment, exam-attempt token | `lms-domain-online-test.integration`, `lms-domain-attempt.integration` | 03-07, 03-08 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| DOM-06 | Question set, item, question attempt, event log, learner profile 1:1, enrolment | `lms-domain-practice.integration`, `lms-domain-people.integration`, `lms-domain-invariants.integration` | 03-09, 03-10 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| DOM-07 | Catalogue seed behind `IDAMBOX_SEED_LMS` (Application lms, Student, Tutor, 15/38) | `lms-domain-seeds.integration` | 03-11 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| DOM-08 | Reference and KP seed, D-27 development people with fixed subjects | `lms-domain-reference-seed.integration`, `lms-domain-development-people.integration`, `keycloak-identity.unit` | 03-12 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| DOM-09 | `lms-record-scope` limits Students and Tutors and strips unreleased marks | `lms-record-scope.integration`, `lms-record-scope.unit`, `lms-release-projection.unit` | 03-13, 03-14 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| DOM-10 | PostgreSQL-only idempotent index bootstrap; lifecycle logic in `src/lms/`; ADR 0010 Accepted | `lms-domain-indexes.integration`, `lms-domain-indexes.unit`; ADR 0010 Accepted (03-17) | 03-15, 03-17 | `550e80d6` | pass (ADR 0010 Accepted by 03-17 at `550e80d6` on the operator's ACCEPT; test proof passes in step 2 and step 3) |

## Roadmap success criteria

| Item | Statement | Proof | Plan | Revision | Result |
|---|---|---|---|---|---|
| SC1 | JDL holds the LMS entities under an approved record; Strapi boots with every `lms-*` type registered | `lms-domain-boot.integration` "every LMS content type, component and custom field is registered" (four combinations, both engines) | 03-02..03-10, 03-16 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| SC2 | Seed flag on: Application lms, Student, Tutor, 15 Functions, 38 FunctionAPIs, reference data, KPs, D-27 people; off: none of it | `lms-domain-boot.integration` "seeds exactly what the flag says"; `lms-domain-seeds.integration`; `lms-domain-development-people.integration` | 03-11, 03-12, 03-16 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| SC3 | Record-scope tests prove Student, Tutor and release limits | `lms-record-scope.integration`, `lms-record-scope.unit`, `lms-release-projection.unit` | 03-13, 03-14 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| SC4 | PostgreSQL index bootstrap idempotent, skipped on SQLite; lifecycle logic in `src/lms/`; ADR 0010 Accepted | `lms-domain-indexes.integration`; ADR 0010 (03-17) | 03-15, 03-17 | `dbade8b3` | blocked: ADR 0010 is Accepted only in 03-17, after the operator decision in 03-16 Task 3; test proof passes (step 2, step 3) |

## Phase decisions (P3-01..P3-19)

| Item | Decision | Proof | Plan | Revision | Result |
|---|---|---|---|---|---|
| P3-01 | 03-01 prepares proposals only and ends at the operator checkpoint | Manifest approval by operator vanbui; `--approved` | 03-01 | `dbade8b3` | pass (manifest approval by operator vanbui, `0a5322fa`; `--approved` exit 0) |
| P3-02 | The batch enumerates the complete surface | Manifest coverage (142 entries); `--implementation 03-NN` per task | 03-01 | `dbade8b3` | pass (`--implementation 03-16` exit 0, progress 38) |
| P3-03 | Approval is digest-bound and fail-closed | `scripts/lms/verify-phase3-contract-batch.test.mjs` | 03-01 | `dbade8b3` | pass (`verify-phase3-contract-batch.test.mjs`, 132 pass / 0 fail / 1 skipped on the Windows host, plan 03-01) |
| P3-04 | Planning stops before execution | Approval commit precedes 03-02 | 03-01 | `dbade8b3` | pass (approval `0a5322fa` precedes 03-02 `be6dd0fc`) |
| P3-05 | Fields reconciled before proposing | `03-SOURCE-DISPOSITIONS.md`; schemas byte-identical to the records | 03-01..03-10 | `dbade8b3` | pass (`--implementation 03-16` digest check exit 0) |
| P3-06 | Separate class students and tutors relations; 1:1 learner profile | `lms-domain-class.integration`; `lms-domain-people.integration` | 03-04, 03-10 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-07 | Registration unconditional; exposure closed | `lms-domain-boot.integration` (LMS on and off; no LMS route or public permission) | 03-16 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-08 | Components and custom fields explicit | `lms-domain-boot.integration` (components and `global::math-markdown*`) | 03-06, 03-07, 03-16 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-09 | Lifecycle adapters thin; logic in `src/lms/` | Rule modules under `src/lms/model`; practice mastery `lms-domain-practice.unit` | 03-02..03-10 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-10 | Idempotent app-owned catalogue seed | `lms-domain-seeds.integration` | 03-11 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-11 | Curated reference and KP data only | `lms-domain-reference-seed.integration` | 03-12 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-12 | Fixed development identities, isolated fixtures | `lms-domain-development-people.integration` | 03-12 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-13 | Grant admission and scope separate | `lms-record-scope.integration` "a call without the gate's admission is refused" | 03-13 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-14 | Collections and records both scoped | `lms-record-scope.unit`; `lms-record-scope.integration` forged-filter case | 03-13, 03-14 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-15 | Release uses explicit safe projection | `lms-release-projection.unit`; `lms-record-scope.integration` released fixture | 03-14 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-16 | Query-backed PostgreSQL indexes only | `lms-domain-indexes.unit` "LMS_QUERY_INDEXES equals the record's retained list exactly" | 03-15 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| P3-17 | Standing gate in every plan | "Standing gate" section below | 03-16 | `dbade8b3` | fail: see "Standing gate" (CSRM unit C-W3 failure; web record INCOMPLETE); both accepted as exceptions by operator vanbui on 2026-11-06, see "Operator dispositions" |
| P3-18 | Measure the actual model impact | "Real-type performance remeasure (P3-18)" below; `lms-domain-boot.integration` | 03-16 | `dbade8b3` | blocked: see "Real-type performance remeasure" (p1-before raw evidence is not on the gate host); accepted as an exception by operator vanbui on 2026-11-06, see "Operator dispositions" |
| P3-19 | Refresh the shared baseline before execution | `git log HEAD..origin/main -- apps/backend` empty before the gate | 03-16 | `bc1e473c` | pass (`git log HEAD..main -- apps/backend` empty at `bc1e473c`; no `origin` fetch, nothing leaves the machine) |

## Resolved edge items

| Item | Proof | Plan | Revision | Result |
|---|---|---|---|---|
| DOM-06 adjacency: duplicate set item collides with `LMS_DUPLICATE_KEY` | `lms-domain-invariants.integration` "concurrent attempts, answers, assignments, practice sets and set items for one pair leave one row and return LMS_DUPLICATE_KEY" | 03-09 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| DOM-06 empty: a set with zero items is valid | `lms-domain-practice.integration` "empty set is valid" | 03-09 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| DOM-06 ordering: items order then id | `lms-domain-practice.integration` "items order is stable on ties" | 03-09 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| Mastery atomic, idempotent, no lost update | `lms-domain-practice.integration` mastery cases (PostgreSQL row lock) | 03-09 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |
| One learner profile per user under a race | `lms-domain-invariants.integration` "one learner profile per IdamBox User, through the Document Service and the link-table key" | 03-10 | `dbade8b3` | pass (step 3 backend suite, 0 fail; PostgreSQL variants in step 2, 0 fail, 0 skipped) |

## Prohibitions

| Item | Proof | Revision | Result |
|---|---|---|---|
| No LMS route, controller or `specification.json` change in Phase 3 | `lms-domain-boot.integration` "no LMS route exists and no public or authenticated permission names an LMS type"; `git diff` of `docs/references/specification.json` since the baseline | `dbade8b3` | pass (`lms-domain-boot.integration`, step 3; `git diff 391d66f5..bc1e473c -- docs/references/specification.json` empty) |
| No release, token issue or enrolment approval path | `lms-domain-writing.unit` "release guard refuses every combination of release fields on create and update"; `lms-domain-attempt.integration` token write refusals; `lms-domain-invariants.integration` "enrolments cannot be approved, rejected or provisioned" | `dbade8b3` | pass (step 3, step 2) |
| CSRM policies and the grant gate unchanged | `git diff` of `csrm-record-scope.ts`, `idambox-function-api.ts`, `function-api-gate.ts`; `authorization-matrix.integration` | `bc1e473c` | pass (`git diff 391d66f5..bc1e473c` of the three files empty; authorization matrix 5/5 in step 3) |
| Keycloak flags off in tracked files | `grep` of `.env.example` files | `bc1e473c` | pass (every tracked `.env.example` sets `IDAMBOX_KEYCLOAK_PROVISIONING`, `IDAMBOX_KEYCLOAK_TOKEN_VERIFICATION` and `CSRM_AUTH_OIDC_ENABLED` false or leaves it commented) |

## Standing gate

| Command | Revision | Exit | Counts | Duration | Result |
|---|---|---|---|---|---|
| `node scripts/lms/verify-phase3-contract-batch.mjs --implementation 03-16` | `dbade8b3`; `bc1e473c` | 0; 0 | progress 38 | <1 s | pass (Windows host at `dbade8b3`; repeated on the macOS host at `bc1e473c`) |
| PostgreSQL 16 (`iam-pg-gate`, `LMS_PG_GATE_REQUIRED=true`): every `lms-domain-*.integration` and `lms-record-scope.integration` | `dbade8b3` | 0 | 15 files, 557 pass, 0 fail, 0 skipped | 3,527 s | pass (Windows host) |
| `pnpm --dir apps/backend test` (CSRM authorization matrix recorded separately) | `dbade8b3` | 0 | 3,712 tests, 3,669 pass, 0 fail, 43 skipped (PostgreSQL-gate and POSIX-only); CSRM authorization matrix 5/5 unchanged | 11,042 s | pass (Windows host; the first run at `912728ce` failed 10 tests in three fakes that predate the LMS model, fixed test-only in `83e508cb`) |
| `pnpm --dir apps/csrm typecheck` | `bc1e473c` | 0 |  | 18 s | pass (macOS host; also exit 0 on the Windows host at `dbade8b3`, 84 s) |
| `pnpm --dir apps/csrm test --maxWorkers=6` | `bc1e473c` | 1; 1 | run 1: 6,776 pass / 1 fail; run 2: 6,776 pass / 1 fail; both `notification-trigger.test.tsx` "renders at once and opens its panel while the count is still pending (C-W3)" | 264 s; 284 s | fail (macOS host, two runs; the same test failed on the Windows host at `dbade8b3`. Alone the file failed once and passed once, so the test is timing-dependent. `git diff 391d66f5..bc1e473c -- apps/csrm packages` is empty: Phase 3 did not cause it, but the gate requires CSRM unit green, so this row stays a failure for the operator) |
| `pnpm --dir apps/csrm api:check` | `bc1e473c` | 0 | no schema diff | 6 s | pass (macOS host; also exit 0 on the Windows host at `dbade8b3`) |
| `pnpm --dir apps/csrm test:e2e` | `bc1e473c` | 0 | 291 passed, 40 skipped, 0 failed | 3,715 s | pass (macOS host) |
| `pnpm --filter @csrm/web test:e2e --project=desktop e2e/performance.spec.ts` (Phase 8 budgets unchanged) | `bc1e473c` | 0; 0 | 12 passed (each run) | 168 s; 161 s | pass for every Phase 8 budget. `capture-web --run-id=p3-after`: attempt 1 INCOMPLETE (record older than the benchmark run, the spec had run first); attempt 2, after a rerun, INCOMPLETE: "Web record has 11 route/actor entries; 10 required". The CSRM spec now also measures Requestor `/app/notifications`, added by the csrm workstream after Phase 1; the frozen harness (`web-routes.json`) lists 10 routes. Not changed here |
| `node apps/backend/scripts/lms-benchmark/cli.mjs run --stage=after --catalogue=both --mode=full --run-id=p3-after ...` | `bc1e473c` | 0 | base and synthetic, 5 of 5 fresh repetitions each | 760 s | pass (macOS host, quiet host attested: nothing else ran; evidence `apps/backend/.tmp/lms-benchmark/p3-after/`) |
| `node apps/backend/scripts/lms-benchmark/cli.mjs report --before=p1-before --after=p3-after --output=docs/performance/lms-go-no-go.md` | `bc1e473c` | 1 |  | <1 s | blocked: "Run p1-before has no manifest at apps/backend/.tmp/lms-benchmark/p1-before/manifest.json". The p1-before and p1-after-3 raw evidence is git-ignored and stayed on the Windows host (i7-1265U, 31.8 GiB); the gate host is now macOS (i7-8750H, 16 GiB). `lms-go-no-go.md` is unchanged and holds no p3-after snapshot |

## Real-type performance remeasure (P3-18)

Observations copied from the benchmark reports; no figure is relaxed, rounded or called noise.

p1-before and p1-after-3 were measured on the Windows host (12th Gen i7-1265U x12, 31.8 GiB, Windows_NT 10.0.26200); p3-after on the macOS host (i7-8750H x12, 16.0 GiB, Darwin 24.6.0) at `bc1e473c`. The columns come from different machines and are not a like-for-like comparison; no delta is drawn from them. p1 figures are copied from the `lms-go-no-go.md` snapshot "Before run: p1-before; after run: p1-after-3"; p3-after figures are rendered from the digest-bound raw files under `apps/backend/.tmp/lms-benchmark/p3-after/`.

| Measure | p1-before | p1-after-3 | p3-after |
|---|---|---|---|
| Boot to health | base 13,776.36 / synthetic 31,604.00 ms p50 | base 12,958.45 / synthetic 29,551.86 ms p50 | base 8,983.48 / synthetic 13,453.66 ms p50 |
| Admin build | base 47,128.43 / synthetic 48,598.07 ms p50 | base 60,003.37 / synthetic 56,587.90 ms p50 | base 29,986.72 / synthetic 28,482.21 ms p50 (root-process peak RSS 2,019.4 / 2,075.7 MiB) |
| Memory | steady RSS base 773.6 / synthetic 671.9 MiB p50 | steady RSS base 737.7 / synthetic 596.9 MiB p50 | steady RSS base 869.9 / synthetic 950.0 MiB p50 (peak 900.8 / 981.8; boot peak 479.0 / 501.6) |
| Base `/api/v1/my_requests` p50 / p95 | 16.57 / 35.33 ms | 23.85 / 36.50 ms | 11.91 / 14.26 ms |
| Synthetic `/api/v1/my_requests` p50 / p95 | 26.04 / 38.13 ms | 18.65 / 39.81 ms | 13.19 / 15.31 ms |

## Flagged assumption closure

| Row | Assumption | Closing test file | Test name | Plan | Revision | Result |
|---|---|---|---|---|---|---|
| A1 | DOM-01: the JDL boundary between the LMS section and the platform blocks | `apps/backend/tests/lms-domain-model.unit.test.ts` | the JDL preserves platform baseline excerpts and keeps LMS declarations inside their section | 03-02 Task 2 | `dbade8b3` | CLOSED (step 3 backend suite at `dbade8b3`; PostgreSQL variant in step 2 where the file is an integration test) |
| A2 | DOM-02: the canonical key form and the JDL insertion point are the record's | `apps/backend/tests/lms-domain-reference.integration.test.ts` | derives the subject-level key on create | 03-02 Task 1 | `dbade8b3` | CLOSED (step 3 backend suite at `dbade8b3`; PostgreSQL variant in step 2 where the file is an integration test) |
| A3 | DOM-03: content field edges, required module, audience values and window order | `apps/backend/tests/lms-domain-content.unit.test.ts` | an announcement window must be ordered, and an announcement with no class is accepted | 03-05 | `dbade8b3` | CLOSED (step 3 backend suite at `dbade8b3`; PostgreSQL variant in step 2 where the file is an integration test) |
| A4 | DOM-04: writing field edges, every release-field combination, tier completeness, finalScore bounds and submittedAt | `apps/backend/tests/lms-domain-writing.unit.test.ts` | release guard refuses every combination of release fields on create and update | 03-06 Task 3 | `dbade8b3` | CLOSED (step 3 backend suite at `dbade8b3`; PostgreSQL variant in step 2 where the file is an integration test) |
| A5 | DOM-05: empty option lists invalid, stored option order, duplicate starts and answers collide | `apps/backend/tests/lms-domain-online-test.unit.test.ts` | SINGLE needs exactly one correct option and MULTIPLE at least one | 03-07, 03-08 Task 3 | `dbade8b3` | CLOSED (step 3 backend suite at `dbade8b3`; PostgreSQL variant in step 2 where the file is an integration test) |
| A6 | DOM-09: inclusive windows, no Tutor for a class without one, dual branches unioned, entrance tests denied to Tutors | `apps/backend/tests/lms-record-scope.unit.test.ts` | each branch applies only when its condition holds, and the dual person gets the union of both, never more | 03-13 Task 2, 03-14 Task 2 | `dbade8b3` | CLOSED (step 3 backend suite at `dbade8b3`; PostgreSQL variant in step 2 where the file is an integration test) |
| A7 | DOM-10: a correct index is a no-op, a wrong definition refuses, dropped indexes stay dropped | `apps/backend/tests/lms-domain-indexes.unit.test.ts` | LMS_QUERY_INDEXES equals the record's retained list exactly | 03-15 | `dbade8b3` | CLOSED (step 3 backend suite at `dbade8b3`; PostgreSQL variant in step 2 where the file is an integration test) |

## Operator dispositions (03-16 Task 2)

Recorded 2026-11-06 at `1b0b8401` from operator vanbui's decision. The failed and blocked rows above keep their results; these are the exceptions the operator accepted so that Task 2 closes.

| Item | Observed | Disposition |
|---|---|---|
| D1 | CSRM unit gate fails one test, `notification-trigger.test.tsx` C-W3. On the Windows host at `aff3fcc5`, the file alone failed 3 of 3 runs (`listNotificationsAction` is never called, line 173). `apps/csrm/src/components/shell` is identical to `main` | Accepted exception for Phase 3. The csrm workstream fixes it (operator vanbui, 2026-11-06) |
| D2 | `capture-web --run-id=p3-after` is INCOMPLETE: the CSRM performance spec now measures 11 route/actor entries (it added Requestor `/app/notifications`), and the frozen harness `web-routes.json` lists 10 | Accepted exception for Phase 3. The csrm workstream amends the harness or the spec (operator vanbui, 2026-11-06). Every Phase 8 budget passed |
| D3 | `report --before=p1-before --after=p3-after` refuses: the p1-before and p1-after-3 raw evidence is on no current host (`apps/backend/.tmp/lms-benchmark/` is empty on the Windows host) | Accepted without a p3-after snapshot in `docs/performance/lms-go-no-go.md` (operator vanbui, 2026-11-06). That file is unchanged. The p3-after figures stand as observations in "Real-type performance remeasure" |

## ADR 0010 decision

Operator: vanbui
Date: 2026-11-06
Decision: ACCEPT

Accepted on the evidence recorded above, at evidence revision `022ac913`, with the three exceptions in "Operator dispositions": D1 (CSRM unit C-W3), D2 (web capture INCOMPLETE, 11 against 10 entries) and D3 (no p3-after go/no-go snapshot). No row escalated A1..A7. The operator gave the decision in the orchestration session and the orchestrator recorded it here.

| Accepted ADR | Acceptance revision | Plan |
|---|---|---|
| `docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md` | `550e80d6` | 03-17 |
