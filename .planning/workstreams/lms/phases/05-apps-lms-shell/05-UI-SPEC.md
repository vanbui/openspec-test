---
phase: "05"
slug: "apps-lms-shell"
workstream: lms
status: approved
shadcn_initialized: false
preset: new-york
created: "2026-11-09"
reviewed_at: "2026-11-09"
---

# Phase 5 — IdamBox LMS UI Design Contract

## Scope and authority

Audience: Students and Tutors. The default experience is recognisably EdBright: green actions, light surfaces, friendly system sans, clear class information and calm encouragement. BProton applies its warm paper, ink controls, serif titles and dark navigation to the same journeys. This contract covers SHELL-01..SHELL-07 and all six Phase 5 success criteria. It specifies future implementation; it changes no application, token, fixture, generated contract or approval record.

Precedence: all decisions P5-01..P5-21 in [05-CONTEXT.md](05-CONTEXT.md) remain binding, along with the fixed D-01..D-30 decisions. Accepted ADR 0009 and the operator typography amendment supersede inherited font wording in SHELL-03 and ROADMAP criterion 3. EdBright uses the documented system sans stack; no Linotte asset is copied, referenced or manifested. The five contrast failures must end together before any screen ships.

References examined: workstream PROJECT, STATE, REQUIREMENTS and ROADMAP (Phase 5); Phase 5 CONTEXT; ADR 0009; shared specification; design-token CSS, semantic mapping, README and fixture; and `docs/design/csrm-design-direction.md`. Phase 2 and Phase 4 are complete per current state. No Phase 5 RESEARCH exists; stack choices come from the locked context and installed workspace.

Non-interactive decisions are final for this specification. No product questions remain open. Specification approval does not approve implementation of shared changes or assert browser conformance. No next workflow, planning, commit, source mutation or network access is part of this deliverable.

## Source layout and flow reference

Read-only reference root: `$LMS_SOURCE/apps/web`. No source executable or dependency installation was run. Relative references below resolve under that root.

| Reference inspected | Retained intent | Phase 5 improvement |
| --- | --- | --- |
| `src/components/layout/Header.tsx` | Recognisable brand, current destination, account access | Persistent desktop sidebar, modal mobile drawer, three implemented destinations, effective-access mapping rather than a role enum |
| `src/app/(auth)/login/page.tsx` | Small centred welcome/sign-in card | One identity-provider handoff; no local credential, registration, password-reset or verification forms |
| `src/app/(protected)/dashboard/page.tsx`, `src/components/dashboard/WelcomeBanner.tsx` | Personal welcome followed by classes | Text-first greeting; remove large seasonal illustration and unsupported announcements/progress |
| `src/components/dashboard/ClassCard.tsx` | Name and schedule, open class, authorised meeting | Text on a plain surface, consistent green identity, one semantic class link, no text over imagery or nested interactive targets |
| `src/app/(protected)/profile/page.tsx` | Identity and learner information grouped in readable sections | Read-only definition lists; no internal IDs, inferred verification/account badges, prominent points or swallowed service errors |
| `src/app/(protected)/my-classes/page.tsx` | Browse own classes and reach detail | Scoped, server-paginated list; remove period tabs that need a complete data set/current-term heuristics |
| `src/app/(protected)/my-classes/[documentId]/page.tsx`, `src/components/shared/ClassSidebar.tsx` | Class overview then modules | Linear module summaries; remove extra sidebars, marking counts, content viewers, role switches and premature workflow controls |

No source image, illustration or cover is needed for the shell. Use a text EdBright lockup initially; this avoids making image migration a dependency. BProton uses the existing repository `bproton-logo.png` unchanged, with the accessible home name adapted to IdamBox LMS. Future assets require separate review.

## Design System

| Property | Binding choice |
| --- | --- |
| Tool / style | shadcn/ui, manual new-york setup matching workspace conventions; target app does not yet exist |
| Component foundation | Installed Radix-based patterns; semantic Tailwind v4 mapping; no third-party registries |
| Icons | Existing Lucide library; 16px navigation/action icons, 20px state icons; decorative icons hidden from accessibility tree |
| App | `apps/lms`, `@idambox/lms`, IdamBox LMS, port 3001; Next 16.3.6, React 19.2.4, strict TypeScript |
| Theme selection | `resolveLmsTheme`; build-time `IDAMBOX_LMS_THEME`, exactly `edbright|bproton`, default EdBright; invalid input fails build |
| Theme application | Root `data-theme` fixed in build output; import package theme CSS and shared semantic mapping; server environment changes after build cannot switch it |
| Theme parity | Same routes, data, focus order, copy and state coverage; no runtime picker or dark mode |
| Component boundary | Server-rendered pages/services; small Client Components only for drawer, retry and required authentication interaction |
| Styling | Semantic utilities only; no raw palette classes, colour literals or arbitrary colour overrides in feature code |

### Component inventory and intended use

Enumerated by `python3 -c 'from pathlib import Path; a=sorted(p.stem for p in Path("apps/csrm/src/components/ui").glob("*.tsx") if not p.stem.endswith(".test")); print(len(a)); print(", ".join(a))'` — 30 components — `@csrm/web@0.1.0` local component source — 2026-11-09.

Enumeration returned: alert, alert-dialog, avatar, badge, breadcrumb, button, calendar, card, checkbox, command, dialog, dropdown-menu, form, input, label, pagination, popover, progress, radio-group, scroll-area, select, separator, sheet, skeleton, sonner, switch, table, tabs, textarea, tooltip.

These are existing workspace patterns, not an installed LMS package or a closed allowlist. LMS owns its corresponding local primitive modules; do not import CSRM feature modules or silently convert local components into a shared package.

| Primitive | Intended LMS local import | Use |
| --- | --- | --- |
| Button | `@/components/ui/button` | Sign-in handoff, retry, account/sign-out; links use link semantics |
| Card | `@/components/ui/card` | Sign-in and class summaries; no nested anchor/button trees |
| Sheet | `@/components/ui/sheet` | Modal mobile navigation with title and close button |
| DropdownMenu | `@/components/ui/dropdown-menu` | Desktop account menu; keyboard support and labelled trigger |
| Skeleton | `@/components/ui/skeleton` | Bounded route and section placeholders |
| Alert | `@/components/ui/alert` | Safe error, rate limit, access refusal and membership-unavailable messages |
| Breadcrumb | `@/components/ui/breadcrumb` | My Classes to detail; current crumb plain text |
| Pagination | `@/components/ui/pagination` | Server page links, named Previous page / Next page |
| Separator | `@/components/ui/separator` | Decorative section rules |
| Badge | `@/components/ui/badge` | Only documented status text with icon; never inferred access/role claims |
| Tooltip | `@/components/ui/tooltip` | Optional redundant explanation; essential information remains visible |

Use semantic `nav`, lists and definition lists for basic structure; no primitive is needed for each HTML element. No Table, Tabs, Form, chart, editor or client query layer is required in this phase.

## Layout and responsive contract

All layout rules apply in both themes unless stated. Values below are geometry; spacing tokens are separately constrained. Use reusable semantic layout aliases in the application layer rather than scattered arbitrary values.

| Region | Contract |
| --- | --- |
| Desktop shell at ≥768px | Persistent 256px sidebar, full viewport height; no collapse toggle in Phase 5; remaining width is minmax(0, 1fr) |
| Mobile at <768px | 56px sticky header with Menu, brand/home and Account controls; page in one column; no horizontal desktop nav |
| Header ≥768px | 64px sticky top bar; page background at 95%, 8px backdrop blur and 1px border; opaque background fallback |
| Content | Max-width `--container-max:72rem`, centred within remaining space; class pages do not use full-width data tables |
| Page gutters | 16px below 640px; 24px from 640px; 40px from 1024px through `--gutter-md` |
| Page rhythm | 24px top/bottom padding on mobile; 32px desktop; page title to content 24px; section gap 32px |
| Class grid | One column below 1024px, two columns from 1024px; 24px gap; no dense third column; single item retains one column width |
| Profile | One column below 1024px, two equal sections above; each cell min-width:0 |
| Sign-in | Card max-width 448px; viewport padding 16px; card padding 24px; vertical centring only when content fits, otherwise normal scroll |
| Drawer | Left sheet width min(320px, viewport minus 32px), full dynamic viewport height; independent vertical scrolling; overlay uses `--overlay-background` |
| Class detail | Single reading column, max-width 72rem; summary, meeting, description, then modules; no second navigation column |
| Long content | `min-width:0`, `overflow-wrap:anywhere` for user text/URLs; schedule wraps; no fixed text heights, horizontal page scroll, or essential ellipsis |

**375×812:** 343px content width, 288px drawer, 56px header; classes stack, account name remains inside menu, pagination wraps. **320px:** 288px content width and drawer; full-width primary actions where needed; class title/schedule and profile email wrap without overlap. **1440×900:** 256px sidebar, 1184px workspace, 40px content gutters; two class columns. Repeat with 200% zoom and text resize; navigation collapses at the same CSS breakpoint. There is no breakpoint at a guessed device model.

No search, notification control, marketing navigation, role picker, marking queue or Student-only destination is added. Common order: Dashboard, My Classes, Profile, then account/sign-out controls. Class detail marks My Classes current; one `aria-current="page"` on its navigation entry.

### Theme character and colour hierarchy

Approximate surface allocation is a composition guide, not opacity: 60% page/card reading space, 30% navigation/grouping surfaces, at most 10% emphasis.

| Role | EdBright | BProton |
| --- | --- | --- |
| Dominant | White `--background` and `--surface` | Warm `--background` and white `--surface` |
| Secondary | Light `--sidebar`, `--surface-muted`; quiet 1px borders | Dark `--sidebar`, inset `--surface-muted`; sidebar is the sole dark section |
| Interactive emphasis | Corrected green `--primary`; no purple/blue class variants | Ink `--primary`; logo hues remain logo-only |
| Active navigation | `--sidebar-active` fill, foreground text, 2px primary bar | Same sidebar fill, inverse text and 2px inverse bar |
| Inactive navigation | `--sidebar-foreground` for required labels, icons inherit | `--sidebar-muted`, hover/current `--sidebar-foreground` |
| Links | Underlined `--text-link`; decoration uses its semantic token | Underlined ink link with secondary underline, ink on hover/focus |
| Status | Own semantic fg/bg/border + explicit icon and words | Existing semantic fg/bg/border + explicit icon and words |

Green emphasis is reserved for: the sign-in primary action, authorised Join class action, current navigation bar, inline class/route links and focus outlines. Class cards stay neutral. BProton uses ink for that same enumerable set; status colours are additional semantics, not decorative accents. EdBright's existing `--accent` remains a neutral surface alias. Success uses CheckCircle, warning TriangleAlert, refusal/error CircleAlert, information Info; always include visible text. Missing data and loading use neutral surfaces, never danger or success.

Use `--foreground` for required EdBright metadata as well as headings. Existing muted foreground/border aliases are not independently accepted as essential text/control boundaries on every surface. Do not reduce text opacity. Thin borders only group content; links, labelled controls and focus provide interaction affordances. Status text always sits on its paired background. No new input boundary problem is introduced by local credential fields.

## EdBright contrast replacement contract

**Future package change only, subject to P5-02 batch approval.** No token is modified by this document. Replace exactly these four definitions in `packages/design-tokens/edbright.css`:

| Token | Existing | Exact replacement |
| --- | --- | --- |
| `--primary` | `oklch(0.6442 0.1663 152.76)` | `oklch(0.52 0.15 152.76)` |
| `--success` | `oklch(0.527 0.154 150.069)` | `oklch(0.43 0.11 150.069)` |
| `--destructive` | `oklch(0.577 0.245 27.325)` | `oklch(0.52 0.20 27.325)` |
| `--focus-ring` | `oklch(0.841 0.238 128.85)` | `oklch(0.52 0.15 152.76)` |

Primary lightness was chosen as the lightest step of the source hue (152.76) that keeps every primary use at AA: `oklch(0.52 0.15 152.76)` (sRGB 0,128,59) gives 4.89:1 under primary foreground, 5.05:1 as link text or focus ring on white and 4.60:1 as link text on `--muted`. A darker 0.50/0.13 candidate passed with more margin but lost more of the EdBright green; the lighter step keeps the identity closer to the source (2,169,89). Because `--text-link` aliases `--primary`, link text on white and muted surfaces is covered by the same value.

Preserve all aliases: `--warning:var(--destructive)`, `--ring:var(--focus-ring)`, `--sidebar-focus-ring:var(--focus-ring)`, primary hover/active/link aliases and risk/status aliases. Primary and focus stay green; success stays green; existing warning/error red distinction remains word/icon-based. No amber palette or semantic rename is introduced. Primary foreground and all measured backgrounds stay unchanged.

Measured on 2026-11-09 by the script below, using full-precision conversion followed by sRGB clipping and WCAG linearisation. The 8-bit column separately models the existing fixture's canvas quantisation. Threshold decisions use unrounded numbers, not displayed ratios.

| Pair (foreground / background, fully resolved OKLCH) | WCAG ratio | 8-bit sRGB ratio | Required | Result |
| --- | ---: | ---: | ---: | --- |
| Primary: `0.986 0.031 120.757` / `0.52 0.15 152.76` | 4.88721474:1 | 4.88709471:1 | 4.5:1 | PASS |
| Success: `0.43 0.11 150.069` / `0.871 0.15 154.449` | 5.50990639:1 | 5.48457453:1 | 4.5:1 | PASS |
| Warning: `0.52 0.20 27.325` / `0.967 0.001 286.375` | 5.55133478:1 | 5.53830139:1 | 4.5:1 | PASS |
| Destructive: `0.52 0.20 27.325` / `0.967 0.001 286.375` | 5.55133478:1 | 5.53830139:1 | 4.5:1 | PASS |
| Focus: `0.52 0.15 152.76` / surface `1 0 0` | 5.05458979:1 | 5.05923890:1 | 3:1 | PASS |
| Unchanged foreground: `0.141 0.005 285.823` / background `1 0 0` | 19.89085494:1 | 19.89535766:1 | 4.5:1 | PASS |
| Unchanged info: `0.448 0.119 151.328` / `0.967 0.001 286.375` | 6.44632835:1 | 6.48846427:1 | 4.5:1 | PASS |

Every triplet in this table is an `oklch(...)` value. Foreground sample uses background as in the fixture; background and surface are both `oklch(1 0 0)`. No alpha is present in these pairs. Green primary conversion clips its small out-of-sRGB red component to zero; both columns explicitly use that conversion. Browser colour handling remains a separate required release check.

### Reproducible measurement

Run from repository root using Node, without dependencies or network. It reads current EdBright CSS, resolves aliases, applies only the proposed replacements in memory and checks all seven pairs. It writes no file.

```js
const fs = require('node:fs');
const css = fs.readFileSync('packages/design-tokens/edbright.css','utf8');
const tokens = Object.fromEntries([...css.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(m=>[m[1],m[2]]));
Object.assign(tokens, {
 '--primary':'oklch(0.52 0.15 152.76)',
 '--success':'oklch(0.43 0.11 150.069)',
 '--destructive':'oklch(0.52 0.20 27.325)',
 '--focus-ring':'oklch(0.52 0.15 152.76)'
});
function rgb(name) {
 const v=tokens[name], ref=/^var\((--[\w-]+)\)$/.exec(v);
 if(ref) return rgb(ref[1]);
 const [L,C,h]=v.match(/[\d.]+/g).map(Number), a=C*Math.cos(h*Math.PI/180), b=C*Math.sin(h*Math.PI/180);
 const l=(L+0.3963377774*a+0.2158037573*b)**3;
 const m=(L-0.1055613458*a-0.0638541728*b)**3;
 const s=(L-0.0894841775*a-1.2914855480*b)**3;
 const linear=[4.0767416621*l-3.3077115913*m+0.2309699292*s,-1.2684380046*l+2.6097574011*m-0.3413193965*s,-0.0041960863*l-0.7034186147*m+1.7076147010*s];
 return linear.map(c=>Math.min(1,Math.max(0,c<=0.0031308?12.92*c:1.055*c**(1/2.4)-0.055)));
}
function luminance(ch) {return ch.map(c=>c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4).reduce((s,c,i)=>s+c*[0.2126,0.7152,0.0722][i],0);}
const pairs=[
 ['primary','--primary-foreground','--primary',4.5],
 ['success','--success','--success-bg',4.5],
 ['warning','--warning','--warning-bg',4.5],
 ['destructive','--destructive','--destructive-bg',4.5],
 ['focus','--focus-ring','--surface',3],
 ['foreground','--foreground','--surface',4.5],
 ['info','--info','--info-bg',4.5]
];
for (const [id,fg,bg,min] of pairs) {
 const channels=[rgb(fg),rgb(bg)];
 const ratio=cs=>{const [a,b]=cs.map(luminance);return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);};
 const precise=ratio(channels), byte=ratio(channels.map(cs=>cs.map(c=>Math.round(c*255)/255)));
 if(precise<min||byte<min) throw Error(id+' failed');
 console.log(id,precise.toFixed(8),byte.toFixed(8),channels.map(cs=>cs.map(c=>Math.round(c*255)).join(',')).join(' / '));
}
```

Leave `bproton.css` and all its values unchanged. A separate script resolved its existing hex/alias values and calculated all seven passing ratios: foreground 16.90793202:1, primary 16.90793202:1, info 6.15797397:1, success 5.39575618:1, warning 5.20108507:1, destructive 6.00989513:1, focus 18.43382225:1. Its seven pairs must still pass the existing browser fixture after the approved EdBright-only change. Remove all five EdBright expected-failure entries and related axe allowances together; do not weaken rules or hide samples. Propagated risk, destructive-solid and link aliases must be included in future package regression checks. No risk ladder UI is in Phase 5.

## Typography

Four sizes per theme, two weights (400 and 500). Do not activate unused micro/display/table styles simply because tokens exist. Existing package typography tokens remain unchanged.

| Role | EdBright size / line-height | BProton size / line-height | Weight and family |
| --- | --- | --- | --- |
| Metadata / navigation | 14 / 20px | 13 / 20px | 400 metadata, 500 nav; sans |
| Body / actions | 16 / 24px body, 14 / 20px actions | 14 / 20px | 400 body, 500 action; sans |
| Section / wordmark | 20 / 28px | 20 / 28px | EdBright 500 sans; BProton section 500 sans, wordmark 400 display |
| Page title | 28 / 32px | 28 / 32px | EdBright 500 sans; BProton 400 display |

EdBright sans and display: `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`. Load no brand font for EdBright. BProton uses the existing local font pattern and repository assets: Plus Jakarta Sans for body/UI, Instrument Serif for title/wordmark, IBM Plex Mono only if an existing uppercase utility label is needed at an already declared size. Preserve the shared semantic fallback order including language companions; no remote font requests and no CSRM typography edits.

Tracking: body/navigation 0; action -0.025em; section -0.015em; wordmark -0.02em; page title -0.02em. These use existing semantic roles where provided. Sentence case, Australian English, no motivational scores or achievement promises. Dates use en-AU; instants use viewer zone, or UTC beside a time if unknown; never invent a zone for free-text schedules. Labels are real text, not placeholder-only hints. One meaningful h1 per page; sections use h2, class/module items h3 where needed.

## Spacing Scale

| Token | Value | Use |
| --- | ---: | --- |
| xs | 4px | Icon/label micro gap |
| sm | 8px | Inline controls, metadata lines |
| md | 16px | Mobile gutters, compact panels/nav padding |
| lg | 24px | Cards and section internals |
| xl | 32px | Major content gaps, desktop page block padding |
| 2xl | 48px | EdBright control height and generous separation |
| 3xl | 64px | Desktop header geometry |

All content padding/gaps use this set. Exceptions are existing design geometry: 40px desktop gutter from `--gutter-md`; 56px mobile header; 256px sidebar; border/focus widths; brand lockup's existing 6px padding/10px gap (BProton direction §4). These are inherited, justified values, not additions to the spacing scale. Width constraints/breakpoints, typography line heights and radii are not spacing tokens.

## Radii, borders, controls and elevation

| Item | EdBright | BProton |
| --- | --- | --- |
| Base / card | `--radius-lg:0.65rem` (10.4px at 16px root) | `--radius-lg:0.5rem` (8px) |
| Nav/compact grouping | `--radius-md:calc(var(--radius) - 2px)` (8.4px) | `--radius-md:0.375rem` (6px) |
| Small badges | `--radius-sm:calc(var(--radius) - 4px)` (6.4px) | `--radius-sm:0.25rem` (4px) |
| Buttons | `--radius-full:9999px` | Same pill/circle token |
| Borders | 1px semantic border | Same; no sidebar border, dark surface supplies edge |
| Action heights | `--control-h:48px` | 36px default / 32px small / 40px large; below 768px minimum 44px target |
| Navigation target | Minimum 48px | 36px desktop; 44px minimum mobile |

BProton pill geometry and existing lockup details follow design direction §4 exactly; no redundant sidebar section headings/tags are needed for three links. Cards use borders without shadow. Only primary actions and floating layers use the existing shadow tokens. No gradient, glass card, coloured card cover or hover scaling of an entire class card. Hit areas grow vertically with wrapped text; button labels may wrap.

## Focus, keyboard and motion

First focusable item: Skip to main content, visible on focus; main has stable target. Use landmarks header/nav/main, a named Account menu, labelled buttons and visible current-page state. Inline links underline at rest; class block links show ChevronRight and the complete class name. No click handler on an inert div. Decorative icons have `aria-hidden`; icon-only controls have names Menu, Account and Close navigation.

Focus-visible is a solid 2px outline, offset 2px, using `--focus-ring` on light surfaces and `--sidebar-focus-ring` on navigation. On BProton's dark sidebar this is the existing solid inverse token; never translucent white. Ring offset takes the actual adjacent surface colour; on primary controls it exposes the light surrounding surface. No clipping outlines, opacity reduction or reliance on box-shadow alone. At least 3:1 contrast against adjacent surfaces must be checked in rendered states, including selected nav and drawer. Forced-colours retains system focus and structural outlines.

Mobile Sheet: trigger has `aria-expanded`/`aria-controls`; opening focuses Close navigation, traps focus and makes the background inert; Escape, close button and overlay dismiss it; closing returns focus to Menu. Activating a navigation link closes it and places focus at the new page heading after navigation. Crossing to desktop closes/unmounts the drawer and restores scroll; if Menu disappears, focus goes to the current desktop link. No body scroll while modal; drawer itself scrolls. Account menu supports Arrow keys, Escape and focus return via its primitive. No menu appears over an already open drawer.

EdBright uses package 80ms micro, 120ms hover and 300ms base drawer easing; BProton uses 80ms press, 120ms hover, 180ms active bar and 260ms drawer with existing curves. BProton primary hover lifts 1px and uses its shadow token, press scale 0.995; EdBright follows the same restrained button interaction with its own duration tokens. No page entrance motion, card bounce, shimmer, carousel or automatic refresh. Skeletons are static.

Under `prefers-reduced-motion:reduce`, remove transforms, animated active-bar growth and smooth scrolling. Drawer can appear instantly; no slide, shimmer or pulsing. Focus and state changes remain visible. Capture visual comparisons with the same explicit reduced-motion setting.

## Screen and interaction contracts

### Shell and access

Resolve access request-locally from `GET /api/v1/me/access?application=lms`. Treat `menuPath` as capability keys, not hrefs. Route registry maps only known Functions and operation keys to implemented destinations. Ignore unknown keys. Dashboard/Profile remain useful without enrolment; a linked Tutor retains My Classes independently of Student enrolment. A dual Student/Tutor gets the union without a role switch.

The proposed self-only membership endpoint in P5-10 is not currently served. It requires the future approved shared batch; never call a fictional endpoint as if available. Once approved, its boolean gates later Student-only items. Until membership succeeds, no Student-only item appears; expose membership-unavailable retry separately from valid class results. A nonempty Student/Tutor class union proves no Student enrolment. Phase 5 adds no Student-only destinations.

Access loading: brand and static three-row nav skeleton, no speculative links. Access failure: shell-safe retry/sign-out, no protected page body. Never turn access refusal into an empty class list. Strapi is authoritative for every direct request regardless of visible links.

### Sign-in — /sign-in

Focal point: page title then one full-width Continue to sign in button. Lockup, title, short encouragement, identity-provider ownership note, handoff. No local credentials form. Pending changes button text to Opening sign-in… with a non-spinning progress icon; prevent duplicate handoff. Recoverable handoff failure leaves the button available to retry.

Unauthenticated root goes here; authenticated root goes to /dashboard. Preserve only validated relative return destinations /dashboard, /profile, /classes and implemented descendants. Reject external/protocol-relative/auth/error-loop/unimplemented returns, fallback /dashboard. Expired or failed-refresh session arrives with the documented re-authentication message once; no automatic retry loop. Authenticated application refusal stays a refusal. Sign-out uses the shared server-side session/realm flow; no token or credentials in browser-visible session/error text. Development identity chooser is explicitly development-only, uses fixed actors and cannot appear in production builds outside existing attested isolated tests.

### Dashboard — /dashboard

Focal point: Welcome back, {displayName}, then Your classes. Name is validated display name; if missing use Welcome back. No time-dependent greeting. Body: Continue with your classes, or check your profile. One compact greeting followed by up to six class summaries in API order. View all classes always leads to /classes; show it when the viewer has the relevant grant, without claiming an unknown total. Secondary View profile link. No marketing illustration, KPI, progress chart, recency heuristic or unsupported feed.

Student and Tutor share the layout. Empty wording differs only when Tutor assignment is confirmed; no role inference from a name or absent grant. Failure of class preview shows a section error while the greeting and permitted Profile link remain usable.

### Profile — /profile

Focal point: Profile heading, then Identity and Learner details sections. Identity has browser-safe session name/email plus effective-access display name, clearly labelled. Learner section displays only the documented own-profile fields listed below; no invented status, internal ID, guardian detail or marketing metric. Null optional values read Not provided; do not coerce them to zero or a blank success badge. Keep points, if present, ordinary supplied text rather than a prominent score.

The own-profile response has no given/family-name fields: do not invent them or port source firstName/lastName. Show the session name under Identity. Learner details use this exact optional field set: contactPhone as Phone, gender as Gender with human-readable enum labels, dateOfBirth as Date of birth (calendar date), homeAddress as Address, daySchool as School, daySchoolLevel as School year, campus as Campus using its supplied name, and points as Points in ordinary body text. Exclude guardianName/guardianEmail/guardianPhone, documentId and enrolmentSource from this shell. All string values remain escaped text; unknown enum values fail response validation rather than becoming a guessed label.

Read-only definition lists; no Edit, save, identity-management deep link or auto-create action. Identity fields are managed by Keycloak. A documented absent learner profile gives a distinct Learner details empty panel while identity remains visible. A service failure shows retry in that panel, never the absence copy.

### My Classes — /classes

Focal point: My Classes heading, then readable class names. Use the scoped typed list endpoint, page/pageSize default 25, maximum 100, server pagination. Every card contains class name; supplied subject/level, period and schedule follow as labelled metadata. Missing optional metadata uses Not provided without suppressing the class. Fallback required title is Class details, linked by validated documentId, never an exposed internal identifier.

One semantic block link per class card to /classes/[classId], with trailing ChevronRight. Joining a meeting belongs on detail so there are no nested controls or ambiguous card clicks. Keep API ordering; no full-dataset fetch, arbitrary filters, period tabs, cover image request or client roster filtering. Show pagination only with useful returned pagination; labels are Previous page / Next page and Page {page} of {pageCount}. One page needs no controls; use total only if supplied. Invalid/out-of-range query normalises through validated server logic or returns safe unavailable copy; a stale page can offer Back to first page rather than claiming no enrolment.

### Class detail — /classes/[classId]

Focal point: class name, then schedule and the authorised Join class action. Breadcrumb starts My Classes. Display subject/level/period where supplied, class description as escaped text with preserved paragraph breaks, then Modules. Display a meeting link only if returned for this caller and validated as a safe absolute HTTPS URL, without credentials or a script/data scheme. Use a labelled external link with an external-link icon, `target="_blank"` and `rel="noopener noreferrer"`; visible help says Opens in a new tab. Invalid/missing meeting URL becomes Meeting link not available; no dead control or raw unsafe URL.

Module summaries are a linear list with title, supplied description, type and dates; use documented classId filter and server pagination if separately fetched. Preserve the approved service ordering; if explicit orderIndex sorting is required use stable documentId tie-break in the service, never JSX. No module selector, content player, roster, marking tools or clickable future materials/homework/tests. Do not fetch or expose nested private content merely to fill summary space. Zero modules is an honest empty section; a modules failure has its own retry panel when the class header is valid. If the class request is refused, no detail/module/name leaks.

## Copywriting Contract

Same copy in both themes except lockup. EdBright lockup: EdBright with adjacent IdamBox LMS descriptor; BProton lockup: BProton with the same descriptor. Home links' accessible names start with the visible brand and end IdamBox LMS home. Heading text and action labels below are binding, including recovery paths.

| Element / condition | Exact copy / action |
| --- | --- |
| Sign-in heading / introduction | Sign in / Welcome back. Your classes are ready when you are. |
| Sign-in ownership note | Continue to sign in securely with your IdamBox account. |
| Sign-in primary / pending | Continue to sign in / Opening sign-in… |
| Handoff failure | We couldn’t open sign-in. Please try again. / Try sign-in again |
| Expired session | Your session has ended. Sign in again to continue. / Continue to sign in |
| Dashboard intro | Continue with your classes, or check your profile. |
| Dashboard section / actions | Your classes / View all classes / View profile |
| Student or neutral empty classes heading | No classes yet |
| Student or neutral empty classes body | Your classes will appear here when you’re enrolled. If you expected a class, contact your learning centre. |
| Confirmed Tutor empty heading / body | No assigned classes yet / Your assigned classes will appear here. If you expected a class, contact your learning centre. |
| Profile missing optional field | Not provided |
| Learner-profile absence heading / body | No learner details / Your account is available, but no learner profile is linked. If you expected learner details, contact your learning centre. |
| Identity ownership note | Identity details are managed by Keycloak. |
| Profile service failure | We couldn’t load your learner details. Please try again. / Retry learner details |
| Missing class description | No class description has been provided. |
| Missing meeting | Meeting link not available / Check your class schedule or contact your learning centre. |
| Authorised meeting | Join class / Opens in a new tab |
| Empty modules heading / body | No modules yet / Module summaries will appear here when they’re available for your class. |
| Missing module description | No module description has been provided. |
| Classes failure | We couldn’t load your classes. Please try again. / Retry classes |
| Modules failure | We couldn’t load module summaries. Please try again. / Retry modules |
| Access failure | We couldn’t check your LMS access. Please try again. / Retry access |
| Membership unavailable | We couldn’t check your enrolment. Some navigation is unavailable. / Retry enrolment check |
| Authenticated 403 heading / body | Access unavailable / Your account does not have access to this page. If you expected access, contact your learning centre. |
| Refusal recovery | Return to dashboard; if dashboard is also refused, Sign out |
| 404 or malformed class identifier heading / body | Class unavailable / This class is unavailable. Return to your classes to continue. / Back to classes |
| Generic boundary failure | We couldn’t load this page. Please try again. / Retry page |
| 429 with valid Retry-After | Please wait before trying again. / Try again after {formatted time} |
| Retry unavailable countdown | Try again after {formatted time} is plain status text; reveal Retry page only when retry is permitted |
| 429 without valid Retry-After | Please wait a moment, then try again. / Retry page (no automatic retry) |
| Stale page | This page of classes is unavailable. Return to the first page to continue. / Back to first page |
| Account controls | Account / Sign out / Signing out… |
| Sign-out failure | We couldn’t finish signing you out. Please try again. / Retry sign-out |
| Navigation | Dashboard / My Classes / Profile / Menu / Close navigation / Skip to main content |
| Loading announcements | Loading page / Loading classes / Loading learner details / Loading module summaries |
| Pagination | Previous page / Next page / Page {page} of {pageCount} |

No destructive data operation exists. Sign-out is a reversible account action applied directly, with pending feedback; no deletion-style confirmation dialog is needed. Contact your learning centre is instructional text, not a fabricated contact link.

## State matrix

These outcomes apply at every breakpoint and in both themes. Copy is referenced from the preceding contract rather than replaced by raw transport errors.

| Surface | Loading | Empty / absent | Populated | Error / partial | Permission denied |
| --- | --- | --- | --- | --- | --- |
| Shell/navigation | Three fixed skeleton rows; access loading status | Granted Dashboard/Profile remain without enrolment | Three implemented destinations filtered by access; current state | Retry access; membership failure distinct; keep only verified safe navigation | Authenticated refusal panel; sign-out available; no protected payload |
| Sign-in | Button pending handoff, disabled duplicate action | Default welcome; no form fields | Successful handoff then safe return | Handoff/session-expiry copy and explicit retry | Account/application refusal after authentication; no redirect loop |
| Dashboard | Heading placeholder plus two class skeletons | Audience-specific no-classes panel | Up to six summaries, no invented total | Section retry with greeting/Profile still available | Page or section refusal, no cached class data |
| Profile | Two definition-list skeleton groups | Learner absence and optional-field states distinct | Own identity/learner details | Identity persists when safe; learner retry panel | Learner refusal stays refusal, not absent learner |
| My Classes | Four bounded card skeletons | No-classes panel only after successful empty response | 1..25 cards, returned pagination | Retry classes; stale-page recovery separate; malformed response is failure | Refusal, no leaked class names/counts |
| Class detail | Title/description and three module-row skeletons | Missing metadata / no modules / no meeting separately | Class summary and paginated module summaries | Module retry with valid class header; class failure replaces detail body | Generic refusal; foreign/missing record must not be confirmed |

RSC loading boundaries preserve stable shell dimensions. Skeletons are `aria-hidden`; one polite status message per pending region, `aria-busy` on that region only. No spinner-only full-screen state. Errors are readable alerts on arrival, no repeated live announcement during rerender. Retry acts on the failed boundary/request only and makes no unbounded automatic loop. Unknown/network/offline errors use the same safe failure path; no optimistic writes exist. For auth/session uncertainty, show no private cached body.

## UI Considerations

Kind confirmation was performed non-interactively from the actual surfaces, using explicit kind overrides rather than trusting keyword detection. The compiled UI-consideration probe classified these records and verified 40 applicable considerations: 40 resolved explicitly, 0 backstop, 0 unresolved and 0 unclassified. All applicable categories below are resolved with explicit acceptance truths; there are no deferred questions or generic backstop promises.

| Element ID | Surface | Confirmed element kinds |
| --- | --- | --- |
| E1 | Shell navigation, drawer and account controls | nav, interactive-control, static-content |
| E2 | Sign-in handoff action and explanatory text | interactive-control, static-content |
| E3 | Dashboard class preview and welcome copy | list-collection, static-content |
| E4 | Profile definition lists and supplied fields | list-collection, static-content |
| E5 | My Classes cards and pagination | list-collection, nav, interactive-control, static-content |
| E6 | Class detail and module summaries, meeting action | list-collection, interactive-control, static-content |

These six surfaces require no credential form and no remote media. Local brand mark is decorative and has a text lockup fallback; missing mark never removes navigation or its accessible name.

| Category | Element(s) | Status | Resolution / Reason |
| --- | --- | --- | --- |
| empty | E3, E4, E5, E6 | ✅ covered | Successful zero results show the relevant copywriting row; absent learner, absent optional metadata, empty modules and no classes remain distinct. A failed/refused request never becomes empty. |
| loading | E1..E6 | ✅ covered | State matrix fixes bounded skeleton counts or button pending feedback and polite status; no speculative grants or duplicate handoff. |
| error | E1..E6 | ✅ covered | Failed region has its exact copywriting recovery action; preserve only safe independently successful content; 403/404/429/expiry have separate handling. |
| populated | E3..E6 | ✅ covered | Screen contracts fix normal content/order and maximum preview/page size; no invented totals, fields or interactive future workflows. |
| partial | E3..E6 | ✅ covered | Optional values read Not provided, description/meeting use specific fallback copy; valid class/profile content survives independent subordinate failures. |
| overflow | E1..E6 | ✅ covered | Narrow layout wraps names/email/schedules without horizontal page scrolling; drawer scrolls vertically; pagination wraps; no essential truncation. |
| zero-one-many | E3..E6 | ✅ covered | Zero uses empty panel, one occupies one grid slot, many respects scoped pagination; definition-list fields retain labels at all cardinalities; no unnecessary pagination at one page. |
| long-text | E1..E6 | ✅ covered | Complete names/labels remain accessible and wrap; buttons grow; email/URL/string content uses overflow-wrap; title does not overlap actions at 320px or 200% zoom. |

No unclassified surface is silently dismissed. Motion, accessibility, safe navigation, authentication and record scope remain prose-owned acceptance requirements in addition to these shape categories.

## Decision carry-forward and execution gates

| Context decision | Binding disposition |
| --- | --- |
| P5-01 | Fixed decisions preserved; system sans supersedes obsolete font wording; contrast criterion remains mandatory |
| P5-02 | Future reviewable digest-bound batch names csrm/lms, and iam only for identity changes; exact files/contracts/catalogue impacts, compatibility, checks and rollback precede operator checkpoint; specification approval supplies no implementation approval |
| P5-03 | Local uncommitted specification only; source read-only; no secrets, dependency/history copying, branch switching, nested-history merge, network or automatic continuation; all future disposable artifacts remain in repository-owned ignored paths |
| P5-04 | Workspace versions, strict TypeScript, port 3001 collision failure, minimal app dependencies and existing test conventions |
| P5-05 | Shared web-auth/Keycloak adapter, eight-hour session and refresh margin, cookie/callback isolation from CSRM; current caller bearer through shared typed client; protocol auth handlers are the sole no-BFF exception |
| P5-06 | Root/safe-return/expiry/sign-out/refusal rules fixed by screen contracts; no local identity forms |
| P5-07 | Explicit fixed development actors: two Students in different classes, linked Tutor, dual-application Tutor/Analyst, no-enrolment and Tutor-plus-Student fixtures; mutually exclusive OIDC/development modes; retain bridge-header/attestation contracts and false tracked enablement flags |
| P5-08 | Request-local effective-access read, capability-key registry, no inferred grants; Strapi enforces record access |
| P5-09 | Dashboard, My Classes, Profile only; Student/Tutor union; no premature routes or role switch |
| P5-10 | Proposed self-only membership boolean remains an unapproved contract gap; no new entity, count or class IDs; future operation joins existing role Functions, scope, OpenAPI, inventory and matrix; failure hides Student-only navigation |
| P5-11 | Scoped dashboard preview max six, API order, no unsupported KPI/recency/feed or partial-page total |
| P5-12 | Own profile read-only, absence separate from failure; identity facts only supplied; no auto-create |
| P5-13 | DocumentId class routes, validated server pagination/filter, safe description/meeting, no roster or future workflow controls |
| P5-14 | Explicit loading/empty/error/refusal/404/429/expiry semantics; no private transport detail in copy or logs |
| P5-15 | LMS-generated paths from shared local spec; shared strapi-client; /api base plus /v1 paths; shared external schemas; server-only services/mappers outside JSX; private/no-store responses and no cross-user cache |
| P5-16 | Both build-time themes, exact visual values and correct local/system typography; no runtime picker/dark mode |
| P5-17 | Four exact definition replacements resolve five failing pairs; seven-pair proof; BProton unchanged; future fixture failure list empty and axe allowances removed |
| P5-18 | Deterministic before/after shared-token evidence required before token input change; actual LMS builds in both themes |
| P5-19 | Persistent desktop/modal mobile navigation, keyboard, responsive parity, landmarks and non-colour-only states |
| P5-20 | Full standing gate applies to every future plan, including shared-contract approval dependencies; no targeted test substitutes |
| P5-21 | Current macOS i7-8750H/16 GiB gate host; portable root commands, current Node/pnpm, quiet host and recorded workers; serial backend-dist consumers, isolated DB/ports/builds; unavailable prerequisites stay blocked |

P5-20 standing gate remains exact: `pnpm --dir apps/backend test` with unchanged CSRM authorisation matrix; `pnpm --dir apps/csrm typecheck`; `pnpm --dir apps/csrm test --maxWorkers=6`; `pnpm --dir apps/csrm test:e2e`; `pnpm --dir apps/csrm api:check`. Any shared-backend/specification change additionally runs `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` with unchanged budgets. Include approved gap evidence for shared contract/content-type changes. These are later execution gates, not checks claimed by this specification.

## Verification acceptance contract

Before changing shared token inputs, freeze deterministic CSRM before captures: fixed seed clock, actors/routes, browser/version, viewport/device scale, fonts-ready wait and motion. Capture twice per cell; refuse unstable cells. Retain manifests, captures/diffs, revision/tree and exact commands in repository-owned ignored evidence directories. After the approved change compare the same CSRM matrix unchanged; no historical exception supplies a new waiver.

Verify actual LMS builds separately for EdBright default and explicit BProton. Assert computed root theme, families/fallbacks, typography, radii, control dimensions, SSR initial state and post-build environment immutability; reject invalid theme. The isolated CSS fixture alone cannot prove application theming. All seven measured pairs pass in both themes; EdBright expected failure list becomes empty. Axe WCAG 2.2 AA runs without contrast exclusions.

For both themes at 375×812 and 1440×900, plus 320px reflow/overflow and 200% zoom: cover sign-in, dashboard, profile, classes, detail, open drawer/account menu and loading/empty/populated/partial/error/refusal states. Include keyboard-only skip/navigation/drawer Escape/focus return, long names and schedules, reduced motion, forced-colours focus, zero/one/many classes and modules. Use fixed actors for enrolled Students, separate-class foreign URL, Tutor without Student membership, dual Tutor/Student, no-enrolment and dual-application Tutor/Analyst. Assert no roster/guardian/internal-ID leaks and no false empty state on service refusal.

Later implementation also proves shared-package checks; LMS build/typecheck/lint/Vitest/Playwright/api:check; stale-schema negative control; successful sign-in/refresh, failed refresh, hostile returns, cookie isolation, two independent users, inactive/app-disabled users, cross-application credentials and production development-bridge refusal. Use injected/stubbed transports or isolated local configuration rather than live external services. Set `pnpm_config_verify_deps_before_run=false`, preserve existing performance budgets, prevent idle sleep for long gates and isolate shared backend build consumers. Missing local prerequisites and unapproved changes remain blocked. No browser, auth, performance or implementation tests are claimed by the specification checker.

## Registry Safety

| Registry | Blocks used | Safety gate |
| --- | --- | --- |
| shadcn official / existing workspace local source | Button, Card, Sheet, DropdownMenu, Skeleton, Alert, Breadcrumb, Pagination, Separator, Badge, Tooltip | Official/local patterns only; no third-party registry or executable installation used |

## Checker Sign-Off

| Dimension | Verdict | Evidence |
| --- | --- | --- |
| 1 Copywriting | PASS | Specific actions, complete empty/error/refusal/recovery copy; no destructive data workflow |
| 2 Visuals | PASS | Focal point per screen, surface hierarchy, named icons, layout and state matrix |
| 3 Color | PASS | Enumerated emphasis usage, semantic status groups, exact replacement values and computed seven-pair contrast proof |
| 4 Typography | PASS | Four sizes per theme, two weights; body line heights; locked system/local families |
| 5 Spacing | PASS | Seven-value standard scale; inherited geometry exceptions explicitly justified by authoritative tokens/direction |
| 6 Registry Safety | PASS | Official/local primitives only; no third-party registry |
| 7 Inventory Provenance | PASS | Reproducible enumeration of 30 local components with source package/version and date |

**Approval:** approved 2026-11-09, seven dimensions passed. Compiled consideration coverage: 40/40 explicitly resolved; 0 unresolved, 0 backstop, 0 unclassified. Review performed inline as a separate document-check pass. This is approval of the contract only; implementation, shared-batch approval and browser acceptance remain future gates. See [05-UI-SPEC-CHECK.md](05-UI-SPEC-CHECK.md) for the check record.

