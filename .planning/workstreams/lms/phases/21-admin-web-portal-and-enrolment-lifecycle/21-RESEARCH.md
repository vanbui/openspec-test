# Phase 21: Admin web portal and enrolment lifecycle — Research

**Workstream:** lms  
**Researched:** 2026-12-06  
**Status:** Complete, repository-only research; ready for planning, implementation unstarted.  
**Confidence:** High for inspected repository seams; runtime and host checks below remain unperformed.

## Summary

Build dedicated Admin operations on the existing Strapi authorization, guarded domain services and append-only event log. Implement backend foundations first, then backend and web jobs in bounded runs. A job's portal E2E must pass before its matching Strapi operational entry, action and direct routes retire in that job's shipping plan. Do not create one phase-sized backend plan or one phase-sized web plan.

The expensive dependencies are actor-aware approval, transaction-bound audit/replay, record-scope admission for an explicit new Role, lifecycle/membership serialization, and write guards covering inverse relations. These must precede portal forms. Reuse existing session, family, assignment and spreadsheet primitives, but do not call their Strapi-admin-only wrappers with fabricated admin ids or widen Tutor admission.

Two repository facts need explicit planner treatment:

- `write-excel-file` is already a direct backend dependency at **4.1.1**, pinned in `apps/backend/package.json` and `pnpm-lock.yaml`, and used by CSRM. The approved record's description of it as a new dependency and its later-release provenance are stale relative to this checkout. Reuse the installed Node API; do not upgrade a shared dependency just to satisfy wording. Record a clarification and the offline host verification task below; changing package policy or output semantics requires an amendment.
- The two LMS catalogue files are deliberately at different historical stages. Bootstrap has **3 Roles / 22 Functions / 64 FunctionAPIs**; the migration draft has **2 / 15 / 38**. Tests compare through approved deltas. The Phase 21 instruction to update both needs a closed additive delta and adapted historical checks, not an assumption that they are currently identical.

Research-only ends before validation-artifact creation and optional pattern mapping in the workflow. The pattern map is included here; no separate `21-PATTERNS.md`, execution plan or planning-complete state is produced.

## Authority and scope

Read in this order:

1. `AGENTS.md`, `.planning/PROJECT.md`, `SingleAgentPrompt.md` validation scope and `docs/agents/domain.md`.
2. `docs/migration/lms/MIGRATION-BRIEF.md`, `docs/migration/lms/SOURCE-INVENTORY.md`, `docs/migration/lms/CONTENT-TYPE-MAP.md`.
3. `.planning/workstreams/lms/ROADMAP.md` Phase 21 and `.planning/workstreams/lms/REQUIREMENTS.md`: ADM-03, ENR-07, ENR-08, ADM-04, ADM-05; QA-07 rejection carry-in.
4. `docs/contract-gaps/lms-phase-21-admin-portal.md` and `docs/contract-gaps/lms-phase-21-admin-operations.md`, **sections 1–13 approved as written 2026-12-06**, including IAM confirmation and P21-31.
5. `.planning/workstreams/lms/phases/21-admin-web-portal-and-enrolment-lifecycle/21-CONTEXT.md`, P21-01..P21-31, and `21-UI-SPEC.md` in the same phase directory.
6. `docs/references/specification.json`, `docs/references/idambox-datamodel.jdl`, `docs/design/csrm-design-direction.md`, `packages/design-tokens` and `docs/migration/lms/PHASES.md` standing gate.

No D-01..D-30 decision is reopened. D-26's reversal and D-18's operational/authoring split are already approved. Historical pending-approval text in CONTEXT, GATE and earlier SUMMARY entries is superseded by the approved record and UI contract; do not seek the same approval again. No IAM schema, grant or SCIM change is authorized. Source was inspected read only through the configured source root. Source-relative enrolment service is generic CRUD; source event-log service has raw transaction/dedupe behavior. Target guarded services are the implementation authorities. Do not port source static credentials, web proxies, identity conventions or historical migration files. Inventory/map notes about admin-only enrolments/events are superseded only for the 49 approved operations; generated CRUD remains closed.

## Standard stack and responsibility

| Concern | Existing version or facility | Phase 21 use |
|---|---|---|
| Backend | Strapi 5.51.0; strict TypeScript; node:test; Knex 3.0.1 | All authority, transactions, projections, CSV parsing and workbook creation |
| Database | better-sqlite3 12.8.0; pg 8.23.1 | SQLite development and disposable tests; PostgreSQL row-lock/concurrency proof |
| Web | Next 16.3.6; React 19.2.4; zod 4.4.3 | Server Components, validated server actions and interactive forms |
| Transport | `packages/strapi-client`, openapi-fetch 0.17.0, server-only | Request-local user credentials; generated LMS paths; binary streams |
| CSV | csv-parse 7.0.2; existing spreadsheet neutraliser/writer | Strict bounded CSV import and literal-safe output; no new reader |
| XLSX | write-excel-file 4.1.1, `write-excel-file/node` | Existing typed Node writer; no new frontend package |
| Presentation | Installed shadcn/ui, semantic tokens, state/form/table primitives | Both `edbright` and `bproton` build-time themes, light only per UI contract |
| Tests | Vitest 4.1.11; Playwright 1.58.2; axe 4.11.0 | Targeted schema/service/component tests, protocol and real-backend E2E |

Domain rules belong in backend services, shared input schemas and feature models, never JSX. Do not add generic CRUD, a frontend API facade, an identity editor, a new membership entity, a notification scheduler or automatic placement. The application flag gates behavior, not content-type registration.

## Contract-section implementation and pattern map

All paths in this map are existing target files unless explicitly marked proposed. A proposed module name is a factoring suggestion, not an already implemented service.

| Approved section | Exact existing extension points | Planner action and proof |
|---|---|---|
| §1 Role/Functions | `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json`; `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json`; `apps/backend/src/bootstrap/seed-lms-data.ts`; `apps/backend/src/platform/effective-grants.ts`; `apps/backend/src/platform/register-grant-invalidation.ts` | Add explicit `role.lms_administrator`, eight Functions and 49 FunctionAPIs; keep existing dashboard/profile Functions and every prior grant. Seed validation currently hard-codes 3/22/64. Prove reseed/no writes on repeat, preservation of Role links and ordinary cache invalidation |
| §2 scope/input | `apps/backend/src/policies/lms-record-scope.ts`; `apps/backend/src/platform/function-api-gate.ts`; `apps/backend/src/lms/scope/operations.ts`, `predicates.ts`, `filters.ts`, `membership.ts`, `projection.ts`; `apps/backend/src/lms/http/schemas.ts` | Add Role-bound `admin` descriptor/branch and eight rule names. Resolve stored targets and LMS people eligibility; service transaction repeats eligibility/self checks. Dedicated Admin DTOs; no Tutor projector inheritance |
| §3 operation register | `apps/backend/src/api/lms-class/routes/academic.ts`; `apps/backend/src/lms/http/academic.ts`; `scripts/lms/check-phase4-contract.mjs`; `scripts/lms/phase19-contract.mjs`; `scripts/lms/phase20-contract.mjs`; `docs/references/served-operations.json` | Model literal routes, named handlers and closed ledger composition after Phase 19/20. Proposed `scripts/lms/phase21-contract.mjs` owns exact section-3 metadata, shapes and retirement deltas. Support multipart, 201 and two binary media types explicitly |
| §4 lifecycle/provisioning/contact | `apps/backend/src/lms/enrolment/approve.ts`, `pending.ts`, `family.ts`, `password-setup.ts`, `admin-routes.ts`, `password-setup-route.ts`; `apps/backend/src/lms/model/people.ts`; `apps/backend/src/iam/identity/write-context.ts` | Keep single-use transaction-bound provisioning. Add actor discriminant for authenticated IdamBox actor versus temporary legacy wrapper; no fabricated `admin::user`. Add lifecycle/contact service around it. Preserve own-email refusal, identity collision and post-commit password setup behavior |
| §5 people/families | `apps/backend/src/lms/family/links.ts`, `consents.ts`, `reads.ts`, `admin.ts`, `access-events.ts`; `apps/backend/src/lms/model/family.ts`, `people.ts`; `apps/backend/src/iam/identity/register-identity-writes.ts` | Reuse trusted family write and learner lock; centre consent via CENTRE; fresh link on relink. Exact-email lookup only in approved contexts. Narrow locked Tutor connect/disconnect, preserve all other Roles, detach revoked Tutor's classes with events |
| §5 classes/timetable | `apps/backend/src/lms/model/class.ts`, `effective-relations.ts`, `timetable.ts`; `apps/backend/src/lms/timetable/admin.ts`, `sessions.ts`, `roll.ts`, `attendance.ts`, `centre-time.ts` | Extract shared generator/change logic from admin-session wrapper. Add operational class input and immutable-reference checks. Add authenticated reasoned Admin roll correction without widening Tutor window or recorder invariant globally |
| §6 placement | `apps/backend/src/lms/admin/assignments/service.ts`, `routes.ts`; `apps/backend/src/lms/admin/exam-links.ts`; `apps/backend/src/lms/exam/token-service.ts`, `capability.ts`, `admission.ts`, `controller.ts`; `apps/backend/src/lms/model/online-test.ts`, `attempt.ts` | Associate ENTRANCE/ONLINE assignment to enrolment and PLACEMENT purpose. Adapt issuer/revoker actor context, preserve token/attempt guards. MODULE-only residual authoring must filter before pagination and reject ENTRANCE ids on every read/write/send/revoke |
| §7 imports | `apps/backend/src/lms/enrolment/pending.ts`, `family.ts`; `apps/backend/src/csrm/spreadsheets/import-file.ts`, `header-match.ts`, `value-convert.ts`; `apps/backend/src/lms/model/family.ts`, `class.ts`; `apps/backend/src/lms/family/retention.ts` | Reuse parser and validators, not CSRM domain importer semantics. Proposed private preview schema and LMS import services; actor/digest/TTL binding, full diagnostics, atomic revalidation/commit, daily gated cleanup |
| §8 exports | `apps/backend/src/csrm/spreadsheets/csv-writer.ts`, `neutralise.ts`, `xlsx-writer.ts`; `apps/backend/src/csrm/files/send-stored-file.ts`; `apps/backend/src/lms/family/reads.ts`; `apps/backend/src/lms/scope/projection.ts`; `apps/backend/src/lms/tutor/gradebook.ts` | Reuse spreadsheet primitives and released projection concepts. Tutor gradebook cannot become Admin response wholesale. New LMS released-only projectors select fixed columns and order, cap before generation and append DATA_EXPORTED before bytes leave |
| §9 audit/history | `apps/backend/src/lms/audit/event-log.ts`; `apps/backend/src/lms/model/people.ts`; `apps/backend/src/lms/register.ts`; `apps/backend/src/lms/family/access-events.ts`, `retention.ts`, `admin.ts`; `docs/privacy/lms-retention.md` | Extend existing append-only path to paired nullable subject with active actor/target for trusted centre events. Safe v2 metadata, private replay outcomes, legacy compatibility, non-recursive paginated audit and learner history |
| §10 retirement/guards | `apps/backend/src/index.ts`; `apps/backend/src/lms/admin/extensions.ts`, `boundary.ts`; `apps/backend/src/admin/app.tsx`; enrolment/family/timetable/assignment files above; `apps/backend/src/lms/register.ts` | Retire both UI and server registrations after matching E2E. Add Document Service, database and relation-manager guards; retain explicit trusted creation, family, identity-owner and seed capabilities |
| §11 personas | `apps/backend/src/bootstrap/seed-lms-development-data.ts`, `seed-lms-uat2-term.ts`; `apps/backend/src/keycloak/development-fixture-subjects.ts`; `docker/keycloak/import/idambox-realm.json`; `apps/backend/scripts/lms-uat-fixtures/scenarios.ts`, `runner.ts`, `gates.ts`, `report.ts`, `local-transports.ts`; `apps/lms/src/lib/auth/development-adapter.ts`; `apps/lms/e2e/fixtures.ts` | Add Administrator One/Two consistently, keep all existing actors. Extend development chooser allowlists and realm digest checks. QA-07 must invoke real reject/contact services; no status patch |
| §12 schema/backfill/gates | `docs/references/idambox-datamodel.jdl`; `docs/references/specification.json`; `apps/backend/src/lms/model/database-invariants.ts`; `apps/backend/src/bootstrap/ensure-lms-indexes.ts`; `apps/backend/src/index.ts` | Additive model and reviewed backfill, metadata-derived columns, targeted indexes and dual-dialect proof. Standing gate in every implementation plan |
| §13 self-administration | Existing service transactions and trusted-write capabilities above; `apps/backend/tests/lms-family-model.integration.test.ts`, `lms-timetable-model.integration.test.ts`, `iam-ownership.integration.test.ts` | Central pure self-target predicate may help, but enforce after locked record resolution in every named action/import path. 409 SELF_ADMINISTRATION_REFUSED; no state/event/send. Test both Admin personas and successful other-person counterparts |

## Authorization and operation wiring details

`function-api-gate.ts` stores admission in a private symbol, bound to identity, application, client binding and exact operation. `lms-record-scope.ts` reuses it and refuses registered source services. Keep that chain: app enabled → function-api gate → record scope → service validation and transaction. Do not replace it with an Admin-name shortcut.

The record policy currently admits Student from requestorRoles, Tutor by explicit Role name and Parent by explicit Role name. Descriptors and `LmsBranch` currently contain only student/tutor/parent. `lmsOperationDescriptor()` returns null unless one of those branches exists. A new catalogue Role alone therefore cannot authorize an operation. Extend all of these together, including `PROJECTION_RESOURCES`, `LMS_DENIED_RESOURCES` notes, rule lookup, filter composition and tests. Admin branch admission must require the explicit non-birthright LMS Administrator Role holding this specific operation. A differently named explicit Role with the same copied grant must not select that branch. Common self profile/dashboard/membership operations keep their existing scope.

Whole-centre reads cover every LMS campus. People are bounded to learner profiles, ACTIVE guardian links or explicit LMS Tutor/Parent/Administrator Roles. Apply eligibility/search/campus restrictions before count and pagination. Exact-email candidate lookup is narrowly allowed for Tutor q+role and guardian linking, not a searchable shared identity directory. Resolve link/assignment/session ids to stored targets, then check eligibility and §13 again under lock. Never trust body actor, Role, membership, lifecycle or branch fields. Collection no-grant is refusal, not an empty collection. Entity unknown/malformed/foreign behavior follows the approved uniform 404, including policy-level malformed-id handling; the current policy's generic deny must not accidentally turn new entity paths into an existence oracle.

Keep Admin operations disjoint from Student/Tutor/Parent paths. A combined-role person's existing marking capabilities are used only on Tutor paths. Admin exports/history cannot receive unreleased fields through union projection. Raw enrolment/event/preview/token CRUD remains denied.

### Catalogue and checker transition

- Bootstrap catalogue: `apps/backend/src/bootstrap/idambox-lms-role-function-api-catalogue.json`.
- Historical migration copy: `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json`.
- Runtime count/shape validator and seed: `apps/backend/src/bootstrap/seed-lms-data.ts`.
- Copy/history/grant assertions: `apps/backend/tests/lms-domain-seeds.integration.test.ts` (especially the approved-catalogue test), plus `scripts/lms/check-phase4-contract.mjs` and `apps/backend/tests/lms-endpoints-contract.integration.test.ts`.

Both copies must receive the approved Phase 21 additions, while retaining each copy's existing entries and approved historical corrections. If only additive Phase 21 entries are applied, bootstrap becomes **4/30/113**, and draft becomes **3/23/87**. Do not copy the live catalogue over the historical draft and erase the history the tests intentionally compare. Add a closed Phase 21 delta, validate it in both, subtract it before the historical comparison, and assert old Student/Tutor/Parent/CSRM grants are unchanged. Freeze an appropriate pre-Phase-21 snapshot where required rather than redefining a baseline as today's expected result. These are LMS-specific counts; `apps/backend/tests/fixtures/phase21-contract-before.json` already belongs to CSRM's Phase 21 and must not be repurposed.

The checker composes Phase 17/19/20 additions and pins literal descriptors, route security, schemas, matrix rows and served operations. It currently assumes JSON request bodies, 200 success, a single file MIME special case and a single historical admin approval policy. Extend its row metadata to express approved 201 responses, multipart preview, CSV/XLSX attachments and job-local retirement without loosening old checks. Add mutation tests proving wrong Admin Role, grant, branch, field, MIME, operation, retired route or missing row fails. Do not merely increase counts.

The legacy input-validator key `lms/admin-approve-enrolment` and `LmsAdminApproveEnrolmentRequest/Response` already exist, even though the old Strapi-admin approval is not an OpenAPI operation path. The new portal register uses that operation id. Stage any replacement so the old admin wrapper's empty input/old output remain valid until its E2E-gated retirement, or use an internal legacy validation key during coexistence. Never create duplicate OpenAPI operation ids.

## Domain implementation notes

### Lifecycle, approval and contact

`approve.ts` reserves SQLite's writer with a no-op lead update before reads; PostgreSQL locks that same row. The single-use AsyncLocalStorage capability is bound to host, transaction, exact row/data and provisioned user. `consumeEnrolmentApprovalWrite()` currently checks an active `admin::user` and permits only enrolmentStatus/provisionedUser/updatedAt. `model/people.ts` independently guards Document Service and database writes. Refactor these as one tested change; a controller rewrite alone cannot authorize a new lifecycle update.

Preserve collision refusal and no-own-email child refusal. Re-enrolment and transfer reuse the verified source provisionedUser; public/import email collisions never imply identity ownership. Family approval grants Parent additively, links once and records only requested GIVEN consents. Do not expose passwords/external subjects. Existing post-commit password setup is separate from the decision and family notice. Local transaction rollback cannot undo a remote identity creation: keep reconciliation evidence for learner and guardian creation failures without logging secrets.

Use enrolmentStatus as decision and lifecycleStatus as placement/access history. Add lifecycle services for applicant decision, waitlist placement, trial, placement completion, withdrawal, later-period successor and same-period transfer. Lock learner/profile and affected classes in stable order; transfer closes source, opens successor, moves only unneeded membership, writes two correlated events and one successor contact task atomically. Existing class.students remains the scope input. Trial/placement/waitlist must never add that relation. Withdrawal must not disable the shared user, erase work or drop other class access.

Contact is persisted work: decision event reference, safe snapshot, eligible recipient, maximum 50 pending items. CONTACT_BACKLOG_FULL must roll back the transition. Recompute eligible recipient when recording contact, including after guardian revoke. PHONE/IN_PERSON require actual successful contact and valid time. EMAIL requires the approved successful real decision-notice reference; password setup, exam mail, stub and queued outcomes cannot satisfy it. Replay yields the original result and neither repeats provisioning/sends nor appends duplicate contact evidence.

### Family, Role, class and timetable guards

`model/family.ts` already provides transaction-bound trusted writes and learner serialization. `links.ts` creates a fresh row on link and preserves revoked history; `consents.ts` writes current consent and event in a transaction, with unchanged-status no-op behavior. The portal wrapper must still provide its replay-safe administrative outcome and audit semantics when a requested status is already current, without duplicating a consent-change event. `assignParentRole()` uses connect rather than replacement of roles; reuse that principle, adding locked eligibility and narrow Tutor-only capability.

Class rules currently require subject-level and academic period, prevent Student/Tutor overlap and protect module ownership. Add campus, period-contained date validation, operational text/HTTPS limits and reference immutability after enrolment/session use. No nested content, student membership or class deletion. Tutor revoke detaches all their Tutor class links transactionally, with per-class events; regrant does not restore them.

Phase 19 `timetable/admin.ts` owns `weeklyDates`, `planSessions`, generation and cancel/move/make-up under Strapi admin admission. Extract pure/shared domain logic rather than call it with a fake session. Existing changeSession writes and audits without an enclosing action transaction; the portal adapter must wrap mutation plus audit together, not inherit that atomicity gap. Keep Australia/Sydney DST conversion, class/term intersection, generation maximum 200 and same-class/start idempotency. Keep family-visible changeNote at 200 characters, reason separately at 500.

`roll.ts` uses assigned tutorClassIds, excludes the actor from roster, enforces SCHEDULED status, optimistic roll timestamp, duplicate/member checks and a window from 30 minutes before start to 14 days after end. `model/timetable.ts` also requires recordedBy to be an assigned Tutor and not the learner. The dedicated Admin correction needs a transaction-bound exception to that recorder invariant, plus reason, no own entry and cancelled-session refusal. Keep Tutor rules unchanged. Do not assume current roll `updatedAt` is the session timestamp: it derives from attendance recordedAt and can initially be null. The approved common W requires an Instant whereas the Phase 19 whole-roll version can be null; make the Admin DTO's concrete version source explicit in the contract encoding and tests, and flag any required shape amendment instead of guessing a timestamp. Trial outcome is separate supervised evidence, never a fake normal roll entry.

### Placement

`admin/assignments/service.ts` lists/creates assignments and preserves studentTestKey uniqueness. `exam/token-service.ts` locks assignments (`lockExamAssignment`), issues hashed expiring capabilities, blocks submitted reassignment and revokes tokens. Issuance/revocation currently take numeric Strapi admin ids. Adapt their trusted actor/audit context without relaxing issuance, throttle, expiry, studentTestKey or attempt locks. Record safe send outcomes only; raw token exists only inside existing delivery/capability paths.

Portal candidate/list/create/send/revoke must check ENTRANCE and ONLINE and associate the approved provisioned learner's row. PLACEMENT is purpose, never testType. Submitted results use existing release semantics. Existing exam media refusal/constants remain until carry-in D6 is implemented and tested through private exam admission; a public image URL is not an acceptable shortcut.

The old assignment routes must restrict MODULE **before** pagination, including selectors, exact assignment lookup, create, send and revoke. Retain manage for MODULE, replace residual send permission with `admin::lms.module-exam-link.send`, and remove ENTRANCE panels on both assignment and learner surfaces. The same shared services can serve both callers only with explicit caller-purpose guards. Prove old MODULE authoring succeeds and every old ENTRANCE route refuses after retirement.

### Audit, replay and imports

`event-log.ts` requires userDocumentId, resolves the stored learner and actor, dedupes, and creates through a private append context. `model/people.ts` and `register.ts` enforce append-only below Document Service. Paired null userId/userDocumentId must be admitted only for trusted centre events with active authenticated actor and permitted target, never by globally making subject validation optional. Preserve v1 events and historical admin ids; use safe label snapshots rather than inventing retrospective actors. Subjectless events have no deletion schedule in this phase; extend `docs/privacy/lms-retention.md`. Only record-opened retention expires at 24 months. Audit list does not log itself; learner history opens retain hourly dedupe.

Current dedupe-by-key is not the full approved replay contract. Add persisted private actor+operation+requestId identity, body digest and safe outcome using the existing event store. Check authorized replay before concurrency; changed body with same id is 409. Serialize request identity before domain mutation so two concurrent first attempts cannot both mutate before losing an event unique key. With PostgreSQL, catching a unique violation in an aborted transaction and then querying is unsafe without a savepoint/conflict-safe insert. Exercise the append race and replay race on both engines. No successful state survives append failure. Binary replay may recompute safe current data but never repeats the action event or broadens projection. Delivery effects occur after commit and need durable replay treatment for unknown outcomes; do not blindly resend on retry.

Import preview can write only its private preview row and IMPORT_PREVIEWED event. Use csv-parse with byte/row/cell/header limits before broad allocations; reject bad UTF-8, duplicate/unknown headers, header-only input, formulas and illegal controls. Parse full file, not the first page. Families group by familyKey and childKey, enforce 1–6 children and agreement of shared fields; preserve Phase 20 duplicates, privacy version and explicit boolean consent assertions. Students create PENDING leads only; classes create only and reuse Tutor/self-target validators. At most 500 rows and 2 MiB; never silently update/skip.

Preview stores normalizedRows/diagnostics privately, SHA256 digest, actor, status and 30-minute expiry. Initial response returns first 100 rows; subsequent pages expose every value and error. Commit locks preview and relevant parents in stable order, rechecks current grant, self-target, owner, expiry, digest, duplicates and references, then creates all rows/events in one transaction. Stale reference returns IMPORT_PREVIEW_STALE with zero partial writes. Replay returns summary. Daily LMS-gated cleanup handles uncommitted previews and purges committed row data after 24 hours without deleting audit identity/count evidence. No raw CSV or personal row values in logs/events.

## Binary download through the typed client, without a BFF

There is no need for a new Route Handler or public download token. The existing server-only typed client can issue the explicit POST with current user credentials. `packages/strapi-client/src/client.ts` is generic over generated paths, injects request-local headers and accepts an injected fetch for tests. `apps/lms/src/lib/api/server-client.ts` adds versioned-path enforcement and no-store. Keep those properties.

Repository evidence: installed openapi-fetch 0.17.0's `src/index.js` returns `response.body` for `parseAs: 'stream'` and parses errors separately; its types map stream to `Response['body']`. The installed Next server-action transport contains readable-stream serialization and byte-chunk handling. This is an implementation route supported by local code inspection, **not** a claim that a Phase 21 streaming action has passed E2E.

Recommended service/action sequence:

1. Validate closed input in the server action and invoke an LMS feature service. Call `client.POST('/v1/lms/admin/exports/gradebook', { body: { data: validatedInput }, parseAs: 'stream' })` after generation supplies that path. Equivalent explicit methods serve roster/results. Never use an href/prefetch or raw page fetch.
2. On non-200, map typed errors to the UI result, never construct a file from an error envelope. On 200, require a non-null stream and exact allowed MIME; validate safe generated attachment name, no-store and any supplied length. Do not forward arbitrary upstream headers, credentials, Response or Error objects through the action.
3. Return serializable safe metadata plus a `ReadableStream<Uint8Array>` through the action. Wrap it to validate byte count, propagate errors and cancellation, and enforce a documented implementation resource bound. The contract's 10,000-row bound is mandatory but not itself a byte-memory bound; do not silently truncate or invent a new public byte refusal without recording it.
4. The client form consumes the stream and creates a Blob/object URL only after complete successful receipt, then triggers a named download and revokes the URL. This streams the upstream/action transport; the portable browser save path still buffers a complete Blob. It is not an unbounded native streamed-to-disk claim. Stream failure shows the UI contract's unknown-download outcome and preserves retry identity; abort cancels upstream where supported.
5. Strapi completes eligibility, projection, generation and required audit append before serving bytes. Node can serve the generated buffer as a readable response. Existing XLSX writer calls toBuffer(), so transport streaming does not make workbook generation constant-memory. Count before building, batch selection, respect row cap and test large feedback cells.

The existing bounded-buffer fallback is already proven structurally by `apps/lms/src/features/media/private-file-service.ts`, which uses onResponse bounds then `parseAs: 'arrayBuffer'`, and `apps/csrm/src/features/exports/export-actions.ts` / `export-file-check.ts`, which return checked Uint8Array and metadata through actions. Prefer the stream path if the targeted production-build action/browser probe passes. If framework/proxy behavior blocks it, preserve the same API and use that bounded byte-action pattern; it still obeys typed transport and no-BFF. Record which behavior was actually demonstrated. Do not copy CSRM's arbitrary view/column selection into these fixed-column LMS exports.

Tests must cover typed POST body/credential forwarding, two MIME types, safe filenames, JSON error, null/empty/short/oversize stream, mid-stream error, abort, no content on audit failure, request replay and production browser download. Test streams with multiple chunks/delayed completion; a single Buffer mock proves neither streaming nor cancellation.

## XLSX API and offline provenance

The repository's `apps/backend/src/csrm/spreadsheets/xlsx-writer.ts` imports default `writeXlsxFile` and `Cell`, `Sheet` from `write-excel-file/node`. It builds `Sheet<Buffer>[]` with sheet name, stickyRowsCount, widths and data; text cells use `{ value, type: String, format: '@' }`, finite numbers use Number, dates use Date, headers use bold fontWeight, and `writeXlsxFile(input).toBuffer()` returns Buffer. No cell uses Formula. Existing neutralisation and 32,767-character cell bound are deliberate, tested safeguards.

Reuse or extract this domain-neutral writer without changing CSRM output. Its current date format is `d mmm yyyy`, appropriate to CSRM date-only values; LMS exports require typed UTC instants and a clear UTC header note. Add a format option or a small LMS adapter, with CSRM unchanged and separate instant round-trip tests. Do not silently pass instants through a date-only display. Sheet names are exactly Roster/Gradebook/Results. Fixed columns and order are §8's; zero rows is a header-only valid file. Released/unreleased sentinel tests must inspect CSV and workbook XML/cells, including metadata, formula cells, links and hidden fields.

Existing provenance is `docs/contract-gaps/phase-19-exports-and-export-log.md` and `.planning/workstreams/csrm/phases/19-csv-export-and-import-hardening/19-RESEARCH.md`: prior recorded checks for 4.1.1, Node entry, typed cells, package/license and type-resolution caveats. `read-excel-file@9.3.10` is also already installed for CSRM round-trip tests; this phase adds no reader and imports only CSV. Do not interpret the approved dependency allowance as a requirement to duplicate a package.

**Host task before any dependency change:** verify registry version, release/changelog provenance for claimed 4.1.2/4.1.3, exact integrity/license/Node support, types with backend module resolution and transitive changes, then decide whether the already installed supported release suffices. Network is unavailable here. No fresh security, maintenance, publication-date or later-version claim is verified by this research. Prefer the pinned working package unless a concrete compatibility issue requires an approved change. Run existing spreadsheet tests and CSRM reached exports if the shared writer/package changes.

## Exact spec, JDL and schema edit points

| Artifact | Edit point / safeguard |
|---|---|
| `docs/references/specification.json` | Add `/v1/lms/admin/*` paths with `/api` server base, 49 exact section-3 operation ids, bearer security, branch/projection metadata, strict requests and responses. Schema error codes must include stale/replay/self/backlog/preview/size cases without weakening prior responses. Binary 200 declares CSV/XLSX and safe headers; preview multipart must not be described as JSON |
| `apps/backend/src/lms/http/schemas.ts` | Add matching LMS_SCHEMAS and LMS_INPUTS metadata. Shared validator currently omits minItems and minProperties: empty partial objects/rolls cannot rely on schema declarations alone. Add generic support with focused regressions, or explicit domain checks, and ensure checker/schema parity. Also enforce date validity, enums, unique lists and bounded queries in services |
| `docs/references/idambox-datamodel.jdl` | Extend entities LmsEnrolment, LmsOnlineTestAssignment, LmsEventLog; enums LmsEnrolmentLifecycleStatus, LmsTrialOutcome, LmsPlacementPurpose, LmsImportKind, LmsImportPreviewStatus; add LmsImportPreview and actor relation. Existing entity block anchors: assignment near 611, enrolment near 669, event near 687; LMS relationships near 753–766, family relationships near 851. Anchors may move; match entity names |
| `apps/backend/src/api/lms-enrolment/content-types/lms-enrolment/schema.json` | Add §4 lifecycle/reference/contact fields, preserve legacy fields; nullable lifecycle for ambiguous history, new public/import leads explicitly APPLICANT |
| `apps/backend/src/api/lms-online-test-assignment/content-types/lms-online-test-assignment/schema.json` | Add private enrolment relation and purpose; no purpose for MODULE; retain uniqueness and token relation invariants |
| `apps/backend/src/api/lms-event-log/content-types/lms-event-log/schema.json` | Paired nullable subject fields plus targetType/targetDocumentId/private reason/correlation; trusted append invariant remains mandatory |
| Proposed `apps/backend/src/api/lms-import-preview/content-types/lms-import-preview/schema.json` | Private actor/digest/status/expiry/normalized rows/diagnostics/commit summary; no general content API |
| `apps/backend/src/lms/model/uids.ts`, `rules.ts`, `register.ts` | Register new model rules and guarded low-level/relation writes. All types stay registered while app is disabled |
| `apps/backend/src/bootstrap/ensure-lms-indexes.ts` | Add only approved queue, preview-owner/expiry and audit target/time query indexes. Existing query indexes are PostgreSQL-only; do not put integrity solely in them |
| `apps/backend/src/lms/model/database-invariants.ts` | Metadata-derived integrity verification and dual-dialect indexes where applicable; distinguish existing integrity constraints from PostgreSQL-only query indexes |
| `apps/backend/src/index.ts` | Boot/backfill ordering, route/action retirement, preview cleanup start/stop and app flag gating |
| `apps/lms/src/lib/api/generated/schema.d.ts` | Generate via `pnpm --dir apps/lms api:generate`, check with app script. `packages/strapi-client` has no application schema generator; it consumes Paths |
| API checks of other applications | `apps/csrm` api:check regenerates then git-diffs its schema, so additive shared paths can dirty it. Follow the existing host-reviewed generated-file process; do not silently regenerate another application's client in this research/plan scope or claim its check clean. Allocate this host coordination in each contract batch |

The migration draft JDL is historical input; the authoritative JDL above governs the additive phase changes. Do not revive membership options from the old CONTENT-TYPE-MAP after two class relations have been established.

## Migration, concurrency and backfill risks

| Risk | Required implementation / evidence |
|---|---|
| SQLite schema rebuild/nullability | Test upgrade from populated pre-phase schema and fresh boot; retain all event data, documentIds, indexes and relations after nullable-subject addition. New lifecycle default must not stamp legacy APPROVED rows APPLICANT |
| PostgreSQL not-null and joins | Verify both physical subject columns become nullable together; existing relation tables/foreign keys survive. Use metadata for table/column names. No guessed SQL column name or SQLite-only proof |
| Ambiguous historical placement | Do not infer class/period from current membership when multiple candidates exist. Backfill only unambiguous evidence, leave lifecycle null and mark review; preserve access. No invented predecessor/contact/event history. Existing APPROVED dedupe still prevents reprovisioning |
| Serialization | Lock learner/profile then affected classes in stable order, consistent with preview, transfer, Tutor revoke and family operations. SQLite's first writer reservation precedes deciding reads; PostgreSQL FOR UPDATE is required for real parallel writers. One serial node:test run does not prove concurrency safety |
| Duplicate active/successor rows | Enforce open learner/class/period and pending-successor rules under parent locks; test concurrent approve/place/transfer/re-enrol. Preserve other ENROLLED membership when withdrawing one row; no broad disconnect |
| Relation bypass | Exercise content-manager plus Document Service, db.query, bulk, nested connect/disconnect/set and inverse User/Class/Role/Guardian edits. Existing entityManager relation guards in register.ts are the analog. A lifecycle callback alone does not cover relation-only paths |
| Append/replay | Subjectless and legacy events, rollback on append failure, concurrent same request, changed digest, request replay before stale check, safe outcomes and no duplicate send. Guard append race recovery on PostgreSQL aborted transactions |
| Provisioning outside local DB | Remote account can outlive local rollback; preserve reconciliation and never match a different human by email. Imported leads create no identity. No-own-email remains blocked |
| Fresh seeds and upgraded catalogues | Reseed adds exactly reviewed grants without resetting existing user Role links; update all fixture count/digest pins. Existing seed helpers may need narrow trusted contexts after stricter guards; do not add a global bypass |
| Preview retention | Expiry prevents commit at 30 minutes; cleanup at 24 hours is separate. Purge personal normalized content; retain audit digest/count/id evidence. Restart and LMS-disabled behavior tested |
| Operational retirement | Field guards ship before old surfaces disappear; no temporary unaudited bypass. Never unregister types or delete shared platform admin. Restore operational paths only through an explicit guarded/audited amendment |

Schema/lifecycle/audit changes are one-way once used. A rollback requires a data migration preserving identities, Role links, history, class relations and subjectless events. Disabling LMS is an access switch, not rollback. Production ETL remains deferred under D-07; synthetic upgrade/backfill tests do not import external production data.

## Web extension points and page patterns

Use `apps/lms/src/features/access/route-registry.ts` for capability definitions, `navigationFor`, group labels, NavigationHref, matchers and precedence; `navigation.test.ts` for role-union/active-item behavior. Add the Admin group once with each §1 Function and exact operation. Admin Home may be available from any admitted Admin job capability as specified in UI-SPEC, but no menu item grants a write. Data shows available import/export destinations independently. Keep Student scope empty without membership and keep existing Tutor/Parent entries for Administrator Two.

`apps/lms/src/components/shell/app-shell.tsx`, `mobile-navigation.tsx`, `account-menu.tsx` and `(protected)/layout.tsx` own the shell. `features/access/access-service.ts` provides request-scoped admission/session recovery. Extend existing dashboard model/service/view to select approved Admin Home queues without replacing Student/Tutor/Parent Home behavior. Separate queue reads can stream independently with existing content-shaped states; list totals remain server totals, first five rows only on Home.

Recommended existing analogs:

| Portal job | Existing files to follow |
|---|---|
| Feature schema/service/action/page | `apps/lms/src/features/timetable/timetable-schema.ts`, `timetable-service.ts`, `roll-actions.ts`; `apps/lms/src/app/(protected)/timetable/page.tsx` |
| Stateful versioned form | `apps/lms/src/features/timetable/roll-form.tsx`, `roll-form.test.tsx`; `apps/lms/src/features/family/consent-form.tsx`, `consent-actions.ts` |
| Centre-time filters | `apps/lms/src/features/timetable/timetable-model.ts`, `class-sections.tsx`, `session-list.tsx` |
| Person profile and family tabs | `apps/lms/src/features/profile/profile-schema.ts`, `profile-service.ts`, `profile-view.tsx`; `apps/lms/src/features/family/family-schema.ts`, `family-service.ts`, `family-page.ts`, `family-view.tsx` |
| Public application constraints | `apps/lms/src/features/enrolment/enrolment-schema.ts`, `enrolment-service.ts`, `family-form.tsx`, `family-state.ts`; retain public acceptance/refusal behavior |
| Page/table/facts | `apps/lms/src/components/page/page-header.tsx`, `scrollable-table.tsx`, `description-list.tsx`, `work-list.tsx` |
| Recovery | `apps/lms/src/features/shell/state-panel.tsx`, `states.tsx`, `result.ts`, `page-unavailable.tsx`, `content-recovery.tsx` |
| Transport test seam | `apps/lms/src/lib/api/server-client.test.ts`; services accept LmsServerClientOptions and injection, map responseFailure and validate DTOs with schemas |

New Admin feature folders may group enrolments, people, classes, timetable, placement, data and audit, keeping domain computation outside components. Routes and literal copy are fixed by `21-UI-SPEC.md`: `/admin` plus its enrolment, people, class, timetable/roll, placement, data/import/export and audit pages. Do not invent a second shell. Use URL filters, class/learner contextual links, explicit lifecycle confirmations, full reasons, per-item contact acknowledgement, optimistic version recovery and unknown-outcome retry using the same requestId. UI hiding is not the self-target guard.

Use installed form/dialog/table primitives; no new registry/dependency. Test at 320/375/768/1440, both build-time themes, keyboard/zoom/reduced motion, accessible state announcements and no page overflow. Existing E2E projects cover only 375 and 1440 by default; explicitly add/set the 320 and 768 viewport checks. QA-06 collection denial and entity-unavailable copy must remain uniform. Administrator Two keeps the union of existing navigation; Admin-only sees operational work with empty Student scope.

## Retirement inventory by shipping job

| Job prerequisite | UI and server registrations to remove/narrow after its E2E |
|---|---|
| Enrolment decision/lifecycle/password/contact | `apps/backend/src/admin/lms/approval-panel.tsx`; EnrolmentPanel registration in `apps/backend/src/admin/app.tsx`; action/routes in `apps/backend/src/lms/enrolment/admin-routes.ts`, `password-setup-route.ts`; index.ts start/register calls |
| Family/link/consent | `apps/backend/src/lms/family/admin.ts` family action and routes; `extensions.ts` advertised action; index.ts registration. Rehome the learner read hook still needed for dedupe; do not delete it with the old wrapper |
| Learner history and audit | family/admin.ts history action/routes and their registrations, after portal history and audit both pass |
| Generate sessions | `apps/backend/src/admin/lms/timetable/page.tsx`; Timetable export in `apps/backend/src/admin/lms/pages.tsx`; menu in admin/app.tsx; timetable/admin.ts generate action/routes; extensions feature advertisement |
| Change session / correct roll | `apps/backend/src/admin/lms/timetable/session-panel.tsx`; SessionPanel injection in admin/app.tsx; timetable/admin.ts change action/routes and index registrations |
| Placement | `apps/backend/src/admin/lms/test-assignments/page.tsx`, `state.ts`; `apps/backend/src/lms/admin/assignments/routes.ts`, `service.ts`; `admin/exam-links.ts`; extensions action list. Remove ENTRANCE selectors/panels and old send grant; retain MODULE-only manage and dedicated module-exam-link.send |
| Remains | `admin::lms.online-test.author`, `admin::lms.online-test.import`, `admin::lms.offline-exam.import`, math fields, relevant menus/routes/boundary and MODULE authoring; all LMS-gated |

There are **ten** current `LMS_ADMIN_ACTIONS` entries; the earlier eleven-action prose is an enumerating error already addressed by the contract. Test exact named registrations. A removed link with a callable old route is a failed retirement. Do not delete reusable services simply because their old admin wrapper retires.

## Validation architecture and concrete test extensions

No runtime tests/builds/typechecks were run for this documentation-only research. Future implementation evidence must distinguish executed, skipped and host-pending checks.

| Area | Existing tests/harnesses to extend | Material proof |
|---|---|---|
| Generic security regression | `apps/backend/tests/authorization-matrix.integration.test.ts`; `fixtures/authorization-matrix.ts`; `apps/backend/tests/lms-effective-grants.integration.test.ts`; `apps/backend/tests/lms-record-scope.unit.test.ts`, `lms-record-scope.integration.test.ts` | Every new route/grant change reaches CSRM matrix; wrong app/source/inactive/anonymous; exact Role-bound branch; no broadened existing operations |
| LMS operation matrix | `apps/backend/tests/lms-authorization-matrix.integration.test.ts`; `helpers/lms-endpoint-runtime.ts`; `helpers/lms-application-role-fixtures.ts`; `helpers/lms-exam-runtime.ts` | Literal 49 rows, both Admin actors, ordinary roles refused, same branch checks, disabled app, scope/projection and self-target counterparts |
| Served/contract | `apps/backend/tests/served-operations.integration.test.ts`; `lms-endpoints-contract.integration.test.ts`; `contract-catalogue.integration.test.ts`; `scripts/lms/check-phase4-contract.mjs`, `check-phase4-contract.test.mjs`; `docs/references/served-operations.json` | Exact installed route/security and inventory parity, all DTOs/media/201/multipart; retired direct requests fail; original LMS and CSRM contract preserved |
| Seeds/flags/migration | `apps/backend/tests/lms-domain-seeds.integration.test.ts`, `lms-domain-boot.integration.test.ts`, `lms-domain-invariants.integration.test.ts`, `lms-domain-indexes.unit.test.ts`, `lms-schema-sync-probe.unit.test.ts`; `helpers/lms-platform-migration-runtime.ts` | Counts, both copies and closed delta; existing grants/Role links preserved; app-off table retention; populated upgrade and repeated boot |
| Approval/contact/lifecycle | `apps/backend/tests/lms-endpoints-enrolment.integration.test.ts`, `lms-endpoints-public.integration.test.ts`, `lms-family-enrolment.integration.test.ts`, `lms-enrolment-password-setup.unit.test.ts`, `lms-endpoints-concurrency.integration.test.ts` | Provision once/replay, own-email guard, rejection before user, trial no-work, withdrawal/transfer/successor races, contact backlog/recipient/reason/time, send unknown outcome and rollback |
| People/family/ownership | `apps/backend/tests/lms-family-model.integration.test.ts`, `lms-family-admin.integration.test.ts`, `lms-family-endpoints.integration.test.ts`, `lms-domain-people.integration.test.ts`, `iam-ownership.integration.test.ts`, `iam-write-discipline.unit.test.ts` | Preserve existing family service and ownership behavior; additive Role changes, Tutor detach, both self actors, stale guardian URL/API and inverse bypass |
| Session/roll | `apps/backend/tests/lms-timetable-model.integration.test.ts`, `lms-timetable-endpoints.integration.test.ts`, `lms-timetable-admin.integration.test.ts` | DST/bounds, generation repeat, cancel/move/make-up, administrative reason/window exception, non-members/self and stale versions; unchanged Tutor rules |
| Placement/exam | `apps/backend/tests/lms-exam-links.integration.test.ts`, `lms-exam-redemption.integration.test.ts`, `lms-exam-link-mail.integration.test.ts`, `lms-exam-token.unit.test.ts`, `lms-admin-extensions.integration.test.ts`, `lms-admin-ui.unit.test.ts`, `lms-assignments-admin-state.unit.test.ts` | ENTRANCE/MODULE split both directions, media carry-in, safe deliveries, token expiry/revoke/replay, submit then human placement |
| Audit/history | `apps/backend/tests/lms-domain-people.unit.test.ts`, `lms-domain-people.integration.test.ts`, `lms-family-admin.integration.test.ts`, `lms-family-endpoints.integration.test.ts` plus proposed focused audit/replay tests | Subjectless invariant, legacy actor, allowed scalar changes, no payload dump, audit pagination, hourly opens, 24-month retention, append-failure rollback |
| Import/export | `apps/backend/tests/spreadsheet-neutralise.unit.test.ts`, `spreadsheet-headers-values.unit.test.ts`, `spreadsheet-reading.unit.test.ts`, `export-pipeline.unit.test.ts`, `exports.integration.test.ts` plus proposed LMS import/export integration tests | Exactly 50 Students; 500 rows and later-page error; all three templates; UTF-8/CSV edge cases; owner/digest/expiry/stale/atomic/replay; fixed CSV/XLSX headers, zero/10,000/10,001 rows and sentinel absence |
| Fixture runner | `apps/backend/tests/lms-uat-fixtures.unit.test.ts`, `lms-uat-fixtures.integration.test.ts`; `apps/backend/scripts/lms-uat-fixtures/runner.ts` | Real rejected application/contact service, repeat safety, refused outside development, sanitized report |
| Web units | access/navigation.test.ts; timetable/roll-form.test.tsx; family/family.test.ts; profile/profile-service.test.ts under `apps/lms/src/features`; `apps/lms/src/lib/api/server-client.test.ts`; `packages/strapi-client/src/client.test.ts` | Typed body/result schemas, states and stale/unknown recovery, union navigation, binary chunks/errors/cancellation; no arbitrary fetch |
| Web E2E | `apps/lms/e2e/timetable.spec.ts`, `family.spec.ts`, `enrol.spec.ts`, `navigation-polish.spec.ts`, `role-correct-journeys.spec.ts`, `private-media.spec.ts`, `exam-link.spec.ts`; `route-inventory.ts`, `inventory-gate.ts` | All portal job routes and refusal/error states, both Admin actors/campuses, release safety, accessible responsive journeys and downloads |

### Harness and command discipline

Backend tests use `node:test`, compiled test output and real disposable Strapi. `helpers/lms-domain-runtime.ts` exposes `bothEngines` and `bootLmsDomainRuntime`; `helpers/lms-disposable-database.ts` compiles backend **src at boot** and loads dist. `helpers/lms-endpoint-runtime.ts` supplies signed actors and request validation; `helpers/strapi-http-harness.ts` supplies generic HTTP boot. Require runtime modules from the backend dist loaded by the server where identity of private contexts matters. Importing another compiled copy can produce a different AsyncLocalStorage instance.

**Finish edits before a test run. Never edit backend src while any test boot/run is active.** Boot compilation plus parallel edits can test a mixed snapshot. Stop all boots, finish a task's edits, compile, run its reached files serially, inspect result, then begin the next task. Do not launch overlapping compilers or the full backend suite as a shortcut. Keep each implementation plan SUMMARY updated after every tested task.

Future targeted backend command shape (select exact compiled files for the task; commands from repository root):

```sh
pnpm --dir apps/backend grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-record-scope.integration.test.js .tmp/tests-dist/tests/authorization-matrix.integration.test.js
node scripts/lms/check-phase4-contract.mjs --complete
node --test scripts/lms/check-phase4-contract.test.mjs
pnpm --dir apps/lms api:generate
pnpm --dir apps/lms api:check
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/csrm typecheck
```

The checker invocation and reached-file list are examples to adapt after the approved delta is implemented. `served-operations:write` and authorization observation scripts can update evidence: run only for a reviewed deliberate inventory refresh, inspect the diff, then run asserting checks. Do not overwrite evidence to silence a mismatch. Add every application's API check on shared contract batches, with generated-file coordination described above.

PostgreSQL harness needs IAM_PG_GATE_DB/USER/PASSWORD, LMS_PG_GATE_DISPOSABLE_DATABASE matching the disposable database, and loopback gate service. `LMS_PG_GATE_REQUIRED=true` makes missing PostgreSQL fail instead of skip. Never print secrets or point the harness at a normal database. A SQLite-only pass is explicitly incomplete PostgreSQL evidence. `bothEngines` must exercise genuinely concurrent requests and rollback, not just repeated sequential actions.

### E2E modes: do not confuse protocol fixtures with retirement proof

`apps/lms/playwright.config.ts` defaults to a production auth-off smoke build. Explicit `LMS_E2E_AUTH_MODE=development` exercises the development chooser. `LMS_E2E_AUTH_MODE=oidc LMS_E2E_JOURNEY_FIXTURE=1` uses the protocol/API fixture on port 3902, as Phase 19 timetable and Phase 20 family specs do; useful for exhaustive UI states but cannot prove new Strapi services or retirement.

For real backend proof, use `LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1` with JOURNEY_FIXTURE unset. `apps/lms/e2e/real-backend.ts` starts the compiled `apps/backend/tests/helpers/lms-journey-runtime.ts` child on port 3903, uses actual Strapi and isolated signing/session fixtures, and currently seeds existing Student/Tutor jobs. Extend ready/prepare/session payloads for both Admin personas and actual services. `playwright.config.ts` has an explicit real-backend testMatch list: add each new Admin real-backend spec or it will never run. Extend `route-inventory.ts`/inventory gates as new pages land. Run each relevant job in both themes via IDAMBOX_LMS_THEME. Claims about actual configured email delivery remain host UAT; simulated delivery must be visibly labelled and cannot acknowledge family decisions.

Before retiring each old path, obtain its **real-backend portal journey** result; then retire in the same shipping plan, stop any live backend before editing, rebuild and rerun portal plus direct retired-route refusal and MODULE authoring checks. A protocol fixture passing cannot authorize deletion of a server operation.

## Recommended wave split for the planner

These are research recommendations, not execution plans. Each row should become at most one execution run with 2–3 bounded tasks and tests per task; split further if implementation exceeds that bound. Foundations lead with a production-quality backend tracer (one admitted safe Admin read with actor/target audit infrastructure), then expand. Backend-first here is intentional: approval, guards and replay must exist before forms and retirement. Later jobs retain end-to-end ownership rather than leaving all browser proof to the end.

| Suggested plan | Wave / dependency | Bounded deliverable and gate |
|---|---|---|
| 21-01 | 1 | Closed Phase 21 contract/checker composition, exact operation inventory, both catalogue deltas/seed count validation, Admin branch plumbing and one safe read tracer. Matrix, backward-compatibility and checker mutation proof. Keep unimplemented routes reported pending rather than pretending served |
| 21-02 | 2 after 01 | Additive JDL/content types and reviewed legacy backfill; paired nullable audit subject, import-preview schema and named indexes. Fresh/populated dual-dialect upgrade and disabled-app retention |
| 21-03 | 3 after 02 | Trusted v2 event append, safe Admin audit/history reads and persisted replay foundation. Subjectless/legacy/digest/race/append-rollback/retention proof; establish transaction-bound operational write capabilities |
| 21-04 | 4 after 03 | Actor-aware approve CLASS/WAITLIST, reject, password setup adapter and contact recording. Provision/family atomicity, no-own-email, replay and self-target tests; no UI retirement yet |
| 21-05 | 5 after 04 | Place, trial book/outcome, withdraw; membership cleanup, contact backlog/recipient and rollback/races. Keep placement-token cleanup integration explicit |
| 21-06 | 6 after 05 | Later-term re-enrolment and same-term transfer, locks/predecessors/two events/successor contact; populated legacy behavior and dual-dialect concurrency |
| 21-07 | 7 after 04 | Admin shell/Home plus enrolment list/detail and approve/reject/contact web slice; QA-07 rejection fixture; real-backend decision/contact E2E. Preserve old approval path until the complete lifecycle job ships in 08 |
| 21-08 | 8 after 06,07 | Trial/place/withdraw/re-enrol/transfer and password setup web slice; real-backend lifecycle/contact E2E, then retire approval/password panel/action/routes and rebuild/retest. ENR-07, ENR-08 complete as a job |
| 21-09 | 9 after 03 | People/profile/family/consent/Tutor backend job, scoped lookup and Role/inverse guards. Self/identity-owner/grant preservation and revoke-class cleanup tests |
| 21-10 | 10 after 07,09 | People/family web job and learner history (audit backend exists); real-backend link/revoke/consent/Tutor/history E2E, then retire family operational server surfaces. Keep legacy history until the audit web job passes in 23 |
| 21-11 | 11 after 06,09 | Operational class/reference/roster backend, immutable refs and trusted membership/Tutor guards. Class operations and races tested without new identity authority |
| 21-12 | 12 after 07,11 | Class create/edit/Tutor/roster web job, second-campus and restricted grants, real-backend job E2E. No legacy class CRUD bypass remains |
| 21-13 | 13 after 03,11 | Actor-aware Phase 19 session generation/change and reasoned Admin roll correction backend. Explicit recorder capability, DST/window/self/roll-version tests |
| 21-14 | 14 after 07,13 | Timetable/session/roll web job; real-backend generate/cancel/move/make-up/correct E2E, then retire generator/session panel/actions/routes and rebuild/retest |
| 21-15 | 15 after 05,03 | Placement backend: enrolment association, ENTRANCE/ONLINE candidate/assignment/send/revoke/complete, actor-aware tokens and D6 private media carry-in. Integrate withdrawal cleanup; dual-path service guards and replay/token tests |
| 21-16 | 16 after 08,15 | Placement web job, submitted-result/manual decision and withdrawal cleanup E2E; then retire ENTRANCE old surfaces, narrow MODULE routes and register module-only send action; rebuild and verify both directions |
| 21-17 | 17 after 04,09,11 | CSV parsing/templates/preview backend for three kinds, row pagination, actor/TTL/digest and preview audit. 50/500 rows, cross-file key/UTF-8/formula/error/reference tests |
| 21-18 | 18 after 17 | Atomic import commit/replay/staleness and cleanup backend; all three domain validators, self-Tutor class import, lock order, dual-dialect rollback and retention |
| 21-19 | 19 after 07,17 | Data hub/import upload and paginated preview web slice; all rows and later-page errors reachable, typed schema/service/component and real-backend preview E2E |
| 21-20 | 20 after 18,19 | Import commit/expiry/stale/unknown-outcome web slice; real-backend exactly-50-Student/family/class E2E, foreign previews and atomic failure; no direct import bypass |
| 21-21 | 21 after 03,11 | LMS export selectors/released projections and CSV/XLSX writer adapters, audited POST and typed streaming transport tests. Reuse pinned dependency; workbook UTC instants, 10,000 cap and sentinel/metadata proof |
| 21-22 | 22 after 07,21 | Export web job and real-backend production streaming/download probe, both formats/all three exports/zero/large/errors. Preserve same-request retry and unknown outcomes; no public URL or facade |
| 21-23 | 23 after 08,10,12,14,16,20,22 | Audit web job and final cross-job integration, fixtures and exact retirement inventory, all 49 served/matrix/checker parity, responsive/accessibility both themes and reached standing-gate evidence. After history plus audit E2E, retire the legacy history registration and rehome the read hook |

Rows at later numbered waves whose dependencies are satisfied can be resequenced, but the requested task-by-task execution is serial: finish implementation, reached tests and SUMMARY for each task before the next. Each web row owns a bounded job or explicitly named slice. Plan 08 is the shipping completion of the enrolment job begun in 07 and therefore owns its retirement. Imports split preview presentation from commit/recovery. If another row exceeds one run, split by named service or page responsibility while retaining the old operational path until the full replacement job passes, and place retirement in that final shipping run. Do not squeeze by omitting negative cases or moving retirement evidence to final hardening.

Add the standing gate in **every** plan's verification, including web-only jobs: name `docs/migration/lms/PHASES.md`, run reached backend tests when backend changes, CSRM authorization matrix for route/policy/grant/catalogue/permission changes, CSRM typecheck and reached unit/E2E, CSRM Phase 8 performance when a measured shared path changes, and reference the already approved shared contract record. Web-only plans record why backend/performance are not reached. Full suites are milestone-close/operator work, not a repeated per-task substitute for test selection. Existing Phase 20 evidence records pending PostgreSQL, real-Strapi and pre-existing served-operation/UI failures; reproduce and attribute where reached, never call them new passes.

## Planner handoff and unresolved checks

There is no scope or approval question waiting for an unattended answer. Follow the approved contract. Flag concrete mismatches, do not reopen fixed decisions:

- XLSX reuse versus approved new-dependency wording, and host verification of later-release provenance. Installed 4.1.1 API is sufficient evidence for a reuse plan, not for an unverified upgrade claim.
- Both catalogue copies must gain a closed delta while retaining historical comparison semantics; current counts are intentionally different.
- Encode the Admin roll version source explicitly against the existing null-initial roll version and approved W shape; if those cannot be reconciled without changing the contract, document the exact amendment before implementation.
- Validate streaming serialization/cancellation with the production build. Local transport code supports the approach, but proxy behavior and a browser download have not been exercised here.
- Allocate host review for other applications' generated declarations after shared spec changes. CSRM api:check mutates its declaration and git-diffs it; do not hide the resulting coordination task.
- PostgreSQL concurrency/backfill and configured mail delivery require their host fixtures. Skips remain missing evidence. A stub cannot close the family-contact requirement.

Research coverage: §1–§13, ADM-03, ENR-07, ENR-08, ADM-04, ADM-05, QA-07, P21-01..P21-31 and UI contract included. No new decision, production schema edit, runtime dependency change, plan, code or commit is part of this artifact. Stop here before the planner runs.
