# LMS writing feedback provider and bounded configuration

Status: approved for Phase 7; dependent plans may implement exactly this record
Operator approval: approved — vanbui — 2026-11-13
Approval note: approved in session by the operator.
Affected workstreams: csrm, lms
Approval batch: 07-07; review with the queue, request, runner and completion records in this directory.

## Problem and existing-contract proof

G7-05: `apps/backend/src/csrm/openai-compatible-client.ts` provides `requestJsonCompletion(input): Promise<unknown>` and sanitized CsrmAiProviderError codes, with maxRetries 0. Its input currently contains only config/systemPrompt/userPrompt/schemaName/jsonSchema. `CsrmAiOperation` is assessmentDraft | questionnaireGeneration; no writing temperature, caller abort/deadline or raw-response byte limit exists. JSON.parse success alone does not reject a refusal or truncated completion. Development diagnostics can log prompts/content/provider messages.

`apps/backend/src/csrm/ai-provider-selection.ts` exports CSRM_AI_PROVIDER_MODE and defaults to deterministic. `apps/backend/config/ai.ts` has only CSRM settings. Existing deterministic assessment/questionnaire outputs have the wrong writing shape. Reuse these transport conventions with an isolated writing adapter; do not change CSRM selection/defaults.

## Exact paths and before/after configuration

Add `ai.writingFeedback` in existing config/ai.ts, parsed strictly and frozen by proposed `apps/backend/src/lms/writing/feedback-config.ts`. All environment names below are **proposed new writing-only mappings**, not existing variables. Do not read CSRM_AI_* as fallbacks. Unknown provider values or malformed/incompatible settings make writing unavailable, never remote by default. Other applications remain bootable.

| Config key under writingFeedback | Environment mapping | Default / accepted bound |
| --- | --- | --- |
| provider | LMS_AI_WRITING_PROVIDER | deterministic; only deterministic or openai-compatible |
| baseURL / apiKey | LMS_AI_WRITING_BASE_URL / LMS_AI_WRITING_API_KEY | Absent locally; explicit endpoint for remote, no inherited credentials |
| contextWindowTokens | LMS_AI_WRITING_CONTEXT_WINDOW_TOKENS | Required positive safe integer remotely, maximum 1000000; no assumed model capacity |
| requestTimeoutMs | LMS_AI_WRITING_REQUEST_TIMEOUT_MS | 20000; integer 100..20000, plus 5000 completion allowance must fit effective runner attempt |
| maxStudentChars | LMS_AI_WRITING_MAX_STUDENT_CHARS | 12000; integer 1..12000 |
| maxAssembledPromptChars | LMS_AI_WRITING_MAX_ASSEMBLED_PROMPT_CHARS | 48000 per generator; integer 1..48000 |
| maxFeedbackChars | LMS_AI_WRITING_MAX_FEEDBACK_CHARS | 12000; integer 1..12000 |
| maxCorrectionChars | LMS_AI_WRITING_MAX_CORRECTION_CHARS | 100000; integer 1..100000 |
| maxCriteria | LMS_AI_WRITING_MAX_CRITERIA | 100; integer 1..100 |
| maxResponseBytes | LMS_AI_WRITING_MAX_RESPONSE_BYTES | 524288 per call; integer 1..524288 |
| feedback.model / correction.model / rubric.model | LMS_AI_WRITING_FEEDBACK_MODEL / LMS_AI_WRITING_CORRECTION_MODEL / LMS_AI_WRITING_RUBRIC_MODEL | Deterministic fixture identities locally; each explicit nonblank string remotely |
| feedback.temperature / correction.temperature / rubric.temperature | LMS_AI_WRITING_FEEDBACK_TEMPERATURE / LMS_AI_WRITING_CORRECTION_TEMPERATURE / LMS_AI_WRITING_RUBRIC_TEMPERATURE | 0 each; finite decimal 0..2 |
| feedback.maxOutputTokens | LMS_AI_WRITING_FEEDBACK_MAX_OUTPUT_TOKENS | 2000; integer 1..2000 |
| correction.maxOutputTokens | LMS_AI_WRITING_CORRECTION_MAX_OUTPUT_TOKENS | 8000; integer 1..8000 |
| rubric.maxOutputTokens | LMS_AI_WRITING_RUBRIC_MAX_OUTPUT_TOKENS | 2000; integer 1..2000 |

These ceilings are conservative unattended choices within AI-SPEC §4, not measured capacity recommendations. Values may be reduced through configuration; raising these selected ceilings requires a reviewed amendment. Strictly parse raw strings: no partial integer parsing, NaN, infinity, fractions for integer keys, whitespace-only or silently ignored invalid values. Deterministic mode validates the same numerical bounds, requires no endpoint/key, and makes no network call. Freeze resolved per-instance configuration before admission; compute a non-secret configuration digest including explicit model/limits/endpoint identity, excluding credentials or any credential hash. Endpoint/credential rotation requires instance replacement, not an in-flight mutation.

Fixed writing-local policy: structuredOutputMode true, reasoningEffort empty, completionTranscriptDiagnostics false in every environment; no writing env switch enables transcripts. Remote endpoint must be an explicit valid HTTP(S) URL without embedded user/password/query/fragment; plain HTTP only for an explicitly local loopback endpoint. Credentials remain server-only; an empty key is permitted only for a deliberately configured local compatible service. Reject configurations whose provider capability cannot honor strict structured mode/temperature. No live provider/model is selected or activated here.

Shared defaults remain byte/behavior compatible: CSRM request timeout 60000, assessment 8000 output tokens, questionnaire 16000, existing provider label/reasoning/structured/diagnostic/data-policy settings and CSRM_AI_PROVIDER_MODE behavior. The writing namespace does not extend the CSRM operation union or redirect its reads. `ai-provider-selection.ts` is a read-only dependency; writing selects through feedback-config.ts.

## Transport extension and strict outputs

Preserve today's `requestJsonCompletion({config,systemPrompt,userPrompt,schemaName,jsonSchema}): Promise<unknown>` calls. Add an optional discriminated property `writing` to its input, proposed type `{signal:AbortSignal,deadline:number,temperature:number,maxResponseBytes:number}`. Only that branch adds temperature, combines caller abort with request timeout/deadline, bounds response bytes and suppresses **all** diagnostic sinks regardless of config. Default absent-writing execution retains CSRM request fields/error behavior. This is an additive internal signature proposal; the field does not exist today.

In writing mode install a bounded fetch wrapper for both keyed and unkeyed calls: reject excessive Content-Length early, count actual bytes while streaming, cancel over-limit/aborted response bodies before unbounded buffering, and propagate the signal to transport. Keyed calls preserve SDK authorization; unkeyed calls strip it as today. Request timeout is bounded by min(configured timeout, remaining deadline minus 5000 settlement allowance); refuse if no budget remains. Unsupported status, refusal (even with content), finish_reason other than stop, absent/empty content, invalid JSON, oversized body and truncated-but-parseable output fail closed. No hidden repair/SDK retries; the platform runner owns retries. Abort siblings and consume all rejections if one generator fails. An ineffective abort never authorizes late persistence.

Return only parsed unknown for local strict validation. Reuse existing safe PROVIDER_AUTH_ERROR, PROVIDER_RATE_LIMITED, PROVIDER_TIMEOUT and PROVIDER_OUTPUT_INVALID categories; writing must not attach raw provider messages, prompts or response diagnostics to logs/browser errors. Transcript suppression covers prompt, success, refusal and catch branches, including development and conflicting CSRM diagnostics. Do not log credentials, learner identifiers, payloads or schema values.

Proposed local schemas in `feedback-schemas.ts` (not new OpenAPI entities): `feedbackOutput` strict `{feedback: nonblank string <= maxFeedbackChars}`, `correctionOutput` strict `{correction: nonblank string <= maxCorrectionChars}`, `rubricOutput` strict `{rubric:[{criterionId,points}]}` of length 1..maxCriteria. All objects reject unknown keys; IDs match `^[a-z0-9]{24}$`; points are nonnegative safe integers and exactly existing tier choices, all criteria once, unique IDs and safe total. Zero is valid; no total/finalScore/rationale field. Derive strict transport JSON schemas with identical bounds/additionalProperties false and retain dynamic membership validation. Use identical immutable inputs for three parallel generators; any invalid output discards the whole bundle.

Context choices from AI-SPEC §§4–7: full exact nonblank essay <=12000; each full assembled prompt <=48000; no truncation/chunking. Canonical writing types accepted are explicit narrative/persuasive/essay values (case-normalize these exact stored words only; no genre inference); year is the stored class → subjectLevel → level.value, positive safe integer, never an age/title guess. Require valid unique criterion IDs and nonempty unambiguous nonnegative tier points/descriptors. All three admin templates must be nonblank and resolve allowed metadata placeholders nonrecursively. Student text belongs solely to JSON-serialized studentWork; no names, prior marks, secrets, URL fetching or tool definitions. Adapt source teaching intent to JSON and ID-based rubric, never its legacy no-JSON directive. Refuse promptImage homework unless complete independent text eligibility is established; with no stored proof field, the fail-closed initial choice is to refuse any homework with promptImage. Manual workflows remain available; do not add a new eligibility field.

Conservative remote context admission uses full UTF-8 byte length of system/user/schema plus fixed 4096 token overhead reserve and configured output tokens, all within explicit supported capacity. The reserve is a selected conservative budget, not a tokenizer accuracy claim. If a reliable bound/capability cannot be established, refuse remote admission. Existing 30000 attempt/60000 lease/10 attempts stay unchanged; effective attempt is min(runner.attemptMs,handler.attemptMs), writing handler 30000. Three concurrent default output caps sum to 12000 tokens/attempt, at most 120000 over default ten attempts; this is no live cost/latency claim.

## Dependency and exact paths

Changed implementation after approval:

- `apps/backend/config/ai.ts`; `apps/backend/src/csrm/openai-compatible-client.ts`.
- Proposed `apps/backend/src/lms/writing/feedback-config.ts`, `feedback-provider.ts`, `feedback-deterministic.ts` (07-11), `feedback-schemas.ts`, `feedback-context.ts`, `feedback-prompts.ts` (07-10).
- `apps/backend/package.json` and root `pnpm-lock.yaml`: add direct exact zod 4.4.3 only, before backend schema imports. No new SDK/framework/tokenizer/schema converter.
- Proposed `docs/migration/lms/WRITING-VALIDATION-DEPENDENCY.md`: future host provenance/install evidence, not delivered by 07-07.
- Proposed tests under `apps/backend/tests/`: `lms-writing-feedback-config.unit.test.ts`, `lms-writing-feedback-provider.unit.test.ts`, `lms-writing-feedback-transport.unit.test.ts`, `lms-writing-feedback-schema.unit.test.ts`, `lms-writing-feedback-context.unit.test.ts`, `lms-writing-feedback-prompts.unit.test.ts`, `lms-writing-feedback-eval.unit.test.ts`; synthetic fixtures under proposed `apps/backend/tests/fixtures/lms-writing-feedback/`.

Observed local provenance: apps/lms/package.json pins zod 4.4.3; pnpm-lock.yaml contains that version and integrity `sha512-ytENFjIJFl2UwYglde2jchW2Hwm4GJFLDiSXWdTrJQBIN9Fcyp7n4DhxJEiWNAJMV1/BqWfW/kkg71UDcHJyTQ==`. Backend has no direct zod dependency; transitive SDK peer resolution is not import ownership. Existing SDK dependency is openai 7.15.0, not a new installation proposal.

External package identity/legitimacy/publication date/postinstall remain unverified offline. Before 07-10 dependency/import work the host must check official package identity, exact version metadata, repository/download/age signals and postinstall using the research's package-legitimacy protocol, record actual outcomes, and install only the pin with the workspace manager, preserving lock reproducibility (`pnpm --dir apps/backend add zod@4.4.3 --save-exact`, then `pnpm install --frozen-lockfile`). A suspicious result requires its operator checkpoint; an unacceptable result blocks install. Verify backend-local resolution before imports. This run performs no lookup/install and creates no provenance evidence file. Never move node_modules or borrow frontend resolution.

## Compatibility and common intent contract

This record changes internal writing configuration/transport only; public changes are owned by the request record and regenerate both applications' clients. Shared intent rules remain: strict `{data:{}}` or `{data:{retryOfJobId:<24 lowercase alphanumeric>}}`; 202 new committed intent/200 reconciliation; only `{data:{documentId,status,createdAt,completedAt}}`, statuses pending/processing/completed/cancelled/dead-letter. Empty active/completed replay reconciles; terminal requires explicit retry, repeated retry reconciles the private retriedFromJobId successor, stale retry is 409; reset clears link and fresh empty creates a new intent.

Private version-1 payload is strict `{submissionDocumentId,actorDocumentId,intent,inputDigest,configDigest,adaptationVersion,schemaVersion,retriedFromJobId?}` with IDs 24 lowercase alphanumeric, 64-hex random intent/digests, adaptation/schema literal 1, no essay/secrets. Dedupe `writing-feedback:<submissionDocumentId>:<intent>`; generation belongs to platform claims, never public output. All three validated aiDraft fields and `complete(authority,trx)` commit together. No provider can write reviewed fields, finalScore, markedAt or release metadata. Current request stays 503 until a registered eligible fully completable handler exists.

## Tests

Only documentation assertions run in preparation. After approval and host dependency gate run the backend build/refusal/source/test compilation prefix and the named writing unit/evaluation files serially. Prove strict configuration bounds and every env mapping, absent/invalid isolation from CSRM, deterministic zero network, independent models/temperatures/caps, signal/deadline/size enforcement before parsing, refusals/truncation/empty/non-success/malformed responses, sibling cancellation and no sensitive diagnostics even when CSRM development transcripts are enabled. Preserve unchanged reached CSRM `ai-provider-assessment.unit.test.ts`, `ai-provider-questionnaire.unit.test.ts`, `ai-provider-failures.unit.test.ts`, `ai-provider-guardrails.unit.test.ts`, `ai-provider-boot.unit.test.ts` and their reached proposal providers; no relaxation of assertions.

Curate at least 24 synthetic non-identifying cases from AI-SPEC §8: 16 genre × year(3/6/8/10) × developing/strong, 2 essay/duplicate-title, 2 zero-score, 2 injection/Unicode, 2 empty/length-bound cases plus output/config/transport variants. Record all three prompt-file provenance/adaptation identities, exact context/scripted results, hard assertions, evidence anchors and pending Tutor semantic review. Hard assertions all pass; deterministic outputs do not prove live teaching quality, fairness, provider support or injection resistance.

Shared provider changes require `pnpm --dir apps/csrm exec playwright test e2e/performance.spec.ts` with unchanged budgets, CSRM typecheck and reached unchanged AI/transport/unit/E2E checks under P7-22. Public spec activation requires both clients' api:generate/api:check, served-operation/drift tests as specified in the request record. Host owns runtime/browser/both-engine evidence; no live provider test or result is authorized here.

## Rollback

Close writing admission to 503 and make writing ineligible before stopping/draining dispatch. Fence outstanding writing jobs/results and retain completion guards. Remove the writing-only transport branch/config/adapters after no caller can use them, leaving original CSRM defaults/calls/diagnostics unchanged and IAM running. Remove backend's direct zod declaration/lock importer only after all backend imports are removed and host verifies no other consumer relies on it; preserve other zod versions/importers and installed workspace layout. Regenerate clients only if reversing the request contract. Never restore old suggestions, drop data/tables, delete job history or disable manual marking. Rerun reached CSRM provider/performance gates.

## Execution condition

Operator review of this proposal and all used batch records precedes implementation; separate package provenance/install and provider-activation decisions remain required. Stop 07-07 at Task 3 with pending approval intact. No network, installation, provider call, code/config/state mutation or commit accompanies this preparation.
