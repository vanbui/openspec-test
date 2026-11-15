# IdamBox LMS: milestone v1.0 phases

Input for `/gsd-new-project --ws lms` (the roadmapper). Each phase ends with the **standing gate** in addition to its own exit criteria. "Plans" is the planning estimate used in [RUNBOOK.md](RUNBOOK.md).

**Standing gate (every phase, D-21):**

The gate names what a phase must not break. From 2026-11-11 it is checked with targeted validation (`SingleAgentPrompt.md`, "Validation scope"): the tests the phase's changes reach, not every suite in full. The full backend suite, the full CSRM E2E suite and the full performance spec run once at the milestone's close (Phase 9), or when the operator asks.

- The backend tests the phase's changes reach pass, including CSRM's authorization-matrix test whenever routes, policies, grants, the role-function catalogue or a content type's permissions change.
- `apps/csrm` passes its typecheck, and the unit tests and E2E specs covering what the phase's changes reach in CSRM pass unchanged.
- Any phase that changes shared backend code on a path the CSRM Phase 8 performance spec measures re-runs that spec with no budget breach.
- Any content-type or shared-contract change has a `docs/contract-gaps/` record naming `csrm` and `lms`, approved at a checkpoint.

```
P1 ──► P2 ──► P5 ──► P6 ──► P7 ──► P8 ──► P9
  └──► P3 ──► P4 ──┘ (P3/P4 may overlap P2)
```

## Phase 1: Platform authorization and the go/no-go gate (about 10 plans)

**Goal:** a second application's grants cost CSRM nothing, and the go/no-go is decided on measurement.

1. **Benchmark first.** Seed a synthetic catalogue (50 extra content types, 500 FunctionAPIs, a user holding roles in two applications). Record boot time, admin build time, memory, and the p50/p95 of `loadEffectiveGrants` and of three CSRM API calls. Re-run the Phase 8 web baseline. Write `docs/performance/lms-go-no-go.md`. **Stop for a go/no-go checkpoint.**
2. Confirm what Strapi 5.51 schema sync does to the tables of a content type that is no longer registered (D-02, D-15). Record the finding in the ADR 0007 notes.
3. Normalise the flags: `IDAMBOX_APP_<APP>_ENABLED`, `csrmAppIsEnabled` as an alias, and a generic `global::idambox-app-enabled` policy with `{ application }` config.
4. Add `Role.application` and `Role.birthright` (contract gap, JDL change), plus the one-birthright-per-application lifecycle check. Migrate Requestor to `birthright: true, application: csrm`.
5. Make grant loading app-scoped: `loadEffectiveGrants(strapi, identity, applicationSlug)` populates only Functions whose `application.slug` matches, plus that application's birthright role.
6. Add the grant cache: LRU with a 60 s TTL, memoisation within a request, lifecycle invalidation, and a `grantsGeneration` counter bumped by account disable.
7. Split the policy: a `global::idambox-function-api` grant gate plus `csrm-record-scope`. CSRM routes keep their behaviour, proven by the authorization matrix.
8. Accept several token audiences (`KEYCLOAK_TOKEN_CLIENT_IDS`), map `azp` to an application, and refuse calls across applications. Add the `idambox-lms` client to `docker/keycloak/import/idambox-realm.json`.
9. Make `current_user/effective_access` application-aware (`?application=lms`).
10. Re-measure against step 1. **Exit:** no CSRM budget breach, and fewer grant-loading round trips per call than at step 1.

**ADR:** 0007 → Accepted.

## Phase 2: Shared platform packages and the job runner (about 9 plans)

1. Add `packages/*` to `pnpm-workspace.yaml` and set up the shared tsconfig and eslint for packages.
2. `packages/web-auth`: extract Auth.js with Keycloak, session refresh and the `proxy.ts` helpers from `apps/csrm/src/lib/auth`. CSRM consumes the package.
3. `packages/strapi-client`: extract `apps/csrm/src/lib/api/transport` (server-only openapi-fetch, token forwarding). It is parameterised by the generated schema per application. CSRM consumes the package.
4. `packages/design-tokens`: semantic token CSS for the `bproton` theme (CSRM's current values) and the `edbright` theme (from `$LMS_SOURCE/apps/web/src/app/globals.css`), the `data-theme` switch, and a lint rule that bans raw palette classes and hex values. CSRM consumes the package and its visual output is unchanged (screenshot diff).
5. Platform job runner: an `idambox-job` content type plus a worker library (lease, attempts, backoff, dead-letter, dedupe key, per-type handlers, gated by application flag).
6. Move Keycloak sync from `keycloak-sync-outbox` onto the job runner, keeping its tests.
7. Platform mailer: extract the existing mail sending into one service with a Resend-compatible provider.
8. Private-file delivery: generalise the CSRM attachment storage (`register-attachment-storage`) so another application can use local or S3 storage.
9. Bring the CSRM gates back to green.

**ADRs:** 0008 and 0009 → Accepted.

## Phase 3: LMS domain model (about 10 plans)

1. Merge `lms-datamodel.draft.jdl` into `docs/references/idambox-datamodel.jdl`, and write the contract-gap record.
2. Content types, academic structure: academic period, subject, level, subject-level, strand, knowledge point, campus, class (students and tutors), module.
3. Content types, content: announcement, material, class recording, homework video.
4. Content types, writing: writing homework, criterion, rubric-tier component, writing submission, writing AI settings single type.
5. Content types, online tests: test, question, passage, option component, attempt, answer, assignment, exam-attempt token.
6. Content types, practice and audit: question set, question set item, question attempt, event log, learner profile, enrolment.
7. Move the `idambox-lms-role-function-api-catalogue.draft.json` catalogue into `apps/backend/src/bootstrap/`, seeding Application `lms`, Student (birthright) and Tutor behind `IDAMBOX_SEED_LMS`.
8. Reference-data and KP catalogue seed, plus the development people (D-27) and fixed Keycloak subjects.
9. `lms-record-scope` policy: class membership, ownership, and the released-fields filter. Unit tests for it.
10. The index bootstrap (Postgres only, D-24), and lifecycles moved into `src/lms/` services.

**ADR:** 0010 → Accepted.

## Phase 4: LMS endpoints and the OpenAPI contract (about 9 plans)

1. Add the `/api/v1/lms/*` operations from [SOURCE-INVENTORY.md](SOURCE-INVENTORY.md) to `docs/references/specification.json`, with a check for drift between catalogue and spec.
2. Classes, modules, announcements and materials reads, with record scope.
3. Writing homework and submissions: student draft and submit, Tutor read and edit, and `publish` as the only release.
4. Online-test attempts: start, save, submit, result, using `@idambox/online-test-grading`. Students never receive `isCorrect` before submitting.
5. Practice: materialise, practice reads and attempts (spaced repetition).
6. Progress: mastery, KP cohort, score trend, subject-level stats. Port the aggregation and add indexes.
7. Public enrolment (rate-limited) and approval provisioning an IdamBox User.
8. Private file delivery and the `VideoProvider` (Vimeo).
9. Authorization-matrix rows for every LMS operation × {Student, Tutor, the cross-application person, anonymous}.

## Phase 5: `apps/lms` shell (about 7 plans)

1. Scaffold `apps/lms` on Next 16.3.6 and React 19.2.4 with strict TypeScript, shadcn/ui, Vitest and Playwright (CSRM's configuration).
2. Keycloak sign-in through `packages/web-auth`, the development identity adapter, and the `proxy.ts` refresh.
3. Theme from `packages/design-tokens` (`IDAMBOX_LMS_THEME`), the Linotte font, and a check that both themes render.
4. App shell: navigation from LMS effective access, Student menus only for enrolled users (D-25), mobile and desktop layouts.
5. Generate the typed client from the spec (`api:generate` and `api:check`).
6. Dashboard, profile, My Classes and class detail as RSC.
7. Accessibility (axe) and responsive checks on the shell.

## Phase 6: Student journeys (about 14 plans)

Homework list and detail, writing editor, submit flow, viewing released marks, the online-test player (timer, autosave, submit, result, analysis), practice sessions, progress and KP-mastery charts, the PDF material viewer, the recording viewer, and announcements. Domain tests are ported per journey (D-20).

## Phase 7: Tutor journeys and AI marking (about 10 plans)

The marking queue and counts, the submission workspace, and AI-assist with a `writing-feedback` job on the platform runner using the CSRM provider layer: three parallel generators, zod-validated output, and a deterministic provider for tests. Also: editing tutor feedback and corrections, the rubric selection, `finalScore`, publish (the server-side release gate) and reset. Online-test score stats and the KP cohort. AI eval fixtures are ported from `writing-hw-prompts/`.

## Phase 8: Enrolment, exam links and admin authoring (about 9 plans)

The public enrolment page, the approval workflow, exam-attempt tokens and the `exam/[token]` page, and the Strapi admin extensions (online-test authoring, DOCX import, OMR import, test assignments, the `math-markdown` custom field) registered only when LMS is enabled, with their LLM calls going through the provider layer.

## Phase 9: Hardening and UAT (about 8 plans)

Playwright journeys (a Student completes homework, takes a test and sees a released mark; a Tutor AI-assists and publishes; cross-application isolation), the axe sweep, the LMS performance baseline (Phase 8 method), the security review (`gsd-secure-phase`), the UI review, UAT (`gsd-verify-work`) and the milestone audit.

**Total: about 86 plans (range 75–110).**

## Backlog (not v1.0)

- ETL of EdBright data and re-linking identities to Keycloak (D-07).
- Keycloak impersonation with an audit trail (D-17).
- Tutor web authoring to replace the Strapi admin pages (D-18).
- An LMS administrator role (D-26).
- Dockerfiles, Terraform and deployment.
