---
phase: 18-role-navigation-and-dashboards
status: passed
scope: targeted validation
verified: 2026-11-28
requirements: [NAV-01, NAV-02, NAV-03, NAV-04]
---

# Phase 18 — Verification

Targeted validation per `SingleAgentPrompt.md`, "Validation scope". **This is not a full gate.**

## Change set

`git diff a2e230fc..HEAD`: 70 files, all under `apps/lms` and this phase directory (commits `d97b157a` 18-01, `ca0bd82b` 18-02..18-04). No change to `apps/backend`, `packages/`, `docs/references/`, the catalogue, any content type or grant.

## Success criteria

| SC | Result | Evidence |
|---|---|---|
| 1. A Student reaches any due item, result or class in one click from Home | TRUE (as P18-09/P18-10 define it) | `phase18-student-home.spec.ts` "SC1": every Overdue and This week item from To do is on Home with one link; every current class card links; Came back shows the newest results and "All results" opens every result. Later items are one link away ("{n} more due later"). |
| 2. A Tutor reaches a Student page in two clicks | TRUE | `tutor-workspace.spec.ts` "SC2" (Home → Students → Student page); Students to follow up links straight to the Student page (one click). |
| 3. Profile lives in the account menu | TRUE | Navigation has no Profile entry (`navigation.test.ts`, `shell.spec.ts`, `phase18-student-home.spec.ts`); the account menu's first item is Profile (`shell.spec.ts` keyboard test). |
| 4. Home never hides a whole item type | TRUE | Separate, separately failing sections (Next class, Due this week, Came back, News, Your classes; Tutor: Today, Marking, Students to follow up); `dashboard-view.test.tsx` shows nine due items uncapped and News in its own section. |
| 5. Axe passes and nothing overflows at 320–1440 in both themes | TRUE for the touched routes | `inventoryGate` (axe WCAG 2.2 AA, overflow, 24 px targets, 44 px fields at 320, 375, 768, 1440) on `/dashboard`, `/results`, `/classes`, `/todo` and every Student route (student-accessibility), Tutor Home, `/students`, `/teaching/tests` (tutor-workspace), in edbright and bproton. |

Requirement checks: NAV-03 past-term classes are hidden on Home and labelled "Past term" on My classes (`classes-service.test.ts`, `classes-view.test.tsx`, `dashboard-view.test.tsx`). NAV-04 To mark, Ready to publish and Students to follow up: `tutor-workspace.spec.ts` NAV-04.

**Limit (recorded, not over-claimed):** NAV-04's "today's sessions" is met as today's classes by each class's usual day (P18-12, P18-17); Phase 19 switches the source to dated sessions.

## Checks run

| Check | Result |
|---|---|
| `pnpm --dir apps/lms typecheck`, `lint` (whole package) | pass |
| LMS unit suite (whole; shell files changed) | 110 files, 1,770 tests, pass |
| E2E union, edbright, desktop and mobile projects (19 specs: navigation, Home, Results, Students, Tests, Student and Tutor accessibility matrices, refusal, states, journeys that assert navigation) | 670 passed, 28 skipped (the specs' own viewport, theme and evidence skips), 0 failed |
| E2E, bproton, desktop and mobile (10 specs carrying the axe and inventory gates: phase18-student-home, tutor-workspace, dashboard-lists, student-accessibility, tutor-accessibility, shell-journey, navigation-polish, states, accessibility, responsive) | 308 passed, 26 skipped, 0 failed |
| `shell.spec.ts` (development auth mode), edbright | 54 passed, 13 failed: every navigation test passes; the 13 are pre-existing refusal/recovery assertions on pages Phase 18 does not change (18-01-SUMMARY). Open. |
| Browser screenshots at 375 and 1440 (Student Home, Results, My classes, navigation; Tutor Home, Students, Tests, navigation), with a console-error assertion | captured, no console errors |
| Phase code review | 0 Critical, 8 Warning, 5 Info; WR-01..07 fixed, WR-08 and Info recorded (`18-REVIEW.md`) |

## Not run (and why)

- Backend tests, authorization matrix, served operations: no backend change.
- CSRM typecheck, unit, E2E, `api:check`: no shared package or contract change.
- CSRM Phase 8 performance spec: no measured backend path changed.
- The whole LMS E2E suite and the real-Strapi journeys: outside the change set's reach; the milestone close runs them.
