---
phase: 07-tutor-journeys-and-ai-marking
plan: "11"
workstream: lms
status: complete
requirements: [TUT-03]
tasks_completed: 3
---

# Plan 07-11 execution summary

Writing feedback now has its own validated configuration, a deterministic transport and a bounded remote transport branch, and a provider adapter that runs the three generators in parallel and returns a complete validated bundle or a sanitized failure. Deterministic is the default; no remote provider is configured, selected or called. Nothing is persisted and no request path is active. TUT-03 stays Pending.

## Delivered

- **Task 1: configuration and deterministic output.** `config/ai.ts` gains an additive `writingFeedback` namespace that holds the raw `LMS_AI_WRITING_*` values only; every CSRM key and default is unchanged. `feedback-config.ts` parses them strictly (no partial integers, exponents, whitespace, NaN or infinity; temperatures 0–2), applies the record's ceilings, refuses unknown providers and malformed values as **unavailable** (never remote), requires an explicit HTTP(S) endpoint, capacity and every model for remote use (plain HTTP and an empty key only on loopback), fixes structured mode on, reasoning effort empty and transcripts off, and freezes the result with a SHA-256 digest of the non-secret settings (the key is excluded, so rotating it does not change identity). The provider deadline plus a 5000 ms settlement allowance must fit min(runner attempt, 30000) below the lease. `feedback-deterministic.ts` produces writing-shaped outputs (fixed feedback text, the essay unchanged as the correction, each criterion's lowest tier) through the same transport interface.
- **Task 2: bounded transport.** `requestJsonCompletion` takes an optional `writing` option `{signal, deadline, temperature, maxResponseBytes}`. Without it the function runs the original code path unchanged. With it: temperature and the strict schema are sent; the caller's signal reaches the fetch; the timeout is min(configured, deadline − 5000) and no request is sent without budget; a bounded fetch refuses an oversized declared length and stops reading past the byte bound; refusal (even with content), any finish other than `stop`, empty or invalid content fail; the SDK makes no retries; and no diagnostic sink is reached, even when CSRM transcripts are on in development. Errors carry only the existing allowlisted codes, with no diagnostic payload. `feedback-provider.ts` admits remote calls only when UTF-8 bytes of system, user and schema plus a 4096 reserve and the output cap fit the stated capacity; refuses a prepared context whose configuration digest differs; runs the three generators in parallel; validates each output strictly; aborts siblings on the first failure, reports the originating code and consumes every rejection; and never returns a result after cancellation.
- **Task 3: failure variants.** For each generator: auth, rate limit, timeout, unexpected error text, invalid output and out-of-tier or blank output each fail the whole bundle, abort the other two and leak no essay, prompt or output text. Every complete corpus case runs through the provider with the deterministic transport and with its scripted outputs; every generator-rooted bundle variant and every completion variant runs end to end through an injected transport and matches its recorded accept or reject. The one bundle-level variant (`bundle-unknown-key`, a smuggled `published` key) cannot arise in the provider path, which assembles exactly the three generator outputs; its refusal stays covered by the direct bundle parse. Semantic labels remain pending Tutor review; no live quality, cost or latency is claimed.

## Decisions

- An empty environment value counts as unset (the usual `.env` convention); whitespace-only or padded values are invalid.
- Cancellation has its own sanitized code, `PROVIDER_CANCELLED`, at the provider-adapter level; the shared client keeps mapping aborts to `PROVIDER_TIMEOUT`.
- Remote capacity refusal raises the context refusal `over-budget` before any transport call, since it is an admission decision, not a provider failure.
- No `LMS_AI_WRITING_*` placeholders were added to `apps/backend/.env.example`: the path is not in this plan's list, and the deterministic default needs none.

## Changed paths

`apps/backend/config/ai.ts`, `apps/backend/src/csrm/openai-compatible-client.ts`, `apps/backend/src/lms/writing/feedback-config.ts`, `feedback-deterministic.ts`, `feedback-provider.ts`, and `apps/backend/tests/lms-writing-feedback-{config,provider,transport,eval}.unit.test.ts`. Exactly the plan's `files_modified`.

## Validation (targeted, on the macOS host, 2026-11-14)

| Check | Result |
| --- | --- |
| Approval assertion on `lms-writing-feedback-provider.md` | Pass |
| `grading:build`, maintenance-switch refusal, source `tsc`, tests `tsc` | Pass |
| `node --test` over the seven `lms-writing-feedback-*` unit files plus the eight unchanged CSRM `ai-provider-*` unit files (assessment, questionnaire, questionnaire proposals, risk proposals, residual, failures, guardrails, boot) | 325 tests, 325 passed, 0 skipped |
| `pnpm --dir apps/csrm typecheck`; CSRM `ai-assistance-service` and `ai-assistance-actions` tests | Pass; 35 passed |
| CSRM E2E `questionnaire-generation-workflow`, `questionnaire-ai-proposals`, `ai-context-provenance` (desktop and mobile) | 13 passed, 2 failed. Both failures are `ai-context-provenance.spec.ts:327` ("All release requirements are met" not shown), which is on the CSRM workstream's decision-9 allow-list (see 05-01-SUMMARY and the Phase 1 baseline) and predates this plan. The CSRM E2E runs the deterministic CSRM provider, and calls without the writing option take the unchanged code path. |
| CSRM `performance.spec.ts --project=desktop` (Phase 8 budgets) | 12 passed, no budget breach |

Selection reasons: the change reaches the shared compatible client and `config/ai.ts`, so every CSRM AI provider suite, the CSRM AI service and action tests, the reached CSRM AI E2E specs and the Phase 8 performance spec ran, as the plan requires. No route, grant, content type or contract changed, so no authorization matrix, served-operations or API check. The backend suite and the CSRM E2E suite were not run in full.
