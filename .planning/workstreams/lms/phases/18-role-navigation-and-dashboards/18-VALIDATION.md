# Phase 18 — Validation strategy

Targeted validation per `SingleAgentPrompt.md`, "Validation scope". The phase changes `apps/lms` only (P18-01).

| Changed area | Checks selected | Why |
|---|---|---|
| `apps/lms` (any file) | `pnpm --dir apps/lms typecheck` and `lint` (whole package) | Cheap; never narrowed |
| `src/features/access`, `src/components/shell` | `navigation.test.ts`, shell unit tests; E2E specs that assert navigation labels or the account menu (listed in 18-01) | The shell renders on every page, but only these specs assert what it shows |
| `src/features/dashboard`, `src/features/classes` | Related unit tests; `dashboard-lists.spec.ts`, `phase18-student-home.spec.ts`, class list specs | Student Home and My classes |
| `src/features/work`, `/results` | Results model test; `phase18-results.spec.ts`; `route-inventory.test.ts` | New page |
| `src/features/tutor`, Tutor Home, `/students`, `/teaching/tests` | Roster model test; `phase18-tutor-home.spec.ts`, `phase18-tutor-pages.spec.ts`, `tutor-accessibility.spec.ts`; `route-inventory.test.ts` | New Tutor reads composition and pages |
| Every touched route | axe and overflow at 320, 375, 768, 1440 in `edbright` and `bproton` | Standing rules |

Not run, because the change set reaches none of them: backend tests, the authorization matrix, served operations, CSRM typecheck/unit/E2E/api:check, the CSRM Phase 8 performance spec, the whole LMS E2E suite.

The phase-end union runs once against the final commit (18-05).
