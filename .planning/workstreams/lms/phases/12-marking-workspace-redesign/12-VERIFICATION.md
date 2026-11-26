---
phase: 12-marking-workspace-redesign
verified: 2026-11-26
status: passed
final_code_commit: acb22af4
change_set: add5bc98^..acb22af4
scope: targeted (SingleAgentPrompt.md "Validation scope"; P12-19)
gaps:
  - "Physical browser zoom and a physical on-screen keyboard were not exercised: 400% zoom is emulated as the equivalent 320×256 CSS viewport, 200% text as a 200% root font size, and keyboard occlusion as WCAG 2.4.11 checks on Tab focus (browser-emulation limit)."
  - "Full-page screenshots draw the sticky bar where the viewport ended during capture (Playwright full-page artifact); viewport captures are the evidence for bar placement."
  - "Not run in full: backend suite, CSRM suites, the whole LMS E2E suite, real-backend and performance specs. None is reached by this change set."
---

# Phase 12 Verification — Marking workspace redesign

## Change set

`git diff --name-only add5bc98^..acb22af4` outside `.planning`: 22 files, all in `apps/lms`:

- `src/features/marking/` (the workspace, its split components, layout, action bar, rubric, presentation selectors and their tests)
- `src/components/ui/tabs.tsx` and its test
- `src/app/globals.css` (workspace-scoped rules only)
- `e2e/tutor-marking.spec.ts`, `e2e/tutor-accessibility.spec.ts`

No change to `apps/backend`, `docs/references/specification.json`, any `packages/*`, `apps/csrm` or the shared lint guard (`scripts/lms/check-semantic-styles.mjs`, `packages/eslint-config`). So no backend test, served-operations or authorization-matrix test, API check or CSRM check is reached. No dependency was added.

## Success criteria (ROADMAP.md, Phase 12)

| # | Criterion | Result | Evidence |
|---|---|---|---|
| 1 | At 375px a Tutor saves and publishes without scrolling to find the actions, and sees the essay on demand through Essay, Marking and AI tabs | TRUE | `sc1: at 375 the bar is in reach on every tab…`: Save, Review and publish and Reset are inside the viewport (measured in the page, no auto-scroll) on load, on each tab and after the rubric; the essay shows on the Essay tab; an incomplete save, then a complete zero, then publish through the confirmation. `sc1: focus and caret stay above the bar…` (WCAG 2.4.11). Both themes. |
| 2 | On desktop the essay column stays in view while the Tutor works through rubric and feedback, and AI suggestions sit next to Feedback | TRUE | `sc2: at 1440 the essay stays in view…`: suggestions to the right of Feedback on its row; at the end of a long document the essay sits between the topbar and the bar (fixed in 12-05, it slid 8px under the topbar before); the long essay keyboard-scrolls and Tab leaves it; one tree either side of 1279/1280. `sc2: a short essay keeps its natural height`. Screenshots `screenshots-after/*desktop*`. |
| 3 | One sticky action bar with Save, Review and publish and Reset; blocked publish shows its reason inline and stays focusable; one status line; the unsaved warning in the bar | TRUE | `sc3: blocked publish stays focusable…`: `aria-describedby` reason, Enter, Space, pointer and programmatic activation open nothing; reason updates through each gate; the warning stays during a save and after a late acknowledgement with later typing; one status line. `expectSingleWorkspace` asserts one bar, form, essay and suggestions region and no duplicate ids at 375, 1279, 1280 and 1440. Unit: `marking-action-bar.test.tsx`, `marking-presentation.test.ts`. |
| 4 | AI suggestions never publish, release or change a mark on their own; publish is the only release; the existing release-gate and advisory tests pass | TRUE | Gate B keeps every existing journey green, including `publish/reset release gate: Student HTML and RSC contain no pre-release or post-reset marks`, both `publish and reset … no duplicate transition` cases, `suggestion: explicit request polls safe status, then adopt locally…`, `poll: Pause updates…` and `suggestion: unavailable request…`. New: `sc4` settle across tab and width changes (one write, no release), access loss from Essay and AI, correction adoption with cancel and Undo (0 writes, 0 publish). Unit: the four core marking files unchanged in their release and advisory assertions. |

## Checks run (final implementation)

| Check | Command | Result |
|---|---|---|
| LMS typecheck | `pnpm --dir apps/lms typecheck` | clean |
| LMS lint (with the shared semantic-style guard) | `pnpm --dir apps/lms lint` | 0 violations |
| Unit gate U | `pnpm --dir apps/lms exec vitest run src/features/marking src/components/ui/tabs.test.tsx` | 16 files, 489 passed |
| Browser gate B, EdBright | `IDAMBOX_LMS_THEME=edbright LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1 pnpm --dir apps/lms exec playwright test e2e/tutor-marking.spec.ts e2e/tutor-accessibility.spec.ts --project desktop --project mobile` | 88 passed, 8 project-scoped skips |
| Browser gate B, BProton | same with `IDAMBOX_LMS_THEME=bproton` | 88 passed, 8 project-scoped skips |
| After review fix R-01 | U, then `-g "refused\|expired\|recovery\|a11y: workspace states\|screenshots"` in both themes | 489 passed; 17 passed + 3 project-scoped skips per theme |

Project-scoped skips are viewport-specific tests that run in the one project that has that viewport (or that set every width themselves); each ran and passed in its project in both themes. No test was skipped for a missing environment.

Accessibility: axe reports zero violations, with normal-mode contrast on, for ready (each panel below 1280), dirty, publish confirmation, published (each panel) and recovery at 375, 768, 1279 and 1440, and in the existing walk at 375/768/1024/1280/1440 for each panel, in both themes. Rendered 44px targets are asserted for the bar buttons, the tabs and the rubric rows. Forced colours keep a visible focus outline and a visible boundary on the selected tab and radio; reduced motion leaves no running animation. Only the existing forced-colours contrast exception remains.

## Visual evidence

- Before: `screenshots-before/` (initial viewport, initial full page, unsaved viewport; 375×812 and 1440×900; both themes).
- After: `screenshots-after/`, the same three states plus ready, AI-ready, publish confirmation, published and recovery, in both themes and both projects (32 images). Compared with the before set: the introductory warning paragraph is gone and one status line with an icon sits under the title; the essay is a sticky column at 1440 and a tab below 1280; one bar holds Save, Review and publish (with its reason) and Reset in every state; in recovery the protected essay and prompt are gone and the bar stays with the access reason.

## Not run in full

Backend suite, CSRM unit and E2E suites, the whole LMS unit and E2E suites, LMS real-backend specs and the performance spec. The change set reaches none of them (UI-only, `apps/lms/src/features/marking`, the app-local Tabs primitive and workspace-scoped CSS). This is a targeted pass, not a full gate. The v1.1 milestone audit runs the LMS suites the milestone touched in full.
