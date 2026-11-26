# 12-01 Summary: pure format and split

Completed plan 12-01 only, under 12-CONTEXT.md and 12-UI-SPEC.md. No layout, copy, styling, readiness or workflow changes are included.

## Files and responsibilities

All source paths below are relative to `apps/lms/src/features/marking/`.

| File | Change |
| --- | --- |
| `marking-workspace.tsx` | Formatted imports and implementation; composes the extracted presentation through typed props. Retains every effect and dependency, ref, state owner, event callback, asynchronous operation, snapshot, epoch/in-flight guard, departure guard and the single poller. |
| `marking-header.tsx` | PageHeader and existing live status; separate MarkingMetadata export preserves student/publication metadata at its original DOM position. |
| `submitted-writing-panel.tsx` | Existing prompt disclosure, private image, essay heading/anchor and escaped essay. Initial-prompt choice and active scope remain coordinator inputs. |
| `reviewed-marking-form.tsx` | Existing form, feedback/correction labels, editors, counts, help, rubric composition and Save button. Submit and change handlers come from the coordinator. |
| `marking-rubric.tsx` | Existing native criterion radios, tier rows and score output; exports RubricSummary for recovery and dialogs. Tier-change behavior remains in the coordinator. |
| `marking-action-bar.tsx` | Existing Publication section only, with unchanged publish/reset controls and dirty message. It remains in its original position and is not sticky. |
| `marking-recovery-panel.tsx` | Read-only local recovery and copy feedback; separate MarkingComparison export preserves comparison/status actions at their original DOM position. |
| `marking-dialogs.tsx` | Departure and saved-snapshot publish/reset dialog markup. Open/close, focus, navigation and mutation callbacks remain in the coordinator. |

`feedback-controls.tsx` remains unchanged in its original position below publication. Save remains inside the form. Native disabled controls and native rubric inputs remain unchanged. Fragments preserve wrapper semantics and DOM ordering; ids, labels, accessible names, classes, refs and handler behavior are retained.

A source comparison after normalising formatting confirmed all 63 coordinator statements preceding its return are unchanged. No controller hook or layout component was introduced.

## Gate U

Environment for every pnpm invocation: `pnpm_config_verify_deps_before_run=false`.

| Check | Result |
| --- | --- |
| Original source: four unchanged core test files | PASS: 4 files, 64 tests |
| `pnpm --dir apps/lms typecheck` | PASS |
| `pnpm --dir apps/lms lint` | PASS: zero semantic style violations |
| `pnpm --dir apps/lms exec vitest run src/features/marking` | PASS: 11 files, 336 tests |

Final gate U was repeated after correcting an extracted status-text encoding issue; every command passed on the final source. Tests and assertions were not edited. No dependency or lockfile change was made.

## Browser evidence and execution boundary

The existing `screenshots-before/` contains 12 baseline images: initial viewport, initial full page and unsaved viewport for each combination of EdBright/BProton and desktop/mobile. No screenshots were changed or added.

Playwright and browser gate B were not run in this execution; the orchestrator owns that gate. Browser acceptance remains pending there.

No Git commands, commits, workstream selection, STATE/ROADMAP updates or later plans were performed. Changes are limited to the source files listed above and this summary.

## Orchestrator browser gate (2026-11-26)

`e2e/tutor-marking.spec.ts` and `e2e/tutor-accessibility.spec.ts`, unchanged, isolated OIDC journey fixture, desktop and mobile projects: EdBright 72 passed / 2 skipped (3.9 min), BProton 72 passed / 2 skipped (4.3 min). The two skips are the opt-in screenshot case, which runs only with `LMS_PHASE_SCREENSHOT_DIR`.
