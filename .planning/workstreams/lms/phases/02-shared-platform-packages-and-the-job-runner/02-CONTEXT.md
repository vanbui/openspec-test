# Phase 2: Shared platform packages and the job runner - Context

**Gathered:** 2026-10-22
**Workstream:** lms
**Status:** Ready for planning; execution approval remains pending
**Decision method:** Non-interactive, explicitly requested by the operator. Resolve gray areas against the migration brief, ADRs 0008/0009, Phase 2 scope and the Phase 1 outcome. Choices and reasons are recorded below. D-01..D-30 remain fixed; the dated operator amendments below supersede the specified Phase 2 choices.

<domain>
## Phase Boundary

Deliver PKG-01..PKG-08 and the nine items in `docs/migration/lms/PHASES.md` § Phase 2: package workspace/configuration, shared web authentication, typed Strapi transport, two semantic token themes, the platform job runner, Keycloak-sync migration, the platform mailer, generalised private-file storage, and the CSRM regression gate. CSRM consumes the three web packages with unchanged behavior and visual output. ADRs 0008 and 0009 become Accepted only after their implementation and verification evidence supports acceptance.

Phase 1 is complete according to `.planning/workstreams/lms/STATE.md`; its dated completion and operator decision take precedence over historical pending wording in that file and older project summaries. Its accepted performance limits are recorded history, not permission to weaken subsequent gates. Phase 2 does not repeat the go/no-go decision.

Do not scaffold `apps/lms`, implement LMS domain schemas or endpoints, register future marking handlers, port authoring tools, or migrate source data here. Inventory entries for `packages/math-markdown` and `packages/online-test-grading` retain their assigned targets, but those ports are not added to this phase's nine-item scope. Phases 3/4 may overlap after Phase 1 under D-22; this session stays on Phase 2.
</domain>

<decisions>
## Implementation Decisions

### Approval batch and execution boundaries

- **P2-01 — First plan prepares the complete approval batch and stops.** The first Phase 2 plan writes every contract-gap record required by the phase under `docs/contract-gaps/lms-*.md`, plus an approval manifest, then ends at an operator approval checkpoint. It changes no production content-type schema, JDL or `specification.json`, and does not start package extraction or backend implementation before the checkpoint. Reason: the operator requires one reviewable batch before shared changes; a new platform collection needs approval even though it is not LMS-owned.
- **P2-02 — Batch coverage is explicit.** Include the `idambox-job` collection, its fields/relations/constraints and authoritative JDL representation; replacement and deletion of `keycloak-sync-outbox`, including identity database invariants and boot guards; IdamBoxUser has no inverse relation and stays unchanged; and every shared configuration or contract change needed by auth, transport, worker, mailer and private storage. Enumerate any proposed `docs/references/specification.json` delta separately. A gap may cover closely related files, but the manifest must map every proposed content-type, JDL and shared-contract delta to a record. Reason: a nominal job record alone would leave indirect schema and contract effects unreviewed.
- **P2-03 — Records name affected applications and preserve approval evidence.** Every Phase 2 record names `csrm` and `lms`; also name `iam` for Keycloak-sync/identity dependencies. Follow the Phase 1 approval-manifest precedent: proposed behavior, exact affected files, compatibility, migration/restart/rollback, tests, reviewed revision and record digests, with operator attribution/date and pending approval until actually supplied. Approval covers the reviewed batch, not later additions. Any uncovered or materially revised delta returns to a checkpoint before implementation. Reason: the backend is shared across workstreams.
- **P2-04 — No synthetic approval.** Context capture, automatic selection, Phase 1 GO, passing tests and a future non-interactive run do not approve this batch. Execution must stop when approval is pending; it cannot choose approval by default. There is no approval request to answer during this context-only session. Reason: the operator expressly reserved this gate.
- **P2-05 — Working constraints persist.** Delegated runs leave their changes for the orchestrator, who reviews each wave's diff and commits it in small conventional commits. Keep writes and disposable outputs inside this repository; `$LMS_SOURCE` is read-only. Never copy source secrets, dependency directories or Git history. Do not change branches or merge nested backend history. Planning prose uses repository-relative paths and `$LMS_SOURCE` references rather than host checkout paths. Reason: these are explicit session boundaries.

### Package ownership and compatibility

- **P2-06 — Extract the smallest shared core.** Add `packages/*` to the pnpm workspace and provide shared strict TypeScript and lint configuration for packages using existing repository conventions and versions. Use explicit package exports and workspace dependencies; do not make packages import `apps/csrm` or its generated schema. Thin CSRM adapters/re-exports may preserve current imports and tests. Add dependencies only where a concrete package responsibility requires them. Reason: a second consumer needs reusable code without inheriting CSRM's domain or forcing a broad rewrite.
- **P2-07 — Auth is configured per application.** `packages/web-auth` owns reusable Auth.js/Keycloak configuration, session/token refresh, safe return handling and proxy refresh helpers. Application slug, client configuration, routes and identity-adapter integration are supplied by the consumer. Preserve CSRM cookies, expiry/refresh failure semantics, redirect validation and its attested development-only identity path; server credentials and access tokens never enter browser session data. CSRM keeps its app-specific CSP, nonce/body gates and literal proxy matcher at the app boundary. Reason: these security behaviors already have regression coverage and are not theme or LMS choices.
- **P2-08 — Transport is generic; domain response handling stays local.** `packages/strapi-client` is server-only, parameterised by each application's generated OpenAPI schema, with validated base configuration and injected user-token acquisition. CSRM operation modules, conflict vocabulary, import/export/attachment error decoding and generated types remain CSRM-owned unless a demonstrably generic portion can move without changing behavior. No package ships a BFF, page-level fetch shortcut or browser credential path. Reason: current transport combines common request construction with substantial CSRM-specific refusal handling.
- **P2-09 — One user bearer credential for every application.** Superseded on 2026-10-23 by operator vanbui: all web apps send the user Keycloak access token in Authorization only, through the named idambox-keycloak content-API strategy. Preserve the existing verifier, azp application binding, exactly-one-active-user rule and all grant/scope policies. The development bridge retains its existing attested development guards and works without Keycloak. See dated amendments below.

### Token extraction and visual evidence

- **P2-10 — Capture before touching token inputs.** During execution, capture and preserve a CSRM screenshot baseline before any `packages/design-tokens` change or preparatory edit to CSS imports, token values, font wiring, theme attributes or mappings. This session records the requirement; it does not claim screenshots were captured. The plan that moves tokens must depend on completed baseline evidence. Reason: an after-only capture cannot prove unchanged rendering.
- **P2-11 — Fix the comparison matrix in advance.** Reuse the established CSRM browser harness and design-system conformance routes/states. Capture at mobile 375×812 and desktop 1440×900, covering Requestor and Security Analyst shells, representative lists/forms/details, overlays, focus and refusal/empty states, and all existing supported colour modes. Freeze routes, actors, fixtures, browser/version, viewport/device scale, fonts, build settings and readiness conditions in a manifest before extraction. Wait for fonts and stable data, disable motion consistently, and mask only predeclared dynamic content identically in both sets. Reason: comparable screenshots must detect changes to layout, typography and shared primitives as well as colours.
- **P2-12 — After set must show no change.** Keep before/after images and diff results in a run-isolated evidence location inside the repository, with revisions and commands recorded. Require no unexplained visual differences; do not regenerate the baseline, add masks or relax thresholds to hide a change. If the baseline cannot be captured or the after set differs, stop the token move for correction and leave its files uncommitted. No token-move commit is allowed before a passing comparison. Reason: unchanged CSRM output is a hard Phase 2 condition.
- **P2-13 — Theme choice is explicit and scoped.** `packages/design-tokens` exports shared semantic names and Tailwind v4 mapping plus `bproton` and `edbright` values scoped by `data-theme` on `<html>`. CSRM uses `bproton`, preserving its current computed values, fonts, radii, dark-mode behavior and cascade. Derive `edbright` from `$LMS_SOURCE/apps/web/src/app/globals.css`, using the documented system/fallback sans stack; no source font assets are copied, referenced or manifested; do not import source pages or component palette classes. LMS's build-time `IDAMBOX_LMS_THEME=edbright|bproton` selection is supported by the package contract; the LMS shell consumes it in Phase 5. No runtime theme picker is introduced. Reason: D-12/ADR 0009 define swappable themes while preserving the existing application.
- **P2-14 — Guard feature styling, allow token definitions.** Enforce the ban on raw palette utility classes, arbitrary colour values and hex colours in feature code of both applications, including class-building helpers. Theme-definition files are the deliberate location for raw values; exemptions must be narrow and documented. Use positive and negative lint fixtures, including allowed semantic utilities, and prove both theme mappings/contrast in an isolated package fixture without scaffolding the LMS shell. Do not recolour existing CSRM features to make a lint rule pass. Reason: semantic-token adoption must be enforceable without breaking the screenshot condition.

### Durable runner and Keycloak-sync transition

- **P2-15 — One database-backed runner, typed handlers.** Build the shared runner as backend platform code over `idambox-job`, using the existing lease-based outbox as the behavioral starting point. Persist type, application ownership, dedupe identity, attempts/maxAttempts, retry time, owner/expiry and terminal/dead-letter state as ADR 0008 requires. Validate payloads at handler boundaries and keep sensitive payloads/errors out of public responses and logs. Exact field names and lifecycle representation are research/planning work to specify in the approval batch, not permission to invent a competing JDL entity. Reason: one durable mechanism must work on both supported development and production database engines.
- **P2-16 — Ownership fences every transition.** Claims must be atomic across instances; renewal, completion, retry and cancellation must reject expired or superseded owners. Preserve database-time lease comparisons, generation checks, lock order, bounded remote attempts, shutdown abort/drain limits and durable recovery after shutdown. Use scoped dedupe keys so unrelated applications/types cannot collide, and make handlers safe for at-least-once execution. Bound attempts and backoff, persist exhaustion as dead-letter, and expose it through existing operator/admin facilities rather than a new public jobs API. Reason: a generic queue must preserve the concurrency guarantees already proven by the identity outbox.
- **P2-17 — Application flags gate dispatch, not schemas.** Register/dispatch application handlers only when their owning application is enabled, and recheck eligibility when claiming/dispatching due work. Disabled applications must not execute or consume attempts; stored jobs remain available when re-enabled. Do not unregister the job content type. Keycloak revocation is shared identity work: preserve its existing provisioning/configuration gate and scope ownership consistently with IAM; disabling LMS or CSRM must not accidentally suppress deactivation for a shared identity. Flag any ownership/configuration-contract delta in the approval batch. Reason: D-02 gates execution, while identity revocation protects all applications.
- **P2-18 — Replace the undeployed outbox outright.** Superseded on 2026-10-23 by operator vanbui: delete the old content type and any route/controller/service files, move all identity durable work to idambox-job, preserve every identity guarantee/test and wipe local development databases once after approval. No legacy transfer, marker, migration lock, provenance field or rollback reconciliation. IdamBoxUser schema remains unchanged.
- **P2-19 — Keep identity tests meaningful.** Retain existing Keycloak-sync test scenarios and assertions, adapting seams only as required by the approved storage move; do not delete tests or weaken assertions to obtain green results. Add runner proofs for contention, stale leases, dedupe, retries, exhaustion, disabled apps, restart and shutdown on disposable SQLite and PostgreSQL. Provider dependencies are stubbed. Reason: Keycloak sync is the first real handler and the runner's safety proof for later consumers.

### Mail and private-file boundaries

- **P2-20 — One backend mailer, injected providers.** Extract the source transactional mail service into backend platform code with typed messages/results, configurable sender and a Resend-compatible adapter. Keep provider failures observable through bounded, structured, non-sensitive errors; missing configuration must not report a successful delivery. Preserve nonfatal boot behavior. Use a stub provider by default for development/tests and test the real adapter contract with an injected transport. Do not import source identity flows, sender defaults tied to the source organisation, alert integrations or source secrets. No real Resend calls. Reason: D-19 calls for reusable delivery, not a second identity or alert subsystem.
- **P2-21 — One private upload provider, separate application roots.** Generalise the existing storage registration/port, not each application's authorization rules. Use one shared platform storage configuration because Strapi's upload plugin has one provider; preserve `CSRM_ATTACHMENT_STORAGE` and existing CSRM settings as backward-compatible inputs. Specify precedence and reject conflicting selections at boot rather than allowing two applications to reconfigure the same plugin. Namespace new application object/local paths; leave existing CSRM keys readable without renaming data. Record any shared configuration changes in the batch. Reason: independent provider selection would conflict inside the shared upload plugin.
- **P2-22 — Storage reuse does not confer access.** Preserve private local storage, S3 privacy/encryption protections, disabled public upload content-API routes, server-mediated delivery, and CSRM attachment scan/quarantine/download behavior. App-specific controllers/policies still enforce grants and record scope before opening a private object; another application's object key is never authority. This phase provides reusable delivery primitives and isolation tests, not Phase 4 LMS file endpoints. All execution here uses local storage or stubbed S3 transport; no real S3 calls. Reason: private storage and record authorization are separate requirements, both necessary for isolation.

### Verification and completion

- **P2-23 — Standing gate in every plan's verification.** Every Phase 2 plan explicitly includes the standing gate from `docs/migration/lms/PHASES.md`: `pnpm --dir apps/backend test`, including the unchanged CSRM authorization matrix; CSRM typecheck, unit and E2E tests unchanged; CSRM Phase 8 performance rerun with no budget breach whenever that plan touches shared backend code; and approval evidence for every content-type/shared-contract change. Include `pnpm --dir apps/csrm api:check`, relevant package checks and targeted material-workflow tests. The first approval-only plan records approval-dependent implementation verification as blocked until approval, never as passed. Reason: a phase-level reminder alone does not meet the operator's per-plan requirement.
- **P2-24 — Preserve gate integrity and safe configuration.** Keep committed Keycloak enablement flags false, including provisioning, token verification and web sign-in switches; use injected/stubbed providers or isolated test configuration for enabled-path proofs. Never persist enabled values to tracked defaults or call real mail/object-storage services. Run performance evidence on a quiet host using the existing Phase 8 method/budgets. Phase 1 notes that CSRM unit tests pass with `--maxWorkers=6`; record any such concurrency setting and any E2E rerun honestly. Pre-existing failures remain evidence to resolve, not a blanket waiver. Reason: this phase must prove compatibility without changing operational defaults or external systems.
- **P2-25 — Acceptance follows evidence.** Accept ADR 0008 only with runner and Keycloak-sync migration evidence, and ADR 0009 only with theme, lint, accessibility and unchanged CSRM screenshots; both also require the standing gate. Do not mark requirements complete or claim measurements not performed. Before backend execution, incorporate current shared-backend changes under `.planning/PROJECT.md` and recheck the plan against them. Reason: Phase 1 acceptance does not certify the shared changes in this phase.

### Operator amendments 2026-10-23

Operator **vanbui**, dated **2026-10-23**, directs the following revisions of the still-pending 02-01 batch. These are directions, **not approval**: approval/operator/date/decision fields stay pending, wholeBatch stays false, reviewedRevision stays `PENDING_REVIEW_COMMIT`, and progress stays empty. Independent approval of the amended batch follows afterwards.

1. **Outbox replacement supersedes P2-18 and affected P2-02/P2-15/P2-19/P2-25 transition wording.** Nothing has been deployed. Delete `apps/backend/src/api/keycloak-sync-outbox/` (currently schema only; include any routes/controllers/services if introduced through amended coverage), and use idambox-job for all Keycloak durable work, owned by iam. Drop transfer protocol, platform-transition marker, migration lock, migrationSourceKey and rollback reconciliation. Preserve user-first locking, SQLite reservation before deciding reads via empty job-table UPDATE, outer-transaction retries, subject/generation checks, cancellation on reactivation, bounded attempts/dead-letter, lease recovery after shutdown, and one dispatch authority. ADR 0002 blocking creates/mirrored writes/reactivation and atomic existing-user deactivation exception remain; plan its outbox terminology amendment. ADR 0004 one-active-externalSubject remains. Move all 17 existing backend identity test/helper files onto jobs without deleting or weakening assertions. IdamBoxUser has no inverse outbox relation (schema inspected); keep it no-change. Old outbox schema becomes a covered deletion. Record one local development database wipe after approval, dev state only, followed by reseed; no wipe now, production reset or deployed data transfer.
2. **Fallback typography supersedes the font portion of P2-13 and fixture/Phase 5 assumptions.** EdBright uses `ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`. Copy, reference or manifest no Linotte asset; no font-rights prerequisite or font manifest remains. Preserve the EdBright colour values in `$LMS_SOURCE/apps/web/src/app/globals.css`. BProton typography and the frozen CSRM screenshot-before-token/unchanged-after rule remain.
3. **Option A supersedes P2-09 and the LMS-only identity/header strategy.** All human web applications send only the user's Keycloak access token as `Authorization: Bearer <token>`. Register `idambox-keycloak` as a Strapi content-API strategy, reusing RS256/issuer/time/audience verification (`KEYCLOAK_TOKEN_CLIENT_IDS`), azp application binding and exactly one active subject match. All 88 existing content-api-token route settings in 20 files move to this named strategy. Remove CSRM_API_TOKEN and x-csrm-identity-token from the production transport contract; plan environment-example cleanup only in 02-07. Use one HTTP bearer security scheme across affected human operations, leaving scimSourceBearer unchanged. /me/access uses this general model for both apps, with existing application selection, rather than an LMS-only authentication restriction. CSRM tokens cannot use LMS routes or vice versa (D-06); app-enabled, function-api and record-scope policies remain. x-csrm-dev-identity keeps existing development attestation/fail-closed guards and verification mutual exclusion; tests/E2E without Keycloak continue through that bridge. Amend ADR 0004 to supersede its Replace the API token rejection because per-route strategy naming avoids users-permissions JWT contention. Record shared backend/web impact for the csrm workstream and require unchanged CSRM user behavior/tests. All tracked Keycloak flags remain false.

4. **Rename private-storage settings outright, superseding P2-21 backward-compatible inputs.** Operator vanbui directs this on 2026-10-23; nothing is deployed. Replace CSRM_ATTACHMENT_STORAGE → IDAMBOX_PRIVATE_STORAGE, CSRM_ATTACHMENT_LOCAL_DIR → IDAMBOX_PRIVATE_LOCAL_DIR, CSRM_ATTACHMENT_S3_BUCKET → IDAMBOX_PRIVATE_S3_BUCKET, CSRM_ATTACHMENT_S3_REGION → IDAMBOX_PRIVATE_S3_REGION, CSRM_ATTACHMENT_S3_KMS_KEY_ID → IDAMBOX_PRIVATE_S3_KMS_KEY_ID and CSRM_ATTACHMENT_S3_ENDPOINT → IDAMBOX_PRIVATE_S3_ENDPOINT. Remove precedence/agreement/conflict rules: any legacy key present at boot, even empty or alongside its replacement, fails before defaults/registration with a message naming the replacement key (names only, never values). Preserve every privacy/encryption/public-route/local-root safeguard, development local `.tmp/attachments` and `ap-southeast-2` defaults. CSRM_ATTACHMENT_SCANNER, CSRM_CLAMAV_HOST/PORT/TIMEOUT_MS, size/quarantine policy and CSRM_ENVIRONMENT stay CSRM-owned with unchanged names. Plan 02-16 renames all 25 tracked non-Markdown uses, including plugin config, benchmark CLI, Playwright and backend tests/helpers; historical CSRM planning stays unchanged. After approval at execution time, the operator/orchestrator renames keys in local git-ignored environment files before boot; the executor never reads or prints those files or their values. This direction leaves approval pending.

**Source permission:** root `LICENSE` was added at `afce3c60`: BProton Pty Ltd's license covers EdBright Portal source with Dylan Bui's authorisation to use/adapt/reproduce/distribute it as part of this software. This clears porting EdBright code. Third-party asset terms remain separate; this phase uses no source font assets.

### Implementation Discretion

Research/planning may choose package build/export details, internal module filenames, validated job payload representation, polling defaults and test-fixture organisation, provided the approved batch, current behavior and fixed boundaries above are respected. New persistent fields, JDL changes or specification changes are not discretionary implementation details outside approval.
</decisions>

<canonical_refs>
## Canonical References

Read these before planning or implementation; paths are relative to the repository root unless explicitly prefixed by `$LMS_SOURCE`.

### Scope and decisions

- `AGENTS.md` and `apps/csrm/AGENTS.md` — engineering rules and installed framework documentation requirement before code changes.
- `.planning/PROJECT.md` — GSD Workstreams, shared backend and portable planning rules.
- `.planning/workstreams/lms/PROJECT.md`, `.planning/workstreams/lms/REQUIREMENTS.md`, `.planning/workstreams/lms/ROADMAP.md` — workstream intent, PKG-01..PKG-08 and Phase 2 boundary.
- `.planning/workstreams/lms/STATE.md` — Phase 1 completion, operator acceptance, known gate costs and screenshot-before-token requirement.
- `.planning/workstreams/lms/phases/01-platform-authorization-and-the-go-no-go-gate/01-CONTEXT.md` — carried-forward approval, isolation and verification decisions.
- `docs/migration/lms/MIGRATION-BRIEF.md` — fixed D-01..D-30; do not reopen without flagging.
- `docs/migration/lms/PHASES.md` — Phase 2 and the standing gate, required in every plan.
- `docs/migration/lms/RUNBOOK.md` — baseline method and workflow boundaries; this invocation's read-only/no-commit instructions override its historical source-map/commit steps.
- `docs/migration/lms/SOURCE-INVENTORY.md` and `docs/migration/lms/CONTENT-TYPE-MAP.md` — source dispositions, platform additions and deferred application targets.

### Architecture, contracts and evidence

- `docs/adr/0008-platform-job-runner-instead-of-pg-boss.md` — queue decision and preserved shutdown behavior.
- `docs/adr/0009-swappable-design-tokens.md` — semantic themes, lint and visual compatibility.
- `docs/adr/0007-app-scoped-grants-and-grant-cache.md` — accepted Phase 1 behavior and schema-sync findings.
- `docs/adr/0004-strapi-verifies-keycloak-access-tokens.md` — governing identity-token verification contract.
- `docs/references/idambox-datamodel.jdl` — authoritative domain model; proposed job representation goes through approval.
- `docs/references/specification.json` and `docs/references/idambox-csrm-role-function-api-catalogue.json` — existing API/security and grant contracts.
- `docs/contract-gaps/lms-platform-authorization-approval.md` and `docs/contract-gaps/lms-role-application.md` — batch approval and exact-delta documentation precedents; not Phase 2 approval.
- `docs/design/csrm-design-direction.md` and `docs/adr/0001-adopt-bproton-design-system.md` — CSRM visual authority.
- `docs/performance/phase-08-baseline.md`, `docs/performance/lms-go-no-go.md` and `apps/csrm/e2e/performance.spec.ts` — standing performance method and prior acceptance evidence.

### Read-only source references

- `$LMS_SOURCE/apps/web/src/app/globals.css` — EdBright colour values and theme mapping; no source font assets are used.
- `$LMS_SOURCE/apps/backend/src/services/email/` — existing mail service, transport interfaces and tests; curate the platform subset only.
</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets

- `apps/csrm/src/lib/auth/` contains configuration, Auth.js setup, session adapters, refresh/return handling and colocated tests. `apps/csrm/proxy.ts` integrates refresh with app-owned CSP and request-body handling.
- `apps/csrm/src/lib/api/transport/server-client.ts` uses server-only `openapi-fetch` and the generated `paths` type, but also holds app-specific errors and development identity behavior. Its colocated transport tests cover both development and OIDC paths.
- `apps/csrm/app/globals.css` and `apps/csrm/app/layout.tsx` are the current CSRM CSS/font entry points. `apps/csrm/e2e/design-system-conformance.spec.ts`, `apps/csrm/e2e/app-shell.spec.ts` and `apps/csrm/playwright.config.ts` supply established visual/responsive fixtures and browser settings.
- `apps/backend/src/iam/keycloak-sync/worker.ts`, `outbox.ts` and `config.ts` implement lease renewal, generation checks, retry timing and bounded shutdown. `apps/backend/tests/iam-keycloak-sync-worker.unit.test.ts` and `apps/backend/tests/iam-keycloak-sync.integration.test.ts` are preservation targets.
- `apps/backend/src/api/keycloak-sync-outbox/content-types/keycloak-sync-outbox/schema.json` has persisted per-user intent, generation, attempts and lease fields. Replacement removes this content type and moves identity locks/invariants onto the job store, preserving their behavioral assertions.
- `apps/backend/src/csrm/files/register-attachment-storage.ts` extends Strapi's single upload provider, makes local delivery private, refuses unsafe provider settings and unmounts public content-API upload routes. The surrounding config, storage port, local provider and attachment tests are the extraction seam.

### Established Patterns and Integration Points

- `pnpm-workspace.yaml` currently includes `apps/*` only; root tooling pins the package manager/runtime and shared overrides. `apps/csrm/tsconfig.json` and `apps/csrm/vitest.config.ts` anchor web configuration; backend tests keep their existing harness.
- Backend lifecycle integration belongs in `apps/backend/src/index.ts` register/bootstrap/destroy ordering. Approved job-store replacement/invariants must finish before dispatch starts; shutdown must drain/abort workers before database teardown.
- Identity mutations already use `withIdentityUserLock` and database invariants; extraction cannot introduce a second lock order or bypass active-user/subject checks.
- Keep generated schemas per application, runtime inputs validated, server credentials server-only, and app authorization in Strapi. No feature gains access merely by sharing a package or provider.
- No Phase 2 directory, SPEC, interrupted checkpoint or existing context was present at initialization. The phase-todo lookup returned no matches; the pre-discussion hook list was empty.
</code_context>

<specifics>
## Planning Handoff

The first future plan must produce the full Phase 2 gap batch and stop for operator approval. The token extraction must have preserved before screenshots as a dependency and a matching after set before any token-move commit could be considered. Keep Keycloak flags false in tracked configuration and use stubbed providers/local storage. This context records decisions only; no approval, screenshots, tests, schema changes or implementation are claimed by this discussion.
</specifics>

<deferred>
## Deferred Ideas

- LMS domain types/JDL merge, learner relations, seeding and record scope — Phase 3.
- LMS endpoints, file-delivery routes and application OpenAPI operations — Phase 4.
- LMS shell and build-time theme consumption with documented fallback fonts — Phase 5.
- Learning/marking workflows, future runner handlers and admin authoring — their existing later phases.
- Production data migration, deployment and new public job-management APIs — outside this phase. The undeployed outbox deletion and one-time development-only reset are included by the operator amendment.

No new capability or pending todo was folded into Phase 2.
</deferred>

---

*Phase: 02-shared-platform-packages-and-the-job-runner*
*Context gathered: 2026-10-22*
