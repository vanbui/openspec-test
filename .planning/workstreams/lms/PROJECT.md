# IdamBox LMS

## What This Is

IdamBox LMS is the EdBright Portal learning management application, migrated into the IdamBox monorepo as `apps/lms` (Next.js) plus `lms-*` content types in the shared Strapi at `apps/backend`. Students follow their classes, complete writing homework and online tests, practise, and see their progress. Tutors mark writing submissions with AI assistance and publish the marks. Keycloak signs people in; Strapi authorises every call through IdamBox Role → Function → FunctionAPI and record-level scope, exactly as for CSRM.

The `lms` workstream also plans the platform work that a second application needs in the shared backend and web code (app-scoped grants, shared packages, a job runner), under the shared-backend rules in `.planning/PROJECT.md`, "GSD Workstreams". CSRM screens stay with the `csrm` workstream.

## Core Value

A Student sees only their own classes and work, and never sees a mark until a Tutor publishes it, while adding LMS costs CSRM nothing in speed or behaviour.

## Current State

**Shipped v1.0 LMS Migration on 2026-11-19** (override closeout; `milestones/v1.0-ROADMAP.md`, audit `milestones/v1.0-MILESTONE-AUDIT.md`). `apps/lms` runs on the shared Strapi with application-scoped grants, the platform job runner and shared web packages. Students do homework, writing and online tests and see marks only after a Tutor publishes. Tutors mark with advisory AI feedback. Admins approve enrolments (Keycloak account and password setup), send exam links and author content, including video upload to Vimeo. CSRM's performance stayed within budget.

The close was an override: phase verification reports are missing, stale or human_needed, and the operator UAT (`phases/09-hardening-and-uat/09-UAT.md`) was accepted for a deferred run. The Active list below is therefore left as it was; promote items to Validated once the deferred UAT and verifications report.

**Shipped v1.1 LMS UI Consistency and Usability on 2026-11-26** (verified closeout; `milestones/v1.1-ROADMAP.md`, audit `milestones/v1.1-MILESTONE-AUDIT.md`, status tech_debt). Every page uses the shared page, form, list and state components under lint guards; roles land on pages meant for them; marking works on a phone. A product-gap UAT on 2026-11-26 (`uat/product-gaps/`) then judged the LMS against the operator's intended product, a K–12 tutoring-business portal, and produced the v2.0 input.

**Shipped v2.0 LMS Tutoring Portal on 2026-12-13** (override closeout; `milestones/v2.0-ROADMAP.md`, audit `milestones/v2.0-MILESTONE-AUDIT.md`, status tech_debt, 47/48 requirements). Students, Tutors, Parents and LMS Administrators each have their own portal: clear due work and results, a class-first Tutor workspace, a timetable with attendance, linked families with consent, and the front desk's enrolment, people, class, import and export work with an audit page. ENR-07 is partial, and 13 manual UAT tests are deferred (`phases/21-admin-web-portal-and-enrolment-lifecycle/21-UAT.md`).

**Next:** v3.0 (Phases 22 to 25), to be scoped with `/gsd-new-milestone --ws lms`.

## Last Milestone: v2.0 LMS Tutoring Portal (shipped 2026-12-13)

**Goal:** Turn the LMS from a two-role classroom tool into a portal a K–12 tutoring business can run on. Students always know what to do and what came back. Tutors work class-first and Student-first. Families see their children's timetable, attendance, work and progress. The centre runs enrolment, timetable and reports in the web app. The v1.0 guarantees hold throughout: own records only, advisory AI, and publish as the only release.

**Brief:** `uat/product-gaps/V2.0-MILESTONE-INPUT.md` (from `REPORT.md`, `FINDINGS.md` with 57 findings LUAT-001 to LUAT-057, and `CAPABILITY-MATRIX.md` rows K1 to K16, in the same folder).

**Target features (phases 15 to 21 since 2026-12-06; originally 15 to 25):**
- P0: fix what is there (autosaved writing, sibling-safe enrolment, named topics, local times, clear scores); Student clarity (own test state, one To do, one writing page, one result page, readable progress, practice that counts); Tutor workspace (roster, gradebook, Student page, sortable and filterable queue, amend a published mark, richer Insights)
- P1: role navigation and Home pages; timetable and attendance; parents, families and consent
- P2: admin web portal and enrolment lifecycle (Phase 21, the last v2.0 phase): the centre's administrator runs enrolments through their whole lifecycle, people, classes and data in the same LMS web app, with every administrative action in an audit view

**Moved to v3.0 on 2026-12-06** (Phases 22 to 25, to be scoped later): notifications and messaging; Tutor authoring and homework types (worksheets, short answer, reading logs); term reports and an owner dashboard; young learners and curriculum (Prep to Year 12, curriculum and exam tags, child accounts without email, young-learner presentation, streaks).

**Constraints:** Strapi stays the only API. New Parent and LMS Administrator roles are enforced by Role → Function → FunctionAPI plus record scope; a Parent reads only linked children's released records. Every content-type or shared-contract change starts with an approved `docs/contract-gaps/` record naming `csrm` and `lms`, and the standing gate (D-21) and CSRM performance budget apply. Publishing stays Tutor-only, including amendments and term reports. New entities go into the JDL. Each phase ships its tests, axe at 320, 375, 768 and 1440 in both themes for the routes it touches, and a repeat of its UAT journey. PDF and XLSX are the only expected new runtime dependencies, each with a recorded reason.

**Operator decisions to settle first** (input §9, options in `uat/product-gaps/REPORT.md` §7): Parent role and linking (blocks 20, 21, 24, 25); admin web portal versus Strapi admin (blocks 19, 23, 24); the shared-contract batch for phases 15 to 17; amending published marks (blocks 17); AI on minors' work and consent (20); children without email (25); messaging scope for minors (21); new sign-in personas; the enrolment duplicate rule (15); year naming and range (25); billing in or out; and whether v2.0 waits for the deferred v1.0 UAT. The v1.1 milestone audit named in the input's carry-ins has already run (2026-11-26, tech_debt, G-1 closed).

**Not in this milestone:** billing (a later integration milestone), admin impersonation (D-17), data migration and identity re-link (D-07), deployment, dark mode (ADR 0012), native mobile apps, tutor payroll, online self-booking, message translation, and the live video-provider run and captions (audit F2, a v1.0 carry-in).

## Requirements

### Validated

Existing platform capabilities this workstream builds on (shipped by `csrm` and `iam`):

- ✓ Keycloak OIDC sign-in through Auth.js, with Strapi verifying the access token and mapping `sub` to one active IdamBox User — existing (ADRs 0003, 0004)
- ✓ IdamBox Role → Function → FunctionAPI authorisation with record-level policies, proven by CSRM's authorization-matrix test — existing (`apps/backend/src/policies/csrm-authorization.ts`)
- ✓ `Function.application` relation, `global::csrm-app-enabled`, and the `IDAMBOX_SEED_CORE|CSRM|IAM` seed flags — existing
- ✓ IdamBox User writes provision Keycloak (ADR 0002); SCIM provisioning from midPoint with a birthright role on join — existing (`iam` v1.0)
- ✓ Lease-based Keycloak-sync outbox worker in process — existing (`apps/backend/src/iam/keycloak-sync/`)
- ✓ Private attachment storage, local in development and S3 in production (`CSRM_ATTACHMENT_STORAGE`) — existing
- ✓ OpenAI-compatible AI provider layer with a deterministic test provider — existing (`apps/backend/src/csrm/`)
- ✓ CSRM Phase 8 performance baseline method — existing (`docs/performance/phase-08-baseline.md`)

### Active

- [ ] Adding a second application's content types, Functions and FunctionAPIs causes no CSRM regression, decided on measurement before any LMS feature work (go/no-go, D-01)
- [ ] Grants load per application with a per-user cache and invalidation; Role gains `application` and `birthright` (D-03, D-04, ADR 0007)
- [ ] Strapi accepts several token audiences and refuses calls to another application's routes (D-06)
- [ ] Shared packages for web auth, the Strapi client and swappable design tokens, with CSRM moved onto them unchanged (D-09, D-12, ADR 0009)
- [ ] A platform job runner replaces pg-boss and the Keycloak-sync outbox (D-13, ADR 0008)
- [ ] The LMS domain model as `lms-*` content types, merged into the JDL, with Student (birthright) and Tutor seeded (D-15, D-16, ADR 0010)
- [ ] `/api/v1/lms/*` operations in the OpenAPI contract with FunctionAPI and record-scope enforcement, replacing all 38 BFF handlers (D-10)
- [ ] Student journeys: classes, announcements, materials, writing homework, online tests, practice and progress
- [ ] Tutor journeys: marking queue, AI-assisted marking (advisory only), publish as the only release, test insights
- [ ] Public enrolment, approval provisioning an IdamBox User, exam-attempt tokens, and the Strapi admin authoring extensions when LMS is enabled
- [ ] The EdBright theme by default, swappable for BProton at build time

### Out of Scope

- Dockerfiles, Terraform and GCP/Cloud Run deployment — not needed until deployment is planned
- Migrating EdBright production data and re-linking Better Auth identities to Keycloak — a later milestone with its own ETL (D-07)
- Marketing pages (`/`, `/contact`, `/programs`) — `/` sends visitors to sign-in or the dashboard (D-23)
- Admin impersonation — dropped for v1, recorded as a contract gap; backlog with an audit trail (D-17)
- Telegram alerts, GCP OpenTelemetry, Cloudflare R2 workers, the Cloud Run job trigger, `@repo/ui` — no IdamBox use (D-19)
- ~~Tutor web authoring of online tests — stays in Strapi admin for v1; backlog (D-18)~~ — brought into v2.0 (ADM-02, phase 22); the D-18 reversal is pending operator decision
- ~~An LMS administrator role — administration stays in Strapi admin; backlog (D-26)~~ — brought into v2.0 (ADM-03, phase 21, formerly 23), alongside a Parent role (phase 20); D-26 reversed for the LMS Administrator Role on 2026-12-06 (decision 2, `docs/contract-gaps/lms-phase-21-admin-portal.md`)
- Billing: fees, invoices, payments (LUAT-048, K7) — usually a separate system; a later milestone as an integration
- Native mobile apps, tutor payroll, online self-booking, message translation — beyond essential; the responsive web works on phones
- Removing LMS content types from the Strapi registry when LMS is disabled — risks schema sync dropping tables; flags gate routes, seeding, workers and grants only (D-02)
- pg-boss — the platform job runner covers current volume; revisit only if volume needs it (ADR 0008)
- Porting the 43 source migrations and line-by-line test porting — dropped or curated (D-20, D-24)

## Context

- **Source:** EdBright Portal (`edalas-dylan`), read-only, located through `LMS_SOURCE` (original host example: `../src-test/edalas-dylan`). Never copy its `node_modules`, `.env*` files or Git history. Its refreshed codebase map is in `docs/migration/lms/source-codebase/`.
- **Inputs (authoritative for this workstream):**
  - `docs/migration/lms/MIGRATION-BRIEF.md` — decisions D-01 to D-30 and the go/no-go analysis. Do not reopen a decision without flagging it.
  - `docs/migration/lms/PHASES.md` — the v1.0 roadmap and the standing gate.
  - `docs/migration/lms/SOURCE-INVENTORY.md` — every source route, BFF handler and service with its target.
  - `docs/migration/lms/CONTENT-TYPE-MAP.md` — content-type targets and record scope.
  - `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` — Student and Tutor → 15 Functions → 38 FunctionAPIs.
  - `docs/migration/lms/lms-datamodel.draft.jdl` — JDL terminology to merge in Phase 3.
  - `docs/adr/0007`–`0010` — Proposed; the phases accept them.
- **Source stack delta:** yarn → pnpm 11.24; Node 22 → `>=24.19.0 <25`; Next 15.5 / React 19.1 → Next 16.3.6 / React 19.2.4 (as `apps/csrm`); Strapi 5.23 → 5.51 (shared backend); Better Auth/Auth0 → Keycloak; GCS → Strapi upload (local/S3); pg-boss → platform job runner; `gpt-4o-mini` hard-coded → CSRM provider layer.
- **Source size:** web about 81k LOC (46k test), backend about 145k LOC (84k test), 445 Vitest files, no E2E. Expected to shrink once the BFF and Better Auth are removed.
- **Known source defects to fix, not port:** unpublished `ai*`/`tutor*` marks hidden only in client pages; permissions fetched twice per request; hard-coded model and unvalidated AI output; conflicting Node/lockfile/React resolutions; about 95 `console.*` calls.
- **Grant loading today:** `loadEffectiveGrants` runs on every protected call with no cache (about 8–10 database round trips) and its row count grows with every application's Functions. This is the one real performance risk (MIGRATION-BRIEF, "Go / no-go").
- **Calibration:** CSRM v1.0 shipped 19 phases and 170 plans in about 18 weeks. LMS v1.0 is estimated at about 86 plans over 9–11 weeks (`docs/migration/lms/RUNBOOK.md`).

## Constraints

- **Engineering rules:** `AGENTS.md` applies in full — strict TypeScript, App Router, Server Components first, shadcn/ui first, semantic tokens only, mobile and desktop widths, domain logic out of JSX, shared zod schemas, tests with every material workflow, dependencies only for a concrete reason.
- **API boundary:** Strapi is the only production API. No BFF facade, no raw `fetch` in page components, no static `STRAPI_API_TOKEN`; the web calls Strapi through `packages/strapi-client` with the user's access token (D-10).
- **Security:** Keycloak authenticates; Strapi enforces FunctionAPI and record scope. Navigation visibility is not authorization. A Student never reads another Student's submissions, answers, attempts or marks. A Student never receives `ai*`/`tutor*` fields before publish, enforced in Strapi (D-14).
- **AI:** advisory only. AI feedback never publishes a mark; publish is a Tutor-only FunctionAPI.
- **Shared backend:** every content-type or shared-contract change starts with a `docs/contract-gaps/` record naming `csrm` and `lms`, approved at a checkpoint. Shared code stays backward compatible for CSRM (`.planning/PROJECT.md`, "The shared backend").
- **Standing gate (every phase, D-21; targeted from 2026-11-11):** the backend tests the phase's changes reach pass, including the authorization-matrix test whenever authorization surfaces change; `apps/csrm` typecheck passes, and the CSRM unit tests and E2E specs the changes reach pass unchanged; phases changing shared backend code on a measured path re-run the CSRM Phase 8 performance spec with no budget breach. Selection follows `SingleAgentPrompt.md`, "Validation scope"; the full suites run once at the milestone's close, or when the operator asks.
- **Order:** Phase 1 (platform authorization and go/no-go) lands before any LMS feature work; Phases 3–4 may overlap Phase 2 (D-22).
- **Terminology:** JDL is the source of truth; LMS entities are added to the JDL, not invented ad hoc. Names per D-28 (`apps/lms`, `@idambox/lms`, slug `lms`, client `idambox-lms`, prefix `lms-`, flags `IDAMBOX_APP_LMS_ENABLED`, `IDAMBOX_SEED_LMS`, `IDAMBOX_LMS_THEME`).
- **Tooling:** Node `>=24.19.0 <25`, pnpm 11.24, Turborepo. `apps/lms` uses Vitest and Playwright; the backend keeps `node:test`.
- **Portability:** briefs and prompts use repository-relative paths and never name the working branch.

## Key Decisions

The full set is D-01 to D-30 in `docs/migration/lms/MIGRATION-BRIEF.md`. The ones that shape the roadmap:

| Decision | Rationale | Outcome |
|---|---|---|
| Conditional GO: benchmark first, re-measure CSRM baseline at the end of Phase 1 (D-01) | Grant loading is uncached and grows with every application | — Pending |
| App flags gate routes, seeding, workers and grants; content types stay registered (D-02) | Unregistering a type risks schema sync dropping its tables | — Pending |
| `Role.application` + `Role.birthright`; Student is the LMS birthright (D-03) | Replaces the hard-coded `"Requestor"` birthright | — Pending |
| App-scoped grant loading, LRU cache (60 s TTL), lifecycle invalidation, `grantsGeneration` on disable (D-04, ADR 0007) | Keeps per-call cost flat as applications are added | — Pending |
| Split policy: `global::idambox-function-api` gate + per-app record-scope policies (D-05) | Generic grant check, app-specific record rules | — Pending |
| One realm, new `idambox-lms` client, multiple token audiences (D-06) | Mirrors ADR 0004 for CSRM | — Pending |
| Code only this milestone; data starts empty (D-07) | ETL and identity re-link are a separate milestone | — Pending |
| GSD only; REA optional for UAT parity capture (D-08) | Full source is available; REA targets shipped artefacts | — Pending |
| `packages/web-auth`, `packages/strapi-client`, `packages/design-tokens`; CSRM consumes them (D-09, D-12) | One implementation of auth, transport and tokens | — Pending |
| Platform job runner (`idambox-job`) instead of pg-boss (D-13, ADR 0008) | Reuses the proven outbox lease mechanics; one queue for all apps | — Pending |
| Reuse CSRM AI provider layer; Strapi enforces the mark release gate (D-14) | Fixes the source's client-side hiding leak | — Pending |
| Identity on IdamBox User; learner data in `lms-learner-profile` (D-16, ADR 0010) | One identity across applications | — Pending |
| Strapi admin authoring extensions stay for v1 (D-18) | Avoids rebuilding authoring before the core journeys ship | — Pending |
| Exactly two roles: Student and Tutor (D-26) | Administration stays in Strapi admin | Reversed: Parent Role (decision 1, 2026-11-28) and LMS Administrator Role (decision 2, 2026-12-06) |
| v2.0 scope: the UAT input's 11 phases (15 to 25), numbering continued; research skipped in favour of the UAT capability sweep | The product-gap UAT already judged the LMS against K–12 competitors | — Pending |
| v2.0 narrowed to Phases 15 to 21; Phases 21, 22, 24 and 25 moved to a new v3.0 milestone as 22 to 25, and the admin web portal renumbered 23 to 21 (2026-12-06) | Close v2.0 on the front-desk portal; notifications, authoring, reports and young learners get their own scoping | Done: v2.0 shipped 2026-12-13 |
| Billing (K7) is out of scope for v2.0 (operator, 2026-12-13) | Usually a separate system; needs a partner choice | Confirmed; a later milestone, as an integration |
| A Student who transfers mid-term no longer sees results from the old class, nor do Parents and exports (operator, 2026-12-13) | These reads follow current class membership; the records are kept | Accepted as built (v2.0 audit, W3) |
| Phase directories 01 to 14 stay in `phases/` at the v2.0 start | Same as v1.0 and v1.1; the input and STATE link into them | — Pending |
| Tutor and admin authoring move from Strapi admin to the web app (reverses D-18) | Tutors and the front desk shouldn't depend on Strapi admin | Decision 2 (2026-12-06): admin operations move to the web app in Phase 21 and their Strapi admin pages retire; content authoring stays in Strapi admin (D-18) until v3.0's Phase 23 |

## Evolution

This document evolves at phase transitions and milestone boundaries.

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-12-13 after closing v2.0*
