---
phase: "19"
plan: "02"
status: complete
---
# 19-02 summary: contract, grants and scope

`scripts/lms/phase19-contract.mjs` defines the four rows and six schemas and activates them only with both records' approval lines; wired into `check-phase4-contract.mjs` (role-set, function, grant, inventory, descriptor and matrix checks). `schemas.ts` literals and the specification were generated from the module (the specification by textual insertion, 996 added lines, nothing removed). Catalogue: `function.timetable.sessions` (Student, Tutor), `function.attendance.roll` (Tutor), `function.attendance.own` (Student), four FunctionAPIs; counts 20 and 56. Scope: resources `session` and `attendance`, filters `student-sessions`, `tutor-sessions`, `own-attendance`, rule `tutor-session`. Inventory regenerated through the write switch. LMS and CSRM declarations regenerated; the CSRM diff is additions under LMS paths and schemas only.

Checker: `--contract` and `--complete` pass. Pinned tests updated: record-scope, endpoints-contract, domain-seeds, domain-boot, served-operations, matrix (Phase 17 amend row moved before the gradebook to match the ledger order).
