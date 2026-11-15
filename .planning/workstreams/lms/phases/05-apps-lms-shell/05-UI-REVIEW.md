---
phase: "05"
slug: "apps-lms-shell"
workstream: lms
status: complete
audited: "2026-11-12"
baseline: 05-UI-SPEC.md (approved 2026-11-09), 05-CONTEXT.md P5-01..P5-21, ADR 0009, docs/design/csrm-design-direction.md
overall_score: 16
max_score: 24
scores:
  copywriting: 3
  visuals: 2
  color: 3
  typography: 3
  spacing: 3
  experience_design: 2
blockers: 0
warnings: 11
---

# Phase 5 — UI Review

**Audited:** 2026-11-12
**Baseline:** 05-UI-SPEC.md (approved), with P5-01 / ADR 0009 (EdBright uses the system sans stack, no Linotte)
**Screenshots:** existing UAT captures used (`apps/lms/.tmp/uat/shots/`, 13 per theme, desktop 1440 and mobile 375). No server was started. The set has no desktop account-menu capture and no loading, error, empty, refusal or rate-limit capture, so findings about those states come from the code.
**Interaction captures:** off (not run; existing UAT captures used)

Context: UAT passed 10/10, and axe WCAG 2.2 AA and the responsive checks pass in both themes. Nothing below blocks a user task, so there are no BLOCKERs. Each finding is a specific difference from the approved contract, not a matter of taste.

---

## Pillar Scores

| Pillar | Score | Key Finding |
|--------|-------|-------------|
| 1. Copywriting | 3/4 | Copy matches the contract almost word for word, but the confirmed-Tutor empty copy is missing |
| 2. Visuals | 2/4 | The sign-in card has no brand lockup, BProton has no `bproton-logo.png`, and labels in definition lists look the same as their values |
| 3. Color | 3/4 | Status colours are paired correctly, but every retry, rate-limit and refusal panel is red, and some status text has no styling |
| 4. Typography | 3/4 | Four sizes and two weights as specified; the dt/dd hierarchy collapses in class metadata |
| 5. Spacing | 3/4 | Every value is on the scale; the dashboard intro and its link have no gap, and the BProton lockup does not use the 6px/10px geometry |
| 6. Experience Design | 2/4 | The route loading boundary shows nav skeleton rows inside `main`, the Tutor empty state is missing, and some states have no icon |

**Overall: 16/24**

---

## Top 3 Priority Fixes

1. **Missing brand lockup on sign-in and missing BProton logo in the shell** (WARNING). On the sign-in screen, the only thing that tells users which product they are in is the plain text "IdamBox LMS". The BProton build shows a serif text wordmark instead of the logo the contract requires. Fix: extract `Brand` from `components/shell/app-shell.tsx:7-10` into a shared lockup and use it at `app/sign-in/page.tsx:17`. For the BProton theme, render `bproton-logo.png` (decorative, `alt=""`) with the text descriptor, using the design direction §4 geometry (6px padding, 10px gap). Keep the text fallback.
2. **Confirmed-Tutor empty copy not implemented** (WARNING). A Tutor with no assignments sees "Your classes will appear here when you're enrolled", which is wrong for that person (P5-11, Copywriting Contract row "Confirmed Tutor empty"). Fix: add an `audience: 'tutor' | 'neutral'` field to the classes and dashboard models in the service layer. Set it to `'tutor'` only when Tutor assignment is confirmed. Render "No assigned classes yet / Your assigned classes will appear here. If you expected a class, contact your learning centre." in `features/classes/classes-view.tsx:15` and `features/dashboard/dashboard-view.tsx:12`.
3. **Route-level loading shows navigation skeleton rows in the content area** (WARNING). `app/(protected)/loading.tsx:4` renders three `.lms-nav-skeleton` rows inside `main`, below the real sidebar. Every route transition therefore flashes something that looks like a second nav. Fix: replace them with a page-shaped placeholder (title bar plus content block) built from `Skeleton`. Use the three-row nav skeleton only where access itself is still loading, in the sidebar slot.

---

## Detailed Findings

### Pillar 1: Copywriting (3/4)

Checked every row of the Copywriting Contract against the code. Sign-in, dashboard, profile, classes, detail, pagination, refusal, 429, sign-out and navigation copy all match exactly, including the curly apostrophes and the ellipsis in "Opening sign-in…" and "Signing out…".

- WARNING: the confirmed-Tutor empty heading and body are missing. Running `grep "No assigned"` over `apps/lms/src` finds nothing. Only the neutral copy exists: `features/classes/classes-view.tsx:15` and `features/dashboard/dashboard-view.tsx:12`.
- WARNING: the sign-in lockup is wrong. The contract says "EdBright with adjacent IdamBox LMS descriptor" (BProton: "BProton …"), but `app/sign-in/page.tsx:17` renders only `<p>IdamBox LMS</p>`. The screenshot `edbright-mobile-1-sign-in.png` confirms it.
- WARNING: when the class itself fails on the detail route, the copy is "We couldn't load your classes. Please try again. / Retry classes" (`app/(protected)/classes/[classId]/page.tsx:18,24`). That is list copy shown on a single-class page. The contract has no detail-specific row; either add one ("We couldn't load this class…") or use the generic boundary copy, "We couldn't load this page. / Retry page".
- Minor: the Modules retry does not map to "Loading module summaries". `features/shell/state-panel.tsx:12-15` covers only learner details and classes, so a modules retry announces "Loading page".
- Minor: the copy "Sign-in is unavailable. Please try again later." (`app/sign-in/page.tsx:22`) is not in the contract.

### Pillar 2: Visuals (2/4)

The focal points follow the contract on the dashboard, classes, detail and profile screens (title, then content). Cards have no shadow, there is no imagery, and icon-only controls are named (Menu, Account, Close navigation).

- WARNING: the BProton logo is missing. The contract (Source layout; Radii §) says "BProton uses the existing repository `bproton-logo.png` unchanged" and requires the design direction §4 lockup geometry. `components/shell/app-shell.tsx:7-10` renders text in both themes, and `grep logo` finds no asset reference in `apps/lms/src`. See `bproton-desktop-2-dashboard.png`: the serif "BProton" wordmark appears with no mark.
- WARNING: the sign-in card has no lockup (`app/sign-in/page.tsx:17`). The page has no brand identity at all, in either theme.
- WARNING: definition-list labels look the same as their values. In `features/classes/class-card.tsx:7` and `features/dashboard/dashboard-view.tsx:24`, `dt` and `dd` inherit the same 14px, 400-weight, `--foreground` style. Module metadata in `class-detail-view.tsx:22` has the same problem. In `edbright-desktop-6-class-detail.png`, "Subject / level / Mathematics · Year 5 / Period / Term 1…" reads as one undifferentiated list. Fix: give `dt` weight 500, which is in the two-weight set, and keep both at `--foreground`, because the contract forbids muted essential text.
- Minor: the missing-meeting state (`class-detail-view.tsx:26`) is two bare paragraphs. The contract's status rule calls for "explicit icon and words", so add `Info` (20px, `aria-hidden`) and info-paired surfaces.
- Minor: the dashboard's class card markup is duplicated rather than reused. `dashboard-view.tsx:13-25` reimplements `ClassCard` and `ClassMetadata` from `features/classes/class-card.tsx`, which makes the two easy to drift apart visually.

### Pillar 3: Color (3/4)

No raw palette classes, hex values or arbitrary colour overrides appear in feature code. The only literal colours are in the token package. EdBright `--primary` is the approved `oklch(0.52 0.15 152.76)` (`packages/design-tokens/edbright.css:29`). Green or ink emphasis appears only in the specified places: the sign-in primary action, Join class, the current-nav bar, inline links and focus.

- WARNING: one alert tone is used for everything. `components/ui/alert.tsx:5` hard-codes destructive colours, so the 429 "Please wait a moment" message, generic retry panels and the "Access unavailable" refusal (`features/shell/state-panel.tsx:19,47`) all render red. The contract keeps loading and missing data neutral and separates information from errors. Rate-limit waits and membership-style notices should use the info tone. Fix: add a `tone: 'error' | 'info'` variant to `Alert`, and use `info` for rate limiting.
- WARNING: some status text has no styling. The handoff failure `<p role="alert">` (`app/sign-in/development-chooser.tsx:16`), the session-expired `<p role="status">` (`app/sign-in/page.tsx:20`) and the sign-out failure (`components/shell/account-menu.tsx:14,35`) have no paired background and no icon. The contract says "status text always sits on its paired background".
- Minor: in the EdBright nav, hover and current share the `--sidebar-active` fill (`globals.css:55`). Only the 2px bar tells them apart, so a hovered item can look selected.
- Distribution: the screenshots show dominant white (EdBright) and warm paper (BProton) with the sidebar as the secondary surface, which is consistent with 60/30/10.

### Pillar 4: Typography (3/4)

The sizes used are 14/20, 16/24, 20/28 and 28/32 for EdBright, and 13/20, 14/20, 20/28 and 28/32 for BProton (`globals.css:12-21,118-124`). Weights are 400 and 500 only. No `text-*` size utilities or `font-semibold`/`font-bold` appear in the TSX. P5-01 is honoured: EdBright redefines the next/font inputs to the system sans stack (`packages/design-tokens/edbright.css:11-15`), so neither Linotte nor Plus Jakarta loads. In BProton, the title and wordmark use Instrument Serif at 400 (`globals.css:94,122`), as specified.

- WARNING: the dt/dd hierarchy collapses (see Visuals). Profile `dt` is 14 against 16 for `dd` in EdBright, but only 13 against 14 in BProton, which is barely distinguishable. Class metadata is the same size for both.
- Minor: pagination links use `lms-button` (action 14/20, weight 500) inside a `lms-metadata` list (`components/ui/pagination.tsx:6-9`). The "Page x of y" label sits at metadata size beside them, so it does not align with the link baseline.
- Minor: the development-chooser `h2` (`development-chooser.tsx:23`) has no `lms-section-title` class and falls back to Tailwind preflight body size. This is dev-only.

### Pillar 5: Spacing (3/4)

All padding, gap and margin values are on the 4/8/16/24/32/48/64 scale: Tailwind `gap-2/4/6/8`, `p-4/6`, `space-y-4/6`, and the CSS values 8, 16 and 24px. There are no arbitrary `[..px]` utilities. The gutters (16/24/40 through `--gutter-md`), page block (24/32), title gap (24), header heights (56/64) and sidebar width (256) match the contract (`globals.css:5-23,125-134`).

- WARNING: the dashboard intro and "View profile" have no gap. They sit in a `<header>` with no gap (`features/dashboard/dashboard-view.tsx:29`), so the link butts against the paragraph (`bproton-desktop-2-dashboard.png`). Fix: `className="grid gap-2"` on that header.
- WARNING: the BProton lockup geometry does not match. `.lms-brand` uses an 8px gap with no padding (`globals.css:43`), but the contract inherits the design direction §4 lockup with 6px padding and a 10px gap. This depends on fixing the logo first.
- Minor: inside the sidebar, the brand has 16px inline padding while nav links sit in an 8px list padding plus 16px link padding (`globals.css:47-50,102`). The brand text therefore starts 8px left of the nav labels, which is visible in both desktop screenshots.

### Pillar 6: Experience Design (2/4)

Strong points: skip link, a labelled sheet with focus trap and inert background, focus return, the desktop-crossing handler, `aria-current` limited to the visible nav, bounded skeletons per region with one polite status, retries scoped to the failed region with no automatic retry loop, 429 countdowns that reveal Retry only when permitted, and refusal kept separate from empty states.

- WARNING: the route loading boundary is off-contract. `app/(protected)/loading.tsx:4` renders nav-row skeletons inside `main`. The contract reserves the three-row nav skeleton for access loading in the navigation, and page loading should keep stable shell dimensions with a page-shaped placeholder.
- WARNING: the confirmed-Tutor empty state is missing (see Copywriting). The State matrix's "audience-specific no-classes panel" is not implemented.
- WARNING: the sign-in pending icon is a text glyph. `development-chooser.tsx:9` uses a literal "↗" character where the contract asks for a non-spinning progress icon. Use a Lucide icon, `aria-hidden`, at 16px.
- WARNING: a recoverable state is styled as an error. Rate-limit and generic failure panels share destructive styling (see Color), so recoverable waits look like hard failures.
- Minor: the account trigger is turned into a disabled button while the drawer is open (`mobile-navigation.tsx:94`). The background is already inert, so this is redundant, but harmless.
- Minor: modules use `key={index}` (`class-detail-view.tsx:22`). These are server-rendered static lists, so there is no user impact now; prefer a stable key.
- Coverage gap: the UAT shots contain no loading, empty, error, refusal, 429 or account-menu captures, so those states were verified only in code.

---

## Registry Safety

Registry audit: there is no `components.json` in `apps/lms`, and the UI-SPEC lists only shadcn-official or local primitives. 0 third-party blocks checked, no flags.

---

## Files Audited

- `apps/lms/src/app/globals.css`, `app/layout.tsx`, `app/sign-in/page.tsx`, `app/sign-in/development-chooser.tsx`
- `apps/lms/src/app/(protected)/layout.tsx`, `loading.tsx`, `error.tsx`, `classes/page.tsx`, `classes/[classId]/page.tsx`, `classes/[classId]/not-found.tsx`
- `apps/lms/src/components/shell/app-shell.tsx`, `mobile-navigation.tsx`, `account-menu.tsx`
- `apps/lms/src/components/ui/button.tsx`, `card.tsx`, `alert.tsx`, `pagination.tsx`, `breadcrumb.tsx`, `sheet.tsx`, `skeleton.tsx`
- `apps/lms/src/features/classes/class-card.tsx`, `classes-view.tsx`, `class-detail-view.tsx`; `features/dashboard/dashboard-view.tsx`; `features/profile/profile-view.tsx`; `features/shell/state-panel.tsx`
- `packages/design-tokens/edbright.css`, `bproton.css`, `semantic.css` (font stacks, primary, durations, sidebar aliases)
- Screenshots: `edbright-desktop-6-class-detail.png`, `bproton-desktop-2-dashboard.png`, `edbright-mobile-1-sign-in.png`
