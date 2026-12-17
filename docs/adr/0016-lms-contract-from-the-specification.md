# ADR 0016: The LMS contract is generated from the specification and checked against one register

- **Status:** Accepted (2026-12-17, platform Phase 4 discussion, D-05)
- **Date:** 2026-12-17
- **Decision:** D-05 in `.planning/workstreams/platform/phases/04-architecture/04-CONTEXT.md`

## Context

`src/lms/http/schemas.ts` had about 16,800 lines of schemas copied from `docs/references/specification.json` by hand. One check script compared them. It had one helper for each LMS phase, and it replayed the approvals in order: it took the newest additions away until the first contract was left, then compared what remained. Each new phase added a step, and the backend tests read the approved operations from the same script. CI didn't run its tests.

## Decision

| Part | Where |
|---|---|
| The contract | `docs/references/specification.json`, as before |
| The schemas and inputs that the backend validates with | `apps/backend/src/lms/http/contract.generated.json`, written by `pnpm --filter @idambox/backend lms-contract:write` |
| What was approved | `scripts/contract/lms-register.json`: each operation with its approval record, access, Roles, FunctionAPI, handler and route file, and a digest of its published contract. It also has the schema digests, the approval lines and what was retired |
| The check | `scripts/contract/check-lms-contract.mjs`, with one module each for operations, catalogue and schemas |

- The check compares the present state with the register. It doesn't replay how the state came about.
- It runs as the backend's `api:check`, before every typecheck, and needs no server or database.
- The backend tests read the approved operations from the register, through the same code.
- A contract change still starts with a record in `docs/contract-gaps/` and its approval. Then change the specification, write the generated file, and add the operation and its approval line to the register. `node scripts/contract/check-lms-contract.mjs --accept` writes the digests of operations and schemas, and nothing else.

## Alternatives

- **Read the specification when the backend starts.** Rejected: the production image doesn't have it, and a start would depend on a 2 MB document of which the LMS needs a part.
- **Keep the replay and generate only the schemas.** Rejected: the replay proves that history was added in order, and Git already shows that. Its cost grew with each phase.
- **Generate validators as code.** Rejected: the present validators are small, tested and give the approved answers.

## Consequences

- A digest shows that a contract changed, not where. The Git diff of the specification shows that.
- `--accept` makes a change pass without an approval, so its diff needs a review: a changed digest without a contract-gap record is wrong.
- The scripts that check the signed contract batches of LMS Phases 2 to 4 (`scripts/lms/verify-phase*-contract-batch.mjs`) stay. They check signed files that include their own hashes.
