# ADR 0014: CSRM's AI jobs run on the platform job runner

- **Status:** Accepted (2026-12-17, platform Phase 4 discussion, D-02 and D-03)
- **Date:** 2026-12-17
- **Decisions:** D-02 and D-03 in `.planning/workstreams/platform/phases/04-architecture/04-CONTEXT.md`
- **Related:** ADR 0008 (the runner), R-08-36

## Context

CSRM kept its AI jobs in three registries in memory: questionnaire generation, assessment drafts, and the AI proposals for questionnaires and risks (residual reassessment among them). Each had its own copy of the same rules. A restart forgot every job, so an analyst who was waiting saw nothing and had to start again.

The platform runner already stores jobs, but it didn't fit as it was. It runs one job at a time, waits up to five seconds before it looks for work, and retries a failed job by itself.

## Decision

`apps/backend/src/csrm/ai/ai-jobs.ts` holds the rules once, on `idambox-job` rows. Each workflow defines its job type, and says what to run and who may start, read or retry it.

| Rule | How |
|---|---|
| A job cut off by a restart runs again once | Its lease ends and another worker claims it. It allows two runs. The second is a new attempt, with its own AI run record |
| A result that was already saved isn't made twice | Before a second run, the job looks for a completed AI run of its own and takes that result |
| A job that fails on its own waits for an analyst | It ends as `cancelled` with its error code. The runner's retries are never used |
| One job per key at a time | A start or retry checks and queues in one transaction, under the row lock of the request or assessment it works on |
| A start that fails leaves nothing behind | The job commits with that transaction |
| An ended job can be read for an hour | Reads filter by time. No row is deleted |

The runner gained four things that any product can use:

- **Lanes.** A job type can name a lane with its own workers. CSRM's lane has as many workers as the AI provider calls allowed at once (`CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS`, 4 by default). A long AI call doesn't hold up Keycloak sync or LMS feedback.
- **Wake-up.** A lane looks for work as soon as a job is committed. Polling is the fallback.
- **Outcome.** A handler can record a result, or a final failure, in the job's private payload.
- **Restart.** A finished job can be queued again as new work on its own row.

## Alternatives

- **Keep the registries and save a copy of each job.** Rejected: two owners of one state, and a restart would still need a way to claim work.
- **Let the runner retry failures.** Rejected: each AI call costs money and sends data to the provider. An analyst decides.
- **Add fields or a new content type.** Rejected: the private payload holds what's needed, and the stored contract stays as approved.

## Consequences

- Job reads are database reads, so the functions that answer them are asynchronous.
- At most four CSRM AI jobs run at once. Before, every job ran and waited for one of the four provider slots, so a waiting job now shows as queued, not running.
- After a crash, the second run waits for the old lease to end: up to a minute by default.
- A job's payload holds the analyst's instruction, as its AI run record already does. The payload is private, but administrators can see it in the Content Manager (ADR 0008).
- Job rows build up, about one for each AI run record. Nothing removes either today.
- The "Generation in progress" queue is now right for any number of Strapi processes. The limit on provider calls is still per process.
