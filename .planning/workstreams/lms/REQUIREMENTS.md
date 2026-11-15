# Requirements: IdamBox LMS

**Defined:** 2026-10-20
**Core Value:** A Student sees only their own classes and work, and never sees a mark until a Tutor publishes it, while adding LMS costs CSRM nothing in speed or behaviour.

**Derived from:** `docs/migration/lms/idambox-lms-role-function-api-catalogue.draft.json` (Student and Tutor → 15 Functions → 38 FunctionAPIs), `docs/migration/lms/SOURCE-INVENTORY.md` (routes, handlers, services), and the platform work in `docs/migration/lms/PHASES.md`. Decision IDs (D-nn) refer to `docs/migration/lms/MIGRATION-BRIEF.md`.

**Standing gate (applies to every phase, D-21; not a requirement of its own):** checked from 2026-11-11 with targeted validation (`SingleAgentPrompt.md`, "Validation scope"), with the full suites run once at the milestone's close. The backend tests the phase's changes reach pass, including the authorization-matrix test whenever authorization surfaces change; `apps/csrm` typecheck passes, and the CSRM unit tests and E2E specs the changes reach pass unchanged; phases changing shared backend code on a measured path re-run the CSRM Phase 8 performance spec with no budget breach; content-type and shared-contract changes have an approved `docs/contract-gaps/` record naming `csrm` and `lms`.

## v1 Requirements

### Platform authorization and go/no-go

- [x] **PLAT-01**: A benchmark with a synthetic catalogue (50 extra content types, 500 FunctionAPIs, a user holding roles in two applications) records boot time, admin build time, memory, `loadEffectiveGrants` p50/p95 and three CSRM API calls in `docs/performance/lms-go-no-go.md`, and a developer records a go/no-go decision before further LMS work (D-01)
- [x] **PLAT-02**: What Strapi 5.51 schema sync does to the tables of a content type that is no longer registered is confirmed and recorded in the ADR 0007 notes (D-02)
- [x] **PLAT-03**: Each application's routes are gated by `IDAMBOX_APP_<APP>_ENABLED` through a generic `global::idambox-app-enabled` policy; `csrmAppIsEnabled` keeps working as a deprecated alias; a disabled application's routes are refused (D-02)
- [x] **PLAT-04**: A Role belongs to an Application and can be marked birthright; at most one birthright Role per Application is allowed; Requestor is migrated to `birthright: true, application: csrm` with no change in CSRM access (D-03)
- [x] **PLAT-05**: A protected call loads only the Functions of the route's application: the caller's explicit Roles in that application plus its birthright Role (D-04)
- [x] **PLAT-06**: Effective grants are cached per `(user, application)` with a 60 s TTL and per-request memoisation, are invalidated by Role, Function, FunctionApi and IdamBox User changes, and disabling an account takes effect on every node at once through `grantsGeneration` (D-04)
- [x] **PLAT-07**: Authorisation is split into a generic `global::idambox-function-api` grant gate and app-specific record-scope policies (`csrm-record-scope` first), with CSRM's authorization-matrix test unchanged (D-05)
- [x] **PLAT-08**: Strapi accepts access tokens for any configured audience (`KEYCLOAK_TOKEN_CLIENT_IDS`), maps `azp` to an application, and refuses a call to a route of a different application; the `idambox-lms` client exists in the development realm (D-06)
- [x] **PLAT-09**: A signed-in user can read their effective access for one application (`current_user/effective_access?application=lms`)
- [x] **PLAT-10**: A re-run of the PLAT-01 benchmark and the CSRM Phase 8 baseline shows no CSRM budget breach and fewer grant-loading round trips per call than before; ADR 0007 is Accepted

### Shared platform packages and job runner

- [x] **PKG-01**: The workspace builds packages under `packages/*` with shared TypeScript and ESLint configuration (D-09)
- [x] **PKG-02**: `packages/web-auth` provides Keycloak sign-in through Auth.js, session refresh and `proxy.ts` helpers, and CSRM signs in through it unchanged (D-09)
- [x] **PKG-03**: `packages/strapi-client` provides a server-only `openapi-fetch` client, parameterised per application schema, that forwards the user's access token, and CSRM calls Strapi through it unchanged (D-09, D-10)
- [x] **PKG-04**: `packages/design-tokens` provides `bproton` and `edbright` themes on CSRM's semantic token names with a `data-theme` switch and a lint rule banning raw palette classes and hex values; CSRM reads its tokens from the package and its screenshots are unchanged; ADR 0009 is Accepted (D-12)
- [x] **PKG-05**: A platform job runner (`idambox-job`) runs typed jobs in process with lease, attempts, backoff, dead-letter and dedupe key, and runs a job type only when its application is enabled (D-13)
- [x] **PKG-06**: Keycloak sync runs on the platform job runner instead of `keycloak-sync-outbox`, with its existing tests passing; ADR 0008 is Accepted (D-13)
- [x] **PKG-07**: Applications send mail through one platform mailer service with a Resend-compatible provider (D-19)
- [x] **PKG-08**: Any application can store and deliver private files through the generalised attachment storage (local in development, private S3 in production) (D-19)

### LMS domain model

- [x] **DOM-01**: The LMS entities from `lms-datamodel.draft.jdl` are merged into `docs/references/idambox-datamodel.jdl` with a contract-gap record naming `csrm` and `lms`
- [x] **DOM-02**: Academic structure content types exist: academic period, subject, level, subject-level, strand, knowledge point, campus, class (Students and Tutors as separate relations) and module
- [x] **DOM-03**: Content content types exist: announcement, material, class recording and homework video
- [x] **DOM-04**: Writing content types exist: writing homework, criterion with rubric-tier component, writing submission, and the writing AI settings single type
- [x] **DOM-05**: Online-test content types exist: test, question with option component, passage, attempt, answer, assignment and exam-attempt token
- [x] **DOM-06**: Practice, audit and people content types exist: question set, question set item, question attempt, event log, learner profile (1:1 with IdamBox User) and enrolment (D-16)
- [x] **DOM-07**: With `IDAMBOX_SEED_LMS` set, Strapi seeds Application `lms`, Student (birthright), Tutor, and the catalogue's 15 Functions and 38 FunctionAPIs
- [x] **DOM-08**: With `IDAMBOX_SEED_LMS` set, Strapi seeds LMS reference data, the KP catalogue, and the development people with fixed Keycloak subjects: two Students in different classes, a Tutor for one class, and one person who is both Tutor and CSRM Security Analyst (D-27)
- [x] **DOM-09**: The `lms-record-scope` policy limits Students to their own records and enrolled classes, limits Tutors to their linked classes, and strips `ai*`/`tutor*`/`finalScore` from unpublished submissions for Students, with unit tests
- [x] **DOM-10**: LMS indexes a known query needs are created by one idempotent Postgres-only bootstrap (skipped on SQLite), and LMS lifecycle logic lives in `src/lms/` services; ADR 0010 is Accepted (D-24)

### LMS API and contract

- [x] **API-01**: Every `/api/v1/lms/*` operation is in `docs/references/specification.json`, and a check fails when the catalogue and the spec drift apart
- [x] **API-02**: Students and Tutors can list and read classes, modules, announcements and materials only for classes they belong to
- [x] **API-03**: A Student can create, update and submit only their own writing submission; a Tutor can read and edit submissions in their classes; publish is the only operation that releases a mark, and a Student never receives `ai*`/`tutor*` fields before it (D-14)
- [x] **API-04**: A Student can start, save and submit an online-test attempt and read its result, graded by `@idambox/online-test-grading`, and never receives `isCorrect` before submitting
- [x] **API-05**: A Student can materialise and read practice sessions and record practice attempts with spaced repetition
- [x] **API-06**: A Student can read their own mastery, score trend and subject-level stats, and a Tutor can read test score stats and KP cohort for their classes
- [x] **API-07**: Anyone can submit a rate-limited public enrolment that creates a pending `lms-enrolment`, and approving it provisions an IdamBox User and learner profile (D-17, D-23)
- [x] **API-08**: Members of a class can download its private files, and recordings and homework videos play through a `VideoProvider` backed by Vimeo (D-19)
- [x] **API-09**: The authorization-matrix test covers every LMS operation × {Student, Tutor, the cross-application person, anonymous}

### LMS app shell

- [x] **SHELL-01**: `apps/lms` builds on Next 16.3.6 and React 19.2.4 with strict TypeScript, shadcn/ui, Vitest and Playwright on CSRM's configuration
- [x] **SHELL-02**: A user can sign in to IdamBox LMS with Keycloak through `packages/web-auth`, stays signed in across refresh, and development can use the development identity adapter
- [x] **SHELL-03**: IdamBox LMS renders in the `edbright` theme (Linotte font) by default and in `bproton` when `IDAMBOX_LMS_THEME=bproton`, checked for both themes
- [x] **SHELL-04**: Navigation is built from LMS effective access, Student menus show only to users with an enrolment (UX only, D-25), and the shell works at mobile and desktop widths
- [x] **SHELL-05**: The typed API client is generated from the shared spec (`api:generate`) and a check fails when it is stale (`api:check`)
- [x] **SHELL-06**: A user can view the dashboard, their profile (identity fields read-only), My Classes and a class's detail, rendered as Server Components
- [x] **SHELL-07**: The shell passes axe accessibility and responsive checks

### Student journeys

- [x] **STU-01**: A Student can list their writing homework and open a homework's detail
- [x] **STU-02**: A Student can write, save as draft and submit a writing submission
- [x] **STU-03**: A Student can view a submission's mark and feedback only after a Tutor publishes it
- [x] **STU-04**: A Student can take an assigned online test with a timer and autosave, and submit it
- [x] **STU-05**: A Student can view an online test's result and analysis after submitting
- [x] **STU-06**: A Student can run a practice session for a subject and record their answers
- [x] **STU-07**: A Student can view their progress, score trend and KP-mastery charts
- [x] **STU-08**: A Student can view a class's PDF materials, class recordings and homework videos
- [x] **STU-09**: A Student can read announcements targeted at their classes

### Tutor journeys and AI marking

- [ ] **TUT-01**: A Tutor can see the marking queue and counts of submissions to mark for their classes
- [ ] **TUT-02**: A Tutor can edit tutor feedback, corrections, rubric selection and final score in the submission workspace
- [ ] **TUT-03**: A Tutor can request AI feedback, which runs as a `writing-feedback` job on the platform runner through the CSRM provider layer (three parallel generators, zod-validated output, a deterministic provider in tests, eval fixtures from `writing-hw-prompts/`) and is advisory only (D-14)
- [ ] **TUT-04**: A Tutor can publish a submission's mark, the only release path, and reset a submission
- [ ] **TUT-05**: A Tutor can preview an online test and view its score stats and KP cohort for their classes

### Enrolment, exam links and admin authoring

- [ ] **ENR-01**: A visitor can submit an enrolment on the public enrolment page, choosing from public campuses and classes
- [ ] **ENR-02**: An administrator can approve a pending enrolment, which provisions the person as an IdamBox User who reaches Keycloak through ADR 0002
- [ ] **ENR-03**: A holder of an exam link can sit one test through `exam/[token]` with a Strapi-issued, single-test, short-lived exam-attempt token that is not a login session (D-17)
- [ ] **ENR-04**: When LMS is enabled, Strapi admin offers online-test authoring, DOCX import, OMR import, test assignments and the `math-markdown` custom field, and none of them are registered when LMS is disabled (D-18)
- [ ] **ENR-05**: LLM calls from the admin authoring extensions go through the CSRM provider layer with model settings from config

### Hardening and UAT

- [ ] **QA-01**: Playwright journeys pass: a Student completes homework, takes a test and sees a released mark; a Tutor AI-assists and publishes; the cross-application person cannot cross applications
- [ ] **QA-02**: Every LMS page passes an axe accessibility sweep
- [ ] **QA-03**: An LMS performance baseline is recorded using the CSRM Phase 8 method
- [ ] **QA-04**: A security review (`gsd-secure-phase`) of the LMS threat model closes with no open threats
- [ ] **QA-05**: The UI review, UAT (`gsd-verify-work`) and milestone audit pass

## v2 Requirements

Deferred to a later milestone. Tracked but not in the v1.0 roadmap.

### Data migration

- **MIG-01**: EdBright production data is migrated into the `lms-*` content types through an ETL (D-07)
- **MIG-02**: Existing Better Auth identities are re-linked to Keycloak subjects (D-07)

### Administration

- **ADM-01**: An administrator can impersonate a user through Keycloak with an audit trail (D-17)
- **ADM-02**: A Tutor can author online tests in the web app instead of Strapi admin (D-18)
- **ADM-03**: An LMS administrator role manages LMS records outside Strapi admin (D-26)

### Delivery

- **DEP-01**: IdamBox LMS has Dockerfiles, Terraform and a deployment pipeline
- **DEP-02**: REA captures EdBright journeys and compares them with IdamBox LMS as parity evidence (D-08, optional)

## Out of Scope

| Feature | Reason |
|---------|--------|
| Marketing pages (`/`, `/contact`, `/programs`) | Dropped; `/` sends visitors to sign-in or the dashboard (D-23) |
| Telegram alerts, GCP OpenTelemetry, Cloudflare R2 workers, Cloud Run job trigger, `@repo/ui` | No IdamBox use (D-19) |
| GCS media storage | Replaced by Strapi upload, local in development and S3 in production (D-19) |
| pg-boss | The platform job runner covers current volume; revisit only if volume needs it (ADR 0008) |
| Better Auth, Auth0, the static `STRAPI_API_TOKEN`, the 38 BFF handlers | Replaced by Keycloak and `packages/strapi-client` with the user's token (D-10, D-17) |
| Self-service sign-up | Disabled; enrolment approval provisions the account (D-17) |
| Unregistering LMS content types when LMS is disabled | Risks schema sync dropping tables; flags gate routes, seeding, workers and grants only (D-02) |
| The 43 source migrations and line-by-line test porting | Dropped or curated (D-20, D-24) |
| A local Strapi plugin for LMS | Backend code follows the CSRM `api/lms-*` + `src/lms/` convention (D-15) |

## Traceability

Which phases cover which requirements. Updated during roadmap creation.

| Requirement | Phase | Status |
|-------------|-------|--------|
| PLAT-01 | Phase 1 | Complete (01-01, 2026-10-21) |
| PLAT-02 | Phase 1 | Complete (01-03, 2026-10-21) |
| PLAT-03 | Phase 1 | Complete (01-04, 2026-10-21) |
| PLAT-04 | Phase 1 | Complete (01-05..01-05i, 2026-10-21) |
| PLAT-05 | Phase 1 | Complete (01-06, 2026-10-21) |
| PLAT-06 | Phase 1 | Complete (01-07, 01-07b, 2026-10-21; PostgreSQL proof 2026-10-22) |
| PLAT-07 | Phase 1 | Complete (01-08, 2026-10-21) |
| PLAT-08 | Phase 1 | Complete (01-09, 01-09b, 2026-10-22) |
| PLAT-09 | Phase 1 | Complete (01-10, 2026-10-22; route `GET /api/v1/me/access?application=` per record 6) |
| PLAT-10 | Phase 1 | Complete (01-11, 2026-10-22; ADR 0007 Accepted by operator decision A) |
| PKG-01 | Phase 2 | Complete (02-03, 02-09; package scripts at 3968dfb7, 2026-10-25) |
| PKG-02 | Phase 2 | Complete (02-04, 02-05, 2026-10-25) |
| PKG-03 | Phase 2 | Complete (02-06, 02-07, 2026-10-25) |
| PKG-04 | Phase 2 | Complete (02-08, 02-09; ADR 0009 Accepted with accepted visual and contrast exceptions, 2026-10-25) |
| PKG-05 | Phase 2 | Complete (02-10..02-12; ADR 0008 Accepted, 2026-10-25) |
| PKG-06 | Phase 2 | Complete (02-13, 02-14; ADR 0008 Accepted; dev reset 2026-10-25, 2026-10-25) |
| PKG-07 | Phase 2 | Complete (02-15, 2026-10-25) |
| PKG-08 | Phase 2 | Complete (02-16, 02-17; README under amendment 8, 2026-10-25) |
| DOM-01 | Phase 3 | Complete (03-16 gate with operator-accepted exceptions D1-D3, 2026-11-06) |
| DOM-02 | Phase 3 | Complete (03-16 gate with operator-accepted exceptions D1-D3, 2026-11-06) |
| DOM-03 | Phase 3 | Complete (03-16 gate with operator-accepted exceptions D1-D3, 2026-11-06) |
| DOM-04 | Phase 3 | Complete (03-16 gate with operator-accepted exceptions D1-D3, 2026-11-06) |
| DOM-05 | Phase 3 | Complete (03-16 gate with operator-accepted exceptions D1-D3, 2026-11-06) |
| DOM-06 | Phase 3 | Complete (03-16 gate with operator-accepted exceptions D1-D3, 2026-11-06) |
| DOM-07 | Phase 3 | Complete (03-16 gate with operator-accepted exceptions D1-D3, 2026-11-06) |
| DOM-08 | Phase 3 | Complete (03-16 gate with operator-accepted exceptions D1-D3, 2026-11-06) |
| DOM-09 | Phase 3 | Complete (03-16 gate with operator-accepted exceptions D1-D3, 2026-11-06) |
| DOM-10 | Phase 3 | Complete (03-16 gate with operator-accepted exceptions D1-D3, 2026-11-06) |
| API-01 | Phase 4 | Complete (04-17 standing gate, no waiver, 2026-11-09) |
| API-02 | Phase 4 | Complete (04-17 standing gate, no waiver, 2026-11-09) |
| API-03 | Phase 4 | Complete (04-17 standing gate, no waiver, 2026-11-09) |
| API-04 | Phase 4 | Complete (04-17 standing gate, no waiver, 2026-11-09) |
| API-05 | Phase 4 | Complete (04-17 standing gate, no waiver, 2026-11-09) |
| API-06 | Phase 4 | Complete (04-17 standing gate, no waiver, 2026-11-09) |
| API-07 | Phase 4 | Complete (04-17 standing gate, no waiver, 2026-11-09) |
| API-08 | Phase 4 | Complete (04-17 standing gate, no waiver, 2026-11-09) |
| API-09 | Phase 4 | Complete (04-17 standing gate, no waiver, 2026-11-09) |
| SHELL-01 | Phase 5 | Complete (2026-11-12) |
| SHELL-02 | Phase 5 | Complete (2026-11-12) |
| SHELL-03 | Phase 5 | Complete (2026-11-12) |
| SHELL-04 | Phase 5 | Complete (2026-11-12) |
| SHELL-05 | Phase 5 | Complete (2026-11-12) |
| SHELL-06 | Phase 5 | Complete (2026-11-12) |
| SHELL-07 | Phase 5 | Complete (2026-11-12) |
| STU-01 | Phase 6 | Complete |
| STU-02 | Phase 6 | Complete |
| STU-03 | Phase 6 | Complete |
| STU-04 | Phase 6 | Complete |
| STU-05 | Phase 6 | Complete |
| STU-06 | Phase 6 | Complete |
| STU-07 | Phase 6 | Complete |
| STU-08 | Phase 6 | Complete |
| STU-09 | Phase 6 | Complete |
| TUT-01 | Phase 7 | Implemented 2026-11-14; phase verification pending |
| TUT-02 | Phase 7 | Implemented 2026-11-14; phase verification pending |
| TUT-03 | Phase 7 | Implemented 2026-11-14; phase verification pending |
| TUT-04 | Phase 7 | Implemented 2026-11-14; phase verification pending |
| TUT-05 | Phase 7 | Implemented 2026-11-14; phase verification pending |
| ENR-01 | Phase 8 | Pending |
| ENR-02 | Phase 8 | Pending |
| ENR-03 | Phase 8 | Pending |
| ENR-04 | Phase 8 | Pending |
| ENR-05 | Phase 8 | Pending |
| QA-01 | Phase 9 | Pending |
| QA-02 | Phase 9 | Pending |
| QA-03 | Phase 9 | Pending |
| QA-04 | Phase 9 | Pending |
| QA-05 | Phase 9 | Pending |

**Coverage:**
- v1 requirements: 68 total
- Mapped to phases: 68
- Unmapped: 0 ✓

---
*Requirements defined: 2026-10-20*
*Last updated: 2026-10-20 after roadmap creation (68/68 v1 requirements mapped to Phases 1–9)*
