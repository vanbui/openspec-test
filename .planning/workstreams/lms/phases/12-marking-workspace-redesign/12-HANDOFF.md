# Phase 12 handoff — 2026-11-26

## Why the session stopped

The delegated executor reached its usage limit during plan 12-04 (it reported a reset at about 12:16 local time). The token guardrail allows no new delegated run after that, so the orchestrator finished 12-04 itself, committed it and stopped before 12-05.

## What landed (all committed on the current branch)

| Commit | Content |
|---|---|
| `316a5a8a` | `12-UI-SPEC.md` (P12-01..P12-10) |
| `88e7247d` | `12-CONTEXT.md` (P12-11..P12-19) |
| `962f0c73` | `12-PLANS.md`, `screenshots-before/`, opt-in screenshot case in `tutor-marking.spec.ts` |
| `add5bc98` | 12-01 pure split (no behaviour change) |
| `99503eab` | 12-02 Tabs primitive, `workspaceStatus` and `publishBlockingReason` selectors |
| `a08296e7` | 12-03 desktop layout, sticky essay, one action bar, aria-disabled publish, header return link |
| `a6288db2` | 12-04 Essay / Marking / AI tabs below 1280px, RadioGroup rubric, growing textareas, scroll padding for the bar |

Each plan passed gate U and gate B (74/74 in both themes at 12-03 and 12-04). Details and every changed test expectation are in `12-0N-SUMMARY.md`.

## What 12-05 must do

Plan 12-05 in `12-PLANS.md`, plus these items found while gating 12-03 and 12-04:

1. **Publish reason while capabilities load.** `controls.publish` starts `false` until `readMarkingControls` resolves, so the bar briefly reads "Publishing is not available to you." on first render. Fail-closed is right, but the copy misleads. Pass `canPublish: undefined` until the controls read settles and give that state a neutral reason (for example "Checking publishing access…"), with a selector test.
2. **Focus not obscured at 375px.** The document's `scroll-padding-bottom` now reserves the bar, but Playwright's `fill` left the bottom of a focused textarea under the bar in the 375 capture. Add the SC3 check from the plan: after focusing Feedback, Correction and a rubric radio at 375, their bounding boxes end above the bar's top.
3. **Tall empty area below the content.** `.lms-marking-columns` pads by the bar height and the workspace has a viewport min-height, so short content shows a large blank region above the bar on mobile full-page captures. Check it against the UI-SPEC ("reserves the viewport remainder") and trim if it is more than the bar's clearance.
4. **Line endings.** The delegated executor writes CRLF on this host even when told not to; normalise to LF (`sed -i 's/\r$//'`) before every commit.
5. **Playwright and Radix.** Blocked `aria-disabled` controls need `dispatchEvent('click')`; radio arrow-key checks need the key held (`keyboard.down`/`up`), not `press`.
6. After-screenshots: rerun the opt-in case with `LMS_PHASE_SCREENSHOT_DIR` pointing at this directory's `screenshots-after/` in both themes, and add the ready, published, AI-ready and recovery states the plan names.

Then `12-VERIFICATION.md` (SC1–SC4, targeted validation per P12-19: no backend or CSRM suite, because neither changed), `/gsd-code-review 12 --ws lms`, and the REQUIREMENTS/ROADMAP/STATE updates.

## Standing gate

Phase 12 changes `apps/lms` only (and its tests). No backend, contract, shared package or CSRM file changed, so no backend or CSRM suite runs (D-21, targeted validation). `scripts/lms/check-semantic-styles.mjs` was not changed; LMS lint passes with 0 violations.

## Resolution (2026-11-26)

All six items were closed by 12-05; see `12-05-SUMMARY.md`. Phase 12 verified in `12-VERIFICATION.md`.
