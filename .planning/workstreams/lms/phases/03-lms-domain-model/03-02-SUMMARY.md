---
phase: 03-lms-domain-model
plan: "02"
status: complete
completed: 2026-11-05
requirements: [DOM-01, DOM-02, DOM-10]
progress_observations: [1, 2, 3]
---

# 03-02 Summary: academic tracer, JDL merge and boot invariants

## What landed

| Task | Commit | Progress | Result |
|---|---|---|---|
| 1 Tracer: level, subject, subject-level through the LMS registrar | `be6dd0fc` | 1 | Three approved schemas registered unconditionally by `registerLmsModel` (`apps/backend/src/lms/register.ts`), reference rules in `src/lms/model/reference.ts`, bulk-write guard on LMS reference models, generated types. `lms-domain-reference.integration` 20/20. |
| 2 JDL merge and static invariants | see progress 2 | 2 | Approved LMS section appended to `docs/references/idambox-datamodel.jdl` (368 additions, 0 deletions); frozen UID registry `src/lms/model/uids.ts`; `lms-domain-model.unit` 6/6 checks the JDL against the record's text blocks. |
| 3 Cross-engine reference keys at boot | see progress 3 | 3 | `ensureLmsDatabaseInvariants` runs after the role invariants and before seeds; four approved unique keys from metadata; corrupt rows refuse the boot without repair. Isolated test runtime `tests/helpers/lms-domain-runtime.ts`. Invariants + reference suites 30 pass, 0 fail, 3 skipped (PostgreSQL variants). |

Each task was executed by a delegated executor with changes left uncommitted, then reviewed, re-tested and committed by the orchestrator, which recorded the progress observation in `docs/contract-gaps/lms-domain-model-approval.md` (`contractReview.operator: "lms orchestrator session"`, as in Phase 2; the operator may confirm or redo these reviews).

## Deferred to the 03-16 gate

- PostgreSQL variants of the invariant suite (3 skipped here; `LMS_PG_GATE_REQUIRED=true` at 03-16).
- Full backend suite, CSRM typecheck/unit/api:check/E2E and the Phase 8 performance spec: run as batch gates across consecutive plans (01-09-GATE precedent), recorded per plan.

## Deviations

None from the plan. The executor's post-change `--implementation` refusal is the expected pre-commit drift check.
