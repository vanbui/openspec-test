# IdamBox LMS migration brief

- **Status:** Decisions agreed in the grilling session of 2026-10-20 (D-01 to D-30). Input to the `lms` GSD workstream.
- **Source:** the EdBright Portal repository (`edalas-dylan`), checked out beside this repository. Set `LMS_SOURCE` to its path on your machine (original host example: `../src-test/edalas-dylan`).
- **Target:** this repository, as `apps/lms` (Next.js) plus `lms-*` content types in the shared Strapi at `apps/backend`.
- **Companion files:** [SOURCE-INVENTORY.md](SOURCE-INVENTORY.md), [CONTENT-TYPE-MAP.md](CONTENT-TYPE-MAP.md), [PHASES.md](PHASES.md), [RUNBOOK.md](RUNBOOK.md), [idambox-lms-role-function-api-catalogue.draft.json](idambox-lms-role-function-api-catalogue.draft.json), [lms-datamodel.draft.jdl](lms-datamodel.draft.jdl), ADRs [0007](../../adr/0007-app-scoped-grants-and-grant-cache.md), [0008](../../adr/0008-platform-job-runner-instead-of-pg-boss.md), [0009](../../adr/0009-swappable-design-tokens.md), [0010](../../adr/0010-lms-identity-on-idambox-user-and-keycloak.md).

## Goal

Move the EdBright Portal learning management application into the IdamBox monorepo as **IdamBox LMS**. It uses Keycloak to sign people in. Strapi authorises every call through IdamBox Role → Function → FunctionAPI and record-level scope. The app follows the CSRM engineering rules in `AGENTS.md`. It keeps the EdBright look as a theme that can be swapped for BProton.

**Two roles:**
- **Student** is the LMS birthright role: every authenticated, active IdamBox User holds it.
- **Tutor** is granted explicitly.

## Out of scope for this milestone

- Dockerfiles, Terraform, and GCP or Cloud Run deployment.
- Migrating production data, or re-linking existing Better Auth identities to Keycloak (D-07). This is a later milestone with its own ETL.
- Marketing pages (`/`, `/contact`, `/programs`) (D-23).
- Admin impersonation (D-17). It is recorded as a contract gap.
- Telegram alerts, GCP OpenTelemetry, Cloudflare R2 workers and the Cloud Run job trigger (D-19).

## Go / no-go: does adding LMS slow CSRM down?

**Verdict: GO, on conditions (D-01).**

| Cost | Effect of more content types | Mitigation |
|---|---|---|
| Per-request API latency | **None.** Each content type has its own tables, nothing joins across applications, and route matching costs almost nothing. | None needed |
| Boot, schema sync and admin build | Grows roughly in line with the number of types: a few seconds more at boot, a bigger admin bundle, more memory. | Accept it, and measure it in Phase 1 |
| **Loading grants** | `loadEffectiveGrants` (`apps/backend/src/policies/csrm-authorization.ts`) runs on every protected call with no cache. Each run loads the user → roles → functions → functionApis tree, the Requestor role tree, and a source-service check, which is about 8–10 database round trips. The rows grow with every Function and FunctionAPI the user's roles carry, **in every application**. | App-scoped loading, a per-user cache with invalidation, and memoisation within a request (ADR 0007) |

**The conditions:**
- Phase 1 (platform authorization) lands **before** any LMS feature work.
- Phase 1 starts by benchmarking a synthetic catalogue of 50 content types and 500 FunctionAPIs.
- It ends by re-running the CSRM Phase 8 baseline (`docs/performance/phase-08-baseline.md`) with no budget breach, and comparing per-call API latency before and after.

**What already exists to build on:**
- `global::csrm-app-enabled` and `csrmAppIsEnabled` gate routes.
- `IDAMBOX_SEED_CORE`, `IDAMBOX_SEED_CSRM` and `IDAMBOX_SEED_IAM` gate seeding.
- `Function.application` (manyToOne → `Application`) already exists.

**What is missing:**
- Role has no application.
- The birthright role is the hard-coded name `"Requestor"`.
- Grants are not cached.
- Strapi accepts only one token audience (`KEYCLOAK_TOKEN_CLIENT_ID`).

## Decisions

| ID | Decision |
|---|---|
| D-01 | **Conditional GO.** Phase 1 begins with a benchmark and ends with a re-measured CSRM baseline showing no regression. No LMS feature phase starts before it. |
| D-02 | Application flags gate **routes, seeding, workers and grant loading** only. LMS content types stay registered everywhere (their tables stay empty when the app is off), because removing a type from the registry risks schema sync dropping its tables. Phase 1 confirms that risk against Strapi 5.51. Flags follow one convention: `IDAMBOX_APP_CSRM_ENABLED` and `IDAMBOX_APP_LMS_ENABLED`, with `csrmAppIsEnabled` kept as a deprecated alias. Seeding uses `IDAMBOX_SEED_LMS`. |
| D-03 | `Role` gains `application` (manyToOne → Application) and `birthright: boolean`. Requestor (CSRM) and Student (LMS) are the birthright roles of their applications. A lifecycle check allows at most one birthright role per application. This extends the JDL `Role` entity, recorded through a JDL change, a contract-gap record and ADR 0007. |
| D-04 | Grants load **per application**. Each route's policy config names `{ application, operation }`, and the loader fetches only the Functions of that application: the user's explicit roles plus that application's birthright role. Results are cached in process as an LRU keyed by `(userDocumentId, applicationSlug)` with a 60 s TTL, memoised within a request, and invalidated by lifecycle hooks on Role, Function, FunctionApi and IdamBox User (roles and status). Disabling an account bumps a database `grantsGeneration` counter that every node checks, so the disable takes effect everywhere at once. |
| D-05 | `csrm-authorization` splits in two. A generic grant gate, `global::idambox-function-api`, decides whether the operation is held for this application. App-specific record policies (`csrm-record-scope`, `lms-record-scope`) decide which records the caller may touch. CSRM's authorization-matrix integration test is the safety net, and its behaviour must not change. |
| D-06 | Both apps use the same Keycloak realm. LMS gets a new confidential client, `idambox-lms`, with the `basic` scope and an audience mapper, as ADR 0004 set up for CSRM. Strapi accepts a list of audiences (`KEYCLOAK_TOKEN_CLIENT_IDS`) and maps a token's `azp` to its application slug. The grant gate refuses a call to a route of a different application. |
| D-07 | This milestone migrates **code only**. Data starts empty, with LMS reference data seeded. Moving existing data (ETL) and re-linking identities is a later milestone. |
| D-08 | The workflow is **GSD only**, in a new `lms` workstream. It starts with `gsd-map-codebase` over the LMS source and these input files. REA is optional, and only for capturing the running EdBright app's behaviour to check parity during UAT. REA's own guidance says to skip it for analysing source repositories. |
| D-09 | Shared web code moves into packages: `packages/web-auth` (Auth.js with Keycloak, session refresh, `proxy.ts` helpers) and `packages/strapi-client` (a server-only `openapi-fetch` client that forwards the user's access token). CSRM moves onto both. `pnpm-workspace.yaml` gains `packages/*`. |
| D-10 | All 38 BFF route handlers and the shared static `STRAPI_API_TOKEN` are removed. The web talks to Strapi only through `packages/strapi-client`, carrying the user's Keycloak access token. |
| D-11 | Pages are Server Components with server actions by default. Client Components remain only for interactive pieces: the online-test player and timer, the marking workspace, practice, the PDF and Vimeo viewers, and charts. React Query is used only inside those pieces. |
| D-12 | `packages/design-tokens` provides two themes, `edbright` (green oklch primary, the Linotte font) and `bproton` (from https://claude.ai/artifact/QaGDSeesQHocAe3yvoGpAx and `docs/design/csrm-design-direction.md`), both on CSRM's semantic token names. `IDAMBOX_LMS_THEME=edbright\|bproton` is read at build time and sets `data-theme`. A codemod converts about 1,068 palette classes and 23 hex literals to semantic tokens. A lint guard bans raw palette classes and hex values in `apps/lms`. CSRM reads its tokens from the same package (ADR 0009). |
| D-13 | The AI-marking queue moves from **pg-boss to a generic platform job runner** (option B). The lease-based mechanics of `iam/keycloak-sync/worker.ts` become an `idambox-job` collection holding job type, dedupe key, lease, attempts, backoff and dead-letter. Keycloak sync and LMS writing-feedback marking both run on it, in process, behind each application's flag. Revisit pg-boss only if volume ever needs it (ADR 0008). |
| D-14 | AI marking reuses CSRM's provider layer (`csrm/openai-compatible-client.ts`, `ai-provider-selection.ts`, and the deterministic provider for tests). Model and temperature come from config. The three generators run in parallel and their output is validated with zod. **Strapi enforces the release gate:** a Student never receives `ai*` or `tutor*` fields until a Tutor publishes. This closes a suspected leak in the source, where hiding them is done in client pages. |
| D-15 | Backend code follows the CSRM convention: `apps/backend/src/api/lms-*` (tables prefixed `lms_`), domain code in `src/lms/`, seeds in `src/bootstrap/seed-lms-*.ts`. Not a local plugin. LMS routes are served under `/api/v1/lms/...`, so they cannot collide with CSRM. |
| D-16 | `lmsuser` splits in two. Identity goes to **IdamBox User** (Keycloak `externalSubject`, `accountStatus`, Roles). Learner data goes to a 1:1 `lms-learner-profile` (guardian, daySchoolLevel, points, campus, source). The role enum is replaced by Role grants. `password`, `auth0UserId` and `betterAuthUserId` are dropped (ADR 0010). |
| D-17 | Keycloak takes over username login, email verification and password reset. Sign-up stays disabled: approving an enrolment provisions an IdamBox User, which reaches Keycloak through ADR 0002. Impersonation is dropped for v1 and recorded as a contract gap. The exam magic link becomes a Strapi-issued, single-test, short-lived exam-attempt token that is **not** a login session. |
| D-18 | Online-test authoring, DOCX and OMR import, test assignments and the `math-markdown` custom field stay as Strapi admin extensions in v1, registered only when LMS is enabled. Moving them to Tutor functions in the web app goes to the backlog. |
| D-19 | Vimeo is kept, behind a provider interface. Resend moves to a common platform mailer. `@repo/math-markdown` becomes `@idambox/math-markdown` and `@repo/online-test-grading` becomes `@idambox/online-test-grading`, both under `packages/`. `@repo/media-storage` (GCS) is replaced by Strapi upload: local in development, private S3 in production, as `CSRM_ATTACHMENT_STORAGE` does, delivered the way CSRM delivers private files. Dropped: Telegram, GCP OpenTelemetry, Cloudflare R2 workers, the Cloud Run trigger, and `packages/ui`. |
| D-20 | Tests are curated, not ported line by line. Pure domain tests are ported (grading, spaced repetition, KP mastery, rubric scoring). Integration tests are rewritten against the new FunctionAPI and record-scope policies, and LMS rows join the authorization-matrix test. New Playwright tests cover the core Student and Tutor journeys. `apps/lms` uses Vitest; the backend keeps its `node:test` harness. |
| D-21 | Platform phases are planned **in the `lms` workstream**. Each starts with a `docs/contract-gaps/` record naming `csrm` and `lms`. The CSRM backend suite, the authorization-matrix test and the CSRM Phase 8 baseline are hard exit gates. Amended by the operator on 2026-11-11: a phase checks these gates with the tests its changes reach (`SingleAgentPrompt.md`, "Validation scope"); the suites run in full once at the milestone's close, or when the operator asks. |
| D-22 | The phase order is the one in [PHASES.md](PHASES.md). Phases 3 and 4 may overlap Phase 2 once Phase 1 has landed. |
| D-23 | The public enrolment and register lead form stays, as a rate-limited public Strapi route that writes a pending `lms-enrolment`. Marketing pages are dropped, and `/` sends the visitor to sign-in or the dashboard. |
| D-24 | The 43 hand-written source migrations are dropped. From `ensure-indexes.ts`, only indexes that a known query needs are ported, into one idempotent bootstrap that runs on Postgres only and is skipped on SQLite. |
| D-25 | Tutors also hold the Student birthright, and record scope gives them nothing, because they have no enrolments. Student menu items show only to users who have an enrolment. This is UX only, because navigation is not security. |
| D-26 | v1 has exactly two roles: Student (birthright) and Tutor (explicit, limited to the classes the Tutor is linked to). Any LMS administrator role goes to the backlog. Administration stays in Strapi admin. |
| D-27 | The development realm and seed get fixed people: two Students in different classes, a Tutor for one class, and one person who is both a Tutor and a CSRM Security Analyst, to prove grants do not cross applications. |
| D-28 | Names: `apps/lms`, `@idambox/lms`, application slug `lms`, display name "IdamBox LMS", Keycloak client `idambox-lms`, content-type prefix `lms-`, flags `IDAMBOX_APP_LMS_ENABLED` and `IDAMBOX_SEED_LMS`. The development port is the next free port after CSRM's. |
| D-29 | These inputs live in `docs/migration/lms/`. ADRs 0007–0010 are *Proposed*. The developer creates the workstream; see [RUNBOOK.md](RUNBOOK.md). |
| D-30 | These files are left uncommitted. The developer decides which branch they land on. |

## Rules carried over from CSRM (`AGENTS.md`)

- Strict TypeScript and the App Router. Server Components first. shadcn/ui before custom primitives. Semantic tokens only. Mobile and desktop widths.
- Strapi is the only production API boundary: no BFF facade and no raw `fetch` in page components.
- Keycloak authenticates. Strapi authorises at both the FunctionAPI and record level. Navigation visibility is not authorization.
- A Student must never read another Student's restricted records: submissions, answers, attempts or marks.
- AI output is advisory. It never publishes a mark.
- Domain logic stays out of JSX. External input is validated with shared zod schemas.
- Every material workflow gets automated tests. A dependency is added only for a concrete reason.
- JDL terminology is the source of truth: LMS entities are added to the JDL ([draft](lms-datamodel.draft.jdl)), not invented ad hoc.
- Briefs and prompts stay portable: paths relative to the repository root, no branch names (`.planning/PROJECT.md`, "GSD Workstreams").

## Known source defects to fix, not port

1. Unpublished `ai*` and `tutor*` marks are hidden only in client pages (`homework/page.tsx`, `my-classes/[documentId]/page.tsx`). Fixed by D-14.
2. Permissions are fetched twice per request (`withRole`, then `fetchUserPermissions` again). Removed by D-04 and D-10.
3. `gpt-4o-mini` and `temperature: 0.7` are hard-coded, and the output is unvalidated free text. Fixed by D-14.
4. Node versions disagree across `.nvmrc`, `.tool-versions` and `engines`, a stale `package-lock.json` sits next to `yarn.lock`, and a React 19.1 resolution conflicts with Strapi admin's React 18. Fixed by moving to Node 24, pnpm and the monorepo's existing overrides.
5. About 95 `console.*` calls despite `lib/logger.ts`. Replaced by structured logging.
