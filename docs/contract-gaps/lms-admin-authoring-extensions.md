# lms-admin-authoring-extensions: Strapi admin extensions for IdamBox LMS

Phase 8 (ENR-02 UI, ENR-04, ENR-05), workstream `lms`. Decisions: D-02, D-14, D-18, D-19, D-20; Phase 8 context P8-05, P8-13..P8-18 (`.planning/workstreams/lms/phases/08-enrolment-exam-links-and-admin-authoring/08-CONTEXT.md`). Research: `08-RESEARCH.md` sections 1, 4 and 5.

Operator approval: approved — vanbui — 2026-11-15

## Summary

The shared backend gains its first custom admin entry, `apps/backend/src/admin/app.tsx`. With LMS enabled, Strapi admin offers online-test authoring with DOCX import, offline exam (OMR) import, test assignments with exam-link sending, the enrolment approval panel, and the `math-markdown` input. With LMS disabled, no LMS menu link, page, panel or admin route exists. LLM calls in DOCX enrichment and OMR recognition go through the CSRM provider layer with settings from config, deterministic by default. No content-type schema, JDL or content-API contract change.

Affected workstreams: csrm, lms, iam

| Workstream | Effect | Compatibility |
|---|---|---|
| csrm | Every admin user loads the new admin entry. With LMS disabled it adds nothing visible; with LMS enabled it adds LMS links that only holders of LMS actions see. No locale, theme, logo, tutorial or notification change. LMS code loads in lazy chunks. Boot registers LMS actions and admin routes only when LMS is enabled. | CSRM admin unchanged in look and behaviour. The Phase 8 performance spec re-runs at the phase exit. |
| lms | Authoring, imports, assignments, approval UI. | New. |
| iam | None. Approval keeps the Phase 4 identity path (ADR 0002 blocking write); the mailer is reused by the exam-link record. | NO_CHANGE. |

## Exact paths

| Path | Change |
|---|---|
| `apps/backend/src/admin/app.tsx` (new) | `register`: custom field inputs, permission-gated menu links. `bootstrap`: enrolment Edit View side panel. Everything LMS loads through dynamic `import()`. |
| `apps/backend/src/admin/lms/**` (new) | Pages (authoring, offline exam import, test assignments), the math-markdown input, the approval panel, an admin API helper |
| `apps/backend/src/lms/admin/**` (new) | Action registration, the features route, the admin route registrar |
| `apps/backend/src/lms/authoring/**` (new; pure modules land before approval in 08-03) | Authoring domain and controllers |
| `apps/backend/src/lms/docx/**` (new) | DOCX import (OMML through XSLT) |
| `apps/backend/src/lms/omr/**` (new; the pure contract lands in 08-03) | OMR recognition and materialisation |
| `apps/backend/src/lms/ai/authoring-config.ts` (new), `apps/backend/config/` | `LMS_AI_DOCX_*` and `LMS_AI_OMR_*` settings |
| `apps/backend/src/index.ts` | Register actions in `register` and routes in `bootstrap`, only when LMS is enabled |
| `apps/backend/.env.example` | Placeholders for the new settings, deterministic and off |
| `apps/backend/package.json`, `pnpm-lock.yaml` | New dependencies, exact pins |
| `docs/migration/lms/ADMIN-AUTHORING-DEPENDENCIES.md` (new) | Provenance record |

## Before

- No `src/admin/app.tsx`; Strapi's default admin.
- Server custom fields `global::math-markdown` and `global::math-markdown-inline` registered always (storage only, Phase 3 record F-01); the admin renders them with no LMS input component.
- One LMS admin route and action: `POST /admin/lms/enrolments/:enrolmentId/approve`, `admin::lms.enrolment.approve` (registered always; the route is gated by `global::idambox-app-enabled`).

## After

### Registration rule (P8-13, P8-15)

Strapi 5.51 calls the custom admin `register(app)` without awaiting it, so the admin cannot fetch the server's flag before adding links. The server is the source of truth:
- The new admin actions are registered through `admin::permission.actionProvider` during the server `register` lifecycle **only when `IDAMBOX_APP_LMS_ENABLED` is true**. With LMS disabled they do not exist, Strapi removes stored grants for unknown actions, and no user holds them.
- Every LMS menu link names its action in `permissions`, so it renders only for holders, which means only with LMS enabled.
- Every LMS page and the approval panel also call `GET /admin/lms/features` and render nothing LMS-specific unless it answers 200.
- Every LMS admin route is registered only when LMS is enabled; otherwise the path answers 404.
- **Exception, stated for review:** the server field types and the admin input component for `math-markdown` and `math-markdown-inline` stay registered whatever the flag. Registered LMS schemas use them (D-02 keeps those types registered), and without the input the Content Manager cannot render LMS question and passage bodies. The input makes no network call and is reachable only through LMS content types, which hold no data while LMS is off.
- The existing `admin::lms.enrolment.approve` action stays registered always, as approved in Phase 4; only its new panel follows the rule above.

### Admin actions (new, category "LMS", section "plugins")

| Action uid | Display name |
|---|---|
| `admin::lms.online-test.author` | Author LMS online tests |
| `admin::lms.online-test.import` | Import LMS online tests from DOCX |
| `admin::lms.offline-exam.import` | Import LMS offline exam sheets |
| `admin::lms.test-assignment.manage` | Manage LMS test assignments |
| `admin::lms.exam-link.send` | Send LMS exam links |

### Admin routes (all `type: "admin"`, prefix `/lms`; policies `global::idambox-app-enabled` (lms), `admin::isAuthenticatedAdmin`, `admin::hasPermissions` with the action)

| Method and path | Action | Purpose |
|---|---|---|
| `GET /admin/lms/features` | any LMS action | `{ data: { enabled: true, actions: string[] } }` listing the caller's LMS actions |
| `GET /admin/lms/online-tests` | online-test.author | Paged list (page, pageSize 25, max 100) with question counts |
| `POST /admin/lms/online-tests` | online-test.author | Create a test with questions and passages |
| `GET /admin/lms/online-tests/:testId` | online-test.author | Full authoring view (correct answers included; admin only) |
| `PUT /admin/lms/online-tests/:testId` | online-test.author | Replace the authoring payload (reconcile; refused for a frozen definition) |
| `DELETE /admin/lms/online-tests/:testId` | online-test.author | Delete when no attempt exists (409 otherwise) |
| `GET /admin/lms/online-tests/:testId/stats` | online-test.author | Attempt counts and per-question statistics |
| `POST /admin/lms/online-tests/:testId/confirm-answer-key` | online-test.author | Confirm the answer key after import |
| `POST /admin/lms/online-tests/:testId/reset` | online-test.author | Reset an unattempted draft to its imported state |
| `POST /admin/lms/online-tests/import` | online-test.import | Multipart `.docx` (max 20 MiB) → parsed and enriched draft; nothing saved until the author saves |
| `GET /admin/lms/offline-exams/assignment-state` | offline-exam.import | Assignment and attempt state for a test and class |
| `POST /admin/lms/offline-exams/recognize` | offline-exam.import | Multipart PDF (max 50 MiB, 200 pages) → recognised answers for review, or `{ unavailable: true }` |
| `POST /admin/lms/offline-exams/confirm` | offline-exam.import | Materialise reviewed answers as OFFLINE attempts, idempotent per student and test |
| `GET /admin/lms/test-assignments` | test-assignment.manage | Paged list by test or student; delivery bookkeeping read-only; no token data |
| `POST /admin/lms/test-assignments` | test-assignment.manage | Create assignments (derived key and immutability rules hold) |
| `POST /admin/lms/test-assignments/:assignmentId/revoke` | test-assignment.manage | As in `lms-exam-link-contract.md` |
| `POST /admin/lms/test-assignments/:assignmentId/exam-link` | exam-link.send | As in `lms-exam-link-contract.md` |

Writes go through the Document Service, so the LMS document rules, definition locks and invariants hold. Admin routes stay out of `specification.json`, as the Phase 4 approval route does.

### Provider settings (P8-17)

On the 07-11 `feedback-config.ts` pattern, read from raw environment into a frozen config:
- `LMS_AI_DOCX_PROVIDER` (`deterministic` default, or `openai-compatible`), `LMS_AI_DOCX_MODEL`, `LMS_AI_DOCX_TEMPERATURE` (0..1), `LMS_AI_DOCX_TIMEOUT_MS` (1000..120000), `LMS_AI_DOCX_BASE_URL`, `LMS_AI_DOCX_API_KEY`.
- `LMS_AI_OMR_*` with the same keys.
- Malformed or incomplete settings mean "unavailable", never a remote call. Unset means deterministic. No CSRM AI setting changes. Calls use the shared compatible client; if a new client option is needed it is additive and the CSRM AI provider suites re-run.
- When the configured provider cannot read images, OMR recognition answers `{ unavailable: true }` and the page offers manual entry.

### Dependencies (P8-18)

Exact pins after a recorded host provenance check (registry metadata, maintainers, licence, install scripts, a release at least two weeks old), in `docs/migration/lms/ADMIN-AUTHORING-DEPENDENCIES.md`: `saxon-js`, `fast-xml-parser`, `mathml-to-latex`, `@codemirror/commands`, `@codemirror/lang-markdown`, `@codemirror/language`, `@codemirror/state`, `@codemirror/view`, `mathlive`. PDF handling uses `unpdf` (already a dependency) unless 08-09 records why it cannot. Preview rendering uses the existing `@idambox/math-markdown`.

### Dropped from the source admin

The branding controls guard, the apply-window panels, the lmsuser tools panel (lmsuser no longer exists, D-16), the `admin-or-editor` policy (replaced by the actions above), Google Cloud Run and storage paths.

## Compatibility

- CSRM admin: identical with LMS disabled; with LMS enabled, CSRM-only admins see no LMS link (they hold no LMS action).
- Content API and `specification.json`: unchanged by this record.
- Disabling LMS after it was enabled removes the new actions; stored grants for them are deleted by Strapi and must be granted again after re-enabling (super admins hold them automatically).

## Tests

- `apps/backend/tests/lms-admin-extensions.integration.test.ts`: LMS off → no new action, features route 404, every LMS admin route 404; LMS on → present; super admin holds them; a role without them gets 403; the approval route unchanged.
- `apps/backend/tests/lms-admin-ui.unit.test.ts`: link and panel permission decisions, panel state mapping (success, 409 resolution, failure).
- `apps/backend/tests/lms-authoring-*.unit.test.ts`, `lms-authoring-routes.integration.test.ts`, `lms-docx-import.unit.test.ts`, `lms-authoring-provider.unit.test.ts`, `lms-omr-*.unit.test.ts`, `lms-omr-routes.integration.test.ts`, `lms-assignments-admin.integration.test.ts`.
- `lms-endpoints-approval.integration.test.ts` unchanged and run.
- `pnpm --dir apps/backend build` (admin build) and a browser check of the admin with LMS on and off.
- Phase exit: CSRM Phase 8 performance spec (`apps/csrm/e2e/performance.spec.ts`).

## Rollback

Delete `src/admin/app.tsx` and `src/admin/lms/` (Strapi falls back to its default admin), unregister the LMS admin actions and routes, remove the settings and dependencies. Server custom fields stay. No table, column or row is dropped; tests authored or imported stay as LMS data.
