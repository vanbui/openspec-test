# 12-04 Summary — Responsive tabs, rubric and focus

**Status:** complete 2026-11-26. The delegated run implemented the plan and its tests but stopped at its usage limit before its gate and this summary; the orchestrator finished the gate, fixed what it found and wrote this record.

## Delivered

- `marking-workspace-layout.tsx`: `MarkingWorkspaceLayout` is the Radix `Tabs` root (manual activation, controlled, default Marking) and a context with `mobile`, `selected` and `select(tab, focusTarget?)`. `MarkingTabList` renders Essay / Marking / AI only below 1280px; `MarkingPanel` wraps each region with `forceMount`, so the essay, the reviewed-marking fields, the one `FeedbackControls` and the one action bar are mounted once and never remount on a tab or breakpoint change. Below 1280px inactive panels carry `hidden`; at 1280px and above every panel shows and no tab semantics are rendered.
- `matchMedia('(width < 1280px)')` is read after mount; SSR and hydration render the desktop layout (decision: avoids a hydration mismatch; the tab list appears on the first layout effect on narrow screens). When the breakpoint shrinks, the panel holding focus becomes the selected tab; when it grows with focus in the tab list, focus moves to the selected panel.
- `MarkingWorkspace` wraps the coordinator (`MarkingWorkspaceContent`) in the layout provider, so `select()` works from adoption, error links and the "Show AI suggestions" button.
- Rubric: one `Field` group with legend and hint per criterion, Radix `RadioGroup` on the Phase 11 row contract, no default value, points and "Selected" text kept, adoption focus to the first radio of the group (`#rubric [role="radio"]`).
- Feedback and correction start at three lines and grow; `min-h-64` removed. "Show AI suggestions" sits beside the Feedback label below 1280px, selects AI and focuses its heading, and requests nothing. Field error links and adoption select Marking before focusing the target; a cancelled replacement stays on AI.
- New tests: `marking-workspace-layout.test.tsx`, `marking-rubric.test.tsx`, `marking-layout-test-utils.ts`, and a "responsive marking ownership and focus" block in `marking-workspace.test.tsx` (one essay, form, suggestion owner and bar during a delayed save across tab switches; no request on tab selection; access loss on Essay or AI removes protected content; adoption and cancellation focus for all three targets).

## Changed test expectations

- `marking-workspace.test.tsx`: native radio interactions now use the RadioGroup radios; the responsive block's tab helper uses `getByRole('tab', { name })` (the orchestrator removed an invalid `exact` option that failed typecheck).
- `e2e/tutor-marking.spec.ts` and `e2e/tutor-accessibility.spec.ts`: a `selectWorkspaceTab` helper selects Essay, Marking or AI first when the viewport is below 1280px; the accessibility walk scans each panel at each width. No value, request-count, release or advisory assertion was removed.
- `e2e/tutor-accessibility.spec.ts` arrow-key tier check: Radix moves focus after keydown (in a timer) and checks the item only while the arrow is still held. Playwright's `press` releases at once, so the check never fired (deterministic failure in both themes). The spec now holds ArrowDown, asserts the next radio has focus, then releases — what a real keypress does, and what the unit test already did.

## Orchestrator fixes after review

- The workspace's 44px rule for buttons stretched the 20px Radix radio (a `<button>`) into a tall pill. Radios are excluded; the whole row stays the 44px target.
- Below 1280px the bar placed Reset on its own row, making it about 280px tall at 375px and covering the Feedback field being typed into (WCAG 2.4.11). Save and Reset now share row 1, Review and publish is full-width row 2, the reason uses the metadata size and the bar's block padding is 8px.
- The below-1280 bar rules were written before the base bar rules in `globals.css`, so the base `display: flex` and padding always won and the mobile grid never applied. The base rules now precede the media query.
- The page, not the workspace, scrolls, so the measured bar height is also set as the document's `scroll-padding-bottom` (removed on unmount). A focused field or caret scrolls above the bar instead of under it (WCAG 2.4.11).
- Files written with CRLF line endings were normalised to LF.

## Gates

- U: `pnpm --dir apps/lms typecheck` clean; `lint` 0 violations; Vitest `src/features/marking` + `src/components/ui/tabs.test.tsx` 486 passed.
- B (orchestrator, after every fix above; isolated OIDC journey fixture, desktop 1440 and mobile 375 projects, `tutor-marking.spec.ts` + `tutor-accessibility.spec.ts` including the screenshot case): EdBright 74 passed, BProton 74 passed.
