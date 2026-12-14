# Phase 15 progress: Fix what is there (gap closure)

**Status:** Complete 2026-11-27 (`15-VERIFICATION.md`). Session of 2026-11-26: Part 1 landed: every gated item, meaning both approved records and the screens that read them. Part 2 is planned (`15-CONTEXT.md`, `15-RESEARCH.md`, `15-P2-01..05-PLAN.md`, `15-P2-PLAN-CHECK.md`); wave 1 started on 2026-11-26 and is paused, with partial unverified work in a git stash (`STATE.md`, Session Continuity). The phase is **not complete**.

**Approvals:** `docs/contract-gaps/lms-phase-15-response-shapes.md` (decision 3, Phase 15 part; approved as written) and `docs/contract-gaps/lms-phase-15-enrolment-duplicate-rule.md` (decision 9, option A). Gate history: `15-GATE.md`.

## Working decisions (single-agent session)

- **P15-01.** Discussion, UI spec and planning were folded into this record instead of separate `15-CONTEXT.md`, `15-UI-SPEC.md` and `15-PLAN-*.md` files. The approved records fix the backend shapes, and the UI changes reuse existing components (`ScrollableTable`, `SafeMath`, the marking tiles). Part 2 should write a context file and plans before it starts, because STU-10 (autosave) and QA-07 (fixture runner) are new behaviour.
- **P15-02.** The contract checker (`scripts/lms/check-phase4-contract.mjs`) composes the four approved schemas only when the record carries exactly one `Operator approval: approved — … — as written` line, following the existing password-setup pattern. The spec and `apps/backend/src/lms/http/schemas.ts` were edited by a script that uses the same composers, so the three can't drift.
- **P15-03.** Progress's section is now named "Topics" ("Topic results table", "No topic results yet."), which is plainer for Students (STU-17). Tutor Insights keeps "Knowledge point evidence", now with names.
- **P15-04.** Marking tiles are To mark, Ready to publish and Published. The queue rows use the same names ("To mark" or "Ready to publish", replacing "Not marked" and "Draft marks"). One "Show the queue" link replaces the old "Awaiting publish" link tile, because the queue has one read, which lists both kinds of work (P13-01 stands).
- **P15-05.** The practice explanation is rendered to safe HTML on the server, in the practice service, and only the rendered HTML goes to the client session.
- **P15-06.** The enrolment confirmation names the stored learner ("We have received the enrolment for …"), never the contact details. It also offers "Enrol another child", because each sibling is now kept.
- **P15-07.** The CSRM generated client (`apps/csrm/src/lib/api/generated/schema.d.ts`) gains the same 19 additive LMS lines, because it is generated from the whole shared specification. This matches earlier LMS contract changes. CSRM code is unchanged.

## Requirements

| Requirement | Status | Where |
|---|---|---|
| STU-11 topic names, grouped by subject | Done (part 1) | backend `progress/aggregates.ts`; `features/progress/*` |
| TUT-06 Insights names topics | Done (part 1) | same backend change; `features/tutor-tests/*` |
| STU-12 practice explanation | Done (part 1) | backend `practice/operations.ts`; `features/practice/*` |
| TUT-07 split counts | Done (part 1) | backend `writing/feedback-jobs.ts`; Marking page, dashboard, queue labels |
| ENR-06 sibling enrolments | Done (part 1) | backend `enrolment/pending.ts`; `features/enrolment/*` |
| STU-10 autosave and leave guard | Done (part 2) | P2-02 |
| STU-13 local time, no "UTC" | Done (part 2) | P2-01 |
| STU-14 "n out of m" scores | Done (part 2) | P2-03 |
| STU-15 module order, date-only values, breadcrumbs, empty descriptions | Done (part 2) | P2-01 |
| STU-16 recording not ready | Done (part 2) | P2-04 |
| STU-17 Year 3 copy, one release name | Done (part 2) | P2-02, P2-03 |
| QA-06 404/403, one queue-row link, product icon | Done (part 2) | P2-04 |
| QA-07 development-only UAT fixture runner | Partly done (part 2): five of six states; rejected enrolment blocked (Phase 23) | P2-05 |

## Validation (targeted; `SingleAgentPrompt.md`, "Validation scope")

**Change set:** `16a50775` (backend, contract, checker, both generated clients) and `4f27ba79` (`apps/lms`).

| Check | Why selected | Result |
|---|---|---|
| Backend build steps of the `test` script | backend source changed | Pass |
| `lms-endpoints-progress`, `-practice`, `-writing-tutor`, `-enrolment`, `-contract` integration tests | they exercise the changed aggregates, practice attempt, counts, enrolment service and contract checker | 168 passed, 0 failed, 1 skipped. The skip is `lms-endpoints-practice` "PostgreSQL concurrency evidence", which needs a PostgreSQL target (`DATABASE_*`) that is not configured on this host. **Not run.** |
| `scripts/lms/check-phase4-contract.test.mjs` | checker changed | 99/99 |
| `served-operations.integration.test` | the contract changed | 14 passed, 1 failed: "IAM Function belongs only to the active IAM Application…" (`'lms' !== 'csrm'`). It expects every non-IAM Function to belong to CSRM, but the LMS Functions are seeded too. This change touches no Function, grant, catalogue or seed, so the failure is **pre-existing and not caused by this change**. It was not re-run at an earlier commit to prove that. Owner: whichever workstream owns the test (shared). |
| Authorization-matrix test | not reached: no route, policy, grant or catalogue change | Not run |
| `pnpm --dir apps/lms api:check`, `pnpm --dir apps/csrm api:check` | contract changed | Both clean (exit 0) |
| LMS typecheck, semantic-style guard | `apps/lms` changed | Clean; guard 0 violations |
| `vitest related` on the changed LMS sources | `apps/lms` changed | 1108/1108; enrolment 11/11 after the confirmation change |
| LMS E2E: progress, practice, tutor-tests, tutor-marking, enrol, student-accessibility, tutor-accessibility, dashboard-lists (EdBright, desktop and mobile) | the specs that drive the changed screens | See "E2E result" below |
| CSRM typecheck, unit and E2E | CSRM code unchanged; only its generated types gained LMS declarations it doesn't read | Not run |
| CSRM Phase 8 performance spec | no measured path changed | Not run |

**Not run in full:** the backend suite, the CSRM suites, the whole LMS unit and E2E suites, the real-backend specs, the BProton theme E2E run, axe at 320 and 768, and the PostgreSQL concurrency evidence. Part 2 owes the BProton run and the axe widths for the routes changed here.

## E2E result

EdBright, desktop and mobile, with `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` (a first attempt without them refused to run, as designed).

- **First run:** 405 passed, 5 failed, 48 skipped.
  - Four failures were stale expectations from this phase's own copy changes: `progress.spec.ts:8` ("correct out of" wording) and `tutor-marking.spec.ts:385` (the new tile values), each in both projects. Fixed, and the re-run passed 4/4.
  - The fifth is `tutor-marking.spec.ts:562` (mobile). It failed again on re-run. It is the known intermittent in the Phase 12 workspace (`STATE.md`, Blockers), and this phase doesn't change that workspace.
- **The 48 skips were not examined one by one this session.** Earlier phases recorded project-scoped skips in these specs, but part 2 must confirm that each one ran in its own project. Until then, the skips do not count as passes.
- **BProton:** not run.
