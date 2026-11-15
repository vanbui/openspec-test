# Phase 7: Tutor journeys and AI marking — Pattern Map

**Mapped:** 2026-11-13
**Authority:** D-01..D-30, P7-01..P7-23, 07-CONTEXT.md, 07-UI-SPEC.md and 07-AI-SPEC.md remain fixed. Target names below are planning suggestions, not existing implementations or approval. No product tests were run for this documentation change.

## File Classification

Paths are repository relative. N = proposed new file; M = modify existing file; B = blocked on attributable operator approval of the named gap. Rows sharing a directory prefix retain that prefix for every listed filename.

| New/Modified File | Role | Data Flow | Closest Analog | Match Quality |
|---|---|---|---|---|
| N `apps/lms/src/app/(app)/marking/page.tsx` | route | request-response | `apps/lms/src/features/writing/writing-service.ts` | data-flow match |
| N `apps/lms/src/app/(app)/marking/[submissionId]/page.tsx` | route | request-response | same service, detail admission | data-flow match |
| N `apps/lms/src/features/marking/marking-service.ts` | service | request-response | `apps/lms/src/features/writing/writing-service.ts` | exact |
| N `apps/lms/src/features/marking/marking-schema.ts` | model | transform | `apps/lms/src/features/access/membership-schema.ts` | exact |
| N `apps/lms/src/features/marking/marking-actions.ts` | controller | request-response | `apps/lms/src/features/writing/writing-actions.ts` | exact |
| N `apps/lms/src/features/marking/marking-state.ts`, `marking-workspace.tsx`, `marking-queue.tsx`, `suggestion-status.tsx` | store/component | event-driven | `apps/lms/src/features/writing/editor-state.ts`, `submit-state.ts` | partial; revision/conflict/polling need new logic |
| N `apps/lms/src/app/(app)/tests/[testId]/preview/page.tsx`, `insights/page.tsx` | route | request-response | `apps/lms/src/features/tests/result-service.ts` | data-flow match |
| N `apps/lms/src/features/tutor-tests/tutor-test-service.ts`, `tutor-test-schema.ts`, `preview-view.tsx`, `insights-view.tsx` | service/model/component | request-response/transform | `apps/lms/src/features/tests/result-service.ts` | role match; exclude Student assumptions |
| M `apps/lms/src/features/access/route-registry.ts`, `navigation.test.ts` | config/test | transform | same tracked files | exact |
| M `apps/lms/src/lib/auth/return-to.ts`, `proxy-refresh.ts`, `auth.test.ts`, `proxy-refresh.test.ts` | middleware/test | request-response | same tracked files | exact |
| M `apps/lms/src/features/media/private-file-service.ts`, `private-file-service.test.ts` | service/test | file-I/O | same tracked service | exact; current default admission is Student-only |
| N `apps/lms/src/features/marking/marking-service.test.ts`, `marking-schema.test.ts`, `marking-actions.test.ts`, `marking-state.test.ts`, `marking-workspace.test.tsx`, `suggestion-status.test.tsx` | test | request-response/event-driven | writing feature tests | role match |
| N `apps/lms/src/features/tutor-tests/tutor-test-service.test.ts`, `tutor-test-schema.test.ts`, `preview-view.test.tsx`, `insights-view.test.tsx` | test | request-response/transform | test result service tests | role match |
| N `apps/lms/e2e/tutor-marking.spec.ts`, `tutor-insights.spec.ts` | test | request-response | `apps/lms/e2e/student-real-backend.spec.ts` | exact harness; new actor workflows |
| N `apps/backend/src/lms/writing/feedback-schemas.ts`, `feedback-context.ts`, `feedback-prompts.ts`, `feedback-generation.ts` | model/service | transform/batch | local writing schema plus 07-AI-SPEC §6 | partial; no complete three-generator analog |
| N `apps/backend/tests/fixtures/lms-writing-feedback/cases.json`, `apps/backend/tests/lms-writing-feedback-evaluation.unit.test.ts` | test | batch | `apps/lms/src/features/writing/editor-state.ts` for strict input, AI-SPEC §8 for corpus | no complete corpus analog |
| B N `apps/backend/src/lms/writing/feedback-provider.ts`, `deterministic-feedback-provider.ts` | service | request-response | `apps/backend/src/csrm/openai-compatible-client.ts` | transport-only match; G7-05 |
| B N `apps/backend/src/lms/writing/feedback-handler.ts`, `feedback-completion.ts` | service | event-driven | `apps/backend/src/iam/keycloak-sync/job-handler.ts` | strong fenced-handler analog; G7-04/G7-07 |
| B M `apps/backend/src/index.ts`, `src/platform/jobs/registry.ts`, `config/ai.ts`, `src/csrm/openai-compatible-client.ts` (all under apps/backend) | config/service | event-driven/request-response | IAM job handler + current boot | G7-04/G7-05 shared integration |
| B M `apps/backend/src/lms/writing/reads.ts`, `feedback-jobs.ts`, `transitions.ts`, `src/lms/model/writing.ts` | service/model | CRUD/event-driven | existing writing transitions and feedback jobs | G7-01/G7-03/G7-07 |
| B M shared specification, LMS HTTP validators/projection metadata, generated API declarations and contract tests | config/model/test | transform | existing operation contract | G7-01/G7-03; exact amended files follow approved gap |
| B N backend writing request/handler/completion/provider unit and integration tests | test | event-driven | platform-job and existing writing Tutor tests | role match; names fixed by implementation plan |

## Pattern Assignments

### Typed services, actions and projection schemas

Use `apps/lms/src/features/writing/writing-service.ts` lines 1–9 for imports and lines 16–43 for a request-owned service. Concrete core at lines 31–35:

```ts
const { data, response } = await createLmsServerClient(options).GET('/v1/lms/writing_homeworks', { params: { query: params } });
const failure = responseFailure(response);
if (failure) return failure;
const body = homeworksResponseSchema.safeParse(data);
if (!body.success || body.data.data.length > params.pageSize) return { status: 'unavailable', reason: 'malformed' };
```

Reuse bounded pagination consistency and duplicate-ID checks at lines 36–40; detail identity equality at lines 49–54; request-local React cache at line 60. Never cache caller data globally. The typed client receives `/v1/lms`; its configured base already supplies `/api`.

For marking actions copy `apps/lms/src/features/writing/writing-actions.ts` lines 1–6:

```ts
'use server';
import type { DraftInput } from './editor-state';
import { createSubmissionService } from './submission-service';

export async function saveWritingDraft(input: DraftInput) {
  return createSubmissionService({ baseUrl: process.env.LMS_API_BASE_URL }).mutate(input, 'save');
}
```

Adapt action names/input, keep parsing, fresh identity and operation checks in the server service. Do not trust a client scope/revision as authority. Use `apps/lms/src/features/tests/result-service.ts` lines 18–35 for checking operation and scope both before and after a read; lines 44–64 show ambiguous-write rereads rather than assumed success. Its Student definition reads are unsuitable for Tutor preview.

Strict projection typing analog: `apps/lms/src/features/access/membership-schema.ts` lines 1–7:

```ts
import { z } from 'zod';
import type { components } from '@/lib/api/generated/schema';
export const membershipSchema = z.strictObject({
  data: z.strictObject({ hasStudentEnrolment: z.boolean() }),
}) satisfies z.ZodType<components['schemas']['LmsMeMembershipResponse']>;
```

Define separate Tutor and owner-first Student projections. `writing-schema.ts` lines 17–23 deliberately rejects Tutor/advisory fields from discovery; it is not a Tutor workspace schema. Reject inconsistent/unknown job status, wrong IDs, unexpected projection and malformed aggregates; never promote an owner response into a Tutor editor.

### Tutor admission, navigation and safe returns

`apps/lms/src/features/access/route-registry.ts` lines 22–28 already names Marking and Test Insights capabilities:

```ts
export function hasCapability(access: EffectiveAccess, capability: { menuPath: string; operation: string }): boolean {
  return access.functions.some(fn => fn.menuPath === capability.menuPath) && access.operations.includes(capability.operation);
}
```

Move only implemented destinations into navigation. Marking admission uses explicit current operation, backend-linked Tutor scope and owner-first response; do not copy `writing-service.ts` lines 65–68 Student enrolment admission. Membership currently exposes only `hasStudentEnrolment`, not Tutor classes. No invented browser Tutor flag. Counts are independent full aggregates; the mixed submission page cannot establish an unreleased queue until G7-01.

`apps/lms/src/lib/auth/return-to.ts` lines 34–43 validates allowed query keys, multiplicity via route schema, opaque IDs and absent hashes. Add implemented marking/preview/insights paths with bounded schemas; reject arbitrary query passthrough. Update `apps/lms/src/lib/auth/proxy-refresh.ts` lines 24–25 protected prefixes together, preserving existing auth flow. `apps/lms/src/proxy.ts` lines 50–51 sets private/no-store security headers and should usually be reached, not changed. Extend current-route matching to distinguish Tutor preview from Student test navigation.

### Save, publish, reset, conflict and advisory client state

`apps/lms/src/features/writing/editor-state.ts` lines 19–21 provides exact acknowledgement rather than optimistic success:

```ts
export function draftAcknowledged(text: string, revision: number, acceptedRevision: number, outcome: WritingOutcome) {
  return outcome.status === 'saved' && outcome.writing.submissionStatus === 'DRAFT'
    && outcome.writing.submissionText === text && revision === acceptedRevision;
}
```

`apps/lms/src/features/writing/submit-state.ts` lines 6–10 saves a captured value and verifies acknowledgement before a separate transition. Adapt this to acknowledged `expectedUpdatedAt` and saved marking before confirmed publish. Serialize actions; retain dirty edits on failure; reconcile 409 with an explicit refresh/conflict choice. Never force overwrite, auto-retry publish or let status polling replace reviewed fields. Reset acknowledgement clears local reviewed/advisory state, then rereads counts/detail; it preserves the submitted essay. Score is the safe integer sum of exactly one existing tier per criterion, including zero; incomplete save may be allowed while publish remains blocked.

No existing file supplies the complete marking state machine. Implement and test memory-only dirty state, revision acknowledgement, session recovery, ambiguous publish/reset, per-field confirmed adoption, visible-tab five-second polling, pause/resume and terminal stop separately. A worker result never updates reviewed fields or releases work.

### Preview, insights and private media

Reuse typed result reads, not Student attempt creation/player mutation. Discover tests from authorized class/module summaries. Preview is MODULE-only and never creates attempts, timers or progress. Insights render returned count/mean/min/max and KP correct/total/mastery; percentages and 0..1 ratios have different units. Missing KP names stay unavailable; no label catalogue, distribution or denominator is inferred.

`apps/lms/src/features/media/private-file-service.ts` lines 55–70 provides caller-bound typed byte delivery:

```ts
const actor = await identity();
if (!actor || actor.scope !== input.data.scope || !actor.operations.includes('GET:/api/v1/lms/files/{fileId}')) return { status: 'refused' };
```

Keep the 25 MiB streaming bound, MIME/length checks, no memoization and private server token. Its default identity at lines 47–52 currently requires Student navigation: Tutor-only preview needs a deliberate LMS-local identity/admission adaptation and regression tests, not removal of file authorization. Reuse safe content rendering; preserve the existing accessible-media gap without inventing alternatives.

### Local structured generation and corpus

Use `07-AI-SPEC.md` §6 as the new local strict-schema specification; no existing generator is an exact analog. `editor-state.ts` lines 1–8 demonstrates local zod strict input but not dynamic rubric validation. Backend currently has no direct zod dependency: record that dependency boundary; do not install, borrow transitive frontend packages or silently change package manifests in approval-free work.

Resolve exact submission/task/type/year/criteria/template context; three generators run concurrently and all must validate before any advisory persistence. Reject missing/duplicate/unknown criteria and any point not in the exact criterion's tiers. Delimit untrusted text. Adapt the three source prompt files under `$LMS_SOURCE/writing-hw-prompts/` into JSON shapes, preserving Australian English, narrative/persuasive/year-level teaching intent and correction fidelity. Their original plain-text response instructions conflict with structured output and must be replaced. Source is reference-only and never a tracked target analog.

Curate synthetic corpus under the proposed fixture directory: valid zero, duplicate titles with distinct IDs, malformed/extra keys, injected instructions, wrong/missing tiers, empty/oversized input, one failed generator, cancellation and partial output. Label structural expectations separately from semantic expectations. Deterministic checks do not prove live teaching quality. No learner text in fixtures/logs.

### Runner startup, handler and fenced completion

Strongest handler analog: `apps/backend/src/iam/keycloak-sync/job-handler.ts` lines 18–29:

```ts
const handler = defineJobHandler({ application: "iam", type: "keycloak-sync", payloadVersion: 1,
  attemptMs: config?.attemptMs ?? 30_000, schema: { parse: parseDeactivationPayload },
  eligible: () => dependencies.config ? true : keycloakJobEligible(environment),
  handle: async (payload, context) => {
    const { job, signal, deadline } = context;
    if (!job.leaseOwner || job.userDocumentId !== payload.userDocumentId) throw new Error("IAM_DATABASE_JOB_USER_MISMATCH");
    const authority = { id: job.id, generation: job.generation, leaseOwner: job.leaseOwner };
```

Copy mechanics, not identity-specific policy. Its lines 31–43 lock domain authority before job, renew inside the transaction and cancel invalid work. LMS completion must follow current actor/class/module/homework/criteria/submission-before-job ordering, current input identity and current explicit Tutor grants; no transaction spans generation. `apps/backend/src/platform/jobs/transitions.ts` lines 61–63 fences id/generation/processing/owner/unexpired lease; line 113 accepts the outer transaction:

```ts
complete: (authority: JobAuthority, trx?: Knex.Transaction) => mutate(authority, "complete", undefined, undefined, trx),
```

`apps/backend/src/lms/writing/feedback-jobs.ts` lines 24–31 cancels linked pending/processing jobs while reset holds submission lock. New narrow completion authority must atomically save only validated advisory fields and complete the job; reset/publish/revocation/input changes/lease loss reject stale results. Do not reuse broad human-write capability or bypass release guards.

`apps/backend/src/platform/jobs/registry.ts` lines 24–37 binds schema/version; lines 41–53 enforce unique type and application-aware resolution. Current default registry is empty. `apps/backend/src/index.ts` lines 125–128 constructs IAM-only registry and starts only when IAM is eligible. Adding a type string alone does not start LMS work. After G7-04 approval compose one registry/lifecycle with independent IAM/LMS eligibility, preserve off modes and shutdown. An already atomically completed handler can produce expected non-mutating lost-authority at generic settlement; do not weaken fences or retry a committed bundle.

Shared transport `apps/backend/src/csrm/openai-compatible-client.ts` lines 70–105 returns unknown JSON and disables SDK retries. It lacks writing config/temperature/caller cancellation and complete refusal/truncation/size checks. It is an approved-extension seam only, never sufficient validation. Preserve CSRM defaults, diagnostic confidentiality and existing behavior; writing deterministic mode is default with isolated config and bounded deadlines.

## Shared Patterns and Change Reach

**Approval-free changed candidates:** LMS-local routes/features/tests, local navigation/safe-return integration, private media admission adaptation, synthetic fixtures and local validation/orchestration that introduce no dependency or shared contract change. Queue remains honestly unavailable; AI request remains unavailable until its approved contract exists. Local code must not fake acknowledgement or successful jobs.

**Reached without presumed edits:** existing Student homework/submission/released-feedback, test result/player, media primitives, shared typed client, shared auth/tokens, backend scope/projection/policies, aggregate reads and platform runner mechanics. Regression coverage follows these paths; reaching a module does not authorize modifying it.

**Blocked changed candidates:** five plain gap records named by G7-01/03/04/05/07, with affected workstreams, precise before/after behavior and attributable operator approval. Any future schema, dependency, shared boot/config/provider/guard change remains blocked until the applicable approval exists. Do not add digest manifests, approval-verifier machinery, invented success envelopes or optional cohort enrichment. Runtime input identity required by AI-SPEC is separate from approval evidence.

## Verification Commands and Selection

Run from repository root. These are future commands, not executed evidence. Host must run socket/network-dependent integration, browser and performance checks. Report selected files, actual totals, skips, failures and suites not run in full.

```sh
pnpm --dir apps/lms typecheck
pnpm --dir apps/lms lint
pnpm --dir apps/lms api:check
pnpm --dir apps/lms test -- src/features/marking src/features/tutor-tests src/features/access/navigation.test.ts src/lib/auth/auth.test.ts src/lib/auth/proxy-refresh.test.ts src/features/media/private-file-service.test.ts src/features/writing/released-feedback.test.ts src/features/writing/released-feedback-view.test.tsx
pnpm --dir apps/backend run grading:build
pnpm --dir apps/backend exec node scripts/refuse-maintenance-switches.mjs
pnpm --dir apps/backend exec tsc --pretty false
pnpm --dir apps/backend exec tsc -p tests/tsconfig.json --pretty false
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/lms-endpoints-writing-tutor.integration.test.js .tmp/tests-dist/tests/lms-endpoints-progress.integration.test.js .tmp/tests-dist/tests/lms-release-projection.unit.test.js .tmp/tests-dist/tests/lms-endpoints-media.integration.test.js .tmp/tests-dist/tests/lms-endpoints-concurrency.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/platform-job-runner.unit.test.js .tmp/tests-dist/tests/platform-job-runner.integration.test.js .tmp/tests-dist/tests/platform-job-transitions.unit.test.js .tmp/tests-dist/tests/platform-job-transitions.integration.test.js .tmp/tests-dist/tests/platform-job-lifecycle.integration.test.js .tmp/tests-dist/tests/platform-job-replacement.integration.test.js
pnpm --dir apps/backend exec node --test --test-concurrency=1 --test-timeout=600000 .tmp/tests-dist/tests/ai-provider-boot.unit.test.js .tmp/tests-dist/tests/ai-provider-assessment.unit.test.js .tmp/tests-dist/tests/ai-provider-questionnaire.unit.test.js .tmp/tests-dist/tests/ai-provider-failures.unit.test.js .tmp/tests-dist/tests/ai-provider-guardrails.unit.test.js
pnpm --dir apps/csrm typecheck
pnpm --dir apps/csrm api:check
pnpm --dir apps/csrm test -- src/features/ai-assistance/ai-assistance-service.test.ts src/features/questionnaire-ai/questionnaire-ai-service.test.ts
pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts --project=desktop
```

Add exact new compiled writing evaluation/request/handler/completion tests to the targeted node selection once written. Add platform store/invariant tests if implementation reaches enqueue/dedupe/claim behavior; token/grant/scope tests if those shared paths change. Full backend suite is a milestone-close or explicit operator gate, not the default per-plan selection.

Existing real backend browser baseline:

```sh
LMS_E2E_AUTH_MODE=oidc LMS_E2E_REAL_BACKEND=1 pnpm --dir apps/lms exec playwright test e2e/student-real-backend.spec.ts e2e/private-media.spec.ts
```

Check `apps/lms/playwright.config.ts` before execution: real-backend mode currently test-matches only these two files. A future Tutor spec must be explicitly included in that real-backend match and own actor fixtures; naming a new spec in the command alone does not execute it. Run Tutor journeys and axe/responsive checks in both existing themes and supported projects after configuring that match. Existing fixture-only writing-release spec is UI evidence, not a live authorization proof.

Shared boot/provider changes reach CSRM and IAM. Preserve their selected unit/integration suites. If a shared changed path is measured by CSRM performance, run the exact desktop performance command above with unchanged budgets. For a narrower permitted selection use `--grep` against actual test names; generic boot/provider changes can justify the complete performance spec. No claim that a compile check establishes runtime isolation or latency.

## No Analog Found

| File/group | Role | Data Flow | Reason |
|---|---|---|---|
| Marking client conflict/adoption/polling state | store/component | event-driven | Existing Student save/submit state lacks the full reviewed-release lifecycle. |
| Three-generator writing schemas/context/evaluation | model/service/test | batch | Source prompts specify teaching intent and text output, not strict structured parallel generation or labelled fixtures. |
| LMS advisory completion authority | service | event-driven | IAM provides domain-before-job coordination, but not writing release guards, input identity or reset/publication races. |

## Metadata

Analog search scope: tracked `apps/lms`, `apps/backend/src/lms`, `apps/backend/src/platform/jobs`, IAM handler, shared completion transport, backend tests and CSRM performance spec. Named on-disk analogs checked against `git ls-files`; no ignored capability mirrors used. Source prompt excerpts inspected read-only using `$LMS_SOURCE`; no source edits, installation, network activity, contract edits or runtime checks performed. No project-local skill directories were returned by initial discovery. The five strongest reusable families are typed services, strict schemas, save acknowledgement, private byte delivery and domain-fenced job handlers.
