---
phase: 09-hardening-and-uat
plan: "07"
status: complete
completed: 2026-11-18
commits: [1358d9f5, eb50e002, a4b5b336]
requirements: [QA-05]
---

# 09-07 Summary: UI review and code review

**UI review** (`09-UI-REVIEW.md`): copywriting 3, visuals 3, color 3, typography 3, spacing 4, experience design 4 (20/24; Phase 5 was 16/24). No pillar is below 3. Fixes:
- Tutor-specific empty classes copy (`classesAudience`; unit test).
- Content placeholders instead of nav rows in the route loading state.
- `Alert` `tone`: warning for rate-limited waits and access refusals, error for load failures (unit test).
- Lucide pending icon on sign-in; spacing in the dashboard header.
- One guarded exit while a test runs (the plain return link renders only outside the player).

Two low copy and colour items remain as v2 polish (listed in the review). B-WR-07 (MathInput) has no live admin check; it joins the operator's Phase 8 UAT test 7.

**Code review** (`09-REVIEW.md`): critical 0, warning 0 open. Two warnings were found and fixed: early exam-link emails state the opening time; an assigned test cannot be deleted, with a message that names a real action. One info (IN-01) is noted.

## Validation (targeted)

| Check | Result |
|---|---|
| `apps/lms` typecheck, lint (0 style violations), full unit suite | pass; 1,313 tests before the new view test, 3 more in `classes-view.test.tsx` |
| Journey-mode sweep with screenshots, edbright and bproton | 352 passed in each, 0 skipped |
| `online-test-player`, `student-journey`, `student-accessibility` after the return-link change | 242 passed, 0 skipped |
| Backend `lms-exam-links`, `lms-authoring-admin-state`, `lms-assignments-admin` | 13 pass / 2 PostgreSQL skips; 16 pass |

The shell spec (development-identity mode) was not re-run here; it runs in the 09-08 milestone gate (`lms-e2e-shell`).
