---
phase: "07"
slug: tutor-journeys-and-ai-marking
workstream: lms
status: executed
nyquist_compliant: false
wave_0_complete: false
created: "2026-11-13"
---

# Phase 7 — Validation Strategy

**Executed 2026-11-14:** all 17 plans ran; actual results, substitutions and open items are in [`07-EVIDENCE.md`](07-EVIDENCE.md) and each plan's summary. `nyquist_compliant` and `wave_0_complete` stay false: no Nyquist audit has been run. The text below is the original planned selection, kept for reference.

This was the final planned task selection and handoff, not executed evidence. No product tests ran during planning. All 17 plans are planned/pending; their files_modified and task files are the exact changed path ownership, and each plan's verification names reached files, commands and reasons. Host evidence remains pending.

## Test Infrastructure

Use existing LMS Vitest 4.1.11 and Playwright 1.58.2, backend node:test, the isolated signed-OIDC real-Strapi runtime and disposable SQLite/PostgreSQL helpers. No new framework or evaluation service.

## Sampling and Evidence Rules

- Per edit: the exact pure schema/state/service tests reached, targeting under 30 seconds. Record actual duration rather than inventing an estimate.
- Per plan: its named tests plus its P7-22 standing selection, selected from changed/reached paths.
- Per wave/phase: union of reached checks against final integrated code; repeat only evidence invalidated by later changes.
- A skipped or uncollected test is missing evidence. Distinguish pass, failure, skip, host-pending and not-run-in-full.
- Documentation-only plans run documentation checks only.
- Preserve the amended targeted standing gate. Full suites run at milestone close/operator request, or the documented shared-bootstrap/global-harness exception where no smaller selection can be justified.
- Do not modify CSRM AI tests or performance budgets to accommodate LMS changes.

## Offline / Host Ownership

The offline executor cannot bind sockets/network. It may implement and run pure tests using existing installed dependencies. It must not repeatedly retry a known socket restriction or present mocked HTTP admission as real-Strapi evidence.

| Check | Owner | Prerequisite / status |
|---|---|---|
| Pure zod context/output/state tests | Offline executor | Backend direct dependency present before imports; planned |
| TypeScript, semantic lint, pure Vitest, build-only checks | Offline executor | Installed dependencies; planned |
| Registry/docs/legitimacy/postinstall preflight | Host | No network in executor; pending |
| Backend direct zod dependency lock/install | Host | Exact provenance preflight passes; pending |
| node:test integration or fake-provider tests opening sockets | Host | Disposable runtime; planned |
| Real-Strapi HTTP / Playwright OIDC | Host | Compiled helpers, no competing dev servers, local keys; planned |
| SQLite and PostgreSQL race tests | Host | Both engines deliberately exercised; planned |
| CSRM measured Phase 8 performance | Host | Quiet machine, production harness, unchanged budgets; planned |
| Real provider/media/mail/storage | Nobody in this phase's automated run | Not authorised; no live-quality/playback claim |

Host must record dependency provenance before installing pinned zod 4.4.3 directly into apps/backend. Registry existence alone is insufficient. See 07-RESEARCH.md, Package Legitimacy Audit. Unknown/failed provenance leaves the dependent task pending; it does not block unrelated Tutor manual workflows.

## Approval Ordering

All approval-free work must remain independent of the operator stop (07-07 moved to wave 1 on 2026-11-13, so these plans may run while approval is pending): Tutor shell/counts, existing detail/save, publish/reset/conflicts, preview/insights and local corpus/schema preparation.

The later authorised planning work prepares exactly these five simple records:

- docs/contract-gaps/lms-tutor-marking-queue.md — G7-01.
- docs/contract-gaps/lms-writing-feedback-request.md — G7-03.
- docs/contract-gaps/lms-writing-feedback-runner.md — G7-04; includes csrm/lms/iam.
- docs/contract-gaps/lms-writing-feedback-provider.md — G7-05.
- docs/contract-gaps/lms-writing-feedback-completion.md — G7-07.

Each names affected workstreams and has one Operator approval: pending line. Only an attributable operator/date change to approved unlocks dependent execution. No manifest/digest-verifier machinery. G7-10 is unnecessary for the selected honest unavailable-name/table view; no sixth cohort-label record. The existing media-alternatives UAT issue stays separate.

## Final Plan/Task → Validation Map

Every row is planned/pending. Task numbers are canonical within the named PLAN file. Exact full commands and concrete fails_when conditions live in each task and its per-plan standing verification; tests below are named relative to their owning application's feature/test directory.

| Plan / wave | Tasks and exact changed responsibility | Selected proof / reason | Host ownership |
| --- | --- | --- | --- |
| 07-01 / 1 | T1 marking schema/service/RSC/counts tracer; T2 route registry/navigation; T3 return-to/proxy-refresh | marking-service.test.ts; navigation.test.ts; auth.test.ts; proxy-refresh.test.ts; tutor-marking.spec.ts counts | OIDC fixture RSC path; no backend/performance edit |
| 07-02 / 2 | T1 typed detail/save actions; T2 state/workspace; T3 manual route coverage | marking-actions/state/workspace tests; unchanged released-feedback tests; tutor-marking manual | Page/action workflow, dirty save and owner-first denial |
| 07-03 / 3 | T1 persisted publish; T2 reset/conflict comparison; T3 departure/expiry recovery | marking-state/workspace/actions and unchanged released-feedback; tutor-marking publish/reset/conflict/expiry/departure | Manual workflow complete independently of approval |
| 07-04 / 2 | T1 typed preview RSC/view; T2 class resources/returns; T3 private-file Tutor admission | tutor-test-service, classes-service, auth, private-file-service, preview-view; tutor-tests preview | No Student mutation; no-enrolment Tutor media/preview |
| 07-05 / 3 | T1 typed score/KP insights; T2 contextual links/view states | tutor-test-service, classes-service, insights-view, auth; tutor-tests insights | Exact units/null/zero/denominator and unavailable names |
| 07-06 / 1 | T1 LMS-local output schemas and backend synthetic fixture data; T2 pure prompt contract/variants | feedback-output-schema/evaluation/prompt-contract tests | Existing LMS zod only; no backend import/install/approval dependency |
| 07-07 / 1 | T1 exact five records; T2 compatibility/lock/provider/rollback detail; T3 blocking operator approval with explicit human review/resume fields | T1/T2 document sections and single-pending-line assertion; T3 resume asserts all five approved/operator/date lines after personal operator confirmation | No product test; attributable operator stop cannot autoapprove |
| 07-08 / 5 | T1 queue spec/backend snapshot/both generated clients; T2 Tutor-only backend queue | lms-writing-queue.integration; Tutor/Student/release; matrices/served/contract and both API checks | Real count/page/scope/default compatibility |
| 07-09 / 6 | T1 real queue service/RSC/view; T2 class/page/latest intent/returns | marking-service/queue/auth/navigation; tutor-marking queue | No backend/performance edit; approved record asserted |
| 07-10 / 5 | T1 host zod manifest/lock/provenance; T2 backend output schemas/eval; T3 context/prompts | lms-writing-feedback-schema/eval/context/prompts.unit and lms-domain-writing.unit | Official legitimacy/provenance/install before direct backend import |
| 07-11 / 6 | T1 isolated config/deterministic; T2 shared transport/writing adapter; T3 provider failure corpus | writing config/provider/transport/eval and unchanged reached CSRM providers | Mandatory CSRM AI unit/E2E plus measured Phase8 performance |
| 07-12 / 7 | T1 grant/domain mutation coordination; T2 narrow advisory authority/atomic completion; T3 barriers/races | writing coordination/completion unit/integration/races, concurrency/domain/release and matrices | SQLite and PostgreSQL actual runs; after-read revocation and all input changes |
| 07-13 / 8 | T1 payload/generation/complete handler; T2 parallel/all-or-nothing/lifecycle variants | writing handler/generation/eval plus reached platform runner/transitions/replacement/lifecycle | Mandatory unchanged CSRM AI and measured performance |
| 07-14 / 9 | T1 additive IAM factory/actual composed index startup; T2 boot matrix/compatibility | writing boot unit/integration, IAM/platform selections | One full backend suite under documented shared-bootstrap exception; CSRM AI/performance unchanged |
| 07-15 / 10 | T1 approved request spec/validators/both clients; T2 atomic enqueue/link/retry; T3 real first-use pipeline | writing intent/request/races, Tutor/Student/release, store/invariants plus matrices/served/contract/API | First acknowledgement only after completable eligible registration |
| 07-16 / 11 | T1 typed request/lifecycle; T2 visible single-flight polling; T3 confirmed local adoption/undo | feedback-state/polling/controls; marking-state/actions; unchanged release; tutor-marking suggestion/adopt/poll | Dirty form protection, five-second pause/terminal/reset fences |
| 07-17 / 12 | T1 actual OIDC Tutor collection/runtime/real journeys; T2 both-theme accessibility + unchanged Student/CSRM shell; T3 exact evidence/review handoff | Tutor real/fixture/accessibility specs; backend journey/eval/race/queue/progress/media/release selection | Owns phase-once unchanged CSRM app-shell E2E; both engines/themes/projects and pending ledger |

Each command targets existing tests or files promised by its owning/prior task; no proposed test can pass before creation/collection. The offline executor cannot bind sockets/network. Host-dependent verification stays pending; pure checks can proceed with installed dependencies. Backend source tasks run grading:build, maintenance refusal, source tsc and tests tsc before exact compiled selections.

## Multi-Source Coverage Audit

All rows are COVERED by planned tasks, not implemented or verified. Deferred ideas and other-phase features remain excluded.

| Source | ID / requirement | Plans | Status |
| --- | --- | --- | --- |
| GOAL | Tutor marks own classes, advisory assistance, explicit publish only | 07-01..17 | COVERED |
| GOAL | SC1 correct queue/counts | 07-01/08/09/17 | COVERED |
| GOAL | SC2 reviewed workspace/exact tier-derived final score | 07-02/03/16/17 | COVERED |
| GOAL | SC3 real parallel validated advisory job/deterministic corpus | 07-06/10..17 | COVERED |
| GOAL | SC4 publish-only release and reset | 07-03/12/15..17 | COVERED |
| GOAL | SC5 read-only preview/score/KP | 07-04/05/17 | COVERED |
| REQ | TUT-01 | 07-01/08/09/17 | COVERED |
| REQ | TUT-02 | 07-02/03/16/17 | COVERED |
| REQ | TUT-03 | 07-06/07/10..17 | COVERED |
| REQ | TUT-04 | 07-03/07/12/16/17 | COVERED |
| REQ | TUT-05 | 07-04/05/17 | COVERED |
| RESEARCH | Approval-free first, five plain records, nonautomatic approval | 07-01..07 | COVERED |
| RESEARCH | Opt-in Tutor branch before count/page; unchanged defaults | 07-08/09/17 | COVERED |
| RESEARCH | Actual IAM-only startup, no registry enumeration; additive factory | 07-13/14 | COVERED |
| RESEARCH | Strict old empty body, approved exact success/retry/errors | 07-07/15/16 | COVERED |
| RESEARCH | Canonical exact context/level/input identity and prompt adaptation | 07-06/10/12/13 | COVERED |
| RESEARCH | Domain/grant mutation coordination, single-use guards, complete(authority,trx) | 07-07/12/13/15 | COVERED |
| RESEARCH | Backend direct zod ownership and host provenance/install | 07-10 | COVERED |
| RESEARCH | Isolated config/cancellation/bytes/refusal/transcript behavior | 07-11/13 | COVERED |
| RESEARCH | Three parallel starts/all-or-nothing and deterministic quality limits | 07-06/10/13/17 | COVERED |
| RESEARCH | Both-engine races and true OIDC Tutor collection | 07-12/15/17 | COVERED |
| RESEARCH | Targeted standing gates, runner/provider performance, bootstrap exception | Every plan; 07-11/13/14/17 | COVERED |
| RESEARCH | G7-10 unnecessary; existing accessible-media UAT limitation | 07-04/05/17 | COVERED |
| CONTEXT | P7-01 | 07-01/04 | COVERED |
| CONTEXT | P7-02 | 07-07 and every dependent first task | COVERED |
| CONTEXT | P7-03 | 07-01/04/05/09 | COVERED |
| CONTEXT | P7-04 | 07-01/02/04 | COVERED |
| CONTEXT | P7-05 | 07-01/08/09 | COVERED |
| CONTEXT | P7-06 | 07-02 | COVERED |
| CONTEXT | P7-07 | 07-02/03/16 | COVERED |
| CONTEXT | P7-08 | 07-02 | COVERED |
| CONTEXT | P7-09 | 07-03/16 | COVERED |
| CONTEXT | P7-10 | 07-03/12/16 | COVERED |
| CONTEXT | P7-11 | 07-15/16 | COVERED |
| CONTEXT | P7-12 | 07-10/13/15 | COVERED |
| CONTEXT | P7-13 | 07-06/10/11/13 | COVERED |
| CONTEXT | P7-14 | 07-12/16 | COVERED |
| CONTEXT | P7-15 | 07-12/13 | COVERED |
| CONTEXT | P7-16 | 07-11/13/14 | COVERED |
| CONTEXT | P7-17 | 07-16 | COVERED |
| CONTEXT | P7-18 | 07-06/10/17 | COVERED |
| CONTEXT | P7-19 | 07-04 | COVERED |
| CONTEXT | P7-20 | 07-05 | COVERED |
| CONTEXT | P7-21 | 07-01..05/09/16/17 | COVERED |
| CONTEXT | P7-22 | Every plan verification | COVERED |
| CONTEXT | P7-23 | 07-03/04/05/08/12..17 | COVERED |
| CONTEXT | P7-24 | 07-06/07/10/17 | COVERED |

G7-01 →07-07/08/09; G7-02→07-01..03; G7-03→07-07/15; G7-04→07-07/13/14; G7-05→07-07/10/11; G7-06→07-06/10/13; G7-07→07-07/12; G7-08→07-03/16; G7-09→07-04/05; G7-10→07-05 honest fallback; G7-11→07-12..17; G7-12→07-04/17 existing media decision. No gap is silently omitted.

## Command Sets

Run from repository root. These are future execution commands, not checks run in this research.

### Baseline application checks for product changes

~~~sh
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/csrm typecheck
~~~

If CSRM application files change, run its lint too. Select related units against concrete changed source paths; do not use a broad test-directory pass by habit.

~~~sh
pnpm --dir apps/lms exec vitest run src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/lib/auth/proxy-refresh.test.ts
pnpm --dir apps/lms exec vitest related --run src/features/marking/marking-state.ts
~~~

The second command is proposed and becomes valid only after the owning task creates that file.

### Backend mandatory build prefix

Preserve the actual package test script's preparation before every selected compiled run:

~~~sh
pnpm --dir apps/backend run grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
~~~

Then run exact compiled selections with the harness's serial concurrency/timeouts. Example existing human transition/projection selection:

~~~sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-tutor.integration.test.js .tmp/tests-dist/tests/lms-endpoints-writing-student.integration.test.js .tmp/tests-dist/tests/lms-domain-writing.integration.test.js .tmp/tests-dist/tests/lms-release-projection.unit.test.js
~~~

A new feedback schema/eval task must explicitly name its generated test outputs, not use a wildcard that might also collect HTTP integration tests in the offline environment.

### Route/policy/grant/permission changes

After the backend build prefix:

~~~sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-authorization-matrix.integration.test.js .tmp/tests-dist/tests/lms-policy-isolation.integration.test.js
~~~

Route/spec changes additionally select served-operations.integration.test.js, contract-catalogue.integration.test.js, lms-transport-contract.unit.test.js and all tests that enumerate the changed schemas/operations/catalogue. Search exact UIDs, route/operation IDs and schema names rather than assuming this shortlist is exhaustive.

~~~sh
pnpm --dir apps/lms api:check
pnpm --dir apps/csrm api:check
~~~

CSRM api:check regenerates its client and fails on diff. Approved additive shared-spec work must account explicitly for necessary client regeneration; a read-only check cannot magically keep stale generated output clean. Retain each client's ownership and approve exact affected paths.

### Shared runner/startup selection

After the backend build prefix, select at least the existing reached files below plus new writing boot/handler/race suites:

~~~sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/platform-job-runner.unit.test.js .tmp/tests-dist/tests/platform-job-runner.integration.test.js .tmp/tests-dist/tests/platform-job-transitions.unit.test.js .tmp/tests-dist/tests/platform-job-transitions.integration.test.js .tmp/tests-dist/tests/platform-job-store.integration.test.js .tmp/tests-dist/tests/platform-job-replacement.integration.test.js .tmp/tests-dist/tests/platform-job-lifecycle.unit.test.js .tmp/tests-dist/tests/platform-job-lifecycle.integration.test.js .tmp/tests-dist/tests/iam-keycloak-sync.integration.test.js .tmp/tests-dist/tests/platform-keycloak-bootstrap.integration.test.js
~~~

If changing src/index.ts affects the common boot used by every backend test, apply SingleAgentPrompt.md's shared-bootstrap exception: justify the selection or require the full backend suite on the host for that plan. Do not quietly turn this exception into a blanket whole-repo gate.

### Shared provider and unchanged CSRM checks

After the backend build prefix, the current provider-reach starting selection is:

~~~sh
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/ai-provider-assessment.unit.test.js .tmp/tests-dist/tests/ai-provider-questionnaire.unit.test.js .tmp/tests-dist/tests/ai-provider-questionnaire-proposals.unit.test.js .tmp/tests-dist/tests/ai-provider-risk-proposals.unit.test.js .tmp/tests-dist/tests/ai-provider-residual.unit.test.js .tmp/tests-dist/tests/ai-provider-failures.unit.test.js .tmp/tests-dist/tests/ai-provider-guardrails.unit.test.js .tmp/tests-dist/tests/ai-provider-boot.unit.test.js
pnpm --dir apps/csrm exec vitest run src/features/ai-assistance/ai-assistance-service.test.ts src/features/ai-assistance/ai-assistance-actions.test.ts
pnpm --dir apps/csrm exec playwright test e2e/questionnaire-generation-workflow.spec.ts e2e/questionnaire-ai-proposals.spec.ts e2e/ai-context-provenance.spec.ts
~~~

Expand by actual changed transport/config imports and current callers. Some provider tests use a fake HTTP server and therefore belong on the host even though named unit. Run reached CSRM tests unchanged.

### Mandatory shared runner/provider performance

~~~sh
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts --project=desktop
~~~

Use the unchanged production-build CSRM Phase 8 spec and its existing route overrides. It takes five samples per route/actor and measures delivered JS/TTFB/LCP with explicit budgets, not a generic unit benchmark. No servers/builds/workers running concurrently; repeat a noisy run. Preserve the current budgets and every measured route, including the two Home actors. Report actual budget breaches, artifacts and selected test counts; do not copy historical pass counts.

### Browser and real-Strapi ownership

Proposed Tutor fixture file names: e2e/tutor-marking.spec.ts, tutor-tests.spec.ts, tutor-accessibility.spec.ts. Proposed real file: e2e/tutor-real-backend.spec.ts. Owning task must create/collect them and extend exclusive real-mode matching first.

~~~sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts e2e/tutor-tests.spec.ts
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 IDAMBOX_LMS_THEME=edbright pnpm --dir apps/lms exec playwright test e2e/tutor-real-backend.spec.ts
~~~

Repeat in bproton and both configured mobile/desktop projects. Confirm no zero-test collection with --list before claiming evidence. Real mode currently only admits student-real-backend and private-media specs; it requires exclusive OIDC and compiled backend helpers. Preserve the existing Student real suite and execute reached writing release cases unchanged:

~~~sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts --grep writing
~~~

Stop manually started app/backend servers before host browser harnesses; isolated E2E starts its own runtime. Real service endpoints, provider/media/mail/storage calls remain disabled.

## Mandatory Assertions

- Queue: actual scoped full totals before page/filter; Tutor without enrolment, enrolled Tutor, foreign class, two Students and dual CSRM actor.
- Manual review: preserve typing during pending save; stale/ambiguous/error recovery; no duplicate in-flight write; incomplete mark saves only under existing contract; exact tier-derived integer score including zero.
- Release: only explicit confirmed human publish after save; idempotent publish; reset preserves submitted essay and clears reviewed/advisory/release state.
- Projections: pre-release and post-reset API/list/nested/RSC/stream/DOM contain no private reviewed/advisory data; after release only reviewed values appear, never advisory drafts; own-record Tutor remains Student projection.
- Request: wrong-app/inactive/revoked/foreign/owner-first denial produces zero jobs/provider/audit/domain effects; same active intent reconciles and terminal retry is explicit.
- Parallelism: all three start under a barrier before any resolves; any failure/invalid output prevents the entire advisory save; consume cancelled sibling rejections.
- Completion: reset/publish/input/config/template/criteria changes, supersession, revoked authority, lease expiry/reclaim and shutdown all prevent stale writes; complete failure rolls back drafts.
- Coordination: inject revocation between deciding read and commit, not just before handler start; prove both engines and stable submission-before-job ordering.
- Provider/config: strict ranges, isolated defaults, transcript suppression, bounded prompt/response/deadline/cancellation, refusal/truncated JSON rejection.
- Preview: no Student timer/attempt/progress, entrance denied; aggregate percentage/ratio/count/null/zero and current-class denominators remain exact.
- UI: 375×812 and 1440×900, both themes; 320px reflow, 200% zoom, keyboard/focus/dialog return, forced colours, reduced motion, long essays and every refusal/error/conflict/empty/loading state.
- Synthetic eval: at least 24 cases derived from all three source prompt specifications; structural assertions all pass; semantic anchors/reviewer status remain separate from unverified live quality.

## Wave 0 Checklist

- [ ] Host official zod provenance, legitimacy and postinstall metadata recorded.
- [ ] Backend direct zod 4.4.3 declared/materialised before backend schema tests.
- [ ] Proposed test files created by owning tasks.
- [x] Exact final task IDs, files_modified and changed/reached selections are specified in all 17 plans.
- [ ] Tutor fixture/real scenarios added without making every existing journey depend on new state.
- [ ] Real-backend testMatch/testIgnore includes Tutor spec and collects tests.
- [ ] Both database gates configured on host; no skipped engine is accepted.
- [ ] Five attributable record approvals precede dependent execution.
- [ ] Shared bootstrap full-suite exception explicitly evaluated.
- [ ] Host performance/CSRM AI checks scheduled unchanged.

## Execution Evidence

**Status: planned/pending.** No product test was executed by this planning run. Every full suite remains not run. The exact selections belong to each plan and the final task map above; command sets below/above are reusable reference, not execution results. Future evidence must name actual change-set revision, selected commands, counts, failures/skips, duration, host prerequisites, artifacts and unchanged CSRM tests/budgets. Do not mark nyquist_compliant or wave_0_complete true before required evidence exists. Plan 07-17 owns the later evaluation-review handoff; this planning run does not invoke it.

