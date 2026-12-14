# Phase 19 validation (targeted, 2026-11-28)

Change set: `git diff --name-only a32e9ae0..HEAD` — backend (`src/api/lms-session`, `lms-attendance`, `lms-class` schema, `src/lms/model/timetable.ts`, `src/lms/timetable/*`, scope, record-scope policy projection map, catalogue and its counts, admin extensions, `src/index.ts` registration, UAT2 seed, `src/admin/*`), the shared specification, served-operations inventory, JDL, both generated declarations (LMS, CSRM), `scripts/lms` checker, and `apps/lms` (timetable feature, three pages, navigation, Homes, class page, auth returns, E2E).

| Area | Checks selected (why) | Result |
|---|---|---|
| Backend build | grading build, maintenance switch guard, `tsc`, tests `tsc` | pass |
| New backend modules | `lms-timetable-model`, `lms-timetable-endpoints`, `lms-timetable-admin`, `lms-uat2-term.unit`, `lms-uat-scenario` (unit, integration) | pass (SQLite) |
| Routes, policies, grants, catalogue | `lms-authorization-matrix` (four new rows, 17 actors each), `authorization-matrix` (CSRM), `authorization-matrix-provenance`, `lms-record-scope`, `lms-release-projection` | pass |
| Contract and served operations | checker `--contract` and `--complete`, checker tests (118), `lms-endpoints-contract`, `lms-transport-contract` (after commit), `served-operations`, `contract-catalogue`, `catalogue-reseed` | pass except three pre-existing (below) |
| Datamodel and seeds | `lms-domain-model`, `lms-domain-boot`, `lms-domain-seeds`, `lms-schema-sync-probe`, `lms-admin-extensions`, `seed-plan` | pass |
| CSRM | `pnpm --dir apps/csrm api:check` (clean), `typecheck` | pass |
| LMS | `typecheck`, `lint` (semantic styles 0 violations), whole unit suite, `api:check` | pass (1,780 unit; plus auth return tests) |
| LMS E2E (edbright) | `timetable.spec.ts` (both projects), `navigation-polish`, `phase18-student-home`, `role-correct-journeys`, `tutor-workspace`, `dashboard-lists` | 15 passed / 3 skipped; 58 passed / 8 skipped |
| LMS E2E (bproton) | `timetable.spec.ts` | 15 passed / 3 skipped |
| Admin bundle | `strapi build` | pass |
| Browser evidence | screenshots at 375 and 1440 (`evidence/`), no console errors | pass |

Skips: the screenshot test runs only with an evidence directory (run separately: 2 passed); the roll timing is a phone-only test (desktop skip by design).

**Pre-existing failures (unchanged by this phase, as recorded at Phase 17):** `catalogue-reseed` `/me/access` duplicate row; `served-operations` IAM Function assertion (local `.env` seeds LMS); `contract-catalogue` IAM additive path list.

**Not run:** PostgreSQL cases (no disposable PostgreSQL gate on this host; skipped, not passed), a real-Strapi browser journey (Strapi admin generate and change, then the LMS against the seeded UAT2 term), the CSRM Phase 8 performance spec (no change on a measured CSRM path: new LMS routes and LMS-gated admin registration only). **Not run in full:** backend suite, CSRM E2E suite, whole LMS E2E suite.
