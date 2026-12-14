# 18-01 Summary — Role navigation and the account menu

**Status:** complete (edbright; bproton runs in the 18-05 union).
**Requirements:** NAV-01, NAV-02 (navigation half). **Success criterion:** SC3.

## What changed

- `apps/lms/src/features/access/route-registry.ts`: `navigationFor` returns role entries (Student: Home, To do, Results, My classes, Practice, Progress; Tutor: Home, Marking, Classes, Students, Tests; union for a person with both roles, Home and the class entry once). `currentHref` picks the one current entry by precedence, so Tutor test pages belong to Tests when it is shown and to the class list otherwise. The capability registry (`routeRegistry`) is unchanged, so every page's own server check is untouched (D-25).
- `apps/lms/src/components/shell/*`: grouped navigation (Work, Learn, Teach labels; one `nav` landmark), and Profile as the first account-menu item when the profile capability is held. The account control stays in the top bar at every width (UI18-04, revised at execution).
- Sentence case: "My Classes" became "My classes" in the page title, breadcrumbs and specs (LUAT-029). Catalogue function names and menu paths are unchanged.

## Checks

- `pnpm --dir apps/lms typecheck`, `lint`: pass.
- Whole LMS unit suite (shell files changed): 107 files, 1,732 tests, pass. `navigation.test.ts` rewritten for role navigation and the current-entry table.
- E2E (edbright, both projects), 11 specs that assert navigation: 386 passed, 6 skipped (the specs' own viewport and screenshot skips), 4 failed. All four were stale assertions that predate this phase, found because the specs were selected: `navigation-polish.spec.ts` expected an announcement trail starting "My Classes" (Phase 16 16-13 made it "Announcements"), and `shell-journey.spec.ts` expected "Class unavailable" for a refused class (Phase 15 QA-06 made it the uniform 404). Both assertions updated to the shipped behaviour and re-run (see the re-run line below).
- Re-run of the two corrected specs (`navigation-polish`, `shell-journey`): 16 passed, 2 skipped (viewport-specific), 0 failed.
- `shell.spec.ts` (development auth mode, `LMS_API_BASE_URL=http://127.0.0.1:3904/api`): 54 passed, 1 skipped, 13 failed. Every navigation test passes (role entries, account menu with Profile then Sign out, drawer focus, membership states, Tutor/Student union). The 13 failures are refusal and recovery assertions on pages this plan does not change (`/classes/[classId]`, `/profile`, the classes 403/404 faults, a module body on phones). They expect "Class unavailable", "Access unavailable" and a Sign out button where Phase 15 (QA-06) now answers the uniform 404, and a module description that Phase 16 (STU-25) collapses on phones. This development-mode spec was not in Phase 15 to 17's selections. **Open, pre-existing, not caused by Phase 18**; recorded for the milestone's full run.
