# 12-05 Summary — Targeted browser additions and evidence

**Status:** complete 2026-11-26 (single-agent session).

## Delivered

### Handoff items from 12-03 / 12-04 (`12-HANDOFF.md`)

1. **Publish reason while capabilities load.** `marking-workspace.tsx` keeps `canPublish` `undefined` until the first `readMarkingControls` call settles (any outcome, including a rejected read) or a reauthorisation returns controls. `publishBlockingReason` maps `undefined` to "Checking publishing access…" and a settled `false` to "Publishing is not available to you.". The control stays blocked (`aria-disabled`, no review) in both states; every higher gate (expired/refused, uncertain, busy) still wins. Decision P12-20 below.
2. **Focus not obscured at 375px.** New browser check tabs through the whole Marking panel at 375 and asserts each focused control ends above the bar's top and below the topbar (a focusable container taller than that space, the tab panel itself, must be partly visible). Feedback, Correction and the rubric radio are all reached and pass. No code change was needed: the 12-04 document `scroll-padding-bottom` holds for keyboard focus; the 12-04 capture was Playwright `fill` scrolling, not focus.
3. **Tall empty area below the content.** `.lms-marking-columns` padded by the measured bar height + 16px, although the bar follows the columns in flow and needs no clearance at the end of the page. The padding is removed. The workspace's viewport min-height stays: the UI-SPEC requires the bar "in the first screen even with short content".
   - Found while doing this: at 1440 the sticky essay was pushed 8px under the 64px topbar at the end of the scroll (top 56px), with or without the padding, because a sticky item cannot leave its grid's content box and the bar rests a page-block above the viewport edge there. The essay's max-height now also subtracts `--lms-page-block`; the new SC2 check asserts the essay stays between the topbar and the bar at the end of the document.
4. Line endings: every file written here is LF (`git diff --check` clean; written with LF explicitly).
5. Playwright and Radix: blocked publish uses `dispatchEvent('click')` and an in-page `click()`; the existing arrow-key hold pattern is unchanged.
6. After-screenshots in `screenshots-after/` (see below).

### New browser coverage (`e2e/tutor-marking.spec.ts`)

| Test | Project | Covers |
|---|---|---|
| `sc1: at 375 the bar is in reach on every tab; save incomplete, then zero, review and publish` | mobile | SC1, SC4: actions inside the viewport (in-page `getBoundingClientRect`, no auto-scroll) on initial load, on Essay, AI and Marking, after the rubric; incomplete save keeps `finalScore` null and the rubric reason; zero saves and publishes only through the confirmation; 2 writes, 1 publish, 0 suggestion requests; one form/essay/suggestions/bar, no duplicate ids |
| `sc1: focus and caret stay above the bar at 375 while tabbing through Marking` | mobile | SC1 / WCAG 2.4.11 |
| `sc2: at 1440 the essay stays in view, scrolls on its own and suggestions sit beside Feedback` | desktop | SC2: suggestions right of Feedback on its row; essay between topbar and bar at the end of a long document; long essay keyboard-scrolls and Tab leaves it; 1279 tabs / 1280 no tabs with one tree each side and typing kept; no write |
| `sc2: a short essay keeps its natural height at 1440` | desktop | SC2 |
| `sc3: blocked publish stays focusable, explains itself and never opens review; the warning outlives a late save` | both | SC3: focusable, `aria-describedby`, Enter/Space/pointer/programmatic activation open nothing; reason updates through save-before-publish → wait → save-before-publish → rubric; dirty warning in the bar during the save and after a late acknowledgement with later typing; one status line; no publish |
| `sc4: a save that settles across tab and width changes keeps typing, one write and no release` | both | SC4: tabs (mobile) or 1440→375→1440 (desktop) while a save is pending |
| `sc4: refused on the Essay tab …`, `sc4: expired on the AI tab …` | mobile | Access loss from a non-Marking tab masks essay, prompt and suggestions, keeps the local draft and the bar with the access reason |
| `sc4: correction adoption, cancelled replacement and Undo stay local and unsaved` | both | The third adoption target (feedback and rubric were already covered), cancel keeps AI selected and focus on the opener, replace focuses Correction, Undo restores; 0 writes, 0 publish |
| `a11y: workspace states at 375, 768, 1279 and 1440 scan every panel with 44px targets` | desktop (sets each width) | axe and reflow for ready (each panel below 1280), dirty, publish confirmation, published (each panel) and recovery; rendered 44px targets for bar buttons, tabs and rubric rows |
| `a11y: 400% zoom and 200% text keep the bar reachable; forced colours mark the selected tab and radio` | desktop | 400% emulated as the equivalent 320×256 CSS viewport (bar becomes its own scroll area; every action focusable inside the viewport); 200% root text at 375 reflows with all actions visible; forced colours keep a visible boundary on the selected tab and radio; no running animation under reduced motion |

The existing accessibility walk in `tutor-accessibility.spec.ts` already scans Essay, AI and Marking at 375/768/1024/1280/1440 and the 320px/200%/forced-colours case; it is unchanged.

The opt-in screenshot case now also captures ready, AI-ready, publish confirmation, published and recovery states.

## Changed test expectations

- `marking-presentation.test.ts`: an unconfirmed (`undefined`) capability reads "Checking publishing access…" instead of "Publishing is not available to you." (still blocking). New cases: higher gates still win while pending; status never reads ready while pending.
- `marking-workspace.test.tsx`: two new cases (pending then settled denial; rejected read settles to denial).
- No existing assertion was removed or weakened.

## Decisions

- **P12-20 (refines the UI-SPEC "Capability not confirmed / denied" row):** while the controls read is in flight the reason is "Checking publishing access…"; once it settles without the capability, or the read fails, it is "Publishing is not available to you.". Publish stays blocked in both. Reason: the denial copy on first render was untrue for permitted Tutors (12-03 gating finding).
- **P12-21 (review finding R-01):** in masked recovery (access refused or expired) the bar's dirty warning reads "Unsaved changes. Copy them before closing or reloading.", because Save cannot run there. All other states keep the UI-SPEC copy.
- **400% zoom emulation:** CSS `zoom` does not change the media-query viewport the way browser zoom does, so 400% is tested as the equivalent CSS viewport. Physical browser zoom and a physical on-screen keyboard were not exercised (browser-emulation limit).

## Gates

- U (final tree, `acb22af4`): `pnpm --dir apps/lms typecheck` clean; `lint` 0 violations; Vitest `src/features/marking` + `src/components/ui/tabs.test.tsx` 16 files, 489 passed.
- B (at `eaa69a5d`; isolated OIDC journey fixture, `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1`, no real-backend variables, fresh build per theme, `LMS_PHASE_SCREENSHOT_DIR` set; `tutor-marking.spec.ts` + `tutor-accessibility.spec.ts`, desktop and mobile projects): EdBright 88 passed / 8 skipped, BProton 88 passed / 8 skipped. The 8 skips per theme are the project-scoped new tests, each of which ran in its own project (sc1 ×2 and sc4 access-loss ×2 on mobile; sc2 ×2 and both state-matrix a11y tests on desktop). No failure, no retry.
- After the R-01 fix: U again (489 passed) and the tests it reaches, `-g "refused|expired|recovery|a11y: workspace states|screenshots"`, in both themes: 17 passed / 3 project-scoped skips each. The recovery screenshots were re-captured.

## Commits

- `a6b4e5b0` fix(lms): neutral publish reason while access loads; essay and bar geometry
- `eaa69a5d` test(lms): SC1–SC4 journeys, state a11y matrix and after-screenshot states
- `acb22af4` fix(lms): recovery warning points at Copy when Save cannot run (review R-01)
