---
phase: "16"
slug: "student-clarity"
workstream: lms
requirements: [STU-18, STU-19, STU-20, STU-21, STU-22, STU-23, STU-24, STU-25]
status: approved
reviewed_at: "2026-11-27"
created: "2026-11-27"
shadcn_initialized: true
preset: new-york
---

# Phase 16 — Student clarity UI design contract

## Scope and authority

This contract specifies STU-18 to STU-25, ROADMAP Phase 16 success criteria 1–7 and its additional requirement checks. It is design input for planning, not implementation or evidence that journeys pass. Both builds are required: `edbright` (default) and `bproton`, light only under ADR 0009 and ADR 0012. Content, admission, reading order and keyboard behaviour are identical across themes. No runtime theme picker, new runtime dependency or shell redesign.

Binding inputs, in precedence order:

1. `16-CONTEXT.md`, P16-01 to P16-24, and the operator's 2026-11-27 approval as written of `docs/contract-gaps/lms-phase-16-student-clarity.md`. The approval satisfies the earlier P16-01 stop condition. Only that record's six additions/behaviour changes may be assumed; they are approved design inputs, not yet shipped responses.
2. `.planning/workstreams/lms/ROADMAP.md`, Phase 16 and milestone Standing rules; `.planning/workstreams/lms/REQUIREMENTS.md`, STU-18 to STU-25; repository instructions and `SingleAgentPrompt.md`, Validation scope.
3. `.planning/workstreams/lms/phases/11-design-system-foundation/11-UI-SPEC.md`; `12-marking-workspace-redesign/12-UI-SPEC.md` and `12-CONTEXT.md`; `13-dashboards-lists-and-progress/13-CONTEXT.md`; `14-navigation-media-and-polish/14-CONTEXT.md`; `15-fix-what-is-there-gap-closure/15-CONTEXT.md` and `15-VERIFICATION.md`. Phase paths in this item share `.planning/workstreams/lms/phases/`. Separate Phase 13, 14 and 15 UI-SPEC files do not exist. Their contexts and current implementation supply the established patterns.
4. `docs/guides/lms-voice-guide.md`, `docs/design/csrm-design-direction.md`, `docs/adr/0009-swappable-design-tokens.md`, `docs/adr/0012-lms-stays-light-only.md`, `packages/design-tokens/{semantic,bproton,edbright}.css`, and `apps/lms/src/app/globals.css`.
5. Current route modules and features under `apps/lms/src`: tests/result, classes, dashboard, writing, progress, practice and announcements; shared StatePanel family, WorkList, ScrollableTable, centre-time formatters, rubric presentation and departure guard. `$LMS_SOURCE` was read only for layout/flow reference (Progress, subject practice and result routes). Its styling, transport, roles and behaviour are not authority and are not copied.

P15-P2-02 and P16-02 supersede the voice guide's older viewer-local-time rule and P13/P14 hydration fallback: use `Australia/Sydney`, `en-AU`, identically on first server response and client. No visible machine timestamps, raw identifiers or system terminology. Student copy uses Topics; internal Knowledge point terminology stays unchanged. Writing remains Tutor-publish-only. Objective-test results retain their own-submitted release boundary; practice correctness appears only after a committed answer. There is no additional test-publication transition.

## Numbered UI decisions

Every unresolved presentation choice is settled here conservatively. These decisions extend, and never relax, P16-01 to P16-24.

| ID | Decision | Reason |
|---|---|---|
| UI16-01 | Add `/todo` and `/announcements`; retain the existing shell. Link from dashboard Next up, relevant class sections and existing lists. | Supplies destinations without taking Phase 18 navigation ownership. |
| UI16-02 | Use one shared test-state presentation from `ownAttempt` across tests, modules, dashboard and To do; keep availability separate. | Prevents conflicting personal states and inferred attempts. |
| UI16-03 | Collect complete authorised inputs before global grouping, topic ranking, totals or empty claims. On incomplete joins show section recovery instead of guessed class labels. | A partial inventory cannot prove zero work or safe context. |
| UI16-04 | Never fall back to browser guesses when an approved new response is absent/invalid. Render the affected section unavailable. | Approval does not mean a response is deployed. |
| UI16-05 | Use document scrolling and one column through 768px for long detail work. Only at 1440px place prompt/rubric and editor in two columns. | Preserves reading space at tablet widths and narrow zoom. |
| UI16-06 | Use native `details`/`summary` for secondary detail, styled through existing semantic classes, alongside checked-in shadcn primitives. No new Accordion package. | Existing disclosure pattern supplies native keyboard and expanded semantics without a dependency. |
| UI16-07 | Secondary disclosures begin closed below 768px; at 768px and above begin open, except About this data, always closed. Rubric/prompt and active work begin open at every width. | Meets STU-25 while retaining tablet/desktop detail. |
| UI16-08 | A disclosure retains its user-selected state during same-page updates and resizing; no editor or practice session remount on breakpoint changes. | Prevents lost work and unexpected focus movement. |
| UI16-09 | Retain WorkList for work/announcement/topic lists at every width; use ScrollableTable only for genuine tabular history and chart alternatives. | Reuses familiar patterns; avoids a new dense list system. |
| UI16-10 | Use `3 out of 5 (60%)` for a complete result, with the same units in its accessible text. Ratio and percentage are independently available. | Preserves Phase 15 language and distinguishes stored points from percentage. |
| UI16-11 | Never manufacture zero marks, an explanation, timer origin, a class, a topic name or a due instant. Missing primary values get explicit unavailable copy. | An omission must not look like achievement, an access promise or a diagnosis. |
| UI16-12 | No visual timer-origin message for EXPLICIT/UNKNOWN. Only confirmed TIMER_EXPIRED receives the timed-submission sentence. | Historical silence is more truthful than a guessed origin. |
| UI16-13 | Result question headers always expose question number, correctness and points; prompt, options and explanation are inside secondary detail on phones. | The answer overview remains usable without expanding every question. |
| UI16-14 | Progress has up to three weakest and three strongest observed topics, with no duplicates. Low-count evidence is labelled by answer count. | Gives an explainable next step without implying curriculum coverage. |
| UI16-15 | Keep existing Subject, Level, From, To and Apply filters. Initial view is all available dates; no term/week preset is introduced. | No approved term calendar or centre-day filter contract exists. |
| UI16-16 | Each subject has an independent trend and named table alternative, with one point displayed as a point, not a line. | A sparse history must not suggest a trend or join unlike subjects. |
| UI16-17 | Practice subject/level choices come from complete enrolled classes, not existing practice sets. Level must be explicit when more than one enrolled level matches a subject. | Allows first-time practice while preventing same-title topic ambiguity. |
| UI16-18 | Selecting a subject/topic is read-only. Only Start practice explicitly selects eligible bank questions; Due for review and All selected questions use approved GET filters. | No mutation on arrival or filter change. |
| UI16-19 | Zero eligible questions is a complete, honest empty state. Do not promise every subject has questions or offer future/entrance-bank content. | Matches the approved narrow closed-MODULE eligibility. |
| UI16-20 | Practise these links use verified subject/level/topic context. They do not create items on a result read. Provide Add missed questions only as an explicit historical repair. | Submission already guarantees automatic mistakes; older history still needs repair without a speculative success claim. |
| UI16-21 | Successful announcements have no refresh control, internal audience/window labels, diagnostic metadata or unread claim. Full authored body stays open. | The approved read supplies content, not read receipts; body links are primary content. |
| UI16-22 | Page admission resolves before streaming protected content; a whole-document refusal is the uniform 404. An isolated unavailable source may preserve independently admitted siblings. | Retains QA-06 and avoids leaking existence through headings or stale content. |
| UI16-23 | New/changed primary actions and disclosure triggers are at least 44px tall in both themes. Existing shell geometry stays inherited. | A local target floor supports phone use without redesigning the shell's compact desktop controls. |
| UI16-24 | No token palette changes or special theme branches. If a rendered pairing fails AA, record a blocking token issue; never mask the contrast test. | Both themes must pass, and shared token changes need their own review. |

## Design System

| Property | Contract |
|---|---|
| Tool / preset | Checked-in shadcn/ui, new-york, neutral base, CSS variables; `apps/lms/components.json` |
| Foundation | Existing `radix-ui@1.6.7`; native elements where the established pattern uses them |
| Fonts | EdBright system sans; BProton local Plus Jakarta Sans body and Instrument Serif PageHeader title only |
| Icons | Existing lucide-react; decorative icons `aria-hidden`; meaning always visible in words |
| Shared structure | PageHeader, Breadcrumb, DescriptionList, Field, WorkList, ScrollableTable, StatePanel family, LiveMessage |
| Execution boundary | Server Components and existing typed feature services by default; client boundaries for editor, disclosures where state is coordinated, filters and practice interactions only |
| Transport | Strapi through `packages/strapi-client`, validated shared schemas and scoped feature services/actions; no page-level raw fetch or frontend API facade |
| Dependencies/assets | No installs, third-party registries, runtime dependency, remote font, illustration or chart library |

## Component Inventory

Enumerated by `Get-ChildItem apps/lms/src/components/ui -Filter *.tsx | Where-Object Name -NotLike '*.test.tsx' | Select-Object -ExpandProperty BaseName` — 20 components — `@idambox/lms@0.1.0` app-local shadcn new-york on `radix-ui@1.6.7` — 2026-11-27.

Modules: alert-dialog, alert, badge, breadcrumb, button, card, checkbox, dropdown-menu, input, label, native-select, pagination, radio-group, select, separator, sheet, skeleton, table, tabs, textarea. This is a dated enumeration, not a closed allowlist. No new primitive is required.

Phase compositions reuse `@/components/page/{page-header,description-list,work-list,scrollable-table,local-time}`, `@/components/form/field`, `@/features/shell/{state-panel,states}`, and the existing writing editor, released-feedback and departure modules. These are inspected app compositions rather than another primitive inventory. Primary links remain real links; mutation actions remain buttons. One focus target per WorkList item, with no nested buttons inside stretched links. A disclosure trigger is outside any stretched-link hit area.

## Spacing Scale

| Step | Value | Use |
|---|---|---|
| xs | 4px | Icon/label separation |
| sm | 8px | Wrapping actions, metadata gaps |
| md | 16px | Mobile gutters, fields and card padding |
| lg | 24px | Section padding, tablet gutter |
| xl | 32px | Major page sections |
| 2xl | 48px | Inherited control geometry where applicable |
| 3xl | 64px | Inherited tablet/desktop header geometry |

Use `--lms-page-gutter`, `--lms-page-block`, `--lms-section-gap`, `--lms-title-gap`, `--lms-field-height`, `--radius-*`, `--container-max` and shared semantic utility mappings. No raw pixel utilities in feature code. Existing geometry exceptions: desktop `--gutter-md` is 40px, sidebar is 256px, phone topbar is 56px, BProton's inherited desktop button height is 36px, fields and changed workflow actions meet the 44px floor. These are inherited geometry/target tokens, not extra spacing steps. Border width, focus outline and underline offsets retain primitive tokens. No new spacing exception.

## Typography

Exactly four distinct sizes in each theme and weights 400/500 only. Use aliases, not raw Tailwind sizes. Scores/counts/dates use `tabular-nums`, never display serif. No type reduction at 320px to fit content.

| Role | Alias | EdBright size / leading | BProton size / leading | Weight |
|---|---|---|---|---|
| Body | `--lms-body-size`, `--lms-body-leading` | 16 / 24px | 14 / 20px | 400 |
| Metadata | `.lms-metadata`, compact leading | 14 / 20px | 13 / 20px | 400 |
| Labels/actions | `--lms-action-size`, compact leading | 14 / 20px | 14 / 20px | 500 |
| Section h2/h3 | `.lms-section-title` | 20 / 28px | 20 / 28px | 500 |
| One h1 | PageHeader / `.lms-page-title` | 28 / 32px | 28 / 32px | EdBright 500; BProton 400 |

## Color

| Role | Semantic tokens | Application |
|---|---|---|
| Dominant, approximately 60% | `--background`, `--foreground` | Page canvas and reading text |
| Secondary, approximately 30% | `--surface`, `--surface-muted`, `--border`, `--input`, `--muted-foreground` | Cards, separators, fields, secondary metadata |
| Accent, at most approximately 10% | `--primary`, `--primary-foreground`, `--text-link`, `--ring` | One primary page/active-work action, underlined record links, focus, selected answer indicators, active shell item |
| Neutral/info | Existing Badge neutral/info mappings | Not started, Submitted, availability and evidence labels |
| Success | Existing success Badge mapping | Feedback ready, Right; visible wording and check icon remain |
| Warning | Existing warning Badge/Alert mapping | In progress, Missed, Overdue, unavailable section; clock/alert and wording remain |
| Destructive | Existing destructive/Alert mapping | Actual failures, invalid inputs and leave-without-saving confirmation; never a low mark alone |
| Chart | `--chart-1`, `--chart-grid`, foreground | One subject per plot; explicit point markers, axes and table; no colour legend needed |

Accent is reserved for the enumerated roles above, not every button or card. Secondary actions are outline/text. Grades have numeric labels; correctness has Right/Wrong/Unanswered text and distinct icons; status has Badge text. Never a red/green-only result, coloured mastery heat map, decorative accent hue or palette literal. Both token sets remain light even with OS dark preference. Recheck actual rendered contrast: 4.5:1 ordinary text, 3:1 large text and meaningful non-text boundaries/focus against adjacent surfaces. Historical token fixture evidence is not this phase's route acceptance.

## Shared layout at the four required widths

These rules apply to every route/state below, in both builds. Use the existing shell: drawer below 1024px, sidebar from 1024px, no new navigation rail.

| Width | Content geometry and behaviour |
|---|---|
| 320px | 16px gutters; 288px available content. One column; header/actions/filters stack; long titles and links wrap. Summary and next action precede secondary disclosures. No two-column metadata that compresses content. |
| 375px | 16px gutters; 343px content. Same order as 320px; actions may wrap side by side only when both fit their text/target floor. No additional hidden information. |
| 768px | 24px gutters; 720px content with drawer shell. Filter fields may use two columns; primary reading remains one column. Secondary disclosures initially open; genuine history tables use ScrollableTable. |
| 1440px | Existing 256px sidebar, 40px gutters within remaining workspace, bounded by `--container-max`. Header actions may align alongside the title. Writing may use equal `minmax(0,1fr)` columns with 32px gap; other reading surfaces remain one flow, with topic summary groups side by side where specified. |

All panels/grids have `min-width: 0`; authored strings wrap with `overflow-wrap: anywhere`. No page-level horizontal scroll, clipped score, fixed card height or line clamp conceals required meaning. Only labelled ScrollableTable regions scroll horizontally. At zoom/narrow available width, collapse to the narrower layout regardless of device label. Tables preserve semantic caption, column headers and row headers.

## Shared states and admission

Every route matrix below inherits these precise rules; the matrix names the data and copy slots, not alternative state implementations.

| State | Contract |
|---|---|
| Loading | LoadingState/Skeleton in the eventual summary/list/form footprint, one polite `Loading {thing}…`; no fake zero, disabled fake editor, full-page spinner or animated data entrance. Loading begins only after safe admission where document status depends on it. Skeleton delay follows the established 300ms pattern. |
| Empty | Only after complete, validated reads. EmptyState with route-specific copy below. Filtered-empty differs from first-use and offers Clear filters. Zero valid marks/zero eligible questions are values, not a failed request. |
| Populated | Summary, next action, then detailed sections; one PageHeader h1; list headings correctly nested. Render only admitted data. |
| Partial/section error | StatePanel for transient read failure; UnavailableSection/FailureNotice for permanent unavailable parts. Preserve independently admitted siblings, mask the failed part and suppress dependent totals/ranks/empty claims. Retry only that source. Never label an inaccessible source empty. |
| Permission refused/missing | Same generic `This page isn't available.` boundary, safe Return to dashboard (or View my classes when dashboard is unavailable). No rejected title, class, owner, counts or supplied URL label. A direct protected document returns 404 before streaming; navigation/action paths remove stale scoped content too. |
| Expired identity | ExpiredState and Sign in again with validated same-origin return destination; stop writes, mask protected content and retain only locally permitted dirty-text recovery under existing departure rules. No retry loop across identities. |
| Rate limit | Existing warning StatePanel; Retry {thing} becomes usable after the supplied centre-formatted retry instant. Waiting does not trigger a request. No duplicate Refresh action. |
| Unavailable values | Omit optional DescriptionList metadata. For primary marks/state/topic evidence show the explicit unavailable label below, never a fabricated zero or generic Not provided. Missing class required for work grouping makes that source incomplete; do not fabricate a class or silently claim a complete To do. |

One LiveMessage announces actual action outcomes; do not repeat the same message in multiple live regions or announce a countdown each second. Section refusal cannot leave related protected siblings visible when document-level admission is lost. Admission and typed projection remain server-enforced; visibility/disabled controls are not security.

## Route contracts

### R1 — `/tests` (STU-18, STU-25)

Focal point: the Student's own test state and its one next action. PageHeader Online tests; compact list summary only when complete; WorkList rows show test title, verified class when available, personal Badge, separate availability, due/end instant and duration. Do not duplicate Analysis navigation.

| Personal state | Visible summary | Action |
|---|---|---|
| NOT_STARTED | Not started; separate Open / Opens {time} / Closed / Availability unavailable | View test when admitted; Start test only on the admitted introduction and only when allowed |
| IN_PROGRESS | In progress; preserve truthful state even after end/time limit | Resume test through the existing attempt route; expired/refused resume explains the server outcome, never starts another attempt |
| SUBMITTED | Submitted and `{score}%` or Score unavailable | View result at `/tests/[testId]/result` |
| MISSED | Missed and closed instant when known | View test only if the existing introduction permits it; no Start test or invented result |
| Any offline row | Personal state if supplied plus Offline and supplied instructions | No online Start/Resume; a submitted released result may still offer View result |

Priority is Submitted, In progress, Missed, Not started from the authoritative summary. Due date does not decide Missed; only the backend's known endDate strictly before its cutoff does. Missing access-window evidence cannot become Open. After an acknowledged submit invalidate the current Student's affected list/dashboard/class/To do reads and show the same released score; no cross-account cache or optimistic Submitted before acknowledgement.

| 320px | 375px | 768px | 1440px |
|---|---|---|---|
| Single row-card column; own state above wrapped dates/action | Same order, wrapping metadata | Same WorkList; summary/actions may share row | Same WorkList with inline metadata; no new dense table |

| State | Required rendering |
|---|---|
| Loading | Tests summary/list skeleton, Loading tests… |
| Empty | C1; filtered-empty C12 where applicable |
| Populated | State table above, offline and future labels separate |
| Partial/error | C13 tests; unavailable ownAttempt never becomes Not started; preserve safe list siblings without complete totals |
| Refused | Shared uniform 404/session boundary |
| Unavailable values | Score unavailable, Availability unavailable; omit invalid optional dates/duration; no raw attempt/test IDs |

### R2 — `/classes/[classId]`, modules (STU-18, STU-25)

Focal point: class summary and the next unfinished module work. PageHeader verified class; brief class facts; a compact next-work summary; authored module order; announcements/material sections retain their existing scope. Join test IDs to the same complete test summary as R1 through admitted class/module reads. Do not add ownAttempt to module responses. Preserve P15 complete-collection validation, 1,000-module safety bound and unavailable recovery when that bound/inventory consistency cannot be proven.

Each module disclosure summary shows module title and safe unfinished count only if fully known. Resource rows use WorkList with title/type, the R1 state/action, calendar-only module dates and no blank descriptions. Below 768px the first module with actionable work begins open, others closed; if there is no proven actionable module, all module detail begins closed. On desktop/tablet module detail begins open. No automatic scroll or state change during a submit refresh. A submitted test row has one View result destination, not separate Result/Analysis rows for the same Student outcome; Tutor previews/insights retain their own capability paths.

| 320px | 375px | 768px | 1440px |
|---|---|---|---|
| Summary then next action, module disclosures, other sections | Same; module names wrap | Open module disclosures, one full-width flow | Same order; inline class facts, no forced multi-column module grid |

| State | Required rendering |
|---|---|
| Loading | Class admission first, then class/module footprints, Loading modules… |
| Empty | C2 modules, separate honest announcement/material empties |
| Populated | Authored modules, next work and consistent R1 states |
| Partial/error | C13 modules/test states; keep admitted class summary, omit dependent next-work count; retry failed section |
| Refused | Class refusal is document 404 with no class title; isolated non-sensitive section failure follows shared policy |
| Unavailable values | Omit blank class/module descriptions and invalid calendar dates; unresolved test-state join displays Test status unavailable, no guessed action |

### R3 — `/dashboard`, existing Student sections (STU-18, STU-19, STU-25)

Focal point: Next up and View all to do. Retain current dashboard composition and Tutor sections for dual-role readers; do not replace Home or change shell destinations. Student Next up includes up to six safely ordered items plus a real link to `/todo`. Read inventory to completion before selecting six; do not carry P13's page-one completeness assumption forward. Submitted tests visible elsewhere on the dashboard use R1 Submitted/score/result, and are not due work. Keep existing newly published writing feedback and new-announcement notices, with canonical writing and announcement links; do not claim Unread.

| 320px | 375px | 768px | 1440px |
|---|---|---|---|
| Next up summary/action first; class/older secondary lists collapsed | Same | Secondary lists open, summary first | Existing dashboard grid can remain; Next up precedes secondary classes in DOM and reading order |

| State | Required rendering |
|---|---|
| Loading | Dashboard/Next up skeletons; no zero counts |
| Empty | C3 only when all due sources complete; independent class/announcement empties remain quiet |
| Populated | Six-item preview plus View all to do; each test shares R1 state |
| Partial/error | C14 and Retry next up; preserve safe items, no You're all caught up or complete total |
| Refused | Whole admission lost masks every section; allowed dual-role sections do not widen Student records |
| Unavailable values | No incomplete combined count; primary score labels as R1, optional metadata omitted |

### R4 — `/todo` (STU-19, STU-25)

Focal point: the earliest unfinished work. PageHeader To do, short explanatory lead, then Overdue, This week, Later in that order. Each item has a verified class, type, title, personal Badge, due instant and one next action. Unsubmitted writing includes drafts; links always go to canonical homework. Include actionable unsubmitted tests; exclude Submitted/Missed tests and submitted writing. Future tests show Opens {time} and an admitted View test, never Start early. Offline assigned work is an instruction row without online action; retain supplied instructions, or C21 if none. Unknown class linkage makes the source incomplete with recovery; unsupported/ambiguous entrance-class linkage is not guessed and cannot silently disappear into a complete empty result.

Overdue: unfinished item with a known due instant strictly before now. This week: remaining known due instants strictly before next Monday 00:00 Australia/Sydney. Later: boundary and later, then undated items marked No due date. Use a single render-time cutoff; calculate next Monday as a calendar boundary in the centre zone, not seven fixed 24-hour periods. At equality with now an item is not overdue; at equality with next Monday it is Later. Sort by due ascending, stable type then documentId internally; identifiers never appear in copy. A known past dueDate with open endDate remains actionable and Overdue. EndDate alone does not become a due date. Refresh on an explicit retry/navigation or acknowledged mutation; no auto-refresh that moves focused rows.

| 320px | 375px | 768px | 1440px |
|---|---|---|---|
| Known summary, earliest item/action, first non-empty bucket open; later buckets collapsed | Same | All three bucket sections open, one column | Same order/full-width list; no three-column urgency board |

Bucket summaries include counts only for complete inventory. Empty buckets keep headings and quiet C4b wording; when all are empty use a single C4a instead of three cards. User-selected disclosure state persists. Do not duplicate the first item above its bucket; the first open bucket supplies the visible next action.

| State | Required rendering |
|---|---|
| Loading | Loading to do… with bucket/list skeletons |
| Empty | C4a globally; C4b for individual buckets only after complete reads |
| Populated | Exact grouping rules above; drafts resume existing writing |
| Partial/error | C14; name the unavailable work source generically, Retry to do; safe items may render but totals/complete-empty claims do not |
| Refused | Uniform refusal for page admission; revoked class work removed without disclosing its metadata |
| Unavailable values | No due date only for genuinely absent date; invalid required due evidence is unavailable, not a false overdue claim; class failure uses C13, not a raw ID |

### R5 — `/homework/[homeworkId]` (STU-20, STU-25)

Focal point: prompt, open rubric/validated total and the current writing action in the same page. Order: PageHeader and verified breadcrumb; own status/due/feedback summary; prompt including required private media; initially open rubric with total; editor or submitted writing; published feedback. Before editing, show all required prompt/rubric context. Short direct jumps Write your answer / Read feedback may scroll to visible anchors without hiding the prompt or rubric. Do not make an unavailable prompt look like an empty writing assignment.

No draft is created by visiting. No submission starts an empty editor; existing own DRAFT resumes that submission and its exact acknowledged revision; SUBMITTED is read-only with Your Tutor is checking your writing.; Feedback ready shows the published presentation in this same homework context. Never read hidden marking fields. `/submissions/[submissionId]` resolves ownership and the admitted homework relation first, then redirects to canonical homework; untrusted query labels/IDs do not choose the destination. Unresolvable/refused legacy links use the uniform boundary.

Rubric tiers/criterion maxima retain `rubric-presentation.ts` validation, zero-point tiers and exact supplied descriptions. Total is sum of valid maxima across all required criteria. Missing/duplicate/ambiguous tiers show C15; do not invent a total or descriptor. Published achieved tiers show n out of m and their supplied descriptions. The total/rubric is not secondary detail hidden by default on phones. Optional secondary feedback history may collapse; current published feedback remains discoverable from the top summary.

Retain 1-second idle autosave, maximum 5-second continuous-edit interval, one in-flight save, coalesced later revision, latest acknowledgement only for Saved, uncertain-create recovery and explicit Save draft / Retry save. Autosave never submits. One LiveMessage for Unsaved changes / Saving… / Saved / C16. No browser persistent storage for writing. Submit writing is explicit and confirmed; save newest text first, freeze editing only during submission, preserve text on failure and stop retry on identity/access failure.

All departure paths retain the existing guard: drawer/sidebar, crumbs, links, sign-out, redirects, history, reload/close and external links. Dialog choices Keep writing (initial focus), Save and leave, Leave without saving. Save and leave requires the latest acknowledged revision; failed save keeps text and reader in place. Native unload wording stays native. Clean/submitted writing does not warn. Breakpoint/disclosure changes never destroy the editor or bypass the guard.

| 320px | 375px | 768px | 1440px |
|---|---|---|---|
| One column; prompt/open rubric then editor; writing action reachable after rubric and in editor without duplicated focus controls | Same | One column, roomier fields, open context | Prompt/open rubric left, editor/read-only answer right; published feedback follows, one shared editor instance |

| State | Required rendering |
|---|---|
| Loading | Loading homework…; admitted editor content never replaced by fabricated blank text during retry |
| Empty | Blank admitted draft is editable, not an EmptyState; C5 for unavailable assignment text, no create-on-read |
| Populated | None/draft/submitted/published states above, exact prompt and open rubric |
| Partial/error | Prompt/required media or submission load failure blocks editing/submitting with C5/C13; published-feedback-only failure uses C13 feedback and keeps independently admitted submitted text |
| Refused | Uniform document boundary; on active loss mask protected context, stop saves, preserve permitted unsaved-text recovery and guard |
| Unavailable values | C15 rubric/marks; omit absent optional description/date; no hidden mark value or stale response from another identity |

### R6 — `/tests/[testId]/result` (STU-21, STU-23, STU-25)

Focal point: Submitted, complete points/percentage and Practise these. The own submitted result is self-contained using approved item 5; do not pair it with an open-window definition GET or Tutor preview. Result remains readable after close while current enrolment/assignment scope holds. `/analysis` becomes an admitted redirect to this route; no Result/Analysis toggle remains. Breadcrumb links back to Online tests; do not send a closed-result reader through an unavailable player for the test-title crumb.

Top summary: test title, verified subject/level and class when resolvable, Submitted Badge, centre-local submitted time when known, ratio and percentage. Sum complete stored per-answer pointsAwarded for earned points, complete authored question points for maximum; never infer earned points from percentage or regrade on read. Fractional test points are preserved; do not reuse the integer-only writing helper unmodified. Zero/unknown maximum produces no numeric ratio and cannot be used as a divisor; use C17. If the stored percentage is independently valid it remains labelled as such; never derive a percentage from missing or zero maxima. Missing percentage uses C18. Never display NaN or Infinity, round to a different correctness value or infer marks from elapsed time.

Confirmed TIMER_EXPIRED shows C19 directly below summary. EXPLICIT/UNKNOWN show only Submitted and the supplied timestamp, with no timer claim. The existing player must retain its submit recovery and send the approved origin on timer expiry; warning once at min(5 min, one quarter duration), and only when crossing that threshold. The two-minute test warns at 30 seconds remaining, not at start. No read silently submits an expired in-progress attempt.

Practise these lists distinct supplied named topics associated with stored incorrect/unanswered answers whose `isCorrect === false`; links use scoped subject-level/topic context. No topic evidence means C20 and optional Choose a subject, never guessed topics. Each question summary exposes Question {n}, Right (check), Wrong (cross) or Unanswered (minus), plus earned/possible points when validated. An unanswered label comes from stored empty answer evidence; unknown correctness is Answer result unavailable, not Wrong. Unanswered with unknown grading does not automatically enter mistakes. Selected answer, supplied correct answer, original prompt/options/passages/private media and explanation appear together in its detail. Missing explanation uses C22; supplied explanations use the existing safe renderer. No raw topic codes/IDs as names.

Successful submit already guarantees automatic mistake practice, including retries, without a result-page call. Visiting result never materialises. Add missed questions is an optional explicit repair for historical attempts under existing grant/scope; without a reliable repair-needed flag do not assert it is required or run it automatically. Its success wording appears only after acknowledged POST; uncertain outcomes retain retry-safe recovery without another test attempt. Absence of a second permission never prevents the submit postcondition authorised by submit itself.

| 320px | 375px | 768px | 1440px |
|---|---|---|---|
| Summary/actions then Practise these; question headers visible, details closed | Same | Details begin open; summary stays first | Same reading order; optional summary analysis table in ScrollableTable, no duplicate page |

| State | Required rendering |
|---|---|
| Loading | Loading result… after safe admission, summary and question skeletons |
| Empty | No submitted attempt uses C6, not zero marks; zero topic suggestions uses C20; malformed missing definition is unavailable, not empty |
| Populated | Self-contained late result, right/wrong/unanswered rows, points and explanations |
| Partial/error | C13 result/question details; missing mandatory definition rejects the result projection; independent missing optional explanation/topic uses local copy, not a whole-page zero |
| Refused | Foreign/not-submitted/revoked scope yields uniform boundary as appropriate to existing result admission; do not leak a test title |
| Unavailable values | C17/C18 and Answer result unavailable; no inferred timer message; omit absent submitted time |

### R7 — `/progress` and existing `/progress/mastery` (STU-22, STU-23, STU-25)

Focal point: Topics to practise, followed by Your strongest topics. Show up to three in each; exclude unobserved (`total === 0`) and duplicate topics. Weakest sort accuracy ascending, then observation count descending, then title/documentId; strongest use accuracy descending with the same tie rules after excluding weakest. With one observed topic it appears only under Topics to practise; do not duplicate it to fill the strong section. Hide an empty strongest section rather than render a second empty card. Each row shows actual named topic, supplied subject and the verified active level context where available, `{correct} right out of {total} answers` and Practise {topic}. Do not assume a new per-topic subjectLevel property; resolve practice-link level from the validated filter/enrolled subject-level choices and ask for level selection on the destination when ambiguous. With a single observation add Based on 1 answer.; do not label a learner weak, behind or diagnosed. Do not fill missing names with raw codes/IDs; unavailable names use C23 and a scoped Choose a topic action if its context is verified.

Next: Subject, Level, From, To and Apply filters / Clear filters; filters apply to all dependent summaries and trends consistently. Keep the existing date request semantics; no term boundary or centre-day conversion invented. From later than To keeps previous valid results labelled until corrected, associates the error with To and makes zero invalid request. One About this data disclosure says C24. Student heading is Topics; `/progress/mastery` retains an admitted named destination and the same topic summary/presentation, without creating a competing result route.

Then one test-score trend per subject with named test rows. Points ordered by submitted instant, stable test identifier ties internally; chart labels 0, 50, 100%, first/last centre dates, subject and percentage unit. Practice affects topic mastery only, not the test-score line or subject test mean. Metadata comes from approved trend item 4, never date/score matching. Missing scores leave an explicit gap; no line bridging missing evidence. With one valid point show a marker and C25; zero valid points use C7 for that subject. Same-instant tests remain separate named table rows, not merged.

Combined topic evidence retains the approved aggregate meaning: tests filter by submittedAt, practice by attemptedAt; each committed answer contributes once per distinct topic, and replay contributes no new row. Preserve existing test counting. Mastery is correct/total or null for zero observations, never review streak or scheduled review state. The UI consumes those counts; it does not reconstruct hidden answer history or fetch another Student's records.

Each chart has a short description plus a real visible Show test scores disclosure trigger and a captioned ScrollableTable with test name, submitted time, score percentage and Maximum marks from available `totalPoints`. That field is the authored maximum, never earned points. Below 768px the table starts closed; at 768px and above open. This explicitly supersedes P13-15's always-visible table under P16-20: the chart description identifies the table disclosure, and the disclosure is keyboard-accessible in reading order, has a stable ID and stays rendered in the DOM. No hover-only point information. Full topic history can be a separate secondary disclosure with the same truthful counts.

| 320px | 375px | 768px | 1440px |
|---|---|---|---|
| Weakest then strongest; filters stacked; one chart per section, tables collapsed | Same | Topic groups stacked; filter grid two columns; tables open | Weak/strong groups side by side; subject charts one full-width flow, tables open |

| State | Required rendering |
|---|---|
| Loading | Loading progress…; skeleton topic rows and chart/table footprint, no zero mastery |
| Empty | C7 for no observations; C12 for valid filters with no observations; suppress empty graphs/tables |
| Populated | Named evidence, separate subjects and practice-inclusive topic counts |
| Partial/error | Mastery failure suppresses both rankings; trend failure preserves admitted topic summary; filter metadata failure disables affected selector with C13 choices, never silently widens scope |
| Refused | Uniform boundary and mask every dependent aggregate; no foreign Student or class evidence |
| Unavailable values | Null mastery is unobserved, not 0%; missing point/name uses gap/C23; omit unsupported averages rather than fabricate |

### R8 — `/practice` and `/practice/[subjectId]` with approved topic/level filters (STU-23, STU-25)

Focal point: choose an enrolled subject/level/topic and deliberately Start practice. `/practice` lists complete enrolled subject-level choices, including subjects with no test attempts/sets. `/practice/[subjectId]` uses PageHeader subject, verified level choice when multiple, topic Field using NativeSelect/catalogue, review choice Due for review / All selected questions, and one Start practice action. A topic link from Progress/result preselects only validated context. Topic titles/counts come from the complete paginated approved catalogue; a zero eligible count is displayed as No questions available for this topic. No raw count of other Students or future content.

Arrival/catalogue/filter GET never creates a set/item. Start practice explicitly POSTs the approved subjectLevelId and optional knowledgePointId selection, bounded to 25 eligible questions in deterministic authored order; then reads the selected items with `review=all` and narrowing filters so newly selected not-yet-due questions are reachable. The UI does not display the internal bound as a raw limit or claim exhaustive bank coverage. Due for review retains the approved default `review=due`. All selected questions means eligible selected own items, never the global bank. Paginate selected reads completely before a session-wide count/finished claim; ordinary catalogue pagination may display pages but cannot drive a complete-topic claim until complete.

When the complete catalogue proves zero eligible questions for a selection, show C8b in place of Start practice; no futile selection write. When choices/counts are still unavailable, show section recovery rather than an enabled speculative action. Previously selected eligible mistake items remain reachable through the separate due/all selected-item read, even when the bank selection itself is empty.

Eligibility remains closed MODULE chains in current enrolled classes, valid endDate strictly before server cutoff, subject-level/topic agreement, excluding entrance/live/future/unknown-end/ambiguous chains. Existing own submitted-mistake eligibility remains separately scoped by the approved record; the bank restriction must not erase valid released mistake items. Recheck eligibility on each read, selection, answer and replay. A removed enrolment ends access even to an old set. No browser workaround or disabled-control-only defence.

An active session shows subject/topic context, Question {n} of {known complete count}, untimed prompt/media, labelled answer options, Check answer, then committed Right/Wrong/Unanswered feedback and supplied explanation followed by Next question. Do not reveal correct answers/explanations before acknowledgement. Keep selection while a request is in flight; prevent duplicate flights. A failed/uncertain answer retains the selection and Retry answer with existing idempotency, never fabricates feedback or a mastery increment. A committed answer updates review state and invalidates/refetches the current Student's mastery and affected practice reads. A replay adds no new observation. A new committed answer contributes even if the percentage remains numerically unchanged. No promise of increased mastery after every answer.

Changing subject/topic during uncommitted selected input asks Keep practising (safe focus) or Change topic; after acknowledgement it can change without losing submitted work. Do not invent practice autosave, timer, exam score or streak-based accuracy. Completed session shows C8c and View progress / Choose another topic. One current-question instance survives disclosure/responsive changes.

| 320px | 375px | 768px | 1440px |
|---|---|---|---|
| Summary/context, stacked choices, full-width Start/Check answer; secondary history closed | Same | Filters two columns; current question full width; history open | Same single reading flow; choices may align, no side-by-side question/options squeeze |

| State | Required rendering |
|---|---|
| Loading | Loading subjects… / Loading topics… / Loading practice… in relevant footprint; action pending keeps its label/geometry |
| Empty | C8a no enrolled subject, C8b no eligible bank content, C8d no due selected work; do not require a test first |
| Populated | Enrolled subjects, distinct levels, topic choices including zero counts, current committed-answer flow |
| Partial/error | Failed class/catalogue pagination blocks complete choice/count claims; Retry subjects/topics; answer failure preserves selected input and no feedback; independent safe history may remain |
| Refused | Uniform boundary for foreign subject/topic/removed enrolment; active loss masks question and answer feedback, stops retries |
| Unavailable values | C23 for missing topic title, C13 for unavailable choices; no unknown count becomes zero or next-question total |

### R9 — `/announcements` (STU-24, STU-25)

Focal point: announcement titles and verified class context. PageHeader Announcements, optional Class NativeSelect with All your classes, then paginated WorkList items; each has title, verified class, a short authored body excerpt only if safely derived, and Read announcement. No invented publish timestamp, audience, start/end fields, internal diagnostic metadata, successful refresh button or Unread badge. Existing class sections add View all announcements with verified class filter. Clearing that filter uses the existing list's optional classId capability; it does not widen beyond admitted classes.

For a detail link, resolve the class relation through existing admitted class/announcement reads where necessary; do not assume a new classId response field. Ambiguous/unverified context must be resolved server-side from the same admitted inventory or use local unavailable recovery; never pass an arbitrary class label through the URL. A route from all-announcements can resolve without a caller-supplied class by using those existing reads; no new detail contract is assumed. Preserve existing server time-window visibility; removing internal window labels does not expose upcoming/expired content outside that read's scope.

| 320px | 375px | 768px | 1440px |
|---|---|---|---|
| Stacked header/filter, one column; titles/class stay visible, no nested collapsed article list | Same | Header/filter may align, one column | Same WorkList, no dense metadata table |

| State | Required rendering |
|---|---|
| Loading | Loading announcements… list skeleton |
| Empty | C9; C12 for a valid empty class filter |
| Populated | Title/class and admitted detail links; standard Previous page/Next page pagination, no page-one total claim |
| Partial/error | C13 announcements, Retry announcements only for actual transient failure; never stale refused-class rows |
| Refused | Uniform boundary; foreign class filter reveals no class label or count |
| Unavailable values | Fallback title Announcement, omit absent excerpt, unavailable class context uses safe recovery rather than raw identifier |

### R10 — `/announcements/[announcementId]` (STU-24, STU-25)

Focal point: authored announcement body and working links. PageHeader with verified breadcrumb (Announcements and verified class where available), title, a short summary only if supplied/derived safely from authored text, then full body and admitted private image. Body and links remain open at every width; do not collapse a long announcement that is itself the primary content. There is no separate automatic summarisation or invented content. Secondary class navigation alone may collapse on phones. No audience/start/end/internal metadata or successful Refresh announcement control.

Render authored content through the existing safe content renderer; preserve plain text and meaningful link labels. Allow safe `http:`/`https:` web links only; reject active/unknown schemes, embedded scripts/events and unsafe markup, showing harmless readable text instead. Do not auto-link an unsafe value or fetch a link preview. Same-tab navigation is default and passes through an active departure guard if one exists; if existing content deliberately opens another tab, supply `rel="noopener noreferrer"` and a visible/accessible new-tab notice. Images use existing private-media admission and descriptive text, scale to container, and fail locally without blanking the article. An absent image is omitted, not a failed image placeholder.

| 320px | 375px | 768px | 1440px |
|---|---|---|---|
| Title/summary/body in one column; long URLs wrap; links accessible without hover | Same | One column, body open | Bounded reading width within shared container, no multi-column prose |

| State | Required rendering |
|---|---|
| Loading | Loading announcement… after admission, article skeleton |
| Empty | C10 for genuinely empty admitted body; no made-up announcement text |
| Populated | Full safe authored body/links, title, verified context and optional admitted image |
| Partial/error | Body-load failure is C13 announcement; image-only failure uses C26 while preserving article; Retry image only for transient media failure |
| Refused | Generic 404 before title/body renders; no refresh-based re-admission loop or rejected class breadcrumb |
| Unavailable values | Omit optional summary/image/metadata; fallback Announcement title, no internal diagnostics |

## Copywriting Contract

Australian English; sentence case; headings/actions have no final full stop, messages do. Curly apostrophes or straight apostrophes are equivalent; no raw data/transport terms appear in rendered text. Dynamic labels insert only validated supplied names and formatted values. Visible action labels lead their accessible names: View result: {test}, Resume test: {test}, Practise {topic}, Read announcement: {title}. Decorative icons never become substitute labels.

| ID / element | Exact copy and recovery |
|---|---|
| C1 tests empty | No tests yet / Your tests will appear here when they're ready. / View my classes |
| C2 modules empty | No modules yet / Your Tutor will add work here. / View my classes |
| C3 dashboard complete | You're all caught up / You have no unfinished work to show here. / View all to do |
| C4a To do complete | You're all caught up / You have no unfinished work to do. / View my classes |
| C4b bucket empty | Nothing overdue. / Nothing else due this week. / Nothing due later. (only the applicable sentence) |
| C5 writing prompt unavailable | Your writing task isn't available right now. Please try again. / Retry homework; no editable form until required context is safe |
| C6 result not submitted | Your result is available after you submit your test. / View tests; do not suggest submitting a closed test |
| C7 Progress empty | No progress to show yet / Answer a test or a practice question to see your progress. / Choose a subject |
| C8a no practice subject | No subjects yet / Your subjects will appear here when you join a class. / View my classes |
| C8b empty eligible topic | No practice questions yet / There aren't any questions available for this topic yet. / Choose another topic (Choose another subject when no topic choice exists) |
| C8c completed practice | Practice finished / Your answers are saved. / View progress; secondary Choose another topic |
| C8d due-empty | No questions due for review / You can try your other selected questions. / View all selected questions; offer Choose a topic if no selected items exist |
| C9 announcements empty | No announcements yet / Announcements for your classes will appear here. / View my classes |
| C10 body empty | This announcement has no message. / View announcements |
| C11 loading | Loading tests…; Loading modules…; Loading next up…; Loading to do…; Loading homework…; Loading result…; Loading progress…; Loading subjects…; Loading topics…; Loading practice…; Loading announcements…; Loading announcement… |
| C12 filtered-empty | No {things} match these filters / Try a different choice. / Clear filters |
| C13 transient section failure | We couldn't load {tests / modules / homework / your result / feedback / progress / subjects / topics / announcements / this announcement / the choices}. Please try again. / Retry {tests / modules / homework / result / feedback / progress / subjects / topics / announcements / announcement / choices} |
| C14 incomplete work inventory | Some of your work couldn't be loaded. Please try again. / Retry to do (Retry next up on dashboard) |
| C15 rubric unavailable | Total marks unavailable / Some marking details aren't available right now. / Retry homework when transient; otherwise View my classes |
| C16 save failure | We couldn't save your writing. Try again. / Retry save |
| C17 result ratio unavailable | Marks unavailable; retain independently valid percentage with C18 label rules |
| C18 result percentage unavailable | Score unavailable; retain independently valid points ratio |
| C19 timed submission | Time ran out. Your answers were submitted. |
| C20 no result practice topics | No topics to suggest from this test. / Choose a subject |
| C21 offline instruction fallback | Your Tutor will tell you how to complete this test. |
| C22 absent explanation | No explanation is available for this question. |
| C23 unavailable topic/name evidence | Topic details unavailable; no practise link until its subject/topic context is verified |
| C24 About this data | Topic progress includes your submitted test answers and saved practice answers. Test scores show tests only. These answers don't cover your whole course. Dates and times use the centre's time. Date filters use the server's whole days, which may start and end at a different time. Missing scores leave a gap in the chart. |
| C25 one trend point | Complete another test to see a trend. |
| C26 image failure | We couldn't load this image. / Retry image when transient |
| Refusal | This page isn't available. / Return to dashboard or View my classes under the shared admission rule |
| Session expiry | Your session has ended. / Sign in again; dirty writing retains the existing keep-this-tab-open recovery guidance |
| Primary marks/status labels | Not started; In progress; Submitted; Missed; Draft; Feedback ready; Open; Closed; Offline; Overdue; No due date; Availability unavailable; Test status unavailable; Right; Wrong; Unanswered; Answer result unavailable |
| Dates/duration | Due {centre time}; Opens {centre time}; Ends {centre time}; Submitted {centre time}; module calendar dates without time; 10 min / 1 h 30 min |
| Writing actions | Save draft; Submit writing; Retry save; Write your answer; Read feedback |
| Writing submit dialog | Submit your writing? / Your Tutor will be able to read your writing. You won't be able to change it after you submit. / Keep writing (safe initial focus); Submit writing |
| Writing departure dialog | Leave your writing? / Your latest changes haven't been saved. / Keep writing; Save and leave; Leave without saving |
| Test actions | View test; Start test; Resume test; View result; Submit test; Retry submission |
| Uncertain test submit | We couldn't confirm your submission. Try again to check it. / Retry submission; do not claim success or create another attempt |
| Historical practice repair | Add missed questions / success: Your missed questions are ready to practise. / failure: We couldn't prepare your practice questions. Please try again. / Retry practice questions |
| Practice pending/failure | Preparing practice…; Checking answer…; We couldn't save your answer. Please try again. / Retry answer |
| Practice topic change dialog | Change topic? / Your selected answer hasn't been checked. / Keep practising (safe initial focus); Change topic |
| Practice controls | Choose a subject; Choose a topic; Start practice; Check answer; Next question; View progress; Due for review; All selected questions |
| Disclosures | Show test scores; Question {n} details; All topic results; About this data; module title; Overdue / This week / Later with known counts; never generic More |

No unsolicited success toast for navigation, result arrival or practice selection GET. Correctness live feedback occurs once after a committed answer. Empty CTAs are quiet when several dashboard sections are empty; no wall of competing primary buttons.

## Accessibility and motion contract

- WCAG 2.2 AA at 320, 375, 768 and 1440 in both themes, including contrast, reflow, keyboard, focus visible/not obscured, target size and status announcements. Keep skip link, landmarks, one PageHeader h1, logical heading hierarchy and DOM order matching visual reading order. No meaning relies on colour, location or hover.
- All fields use Field with real label, hint/error IDs and `aria-invalid`; radio choices use shadcn RadioGroup with whole labelled rows. Date error is associated with To. Button labels wrap without clipping. New/changed workflow actions and summaries meet 44px height; every other visible link/menu/tab target meets the established 24×24px gate, with running-text exceptions only as permitted by the existing inventory helper.
- Native details/summary exposes expanded state and works with Enter/Space and touch. Do not add redundant `role=button` or conflict with native semantics. If coordinating with a separate button, use `aria-expanded`/`aria-controls` instead, not two competing triggers. No interactive children within summary. Keyboard focus stays on the trigger on toggle; no automatic scroll. Before programmatically hiding focused content return focus to its trigger. Deep links into a question expand its ancestor before focusing the target.
- Disclosure defaults never hide the current editor, rubric, practice question/action, correctness headers, pending/error recovery or announcement body. They survive retry and resizing for the same admitted record. New record/identity resets secondary defaults and clears prior scoped content. With scripts unavailable the server-rendered native disclosure remains operable; primary content remains readable.
- Chart `title`/`desc` describes subject, percentage unit and where to open Show test scores. The data alternative trigger is visible, keyboard reachable and not clipped. Table regions have names and escape with Tab; table headers and caption remain semantic. Charts never require colour discrimination or hovering to retrieve test names/scores.
- All modal confirmations use existing AlertDialog focus trap/return behaviour, safe initial focus and complete labels/descriptions. In-app departure dismissal returns to its invoking link/control; required save failure does not navigate. Current player/dirty-writing navigation protections are preserved across direct links and redirects.
- Sticky shell/actions reserve clearance, including the keyboard-open viewport; focused control, error and caret must be visible. No new fixed bottom bar is required; existing editor actions remain reachable. Test at 200% text, 400% zoom and Windows forced colours. High contrast preserves border, icon, checked indicator and focus; no opacity-only unavailable status.
- Honour `prefers-reduced-motion: reduce`: static skeletons; no smooth scroll, lift, slide, chart draw, disclosure height tween or auto-scrolling focus animation. State text/focus changes still occur immediately. Existing token durations/easing only for permitted small interaction feedback; no autoplay, animated number counters, staggered rows or pulsing errors. Timer warning is a single textual announcement at its threshold, never a flashing colour or continuous live countdown.

## UI Considerations

This section specifies state truths; it does not claim passing runtime tests. Copy is centralised in the Copywriting Contract. The compiled local UI-consideration probe was run in memory on 2026-11-27 against the ten authored surfaces below: 80 applicable pairs, 80 resolved with explicit verification, zero unresolved, zero unclassified, zero backstop-only items. The manually confirmed surface kinds include overlapping forms/lists/navigation/media, rather than relying only on prose detection. Each surface's eight applicable state categories is resolved explicitly by its R-section, shared states and the category rows below. No consideration is deferred or accepted solely as a future visual backstop.

| Element | Surface | Confirmed kinds |
|---|---|---|
| E1 | R1 tests | list-collection, nav, interactive-control, static-content |
| E2 | R2 class modules | list-collection, nav, interactive-control, static-content |
| E3 | R3 dashboard | list-collection, nav, interactive-control, static-content |
| E4 | R4 To do | list-collection, nav, interactive-control, static-content |
| E5 | R5 canonical writing | form, list-collection, media, nav, interactive-control, static-content |
| E6 | R6 canonical result | list-collection, media, nav, interactive-control, static-content |
| E7 | R7 Progress | form, list-collection, media, nav, interactive-control, static-content |
| E8 | R8 practice | form, list-collection, media, nav, interactive-control, static-content |
| E9 | R9 announcements list | form, list-collection, nav, interactive-control, static-content |
| E10 | R10 announcement detail | list-collection, media, nav, interactive-control, static-content |

| Category | Elements | Status | Explicit resolution |
|---|---|---|---|
| empty | E1–E10 | covered | Every R-section defines complete-read empty handling using C1–C10/C12; blank writing is a valid editable form only after prompt/submission admission; empty media is omitted; zero eligible practice is C8b. |
| loading | E1–E10 | covered | Every R-section has a named loading footprint; no zero totals/blank editor substitution, no GET mutation; pending writes preserve input and block duplicate flights. |
| error | E1–E10 | covered | Every R-section separates transient retry from permanent unavailable, refusal, expiry and rate limit; C13/C14/C16/C26 and action recovery retain safe context without a second refresh control. |
| populated | E1–E10 | covered | Every R-section fixes the focal point, order, route/action mapping and scope; summaries never hide required prompt/rubric/current question/body or expose unreleased fields. |
| partial | E1–E10 | covered | Incomplete inventory suppresses global zero/totals/ranking; independent admitted siblings may remain. Missing primary marks have C15/C17/C18/C23; malformed mandatory projections are unavailable, never partial success. |
| overflow | E1–E10 | covered | Four-width matrix plus every R-section prohibits page overflow; wrapping/min-width zero and named ScrollableTable contain genuine tables; editor/question remains one instance, document-scrolling at narrow widths. |
| zero-one-many | E1–E10 | covered | Test zero/one/multiple rows; module zero/one/many; To do bucket zero/single/multiple; rubric zero-point tiers and many criteria; result zero/one/many topics/questions; Progress zero/one/many observations/subjects; practice zero/one/many levels/topics/items; announcements zero/single/multiple. No false plural, duplicate topic or fabricated complete count. |
| long-text | E1–E10 | covered | Titles, topic names, class names, statuses, reasons, options, rubric descriptions, writing and URLs wrap at 320px and zoom without clamping essential text. Safe authored rich content remains readable; dialogs scroll within the viewport without hiding safe choices. |

## Requirement and roadmap verification contract

These are implementation acceptance requirements for later plans, not suites run by this documentation task. Every plan must name actual changed paths, exact commands/environment, selected checks and exclusions; finish each task and update its SUMMARY before the next. Keep the D-21 standing gate and backend script build prerequisites. Before backend execution reconcile other workstreams' latest backend changes and repeat the plan check under the then-authorised workflow; this specification performs no git action.

| Requirement / criterion | Required evidence |
|---|---|
| STU-18; SC1–2 | Two Students sharing a test; Not started/future/In progress/expired In progress/Submitted/Missed/offline states; boundary equality; missing score. After acknowledged submit revisit tests/class/dashboard/To do and see consistent own state and score; foreign/dual-role/revoked scope never leaks. No GET start/submit and no optimistic success on lost response. |
| STU-19 | Complete multi-page homework/test/class inventories; Overdue/This week/Later, undated last, draft inclusion, submitted/missed exclusion, offline instruction, future availability, overdue-but-open, unknown joins. Check Sunday/Monday boundary, due == now, due == next Monday, both Sydney daylight-saving transitions and changed device/server zones. Partial pages cannot produce all-caught-up/totals. |
| STU-20; SC3 | Canonical none/draft/submitted/published homework and admitted old-submission redirects; prompt/open rubric/editor together; exact tier/maxima including valid zero and invalid duplicate/missing tiers. Autosave timing, late acknowledgement, lost create/save, failed save, explicit submit and every departure path preserve newest text and release scope. |
| STU-21; SC4 | Self-contained result after close without reopening player definition; stored points versus percentage (`3 out of 5 (60%)`), fractional marks, zero/unknown maximum, missing points/percentage, right/wrong/unanswered/unknown correctness, explanations and scoped topic links. Confirmed timer origin only, EXPLICIT/UNKNOWN, forged premature/untimed origin, immutable submit replay; short-timer warning threshold. Analysis redirects only after admission. |
| STU-22; SC5 | Weak/strong ranking/ties, no duplicates or unobserved topics; evidence count 1; missing name; per-subject named trends, missing scores/gaps, one point and same-instant tests; accessible table collapsed/open and discoverable description. Existing date semantics and invalid filter recovery preserved. |
| STU-23; SC6–7 | Enrolled subject with no own test/set; same subject multiple levels/topic titles; zero eligible bank; closed/live/future/entrance/unknown-close/foreign chain exclusion; deterministic bounded explicit selection with no GET writes; due/all/topic/level pagination; replays after enrolment removal. Committed practice changes observation counts even if ratio unchanged; replay does not. Successful test submit/replay creates stored false-answer practice without visiting result, preserves existing review history, and handles injected failure/lost response without false acknowledgement or second attempt. Real-service evidence is required. |
| STU-24 | All/class-filtered list and verified list-to-detail context, empty/body/image/partial states; safe authored web links work; active schemes/scripts rejected; no internal audience/window metadata, diagnostics, unread claim or successful refresh controls; private media still scoped. |
| STU-25 | Every R-section at 320/375/768/1440 in both themes, including long content and hard states. Summary/next action first; secondary details default correctly and preserve focus/expanded state/resizing; writing rubric, current work and announcement body remain open. Keyboard/screen-reader chart alternative and correctness labels. |
| Standing privacy/release | Direct-document refusal returns uniform 404 before streaming, no record data/name; identity change clears old data. Student own scope, foreign class/subject/topic/removed enrolment, dual-role projection, no pre-release marks/correctness/answer keys. Writing publication and objective submission/committed-practice gates remain distinct. |

For web implementation run whole-app `pnpm --dir apps/lms typecheck` and `pnpm --dir apps/lms lint`; run `pnpm --dir apps/lms exec vitest related --run` with the actual changed source paths or explicit covering files, including state/format/rubric/departure/copy tests. Select affected journeys from `e2e/{student-accessibility,online-test-player,writing,writing-submit,writing-release,progress,practice,announcements,student-real-backend,milestone-journey}.spec.ts` only after verifying actual filenames and route ownership. New `/todo` and `/announcements` entries must be added to the existing route inventory with owning specs calling `inventoryGate()`; no unowned route exemption.

Run selected Playwright journeys through the existing harness twice with `IDAMBOX_LMS_THEME=edbright` and `IDAMBOX_LMS_THEME=bproton`. For every R-surface exercise loading, empty, populated, section failure, refusal and unavailable-value fixtures through `inventoryGate()` at 320, 375, 768 and 1440, with WCAG 2.2 AA axe tags and no overflow. Add keyboard/forced-colour/zoom/reduced-motion checks and screenshots at the same data/cutoff for both themes. Verify initial server and hydrated/no-script centre formatting; do not use browser-only formatting as evidence. Repeat the corresponding Student areas of `.planning/workstreams/lms/uat/product-gaps/JOURNEYS.md` and record selections/results; a screenshot alone is not a journey pass.

Backend implementation of the approved six items requires unchanged test-script prerequisites (`grading:build`, maintenance-switch refusal, source compilation, tests compilation), then the selected compiled attempt start/submit/freeze, practice, progress and domain tests, plus contract/served-operations and authorization-matrix checks reached by route/policy/grant/projection changes. New catalogue/origin/postcondition cases must exercise real services, not only UI mocks. Contract/route changes require each application's API check, including `pnpm --dir apps/csrm api:check` and `pnpm --dir apps/lms api:check`; each workstream owns its own client. CSRM E2E only when its consumers change; Phase 8 performance spec when backend changes reach a measured path, otherwise record the exclusion. Never call an unmeasured path fast or a selected pass the full gate.

## Registry Safety

| Registry | Blocks used | Safety gate |
|---|---|---|
| Official shadcn only, checked-in source | Existing primitives enumerated above; native details follows the established app pattern | No third-party registry, downloads, installs or new runtime package. No registry network request required. |

## Known limits and handoff

- Approved eligibility may yield no bank questions in an enrolled subject. C8b is the accepted outcome; richer publication/authoring scope is outside Phase 16.
- Historical submission origin without durable evidence stays UNKNOWN. No backfill or visual timer claim.
- Existing Progress filters retain server whole-day semantics. This contract does not promise centre-day or term presets.
- Complete inventory safety limits/invalid pagination use unavailable recovery. Do not lift an existing bound or invent aggregate endpoints to make a list appear complete.
- Keep Phase 15 debt separate: Phase 23 rejected-enrolment fixture; known video-seek/refresh race; unreconciled skipped cases; unrun real-backend journeys; unavailable PostgreSQL concurrency evidence. None becomes a Phase 16 pass.
- This run writes documentation only. No feature implementation, runtime visual acceptance, application suite, backend change, contract edit or release is claimed. No unresolved presentation decision is delegated to an absent operator.

## Checker Sign-Off

Review performed inline on 2026-11-27 against the seven contract dimensions. It is a single-session document review, not an independent implementation review or browser acceptance.

| Dimension | Verdict | Evidence |
|---|---|---|
| 1 Copywriting | PASS | C1–C26 plus action/confirmation rows define specific labels, honest empties and recovery; inherited centre-time/audience refinements applied |
| 2 Visuals | PASS | Every R-section names its focal point, four-width layout, order and all state outcomes; labelled status and correctness |
| 3 Color | PASS | Semantic-only 60/30/10 hierarchy; enumerated accent roles; warning/destructive distinction; contrast and non-colour acceptance |
| 4 Typography | PASS | Four distinct sizes per theme, 400/500 weights and explicit body/compact leading via aliases |
| 5 Spacing | PASS | Seven inherited spacing steps; inherited shell geometry and target exceptions named, no new spacing value |
| 6 Registry Safety | PASS | Checked-in official primitives only; no third-party registry, network, install or new runtime dependency |
| 7 Inventory Provenance | PASS | Reproducible directory command, 20 modules, app/foundation versions and date precede inventory |

Review tightened zero-maximum result handling, named the trend maximum explicitly and prevented an unsupported per-topic level property from becoming a UI dependency. No remaining BLOCK or FLAG finding. Compiled state coverage: 80/80 explicitly resolved. Local structural checks verify eight requirements, ten route matrices, 24 numbered decisions and all enumerated primitives. These checks validate contract completeness, not implemented behaviour.

**Approval:** approved as Phase 16 planning input, 2026-11-27. No new product approval is inferred. Next: `/gsd-plan-phase 16 --ws lms`; stop this run after the documentation handoff.
