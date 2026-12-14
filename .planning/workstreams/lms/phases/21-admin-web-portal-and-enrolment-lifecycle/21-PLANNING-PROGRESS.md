# Phase 21 planning progress

**Complete 2026-12-06. Plans checked; ready for a separately invoked execution run.** Documentation only: no code, dependency, runtime test, build, implementation, execution SUMMARY or commit. Existing research was used without new research. Approved operations contract §§1–13, IAM confirmation and P21-31 remain fixed. Historical CONTEXT/GATE/UI SUMMARY records are preserved; their earlier pending/stop wording is superseded by approval and the explicit planning instruction.

## Planning task ledger

| Task | Result | Documentation validation |
|---|---|---|
| 1. Write 21-13..21-23 using the handoff and exact research rows | Complete | Each plan written and checked before the next; 2–3 ordered tasks, owned files, actions/tests/acceptance, standing gate, future per-task execution SUMMARY updates |
| 2. Check all 23 plans and fix findings in place | Complete; PASS | Goal-backward review plus YAML/task/manifest/ownership/requirements/decisions/dependency/file-conflict assertions; all BLOCKER/WARNING findings resolved in `21-PLAN-CHECK.md` |
| 3. Update planning completion, ROADMAP and STATE | Complete | All 23 plans listed, state stopped_at is plans checked, next command is execution; final docs-only scope/whitespace/reference checks passed |

No implementation plan is marked executed. Each future executor must finish its current task, listed tests and reached host evidence before the next, and update its own `21-NN-SUMMARY.md` with tested files/commands/results, host limitations and exact next task. No execution summaries were fabricated by planning.

## Complete plan list

| Plan | Wave | Depends on | Deliverable |
|---|---|---|---|
| 21-01 | 1 | — | Closed contract, Administrator admission and enrolment read tracer |
| 21-02 | 2 | 21-01 | Additive lifecycle, audit and preview model with reviewed backfill |
| 21-03 | 3 | 21-02 | Trusted event append, replay and safe audit/history reads |
| 21-04 | 4 | 21-03 | Actor-aware approval, rejection, contact and password setup |
| 21-05 | 5 | 21-04 | Place, trial and withdraw with serialized access cleanup |
| 21-06 | 6 | 21-05 | Later-term re-enrolment and atomic same-term transfer |
| 21-07 | 7 | 21-04 | Admin shell, Home and decision/contact portal slice |
| 21-08 | 8 | 21-06, 21-07 | Complete lifecycle/password portal job and retire legacy approval |
| 21-09 | 9 | 21-03 | People/profile, family/consent and narrow Tutor backend job |
| 21-10 | 10 | 21-07, 21-09 | People/family/history portal job and family operations retirement |
| 21-11 | 11 | 21-06, 21-09 | Operational class/reference/roster backend and membership guards |
| 21-12 | 12 | 21-07, 21-11 | Class create/edit/Tutor/roster portal job |
| 21-13 | 13 | 21-03, 21-11 | Actor-aware session generation, changes and roll correction |
| 21-14 | 14 | 21-07, 21-13 | Timetable portal and generator/session retirement |
| 21-15 | 15 | 21-05, 21-03 | Placement assignments, actor-aware exam tokens and private media |
| 21-16 | 16 | 21-08, 21-15 | Placement portal and ENTRANCE retirement with MODULE-only authoring |
| 21-17 | 17 | 21-04, 21-09, 21-11 | CSV templates, strict parsing and private paginated preview |
| 21-18 | 18 | 21-17 | Atomic import commit, revalidation, replay and preview cleanup |
| 21-19 | 19 | 21-07, 21-17 | Data hub, CSV upload and paginated import preview |
| 21-20 | 20 | 21-18, 21-19 | Import commit recovery and exactly-50-Student real portal proof |
| 21-21 | 21 | 21-03, 21-11 | Released-only CSV/XLSX exports and typed streaming transport |
| 21-22 | 22 | 21-07, 21-21 | Export portal and production streaming/download proof |
| 21-23 | 23 | 21-08, 21-10, 21-12, 21-14, 21-16, 21-20, 21-22 | Audit portal, history retirement and final operation/retirement parity |

## Checker result and fixed handoffs

`21-PLAN-CHECK.md` covers all five success criteria, ADM-03/ENR-07/ENR-08/ADM-04/ADM-05 and QA-07, all 31 context decisions, all 49 operations exactly once, every retirement row and every reached §13 self rule. There are 68 ordered tasks in 23 waves, an acyclic dependency graph and zero same-wave file intersections. All backend test basenames exist or are explicitly proposed/owned. Existing context inputs resolve; dependency execution SUMMARY references are intentionally future artifacts.

Corrections include immediate Admin page classification/inventory/spec coverage in the task that creates the page (07/10/12/14/16/19/22/23; commit state in 20), roll-version schema alignment at 01, concrete D6 backend/player ownership in 15/16, the actual People/history spec in 23, explicit per-task self tests, exact early-read ownership in 11, and web/shared export transport validation in 21. See the check for evidence, severity, required properties and resolutions.

Early reads remain executable without cycles: 04 first serves list-classes/get-references for approval destination pickers; 11 completes five other class operations. 05 first serves list-sessions for trials; 13 adds six timetable operations. 03 first serves history/audit reads; 10/23 consume them. These reads retain exact class/timetable/people/audit Functions. A missing prerequisite grant blocks the dependent control and never grants broader authority. Every plan now declares sole first-serving operation ownership or explicitly no new Admin operations.

## Fixed execution rulings

- No dependency additions/upgrades. Reuse installed write-excel-file 4.1.1 through the existing writer or a small LMS adapter; CSRM output remains unchanged, typed UTC instants are tested and the dependency allowance is unused.
- Admin correction expectedUpdatedAt comes from Phase 19 Roll.updatedAt (null initially, maximum recordedAt thereafter), never Session.updatedAt. 01 encodes the dedicated roll case; 13 tests first/null, stale/concurrent corrections and both self actors. Other W actions retain required Instant.
- The shared validator omits minItems/minProperties: services explicitly enforce cardinality, distinctness and partial-object rules. Valid empty Tutor set remains allowed.
- Explicit LMS Administrator needs the tested admin record-scope branch, not catalogue entries alone. Bootstrap becomes 4/30/113 and historical draft 3/23/87 through a closed additive delta; preserve historical differences and prior grants.
- Stop all backend boots/runs before editing backend src; finish edits, compile, run reached files serially, inspect, then edit again. Private runtime contexts come from the server's own compiled instance.
- Every reached §13 action has transaction-time 409/no-state/no-event/no-send checks for Administrator One and combined Administrator Two plus other-person success. CLASSES self-Tutor commit belongs to 18; roll self-entry belongs to 13. UI/preview/shape checks do not replace service tests.
- D6 currently lacks a media endpoint. 15 explicitly flags and owns the additive token-scoped exam-image contract/policy/route/storage/checker delta and removes the image-send refusal only after its tests; 16 owns private player rendering and actual image E2E. This is separate from the unchanged 49 Admin operations and adds no FunctionAPI or login/file grant.
- Before each legacy removal obtain actual real-Strapi portal proof, stop backend runs, edit registrations, rebuild, then retest portal/direct retired-route refusals/retained MODULE authoring. Protocol fixtures do not authorize retirement. 23 owns the last history retirement and read-hook rehome only after history plus audit E2E.

## Verification limits and next step

Every plan names the PHASES.md standing gate, mandatory CSRM typecheck, reached backend/CSRM tests, authorization matrix for security/route/grant/catalogue changes, measured-path performance and approved shared-contract/API check coordination. Frozen dependency setup if needed, Playwright, real Strapi HTTP, PostgreSQL and applicable production build/download/proxy work remain host-only. Skips and socket-binding attempts are missing evidence. 22 owns the actual production action/browser download probe; 23 reconciles final all-49 complete checker and retirement evidence. Configured delivery is separate from clearly simulated sends and recorded successful phone/in-person family contact.

Known earlier PostgreSQL, real-Strapi, served-operation and UI failures must be reproduced/attributed where reached, not called new passes. Source inputs remain read-only; no migration decision is reopened and no feature is silently deferred. Full milestone-close suites remain milestone/operator work, not repeated substitutes for task-specific tests.

Next: `/gsd-execute-phase 21 --ws lms`. Stop here; do not auto-execute or commit.
