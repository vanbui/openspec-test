# Phase 22 — UI Review

**Audited:** 2026-12-13 (retroactive, code at `635e71877`)
**Baseline:** `22-UI-SPEC.md` (approved, with orchestrator amendments 1–3 and pilot amendments 1–11), rulings P22-E7 to P22-E9, `docs/design/csrm-design-direction.md` (ADR 0001), `AGENTS.md`. Bar: G-4 premium UX.
**Screenshots:** not captured. By instruction, no dev server or Playwright was used, so this is a static code audit. Runtime evidence comes from P22-E9: the Phase 22 specs pass in both Playwright projects and 29 routes are within their limits.

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Approved strings match. Most unapproved copy can be accepted. Two lines break the field-error pattern or give no next step |
| 2. Visuals | 3/4 | Hierarchy and anatomy are faithful. Impact-area h3s are drawn below the heading role |
| 3. Color | 3/4 | No hex, rgb or palette classes. On the Admin's reference lists, ink-coloured usage links lead to routes the Admin cannot open |
| 4. Typography | 3/4 | Sizes are tokens and 400/500 weights. One `text-sm font-semibold` h3 is off the contract |
| 5. Spacing | 3/4 | Values are on the §3.9 scale. There is one arbitrary dialog width, and the index cards animate on hover where the contract says no motion |
| 6. Experience Design | 2/4 | States and refusals are thorough. However, the Admin's usage counts are dead-end links (§4.1, UI-D12), phone layouts were never seen in a browser on four surfaces, and `Apply change` is silently disabled |

**Overall: 17/24**

---

## Top 3 Priority Fixes

1. **The Admin's reference-list usage counts link to analyst routes** (BLOCKER). `administration-workspace.tsx:248-262` renders `Requests` and `Open risks` as links to `/app/review/requests` and `/app/risks` for every viewer. The Admin holds no analyst capability, so each link opens a permission page. This breaks §4.1, X-65 and UI-D12 ("plain counts, no links"), and G-4's "every figure opens its records". 22-30's deviation 5 recorded this but did not resolve it. Fix: pass `plain` (already used for `UsagePanel`) into `usageColumns` and render `count` as text when the viewer lacks `reference-data:read` on analyst routes, that is, when `canManage` is true and the viewer is not an analyst.
2. **Phone layouts on four new surfaces have never been seen in a browser** (WARNING, High). The divisions editor, the shared-views cards, the reference lists and the appetite cards are proven only by class-level unit tests (22-20, 22-21, 22-22, 22-23 and 22-30 Issues). The confirmation's footer defect (gap 5) is exactly the kind of fault these tests miss. Fix: add 375px Playwright journeys with axe to the phase spec for `/app/admin/divisions` (move, retire, rename form), `/app/admin/shared-views` (card acts), `/app/admin/configuration/risk-appetite` (edit mode) and `/app/admin/information-assets` (owner card line).
3. **`Apply change` is disabled with no reason given** (WARNING, Medium). `change-confirmation.tsx:160` sets `disabled={problem !== null || applying}`. With an empty reason the primary action does nothing and gives no explanation, and the `setTouched(true)` branch in `apply()` (line 102) can only be reached through Ctrl/⌘ Enter. Fix: drop `problem !== null` from `disabled`, so that pressing it shows AA1's `Write why you’re making this change.` at the field and moves focus to the textarea.

Further must-fix items (WARNING):

4. **Index cards move on hover.** `configuration-index.tsx:34` applies `motion-safe:hover:-translate-y-px` and a transform transition. The UI-SPEC Motion table says "Rows, cards, figures: None (§6 item 8)". Fix: remove `motion-safe:hover:-translate-y-px` and narrow the transition to `transition-[border-color]`.
5. **The impact-area h3 is under-sized.** `scale-and-appetite-editors.tsx:187` uses `text-sm font-semibold`, but the Typography heading role is `--text-heading-sm` 600. Fix: use `text-heading-sm`.
6. **The divisions name-length error breaks the field-error pattern.** 22-21 wrote `Keep the name to 100 characters or fewer.`, but §6.2 and AA1 use `Keep this to {max} characters or fewer.` Fix: change it to `Keep this to 100 characters or fewer.` in the lists domain copy.
7. **The shared-view undo-failure line gives no next step.** `We couldn’t undo the change to “{name}”.` (22-23) does not follow the contract's error rule, "what happened and what to do next". Fix: `We couldn’t undo the change to “{name}”. Try again.`, with the `Try again` toast action.
8. **The manual start's 403 fallback gives no reason.** `You can’t start this without AI.` (22-24) is a dead end. Fix: reuse `Only the assigned Security Analyst can start this without AI.`, which is already a 22-24 fallback.
9. **The change confirmation uses an arbitrary width.** `sm:max-w-[800px]` (`change-confirmation.tsx:127`) restates the §4 Dialogs "complex" size inline. Fix: use the shared dialog size token or class, if the direction defines one. Otherwise record the exception.
10. **UI-SPEC §4.1 needs correcting.** It still gives Security Analysts `History`, but D-12 and 22-30 make History the Admin's only. Fix: amend §4.1's Detail-header row to read `—` for the analyst, citing D-12. This changes the spec only, not code.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

Verified against the contract: the §1.2 h1s and descriptions; `Apply this change to {setting}?`; `Now` and `After this change`; `Reason for this change` with its hint; `Keep editing` and `Apply change`; `Keep all mine` and `Take all theirs`; the §6.4 `Never` warning; `Recent changes` with its empty state and `Open in the change log`; the §11.2 manual-start titles and toasts; and AA2 and AA3 through `refusal-copy.ts`. There are no generic `Submit` or `OK` labels.

**Judgement on copy the UI-SPEC does not give:**

| Plan | Copy | Verdict |
|---|---|---|
| 22-19 | `No role holders` · `Nobody holds a CSRM role yet.` | **Accept.** In practice this cannot be reached, because the viewing Admin is a holder, but it is a safe guard |
| 22-19 | `We couldn’t load the history` · `Try again` | **Accept.** It follows the §13 section-error pattern |
| 22-20 | Leave warning `Leave {setting} without saving?` · `You have {n} unsaved {change|changes}. If you leave now, they’ll be lost.` | **Accept.** It reuses the words from phases 18 and 17.2 |
| 22-20 | `Discarded {n} unsaved {change|changes}.` + Undo | **Accept** |
| 22-20 | Index card summaries | **Accept.** The appetite summary names only High, as §5's example does. The scale summary is long on phones but wraps |
| 22-20 | `Choose one of the values offered.` | **Accept** |
| 22-20 | Matrix cell name `{score}, {band}`; `Who decides for {band}`, `Review within for {band}` | **Accept.** The cell name is accepted as written. For the other two, Label in Name holds, but `Review within for High` reads awkwardly. Optionally change it to `Review within, {band}` |
| 22-20 | `Not set` for a null ceiling | **Accept.** It is X-78's term |
| 22-21 | `Enter a name.` | **Accept** |
| 22-21 | `Keep the name to 100 characters or fewer.` | **Revise** (fix 6) |
| 22-21 | Leave warning `Leave Divisions and business units without saving?` · `The name you typed isn’t saved…` | **Accept** |
| 22-21 | `We couldn’t {retire|reinstate} “{name}”. It’s back where it was.` + Try again | **Accept.** It is modelled on §7.2's move line |
| 22-21 | `“{name}” is used on requests, so…` (no count) | **Accept** |
| 22-22 | `Choose an active Risk Type.` | **Accept** |
| 22-22 | `Name not available` | **Accept.** It is the owner fallback from 10-UI-SPEC |
| 22-23 | `{owner} already has a view called “{name}”.`; `{new owner} already has 50 views of this table. Choose someone else.` | **Accept** |
| 22-23 | `We couldn’t {rename|stop sharing|transfer} “{name}”. It’s back where it was.` | **Accept** |
| 22-23 | `We couldn’t undo the change to “{name}”.` | **Revise** (fix 7) |
| 22-23 | `Owner: needs a new owner` | **Accept.** It is §8's own chip text |
| 22-24 | `How this record started` (region name) | **Accept** |
| 22-24 | `Starting without AI…`; `We couldn’t start it without AI. Try again.` | **Accept** |
| 22-24 | AA4 fallbacks: no-name, state, 404 lines | **Accept** |
| 22-24 | 403 `You can’t start this without AI.` | **Revise** (fix 8) |
| 22-29 | `Choose another division.`; `Choose a division first.` | **Accept.** The second reuses §7.3's hint |
| P22-E9 | `This review takes {risk} to {rating}, so its time-limited exception ends.` (`post-release-domain.ts:106`) | **Accept.** It is correct and plain, and parallel to the `below {lowest}` form |
| Gap 7 | `Everyone in the review` (Strapi's `role=all` label, `access-review-domain.ts:321`) | **Accept.** Note that §9's default chip is `Any explicit role`, and both now exist. Record `Everyone in the review` in §9 |
| Gap 7 | `Person` chip | **Accept.** It reuses the change log's `Person` picker label (`change-log.tsx:328`) |

### Pillar 2: Visuals (3/4)

- The X-74 anatomy is faithful. The header has the meta line, primary `Edit {short}` and outline `History`. The conflict alert uses `GitMerge`, and the invalid summary uses `CircleAlert` with links to each field (`setting-page.tsx:356-393`).
- The comparison table has an sr-only `Field` header, colgroup sub-headings and band badges under each column (`change-confirmation.tsx:56-87`). It follows X-24 and X-75.
- Retired states carry the shared `Retired` badge from the one mapping (X-77), so they are not shown by colour alone.
- **WARNING:** the impact-area h3s render at body size (fix 5). This flattens the Consequence section's hierarchy against the `Level` table text.
- **INFO:** the unsaved-changes bar shows for the whole of edit mode, counting from 0 (22-20 deviation 4). **Accepted departure.** Without it there is no way out of edit mode after `Take all theirs`. Amend §6.1 and X-54 to say "while editing".

### Pillar 3: Color (3/4)

- A grep for hex, `rgb(`, `oklch(` and raw palette classes across `configuration`, `lists`, `access-review`, `shared-views` and `generation` found 0 hits. Warning, destructive and info alerts use semantic variants, and the conflict line uses `bg-warning-subtle` and `border-warning-border`.
- **WARNING:** in `administration-workspace.tsx:252, 261`, `text-primary` ink is spent on links the Admin cannot follow (fix 1). This is ink outside its reserved use: a link that is not a working record link.

### Pillar 4: Typography (3/4)

Across the five feature folders: `text-sm` 77, `text-xs` 31, `text-heading-sm` 9, `text-heading-lg` 1 (the h1) and `text-caption` 2. Weights: `font-medium` 50, `font-normal` 4 and `font-semibold` 1. Counts use `tabular-nums` throughout.

- **WARNING:** `scale-and-appetite-editors.tsx:187` uses `text-sm font-semibold`. This is the only 600 weight in the phase that is not a heading token (fix 5).

### Pillar 5: Spacing (3/4)

The most common spacing values are `gap-2` 32, `gap-1` 22, `gap-1.5` 18, `gap-3` 16 and `gap-4` 13. `p-4` (16px) is used for cards and the bar, and `gap-6` (24px) between sections (`setting-page.tsx:367`). All of these are on the scale.

- **WARNING:** `sm:max-w-[800px]` is an arbitrary dialog width (fix 9). `max-h-[calc(100dvh-2rem)]` is a layout constraint, which is acceptable.
- **WARNING (motion, recorded here because it sits in the card class):** `configuration-index.tsx:34` animates the cards with a hover lift (fix 4).

### Pillar 6: Experience Design (2/4)

Strengths:
- The five states are covered. The role holders have separate filtered and first-use empty states, an error state and a permission state (`role-holders.tsx:236-240`).
- Refusals keep typed input. A stale version rebases the draft with per-field `Keep mine` and `Take theirs` (`setting-page.tsx:325-333`).
- Focus returns to the h1 after an apply and to the alert after a refusal (`:435-441`).
- Ctrl/⌘ Enter applies.
- Gap 5's footer fix holds `Keep editing` still under a press (`change-confirmation.tsx:109-114, 159`).
- Moves announce politely (`list-editor.tsx:266`), and move buttons reach the touch-target height on phones (`max-md:size-11`).

Findings:
- **BLOCKER:** the Admin's usage links are dead ends (fix 1).
- **WARNING:** phone layouts are unverified in a browser (fix 2).
- **WARNING:** `Apply change` is silently disabled (fix 3).
- **WARNING:** the conflict and invalid alerts share one `alertRef` (`setting-page.tsx:371, 384`). If both ever show together, focus goes to whichever rendered last. Give each its own ref.
- **Accepted departures:**
  - *22-21 rename waits for the server.* This is the right call. An optimistic close would throw away the typed name on `LIST_LABEL_IN_USE` or on a duplicate. Amend §13's G-4 row to remove rename from the optimistic list.
  - *22-20 bar for all of edit mode.* See Pillar 2.
  - *22-30 History is the Admin's only.* This follows D-12, so the spec is wrong rather than the code (fix 10).
- **Residuals carried:** the NVDA backstop for move announcements (22-21) and the pilot comprehension backstop are still manual.

---

## Registry Safety

Registry audit: 0 third-party blocks. The UI-SPEC lists only official shadcn components, with none new. No flags.

---

## Files Audited

- `apps/csrm/src/features/configuration/{setting-page,change-confirmation,configuration-index,scale-and-appetite-editors,configuration-domain,setting-field-words}.ts(x)`
- `apps/csrm/src/features/lists/list-editor.tsx`
- `apps/csrm/src/features/access-review/{role-holders,change-log,access-review-domain}.ts(x)`
- `apps/csrm/src/features/shared-views/shared-views.tsx`
- `apps/csrm/src/features/generation/manual-start.tsx`, `apps/csrm/src/features/ai-assistance/ai-provenance-header.tsx`
- `apps/csrm/src/features/administration/administration-workspace.tsx`
- `apps/csrm/src/features/risks/post-release/post-release-domain.ts`
- Phase SUMMARYs 22-19 to 22-24, 22-29 and 22-30 (copy notes); `22-PLAN-CHECK.md` P22-E7 to P22-E9
