# Phase 14: Plan set

Five plans, run in sequence. Requirements UIX-13, UIX-14, UIX-15, UIX-16 and UIX-18; success criteria SC1 to SC5. Decisions P14-01 to P14-08 in `14-CONTEXT.md` are binding. Paths are relative to `apps/lms/` unless they start at the repository root.

This phase makes no change to `apps/backend`, the contract, CSRM or a shared package, so no backend or CSRM tests run (Validation scope, "What changed"). The semantic-style guard scans both applications through `apps/lms`'s `lint` script, and its rules do not change.

| Plan | Requirement | Deliverable | Dependency |
|---|---|---|---|
| 14-01 | UIX-13 | The drawer below 1024px; general Breadcrumb in PageHeader on every detail route | Phases 11–13 |
| 14-02 | UIX-14 | Compact PDF toolbar, Page text disclosure, one refresh action | 14-01 (material page header) |
| 14-03 | UIX-15 | Voice guide in `docs/guides/`; copy pass; local times | 14-01 |
| 14-04 | UIX-16 | Class card single title link; 24px inline targets; the `e2e/inventory-gate.ts` gate at 320/375/768/1440, called by each route's covering spec, in both themes | 14-01..14-03 |
| 14-05 | UIX-18, SC4, SC5 | ADR 0012; targeted E2E; browser check; screenshots; re-run UI review; verification | 14-04 |

## Verification contracts

**Unit gate U** runs `pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint` and `pnpm --dir apps/lms exec vitest related --run <changed source files>`, together with each plan's new test files.

**Browser gate B (14-05)** runs the E2E specs that drive the changed shell, header, viewer and copy. It runs in both themes (`IDAMBOX_LMS_THEME`), in the desktop and mobile projects, with `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`.
- **Selection, from the change set:** `inventory-gate` (new), `shell`, `shell-journey`, `responsive`, `accessibility`, `student-accessibility`, `tutor-accessibility`, `private-media` (PDF), `content-recovery`, `role-correct-journeys`, `writing`, `writing-release`, `tutor-marking`, `tutor-tests`, `progress`, `announcements`, `online-test-result`, `dashboard-lists`, `public-frame`, `exam-link` and `states`.
- **Before the run:** stop any dev server started by hand.

## 14-01 — Navigation and breadcrumbs

**Files:**
- **Shell:** `src/app/globals.css` (shell media queries) and `src/components/shell/mobile-navigation.tsx` (`matchMedia` and the menu button class).
- **Breadcrumb:** `src/components/ui/breadcrumb.tsx`, with a new test `breadcrumb.test.tsx`.
- **Detail pages:** the detail pages and views named in P14-02.
- **E2E width checks:** the E2E helpers and specs whose drawer checks use `< 768`.

**Tasks:** P14-01 and P14-02.

**Verify:** gate U. The breadcrumb test covers the default trail, a custom trail, `aria-current` and the raw-anchor option.

## 14-02 — PDF viewer

**Files:** `src/features/media/pdf-viewer.tsx`, `pdf-viewer.test.tsx`, `src/app/(protected)/materials/[materialId]/page.tsx` and `src/app/globals.css` (toolbar rules).

**Tasks:** P14-03.

**Verify:** gate U, plus `pdf-viewer.test.tsx`, updated for the renamed controls and the disclosure.

## 14-03 — Copy pass

**Files:** a new `docs/guides/lms-voice-guide.md`, plus the copy and date sites listed in P14-04 and their tests.

**Tasks:** P14-04. A test (`src/lib/copy-guard.test.ts`) greps `src/**/*.tsx` and the feature services for the banned terms in rendered strings: Keycloak, "best effort", "authorization service", "Saved state", "Session name" and "first 25". It allows code comments and identifiers.

**Verify:** gate U.

## 14-04 — Targets and the inventory gate

**Files:** `src/features/classes/class-card.tsx`, `src/app/globals.css`, the new `e2e/inventory-gate.ts`, the covering specs (`student-accessibility`, `tutor-accessibility`, `tutor-tests`, `public-frame`) and `e2e/route-inventory.test.ts`.

**Tasks:** P14-05 and P14-06.

**Verify:** gate U, then the inventory gate in both themes.

## 14-05 — ADR, evidence and review

**Tasks:**
1. Write `docs/adr/0012-lms-stays-light-only.md` (P14-07).
2. Run gate B.
3. Check the shell, a class, a material, homework, marking and progress in the browser at 375, 768 and 1440 in both themes.
4. Take the after-screenshots into `screenshots-after/`.
5. Re-run the whole-app review into `14-UI-REVIEW.md` (P14-08).
6. Write `14-VERIFICATION.md` (the change set, the checks and why, the results, and the suites not run in full), `14-REVIEW.md` and `14-SUMMARY.md`.
7. Update `REQUIREMENTS.md`, `ROADMAP.md` and `STATE.md`.
