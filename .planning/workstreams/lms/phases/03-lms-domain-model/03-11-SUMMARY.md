---
phase: 03-lms-domain-model
plan: "11"
status: complete
completed: 2026-11-05
requirements: [DOM-07]
progress_observations: [28, 29]
---

# 03-11 Summary: the LMS capability catalogue seed

| Task | Commit | Progress | Result |
|---|---|---|---|
| 1 Catalogue seed and boot wiring | see `git log --grep "03-11 task 1"` | 28 | `src/bootstrap/idambox-lms-role-function-api-catalogue.json` is byte-identical to the draft. `seedLmsData` returns before any read unless `IDAMBOX_SEED_LMS === "true"`, validates the catalogue (2/15/38, references, `METHOD:/path`, one birthright) before writing, and in one transaction reuses or creates Application `lms`, reconciles Functions (API-only by NULL `menuPath`), FunctionAPIs by URL per Function and Roles by name within `lms`. A Role name owned by another application refuses with `CATALOGUE_ROLE_APPLICATION_CONFLICT`. No user is assigned and nothing is deleted. Boot calls it after every CSRM and IAM seed and fixture and after the administration-boot return; `.env.example` has `IDAMBOX_SEED_LMS=false`. A fresh user is admitted to `GET:/api/v1/lms/classes` through the birthright on an lms-bound client only, and refused the Tutor-only publish operation. |
| 2 Repeat, flag, isolation, conflict | see `git log --grep "03-11 task 2"` | 29 | Test-only. A second boot keeps every row and documentId; unset, `""`, `TRUE`, `1` and `yes` make zero database writes; core on with LMS off leaves only Application `lms`; a corrupted catalogue and a csrm-owned Tutor refuse before any write; CSRM and IAM Roles, Functions, FunctionAPIs and user Role links are snapshot-equal after the LMS seed; no explicit Student holder; a CSRM Security Analyst reaches no Tutor-only operation; the bootstrap catalogue equals the draft. |

## Evidence

`lms-domain-seeds.integration` 31 pass, 0 fail, 0 skipped on SQLite and PostgreSQL 16 (`LMS_PG_GATE_REQUIRED=true`).

## Decisions and findings

- The record's Application "status ACTIVE" is the schema's `applicationStatus: "active"`; the name and description match the core seed, which owns the Application when it runs first.
- The isolation cases run the IAM seed, which needs `NODE_ENV=development`, in their own runtime, and call the served `seedLmsData` with each flag value instead of booting once per value.
- A first full run stalled 12.5 minutes before a PostgreSQL boot. That was not reproducible (the case alone took 17.6 s, and the full rerun passed), so it was treated as host contention. While that test timed out, its environment restore switched the next runtime's seeds off, which produced four collateral failures.
