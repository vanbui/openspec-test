---
phase: 10-role-correct-journeys-and-error-recovery
status: passed
gaps: 2 recorded and accepted (gap 1: global-error has no browser test; gap 2: EdBright 320px target size on the empty class page, moved to Phase 14 UIX-16)
verified: 2026-11-25
---

# Phase 10 verification

## Success criteria

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | A Tutor and a Student each open every module item on their own class page and land on a page meant for their role, with no Tutor dead-end wording | TRUE | `e2e/role-correct-journeys.spec.ts`: Student One, Student Two, Tutor One and Tutor Analyst, on both module pages. Every link is clicked and its route checked, and every Tutor note is asserted as plain text. Tutors make no Student material or announcement list reads. The Tutor Profile has no learner wording and no `me/profile` read. Passes in EdBright and BProton. |
| 2 | Tutor access to materials and announcements is decided and visible, with no futile Retry | TRUE | Operator-accepted ruling (STATE, 2026-11-25): labelled non-links. Direct Tutor URLs get "opens for Students" with Return to class, or Open marking for homework (`e2e/content-recovery.spec.ts`). |
| 3 | Branded root not-found and global-error | TRUE, with gap 1 | not-found: `e2e/public-frame.spec.ts` checks HTTP 404, the frame, the way back and the absence of framework text. global-error: build, typecheck and review only (gap 1). |
| 4 | Exam link states; missing-context URLs say "Open this from your class"; Retry only for transient failures | TRUE under the accepted P10-14 reading | Exam links: a malformed link shows "not valid" with no request. Every well-formed unusable link shows one neutral state that names the possible causes. During the visit, "Test submitted" and "closed to changes" stay distinct. Missing context and Retry: `e2e/content-recovery.spec.ts` (503 and 500 show Retry; 403 and 404 do not). |
| 5 | Sign-in, enrol, exam, not-found and global-error share PublicFrame, with the lockup and a working skip link | TRUE, with gap 1 | `e2e/public-frame.spec.ts` at 375/768/1440 in both themes; `public-frame.test.tsx`. Pages checked in the browser at 375 and 1440 (BProton development build). |

## Targeted validation

Change set: `git diff --name-only 5c34fd64..HEAD -- apps` lists `apps/lms` only. It also includes the client regeneration `508d582c`, which was committed outside this phase's work (see "Note").

| Check | Result |
|---|---|
| `pnpm --dir apps/lms typecheck` | pass at HEAD, including `508d582c` |
| `pnpm --dir apps/lms lint` (the shared semantic-style scan of both apps) | pass, 0 violations; CSRM result unchanged |
| LMS unit suite (`vitest run`) | 80 files, 1348 tests pass |
| `e2e/route-inventory.test.ts` | pass |
| Journey specs with `--project desktop`: public-frame, role-correct-journeys, content-recovery, accessibility, exam-link, student-accessibility, states, writing, tutor-tests | BProton: 189/189 pass. EdBright: 188/189, one failure (gap 2) |
| `e2e/enrol.spec.ts` (enrol mode) | 6/6 pass in both themes |
| `e2e/auth.spec.ts` (auth mode) | 1 pass; 5 skipped by design, because the cells that need a session run in the other specs |

The new specs loop through 375, 768 and 1440 inside the desktop project, so the mobile project was not run separately.

The following were not run, because nothing in the change set reaches them: backend tests, the authorization matrix, the CSRM typecheck, unit and E2E tests, and the performance specs. No shared package, backend, contract or lint tooling changed.

The last CSS change, which narrows the terminal exam card to form width, was checked in the browser but not re-run through the specs.

## Gaps

1. **global-error has no browser test.** No test triggers a root-layout failure in a production build. The component is self-contained, with its own document and theme, and it builds and typechecks.
2. **EdBright at 320px on the empty class page** (`student-accessibility.spec.ts:94`). Axe reports target-size and target-offset between the mobile Menu button and the breadcrumb's "My Classes" link. This phase did not change either element or its CSS, and BProton passes. The milestone audit rendered BProton only, so this is an existing EdBright issue. It belongs to Phase 14 (UIX-16 target sizes and the 320px gate) and is recorded there.

## Note

`508d582c` (20:52) regenerated `apps/lms/src/lib/api/generated/schema.d.ts` from the specification. It was committed outside this phase's work, and the phase's typecheck and unit suite pass with it.
