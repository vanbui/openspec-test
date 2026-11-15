# Phase 8: Enrolment, exam links and admin authoring - Research

**Researched:** 2026-11-15
**Inputs:** `08-CONTEXT.md` (P8-01..P8-21), the shared backend at this branch's head, Strapi 5.51.0 admin sources in `node_modules`, `$LMS_SOURCE` (read-only).

## RESEARCH COMPLETE

## 1. Admin entry and the LMS flag

**Finding.** In `@strapi/admin` 5.51.0, `render.mjs` runs `await app.register(customisations.register)` then `await app.bootstrap(...)`, but `StrapiApp.register` calls the custom `register(app)` synchronously and does not await it (`StrapiApp.mjs` lines 170-175). A custom `register` cannot fetch the server's flag before adding menu links or custom field inputs. The admin build cannot know the runtime flag either, because the flag is read by the server at boot.

**Consequence for P8-13 (server truth):**

- **Menu links** take a `permissions` array. Each LMS link names an LMS admin action (P8-14). The server registers those actions through `admin::permission.actionProvider` only when LMS is enabled. With LMS disabled the actions do not exist, the admin bootstrap removes stored grants for unknown actions, and no user (super admin included) holds them, so the links never render. This is the same mechanism the enrolment approval action already uses (`startLmsEnrolmentApprovalAction`), except that the new actions are conditional.
- **Pages** render behind the same permission and also call `GET /admin/lms/features` (an admin route registered only when LMS is enabled). A 404 renders "IdamBox LMS is not enabled on this server" and nothing else.
- **The enrolment side panel** (`addEditViewSidePanel` in `bootstrap`) renders null unless the document is an `lms-enrolment`, the user holds `admin::lms.enrolment.approve`, and the features route answers. The existing approval action stays unconditional as approved in Phase 4; the route behind it is already gated by `idambox-app-enabled`.
- **Custom field input.** The server field type must stay registered (registered LMS schemas use it, D-02, P8-15). If the admin input is not registered while the server field exists, the Content Manager cannot render LMS question and passage bodies at all. The admin input component is therefore always bundled, but it is reachable only through LMS content types, it performs no network call, and with LMS disabled the LMS types hold no data (D-02). Record this reading in `lms-admin-authoring-extensions.md` for the operator; it is the only admin piece not gated.
- **CSRM unchanged.** The new `src/admin/app.tsx` adds nothing else: no locale, theme, logo or tutorial change, so CSRM's admin is identical. The admin bundle grows by the lazily loaded LMS chunks only (dynamic `import()` for every page, panel and input, as the source does).

## 2. Exam-link tokens

- **Storage:** `lms-exam-attempt-token` already holds `tokenHash` (64 hex, unique, private), `expiresAt`, `usedAt`, `assignment`. Document Service writes are refused (`refuseExamTokenWrite`); the token service writes through `strapi.db.query` inside a transaction with an explicit capability, following the `request-link`/`advisory-complete` pattern from 07-12, so no ordinary write path opens. The record lists this guard change.
- **Supersede and revoke** need no new field: issuing a link sets `expiresAt = now` on every unredeemed token of the assignment; revoke sets the assignment's `revokedAt`/`revokedBy` and `expiresAt = now` on all its tokens.
- **Assignment bookkeeping** (`sentAt`, `sendCount`, `lastSentBy`, `revokedAt`, `revokedBy`) is refused on Document Service input today. The send and revoke services become the only writers, through the same capability pattern.
- **Mail:** `createMailer` (`src/platform/mailer/service.ts`) with `stubEmailTransport` outside a configured provider. Message: plain text and HTML with the link `${LMS_PUBLIC_URL}/exam/<token>`; the token never enters a log line (the mailer logs only provider and result). Tests use the stub transport and assert the token is not logged.
- **Attempt reuse:** `serveOnlineTests` and `submitOnlineTestAttempt` admit through `lmsScopeDecision(ctx.state)` with a caller document id and the `student` branch. ENTRANCE tests already require an unrevoked assignment for the caller; MODULE tests require class membership. The `lms-exam-token` policy resolves the token to one assignment and sets an exam admission on `ctx.state` (caller = assignment's student, operation = the matching start/save/submit operation, `examAssignment` = the assignment's document id). The handlers gain one check: when an exam admission is present, the `testId` must be the assignment's test, and for MODULE tests the assignment replaces class membership as the admission. The exam controller then projects the result to `{ status: "SUBMITTED", submittedAt }` only (P8-10).
- **Routes:** under `/api/v1/lms/exam/...`, for example `GET /exam/session`, `POST /exam/attempt`, `PUT /exam/attempt`, `POST /exam/attempt/submit`; the test id comes from the token, never the URL. Header `x-lms-exam-token`. The record fixes the exact paths and schemas. `assertApplicationRoutePolicies` requires every LMS route to name the application; the public enrolment routes show how a public route satisfies it (app-enabled policy plus limiter, no function-api policy); the exam routes follow them and add `lms-exam-token`.
- **Bearer isolation:** `idambox-function-api` reads only `Authorization`; it never reads the exam header. The authorization-matrix test gains rows: exam header alone on a bearer route → 401; bearer alone on an exam route → 404 uniform.

## 3. Web pages

- `packages/strapi-client` already supports anonymous calls (`getHeaders` may return `undefined`) and arbitrary non-authorization headers, so **no package change** is needed for `/enrol` or `/exam/[token]`.
- `apps/lms/src/proxy.ts` decides protected paths; `/enrol` and `/exam/` join its public allow-list. The exam route group renders without the shell and without the session provider.
- The Phase 6 player (`apps/lms/src/features/tests/*`) takes a transport for start/save/submit; the exam transport is a set of server actions closed over the path token.

## 4. Source port inventory

| Source | Lines (non-test) | External imports | Target |
|---|---|---|---|
| `api/online-test-authoring/{validate-payload,normalize-test,reconcile,build-question-data,target,types}.ts` | about 1,480 | `@strapi/utils` (errors only) | `src/lms/authoring/` pure modules (approval-free) |
| `api/offline-exam-import/contract.ts` | 209 | none | `src/lms/omr/contract.ts` (approval-free) |
| `api/online-test-authoring/controllers/*`, `import-controller.ts`, `docx-enrichment.ts` | about 1,200 | `openai` (replace with provider layer) | admin routes, after approval |
| `services/docx-test-import/*` | 10,286 | `saxon-js`, `fast-xml-parser`, `mathml-to-latex`, `openai` | `src/lms/docx/`, after approval and provenance |
| `services/offline-exam-omr/*` | 2,805 | `@repo/online-test-grading` → `@idambox/online-test-grading` | `src/lms/omr/`, after approval |
| `admin/pages/*`, `admin/custom-fields/math-markdown/*`, `admin/components/*` | about 24,300 | `@codemirror/{commands,lang-markdown,language,state,view}`, `mathlive`, `@strapi/design-system`, `@strapi/icons` | `src/admin/lms/`, after approval and provenance |

Dropped: `admin/lib/branding-controls`, `ApplyWindowPanels`, `LmsuserToolsPanel`, `policies/admin-or-editor.ts` (replaced by RBAC actions), Google Cloud Run and GCS paths, `@napi-rs/canvas`/`pdfjs-dist` rasterising if `unpdf` (already a backend dependency) covers the OMR PDF need (decide in 08-10 with a recorded check).

**New dependencies (P8-18):** `saxon-js`, `fast-xml-parser`, `mathml-to-latex`, the five `@codemirror/*` packages, `mathlive`. Each needs a host provenance check (registry metadata, maintainers, publish date older than two weeks, licence, install scripts) and an exact pin before install, recorded in `docs/migration/lms/ADMIN-AUTHORING-DEPENDENCIES.md`.

## 5. Provider layer

`src/lms/writing/feedback-config.ts` (07-11) reads raw `LMS_AI_WRITING_*`, freezes a strict config, defaults to deterministic, and treats malformed settings as unavailable. DOCX enrichment and OMR recognition each get the same shape (`LMS_AI_DOCX_*`, `LMS_AI_OMR_*`) under `ai` config, through the shared compatible client. The deterministic provider returns fixed enrichment for DOCX fixtures; for OMR, image input to the deterministic provider returns "unavailable", so tests cover the unavailable path and the manual path, and a fixture recogniser in tests covers materialisation.

## 6. Risks

| Risk | Mitigation |
|---|---|
| Admin bundle or boot time grows on CSRM's path | Lazy chunks; Phase 8 performance spec re-run at exit (roadmap). |
| A stale admin build shows LMS links | Links are permission-gated by conditional actions; routes are absent server-side. |
| Exam token leaks through logs or referrers | Hash-only storage, no logging, header transport to Strapi, `Referrer-Policy: no-referrer`, short lifetime. |
| Exam token used as a login | Policy isolation and matrix rows; the page reads no session and sets no cookie. |
| Large port size | Split by surface (authoring, DOCX, OMR, assignments); pure modules first, approval-free. |

## Validation Architecture

| Requirement | Behaviour | Test type | Command (targeted) |
|---|---|---|---|
| ENR-01 | Public page lists campuses/classes, submits, uniform confirmation, 429, keeps input on failure | LMS unit + fixture E2E both themes + real-Strapi E2E | `pnpm --dir apps/lms exec vitest related --run <files>`; `pnpm --dir apps/lms exec playwright test e2e/enrol.spec.ts` (both theme projects) |
| ENR-02 | Approval panel calls the approved route; approved person signs in with the Student birthright | Backend `lms-endpoints-approval.integration` (unchanged), admin logic node:test, live Keycloak check | backend build steps then `node --test ... lms-endpoints-approval.integration.test.js`; live check recorded in `08-EVIDENCE.md` |
| ENR-03 | Issue/send/revoke/redeem; single test; expiry; uniform refusals; no bearer crossover; no result disclosure | Backend unit + integration (both engines), authorization matrix, served operations, api:check; LMS fixture and real-Strapi E2E | `lms-exam-*.{unit,integration}.test.js`, `authorization-matrix.integration.test.js`, `lms-authorization-matrix.integration.test.js`, `served-operations.integration.test.js`; `pnpm --dir apps/csrm api:check`, LMS api:check; `e2e/exam-link.spec.ts` |
| ENR-04 | Admin extensions present only with LMS enabled | Backend integration with LMS on and off (actions, routes, features endpoint); browser check of admin both ways | `lms-admin-extensions.integration.test.js`; evidence screenshots |
| ENR-05 | DOCX/OMR LLM calls via provider layer, config-driven, deterministic in tests, malformed → unavailable | Backend unit | `lms-authoring-provider.unit.test.js` |
| Standing gate | CSRM unaffected | CSRM typecheck (if a shared package changes), CSRM api:check (contract change), Phase 8 performance spec at exit | `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` |
