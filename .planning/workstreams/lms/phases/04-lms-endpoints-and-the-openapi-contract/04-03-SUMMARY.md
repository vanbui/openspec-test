# 04-03 summary: serve own profile and scoped classes and modules

**Status: COMPLETE 2026-11-06.** Tasks 1-4 are committed with progress observations 5-8. Task 4 was added by amendment 2 (operator option A, approved at `b1bc289a`, recorded in `184a068c`). The once-per-plan backend suite re-run is green.

| Task | Commit | Observation | Targeted checks |
|---|---|---|---|
| 1. Exact reviewed-route allowlists in the model, boot and reference tests; disposable HTTP runtime | see manifest seq 5 | 5 | 63 pass, 3 PostgreSQL-gated skipped |
| 2. Serve GET/PUT `/me/profile`, `/classes(/{classId})`, `/modules(/{moduleId})` | see manifest seq 6 | 6 | 7/7 academic HTTP tests |
| 3. Deeper projection and scope coverage; served-operations inventory | see manifest seq 7 | 7 | 45/45 academic, scope and projection tests; 13/13 served-operations tests |
| 4. (amendment 2) LMS operations kept in their own `lms` section of the served-operations inventory | `4b3a8d8c` | 8 | 253/253 across served-operations, authorization matrix, transport identity and academic tests; CSRM matrix test, fixture and transport test unchanged |

Orchestrator fixes during review:

- The development seed writes the fixed D-27 subjects only while the development identity bridge is on, and the HTTP runtime keeps the bridge off. The runtime now links each subject in its own disposable database (`subjectFor`).
- The router adds positional captures (`"0"`) to `ctx.params`, which the strict validator refused with 400. The academic handler drops numeric keys before validation.
- The HTTP test's database label was not snake case.

## Once-per-plan backend suite: FAIL

`pnpm --dir apps/backend test` at `f444609c` (macOS): 3,738 tests, 3,700 pass, **2 fail**, 36 skipped, 5,018 s.

1. `authorization-matrix.integration.test.ts`, "every served operation has exactly one matrix row…": `MATRIX_ROW_MISSING` for the six served LMS operations. The CSRM matrix takes its completeness set from `docs/references/served-operations.json`, which since amendment 1 lists LMS routes in `served`.
2. `lms-transport-identity.unit.test.ts`, "register selects the named content-API strategy…": pins 132 served human routes; the inventory now has 138.

Both recur with every route-serving plan. Neither file is in any plan's coverage, and the standing gate requires the CSRM authorization-matrix test unchanged. The CSRM unit tests that read the inventory (`contract-operation-chain.test.ts`, `strapi-capabilities.test.ts`) still pass, 32/32.

## Backend suite re-run after amendment 2: PASS

`pnpm --dir apps/backend test` at `4c1b3233` (macOS): 3,739 tests, 3,703 pass, **0 fail**, 36 skipped (PostgreSQL-gated and POSIX-only), 5,634 s. The CSRM authorization matrix passes unchanged. The pre-Phase-4 arrays of `docs/references/served-operations.json` equal their baseline; the `lms` section lists 6 served and 39 pending operations.
