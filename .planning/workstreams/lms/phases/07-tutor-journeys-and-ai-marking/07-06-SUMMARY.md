---
phase: 07-tutor-journeys-and-ai-marking
plan: "06"
workstream: lms
status: complete-local-preparation
requirements: [TUT-03]
tasks_completed: 2
commits: []
---

# Plan 07-06 execution summary

Completed both tasks of 07-06 only: strict local advisory-output validation, 24 synthetic evaluation cases, versioned prompt preparation and 70 enumerated variants. This is offline preparation evidence; it does not complete TUT-03's runtime acceptance, approve contracts or establish live teaching quality.

## Delivered

- **Task 1:** Existing LMS zod validates strict bounded feedback/correction/rubric objects and a complete three-output bundle. Exact criterion IDs appear once, points belong to each criterion's exact allowed safe-integer tiers, zero survives, duplicate titles retain distinct identity, and all possible totals must be safe. Transport-schema derivation checks preserve strict object/array/text bounds; dynamic membership and non-blank rules remain local checks.
- **Task 1 corpus:** 16 narrative/persuasive × year 3/6/8/10 × developing/strong cases, plus essay intent, duplicate titles, all-zero, mixed-zero, privilege injection, role/delimiter/HTML/Unicode input, whitespace refusal and exact input-bound cases. Every case records exact synthetic context, all three source filenames/SHA-256 digests, prompt/schema versions, three scripted outputs or refusal, hard assertions, seven semantic dimensions with evidence/alternatives, and pending Tutor review.
- **Task 2:** Pure deterministic prompt preparation preserves Australian English, genre and distinct source year bands. It replaces source text/title rubric directives with strict ID-based JSON. Supported trusted metadata resolves once; student/name placeholders are removed; unknown/malformed placeholders, missing context and over-budget assembly refuse. Task/criterion braces stay literal data and studentWork is exact JSON-escaped data. No source runtime, settings seeding, shared provider import or generation service was added.
- **Task 2 variants:** Strict output/configuration/boundary/failure variants execute through the real local validators. Scripted status failures include refusal, truncation despite parseable JSON, auth/rate/timeout, cancellation, late settlement and missing/failed generators. The response-size test uses valid JSON with excess trailing whitespace to distinguish byte-budget enforcement from JSON rejection.

## Exact authored paths

These are the eight `files_modified` paths from 07-06, plus this summary:

1. `apps/lms/src/features/marking/feedback-output-schema.ts`
2. `apps/lms/src/features/marking/feedback-output-schema.test.ts`
3. `apps/lms/src/features/marking/feedback-evaluation.test.ts`
4. `apps/backend/tests/fixtures/lms-writing-feedback/cases.json`
5. `apps/backend/tests/fixtures/lms-writing-feedback/README.md`
6. `apps/lms/src/features/marking/feedback-prompt-contract.ts`
7. `apps/lms/src/features/marking/feedback-prompt-contract.test.ts`
8. `apps/backend/tests/fixtures/lms-writing-feedback/variants.json`
9. `.planning/workstreams/lms/phases/07-tutor-journeys-and-ai-marking/07-06-SUMMARY.md`

Concurrent navigation/queue/auth/browser files and another plan's summary were present during verification; they were not authored, reverted or otherwise modified by this execution. Application-wide check results describe the checkout as observed at execution, not an isolated revision.

## Reached paths and test selection

| Paths | Why selected |
| --- | --- |
| The five LMS `feedback-*` source/test files above | Direct schema, prompt assembly and corpus consumers; three focused Vitest files |
| The three backend fixture files above | Data/documentation only, consumed by LMS tests; JSON parsing and corpus assertions, no backend source/runtime reach |
| `apps/lms/package.json`, `apps/lms/tsconfig.json`, `apps/lms/vitest.config.ts`, `apps/lms/src/lib/testing/setup.ts` | Existing dependency/strict compilation/test harness, read unchanged |
| `scripts/lms/check-semantic-styles.mjs`, `packages/eslint-config/semantic-styles.mjs` | Existing whole-application semantic-style guard, run unchanged through LMS lint |
| `apps/csrm/src/lib/api/transport/server-client.test.ts`, `apps/csrm/src/lib/api/transport/server-client-oidc.test.ts` | Explicit unchanged CSRM caller-token/private-transport standing selection in 07-06 |
| `$LMS_SOURCE/writing-hw-prompts/feedbackPrompt.txt`, `correctionPrompt.txt`, `rubricPrompt.txt` | Only source files read, read-only teaching-intent and digest provenance; no runtime dependency |

No backend source, route, grant, API contract, shared package, runner, provider, measured performance path or production UI changed. Backend builds/tests, authorization matrices, API regeneration and performance tests have no additional reach from this plan's data-only backend fixtures. No dependency installation was needed.

## Verification evidence

Commands ran from the repository root with installed dependencies. Counts below are actual collected tests, with zero skips on successful selections.

| Command | Actual result |
| --- | --- |
| `pnpm --dir apps/lms exec vitest run src/features/marking/feedback-output-schema.test.ts src/features/marking/feedback-prompt-contract.test.ts` before implementation | Expected red: 2 failed suites, 0 collected tests because modules/imports were not yet available; also revealed an incorrect fixture relative path, corrected |
| `pnpm --dir apps/lms exec vitest run src/features/marking/feedback-output-schema.test.ts src/features/marking/feedback-prompt-contract.test.ts src/features/marking/feedback-evaluation.test.ts` initial implementation | 112 passed, 1 failed of 113; coverage assertion used `config-unsafe-total` instead of fixture ID `unsafe-total`, corrected |
| Same three-file command after correction and variant expansion | 3 files, 128 tests passed, 0 failed/skipped; 2.49 s |
| `pnpm --dir apps/lms exec vitest run src/features/marking/feedback-evaluation.test.ts` after mutation-harness hardening and synthetic level-path alignment | 1 file, 96 tests passed, 0 failed/skipped; 2.80 s |
| `pnpm --dir apps/lms exec vitest run src/features/marking/feedback-output-schema.test.ts src/features/marking/feedback-evaluation.test.ts` after exact-boundary and byte-budget test improvements | 2 files, 120 tests passed, 0 failed/skipped; 1.40 s |
| `pnpm --dir apps/lms typecheck` | Passed, exit 0; also repeated successfully after evaluator changes |
| `pnpm --dir apps/lms lint` | Passed, exit 0; final run includes strict compilation and semantic-style scan with zero violations |
| `pnpm --dir apps/csrm typecheck` | Passed, exit 0 |
| `pnpm --dir apps/csrm exec vitest run src/lib/api/transport/server-client.test.ts src/lib/api/transport/server-client-oidc.test.ts` | 2 unchanged files, 98 tests passed, 0 failed/skipped; 3.00 s |
| Python standard-library JSON parsing and entry counts | Both final JSON files valid: 24 cases, 70 variants |
| Scoped trailing-whitespace check; `git diff --check` | Passed; eight authored implementation/fixture files checked explicitly because new files are untracked |
| `shasum -a 256` over the three source prompt files | Digests recorded in every case and fixture README; source opened read-only |

Final unique focused LMS coverage is **129 passing tests**: 24 output-schema, 9 prompt-contract and 96 evaluation tests. The last subset rerun was 120 tests; the unchanged 9 prompt tests previously passed. Repeated executions are not summed as distinct coverage. The 98 unchanged CSRM tests are separate from LMS coverage. No full application/backend/browser suite ran.

## Unattended decisions and deviations

- Executed inline and restricted to the explicitly selected plan. The user's unattended, file-scope, no-commit and no-tracking-update instructions override phase-wide dispatch/completion defaults. No other plan was started; STATE.md, ROADMAP.md and REQUIREMENTS.md were not updated. No commit, push, install or worktree action occurred.
- Version-one local limits use AI-SPEC's conservative defaults. Integer years 1–12 and at most 100 tiers per criterion are explicit fail-closed local admission choices, documented in the fixture README; they do not narrow submission APIs or approve later backend/provider configuration. Character bounds use UTF-16 string length; raw response size uses UTF-8 bytes. No silent truncation occurs.
- Used an evaluator-only scripted completion envelope to exercise refusal/truncation/failure variants. Unknown remote capability input is rejected by the strict local input schema. Neither behavior claims a provider/HTTP/configuration contract, actual cancellation, promise orchestration or persistence fencing.
- Transport JSON schemas are derived from the same zod shapes in tests. No shared provider/config code or backend zod import was introduced. The later backend dependency/provenance gate remains outstanding.
- Corrected the fixture import path and one coverage assertion ID during the red/green cycle. Expanded variants from 55 to 70 during review to cover malformed braces, combined prompt budgets and further strict context/output boundaries.
- Runtime/security/browser scenarios remain with their owning later plans; pure preparation cannot supply that evidence. No manual approval or live-quality result was inferred from successful deterministic checks.

## Not run here

The sandbox cannot reach the network or bind sockets. No Playwright, Strapi, HTTP, database, provider, media, mail or storage commands ran. Plan 07-06 selects no backend runtime tests or new screen journey. Its phase-once unchanged CSRM app-shell browser gate belongs to **07-17**, and remains pending on the host:

```sh
pnpm --dir apps/csrm exec playwright test e2e/app-shell.spec.ts
```

This host command is listed for handoff only and was not started. Broader Tutor/Student real-Strapi, parallelism, provider transport, cancellation, reset/publish/revocation/lease races, performance and both-theme browser checks remain with their separately scoped approved plans, using their exact selections and prerequisites. Full suites were not run. No pending host scenario counts as a pass for this plan.

## Remaining evidence limits

All 24 semantic review records remain pending, with no named reviewer. Scripted outputs and relative developing/strong labels are provisional educational examples. No live provider, curriculum certification, score calibration/fairness, real injection resistance, latency/cost/reliability, privacy/release correctness or concurrent worker completion claim is made. TUT-03 still requires approved integration, real runtime/security evidence and Tutor-reviewed semantic evaluation. The source checkout was never written.
