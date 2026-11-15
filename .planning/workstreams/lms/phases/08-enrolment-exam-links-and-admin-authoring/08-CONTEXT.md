# Phase 8: Enrolment, exam links and admin authoring - Context

**Gathered:** 2026-11-15
**Workstream:** lms
**Status:** Ready for planning
**Decision method:** Unattended session; the pilot made each choice under the run instructions. P8 decisions settle implementation preferences only. They do not approve any contract change: every shared-contract change below waits for an approved `lms-` contract-gap record. D-01..D-30 stay fixed; none is reopened.

<domain>
## Phase Boundary

Deliver ENR-01..ENR-05 and the four Phase 8 success criteria in `.planning/workstreams/lms/ROADMAP.md`:

1. A visitor who is not signed in submits an enrolment on a public page, choosing from the public campuses and classes.
2. An administrator approves a pending enrolment in Strapi admin; the person becomes an IdamBox User who reaches Keycloak through ADR 0002 and holds the Student birthright.
3. An exam-link holder sits one test through `exam/[token]` with a Strapi-issued, single-test, short-lived exam-attempt token that opens no other test and no signed-in page.
4. With LMS enabled, Strapi admin offers online-test authoring, DOCX import, OMR import, test assignments and the `math-markdown` custom field input; their LLM calls go through the CSRM provider layer with model settings from config. With LMS disabled, none of the admin extensions is registered.

Scope is `docs/migration/lms/PHASES.md` § Phase 8. Phase 7 is executed and reviewed with its UAT deferred by the operator (2026-11-15); Phase 8 does not depend on that UAT.
</domain>

## What already exists (inspected 2026-11-15)

| Surface | State | Phase 8 work left |
|---|---|---|
| `GET /api/v1/lms/public/campuses`, `GET /api/v1/lms/public/classes`, `POST /api/v1/lms/enrolments` | Implemented and approved in Phase 4 (API-07, `docs/contract-gaps/lms-public-enrolment-api.md`): rate-limited (`src/lms/public/limiter.ts`), writes a pending `lms-enrolment`, uniform duplicate behaviour | The public web page only (ENR-01). No backend or contract change. |
| Admin approval `POST /admin/lms/enrolments/:enrolmentId/approve` | Implemented in Phase 4 (`src/lms/enrolment/admin-routes.ts`, `approve.ts`): admin session, `admin::lms.enrolment.approve` RBAC action, `idambox-app-enabled` policy, provisions the IdamBox User through the ADR 0002 blocking write and the learner profile; 409 `LMS_ENROLMENT_ADMIN_RESOLUTION_REQUIRED` for an existing identity | An admin UI to call it (ENR-02), and proof that the approved person signs in through Keycloak with the Student birthright. |
| `lms-exam-attempt-token` | Content type exists (hashed `tokenHash`, `expiresAt`, `usedAt`, `assignment`); every Document Service write refused (`refuseExamTokenWrite`); listed in `LMS_DENIED_RESOURCES` | Issue, send, revoke and redemption, and the `exam/[token]` page (ENR-03). |
| `lms-online-test-assignment` | Content type exists; `sentAt`, `sendCount`, `lastSentBy`, `revokedAt`, `revokedBy` are server-owned and refused on Document Service input "until Phase 8" | The send and revoke workflow that owns those fields. |
| Student attempt domain | `src/lms/attempts/` (`start-save.ts`, `submit-result.ts`, `student-detail.ts`, `definition-lock.ts`) behind bearer routes | Reuse through an exam authority, not a copy. |
| Custom field `global::math-markdown` (and `-inline`) | Registered server-side in `src/lms/register.ts` always, because registered LMS schemas use it (D-02). No admin input component exists. | The admin input component, registered only when LMS is enabled. |
| Admin entry | `apps/backend/src/admin/` has only `app.example.tsx`; there is no `app.tsx` | A shared admin entry that adds LMS extensions only when LMS is enabled, and changes nothing for CSRM. |
| Platform mailer | `src/platform/mailer/` (config, contracts, Resend transport, service) | Exam-link email goes through it; development and tests never send a real email. |
| Provider layer | `ai.writingFeedback` pattern from 07-11 (`feedback-config.ts`, deterministic default, malformed means unavailable) on the shared compatible client | DOCX enrichment and OMR recognition settings on the same pattern. |
| Source admin extensions | `$LMS_SOURCE/apps/backend/src/admin` (about 24k lines: authoring page, offline exam import, test assignments, math-markdown field, branding guard, apply-window and lmsuser panels); `src/api/online-test-authoring`, `offline-exam-import`, DOCX import service (about 34k lines including tests) | Port by intent (D-20), retargeted to `lms-*` UIDs. |

<decisions>
## Implementation Decisions

### Public enrolment page (ENR-01)
- **P8-01:** The page is `apps/lms/src/app/(public)/enrol/page.tsx`, outside the protected layout. The proxy lets it through without a session; a signed-in user may open it too. `/` keeps its D-23 behaviour; the sign-in page gains a link to it.
- **P8-02:** It is a Server Component that reads the public campuses and classes through `packages/strapi-client`, and submits through a server action. Public calls carry no bearer and never a static API token (D-10). If the client has no anonymous mode, add one narrowly to the package (public operations only, typed by the generated contract) and run the package's tests plus CSRM's consumer checks.
- **P8-03:** The form sends exactly the approved request fields and validates them with a shared schema before the call. Classes are filtered by the chosen campus. The confirmation never says an account was created; a duplicate looks the same as a first submission (the backend is already uniform); a 429 shows a calm "try again later" message; other failures keep the visitor's input.
- **P8-04:** Both themes, 375 to 1440px, WCAG 2.2 AA, axe clean, built from the Phase 5 and 6 primitives and UI-SPEC tokens. No separate UI-SPEC for this phase: the plans name the existing UI-SPEC sections they apply.

### Enrolment approval (ENR-02)
- **P8-05:** Approval happens in Strapi admin, from an Edit View side panel on `lms-enrolment` in the Content Manager: an "Approve enrolment" action with a confirmation dialog that calls the existing admin route. It shows the 409 resolution case as an instruction to resolve the identity, and a success that names the provisioned user. The panel is registered only when LMS is enabled. No backend change to the approval itself.
- **P8-06:** Proof of the Keycloak path: the existing approval integration tests, plus a live check against the local `iam` compose stack with Keycloak flags turned on in git-ignored `.env` only (and turned off again): approve a seeded lead, set the password through the existing password-setup flow, sign in to `apps/lms`, reach the Student pages through the birthright. If the stack cannot run here, record that the live step is unverified; it is not a blocker for the rest of the phase.

### Exam-link tokens (ENR-03)
- **P8-07:** Issue: an administrator sends an exam link from the test-assignments admin page. The server creates a 256-bit random token (base64url), stores only its SHA-256 hash, marks earlier unredeemed tokens for the same assignment expired, sends the link through the platform mailer, and updates `sentAt`, `sendCount` and `lastSentBy`. Revoke sets `revokedAt` and `revokedBy` and kills every token of the assignment. These are new admin routes with their own RBAC actions (P8-14). The clear token exists only in the email and is never logged or stored.
- **P8-08:** Lifetime: an unredeemed link expires after `LMS_EXAM_LINK_TTL_HOURS` (default 48, refused outside 1..168). The first redemption sets `usedAt`, binds the one attempt, and shortens `expiresAt` to the end of the test's time limit plus 10 minutes of grace (3 hours for an untimed test), never later than the original expiry would allow plus that window. After submit, revoke, expiry or a newer link, the token is dead. — **Reversibility:** costly — the redemption semantics are in a published contract and the email wording.
- **P8-09:** Redemption contract: public LMS routes under `/api/v1/lms/exam/...` (read the test projection and attempt state, start or resume, save answers, submit). The token travels in a request header, never in a Strapi URL. Every route carries `global::idambox-app-enabled` with `application: 'lms'`, the public limiter (keyed by token hash and client address), and a new `lms-exam-token` policy that resolves the token to exactly one assignment, test and student. It reuses the attempt domain through an exam authority. A token never satisfies `global::idambox-function-api`, and the exam routes never accept a bearer as a substitute. These operations are a `specification.json` change, so they wait for the record (P8-17). — **Reversibility:** one-way — a published contract that both generated clients read.
- **P8-10:** Release gate: an exam-link taker never sees `isCorrect`, scores or explanations, before or after submit. The page ends with a "submitted" confirmation. Results stay with the signed-in Student pages and administrators. Fail closed.
- **P8-11:** Uniform refusals: a missing, unknown, expired, revoked, submitted or superseded token, or a token for another test, all return the same 404 shape, with no detail that tells them apart. A token on any bearer route is ignored, so the route answers 401 as for no credential.
- **P8-12:** The web page `apps/lms/src/app/exam/[token]/page.tsx` sits outside the protected layout, reads no Auth.js session, sets no cookie, and links to no signed-in page. It reuses the Phase 6 online-test player client component with an exam transport (server actions that forward the token from the path to Strapi as the header). Responses carry `Referrer-Policy: no-referrer`, `Cache-Control: no-store` and `X-Robots-Tag: noindex`. Never lose the taker's answers: the same serialized autosave and server-based timer as the Phase 6 player.

### Admin extensions (ENR-04, ENR-05)
- **P8-13:** A shared admin entry, `apps/backend/src/admin/app.tsx`, is created. With LMS disabled it registers nothing beyond today's default admin (CSRM's admin looks and works exactly as before). With LMS enabled it adds the `math-markdown` and `math-markdown-inline` input components, the Online Test authoring, Offline exam import and Test assignments pages, and the enrolment approval panel. Research decides how the admin build learns the flag; the server is the source of truth: every LMS admin route is registered only when LMS is enabled (absent routes answer 404), so a stale admin build can never reach LMS behaviour. — **Reversibility:** costly — the admin entry is shared by every workstream's admin users.
- **P8-14:** Admin routes follow the enrolment approval pattern: `type: "admin"`, prefix `/lms`, policies `global::idambox-app-enabled` (lms), `admin::isAuthenticatedAdmin` and `admin::hasPermissions` with new actions registered through the action provider during register (for example `admin::lms.online-test.author`, `admin::lms.online-test.import`, `admin::lms.offline-exam.import`, `admin::lms.test-assignment.manage`, `admin::lms.exam-link.send`). This replaces the source `admin-or-editor` policy. Admin routes stay out of `specification.json`, as the approval route does, but the record lists every one.
- **P8-15:** The server-side custom field type `global::math-markdown` stays registered whatever the flag, because registered LMS schemas use it and D-02 keeps those types registered. "None is registered" applies to the admin input component, pages, panels and routes. The record states this reading for the operator.
- **P8-16:** Port by intent (D-20): the pure modules (payload validation, normalisation, reconcile, question data building, DOCX/OMML parsing, OMR contract parsing) come across with their tests; controllers are rewritten against `lms-*` UIDs through the Document Service so the LMS invariants still hold. Dropped as out of Phase 8 scope: the branding controls guard, the apply-window panels and the lmsuser tools panel (lmsuser no longer exists, D-16). Recorded as dropped in the record.
- **P8-17:** LLM calls (DOCX enrichment and the OMR recogniser) go through the CSRM provider layer with `LMS_AI_DOCX_*` and `LMS_AI_OMR_*` settings, using the 07-11 pattern: deterministic by default, a malformed setting means unavailable and never a remote call, and no real provider call in this session. Where the deterministic provider cannot read images, OMR recognition is unavailable and the import page says so; manual entry still works.
- **P8-18:** New dependencies (for example the XSLT engine for OMML and the editor libraries for the custom field) need a host provenance check and exact pins before install, recorded like `docs/migration/lms/WRITING-VALIDATION-DEPENDENCY.md`. Prefer the existing `@idambox/math-markdown` package for preview rendering. Admin-only libraries stay out of the server runtime bundle where possible.

### Contract-gap batch and the operator stop
- **P8-19:** One batch, written by the first plan, so one stop covers the phase:
  - `docs/contract-gaps/lms-exam-link-contract.md`: token issue, send, revoke and redemption semantics, the public exam operations in `specification.json`, the `lms-exam-token` policy, the bookkeeping fields Phase 8 now owns, and the limiter keys.
  - `docs/contract-gaps/lms-admin-authoring-extensions.md`: the shared admin entry, every admin route and RBAC action, the conditional registration and its P8-15 reading, the dependency list, the provider settings, and what is dropped.
  Both name `csrm`, `lms` (and `iam` where identity or the mailer is touched) as affected workstreams. No content-type schema change is proposed; if research finds one is needed, it joins this batch.
- **P8-20:** Plans that need no approval run before the stop: the public enrolment page, the pure-module ports without new dependencies, and any test fixture work. Everything that changes `specification.json`, registers a route or adds the admin entry waits for the approval line in its record.

### Validation (targeted, `SingleAgentPrompt.md`, "Validation scope")
- **P8-21:** Each plan names the tests its changes reach: the `lms-endpoints-*` and new exam and admin integration files, the authorization-matrix test (routes and policies change), the served-operations test and every application's `api:check` (the contract changes), the `apps/lms` unit tests and E2E specs for the new pages in both themes, and the package tests for `packages/strapi-client` and its consumers if it changes. The phase exit re-runs the CSRM Phase 8 performance spec, because the admin entry and new routes are registered in the shared backend's boot path (roadmap). No full suite runs unless "Validation scope" item 6 applies.

### Claude's Discretion
- Exact route paths and header name inside the `/api/v1/lms/exam/` prefix, subject to the record.
- Admin page layout, as long as it uses Strapi Design System components.
- The split of the source authoring code into backend modules.
</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

- `.planning/workstreams/lms/ROADMAP.md` § Phase 8 — goal and success criteria
- `.planning/workstreams/lms/REQUIREMENTS.md` — ENR-01..ENR-05
- `docs/migration/lms/MIGRATION-BRIEF.md` — D-02, D-10, D-14, D-17, D-18, D-19, D-20, D-23
- `docs/migration/lms/PHASES.md` § Phase 8
- `docs/migration/lms/SOURCE-INVENTORY.md` — rows for `(public)/register`, `exam-entry`, `exam/[documentId]`, `online-test-authoring`, `offline-exam-import`, `admin/pages/*`, `docx-test-import`, the AI settings
- `docs/migration/lms/CONTENT-TYPE-MAP.md` — `onlinetestassignment`, `offline-exam-import`
- `docs/contract-gaps/lms-public-enrolment-api.md` — the approved public enrolment and approval contract
- `docs/contract-gaps/lms-domain-writing-tests.md` — the assignment and exam-attempt token schemas and their Phase 8 notes
- `docs/contract-gaps/lms-domain-invariants-indexes.md` — assignment lifecycle rules owed to Phase 8
- `docs/contract-gaps/lms-writing-feedback-provider.md` — the provider settings pattern
- `docs/adr/0002-*`, `docs/adr/0004-*`, `docs/adr/0010-lms-identity-on-idambox-user-and-keycloak.md`
- `ClaudeCodexPrompt.LMS.md` and `SingleAgentPrompt.md` — hard constraints, landmines, validation scope
- `docs/references/specification.json` — the contract the exam operations join
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable assets
- `apps/backend/src/lms/enrolment/admin-routes.ts` — the admin route, RBAC action and fail-closed pattern for every new admin route.
- `apps/backend/src/lms/public/limiter.ts` — the public rate limiter.
- `apps/backend/src/lms/attempts/*` — attempt start, save, submit and projection.
- `apps/backend/src/platform/mailer/*` — mail transport and configuration.
- `apps/backend/src/lms/writing/feedback-config.ts` — the provider settings pattern.
- `apps/lms/src/features/tests/*` — the Phase 6 online-test player, timer and autosave.
- `packages/math-markdown` — rendering for the custom field preview.

### Integration points
- `apps/backend/src/lms/register.ts` and `src/index.ts` — conditional registration behind the LMS flag.
- `apps/lms/src/proxy.ts` — public paths for `/enrol` and `/exam/*`.
- `packages/strapi-client` — anonymous and exam-header transports.
</code_context>

<specifics>
## Specific Ideas
- The source exam entry carried its token in the URL fragment and created a normal login session. Phase 8 deliberately differs: the roadmap fixes the path `exam/[token]`, and no session is ever created (D-17). The path token is mitigated by P8-08 lifetimes, P8-12 headers, and never logging it.
</specifics>

<deferred>
## Deferred Ideas
- Tutor-side authoring in the web app (ADM-02, backlog by D-18).
- Impersonation (ADM-01, dropped by D-17).
- Apply-window panels and the branding controls guard from the source admin (not in Phase 8 scope).
- Showing exam-link takers their results (fails closed for now; a later product decision).
</deferred>

---

*Phase: 08-enrolment-exam-links-and-admin-authoring*
*Context gathered: 2026-11-15*
