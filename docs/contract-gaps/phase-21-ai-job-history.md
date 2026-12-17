# Phase 21: AI Job History Through the Run Record

Written on 2026-12-03 by plan 21-01, from `21-CONTEXT.md` D-02, D-21 to D-25, `21-RESEARCH.md` R9 to R11, and 21-PLAN-CHECK iteration 2 (2026-12-03; F-I6, F-I8, F-W19, F-W20). The stage history and the report surface it shares are in `docs/contract-gaps/phase-21-stage-history.md` (record 1). Nothing here is built before the pilot's approval below (G-6).

> **Changed 2026-12-17:** CSRM's AI jobs are now stored rows on the platform job runner (ADR 0014), so a restart no longer forgets them. The run record below is still the history that reports read.

## Gap

The AI job registries (`assessment-draft-registry.ts`, `questionnaire-generation-registry.ts` and Phase 15's and 16's job families) live in one Strapi process's memory and keep a terminal job for one hour, at most 500 (`docs/contract-gaps/phase-07-derived-insights.md`, item 7; R-08-36). They are never a metric source: failed jobs over seven days, failure rates and the health of AI assistance cannot be read from them, and a restart forgets them. DASH-04 criterion 2 and SC4 need the failed AI jobs of the last seven days visible to analysts, and D-23 needs AI assistance health over the reporting period.

## Approved Compatibility Extension

No schema change. Phase 12's `CsrmAiRun` is the persisted job history, as plan 12-01 anticipated ("Phase 21 counts `failed` runs by `startedAt`"): a run is created `running` just before the provider call, carrying its job's `jobId` and `attempt`; a retry is a new run on the same job with `attempt + 1`; and at bootstrap a `running` run older than the AI request bound becomes `interrupted`. The run's user is `initiatedBy`; its statuses are `running`, `completed`, `failed` and `interrupted` (F-I6). `CsrmAiRun`, `aiProvenance` on assessments and risks, and every Phase 12 to 17 envelope keep their shapes. A dated amendment to `phase-12-ai-run-record-and-provenance.md` records that the run record is the job history, read through this record.

## The Failed AI Job

D-21; 21-RESEARCH R9; F-W19:

- **A failed AI job** is a run whose status is `failed` or `interrupted`, started in the current UTC day or the six before: `startedAt >= utcDateToInstant(addUtcDays(today, -6))`, bound as a `Date` (07 D-02's explicit today). Over a report period, the window is the period's months, or one `YYYY-MM` in it.
- **Grouping.** Runs group by `(operation, jobId)`, because job ids are unique per registry, not across registries. A run with a null `jobId` is its own group and is never recovered.
- **Completed on retry.** A failed run reads `Completed on retry` when a `completed` run of the same `(operation, jobId)` group with a higher `attempt` exists, read whatever the window, because the retry may fall just after the window ends.
- **An interrupted run is never recovered.** Its job died with the process, so it can never be retried under the same `jobId`; a new generation after a restart is a new job, and the list does not link the two.
- **Refusals before the call are not failures.** A refusal before the provider call creates no run and is not an AI failure (12 D-20).
- **Scope.** A run counts only when its request is in the analyst's scope (D-25): a run whose request was later returned to draft leaves every figure and list.

## The Runs Drill-down and Its Projection

D-22; G-3; F-W20:

- The failed-runs list is the `ai-assistance` drill-down, `GET /api/v1/reports/ai-assistance/records` (record 1, "Report Keys, Drill-downs, Filters and Reasons"), with `kind: "ai-runs"`: paginated in SQL, newest first (`started_at DESC, id DESC`), with the closed parameters `outcome` (`failed-or-interrupted` default, `failed`, `interrupted`, `completed`, `confirmed`, `edited`, `dismissed-or-rejected`, `lapsed`, `still-proposed`), `operation` (the run vocabulary), `provider` (exact, 1 to 64 of `[a-z0-9._-]`) and `window` (`7d` default, `period`, or a `YYYY-MM` in the period), with `period`, `page` and `pageSize`. Phase 20's report filters do not apply to `ai-assistance`.
- **The projection is an allow-list:** the operation, the target record's number and title, the initiating analyst's display name, the attempt, the start and end times, the status, and the failure code with its safe message, and never the instruction, the context summary, the proposal, the decisions or any Requestor text, which it never selects, in the list and in the `ai-assistance` export's file body (G-3); a test serialises a row and the export's file and finds none of the seeded content.
- Each row opens its record, where Phase 10's job read offers retry while the job is still held in the registry (13 D-18). The list offers no retry, selection, export or bulk action of its own.
- A second query reads recovery (`Completed on retry`) for the page's groups.

## AI Assistance Health

D-23; amendment 1 of 21-UI-SPEC's orchestrator amendments. `ai-assistance` reports, per UTC month over the period (default 6):

- runs by operation, provider and outcome, and the failure rate;
- runs by their proposal outcome. Only completed runs have one: `edited` when any decision event is `edited`; else `confirmed` when any is `accepted`; else `dismissed-or-rejected` when any is `dismissed` or a rejection; else `lapsed` when a later completed run of the same operation and target exists, or the target assessment is released, or the run proposed at least one item and every proposed item's latest event is a system closure (`superseded`, or `lapsed` because its target stopped being editable); else `still-proposed`. (Pilot's amendment at G-6, 2026-12-03, of 21-02 executor decision 9: a proposal the system has closed is no longer open, so it never reads `still-proposed`; a run with any item still open and no decision stays `still-proposed`.) Figures count runs, so every total equals the list it opens;
- the edit share: the share of `aiProvenance` fields in state `edited` among those `accepted` or `edited`, over the newest `AI_FIELD_SAMPLE_CAP` (1,000) by `at`.

The typed columns (`status`, `operation`, `started_at`, `attempt`, `job_id`, `failure_code`) are read through knex with bound values and `Number()` counts. JSON (`decisions`, `aiProvenance`) is read only through the Query Engine, under a bound, and parsed in the domain module, never in SQL (R-08-37).

## Who Reads

The `ai-assistance` key, its records, its export and the dashboard's failed-runs row are analyst insight reads (record 1, "Who Reads"): API-only, `role.security_analyst` only, refused to the service identity, and never granted to `role.security_analyst_agent` or `role.requestor`. Phase 12's run read (`GET:/api/v1/ai_runs/{runId}`, `function.ai_runs.read_api`) joins the analyst insight scope's underlying reads for these reads only, so an insight never shows a run its reader could not open. Without it, the report and its records are refused with the insight scope's message-only 403, and the dashboard's failed-runs row is omitted, never refused, while the rest of the summary is served (07 D-34). No route reads or writes a run that does not today.

## Write Discipline

No new writer. Runs are written only by Phase 12's run lifecycle and its boot reconciliation, unchanged; the Phase 21 reads write nothing. The development fixture's failed and interrupted runs, inside and outside the window and with one null `jobId`, are created by `seed-management-metrics.ts` through the seed path behind `csrmUatFixturesEnabled()` only (record 1, "Write Discipline").

## What This Extension Does Not Add

- A job entity or a shared job store for more than one Strapi process (R-08-36 stays open, re-scoped to in-flight coordination).
- Retry from the list, or any action on a run.
- Run content in any projection or export.
- A link between an interrupted job and a new job after a restart.
- Proposal counts that differ from run counts.

## Audit Semantics and Limitation

The run record is the durable history of each provider call: its operation, target, initiator, attempt, times, status and failure. It does not record jobs that never reached the provider. In-flight coordination (the queue, deduplication, retry and the "Generation in progress" bucket) stays process-local, exact only for one process (R-08-36). An interrupted run's time is the boot reconciliation's, not the moment the process died.

## Migration

None. No content type, attribute, relation or enumeration changes; earlier runs read as written, and earlier completed runs have their proposal outcome from their stored decisions.

## Affected Workstreams

Positions (1) to (6) are record 1's (`docs/contract-gaps/phase-21-stage-history.md`, "Affected Workstreams"), with the same workstreams, `csrm`, `lms`, `iam` and `demo`, and the same four greps of 2026-12-03 at `7f275b0c`: grep A printed 34 files over iam and 204 over lms (exit status 0 each) and nothing over demo (exit status 1); grep B, Phase 21's own names, printed nothing over any of the three (exit status 1 each); the direct callers printed nothing (exit status 1); and the showcase grep printed nothing (exit status 1).

- **`csrm`** is the only workstream whose application reads the run record's job history, the `ai-assistance` report or the failed-runs row.
- **`lms`**, **`iam`** and **`demo`** read none of it. lms reads the shared contract through its transport tests, the catalogue digests and its generated client `apps/lms/src/lib/api/generated/schema.d.ts`, which drifts with the specification until lms regenerates it; iam's `idambox_users` gains nothing through this record; demo's showcase reads none of these labels.
- **This record's reach:** no schema change and no new route; the `ai-assistance` key and its records ride on record 1's operations, so lms's settings count (133), the non-SCIM served count (195 to 197) and the human-analyst-only literal (73 to 74) move only as record 1 says. The shared files it touches are record 1's: `apps/backend/src/policies/csrm-authorization.ts` (the run read joining the insight scope for the AI reads), `docs/references/specification.json` (the `ai-assistance` key, its schema and parameters, inside `PHASE21_CONTRACT_DELTA`), `docs/references/served-operations.json`, `apps/backend/tests/helpers/strapi-http-harness.ts`, `apps/backend/tests/authorization-matrix.integration.test.ts`, `apps/backend/tests/contract-catalogue.integration.test.ts` and `apps/backend/tests/lms-transport-identity.unit.test.ts`. `USER_BEARER_OPERATION_COUNT` stays 129 and both digests unchanged.

## Approval

The pilot writes the approval line; the executor never does. No schema file, catalogue entry, specification change or Strapi source change for Phase 21 lands before the pilot's dated approval of both Phase 21 records (`phase-21-stage-history.md` and this one) and the fourteen Phase 21 amendments (D-01, G-6); plan 21-02's pure modules, which change none of them, are the only Phase 21 code before it.

Status: **approved by the pilot on 2026-12-03** (G-6). 21-PLAN-CHECK iteration 2, the pilot's G-6 ruling at 21-01. The pilot checked it against the JDL (no history entity exists; `CsrmAssessmentRequest`, `CsrmRiskAssessment`, `CsrmRisk` and `isExempted` keep their meaning, and the new type adds no attribute to any JDL entity), `specification.json` (two new operations, additive parameters, reasons and report keys within `PHASE21_CONTRACT_DELTA` at note 20, `USER_BEARER_OPERATION_COUNT` 129 and both digests unchanged), the role-function catalogue (two Functions granted to `role.security_analyst` only, refused to the service identity and the agent role), AGENTS.md (authorisation in Strapi, Requestor scope via the existing owner-scoped reads, no AI output deciding anything, no new dependency), 21-CONTEXT.md D-01 to D-29, and `.planning/PROJECT.md`'s shared-backend rule (csrm, lms, iam and demo named; additive; lms's counts and generated-client drift carried by the pilot). Confirmed: 409 on delete with history and the core delete description untouched (its documentation is follow-up item 10 for Phase 22's plan check); fixture times only through `csrmUatFixturesEnabled()`; time to release ends at `approvalDate` for both medians; `stage` and `cause` as strings with closed vocabularies in code; `assessment-drafted` as the 13th act; send back takes the request lock first; the routes, files and counts; filter parity; `LIST_FILTER_INVALID` and no insight reason; Exception means `isExempted`; the report-key order; the follow-up placement; and record 2's proposal outcome as amended by the pilot (system-closed proposals read `lapsed`).

## Phase 22 amendment (2026-12-06): the manual start reads failed and interrupted runs

Decided in Phase 22 (22-CONTEXT; 22-PLAN-CHECK iteration 2, rulings 1 to 35) and written on 2026-12-06 by plan 22-01, before any code changes it. The manual start is in `docs/contract-gaps/phase-22-manual-start.md` (record 4). This record's own text above is unchanged except as this section states.

- **Availability:** the latest `CsrmAiRun` for the request and operation being `failed` or `interrupted` (`GENERATION_FAILED`, `GENERATION_INTERRUPTED`) makes the manual start available to the assigned analyst; a queued or running job makes it unavailable (`because: "job-running"`).
- **No run for a manual start:** a manually started record has no run and no generation date; the job history lists none for it.
- **21 D-25 for the Admin:** the Admin reads no run and no job history (403).

### Affected Workstreams

- **`csrm`** is the only workstream whose application calls the operations this amendment changes.
- **`iam`, `lms` and `demo`:** record 1's four greps of 2026-12-06, at `1996b77b` (`docs/contract-gaps/phase-22-admin-role-and-access-review.md`, "Affected Workstreams"): grep B, Phase 22's own names, printed nothing over any of the three (exit status 1 each); the direct callers another workstream owns name no Phase 22 path or moved write; the showcase grep printed two demo scenarios, which record 1's position (1) covers.
- **This amendment's reach:** a read of the existing run record; no schema, operation or field changes here.

Phase 22 amendment status: **approved by the pilot on 2026-12-06** (G-6). P22-E2 (22-PLAN-CHECK), after P22-E1's requested changes (`f79a8d906`, `97b597022`). Checked against the JDL, `specification.json` and both catalogue copies, AGENTS.md, CONTEXT.md, PROJECT.md's shared-backend rule (Affected Workstreams: csrm reads; lms counts and realm user count, iam realm re-pin after drift proof and its test exception, demo's showcase Admin persona; each notified by 22-04's notice), 22-CONTEXT and NEXT-WAVE-DECISIONS (G-3, G-20), with an independent read-only review.
