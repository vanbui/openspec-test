# Phase 2: Shared platform packages and the job runner — Research

**Researched:** 2026-10-22
**Confidence:** HIGH repository observations; MEDIUM official documentation; runtime evidence pending.

<user_constraints>
## User Constraints (from CONTEXT.md)

Binding decisions and deferred scope reproduced verbatim; no approval or implementation evidence is implied.

## Implementation Decisions

### Approval batch and execution boundaries

- **P2-01 — First plan prepares the complete approval batch and stops.** The first Phase 2 plan writes every contract-gap record required by the phase under `docs/contract-gaps/lms-*.md`, plus an approval manifest, then ends at an operator approval checkpoint. It changes no production content-type schema, JDL or `specification.json`, and does not start package extraction or backend implementation before the checkpoint. Reason: the operator requires one reviewable batch before shared changes; a new platform collection needs approval even though it is not LMS-owned.
- **P2-02 — Batch coverage is explicit.** Include the `idambox-job` collection, its fields/relations/constraints and authoritative JDL representation; migration from `keycloak-sync-outbox`, including affected IdamBox User relations, database invariants and boot guards; and every shared configuration or contract change needed by auth, transport, worker, mailer and private storage. Enumerate any proposed `docs/references/specification.json` delta separately. A gap may cover closely related files, but the manifest must map every proposed content-type, JDL and shared-contract delta to a record. Reason: a nominal job record alone would leave indirect schema and contract effects unreviewed.
- **P2-03 — Records name affected applications and preserve approval evidence.** Every Phase 2 record names `csrm` and `lms`; also name `iam` for Keycloak-sync/identity dependencies. Follow the Phase 1 approval-manifest precedent: proposed behavior, exact affected files, compatibility, migration/restart/rollback, tests, reviewed revision and record digests, with operator attribution/date and pending approval until actually supplied. Approval covers the reviewed batch, not later additions. Any uncovered or materially revised delta returns to a checkpoint before implementation. Reason: the backend is shared across workstreams.
- **P2-04 — No synthetic approval.** Context capture, automatic selection, Phase 1 GO, passing tests and a future non-interactive run do not approve this batch. Execution must stop when approval is pending; it cannot choose approval by default. There is no approval request to answer during this context-only session. Reason: the operator expressly reserved this gate.
- **P2-05 — Working constraints persist.** Delegated runs leave their changes for the orchestrator, who reviews each wave's diff and commits it in small conventional commits. Keep writes and disposable outputs inside this repository; `$LMS_SOURCE` is read-only. Never copy source secrets, dependency directories or Git history. Do not change branches or merge nested backend history. Planning prose uses repository-relative paths and `$LMS_SOURCE` references rather than host checkout paths. Reason: these are explicit session boundaries.

### Package ownership and compatibility

- **P2-06 — Extract the smallest shared core.** Add `packages/*` to the pnpm workspace and provide shared strict TypeScript and lint configuration for packages using existing repository conventions and versions. Use explicit package exports and workspace dependencies; do not make packages import `apps/csrm` or its generated schema. Thin CSRM adapters/re-exports may preserve current imports and tests. Add dependencies only where a concrete package responsibility requires them. Reason: a second consumer needs reusable code without inheriting CSRM's domain or forcing a broad rewrite.
- **P2-07 — Auth is configured per application.** `packages/web-auth` owns reusable Auth.js/Keycloak configuration, session/token refresh, safe return handling and proxy refresh helpers. Application slug, client configuration, routes and identity-adapter integration are supplied by the consumer. Preserve CSRM cookies, expiry/refresh failure semantics, redirect validation and its attested development-only identity path; server credentials and access tokens never enter browser session data. CSRM keeps its app-specific CSP, nonce/body gates and literal proxy matcher at the app boundary. Reason: these security behaviors already have regression coverage and are not theme or LMS choices.
- **P2-08 — Transport is generic; domain response handling stays local.** `packages/strapi-client` is server-only, parameterised by each application's generated OpenAPI schema, with validated base configuration and injected user-token acquisition. CSRM operation modules, conflict vocabulary, import/export/attachment error decoding and generated types remain CSRM-owned unless a demonstrably generic portion can move without changing behavior. No package ships a BFF, page-level fetch shortcut or browser credential path. Reason: current transport combines common request construction with substantial CSRM-specific refusal handling.
- **P2-09 — Flag the existing credential-header contract before changing it.** The current CSRM transport uses `CSRM_API_TOKEN` in `Authorization` and forwards the user's Keycloak access token in `x-csrm-identity-token`; the development bridge uses `x-csrm-dev-identity`. Preserve this supported CSRM wire behavior during extraction. D-10 still forbids importing the source BFF's static `STRAPI_API_TOKEN`; the package must not require that source token for LMS. Research must reconcile the current backend outer gate, ADR 0004 and shared specification with the desired LMS transport, and expose any required header/security-scheme change in the first approval batch. Do not silently replace the existing CSRM credential contract or pretend a new bearer-only contract already exists. Reason: this is an observed compatibility seam, not authority to reopen D-09/D-10 or bypass Strapi authorization.

### Token extraction and visual evidence

- **P2-10 — Capture before touching token inputs.** During execution, capture and preserve a CSRM screenshot baseline before any `packages/design-tokens` change or preparatory edit to CSS imports, token values, font wiring, theme attributes or mappings. This session records the requirement; it does not claim screenshots were captured. The plan that moves tokens must depend on completed baseline evidence. Reason: an after-only capture cannot prove unchanged rendering.
- **P2-11 — Fix the comparison matrix in advance.** Reuse the established CSRM browser harness and design-system conformance routes/states. Capture at mobile 375×812 and desktop 1440×900, covering Requestor and Security Analyst shells, representative lists/forms/details, overlays, focus and refusal/empty states, and all existing supported colour modes. Freeze routes, actors, fixtures, browser/version, viewport/device scale, fonts, build settings and readiness conditions in a manifest before extraction. Wait for fonts and stable data, disable motion consistently, and mask only predeclared dynamic content identically in both sets. Reason: comparable screenshots must detect changes to layout, typography and shared primitives as well as colours.
- **P2-12 — After set must show no change.** Keep before/after images and diff results in a run-isolated evidence location inside the repository, with revisions and commands recorded. Require no unexplained visual differences; do not regenerate the baseline, add masks or relax thresholds to hide a change. If the baseline cannot be captured or the after set differs, stop the token move for correction and leave its files uncommitted. No token-move commit is allowed before a passing comparison. Reason: unchanged CSRM output is a hard Phase 2 condition.
- **P2-13 — Theme choice is explicit and scoped.** `packages/design-tokens` exports shared semantic names and Tailwind v4 mapping plus `bproton` and `edbright` values scoped by `data-theme` on `<html>`. CSRM uses `bproton`, preserving its current computed values, fonts, radii, dark-mode behavior and cascade. Derive `edbright` from `$LMS_SOURCE/apps/web/src/app/globals.css`, with Linotte font wiring checked against the source assets; do not import source pages or component palette classes. LMS's build-time `IDAMBOX_LMS_THEME=edbright|bproton` selection is supported by the package contract; the LMS shell consumes it in Phase 5. No runtime theme picker is introduced. Reason: D-12/ADR 0009 define swappable themes while preserving the existing application.
- **P2-14 — Guard feature styling, allow token definitions.** Enforce the ban on raw palette utility classes, arbitrary colour values and hex colours in feature code of both applications, including class-building helpers. Theme-definition files are the deliberate location for raw values; exemptions must be narrow and documented. Use positive and negative lint fixtures, including allowed semantic utilities, and prove both theme mappings/contrast in an isolated package fixture without scaffolding the LMS shell. Do not recolour existing CSRM features to make a lint rule pass. Reason: semantic-token adoption must be enforceable without breaking the screenshot condition.

### Durable runner and Keycloak-sync transition

- **P2-15 — One database-backed runner, typed handlers.** Build the shared runner as backend platform code over `idambox-job`, using the existing lease-based outbox as the behavioral starting point. Persist type, application ownership, dedupe identity, attempts/maxAttempts, retry time, owner/expiry and terminal/dead-letter state as ADR 0008 requires. Validate payloads at handler boundaries and keep sensitive payloads/errors out of public responses and logs. Exact field names and lifecycle representation are research/planning work to specify in the approval batch, not permission to invent a competing JDL entity. Reason: one durable mechanism must work on both supported development and production database engines.
- **P2-16 — Ownership fences every transition.** Claims must be atomic across instances; renewal, completion, retry and cancellation must reject expired or superseded owners. Preserve database-time lease comparisons, generation checks, lock order, bounded remote attempts, shutdown abort/drain limits and durable recovery after shutdown. Use scoped dedupe keys so unrelated applications/types cannot collide, and make handlers safe for at-least-once execution. Bound attempts and backoff, persist exhaustion as dead-letter, and expose it through existing operator/admin facilities rather than a new public jobs API. Reason: a generic queue must preserve the concurrency guarantees already proven by the identity outbox.
- **P2-17 — Application flags gate dispatch, not schemas.** Register/dispatch application handlers only when their owning application is enabled, and recheck eligibility when claiming/dispatching due work. Disabled applications must not execute or consume attempts; stored jobs remain available when re-enabled. Do not unregister the job content type. Keycloak revocation is shared identity work: preserve its existing provisioning/configuration gate and scope ownership consistently with IAM; disabling LMS or CSRM must not accidentally suppress deactivation for a shared identity. Flag any ownership/configuration-contract delta in the approval batch. Reason: D-02 gates execution, while identity revocation protects all applications.
- **P2-18 — Migrate durable intent without dropping the old collection.** Move enqueueing and execution to the platform runner through an idempotent, approved transition before starting the new worker. Preserve pending deactivations, subject/generation matching, cancellation on reactivation, retries, and shutdown-lease recovery; never run two dispatchers for the same durable intent. Keep `keycloak-sync-outbox` registered with its schema/data intact during this phase and retain compatibility adapters where needed. Specify restart, partial migration and rollback handling in the gap record; test with pre-existing rows as well as fresh databases. Reason: Phase 1 proved that unregistering a type drops its table/data on SQLite and PostgreSQL, so a worker replacement is not approval for destructive schema retirement.
- **P2-19 — Keep identity tests meaningful.** Retain existing Keycloak-sync test scenarios and assertions, adapting seams only as required by the approved storage move; do not delete tests or weaken assertions to obtain green results. Add runner proofs for contention, stale leases, dedupe, retries, exhaustion, disabled apps, restart and shutdown on disposable SQLite and PostgreSQL. Provider dependencies are stubbed. Reason: Keycloak sync is the first real handler and the runner's safety proof for later consumers.

### Mail and private-file boundaries

- **P2-20 — One backend mailer, injected providers.** Extract the source transactional mail service into backend platform code with typed messages/results, configurable sender and a Resend-compatible adapter. Keep provider failures observable through bounded, structured, non-sensitive errors; missing configuration must not report a successful delivery. Preserve nonfatal boot behavior. Use a stub provider by default for development/tests and test the real adapter contract with an injected transport. Do not import source identity flows, sender defaults tied to the source organisation, alert integrations or source secrets. No real Resend calls. Reason: D-19 calls for reusable delivery, not a second identity or alert subsystem.
- **P2-21 — One private upload provider, separate application roots.** Generalise the existing storage registration/port, not each application's authorization rules. Use one shared platform storage configuration because Strapi's upload plugin has one provider; preserve `CSRM_ATTACHMENT_STORAGE` and existing CSRM settings as backward-compatible inputs. Specify precedence and reject conflicting selections at boot rather than allowing two applications to reconfigure the same plugin. Namespace new application object/local paths; leave existing CSRM keys readable without renaming data. Record any shared configuration changes in the batch. Reason: independent provider selection would conflict inside the shared upload plugin.
- **P2-22 — Storage reuse does not confer access.** Preserve private local storage, S3 privacy/encryption protections, disabled public upload content-API routes, server-mediated delivery, and CSRM attachment scan/quarantine/download behavior. App-specific controllers/policies still enforce grants and record scope before opening a private object; another application's object key is never authority. This phase provides reusable delivery primitives and isolation tests, not Phase 4 LMS file endpoints. All execution here uses local storage or stubbed S3 transport; no real S3 calls. Reason: private storage and record authorization are separate requirements, both necessary for isolation.

### Verification and completion

- **P2-23 — Standing gate in every plan's verification.** Every Phase 2 plan explicitly includes the standing gate from `docs/migration/lms/PHASES.md`: `pnpm --dir apps/backend test`, including the unchanged CSRM authorization matrix; CSRM typecheck, unit and E2E tests unchanged; CSRM Phase 8 performance rerun with no budget breach whenever that plan touches shared backend code; and approval evidence for every content-type/shared-contract change. Include `pnpm --dir apps/csrm api:check`, relevant package checks and targeted material-workflow tests. The first approval-only plan records approval-dependent implementation verification as blocked until approval, never as passed. Reason: a phase-level reminder alone does not meet the operator's per-plan requirement.
- **P2-24 — Preserve gate integrity and safe configuration.** Keep committed Keycloak enablement flags false, including provisioning, token verification and web sign-in switches; use injected/stubbed providers or isolated test configuration for enabled-path proofs. Never persist enabled values to tracked defaults or call real mail/object-storage services. Run performance evidence on a quiet host using the existing Phase 8 method/budgets. Phase 1 notes that CSRM unit tests pass with `--maxWorkers=6`; record any such concurrency setting and any E2E rerun honestly. Pre-existing failures remain evidence to resolve, not a blanket waiver. Reason: this phase must prove compatibility without changing operational defaults or external systems.
- **P2-25 — Acceptance follows evidence.** Accept ADR 0008 only with runner and Keycloak-sync migration evidence, and ADR 0009 only with theme, lint, accessibility and unchanged CSRM screenshots; both also require the standing gate. Do not mark requirements complete or claim measurements not performed. Before backend execution, incorporate current shared-backend changes under `.planning/PROJECT.md` and recheck the plan against them. Reason: Phase 1 acceptance does not certify the shared changes in this phase.

### Implementation Discretion

Research/planning may choose package build/export details, internal module filenames, validated job payload representation, polling defaults and test-fixture organisation, provided the approved batch, current behavior and fixed boundaries above are respected. New persistent fields, JDL changes or specification changes are not discretionary implementation details outside approval.

## Deferred Ideas

- LMS domain types/JDL merge, learner relations, seeding and record scope — Phase 3.
- LMS endpoints, file-delivery routes and application OpenAPI operations — Phase 4.
- LMS shell, font installation in the application and build-time theme consumption — Phase 5.
- Learning/marking workflows, future runner handlers and admin authoring — their existing later phases.
- Removal of the old outbox schema/table, production data migration, deployment and new public job-management APIs — outside this phase; destructive retirement requires a separate approved migration.

No new capability or pending todo was folded into Phase 2.

</user_constraints>

## Project Constraints (from AGENTS.md)

[VERIFIED: AGENTS.md:1-66] Use the project brief, API specification, JDL, capability catalogue and design direction as authorities. Strict TypeScript and App Router; Server Components first; shadcn/ui before custom primitives; semantic tokens and accessible responsive behavior. Keep domain logic outside JSX and API calls inside typed transport; validate external input. Strapi enforces grants and record scope; navigation grants nothing; preserve Requestor isolation and the advisory-only release boundary. Material workflows need automated tests; dependencies need concrete justification. Never commit secrets, move dependency directories or merge nested history. Workstream and domain-document conventions remain binding.

[VERIFIED: apps/csrm/AGENTS.md:1-9] Read relevant installed framework documentation before coding. This research read installed proxy and package-transpilation guides. Session instructions override commit defaults: no commits, branch operations or pushes; source inspection only; repository-relative prose and repository-local outputs.

<phase_requirements>
## Phase Requirements

[VERIFIED: .planning/workstreams/lms/REQUIREMENTS.md:27-34] Exact requirement identifiers: "PKG-01", "PKG-02", "PKG-03", "PKG-04", "PKG-05", "PKG-06", "PKG-07", "PKG-08".

| Requirement | Behavior | Research support |
|---|---|---|
| PKG-01 | Workspace packages and shared strict configuration | Explicit exports, workspace dependencies, root tool pins |
| PKG-02 | Shared sign-in/refresh/proxy; CSRM unchanged | Preserve cookie/session/development/return semantics |
| PKG-03 | Server-only schema-parameterized client | Extract request creation; keep CSRM refusal decoding local |
| PKG-04 | Two semantic themes, lint and unchanged screenshots | Manifest-first baseline, preserved fonts/cascade, after diff |
| PKG-05 | Durable typed jobs, lease, retry, exhaustion, dedupe and flags | Existing database-time conditional-update mechanics |
| PKG-06 | Keycloak sync migration with preserved tests | Additive store, approved transition, old table retained |
| PKG-07 | Shared mailer and compatible injected provider | Curate typed transport/results; no source identity/alerts |
| PKG-08 | Shared private local/S3 storage | One plugin/provider, app namespace, preserved CSRM policy |
</phase_requirements>

## Summary

[VERIFIED: docs/migration/lms/PHASES.md:33-47; 02-CONTEXT.md:1-146] Plan approval first, then extraction. The complete gap batch must include indirect identity invariants, header/configuration contracts and specification deltas. No package or backend implementation precedes the operator checkpoint. Freeze and capture the visual matrix before any token/font/theme input edits.

[VERIFIED: apps/backend/src/iam/identity/database-invariants.ts:31-109; apps/backend/src/iam/identity/user-lock.ts:24-55] The greatest backend risk is hidden outbox coupling: unique user binding, deletion guards and SQLite lock acquisition. A worker-import replacement alone cannot preserve the existing guarantees. Keep the old type registered and design an idempotent, fenced transfer before starting the new dispatcher.

**Recommendation:** Approval → workspace and independent auth/transport extraction; manifest/capture → token extraction; additive job store → identity migration; mail/storage → evidence-based ADR closure. All runtime-dependent checks are orchestrator-run.

## Architectural Responsibility Map

Prescribed ownership from P2-06..P2-22:

| Capability | Primary tier | Secondary tier | Rationale |
|---|---|---|---|
| Session and token refresh | Frontend server | Keycloak | Consumer supplies application/client/routes |
| Generic typed transport | Frontend server | Strapi | Credentials server-only; schemas consumer-owned |
| Grants and record authorization | Strapi API | Database | Shared packages never confer access |
| Semantic themes | Static CSS/browser | Build | Shared names, scoped values, consumer font wiring |
| Claim/renew/retry/finish | Backend/database | Worker | Persisted atomic ownership |
| Identity admission/cancellation | Backend/database | Provider stub | User-first locking, subject/generation checks |
| Mail | Backend | Injected transport | No source identity or alert subsystem |
| Private files | Backend/storage | App record policy | One provider; authorization before opening bytes |

## Standard Stack

[VERIFIED: package.json:1-24; apps/csrm/package.json:1-68; apps/backend/package.json:1-67] Preserve existing pins. Exact declarations include "pnpm@11.24.0", ">=24.19.0 <25", "2.11.3", "16.3.6", "5.0.0-beta.32", "0.17.0", "5.51.0", "5.9.3", "4.1.11" and "1.58.2". These are repository declarations, not latest-registry claims.

| Concern | Standard |
|---|---|
| Workspace/runtime | Existing root pins and task graph |
| Web | Existing Next.js, Auth.js integration, openapi-fetch and server-only |
| API/storage | Existing Strapi and official upload provider |
| Unit tests | Existing web Vitest and compiled backend Node test harness |
| Browser/contrast/performance | Existing Playwright and axe harness |
| Shared config | Strict base configuration; explicit exports and dependency direction |

## Package Legitimacy Audit

No new external runtime package is required by this recommendation. Reuse current dependencies and implement compatible mail delivery behind injected HTTP transport. A concrete lint parser/tooling dependency may be needed: verify official documentation, registry provenance and legitimacy before installation. Do not infer a direct tooling dependency from a transitive installation. [VERIFIED: apps/csrm/package.json:6-16] Current "lint" runs "next typegen && tsc --noEmit", so the semantic guard needs an explicitly invoked script.

## Architecture Patterns

### Small extraction seams

Prescribed targets are shared configuration, web auth, generic server transport and semantic-token packages. Packages never import consumer-generated schemas or application modules. Thin CSRM re-exports preserve imports and tests. Generated types, domain errors and development identity configuration remain consumer-owned.

[CITED: https://openapi-ts.dev/openapi-fetch/api] The generic client supports caller-owned schema types, injected headers and fetch. Create request-scoped credentials; never capture a user's access token in a global client.

[VERIFIED: apps/csrm/node_modules/next/dist/docs/01-app/03-api-reference/05-config/01-next-config-js/transpilePackages.md:8-29] The installed guide says "Paths and glob patterns are not supported." Workspace package compilation is supported under App Router; prove the production consumer build before adding transpilation configuration.

[VERIFIED: apps/csrm/src/lib/auth/oidc-auth-options.ts:10-17,35-61,82-138; apps/csrm/proxy.ts:21-100] Preserve "ACCESS_TOKEN_REFRESH_MARGIN_SECONDS = 60" and "strategy: 'jwt'", token-stripping session callbacks and refresh failure behavior. Consumer proxy retains CSP, nonce/body gates and literal matcher. Move refresh helpers without changing request-cookie forwarding and response-cookie handling. Retain development attestation and redirect validation.

### Header credential seam — approval required

[VERIFIED: apps/csrm/src/lib/api/transport/server-client.ts:83-143] Exact existing literals are "'x-csrm-dev-identity'", "'x-csrm-identity-token'", "CSRM_API_TOKEN" and "authorization". CSRM has an outer API credential plus caller identity token. Preserve this supported wire behavior.

[VERIFIED: apps/backend/src/api/csrm-current-user/routes/access.ts:14-22] Shared access route is "GET", "/v1/me/access", with "auth: { strategies: [\"content-api-token\"] }". A generic token injector alone does not remove this outer requirement.

[VERIFIED: docs/references/specification.json:31883-31890] The inspected security definition is "scimSourceBearer", "type": "http", "scheme": "bearer", described as "Identity Source bearer credential; independent of CSRM authentication." Do not reuse source credentials or this SCIM contract for human access.

**Proposed approval delta:** Keep the existing identity header for both applications as ADR 0004 and Phase 1 require. Explicitly define the LMS token-only outer authentication seam without weakening CSRM. A narrow registered strategy may admit a verified LMS caller on LMS-owned routes and the shared access route only when its validated application selection is LMS. Retain CSRM's outer-token requirement plus application/grant/record policies. Specify in the batch whether this seam is implemented and tested in Phase 2 or deferred to Phase 4; a generic client alone must not claim usable LMS authentication.

Enumerate the exact OpenAPI security/header delta separately: identity header, CSRM outer-credential conjunction and LMS token-only requirement. No public jobs/mail/storage API is needed. Tests must cover valid LMS token-only access, absent/malformed/wrong-audience/client tokens, cross-app calls, and CSRM without its outer token. Regenerate consumer types only after approved specification changes.

## Durable Job Contract and Migration

### Observed contract

[VERIFIED: apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json:12-23] Verbatim attributes include "userDocumentId", "unique": true, "maxLength": 24; "idamboxUser", "relation": "oneToOne", "required": true; "operation", "enum": ["disableAndEndSessions"]; "syncStatus", "enum": ["pending", "processing", "completed", "cancelled"]; "generation"; "attempts"; "lastErrorCode"; "nextAttemptAt"; "leaseOwner"; "leaseExpiresAt"; "completedAt".

The generic job must not inherit globally unique per-user ownership. Other applications/types need independent work for the same person.

[VERIFIED: apps/backend/src/iam/keycloak-sync/outbox.ts:36-53,90-154] Claims and transitions use database-time lease comparison; PostgreSQL uses "clock_timestamp()" rather than transaction-frozen time. Conditional update, generation, owner and unexpired lease grant authority. Preserve these checks after lock waits and on renewal, retry, completion and cancellation.

### Approval proposal: additive store

The following fields are proposed responsibilities, not existing/approved schema values. Plan 02-01 must define exact names, constraints, defaults, privacy and JDL representation.

| Proposed responsibility | Required invariant |
|---|---|
| Type/application | Bounded registered handler, known immutable owner |
| Raw dedupe identity and scoped unique key | Collision-safe application/type scope; physical unique index |
| Private payload and version | Bounded and validated at enqueue/dispatch |
| Lifecycle state | Fully enumerated pending/processing/completed/cancelled/dead-letter semantics |
| Attempts/maxAttempts | Nonnegative attempts; bounded positive maximum; migrated history retained |
| Generation | Fences superseded intent; bounded increment/overflow handling |
| Retry time/lease owner/expiry | Database-time comparisons; coherent state/lease |
| Completion/error code | Bounded diagnostics; no public payload leakage |
| Optional user relation/stable key | Many jobs may reference one person; identity handler requires exact match |
| Migration provenance/marker | Deterministic transfer/restart reconciliation; no duplicate authority |

[VERIFIED: docs/references/idambox-datamodel.jdl:18-32] Existing identity representation includes "entity IdamBoxUser" and "grantsGeneration Integer required min(0)". Add the approved job entity/relations to this authoritative JDL and explicitly document pre-existing drift rather than silently repairing unrelated identity fields.

### Hidden identity changes

[VERIFIED: apps/backend/src/iam/identity/database-invariants.ts:31-109] Legacy invariants check scalar-key and relation-target uniqueness and key/target consistency. Retain those legacy invariants and add separate job invariants. Generic optional many-to-one user binding must not accidentally preserve legacy one-to-one constraints.

[VERIFIED: apps/backend/src/iam/identity/user-lock.ts:24-55] SQLite reserves writes using an empty update on the legacy outbox; busy/locked retries restart the entire outer transaction. Specify the lock anchor and preserve user-first lock ordering in approved changes.

[VERIFIED: apps/backend/src/iam/identity/register-identity-writes.ts:175-207] User deletion checks durable references; reactivation cancels before enable under the same lock/transaction; deactivation enqueues with the account mutation. Expand guards to new jobs while retaining legacy references. An inverse user-schema field is not inherently required; explicitly record whether that schema remains unchanged.

[VERIFIED: apps/backend/src/index.ts:63-110] Boot invariants/migrations precede seeds/workers; administration mode skips workers. Complete and verify migration before dispatch starts, including concurrent boots.

### Migration protocol to specify

1. Stop/drain old dispatchers; refuse unsupported mixed-version execution.
2. Validate old relation/generation/state data before writing; fail closed on corruption.
3. Under a migration lock/transaction, transfer deterministic identities preserving pending intent, subjects, generations, attempts and backoff. Drain or safely expire old live leases; never immediately re-dispatch a copied live claim.
4. Persist an approved marker and reconcile partial transfers idempotently after restart; preserve terminal/cancelled history as specified.
5. Switch future enqueue/cancel to one authority, then start the new handler. Keep old schema/table/data registered; no dual dispatcher.
6. Rollback first stops the new dispatcher and explicitly reconciles new intents/generations. Retaining old rows alone does not make an old binary safe. Refuse unrepresentable rollback; document forward repair.

[VERIFIED: apps/backend/src/platform/application-config.ts:59-72] Existing registry includes "csrm: explicitCsrm ?? legacyCsrm", "lms: explicitLms ?? false", "iam: true". Identity work belongs to shared IAM and retains the provisioning gate. Disabling a web application must not suppress revocation. Recheck eligibility at claim/dispatch; disabled work does not consume attempts.

[VERIFIED: apps/backend/src/iam/keycloak-sync/config.ts:17-21; apps/backend/src/iam/keycloak-sync/worker.ts:18-28,75-120] Existing defaults are "IDAMBOX_KEYCLOAK_SYNC_POLL_MS", 5000; "IDAMBOX_KEYCLOAK_SYNC_LEASE_MS", 60_000; "IDAMBOX_KEYCLOAK_SYNC_ATTEMPT_MS", 30_000. Preserve bounded remote attempts, abort/drain and retained leases. Add bounded maximum attempts/dead-letter, including already exhausted migrated rows, without resetting history.

## Visual Baseline and Themes

[VERIFIED: apps/csrm/e2e/design-system-conformance.spec.ts:16-46,305-321] Existing routes include "'/app/requests'", "'/app/risks'", "'/app/review/assessments'", "'/app/review/questionnaires'", "'/app/admin/controls'"; states are "['populated', 'loading', 'empty', 'error', 'permission']"; widths "[375, 1440]"; conformance requires "'color-scheme', 'light'". Cover OS light/dark preferences while retaining current light CSRM output; do not invent a CSRM dark theme.

[CITED: https://playwright.dev/docs/test-snapshots] Visual comparisons require a stable platform/browser environment. Freeze before capture, preserve baseline and use identical after settings.

**Manifest first:** Explicit route/state/actor/viewport matrix including Requestor and Security Analyst shells, list/form/detail, overlay, focus, empty and refusal. Freeze 375×812 and 1440×900, fixtures, browser/version, scale, fonts, build flags, readiness selectors, motion suppression and predeclared masks. Store commands, revisions/digests and run-isolated images. Complete baseline before touching tokens, imports, font wiring, mappings or theme attributes. After must show no unexplained differences; no masks or relaxed thresholds added afterwards. Unavailable baseline or differing after set blocks completion and leaves token changes uncommitted.

[VERIFIED: apps/csrm/app/globals.css:12-41,119-125,186-203; apps/csrm/app/layout.tsx:14-20] Current tokens include ":root", "color-scheme: light", "--background: #f6f5f2", "--radius: 0.5rem". Preserve ordered font fallback variables, current font classes and cascade/specificity; token movement includes typography and geometry, not only colours.

[VERIFIED: $LMS_SOURCE/apps/web/src/app/globals.css:45-61; $LMS_SOURCE/apps/web/src/app/layout.tsx:8-36,60] Source includes "--radius: 0.65rem", "--primary: oklch(0.6442 0.1663 152.76)", "--primary-foreground: oklch(0.986 0.031 120.757)", "variable: '--font-linotte'" and weights "'300'", "'400'", "'600'", "'700'", "'900'". The layout applies the font class directly while CSS references "--font-geist-sans"; copying that mapping would not reproduce actual typography. Map semantic font names to verified Linotte assets in the isolated fixture; shell installation stays Phase 5.

**Lint prescription:** Invoke a real feature-style guard from lint scripts. Test palette utilities with variants, arbitrary colours, hex values and class-building helpers; allow semantic utilities and non-colour arbitrary layout values. Exempt theme-definition files narrowly. Prove positive/negative fixtures; do not recolour existing CSRM features.

## Mail and Storage

[VERIFIED: $LMS_SOURCE/apps/backend/src/services/email/transport.ts:16-61; $LMS_SOURCE/apps/backend/src/services/email/index.ts:20-23,105-178] Source contracts are "EmailMessage", "EmailResult", "EmailTransport"; result fields include "ok", "provider", "errorName", "statusCode". Missing transport returns "ok: false"; boot validation is nonfatal. Curate typed composition and bounded sanitized errors. Do not copy the source organisation sender, identity flows or alerts.

[CITED: https://resend.com/docs/api-reference/emails/send-email] Implement documented send semantics through an injected compatible transport, with timeout/response bounds and closed diagnostics. Default tests/development to an explicitly identified stub. Cover success, provider error, rejection, malformed response, timeout and missing configuration; no real mail calls.

[VERIFIED: apps/backend/src/csrm/files/register-attachment-storage.ts:35-59,80-100; apps/backend/src/csrm/files/storage-port.ts:25-50,127-165] One plugin is extended; "contentApi.routes = []" disables public content routes; old root is "csrm/attachments"; old key guard is "/^csrm_[0-9a-f]{32}$/". Preserve unsigned-URL refusal, encryption, server-mediated bounded reads and legacy keys.

**Storage proposal:** Shared platform provider selection with explicit legacy-only compatibility and platform-over-legacy precedence; reject conflicting simultaneous storage/bucket/endpoint/encryption/directory selections before boot. New objects have validated app namespaces and ownership metadata; old CSRM paths stay readable. Require expected application before opening bytes. Keep CSRM scanning/quarantine/download authorization local. Local files and injected S3 transports only; no LMS routes in this phase.

## Don't Hand-Roll

| Problem | Use | Avoid |
|---|---|---|
| Sessions | Existing tested configured auth | New cookie protocol |
| Typed operations | Existing generated schema/client | BFF/page fetch |
| Queue ownership | Database-time conditional updates | Process-only locks |
| Identity coordination | Existing user-first transaction model | Job-first lock order |
| Private files | Existing upload provider/port | Per-app plugin reconfiguration |
| Visual proof | Existing browser harness and frozen matrix | After-only evidence |
| Diagnostics | Closed sanitized errors | Provider body/payload/secret logging |

Prescriptions follow the locked decisions and inspected seams above.

## Runtime State Inventory

No production/runtime services were inspected.

| Category | Observed scope | Required action |
|---|---|---|
| Stored data | Outbox rows, user relations, generations, attempts, retry times, leases | Approved data migration, pre-existing-row/restart tests; retain old table |
| Live service config | Deployment values unobserved | Preserve aliases; conflict validation; no inference of absent runtime state |
| OS registrations | Uninspected; target worker is in process | No host registrations authorized; source deployment remains out of scope |
| Secrets/env | Names inspected in cited code; values not read | Preserve approved names; placeholders and disabled examples |
| Build artifacts | Generated API types; disposable browser/database/build artifacts | Regenerate consumers; preserve run evidence; never move dependencies |

[VERIFIED: apps/backend/src/iam/keycloak-sync/outbox.ts:56-74; apps/backend/src/index.ts:99-110; apps/csrm/package.json:6-16; apps/csrm/playwright.config.ts:108-137] Exact markers include "generation", "attempts", "nextAttemptAt", "startKeycloakSyncWorker", "stopKeycloakSyncWorker", "api:generate", "api:check", "CSRM_E2E_KEEP_ARTIFACTS".

## Common Pitfalls

- Missing approval for deletion guards, lock anchor or physical invariants.
- Mistaking generic token injection for an approved usable LMS wire contract.
- Globally deduplicating unrelated applications/types.
- Completing after lease expiry or incrementing disabled work attempts.
- Starting dispatch before idempotent migration/reconciliation finishes.
- Copying source font variables while losing actual Linotte rendering.
- Moving old storage keys or silently switching the single upload provider.
- Reporting static spec checks as runtime evidence.

These are risk deductions from the cited seams, not measured failures of a new implementation.

## Code Examples

Use inspected production code as implementation templates:

- Atomic claim/renew/finish: apps/backend/src/iam/keycloak-sync/outbox.ts lines 90–154, preserving quoted state/lease fields.
- Identity-first attempt: apps/backend/src/iam/keycloak-sync/worker.ts lines 30–71.
- Generic factory seam: apps/csrm/src/lib/api/transport/server-client.ts lines 137–143, parameterized with consumer schema/credentials.
- Private bounded read: apps/backend/src/csrm/files/storage-port.ts lines 127–165, with expected-app checks before opening.

No proposed schema enum or filename is asserted to exist.

## Validation Architecture

[VERIFIED: .planning/config.json:7-15; apps/backend/package.json:6-19; apps/backend/tests/tsconfig.json:1-20; apps/csrm/package.json:6-16] "nyquist_validation": true. Backend tests compile and run serially from ".tmp/tests-dist"; web tests use "vitest run".

### Executable targeted commands

Run from repository root; commands derive from existing scripts. No pass or duration claim:

~~~sh
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/iam-keycloak-sync-worker.unit.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/attachment-config.unit.test.js .tmp/tests-dist/tests/attachment-storage.unit.test.js
pnpm --dir apps/csrm exec vitest run src/lib/auth src/lib/security/proxy.test.ts src/lib/api/transport --maxWorkers=6
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm api:check
~~~

Executor runs static checks and pure targeted tests only. Inspect test setup before selecting: any Strapi boot, Docker, browser or benchmark is orchestrator-run.

| Requirement | Targeted preparation/proof | Orchestrator evidence |
|---|---|---|
| PKG-01 | Exports/import boundaries/type/lint fixtures | Production consumer build |
| PKG-02 | Existing auth/return/refresh/proxy tests; second config fixture | CSRM E2E unchanged |
| PKG-03 | Existing transport/refusal tests; second-schema compile fixture | Token/shared-access integration and E2E |
| PKG-04 | Lint/theme completeness/manifest validation | Frozen before/after, diff and theme contrast/axe |
| PKG-05 | Payload/timing/registry/state unit tests | SQLite/PostgreSQL two-instance claim/dedupe/stale-owner/retry/exhaustion/flags/restart/shutdown |
| PKG-06 | Existing worker unit assertions and migration harness static check | Existing identity integration plus pre-existing/partial migration/rollback rows, both engines |
| PKG-07 | Injected transport success/failure/timeout/sanitization | Full backend gate; no remote mail |
| PKG-08 | Config/namespace/local/provider-double tests | Legacy reads, cross-app denial, preserved attachment integration |

### Standing gate — explicitly every plan

P2-23..P2-25 and PHASES.md require:

- Targeted material-workflow checks per task, relevant package checks, and CSRM api:check.
- Full pnpm --dir apps/backend test once per plan, including unchanged authorization matrix; approximately 100 minutes per STATE. This is orchestrator-run.
- CSRM typecheck and pnpm --dir apps/csrm test --maxWorkers=6.
- Full pnpm --dir apps/csrm test:e2e once per plan touching shared code; orchestrator-run. Every plan still names the standing E2E requirement.
- Shared-backend plans rerun pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts --project=desktop on a quiet host. If included in that plan's full E2E evidence, reference the same measured run; rerun only when omitted, failed or invalidated.
- Approved gap/manifest evidence for every content-type/JDL/specification/shared-contract delta; current backend drift and record digests rechecked before implementation.

[VERIFIED: apps/csrm/e2e/performance.spec.ts:50-55; docs/performance/phase-08-baseline.md:98-106] Existing general limits are "deliveredJsBytes: 300_000, ttfbMs: 500, lcpMs: 2_500"; preserve documented route overrides. Prior Phase 1 limitations do not waive new gates.

Approval-only plan records approval-dependent implementation verification blocked/pending, never passed. Runtime checks remain pending until actually performed. Keep tracked provisioning/token-verification/web sign-in flags false; enabled-path fixtures are isolated and stubbed.

### Wave 0 gaps

- Complete gap batch and pending digest-bound approval manifest.
- Frozen screenshot manifest/spec and reproducible before/after evidence.
- Shared package checks and invoked lint positives/negatives.
- Job invariants and two-engine multi-instance harness.
- Migration fixtures: pending, live/expired processing, terminal, cancelled, exhausted and corrupt rows.
- Injected mail/S3 transports and storage ownership fixtures.

## Environment Availability

[VERIFIED: session command probes] Observed Node "v24.20.0", pnpm "11.24.0" and Docker CLI. No daemon, database, Strapi or browser availability was asserted.

| Dependency | Observation | Execution disposition |
|---|---|---|
| Node/pnpm | Version commands succeeded | Existing root pins |
| Docker/PostgreSQL | CLI only; daemon/service unprobed | Orchestrator disposable verification |
| Strapi | Not booted | Orchestrator backend integrations/full suite |
| Browser | Not launched | Orchestrator frozen revision/capture/E2E |
| Mail/S3 | No remote calls | Stubs/local only |

Documentation seam selected an unavailable provider; official pages were opened directly. Cache persistence was refused by repository-only permissions; findings are recorded here and no external cache write is claimed.

## Security Domain

[CITED: https://owasp.org/projects/asvs] Official project identifies ASVS 5.0.0 as stable. Use named domains rather than stale earlier numeric chapter mappings; this table is phase mapping, not certification.

| Domain | Applies | Prescribed control |
|---|---|---|
| Authentication/session | Yes | Existing encrypted sessions, token validation and safe returns |
| Authorization | Yes | Strapi application/grant/record gates; token client binding |
| Input validation | Yes | Bounded config/payload/message/header schemas |
| Cryptography | Yes | Existing vetted session/JWKS/provider encryption |
| Private files | Yes | Namespace/expected-owner checks, bounds, app quarantine |
| Concurrency | Yes | Atomic database-time fences, scoped dedupe, guarded migration |
| Errors/logging | Yes | No payload/token/recipient/object-URL leakage |

Test spoofed/cross-app identity, stale-owner updates, disabled attempts, malformed jobs, foreign objects and missing mail configuration.

## Assumptions Log

No unverified external claim is promoted to a locked decision. New schema field names, strategy details, markers and configuration names remain explicit proposals requiring batch approval. Live service/browser availability and visual/performance results are unobserved.

## Open Questions and Disposition

1. Exact job representation/marker/invariants: first plan specifies them, then operator approval.
2. Token-only LMS outer gate: approve exact strategy/shared-access/OpenAPI delta or record Phase 4 dependency; preserve CSRM.
3. Backend drift: recheck current tree and approved digests before execution; material additions return to checkpoint.
4. EdBright contrast: test isolated semantic fixture; flag any source-value/accessibility conflict before changing fixed visual intent.
5. Runtime availability/evidence: orchestrator verifies; no screenshots/tests/benchmarks were run by research.

## Sources and Metadata

Repository primary files were opened this session: phase context/requirements/state/roadmap, migration brief/scope/inventory/map, ADRs 0004/0008/0009, Phase 1 approval precedent, actual web/auth/transport/theme and backend/outbox/identity/storage seams. Their observations are HIGH confidence and not execution results.

Official documentation, MEDIUM confidence from the verified primary-web classifier:

- https://openapi-ts.dev/openapi-fetch/api
- https://playwright.dev/docs/test-snapshots
- https://resend.com/docs/api-reference/emails/send-email
- https://owasp.org/projects/asvs
- Installed framework proxy/transpilePackages guides cited above.

Research date 2026-10-22. Stack declarations/extraction seams HIGH confidence; new contract subject to approval; runtime/visual/performance outcomes pending. Recheck repository drift at execution.

