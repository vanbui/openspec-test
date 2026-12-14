# Phase 20 validation (targeted)

Rules: `SingleAgentPrompt.md`, "Validation scope". Nothing here is a full-suite pass.

## Change set

`git diff --name-only 2dc8627a~1..HEAD` plus the working tree at the phase commit. Areas:

- `apps/backend`: three content types and seven enrolment fields (20-01); routes, controllers and services under `src/lms/family/` and `src/api/lms-guardian-link/`; the family enrolment route and service; approval; `lms-record-scope` branch selection, scope descriptors, membership and predicates; the writing-feedback coordination lock, intent and Tutor read; the Tutor Student page; the public body middleware; the LMS catalogue and its seed validation; development and UAT2 seeds; fixture subjects; LMS admin actions and routes; the retention job; boot wiring in `src/index.ts`.
- Shared contract: `docs/references/specification.json` (nine operations, eight schemas, optional `aiConsent`), `docs/references/served-operations.json`, `scripts/lms/phase20-contract.mjs` and the checker.
- Generated clients: `apps/lms` and `apps/csrm` (`schema.d.ts`, additions only).
- `apps/lms`: navigation, Home, family pages, consent form, family enrolment form, privacy page, marking workspace note, chooser personas, return-to rules, unit tests, E2E fixtures and `e2e/family.spec.ts`.
- `packages/eslint-config/semantic-styles.mjs`: one LMS owner entry.
- `docker/keycloak/import/idambox-realm.json`: five development users.
- Docs: JDL (both files), `docs/privacy/lms-retention.md`, contract-gap records, planning.

## Checks selected and why

| Area | Checks |
|---|---|
| Content types, model rules | `lms-family-model.integration`, `lms-domain-model.unit`, `lms-domain-boot.integration` |
| Routes, policy, grants, catalogue | `lms-record-scope.unit`, `lms-record-scope.integration`, `lms-authorization-matrix.integration` (whole file: branch selection reaches every LMS operation), `lms-endpoints-contract.integration`, `served-operations.integration`, `lms-domain-seeds.integration`, checker `--complete` and its tests |
| Family operations | `lms-family-endpoints.integration`, `lms-family-enrolment.integration` |
| Enrolment and approval | `lms-endpoints-enrolment.integration`, `lms-endpoints-public.integration`, `lms-endpoints-approval.integration` |
| Admin, retention | `lms-family-admin.integration`, `lms-admin-extensions.integration` |
| Writing feedback (consent check in the shared lock) | `lms-writing-feedback-*` (request, coordination, completion, handler, races, boot, intent, eval-free units), `lms-endpoints-writing-tutor/student`, `lms-uat-scenario`, `lms-endpoints-concurrency`, `lms-endpoints-academic`, `lms-tutor-workspace` |
| Timetable (shared attendance helper) | `lms-timetable-endpoints.integration` |
| Seeds | `lms-uat2-term.unit`, `lms-domain-seeds.integration` |
| Contract | `pnpm --dir apps/lms api:check`, `pnpm --dir apps/csrm api:check` |
| `apps/lms` | typecheck, lint, `vitest related` on the changed files, `e2e/family.spec.ts` in both themes, reached specs |
| CSRM | lint (the shared style package changed), `api:check`, typecheck; no CSRM code or endpoint it reads changed, so no CSRM unit or E2E run; the CSRM Phase 8 performance spec measures no path this phase changed (CSRM authorization and grant loading are untouched; `lms-record-scope` runs only on LMS routes) |

## Results

| Check | Result |
|---|---|
| Checker `--complete`; checker tests | verified; 118/118 |
| Backend selection A (19 files, 2026-11-28) | 1,140 passed, 14 failed, 14 skipped. Failures: pinned counts in `lms-domain-boot`, `lms-domain-seeds`, `lms-endpoints-contract`, `lms-uat2-term` and one fixture in `lms-family-admin` (all fixed in tests and rerun below); `served-operations` IAM seed assertion (pre-existing, unchanged since Phase 15). Skips: PostgreSQL variants. Authorization matrix, record scope, family endpoints and enrolment, approval, public, timetable: passed |
| Backend rerun of the fixed files plus selection B (writing feedback and reached endpoint files) | see "Backend rerun" below |
| `apps/lms` typecheck, lint, e2e typecheck | clean |
| `vitest related` (changed files) | 1,170 passed, 1 failed then fixed (Home role shape); family, navigation and chooser tests 94/94 |
| `apps/lms` and `apps/csrm` `api:check` / CSRM typecheck and lint | LMS clean; CSRM typecheck and lint clean; CSRM `api:check` after the commit (it diffs against HEAD) |
| E2E EdBright | `family.spec` 10/10; `enrol.spec` 18/18; timetable, navigation-polish, phase18-student-home, tutor-marking 111 passed, 17 project-scoped skips, 4 failed: `tutor-marking.spec.ts:368` (pre-existing since Phase 17) and `tutor-marking.spec.ts:153` (looks for a Home "To mark" heading removed in Phase 18; pre-existing, Phase 20 does not change the Tutor Home) |
| E2E BProton | family, timetable, navigation-polish, phase18-student-home 43 passed, 7 project-scoped skips; `enrol.spec` 18/18 |

### Backend rerun

Fixed files plus selection B (22 files): 271 passed, 2 failed, 13 skipped (PostgreSQL). The two failures were one `lms-family-admin` case reading the seed's earlier link event; fixed and rerun with `lms-transport-contract.unit` (after the commit, which it reads): 15/15. Writing feedback (request, coordination, completion, handler, races, boot and the units), Tutor and Student writing endpoints, UAT scenario, concurrency, academic, Tutor workspace, domain boot, seeds, endpoints contract, UAT2 term and family endpoints all passed.

## Not run in full

The backend suite, CSRM unit and E2E suites, the whole LMS unit and E2E suites, the LMS and CSRM performance specs, PostgreSQL variants (no disposable PostgreSQL gate on this host), a real-Strapi browser journey.
