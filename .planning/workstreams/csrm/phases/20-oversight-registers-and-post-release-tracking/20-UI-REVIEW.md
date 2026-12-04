# Phase 20 — UI Review

**Audited:** 2026-12-03 (branch `csrm`, HEAD `b62e6641`; web change `482463e9..HEAD -- apps/csrm/src apps/csrm/app`, csrm's own change only; the lms merge `d53602b7`'s three csrm test files are out of scope). The code review's fixes are taken as disposed in 20-REVIEW-DISPOSITION.md and are not raised again.
**Baseline:** 20-UI-SPEC.md, including Orchestrator amendments 1 to 4, Pilot amendments 1 to 14, the P20-E6 note and the Worker amendments of 2026-12-02 (amendments win); docs/design/csrm-design-direction.md (X-59 to X-67); AGENTS.md.
**Screenshots:** not captured (code-only audit, by instruction). No dev server, build, browser, node or pnpm run. Evidence comes from the source only.

**Classification rule used (18-UI-REVIEW's):** BLOCKER means something the contract requires that the code does not have, or a WCAG 2.2 AA failure. WARNING means the code has the thing, but its value or placement differs from the contract. INFO is a note with no contract breach, or a breach too small to rank.

**Stops recorded per finding:** *Copy* = the fix adds or changes user-facing copy (needs a UI-SPEC amendment). *Other workstream* = the fix touches an lms fixed input. *Contract* = the fix needs an API contract change (a served field Strapi does not serve today).

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Every Copywriting Contract CTA, `Keep …` cancel, empty-state heading and the X-67 hint is present; X-64's `Earlier reviews ({k})` is absent with no amendment |
| 2. Visuals | 3/4 | §3.1's order, the X-62 status line and "never disabled" acts hold; the decision review lacks its earlier-reviews toggle |
| 3. Color | 3/4 | No hex, `rgb(` or palette classes in the phase's UI; the closed and withheld notices render as the neutral `Alert`, where §Color says info |
| 4. Typography | 2/4 | The owner page's h1 risk number lacks `tabular-nums` (BLOCKER); section h2s are 20px `heading-md` where the contract's heading role is 16px; a 14px/600 h3 role the contract does not have |
| 5. Spacing | 2/4 | Sheets pad 24px and the residual well 12px where §Spacing sets 16px; 6px label groups across every new form |
| 6. Experience Design | 3/4 | Five states, live status line, `Ctrl`/`⌘` `Enter`, Undo and focus return hold; three on-demand sheets and dialogs have no loading skeleton |

**Overall: 16/24**

**Blockers: 2** (U20-01, U20-02). **Warnings: 7** (U20-03 to U20-09). **Info: 4** (U20-10 to U20-13).

---

## Top Fixes

1. **U20-01 BLOCKER (Pillars 1 and 2; §5's `Earlier reviews` row, X-64).** `decision-review.tsx` draws no `Earlier reviews ({k})` toggle; the string occurs nowhere in `apps/csrm/src` outside approved-copy. 20-17-SUMMARY decision 4 dropped it because the owner read serves `lastConfirmation` only; 20-REVIEW (around line 1168) questioned that, and 20-REVIEW-DISPOSITION's WT-13 fixed the last confirmation only. No UI-SPEC amendment removes the row, so the contract still requires it. Fix: either serve the decision's earlier reviews on the owner read and the analyst detail and draw the outline-small toggle (§5), or have the pilot amend §5 and X-64 to point at the post-release `History` sheet's `decision-reviewed` rows instead. *Copy:* no if built (§5's words); yes if amended. *Other workstream:* no. *Contract:* yes if built (a served list of earlier reviews).
2. **U20-02 BLOCKER (Pillar 4; §Typography "`tabular-nums` on every count and risk number").** The owner page's title `<h1 className="text-heading-lg font-display">{riskNumber}</h1>` (`owner-risk-view.tsx:88`) sets the risk number in the display face without `tabular-nums`, so its figures are proportional. The same holds for the completion and reopen form titles `Mark {riskNumber} complete` and `Reopen the treatment on {riskNumber}` (`completion-form.tsx:152`, `:241`). Fix: add `tabular-nums` to the three class strings (or wrap `{riskNumber}` in a `tabular-nums` span in the form titles). *Copy:* no. *Other workstream:* no. *Contract:* no.
3. **U20-03 WARNING (Pillar 4; §Typography's heading role).** Every owner-page section h2 (`owner-risk-view.tsx:63`, the `Section` frame used for `Treatment`, `Decision review`, `Progress notes`, `Evidence`, `Risk details`) and both `Used in` h2s (`usage-panel.tsx:49`, `:198`) use `text-heading-md`, which the direction defines as 20px/28px/600 (`csrm-design-direction.md:234`). The phase's table gives one heading role: 16px `--text-heading-sm`, 600, 24px, for "sections, sheet and dialog titles". Fix: `text-heading-sm`, or a pilot amendment admitting `heading-md` for page-level section h2s (the direction's "Section headings" usage). *Copy:* no. *Other workstream:* no. *Contract:* no.
4. **U20-04 WARNING (Pillar 5; §Spacing "16px inside wells and sheets", "No exceptions").** The forms inside the new sheets pad 24px: `control-delivery-sheet.tsx:126`, `residual-review-sheet.tsx:116`, `treatment-change-sheet.tsx:143` (`grid gap-6 p-6`). The residual sheet's matrix well pads 12px (`residual-review-sheet.tsx:125`, `p-3`). Fix: `p-4` on the three forms and the well; keep `gap-6` only if read as the 24px section rhythm, otherwise `gap-4` (field gaps are md). *Copy:* no. *Other workstream:* no. *Contract:* no.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

Checked present, word for word, outside tests and approved-copy: the Copywriting Contract's primary CTAs (`Mark complete`, `Add note`, `Change resolve date`, `Change plan`, `Change treatment owner`, `Reopen treatment`, `Review acceptance`, `Renew exception`, `Confirm acceptance`, `Don’t confirm acceptance`, `Record review`, `Close risk`, `Reopen risk`, `Save delivery`); the other CTAs (`Track this risk`, `Record residual review`, `Record delivery`, `Cancel completion`, `Keep it complete`, `Keep current date`, `Keep current plan`, `Keep current owner`, `Keep reviewing`, `Keep current rating`, `Keep open`, `Keep closed`, `Keep as it is`, `Open in My risks and treatments`, `Open the released assessment`); the empty-state headings (`No risks yet`, `No risks need you`, `No risks match these filters`, `No progress notes yet`, `No evidence yet`, `No requests or risks yet`); X-67's hint `Choose a value in use, or type a new one.`; §3.2's accepted line, closed-risk alert, `(you)` suffix and `Progress hasn’t been updated in CSRM since release.` (`owner-risk-view.tsx:104-113`, `tracking-panel.tsx:131-139`); §17's toasts `{risk number} set to {label}.` with `Undo` (`tracking-panel.tsx:110`), `{risk number} closed.` and `Close {risk number}?` (`close-risk-dialog.tsx:44-50`). Family Y lives in `lib/api/treatment-refusal-copy.ts` (pilot amendment 2), and WC-05 extends the copy guard to the post-release modules.

- **U20-01 BLOCKER** (above): `Earlier reviews ({k})` is missing.
- **U20-10 INFO:** `report-filters.tsx:52` names its region `aria-label="Report filters"`, a string not found in 20-UI-SPEC §10. It is a landmark name, not visible copy, but the interface copy guard does not cover it. *Copy:* yes, if the pilot wants it approved.

### Pillar 2: Visuals (3/4)

§3.1's order holds: eyebrow, title, statement, meta row (rating, `Closed`, `Your part`), actions (`Open the released assessment`, `History`), then `Treatment`, `Decision review`, `Progress notes`, `Evidence`, `Risk details` (`owner-risk-view.tsx:85-120`). X-62's status line draws the status badge, the urgency only when due soon (no double `Overdue`) and the caption (`tracking-panel.tsx:127-131`). Acts are drawn only when allowed (`acts.has(...)`), never disabled; `post-release-panel.tsx:30` and `:151` record the G-14 rule. Change actions are outline small in one wrapping row.

- **U20-01** applies here too: the decision review lacks its third visual block.
- **U20-05 WARNING (§Spacing/§3.1 header frame, visual rhythm):** the page header's meta-to-action gap is 12px (`owner-risk-view.tsx:86`, `gap-3`) while the skeleton that stands for it uses 8px (`owner-risk-skeleton.tsx:11`, `gap-2`), so the header shifts when the page arrives. Fix: one value in both (`gap-2`, the contract's sm). *Copy:* no. *Other workstream:* no. *Contract:* no.

### Pillar 3: Color (3/4)

No hex, `rgb(`, or Tailwind palette classes (`red-`, `amber-`, …) in any `.tsx` the change touched. Refusals use `warning` for conflicts and `destructive` otherwise, consistently across the seven forms and sheets. Ink is limited to primary pills (`Mark complete`, `Save delivery`, `Record review`, the confirm in `close-risk-dialog.tsx:152`) and links.

- **U20-06 WARNING (§Color's status row: "info (… closed notice, withheld notice)"; §3.2 "`Alert` (info, `LockKeyhole`)").** The closed-risk notice (`owner-risk-view.tsx:104`, `post-release-panel.tsx:98`) and the withheld-act notice (`post-release-panel.tsx:54`, `:59`) render `<Alert>` with the default variant, which is `bg-card text-card-foreground` (`components/ui/alert.tsx:11`); the Alert has no `info` variant. The notices therefore read as neutral, not info. Fix: add an `info` variant to `alert.tsx` from the §3.5 info tokens (`--color-info-*`, as `warning` does) and pass it at the four sites. *Copy:* no. *Other workstream:* no (the Alert is csrm's source-owned primitive). *Contract:* no.

### Pillar 4: Typography (2/4)

Distribution in the 26 new or Phase-20 modules (treatment, my-risks, post-release, usage panel, suggestion field, more filters, relation combobox, report filters, the my-risks routes): `text-body` 27, `text-caption` 22, `text-heading-sm` 4, `text-heading-md` 3, `text-heading-lg` 2, `text-table` 3, plus Tailwind `text-sm` 50 and `text-xs` 8. Weights: `font-medium` 38, `font-normal` 1, `font-semibold` 1. Weights stay within 400/500/600. `tabular-nums` is present on the list counts, `Resolve by`, the target-date inputs, the Used in counts and the evidence sizes.

- **U20-02 BLOCKER** (above): risk numbers without `tabular-nums`.
- **U20-03 WARNING** (above): h2s at 20px `heading-md`.
- **U20-07 WARNING (no such role in §Typography).** `usage-panel.tsx:58` sets each `Used in` group title as `<h3 className="text-sm font-semibold">`, 14px/600. The table has a 14px body role at 400/500 and a 16px heading role at 600; 14px/600 is neither (the same class of finding as 18-UI-REVIEW's matrix title). Fix: `text-body font-medium` (body role, 500), or `text-heading-sm`. *Copy:* no. *Other workstream:* no. *Contract:* no.
- **U20-11 INFO:** the 58 Tailwind `text-sm`/`text-xs` uses resolve to the same 14/20 and 12/16 values as `--text-body` and `--text-caption`, so no value differs; the semantic token classes are preferred under AGENTS.md's "semantic theme tokens" rule.

### Pillar 5: Spacing (2/4)

The scale's 4/8/16/24/32 values dominate (`gap-2`, `gap-4`, `gap-1`, `pt-6`, `gap-8`). Owner-page sections sit 32px apart with a 24px inset under their rule (`owner-risk-view.tsx:62`, `:84`), inside §Spacing's 24 to 32px rhythm.

- **U20-04 WARNING** (above): sheet padding 24px, the residual well 12px.
- **U20-08 WARNING (6px, off the scale, "No exceptions").** Label-to-field groups use `gap-1.5`: `control-delivery-sheet.tsx:139,149,153,159,167`, `residual-review-sheet.tsx:138,146`, `close-risk-dialog.tsx:131`, `risk-register-more-filters.tsx:93-128` (six), `my-risks-list.tsx:76,169,255`, `report-filters.tsx:54`, `suggestion-field.tsx:140`, `treatment-change-sheet.tsx:157,168,176,192`, and the list skeleton (`my-risks/(list)/loading.tsx:25`). Fix: `gap-1` (xs, 4px) or `gap-2` (sm, 8px) uniformly, or a pilot amendment admitting 6px for label groups (Phase 18 left the same pattern open as a WARNING). *Copy:* no. *Other workstream:* no. *Contract:* no.
- **U20-12 INFO (12px where no 12px role is named).** `gap-3` sets the filter bars (`my-risks-list.tsx:253,262`, `report-filters.tsx:53`, `risk-register-more-filters.tsx:68,80`), the card row (`my-risks-list.tsx:138,140`), the Used in rows and its notices (`usage-panel.tsx:28,126,141`) and the post-release panel's stacks (`post-release-panel.tsx:44,169`). §Spacing allows 12px only "between figure rows"; the Used in rows qualify, the others are the 18-UI-REVIEW U-02 pattern (toolbar gaps 8px). Recorded, not ranked, because Phase 18's equivalent is still open.

### Pillar 6: Experience Design (3/4)

State coverage: `my-risks/(list)` and `my-risks/[documentId]` each have `loading.tsx` and `error.tsx`; `OwnerRiskSkeleton` is `role="status"` `aria-busy`; the empty states are §2.4, §3.4, §3.5 and §11.1's. The status line is `aria-live="polite"` and takes focus after a settled act (`tracking-panel.tsx:121-127`), per §4.2 and 2.4.3. `Ctrl`/`⌘` `Enter` submits the note and the completion form (`progress-notes.tsx:108`, `completion-form.tsx:30`). Progress applies at once with an `Undo` toast; Undo on completion; governance confirmation only for closing and the review outcomes (D-29), each `AlertDialog` refusing to close while pending. Every refusal keeps input (WT-04 to WT-08 dispositions). Pending states disable only the submitting control. Registry audit: shadcn is initialised, but §Registry Safety lists no third-party registry and no new block, so no registry check ran (0 third-party blocks, no flags).

- **U20-09 WARNING (§16 G-4 "Skeletons": "forms and sheets load on demand (`next/dynamic`) with a skeleton after 300ms").** `tracking-panel.tsx:32-34` gives its three dynamic forms a `loading` fallback, but `risk-details.tsx:53-55` (`CloseRiskDialog`, `ReopenRiskDialog`, `ControlDeliverySheet`) and `post-release-panel.tsx:24` (`ResidualReviewSheet`) pass `{ ssr: false }` with no `loading`, so a slow chunk shows nothing after the click. Fix: a `loading` fallback (a sheet-shaped skeleton shown after 300ms) on the four loaders. *Copy:* no. *Other workstream:* no. *Contract:* no.
- **U20-13 INFO:** the deferred items that touch experience (WT-18 business rules in JSX, WT-20, WC-06, WA-11) stay as ruled in 20-REVIEW-DISPOSITION.md and are not re-raised.

---

## Files Audited

- `apps/csrm/src/features/treatment/`: `owner-risk-view.tsx`, `owner-risk-skeleton.tsx`, `tracking-panel.tsx`, `completion-form.tsx`, `treatment-change-sheet.tsx`, `decision-review.tsx`, `progress-notes.tsx`, `evidence-section.tsx`, `evidence-file-chips.tsx`, `not-added-files.tsx`
- `apps/csrm/src/features/risks/post-release/`: `post-release-panel.tsx`, `close-risk-dialog.tsx`, `control-delivery-sheet.tsx`, `residual-review-sheet.tsx`; `apps/csrm/src/features/risks/risk-details.tsx`, `risk-register-more-filters.tsx`, `risk-relation-combobox.tsx`, `mitigation-control-list.tsx`
- `apps/csrm/src/features/my-risks/my-risks-list.tsx`; `apps/csrm/app/(app)/app/my-risks/(list)/{page,loading,error}.tsx`, `[documentId]/{page,loading,error}.tsx`
- `apps/csrm/src/components/csrm/usage-panel.tsx`, `suggestion-field.tsx`; `apps/csrm/src/components/ui/alert.tsx` (read only)
- `apps/csrm/src/features/reports/report-filters.tsx`
- Class and string scans over every `.tsx` in the web change (59 non-test files)
- 20-UI-SPEC.md (§3, §5, §16, Copywriting, Spacing, Typography, Color, Motion, Registry Safety, all amendments), 20-REVIEW-DISPOSITION.md, 20-17-SUMMARY.md (decision 4), 18-UI-REVIEW.md (format), csrm-design-direction.md (type scale), AGENTS.md

---

## Disposition (2026-12-03, the worker)

Fixer G2 applied the review test-first. Its return is `fix-G2-return.md`, in the worker's scratchpad. After its last commit (`0f591e1c8`): web 10,106/10,106, typecheck clean, the semantic-style check at 0 violations, lint clean.

| Finding | Class | Disposition |
|---|---|---|
| U20-01 | BLOCKER | **Routed (pilot ruling P20-E9 (A), 2026-12-03).** The earlier reviews need a new served field: the projection serves only `lastConfirmation`, and the paged history reads can't give `{k}` at first draw. The toggle is the follow-up amendment's item 7, and 20-UI-SPEC §5 carries the dated note (`715f20ad`). |
| U20-02 | BLOCKER | Fixed: `f34dca827` RED, `619fdc895` GREEN. `tabular-nums` is on every risk-number title, including the change, residual and close/reopen titles the review missed. |
| U20-03 | WARNING | Fixed: `cea66c31e`, `dcb67b82d`. Owner-page and Used in headings use `text-heading-sm`. Note: the shared `DetailSection` (pre-Phase 20) still sets 20px. |
| U20-04 | WARNING | Fixed: `fc99243f3`, `6d6fb0106`. The sheets and the matrix well pad 16px. |
| U20-05 | WARNING | Fixed: `cea66c31e`, `dcb67b82d`. The owner header gap equals its skeleton's. |
| U20-06 | WARNING | Fixed: `a9702dae2`, `940478434`. An `info` Alert variant on semantic tokens; the closed and withheld notices use it. |
| U20-07 | WARNING | Fixed: `cea66c31e`, `dcb67b82d`. The group titles use the body role (14px at 500). |
| U20-08 | WARNING | Fixed in part: `a993a1451`, `f83471243` (the badge row). Rejected for the label-to-field groups, because the design direction's §4 Forms sets 6px above the field. |
| U20-09 | WARNING | Fixed: `ca851931e`, `0f591e1c8`. An on-demand skeleton for five loaders, after 300 ms. |
| U20-10 | INFO | **Approved (P20-E10).** `Report filters` is the region's accessible name, as a dated §10 amendment (`cb3987a5`). |
| U20-11 | INFO | Rejected, with a finding for the operator: `text-body` and `text-caption` produce no CSS anywhere in the app. Neither the design tokens nor `globals.css` define `--text-body` or `--text-caption`. The fix is in lms-owned token and fixed inputs. |
| U20-12 | INFO | Recorded, not fixed. It waits on Phase 18's U-02 toolbar-gap decision. |
| U20-13 | INFO | No action. It lists items 20-REVIEW-DISPOSITION already rules on. |
