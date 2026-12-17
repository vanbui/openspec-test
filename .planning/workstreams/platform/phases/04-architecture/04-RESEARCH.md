# Phase 4: Architecture - Research

**Researched:** 2026-12-17, against `bcb1dae07`. Facts the plans rely on that `04-CONTEXT.md` and the brief don't already state.

## Backend test harness (04-01)

- The brief's "62 integration files" is out of date: there are 252. 120 use `startAuthorizationHttpHarness`, 58 use `lms-endpoint-runtime.ts`, 23 use `lms-disposable-database.ts`, and the rest boot Strapi themselves.
- Every boot runs `compileStrapi({ appDir })`, a full TypeScript build into `apps/backend/dist`. The suite's own build step has just written the same output.
- The HTTP harness boots on an empty SQLite file, then calls `seedCsrmData` after load, with `IDAMBOX_SEED_CORE` and `IDAMBOX_SEED_LMS` off. A template therefore has to hold the state right after `seedCsrmData`, before any fixture is written.
- The harness writes an API token whose name contains the process id. It must be created after the template is copied.
- A run with four files at once in Phase 3 gave 23 failures in six files that passed alone (`03-04-SUMMARY.md`), so files run together only after the sharing of `dist` and fixed ports is dealt with.

## Backend direction (04-03 to 04-05, 04-09)

Imports that D-12 forbids, tests excluded:

| From | To | Where |
|---|---|---|
| `platform/` | `iam/` | `effective-grants.ts` (`source-principal`), `jobs/registry.ts` (`keycloak-sync/config`) |
| `platform/` | `keycloak/`, `middlewares/` | `keycloak-auth-strategy.ts` |
| `platform/` | `csrm/` | `files/register-storage.ts` |
| `iam/` | `lms/` | `identity/register-identity-writes.ts`, `identity/write-context.ts` |
| `iam/` | `bootstrap/` | the three CLIs (`boot-mode`), and the demo CLI's risk type reconciliation |
| `iam/` | `middlewares/` | `scim/handlers.ts` (a type) |
| `lms/` | `csrm/` | `admin/exports/csv.ts`, `ai/authoring-provider.ts`, `writing/feedback-provider.ts` |

- `isRegisteredSourceServiceUser` needs only a document read, so it can live in `platform/` with `iam/` importing it.
- `keycloakJobEligible` in `platform/jobs/registry.ts` belongs beside the Keycloak sync handler.
- `openai-compatible-client.ts` imports `csrm/ai/data-policy` for `isDevelopmentRuntime`, logs `csrm.ai.completion.*` events and reads the `ai` configuration. The transport moves; the configuration reader and the event names stay as they are, because logs and tests name them.
- The services `csrm/` imports most from `api/`: `risk-history` (8), `ai-run-record` (7), `assessment-workflow` (6), `assessment-scope` (5), `ai-provenance` (5), `assessment-participation` (4).

## CSRM jobs (04-06)

- There are three registries: `csrm/ai/proposal-job-registry.ts` (questionnaire proposals, risk proposals, residual reassessment), `api/csrm-questionnaire/services/questionnaire-generation-registry.ts` and `api/csrm-assessment/services/assessment-draft-registry.ts`.
- `runOne` caps an attempt at the smaller of the global and the handler's `attemptMs`. A CSRM handler needs 60 s or more, so the cap has to become the handler's own, with a lease to match.
- One worker runs one job at a time. CSRM jobs need their own lane, or a long call holds up Keycloak sync and LMS feedback.
- `claim` picks any due row, so a lane needs a filter on application and type.
- `transitions.retry` only dead-letters when `attempts` reaches `maxAttempts`. The record rules let a `cancelled` row carry `lastErrorCode` at any attempt count, so a first-attempt failure can end there without a schema change.
- An expired lease is claimed again while `attempts < maxAttempts`. `maxAttempts: 2` therefore gives exactly one resumed run after a restart.
- The boot sweep marks a `running` `csrm-ai-run` older than the request bound `interrupted`. A resumed job creates a second run on the same `jobId` with a higher `attempt`, which the failed-jobs report already groups.
- The registries are read synchronously and a job's `input` is held in memory. Both become asynchronous row reads.

## Request bodies (04-07)

- Seven middlewares share one empty-replay and restore hand-off (`AUTHORING_BODY`) and two copies of the bounded reader (4 MiB and 16 KiB).
- Two positions in `config/middlewares.ts` are fixed: everything before `strapi::body`, and the restore and cleanup after it. One module can export factories; the registered `global::` names and their order stay.

## LMS schemas (04-08)

- `lms/http/schemas.ts` lines 1 to 103 are hand-written validators. `LMS_SCHEMAS` and `LMS_INPUTS` are data, and only the data is generated.

## Web (04-10, 04-11)

- `session-adapter.ts` and `access-service.ts` share a name and little else. CSRM's is an interface and LMS's is an implementation, so the likely outcome for B5 is "rejected, not duplicates", decided with evidence in 04-02.
- Both `tsconfig.json` files repeat `packages/typescript-config/nextjs.json` in full, plus `baseUrl` and `paths`.
- knip still reports the eight aliases the brief counts.
