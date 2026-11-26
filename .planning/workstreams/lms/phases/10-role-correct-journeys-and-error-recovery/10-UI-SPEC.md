---
phase: "10"
slug: "role-correct-journeys-and-error-recovery"
status: approved
reviewed_at: "2026-11-25"
shadcn_initialized: true
preset: new-york
created: "2026-11-25"
---

# Phase 10 — UI Design Contract

This contract covers UIX-01, UIX-02, UIX-03 and UIX-08. It inherits the Phase 5 design contract and the existing build themes. P10-01..P10-16 and migration D-01..D-30 remain fixed, with the binding P10-14 resolution below taking precedence over the context's earlier unresolved wording. This is specification work; no implementation or browser acceptance is claimed.

## Binding exam resolution

The approved uniform-refusal exam contract and P8-11 remain unchanged. **Fresh-visit cause distinction is deliberately not shown because of the uniform-refusal contract.** A well-formed fresh unusable link gets the neutral state below, regardless of whether it is unknown, expired, submitted, revoked or otherwise unusable. Malformed token shape is detected client-side before any request and gets the local not-valid state. Distinct expired, closed and used states require existing trustworthy in-visit evidence: an admitted link's actual expiry, an admitted test's supplied endDate crossing, or a successful submission acknowledgement. Do not infer a cause from 404, query parameters, token decoding, endpoint probing or a generic transport failure. No backend or contract change belongs here.

The existing 60-second submission margin is not actual expiry. Preserve automatic submission, saved-answer recovery and resumable redemption. A current-flow successful submission takes precedence over expiry/closure copy. A previously unknown early closure cannot be distinguished from generic refusal without an existing trusted signal and therefore stays neutral.

## Unattended choices

| Choice | Recommended outcome selected | Reason |
| --- | --- | --- |
| Design system | Reuse installed local shadcn patterns and current tokens | Maintains existing visual language without installation or dependency changes |
| Layout | One PublicFrame with compact, form and reading widths | Sign-in/fallbacks stay focused; enrol and exam retain adequate working space |
| Tutor homework | Labelled non-link | No complete existing homework-specific marking filter exists without new reads |
| Exam ambiguity | Neutral fresh refusal; distinct proven in-visit outcomes | Preserves approved security property while providing useful recovery |
| Fatal recovery | Sign-in escape; no unknown-error Retry | A working destination is honest when transience is unknown |
| Assets | Existing theme lockup only | EdBright has no approved mark; no new asset or remote font request |

No interactive answer, new grant, new endpoint, new runtime dependency or later-phase redesign is implied.

## Design System

| Property | Value |
| --- | --- |
| Tool | shadcn, checked-in app-local primitives |
| Preset | `new-york`, neutral base, CSS variables; detected in `apps/lms/components.json` |
| Component library | Existing `radix-ui@1.6.7`; resolved from installed package |
| Icon library | Existing lucide-react; decorative icons have `aria-hidden` |
| Font | EdBright system sans; BProton existing local body/display fonts and fallbacks |
| Theme | EdBright default; explicit BProton build; no runtime picker or dark-mode addition |
| Scope | `apps/lms` only; no backend, contract, shared package or shared lint changes |

Use existing primitives before a new one. No component installation is needed for this phase. Business choices and destinations belong in typed feature models outside JSX; transport remains in the typed API layer.

## Component Inventory

Enumerated by `Get-ChildItem apps/lms/src/components/ui/*.tsx | Select-Object Name` — 10 components — @idambox/lms@0.1.0 — 2026-11-25.

`pnpm --dir apps/lms exec shadcn info` failed because the CLI is not installed locally; it was not downloaded. Filesystem enumeration supplies the local source inventory. The independent installed-library command `node -p "require('./apps/lms/node_modules/radix-ui/package.json').version"` returned `1.6.7`. Local source version is recorded by `apps/lms/package.json`; these are source components, not an installed shadcn binary's exports.

This is a non-exhaustive list of known-good patterns, not a closed allowlist. The ten source files are alert-dialog, alert, breadcrumb, button, card, dropdown-menu, pagination, separator, sheet and skeleton.

| Component | Import path | Phase use |
| --- | --- | --- |
| Button | `@/components/ui/button` | Retry and form actions; native anchor for navigation |
| Card | `@/components/ui/card` | PublicFrame compact/form surface |
| Alert | `@/components/ui/alert` | Existing failure presentation where appropriate; no alert on ordinary static non-links |
| Skeleton | `@/components/ui/skeleton` | Bounded route loading content |
| Pagination | `@/components/ui/pagination` | Retained class/module pagination |
| BrandLockup | `@/components/shell/brand-lockup` | Theme-specific existing brand paired with visible IdamBox LMS |
| StatePanel | `@/features/shell/state-panel` | Reuse touched recovery behavior; no application-wide conversion |

## Spacing Scale

| Token | Value | Usage |
| --- | --- | --- |
| xs | 4px | Tight icon/label separation |
| sm | 8px | Action gaps and metadata |
| md | 16px | Mobile gutter and compact internal gaps |
| lg | 24px | Card/section padding |
| xl | 32px | Page block and major section gaps |
| 2xl | 48px | Generous separation; inherited EdBright control geometry |
| 3xl | 64px | Inherited desktop header geometry |

Use existing `--lms-page-gutter`, `--lms-page-block`, `--lms-section-gap`, radius and control tokens. Inherited exceptions remain those documented by Phase 5: 40px desktop gutter, 56px mobile header, 256px protected sidebar, border/focus widths and existing brand 6px tile padding/10px gap. They are geometry, not new spacing choices. Do not add palette literals or shared token changes.

PublicFrame uses 16px mobile gutters, 24px from the existing 640px breakpoint and the existing desktop gutter token. Compact content has the existing sign-in 420px maximum, forms the existing enrol 640px maximum, and reading content `min(100%, 72rem)` within the page gutter. These width constraints are not spacing tokens. Use 24px panel padding at small widths and 32px where it fits; all actions wrap with 8px gaps. Card borders use `--border` and `--radius-lg`, without decorative shadows. Public content scrolls normally if it cannot fit the viewport; no clipping from forced vertical centring.

## Typography

Four sizes per theme and exactly two weights, 400 and 500, inherited from Phase 5. Use the existing LMS aliases rather than literal sizes in feature components. Existing public micro-label/note styles must not expand the phase's typography palette: the visible product descriptor uses metadata and body text uses body aliases.

| Role | EdBright size / leading | BProton size / leading | Weight and family |
| --- | --- | --- | --- |
| Metadata / navigation | 14 / 20px | 13 / 20px | Metadata 400, navigation 500, sans |
| Body / actions | Body 16 / 24px; actions 14 / 20px | 14 / 20px | Body 400, actions 500, sans |
| Section / wordmark | 20 / 28px | 20 / 28px | EdBright 500 sans; BProton section 500 sans, wordmark 400 display |
| Page title | 28 / 32px | 28 / 32px | EdBright 500 sans; BProton 400 display |

EdBright uses `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`; no font asset is loaded for it. BProton uses existing local Plus Jakarta Sans and Instrument Serif assets with semantic fallbacks. No new remote fonts, micro/display size, weight 600 or px text override. One meaningful h1 per page, h2 for sections and h3 for module items where needed. Australian English and sentence case throughout.

## Color

| Role | Semantic value | Usage |
| --- | --- | --- |
| Dominant (60%) | `--background`, `--foreground` | Page canvas, principal text |
| Secondary (30%) | `--surface`, `--border`, `--muted-foreground` | Cards, neutral panels, explanatory metadata |
| Accent (10%) | `--primary`, `--primary-foreground`, `--text-link`, `--ring` | Primary CTA, underlined destination links and focus indicators |
| Warning | `--warning-subtle`, `--warning-border`, foreground | Temporary wait/rate limit; not fatal-red styling |
| Destructive | Existing destructive semantic group | Actual error notice only; no destructive workflow is added |

The split describes visual emphasis, not hard pixel accounting. Accent is reserved for the current primary action, real destination links, and keyboard focus; it does not colour non-link module rows or every icon. Non-link explanatory labels use normal foreground/metadata contrast, never disabled-opacity text. Never use colour alone to convey refusal or status. Existing contrast contract remains unchanged in both themes. PublicFrame introduces no new colours, gradients, illustration or theme-specific feature palette.

## Screen and Interaction Contracts

### Role-correct class and Profile

Retain the current class heading, summary and module ordering. Student destinations keep required class/module context. Tutor Online test actions preserve existing explicit preview/insights capabilities. Tutor Writing homework, material and announcement items retain supplied titles and the explanatory copy below as ordinary text, with no href, click handler, link styling, disabled-link semantics, tab stop or Retry. Apply this to all existing item locations, including separate sections. Do not read Student-only sections simply to populate Tutor titles. Valid recording/homework-video destinations remain available according to existing capabilities.

Tutor Profile's focal point is Identity/account information. Determine Tutor presentation before learner reads, loading and failure branches. A Tutor, Tutor Analyst and the isolated Tutor/Student fixture see no learner heading, loading, empty message or Retry. Enrolled Student Profile remains intact. A Student birthright alone does not establish the learner presentation.

### PublicFrame

PublicFrame owns one skip link, one theme-appropriate BrandLockup with visible IdamBox LMS, and one `main#main-content` with `tabIndex=-1`. The skip link is first in keyboard order, appears on focus and moves focus to main when activated. The brand is a static header lockup; it adds no unrelated primary action. EdBright renders its existing wordmark only; BProton keeps its existing decorative mark and wordmark. Existing accessible text must survive a missing decorative image.

Sign-in and root fallbacks use compact width, enrol uses form width and the exam player uses reading width. Each page contributes its content heading, never another main or duplicate header. Route loading/error variants use the same frame. PublicFrame has no authenticated shell, access request or session dependency. The global-error document independently supplies required html/body, compiled theme, matching local font classes and styles; it works when root providers fail. Do not display exception messages, stack traces, tokens or raw transport detail.

Sign-in keeps its existing handoff and development-identity behavior. Enrol keeps labels, validation, field values and successful confirmation. Error boundary integration must not remount away retained form/answer data unnecessarily. Unknown fatal errors offer navigation, without a blind reset button. Exam loading uses a bounded skeleton and polite loading status; terminal fallback and success views do not expose test results.

### Recovery hierarchy

Missing or malformed required classId is validated before content reads and presents the missing-context state. Valid optional module context is preserved. Wrong-role/direct and wrong-class URLs get neutral safe recovery without restricted titles or an enrolment suggestion for Tutors. Credential expiry follows existing sign-in recovery with a validated return destination.

Retry exists only for typed transient network, temporary service failure or rate limit. Unknown status, malformed payload, deterministic refusal, not-found, malformed input and terminal exam states have no Retry. A validated Retry-After time blocks Retry until eligible, but reaching it makes no automatic request. Pending Retry disables duplicate activation and announces progress. Each failure has one primary recovery action; no duplicate Retry/refresh controls are added. The wider StatePanel migration remains Phase 11.

## Copywriting Contract

| Element | Heading / explanation | Primary next step |
| --- | --- | --- |
| Missing class context | **Open this from your class**. This page needs its class context. Open the item from your class page. | **View my classes** → `/classes`; no Retry |
| Direct wrong-role/denied/not-found content | **This content isn't available**. Return to your classes to open content available to you. | **View my classes** → `/classes`; no title/existence disclosure or Retry |
| Tutor material/announcement non-link | Supplied title; **Students open this from the class page**. | None; ordinary text |
| Tutor Writing homework non-link | Supplied title; **Student homework; review submissions from Marking**. | None on item; existing Marking navigation remains |
| Tutor Profile | **Profile**, then **Identity** with supplied account facts | Existing navigation; no learner text |
| Empty modules/materials/announcements | Preserve existing successful-empty wording and section heading | No new fetch, retry or invented content; never substitute empty for failure |
| Temporary content failure | **We couldn't load this content**. Please try again. | One **Retry content** button |
| Rate limit | **Please wait before trying again**. Show validated retry time when available. | **Retry content** only when eligible; wait is not a request |
| Invalid payload/unknown failure | **We couldn't load this page**. Return to your classes and open the item again. | **View my classes**; no Retry |
| Session ended | Preserve **Your session has ended. Sign in again to continue.** and existing writing warning where relevant | **Sign in again**, validated return destination |
| Unknown route | **Page not found**. We couldn't find this page. Go to sign in to continue. | **Go to sign in** → `/sign-in` |
| Public/global application failure | **Something went wrong**. We couldn't load this page. Go to sign in to continue. | **Go to sign in**; unknown fatal error has no Retry |
| Exam locally malformed token | **This test link is not valid**. Check that you opened the complete link, or contact your learning centre for a new link. | Plain centre guidance; **Go to sign in**; no Retry and no request |
| Exam fresh unusable refusal | **This test link can't be used**. It may not be valid, may have expired, may already have been submitted, or the test may be closed. Contact your learning centre for a new link. | Plain centre guidance; **Go to sign in**; no Retry |
| Exam trusted actual link expiry | **This test link has expired**. The time window for this link has ended. Contact your learning centre for a new link. | Plain centre guidance; **Go to sign in**; no Retry |
| Exam admitted test endDate crossed | **This test is closed**. The test's closing time has passed. Contact your learning centre for help. | Plain centre guidance; **Go to sign in**; no Retry |
| Exam acknowledged submission | **This test has already been submitted**. Your answers have been submitted. You can close this page. | Close-page guidance; optional **Go to sign in**; no Retry or results |
| Submission unsaved notice | Preserve the existing notice that only saved answers were submitted | No retake or terminal Retry |
| Destructive confirmation | No destructive action is introduced. Preserve the existing submit-confirmation flow. | No new dialog or destructive CTA |

Centre guidance is text because no approved contact address/reissue endpoint exists. Do not invent one. Sign-in is optional escape from terminal exam states, never a prerequisite for taking a valid token exam. Active player actions keep their established labels and save/submit behavior.

## Responsive and Accessibility Acceptance

At 375, 768 and 1440 in both builds, public pages and touched protected routes have no horizontal page overflow; panels, long titles, metadata and action labels wrap. Reading width never forces a minimum viewport width. Keep essential text intact and use overflow-wrap for unbroken strings. At 200% zoom controls and headings do not overlap. Retain existing EdBright 48px action geometry and BProton mobile 44px minimum; no new control is smaller than 44px. Native links have meaningful visible names and visible focus. Existing protected desktop geometry is not redesigned here.

Keyboard tests cover skip visibility and main focus, normal action order and absence of non-link tab stops. Each surface has one main, one h1 and no duplicate ids. Announce pending recovery and substantive status changes politely; reserve alerts for errors, not normal content. Preserve reduced-motion and forced-colours focus behavior. Non-links remain readable at normal contrast. Vitest covers presentation and state selection; Playwright plus axe covers each touched inventory route and fallback scenario with before/after screenshots in both themes. Global-error evidence uses a production-equivalent build without a development overlay.

Acceptance criterion 1 clicks every actionable module item through every module page for Student One, Student Two, Tutor One and Tutor Analyst, asserting a role-correct destination. It separately checks every retained Tutor non-link title/label and lack of href, click behavior, Retry or keyboard stop. Also cover the isolated Tutor/Student fixture, Tutor Profile with no learner read/text, missing/malformed context, wrong-class/direct URLs, transient retry and rate-limit timing. Exam checks use only available trusted signals and preserve token-only/no-store/no-referrer/noindex transport, resumability, saved answers and no pre-release results.

## UI Considerations

The compiled state-consideration probe was run after the seven-dimension check. In unattended mode, each surface was reviewed for missed kinds; the explicit kind overrides below include all applicable kinds. Every raised category is resolved with an explicit acceptance criterion, with no dismissal or backstop. These are future verification obligations, not test results. Copy remains in the Copywriting Contract.

| Surface | Confirmed kinds |
| --- | --- |
| U10-01: Class module lists and pagination retain titles and role-specific links or explanatory non-links. | list-collection, nav |
| U10-02: Tutor Profile Identity and enrolled Student Profile retain their respective account content. | static-content, list-collection |
| U10-03: Sign-in handoff and enrol forms preserve inputs, validation and successful confirmation. | form, interactive-control |
| U10-04: PublicFrame contains brand lockup, skip link, one main landmark, and compact/form/reading variants. | static-content, nav |
| U10-05: Missing-context, root not-found, public error and global-error pages explain recovery. | static-content, nav |
| U10-06: Retry controls support typed transient failures, rate-limit timing and pending activation. | interactive-control, static-content |
| U10-07: Exam player contains answer forms, test content and media with saved-answer recovery. | form, media, interactive-control |
| U10-08: Terminal exam outcomes distinguish trustworthy in-visit evidence and use neutral fresh-refusal copy. | static-content, nav |

| Surface | Category | Status / verification | Acceptance criterion |
| --- | --- | --- | --- |
| U10-01 | empty | resolved / explicit | Preserve successful-empty content and headings; empty form fields retain labels and validation. Absent exam media does not erase question text. Never render failure as empty. |
| U10-01 | loading | resolved / explicit | Retain bounded skeleton/polite loading status in the owning frame. Retry is disabled while pending; no duplicate request or loss of entered answers. Resolve Tutor audience before learner loading. |
| U10-01 | error | resolved / explicit | Select the Copywriting Contract state using typed evidence. Deterministic/unknown/terminal failure has no Retry; transient failure has one eligible action. Retain inputs and saved answers. |
| U10-01 | populated | resolved / explicit | Render existing content order, supplied titles and allowed actions. Tutor restricted items are labelled non-links; Student routes retain class/module context. Exam content exposes no pre-release results. |
| U10-01 | partial | resolved / explicit | Render available account/content facts without invented values. Preserve completed fields and saved answers when other input is incomplete; keep existing required-field validation. Do not turn missing data into a new discovery read. |
| U10-01 | overflow | resolved / explicit | At 375/768/1440 in both themes, content and action labels wrap without horizontal page overflow. Pagination remains reachable and one main/skip target remains present. |
| U10-01 | zero-one-many | resolved / explicit | Verify zero, one and multiple module items with stable titles/labels and unchanged ordering. Paginate to every module page; no permitted item or Tutor non-link is omitted from acceptance-criterion-1 assertions. |
| U10-01 | long-text | resolved / explicit | Long titles, account facts, question content and action labels reflow within semantic gutters. At 200% zoom, controls and headings do not overlap; no essential text is clipped. |
| U10-02 | empty | resolved / explicit | Preserve successful-empty content and headings; empty form fields retain labels and validation. Absent exam media does not erase question text. Never render failure as empty. |
| U10-02 | loading | resolved / explicit | Retain bounded skeleton/polite loading status in the owning frame. Retry is disabled while pending; no duplicate request or loss of entered answers. Resolve Tutor audience before learner loading. |
| U10-02 | error | resolved / explicit | Select the Copywriting Contract state using typed evidence. Deterministic/unknown/terminal failure has no Retry; transient failure has one eligible action. Retain inputs and saved answers. |
| U10-02 | populated | resolved / explicit | Render existing content order, supplied titles and allowed actions. Tutor restricted items are labelled non-links; Student routes retain class/module context. Exam content exposes no pre-release results. |
| U10-02 | partial | resolved / explicit | Render available account/content facts without invented values. Preserve completed fields and saved answers when other input is incomplete; keep existing required-field validation. Do not turn missing data into a new discovery read. |
| U10-02 | overflow | resolved / explicit | At 375/768/1440 in both themes, content and action labels wrap without horizontal page overflow. Pagination remains reachable and one main/skip target remains present. |
| U10-02 | zero-one-many | resolved / explicit | Verify zero, one and multiple module items with stable titles/labels and unchanged ordering. Paginate to every module page; no permitted item or Tutor non-link is omitted from acceptance-criterion-1 assertions. |
| U10-02 | long-text | resolved / explicit | Long titles, account facts, question content and action labels reflow within semantic gutters. At 200% zoom, controls and headings do not overlap; no essential text is clipped. |
| U10-03 | empty | resolved / explicit | Preserve successful-empty content and headings; empty form fields retain labels and validation. Absent exam media does not erase question text. Never render failure as empty. |
| U10-03 | loading | resolved / explicit | Retain bounded skeleton/polite loading status in the owning frame. Retry is disabled while pending; no duplicate request or loss of entered answers. Resolve Tutor audience before learner loading. |
| U10-03 | error | resolved / explicit | Select the Copywriting Contract state using typed evidence. Deterministic/unknown/terminal failure has no Retry; transient failure has one eligible action. Retain inputs and saved answers. |
| U10-03 | partial | resolved / explicit | Render available account/content facts without invented values. Preserve completed fields and saved answers when other input is incomplete; keep existing required-field validation. Do not turn missing data into a new discovery read. |
| U10-03 | long-text | resolved / explicit | Long titles, account facts, question content and action labels reflow within semantic gutters. At 200% zoom, controls and headings do not overlap; no essential text is clipped. |
| U10-04 | loading | resolved / explicit | Retain bounded skeleton/polite loading status in the owning frame. Retry is disabled while pending; no duplicate request or loss of entered answers. Resolve Tutor audience before learner loading. |
| U10-04 | error | resolved / explicit | Select the Copywriting Contract state using typed evidence. Deterministic/unknown/terminal failure has no Retry; transient failure has one eligible action. Retain inputs and saved answers. |
| U10-04 | overflow | resolved / explicit | At 375/768/1440 in both themes, content and action labels wrap without horizontal page overflow. Pagination remains reachable and one main/skip target remains present. |
| U10-04 | long-text | resolved / explicit | Long titles, account facts, question content and action labels reflow within semantic gutters. At 200% zoom, controls and headings do not overlap; no essential text is clipped. |
| U10-05 | loading | resolved / explicit | Retain bounded skeleton/polite loading status in the owning frame. Retry is disabled while pending; no duplicate request or loss of entered answers. Resolve Tutor audience before learner loading. |
| U10-05 | error | resolved / explicit | Select the Copywriting Contract state using typed evidence. Deterministic/unknown/terminal failure has no Retry; transient failure has one eligible action. Retain inputs and saved answers. |
| U10-05 | overflow | resolved / explicit | At 375/768/1440 in both themes, content and action labels wrap without horizontal page overflow. Pagination remains reachable and one main/skip target remains present. |
| U10-05 | long-text | resolved / explicit | Long titles, account facts, question content and action labels reflow within semantic gutters. At 200% zoom, controls and headings do not overlap; no essential text is clipped. |
| U10-06 | loading | resolved / explicit | Retain bounded skeleton/polite loading status in the owning frame. Retry is disabled while pending; no duplicate request or loss of entered answers. Resolve Tutor audience before learner loading. |
| U10-06 | error | resolved / explicit | Select the Copywriting Contract state using typed evidence. Deterministic/unknown/terminal failure has no Retry; transient failure has one eligible action. Retain inputs and saved answers. |
| U10-06 | overflow | resolved / explicit | At 375/768/1440 in both themes, content and action labels wrap without horizontal page overflow. Pagination remains reachable and one main/skip target remains present. |
| U10-06 | long-text | resolved / explicit | Long titles, account facts, question content and action labels reflow within semantic gutters. At 200% zoom, controls and headings do not overlap; no essential text is clipped. |
| U10-07 | empty | resolved / explicit | Preserve successful-empty content and headings; empty form fields retain labels and validation. Absent exam media does not erase question text. Never render failure as empty. |
| U10-07 | loading | resolved / explicit | Retain bounded skeleton/polite loading status in the owning frame. Retry is disabled while pending; no duplicate request or loss of entered answers. Resolve Tutor audience before learner loading. |
| U10-07 | error | resolved / explicit | Select the Copywriting Contract state using typed evidence. Deterministic/unknown/terminal failure has no Retry; transient failure has one eligible action. Retain inputs and saved answers. |
| U10-07 | populated | resolved / explicit | Render existing content order, supplied titles and allowed actions. Tutor restricted items are labelled non-links; Student routes retain class/module context. Exam content exposes no pre-release results. |
| U10-07 | partial | resolved / explicit | Render available account/content facts without invented values. Preserve completed fields and saved answers when other input is incomplete; keep existing required-field validation. Do not turn missing data into a new discovery read. |
| U10-07 | long-text | resolved / explicit | Long titles, account facts, question content and action labels reflow within semantic gutters. At 200% zoom, controls and headings do not overlap; no essential text is clipped. |
| U10-08 | loading | resolved / explicit | Retain bounded skeleton/polite loading status in the owning frame. Retry is disabled while pending; no duplicate request or loss of entered answers. Resolve Tutor audience before learner loading. |
| U10-08 | error | resolved / explicit | Select the Copywriting Contract state using typed evidence. Deterministic/unknown/terminal failure has no Retry; transient failure has one eligible action. Retain inputs and saved answers. |
| U10-08 | overflow | resolved / explicit | At 375/768/1440 in both themes, content and action labels wrap without horizontal page overflow. Pagination remains reachable and one main/skip target remains present. |
| U10-08 | long-text | resolved / explicit | Long titles, account facts, question content and action labels reflow within semantic gutters. At 200% zoom, controls and headings do not overlap; no essential text is clipped. |

Probe coverage: 43 applicable considerations, all resolved explicitly; zero unresolved and zero dismissed. Vitest verifies typed presentation/state logic, while Playwright plus axe and both-theme screenshots verify the corresponding touched surfaces at the required widths.

## Registry Safety

| Registry | Blocks used | Safety gate |
| --- | --- | --- |
| Existing official/local shadcn source | Button, Card, Alert, Skeleton and Pagination; existing brand/state patterns | Inspected local source 2026-11-25; no third-party registry or installation invoked |

No third-party block, runtime dependency or package upgrade is selected. Existing primitives suffice.

## Checker Sign-Off

- [x] Dimension 1 Copywriting: PASS
- [x] Dimension 2 Visuals: PASS
- [x] Dimension 3 Color: PASS
- [x] Dimension 4 Typography: PASS
- [x] Dimension 5 Spacing: PASS
- [x] Dimension 6 Registry Safety: PASS
- [x] Dimension 7 Inventory Provenance: PASS

**Approval:** Independent document check approved all seven dimensions on 2026-11-25; state-consideration probe completed afterward. No implementation, browser tests, UAT or release is accepted by this specification.
