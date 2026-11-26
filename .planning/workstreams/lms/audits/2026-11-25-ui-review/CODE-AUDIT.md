# LMS app: code-level UI audit

**Audited:** 2026-11-25
**Scope:** all of `apps/lms/src`, both build themes (EdBright, BProton)
**Baseline:** 05/06/07 UI-SPEC, 09-UI-REVIEW, docs/design/csrm-design-direction.md
**Screenshots:** none. This is a code-only audit; the live pass is run separately.
**Interaction captures:** off (interaction_capture: false)

## Pillar scores

| Pillar | Score | Justification |
|---|---|---|
| 1. Copywriting | 3/4 | The copy names the domain and the recovery steps ("Return to assigned tests", "Leave unsaved marking?", "Save marking and leave"). It has small consistency faults. Loading strings mix a trailing ellipsis with none (`state-panel.tsx:13-17`). One h1 ends with a full stop ("Test insights unavailable." `insights-view.tsx:68`). Marking failures are an unstyled `role=status` line plus a link (`marking/page.tsx:15,31`), while other routes use StatePanel copy. The class-detail "classes" failure wording from 09-UI-REVIEW is still open. |
| 2. Visuals | 3/4 | The shell, brand lockup, cards, skip link and nav active state are consistent. The Tutor marking area has its own visual language: `text-2xl font-semibold` headings, raw stat tiles (`marking/page.tsx:17`) and unpadded recovery textareas (`marking-workspace.tsx:329-330`). The public exam route renders outside any shell, with no brand, in an ad-hoc `max-w-5xl p-4` container (`exam/[token]/page.tsx:19`). |
| 3. Color | 3/4 | No hex, rgb or raw Tailwind palette classes in TSX. Charts use `--chart-1`, `--muted` and `currentColor`. Status carries text labels as well as colour. Deductions: `accent-primary` on native radios and checkboxes (`practice-session.tsx:51`) relies on UA rendering. Enrol and sign-in status lines use raw `color: var(--destructive)` paragraphs, not the `Alert` tone system (`globals.css` `.lms-sign-in-error`, `.lms-enrol-error`). Dark mode is out of scope by contract (05-UI-SPEC:50, "no runtime picker or dark mode"). Both themes declare `color-scheme: light` only. |
| 4. Typography | 2/4 | The contract says "four sizes per theme, two weights (400 and 500)" (05-UI-SPEC:195; repeated in 06:97 and 07:91). The code uses `font-semibold` (600) in about 30 places across marking, tests, tutor-tests, practice, progress and writing. It also uses Tailwind `text-2xl`, `text-xl` and `text-sm` (19 uses) next to the `--lms-*` aliases. As a result, marking h1s render at Tailwind 24px/600 while every other h1 uses `.lms-page-title` (28px, theme weight). globals.css also hard-codes 12px and 14px (`.lms-sign-in-note`, `.lms-enrol-note`, `.lms-enrol-error`), which bypasses the theme-variable metadata size (13px in BProton). |
| 5. Spacing | 3/4 | Spacing follows a 4/8 grid (`gap-2/4/6/8`, `space-y-*`) and the shell tokens (`--lms-page-gutter`, `--lms-page-block`). Arbitrary values are limited to `max-h-[85dvh]` ×3 and the shadcn `w-[calc(100%-2rem)]`. Control spacing is inconsistent: inputs use `p-2`, `p-2 w-24 rounded` (PDF page), or `8px 12px` with `min-height: 44px` (enrol). The PDF page input and recovery textareas have no min-height, so touch targets fall below 44px on mobile BProton. |
| 6. Experience Design | 3/4 | Loading, refusal, rate-limit, retry and unsaved-change guards are thorough: AlertDialog for leave, publish and reset, focus return, aria-busy, `role=status`. Gaps: only `(protected)` has `error.tsx` and `loading.tsx`, plus `tests/loading.tsx`. `/exam/[token]`, `/sign-in`, `/enrol` and the root have no error boundary, no `not-found.tsx` and no `global-error.tsx`, so unknown URLs get Next's unbranded 404. Only `classes/[classId]` has a not-found page. aria-invalid and aria-describedby are wired in enrolment, progress dates, the PDF page and the writing editor, but not on the marking select or the practice fieldset. |

**Overall: 17/24**

## Status of prior (09-UI-REVIEW) findings

- Class-detail failure copy says "classes": **still open** (Low).
- Unstyled status paragraphs on sign-in: **still open** (`.lms-sign-in-status` / `-error` are plain coloured `<p>`s) (Low).
- All other 05 and 09 items remain fixed in code: lockup, `lms-metadata`, Tutor empty copy, content skeleton, Alert tone, Lucide icon, guarded test exit.

## Consolidated findings

| ID | Title | Severity | Pillar / dimension | Affected |
|---|---|---|---|---|
| C-01 | Weight 600 and Tailwind sizes break the 4-size/2-weight contract | High | Typography | marking, tests, tutor-tests, practice, progress, writing |
| C-02 | Marking routes use ad-hoc page headers, not `.lms-page-title` | High | Consistency / Visuals | `/marking`, `/marking/[id]` |
| C-03 | Form controls are hand-rolled with four different stylings (no shadcn Input/Select/Textarea/Label) | High | shadcn usage / Forms | enrol, marking, progress, PDF viewer, writing, practice, test player |
| C-04 | Missing error/not-found boundaries outside `(protected)` | Medium | Experience | `/exam/[token]`, `/sign-in`, `/enrol`, root 404 |
| C-05 | Public exam route has no shell, brand or skip link and uses ad-hoc layout | Medium | Visuals / A11y | `/exam/[token]` |
| C-06 | Tables hand-rolled with diverging markup | Medium | shadcn usage / Tables | marking queue, progress charts, test result, insights |
| C-07 | Undersized touch targets on several inputs | Medium | Spacing / A11y | PDF page input, recovery textareas, practice options |
| C-08 | Hard-coded px font sizes in globals.css bypass theme aliases | Medium | Tokens / Typography | sign-in note, enrol note/error |
| C-09 | Very long single-line JSX hides structure and duplicates markup | Medium | Maintainability / Consistency | marking-workspace (22 lines >220 chars), class-detail, practice-session, classes-view, progress-charts |
| C-10 | Failure states not using StatePanel/Alert | Medium | Consistency / Experience | marking counts, marking parse failure, practice/progress/test/announcement "unavailable" sections |
| C-11 | Breadcrumbs only on class detail; back links are inconsistent | Low | Navigation / IA | detail routes (materials, recordings, submissions, tests/[id], marking/[id]) |
| C-12 | Raw `<a href="/marking">` in marking workspace | Low | Navigation | `/marking/[id]` |
| C-13 | Loading/copy punctuation inconsistencies | Low | Copywriting | state-panel, insights-view |
| C-14 | aria-invalid/describedby coverage incomplete | Low | Forms / A11y | marking class select, practice answer fieldset, exam player |
| C-15 | Prior items still open (class-detail copy, sign-in status styling) | Low | Copywriting / Color | `/classes/[id]`, `/sign-in` |
| C-16 | Semantic-style guard does not catch weight, size or px drift | Low | Tokens / tooling | `scripts/lms/check-semantic-styles.mjs` |

## Detail

**C-01 (High).** Contract: 05-UI-SPEC:195, 06:97, 07:91 ("weights 400 and 500 only"). Evidence: `marking/page.tsx:17,29,31,39`; `marking-queue.tsx:109`; `practice-session.tsx:49`; `progress-filters.tsx:15`; `released-feedback-view.tsx:18-19`; `question-navigation.tsx:11`; `result-view.tsx:22,29`; `test-player.tsx:179`; `test-view.tsx:13`; `insights-view.tsx:83,92`; `preview-view.tsx:41,44`. There are 7 `text-2xl`, 7 `text-xl` and 5 `text-sm`. Fix: replace these with `lms-page-title`, `lms-section-title` and `lms-metadata`, and use `font-medium` for emphasis. Add a lint rule (see C-16).

**C-02 (High).** `marking/page.tsx:29-39` and `marking/[submissionId]/page.tsx:11` use `text-2xl font-semibold` or `font-medium` h1s. `marking-workspace.tsx:320,328,344,348,361` use `text-xl font-medium` h2/h3. Every other route uses `.lms-page-title` (font-display, theme weight, title gap), so BProton Tutors lose the serif title. Fix: extract a `PageHeader` component (title, optional lead, actions, breadcrumb) and use it on all routes.

**C-03 (High).** `src/components/ui` has only alert, alert-dialog, breadcrumb, button, card, dropdown-menu, pagination, separator, sheet and skeleton. Input, Label, Select, Textarea, Table, Tabs, Badge, Tooltip, Progress, RadioGroup and Checkbox are missing. Hand-rolled variants:
- `.lms-enrol-input` (globals.css, 44px, `8px 12px`)
- `rounded-md border-input p-2 min-h-11` (`marking-queue.tsx:103`)
- `rounded-md p-2`, no min-height (`progress-filters.tsx:16-18`)
- `rounded p-2 w-24` (`pdf-viewer.tsx:108`)
- `w-full border` with no radius or padding (`marking-workspace.tsx:329-330`)
- a native `accent-primary` radio (`practice-session.tsx:51`), plus radio labels styled as cards (`marking-workspace.tsx:367`)

Fix: add the shadcn Input, Textarea, Label, Select (or a styled native select), RadioGroup and Checkbox, bound to `--lms-control-height` and the `aria-invalid` destructive border, then migrate all of the above.

**C-04 (Medium).** The only boundary files are `(protected)/error.tsx`, `(protected)/loading.tsx`, `tests/loading.tsx` and `classes/[classId]/not-found.tsx`. There is no `app/not-found.tsx`, `app/global-error.tsx`, `exam/[token]/error.tsx|loading.tsx`, or `sign-in`/`enrol` error file. Fix: add a branded root not-found and global-error on the sign-in card pattern, plus error and loading files for the exam route.

**C-05 (Medium).** `exam/[token]/page.tsx:19` uses `<main className="mx-auto min-h-screen w-full max-w-5xl space-y-6 bg-background p-4 ...">`. It has no BrandLockup, no skip link, and its gutter ignores `--lms-page-gutter`/`--container-max`. Fix: add a public layout (shared with `(public)/layout.tsx`) that has the header lockup and the `.lms-content` geometry.

**C-06 (Medium).** `marking-queue.tsx:25` (desktop-only table with a card fallback), `progress-charts.tsx:15,27`, `result-view.tsx:22` and `insights-view.tsx:91` each set their own caption, padding and head weight. The progress tables do have good scroll regions (`role=region tabIndex=0`). Fix: add the shadcn Table and a shared scrollable-region wrapper.

**C-07 (Medium).** The PDF page input (`pdf-viewer.tsx:108`, `p-2`, about 38px) and the recovery textareas (`marking-workspace.tsx:329-330`) have no min-height. The practice options are `size-5` inputs (`practice-session.tsx:51`), though the label widens the hit area. BProton mobile expects `--lms-control-height: 44px`. Fix: `min-h-[var(--lms-control-height)]` through the shared Input/Textarea from C-03.

**C-08 (Medium).** `globals.css` sets `.lms-sign-in-note { font-size: 12px; line-height: 18px }` and `.lms-enrol-note`/`.lms-enrol-error { font-size: 14px }`. The 12px value adds a fifth size. Fix: use `var(--lms-metadata-size)` with `--lms-compact-leading`.

**C-09 (Medium).** Lines over 220 characters: marking-workspace.tsx (22, 425 lines in total), class-detail-view (8), practice-session (7), classes-view (7), progress-charts (6), practice-view (5), dashboard-view (5). Whole components sit on one line (e.g. `class-detail-view.tsx:14,26`, `marking/page.tsx:29-35`). The "X unavailable" section block is repeated as inline markup in practice-view:9, progress-view:8, announcement page:13, test-view:10, insights-view:68 and video-viewer:51. Fix: format these files (Prettier print width) and extract `UnavailableSection` (h1 + `role=alert` + return link), or route these blocks through StatePanel.

**C-10 (Medium).** The marking counts failure (`marking/page.tsx:15`) and the parse failure (`:31`) are a `role=status` p plus a link with no Alert styling. Several "unavailable" sections use a bare `<p role="alert">` with no Alert tone or icon. Fix: use `Alert tone="error"` or `"warning"`, or StatePanel, so failures look the same everywhere (09 fixed the tone system; it is not applied in these places).

**C-11 (Low).** `ui/breadcrumb` is used only in `class-detail-view.tsx:26`. Materials, recordings, homework videos, announcements, submissions and test results use text links ("Return to …"), which differ in placement and wording. Nav active state is mapped well by `isCurrentRoute`. Every registry href exists under `src/app` (`/tests` included). Fix: add breadcrumbs, or a consistent top "back" link, to the PageHeader from C-02.

**C-12 (Low).** `marking-workspace.tsx:404` uses a raw `<a href="/marking">`. It is probably deliberate, so the beforeunload guard runs on a full navigation. Add a comment, or route it through the same `destination` guard used by the leave dialog.

**C-13 (Low).** `state-panel.tsx:13-17`: "Loading learner details" and "Loading classes" have no ellipsis, while "Loading homework…" does. `insights-view.tsx:68` h1 ends with a "." Fix: normalise the ellipsis and drop the trailing full stop from headings.

**C-14 (Low).** Enrolment, progress dates, the PDF page and the writing editor wire aria-invalid and aria-describedby. The marking class select, the practice fieldset (an error after submitting with no selection) and the test player input (`test-player.tsx:180`) do not. Fix: wire `aria-describedby` to the inline message through the shared field component.

**C-15 (Low).** Carried over from 09-UI-REVIEW, unchanged.

**C-16 (Low).** `check-semantic-styles.mjs` delegates to `packages/eslint-config/semantic-styles.mjs`. It catches literal colours and theme-definition drift: no hex or palette classes were found. It does not flag `font-semibold`/`font-bold`, Tailwind `text-*` sizes outside the alias set, arbitrary `[..px]` values, or px literals in globals.css, and it ignores CSS-class drift. Fix: extend the rule with a weight and size allowlist.

## Responsive, accessibility and theme notes (no finding needed)

- Breakpoints are consistent: 640, 768 (shell grid) and 1024 (gutter). There are no fixed widths beyond `min(320px, 100vw-32px)` and `min(100%, 640px)`, and `overflow-wrap:anywhere` and `min-w-0` are applied widely.
- Skip link, `main#main-content`, labelled `nav`/`header`, a global `:focus-visible` ring, forced-colours rules and a reduced-motion override for the sheet are all present. Icon-only buttons (Account, Menu, Close) have aria-labels.
- Themes are compiled in (`data-theme` from `compiledTheme()`), and both declare `color-scheme: light`. That is consistent with the contract's "no dark mode", so nothing needs to flip at runtime.

## Files audited

`apps/lms/src/app/**` (all routes, globals.css, layouts, boundaries); `components/shell/*`; `components/ui/*`; `features/{access,classes,dashboard,enrolment,exam,marking,media,practice,progress,profile,shell,tests,tutor-tests,writing,announcements}/*.tsx`; `lib/theme/*`; `packages/design-tokens/*.css`; `scripts/lms/check-semantic-styles.mjs`; 05/06/07 UI-SPEC; 09-UI-REVIEW.
