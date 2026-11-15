---
phase: "07"
slug: tutor-journeys-and-ai-marking
workstream: lms
status: approved
shadcn_initialized: false
preset: new-york
created: "2026-11-13"
reviewed_at: "2026-11-13"
---

# Phase 7 — Tutor journeys and AI marking UI design contract

## Scope and authority

Audience: Tutors. Clean, calm, fast: reading and reviewed marking are the focal point, edits respond immediately, persistence is always visible, and every destructive transition explains its consequence. Covers TUT-01..TUT-05 and all five Phase 7 success criteria: `/marking`, `/marking/[submissionId]`, `/tests/[testId]/preview` and `/tests/[testId]/insights`. Both themes have identical content, authorization, workflow, focus order and state coverage.

Binding inputs: [07-CONTEXT.md](07-CONTEXT.md), P7-01..P7-24 and G7-01..G7-12; [Phase 6 UI-SPEC](../06-student-journeys/06-UI-SPEC.md); Phase 5 shell; `.planning/workstreams/lms/ROADMAP.md` Phase 7 goal and five success criteria; TUT requirements; fixed D-01..D-30 in `docs/migration/lms/MIGRATION-BRIEF.md`; accepted ADR 0009 and its system-sans amendment; `docs/design/csrm-design-direction.md`; current `packages/design-tokens`; shared specification, JDL and implemented scope/projections. The unrelated historical Phase 3 plan listing in the roadmap is not Phase 7 scope.

Approval here concerns this UI document only. It grants no contract, content-type, permission, shared token, job-runner or provider change. The required Phase 7 AI-SPEC and operator approvals remain prerequisites to their dependent implementation; no planning is performed here. Deterministic writing assistance remains the selected provider mode. No live provider, Vimeo, Resend or S3 calls, installation, commit or push is part of this run.

## Recorded unattended choices

| ID | Choice and reason |
| --- | --- |
| UI7-01 | Reuse Phase 6 shell, installed primitives, type aliases and both build-time themes. The existing foundations support Tutor work without a new palette, font or dependency. |
| UI7-02 | Review and check inline in separate passes; produce this file only. The unattended instruction supplies decision authority for unanswered UI preferences and overrides workflow questions, state writes, separate check records, commits and auto-advance. Existing config does not explicitly disable UI-phase; commit_docs is overridden for this run. |
| UI7-03 | Two adjacent reading/marking panes only from 1280px; below that stack the same mounted sections. This protects useful editor width after the fixed sidebar and gives mobile a predictable reading order. No draggable split or resizable panel package. |
| UI7-04 | Plain-text feedback and correction textareas, explicit Save marking, memory-only dirty snapshots and guarded navigation. P7-07 is the persistence authority; no localStorage/sessionStorage/IndexedDB essay or mark copies, autosave or silent overwrite. |
| UI7-05 | Read-only final score derived from existing criterion tier points; incomplete selections show a subtotal and block publish. This implements P7-08 and the server publish validator; source score/percentage overrides are not ported. |
| UI7-06 | Show honest queue-unavailable UI until G7-01 is approved and implemented; authorized aggregate counts can load independently. Never approximate a queue by filtering a mixed page or counting rendered rows. |
| UI7-07 | Three separate adopt actions replace only their corresponding reviewed field/group after confirmation if occupied. No automatic adoption, all-fields shortcut or publish dependency on AI completion. This preserves Tutor control and makes accidental replacement recoverable. |
| UI7-08 | Five-second visible-tab status checks, one request in flight, an explicit Pause updates / Resume updates control and immediate terminal announcements. This follows P7-17 while keeping automatic visible updates controllable; unknown or inconsistent status fails closed. |
| UI7-09 | Score summary definition list plus an always-visible KP evidence table; no distribution chart or learner ranking. Current aggregates support these directly. Missing names use the Phase 6 unavailable-name pattern; optional G7-10 enrichment is not selected. |
| UI7-10 | Preserve dirty edits through save errors, status refresh, conflict and in-page session recovery; clearly state the limits of memory retention on reload/tab closure. Browser unload warnings are best effort, never a promise of durable recovery. |
| UI7-11 | Keep required-media alternatives as a release prerequisite under the existing media gap. No invented captions, transcript, alt text or claim that an inaccessible download solves it. |

No Phase 7 RESEARCH or previous UI-SPEC was present during inspection. No unanswered product preference is left awaiting a person. Approval-required gaps remain blocked, rather than being converted into UI assumptions.

## Design System

| Property | Contract |
| --- | --- |
| Foundation | Next.js App Router, strict TypeScript, manual shadcn/ui new-york patterns, existing Radix and Tailwind v4 |
| Themes | `IDAMBOX_LMS_THEME=edbright|bproton`, default `edbright`; existing root data-theme, no runtime theme switch or dark theme |
| Styling | `@idambox/design-tokens` theme CSS and semantic mapping only, with inherited `--lms-*` shell geometry/type aliases; no feature palette literals, copied brand values or shared token changes |
| Rendering | RSC route admission and typed server-only services; a small marking client island; validated server actions, private/no-store caller-bound reads; Strapi remains the production boundary |
| Content | Read-only submitted essay; labelled plain-text reviewed editors; safe Phase 6 math/content renderer and approved private-media delivery for supported prompt/test content |
| Icons | Existing Lucide: FilePenLine marking, ListChecks tests, CheckCircle2 acknowledged success, TriangleAlert unsaved/incomplete, CircleAlert failure/refusal, Info advisory; existing 16px action / 20px state geometry |
| Structure | Surface steps and borders, no nested card shadows, decorative illustrations, confetti or grading palettes; one h1, sequential semantic headings |

### Component Inventory

Enumerated by `python3 -c 'from pathlib import Path; a=sorted(p.stem for p in Path("apps/lms/src/components/ui").glob("*.tsx") if not p.stem.endswith(".test")); print(len(a)); print(", ".join(a))'` — 10 components — `@idambox/lms@0.1.0` local component source — 2026-11-13.

Local files at `apps/lms/src/components/ui/`: alert, alert-dialog, breadcrumb, button, card, dropdown-menu, pagination, separator, sheet, skeleton. This is an enumeration of current primitives, not a closed allowlist. Use the existing feature form/field/error patterns and native textarea, select, fieldset, legend, radio, disclosure, definition list and table. A locally owned shadcn composition may supply a missing primitive later; it is not claimed installed. No source `packages/ui` or CSRM feature-module import.

## Layout and responsive contract

Inherit the Phase 6 shell unchanged: sidebar 256px from 768px, header 64px desktop / 56px mobile, modal mobile navigation, content max `--container-max` (72rem). Gutters: 16px below 640px, 24px from 640px, inherited `--gutter-md` (40px) from 1024px. At 375×812 content is 343px; at 1440×900 the workspace beside the sidebar is 1184px, with 1104px between gutters. At 320px content is 288px. Use min-width:0, minmax(0,1fr), wrapping names/labels and safe overflow-wrap everywhere.

Tutor navigation adds Marking only with the relevant effective operation; workspace selects that entry. Test preview/insights are contextual links from authorized class/module summaries, independent of Student enrolment. Preserve existing Student navigation rules for enrolled mixed-role people. Only implemented destinations enter route registry, proxy, current-route matching and safe-return allowlists. Breadcrumbs use validated parent context; fallback Return to marking / View my classes uses existing permitted destinations. Never construct a global test catalogue or invent a class label from an identifier.

| Screen | Visual anchor and hierarchy | Responsive composition |
| --- | --- | --- |
| Marking queue | Marking h1 → scope and three restrained count summaries → Awaiting publish heading/list → paging | Counts use definition-list items, wrap to a vertical group on small widths. Class selector precedes list. Desktop semantic table from 768px; mobile labelled submission rows/cards with one named link each. |
| Submission workspace | Homework title + Student summary → persistence/release status → essay beside reviewed marking → secondary advisory section | From 1280px two equal panes separated by 24px (540px each at 1440). Below 1280px one column: prompt, essay, reviewed editors, rubric, actions, suggestions. Each panel padding 16px mobile / 24px wide. No independent viewport-height scroll traps. |
| Test preview | Preview label + test title → grouped passage/question content → answer/explanation | One readable column, up to 72 characters for prose when possible. Question index links wrap above content; mobile optional question-navigation sheet. Correct-answer information is visible in Tutor preview, separately labelled. |
| Test insights | Test title/context → score evidence → KP evidence table | Four summary values wrap from a row to two columns or one as space requires; KP table becomes labelled rows on narrow screens. No tiny chart or horizontal page scroll. |

Workspace top identity block contains only supplied homework title, Student name and submitted timestamp; omit unavailable class/level metadata. Show “Marking” as context, no giant score banner. Prompt is a labelled disclosure, initially open, before essay; essay remains fully readable. “Go to essay”, “Go to feedback” and “Go to rubric” in-page links provide quick movement without hiding or remounting editors. On wide screens panes align at their top; document scrolling remains primary. Long content may extend naturally; no forced equal heights or line clamping of essay, rubric descriptors, suggestions or feedback.

One action group follows the reviewed rubric: status, Save marking, Review and publish, then secondary Reset marking. At wide widths the same group may stick within its section below the shell header only when it cannot obscure focused content; otherwise static. At mobile it is static and controls stack full width at inherited control height, including with an on-screen keyboard. No second mobile form, duplicated action group or fixed bottom overlay. The persistent status also appears in the workspace header; share one polite live announcement source to avoid duplicate speech.

## Spacing Scale

| Role | Value | Use |
| --- | --- | --- |
| xs | 4px | Icon/text gaps |
| sm | 8px | Related controls and metadata |
| md | 16px | Mobile padding, rows, field separation |
| lg | 24px | Pane gap, wide panel padding and title gap |
| xl | 32px | Major section separation |
| 2xl | 48px | Existing action height / generous separation |
| 3xl | 64px | Existing desktop header |

Use semantic aliases/utilities consistent with Phase 6; no feature-level raw geometry literals. Inherited exceptions: 40px gutter, 56px mobile header, 256px sidebar, theme radii, border/focus widths and brand geometry. New width constraints and breakpoints above are layout rules, not spacing-scale additions. Editor minimum block size is 256px, matching Phase 6, through the existing form geometry pattern; textareas remain vertically resizable. Modal width follows the inherited confirm-dialog pattern and fits viewport gutters; long confirmation content scrolls within the dialog without obscuring its heading or actions.

## Typography

Reuse the four Phase 6 sizes per theme, weights 400 and 500 only, current `--lms-*` aliases and package font/tracking roles.

| Role | EdBright size / leading | BProton size / leading | Weight/family |
| --- | --- | --- | --- |
| Metadata/navigation | 14 / 20px | 13 / 20px | Sans, 400 metadata / 500 navigation |
| Body/editor/control | 16 / 24px body; 14 / 20px action | 14 / 20px | Sans, 400 body / 500 action |
| Section title/score | 20 / 28px | 20 / 28px | Sans 500 |
| Page title | 28 / 32px | 28 / 32px | EdBright system sans 500; BProton display 400 |

EdBright uses the adopted system sans; BProton uses local Plus Jakarta Sans and Instrument Serif through existing family aliases/fallbacks. No font downloads or Linotte reintroduction. Use tabular numerals for points, counts and statistics. Australian English, sentence case, en-AU dates; show viewer time zone for timestamps (UTC when unavailable). Keep server timestamps distinct from local edits; never label a request time “Saved”.

## Color

Composition: 60% background/reading surfaces, 30% neutral grouping/navigation, at most 10% emphasis. Same semantics in both themes, with BProton's existing dark sidebar only.

| Role | Semantic tokens and rules |
| --- | --- |
| Reading | `--background`, `--surface`, `--foreground`; essential text stays foreground without reduced opacity |
| Grouping | `--surface-muted`, `--border`, `--border-strong`; borders organize sections, no full rubric grid or zebra stripes |
| Primary action | `--primary` / `--primary-foreground`; inherited control states; one primary action per group |
| Links | `--text-link` and `--text-link-decoration`, underlined at rest |
| Focus/selection | `--ring`, `--input`, foreground outline/native radio indicator when the pale border alone is insufficient |
| Status | `--info`, `--success`, `--warning`, `--destructive` with respective bg/border tokens, always accompanied by a word and symbol |
| Destructive confirmation | Existing destructive button pairing `--destructive-solid` / `--destructive-foreground` only for confirmed Reset marking; errors use destructive status pairing |

Accent is reserved for current navigation marker, underlined contextual links, focus indication, selected tier indicator and the single primary action (Save marking while dirty, Review and publish when acknowledged and eligible, Publish marking inside confirmation). Request/adopt/refresh/preview navigation remain neutral. Status colours have semantic meaning only. Marks always include numbers and units, never grade colour bands. Suggested tiers carry “Suggested”; selected tiers carry radio state and “Selected”, not competing coloured fills.

Ordinary text must meet 4.5:1; essential graphics, control boundaries, selected states and focus indicators must meet 3:1 against adjacent surfaces in both themes on composed screens. Preserve visible focus and native indicators in forced colours; do not rely on box shadow or fill. Existing token measurements do not prove these new screens conform. Use an existing passing semantic pairing if a composition fails; unresolved contrast blocks release rather than authorizing token changes.

## Marking queue — TUT-01

Default scope is submitted, unreleased writing in explicitly tutored classes, with complete current parent/membership checks before server count/page. Heading “Awaiting publish” includes saved-but-unpublished marking. Do not invent an AI-pending, overdue, draft or unreviewed category. Optional Class selector offers only authorized linked classes, plus “All tutored classes”; hide the selector when there is only one class and state that class if supplied. A Tutor without enrolment can use this journey.

Count labels map exactly: Submitted = submitted; Awaiting publish = unreleased; Published = released (published and releasedAt). They describe full scoped aggregates, never current page length. Counts are not filters or clickable promises of unsupported lists. Rows show only available Student summary, homework title, submitted date, textual saved/release state if provided, and “Open marking for {student}: {homework}”. Do not infer workflow state from the mere presence of an AI draft or invent a holder/assignment model.

Use bounded server paging, default 25 and maximum 100; only expose declared page/pageSize and classId. No search, arbitrary sort, homework/release/status query parameter until approved. Preserve deterministic server order; class changes reset page to 1, latest selection wins, older responses cannot replace newer scope. Label results with actual returned total only once approved queue semantics supply it. Previous results may remain on a same-scope transient retry with “Previous results — refresh failed”; do not leave foreign-scope rows under a newly selected class label. Loading a new scope masks old rows until admitted data arrives.

G7-01 is a hard implementation gate: do not ship a fake queue by post-filtering mixed list pages, scanning all pages or widening Student/Tutor union records. Until the approved opt-in Tutor queue exists, render Q02 below instead of an empty queue. Counts may independently render when authorized; their successful load does not imply list readiness. No new published-work browser is specified.

## Submission workspace — TUT-02 and TUT-04

### Reading and reviewed fields

Read detail through the typed service. Verify current Tutor projection and action capabilities; owner-first Student projection never gains marking controls, suggestions or a local projection upgrade. Display submitted essay safely with paragraph breaks, immutable and selectable; a correction editor does not edit submissionText. Reuse vetted mathematical/content/media renderers for prompt content only where supported. Missing essential prompt/criteria/media is a visible prerequisite error, not a blank card that appears ready to publish.

“Feedback for Student” and “Corrected writing for Student” are always labelled reviewed textareas. Help says they become visible after publish. Each has a character counter “{n} of 100,000 characters”; validate both locally and at the server, keep over-limit pasted content for correction and block invalid save. No rich-text/HTML editor, correction-diff package or source “edit original” toggle. Blank reviewed fields remain permissible where the save contract permits them; do not invent a mandatory feedback rule. Count updates visually without keystroke announcements.

Each criterion is one fieldset with its full name/description as legend/context. Tier radios carry descriptor and “{n} points”, one selection per criterion; arrow keys move among tiers and Tab moves between groups. Desktop can arrange options within the pane as space permits; narrow layouts use vertical options with complete descriptions. Native checked state, visible Selected text and boundary identify selection in forced colours. Keep AI recommendation separate until adopted. Do not preselect the lowest tier or treat no selection as zero.

“Final score: {sum} points” is a read-only output derived outside JSX from exactly one existing tier per criterion; zero is valid. If incomplete: “Subtotal: {sum} points · {selected} of {total} criteria selected”; no final mark yet. All criteria exactly once, known criterion IDs and existing tier points, integer non-negative sum; no percentage conversion, arbitrary score override or invented maximum. Save incomplete rubric only if accepted by the existing endpoint; Publish stays blocked with named missing criteria. Missing/invalid tier definitions block valid rubric completion; do not fabricate tiers.

### Persistence and unsaved-edit protection

Explicit Save marking is the only persistence boundary. Maintain a last-acknowledged server snapshot/revision, a separate local draft, and a local edit sequence. Immediately after any textarea/tier/adoption change show “Editing — changes not saved” and enable Save marking for valid writable data. No debounce autosave or dirty-field overwrite from route revalidation, polls, completion reads, class refresh or background refresh.

Only one mutation per submission is in flight across save, publish, reset and AI request; disable conflicting actions with a visible reason. Save sends a validated snapshot with last acknowledged expectedUpdatedAt. Editors may remain editable during save: capture the submitted edit sequence; acknowledgement updates the base/revision but leaves any newer local edits intact and dirty. Only an acknowledgement matching the current draft yields “Marking saved”. Preserve focused field, selection, scroll position and mounted editor on status updates. No optimistic saved, published or reset claim.

A failed/timeout save retains the draft and permits Retry marking save after reconciliation where outcome is ambiguous. Do not blindly repeat a stale revision. If reread confirms the sent snapshot was saved, accept that base and keep later edits dirty; if changed incompatibly, use conflict recovery. Dirty navigation (including shell links and browser back where interceptable) offers Keep editing / Save marking and leave / Leave without saving. Save-and-leave waits for acknowledged current draft and stops on failure. Before explicit discard, name the lost edits. Install browser beforeunload warning while dirty, and explain it is best effort. No reload-to-recover instruction while dirty.

409 freezes save/publish/reset; keep the local draft and display a conflict panel. “Compare latest marking” fetches admitted server state into a separate read-only comparison, never directly into editors. Show current server release status and reviewed fields/tiers alongside “Your unsaved marking”; keep both selectable. For a still-editable record, Tutor can explicitly Use latest marking (confirmed discard) or Reapply my marking (carry the preserved local values onto the newly acknowledged revision as unsaved edits after reviewing differences). Reapply never saves, publishes or force-overwrites; another 409 repeats reconciliation. If current state is published, reset, scope-denied or structurally changed, disable reapply until eligibility/context is reconciled; published work requires explicit reset. No last-writer-wins, merge-by-effect or automatic retry loop.

On authorization refusal clear protected server essay/prompt/advisory/other-person comparison content, stop polls and all writes. Preserve only the Tutor's local unsaved draft in a read-only recovery area for the current in-memory session; explain it cannot be saved here, allow text selection, offer Copy unsaved marking (user initiated clipboard, selectable fallback). Do not persist it, show a foreign record or imply ongoing access. Owner-first Student responses follow the same refusal to upgrade. Session expiry preserves this recovery draft while masking server content; Sign in again opens a same-origin separate tab with safe return so the original mounted draft survives. On return explicitly reauthorize and compare current revision before resuming writes. Closing/reloading the original tab can lose memory-only edits; no durable-recovery guarantee.

### Publish and reset

Review and publish is available only after the current draft is acknowledged and the persisted rubric/score are complete and consistent. If dirty, show “Save marking before publishing” beside the action. Opening review displays the persisted feedback/correction, every selected tier and final points, with explicit consequence and Keep reviewing / Publish marking. Read-only confirmation must not accidentally preview a newer unsaved draft. Publish uses the acknowledged revision and server transition, waits for acknowledgement, then shows Published with supplied release timestamp/actor if available. Student visibility includes only reviewed released fields; AI drafts stay absent even after publish.

An ambiguous publish response retains the draft and checks authorized detail before retry; a confirmed published state is success, not a second mutation. A failed read keeps “Publish not confirmed” and Check publication status. Do not optimistically remove a queue row or increment counts; on confirmed success refresh authorized queue/counts and release reads. The workspace becomes read-only until reset. AI is optional: failure, absence or running suggestions never requires their adoption or prevents otherwise valid human marking publication; pause polling during publish, then stop and reconcile terminal state. Late job completion cannot alter released work.

Reset marking is available only with current capability and acknowledged revision. Confirmation names clearing reviewed feedback/correction, rubric, score, AI suggestions/link and release; running suggestions are cancelled/fenced. The submitted essay and SUBMITTED state remain. Mention local unsaved marking will also be discarded after successful reset. Keep marking / Reset marking; use destructive emphasis only in confirmation. While pending retain local values; on failure/conflict preserve them. On acknowledgement clear reviewed/advisory local state, mark unreleased, refresh revision, queue/counts and Student release views; stay in the workspace with essay retained. No unpublish shortcut, Student redraft, test reset or deletion semantics.

## Advisory AI suggestions — TUT-03

Separate section “AI suggestions”, under reviewed work, with permanent help “Suggestions are advisory. Review and adopt them before saving. Only publishing releases your marking.” It must never read as part of the Student's essay or the Tutor's saved feedback. Request AI suggestions is explicit, eligible only for submitted, unreleased work with fresh Tutor capability, correct class/parents and valid required context. Navigation, reads, saves and status checks never enqueue. G7-03..G7-07 block enabling successful generation until the request, runner, provider and completion contracts are approved and implemented. The current intentional 503 displays A02; do not invent a successful response envelope, generation identifier or request body here.

| Safe status | Visible presentation and actions |
| --- | --- |
| null / not requested | “No AI suggestions requested.” Request AI suggestions when the approved feature is available; keep all manual marking controls usable |
| request pending | “Requesting AI suggestions…”; no duplicate request, status remains unconfirmed until atomic acknowledgement; an ambiguous response checks latest status before another intent |
| pending | “AI suggestions queued”; quiet status row, Pause updates and Check suggestion status |
| processing | “AI suggestions in progress”; no fabricated percent, ETA, generator subprogress, attempt count or lease detail |
| completed | Reread admitted submission; show feedback, correction and rubric together only after complete valid current suggestions are confirmed. “AI suggestions ready — review before adopting.” No editor replacement |
| cancelled | “AI suggestions cancelled.” Explicit Request AI suggestions only after fresh eligibility; reset-induced null/cleared state never restores cached results |
| failed / dead-letter | “AI suggestions could not be prepared. Your marking has not changed.” Retry AI suggestions is explicit only through approved retry semantics; never expose internal exception/provider data |
| unknown/inconsistent | “Suggestion status unavailable. Check again before requesting new suggestions.” Stop automatic polling and disable adoption/request until safely reconciled; no stale-success inference |

Poll safe latest status every five seconds only while active and the workspace is visible, one request at a time. Pause when hidden, on Pause updates, on action/conflict/session/refusal, and on terminal/null; stop on unmount. Resume updates rechecks authorization/status; no catch-up burst. A status read failure stops automatic checks with Retry suggestion status; no request retry loop. Completed status triggers one safe detail read; late/out-of-order responses must match the current linked intent and local workspace epoch. A reset increments that epoch and clears cached suggestions; obsolete completions/responses are ignored. If current contracts cannot establish result identity, withhold adoption and reconcile rather than guessing. Required future identity/completion guards remain G7-03/G7-07, not browser-created authority.

No partial generator output appears as a ready recommendation. Existing prior suggestions may be retained internally but are hidden from adoption while a newer request is unresolved; the section explains “New suggestions are being prepared.” Reviewed/adopted local fields remain untouched. No worker writes tutor fields, score, markedAt or release; all three outputs validate and commit atomically. Deterministic fixtures, three parallel generators and teaching evaluation belong in the required AI-SPEC; this contract chooses no live provider, key or new settings UI.

Each ready section has its own neutral action: Adopt feedback into editor, Adopt correction into editor, Adopt rubric selections. Feedback replaces only tutorFeedback, correction only tutorCorrection, rubric the complete validated tier set; derived local score then updates immediately. If destination is non-empty/selected, confirmation “Replace your {feedback / correction / rubric selections}?” offers Keep current {field} / Replace with suggestion. Show the replaced value in the comparison before confirming; preserve an in-memory pre-adoption snapshot and Undo adoption until the next change/save to that target. Announce “Suggestion adopted — changes not saved.” Never auto-save, auto-publish or steal focus when suggestions finish; on explicit adoption return focus to the target editor/first rubric group. Errors retain both local marking and the last safely valid suggestion.

## Tutor test preview — TUT-05

Separate preview capability/route, linked only from scoped class/module summaries. Header “Test preview”, supplied test title and “Read-only Tutor preview — no attempt or progress is recorded.” Links View test insights and Return to class only when available. Never reuse a Student attempt token, start action, timer, Submit test control or Student result projection; MODULE tests only, ENTRANCE tests refused without revealing their answer key.

Use Phase 6 safe passage/question grouping, math renderer and protected media. Each question shows actual ordinal, supplied question content/options, correct option(s) with text “Correct answer” and check symbol, and explanation beneath. Options are a semantic read-only list, not disabled fake exam radios. Missing explanation says “No explanation is available for this question.” Unavailable correctness remains “Correct answer unavailable”; do not grade locally or infer correctness. Question links target stable headings; mobile sheet closes on explicit choice and focuses that heading. No authoring/import/assignment/retake/OMR actions.

Missing optional explanation/media metadata is a partial state with successful content retained. Missing required passage/image/alternative blocks that question's usable preview and is named inline; no content invented. Refresh expired private-media delivery through the existing scoped service and preserve question position only if still admitted. Clear denied cached answer keys on refusal/session loss. No background auto-refresh of the question list; a stale version notice offers Refresh test preview. Preview is read-only, so a 409 requires a reread, never a mutation retry.

## Tutor test insights — TUT-05

Header “Test insights”, supplied test title, contextual Return to class / View test preview links. Explain scope: “Evidence from submitted module-test attempts by current Students in this test's linked class.” Do not include global cohorts, former class members or another class's attempts. Use only declared query parameters, not a guessed date/class/subject filter. Score and KP sections load/fail independently after route admission; a scope/authentication denial clears both.

Score summary reads the supplied one-element aggregate array: count labelled “Scored attempts”, meanScore “Mean score (%)”, minScore “Lowest score (%)”, maxScore “Highest score (%)”. Values are already percentages; do not scale again or change weighting. Mean is unweighted and server rounded to two decimals. Count is observations, never “Students” or “all attempts”; zero-point tests/unscored observations are excluded. For count 0, summary values are null and display “No scored attempts yet”, not 0%. For count >0 a null is “Unavailable”; zero displays 0%. Render as a definition list with visible units and scope help, not a distribution/percentile/ranking chart.

KP evidence is an always-visible semantic table: Knowledge point, Correct, Total, Mastery (%). Default server order; no invented proficiency threshold or recommended intervention. Mastery is a ratio 0..1 converted once to displayed whole percent; correct/total stay exact. Help: “Total counts answer–knowledge-point links, including ungraded links. Correct counts links marked correct. This is evidence, not a percentage of Students.” Zero total reads “No answer evidence yet”, never 0% mastery. Empty array shows the KP empty state independently of score summaries.

No curriculum catalogue is supplied by preview/cohort. Missing labels read “Knowledge point 1 — name unavailable”, incremented by displayed row order for distinguishability, with “Knowledge point name unavailable” help; never show an opaque ID as a curriculum name. No inferred strand, level or learner drilldown. A row's local ordinal is not a durable curriculum label. No chart is needed for these aggregate shapes; all numerical evidence is directly readable. A failed section keeps the other intact with section-specific retry. No timed refresh; Refresh test insights explicitly reloads both using latest-request wins and marks retained data as previous while pending.

## Copywriting Contract

Use exact labels below and the action labels in the screen contracts. Dynamic values are escaped validated text. Status and marks always carry words/numbers plus symbols where appropriate; toasts are supplementary to persistent inline state.

| ID | Visible copy | Recovery/actions |
| --- | --- | --- |
| Q01 queue loading | “Loading marking queue…” / counts “Loading submission counts…” | Bounded final-layout skeleton, one polite status, aria-busy on affected section |
| Q02 queue gated | “Marking queue unavailable. You can review submission counts while the queue is unavailable.” | Refresh marking queue / View my classes; never show this as a zero queue |
| Q03 queue empty | “No submissions awaiting publish.” / “Submitted writing for your tutored classes will appear here until it is published.” | Refresh marking queue / View my classes; for selected class: View all tutored classes |
| Q04 no linked classes | “No tutored classes available.” / “Marking becomes available when you are linked to a class.” | View dashboard; no invented link-management action |
| Q05 queue/count error | “The marking queue could not be loaded. Try refreshing it.” / “Submission counts unavailable. Refresh counts to try again.” | Refresh marking queue / Refresh submission counts; keep independent successful section |
| W01 workspace loading | “Loading submission for marking…” | Reading/editor-shaped skeleton, editors unavailable until admitted initial data |
| W02 workspace missing | “Submission unavailable.” / “Return to marking to choose an available submission.” | Return to marking; same copy for missing/refused detail, no existence confirmation |
| W03 blank reviewed fields | “No feedback saved yet.” / “No correction saved yet.” / “Choose one tier for each criterion before publishing.” | Labelled editable fields, Save marking as permitted |
| W04 persistence | “Editing — changes not saved” / “Saving marking…” / “Marking saved” / “Marking not saved. Your edits are still on this page. Try saving again before leaving.” | Save marking / Retry marking save |
| W05 validation | “Keep {feedback / correction} to 100,000 characters or fewer before saving.” / “Choose a tier for {criterion} before publishing.” | Associated inline errors and focused error summary; retain input |
| W06 prerequisite | “Marking context incomplete. The prompt or rubric needed for publishing is unavailable.” | Refresh submission; preserve edits and identify affected section |
| W07 dirty departure | “Leave unsaved marking?” / “Your latest marking has not been saved.” | Keep editing / Save marking and leave / Leave without saving |
| W08 conflict | “This marking changed elsewhere. Your edits are still on this page. Compare the latest marking before continuing.” | Compare latest marking / Use latest marking / Reapply my marking, with eligibility and discard confirmation described above |
| W09 publish review | “Publish marking?” / “Publishing makes this saved feedback, correction, rubric and score visible to the Student.” | Keep reviewing / Publish marking |
| W10 publish progress/outcome | “Publishing marking…” / “Published” / “Publish not confirmed. Check publication status before trying again.” | Check publication status; retry only after reconciliation |
| W11 reset review | “Reset marking?” / “This clears feedback, correction, rubric, score, AI suggestions and publication. Running suggestions are cancelled. Your unsaved marking will be discarded after reset. The Student's essay remains submitted.” | Keep marking / Reset marking |
| W12 reset outcome | “Resetting marking…” / “Marking reset. The essay remains submitted.” / “Marking was not reset. Your edits remain on this page. Check the latest marking before trying again.” | Compare latest marking or Retry reset after safe reconciliation |
| A01 advisory help | “Suggestions are advisory. Review and adopt them before saving. Only publishing releases your marking.” | Request AI suggestions / three specific adopt actions |
| A02 unavailable | “AI suggestions are unavailable. You can continue marking manually.” | Manual editors remain usable; no speculative queued state |
| A03 status error | “Suggestion status could not be checked. Your marking has not changed.” | Retry suggestion status; stop automatic checks |
| A04 replacement | “Replace your {feedback / correction / rubric selections}?” / “This replaces the current editor content. It will not save or publish your marking.” | Keep current {field} / Replace with suggestion |
| A05 adopted | “Suggestion adopted — changes not saved.” | Undo adoption / Save marking |
| T01 preview loading | “Loading test preview…” | Passage/question-shaped skeleton |
| T02 preview empty | “No questions are available in this test preview.” / “Return to your class or refresh this preview.” | Refresh test preview / Return to class |
| T03 preview error | “Test preview could not be loaded. Try refreshing it.” | Refresh test preview / Return to class |
| T04 preview missing/refused | “Test preview unavailable.” / “Return to your classes to choose an available test.” | View my classes; no answer key retained |
| T05 preview partial/media | “This question's required content is unavailable.” / “Media access expired. Refresh this content to continue.” | Retry question content / Refresh media; G7-12 governs required alternatives |
| I01 insights loading | “Loading score statistics…” / “Loading knowledge point evidence…” | Separate skeletons, no fabricated zero values |
| I02 insights empty | “No scored attempts yet.” / “Score statistics appear after eligible scored attempts are submitted.” | Refresh test insights / Return to class |
| I03 KP empty | “No knowledge point evidence yet.” / “Evidence appears when eligible answers are linked to knowledge points.” | Refresh knowledge point evidence; preserve score summary |
| I04 insights error | “Score statistics could not be loaded.” / “Knowledge point evidence could not be loaded.” | Retry score statistics / Retry knowledge point evidence |
| I05 insights missing/refused | “Test insights unavailable.” / “Return to your classes to choose an available test.” | View my classes; clear both sections |
| S01 session expiry | “Your session has ended. Sign in again to continue.” Marking adds “Your unsaved marking is still on this page. Keep this tab open while signing in.” | Sign in again (separate tab, announced) / Copy unsaved marking where present; reauthorize and compare before editing |
| S02 lost access | “You can no longer mark this submission. Your unsaved marking cannot be saved here.” | Copy unsaved marking / Return to marking; clear server content and disable writes |
| S03 stale read | “This view changed. Refresh it to see the latest available information.” | Refresh marking queue / Refresh test preview / Refresh test insights according to route |
| S04 optional absent explanation | “No explanation is available for this question.” | Keep other question content visible |

## P7-21 screen-state matrix

Every cell is a required state, including read-only conflict reconciliation. A refused/missing result must not be presented as a valid empty dataset. Initial authentication expiry shows no protected content; in-page marking expiry follows the draft-retention rules above.

| Screen | Loading | Empty | Populated | Error/partial | Refused | Expired | Conflict/stale |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `/marking` | Q01; independent list/count busy state | Q03 only after admitted true zero; Q04 for verified no linked classes | Actual scoped rows + full counts + bounded paging | Q05 for failed section, preserve same-scope successes; Q02 while G7-01 gated | No rows/counts; neutral “Marking unavailable. Return to your dashboard.” + View dashboard | S01; clear protected rows/counts, reauthorize scope on return | S03; preserve selected class/page intent, reread; clamp an invalid page through server totals, never fake zero |
| `/marking/[submissionId]` | W01; no enabled editor until initial admitted snapshot | W03 for genuinely blank reviewed fields; empty essay is a context fault, missing record W02 | Essay/prompt + editors + criterion radios + derived score + visible persistence/release state | W04/W05/W06; preserve dirty input; advisory failure isolated A02/A03 | W02 for initial refusal; S02 for revoked access, owner-first projection never upgraded | S01; mask server content, retain local draft read-only, separate-tab sign-in then reauthorize | W08 separate comparison, no automatic overwrite; publish/reset ambiguous outcomes W10/W12; action-specific reconciliation |
| `/tests/[testId]/preview` | T01 | T02 after admitted zero questions | Grouped passage/questions, correct answers, explanations; no attempt/timer | T03 global / T05 section; optional explanation S04; successful sections survive | T04 for foreign/entrance/missing/denied test; no answer key leak | S01 for session; T05 for expired media only, scoped refresh without starting an attempt | S03; explicit Refresh test preview, preserve ordinal only if question still exists; 409 triggers read, no writes |
| `/tests/[testId]/insights` | I01 independent sections | I02 score count 0/null; I03 empty KP; neither means unavailable | Actual count/percent summaries + KP evidence table | I04 section retry, successful section retained and previous data labelled when stale | I05, clear both aggregates; no foreign/class-wide leakage | S01; clear data and reload current-class scope after sign-in | S03, refresh both sections; ignore older responses, never merge across scope/version changes or turn missing values into zero |

Status substates for suggestions are independently specified above: not requested, request pending, pending, processing, completed, cancelled, failed/dead-letter, unavailable and inconsistent. A completed job with missing/invalid outputs is a partial/error state with adoption withheld, not ready. Count, list, preview media and insights subrequests never erase a dirty marking form.

## Accessibility, motion and interaction acceptance

WCAG 2.2 AA is required in both themes. The contract is a target, not a claim of tested product conformance. Verify 375×812 and 1440×900 plus intermediate 768/1024/1280 layouts, 200% zoom, 320px reflow, forced colours and reduced motion. Long essays at contract limits, long Student/homework names, many criteria/tiers/questions and missing fields must preserve readable controls and document flow without page-wide horizontal overflow.

- Keyboard reaches every action and tier; radios use standard group arrows, fields have visible labels, legends and associated help/errors. No global shortcuts intercept writing; pointer hover never unlocks an action. Primary touch controls use inherited 48px height; all smaller links/actions satisfy at least 24×24px or equivalent spacing.
- Existing skip link and landmarks remain; headings identify essay, reviewed feedback, correction, rubric, suggestions, score and KP evidence. Dynamic section changes keep focus unless an explicit action calls for movement. Live output never announces whole essays or every keystroke.
- One polite status announces Saving/Saved, suggestion lifecycle and adoption once per transition; failure/refusal/expiry uses a concise alert once. No fake progress or endlessly repeating completion speech. Persistent text remains after toast expiry. aria-busy is scoped, never locks the full page during a status check.
- Dialogs have names, descriptions, focus containment, scrollable content and restored opener focus; destructive/discard dialogs initially focus Keep marking/Keep editing. Escape dismisses an idle dialog without action. During an irreversible pending transition do not imply dismissal cancels it; preserve pending status and reconcile before allowing another mutation. If opener no longer exists after reset/publish, focus the workspace status heading.
- Errors focus a summary after an explicit failed save/publish attempt, with links to invalid fields; background errors do not steal focus. Focus indicators remain visible above sticky shell/optional action row using scroll offsets. Native selection/control outlines survive forced colours.
- Readable tables retain headers/captions; responsive KP/queue rows retain label/value relationships. Numerical zero, null, empty and unavailable have distinct text. Scores and statuses never rely on colour, fill, tooltip or icon alone.
- Use current semantic motion tokens: control feedback `--duration-micro`, optional fade `--duration-fast`, inherited easing. Do not delay local state feedback for animation; no editor remount, layout animation, count roll-up, data entrance choreography or shimmer requirement. Reduced motion makes loading skeletons static, removes movement/smooth scroll and preserves immediate status text; no persistence logic depends on animation events.
- Private content/media reuse Phase 6 delivery and sanitizer paths, no credentials in URLs/props and no unapproved external embeds. Required inaccessible media invokes the existing accessible-alternatives prerequisite (G7-12); real playback/captions remain unverified in this run.

## UI Considerations

The installed local `ui-consideration-probe.cjs` was invoked in memory on nine surfaces. Classification was reviewed explicitly for the unattended run and supplemented with authored element kinds rather than trusting keyword recall: E1 queue/count/filter (list-collection, form, interactive-control); E2 essay/prompt (static-content, media); E3 editors (form, interactive-control); E4 rubric/score (form, list-collection, interactive-control, static-content); E5 transition/conflict controls (form, interactive-control); E6 advisory section (list-collection, interactive-control, static-content); E7 preview (list-collection, static-content, media, nav); E8 insights (list-collection, static-content, interactive-control); E9 shell/return links (nav, interactive-control).

Applicable state considerations resolved: 60 explicit covered element/category pairs, 0 backstop-only, 0 unresolved, 0 unclassified. The following grouped rows apply to every applicable element listed; they specify acceptance truths, not test results. Copy remains in the Copywriting Contract.

| Category | Element(s) | Status | Resolution / Reason |
| --- | --- | --- | --- |
| empty | E1–E8 | ✅ covered | Admitted zero queue/KP/questions uses Q03/I03/T02; count 0/null uses I02; blank reviewed fields W03; missing prompt/media W06/T05; no suggestions uses not-requested state; an empty transition review has no eligible publish and directs back to required fields. Missing/refused is never empty. |
| loading | E1–E9 | ✅ covered | Final-layout skeletons and section busy states cover initial reads; mutations have named pending text and duplicate protection; navigation uses existing shell pending treatment without exposing unadmitted detail or unmounting dirty editors. |
| error | E1–E9 | ✅ covered | Named section retries and safe existing return links remain; failures do not clear dirty local values; server content clears on refusal/expiry; failed navigation retains current page and retryable destination. P7-21 matrix defines every route. |
| populated | E1, E2, E4, E6, E7, E8 | ✅ covered | Authorized queue rows/counts, full essay/prompt, selected criterion tiers/derived points, complete current suggestions, preview answer/explanation groups and exact aggregate tables render as specified, with no invented metadata. |
| partial | E1, E3, E4, E5, E6, E7, E8 | ✅ covered | Queue/count and insight sections fail independently; incomplete reviewed/rubric state may save if accepted but cannot publish; missing/stale confirmation data blocks action; partial AI output cannot be adopted; missing optional explanations retain question content. |
| overflow | E1, E2, E4, E6, E7, E8, E9 | ✅ covered | Rows become labelled mobile blocks, navigation wraps or uses the existing sheet, panes stack, prose wraps and long content expands in document flow; no essay/tier/answer clipping or page-wide horizontal overflow. |
| zero-one-many | E1, E4, E6, E7, E8 | ✅ covered | Zero renders documented empty or prerequisite state, one preserves normal structure without fabricated neighbours, many use approved server paging for queue and document flow for rubric/suggestions/questions/KP; singular/plural labels match actual counts. |
| long-text | E1–E9 | ✅ covered | Full descriptors, long action labels, names and content wrap; textareas retain over-limit input with W05 rather than truncating; dialog content scrolls with actions accessible; long navigation uses descriptive accessible names and no hover-only reveal. |

## Contract and implementation gates

| Gap(s) | Binding UI disposition |
| --- | --- |
| G7-01 | Correct Tutor-only queue mode/filter requires attributable approval and implementation before a real queue replaces Q02. Current counts alone are usable; mixed-list filtering is prohibited. |
| G7-02, G7-08 | Compose Tutor routes/actions and edit/adopt/reconcile workflows from existing typed transport, revisions and reviewed transitions. Owner-first projections and server grant/scope enforcement remain authoritative. |
| G7-03..G7-07 | Successful AI request, shared runner/provider integration and domain completion guard remain approval-dependent. Current 503 stays honest; no new response/field/config contract is approved here. Three-generator validation is atomic; reset/publish/scope loss fence late results. |
| G7-09..G7-10 | Existing scoped MODULE preview/aggregates suffice. No inferred KP names/strands, extra filters or catalogue endpoint; label enrichment is deferred. |
| G7-11 | Workflow, security, deterministic evaluation and concurrency evidence is required later; this document is not execution evidence. |
| G7-12 | Reuse existing private media and math reader; keep the already-open media accessible-alternatives issue visible before UAT, no duplicate gap record or fabricated alternatives. |

## Required later verification

Add automated tests for material workflows, with explicit changed/reached file and test selections under P7-22 and SingleAgentPrompt.md Validation scope. Each future plan must include its standing gate; shared runner/provider changes require unchanged reached CSRM AI tests and remeasured Phase 8 performance budget. Route/spec changes also reach served-operation checks and each application's API check; grants/policies reach the authorization matrix. This run performs documentation checks only, no product suites or external calls.

Required evidence includes both themes at mobile/desktop and real-Strapi Tutor journeys: correct queue full aggregates before page/scope; Tutor without enrolment, enrolled Tutor and owner-first Student view; inactive/revoked/foreign/wrong-application actors; two Students and dual CSRM role; save during continued typing; failed save, ambiguous acknowledgement and repeated 409; departure guard and expiry preserving memory draft; adoption without saving; zero tier/score and incomplete rubric; explicit persisted publish, idempotence, reset and conflict; no pre-release/advisory or post-reset mark in Student API/RSC/stream/DOM. Race evidence must show completion after reset/publish/supersession/lease loss cannot restore suggestions or release work. Test polling pause/hidden-tab/terminal behavior and late responses without dirty editor replacement. Preview creates no attempt/progress and refuses entrance tests; insights verify units, denominators, null/zero and partial failures. Media alternatives and real playback need their existing operator/UAT decision; deterministic fixtures do not prove live teaching quality.

## Registry Safety

| Registry | Blocks used | Safety gate |
| --- | --- | --- |
| Existing local shadcn/ui patterns | Current primitives enumerated above; native/feature compositions only | No third-party registry used or executed; no network, install or new dependency selected |

## Checker Sign-Off

Separate inline review of the completed contract on 2026-11-13; approval is documentary only, not operator approval of any gap or product accessibility evidence.

| Dimension | Verdict | Evidence |
| --- | --- | --- |
| 1 Copywriting | PASS | Specific action labels, route-specific empty/error/recovery copy, explicit publish/reset/adoption/discard confirmations |
| 2 Visuals | PASS | One anchor per screen, reading/editing hierarchy, 1280px pane threshold and labelled mobile order, accessible icon text |
| 3 Color | PASS | 60/30/10 composition, finite accent list, semantic destructive/status pairings, numeric/textual marks in both themes |
| 4 Typography | PASS | Four inherited sizes per theme, 400/500, explicit body leading and family roles |
| 5 Spacing | PASS | Seven inherited scale values, existing foundation exceptions identified, no new ad hoc spacing scale |
| 6 Registry Safety | PASS | Local primitives only; no third-party registry or executable fetched |
| 7 Inventory Provenance | PASS | Reproducible enumeration, count 10, local package/version and inspection date precede inventory |

**Approval:** UI contract approved 2026-11-13. Contract approvals, required AI-SPEC, implementation tests and UAT remain outstanding. Stop after this file; no planning, state updates or additional artifact is authorized by this run.
