# Phase 2 visual comparison: 02-08 token move

**Result: ACCEPTED WITH EXPLANATIONS by operator vanbui, 2026-10-23.** The zero-tolerance comparison does not pass. Every differing cell is explained below as either a seeded-date shift or rendering noise of at most one colour level. The operator chose to accept those explanations rather than block the token move. The manifest, the before set, masks and thresholds are unchanged.

## Runs

| Run | Mode | Captured (UTC) | Tree | Cells |
|---|---|---|---|---|
| `before-20261022T204343Z` | before (frozen) | 2026-10-22 20:43 | frozen inputs at `2e0b457b` | 36 |
| `after-20261023T095453Z` | after | 2026-10-23 09:54 | `472666ae` | 36 |
| `after-20261023T095919Z` | after (repeat, same tree) | 2026-10-23 09:59 | `472666ae` | 36 |

Command: `PHASE2_VISUAL_MODE=after PHASE2_VISUAL_BEFORE=before-20261022T204343Z PHASE2_VISUAL_RUN=<run> pnpm --dir apps/csrm exec playwright test e2e/phase2-visual.spec.ts --project=desktop`. All 36 cells were captured in each run (2.8 min). The spec's final `verifyAfter` refused on the first differing cell, as designed.

Input check: the after runs differ from the frozen inputs only in token inputs (`apps/csrm/app/globals.css`, `layout.tsx`, `global-error.tsx`, new `packages/design-tokens/*.css`) and the two reviewed exceptions in `apps/csrm/e2e/phase2-visual.exceptions.json` (`playwright.config.ts` credential environment from 02-07; the verifier's exception support).

Static proof: compiling `apps/csrm/app/globals.css` through `@tailwindcss/postcss` at the pre-02-08 tree and at `472666ae` gives byte-identical output apart from one selector, `:root` → `html[data-theme="bproton"]`, on the same element.

## Differing cells

19 of 36 cells are pixel-identical to the before set in both after runs. The other 17 (15 in the first after run, plus 2 that differ only in the repeat) are explained here.

### Seeded-date shift (6 cells)

`requestor-shell` 375 light/dark (57 px), `requestor-shell` 1440 light/dark (116 px), `analyst-shell` 1440 light/dark (245 px).

Each differing region is the glyph box of a date digit, and both after runs are identical to each other. The development seed places dates relative to the current UTC day. The before set was captured on 22 October UTC and the after sets on 23 October UTC, so "Submitted 48 days ago" became "49 days ago", "53" became "54", and "Target date · 22 Sep / 10 Oct / 29 Oct" became "23 Sep / 11 Oct / 30 Oct". Zoomed crops: `evidence/02-08-visual-crops/requestor-shell-1440-dates.png` and `analyst-shell-1440-dates.png` (before on the left, after on the right). The baseline's same-local-day safeguard (`02-VISUAL-BASELINE.md`) did not hold, because the seed follows UTC, not the local day.

### Rendering noise (11 cells)

Every differing pixel changes by at most one level in one or more channels. Every region lies on an anti-aliased edge: rounded-corner borders at the card edges (x = 16 and x = 358 at 375 px), the sidebar count pill, the development-role select's border, and table rule ends. Nothing is visible at 6× zoom.

| Cell | before vs after 1 | before vs after 2 | after 1 vs after 2 |
|---|---|---|---|
| form-375x812-light | 0 | 50 | 50 |
| detail-1440x900-light | 8 | 24 | 16 |
| detail-1440x900-dark | 24 | 8 | 16 |
| refusal-1440x900-light | 42 | 42 | 0 |
| refusal-1440x900-dark | 42 | 0 | 42 |
| empty-375x812-light | 11 | 0 | 11 |
| empty-375x812-dark | 0 | 102 | 102 |
| empty-1440x900-dark | 18 | 0 | 18 |
| list-375x812-dark | 6 | 6 | 0 |
| list-1440x900-light | 3 | 3 | 0 |
| list-1440x900-dark | 8 | 8 | 0 |

(Pixel counts; maximum channel difference 1 in every case. The `form`, `empty-375-dark` and `refusal-1440-dark` rows include cells that match the before set in one after run and differ in the other.)

Two captures of the identical tree differ from each other in 7 of these cells, so the capture is not pixel-deterministic on edge anti-aliasing. **The three `list` cells differ identically in both after runs**, at 3–8 corner pixels with a maximum difference of 1 level. Repeat-run noise does not explain them. They are recorded as unexplained one-level corner anti-aliasing, accepted by the operator with the rest.

## Follow-up

Before 02-09 relies on this matrix: pin the seed clock for visual runs (a fixed `now` for seeded dates), and have the harness capture each cell twice and refuse when it is not stable. Then decide with the operator whether to re-baseline under a deterministic harness. The frozen before set is not regenerated without that decision.
