# Phase 4: Architecture candidates

**Measured:** 2026-12-17 at `9b2446d58`, tests excluded. Owners: Dylan for CSRM; Van for LMS, the backend, `platform/` and `packages/*` (D-10).

**Decisions.** "Accepted, D-nn" and "default" cite `04-CONTEXT.md`, where the decision was made. **"Waiting"** means the owner hasn't decided, and nothing moves until they do. Candidates marked "outcome in plan" are accepted in scope, and the plan records for each pair whether it was merged or turned out not to be a duplicate.

## Waiting for a decision

### A6. The CSRM services that leave `api/` (owner: Dylan, D-13)

`csrm/` imports `api/csrm-*` 110 times. The proposal is to move these six modules into `csrm/`, one commit each, with no change to their contents except import paths:

| Module | Lines | Files in `csrm/` that import it | Why this one |
|---|---|---|---|
| `csrm-risk-history-event/services/risk-history.ts` | 521 | 7 | Most used; pure domain writes |
| `csrm-ai-run/services/ai-run-record.ts` | 538 | 6 | The AI modules and the job move (04-06) both need it |
| `csrm-assessment/services/ai-provenance.ts` | 373 | 5 | Belongs with the run record |
| `csrm-assessment/services/assessment-participation.ts` | 474 | 4 | Already imports only `csrm/` |
| `csrm-assessment-request/services/request-people.ts` | 96 | 0 | `risk-history` needs it, and it imports nothing |
| `csrm-questionnaire/services/questionnaire-proposal-envelope.ts` | 562 | 1 | `ai-run-record` needs it |

The last two move so that the first four don't create new imports against the direction. `questionnaire-proposal-envelope` also imports `questionnaire-definition`, which is listed as a violation if it stays.

**Not proposed, although used more:** `assessment-workflow.ts` (1,901 lines, 34 imports, 41 importers) and `assessment-scope.ts` (1,859 lines). They import each other and most of the CSRM services, so moving them means splitting them first. Deferred to later CSRM work, as `04-CONTEXT.md` expects.

**Decision:** approved as proposed, all six modules, on 2026-12-17. Van gave the approval on Dylan's behalf in the execution session. Plan 04-09 does the move.

## Backend

| # | Candidate | Evidence | Shape | Risk | Owner | Decision |
|---|---|---|---|---|---|---|
| A1 | Spreadsheets and the AI client live under `csrm/` | `lms/` imports `csrm/` 5 times, all for these | Move to `platform/spreadsheets` and `platform/ai` | MEDIUM | Van | Accepted, D-01. 04-04 |
| A2 | Two file storage modules | `register-attachment-storage.ts` and `private-local-provider.ts` under `csrm/files/` only forward; `platform/` imports one of them | One provider and registration in `platform/files` | MEDIUM | Van | Accepted, D-01. 04-04 |
| A3 | `platform/` builds the sign-in strategy from CSRM-named middlewares | `platform/` to `middlewares/` 2, to `keycloak/` 2 | The strategy and both identity modules join the identity layer; registered names unchanged | HIGH | Van | Accepted, D-12 and default "Sign-in middlewares". 04-05 |
| A3b | `platform/` imports `iam/` | `effective-grants.ts`, `jobs/registry.ts` | Move the lookup down, and the job eligibility up beside its handler | MEDIUM | Van | Accepted, D-12. 04-05 |
| A4 | Identity imports LMS | `iam/` to `lms/` 2 | LMS registers hooks; an unregistered hook refuses | HIGH | Van | Accepted, D-12. 04-05 |
| A5 | `bootstrap/` and `iam/` import each other | 4 and 7 | `boot-mode` moves to `platform/`; one entry point for the demo CLI | MEDIUM | Van | Accepted, D-12. 04-04 and 04-05 |
| A7 | Three in-memory registries for CSRM AI jobs | `proposal-job-registry.ts` and the questionnaire generation and assessment draft registries | Stored jobs in their own lane of the platform runner | HIGH | Dylan and Van | Accepted, D-02 and D-03. 04-06 |
| A8 | Seven request-body middlewares | Two copies of the bounded reader and three of the empty replay | One module and one limit table | HIGH | Van | Accepted, D-04. 04-07 |
| A9 | `csrm-app-enabled` repeats `idambox-app-enabled` | 19 lines, kept for CSRM's refusal message | Fold it in with a message option | LOW | Dylan | **Rejected.** The name is registered and used by CSRM routes, the message is part of a recorded contract (`lms-application-flags.md`), and 19 lines gain nothing by moving |
| A10 | `lms/http/schemas.ts` is a hand-kept copy of the specification | 16,928 lines, all but the first 103 data | Generate the data and check it | MEDIUM | Van | Accepted, D-05. 04-08 |
| A11 | LMS pairs | `start-save` and `submit-result` (90 lines); `announcements` and `materials` (54) | Merge what is one responsibility | LOW | Van | Accepted, default "`CLEAN-05` covers". Outcome in 04-08 |
| D1 | Each integration file compiles and seeds Strapi | 252 files; the suite takes about 1 h 50 min | Compile once, copy a seeded database | MEDIUM | Van | Accepted, D-15. 04-01 |

## Web and packages

| # | Candidate | Evidence | Shape | Risk | Owner | Decision |
|---|---|---|---|---|---|---|
| B1 | Two transports on one package | CSRM 514 lines, mostly its own refusal details; LMS 63 | Share headers, no-store and expiry rules | MEDIUM | Van | Accepted, default "`CLEAN-05` covers". Outcome in 04-10 |
| B2 | Copied `performance-metrics` | Same code; CSRM's has one more function, `percentile` | One copy in a package | LOW | Van | Accepted, same default. 04-10 |
| B3 | Unused shared TypeScript config | Both apps repeat `nextjs.json` in full | Extend it | LOW | Van | Accepted, same default. 04-10 |
| B4 | Risk table logic in the backend and in CSRM | 117 lines, held equal by a parity test | One package, as `online-test-grading` | MEDIUM | Dylan | Accepted, same default. 04-10 |
| B5 | Session, access and return-to modules with the same names | CSRM's `session-adapter` is an interface and LMS's an implementation; the access services read different answers; `return-to` already shares its validator | Share only what is the same | LOW | Van | Accepted in scope, same default. Outcome in 04-10; probably little to merge |
| B6 | CSRM screen pairs | 86, 65 and 54 lines | Merge state, polling and validation; leave markup | LOW | Dylan | Accepted, same default. Outcome in 04-11 |
| B7 | Two UI kits | 43 and 22 components | None in this phase | - | both | Deferred to the v3.0 design ADR, default "Web UI" |

## Repository

| # | Candidate | Evidence | Shape | Risk | Owner | Decision |
|---|---|---|---|---|---|---|
| C1 | Boundary rules exist only as separate scripts and tests | `check-package-boundaries.mjs`, four CSRM guard tests | Add dependency-cruiser beside them and move the script out of `scripts/lms/` | LOW | Van | Accepted, D-11 and D-14. 04-03 |
| C2 | Contract checks named after phases | `phase16` to `phase21-contract.mjs` and others, 3,244 lines | One check per area | MEDIUM | Van | Accepted, D-05. 04-08 |
| C3 | Domain docs covered CSRM only | `CONTEXT.md`, `AGENTS.md`, the overview | Four contexts | LOW | Van | Accepted, D-08. Done in 04-02 |
| C4 | Eight exports with two names | `pnpm unused`, "Duplicate exports" | One name each, then an error | LOW | Dylan and Van | Accepted, default "Aliases". 04-11 |

## Found by the exploration

| # | Candidate | Evidence | Risk | Owner | Decision (D-07) |
|---|---|---|---|---|---|
| E1 | `policies/` mixes Strapi's entry points with shared rules | `lms/` imports it 23 times (21 `lms-record-scope`) and `csrm/` twice (`hasHumanAnalystOperation`) | MEDIUM | Van, Dylan | Deferred: larger than a plan here. 04-03 treats `policies/` and `middlewares/` as entry points and lists these imports as violations |
| E2 | `csrm-authorization.ts` is 1,257 lines and the most changed file since October (75 commits) | `git log`, and 12 imports of `api/csrm-*` | HIGH | Dylan | Deferred: it decides every CSRM read |
| E3 | `assessment-workflow.ts` and `assessment-scope.ts` import each other | 1,901 and 1,859 lines | HIGH | Dylan | Deferred, see A6 |
| E4 | `iam/scim/handlers.ts` takes a type from `middlewares/` | 1 import | LOW | Van | **Accepted** on 2026-12-17: the type moves into the identity layer and the entry leaves the violation list |
| E5 | `utils/` holds three helpers used across layers | `development-identity-enabled`, `cors-allowed-origins`, `selector-query` | LOW | Van | **Accepted** on 2026-12-17: `development-identity-enabled` stays in `platform/`, where 04-05 moved it, and `utils/` is a base that every layer may import and that imports nothing else from the backend (ADR 0013) |

## How the counts were made

Relative imports between folders of `apps/backend/src`, without tests and the admin panel. From 04-03 on, `pnpm boundaries` gives them. Line counts are `wc -l`. Duplicated lines are from `01-METRICS.md`. "Most changed" is `git log --since=2026-10-15 --name-only`.
