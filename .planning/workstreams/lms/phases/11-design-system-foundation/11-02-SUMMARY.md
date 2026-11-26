---
phase: 11-design-system-foundation
plan: 11-02
status: complete
completed: 2026-11-25
commit: 08f4429d
requirements: [UIX-04, UIX-05]
---

# 11-02 Summary — PageHeader and typography

**Delivered**
- 31 files render their h1 through `PageHeader`: 30 changed by a scripted transform and `result-view.tsx` by hand. Ids (`sign-in-title`, `enrol-title`, `fallback-title`, `exam-state-title`), `tabIndex={-1}` focus targets and the marking workspace's focus ref are kept. `grep -rn "<h1" apps/lms/src --include=*.tsx` (excluding tests) now finds only `components/page/page-header.tsx`.
- The marking queue and workspace titles (`text-2xl font-semibold` / `text-xl font-medium`) now use `.lms-page-title` and `.lms-section-title`, like every other page (C-02).
- `font-semibold` becomes `font-medium` in 14 files; raw `text-sm` becomes `lms-metadata`; `text-xl`/`text-2xl` headings become `lms-section-title` (C-01). No raw size or heavy weight utility remains in `apps/lms/src`.
- `.lms-sign-in-note`, `.lms-enrol-note` and `.lms-enrol-error` use `--lms-metadata-size` and `--lms-compact-leading` instead of 12px and 14px (C-08).
- Headings lose their trailing full stop ("Test insights unavailable"); the unit test and `e2e/tutor-tests.spec.ts` were updated to match.

**Not done in this plan:** `DescriptionList` replaces the one `.lms-definition-list` user (profile) in 11-04, together with that view's state work. The dashboard's lead still sits beside `PageHeader` instead of in its `lead` prop; it moves with Phase 13's dashboard redesign.

**Validation (targeted; change set `981e27c2..08f4429d`, `apps/lms` only)**
- typecheck: pass; lint: pass, 0 violations, CSRM result unchanged.
- LMS unit suite: 83 files, 1361 tests pass. The whole suite ran because the h1 change reaches most feature views.
- E2E selection: public-frame, role-correct-journeys, states, tutor-tests, accessibility, content-recovery, exam-link, writing, student-accessibility, tutor-marking, practice, progress, online-test-player, online-test-result. Run with `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`, the other fixture variables unset:
  - BProton, desktop: 307 passed (13.4 min).
  - EdBright, desktop and mobile: 616 passed (23.8 min).
- `e2e/enrol.spec.ts` (enrol fixture mode, `LMS_E2E_ENROL_FIXTURE=1`, desktop): 6 passed in each theme.
- Not run: the real-backend specs, and the backend and CSRM suites (neither package changed).
