# Phase 10: Role-correct journeys and error recovery — Pattern Map

**Mapped:** 2026-11-25 · **Workstream:** lms · **Scope:** four implementation slices inside `apps/lms`.

Read `10-CONTEXT.md`, `10-RESEARCH.md` and `10-UI-SPEC.md` together. The binding planning instruction resolves the older unresolved wording in P10-14/P10-15: fresh-visit cause distinction is deliberately not shown because of the uniform-refusal contract. Only malformed local shape and trustworthy in-visit signals justify more specific outcomes. No backend, shared package or contract change is a pattern target.

## File Classification

Paths below are relative to `apps/lms/`. New names are recommendations, not a requirement to create unnecessary layers. Existing file edits should stay with their feature owner. Grouped test paths share the same role and flow as their implementation slice.

| New/modified file or cohesive group | Role | Data flow | Closest tracked analog | Match |
| --- | --- | --- | --- | --- |
| `src/features/classes/classes-service.ts`, `classes-schema.ts` | service/model | request-response → transform | Existing `classes-service.ts` capability and resource mapping | exact |
| `src/features/classes/class-detail-view.tsx`, `src/features/media/class-materials.tsx`, `src/features/announcements/class-announcements.tsx` | component | model → presentation | `src/features/classes/class-detail-view.tsx` | exact/role |
| `src/app/(protected)/classes/[classId]/page.tsx` | route | request-response | Existing class route and `classes-service.ts` | exact |
| `src/features/profile/profile-service.ts`, `profile-view.tsx`, `src/app/(protected)/profile/page.tsx` | service/component/route | request-response → presentation | Existing Profile service/view; class service capability selection | exact/role |
| `src/features/classes/classes-service.test.ts`, `classes-view.test.tsx`, Profile tests and role-presentation component tests | test | transform assertions/component render | Existing `classes-service.test.ts` capability matrix | exact/role |
| `src/features/shell/result.ts`, `result.test.ts`, optional app-local recovery policy | model/utility/test | response classification | Existing `result.ts` discriminated union | exact |
| `src/features/shell/state-panel.tsx`, optional recovery component/tests | component/test | typed state → recovery action | Existing StatePanel timing/pending implementation | exact/role |
| `src/app/(protected)/materials/[materialId]/page.tsx`, `src/app/(protected)/announcements/[announcementId]/page.tsx`, touched homework refusal presentation | route/component | query validation → request-response | Existing typed feature services and validated return paths | exact/role |
| `src/components/shell/public-frame.tsx`, associated component test | component/test | children → presentation | `src/components/shell/app-shell.tsx` skip/main; `brand-lockup.tsx` branding | role |
| `src/app/sign-in/page.tsx`, `src/app/(public)/layout.tsx`, enrol main ownership | route/layout | request-response → presentation | Existing public layout; Profile presentation composition | exact/role |
| `src/app/exam/layout.tsx`, exam loading/error boundaries, public loading/error boundaries as needed | layout/component | pending/error → presentation | Public layout + PublicFrame; StatePanel for classified recoveries | role |
| `src/app/not-found.tsx`, `src/app/global-error.tsx`, root `error.tsx` if selected | route/component | framework fallback | `src/app/layout.tsx` document/theme; PublicFrame | partial: fatal document boundary is new |
| `src/app/globals.css` if frame geometry requires app-local semantic classes | presentation config | theme tokens → styles | Existing `lms-public`, `lms-skip-link`, sign-in and reading geometry | exact |
| `src/features/exam/exam-schema.ts`, `exam-service.ts`, `actions.ts`, `exam-intro.tsx`, `exam-retry.tsx`, `src/app/exam/[token]/page.tsx` | model/service/action/component/route | token request-response | Existing exam schema/service and SharedTestPlayer transport adapter | exact |
| `src/features/exam/exam-player.tsx`, `exam-messages.ts`, optional outcome adapter/tests | component/utility/test | trusted timing/receipt events → state | Existing `exam-player.tsx` transport injection | exact/role |
| `src/features/tests/test-player.tsx`, `timer.ts` only if a minimal compatible extension is needed | component/utility | event-driven/timing | Existing player queue, transport hooks and timer | exact; Student behavior must remain unchanged |
| Exam service/message/proxy tests | test | transport/state assertions | Existing exam tests and `e2e/exam-link.spec.ts` | exact |
| `e2e/role-correct-journeys.spec.ts`, recovery/public-frame specs, `e2e/exam-link.spec.ts` | test | browser events + fixture request-response | `e2e/exam-link.spec.ts`, `student-accessibility.spec.ts`, `fixtures.ts`, `harness.ts` | role/exact |
| `e2e/route-inventory.ts`, `route-inventory.test.ts`, app-local Playwright config if adding tablet coverage | model/test/config | route enumeration/batch | Existing route inventory and production build/start runner | exact |

## Pattern Assignments

### 1. Server feature model selects presentation; components consume it

**Strong analogs:** `apps/lms/src/features/classes/classes-service.ts` and `apps/lms/src/features/classes/class-detail-view.tsx`. The current service carries titles and hrefs; extend it with a stable identity and explicit link/non-link presentation rather than placing role logic inside JSX. Preserve preview/insights capability checks and Student class/module context. Existing recordings and homework-video destinations remain eligible according to their current rules.

The view's imports show the local feature/type and primitive conventions (`class-detail-view.tsx:1–10`):

```tsx
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Pagination } from '@/components/ui/pagination';
import { Card } from '@/components/ui/card';
import { SectionRefusal, StatePanel, type SectionRetry } from '@/features/shell/state-panel';
import type { Result } from '@/features/shell/result';
import type { ClassDetailModel, ModulesModel, PaginationModel } from './classes-service';
```

The resource renderer is currently a Link keyed by href (`class-detail-view.tsx:23`). Replace that assumption with typed presentation handling and a stable item key. Tutor material/announcement/Writing homework items retain supplied titles plus explanatory text as ordinary text: no href, click handler, disabled-link focus stop or Retry. Do not fetch Student-only sections merely to manufacture non-link titles.

**Tests to extend:** `classes-service.test.ts` already exercises Function + operation combinations, enrolment combinations, scoped media, preview and insights. Keep those matrix assertions and add Tutor precedence plus retained Student destinations. Component tests should cover the complete rendered non-link semantics. The browser acceptance test must traverse every module page and click every actionable item for all four development identities, separately asserting retained non-links.

### 2. Profile audience must be resolved before its learner branch

**Strong analog:** `apps/lms/src/features/profile/profile-view.tsx:17–29` separates Identity and learner sections:

```tsx
<section aria-labelledby="identity-title" className="lms-profile-identity content-start">
  <h2 id="identity-title" className="lms-section-title">Identity</h2>
  <DefinitionList fields={identity} />
  <p>Identity details are managed by Keycloak.</p>
</section>
```

Reuse this account presentation for Tutors and Tutor Analyst. Resolve audience in the server feature/route layer before invoking the learner service or rendering learner Suspense/loading. `ProfileSkeleton` currently labels itself “Loading learner details” (`profile-view.tsx:34–38`); merely hiding the populated learner section is insufficient. Test no learner request, no learner heading/loading/Retry, and the isolated Tutor/Student fixture. Do not use Student birthright as the audience selector.

### 3. Preserve typed failure evidence and reuse pending/rate-limit behavior

**Strong analog:** `apps/lms/src/features/shell/result.ts` provides a discriminated result, and `state-panel.tsx` provides timed/pending Retry. Reuse those app-local foundations compatibly; the current default response mapping and generic unavailable render branches are not safe eligibility rules.

Current component branches (`class-detail-view.tsx:17–21`) distinguish expired and refused, then broadly render Retry. Tighten only touched surfaces through an explicit policy: network and recognised temporary statuses may retry; rate limits respect validated timing; malformed input/payload, unknown status, missing context, refusal/not-found, expired credentials and exam terminal states may not.

**Validation analog:** existing query schemas are checked before feature reads. Missing/malformed required class context should render “Open this from your class” and `/classes`, without a discovery read. Preserve valid optional module context. `apps/lms/src/lib/auth/return-to.ts` is the existing safe-return validator; reuse it for credential-expiry navigation. Never turn generic exam 401 into proof that its link expired.

**Important boundary:** SectionRefusal imports protected account recovery. PublicFrame and exam fallbacks must not acquire protected auth dependencies by copying that component wholesale.

### 4. Compose PublicFrame from existing branding and landmark patterns

**Strong analogs:** `apps/lms/src/components/shell/app-shell.tsx:13–18`, `brand-lockup.tsx:11–19`, and `apps/lms/src/app/layout.tsx:1–20`.

Copy the protected shell's presentation-only skip/main relationship, without shell/session/access reads:

```tsx
<a href="#main-content" className="lms-skip-link">Skip to main content</a>
<main id="main-content" tabIndex={-1}>
  {children}
</main>
```

Reuse `BrandLockup` rather than inventing a mark. Its existing conditional is:

```tsx
const bproton = compiledTheme() === 'bproton';
// Existing decorative mark renders only when bproton is true.
{bproton ? 'BProton' : 'EdBright'}
```

Pair it with visible “IdamBox LMS”. PublicFrame should own the only main and provide compact/form/reading width variants. Existing public layout currently renders a header but no main; sign-in/enrol/exam integrations must remove their duplicate landmark/header ownership.

The fatal fallback needs its own document/style/font dependencies, using RootLayout as a partial analog, not importing RootLayout or its provider tree:

```tsx
import { fontVariableClassName } from '@lms-fonts';
import { compiledTheme } from '@/lib/theme/build-theme';
import '@lms-theme.css';
import './globals.css';

<html lang="en" data-theme={compiledTheme()} className={fontVariableClassName}>
```

Verify those dependencies are client-safe in both production builds. Do not copy ValidationConfig into the fatal shell. Unknown errors get a working sign-in escape, no exception details or unconditional Try again. Use an attested app-local test arrangement for root failures; do not introduce a public fault endpoint.

### 5. Keep exam-specific behavior behind the existing player adapter

**Strong analog:** `apps/lms/src/features/exam/exam-player.tsx:11–21` injects a token-flow transport into the shared player:

```tsx
const transport: PlayerTransport = {
  save: saveAction, submit: submitAction,
  confirmation: unsaved => <ExamConfirmation unsaved={unsaved} />,
  messages: examMessages,
  boundary: children => children,
  image: fileId => <p key={fileId} className="text-muted-foreground">Image unavailable on this link. Contact your test organiser.</p>,
};
return <SharedTestPlayer scope={examScope} admission={admission} content={content} optionContent={optionContent} transport={transport} />;
```

Prefer an exam-only outcome adapter or a small backward-compatible optional transport hook. Do not fork the player or rewrite its queue/autosave/confirmation behavior. The actual admitted definition endDate and actual linkExpiresAt are trusted timing signals; dueDate, generic refusal, 409, failed submission and the 60-second submit margin do not prove a particular terminal cause. A successful current-flow SUBMITTED receipt takes precedence as used. Keep the saved-answer-only notice and automatic submission behavior.

`exam-schema.ts:3–9` provides the local shape and response patterns:

```ts
export const examTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);
// Successful session contains test, nullable IN_PROGRESS attempt and expiresAt.
export const examSubmitSchema = z.strictObject({ data: z.strictObject({ attemptStatus: z.literal('SUBMITTED'), submittedAt: z.iso.datetime({ offset: true }) }) });
```

Use the shape schema client-side before any exam request and retain server validation. Fresh unusable well-formed links share “This test link can't be used”, the possible-cause explanation, centre/new-link guidance and sign-in escape, without Retry. Do not decode tokens, add probes, trust query causes or alter uniform refusals.

## Shared Verification Patterns

- All named analogs are tracked repository source, verified with `git ls-files`. No install/runtime mirror is an analog.
- `e2e/exam-link.spec.ts` already starts an isolated loopback fixture, records token-only requests, disables traces for capability URLs, tests resumability/saved-answer handling, and uses axe plus document-width assertions. Extend its state cases and update terminal-navigation expectations without relaxing active token isolation.
- Use the existing actor/fixture/harness definitions for Student One, Student Two, Tutor One and Tutor Analyst; add isolated Tutor/Student coverage. No shared seed mutation or source-checkout access is needed.
- Run touched-route Playwright + axe at 375/768/1440 in independently built EdBright default and BProton themes. Existing projects do not supply 768 automatically; add explicit per-spec widths or an app-local tablet project. Retain before/after screenshots, but no capability-token traces or filenames.
- Root not-found/global-error are fallback scenarios, not ordinary inventory pages. Add explicit scenario coverage and verify fatal rendering through the production build/start runner, not the development overlay. `e2e/accessibility-sweep.spec.ts` is absent; do not cite it as an existing runnable test.
- Every plan names targeted Vitest tests, LMS typecheck/lint and CSRM typecheck. Keep shared lint tooling unchanged; if its scope later changes, require the unchanged CSRM lint result and a renewed plan check. Backend suites/performance are not reached by these app-only edits.
- Use semantic tokens, existing shadcn primitives, four-size typography and weights 400/500; no new runtime dependency. Keep server authorisation/record isolation, publish-only release and domain terminology intact.

## No Exact Analog Found

| Target | Reason and direction |
| --- | --- |
| `src/app/global-error.tsx` | No existing fatal document fallback; combine the documented framework boundary with RootLayout's verified theme/font/style inputs and PublicFrame, independently of root providers. |
| Client-side malformed-token admission guard | Existing token schema is reusable, but route validation is currently server-side; introduce the smallest client guard while preserving server defence and proving zero request for malformed shape. |
| Acceptance-criterion-1 exhaustive module traversal | Existing journeys cover destinations individually; add exhaustive per-identity pagination/item accounting rather than claiming individual-link tests cover the criterion. |

## Metadata

Search scope: `apps/lms/src` and `apps/lms/e2e`. Existing service, view, shell, exam adapter and browser-fixture patterns are sufficient; no wider framework or dependency search is needed. This map records implementation guidance and future checks only. No source edits or tests were performed.
