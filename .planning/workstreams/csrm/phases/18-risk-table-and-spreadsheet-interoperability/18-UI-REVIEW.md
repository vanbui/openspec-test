# Phase 18 — UI Review

**Audited:** 2026-11-23 (branch `csrm`, HEAD `ab7dec5a`; web change `b33e46cb..HEAD -- apps/csrm/src apps/csrm/app`, including the code review's fixes `444b5dba..70d51df4`, disposed in 18-REVIEW-DISPOSITION.md)
**Baseline:** 18-UI-SPEC.md, including Orchestrator amendments 1 to 5 and Pilot amendments 1 to 20 (amendments win), docs/design/csrm-design-direction.md, AGENTS.md
**Screenshots:** not captured (code-only audit, by instruction). No dev server, build, browser or test run. Evidence comes from the source only.

**Classification rule used:** BLOCKER means something the contract requires that the code does not have, or a WCAG 2.2 AA failure. WARNING means the code has the thing, but its value or placement differs from the contract.

**Stops recorded per finding:** *Copy* = the fix adds or changes user-facing copy (needs a UI-SPEC amendment). *Other workstream* = the fix touches another workstream's file. *First load* = the fix grows the Risks route's first load (299,456 against R14's floor of 299,850: 394 bytes left; on-demand loading comes first). First-load modules on Risks: `risk-table.tsx`, `components/csrm/data-grid.tsx`, `risk-table-header.tsx`, `risk-grid-cell.tsx`. On demand: the bar, the sheet, the matrix, the editors, the paste preview, the cards, the bulk popover.

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Every checked §2 to §13 and amendment 3, 5, 9, 12, 18 to 20 string is present word for word. The column-menu button is named by the bare column header |
| 2. Visuals | 3/4 | The grid is the focal point (amendment 4), with states as icon and words. The sticky `Risk number` column draws a vertical rule; the toolbar's order puts Density last |
| 3. Color | 3/4 | No hex, `rgb(` or palette classes in the phase's UI. The cell's `PenLine` uses muted text, where §2.4 and the bar use secondary text |
| 4. Typography | 2/4 | `tabular-nums` is missing from risk numbers set in the body face (sheet title, cell line) and from `Show`'s counts (BLOCKER). The matrix title is 14px/600, a role the contract does not have |
| 5. Spacing | 2/4 | Toolbar and footer gaps are 12px where §Spacing sets 8px; the Overview `Risks` body uses 20px; six on-demand label groups use 6px |
| 6. Experience Design | 3/4 | The five states, the keymap's single tab stop, the bar, conflicts and the phone cards hold. The participant grid's skeleton does not match the grid it stands for, and the pending fade animates a state the Motion table says is instant |

**Overall: 16/24**

**Blockers: 1** (U-01). **Warnings: 11** (U-02 to U-12). **Notes: 6.**

---

## Top Fixes

1. **U-01 BLOCKER (Pillar 4, Typography: "`tabular-nums` on every count, score and risk number").** Missing at:
   - the sheet's h2 `{risk number}` (`risk-detail-sheet.tsx:579`), in the body face, so its figures are proportional;
   - the cell line's `{risk number} · {column header}` (`risk-table.tsx:1333`);
   - `Show`'s `Active ({n})` and `Withdrawn ({w})` labels (`risk-table.tsx:1609`), unless `SegmentedControl` sets it (it is not set at the call site);
   - the Overview's unsaved line `{n} unsaved changes in the risk table.` (`risks-summary.tsx:115-117`).

   The grid's row header and the phone cards are `font-mono` (`risk-grid-cell.tsx:50`, `risk-card-list.tsx:86`), whose figures are already tabular; the footer, bar, paste summary and matrix scores have the class.
   Fix: add `tabular-nums` to the four class strings. *Copy:* no. *Other workstream:* no. *First load:* yes, about 28 bytes before gzip in `risk-table.tsx` (cell line and `Show`); the sheet and the Overview are off the Risks first load.
2. **U-02 WARNING (Pillar 5): toolbar and footer gaps are 12px.** `data-grid.tsx:353` (`gap-3`, the toolbar row) and `:482` (the footer) against §Spacing's `sm 8px: Toolbar gaps`. Fix: `gap-2`. *Copy:* no. *Other workstream:* no. *First load:* no (same length).
3. **U-03 WARNING (Pillar 2, §2.2 order): the density toggle renders after the edit actions.** `data-grid.tsx:353-355` appends `DataTableDensityToggle` after the whole `toolbar` slot, so the order is Search, figure, Show, View, Columns, Keyboard shortcuts, phone toolbar, `Add row`, `More risk actions`, Density. §2.2 places Density after `Columns` and before `Keyboard shortcuts`. Fix: let the caller place the toggle (a `density` render slot the risk table puts after `columnsControl`), or record the order in an amendment. *Copy:* no. *Other workstream:* no (`data-grid.tsx` is Phase 18's). *First load:* a slot costs some tens of bytes; the amendment costs none.
4. **U-04 WARNING (Pillar 2, §2.1 / §2.2): the counts sit in the footer only.** §2.1 says "the same counts sit in the toolbar", and §2.2 lists `Counts` as a toolbar control. 18-14-SUMMARY decision 15 kept them in the footer; no amendment records it. Fix: the pilot rules it into an amendment (preferred, no bytes), or the toolbar repeats the footer's silent `output`s. *Copy:* no new words either way. *First load:* yes if built (about 80 bytes).

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

Checked present, word for word, outside tests and approved-copy: `Keep all mine`, `Take all theirs`, `Show conflicts`, `All conflicts resolved`, `Apply paste` / `Cancel paste` (orchestrator 3), `Nothing is applied until you choose.`, `Apply the {k} valid…`, `Pasted as`, `Needs attention (`, `Matching names…`, `Paste (press Ctrl+V)`, `Skip to risks`, `Discard changes` and the `Discarded {n}…` toast, `…so nothing was saved`, `Show cells that need attention`, `Go to first`, `Remove new row`, `Hide column`, `Add to sort`, `Keep mine` / `Take theirs`, `Confirm AI values ({a})`, `Save view`, `Reset to default`, `Set likelihood and consequence`, `Changing likelihood or consequence clears…`, `Will be decided again`, `Your risk`, `Apply rating` / `Cancel rating` (amendment 20), `Show as table` / `Show as cards` (amendment 5, `released-assessment.tsx:953`), `the risks` error noun (amendment 9, `risks/page.tsx:72`), the review line (`unsaved-changes-bar.tsx:178`), the empty states (`risk-table.tsx:1622-1629`, `risks-summary.tsx:122`). `Unsaved view` is Strapi-served (amendment 17), not web copy.

- **U-05 WARNING: the column-menu button's name is only the column header.** `risk-table-header.tsx:84` sets `aria-label={header}`, beside a sort button named `Sort by {header}` (`:73`). A screen reader hears "Risk statement, menu button", which does not say what the menu holds (2.4.6 is met only loosely; `aria-haspopup="menu"` carries the role). Fix: `{header} column menu` or `Column options for {header}`. *Copy:* yes, needs an amendment. *First load:* yes, about 15 bytes.

### Pillar 2: Visuals (3/4)

- Focal point holds: the caption takes focus on arrival (`data-grid.tsx:387`), the grid carries `role="grid"`, `aria-rowcount`, `aria-colcount` (`:394-397`), sticky header and `Risk number` (`:403`, `:421`, `:459`).
- Cell states are icon and accessible name, never colour alone (`risk-grid-cell.tsx:43-47`, `:59-70`); the header's `Lock` is named `read-only` (`data-grid.tsx:426`). Matrix cells carry band icon, score and a `Check` on the checked cell (`matrix-picker.tsx:205-207`), so checked and focused never rely on the ring alone.
- U-03 and U-04 above.
- **U-06 WARNING: the sticky `Risk number` column draws a vertical rule.** `data-grid.tsx:421` and `:459` add `border-r` to the pinned header and cells; §2.1 keeps §4 DataTable's "no vertical rules". It reads as a scroll separator and is defensible, but it is not in the contract. Fix: drop `border-r` and rely on the end-edge treatment, or record the separator in an amendment. *Copy:* no. *First load:* removing saves bytes.

### Pillar 3: Color (3/4)

- Zero hex, `rgb(` or Tailwind palette classes across `features/risk-table`, `data-grid.tsx`, `column-chooser.tsx`, `record-local-nav.tsx`, `data-table-skeleton.tsx`, `record-header-actions.tsx`.
- Ink use found only on reserved elements: `Save changes` (`unsaved-changes-bar.tsx:226`), `Apply rating` (`matrix-picker.tsx:277`), the focus ring, the matrix checked cell, record and figure links. Severity tints only in the matrix (`matrix-picker.tsx:53`) and rating badges.
- **U-07 WARNING: the cell's changed marker is muted, not secondary.** §2.4 sets `PenLine` in `--color-text-secondary`; `risk-grid-cell.tsx:47` and `:61` use `text-muted-foreground`, while the bar's `PenLine` uses `text-foreground-secondary` (`unsaved-changes-bar.tsx:215`). Fix: `text-foreground-secondary` on both. *Copy:* no. *First load:* yes, +8 bytes before gzip.
- Note: the resize line uses `bg-foreground` (`risk-table-header.tsx:112`); the Color table reserves ink for it. If `--foreground` and `--color-primary` differ in the theme, it should be `bg-primary`. Not scored.

### Pillar 4: Typography (2/4)

Distribution in the phase's UI files: `text-sm` 58, `text-xs` 21, `text-table` 5, `text-heading-sm` 5, `text-micro` 2, `text-heading-md` 1, `text-heading-lg` 1; `font-medium` 25, `font-normal` 6, `font-semibold` 1. No 700. No `text-caption` class remains in Phase 18 sites (WR-13 holds; the 7 hits are comments).

- U-01 above (BLOCKER).
- **U-08 WARNING: the matrix picker's title is 14px/600.** `matrix-picker.tsx:173` (`text-sm font-semibold`). The Typography table has Body 14px at 400/500 and Heading 16px (`--text-heading-sm`) at 600. It is the one `font-semibold` in the phase. Fix: `text-heading-sm` (a dialog-like title) or `font-medium` (body label). *Copy:* no. *First load:* no (on demand).
- Note: the import step heading is `text-heading-lg font-display` (`risk-import-flow.tsx:287`), the Display role. It follows 19's flow (`csv-import-flow.tsx:502`), so it is consistent with the precedent; not scored.

### Pillar 5: Spacing (2/4)

- Held: 12px between the cell line and the grid (`risk-table.tsx:1688`, `space-y-3`); 8px chip gaps (`:1632`); 44px phone rows (`risks-summary.tsx:136`, `risk-phone-surfaces.tsx:69`); 40px matrix cells with 2px gaps (`matrix-picker.tsx:174`, `:190`); 24px targets for header menu, sort and resize (`risk-table-header.tsx:74`, `:86`, `:104`) and chip removal (`icon-xs`, `button.tsx:34`).
- U-02 above.
- **U-09 WARNING: the Overview `Risks` body uses 20px.** `risks-summary.tsx:112` (`gap-5`). Phase 18's scale table has no 20px; block gaps are 16px. Fix: `gap-4`. *First load:* no (Overview).
- **U-10 WARNING: 6px label gaps in on-demand surfaces.** `gap-1.5` at `unsaved-changes-bar.tsx:176`, `paste-preview-dialog.tsx:141`, `views-menu.tsx:278`, `column-filter-popover.tsx:146`, `:162`, `:166`. The direction's scale has 4px and 8px, not 6px. Fix: `gap-1` (icon to text, §Spacing xs) or `gap-2` (label to field). *First load:* no.
- Note: the grid's height is `max-h-[80dvh] min-h-80` (`data-grid.tsx:376`), an approximation of §2.1's "fill the viewport below the cell line and above the bar". The floor of 20rem is met. Not scored.
- Note: the bar's selection and change groups use 8px and 12px (`unsaved-changes-bar.tsx:182`, `:213`); 12px is on the direction's scale.

### Pillar 6: Experience Design (3/4)

- Five states: route loading is the server skeleton (`risks/loading.tsx`, amendment 11), error with `the risks` (`risks/page.tsx:72`), three empty states (`risk-table.tsx:1622-1629`), read-only cells announced by `cannotEdit` (`:1342`, amendment 20).
- Keymap: header buttons and the resize separator are `tabIndex={-1}` (`risk-table-header.tsx:76`, `:89`, `:110`), so the grid stays one tab stop; cells rove by `tabIndex` (`data-grid.tsx:448`); WG-05's scroll padding covers header and sticky column (`data-grid.tsx:376`, `globals.css:151-153`).
- The bar: Undo and Redo are named 32px icon buttons with tooltips and hints (`unsaved-changes-bar.tsx:93-103`, `:219-224`), `Saving…` with a reduced-motion spinner (`:228-231`), `aria-disabled` while saving.
- Participant `Show as table` is `aria-pressed`, hidden below 768px, on demand, with `aria-busy` and caption focus on load (`released-assessment.tsx:950`, `:439`; `participant-risk-table.tsx:122-124`).
- **U-11 WARNING: the participant grid's skeleton does not match the grid.** `released-assessment.tsx:439-441`: a `h-[60dvh]` region with `h-8` (32px) rows, where the grid is `max-h-[80dvh] min-h-80` with 44px comfortable rows. Amendment 5 asks for "the region's height, its header row and five row placeholders". The region jumps when the grid lands. Fix: `min-h-80`, `h-10` header and `h-11` rows. *First load:* no (the participant route, and the change is on the cards' page, a few bytes there).
- **U-12 WARNING: the pending state fades.** `risk-grid-cell.tsx:57` gives every cell `transition-opacity duration-(--duration-base)`. The Motion table makes cell commit, fill, paste apply and markers instant; only the rollback takes §5's Optimistic UI motion. Fix: drop the transition, or apply it only when leaving `pending` on a rollback. *First load:* removing saves bytes.

### Notes (not scored)

1. `text-caption` is undefined in the theme and still used outside Phase 18 at `acceptance/decision-form.tsx:301` (17.1) and `contest-points/contest-marker.tsx` (17.2). It falls back to the inherited size. Outside this phase's scope; carry to a hygiene task.
2. WG-05's bar half (`scroll-padding-bottom` while the bar is open, `unsaved-changes-bar.tsx:130`) has a unit proof only; no e2e checks the bar obscuring the active cell (2.4.11).
3. WG-08's bulk popover loading state is implemented but untested (disposition, W2 deviation 4).
4. The phones' Playwright cases run in the desktop project at 375 (disposition); the 375 claims here are code-read only.
5. Already ruled or pending, so not re-raised: W3 decision 6 (WR-18's link), E decision 1 (WG-05's +27 bytes), F's +32 bytes, W2 decisions 2, 3 and 7, W1 decisions 4 and 7.
6. Not verified in code: X-7 hint rendering inside `ShortcutHint`, and whether `SegmentedControl` already sets `tabular-nums` (if it does, U-01's third site falls away).

---

## Files Audited

- `apps/csrm/src/components/csrm/data-grid.tsx`, `column-chooser.tsx`, `record-local-nav.tsx`, `data-table-skeleton.tsx`, `record-header-actions.tsx`, `components/ui/button.tsx`
- `apps/csrm/src/features/risk-table/risk-table.tsx`, `risk-grid-cell.tsx`, `risk-table-header.tsx`, `unsaved-changes-bar.tsx`, `matrix-picker.tsx`, `risk-detail-sheet.tsx`, `risk-card-list.tsx`, `risks-summary.tsx`, `paste-preview-dialog.tsx`, `views-menu.tsx`, `column-filter-popover.tsx`, `risk-import-flow.tsx`, `risk-phone-surfaces.tsx`, `participant-risk-table.tsx`, `keyboard-shortcuts-dialog.tsx`
- `apps/csrm/src/features/assessments/released-assessment.tsx`
- `apps/csrm/app/(app)/app/review/assessments/[documentId]/(record)/risks/page.tsx`, `risks/loading.tsx`, `apps/csrm/app/globals.css`
- `.planning/workstreams/csrm/phases/18-risk-table-and-spreadsheet-interoperability/18-UI-SPEC.md`, `18-REVIEW-DISPOSITION.md`, `18-14-SUMMARY.md`; `17.2-contest-points-and-rework-rounds/17.2-UI-REVIEW.md`; `docs/design/csrm-design-direction.md` §3.9
