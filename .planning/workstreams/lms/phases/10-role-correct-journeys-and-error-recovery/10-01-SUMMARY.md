---
phase: 10-role-correct-journeys-and-error-recovery
plan: "01"
status: complete
requirements: ["UIX-01", "UIX-02"]
commits: ["12ccd232"]
---

# 10-01 summary: role-correct class items and Tutor Profile

**Status: complete.** Browser checks ran at the end of the phase (see `10-VERIFICATION.md`).

## What changed

- `features/classes/classes-service.ts`: module resources are a typed `ModuleResource` (`link` with `href`, or `note` with an explanation), with stable `type:documentId` keys, so items with the same title stay separate. A viewer who holds the Marking capability and has no Student enrolment (`studentContent: false`) gets materials as "Students open this from the class page." and writing homework as "Student homework. Review submissions from Marking." Tests keep their Tutor preview and insights links. Recordings and homework videos stay links, because the backend admits linked Tutors to them (`apps/backend/src/lms/media/playback.ts`).
- `features/classes/class-detail-view.tsx`: renders notes as plain text (`data-resource-note`), with no link, button or focus stop.
- `app/(protected)/classes/[classId]/page.tsx`: for such a Tutor, the class page skips the Student material and announcement sections and their reads.
- `features/profile/*`, `app/(protected)/profile/page.tsx`: `showsLearnerDetails` hides the learner section from a Tutor without Student enrolment, with no `me/profile` read, learner heading, loading text or retry. The skeleton says "Loading your profile".
- Tests: `classes-service.test.ts` (Tutor/Student resource kinds, duplicate titles, non-ASCII and markup-like titles, empty modules), `class-detail-view.test.tsx`, `profile-service.test.ts`, `profile-view.test.tsx`, and `e2e/role-correct-journeys.spec.ts` (all four fixed identities, both module pages, every link clicked, every note asserted, no Student list reads for Tutors, axe, overflow and screenshots at 375/768/1440).

## Validation (targeted)

Change set: `git diff --name-only 5c34fd64..12ccd232` (apps/lms only).

| Check | Result |
|---|---|
| `pnpm --dir apps/lms typecheck` | pass |
| `pnpm --dir apps/lms lint` (includes the shared semantic-style scan of both apps) | pass, 0 violations |
| `vitest related` on the changed sources | 10 files, 227 tests pass |
| `e2e/role-correct-journeys.spec.ts`, `e2e/tutor-tests.spec.ts` (journey mode, EdBright and BProton) | pass in both themes (phase run, `10-VERIFICATION.md`) |

Not reached and not run: the backend tests, the CSRM typecheck and tests (no shared package or backend changed), and the performance specs.

## Deviations

- Audience rule: Marking capability without Student enrolment, not "Tutor-first" (`10-PLAN-CHECK.md`, revision 3).
- Profile: a Tutor who is also an enrolled Student keeps learner details, because they are a learner.

## Follow-up found

The backend already has Tutor branches for materials and announcements (`apps/backend/src/lms/scope/operations.ts`: `tutor-material`, `tutor-announcements`). Tutor views of materials and announcements could therefore later be enabled in `apps/lms` alone, without a contract gap. This is recorded for the operator; it does not change the accepted UIX-02 ruling.
