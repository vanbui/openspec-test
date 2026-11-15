# Phase 5 plan index

Status: planned; execution not started; shared-change approval not supplied. Seven plans in seven serial waves. The committed CONTEXT and UI-SPEC remain authoritative. This index records a non-interactive planning decision, not operator approval.

| Wave | Plan | Outcome | Prerequisites |
| --- | --- | --- | --- |
| 1 | 05-01 | One pending digest-bound membership + EdBright batch; blocking operator checkpoint | Current Phase 2/4 baseline and finalized plan set |
| 2 | 05-02 | App scaffold, current-token build theme, current-spec generated client | 05-01 approved |
| 3 | 05-03 | Shared auth, cookie isolation, development adapter and refresh | 05-02 |
| 4 | 05-04 | Approved membership contract/backend/matrix and both generated clients | 05-03; explicit approved batch |
| 5 | 05-05 | Deterministic CSRM before/after, approved contrast correction, actual-build theme tests | 05-04; explicit approved batch; stable before capture before token edits |
| 6 | 05-06 | Access-driven shell and all four read-only RSC screens | 05-03, 05-04, 05-05 |
| 7 | 05-07 | Both-theme acceptance and complete per-plan evidence | 05-06; earlier per-plan gates |

Execution is serial in numeric plan/task order, including file mutations and manifest progress observations. This preserves the Phase 4 approval-control rule rejecting future-plan writes; disjoint ownership alone does not permit parallel execution. The orchestrator serializes every live stack, Docker, browser/E2E and standing-gate run, including backend/dist consumers. Plan 05-05 can obtain the required CSRM before matrix without LMS sign-in/pages; actual LMS acceptance expands as 05-03/05-06 surfaces become available.

## Approval boundary and independent preparation

Plan 05-01 prepares exactly one batch, containing `docs/contract-gaps/lms-shell-membership.md`, `docs/contract-gaps/lms-shell-edbright-contrast.md` and `docs/contract-gaps/lms-shell-approval.md`, plus its verifier/control tests. These are future execution outputs, not records created by planning. Both records name csrm/lms; iam joins only for an actual identity-contract change. A pending record authorizes no shared change. The checkpoint is blocking and cannot be defaulted or automatically approved.

Scaffold app files, app-owned auth/development adapters, current-token theme wiring, current-spec client generation and shell layout design have no technical dependency on the proposed membership/token changes. They can be prepared against existing contracts and tokens without invoking the proposed endpoint. The executable DAG conservatively waits for 05-01 approval before 05-02 to keep the one reviewed batch/lockfile and per-plan gate sequence unambiguous; this is a scheduling choice, not a claim those app-local tasks intrinsically require contract approval. Shared lockfile metadata is covered in the batch. Navigation/domain integration in 05-06 genuinely depends on real membership and corrected tokens.

No later plan may alter specification.json, catalogue, backend routes or token definitions until the record says approved and the exact pre-task verifier passes. Every material uncovered path/behavior/drift returns to the same whole-batch checkpoint. Passing tests, prior Phase 4 approval and UI-SPEC approval cannot authorize implementation.

## Resolved planning choices

1. Preserve all fixed decisions and the accepted typography amendment: EdBright system sans supersedes inherited font wording. No obsolete font asset is copied.
2. App `@idambox/lms`, display IdamBox LMS, dev port 3001, client `idambox-lms`, build env `IDAMBOX_LMS_THEME`. No realm/shared-auth identity change is proposed; app-local cookie namespace solves same-host port collisions.
3. Membership operationId `getLmsMeMembership`; stable FunctionAPI `function.profile.profile.api.03` under existing Profile Function held by both roles. Resource `membership` is a computed self response with no record projector. It is not a content type.
4. Generate from the CURRENT local spec in 05-02, then regenerate both affected clients only after approved spec mutation in 05-04. api:check compares disposable output bytes without overwriting tracked declarations; no dependence on a commit.
5. Exact four EdBright token replacements and empty fixture list/removed allowances land together in 05-05, after stable double-captured CSRM before evidence. No BProton value change or baseline waiver.
6. Seven plans deliberately group app configuration and tightly related RSC screens into larger plans rather than expanding the migration estimate. Each has three tasks. Phase 5 architecture already has shared production seams; app/config/file lists are larger than default task heuristics, with all paths enumerated for review. No scope is removed.
7. Every plan repeats the entire P5-20 standing gate. Before LMS tooling or dependent tests exist, their proof is explicitly pending/BLOCKED; the available backend/CSRM gate still runs for that plan. No final sweep replaces earlier gates.
8. Current host, worker limits and repository-contained disposable outputs supersede historical host/temp notes. No source checkout access, network/install, commit, branch switch or automatic continuation is needed for planning.
9. Independent review found serial-verifier/concurrent-wave conflict and a missing discovered scaffold test. Resolve with seven serial waves and an explicit src/lib/testing/scaffold.test.ts in 05-02; automated multi-command checks use fail-fast chaining.
10. All assumptions needed for unattended planning are resolved here. Future operator approval remains an actual execution barrier.

## Multi-source coverage audit

| Source | ID | Acceptance / constraint | Plans | Status |
| --- | --- | --- | --- | --- |
| GOAL | Phase 5 | Student/Tutor sign in to themed responsive accessible access-driven shell | 02,03,04,05,06,07 | COVERED |
| REQ | SHELL-01 | Pinned strict app and tests | 02,07 | COVERED |
| REQ | SHELL-02 | Shared sign-in/refresh/development | 03,07 | COVERED |
| REQ | SHELL-03 | Both immutable build themes and amended typography | 01,02,05,07 | COVERED |
| REQ | SHELL-04 | Effective access, enrolment signal and responsive shell | 01,04,06,07 | COVERED |
| REQ | SHELL-05 | Generated client/stale negative control | 02,04,07 | COVERED |
| REQ | SHELL-06 | Dashboard/profile/classes/detail RSC | 06,07 | COVERED |
| REQ | SHELL-07 | Axe/responsive/keyboard | 03,05,06,07 | COVERED |
| CONTEXT | P5-01 | Fixed decisions and system typography amendment | 02,05; all execution boundaries | COVERED |
| CONTEXT | P5-02 | Whole approved batch before shared changes | 01; pre-task gates 02..07 | COVERED |
| CONTEXT | P5-03 | Local uncommitted/no-source/no-network boundaries | All | COVERED |
| CONTEXT | P5-04 | Exact stack/app/client/port | 02,03 | COVERED |
| CONTEXT | P5-05 | Shared auth/token forwarding/cookie isolation | 03,07 | COVERED |
| CONTEXT | P5-06 | Root/returns/expiry/logout/refusal | 03,06,07 | COVERED |
| CONTEXT | P5-07 | Fixed development actors and production refusal | 03,07 | COVERED |
| CONTEXT | P5-08 | Typed request-local access and route registry | 04,06 | COVERED |
| CONTEXT | P5-09 | Three common destinations, Tutor/Student union | 06,07 | COVERED |
| CONTEXT | P5-10 | Self boolean membership and unavailable semantics | 01,04,06,07 | COVERED |
| CONTEXT | P5-11 | Bounded dashboard | 06,07 | COVERED |
| CONTEXT | P5-12 | Read-only own profile | 06,07 | COVERED |
| CONTEXT | P5-13 | Scoped classes/detail/modules/meeting | 06,07 | COVERED |
| CONTEXT | P5-14 | Separate empty/refusal/failure/429/expiry | 03,06,07 | COVERED |
| CONTEXT | P5-15 | Typed generated client/shared transport/schemas | 02,04,06 | COVERED |
| CONTEXT | P5-16 | Exact both-theme build values | 02,05,06,07 | COVERED |
| CONTEXT | P5-17 | Five failures end together/seven pairs | 01,05,07 | COVERED |
| CONTEXT | P5-18 | Deterministic double-capture before/after | 05,07 | COVERED |
| CONTEXT | P5-19 | Accessible responsive parity | 03,05,06,07 | COVERED |
| CONTEXT | P5-20 | Complete standing gate per plan | All | COVERED |
| CONTEXT | P5-21 | Current host/serial contained gates | All | COVERED |
| RESEARCH | R5-01..R5-02 | Shared auth/cookie seam | 03,07 | COVERED |
| RESEARCH | R5-03 | Current-spec generation/private transport | 02,04,06 | COVERED |
| RESEARCH | R5-04..R5-05 | Existing membership/catalogue seam | 01,04 | COVERED |
| RESEARCH | R5-06 | Immutable themes/fixture failures | 02,05,07 | COVERED |
| RESEARCH | R5-07 | Exact installed stack and local assets | 02,03 | COVERED |
| RESEARCH | R5-08..R5-09 | Containment/no-download/current host | All | COVERED |
| RESEARCH | R5-10 | Current bounded read contracts | 06,07 | COVERED |
| ROADMAP | Criteria 1..6 | Build/stale, auth, both-theme fonts, shell pages, axe and contrast | 02/04/07;03/07;02/05/07;04/06/07;07;01/05/07 | COVERED |

Deferred journeys remain excluded exactly as CONTEXT records. No missing scope or unresolved product question is hidden by this audit. Check record: `05-PLAN-CHECK.md` is the separate plan review, not implementation evidence.

