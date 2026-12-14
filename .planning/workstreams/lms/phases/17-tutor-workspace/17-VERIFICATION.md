---
phase: 17-tutor-workspace
status: passed
verified: 2026-11-28
scope: targeted
gaps:
  - "tutor-marking.spec.ts:368 'publish/reset release gate' times out in both themes; it fails the same way with the Phase 17 web changes stashed (the Student's sign-in to /submissions/{id} never settles), so it predates Phase 17. Open, not a Phase 17 pass."
  - "Pre-existing, outside Phase 17: catalogue-reseed /me/access duplicate row; served-operations IAM seed assertion; contract-catalogue IAM additive assertion (its pinned LMS path list also lacks the Phase 16 and 17 paths)."
  - "Review warnings WR-02 (in-app navigation does not warn about an unsaved amendment), WR-04 (a note-only amendment is refused with a 'mark changed' message), WR-05 (identical-values check is rubric-order sensitive), WR-06 (undated homework order differs between SQLite and PostgreSQL under due sort) are open; see 17-REVIEW.md."
  - "No real-Strapi Tutor journey and no PostgreSQL run in this session."
---

# Phase 17 verification: Tutor workspace

Verified 2026-11-28 on the macOS host, single-session execution. Validation is **targeted** (`SingleAgentPrompt.md`, "Validation scope"); no suite ran in full. Change set: `49490c2c..f9732b30` (commits `cede5595` backend and contract, `e0cc9a6a` web, `f9732b30` review and verification fixes). Implementation notes: `17-PROGRESS.md`; review: `17-REVIEW.md`.

## Success criteria

| # | Criterion | Evidence | Result |
|---|---|---|---|
| SC1 | A Tutor opens a class and sees which Students haven't submitted the recount | Gradebook read (17-03) with drafts as NOT_SUBMITTED (`lms-tutor-workspace` test); class page Students section and roster grouped "Not done" first (`tutor-workspace.spec.ts`, both themes) | TRUE |
| SC2 | The gradebook lists every Student by homework and test | Columns in module order and one cell per Student (`lms-tutor-workspace`); gradebook table with sticky Student column, inventory gate at 320/375/768/1440 (`tutor-workspace.spec.ts`) | TRUE |
| SC3 | The queue sorts oldest first and filters by homework | Item 3 (`lms-tutor-queue-filters`: views, totals equal counts, homework/Student filters, four sorts, 404 outside scope, Student 400); web filters and default oldest-first (`marking-queue.test.tsx`, `tutor-marking.spec.ts`) | TRUE |
| SC4 | "Publish and next" opens the next item | Second action in the publish dialog with queue context; next item read fresh from the same queue (17-07); unit and typecheck; not driven end to end against a live queue (fixture queue covers publish only) | TRUE (code path, no live E2E) |
| SC5 | A published mark can be amended without re-marking, and the Student sees the change | `lms-writing-amend` (versions 2 and 3, note, AMENDED audit with previous values, refusals, Reset clears); Student "Updated by your Tutor" (`tutor-model.test.ts`, released-feedback view) | TRUE |
| SC6 | Insights shows the test name, a distribution and the most-missed questions | Item 4 (`lms-tutor-workspace`: bins, unanswered vs incorrect, empty test); named heading, distribution with table, Students lowest first, questions (`tutor-workspace.spec.ts`, both themes) | TRUE |
| SC7 | Tutor Analyst still can't open Tutor One's classes | Every new read refuses Tutor Analyst (`lms-tutor-workspace`, `lms-tutor-queue-filters`, `lms-writing-amend`, authorization matrix rows); pages answer 404 (`tutor-workspace.spec.ts`) | TRUE |

Requirement checks: TUT-14 (materials, announcements and homework linked for Tutors; Tutor homework page; `role-correct-journeys.spec.ts`, `tutor-workspace.spec.ts`) and TUT-09's Student page across shared classes (`lms-tutor-workspace`, `tutor-workspace.spec.ts`): TRUE.

## Checks run

- **Contract checker:** `node --test scripts/lms/check-phase4-contract.test.mjs` 117/117; `check-phase4-contract.mjs --complete` verified with Phase 17 items A, 3, 5, 1, 2, 4.
- **Backend selection** (build steps kept): new `lms-tutor-queue-filters`, `lms-tutor-workspace`, `lms-writing-amend`; `lms-writing-queue`, `lms-endpoints-writing-tutor`, `lms-endpoints-writing-student`, `lms-endpoints-contract`, `served-operations`, `lms-authorization-matrix`, `authorization-matrix`, `contract-catalogue`, `catalogue-reseed`, `lms-record-scope`, `lms-release-projection`, `lms-domain-model`, `lms-schema-sync-probe`, `lms-domain-boot`, `lms-domain-seeds`, `lms-endpoints-academic`, `lms-endpoints-progress`, `lms-endpoints-concurrency`, `lms-transport-contract`. First run 1,176 passed / 33 failed (pinned counts, scopes and allowlists, plus three pre-existing); after updating the pinned tests for the approved additions and the fixes, the failed files re-ran: only the three pre-existing failures remain (listed in gaps). Five PostgreSQL-only cases skipped (no PostgreSQL gate on this host); skips are not passes.
- **API checks:** `pnpm --dir apps/lms api:check` clean; CSRM declaration regenerated (LMS paths and schemas only) and committed, `pnpm --dir apps/csrm typecheck` clean.
- **LMS web:** typecheck and lint clean (0 style violations); whole unit suite 1,696 + 82 new (Tutor model) passed.
- **E2E, EdBright:** Student writing (`phase16-writing`, `writing-release`, `writing`) with `tutor-workspace` after the fixes: 94/94; `tutor-workspace` 12/12; `tutor-marking`, `tutor-tests`, `tutor-accessibility`, `role-correct-journeys` green except the pre-existing release-gate test. **BProton:** the same five specs, 182 passed, 2 failed (the same pre-existing test, desktop and mobile).

## Not run in full

Full backend, CSRM unit and E2E, whole LMS E2E, real-backend journeys and the CSRM Phase 8 performance spec (no measured CSRM path changed). They run at the v2.0 milestone audit.
