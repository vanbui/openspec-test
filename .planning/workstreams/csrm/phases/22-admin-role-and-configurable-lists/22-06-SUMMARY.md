---
phase: 22-admin-role-and-configurable-lists
plan: 06
subsystem: backend
status: complete
tags: [strapi, configuration, risk-scale, appetite, ai-data-policy, provider-limit, prompts, retention, contract, node-test, vitest]

requires:
  - phase: 22-02
    provides: "configuration-settings.ts envelopes (bands, appetite authority/treatmentExpected/reviewIntervalMonths, review policy, AI data policy, records retention), bandForScore and SCALE_PRODUCTS"
  - phase: 22-05
    provides: "configuration-store.ts (storedSetting, storedSettingValue, replaceStoredSetting, resetConfigurationStore), loadConfigurationStore and the settings PUT"
provides:
  - "risk-scale.ts: riskBands, DEFAULT_RISK_BANDS, deriveRating(l, c, bands = riskBands()), publishedRiskScale from the store, riskAppetite with treatmentExpected, treatmentExpected(rating), the narrowed acceptProposalAllowed"
  - "review-policy.ts reviewPolicy() and attachment-policy.ts attachmentRetentionYears() read the store, else their code defaults"
  - "data-policy.ts: the Admin's ceiling and unclassified default govern once stored; deploymentClassificationCeiling, aiPolicySourceNotice, AI_PROVIDER_CALL_LIMIT (4), aiProviderCallLimit, aiProviderCallLimitNotice"
  - "provider-call-limit.ts: createProviderCallSlots and withProviderCallSlot around every CSRM requestJsonCompletion call (six calls, five providers)"
  - "prompt-sections.ts renderRatingScaleInstruction; the draft, risk proposal and residual reassessment system instructions carry the scale"
  - "GET attachments meta.retentionYears; TreatmentReopeningRequest base.completedAt nullable; the web sends null instead of the fixed instant"
affects: [22-07, 22-10, 22-11, 22-12, 22-20]

actuals:
  tokens: 27900
  tasks: 4
  commits: 12

tech-stack:
  added: []
  patterns:
    - "Synchronous configuration getters over the committed store, each keeping its explicit argument and falling back to the code default"
    - "A process-wide FIFO slot limiter wrapped around each provider call site, not the shared client"

key-files:
  created:
    - apps/backend/src/csrm/ai/provider-call-limit.ts
    - apps/backend/tests/configuration-points.unit.test.ts
    - apps/backend/tests/ai-data-policy-setting.integration.test.ts
    - apps/backend/tests/ai-provider-call-limit.unit.test.ts
    - apps/backend/tests/rating-scale-prompt.unit.test.ts
    - apps/backend/tests/scale-change-effects.integration.test.ts
  modified:
    - apps/backend/src/csrm/risk-scale.ts
    - apps/backend/src/csrm/review-policy.ts
    - apps/backend/src/csrm/files/attachment-policy.ts
    - apps/backend/src/csrm/ai/data-policy.ts
    - apps/backend/src/csrm/ai/prompt-sections.ts
    - apps/backend/src/csrm/ai/residual-reassessment/residual-reassessment.ts
    - apps/backend/src/csrm/ai/residual-reassessment/residual-reassessment-providers.ts
    - apps/backend/src/csrm/ai/risk-proposals/openai-compatible-risk-proposal-provider.ts
    - apps/backend/src/api/csrm-assessment/services/openai-compatible-assessment-draft-provider.ts
    - apps/backend/src/api/csrm-assessment/services/deterministic-assessment-draft-provider.ts
    - apps/backend/src/api/csrm-questionnaire/services/openai-compatible-questionnaire-generation-provider.ts
    - apps/backend/src/api/csrm-questionnaire/services/openai-compatible-questionnaire-proposal-provider.ts
    - apps/backend/src/api/csrm-configuration-setting/services/configuration-settings.ts
    - apps/backend/src/api/csrm-request-attachment/services/request-attachments.ts
    - apps/backend/src/api/csrm-treatment-evidence/services/treatment-evidence.ts
    - apps/backend/src/csrm/treatment/treatment-acts.ts
    - docs/references/specification.json
    - apps/backend/tests/fixtures/phase22-contract-before.json
    - apps/backend/tests/contract-catalogue.integration.test.ts
    - apps/csrm/src/lib/api/generated/schema.d.ts
    - apps/csrm/src/features/attachments/attachments-schema.ts
    - apps/csrm/src/features/treatment/treatment-domain.ts
    - apps/csrm/src/features/treatment/completion-form.tsx
    - apps/csrm/src/features/treatment/treatment-actions.ts
    - apps/csrm/src/features/treatment/treatment-service.ts

key-decisions:
  - "A stored ai-data-policy row governs whole, a null ceiling included: once the Admin records the policy, CSRM_AI_DATA_CLASSIFICATION_CEILING is ignored (pending the pilot)"
  - "The provider-call bound defaults to AI_PROVIDER_CALL_LIMIT = 4; CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS accepts a whole number from 1 to 16, else a boot warning and the default"
  - "The deterministic draft proposes Accept only where acceptProposalAllowed holds under the scale and appetite in force, else Treat (Rule 1)"
  - "Task 4 adds no PHASE22_CONTRACT_DELTA key; its two modified schemas are imaged whole and listed in PHASE22_CONTRACT_IMAGES (pending the pilot)"

requirements-completed: [ADMIN-07]

duration: 90min
completed: 2026-12-06
---

# Phase 22 Plan 06: Configuration points read the Admin's settings Summary

The scale, appetite, review rule, AI data policy and records retention now read 22-05's committed store with their code defaults as fallback; CSRM provider calls are bounded at 4 at once; the rating-proposing prompts carry the Admin's scale; the files list serves the retention and a reopening may send a null base.

## Performance

- Duration: about 90 minutes (08:14 first commit to the T4 verify's end at 09:44)
- Tasks: 4 of 4; commits: 11 task commits and this summary

## Task Commits

| Task | Commit | Purpose |
| ---- | ------ | ------- |
| 1 RED | f7ba07775 | pin the configuration points reading the Admin's settings |
| 1 GREEN | bec4781cd | scale, appetite, review rule and retention read the store |
| 2 RED | 765c143e7 | pin the Admin's AI ceiling and the provider-call bound |
| 2 GREEN | 6101e8e28 | the Admin's AI data policy replaces the bootstrap; provider calls bounded |
| 3 RED | 127cfade5 | pin the scale in the prompts and a band change's effects |
| 3 GREEN | de4accbfe | the Admin's scale in the rating prompts |
| 3 fix | 4952bb703 | the deterministic draft's Accept narrowed to the scale and appetite in force |
| 4 RED | f0fd9d8d7 | pin the served retention and the nullable reopening base |
| 4 GREEN | 8e26a019f | serve the retention; a reopening may carry no completion |
| 4 fix | 51220ec0b | list the two images in PHASE22_CONTRACT_IMAGES |
| 4 fix | 3a349c634 | the requestor's meta keys include retentionYears |

## Verification

Every verify ran byte for byte under bash from a file in the background; logs under the scratchpad `worker22/exec06/`.

| Verify | Exit | Targeted | Static guards | Log |
| ------ | ---- | -------- | ------------- | --- |
| T1 | EXIT=0 | 129 pass (39.5 s) | 2,054: 2,042 pass, 0 fail, 12 skipped (784 s) | verify-t1.log |
| T2 | EXIT=0 | 241 pass (148.3 s) | 2,059: 2,047 pass, 0 fail, 12 skipped (788 s) | verify-t2.log |
| T3 run 1 | EXIT=1 | 88 of 89 (the queued draft failed) | not reached | verify-t3-run1.log |
| T3 run 2 | EXIT=0 | 89 pass (38.2 s) | 2,059: 2,047 pass, 0 fail, 12 skipped (786 s) | verify-t3.log |
| T4 run 1 | EXIT=1 | vitest 1,373 pass; node 152 of 153 (PHASE22_BEFORE_IMAGES_NOT_THIS_PLANS) | not reached | verify-t4-run1.log |
| T4 run 2 | EXIT=1 | vitest 1,373; node 153 pass (123.3 s) | 2,060: 2,047 pass, 1 fail (UNEXPECTED_JANE_META_KEYS), 12 skipped (797 s) | verify-t4-run2.log |
| T4 run 3 | EXIT=0 | vitest 1,373 pass; node 153 pass (122.2 s) | 2,060: 2,048 pass, 0 fail, 12 skipped (789 s) | verify-t4.log |

Local checks before the T4 GREEN commit: `pnpm --dir apps/csrm typecheck` EXIT=0; vitest over treatment, attachments, request-form and request-notes 608 pass; vitest over src/lib 3,703 pass; backend tsc and tests tsc EXIT=0.

## Before-image decision

Neither `RequestAttachmentListMeta` nor `TreatmentReopeningRequest` had been imaged by an earlier Phase 22 plan. A one-off script copied each base node from `PHASE_22_BASE`'s specification (`maxBuffer: 268435456`) into `phase22-contract-before.json`, appended after 22-04's images, with its preceding key (`RequestAttachmentAddFacts`, `TreatmentCompletionRequest`). The fixture diff is insertions only. Both pointers are listed in `PHASE22_CONTRACT_IMAGES`. `PHASE22_CONTRACT_DELTA` gains no key, since no path, schema, Function or grant is added. A comment records the two modifications, and Phase 22's strip restores both nodes whole, so BX-13 holds.

## B-W2: a band change's three effects (as the tests prove them)

1. **Queued draft:** a draft queued before the Admin stores `{4, 8, 12}`, and run after the change, stores every inherent and residual rating derived under the new bands. At least one stored rating differs from the default bands (`scale-change-effects.integration.test.ts`, test 1).
2. **Straddling proposal:** a proposal derived under the old bands and checked after the change fails closed. The job reports `failed` with `DRAFT_GENERATION_FAILED`; no assessment exists; the request has none; one AI run is recorded as failed (test 2).
3. **Heat map:** the cells fold under the stored bands (`heat-map-fold.unit.test.ts`, the stored-bands test).

## Provider-call bound

`AI_PROVIDER_CALL_LIMIT = 4`. `CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS` overrides it with a whole number from 1 to 16. Any other value logs a boot warning and keeps 4. The limit wraps the six CSRM `requestJsonCompletion` call sites; lms's calls through the shared client stay unbounded. A static check in `ai-provider-call-limit.unit.test.ts` pins both facts.

## Deviations from Plan

1. **[Rule 3 - Blocked] `apps/backend/.env.example` not edited:** this session's permission settings deny reading it. The intended lines are:
   - `CSRM_AI_DATA_CLASSIFICATION_CEILING=` (empty), with a comment that it bootstraps the ceiling until the Admin records one and is ignored after that;
   - `CSRM_AI_MAX_CONCURRENT_PROVIDER_CALLS=` (empty), with a comment that the default is 4 and the range 1 to 16.
2. **[Rule 3] Shape updates in existing tests:** `decision-sequence.unit.test.ts` gains `treatmentExpected: false`. `ai-data-policy.unit.test.ts` adds `unclassifiedDefault` and `source` to its deepEquals. `ai-provider-assessment.unit.test.ts` expects `assessmentDraftSystemPrompt()`.
3. **[Rule 1] Deterministic draft (4952bb703):** it proposed Accept for Possible × Moderate, which is High under `{4, 8, 12}`. It now proposes Treat whenever `acceptProposalAllowed` fails, with the adjustment `accept-not-permitted`. This was the T3 run 1 failure.
4. **[Rule 3] Files outside the plan's list:**
   - web, to carry the nullable base and the meta field: `completion-form.tsx`, `treatment-actions.ts` and `treatment-service.ts`;
   - typed meta fixtures: `files-section.test.tsx`, `request-form.test.tsx`, `request-pages-note-files.test.tsx`;
   - backend: `attachment-ai-input.integration.test.ts`, whose exact meta-keys assertion caused T4 run 2's failure;
   - the questionnaire-proposal provider hoists `jsonSchema` before the slotted call, for TS narrowing.
5. **`tracking-panel.tsx` unchanged:** it already passes `reopeningBaseOf(tracking)`, which is now `string | null`.
6. **`PHASE22_CONTRACT_IMAGES` missed (T4 run 1):** the GREEN imaged the nodes but did not list them in `PHASE22_CONTRACT_IMAGES`. Fixed in 51220ec0b.
7. **Heat-map test in RED:** the stored-bands test already passed, because Task 1 had implemented the behaviour.
8. **Straddling proposal's failure code:** it surfaces as `DRAFT_GENERATION_FAILED`, the workflow's code for the provider's invalid output, not a separate `PROVIDER_OUTPUT_INVALID`.

No identifier differs from the plan's written-ahead names. `RATING_BANDS` and `NO_COMPLETION_BASE` are removed, as the plan directs.

## Executor decisions pending the pilot's confirmation

1. A stored ai-data-policy governs whole, a null ceiling included.
2. The source notice logs at info only when a stored policy exists, a deployment ceiling is set, and the two differ. A null stored ceiling renders as "none".
3. `loadConfigurationStore` logs both boot notices: the source notice at info and the limit notice at warn.
4. `createProviderCallSlots(limit)` is exported for tests. The process-wide `withProviderCallSlot` reads its limit once.
5. A non-null base on a risk with no completion is still accepted, as the BT-03 tolerance. A null base on a risk with a completion is 409 `TREATMENT_CHANGED`.
6. `PHASE22_CONTRACT_DELTA` gains a comment but no key; the images are listed in `PHASE22_CONTRACT_IMAGES`.
7. `meta.retentionYears` is an integer from 1 to 99 in the spec and the web parser, and the requestor sees it too.
8. The scale section's format:
   - "Rating scale. … configuration, not data.";
   - likelihood lines "N Label: description";
   - consequence lines with the area labels;
   - band lines "Rating: min to max".
   The section follows the untrusted-data instruction in the system message.
9. `riskAppetite()` and `reviewPolicy()` cache their derived, frozen values per stored value in a WeakMap.
10. `publishedRiskScale()` takes no argument and reads the store.
11. The appetite derivation stays in risk-scale.ts (ruling 7): `exception` is `authority === "executive-exception"`, and `executiveApproverRequired` is `authority !== "risk-owner"`. Nothing is imported from configuration/ beyond types and the store.

## Self-Check: PASSED

- The six created files exist; the eleven task commits (f7ba07775 to 3a349c634) exist on `csrm`.
- Every verify's final run recorded EXIT=0; nothing listens on 1337 or 3000; the tree was clean before this summary.
