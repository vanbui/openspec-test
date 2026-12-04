---
phase: 21-management-dashboards-and-metrics
plan: 01
subsystem: contract-gap-records
status: complete
tags: [contract-gaps, g-6, stage-history, ai-job-history, design-direction, residual-risks]
requires:
  - "21-PLAN-CHECK.md iteration 2 (rulings 1 to 21) and the recorded base"
provides:
  - "docs/contract-gaps/phase-21-stage-history.md (record 1), approved by the pilot (G-6)"
  - "docs/contract-gaps/phase-21-ai-job-history.md (record 2), approved by the pilot (G-6), amended by the pilot for the proposal outcome (decision 9 reversed)"
  - "Fourteen dated Phase 21 amendments, each approved by the pilot"
  - "X-68 to X-73 in docs/design/csrm-design-direction.md"
  - "R-08-36 and R-08-37 rows extended in docs/security/phase-08-residual-risks.md (both open)"
  - "21-UI-SPEC pilot amendments 1 to 11, approved by the pilot"
affects: ["21-03", "21-04", "21-05", "every later Phase 21 plan"]
tech-stack:
  added: []
key-files:
  created:
    - docs/contract-gaps/phase-21-stage-history.md
    - docs/contract-gaps/phase-21-ai-job-history.md
  modified:
    - docs/design/csrm-design-direction.md
    - docs/security/phase-08-residual-risks.md
    - "the fourteen amended records under docs/contract-gaps/"
duration: "about 15 minutes (Task 1), plus the pilot's checkpoint"
completed: 2026-12-03
---

# Plan 21-01 summary: the records, the amendments and their approval

## What was done

- **Task 1** (`7f275b0c`, `fb73fb5b`, `d7383c85`): the direction's six extensions X-68 to X-73 (Trends by rating, Risk matrix, Stages and run outcomes, Statistics and scope, Figure drill-down, Printed dashboards), recorded with 21-UI-SPEC's exact wording and only added lines; record 1 (`CsrmStageTransition`, the eight-stage vocabulary, the thirteen causes, the recorder and the lock order, statistics, ageing, the trend and the heat map, report keys, drill-downs, filters, reasons, grants, the follow-up placement) and record 2 (`CsrmAiRun` as the persisted job history, no schema change); fourteen dated `## Phase 21 amendment (2026-12-03)` sections, each the last section of its file with `### Affected Workstreams`; R-08-36 re-scoped and R-08-37 extended with Phase 21's constructs and lock order, both still open. Verify `EXIT=0` on the main tree.
- **Task 2** (the G-6 checkpoint): the pilot reviewed and approved in `c3977132f8ac0e53efaa9d39430861ea5d94c31a` (2026-12-03).
- **Task 3** (form 11's section-scoped check of both records, the fourteen amendments and the 21-UI-SPEC pilot amendments): `EXIT=0` at `c3977132` plus 21-02's decision-9 fix (`3706f8bc`). This task writes nothing.

## The four greps (record 1, "Affected Workstreams"; run 2026-12-03 at `7f275b0c`, whose code equals the base's)

| Grep | Over | Result | Exit |
|---|---|---|---|
| A, the shared files Phase 21 changes | `.planning/workstreams/iam/` | 34 files | 0 |
| A | `.planning/workstreams/lms/` | 204 files | 0 |
| A | `.planning/workstreams/demo/` | nothing | 1 |
| B, Phase 21's own names | iam, lms, demo | nothing in each | 1 each |
| The direct callers outside `apps/csrm` and `apps/backend/src/api/csrm-*` | `apps packages docker scripts` | nothing | 1 |
| The showcase's reads of the labels Phase 21 changes | `apps/csrm/e2e/showcase/` | nothing | 1 |

No other workstream names a Phase 21 name and no direct caller exists, so no stop applied.

## The pilot's answer (verbatim, 2026-12-03)

> Pilot: G-6 is approved. Resume Phase 21. My approval commit is c3977132 (pushed); pull first.
>
> **What c3977132 contains**
> - Both records' Status lines are approved, with what I checked.
> - All fourteen "Phase 21 amendment status" lines are approved.
> - The 21-UI-SPEC pilot amendments, items 1 to 11, are approved.
> - **Record 2 is amended** (21-02 executor decision 9, reversed): a completed run reads `lapsed` when it proposed at least one item and every proposed item's latest event is a system closure (`superseded`, or `lapsed` because its target stopped being editable). A run with any item still open and no decision stays `still-proposed`. A proposal the system has closed is not open, and must never be shown as one.
> - **The follow-up amendment's placement is confirmed.** I added item 10: document the core delete's 409s (`REQUEST_HAS_ASSESSMENT`, `REQUEST_HAS_STAGE_HISTORY`) if the digests allow; otherwise record why not. It goes to Phase 22's plan check. Your correction that BT-03 is item 3 is accepted.
>
> **Confirmed**
> - 21-PLAN-CHECK iteration 2's rulings 1 to 21.
> - The BX-13 deviation: `phase20-contract-after.json` is never regenerated, and its reads are rewired through the 21 strips.
> - 21-01 Task 1's deviations.
> - 21-02's executor decisions 1 to 8 and 10 to 13.

The approval date is 2026-12-03; the approval commit is `c3977132f8ac0e53efaa9d39430861ea5d94c31a`.

## Deviations (confirmed by the pilot)

1. `docs/contract-gaps/phase-20-followup-amendment.md` was not changed by Task 1: the base already held item 9, the no-item-8 sentence and `## Placement` (after `## Rules for the amendment`, which RC-X-I5 found harmless).
2. One extra commit, `d7383c85`, corrected record 1's list of acts that never change the stage and put the existing report keys in their code order.
3. X-68 and X-73 are single bullets placed after blocks that are not bullet lists.
4. Record 1 calls the return-to-review act's performer "the actor".
5. R-08-37's sentence also names the link table `csrm_stage_transitions_request_lnk` and says the SQLite suites prove the serialised outcome only.
6. Grep A over demo printed nothing (Phase 20's printed one file only because its pattern named `platform/mailer`).

## Follow-on

- 21-02's decision 9 was reversed by the pilot and fixed test-first (`62442d58` RED, `593d8a3a` GREEN, `3706f8bc` summary), recorded as P21-E1.
- Item 10 of the follow-up amendment goes to Phase 22's plan check.
- Next: 21-03 (wave 2), then 21-04, one after the other.
