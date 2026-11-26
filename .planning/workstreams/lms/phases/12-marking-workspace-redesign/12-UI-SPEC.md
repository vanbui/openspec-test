---
phase: "12"
slug: "marking-workspace-redesign"
workstream: lms
requirement: UIX-09
status: approved
created: "2026-11-26"
reviewed_at: "2026-11-26"
shadcn_initialized: true
preset: new-york
---

# Phase 12 — Marking workspace UI design contract

## Scope and authority

Design contract for LMS v1.1, UIX-09, `/marking/[submissionId]`, ROADMAP Phase 12 success criteria 1–4 and its mandatory behaviour-preserving split. Implementation scope is `apps/lms` only. No backend, generated API contract, authorisation semantics, shared package, marking queue, dashboard or shell-navigation redesign. Strapi remains the production API boundary; existing typed actions/services and shared validation remain authoritative. This document specifies future acceptance; it does not claim implemented UI, passing browser checks or release acceptance.

Authoritative inputs examined:

- `../../ROADMAP.md`, Phase 12 and milestone standing rules; `../../REQUIREMENTS.md`, UIX-09 and acceptance criterion 5.
- `../../audits/2026-11-25-ui-review/UI-REVIEW.md`, UX-05; `CODE-AUDIT.md` in that directory, C-09 and C-12.
- Both audit images inspected: `../../audits/2026-11-25-ui-review/screenshots/tutor-one__marking-id__desktop.png` and `tutor-one__marking-id__mobile.png`. These are BProton before-images, not EdBright evidence. They show the stretched essay card, distant actions, detached suggestions and long mobile form.
- `../11-design-system-foundation/11-UI-SPEC.md` and `../05-apps-lms-shell/05-UI-SPEC.md`: PageHeader, Field, StatePanel family, DescriptionList, theme geometry, typography, primitives, keyboard and motion rules.
- Repository-root `apps/lms/src/features/marking/{marking-workspace.tsx,feedback-controls.tsx,marking-state.ts,feedback-state.ts}` and their corresponding tests; `apps/lms/e2e/tutor-marking.spec.ts` as the existing journey-test entry point.
- Current local UI primitive directory, PageHeader implementation, StatePanel family and `apps/lms/src/app/globals.css` checked for implementation constraints.

All choices below are made non-interactively. Product questions are resolved in this contract. Phase 11 overrides older control geometry where necessary: every workspace control must meet 44px, including BProton desktop buttons whose inherited shell default is smaller. Retain Phase 5's four sizes per theme and only weights 400/500.

## Recorded decisions

| ID | Binding decision | Reason |
| --- | --- | --- |
| P12-01 | Desktop begins at 1280px viewport width; below it use Essay / Marking / AI tabs, defaulting to Marking. | Existing workspace uses the `xl` split; the current sidebar leaves insufficient room for essay, marking and suggestions at tablet widths. This phase does not depend on Phase 14 changing that sidebar. |
| P12-02 | Desktop uses a sticky essay column and a wider marking area. Inside the marking area's first row, AI suggestions sit immediately beside Feedback. | Keeps the source writing and the field being assisted in view without stretching the essay card. |
| P12-03 | One bottom sticky action bar persists across every tab and desktop section. Visible actions are Save, Review and publish, Reset. | Actions must be reachable without scrolling through the essay, correction, rubric or suggestions. |
| P12-04 | Review and publish is the primary visual action. Save is an outline action; Reset is separated and quiet, with destructive styling in its confirmation only. | Release is a deliberate review step; saving an incomplete draft remains a clear secondary action. |
| P12-05 | Blocked Review and publish uses `aria-disabled`, a visible adjacent reason and guarded activation. | Keyboard users can discover the reason; visual disabled styling must not hide the control. |
| P12-06 | Workspace status is one concise live line under the heading. Unsaved-loss guidance lives in the action bar. | Removes the introductory status paragraph while preserving essential warnings. |
| P12-07 | Move the single Return to marking link into PageHeader's breadcrumb node slot as a raw anchor. | The current `back` prop renders a router link. The breadcrumb node accepts the existing full-navigation anchor without changing PageHeader or bypassing the departure guard (C-12). |
| P12-08 | First implementation unit formats and extracts components only, with unchanged DOM ordering, handlers, labels, state and API calls. Responsive layout follows separately. | C-09 requires the safety-sensitive refactor to be independently reviewable. This document is not an execution plan. |
| P12-09 | No new runtime dependency, illustration, asset, remote font, chart or bespoke segmented-control implementation. | Existing primitives, installed Radix foundation and semantic CSS suffice. |
| P12-10 | No autosave, automatic adoption, automatic score editing or automatic publish. | Existing save acknowledgements and explicit publish remain the release boundary. |

## Design System

| Property | Contract |
| --- | --- |
| Primitives | App-local shadcn/ui new-york; installed `radix-ui@1.6.7` |
| Themes | EdBright default and BProton build theme, identical content and interaction; light only; no theme picker |
| Fonts | EdBright existing system sans; BProton existing local Plus Jakarta Sans body and Instrument Serif PageHeader title |
| Icons | Existing lucide-react; decorative icons hidden; status includes text |
| Shared composition | PageHeader, DescriptionList, Field, StatePanel family and LiveMessage |
| Boundary | Keep route loading/authentication server-side; workspace state, tabs, dialog and poller interactions remain inside the existing client boundary |
| Source styling | Semantic tokens and app-local semantic classes only; no palette literals, raw font sizes, arbitrary pixel utilities or theme-specific colour branches in feature components |

## Component Inventory

Enumerated by `Get-ChildItem apps/lms/src/components/ui -Name` — 17 components — `radix-ui@1.6.7` with app-local shadcn new-york source — 2026-11-26.

Available modules: alert, alert-dialog, breadcrumb, button, card, checkbox, dropdown-menu, input, label, native-select, pagination, radio-group, select, separator, sheet, skeleton, textarea. This is a dated inventory, not a closed allowlist.

| Use in this phase | Local module | Contract |
| --- | --- | --- |
| Main actions | `@/components/ui/button` | Visible text, minimum 44px target, guarded blocked publish |
| Editor fields | `@/components/form/field`, `@/components/ui/textarea` | Labels, hints, count and error descriptions; retain stable feedback/correction ids |
| Rubric | `@/components/ui/radio-group` through Field group | One group per criterion, whole tier row clickable; no default selection; numeric points and selection text retained |
| Confirmation | `@/components/ui/alert-dialog` | Publish, reset, replacement and departure; comparison content, safe initial focus, focus trap and return |
| Non-content states | `@/features/shell/state-panel` and `@/features/shell/states` | Existing EmptyState, LoadingState, FailureNotice, ExpiredState, UnavailableSection and LiveMessage patterns; no new state primitive |
| Page structure | `@/components/page/page-header`, `@/components/page/description-list` | One h1; student/published-at metadata through DescriptionList; omit unavailable values |
| New primitive needed | `@/components/ui/tabs` | Not present in the enumerated directory. Add shadcn Tabs built on installed Radix Tabs; use Tabs, TabsList, TabsTrigger, TabsContent. No hand-built tabs. |

During implementation add Tabs via the official shadcn CLI, inspect its local changes and adapt to semantic tokens and existing unified Radix imports. Do not change unrelated primitives or package versions. If the CLI requires a separate runtime package, use official shadcn source with the already installed unified Radix package and record that choice in the implementation evidence. No third-party registry is authorised.

## Component split and behavioural seam (C-09)

Keep `marking-workspace.tsx` as the stateful coordinator. First extract presentation components under `apps/lms/src/features/marking/`, format imports and JSX with the repository formatter, and preserve behaviour exactly. Do not relocate effects, alter effect dependencies, rewrite asynchronous coordination or introduce a controller hook during this first unit.

| Proposed component/file | Responsibility | Owner of behaviour |
| --- | --- | --- |
| `marking-header.tsx` | PageHeader, current student/publication metadata, status presentation | Coordinator supplies masked state, status and heading ref |
| `submitted-writing-panel.tsx` | Writing prompt disclosure, private prompt image, escaped essay and stable essay anchor | Coordinator retains initial-prompt/recovery choice and active scope |
| `reviewed-marking-form.tsx` | Feedback/correction Fields, counts, rubric composition and existing submit callback | Coordinator retains draft, validation and save snapshot |
| `marking-rubric.tsx` | Criterion groups, tier rows, subtotal/final output and RubricSummary | `marking-state.ts` retains tier selection, validation and score derivation |
| `marking-action-bar.tsx` | Action presentation, blocking explanation and unsaved warning | Coordinator supplies availability and callbacks; no API invocation inside bar |
| `marking-recovery-panel.tsx` | Masked local recovery, copy fallback, comparison and reapply presentation | Coordinator retains access-loss, reauthorisation and reconcile decisions |
| `marking-dialogs.tsx` | Publish/reset saved-snapshot review and departure dialog markup | Coordinator retains review/destination/operation state, mutation and focus refs |
| Existing `feedback-controls.tsx` | Advisory status/actions, three suggestion groups, replacement dialog and Undo | Existing feedback-state, adoption helpers and coordinator callbacks retain semantics |
| `marking-workspace-layout.tsx` (layout stage only) | Responsive essay/marking/suggestion placement and shadcn Tabs | Only selected-tab and layout state; never release or persistence state |

First-stage extraction keeps Save in its current form position, publication actions in their current section, suggestions below, and existing native rubric inputs. Extract the action presentation without making it sticky or moving it yet. Preserve DOM ids, labels, accessibility names and test selectors. Only the later layout stage moves these parts, adopts Field/RadioGroup throughout, changes the requested action labels and makes publish focusable. Avoid two competing action sets during either stage.

The coordinator keeps the single poller, `scopeRef`, epoch checks, sent snapshot, current state refs, in-flight guards, dirty sequence/accepted sequence, access-loss masking and all asynchronous callbacks. `marking-state.ts` and `feedback-state.ts` remain domain/state authorities. Later add a pure presentation selector for concise status and the publish-blocking reason, with tests; do not reimplement `publishReady` inside JSX.

Extraction acceptance: the four existing unit/component test files pass without weakened assertions or changed expectations, save/publish/reset/request call counts remain equal, and no behaviour or layout change is mixed into the split. Later layout tests may adapt selectors for Save/Reset, Tabs and `aria-disabled`; release and advisory assertions remain intact.

## Spacing Scale

| Scale | Value | Application |
| --- | --- | --- |
| xs | 4px | Icon/text and label/control |
| sm | 8px | Action gaps, count/hint and compact status |
| md | 16px | Mobile inset, field gaps and action-bar padding |
| lg | 24px | Desktop panel padding, column and section gaps |
| xl | 32px | Major page groups |
| 2xl | 48px | Existing EdBright control geometry |
| 3xl | 64px | Existing desktop header geometry |

Use `--lms-page-gutter`, `--lms-page-block`, `--lms-section-gap`, `--radius-md`, `--radius-lg` and existing spacing utilities/aliases. No new spacing outside this scale. Inherited 40px desktop gutter, 56px mobile header, 256px sidebar and border/focus geometry remain Phase 5 exceptions. Control minimum 44px is an accessibility constraint, not a new spacing step. Viewport widths and calculated sticky/scroll geometry are layout constraints, not arbitrary spacing utilities.

Workspace buttons, tab triggers, rubric rows and disclosure summaries use at least `--lms-field-height` (currently `max(var(--lms-control-height), 44px)`). Text links have at least a 24px target. Multiline labels grow; never shrink text to fit.

## Typography

Four distinct sizes per theme, weights 400 and 500 only. Use existing aliases, never raw Tailwind font-size utilities or literal font sizes in component CSS.

| Role | Alias | EdBright size / leading | BProton size / leading | Weight |
| --- | --- | --- | --- | --- |
| Metadata, counts, hints, errors, dt | `.lms-metadata` | 14 / 20px | 13 / 20px | 400 |
| Body, essay, dd, textarea | `--lms-body-size`, `--lms-body-leading` | 16 / 24px | 14 / 20px | 400 |
| Labels, actions, tabs | `--lms-action-size`, `--lms-compact-leading` | 14 / 20px | 14 / 20px | 500 |
| h2/h3 | `.lms-section-title` | 20 / 28px | 20 / 28px | 500 |
| h1 through PageHeader | `.lms-page-title` | 28 / 32px | 28 / 32px | EdBright 500 sans; BProton 400 display |

Actions share an existing metadata/body size; this table does not add a fifth size. No weight 600, micro-label style, remote font or special essay font. Preserve whitespace and paragraph breaks in essay and suggestions. All long titles and text wrap; no ellipsis hiding blocking reasons or marks.

## Color

| Role | Semantic tokens | Use |
| --- | --- | --- |
| Dominant, approximately 60% | `--background`, `--foreground` | Reading canvas, text and controls |
| Secondary, approximately 30% | `--surface`, `--surface-muted`, `--border`, `--input`, `--muted-foreground` | Panels, action-bar surface, dividers, metadata and neutral secondary buttons |
| Accent, at most approximately 10% | `--primary`, `--primary-foreground`, `--ring`, `--text-link` | Review and publish, selected tab indicator, checked tier indicator, focus rings and underlined navigation links |
| Warning | `--warning`, `--warning-bg`, `--warning-border` | Unsaved warning and recoverable blocked states, with icon and text |
| Destructive | `--destructive`, `--destructive-bg`, `--destructive-border` | Invalid fields, real failure and confirmed reset action |

Accent reserved for the enumerated roles above; AI request/adopt controls are neutral outlines. No decorative accent card, gradient, translucent disabled label or reduced-opacity blocker text. EdBright resolves existing green primary and light surfaces; BProton resolves existing ink primary, warm paper surfaces and dark navigation. Keep existing token definitions unchanged. Verify rendered contrast in both themes: normal text at least 4.5:1, control boundaries and focus indicators at least 3:1. A failing inherited pair is reported as a failed acceptance check, not silently waived or fixed in shared tokens here.

## Screen and interaction contracts

### Desktop: 1280px and above

At 1440px retain the existing shell sidebar/topbar and content gutters. Workspace grid uses `minmax(0, 2fr) minmax(0, 3fr)` with a 24px gap and start alignment. No equal-height stretching. The right area's first row is two equal `minmax(0, 1fr)` tracks: Feedback and AI suggestions, separated by 16px. Correction and Rubric span the right area beneath that row. Feedback is the initial content focal point; the action bar's Review and publish is the only filled primary action.

Essay container uses `position: sticky` below the existing topbar, offset by `--lms-header-height` plus 16px. Its maximum height subtracts that offset, measured action-bar height and 16px clearance from `100dvh`. Long essay/prompt content scrolls inside a keyboard-focusable, labelled reading region; short essays remain natural height with no blank card filler. The right area scrolls with the document, not a second tall form scroller. Do not set overflow on an ancestor that breaks sticky positioning. No sticky suggestion panel or extra toolbar.

The action bar is a single workspace footer with `position: sticky; bottom: 0`, opaque semantic surface, top border and the same content width as the workspace. It stays below dialogs and navigation overlays and above workspace content. A workspace-only layout reserves the viewport remainder so the bar appears in the first screen even with short content. Content has bottom clearance based on the bar's measured height, including warning/reason wrapping and safe-area inset. No horizontal offset into the sidebar.

### Below 1280px, including 375px mobile

Keep the existing shell; at 768px the current sidebar may still be present. Tabs must work in the remaining content width. Default to Marking; Essay and AI are one tab selection away. The TabsList is sticky immediately below the shell topbar; the bar remains at the bottom on all tabs. There is one selected panel, one essay, one marking form and one suggestion control instance. No duplicate editors, ids, pollers or hidden focusable action copies.

Use shadcn Tabs with controlled value and manual activation: Left/Right/Home/End move trigger focus; Enter/Space activates. Triggers have text Essay, Marking, AI, equal available width, visible selected indicator and minimum 44px target. Tab enters the selected panel normally. Inactive mounted panels are hidden from visual, keyboard and accessibility navigation. Keep draft, adoption confirmation and poller state in persistent owners above panels. Switching tabs or crossing the breakpoint must not remount the coordinator, clear edits, restart polling, save or publish.

At 375px content has 16px gutters (343px inner width). Marking contains Feedback, Corrected writing and Rubric vertically. A neutral Show AI suggestions button beside the Feedback label selects AI and focuses its heading; it does not request work. Each explicit adoption switches to Marking and focuses the matching feedback/correction input or first rubric radio, after the replacement confirmation if required. Cancelled replacement stays in AI and returns focus to its opener. Preserve the same adoption and Undo availability rules as desktop.

Textareas begin at three body lines plus existing control padding, grow with content, and allow vertical resizing; remove the fixed `min-h-64`. Measure after a hidden panel becomes visible, without clearing selection or scroll. Do not truncate pasted text; counts can exceed the 100,000 limit and show an error. Very long text scrolls the document rather than forcing a giant nested mobile editor scroller.

Mobile bar: row 1 Save and Reset; row 2 full-width Review and publish; row 3 visible blocking reason when present; row 4 dirty warning when present. It is one bar even when wrapped. At 320px and text zoom, preserve this order and allow text wrapping. The bar uses safe-area bottom padding. With the virtual keyboard open, keep actions within the visual viewport using app-local viewport geometry if ordinary sticky positioning is insufficient; reserve its actual height and ensure the focused field/textarea caret can scroll above it. At unusually short heights, bar content may scroll within a labelled region so every control remains reachable; never cover the focused control. No second mobile action bar or floating publish button.

On breakpoint changes preserve focus on the same DOM control where possible. When a focused desktop section would become hidden, select its corresponding tab before hiding it. Returning to desktop removes tab semantics without discarding values. No animation or jump to page top.

### ASCII wireframes

Schematic viewport crops, not full-page captures. `[P]` denotes the filled primary action; `[A]` means focusable `aria-disabled="true"`. The inline reason and warning belong to the same action bar. Longer status labels may wrap at zoom; “one-line status” means one concise status message, never clipped text. All four frames have the same functional hierarchy.

EdBright desktop — 1440px, system sans, existing green primary/light surfaces:

```text
+------------------+-----------------------------------------------------------+
| EdBright         | Account                                                   |
| IdamBox LMS      +-----------------------------------------------------------+
| Dashboard        | < Return to marking                                       |
| My Classes       | Writing homework title                 PageHeader h1      |
| Marking *        | Student: Student One                                      |
| Profile          | (o) Not published - changes not saved                     |
|                  | +-------------------+ +----------------+ +--------------+ |
|                  | | Writing prompt v  | | Feedback       | | AI suggestions| |
|                  | | Submitted essay   | | [textarea]     | | Advisory help| |
|                  | | Essay paragraphs  | | count + hint   | | [Request...] | |
|                  | |                   | +----------------+ | Suggestions  | |
|                  | | own scroll if long| | Corrected writing| [Adopt...]   | |
|                  | | sticky, below top| | [textarea]     | +--------------+ |
|                  | +-------------------+ | Rubric / tiers / score           | |
|                  |                       | document continues...            | |
|                  +-----------------------------------------------------------+
|                  | [Save] [Review and publish P,A]             [Reset]       |
|                  | Save marking before publishing.                           |
|                  | (!) Unsaved changes. Save before closing or reloading.    |
+------------------+-----------------------------------------------------------+
```

BProton desktop — 1440px, warm paper/ink, serif h1, existing dark sidebar:

```text
+------------------+-----------------------------------------------------------+
| BProton          | Account                                                   |
| IdamBox LMS      +-----------------------------------------------------------+
| Dashboard        | < Return to marking                                       |
| My Classes       | Writing homework title                 serif h1           |
| Marking *        | Student: Student One                                      |
| Profile          | (o) Not published - changes not saved                     |
|                  | +-------------------+ +----------------+ +--------------+ |
| dark navigation  | | Writing prompt v  | | Feedback       | | AI suggestions| |
|                  | | Submitted essay   | | [textarea]     | | Advisory help| |
|                  | | Essay paragraphs  | | count + hint   | | [Request...] | |
|                  | |                   | +----------------+ | Suggestions  | |
|                  | | own scroll if long| | Corrected writing| [Adopt...]   | |
|                  | | sticky, below top| | [textarea]     | +--------------+ |
|                  | +-------------------+ | Rubric / tiers / score           | |
|                  |                       | document continues...            | |
|                  +-----------------------------------------------------------+
|                  | [Save] [Review and publish P,A]             [Reset]       |
|                  | Save marking before publishing.                           |
|                  | (!) Unsaved changes. Save before closing or reloading.    |
+------------------+-----------------------------------------------------------+
```

EdBright mobile — 375px, system sans, green primary:

```text
+-----------------------------------+
| Menu  EdBright LMS        Account  |
| < Return to marking               |
| Writing homework title            |
| Student: Student One              |
| (o) Not published - unsaved        |
| [Essay] [Marking *] [AI]           | <- sticky TabsList
| Feedback   [Show AI suggestions]  |
| +-------------------------------+ |
| | Three-line growing textarea   | |
| +-------------------------------+ |
| count / hint / field error        |
| Corrected writing                 |
| [growing textarea]                |
| Rubric / tier rows / score        |
| ...selected panel scrolls...      |
+-----------------------------------+
| [Save]                    [Reset] |
| [Review and publish P,A          ] |
| Save marking before publishing.   |
| (!) Unsaved changes. Save before  |
| closing or reloading.             |
+-----------------------------------+
 Essay tab: prompt + submitted essay
 AI tab: advisory help + status,
 request/check, suggestions + adopt
 Same action bar in every tab
```

BProton mobile — 375px, warm paper/ink primary and serif h1:

```text
+-----------------------------------+
| Menu  BProton LMS         Account  |
| < Return to marking               |
| Writing homework title (serif)    |
| Student: Student One              |
| (o) Not published - unsaved        |
| [Essay] [Marking *] [AI]           | <- sticky TabsList
| Feedback   [Show AI suggestions]  |
| +-------------------------------+ |
| | Three-line growing textarea   | |
| +-------------------------------+ |
| count / hint / field error        |
| Corrected writing                 |
| [growing textarea]                |
| Rubric / tier rows / score        |
| ...selected panel scrolls...      |
+-----------------------------------+
| [Save]                    [Reset] |
| [Review and publish P,A          ] |
| Save marking before publishing.   |
| (!) Unsaved changes. Save before  |
| closing or reloading.             |
+-----------------------------------+
 Essay tab: prompt + submitted essay
 AI tab: advisory help + status,
 request/check, suggestions + adopt
 Same action bar in every tab
```

## Action, status and release rules

### Save and the sticky bar

Save has accessible name “Save marking” with visible “Save”; Reset has accessible name “Reset marking” with visible “Reset”. This preserves explicit task context while honouring the requested short bar labels. The visible text must be included in the accessible name. Associate Save with the single Reviewed marking form using its stable form id when the bar sits outside it. No nested forms; Enter in a textarea inserts a newline. Saving is explicit and can save incomplete rubric work. It never releases marking.

Preserve `saveSnapshot`, schema validation, acknowledgement checks, exact-zero handling and the captured sequence. Typing during save stays local; acknowledgement clears only the sent sequence. Save is unavailable when current save rules disallow it, including busy, access loss, published state, over-limit text or invalid nonempty rubric selections. Disabled Save/Reset have adjacent explanatory context when needed, not tooltip-only help. Keep edits on any failure.

### Publish gates and inline reason

Review and publish opens a saved-snapshot AlertDialog only when `controls.publish` and existing `publishReady(state)` permit it and no busy, blocked, review or operation guard applies. Do not use readiness derived from unsaved fields. It must remain an ordinary keyboard-focusable button when blocked: `aria-disabled="true"`, no native `disabled`, stable `aria-describedby` referencing the visible reason. Pointer, Enter, Space and programmatic click handlers must return before opening a dialog or calling any action when blocked. Recheck immediately before the confirmed mutation using current state and capabilities.

The reason selector is pure, uses the same underlying predicates as readiness, and selects the first applicable condition in this priority. Status and recovery controls remain available outside the bar as appropriate; they are not duplicates of Save/publish/Reset.

| Priority / condition | Visible inline reason |
| --- | --- |
| Expired or refused | “Sign in again or restore access before publishing.” |
| Pending uncertain publish | “Check publication status before trying again.” |
| Other conflict or uncertain outcome | “Compare latest marking before publishing.” |
| Operation or save in flight | “Wait for marking to finish saving or updating.” |
| Capability not confirmed / denied | “Publishing is not available to you.” |
| Already published or otherwise not editable | “This marking is already published or closed.” |
| Dirty draft | “Save marking before publishing.” |
| No acknowledged saved mark | “Save marking before publishing.” |
| Missing essay, prompt or valid criteria | “The essay, prompt or rubric needed for publishing is unavailable.” |
| Incomplete saved rubric | “Choose one tier for each criterion, then save marking.” |
| Saved score differs from derived total | “Check the rubric score and save marking again.” |
| Ready | No blocking reason; show “Ready to review and publish” as status when appropriate. |

Over-limit edits block Save and keep publish blocked as dirty; link the field error to the affected field. Activating a field-error link must first select Marking below desktop, then focus the target. Do not add a nonempty-feedback gate or reject a valid zero score: neither is required by `publishReady`.

The dialog shows only the acknowledged saved feedback, correction, rubric and final score, explains Student visibility, and offers Keep reviewing and Publish marking. Initial focus goes to Keep reviewing. Only the explicit Publish marking confirmation invokes `publishMarking`; acknowledgment requires the same essay identity, a newer revision, published flag, release timestamp and unchanged reviewed snapshot through `transitionAcknowledged`. No optimistic “Published”, no write replay on uncertainty. A status read reconciles uncertain release first. Confirmed publication makes reviewed fields read-only.

### Reset, departure and recovery

Reset opens the existing destructive confirmation, retains its server capability/status gate, and never silently discards edits. Initial focus is Keep marking. Explain that it clears reviewed marking, score, suggestions and publication, cancels running suggestions, discards local edits only on confirmed success, and keeps the Student's essay submitted. Preserve the current reset acknowledgement and uncertainty flow.

Move Return to marking to the header without replacing the raw `<a href="/marking">` with a router link. Add a source comment during implementation explaining full navigation and the destination/beforeunload guard. Preserve capture-phase link interception, modifier/new-tab exclusions, browser history protection and the best-effort unload warning. Keep editing returns focus to the opener; Save marking and leave navigates only after the exact saved sequence is acknowledged and no later edit exists; Leave without saving is explicit.

Conflict/uncertain outcomes show the StatePanel family with the existing Compare latest marking or Check publication status action. Latest comparison retains local and server values and the same-context gate for Reapply my marking; Use latest marking confirms discarding local changes. Never retry an uncertain write automatically.

On access loss stop polling, invalidate outstanding work and clear protected essay, prompt, server marking, metadata and suggestions from every tab and desktop region. Show only permitted unsaved local recovery values, selectable read-only fields, Copy unsaved marking and its fallback, plus the current recovery action. Expired access offers Sign in again in a new tab; reauthorise and compare before resuming. Recovery replaces content rather than leaving protected hidden panels mounted. Keep the one action bar visible with unavailable actions and its reason; no protected metadata in the bar.

### Advisory suggestions

AI output is advisory and never publishes, releases or changes a mark on its own. Requesting, polling, completing, checking, pausing/resuming or switching tabs cannot change reviewed draft values, saved score or release state. Explicit Tutor adoption changes only the selected local feedback, correction or rubric group and marks it dirty. There is no editable arbitrary final-score input; the score derives from the Tutor's rubric selections.

Keep the permanent advisory help next to the suggestion controls. Desktop aligns the suggestions panel's heading with Feedback; mobile AI tab carries the identical panel. Preserve three explicit actions: Adopt feedback into editor, Adopt correction into editor, Adopt rubric selections. If the target is occupied, show current/suggested comparison and confirm replacement with safe Keep current focus. Undo restores only that target and only while no later edit/save supersedes the adoption. Adoption does not save. Save does not release. Publish is the only release.

Keep every `feedback-state.ts` phase and existing action mapping: not-requested, request-pending, pending, processing, completed, cancelled, dead-letter, unavailable, inconsistent and status-error. No request on mount or tab selection; allowed initial status reads stay allowed. Only active jobs poll. Preserve Pause/Resume, visibility handling, epochs and stale-response protection. Terminal retry uses its current job id. Suggestions become adoptable only after the same current completed job and all three valid drafts are confirmed; incomplete/malformed/stale output stays withheld. No fabricated percentage, duration, attempt count or internal error detail. Suggestion-only refusal/unavailability must not disable otherwise admitted manual marking.

## Copywriting Contract

Australian English, sentence case and existing domain terms. The Save/Reset short labels are explicit product decisions, with task-specific accessible names. Keep existing actionable dialog labels and advisory status copy; no generic Submit/OK controls.

| Element | Copy / rule |
| --- | --- |
| Initial workspace status | “Not published · No marking saved yet” |
| Dirty status | “Not published · Changes not saved” |
| Saved status | “Not published · Marking saved” |
| Busy status | “Saving marking…” / “Publishing marking…” / “Resetting marking…” |
| Released status | “Published”; timestamp shown separately through DescriptionList using local time |
| Reset success | “Marking reset. The essay remains submitted.” |
| Failed status | “Marking not saved”; actionable detail appears in the StatePanel, not a status paragraph |
| Bar warning while dirty or save in flight | “Unsaved changes. Save before closing or reloading.” Remains until all current edits are acknowledged; browser warnings are best effort, not a persistence guarantee. |
| Bar actions | Visible Save / Review and publish / Reset; busy labels Saving… / Publishing… / Resetting… with task-specific accessible names |
| Feedback empty | “No feedback saved yet.” |
| Correction empty | “No correction saved yet.” |
| Rubric empty | “No rubric tiers selected.”; retain subtotal and criterion count |
| Field count | “{count} of 100,000 characters” |
| Length error | “Keep feedback to 100,000 characters or fewer before saving.” / correction equivalent |
| Missing rubric | “The rubric needed for publishing is unavailable. You can save feedback without rubric selections.” |
| Missing essay/prompt | “The essay needed for publishing is unavailable.” / prompt equivalent; do not fabricate content or enable publish |
| Advisory help | “Suggestions are advisory. Review and adopt them before saving. Only publishing releases your marking.” |
| Suggestions empty/loading/ready | Retain `feedbackMessage` strings, including “No AI suggestions requested.”, “Requesting AI suggestions…” and “AI suggestions ready — review before adopting.” |
| Suggestions unavailable | “AI suggestions are unavailable. You can continue marking manually.” |
| Suggestion status failed | “Suggestion status could not be checked. Your marking has not changed.” with Retry suggestion status |
| Incomplete/inconsistent suggestion | “Suggestion status unavailable. Check again before requesting new suggestions.” with Check suggestion status |
| Suggestion preparation failed | “AI suggestions could not be prepared. Your marking has not changed.” with Retry AI suggestions |
| Adoption | “Suggestion adopted — changes not saved.” with Undo adoption |
| Conflict | “Marking changed on the server. Compare latest marking before saving.” |
| Uncertain save | “The save outcome is uncertain. Compare latest marking before saving again.” |
| Uncertain publish | “Publish not confirmed. Check publication status before trying again.” |
| Uncertain reset | “Marking was not reset. Your edits remain on this page. Check the latest marking before trying again.” |
| Expired | “Your session has ended. Your unsaved marking is still on this page. Keep this tab open while signing in.” |
| Refused | “Access ended. Your unsaved marking cannot be saved here.” |
| Clipboard failure | “Copy unavailable. Select the text in the read-only fields below and copy it.” |
| Route loading | “Loading marking…” through LoadingState; unavailable routes retain existing recovery destination and no unusable marking form |
| Publish confirmation | “Publish marking?” / “Publishing makes this saved feedback, correction, rubric and score visible to the Student.” |
| Reset confirmation | “Reset marking?” / preserve the complete reset consequences specified above |
| Departure confirmation | “Leave unsaved marking?” / “Your latest feedback, correction and rubric selections have not been saved. Leaving without saving discards these local edits.” |

Status uses LiveMessage with an icon and one polite announcement for each actual transition. Errors use the StatePanel family, not repeated alerts in the line and bar. Suggestion lifecycle status remains local to its panel; “one status line” refers to workspace persistence/release status. Do not announce every character count or unchanged polling result.

## Accessibility and motion

- Meet WCAG 2.2 AA, including 1.4.10 reflow, 1.4.3/1.4.11 contrast, 2.1.1 keyboard access, 2.4.7 visible focus, 2.4.11 focus not obscured, 2.5.8 target sizing and 4.1.3 status messages. Preserve skip link, landmarks and one PageHeader h1.
- Field supplies real label, hint/error ids and `aria-invalid`; append count id without losing hint/error descriptions. Rubric uses a labelled RadioGroup per criterion; keyboard arrows and Space work, whole row meets 44px, checked state includes a visible mark and text. Criterion descriptions are associated with the group.
- Review and publish remains focusable and visibly legible when blocked; its reason is visible without hover and announced with the button. Native disabled styling is insufficient.
- Essay scrolling region is labelled, focusable when scrollable, and escapable with Tab; no scroll trap. Sticky topbar/tabs/action-bar geometry supplies scroll padding and target margins so focus, errors and anchors are not hidden. Images retain existing private-media handling, descriptive text and bounded responsive sizing.
- Modal focus is trapped; Escape closes only when the existing operation rules allow it. Keep reviewing/Keep marking/Keep editing/Keep current are safe initial targets. Publish/reset completion retains existing PageHeader focus; departure dismissal returns to its anchor. When a dialog's prior target becomes hidden after adoption, select Marking before focusing the adopted field.
- At 200% text and 400% zoom, content reflows, buttons and reasons wrap, and the bar never clips actions or obscures focus. Forced colours preserve boundaries, selected-tab indicator and focus ring; do not depend on colour, opacity or shadow alone.
- No tab slides, essay entrance animation, auto-scroll on polling, pulsing progress or shimmer. Under `prefers-reduced-motion: reduce`, remove inherited button transforms and smooth scrolling within the workspace; state changes and focus movement remain immediate. Reuse duration/easing tokens for ordinary hover only.

## UI Considerations

The installed UI-consideration probe was run in memory for E1–E7 on 2026-11-26. Manual kind review included form/list/control overlaps instead of trusting prose detection alone. It proposed 42 applicable surface/category pairs and zero unclassified surfaces. The explicit resolutions below cover all 42 pairs; no deferred or backstop-only considerations. “Covered” specifies a testable truth, not an already passing implementation test. Empty/error copy is defined in the Copywriting Contract.

| Element | Confirmed kinds | Applicable categories |
| --- | --- | --- |
| E1 Header, metadata, status, return | static-content, nav | loading, error, overflow, long-text |
| E2 Essay and prompt | static-content, media | empty, loading, error, populated, overflow, long-text |
| E3 Editors and rubric | form, list-collection, interactive-control, static-content | all eight below |
| E4 Suggestions and adoption | list-collection, interactive-control, static-content | all eight below |
| E5 Responsive Tabs | nav, interactive-control | loading, error, overflow, long-text |
| E6 Sticky action bar | interactive-control, static-content | loading, error, overflow, long-text |
| E7 Dialogs, recovery and comparison | form, list-collection, interactive-control, static-content | all eight below |

| Category | Element(s) | Status | Explicit resolution |
| --- | --- | --- | --- |
| empty | E2, E3, E4, E7 | covered | Missing essay/prompt/rubric uses the named unavailable copy and blocks publish; blank editors stay editable if admitted; no tiers selected is valid incomplete work; no suggestions shows request only; comparison/dialog content appears only with its existing state. No empty placeholder card for a missing image. |
| loading | E1–E7 | covered | Route loading uses LoadingState; pending actions keep labels and control geometry stable and prevent duplicate writes. Tabs stay operable during a save and preserve later typing. Pending suggestions withhold adopt actions and show their existing local status. No new route request from tab activation. |
| error | E1–E7 | covered | Preserve entered values on save failure; conflict/uncertain and access-loss use the recovery rules and StatePanel actions. Missing prompt media uses its existing local fallback without losing the essay. Suggestion-only failure leaves manual marking usable. Blocked controls expose their reason and invoke no mutation. Tab or back-link navigation cannot bypass the leave guard. |
| populated | E2, E3, E4, E7 | covered | Show escaped submitted essay, retained drafts and exact rubric score, all three validated suggestion groups and complete saved-snapshot/comparison content. Never render submitted markup as HTML. Dialogs review acknowledged values. |
| partial | E3, E4, E7 | covered | Incomplete rubric can save without final score; no fabricated selections. Partial suggestion bundles cannot be adopted. Partial comparisons never permit reapply onto changed context. Read-only recovery retains only dirty local values after masking. |
| overflow | E1–E7 | covered | Long title/status/metadata/reasons wrap. Essay alone has bounded desktop scroll; editor/form and mobile panels use document scroll; dialog content scrolls within viewport. Action-bar height is measured and reserved; long criteria and suggestions do not create page overflow. Tabs fit the available content width even with the current tablet sidebar. |
| zero-one-many | E3, E4, E7 | covered | Zero/one/many criteria render truthful selected/total counts, no preselected tier, and correct subtotal/final wording. Zero-point complete rubric remains publishable after save. Zero suggestions offers request, valid completion shows three groups only; comparisons handle empty, one and many selections without identifiers or empty list shells. |
| long-text | E1–E7 | covered | No truncation of title, essay, draft, suggestion, rubric, warning, reason or saved comparison. Over-limit input remains recoverable and invalid; descriptions and buttons wrap at narrow widths and zoom; growing fields preserve selection. Inactive-tab errors select and focus the matching field before scrolling. |

## Validation contract and traceability

Tests below are implementation acceptance work, not work executed by this specification. Use synthetic fixtures and targeted LMS checks only; no backend or other application suite is required for this UI-only contract.

| Roadmap / finding | Required evidence |
| --- | --- |
| Phase 12 note, C-09 | Initial formatting/extraction passes unchanged `marking-workspace.test.tsx`, `feedback-controls.test.tsx`, `marking-state.test.ts`, `feedback-state.test.ts`; no changed labels/DOM order or asynchronous semantics at that stage |
| SC1, UIX-09, acceptance 5 | Playwright at 375 in both themes: edit feedback/select tiers; switch Essay/Marking/AI without losing work; save incomplete then complete marking; open review and confirm publish using visible bar controls without searching by scrolling; verify released read-only state |
| SC2, UX-05 | At 1440 in both themes, scroll through long rubric/correction and assert essay bounding box remains inside sticky clearance; scroll long essay independently; AI panel bounds align beside Feedback; short essay card does not stretch |
| SC3 | Exactly one bar and one instance of each main action; blocked publish is focusable, has matching `aria-describedby`, and pointer/Enter/Space perform zero publish/review calls; reason updates for every gate; dirty warning stays until latest sequence is saved |
| SC4 | Existing exact-zero, dirty/incomplete release, persisted review, duplicate-flight, uncertain publish/reset and late-acknowledgement tests pass. Suggestion request/completion causes no save/publish and no editor/score change; explicit adoption remains local and Undo/replacement rules remain correct |
| C-12 | Return anchor is in PageHeader, full navigation preserved; Keep editing retains values and returns focus; Save marking and leave respects failed save and later typing; beforeunload and interceptable history warnings remain |
| Responsive/a11y | Playwright plus axe for the touched route inventory entries at 375, 768, 1440 in both themes; additional 320 reflow and 1279/1280 breakpoint checks. Keyboard all tabs, tier groups, dialogs, blocked button and essay scroll; forced colours, reduced motion and zoom checks |
| Robustness | Fake delayed save and feedback poll responses during tab/breakpoint changes; one poller/no duplicate request, later typing retained; expire/refuse while on Essay or AI and assert protected content disappears everywhere; keyboard-open viewport and wrapped-bar checks keep actions/caret visible |

Targeted unit command from repository root: `pnpm --filter @idambox/lms test -- src/features/marking/marking-workspace.test.tsx src/features/marking/feedback-controls.test.tsx src/features/marking/marking-state.test.ts src/features/marking/feedback-state.test.ts`. Add focused tests for extracted presentation selectors, bar and Tabs as implemented. Retain release assertions when adapting publish tests from native disabled to `aria-disabled`; do not replace them with styling-only checks.

Run `pnpm --filter @idambox/lms lint` after implementation. Use existing `test:e2e` harness with `e2e/tutor-marking.spec.ts` and the touched route-inventory accessibility cases. Build/run separately with `IDAMBOX_LMS_THEME=edbright` and `bproton`; the theme is build-time, not a runtime selector. Capture before/after desktop 1440 and mobile 375 for each theme with identical fixtures and reduced-motion settings, plus blocked/dirty, ready, published, AI-ready and recovery variants. No screenshot or axe claim from the BProton-only historical audit substitutes for EdBright evidence.

## Registry Safety

| Registry | Blocks used | Safety gate |
| --- | --- | --- |
| Official shadcn only | Existing local primitives; Tabs is the sole addition | No third-party registry. During implementation inspect CLI source/dependency changes and retain app-local semantic styling; no new runtime dependency required with installed unified Radix. |

## Checker Sign-Off

Contract review performed inline against all seven dimensions on 2026-11-26. No implementation, browser or UAT acceptance is implied.

| Dimension | Verdict | Evidence |
| --- | --- | --- |
| 1 Copywriting | PASS | Action, state, error and confirmation copy specified. Save/Reset are locked short labels with explicit accessible names and context, overriding the generic-label default. |
| 2 Visuals | PASS | Four theme/viewport frames, Feedback focal point, one primary publish action, adjacent suggestions and sticky source/action geometry |
| 3 Color | PASS | Semantic-only 60/30/10 hierarchy, bounded accent roles, warning/destructive roles and contrast acceptance |
| 4 Typography | PASS | Four distinct sizes per theme, aliases and 400/500 weights, body leading specified |
| 5 Spacing | PASS | Inherited seven-step scale, documented inherited geometry exceptions, 44px minimum controls |
| 6 Registry Safety | PASS | Official shadcn only; no third-party registry or added runtime dependency |
| 7 Inventory Provenance | PASS | Directory enumeration records command, 17 modules, installed foundation version and date; absent Tabs explicitly identified |

**Approval:** specification approved for Phase 12 design input. All non-interactive choices are recorded here; no unresolved product decision. Only this UI-SPEC is the deliverable of this run.
