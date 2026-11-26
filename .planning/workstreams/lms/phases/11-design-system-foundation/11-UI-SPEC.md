---
phase: "11"
slug: "design-system-foundation"
status: approved
reviewed_at: "2026-11-25"
shadcn_initialized: true
preset: new-york
created: "2026-11-25"
---

# Phase 11 — UI Design Contract

This contract covers UIX-04, UIX-05, UIX-06, UIX-07 and UIX-17 (findings UX-03, UX-04, UX-08, UX-09 (PageHeader part), UX-14 and C-01, C-02, C-03, C-07, C-08, C-10 to C-16). It inherits the Phase 5 design contract, the Phase 10 contract (PublicFrame, the recovery hierarchy and the P10-14 exam reading) and both build themes. Migration decisions D-01 to D-30 stay fixed. This is a specification. It claims no implementation or browser acceptance.

The phase adds no new visual language. It takes the patterns the application already uses well (`.lms-page-title`, `.lms-section-title`, `.lms-metadata`, `Alert` tones, `StatePanel` retry behaviour, the Phase 10 `PublicFrame`), turns each into one component, moves every route onto those components, and then adds a lint guard so they cannot drift.

## Unattended choices

| Choice | Selected outcome | Reason |
| --- | --- | --- |
| New primitives | Write shadcn new-york source for Input, Textarea, Label, Select, RadioGroup and Checkbox into `src/components/ui`, built on the installed `radix-ui@1.6.7`. | shadcn first, with no new runtime dependency: `radix-ui` already ships `label`, `select`, `radio-group` and `checkbox`. The shadcn CLI is not installed locally. The source follows the CLI's new-york output, adapted to LMS tokens. |
| Select | Use the Radix Select (shadcn `Select`) for single choices of eight options or fewer that sit inside forms. Keep a styled native `<select>` (`NativeSelect`) for long or filter lists and for the marking class filter. | A native select is the most robust choice on phones and for long lists. Both share the Field contract and the 44px height. |
| Tables | Not in this phase. | Table, Badge and `ScrollableTable` belong to UIX-11 (Phase 13). |
| PageHeader breadcrumbs | A `breadcrumb` or `back` slot is supported now. Routes that already have a back link keep its destination and move it into the slot. Adding breadcrumbs to every detail route is Phase 14 (UIX-13). | Keeps this phase to structure, not navigation redesign. |
| Marking workspace | Its h1 moves into PageHeader. Its h2/h3 sizes move onto `lms-section-title`. Its controls move onto Field primitives. Its layout does not change. | The layout redesign is Phase 12 (UIX-09). This phase must not pre-empt the split. |
| Guard scope | The new weight, size and px checks apply to `apps/lms` files only. | CSRM's lint result must not change (STATE, v1.1 roadmap decision). |

## Design System

| Property | Value |
| --- | --- |
| Tool | shadcn, checked-in app-local primitives |
| Preset | `new-york`, neutral base, CSS variables (`apps/lms/components.json`) |
| Component library | Installed `radix-ui@1.6.7` (unified package) |
| Icon library | Existing lucide-react; decorative icons carry `aria-hidden` |
| Font | EdBright system sans; BProton local Plus Jakarta Sans and Instrument Serif, as in Phase 5 |
| Theme | EdBright default, BProton build; no runtime picker, light only |
| Scope | `apps/lms`, plus an additive rule in `packages/eslint-config/semantic-styles.mjs` scoped to `apps/lms` paths |

## Component Inventory

Existing source primitives (enumerated from `apps/lms/src/components/ui/*.tsx` on 2026-11-25, 10 files): alert-dialog, alert, breadcrumb, button, card, dropdown-menu, pagination, separator, sheet, skeleton. Existing shared components: `PublicFrame` and `BrandLockup` (`src/components/shell`), and `StatePanel`, `SectionRefusal` and `FailureNotice` (`src/features/shell/state-panel.tsx`).

### New primitives (`src/components/ui`)

| Component | Built on | Contract |
| --- | --- | --- |
| `Label` | `radix-ui` Label | Body or action size, weight 500, `--foreground`. Never colour-only for required: the visible "(optional)" suffix marks optional fields; required is the default. |
| `Input` | native `input` | `min-height: var(--lms-control-height)`, 8px/12px padding, `--radius-md`, `--input` border, `--background` fill, body size. `aria-invalid="true"` switches the border to `--destructive`. Focus uses the global `:focus-visible` ring. |
| `Textarea` | native `textarea` | Same as Input; `min-height` is the larger of the control height and three body lines; it resizes vertically only. |
| `NativeSelect` | native `select` | Same box as Input, with a lucide `ChevronDown` decoration that ignores the pointer. |
| `Select` | `radix-ui` Select | Trigger has the Input box. Content uses `--popover`, `--border` and `--radius-md`. Items are at least 44px tall, with a check icon for the selected item. |
| `RadioGroup` | `radix-ui` RadioGroup | Each item is a whole-row label, at least 44px tall, with a 20px indicator. The checked state shows the indicator and a `--primary` border, never colour alone. |
| `Checkbox` | `radix-ui` Checkbox | Same row rule as RadioGroup, with a check icon when checked. |

### New composed components

| Component | Location | Contract |
| --- | --- | --- |
| `PageHeader` | `src/components/page/page-header.tsx` | Server Component. Props: `title` (required), `lead?`, `actions?`, `breadcrumb?` (a `Breadcrumb` node) or `back?` (`{ href, label }`), `headingId?`. It renders `<header>`, the breadcrumb or back link, then the one h1 with `.lms-page-title`, the lead with `.lms-lead` (body size, `--muted-foreground`), and the actions in a wrapping row with 8px gaps. On desktop the actions sit beside the title block; below 640px they stack under the lead. It is the only place an h1 may render inside `(protected)` routes and in `PublicFrame`. |
| `DescriptionList` | `src/components/page/description-list.tsx` | Props: `items: { term, value, hidden? }[]`, `layout?: 'stacked' \| 'inline'`. It renders `<dl>`. `dt` uses `.lms-metadata` with `--muted-foreground` and weight 400; `dd` uses body with `--foreground`. Items whose value is empty, null or "unavailable" are not rendered (no "unavailable" text). Inline layout is a two-column grid at 640px and up, and stacked below that. |
| `Field` | `src/components/form/field.tsx` | Props: `label`, `hint?`, `error?`, `optional?`, `children` (one control) or `legend` for a group. It generates the ids, passes `id`, `aria-describedby` (hint id and error id, in that order, only those present) and `aria-invalid` to the child through a render function or context. The hint is `.lms-metadata` muted. The error is `.lms-metadata` in `--destructive` with a `CircleAlert` icon, inside `role="alert"` only when it appears after a submit. A group (`RadioGroup`, `Checkbox` set) renders as a `fieldset` with a `legend` and puts the description on the fieldset. |
| StatePanel family | `src/features/shell/state-panel.tsx` (extended) | See "StatePanel family" below. |

## StatePanel family

One module exports every non-content state. Each has one visual shape: an `Alert` with a tone, a lucide icon (`aria-hidden`), an optional h2 or h3 title through `.lms-section-title`, one message paragraph, and at most one primary action plus at most one secondary link.

| Export | Used for | Tone and icon | Actions |
| --- | --- | --- | --- |
| `EmptyState` | No items yet | neutral (`--surface`), `Inbox` | Optional one primary link (for example "Go to your classes") |
| `StatePanel` (existing) | Transient failure that a retry can fix | error, `CircleAlert` | Retry (one), as now. Rate-limited uses the warning tone with "Try again after {time}" |
| `FailureNotice` (existing) | Failure that a retry cannot fix | error, `CircleAlert` | The page's own way back, never Retry (P10-07) |
| `SectionRefusal` (existing) | Access refused for a section | warning, `CircleAlert` | Return to dashboard (when allowed) and Sign out |
| `ExpiredState` | Session or link expired | warning, `Clock` | One action: sign in again, or the route's recovery |
| `UnavailableSection` | A section inside a page whose read failed or is not available to the viewer | warning, `CircleAlert` | At most one: Retry for transient, or a return link |
| `LoadingState` | Route and section loading | `Skeleton` blocks shaped like the content, with a visually hidden `role="status"` "Loading {thing}…" | none |

Rules:
- A state never renders its own h1. A full-page state receives the page's `PageHeader` around it. `StatePanel`'s existing `title` prop renders through `PageHeader`.
- There is never more than one primary action, and never two controls that do the same thing (for example a Retry button and a "Try again" link together).
- Loading copy is "Loading {thing}…" with a single ellipsis character (U+2026), sentence case, in every state (fixes C-13).
- Headings have no trailing full stop. Messages are full sentences that end with one.
- Failure, refused and expired states are never shown by colour alone: the icon and the text carry the meaning.

## Spacing Scale

| Token | Value | Usage |
| --- | --- | --- |
| xs | 4px | Label to control, icon to text |
| sm | 8px | Hint and error under a control, action gaps |
| md | 16px | Field to field, mobile gutter |
| lg | 24px | Section padding, PageHeader to first section |
| xl | 32px | Page block and major section gaps |
| 2xl | 48px | Inherited control height (`--control-h`, 3rem) |
| 3xl | 64px | Inherited desktop header geometry |

Use the existing `--lms-page-gutter`, `--lms-page-block`, `--lms-section-gap`, radius and `--lms-control-height` tokens. Every control is at least `--lms-control-height` (44px in BProton, 48px in EdBright), which meets the 44px rule. No arbitrary `[..px]` utility is allowed in feature components after this phase; the guard enforces it.

## Typography

Four sizes per theme and exactly two weights, 400 and 500, as Phase 5 set them. Feature components use only the aliases below. Raw Tailwind sizes (`text-xs` to `text-5xl`), `font-semibold`, `font-bold` and px font sizes in CSS are removed (C-01, C-08).

| Role | Class or alias | EdBright | BProton | Weight |
| --- | --- | --- | --- | --- |
| Metadata, hint, error, dt | `.lms-metadata` / `--lms-metadata-size` | 14 / 20px | 13 / 20px | 400 |
| Body, dd, lead, control text | body / `--lms-body-size` | 16 / 24px | 14 / 20px | 400 |
| Actions, labels | `--lms-action-size` | 14 / 20px | 14 / 20px | 500 |
| Section (h2, h3) | `.lms-section-title` | 20 / 28px | 20 / 28px | 500 |
| Page title (h1) | `.lms-page-title` via PageHeader | 28 / 32px, sans 500 | 28 / 32px, display 400 | theme |

`font-medium` is the only emphasis utility. `.lms-sign-in-note` (12px) and `.lms-enrol-note` / `.lms-enrol-error` (14px literal) move onto `--lms-metadata-size` with `--lms-compact-leading`. The marking pages' h1 and h2/h3 move onto the same classes as every other page, so BProton Tutors get the serif title (C-02).

## Color

| Role | Semantic value | Usage |
| --- | --- | --- |
| Dominant (60%) | `--background`, `--foreground` | Page canvas, body text, control fill |
| Secondary (30%) | `--surface`, `--border`, `--input`, `--muted-foreground` | Cards, control borders, metadata, empty states |
| Accent (10%) | `--primary`, `--primary-foreground`, `--text-link`, `--ring` | The one primary action, links, focus, checked indicators |
| Warning | `--warning-subtle`, `--warning-border` | Refused, expired, rate-limited, unavailable section |
| Destructive | `--destructive` group | Real errors and invalid fields only |

No new colours. Contrast stays as each theme defines it. The EdBright contrast pairs pending with the operator (STATE, "EdBright contrast") are not changed here.

## Screen and Interaction Contracts

### Every route

Each of the 27 `page.tsx` routes under `src/app` (23 protected, sign-in, enrol, exam and the root redirect, which renders no heading) and the Phase 10 `not-found` and `global-error` pages renders:
1. exactly one h1, through `PageHeader`;
2. sections as h2 (and module items as h3) through `.lms-section-title`;
3. label/value pairs through `DescriptionList`;
4. every form control through `Field` and the new primitives;
5. every non-content state through the StatePanel family.

The routes keep their current content, order, destinations and copy except where this contract normalises copy (loading ellipses, trailing full stops, "unavailable" values hidden).

### Forms in scope (C-03, C-07, C-14)

Enrol (code input), the marking queue class filter (`NativeSelect`), the marking workspace score, rubric radios and feedback textareas (controls only; layout unchanged), progress date filters, the PDF viewer page input, the writing editor's surrounding fields, practice answer options (`RadioGroup`, with its post-submit error on the fieldset), and the test and exam player answer inputs. After migration a screen-reader user hears each field's hint and error, and an invalid field reports `aria-invalid="true"`.

### Behaviour that must not change

Retry semantics (only for transient failures, P10-07), the exam P10-14 states, the autosave and never-lose-answers behaviour of the test player and writing editor, the marking leave guard (the raw `<a href="/marking">` keeps its full navigation and gets a comment, C-12), publish as the only release, and advisory AI.

## Guard (UIX-17)

`scripts/lms/check-semantic-styles.mjs` and `packages/eslint-config/semantic-styles.mjs` gain these checks for files under `apps/lms/src` only:
- `font-semibold`, `font-bold`, `font-extrabold`, `font-black` and `font-[...]` utilities;
- Tailwind size utilities outside the alias set (`text-xs`, `text-sm`, `text-base`, `text-lg`, `text-xl`, `text-2xl` and up, and `text-[...]`);
- arbitrary px values in utilities (`*-[NNpx]`), except a named allowlist of the inherited Phase 5 geometry, each with its reason;
- in `apps/lms/src/**/*.css`: `font-size` or `font-weight` with a literal value instead of a `var(--...)` (except the alias definitions themselves), and `font-weight` 600 or above;
- an h1 element outside `PageHeader` and `PublicFrame`'s own source;
- a `role="alert"` or `role="status"` paragraph outside the StatePanel family, Field and the primitives.

Colour-literal checks stay as they are. The guard lands last, so it starts green, and a test fixture proves each new check fails on a sample violation. CSRM's lint output is identical before and after.

## Copywriting Contract

| Element | Copy |
| --- | --- |
| Loading | "Loading {thing}…" (for example "Loading classes…", "Loading learner details…") |
| Empty list | "No {things} yet." plus one optional next step |
| Unavailable section | "{Section} isn't available right now." with Retry only when transient |
| Optional field suffix | "(optional)" |
| Field error | One sentence saying what to fix, for example "Enter a date in the format DD/MM/YYYY." |
| Headings | Sentence case, no trailing full stop |

Australian English, sentence case, and JDL terms (Student, Tutor, Writing homework, Online test, Knowledge point). The wider copy pass and voice guide are Phase 14 (UIX-15).

## Responsive and Accessibility Acceptance

- Playwright plus axe for every route the phase touches, at 375, 768 and 1440, in both themes, with no horizontal overflow and no axe violation the route did not already carry before the phase (the known EdBright 320px item goes to Phase 14).
- Vitest for PageHeader, DescriptionList, Field (ids, `aria-describedby` order, `aria-invalid`), each new primitive's height and invalid state, and each StatePanel export (one primary action, copy rules).
- Before and after screenshots, in both themes, for the dashboard, classes, class detail, homework, tests, marking queue, marking workspace, progress, profile, sign-in, enrol and the exam state page.
- Keyboard: every primitive is operable by keyboard alone, and Select and RadioGroup follow the Radix keyboard model.

## UI Considerations

| Surface | Considerations |
| --- | --- |
| PageHeader | Long titles wrap with `overflow-wrap: anywhere`. Actions wrap. One h1 per document. The back link is a real link. |
| Field and primitives | Loading or disabled controls keep their height. Errors appear after a submit and on blur after the first submit. Hints are always visible. |
| StatePanel family | Empty, loading, transient error, permanent failure, refused, expired, rate-limited, unavailable section. Each is reachable in a unit test. |
| DescriptionList | Empty and unavailable values are hidden. Long values wrap. |

## Registry Safety

| Registry | Blocks used | Safety gate |
| --- | --- | --- |
| Official shadcn new-york source, written locally | Label, Input, Textarea, Select, RadioGroup, Checkbox | Built on the installed `radix-ui@1.6.7`; no third-party registry, no CLI download, no new runtime dependency |

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS
- [x] Dimension 7 Inventory Provenance: PASS

**Approval:** checked against the seven dimensions in a single-session review on 2026-11-25 (the checker role is held by the same session under `SingleAgentPrompt.md`). No implementation, browser test, UAT or release is accepted by this specification.
