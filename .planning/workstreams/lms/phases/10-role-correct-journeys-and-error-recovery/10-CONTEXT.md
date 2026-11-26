# Phase 10: Role-correct journeys and error recovery - Context

**Gathered:** 2026-11-25
**Workstream:** lms
**Milestone:** v1.1 LMS UI Consistency and Usability
**Status:** Discussion complete; ready for research and planning with the exam-state contract conflict below unresolved
**Decision method:** Explicit unattended instruction: choose recommended options and record each choice and reason. All four areas were selected; no interactive answers were requested or invented. P10 identifiers are local decisions, distinct from migration D-01..D-30. None of D-01..D-30 is reopened. These choices grant no contract approval and accept no implementation or UAT.

<domain>
## Phase Boundary

Deliver ROADMAP Phase 10 and UIX-01, UIX-02, UIX-03 and UIX-08: role-correct class destinations and Profile, useful missing-context and failure recovery, branded root not-found/global-error, and one PublicFrame for sign-in, enrol and exam as well as those fallback pages. Evidence: UX-01, UX-02, UX-12, C-04 and C-05.

Implementation stays in `apps/lms`, plus additive lint/test tooling. No shared backend, contract, grant or record-scope changes are authorised. Navigation remains UX; Strapi remains the production API and authorisation boundary. Phase 11 owns the application-wide PageHeader/Field/StatePanel migration and stricter guard; Phases 12–14 own marking redesign, dashboards/lists and wider polish.

This discussion writes only planning files in this phase directory. Do not advance to planning or execution in this step, modify STATE/ROADMAP, push or call external services. The source checkout is read-only through `$LMS_SOURCE`; because this run must stay inside the repository, it was not opened. Use current repository implementation and migration evidence, not a guessed source path.
</domain>

<decisions>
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
</decisions>

## Verification obligations for every Phase 10 plan

The roadmap's complete Standing rules apply to each plan's verification, not just the phase close. Each plan must name relevant checks and justify any not-applicable selection:

- Scope is `apps/lms` plus additive lint/test tooling; no authorisation semantics change. Confirm navigation changes preserve server-side access and record isolation. Shared backend stays untouched. If scope later changes, a separately approved contract-gap batch naming `csrm` and `lms`, other-workstream reconciliation and a renewed plan check precede it; targeted D-21 gates then apply.
- Shared lint/style tooling stays backward compatible and CSRM's lint result unchanged. Keep `apps/csrm` typecheck and reached CSRM checks per project standing gate/validation scope; do not invent a full-backend/performance run for an app-only change. Measured shared paths trigger the relevant baseline if later authorised.
- Semantic tokens only; Phase 5 UI-SPEC four-size typography, weights 400/500; both EdBright default and BProton builds. shadcn first; record the concrete reason for any new runtime dependency. No palette literals or shared token changes.
- Material workflows get Vitest and Playwright/axe checks across touched `apps/lms/e2e/route-inventory.ts` routes at 375, 768 and 1440, plus before/after screenshots in both themes. Add root fallback and failure scenarios to coverage even though they have no ordinary page entry. Full-inventory 320px closure remains Phase 14.
- Click every actionable module item on each development identity's own class page, through every module page where paginated. Assert the destination is meant for that role. Separately assert Tutor material/announcement/homework non-links retain explanatory labels and have no interactive href/Retry; the roadmap's non-link alternative is intentional, not a reason to omit items from the assertion set. Cover Student One, Student Two, Tutor One and Tutor Analyst, with isolated fixtures as useful additional coverage.
- Include tests for wrong-class/direct URLs, absent and malformed class context, deterministic refusal with no Retry, transient failure with Retry, rate-limit timing, Tutor Profile without learner wording/read, existing preview/insights destinations and retained Student routes.
- PublicFrame tests cover all five surfaces, one main landmark, working skip-to-main focus, lockup, width variants and no overflow. Exercise root not-found and global-error in a production-equivalent test mode where applicable; a development error overlay is not acceptance evidence.
- Exam tests preserve token-only/no-store/no-referrer/noindex transport, saved-answer recovery, resumable redemption and no pre-release results. Verify terminal/transient behaviour only against real available signals. Keep an explicit unresolved assertion for the fresh-visit state distinction; mocks are not evidence that Strapi distinguishes it.
- AI remains advisory and publish remains the only release. Preserve Student/Tutor, Writing homework, Online test and Knowledge point terminology. Follow AGENTS.md: strict TypeScript/App Router, server components first, typed API layer, shared validation, no raw page fetch/BFF, portable paths and no branch names. Tests and screenshots described here are future verification, not results of this discussion.

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Scope, rules and domain

- `AGENTS.md` — engineering and security rules.
- `.planning/PROJECT.md` — GSD Workstreams, shared-backend and portable-document rules.
- `.planning/workstreams/lms/PROJECT.md` — v1.1 constraints and deferred v1.0 work.
- `.planning/workstreams/lms/ROADMAP.md` — Phase 10, Standing rules and later-phase ownership.
- `.planning/workstreams/lms/REQUIREMENTS.md` — UIX-01/02/03/08 and acceptance criterion 1.
- `docs/migration/lms/MIGRATION-BRIEF.md` — all fixed D-01..D-30, especially D-10/11/12/14/17/20/21/25/26/28.
- `docs/references/specification.json` — actual writing-submission query parameters, exam responses and schemas.
- `docs/references/idambox-datamodel.jdl` — domain terminology.
- `docs/migration/lms/CONTENT-TYPE-MAP.md` — LMS entities and record scope.
- `docs/migration/lms/SOURCE-INVENTORY.md` — source-to-target route reference; no source checkout writes.
- `SingleAgentPrompt.md` — Validation scope when selecting reached checks.
- `.planning/workstreams/lms/milestones/v1.0-ROADMAP.md` — standing D-21 gate if any shared change is later authorised.

### Evidence and inherited decisions

- `.planning/workstreams/lms/audits/2026-11-25-ui-review/LMS-UI-IMPROVEMENT-BACKLOG.md` — milestone brief and evidence index.
- `.planning/workstreams/lms/audits/2026-11-25-ui-review/UI-REVIEW.md` — UX-01, UX-02 and UX-12; screenshots under the adjacent `screenshots/` directory include Tutor class/homework/material/Profile, public sign-in/enrol/exam/unknown-route views.
- `.planning/workstreams/lms/audits/2026-11-25-ui-review/CODE-AUDIT.md` — C-04 and C-05.
- `.planning/workstreams/lms/phases/05-apps-lms-shell/05-UI-SPEC.md` — adopted typography, theme, accessibility and shell contract, including the later EdBright system-font amendment.
- `docs/design/csrm-design-direction.md` and `docs/adr/0001-adopt-bproton-design-system.md` — BProton design authority.
- `docs/adr/0009-swappable-design-tokens.md` — build-time themes.
- `.planning/workstreams/lms/phases/07-tutor-journeys-and-ai-marking/07-CONTEXT.md` — P7-03 Tutor destinations and P7-05 truthful bounded queue semantics.
- `.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/08-CONTEXT.md` — P8-08..12 token lifecycle, uniform refusal and isolation; P10-16 flags the navigation preference amendment.
- `docs/contract-gaps/lms-exam-link-contract.md` — approved uniform 404 and resumable-token contract, source of the P10-14 conflict.
- `.planning/workstreams/lms/phases/09-hardening-and-uat/09-CONTEXT.md` — route-inventory/testing patterns; deferred operator UAT stays separate.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable assets and established patterns

- `apps/lms/src/components/shell/brand-lockup.tsx` — compiled-theme brand; BProton mark only in BProton builds. Pair with the product name in PublicFrame.
- `apps/lms/src/components/shell/app-shell.tsx` — protected skip-link/main pattern to reuse without auth/navigation dependencies.
- `apps/lms/src/features/shell/state-panel.tsx` and `apps/lms/src/features/shell/result.ts` — existing state/retry primitives and typed failures. Generic unavailable reasons require scrutiny before a Retry decision.
- `apps/lms/src/lib/api/server-client.ts`, `apps/lms/src/lib/api/public-client.ts` and `apps/lms/src/lib/auth/return-to.ts` — typed API transport and validated return paths; no new facade.
- `apps/lms/src/features/access/route-registry.ts` and `apps/lms/src/features/access/membership-schema.ts` — capability/navigation distinctions; birthright is not proof of Student enrolment.
- `apps/lms/e2e/route-inventory.ts`, `apps/lms/e2e/harness.ts` and `apps/lms/src/lib/testing/actors.ts` — route/identity coverage. No codebase maps were present, so current feature code was scouted directly.

### Integration points and constraints

- `apps/lms/src/features/classes/classes-service.ts` builds `ModuleModel.resources` as title/href pairs; `apps/lms/src/features/classes/class-detail-view.tsx` renders every resource as Link. Extend the model for honest labelled non-links and role-aware destinations.
- `apps/lms/src/features/marking/marking-schema.ts` and `apps/lms/src/features/marking/marking-service.ts`, plus `apps/lms/src/app/(protected)/marking/page.tsx`: bounded paginated queue, class-only scope, no homework query. Existing row homework ids do not make one page a complete filtered queue.
- `apps/lms/src/features/profile/profile-view.tsx` currently renders learner details unconditionally; connect role-aware presentation through `apps/lms/src/app/(protected)/profile/page.tsx` without inventing a backend profile.
- `apps/lms/src/app/(protected)/materials/[materialId]/page.tsx` and `apps/lms/src/app/(protected)/announcements/[announcementId]/page.tsx` merge missing-context/denial with failure rendering; material offers Retry for all failures, announcement offers it whenever query validation succeeds.
- `apps/lms/src/app/sign-in/page.tsx`, `apps/lms/src/app/(public)/layout.tsx`, `apps/lms/src/app/(public)/enrol/page.tsx` and `apps/lms/src/app/exam/[token]/page.tsx` currently use different frames. Root not-found/global-error are absent.
- `apps/lms/src/app/layout.tsx`, `apps/lms/src/lib/theme/build-theme.ts`, `apps/lms/src/app/globals.css` and current theme aliases govern normal styling; fatal fallback must work without RootLayout succeeding.
- `apps/lms/src/features/exam/exam-service.ts`, `apps/lms/src/features/exam/exam-schema.ts`, `apps/lms/src/features/exam/exam-messages.ts` and `apps/lms/src/features/exam/exam-retry.tsx`: token-only transport and generic failure wording. Avoid interpreting general `expired` as proof of token expiry.
- Read-only backend evidence: `apps/backend/src/lms/exam/admission.ts`, `apps/backend/src/lms/exam/controller.ts`, `apps/backend/src/lms/exam/token-service.ts` and `apps/backend/src/policies/lms-exam-token.ts` enforce uniform refusal. These paths are evidence, not Phase 10 implementation targets.
</code_context>

<specifics>
## Specific Ideas

- Keep module item titles visible to Tutors with explanatory plain text rather than a dead-end interaction.
- "Open this from your class" plus "View my classes" is the missing-context recovery pattern.
- Use one public frame with a compact card option and wider player option, the IdamBox LMS product name and keyboard skip link in both themes.
- The exam-state conflict is an explicit research/planning input. Discussion completion does not imply that the full requirement is feasible or approved for a backend change.
</specifics>

<deferred>
## Deferred Ideas

- Server-side Tutor access to class materials and announcements through a later approved contract-gap batch; no such record or backend implementation in this phase.
- A complete homework-scoped marking queue if it needs new reads or an API filter. Keep it separate from Phase 13's existing queue/list redesign unless explicitly scheduled.
- Any exam-refusal discriminator/contract amendment needed to resolve P10-14 requires separate authorised scope and approval. UIX-03 remains in Phase 10; its unmet acceptance is flagged, not silently moved to a backlog.
- Application-wide PageHeader/Field/StatePanel/guard migration (Phase 11), marking workspace (12), dashboards/lists/progress (13), navigation/media/copy/dark-mode decision and whole-app closeout (14).
- Deferred v1.0 UAT and decisions D1..D8, audit F2/live video work, missing verification/Nyquist and Phase 7 evaluation gaps retain their separate brief.
</deferred>

---

*Phase: 10-role-correct-journeys-and-error-recovery*
*Context gathered: 2026-11-25*
