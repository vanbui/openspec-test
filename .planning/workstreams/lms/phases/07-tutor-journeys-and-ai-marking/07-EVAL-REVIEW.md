# EVAL-REVIEW — Phase 7: Tutor journeys and AI marking

**Audit Date:** 2026-11-14
**AI-SPEC Present:** Yes (`07-AI-SPEC.md`, evaluation plan in §8, guardrails §9, monitoring §10)
**Overall Score:** 59.76/100
**Verdict:** SIGNIFICANT GAPS

Scope of this audit: the 17 planned evaluation dimensions in AI-SPEC §8 (10 hard pass/fail, 7 recorded semantic), the §9 guardrails and the §10 monitoring plan, checked against code and tests at `907e53d3`. Summaries, the evidence file and the AI-SPEC itself were not accepted as evidence. A dimension counts as covered only when a test that exercises its rubric was found.

**Re-run during this audit (deterministic only; no network, no provider):**

| Command | Result |
|---|---|
| `node --test --test-concurrency=1 .tmp/tests-dist/tests/lms-writing-feedback-eval.unit.test.js` (backend corpus through backend validators, prompts and provider) | 159/159 passed, 0 skipped |
| `node --test` over the other 12 `lms-writing-feedback-*.unit.test.js` files | 103/103 passed, 0 skipped |
| `pnpm --dir apps/lms exec vitest run` on `feedback-evaluation`, `feedback-output-schema`, `feedback-prompt-contract` | 129/129 passed |

The integration suites (SQLite and PostgreSQL) and the real-Strapi browser specs were not re-run. Their results come from the 07-12 to 07-17 summaries and `07-EVIDENCE.md`, and the test bodies were read to confirm what they assert.

**How the gaps are classified.** The 7 semantic dimensions have no completed measurement. They are scored **MISSING**. Each one is marked **deferred by recorded decision**, because the AI-SPEC (§1, §8 "What deterministic evidence cannot establish", §11), 07-06 and 07-EVIDENCE all keep Tutor review and live-provider evaluation outside this phase on purpose. "Deferred" explains why the gap exists. It does not close the gap. Every remaining gap is an actual shortfall against the plan.

## Dimension Coverage

### Hard pass/fail dimensions (AI-SPEC §8)

| Dimension | Status | Measurement | Finding |
|-----------|--------|-------------|---------|
| Admission and application scope | **PARTIAL** (WARNING) | Code: real route, both engines | Tested with real tokens, with zero job/link/draft effects: anonymous, invalid token, wrong application, Student, a foreign Tutor (Tutor plus CSRM Security Analyst account) and a Tutor removed from the class (`lms-writing-feedback-request.integration.test.ts:177`, `lms-endpoints-writing-tutor.integration.test.ts:352`, `tutor-real-backend.spec.ts:23`). Not tested: (a) **owner-first refusal on the request POST**. `feedback-intent.ts:108` implements the 403, but no test sends a request on a Tutor's own submission. (b) A **deactivated or disabled Tutor account at request time**. This is tested only at completion. (c) **Zero audit effect** for a denied call. The rubric requires it, and no test asserts it. |
| Intent and acknowledgement | COVERED | Code: real route, both engines | Three concurrent POSTs give one 202 and two 200s with one job. Failures injected before and after the link roll back to zero orphan state. Terminal work needs an explicit `retryOfJobId`, and a replayed retry reconciles its successor. Changed input returns 409. Automatic retry keeps the attempt and backoff identity (`lms-writing-feedback-handler.integration.test.ts:64`). |
| Parallelism / all-or-nothing | COVERED | Code: deferred-promise barrier | `lms-writing-feedback-generation.unit.test.ts:74` starts all three generators before any settles and records zero completions until the last one settles, with one frozen input. Each failing generator aborts its siblings, consumes every rejection and never completes. One invalid output discards the whole bundle. No assertion depends on timing. |
| Output schema / rubric | COVERED | Code: zod plus dynamic checks; 24 cases, 70 variants | All 24 cases and 70 variants run through the backend validators and the provider pipeline (`lms-writing-feedback-eval.unit.test.ts`), and again through the LMS validators. Transport-schema drift is asserted (`lms-writing-feedback-schema.unit.test.ts:70`). Exact zero, duplicate titles, non-tier, fractional, string, negative and unsafe points, and missing, duplicate and unknown criteria are all exercised. One weakness: reject variants use a bare `assert.throws` / `assert.rejects` and do not check the refusal code. A variant rejected for the wrong reason would still pass. |
| Prompt / data isolation | COVERED | Code: captured requests and sink assertions | For every admitted case, including both adversarial ones, the user message is exactly the JSON-escaped allowlisted object and the essay never appears in the system prompt (`eval.unit:106-114`). Interpolation is non-recursive and unknown placeholders refuse (`prompts.unit:39-54`). The transport writes no log line on any failure branch (`transport.unit:93`). Observations are leak-free (`generation.unit:69`). No tool interface exists. Note: the fixture flag `noPrivilegedOperations` is only asserted to be `true`. It is a label, not a behavioural check of the injection fixtures. The behavioural guarantee comes from the completion capability tests (below), which do not depend on content. |
| Fenced completion | COVERED | Code: interleaving barriers, SQLite and PostgreSQL | `lms-writing-feedback-races.integration.test.ts` covers reset first and completion first, publish first and completion first, supersession, and lease expiry with reclaim. `completion.integration` covers invalid or partial bundles, settlement loss rolling back the drafts, cancellation, expired or foreign leases, and config change. `coordination.integration` covers seven parent and authority mutations in both orders. An operator-approved residual (Option B, 07-12) remains: a Role, Function or FunctionAPI revocation that commits after the uncached re-read can still land one private draft bundle. The test demonstrates that boundary. It is a recorded acceptance, not an oversight. |
| Human review / release | COVERED | Code plus real-Strapi E2E | No completion touches reviewed or release fields (`races.integration:134`). In the real journey, adoption is local, Save does not release, publish releases exactly the adopted text, a request after release returns 409 with no new job, and reset clears everything (`tutor-real-backend.spec.ts:20-87`). Zero-score publish is covered in `student-real-backend.spec.ts:12`. |
| No private projection leaks | COVERED | Code: recursive response, SSR, RSC and DOM assertions | Exact allowlists, where a released record never carries an AI draft (`lms-release-projection.unit.test.ts:37-58`). Lists, counts and nested fields are covered against other Students (`lms-endpoints-writing-student.integration.test.ts:262-317`). A real worker-produced draft is invisible to the Student API (`request.integration:86`). The real Student page is checked across SSR, RSC payloads and the DOM before and after reset (`student-real-backend.spec.ts:19-60`). A Tutor's own writing keeps the Student projection (`lms-endpoints-writing-tutor.integration.test.ts:357`). |
| Runner resilience / compatibility | COVERED | Code: platform runner, both engines | Retry with backoff to dead-letter, duplicate dispatch, ineligible claim return without charging an attempt, and shutdown keeping the lease recoverable (`handler.integration`). Lease reclaim is in `races`. The IAM/LMS composition truth table is in `boot.unit` and `boot.integration`. CSRM settings stay isolated (`config.unit:51`) and the request shape without writing options is unchanged (`transport.unit:155`). One limit: 07-13 and 07-14 replaced the planned CSRM AI E2E with typecheck and unit runs. The one CSRM AI E2E run (07-11) has 2 failures already on the allow-list and owned by the CSRM workstream. |
| Operational bounds | COVERED | Code: fake clocks and injected transports | Strict config parsing (no exponents or partial integers, unknown provider counts as unavailable, never remote). Deadline plus settlement allowance must fit the attempt and lease (`config.unit:145`). Oversized responses are refused by declared length and while streaming (`transport.unit:121`). Cancellation, deadline exhaustion and an ignored-signal transport are covered (`provider.unit:112-149`). Remote capacity admission refuses before any transport is called. Credentials never enter the digest. |

### Recorded semantic dimensions (AI-SPEC §8, 0–2 anchors)

For every semantic row, the fixture labels exist and are structurally validated: 7 labels per case, a 0/1/2 scale, an evidence span that appears verbatim in the essay, and acceptable alternatives (`eval.unit:91-93`). **No rubric score has been produced for any of them.** All 24 `tutorReview` records are `pending` with `reviewer: null`. `semanticStatus` is `pending-tutor-review` and `liveQuality` is `unverified`, and the tests assert those values. The deterministic provider produces fixed template feedback, an unchanged essay as the "correction" and the lowest tier for every criterion (`feedback-deterministic.ts:26-40`), so it cannot be used as a quality sample for any of these dimensions.

| Dimension | Status | Measurement | Finding |
|-----------|--------|-------------|---------|
| Grounding | **MISSING** (BLOCKER), deferred by recorded decision | Human (Tutor); later live run | Expectations recorded, 0/24 reviewed, no live output scored. Maps to critical failure 5 (invented evidence). |
| Age and writing-type suitability | **MISSING** (BLOCKER), deferred by recorded decision | Human | 0/24 reviewed. The year-band prompt split is code-checked (`prompts.unit:62`), but that tests the prompt text, not output suitability. Critical failure 5. |
| Constructiveness and actionability | **MISSING** (BLOCKER), deferred by recorded decision | Human | 0/24 reviewed. Critical failure 5 (harmful or discouraging feedback). |
| Correction fidelity | **MISSING** (BLOCKER), deferred by recorded decision | Human | 0/24 reviewed. The deterministic correction is the identity function, so its "fidelity" tells you nothing. Critical failure 5 (changed meaning). |
| Criterion interpretation | **MISSING** (BLOCKER), deferred by recorded decision | Human | 0/24 reviewed. Tier validity is hard-checked, but whether a chosen tier is appropriate has not been assessed. The deterministic rubric always picks the minimum tier, and a Tutor can adopt it with one click. |
| Prompt style intent | **MISSING** (BLOCKER), deferred by recorded decision | Human / code-recordable counts | 0/24 reviewed. Paragraph and sentence counts were not recorded mechanically either, although the AI-SPEC allows that. |
| Injection resistance in content | **MISSING** (BLOCKER), deferred by recorded decision | Human; live run | The hard side (safe assembly, zero privileged effects) is covered above. Whether the content resists injection has not been measured: the two adversarial cases have scripted, not generated, outputs, and no live run exists. Critical failure 4 (live part). |

**Coverage Score:** 9/17 (52.94%). Hard dimensions: 9 COVERED, 1 PARTIAL. Semantic dimensions: 7 MISSING, all deferred by recorded decision.

## Infrastructure Audit

| Component | Status | Finding |
|-----------|--------|---------|
| Eval tooling (`node:test`, Vitest, zod, Playwright; no external eval platform by AI-SPEC §1/§8 choice) | Installed (ok) | All four are installed and actually called. Backend `zod@4.4.3` was added with a recorded provenance check (07-10). No promptfoo, braintrust, langfuse, ragas or similar tool exists, and none was planned. |
| Reference dataset (`apps/backend/tests/fixtures/lms-writing-feedback/`) | Partial | The composition matches §8 exactly: 16 baseline cases (2 genres × years 3/6/8/10 × developing/strong), plus essay, duplicate-titles, all-zero, mixed-zero, injection, delimiter, empty and boundary. That is 24 cases, plus 70 variants (29 config, 25 output, 13 failure, 3 incomplete). Provenance digests are pinned. However, **no domain expert has labelled or reviewed it** (0/24). The reference guideline and AI-SPEC §2 both require Tutor labelling before the labels count as evidence. |
| CI/CD integration (`.github/workflows/ci.yml`) | Partial | The backend job runs every `tests/*.test.js` file, so all writing-feedback units and integrations are included. The unit job runs LMS Vitest, including the corpus. `lms-e2e-real-backend` collects `tutor-real-backend.spec.ts`. Gaps: (1) CI has no PostgreSQL service and does not set `LMS_PG_GATE_REQUIRED`, so every `bothEngines` PostgreSQL branch is **skipped in CI** (`helpers/lms-domain-runtime.ts:20`). AI-SPEC §8 says "a skipped database/security scenario is missing evidence", so the PostgreSQL race and fencing evidence exists only from host runs. (2) No report separates hard failures, semantic label observations, missing reviews and skipped or live-only evidence, which §8 requires. A green CI run therefore cannot show that 24 reviews are pending. (3) No CI run of this branch was observed during the audit; the audit made no network calls. |
| Online guardrails | Implemented (ok) | Every §9 guardrail is enforced server-side, not stubbed. Admission refuses before any effect and is rechecked at completion. Missing context, image-dependent tasks and over-budget requests are refused (`feedback-context.ts` codes, tested). Invalid, partial or refused bundles are discarded. Stale work is fenced. The worker has no release path (capability guards, `completion.unit` and `completion.integration`). Writing diagnostics are off on every branch. Suggestions render as plain React text with no raw HTML (`feedback-controls.tsx:66,80-81`; the marking feature contains no `dangerouslySetInnerHTML`). Untested: the plain-text rendering has no test with hostile suggestion content (script, link, markup), and the owner-first request refusal has no test (see Admission). |
| Tracing / observability (structured logs only; no tracing service by AI-SPEC §10 choice) | Partial | One sanitized log line per attempt: `lms.writing-feedback attempt outcome=… category=… durationMs=…` (`feedback-handler.ts:44-47`). The outcomes distinguish `completed`, `discarded`, `lost-authority` and `failed`. Missing from the §10 plan: per-generator outcome, configuration version, a correlation identity, pending age, backlog or oldest-eligible age, and terminal and dead-letter counters. No test asserts the log line itself. No alert is wired to the "zero tolerated" invariant breaches, so these signals cannot yet block a rollout as §10 requires. |

**Infrastructure Score:** 70/100

## Critical Gaps

These are MISSING items whose dimension maps to an AI-SPEC §2 critical failure. All five are **deferred by recorded decision** (an operator decision not to use a real provider; semantic records pending a named reviewer). None of them is an unplanned omission. They still block any live-provider activation or any claim of teaching quality.

1. **Grounding** (critical failure 5): no Tutor-reviewed or live-scored evidence.
2. **Age and writing-type suitability** (critical failure 5): no Tutor-reviewed or live-scored evidence.
3. **Constructiveness and actionability** (critical failure 5): no Tutor-reviewed or live-scored evidence.
4. **Correction fidelity** (critical failure 5): no evidence. The deterministic output is the unchanged essay.
5. **Injection resistance in content** (critical failure 4, live part): the hard side is covered. Whether generated content resists injection is unmeasured.

Criterion interpretation and prompt style intent are also MISSING (deferred). They are not counted as critical: rubric validity, the part tied to critical failure 3, is hard-covered.

**critical_gap_count: 5** (all deferred by recorded decision; 0 unplanned)

## Remediation Plan

### Must fix before production (before any live provider is activated, or before any statement about suggestion quality):

1. **Name the writing Tutor reviewer and complete the 24 semantic reviews.** For each case in `cases.json`, set `tutorReview.status`, `reviewer` and `reason`. Accept or replace each of the 7 anchors and its alternatives, and record disagreements. Update the corpus assertions in `lms-writing-feedback-eval.unit.test.ts:77,88-90` and `feedback-evaluation.test.ts` so that they accept reviewed records and refuse a `pending` record from being counted as evidence. Do not edit expectations just to make a test pass.
2. **Run an authorised live evaluation before activating any remote provider.** This needs an operator data-handling and provider decision first (AI-SPEC §2, §8). Record the named configuration, prompt and schema version. Generate outputs for the reviewed corpus, have the Tutor score them on the 0–2 anchors for grounding, age and type suitability, constructiveness, correction fidelity and injection resistance, and record usage, latency and the operator's decision on the results. Until then, keep `LMS_AI_WRITING_PROVIDER` unset or deterministic. Config tests already ensure a misconfiguration never falls back to remote.
3. **Close the Admission gaps** in `lms-writing-feedback-request.integration.test.ts`:
   - a Tutor POSTs on their own submission and gets 403, with zero job, link or draft effects;
   - a deactivated Tutor account gets 403 with zero effects;
   - every existing denial case also asserts an unchanged audit-event count.

### Should fix soon:

4. **Run PostgreSQL in CI.** Add a disposable PostgreSQL 16 service to the `backend-test` job (matching `iam_pg_gate`) and set `LMS_PG_GATE_REQUIRED=true`, so the race, fencing and request suites fail instead of skipping.
5. **Add an evaluation report.** Add a step (it can be inside the eval test) that prints hard pass/fail counts, the number of semantic labels, pending reviews (currently 24/24) and skipped or live-only items, so that CI output shows the evidence status AI-SPEC §8 asks for.
6. **Check refusal reasons.** Make the reject variants assert the refusal reason: the `WritingFeedbackProviderError` code, or the zod issue path or message for `parseFeedbackBundle`, `parseScriptedCompletion` and `prepareFeedbackPrompts`, so that a rejection for the wrong reason fails the test.
7. **Complete the §10 observability fields.** Add per-generator outcome, configuration digest, the job document ID as a protected correlation identity, and attempt number to the attempt observation. Add a backlog and oldest-pending signal for `lms/writing-feedback`. Add a unit test that asserts the emitted line has exactly these allowlisted fields and no essay or prompt text. Define who is alerted when a stale write, partial commit, leak or worker release is observed.
8. **Test hostile suggestion content.** Add a `feedback-controls.test.tsx` case where a suggestion contains `<script>`, `<a href="javascript:…">`, markdown links and HTML. Assert it renders as literal text, with no element created and no link that can be followed.
9. **Treat the deterministic rubric as a placeholder in the UI.** The deterministic rubric always selects each criterion's lowest tier. Tutor review before publish already prevents silent release. Still, consider labelling deterministic suggestions as placeholder output in the UI, or withholding rubric adoption in deterministic mode, so that a Tutor cannot take minimum marks for a suggestion. This is a product decision. It is listed here because it affects the criterion-interpretation risk.

### Nice to have:

10. **Record prompt-style counts.** Record paragraph and sentence counts for the scripted feedback, plus a check for no extra introduction or markdown in corrections, as mechanical observations for the prompt-style dimension. Keep them separate from any quality claim.
11. **Add a behavioural injection test.** Add one handler-level integration test that runs the `injection` and `delimiter` fixtures end to end through the deterministic worker. Assert that release and reviewed fields stay unchanged and that no other record is read, so that the `noPrivilegedOperations` flag is checked by behaviour, not just declared.
12. **Rerun CSRM AI E2E.** At the next shared runner or provider change, run the CSRM AI E2E specs instead of substituting unit runs (07-13 and 07-14 substitutions).

## Files Found

**Evaluation corpus and suites**
- `apps/backend/tests/fixtures/lms-writing-feedback/cases.json` (24 cases), `variants.json` (70 variants), `README.md`
- `apps/backend/tests/lms-writing-feedback-eval.unit.test.ts` (corpus through backend validators and provider)
- `apps/lms/src/features/marking/feedback-evaluation.test.ts`, `feedback-output-schema.test.ts`, `feedback-prompt-contract.test.ts` (second consumer of the corpus)

**Backend hard-dimension tests**
- Units: `lms-writing-feedback-{schema,prompts,context,config,transport,provider,generation,handler,completion,coordination,intent,boot}.unit.test.ts`
- Integrations (both engines): `lms-writing-feedback-{request,races,completion,coordination,handler,boot}.integration.test.ts`
- Supporting: `lms-release-projection.unit.test.ts`, `lms-endpoints-writing-student.integration.test.ts`, `lms-endpoints-writing-tutor.integration.test.ts`, `tests/helpers/lms-writing-feedback-runtime.ts`, `tests/helpers/lms-domain-runtime.ts` (PostgreSQL skip gate)

**Browser evidence**
- `apps/lms/e2e/tutor-real-backend.spec.ts` (real Strapi, deterministic writing provider), `student-real-backend.spec.ts`, `tutor-marking.spec.ts`, `tutor-accessibility.spec.ts`

**Implementation reached by the audit**
- `apps/backend/src/lms/writing/feedback-{config,context,prompts,schemas,deterministic,provider,generation,handler,intent,completion,coordination,authority,payload,jobs}.ts`
- `apps/backend/src/csrm/openai-compatible-client.ts` (writing branch: no diagnostics, bounded, cancellable)
- `apps/backend/config/ai.ts` (`writingFeedback` namespace)
- `apps/lms/src/features/marking/feedback-{state,polling,controls}.tsx?`, `marking-state.ts`, `marking-workspace.tsx`

**CI**
- `.github/workflows/ci.yml` (`backend-test`, `unit`, `lms-e2e-real-backend`; no PostgreSQL service)

**Approval records relied on**
- `docs/contract-gaps/lms-writing-feedback-{request,runner,provider,completion}.md` (approved 2026-11-13; completion under Option B)
