# Phase 21: Admin web portal and enrolment lifecycle - Discussion Log

**Date:** 2026-12-06
**Mode:** Unattended (yolo), under explicit operator delegation. No questions were sent and no answers are attributed to the operator. Decision 2 is settled; the choices below are recommendations pending the new contract gate. Human reference only; downstream readers use `21-CONTEXT.md`.

| Area | Options considered | Selected | Notes |
|---|---|---|---|
| Gate and authority | Implement now; stop at contract gate | P21-01 | a Role-shape approval is not approval of new operations or datamodel changes. |
| Scope and numbering | Reopen old scope; use current roadmap | P21-02 | the current roadmap supersedes phase numbers in the Phase 19 and 20 contexts; PHASES.md is v1.0 plus the continuing standing gate. |
| Role and navigation | Separate front-desk Role; fixed single Role | P21-03 | one operational Role with future splits by grants. |
| Authorization | Any explicit Role; Role-bound Admin | P21-04 | fail closed and retain D-06. |
| IAM confirmation | New IAM grant schema; existing explicit Role path | P21-05 | LMS administration cannot become identity administration. |
| API surface | Reuse Tutor endpoints; dedicated Admin endpoints | P21-06 | an Admin must never inherit a Tutor projector or publish permission. |
| Enrolment model | Replace approval enum; separate lifecycle | P21-07 | existing approval and identity semantics survive while history is explicit. |
| Approval and identity | Reuse identity by email; guarded provisioning | P21-08 | prevent identity takeover and premature class access. |
| Rejection | Require learner before rejection; subjectless trusted event | P21-09 | rejected leads can lack an IdamBox User, which the current event writer requires. |
| Trials | Temporary class membership; supervised trial booking | P21-10 | a trial must not silently grant a term of access. |
| Placement tests | New testType; ENTRANCE purpose | P21-11 | preserve exam capability and release boundaries. |
| Waitlist | Automatic promotion; explicit placement | P21-12 | deterministic, auditable placement without inventing capacity management. |
| Withdrawal | Delete records; close row and reconcile membership | P21-13 | access ends without deleting history. |
| Re-enrolment and transfer | Overwrite history; successor rows | P21-14 | preserve class/term history and avoid duplicate provisioning. |
| Family contact | Pretend sent; outstanding contact and acknowledgement | P21-15 | meet ENR-07 without pretending an automated notification system exists. |
| People and families | Identity admin; LMS fields and exact Tutor grant | P21-16 | retain Phase 20 capabilities while retiring their Strapi operational path. |
| Classes and timetable | Arbitrary CRUD; operational class/timetable actions | P21-17 | front desk needs the whole operational job without bypassing attendance guards. |
| Assignment split | Move all assignments; split by stored testType | P21-18 | both reads and writes must enforce the split. |
| Import shapes | Import live accounts; PENDING applications | P21-19 | no hidden identity or grant migration. |
| Import preview and commit | Browser-only preview; server-bound preview and atomic commit | P21-20 | reviewable imports and safe replay. |
| Export projections | Arbitrary columns; fixed released-only exports | P21-21 | preserve published-only access and prevent accidental exports on prefetch. |
| XLSX dependency | Custom spreadsheet writer; maintained export package | P21-22 | bounded, export-only dependency. |
| Audit model | New audit store; extend existing log | P21-23 | rejection, classes and imports do not always have a learner user. |
| Audit reads | Raw payload list; safe filtered audit projection | P21-24 | ADM-05 with bounded writes and no secret leakage. |
| Retire operational admin paths | Hide links only; remove paths and enforce guards | P21-25 | one path and audit trail. |
| Personas and fixtures | One Admin persona; operational and combined-role fixtures | P21-26 | prove scope, isolation and every lifecycle branch. |
| Portal presentation | New UI system; existing shell and semantic tokens | P21-27 | carry the existing shell and avoid mixing operational actions into Student pages. |
| Verification | Full suites every task; reached checks plus standing gate | P21-28 | shared backend safety is part of every plan. |
| Reversibility | Invent historical class links; flag ambiguity | P21-29 | rollback must preserve evidence and authorization. |
| Stop and handoff | Auto-advance; stop for operator review | P21-30 | operator approval of the concrete record remains outstanding. |

## Deferred

General notifications, MODULE authoring, managed child sign-ins, per-campus scope, capacity automation and production ETL. No fixed migration decision was reopened.
