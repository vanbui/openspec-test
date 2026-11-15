# Phase 7 Tutor journeys and AI marking evidence

Workstream: lms. Collected 2026-11-14 on the macOS host (i7-8750H, 16 GiB), against the integrated tree at `0d53a43e` plus the uncommitted 07-17 changes recorded below. Earlier plans' results are their summaries' own host sections; they are linked, not copied. Counts are separate observations across overlapping selections, never an additive phase total. Every result here is a **targeted** selection; the full backend suite, the full LMS and CSRM unit suites and the full LMS and CSRM E2E suites were not run.

## Contract records

All five 07-07 records carry one attributable line `Operator approval: approved — vanbui — 2026-11-13`, verified by each dependent plan before editing: [queue](../../../../../docs/contract-gaps/lms-tutor-marking-queue.md), [request](../../../../../docs/contract-gaps/lms-writing-feedback-request.md), [runner](../../../../../docs/contract-gaps/lms-writing-feedback-runner.md), [provider](../../../../../docs/contract-gaps/lms-writing-feedback-provider.md), [completion](../../../../../docs/contract-gaps/lms-writing-feedback-completion.md). No record was edited.

[Accessible media alternatives](../../../../../docs/contract-gaps/lms-media-accessible-alternatives.md) remains **open, not approved**; its operator decision is still needed before Phase 9 UAT. Nothing here certifies captions, alternative text or playback.

## Plans 07-01 to 07-12

Results, selections and corrections are in each summary: [07-01](07-01-SUMMARY.md), [07-02](07-02-SUMMARY.md), [07-03](07-03-SUMMARY.md), [07-04](07-04-SUMMARY.md), [07-05](07-05-SUMMARY.md), [07-06](07-06-SUMMARY.md), 07-07 (records only, `1e9a03e3`; no summary file), [07-08](07-08-SUMMARY.md), [07-09](07-09-SUMMARY.md), [07-10](07-10-SUMMARY.md), [07-11](07-11-SUMMARY.md), [07-12](07-12-SUMMARY.md). 07-11 holds the runner/provider plan's CSRM AI E2E (13 passed, 2 failed in `ai-context-provenance.spec.ts:327`, owned by the CSRM workstream) and the Phase 8 performance run (12 passed, no breach).

## Plans 07-13 to 07-17 (this session)

| Plan | Commit | Evidence |
| --- | --- | --- |
| [07-13](07-13-SUMMARY.md) writing feedback job handler | `ee321982` | provider/generation/handler units 45/45; handler integration 12/12 on SQLite and PostgreSQL; writing, platform-job and `ai-provider-*` selection 750/750 |
| [07-14](07-14-SUMMARY.md) composed startup worker | `b8902694` | boot unit plus IAM worker unit 16/16; composed-startup integration 6/6 on both engines; reached selection in the union below |
| [07-15](07-15-SUMMARY.md) feedback request contract | `82c6ba9b` | checker 97/97 and `--complete`; request integration 20/20 on both engines; transport contract 8/8; LMS and CSRM `api:check` clean; CSRM typecheck and transport 98/98 |
| [07-16](07-16-SUMMARY.md) AI suggestions UI | `0d53a43e` | marking units 335/335; related units 885/885; `tutor-marking.spec.ts` 66/66 per theme |
| 07-17 acceptance (this file) | uncommitted at time of writing | below |

### Phase union (backend)

75 files on SQLite and PostgreSQL (`iam_pg_gate`, PostgreSQL 16, `LMS_PG_GATE_REQUIRED=true`) at the 07-15 source tree: every test that boots with LMS enabled (both LMS harnesses and four direct boots), IAM, platform-job and index-importing tests, plus the 07-15 additions. **2667 tests: 2662 passed, 5 failed, 0 skipped, 2 h 11 min.**

| Failure | Disposition |
| --- | --- |
| `contract-catalogue.integration` (LMS schema compatibility view) | Real gap from 07-15: fixed through the checker's composed schemas; re-run passes |
| `lms-domain-model.unit` practice migration on PostgreSQL (`'2' !== 2`) | Pre-existing test defect seen only on PostgreSQL (raw `count(*)` is a string there); fixed with `Number(...)`; re-run 55/55 with the catalogue test on both engines |
| `lms-endpoints-enrolment.integration` two rate-limit subtests (plus parent) | **Pre-existing, open.** The file pins no engine and boots PostgreSQL when the gate is configured; the bucket `expiresAt` is shifted by the host time zone. 29/29 on SQLite; enrolment unchanged since 04-15 |

A first 67-file run during 07-14 was invalidated (it recompiled `src` while 07-15 edits were in progress) and is not counted.

### 07-17 observations

| Check | Result |
| --- | --- |
| `tutor-real-backend.spec.ts --list` (real mode); fixture-mode listing | collected 2 tests × desktop and mobile; excluded from fixture runs (0) |
| `tutor-real-backend.spec.ts`, actual Strapi + signed OIDC, deterministic writing provider, EdBright | 4/4 (desktop and mobile) |
| same, BProton | 4/4 |
| `student-real-backend.spec.ts --grep writing`, actual Strapi | 4/4 |
| `tutor-accessibility.spec.ts` plus `tutor-tests.spec.ts`, fixture OIDC, EdBright | 74/74 |
| same, BProton | 74/74 |
| `tutor-marking.spec.ts` (whole spec), both themes | 66/66 per theme (07-16) |
| CSRM `e2e/app-shell.spec.ts` (phase-once, unchanged) | 15/15 |
| CSRM `e2e/performance.spec.ts --project=desktop` (Phase 8 budgets) | 12/12, no budget breach |
| Deterministic corpus: `feedback-output-schema`, `feedback-evaluation`, `feedback-prompt-contract` | 129/129 |
| LMS `typecheck` and `lint`; `git diff --check` | pass; 0 style violations; clean |

The real Tutor journey proves, through real policies, scope, the job runner and both content projections: foreign Tutor, Student, CSRM token and anonymous requests refused with zero jobs; the queue lists the scenario; status read before any request shows none; one explicit request produces one job that the boot-started worker completes into three private suggestions; completion fills no editor; the Student read never shows an advisory field, before or after release; three local adoptions change nothing on the server until Save marking; publish releases exactly the adopted feedback; a repeated request after release is 409 with no new job; reset clears release, marking and the suggestion link (latest `null`) and the Student page carries no remnant. The preview case shows a read-only preview with the question, no Student controls and no attempt written, insights with score statistics and no attempt, an entrance test refused without an answer key, and the Student and CSRM tokens refused on the aggregate.

The accessibility spec covers queue (populated, empty, error, refused) and the workspace with ready suggestions at 375, 768, 1024, 1280 and 1440 px with axe and reflow; radio arrow keys within a criterion; the replacement dialog's default focus and Escape; 320 px reflow and 200 % zoom; forced colours (focus outline visible; axe without its colour-contrast rule, which cannot evaluate system colours; contrast is asserted in normal mode at every width) and reduced motion (no running animation).

## Substitutions and what was not run

- 07-14 planned the full backend suite under the shared-bootstrap exception. A smaller set could be argued (the change alters behaviour only when LMS is enabled or provisioning is on), so the 75-file union above replaced it; the full suite remains for milestone close (Phase 9).
- 07-13 and 07-14 planned the CSRM AI E2E specs. No CSRM AI client, shared provider or CSRM-reached runner path changed (the 07-13 provider change is LMS-local; CSRM's E2E boots with LMS disabled, where startup is identical), so CSRM typecheck and AI unit checks (35/35) stood in; the Phase 8 performance spec was run anyway (above).
- The tutor endpoint test keeps its 503 expectations: its fixture homework has no writing type or settings, so 503 is the correct missing-prerequisite answer there.
- The plan's separate `lms-writing-feedback-journey.integration.test.ts` and `lms-writing-feedback-intent.integration.test.ts` were not added: the request integration covers the intent table through the real route on both engines, and the real-backend browser spec covers the journey.

## Code review and evaluation review

[`07-REVIEW.md`](07-REVIEW.md): 1 critical, 3 warnings, 5 info. CR-01 (a Tutor could mark, publish and reset their own submission), WR-01 to WR-03, IN-01 and IN-03 are fixed and re-validated (see its fix status); IN-02 is an operator decision, IN-04 and IN-05 are deferred.

[`07-EVAL-REVIEW.md`](07-EVAL-REVIEW.md): 59.76/100, SIGNIFICANT GAPS. 9 of 10 hard dimensions covered (admission partial: the owner-first request refusal is now tested); all 7 semantic dimensions missing by recorded decision (no named Tutor reviewer, no live provider), which blocks any quality claim or live provider activation. PostgreSQL branches run only on the host, not in CI.

## Open before phase acceptance

- All 24 semantic review records for the deterministic corpus remain pending with no named reviewer (07-06); deterministic hard checks pass, semantic quality is not claimed. No live provider quality, cost or latency is measured.
- Operator UAT of `07-UAT.md` (8 tests, all pending operator response; automated evidence listed per test).
- Pre-existing PostgreSQL enrolment rate-limit expiry (above).
- Accessible media alternatives decision (above).
