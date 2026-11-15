---
phase: 07-tutor-journeys-and-ai-marking
plan: "10"
workstream: lms
status: complete
requirements: [TUT-03]
tasks_completed: 3
commits: [a34aa80e]
---

# Plan 07-10 execution summary

The backend now owns its validator dependency and the pure writing-feedback preparation: strict output schemas, canonical context parsing with an input identity, and the three adapted prompts. Nothing is persisted, no provider or runner is touched and no request path is activated. TUT-03 stays Pending until the request, runner and completion plans and 07-17's real-Strapi proof.

## Delivered

- **Task 1 (host).** Provenance check recorded in `docs/migration/lms/WRITING-VALIDATION-DEPENDENCY.md`: official package `zod`, author's repository, published 2026-05-04, about 453M weekly downloads, no install-time scripts, integrity identical to the existing lock entry. Disposition **OK**, so no operator checkpoint was needed. Installed with `pnpm --dir apps/backend add zod@4.4.3 --save-exact`, then `pnpm install --frozen-lockfile` (up to date). The lock gains only the backend importer entry. The plan's resolution check passes.
- **Task 2: `feedback-schemas.ts`.** Strict feedback, correction and rubric objects; criteria and limits are arguments. Limits may be lowered but never raised above the version-one ceilings. Rubric rows must name every criterion once with an exact supplied tier; zero is valid and the total must be safe. Transport JSON schemas are derived from the same zod shapes (`additionalProperties: false`, identical bounds); non-blank, membership and total rules stay with the zod parse. The scripted completion envelope is an evaluation convention only, not a provider contract.
- **Task 3: `feedback-context.ts` and `feedback-prompts.ts`.** A caller-supplied read adapter returns the stored submission chain and the writing settings. Preparation requires a SUBMITTED, unreleased submission; resolves the year only through writingHomework → module → lmsClass → subjectLevel → level.value (integer 1–12); accepts only the stored words narrative, persuasive or essay, case-normalised; refuses any prompt image (G7-12); and refuses blank or missing essay, task, criteria or templates, unknown or malformed placeholders and over-budget input, without truncating. Criteria are ordered by document ID and tiers by points. The essay appears only in the JSON user data. The result is deeply frozen and carries a SHA-256 input identity over the essay, task, writing type, year path, criteria, templates, prompt and schema versions and the configuration digest. Reviewed Tutor fields, timestamps, people and stored order cannot change it.

## Decisions

- The year path in identity is the chain of stored document IDs (`writingHomework:…/module:…/lmsClass:…/subjectLevel:…/level:…`). It is validated context and identity, never prompt text.
- The configuration digest is an explicit argument (64 hex characters), because the configuration module arrives in 07-11. A malformed digest refuses.
- Criterion names map to labels and tier descriptions to descriptors; the criterion's own description is not a generation input in version one, matching the 07-06 corpus shape.
- Refusals carry a fixed code (`missing-context`, `not-eligible`, `image-dependent`, `unsupported-writing-type`, `invalid-level`, `invalid-criteria`, `invalid-template`, `over-budget`) for the request plan to map. No input text appears in an error.

## Changed paths

`apps/backend/package.json`, `pnpm-lock.yaml`, `docs/migration/lms/WRITING-VALIDATION-DEPENDENCY.md`, `apps/backend/src/lms/writing/feedback-schemas.ts`, `feedback-context.ts`, `feedback-prompts.ts`, and `apps/backend/tests/lms-writing-feedback-{schema,eval,context,prompts}.unit.test.ts`. Exactly the plan's `files_modified`.

## Validation (targeted, on the macOS host, 2026-11-14)

| Check | Result |
| --- | --- |
| `grading:build`, maintenance-switch refusal, source `tsc`, tests `tsc` | Pass |
| `node --test` over the four new unit files plus `lms-domain-writing.unit.test.js` | 128 tests, 128 passed, 0 skipped (all 24 cases and 70 variants run through the backend validators) |
| LMS 07-06 corpus tests (share the fixtures, unchanged) | 129 passed |
| `pnpm --dir apps/csrm typecheck`; CSRM transport tests | Pass; 98 passed |

Selection reasons: the change set is new pure backend modules, their tests and one dependency, so the selection is those tests plus the existing writing-domain test and the fixture's other consumer. No route, policy, grant, content type, contract, runner, provider or bootstrap changed, so no authorization matrix, served-operations, HTTP integration, CSRM E2E or performance run. The backend suite was not run in full. Semantic corpus labels remain pending Tutor review; live teaching quality is unverified.
