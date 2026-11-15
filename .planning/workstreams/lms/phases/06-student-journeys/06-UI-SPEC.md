---
phase: "06"
slug: student-journeys
workstream: lms
status: approved
shadcn_initialized: false
preset: new-york
created: "2026-11-12"
reviewed_at: "2026-11-12"
---

# Phase 6 — Student journeys UI design contract

## Scope and authority

Audience: Students. The experience is clean, calm and encouraging: the next learning action is obvious, changes are immediately visible, and recovery explains what has and has not been saved. Covers STU-01..STU-09 and all five Phase 6 success criteria. Both build-time themes have identical content, workflow, focus order and state coverage.

Binding inputs: [06-CONTEXT.md](06-CONTEXT.md), especially P6-01..24 and G6-01..05; [Phase 5 UI foundations](../05-apps-lms-shell/05-UI-SPEC.md); fixed D-01..D-30 in `docs/migration/lms/MIGRATION-BRIEF.md`; accepted ADR 0009; current `packages/design-tokens`; `docs/design/csrm-design-direction.md`; current shared specification and JDL. Current Phase 5 completion supersedes its historical proposals: system sans EdBright, four approved contrast replacements and membership endpoint are already implemented. Historical full-suite wording is superseded by P6-23 and `SingleAgentPrompt.md` § Validation scope.

This contract authorizes no shared API, identity, permission, schema, token or model change. Its review approves the design document only. G6 feasibility prerequisites below remain real implementation gates. No Tutor marking workflow, public exam entry, retake, offline completion, persistent browser draft, PDF annotation, read receipt, video completion tracking, extra role or runtime theme picker is added.

## Recorded unattended choices

| ID | Recommended choice selected and reason |
| --- | --- |
| UI6-01 | Reuse Phase 5 shell and current semantic tokens, with no package changes. New learning interactions need composition rather than another visual system. |
| UI6-02 | Plain-text editor, explicit Save draft, confirmation before submission. This matches P6-08..11 and the stored text contract. |
| UI6-03 | One-second serialized full-snapshot test autosave, continuous deadline, acknowledged save before manual submit. Matches persisted-answer grading; no implied atomic final write or pause. |
| UI6-04 | One-question practice with explicit Check answer and server acknowledgment before advancement. The source's whole-paper practice is superseded by P6-17. |
| UI6-05 | Simple semantic SVG/HTML charts with always-available tables; native accessible video controls behind the provider interface. No chart or player dependency is presumed necessary. PDF rendering and safe mathematical rendering require focused dependency assessment. |
| UI6-06 | One-column mobile reading; question navigator in a separate modal sheet; desktop prompt/question panels beside context. Keeps passage and focus visible. |
| UI6-07 | Missing KP names read “Knowledge point name unavailable”, with real correct/total evidence. Opaque identifiers and fabricated curriculum labels are never Student-facing fallbacks. |
| UI6-08 | Inspect and review inline in separate authoring/checking passes; no interaction waits. Write only this specification and its check record, then stop. No planning, state/config edits, commit or push. |

No Phase 6 RESEARCH exists. Stack choices are constrained by installed packages and the context. Read-only source references are under `$LMS_SOURCE/apps/web/src/components`: `homework/WritingHomeworkViewer.tsx`, `online-test/OnlineTestPlayer.tsx`, `QuestionSetPractice.tsx`, `KpMasteryDashboard.tsx`, `viewers/pdf/PDFToolbar.tsx` and `viewers/video/`. Retain prompt/editor, grouping, answered navigation, evidence bars and viewer intent; discard source localStorage essays, pause/heartbeat/lease semantics, iframe assumptions and raw palettes. Source files remain read-only; source implementations are not authority for target security or persistence.

## Design System

| Property | Contract |
| --- | --- |
| Foundation | Existing manual shadcn/ui new-york patterns, Radix, Tailwind v4, strict TypeScript, Next App Router |
| Themes | `IDAMBOX_LMS_THEME=edbright|bproton` at build time, default `edbright`; existing root `data-theme`; no runtime switch or dark mode |
| Colours and geometry | `@idambox/design-tokens` theme CSS and semantic mapping only; reuse Phase 5 application geometry/type aliases; no literal colours, raw palettes, feature-level brand overrides or new shared tokens |
| Rendering | Server Components and typed server services; small editor/player/practice/chart/viewer islands; validated server actions; Strapi retains authorization |
| Icons | Existing Lucide: FilePenLine writing, ListChecks tests, BookOpen practice/materials, ChartNoAxesCombined progress, Play recording/video, Megaphone announcements; 16px actions, 20px state symbols |
| Status symbols | CheckCircle2 saved/correct, CircleDot current, Circle unanswered, TriangleAlert unsaved/time warning, CircleAlert error/refusal, Info neutral; decorative icon hidden when adjacent words suffice |
| Dependency rule | Use installed/native capabilities first. No registry executable, package installation or product change in this run. A future PDF renderer or math renderer needs a concrete reason, safe-content assessment and scoped tests. |

### Component inventory

Enumerated by `python3 -c 'from pathlib import Path; a=sorted(p.stem for p in Path("apps/lms/src/components/ui").glob("*.tsx") if not p.stem.endswith(".test")); print(len(a)); print(", ".join(a))'` — 9 components — `@idambox/lms@0.1.0` local component source — 2026-11-12.

Enumeration: alert, breadcrumb, button, card, dropdown-menu, pagination, separator, sheet, skeleton. These are local primitives, not a closed allowlist. Existing shell controls remain. Future locally owned shadcn patterns should supply Dialog/AlertDialog, Textarea, Label, RadioGroup, Checkbox and Table where required; they are intended additions, not installed inventory. Prefer semantic form/fieldset/legend, links, lists, definition lists, table and native video before custom primitives. Do not import CSRM feature modules or the dropped source UI package.

## Layout and responsive contract

Inherit shell: desktop ≥768px has a 256px sidebar and 64px header; mobile has a 56px header and existing modal menu. Content max-width `--container-max` (72rem); 16px mobile gutter, 24px from 640px, `--gutter-md` (40px) from 1024px. At 375×812 content is 343px wide. At 1440×900 the workspace is 1184px, with 1104px usable content between gutters. At 320px content is 288px. Use minmax(0,1fr), min-width:0 and wrapping throughout.

Common navigation order as implemented capabilities become available: Dashboard, My Classes, Homework, Online tests, Practice, Progress, Profile. Require effective operation and confirmed Student enrolment for Student entries. Failed membership is not no enrolment. Class/module detail launches contextual content and targeted announcements; retain validated parent links for return navigation. Never infer authorization from a visible link. Detail pages select their parent navigation; exactly one current entry.

| Surface / requirement | Focal point and 375px layout | 1440px composition |
| --- | --- | --- |
| Homework list `/homework` STU-01 | Heading then single-column rows: title, class, due date if supplied, factual status, Open homework link; next useful item is anchor | One reading list, no decorative hero; metadata may share a wrapping row |
| Homework detail `/homework/[homeworkId]` STU-01/02 | Prompt before editor; criteria disclosure before labelled text area; save status immediately above actions; separate submitted-history links if supplied | Prompt/criteria and editor in equal minmax columns, 24px gap; editor is primary anchor; DOM order remains prompt then editor |
| Submission `/submissions/[submissionId]` STU-03 | Read-only writing then release notice or released score, feedback, corrections, rubric | Writing and released feedback in equal columns; released score at body/section size, never an oversized celebratory tile |
| Assigned tests `/tests`, intro `/tests/[testId]` STU-04 | Bounded list then intro: title, provided instructions, duration, question count, continuous-time explanation, Start test / Resume test | Single list/intro panel; primary action is anchor; viewing creates nothing |
| Active player STU-04 | Question heading, timer/save strip in normal flow, Questions button, passage, choices, Previous question / Next question, Review and submit; no fixed footer over software keyboard | Main question/passage minmax column plus 256px question navigator, 24px gap; timer at top; one current question |
| Result `/tests/[testId]/result` STU-05 | Submission acknowledgment, server score, available counts and Review answers; Add to practice secondary | Summary followed by concise sections; score and result title form anchor; no ranking/leaderboard |
| Analysis `/tests/[testId]/analysis` STU-05 | Question, own answer, server correct answer, result words/symbol, explanation; jump navigation sheet | Question review plus 256px navigator; same grouping as player, read-only |
| Practice `/practice`, `/practice/[subjectId]` STU-06 | Subjects from owned sets; due question/choices then Check answer, acknowledged feedback then Next question; completion summary replaces question | Reading column, max 48rem; question is anchor; no timer, test leaderboard or whole-paper submit |
| Progress `/progress` STU-07 | Filters stack; real subject statistics, trend, then equivalent table; metric values remain body/section sizes | Filters wrap inline; summary then full-width trend/table, no dense dashboard grid |
| Mastery `/progress/mastery` STU-07 | Knowledge point names wrap above evidence bars; percent and correct/total always visible; full data table follows | Label/evidence column plus aligned bar column; full table; mastery evidence is anchor |
| PDF `/materials/[materialId]` STU-08 | Title/metadata, wrapping page/zoom toolbar, current page in viewport, accessible alternative/fallback below | Same order, wider page canvas/text layer; fit-width default; no annotation rail |
| Recording `/recordings/[recordingId]`, homework video `/homework-videos/[videoId]` STU-08 | Distinct resource title/class context, full-width player, captions/transcript availability then description; no autoplay | Player max-width 48rem, centred in reading area; distinct service/resource handling |
| Announcements in class and `/announcements/[announcementId]` STU-09 | Bounded title/date list, detail heading and safe body; reading text is anchor | One reading column max 48rem; no notification bell, unread badge or receipt controls |

All panels have 24px padding at desktop and 16px at mobile; 24px between related panels, 32px between sections. Lists use neutral surfaces, 16px row padding, 8px internal gaps, no nested links/buttons. One item keeps normal row width; many items paginate at documented 25/default and 100/maximum; use supported filters only, no scanning all pages. Tables use wrapping cells; at mobile use stacked labelled rows where sensible, otherwise an explicitly named horizontal-scroll region contained within the panel. The page itself never scrolls horizontally. Long question text, prompt, class names and button labels grow vertically; preserve complete essential content.

Question sheet at mobile uses existing width min(320px, viewport minus 32px), 288px at 375; close and focus return match shell. Number controls have a visible question number plus status word/symbol, accessible name “Question 4, answered, current” as applicable; use a list of buttons, not tabs. Do not announce correctness in an active test. On jump or Next, focus the question heading and keep passage heading/context associated. Sheet closes before heading focus moves. No dual modal navigation layers.

## Spacing Scale

| Scale | Value | Application |
| --- | ---: | --- |
| xs | 4px | Symbol/text separation |
| sm | 8px | Control groups and metadata |
| md | 16px | Mobile panel padding and list rows |
| lg | 24px | Panel gaps, desktop panel padding, title gap |
| xl | 32px | Section gaps and desktop block padding |
| 2xl | 48px | Existing EdBright action height / generous separation |
| 3xl | 64px | Existing desktop header geometry |

Inherited geometry exceptions: 40px desktop gutter from `--gutter-md`, 56px mobile header, 256px sidebar, border/focus widths, existing theme radii and brand-lockup geometry. These are Phase 5 foundations, not new spacing values. Chart dimensions use existing `--chart-plot-height` (10rem), `--chart-bar-thickness` (0.5rem), `--chart-column-max-width` (2.5rem). `--chart-bar-min-length` is visual geometry only: never draw a nonzero bar for zero evidence. Width constraints, breakpoints, type sizes and line heights are not spacing-scale additions.

## Typography

Four sizes per theme and two weights, 400/500, inherited unchanged. Reuse `--lms-*` type aliases and package family/tracking roles; no additional microtext scale in timers, charts, legends or marks.

| Role | EdBright size / leading | BProton size / leading | Family / weight |
| --- | --- | --- | --- |
| Metadata, navigation, chart labels | 14 / 20px | 13 / 20px | Sans, 400 metadata / 500 navigation |
| Body and controls | 16 / 24px body; 14 / 20px actions | 14 / 20px | Sans, 400 body / 500 actions |
| Section title and score | 20 / 28px | 20 / 28px | Sans 500 |
| Page title | 28 / 32px | 28 / 32px | EdBright sans 500; BProton display 400 |

EdBright uses the existing system sans stack. BProton uses local Plus Jakarta Sans UI and Instrument Serif page titles through package family aliases and inherited fallbacks. No remote fonts. Numerals in timer/counts use tabular figures at body size. Body tracking 0; action/section/title tracking uses existing roles. Sentence case, Australian English. One h1, sequential headings; no semantic heading chosen for size. Dates en-AU, timestamps show viewer time zone (UTC if unavailable); date-filter help identifies the query's actual zone and boundaries, never guesses a server convention.

## Color

Composition target: 60% background/reading surfaces, 30% grouping/navigation, at most 10% emphasis. EdBright remains light, green and friendly; BProton retains warm paper, ink actions and the shell's sole dark sidebar. Identical semantics across themes.

| Role | Semantic contract |
| --- | --- |
| Reading | `--background`, `--surface`, `--foreground`; required metadata uses foreground, no text-opacity reduction |
| Grouping | `--surface-muted`, `--border`; borders group rather than solely identify controls |
| Primary | `--primary` / `--primary-foreground`, inherited hover/active; one primary action per action group |
| Links | `--text-link` and decoration tokens, underlined at rest |
| Focus/control | `--ring`, `--input`, `--border-strong`; essential control edge/selected state also uses a foreground outline or visible native indicator where a pale input border cannot supply contrast |
| Status | Paired `--info`/`--info-bg`/`--info-border`, success, warning and destructive equivalents, always with words/symbols |
| Charts | `--chart-1`, `--chart-2`, `--chart-grid` for fill/grouping only; essential outlines, data labels, point shapes and patterns use `--foreground` on `--surface` |

Accent reserved for current navigation marker, underlined journey links, focus indication, the current question marker and the single primary learning action (Save draft, Submit writing, Start/Resume test, Review and submit, Submit test, Check answer, Next question or Apply filters as appropriate). Secondary navigation/retry/viewer controls remain neutral. Status colours express meaning only; no subject palettes, coloured grade bands or warning countdown animation. Submission is irreversible for Student editing, but is not deletion: confirmation is essential; ordinary primary styling remains, with warning words. Destructive tokens are reserved for actual error/critical states, not decoration.

Do not assume shared chart fills meet essential graphics contrast. Foreground strokes, distinct point shapes/dash patterns and visible exact-value labels carry the information independently of fill. Score trend has one real score series; no invented comparison/target series. Chart grid is decorative. Essential text ≥4.5:1; essential graphics/focus/control state ≥3:1 against adjacent surfaces, checked on actual composed views in both themes with no contrast exclusions. Existing Phase 5 token measurements are provenance, not new feature contrast evidence. No shared-token change is proposed; a failing combination must use an existing passing semantic pairing or block that feature's release.

## Writing editor and released feedback

Use a labelled multiline textarea “Your writing”, prompt/available criteria and count “{n} words · {n} of 100,000 characters”. Word count is advisory, derived outside JSX; the contract limit is characters, validated on the server too. No invented minimum/word target. Count updates visually on every edit without live-announcing each keystroke. Preserve paragraph breaks. Minimum editor height 256px, grows vertically and remains resizable; no horizontal text scroll. At mobile the prompt precedes the editor; optional criteria disclosure preserves contents and reading order. Safe images use approved private delivery with alternative text; failed essential prompt media prevents submission until content is usable.

Open existing own drafts without creating a submission. First explicit save creates; retain its returned id. Editing → Saving → Draft saved only on acknowledgment; Save failed retains text and retry. Status lives directly beside actions, persistent after toasts dismiss, with polite announcements. A local revision newer than an acknowledgment remains Editing. Disable duplicate create and overlapping save/submit; reconcile an ambiguous creation using scoped data before another creation. No persistent browser copy. Visible help: “Save your draft before leaving. Unsaved edits may be lost if you reload or your session ends.” Browser unload warning is best effort, not a recovery promise.

Submit writing opens a titled confirmation with editing consequence; save latest text first, then dedicated submit transition. Failure never claims submission; an ambiguous writing outcome uses C37 and reconciles the own submission before retry. Blank or whitespace-only writing receives “Write your response before submitting.” without inventing a minimum word count. Submitted text is read-only with acknowledged timestamp if provided. Before release render only own writing and feedback-unavailable notice: no mark placeholder, hidden feedback, preloaded advisory fields or inferred marking status. After release show only authorized reviewed correction/feedback/rubric, finalScore and releasedAt. Score 0 is valid; null means unavailable. Do not invent a maximum score if absent. Refresh/revisit reauthorizes; reset/revocation removes stale marks. No polling, advisory drafts or Student publish control.

## Online-test player state contract

| Transition | Visible behaviour and persistence truth |
| --- | --- |
| Intro → start/resume | Explain that leaving does not pause time. Explicit start operation only; disable repeat Start while pending. Resume owned IN_PROGRESS; submitted attempts go to result; no retake. |
| Selection change | Show selection and “Unsaved changes” immediately. Radios for single choice, checkboxes for multiple; legend names question and selection rule. No correctness shown. |
| Autosave | Debounce one second; one request in flight, coalesce newer full snapshots, including cleared selections. Show Saving answers; only acknowledgment of current revision gives All answers saved. Earlier acknowledgment never overwrites local state. |
| Navigation | Keep selections in memory, flush when feasible without overlapping writes; navigation remains available on failure and displays unsaved warning persistently. Never treat a changed question as proof of saving. |
| Save failure/offline | Keep choices and continuous timer; “Answers not saved. Your latest choices are still on this page. Retry saving before leaving.” Retry same desired snapshot; bounded retries (at most three automatic retries with 1/2/4-second delays while time remains), then explicit Retry saving. No offline submit promise. |
| Review and submit | Confirmation shows total/answered/unanswered from actual local snapshot, with unanswered question links. Keep editing returns to question; Submit test cancels debounce, flushes latest snapshot, waits for acknowledgment, then submits persisted answers. Failed flush keeps player recoverable. |
| Submitting | Freeze duplicate mutations, show Submitting test, retain state; do not navigate on timeout. Reconcile existing attempt/result before any retry. Server result is sole success evidence. |
| Deadline expiry | Recompute from startedAt, supplied duration and persisted elapsed semantics after visibility/resume. Freeze editing, cancel pending debounce, attempt submission of last accepted answers. If latest changes were not acknowledged, explicitly warn; a rejected late save cannot extend time. |
| Uncertain outcome | “We could not confirm submission. Check your test result before trying again.” Check test result reconciles; never auto-start another attempt. |
| Completed | Replace player with server-owned result link/route; invalidate attempt state. Result and analysis never locally grade or expose an answer key before submission. |

Visible timer “Time remaining: mm:ss”, hours when needed. Clamp display at zero; do not treat display expiry as successful submission. No pause entitlement, Save and quit, lease/heartbeat, extra time or automatic retake. The existing API lacks authoritative clock synchronization; document device-clock uncertainty and reconcile on authorized reads without claiming an exact server-time display. Additional deadline/clock contract work requires approval under G6-03.

Announce warnings once at 5 minutes and 1 minute when those thresholds are crossed; if starting below a threshold, announce only the nearest relevant warning. Expiry announces once using an assertive alert. Seconds update visually with no live timer region. Timer/save row wraps naturally at mobile; no sticky element covers question choices, focused controls or virtual keyboard. Question answer status uses “Answered”, “Unanswered”, “Current” and count; correctness only in submitted analysis.

Result shows server score as supplied with its correct unit; available answered/correct/total counts, not inferred marks. Analysis shows own answer and authorized correct answer/explanation, labelled Correct / Incorrect / Unanswered with symbols; missing explanation says “No explanation is available for this question.” Preserve question/passages/media grouping. Add to practice is explicit and idempotent, disabled while pending; never materialize on GET. Absence from a list page is not an unavailable-test verdict: G6-04 applies to intro, resume and analysis deep links.

## Practice and progress contracts

Practice uses authorized subjects and server-ordered due items. No due items is a positive resting state, not zero mastery. Display “Question {n} of {total}” only when the response supports a total; otherwise show current ordinal without a made-up denominator. Check answer requires the question's permitted selection count; in-flight shows Checking answer and disables duplicate writes. Only acknowledged correctness reveals feedback and enables Next question. Retry uses identical requestId/body; a deliberately new attempt gets a new id. Failure retains selection and position. Session completion counts only acknowledged answers; no browser-computed mastery or invented streak. “Return to practice” returns to subjects; no forced celebratory motion.

Progress defaults to unfiltered own history. Offer subjectId/levelId/from/to only where authorized metadata exists; never derive a complete catalogue from a partial page. Label every control; Apply filters validates date order and zone semantics with associated inline error, preserves previous results on failure and marks them as previous. Clear filters restores unfiltered history. Filter requests replace chart/table together; out-of-order responses cannot replace newer data. Unknown filter metadata shows a notice and unavailable selector rather than a fake option.

Score trend: x is actual attempt date in declared viewer zone; y is percentage 0–100, scores already normalized. One data point renders a point, no fictitious connecting segment; many are chronological with legible tick reduction and a full table. Null scores remain missing with gaps, never zero. Subject statistics show only returned aggregates and denominators. No fabricated KPI, streak, cohort comparison or unfiltered total inferred from a page. Partial endpoint failure keeps successful sections and retries only failed sections.

KP mastery: display returned ratio ×100 once, round display to a whole percent, preserve exact correct/total evidence. Use 0–100% axis/track and name plus “{correct} correct of {total} answers”. Zero total reads “No answer evidence yet”, no fabricated 0% mastery. Missing names use UI6-07, disambiguated by row order “Knowledge point 1 — name unavailable” if necessary, never internal ids. Do not infer the total curriculum or “mastered” threshold. Sorting is an explicit view choice (default response order; optional labelled mastery sort), not an inferred remedial prescription.

Charts: SVG has title/description and is non-interactive when the table supplies all values; no hundreds of focusable marks. If a value tooltip is added, matching focus and pointer behaviour, Escape dismissal and persistent availability through table are mandatory. Trend table columns: attempt/date, subject if supplied, score (%). Mastery table: knowledge point, correct, total, mastery (% or No evidence). Data table remains rendered and discoverable beside/below chart; at mobile labelled rows preserve header associations. Do not depend on hover, animation, fill colour or SVG alone. Plot height uses `--chart-plot-height`; bars use shared geometry and foreground outline. No entrance animation or fake loading line.

## PDF, media and announcements

PDF admission is G6-01-gated. Do not send a bearer token in props/URLs or pass a protected downloadUrl directly to unauthenticated browser requests. Once approved delivery exists, fit-width page is initial view; page controls Previous page, Next page, “Page” input and Go to page validate integer 1..N with known page count. Zoom controls Zoom out, Zoom in, Fit page width; 100% initial nominal scale, 25-percentage-point steps bounded 50–200%, with fit width overriding nominal scale. Input reports page/zoom changes politely, never reading a whole page on every zoom. First/last controls are visibly disabled with accessible state. Toolbar wraps to separate page and zoom rows at 375px. An enlarged page may pan in a named document viewport; surrounding UI still reflows.

PDF canvas alone is insufficient: preserve accessible text layer/tagged reading order or provide a verified equivalent accessible document. Open PDF / Download PDF appears only with a genuinely authorized delivery fallback, with new-window behaviour announced if used. A scan without accessible text/equivalent is an accessibility prerequisite failure: explain and offer Return to class and tutor-contact guidance without pretending that an inaccessible download solves it. Page render failure preserves metadata/controls and offers Retry page; corrupt/unsupported file offers a permitted fallback if available. No print restriction, watermark or saved annotation controls.

Recordings and homework videos retain separate services and routes. Consume scoped allowlisted progressive playback metadata from the provider interface; do not reconstruct embed URLs. Native video controls support play/pause, seek, volume, fullscreen and captions if supplied; no autoplay or forced loop. Title and safe metadata remain outside the player. Keep native control names and keyboard behaviour; no global shortcut that intercepts typing. Refresh expired playback through its scoped service; return to previous position only when supported, with no completion receipt. During refresh preserve position in memory and stop playback if access is refused. Captions/transcripts and audio-description/equivalent availability must be verified per asset: missing required alternatives block accessible release and receive the media accessibility copy below, never invented captions or a false conformance claim.

Announcements remain targeted and date-filtered by Strapi. Show title, provided date/class and body; missing dates are omitted with no invented timestamp. Safe text is default; retained structured/math content requires reviewed sanitizer/renderer and semantic styles. External links have meaningful names and safe URL protocols. Essential protected images need alternative text/approved delivery. Attachment/media failure is an inline partial state; never silently omit learning instructions. No read/unread or notification persistence.

## Copywriting Contract

Use the exact action labels below. Dynamic values are escaped text from validated models; never expose transport details, identifiers, provider credentials or another Student's record. Encourage through clear next steps, not praise based on marks.

| ID / state | Heading or visible copy | Recovery / actions |
| --- | --- | --- |
| C01 Loading | “Loading {homework / test / result / practice / progress / material / recording / homework video / announcement}…” | Neutral bounded skeleton in the final layout; one polite status, section aria-busy; no empty message or action that creates a record |
| C02 Valid empty homework | “You have no writing homework yet.” / “Your class homework will appear here when it is available.” | View my classes |
| C03 Valid empty tests | “You have no assigned tests yet.” / “Tests will appear here when they are assigned to your class.” | View my classes |
| C04 Empty contextual content | “No {materials / recordings / homework videos / announcements} are available for this class yet.” | Return to class; keep class context |
| C05 Empty writing | “Start your writing here. Save a draft when you are ready.” | Your writing label; Save draft / Submit writing; blank/invalid submission gets inline validation, no silent mutation |
| C06 Writing persistence | “Editing — changes not saved” / “Saving draft…” / “Draft saved” / “Draft not saved. Your writing is still on this page. Try saving again before leaving.” | Save draft / Retry draft save; no false saved timestamp |
| C07 Character validation | “Keep your writing to 100,000 characters or fewer before saving.” | Associate with Your writing; preserve full text for correction, focus error summary on failed submit |
| C08 Confirm writing | “Submit your writing?” / “Your latest writing will be saved and submitted. You will not be able to edit it afterwards.” | Keep writing / Submit writing |
| C09 Submitted/unreleased | “Writing submitted” / “Feedback is not available yet. Return here after your tutor releases it.” | View homework / Refresh feedback; no numerical placeholder |
| C10 Released partial | “Score not available” or “No feedback was included with this release.” only for genuinely missing released fields | Refresh feedback; preserve available writing/feedback; zero displays as 0 |
| C11 Test start | “Once you start, time continues even if you leave or reload this page.” | Start test / Resume test / View test result as server state permits |
| C12 Test save | “Unsaved changes” / “Saving answers…” / “All answers saved” / failure copy from player contract | Retry saving |
| C13 Confirm test | “Submit your test?” / “You have answered {a} of {n} questions. {u} questions are unanswered. Submitting ends this attempt.” | Keep answering / Submit test; singular/plural correct; omit unanswered sentence at zero |
| C14 Expired | “Time is up. Editing has stopped. We are submitting your saved answers.” | If needed: “Your latest changes were not saved and may not be included.” Then acknowledged result or C15 |
| C15 Submit uncertain/failed | “We could not confirm submission. Check your test result before trying again.” | Check test result / Retry submission only after reconciliation permits it |
| C16 Practice empty | “No practice is due for this subject.” / “Return later, or choose another subject.” | Choose another subject |
| C17 Practice no subjects | “Practice is not available yet.” / “Submit an assigned test, then add its questions to practice when that option is available.” | View online tests |
| C18 Practice answer/completion | “Choose an answer before checking.” / “Checking answer…” / “Correct” / “Incorrect” / “Practice complete — {n} answers recorded.” | Check answer / Next question / Return to practice; failure: “Your answer was not recorded. Retry this answer before continuing.” / Retry answer |
| C19 Practice materialization | “Questions added to practice.” | View practice; failure: “We could not add these questions. Try adding them again.” / Retry adding to practice |
| C20 Progress empty | “Your progress starts with your first recorded answer.” | View online tests / View practice |
| C21 Filter empty/invalid | “No recorded answers match these filters.” / “Choose an end date on or after the start date.” | Clear filters / Apply filters; existing results stay marked while correcting invalid filters |
| C22 KP empty/partial | “No knowledge point evidence yet.” / “Knowledge point name unavailable” / “No answer evidence yet” | View practice; keep real correct/total where present |
| C23 Section error | “We could not load your {resource}. Try loading it again.” | Retry {resource}; preserve successful sibling sections and current unsaved work |
| C24 Refused or inaccessible record | “This {resource} is not available to you.” / “Return to your classes to view work you can access.” | View my classes; same safe message for foreign or missing private detail, no title/owner leak |
| C25 Membership failure | “We could not check your class access.” | Retry class access; no false no-enrolment message |
| C26 No enrolment | “You are not enrolled in a class yet.” / “Your learning work will appear after enrolment.” | View profile; no register/extra-role workflow |
| C27 Session ended | “Your session has ended. Sign in again to continue. Unsaved changes may be lost.” | Sign in again with validated safe return; no blind write replay |
| C28 Rate limited | “Please wait before trying again.” Include retry time only when supplied. | Relevant retry disabled until supplied interval; no tight retry loop |
| C29 Service unavailable | “Learning services are unavailable right now. Try again shortly.” | Retry {resource} / View my classes; never substitute an empty collection |
| C30 PDF absent/failure | “This material has no PDF available.” / “This PDF page could not be displayed.” | Return to class / Retry page; Open PDF / Download PDF only when approved delivery exists |
| C31 Media absent/failure/expiry | “This {recording / homework video} is not available yet.” / “Playback could not start. Try loading the video again.” / “Playback access has expired.” | Return to class / Retry playback / Refresh playback access respectively |
| C32 Media accessibility | “An accessible version is not available for this {document / video} yet. Ask your tutor for an accessible version.” | Return to class; do not invent a contact link or imply compliance |
| C33 Protected image failure | “This image could not be loaded.” Include safe supplied alt text where available. | Retry image; essential question/prompt image failure blocks dependent answer/submit with explanation |
| C34 Partial announcements | “Some announcement content could not be displayed.” | Retry announcement; keep safe text and context visible |
| C35 Player definition unavailable | “We could not load the questions for this test.” | Return to class / Retry test; do not start with incomplete questions or infer refusal from a partial list |
| C37 Writing submit uncertain | “We could not confirm your writing submission. Check your submission before trying again.” | Check writing submission; retry only after own-state reconciliation permits it |
| C36 Reconnect/re-auth reconciliation | “Checking your saved work…” | Hold mutations, re-read own current state; restore acknowledged draft/attempt, never another person's cached content |

Confirmation dialogs have visible titles/descriptions; Escape means Keep writing/Keep answering, returns focus to trigger, and makes no mutation. Submit buttons become Saving latest writing / Submitting writing or Saving final answers / Submitting test as appropriate. Generic OK, Cancel, Save and Submit are not application action labels. Viewer native labels retain platform accessibility conventions.

## State matrix and accessibility acceptance

Every row below is required in all four cells: EdBright 375×812, EdBright 1440×900, BProton 375×812, BProton 1440×900. Width never changes the persistence, refusal or recovery rule. C01/C23/C24/C27..29 apply to each data-backed surface; refusal always replaces sensitive content and cancels pending mutation affordances. Valid-empty rows require an acknowledged successful response, never caught failure.

| Surface | Loading | Empty | Populated / partial | Error / refused |
| --- | --- | --- | --- | --- |
| Homework list/detail | Row/prompt/editor skeleton; no auto-create | C02/C05 | Zero/one/many rows; missing due/criteria omitted; failed essential media C33 | C23/C24; editor unavailable until authorized prompt/draft load succeeds |
| Writing save/submit | C06 and pending dialog states | C05 and inline required validation | Editing/saved/read-only submitted; released/unreleased C09/C10 | C06/C07/C37 as appropriate; keep unsaved text on recoverable failure; refusal removes sensitive view |
| Assigned test intro | C01, no auto-start | C03 | Start/resume/submitted; missing required definition C35 | C23/C24/C35; no guessed fallback test |
| Active test | Loading question/attempt before ready | Zero questions is unusable definition C35 | Single/multiple choices, cleared choices, long passage, current/answered/unanswered, saving/expiry | C12/C14/C15/C24/C27; timer continues during recoverable failures |
| Result/analysis | Neutral result/review skeleton | No submitted attempt: “Submit this test before viewing its result.” with Resume test only if eligible | Score 0, absent score/explanation, all correct/all incorrect/unanswered; media partial C33 | C23/C24/C35; no pre-submit answer key or local grading |
| Practice | Subject/question skeleton, C18 mutation | C16/C17 | One/many due items, acknowledged result and completion; missing explanation stated | C18/C23/C24; same request replay and position retained |
| Progress/trend | Sized neutral plot and rows, no fake curve | C20/C21 | One/many scores, null gaps, independent section partial failure | C23/C24; failed filter retains previous labelled results |
| KP mastery | Row/bar skeleton | C22 | Missing names, zero evidence, 0/100% values, one/many rows | C23/C24; accessible table survives chart-render failure |
| PDF | Page-sized neutral panel, toolbar known metadata only | C30 | Page 1/last/many; long title; missing accessible content C32 | C30/C32/C24; no unauthorized fallback |
| Recording viewer | Reserved player region, no autoplay | C31 | Playback/paused/buffering/ended; captions/transcript as supplied | C31/C32/C24; refresh through recording service |
| Homework-video viewer | Reserved player region, separate resource title | C31 | Same playback states and alternatives, distinct homework context | C31/C32/C24; refresh through homework-video service |
| Announcement list/detail | Rows/body skeleton | C04 | One/many/long body; omitted optional date, image partial C34 | C23/C24/C33/C34 |
| Shared navigation/dialogs/filters | Existing access skeleton / pending action text | No student membership C26 | Long names, full dialog copy, missing filter labels explained | C25/C27..29; focus/return and safe-return preserved |

WCAG 2.2 AA acceptance is a future implementation requirement, not a claim from this document. Repeat all interactive flows at 320px reflow, 200% zoom/text resize and long-content fixtures; no page horizontal scroll or loss of actions. Text resizing may grow controls. 375px virtual keyboard must not obscure editor actions or current question controls.

Use real labels/fieldset legends, required/invalid descriptions and form error summaries; move focus to error summary after rejected explicit submit, then provide links to fields. Buttons/choices target at least 44×44px on mobile, retaining EdBright 48px controls; BProton inherited desktop controls 36px, always meeting WCAG minimum 24px targets. Radio/checkbox hit area includes the full answer label; selected state has native indicator, visible text/symbol and focus outline. Preserve native keyboard choice navigation; no drag-only interaction.

One main landmark, skip link, current navigation, descriptive page titles and route heading focus as Phase 5. Focus ring 2px with 2px offset using existing ring tokens; forced-colours uses system Highlight and selected borders/labels. Never hide a focused control behind sticky chrome; scroll-margin accounts for shell header. Sheet/dialog traps focus, Escape closes safely and restores trigger. Errors use one appropriate alert, routine persistence one polite status; no repeated screen-reader announcements for every second, character or retry.

Reduced motion removes shimmer, chart interpolation, drawer slide and smooth scrolling; static skeleton/loading text remain. Normal optional control transitions use existing `--duration-fast` / `--ease-standard` only; data changes themselves render immediately, not after animation. No confetti, pulsing timer, automatic carousel or motion-only state. Native video pause remains available. Essential graphics have independent text/table equivalents and captions/transcripts/audio description where required by actual content.

## Implementation prerequisites and authorization

| Gate | Design disposition; condition before dependent implementation/release |
| --- | --- |
| G6-01 | PDF and protected images require proven authenticated bounded delivery retaining Strapi admission, revocation/expiry and safe headers. No direct browser bearer, public uploads or BFF fallback. Accessible PDF alternative and essential image alt/content must also be supplied. |
| G6-02 | Existing development bridge remains fail closed. Real-backend evidence uses isolated supported authentication; stand-in shell results do not prove admission. New authentication contract requires recorded approval naming affected workstreams. |
| G6-03 | This contract deliberately submits accepted answers at expiry and saves before manual submission. No atomic final write, cross-tab lock or synchronized clock is promised. Reconcile after auth/navigation; two-tab conflict cannot be presented as loss-proof. Stronger semantics need approved contract work. |
| G6-04 | Intro/result/analysis cold links need verified bounded authorized class/module lookup and complete frozen question reconstruction. Failure cannot be masked by fetching all pages, calling Tutor preview or assuming absence. A missing compatible path needs an approved lookup/projection record. |
| G6-05 | Missing KP/selector metadata is explicitly represented. Complete named charts/filters require proven scoped labels or an approved minimal projection; no opaque-id curriculum or stale browser catalogue. |
| Content accessibility | Verify accessible document/text, required captions/transcripts/audio description and safe mathematical reading order against actual assets. Missing alternatives are release prerequisites, not automatically resolved by UI copy. |

UI contract approval cannot serve as operator approval of these gates. Any required shared contract/content-type/JDL/permission change follows a future `docs/contract-gaps/lms-*.md` record, affected-workstream analysis, compatibility/rollback/verification and attributable approval. No such record or approval is created here.

All reads/mutations use current-caller typed services and validated schemas. Pages are server rendered; islands receive safe projections, no tokens. Private/no-store data, identity-isolated caches cleared on session change, and fresh release/membership checks apply. Student never sees another Student's submission, answers, attempts or marks. Navigation gating is UX only. Source stored provider ids, unpublished feedback, internal ids and advisory drafts never become visible merely because a client hides a panel.

## UI Considerations

Shape-rooted coverage is computed with the compiled consideration probe. Element identifiers join the check record. All applicable rows must be explicitly resolved before document approval; content-copy references point to the Copywriting Contract rather than duplicating messages. Domain-specific authorization, autosave, timing and accessibility requirements above remain additional acceptance truths.

Applicable state considerations explicitly resolved: 101; 0 backstop, 0 unresolved, 0 dismissed, 0 unclassified. Author-reviewed element kinds include forms, collections, navigation, media, controls and static text as applicable; PDF/chart classifications are explicit rather than relying on heuristic wording. Each row is a concrete acceptance truth for both themes and widths.

| Category | Element | Status | Resolution / reason |
| --- | --- | --- | --- |
| empty | E01 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (Homework list/detail; C02/C05/C23/C24; layout and state matrix); an absent required definition/media never enables an unusable workflow. |
| loading | E01 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in Homework list/detail; C02/C05/C23/C24; layout and state matrix. |
| error | E01 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in Homework list/detail; C02/C05/C23/C24; layout and state matrix. |
| populated | E01 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow Homework list/detail; C02/C05/C23/C24; layout and state matrix. |
| partial | E01 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (Homework list/detail; C02/C05/C23/C24; layout and state matrix). |
| overflow | E01 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (Homework list/detail; C02/C05/C23/C24; layout and state matrix; Layout and responsive contract). |
| zero-one-many | E01 | ✅ covered | Zero uses the acknowledged empty state; one keeps normal row/point geometry without invented series or totals; many use bounded collections or the complete supplied aggregate and accessible table (Homework list/detail; C02/C05/C23/C24; layout and state matrix). |
| long-text | E01 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (Homework list/detail; C02/C05/C23/C24; layout and state matrix; Typography and accessibility acceptance). |
| empty | E02 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (Writing editor and released feedback; C05..C10; layout and state matrix); an absent required definition/media never enables an unusable workflow. |
| loading | E02 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in Writing editor and released feedback; C05..C10; layout and state matrix. |
| error | E02 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in Writing editor and released feedback; C05..C10; layout and state matrix. |
| partial | E02 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (Writing editor and released feedback; C05..C10; layout and state matrix). |
| overflow | E02 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (Writing editor and released feedback; C05..C10; layout and state matrix; Layout and responsive contract). |
| long-text | E02 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (Writing editor and released feedback; C05..C10; layout and state matrix; Typography and accessibility acceptance). |
| empty | E03 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (Writing editor and released feedback; C09/C10; state matrix); an absent required definition/media never enables an unusable workflow. |
| loading | E03 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in Writing editor and released feedback; C09/C10; state matrix. |
| error | E03 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in Writing editor and released feedback; C09/C10; state matrix. |
| populated | E03 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow Writing editor and released feedback; C09/C10; state matrix. |
| partial | E03 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (Writing editor and released feedback; C09/C10; state matrix). |
| overflow | E03 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (Writing editor and released feedback; C09/C10; state matrix; Layout and responsive contract). |
| zero-one-many | E03 | ✅ covered | Zero uses the acknowledged empty state; one keeps normal row/point geometry without invented series or totals; many use bounded collections or the complete supplied aggregate and accessible table (Writing editor and released feedback; C09/C10; state matrix). |
| long-text | E03 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (Writing editor and released feedback; C09/C10; state matrix; Typography and accessibility acceptance). |
| empty | E04 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (Online-test player state contract; C03/C11/C35; state matrix); an absent required definition/media never enables an unusable workflow. |
| loading | E04 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in Online-test player state contract; C03/C11/C35; state matrix. |
| error | E04 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in Online-test player state contract; C03/C11/C35; state matrix. |
| populated | E04 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow Online-test player state contract; C03/C11/C35; state matrix. |
| partial | E04 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (Online-test player state contract; C03/C11/C35; state matrix). |
| overflow | E04 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (Online-test player state contract; C03/C11/C35; state matrix; Layout and responsive contract). |
| zero-one-many | E04 | ✅ covered | Zero uses the acknowledged empty state; one keeps normal row/point geometry without invented series or totals; many use bounded collections or the complete supplied aggregate and accessible table (Online-test player state contract; C03/C11/C35; state matrix). |
| long-text | E04 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (Online-test player state contract; C03/C11/C35; state matrix; Typography and accessibility acceptance). |
| empty | E05 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (Online-test player state contract; C12..C15/C33/C35; state matrix); an absent required definition/media never enables an unusable workflow. |
| loading | E05 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in Online-test player state contract; C12..C15/C33/C35; state matrix. |
| error | E05 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in Online-test player state contract; C12..C15/C33/C35; state matrix. |
| populated | E05 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow Online-test player state contract; C12..C15/C33/C35; state matrix. |
| partial | E05 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (Online-test player state contract; C12..C15/C33/C35; state matrix). |
| overflow | E05 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (Online-test player state contract; C12..C15/C33/C35; state matrix; Layout and responsive contract). |
| zero-one-many | E05 | ✅ covered | Zero uses the acknowledged empty state; one keeps normal row/point geometry without invented series or totals; many use bounded collections or the complete supplied aggregate and accessible table (Online-test player state contract; C12..C15/C33/C35; state matrix). |
| long-text | E05 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (Online-test player state contract; C12..C15/C33/C35; state matrix; Typography and accessibility acceptance). |
| empty | E06 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (Online-test result/analysis contract; C15/C19/C33/C35; state matrix); an absent required definition/media never enables an unusable workflow. |
| loading | E06 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in Online-test result/analysis contract; C15/C19/C33/C35; state matrix. |
| error | E06 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in Online-test result/analysis contract; C15/C19/C33/C35; state matrix. |
| populated | E06 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow Online-test result/analysis contract; C15/C19/C33/C35; state matrix. |
| partial | E06 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (Online-test result/analysis contract; C15/C19/C33/C35; state matrix). |
| overflow | E06 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (Online-test result/analysis contract; C15/C19/C33/C35; state matrix; Layout and responsive contract). |
| zero-one-many | E06 | ✅ covered | Zero uses the acknowledged empty state; one keeps normal row/point geometry without invented series or totals; many use bounded collections or the complete supplied aggregate and accessible table (Online-test result/analysis contract; C15/C19/C33/C35; state matrix). |
| long-text | E06 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (Online-test result/analysis contract; C15/C19/C33/C35; state matrix; Typography and accessibility acceptance). |
| empty | E07 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (Practice and progress contracts; C16..C19/C33; state matrix); an absent required definition/media never enables an unusable workflow. |
| loading | E07 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in Practice and progress contracts; C16..C19/C33; state matrix. |
| error | E07 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in Practice and progress contracts; C16..C19/C33; state matrix. |
| populated | E07 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow Practice and progress contracts; C16..C19/C33; state matrix. |
| partial | E07 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (Practice and progress contracts; C16..C19/C33; state matrix). |
| overflow | E07 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (Practice and progress contracts; C16..C19/C33; state matrix; Layout and responsive contract). |
| zero-one-many | E07 | ✅ covered | Zero uses the acknowledged empty state; one keeps normal row/point geometry without invented series or totals; many use bounded collections or the complete supplied aggregate and accessible table (Practice and progress contracts; C16..C19/C33; state matrix). |
| long-text | E07 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (Practice and progress contracts; C16..C19/C33; state matrix; Typography and accessibility acceptance). |
| empty | E08 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (Practice and progress contracts; C20/C21/C23; state matrix); an absent required definition/media never enables an unusable workflow. |
| loading | E08 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in Practice and progress contracts; C20/C21/C23; state matrix. |
| error | E08 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in Practice and progress contracts; C20/C21/C23; state matrix. |
| populated | E08 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow Practice and progress contracts; C20/C21/C23; state matrix. |
| partial | E08 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (Practice and progress contracts; C20/C21/C23; state matrix). |
| overflow | E08 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (Practice and progress contracts; C20/C21/C23; state matrix; Layout and responsive contract). |
| zero-one-many | E08 | ✅ covered | Zero uses the acknowledged empty state; one keeps normal row/point geometry without invented series or totals; many use bounded collections or the complete supplied aggregate and accessible table (Practice and progress contracts; C20/C21/C23; state matrix). |
| long-text | E08 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (Practice and progress contracts; C20/C21/C23; state matrix; Typography and accessibility acceptance). |
| empty | E09 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (Practice and progress contracts; C22/C23; state matrix); an absent required definition/media never enables an unusable workflow. |
| loading | E09 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in Practice and progress contracts; C22/C23; state matrix. |
| error | E09 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in Practice and progress contracts; C22/C23; state matrix. |
| populated | E09 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow Practice and progress contracts; C22/C23; state matrix. |
| partial | E09 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (Practice and progress contracts; C22/C23; state matrix). |
| overflow | E09 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (Practice and progress contracts; C22/C23; state matrix; Layout and responsive contract). |
| zero-one-many | E09 | ✅ covered | Zero uses the acknowledged empty state; one keeps normal row/point geometry without invented series or totals; many use bounded collections or the complete supplied aggregate and accessible table (Practice and progress contracts; C22/C23; state matrix). |
| long-text | E09 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (Practice and progress contracts; C22/C23; state matrix; Typography and accessibility acceptance). |
| empty | E10 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (PDF, media and announcements; C30/C32; state matrix; G6-01); an absent required definition/media never enables an unusable workflow. |
| loading | E10 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in PDF, media and announcements; C30/C32; state matrix; G6-01. |
| error | E10 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in PDF, media and announcements; C30/C32; state matrix; G6-01. |
| populated | E10 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow PDF, media and announcements; C30/C32; state matrix; G6-01. |
| partial | E10 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (PDF, media and announcements; C30/C32; state matrix; G6-01). |
| overflow | E10 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (PDF, media and announcements; C30/C32; state matrix; G6-01; Layout and responsive contract). |
| long-text | E10 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (PDF, media and announcements; C30/C32; state matrix; G6-01; Typography and accessibility acceptance). |
| empty | E11 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (PDF, media and announcements; C31/C32; state matrix; scoped recording service); an absent required definition/media never enables an unusable workflow. |
| loading | E11 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in PDF, media and announcements; C31/C32; state matrix; scoped recording service. |
| error | E11 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in PDF, media and announcements; C31/C32; state matrix; scoped recording service. |
| populated | E11 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow PDF, media and announcements; C31/C32; state matrix; scoped recording service. |
| overflow | E11 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (PDF, media and announcements; C31/C32; state matrix; scoped recording service; Layout and responsive contract). |
| long-text | E11 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (PDF, media and announcements; C31/C32; state matrix; scoped recording service; Typography and accessibility acceptance). |
| empty | E12 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (PDF, media and announcements; C31/C32; state matrix; scoped homework-video service); an absent required definition/media never enables an unusable workflow. |
| loading | E12 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in PDF, media and announcements; C31/C32; state matrix; scoped homework-video service. |
| error | E12 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in PDF, media and announcements; C31/C32; state matrix; scoped homework-video service. |
| populated | E12 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow PDF, media and announcements; C31/C32; state matrix; scoped homework-video service. |
| overflow | E12 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (PDF, media and announcements; C31/C32; state matrix; scoped homework-video service; Layout and responsive contract). |
| long-text | E12 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (PDF, media and announcements; C31/C32; state matrix; scoped homework-video service; Typography and accessibility acceptance). |
| empty | E13 | ✅ covered | An acknowledged successful empty response renders the surface-specific Copywriting Contract state (PDF, media and announcements; C04/C23/C24/C33/C34; state matrix); an absent required definition/media never enables an unusable workflow. |
| loading | E13 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in PDF, media and announcements; C04/C23/C24/C33/C34; state matrix. |
| error | E13 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in PDF, media and announcements; C04/C23/C24/C33/C34; state matrix. |
| populated | E13 | ✅ covered | The surface follows its 375px/1440px layout row, real data and acknowledgment semantics; zero/null and pre/post-release distinctions follow PDF, media and announcements; C04/C23/C24/C33/C34; state matrix. |
| partial | E13 | ✅ covered | Optional absent fields are omitted or explicitly unavailable, successful sections remain, required missing content blocks dependent work, and no denominator/status is fabricated (PDF, media and announcements; C04/C23/C24/C33/C34; state matrix). |
| overflow | E13 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (PDF, media and announcements; C04/C23/C24/C33/C34; state matrix; Layout and responsive contract). |
| zero-one-many | E13 | ✅ covered | Zero uses the acknowledged empty state; one keeps normal row/point geometry without invented series or totals; many use bounded collections or the complete supplied aggregate and accessible table (PDF, media and announcements; C04/C23/C24/C33/C34; state matrix). |
| long-text | E13 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (PDF, media and announcements; C04/C23/C24/C33/C34; state matrix; Typography and accessibility acceptance). |
| loading | E14 | ✅ covered | A bounded neutral skeleton or pending action text preserves final geometry, with one polite status and disabled duplicate mutation, as specified in Layout and responsive contract; C24..C29/C36; state matrix and accessibility acceptance. |
| error | E14 | ✅ covered | The surface renders scoped retry/reconciliation copy, preserving recoverable in-memory work and successful siblings; refusal replaces sensitive content, as specified in Layout and responsive contract; C24..C29/C36; state matrix and accessibility acceptance. |
| overflow | E14 | ✅ covered | At 375px and 320px, panels use min-width:0 and complete wrapping; bounded lists paginate, navigation sheets scroll, document/table panning is confined to named regions (Layout and responsive contract; C24..C29/C36; state matrix and accessibility acceptance; Layout and responsive contract). |
| long-text | E14 | ✅ covered | Full labels, prompts, names and action text wrap and grow; no essential ellipsis or fixed text height; validation preserves input for correction (Layout and responsive contract; C24..C29/C36; state matrix and accessibility acceptance; Typography and accessibility acceptance). |

## Targeted verification contract

This run changes documentation only. Validate file scope, relative links, whitespace, semantic-token references, inventory provenance, all seven design dimensions and compiled UI consideration coverage. No product build, backend suite, application typecheck, browser capture, axe run, media download or performance measurement is required or claimed. No external site/research is needed for choices fixed by local authority. The initial unsupported initialization alias was replaced by `query init.plan-phase 6 --ws lms`; the valid query confirms Phase 6 and context, no research, no plans, UI enabled. Configuration is not changed.

Future implementation plans select tests from actual changed/reached files per P6-23 and `SingleAgentPrompt.md` § Validation scope. Include focused editor state/serialization and validation tests; player timer/backgrounding, replacement snapshots, old acknowledgments, clear-answer, flush failure, expiry during save, duplicate/ambiguous submit, two-tab and re-authentication tests; practice replay/advance; null/zero/chart units; safe media/content and scoped-service tests. Add journey E2E for writing through release/reset, test start/resume/result/analysis, practice and progress, authorized PDF/video/announcements, and all four theme/viewport cells above. Use deterministic service/media fixtures, fixed clock where needed and explicit clock/resume cases.

Security fixtures include two Students in separate classes, unenrolled user, Tutor without Student enrolment, dual Tutor/Student and cross-application identity. Prove no hidden/preloaded unpublished marks and no foreign record/media leaks; recheck revoked membership and expired sessions. Validate keyboard-only, reduced motion, forced colours, captions/text alternatives and contrast on composed features without exclusions. Check cold deep links with no prior client state.

Run LMS typecheck/lint and reached unit/E2E checks, plus the amended standing gate's CSRM typecheck. Backend tests only when reached backend code changes; authorization matrix for route/policy/grant/permission changes; served-operations and each application's API check for route/spec changes; shared package and reached consumer tests for package changes; CSRM measured performance only when affected shared paths reach it. Preserve budgets. Full-suite closure remains Phase 9 or explicit operator instruction. A documented missing prerequisite is a blocker for the affected journey, never a passing test or an empty state.

## Registry Safety

| Registry | Blocks intended | Safety gate |
| --- | --- | --- |
| Existing local / shadcn official patterns only | Existing nine primitives; proposed local Dialog/AlertDialog, Textarea, Label, RadioGroup, Checkbox, Table | No third-party registry, remote executable or installation used. Installed inventory and proposed additions are explicitly separate. |

## Checker Sign-Off

| Dimension | Verdict | Evidence |
| --- | --- | --- |
| 1 Copywriting | PASS | C01..C37, specific actions, recoverable failure/refusal copy and irreversible confirmations |
| 2 Visuals | PASS | Focal points, per-journey responsive composition and four-cell state matrix |
| 3 Color | PASS | Semantic roles, 60/30/10 hierarchy, reserved emphasis and independent chart/status meaning |
| 4 Typography | PASS | Four inherited sizes per theme, two weights, explicit leading and family roles |
| 5 Spacing | PASS | Standard seven-value scale and justified inherited geometry |
| 6 Registry Safety | PASS | Local/official patterns only; no third-party registry |
| 7 Inventory Provenance | PASS | Reproducible dated enumeration of nine installed local primitives |

**Approval:** approved 2026-11-12 as a design contract. Compiled coverage: 101/101 explicitly resolved across 14 surfaces; 0 backstop, 0 unresolved, 0 unclassified. All seven document dimensions pass. Approval does not claim runtime conformance or unblock implementation prerequisites G6-01..05 and media accessibility. See [06-UI-SPEC-CHECK.md](06-UI-SPEC-CHECK.md).
