# Phase 10: Role-correct journeys and error recovery — Research

**Researched:** 2026-11-25
**Workstream:** lms · **Milestone:** v1.1
**Confidence:** HIGH for repository evidence; framework guidance is cited separately.

<user_constraints>
## User Constraints (from CONTEXT.md)

The following locked decisions and discretion/deferred text are retained verbatim. The binding resolution immediately below supersedes their unresolved P10-14/P10-15 wording.

## Implementation Decisions

### Role-correct class items and Profile

- **P10-01 — Fixed orchestrator decision, UIX-02:** Tutors get no new server-side access to class materials or announcements. Render these items as labelled non-links, retaining their titles and explanatory text such as "Students open this from the class page". No href, click handler, misleading link styling, disabled-link focus stop or Retry. Apply this consistently to every place these items appear on a Tutor class page; do not add a read just to populate a new section. **Reason:** stays inside `apps/lms`, needs no shared-backend change or contract gap, fails closed, and is reversible through a later contract-gap batch.
- **P10-02 — Recommended homework fallback:** Use a labelled non-link for Tutor writing-homework module items, for example "Student homework; review submissions from Marking". The current queue accepts page/pageSize/classId, and the API additionally accepts `queue=awaiting-marking`; neither accepts homework identity. Filtering one returned page would give incomplete results, while scanning further pages adds reads. Do not link to a Student homework page or substitute an unfiltered queue and call it homework-filtered. **Reason:** the user's conditional requirement for a complete filter without new API reads is not met by current code/contract. Keep the existing Marking navigation available. Reconsider only if research proves a complete existing filter with no additional reads; otherwise this fallback is locked for this phase.
- **P10-03 — Recommended test destinations:** Preserve Tutor links to the existing `/tests/[testId]/preview` and `/tests/[testId]/insights` according to their existing explicit capabilities; Student class items retain their Student destinations. Keep class/module context on routes that require it. **Reason:** these Tutor pages are implemented and avoid the Student enrolment branch without widening grants. Keep destination selection in a typed feature model/service, outside JSX; non-link presentation belongs in that same model.
- **P10-04 — Fixed Profile outcome, recommended presentation:** A Tutor's Profile shows Identity/account information without any "Learner details", "No learner details", learner loading message or learner Retry. Avoid the learner-profile read for the Tutor presentation. Preserve the enrolled Student profile. Check Tutor, Tutor Analyst and the existing isolated Tutor/Student fixture; Tutor presentation must not be inferred from the Student birthright. **Reason:** D-25 means all Tutors have the birthright, which is insufficient to identify a learner. No new role, edit form or Tutor-profile endpoint is needed.

### Missing class context and honest retry

- **P10-05 — Fixed missing-context outcome:** A material or announcement URL without a usable required `classId` shows "Open this from your class", a short explanation and "View my classes" linking to `/classes`. Validate query input before content reads. Do not guess a class, enumerate classes to discover one, or show Retry for missing/malformed context. Preserve optional module context when valid. **Reason:** repeating a request cannot supply missing URL context; the classes page is an existing working recovery route.
- **P10-06 — Recommended deterministic refusal recovery:** Wrong-role, denied and not-found content states offer a safe return to classes, with neutral copy that reveals no restricted title or existence. Session expiry uses the existing sign-in recovery with a validated return destination. A directly entered Tutor material/announcement/homework URL must never imply that enrolment is the Tutor's remedy. **Reason:** removing misleading links does not remove direct URL entry or replace the existing server checks.
- **P10-07 — Fixed Retry rule, recommended classification:** Retry only transient network failures, temporary service failures and rate limits. Respect validated Retry-After timing. No Retry for missing context, malformed input, refused/not-found content, expired credentials, malformed payloads or terminal exam states. Do not treat every `unavailable` or every non-200 as transient; preserve enough typed evidence to distinguish them. **Reason:** the current generic result mapper merges several causes and currently permits futile recovery controls.
- **P10-08 — Recommended action hierarchy:** Each failure has one primary next step that works and concise cause/action copy. Preserve safe existing recovery controls and answer state; prevent duplicate Retry/refresh actions in the surfaces touched here. **Reason:** UX-02 is about recoverability. The application-wide state-family conversion remains Phase 11.

### PublicFrame and error boundaries

- **P10-09 — Fixed shared frame, recommended layout:** One reusable `PublicFrame` renders the theme-appropriate existing brand lockup plus visible "IdamBox LMS", consistent semantic gutters/background/typography and a skip link targeting the page's single `main#main-content`. Reuse the sign-in card pattern for compact forms/fallbacks and allow a wider content option for the exam player. No duplicate header, nested main or duplicate main id. **Reason:** UX-12 identifies three incompatible frames; the player needs more reading width than sign-in. EdBright remains the default; BProton retains its existing mark; do not invent an EdBright logo.
- **P10-10 — Recommended frame integration:** Share PublicFrame across sign-in, enrol, exam, root not-found and global-error, including relevant loading/error rendering. Keep it independent of authenticated shell/access reads. Ensure the global-error fallback can render its own required document shell, theme and brand when the root layout fails, with no dependency on that failing provider tree. **Reason:** a public or fatal-error page must remain usable without an authenticated session or successful root layout. Exact component boundaries are a research task.
- **P10-11 — Recommended boundary coverage:** Add branded root not-found and global-error and cover exam loading/errors; ensure sign-in and enrol application errors also reach a branded recoverable boundary. Use plain next-step text and no raw exception/stack details. Unknown URLs get "Go to sign in"; application failures retain a working navigation escape. Offer "Try again" only when the failure is classifiable as transient; an unknown fatal error can simply offer a way back. **Reason:** C-04 includes failures outside `(protected)`; global-error alone does not establish all route-level error coverage.
- **P10-12 — Recommended accessibility and design:** Keyboard focus must reveal the skip link and reach main on all five surfaces. Keep one meaningful h1, accessible action names, visible focus and responsive layout at required widths in both build themes. Use existing semantic styles and shadcn primitives; no new runtime dependency is anticipated. **Reason:** the shared public frame must carry the same accessible foundation as the protected shell without importing the whole shell.

### Exam-link outcomes: requirement retained, conflict flagged

- **P10-13 — Fixed desired outcome, recommended copy:** UIX-03 still requires distinct invalid, expired, closed and used states, each with an explanation and next step. Suggested headings: "This test link is not valid", "This test link has expired", "This test is closed", and "This test has already been submitted". Give a plain instruction to contact the learning centre for help/a replacement where appropriate; do not invent a centre address, phone number, resend API or automatic reissue. No terminal Retry. **Reason:** a taker needs useful guidance without implementation terms or unsupported actions.
- **P10-14 — Blocking evidence for full UIX-03 acceptance:** The approved `docs/contract-gaps/lms-exam-link-contract.md` requires the same 404 body for missing/unknown/malformed/expired/submitted/revoked/superseded/unusable links. Phase 8 P8-11 fixes this rule. Current backend admission/controller code implements it; `LmsExamSessionResponse` carries no failure discriminator. A fresh visit to a well-formed unusable token cannot reliably distinguish expired, closed and used inside `apps/lms`. **Reason:** neither URL shape nor a generic 404 proves a cause. Do not decode the opaque token, inspect backend data, probe another endpoint, trust a query parameter or fabricate state to pass a test. This flags a conflict with an approved prior decision; it does not reopen D-17 or approve changing uniform refusals.
- **P10-15 — Recommended safe handling pending resolution:** Use distinct messages only when existing trustworthy information actually supports them (for example a successful submission acknowledged in the current flow, or expiry of an admitted session). First redemption is resumable and is not itself "used up". For an ambiguous 404, retain a branded neutral unusable-link explanation and centre-contact guidance. Research must map all existing signals and tests; the planner must mark the fresh-visit distinction as unresolved and must not claim Phase 10 success criterion 4 fully met by generic copy or four mocked variants. **Reason:** this permits the independent UI work while honestly preserving a requirement that cannot be fully satisfied under current constraints. A future resolution needs either an explicit requirement amendment or a separately approved contract change, neither granted here.
- **P10-16 — Recommended navigation amendment, explicitly flagged:** The newer Phase 10 audit calls for a "Go to sign in" escape on terminal exam states, conflicting with Phase 8 P8-12's no-signed-in-page-link preference. Follow the newer phase direction for that recovery link only; sign-in is optional and leaves the exam flow. Never require sign-in to take a valid exam, read an Auth.js session, set a login cookie or forward bearer credentials in the exam transport. **Reason:** a public sign-in escape is a working next step while D-17's single-test token boundary remains intact. Active player behaviour and saved answers remain unchanged.

### Planner discretion

- Exact component placement, names, neutral failure wording and plan split, subject to the outcomes above; prefer small reusable feature modules and existing primitives.
- Choose shared route boundary placement without changing public/protected admission semantics. Identify the client-safe theme/style dependencies needed by global-error.
- Research may refine signal mapping, but cannot silently resolve P10-14 by relaxing a security contract or reducing the requirement. Record the unresolved acceptance gap in research and plans.

## Deferred Ideas

- Server-side Tutor access to class materials and announcements through a later approved contract-gap batch; no such record or backend implementation in this phase.
- A complete homework-scoped marking queue if it needs new reads or an API filter. Keep it separate from Phase 13's existing queue/list redesign unless explicitly scheduled.
- Any exam-refusal discriminator/contract amendment needed to resolve P10-14 requires separate authorised scope and approval. UIX-03 remains in Phase 10; its unmet acceptance is flagged, not silently moved to a backlog.
- Application-wide PageHeader/Field/StatePanel/guard migration (Phase 11), marking workspace (12), dashboards/lists/progress (13), navigation/media/copy/dark-mode decision and whole-app closeout (14).
- Deferred v1.0 UAT and decisions D1..D8, audit F2/live video work, missing verification/Nyquist and Phase 7 evaluation gaps retain their separate brief.
</user_constraints>

## Binding resolution and unattended choices

[VERIFIED: user planning instruction, 2026-11-25] P10-14 is resolved for this planning run. The approved uniform-refusal contract and P8-11 remain unchanged. **Fresh-visit cause distinction is deliberately not shown because of the uniform-refusal contract.** A fresh unusable link uses one branded neutral heading, “This test link can't be used”, explains that it may be not valid, expired, already submitted or closed, offers contact with the learning centre for a new link and “Go to sign in”, and offers no Retry. Locally malformed token shape is the explicitly authorised exception: detect it client-side before any request and show “This test link is not valid”. Distinct expired, closed and used states require trustworthy existing in-visit evidence. This instruction supersedes the copied context's unresolved-acceptance wording; no backend discriminator, probe, token decoding or contract amendment is planned.

[VERIFIED: user planning instruction, 2026-11-25] Recommended options are selected without an operator: research first, retain the labelled Tutor homework fallback, reuse existing theme/brand/UI primitives, use four small plans, and verify through targeted automated checks. Reasons: the phase crosses role presentation, typed recovery and framework boundaries, while the existing marking filter cannot identify homework. No new runtime dependency, shared tooling change, backend change or source-checkout access is needed. Execution is not started. Nothing is pushed.

## Summary

[VERIFIED: apps/lms/src/features/classes/classes-service.ts:65-101] Class resources currently have the shape `resources: { title: string; href: string }[]`. Test links already branch on `studentTests`, `preview` and `insights`; material and Writing homework links do not. Extend this feature model with an explicit presentation discriminator and stable item identity, retaining titles and explanatory non-link copy. Keep role decisions outside JSX. Cover module lists and the separately rendered class Materials/Announcements sections without introducing new reads for Tutors.

[VERIFIED: apps/lms/src/features/shell/result.ts:1-34] Existing failures distinguish `reason: 'malformed' | 'service' | 'network'`, but `default: return { status: 'unavailable', reason: 'service' };` merges unknown responses into temporary-service wording. Preserve enough app-local typed evidence for a conservative retry decision and apply it only to touched surfaces. Do not perform the Phase 11 application-wide StatePanel migration.

[VERIFIED: apps/lms/src/app/layout.tsx:1-22; apps/lms/src/app/(public)/layout.tsx:1-10; apps/lms/src/app/exam/[token]/page.tsx:19] Public pages currently obtain branding and main landmarks at different levels. PublicFrame should own the single main and skip link. Global-error must include a document shell and import its own style/theme/font dependencies rather than assume RootLayout ran.

**Recommendation:** deliver role-correct class journeys first, typed deterministic/transient recovery second, shared public/fatal-error framing third, and evidence-based exam outcomes fourth. Each is a vertical slice with its own tests. [VERIFIED: locked P10-01..P10-16 and user scope]

## Project Constraints (from AGENTS.md)

[VERIFIED: AGENTS.md] Use strict TypeScript, App Router and Server Components first; isolate required interactivity. Use shadcn/ui before custom primitives, semantic tokens and accessible responsive layouts. Keep domain logic outside JSX and API calls in the typed API layer; validate external input with shared schemas. Keep Strapi as the production API and authorisation boundary, Keycloak as authentication, and preserve Role → Function → FunctionAPI plus record-level isolation. Navigation is presentation, never authorisation. Restricted records remain isolated; assistance remains advisory and cannot release an assessment or mark. Preserve JDL terminology, test every material workflow, and add dependencies only for a concrete reason. Never commit secrets, move node_modules, or merge nested history. Follow repository-relative document paths, existing issue/domain conventions and application workstreams. All implementation targets remain within apps/lms; no backend, shared package or contract changes.

## Architectural Responsibility Map

| Capability | Primary owner | Boundary to preserve |
|---|---|---|
| Class destinations and labelled non-links | Frontend server feature model | Existing explicit capabilities and Student membership; server authorisation unchanged |
| Tutor Profile presentation | Frontend server | Resolve audience before learner read and before loading fallback |
| Missing context and response recovery | Shared app-local schemas and feature services | No guessed class, discovery reads, arbitrary page fetch or facade |
| PublicFrame and fatal fallback | Presentation components and route conventions | No shell/access/session dependency; one main |
| Exam outcomes | Token-only server service plus interactive player | Uniform refusal; trusted admission clocks; acknowledged submission |

All rows are recommendations implementing P10-01..P10-16; the existing transport boundaries are evidenced in the files below. [VERIFIED: apps/lms/src/features/classes/classes-service.ts:162-194; apps/lms/src/features/exam/exam-service.ts:17-49]

## Standard Stack

Use the installed stack without installs or upgrades. These are repository-pinned values, not claims about latest registry releases. [VERIFIED: apps/lms/package.json:18-52]

| Tool | Pinned value quoted from manifest | Purpose |
|---|---|---|
| Next.js / React / TypeScript | `"next": "16.3.6"`, `"react": "19.2.4"`, `"typescript": "5.9.3"` | App Router, components and strict types |
| zod | `"zod": "4.4.3"` | Existing shared validation |
| Vitest | `"vitest": "4.1.11"` | Component and feature tests |
| Playwright / axe | `"@playwright/test": "1.58.2"`, `"@axe-core/playwright": "4.11.0"` | Browser workflows and accessibility |

Package legitimacy audit: not applicable; no packages are proposed for installation. No registry calls are needed for reuse of pinned dependencies. [VERIFIED: user scope; P10-12]

## Architecture Patterns and implementation map

### Role-aware class resources and Profile

[VERIFIED: apps/lms/src/features/classes/classes-service.ts:87-101] Current access is `ModuleResourceAccess = { studentTests: boolean; preview: boolean; insights?: boolean }`; material, recordings, homework-video and Writing homework destinations are assembled together. Add audience/presentation information to that model, keeping existing Tutor preview and insights capability checks. Preserve Student destinations, including class/module context for media. Do not remove recordings or homework-video links that are valid for the role.

[VERIFIED: apps/lms/src/app/(protected)/classes/[classId]/page.tsx:30; apps/lms/src/features/media/class-materials.tsx:4-14; apps/lms/src/features/announcements/class-announcements.tsx:4-14] The class page separately composes `ClassAnnouncements` and `ClassMaterials` in addition to module resources. Tutor material/announcement items already present in admitted data must render labelled non-links consistently. Do not call their Student-only list services merely to obtain titles; skip unavailable sections instead of generating denied reads or enrolment notices. A dual Tutor/Student fixture must still receive the locked Tutor presentation.

[VERIFIED: apps/lms/src/features/marking/marking-schema.ts:14-18; docs/references/specification.json:35149-35206] Marking query keys are `'page', 'pageSize', 'classId'`; the API adds `"queue"` with `"awaiting-marking"`. There is no homework selector in these opened query definitions. The complete homework filter condition in P10-02 is not met. Retain a labelled Writing homework non-link and existing Marking navigation; no filtered-page illusion and no scan of additional pages.

[VERIFIED: apps/lms/src/features/access/membership-schema.ts:5-16] Membership provides `hasStudentEnrolment: z.boolean()` and `hasStudentNavigation` checks confirmed enrolment. [VERIFIED: apps/lms/src/features/classes/classes-service.ts:201-205] Existing Tutor audience uses `hasCapability(shell.access, markingCapability)`. Use explicit Tutor capability before Student membership for the locked Tutor Profile outcome; avoid inferring learner identity from birthright. Validate dual-role handling without adding a role endpoint.

[VERIFIED: apps/lms/src/app/(protected)/profile/page.tsx:19-27; apps/lms/src/features/profile/profile-view.tsx:17-38] Current Profile always calls `getProfile()` and its Suspense fallback says `Loading learner details`. Resolve presentation before rendering that learner branch; Tutor gets identity/account only and no learner read, wording, loading or Retry. Preserve enrolled Student details. Cover initial render and retry server action, not just visible section removal.

### Typed failure recovery

[VERIFIED: apps/lms/src/features/shell/result.ts:23-34] Response mapping is `401 → 'expired'`, `403 → 'refused'`, `404 → 'not-found'`, `429 → 'rate-limited'`; other statuses collapse to `'unavailable'/'service'`. Extend app-local classification conservatively with optional HTTP evidence or an equivalent typed discriminator, preserving existing consumers. A transient allow-list should include network failures and recognised temporary service statuses; unknown or malformed responses are non-retryable. Ensure thrown parsing failures do not become network retries. Rate limit uses existing validated Retry-After parsing, never raw header text.

[VERIFIED: apps/lms/src/features/shell/state-panel.tsx:31-58] StatePanel presently requires `retryLabel: string; retry: SectionRetry` and conditionally renders the Retry based on timing, not failure kind. Add an optional recovery/action API compatibly or use a small app-local recovery component; do not attach dummy retries to deterministic states. Preserve pending and rate-limit timing behaviour. Do not reuse SectionRefusal in PublicFrame: it imports the protected account-menu recovery.

[VERIFIED: apps/lms/src/app/(protected)/materials/[materialId]/page.tsx:12-15; apps/lms/src/app/(protected)/announcements/[announcementId]/page.tsx:10-13] Both routes parse context before content reads but treat parse failure as refusal. Render “Open this from your class” first for absent/malformed required class context, with `/classes` recovery and no read or Retry. Use neutral classes recovery for wrong-role/denied/not-found content, and a validated sign-in return for expired credentials. Tutor direct URLs must not use the learner enrolment remedy. Retain valid optional module context.

[VERIFIED: apps/lms/src/features/media/material-service.ts:32-42] Material detail currently takes only `materialId`, unlike announcement detail's explicit class argument. Do not invent a new query parameter or contract; server record scope remains authoritative. Wrong-class/direct URL tests should verify safe outcomes and absence of leaked restricted content using the existing service contract.

### PublicFrame and boundaries

[VERIFIED: apps/lms/src/components/shell/app-shell.tsx:13-18] Existing pattern is `<a href="#main-content" className="lms-skip-link">` and `<main id="main-content" tabIndex={-1}>`. Reuse this in a server-compatible, client-importable PublicFrame that owns the landmark; compact card and wide player variants are presentation choices. Remove nested main and duplicate headers from all integrations.

[VERIFIED: apps/lms/src/components/shell/brand-lockup.tsx:11-19] Existing lockup branches on `compiledTheme() === 'bproton'` and displays `'BProton' : 'EdBright'`; only the former includes the decorative existing mark. Pair it with visible IdamBox LMS. Do not add an EdBright logo.

[VERIFIED: apps/lms/src/app/layout.tsx:1-20; apps/lms/next.config.ts:10-15,39-55] Root layout imports `@lms-theme.css`, `./globals.css`, and `fontVariableClassName` from `@lms-fonts`, sets `data-theme={compiledTheme()}`, and injects ValidationConfig. Config selects font aliases per compiled theme and inlines `IDAMBOX_LMS_COMPILED_THEME`. Global-error must import the style/font dependencies itself and set theme/font attributes on its own html/body, without importing RootLayout, ValidationConfig, shell access or session providers. Verify compiledTheme and BrandLockup through a client bundle and production fatal-error render in both themes; avoid runtime providers.

[CITED: https://nextjs.org/docs/app/api-reference/file-conventions/error] Error boundaries are Client Components; same-segment layout errors need a parent boundary, while root layout errors require global-error. [CITED: https://nextjs.org/docs/app/api-reference/file-conventions/not-found] A custom not-found controls fallback markup. Use root not-found for the requested root fallback and actual unknown-route coverage; no experimental global-not-found change is required by this scope.

Recommended route ownership: one PublicFrame under components/shell; root not-found renders it, global-error renders document + it, sign-in renders it, public layout wraps enrol and its errors/loading, exam layout wraps exam page/errors/loading. Add root app error if needed for public application errors. Each boundary must avoid double wrapping. Never expose exception message/stack or add unconditional Try again for unknown errors. Production-equivalent fault injection belongs in an attested app-owned test harness, without a generally accessible fault endpoint. [VERIFIED: P10-09..P10-12; apps/lms/e2e/harness.ts:7-27]

## Exam Signal Map — binding P10-14 resolution

| Existing signal | Evidence and exact values | Permitted conclusion |
|---|---|---|
| Local token shape | `z.string().regex(/^[A-Za-z0-9_-]{43}$/)` [VERIFIED: apps/lms/src/features/exam/exam-schema.ts:3] | Client-side malformed shape is not valid; no exam request/action. Keep server validation as defence in depth. |
| Fresh refusal | Contract says `404 for every unusable token` and `one identical body` [VERIFIED: docs/contract-gaps/lms-exam-link-contract.md:65-67] | Neutral unusable state; never expired/closed/used inference. Fresh cause distinction deliberately omitted. |
| Admitted session | `test: definitionSchema`, `attempt: ...nullable()`, `expiresAt: z.iso.datetime({ offset: true })` [VERIFIED: apps/lms/src/features/exam/exam-schema.ts:4-8] | Trusted test definition and link window are available only after successful admission. No failure discriminator. |
| Test dates | `startDate: instant.optional(), endDate: instant.optional(), dueDate: instant.optional()` [VERIFIED: apps/lms/src/features/tests/test-schema.ts:10-12] | Previously admitted endDate crossing can support closed. dueDate is not closing evidence. An unsignalled revocation cannot be called closed. |
| Player link window | `linkExpiresAt: session.expiresAt` and `startedAt`, `elapsedSeconds`, `receivedAt` [VERIFIED: apps/lms/src/features/exam/exam-service.ts:33-38] | Expired when actual admitted link window ends using existing skew-safe clock; no token decoding. |
| Player duration | `durationSeconds` plus `startedAt`, `elapsedSeconds`, `receivedAt` [VERIFIED: apps/lms/src/features/tests/test-schema.ts:36-38] | Existing countdown and auto-submit remain; distinguish duration end from unknown refusal. |
| Submit safety margin | `LINK_SUBMIT_MARGIN_SECONDS = 60` and `Math.max(0, linkRemainingSeconds(timing, now) - LINK_SUBMIT_MARGIN_SECONDS)` [VERIFIED: apps/lms/src/features/tests/timer.ts:15-30] | The early-submit margin is not actual link expiry. Keep auto-submit and saved-answer handling; do not prematurely show expired. |
| Current-flow receipt | `attemptStatus: z.literal('SUBMITTED'), submittedAt: z.iso.datetime({ offset: true })` [VERIFIED: apps/lms/src/features/exam/exam-schema.ts:9] | Acknowledged submission is the distinct used/submitted state; never assume success from a request or clock alone. |
| Save conflict | `if (result.response.status === 409) return { status: 'conflict' };` [VERIFIED: apps/lms/src/features/exam/exam-service.ts:73] | Attempt not editable; not proof of submission or a closed/revoked link. |
| Generic expired failure | `case 401: return { status: 'expired' };` [VERIFIED: apps/lms/src/features/shell/result.ts:26] | Authentication status mapping is not proof of exam token expiry. |

[VERIFIED: apps/lms/src/features/tests/test-player.tsx:49-125,160-190] SharedTestPlayer already has queue, expiry, submission outcomes, cancellation and confirmation hooks. It uses duration/link countdown but does not currently use definition.endDate as a closure clock. Add an exam-only outcome adapter/hook using the trusted admitted definition and existing clock; keep the Student transport unchanged. Suggested deterministic precedence: acknowledged submitted receipt first, known admitted endDate reached second, actual link window expired third, then neutral refusal. Preserve pending automatic submission feedback until outcome is known and preserve local/saved-answer notices. No additional reads or probes are authorised.

[VERIFIED: apps/lms/src/features/exam/actions.ts:8,19-23; apps/lms/src/features/exam/exam-intro.tsx:16-24; apps/lms/src/app/exam/[token]/page.tsx:14-18] StartExamResult collapses failures to `'retry'` or `'not-found'` and the page retries every unavailable result. Preserve typed terminal/transient and Retry-After evidence through start, intro and retry components; malformed payload must not be a transient state.

[VERIFIED: apps/lms/src/features/exam/exam-service.ts:18-29,83-89] Transport uses `'x-lms-exam-token'`, strips `'authorization', 'cookie', 'x-lms-dev-identity'`, sets `'no-store'`, `credentials: 'omit'`, `redirect: 'error'`; submission returns confirmation only. Preserve these invariants, metadata noindex/no-referrer, resumable redemption, saved answers and no results. Optional “Go to sign in” on terminal outcomes implements P10-16; it does not add a session read or authenticated exam transport.

## Don't Hand-Roll and common pitfalls

- Reuse existing schema and typed client; never decode opaque tokens, add a response discriminator, probe another endpoint or trust a query string cause. [VERIFIED: P10-14 and binding instruction]
- Reuse Button/Card/Alert and existing semantic geometry/typography; no new runtime package or shared token edit. [VERIFIED: P10-12; apps/lms/src/features/shell/state-panel.tsx:7-8]
- Do not mock four fresh refusal causes and claim distinct server knowledge. Test identical fresh refusal UI, separate local malformed validation, and real in-visit signal transitions. [VERIFIED: binding instruction; contract:65-67]
- Do not equate first redemption with used up: the contract explicitly permits later reads/saves of the bound attempt until expiry/submit/revoke/supersede. [VERIFIED: docs/contract-gaps/lms-exam-link-contract.md:50-51]
- Do not leave generic SharedTestPlayer suffixes asking to reload/retry after terminal outcomes; they currently appear beside submit failures. Keep answer state safe while removing futile controls/copy in the exam adapter. [VERIFIED: apps/lms/src/features/tests/test-player.tsx:166-170]
- Do not broaden this phase into PageHeader/Field/state-family migration, marking redesign, dashboards or whole-app 320px closure. [VERIFIED: .planning/workstreams/lms/ROADMAP.md:Phase 11–14]

## Runtime State Inventory

This UI migration changes presentation rather than persisted identifiers. No runtime systems were contacted. [VERIFIED: this research read-only inspection]

| Category | Evidence and action |
|---|---|
| Stored data | No data migration authorised; exam answers remain owned by existing queue/service and backend contract. |
| Live service config | No service configuration or grant change authorised. |
| OS registrations | None in proposed scope; no machine inspection or mutation needed. |
| Secrets/env | Existing theme and isolated test environment remain; no credential names/values change. Never copy secrets into evidence. |
| Build artifacts | Theme-specific production builds and screenshots must be regenerated during execution; no built output is committed. |

All dispositions follow apps/lms-only scope and P10-01..P10-16; they are not claims about uninspected external systems.

## Validation Architecture

[VERIFIED: apps/lms/vitest.config.ts:5-16; apps/lms/playwright.config.ts:39-72] Existing Vitest uses jsdom and includes source tests plus e2e inventory unit tests. Playwright starts `pnpm build && pnpm start --hostname 127.0.0.1`, uses repository-owned temporary roots and currently defines `desktop` at 1440 and `mobile` at 375. Add a per-spec explicit 768 viewport loop (or an additive tablet project inside apps/lms); relying on current projects misses 768. Both themes need independent builds, with EdBright default and BProton explicit.

<phase_requirements>

| Requirement | Targeted unit/component checks | Browser coverage to add/retain |
|---|---|---|
| UIX-01/02 | classes-service.test.ts, new role resource rendering tests; profile service/view tests | New role-correct-journeys.spec.ts, existing tutor-tests and student journey coverage |
| UIX-03 context/retry | result/recovery matrix; material and announcement service/view tests | Missing/array/malformed classId, valid module context, direct/wrong-class URLs, deterministic no Retry, temporary Retry, 429 timing |
| UIX-03 root/public errors | PublicFrame and boundary component tests | Unknown URL and real production error fallback, both themes/three widths |
| UIX-03 exam | exam-service/messages plus new outcome/clock/intro/retry tests; retained player timer/autosave tests | exam-link.spec.ts real-signal transitions, fresh uniform refusals, malformed local zero-request validation, terminal no Retry, transient retry timing |
| UIX-08 | PublicFrame landmarks/lockup/widths/skip focus | All five surfaces plus loading and error cases, single h1/main, keyboard skip, axe/no overflow |

</phase_requirements>

All test targets above are future implementation additions where absent, not executed results. [VERIFIED: planning-only instruction]

### Mandatory acceptance-criterion-1 browser test

[VERIFIED: apps/lms/src/lib/testing/actors.ts:2-10] Enumerate fixed identities `'student-one'`, `'student-two'`, `'tutor'`, `'tutor-analyst'`; display names are `'Student One'`, `'Student Two'`, `'Tutor One'`, `'Tutor Analyst'`. The isolated `'tutor-student'` fixture is additional dual-role coverage. [VERIFIED: apps/lms/e2e/fixtures.ts:17-34,67-85] Existing fixture maps each identity to its own Student/Tutor class scope and records requests; extend it without shared seed mutations.

The new test signs in separately for each identity, opens every own class, enumerates every module page through pagination, and clicks every actionable module resource using its visible accessible name. It asserts intended role-specific destination/content and returns to the same class/module page. It also enumerates every Tutor non-link material/announcement/Writing homework item and verifies title, explanation, no anchor/click handler/focus stop/Retry. These intentionally non-actionable items cannot be skipped from the assertion set. Confirm preview and insights, retained Student destinations and valid media context. Assert Tutor Profile has no learner words or profile request, including Tutor Analyst and dual-role fixture. [VERIFIED: requirement acceptance criterion 1; P10-01..P10-04]

### Test commands and evidence

From repository root, use targeted Vitest files named by each plan, then `pnpm --dir apps/lms typecheck`, `pnpm --dir apps/lms lint`, and `pnpm --dir apps/csrm typecheck`. [VERIFIED: apps/lms/package.json:6-15; .planning/workstreams/lms/PROJECT.md:102]

For fixture journeys set `LMS_E2E_AUTH_MODE=oidc` and `LMS_E2E_JOURNEY_FIXTURE=1`, then run `pnpm --dir apps/lms exec playwright test e2e/role-correct-journeys.spec.ts e2e/exam-link.spec.ts` with plans selecting their own touched-route specs. Use shell-appropriate environment assignment (PowerShell `$env:NAME='value'`; POSIX `NAME=value command`), clear/restore variables between modes, and repeat with `IDAMBOX_LMS_THEME=bproton`; default build must be EdBright. Enrol specs use their existing separate fixture mode. [VERIFIED: apps/lms/e2e/route-inventory.ts:54-58; apps/lms/playwright.config.ts:22-39]

Run WCAG 2.2 AA axe and overflow assertions for touched inventory routes and every new fallback scenario at 375/768/1440, retaining before/after screenshots in both themes. Extend the route-inventory coverage test to include special fallback files without treating them as ordinary page entries. Use the existing production build/start runner for unknown-route and fatal-boundary evidence, not the development overlay. Exam artifacts must avoid recording capability tokens; existing exam spec disables trace. [VERIFIED: apps/lms/e2e/route-inventory.ts:1-5,24-52; apps/lms/e2e/exam-link.spec.ts:15-22; P10 verification obligations]

Every plan must reproduce the Standing rules verification disposition: apps/lms-only diff; no authorisation/grant/record-scope changes; semantic tokens/four sizes/weights 400/500; both themes; shadcn first/no new runtime dependencies; advisory assistance and publish-only release; JDL terminology; typed API/shared validation/no facade; targeted Vitest, Playwright + axe, three widths and screenshots; LMS typecheck/lint and CSRM typecheck. Backend suites, authorisation-matrix, served-operations, CSRM units/E2E and measured performance are not reached by these app-only changes; record that rationale. Shared lint tooling stays untouched; if later authorised and touched, require unchanged CSRM lint result and renewed plan check plus relevant reached checks. [VERIFIED: ROADMAP Standing rules; SingleAgentPrompt.md:109-132; user instruction]

### Wave 0 gaps and sampling

Add tests with each slice before its implementation: role-resource presentation and exhaustive identity journey, typed recovery matrix, PublicFrame/fatal route scenarios, exam trusted-outcome transitions and client malformed-token zero-request case. Reuse installed harness, do not install another framework. Per task run the plan's targeted unit/component tests; per completed slice run its touched-route browser matrix and whole-app typecheck/lint. A test not yet written must be labelled as a new artifact, never shown as an already passing command. [VERIFIED: P10 verification obligations; apps/lms/package.json]

## Recommended Plan Split

| Plan | Vertical outcome | Decisions | Dependency |
|---|---|---|---|
| 10-01 | Role-correct class resources, consistent Tutor non-links, identity-only Tutor Profile, exhaustive class-item browser test | P10-01..04 | None |
| 10-02 | Honest typed recovery through class, material, announcement and direct Writing homework states | P10-05..08 | 10-01 for shared class presentation |
| 10-03 | One PublicFrame through sign-in/enrol/exam/root fallbacks, public loading/error coverage and independent fatal shell | P10-09..12 | 10-02 if recovery primitive shared |
| 10-04 | Evidence-based exam outcomes and optional terminal sign-in escape; unchanged uniform refusal/token transport | P10-13..16 plus binding resolution | 10-02 typed recovery, 10-03 frame |

This recommended split keeps four reviewable vertical plans and avoids shared-file parallel collisions. Each plan should lead with a verified production-quality tracer before expansion and include explicit reversible task ratings. [VERIFIED: user 3–5 plan guidance; P10 discretion]

## Security Domain

[VERIFIED: AGENTS.md; approved exam contract:54-75] Applicable concerns are authentication/session separation, server access control, record isolation, input validation, safe error disclosure and capability-token confidentiality. Existing auth, typed schemas, token-only transport and uniform-refusal contract provide controls. The phase must preserve these controls rather than introduce cryptographic or authorisation logic. Specific regression threats: Tutor links entering learner-only workflows; unsafe return destinations; retry revealing or repeatedly requesting restricted records; fresh token cause disclosure; fatal UI displaying errors; token retained in screenshots/traces. Cover these in plans/tests without changing server policy.

## Open Questions and Assumptions

No operator decision remains for P10-14. Fresh-visit cause distinction is intentionally absent under the binding resolution and does not remain an acceptance blocker. No package install or backend scope question remains. Exact component names, route-boundary placement and neutral explanatory wording are delegated implementation choices constrained by the outcomes above. Framework docs are newer than the pinned package, so validate boundary prop typings against installed Next declarations during execution; no upgrade is authorised. [VERIFIED: binding instruction; apps/lms/package.json; cited Next docs]

## Sources and Confidence

Primary: opened repository files cited inline, locked 10-CONTEXT decisions, migration D-01..D-30, ROADMAP Standing rules/Phase 10, requirements and approved exam contract. Framework references: [error convention](https://nextjs.org/docs/app/api-reference/file-conventions/error), [not-found convention](https://nextjs.org/docs/app/api-reference/file-conventions/not-found). No non-package external source, source checkout or service endpoint was contacted. No tests were run because this is planning-only. Research is valid for the inspected revision; recheck touched definitions if code changes before execution.
