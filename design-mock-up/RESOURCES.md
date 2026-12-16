# Reference resources

Each resource was opened in the built-in browser on 5 Dec 2026. Only free material was looked at; Pro, paid and sign-in tiers were ignored. Nothing was downloaded, installed or copied: the mock-up's look comes from the portfolio. These resources were used to cross-check choices, not as a source.

| Resource | Reached? | What it offers (free) | Used for in the mock-up |
|---|---|---|---|
| boardui.com | Yes | React design system for dashboards (React Aria, TanStack Table, Tailwind 4); free core, Pro templates | Compared against our dense tables with filter chips. Nothing taken: the DataTable is our own Radix build. |
| evilcharts.com | Yes | Animated chart components on Recharts/ECharts for shadcn | Looked at bar and area chart styling. Nothing taken: the reports use plain inline SVG with a table beside each chart, so no chart library is needed. |
| transitions.dev | Yes | Library of UI transitions, plus a motion checklist (named properties not `all`, motion tokens, reduced-motion guard, menus that open from their trigger) | Checked our motion against the checklist. We already name every transitioned property, keep three tokens (0.15/0.25/0.6s) and have reduced-motion fallbacks. Menus, selects, popovers and tooltips now grow from their trigger, using Radix's transform-origin values. |
| uiarc.dev | Yes | Free core: dialog, dropdown, tabs with a sliding indicator, toast stack, date picker | Confirmed patterns we already use (sliding segmented marker, toasts stacked bottom-right). Its command palette was skipped on purpose (the user removed "Ctrl K"). Nothing copied. |
| beui.dev | Yes | Framer Motion components (magnetic button, toast stack, OTP input) | Nothing taken: there is no Framer Motion in the mock-up, and the sign-in magnetic buttons come from the portfolio. |
| affectui.com | Yes | UI for AI agents: an inbox of needs you / running / done, with approve and reject on each item | Cross-checked how we review AI proposals: each AI-proposed risk or question has its own Confirm / Edit / Withdraw and an "AI input" marker. Nothing copied. |
| bencho.dev | Yes | Interactive micro-interaction blocks, mostly Pro. Its "Heat map" is a hover effect on text, not a matrix. | Nothing taken: the blocks are playful consumer pieces, and work screens get no showpieces. |
| kobra.systems | Yes | shadcn motion components: toast stack, command menu, halftone dots | Nothing taken: the dot field comes from the portfolio. |
| collectui.com | Yes | Daily UI shots by category (Dashboard, Admin Panel, Settings) | Browsed the Dashboard category. It supports a light sidebar with a wide work area. Nothing copied. |
| 60fps.design | Yes | Motion captures from iOS apps | Nothing taken: these are native mobile gestures, out of scope for a web tool. |
| minimal.gallery | Yes | Curated minimalist websites | General reference for restraint. Nothing taken. |
| land-book.com | Yes in the browser (the plain fetcher got 403) | Landing page gallery | Nothing taken: these are marketing pages, not app screens. |
| landdding.com | Yes | Landing page and template gallery; Pro ignored | Nothing taken, for the same reason. |
| inspora.design | Yes (saving needs a sign-in; not used) | Visual archive of web, branding and product work | Nothing taken. |
| footer.design | Yes | Footer gallery | Nothing taken. The user removed oversized footers; the only footer is a one-line mono stamp on the printable report. |
| brandguidelines.net | Yes | Index of official brand guidelines, including Vercel Geist and GOV.UK | Checked Geist usage (body and mono faces). The request form's one topic per step and its final "Check" step match the GOV.UK pattern listed there. |
| logosystem.co | Yes | Logo gallery | Nothing taken. The wordmark is the portfolio's dot tile with a serif "CSRM". |
| visualjournal.it | Yes | Editorial and branding case studies | Nothing taken. |
| recent.design | Yes | Design inspiration feed | Nothing taken. |
| posts.design | Yes | Social posts and OG image gallery | Nothing taken: an internal app has no OG images. |
| noiced.com | Yes | Daily web design picks | Nothing taken. |
| deck.gallery | Yes in the browser (the plain fetcher got 403) | Brand guidelines, impact reports, pitch decks | Checked the printable assessment report reads like a document (serif title, numbered sections, one table). Nothing copied. |
| mnmm.xyz | **No** | The domain does not resolve (nslookup finds no A/AAAA records); the browser could not navigate | — |
| ogpedia.xyz | **No** | The domain does not resolve (nslookup finds no A/AAAA records); the browser could not navigate | — |

## Repos

The README and key files were read on github.com in the browser. Neither was cloned or installed.

**Nutlope/hallmark** is an "anti-AI-slop" design skill for coding agents (MIT). It sets a non-waivable Floor, then gates and a sweep with a browser lint. Its `references/flow.md § App screens` covers tools like CSRM.
- **What the mock-up follows:**
  - Every colour and font comes from a token.
  - No `transition: all`, and no animated width or height.
  - Focus is always visible.
  - Every animation has a reduced-motion fallback.
  - The container is capped and centred.
  - The sidebar is justified by more than seven places to go, and becomes a drawer on phones.
  - Tables come before cards.
  - The accent marks only the primary action, selection and state.
  - Empty states name the one action that fills them.
  - Destructive steps are confirmed.
  - Motion shows state rather than decoration; showpieces appear only on sign-in and empty states.
- **Departures made on purpose,** because the brief asks for the portfolio's language: numbered eyebrows, mono labels in tracked capitals, and meta lines joined with middle dots. Hallmark lists all three as machine-made tells, and they should be reconsidered if the portfolio voice is relaxed.
- **Departures not yet addressed:**
  - `overflow-x: clip` is not set on html and body.
  - Bordered "Check" blocks sit inside a card on the request form's last step, a card inside a card.
  - The lists' filters and views don't live in the URL. Only the risk register reads `?l=&c=&rating=`.
  - Home lists stagger in on load, where Hallmark wants no load-time reveal on app screens.
  - Error states are absent, since there is no backend to fail.

**nextlevelbuilder/ui-ux-pro-max-skill** is a design-intelligence skill. It has a Python search CLI over styles, palettes, font pairings and 141 UX guidelines, plus a priority table and a pre-delivery checklist.
- **What the mock-up follows:**
  - Contrast is at least 4.5:1, checked by `pnpm contrast` in both themes.
  - Focus is visible, and icon-only buttons have labels.
  - Icons are Lucide SVGs, not emoji.
  - Colours are semantic tokens.
  - Durations are tuned per context (three, not one).
  - Errors sit next to the field, and focus moves to the first one.
  - Rating badges don't rely on colour: they carry a shape and text.
  - Breadcrumbs give a predictable way back.
  - Every record has a deep link.
  - The layout is checked at 375px and desktop.
- **Where it departs:**
  - Body text is 14px, not 16px, for an information-dense tool.
  - Mono labels and heat map axis labels are 11px, below the guide's 12px floor.
  - Small buttons look 32px tall. On touch screens their hit area grows to 44px; with a mouse it stays 32px, which still meets WCAG 2.2 AA (24px).
  - Filters don't deep-link (see above).
  - There is no unsaved-changes warning on the request form or the assessment summary editor.
